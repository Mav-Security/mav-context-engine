'use strict';

/**
 * auditlog.js — cliente do SAP Audit Log Retrieval API (conector `AUDITLOG`).
 *
 * Adaptado do leitor de referência operado em produção (harvest P9 do
 * PLAN_CTX_INGESTAO; post-mortems G1/DET-3/F-5 lidos e incorporados), com as
 * diferenças obrigatórias do produto: GET literal (Diretiva 8 — P6/P12),
 * orçamento por página injetado (lição L7) e zero log de credencial.
 *
 * CONTRATO MEDIDO (probe ETAPA 0.4, us10-001, 2026-08-08 — 387 registros):
 *   - `GET /auditlog/v2/auditlogrecords?time_from&time_to` → 200; corpo =
 *     ARRAY JSON direto (defesa para `{value:[...]}` mantida do leitor de
 *     referência);
 *   - `time_from/time_to` na REQUISIÇÃO: 'YYYY-MM-DDTHH:MM:SS' — sem
 *     milissegundos e sem Z (com Z a API recusa/ignora a janela);
 *   - paginação: header de RESPOSTA `paging: handle=<opaco>`; página seguinte
 *     pede `?handle=`; AUSÊNCIA do header = última página (OBSERVADO — o
 *     caminho multi-página não era observável no volume do DEV e permanece
 *     ancorado no contrato do leitor de referência; finding F2 do PROMPT).
 *
 * Timeout por PÁGINA (não por job): `executeHttpRequest` não tem timeout por
 * default — socket pendurado = job RUNNING eterno. Ao estourar, o axios
 * rejeita com `code: 'ECONNABORTED'` (não 'ETIMEDOUT') — o retry da fila trata.
 */

const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const { CONNECTOR_HTTP_TIMEOUT_MS } = require('../lib/destinations');

const RETRIEVAL_PATH = '/auditlog/v2/auditlogrecords';

/**
 * Formato de tempo exigido pela API na REQUISIÇÃO: sem ms, sem Z.
 * Aceita Date ou string ISO parseável; inválido FALHA ALTO (janela errada em
 * silêncio leria o período errado para sempre).
 */
function toAuditLogTime(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`[auditlog] data inválida para a janela: ${JSON.stringify(input)}`);
  }
  return d.toISOString().replace(/\.\d{3}Z$/, '');
}

/** Header `paging: handle=<opaco>` → handle, ou null na última página. */
function extractNextHandle(resp) {
  const paging = resp?.headers?.paging ?? resp?.headers?.Paging;
  if (!paging) return null;
  const s = Array.isArray(paging) ? paging[0] : String(paging);
  return s.startsWith('handle=') ? s.slice('handle='.length) : null;
}

/** Corpo → array de registros (array direto MEDIDO; `{value:[...]}` por defesa). */
function normalizeItems(resp) {
  const d = resp?.data;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.value)) return d.value;
  return [];
}

/**
 * Lê uma janela completa, paginando sob orçamento.
 *
 * @param {object} opts
 *   - destination  destination JÁ RESOLVIDA (srv/lib/destinations.js — ponto único)
 *   - windowFrom, windowTo  limites da janela (Date|ISO)
 *   - budget       { consume(n) } — lança `source_budget_exhausted` quando esgota;
 *                  consumido ANTES de cada requisição de página (página lida = página paga)
 *   - maxPages     teto duro de páginas por execução (default 500)
 *   - onPage       async ({ items, pageIndex, nextHandle }) opcional — STREAMING:
 *                  quando presente, os registros NÃO são acumulados em memória
 *                  (`records` volta vazio; janela grande não estoura heap) — o
 *                  consumidor processa página a página
 *   - timeoutMs    teto POR REQUISIÇÃO de página; default `CONNECTOR_HTTP_TIMEOUT_MS`
 *                  (o orçamento do worker, generoso de propósito). Existe
 *                  parametrizado porque a verificação de destination do
 *                  onboarding (`srv/connectors/check.js`) roda no caminho de
 *                  REQUEST, com um humano olhando a tela: lá o teto do worker
 *                  seria o usuário esperando dois minutos por um diagnóstico
 *   - logger
 * @returns {Promise<{records: object[], pages: number, total: number, truncated: false}>}
 * @throws `CONNECTOR_MAX_PAGES` (err.truncated=true) SÓ quando o teto é atingido
 *         COM handle pendente — janela que termina exatamente no teto é completa
 *         (post-mortem DET-3/F-5 do leitor de referência: os dois casos eram
 *         indistinguíveis e o cursor não avançava nunca).
 */
async function readWindow({
  destination, windowFrom, windowTo, budget, maxPages = 500, onPage,
  timeoutMs = CONNECTOR_HTTP_TIMEOUT_MS, logger = console,
}) {
  if (!destination) throw new Error('readWindow: destination resolvida é obrigatória');
  if (!budget || typeof budget.consume !== 'function') {
    throw new Error('readWindow: budget com consume() é obrigatório (lição L7 — nunca leitura sem orçamento)');
  }
  if (!Number.isInteger(maxPages) || maxPages <= 0) {
    // Post-mortem DET-3: maxPages<=0 devolveria {pages:0} como janela vazia e a
    // fonte pararia de ingerir PARA SEMPRE, sem erro. Falha alta, sempre.
    throw new Error(`readWindow: maxPages inválido (${maxPages}) — esperado inteiro >= 1`);
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    // `timeout: 0` em axios significa SEM TIMEOUT — exatamente o socket
    // pendurado que o cabeçalho deste módulo existe para evitar. Um teto
    // inválido nunca vira "sem teto" em silêncio.
    throw new Error(`readWindow: timeoutMs inválido (${timeoutMs}) — em axios 0 significa SEM timeout`);
  }

  const timeFrom = toAuditLogTime(windowFrom);
  const timeTo = toAuditLogTime(windowTo);

  const records = [];
  let total = 0;
  let handle = null;
  let pageIndex = 0;
  let lastNextHandle = null;

  while (pageIndex < maxPages) {
    pageIndex++;
    budget.consume(1);   // página paga ANTES de lida — orçamento nunca fica devendo

    const params = handle ? { handle } : { time_from: timeFrom, time_to: timeTo };
    const resp = await executeHttpRequest(
      destination,
      {
        method: 'GET',
        url: RETRIEVAL_PATH,
        params,
        timeout: timeoutMs,
      }
    );

    const items = normalizeItems(resp);
    const nextHandle = extractNextHandle(resp);
    total += items.length;
    if (onPage) await onPage({ items, pageIndex, nextHandle });   // streaming: nada acumulado
    else records.push(...items);

    lastNextHandle = nextHandle;
    if (!nextHandle) break;   // ausência do header = última página (MEDIDO)
    handle = nextHandle;
  }

  if (pageIndex >= maxPages && lastNextHandle) {
    const err = new Error(
      `readWindow atingiu maxPages=${maxPages} com handle pendente — janela truncada (${total} registros)`
    );
    err.code = 'CONNECTOR_MAX_PAGES';
    err.truncated = true;
    err.pages = pageIndex;
    throw err;
  }

  logger.info?.(`[auditlog] janela [${timeFrom} → ${timeTo}]: ${total} registro(s) em ${pageIndex} página(s)`);
  return { records, pages: pageIndex, total, truncated: false };
}

module.exports = { readWindow, toAuditLogTime, extractNextHandle, normalizeItems, RETRIEVAL_PATH };
