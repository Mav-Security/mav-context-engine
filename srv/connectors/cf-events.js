'use strict';

/**
 * cf-events.js — leitor dos audit events do Cloud Foundry (conector `CF_EVENTS`).
 *
 * Adaptado do conector operado em produção no Sentinel (harvest §1.5-① do
 * master; `sentinel/srv/lib/connectors/cf-events-connector.js`), com as
 * correções obrigatórias do produto — as duas semânticas defeituosas de lá
 * NÃO são herdadas (PLAN §0.1):
 *   - teto de páginas atingido COM página pendente **LANÇA** `CONNECTOR_MAX_PAGES`
 *     (lá retornava normal, e o cursor avançaria sobre janela incompleta —
 *     post-mortem DET-3/F-5, o mesmo desenho de `auditlog.js:142-150`);
 *   - `next.href` imparseável **LANÇA** (lá um catch vazio encerrava o loop em
 *     silêncio, dando a janela como completa sem estar);
 *   - orçamento por página (lição L7) e destination resolvida FORA (ponto único
 *     do ADR-0023 — `srv/lib/destinations.js`).
 *
 * CONTRATO MEDIDO (probe da ETAPA 0.4, org do DEV, 2026-09-01):
 *   - `GET /v3/audit_events?organization_guids=&per_page=&order_by=created_at
 *      &created_ats[gte]=&created_ats[lte]=` → 200 `{resources[], pagination{}}`;
 *   - timestamps ESTRITOS 'YYYY-MM-DDThh:mm:ssZ' — COM Z e SEM milissegundos.
 *     MEDIDO: com `.000Z` a API responde **400** `{"title":"CF-BadQueryParameter",
 *     "code":10005,"detail":"Timestamps should be formatted as
 *     'YYYY-MM-DDThh:mm:ssZ'"}`;
 *   - página seguinte em `pagination.next.href` — URL **absoluta**, e MEDIDO
 *     que o host dela pode DIFERIR do host da destination (`api.cf.us10-001…`
 *     contra `api.cf.us10…`): por isso só `pathname+search` é reaproveitado, e
 *     o SDK reinjeta `destination.url` + os headers de autenticação. Usar o
 *     href inteiro quebraria a autenticação;
 *   - `next` ausente/nulo = última página;
 *   - shape do registro (chaves de topo): guid, created_at, updated_at, type,
 *     actor{guid,type,name}, target{guid,type,name}, data{}, space{guid},
 *     organization{guid}, links{}.
 *
 * O escopo da org vem da Additional Property `MAV.cfOrgGuid` da destination
 * (contrato MAV.* — ADR-0023). Ausente = falha tipada acionável: sem escopo a
 * API devolveria os eventos de TODAS as orgs que a credencial enxerga, o que
 * é vazamento de escopo, não conveniência.
 *
 * Timeout por PÁGINA (não por job): `executeHttpRequest` não tem timeout por
 * default — socket pendurado = job RUNNING eterno. Ao estourar, o axios
 * rejeita com `code: 'ECONNABORTED'` (não 'ETIMEDOUT').
 */

const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const { CONNECTOR_HTTP_TIMEOUT_MS, additionalProperties } = require('../lib/destinations');
const { asError, destinationMissingProperty } = require('../lib/errors');

const cds = require('@sap/cds');
const LOG = cds.log('cf-events');

const AUDIT_EVENTS_PATH = '/v3/audit_events';

/**
 * Registros por página. Herdado do conector do Sentinel: equilibra número de
 * páginas (cada uma paga 1 do orçamento) contra tamanho de resposta.
 */
const PAGE_SIZE = 200;

/**
 * Formato de tempo exigido pela API na REQUISIÇÃO: 'YYYY-MM-DDThh:mm:ssZ' —
 * com Z e sem milissegundos. Aceita Date ou string ISO parseável; inválido
 * FALHA ALTO (janela errada em silêncio leria o período errado para sempre).
 */
function toCfTime(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`[cf-events] data inválida para a janela: ${JSON.stringify(input)}`);
  }
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * `pagination.next.href` (absoluto) → `pathname+search` para o SDK reinjetar
 * destination.url e auth. Ausente = última página (null). Presente e
 * imparseável **LANÇA**: dar a janela como completa sem estar é o defeito que
 * este leitor existe para não herdar.
 */
function nextPathOf(body) {
  const href = body && body.pagination && body.pagination.next && body.pagination.next.href;
  if (!href) return null;
  try {
    const u = new URL(href);
    return u.pathname + u.search;
  } catch {
    throw new Error(`[cf-events] pagination.next.href imparseável: ${String(href).slice(0, 200)}`);
  }
}

// Transporte indireto para a suíte substituir sem rede — mesmo motivo e forma
// do `_setLookup` de `srv/lib/destinations.js:85-87` (o repo dubla por
// injeção, nunca por interceptação de HTTP).
let httpOverride = null;
/** Hook de teste: substitui o transporte HTTP. null = volta ao SDK. */
function _setHttp(fn) { httpOverride = typeof fn === 'function' ? fn : null; }
function http(destination, config) {
  return httpOverride ? httpOverride(destination, config) : executeHttpRequest(destination, config);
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
 *   - onPage       async ({ items, pageIndex }) opcional — STREAMING: quando
 *                  presente, os registros NÃO são acumulados em memória
 *                  (`records` volta vazio; janela grande não estoura heap)
 *   - timeoutMs    teto POR REQUISIÇÃO de página; default `CONNECTOR_HTTP_TIMEOUT_MS`
 *   - logger
 * @returns {Promise<{records: object[], pages: number, total: number, truncated: false}>}
 * @throws `CONNECTOR_MAX_PAGES` (err.truncated=true) SÓ quando o teto é atingido
 *         COM página pendente — janela que termina exatamente no teto é completa.
 */
async function readWindow({
  destination, windowFrom, windowTo, budget, maxPages = 500, onPage,
  timeoutMs = CONNECTOR_HTTP_TIMEOUT_MS, logger = LOG,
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
    // pendurado que o cabeçalho deste módulo existe para evitar.
    throw new Error(`readWindow: timeoutMs inválido (${timeoutMs}) — em axios 0 significa SEM timeout`);
  }

  const props = additionalProperties(destination);
  const cfOrgGuid = props['MAV.cfOrgGuid'];
  if (!cfOrgGuid) {
    // Erro PRÓPRIO da property, não o de `MAV.connectorType`: aquele nomeia a
    // outra property no texto e mandaria o cliente conferir o campo que está
    // certo (achado da revisão adversarial).
    throw asError(destinationMissingProperty(
      destination.name || '(sem nome)',
      'MAV.cfOrgGuid',
      'cadastre o GUID da org do Cloud Foundry observada — sem escopo a API devolveria eventos de todas as orgs visíveis'
    ));
  }

  const timeFrom = toCfTime(windowFrom);
  const timeTo = toCfTime(windowTo);

  let path = `${AUDIT_EVENTS_PATH}?organization_guids=${encodeURIComponent(cfOrgGuid)}`
    + `&per_page=${PAGE_SIZE}&order_by=created_at`
    + `&created_ats[gte]=${encodeURIComponent(timeFrom)}`
    + `&created_ats[lte]=${encodeURIComponent(timeTo)}`;

  const records = [];
  let total = 0;
  let pageIndex = 0;
  let pendingNext = null;

  while (path && pageIndex < maxPages) {
    pageIndex++;
    budget.consume(1);   // página paga ANTES de lida — orçamento nunca fica devendo

    const resp = await http(destination, {
      method: 'GET',
      url: path,
      timeout: timeoutMs,
    });

    const items = (resp && resp.data && Array.isArray(resp.data.resources)) ? resp.data.resources : [];
    total += items.length;
    if (onPage) await onPage({ items, pageIndex });   // streaming: nada acumulado
    else records.push(...items);

    pendingNext = nextPathOf(resp && resp.data);
    path = pendingNext;
  }

  if (pendingNext) {
    const err = new Error(
      `readWindow atingiu maxPages=${maxPages} com página pendente — janela truncada (${total} registros)`
    );
    err.code = 'CONNECTOR_MAX_PAGES';
    err.truncated = true;
    err.pages = pageIndex;
    throw err;
  }

  logger.info?.(
    `[cf-events] janela [${timeFrom} → ${timeTo}] org=${cfOrgGuid}: ${total} registro(s) em ${pageIndex} página(s)`
  );
  return { records, pages: pageIndex, total, truncated: false };
}

module.exports = { readWindow, _setHttp };
