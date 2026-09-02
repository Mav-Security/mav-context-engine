'use strict';

/**
 * orchestration.js — o cliente ÚNICO de LLM do produto (ADR-0011 r.1: todo
 * consumo passa pelo Orchestration do AI Core; nunca endpoint direto de
 * modelo). Molde estrutural: `srv/connectors/cf-events.js` — guardas de
 * entrada que falham alto, `_setHttp` para a suíte, timeout explícito SEMPRE.
 *
 * CONTRATO MEDIDO (probe de 2026-09-02, re-medido na ETAPA 0 do PROMPT):
 *   - deployment de `orchestration` já nasce RUNNING no RG `default` do plano
 *     extended; lookup dinâmico em `GET /v2/lm/deployments?scenarioId=…`
 *     (id NUNCA fixo — o deployment é gerido pela SAP e pode ser recriado);
 *   - `POST {deploymentUrl}/completion` → 200 com
 *     `orchestration_result.choices[0].message.content` e
 *     `orchestration_result.usage.{prompt_tokens,completion_tokens,total_tokens}`;
 *   - o `deploymentUrl` devolvido é ABSOLUTO e do MESMO host da destination:
 *     só o pathname é reaproveitado, e o SDK reinjeta `destination.url` + auth
 *     (mesma técnica do `nextPathOf` de cf-events.js — usar o href inteiro
 *     quebraria a autenticação).
 *
 * Decisões do PLAN §3.3 que este arquivo materializa:
 *   - chamadas rodam no deployment do RG `default` do provider POR DECISÃO
 *     explícita (completion é stateless; o RG por tenant existe para artefatos
 *     futuros e BYO) — NÃO há ramo "tenta RG do tenant, cai no default";
 *   - política de modelo SÓ via `model-policy.js` (operação desconhecida
 *     falha alto, sem HTTP);
 *   - gate de teto ANTES de qualquer chamada; metering no FECHO, nunca no
 *     caminho da resposta (falha de contador loga e não derruba);
 *   - `@sap-cloud-sdk/http-client` delega ao axios: status >= 400 REJEITA com
 *     `err.response.{status,data}` e `timeout: 0` default significa SEM
 *     timeout — por isso todo request daqui passa `timeout` explícito.
 */

const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const { resolveChannelDestination, readPositiveIntEnv } = require('../destinations');
const { asError, aiCallFailed, aiBudgetExhausted } = require('../errors');
const { policyOf } = require('./model-policy');
const metering = require('./metering');
const { ensureResourceGroup } = require('./resource-groups');

/** Nome da destination do provider que guarda credencial+endpoint do AI Core. */
const AI_DESTINATION = 'mav-ctx-aicore';
/** RG das CHAMADAS na IA-F0 (PLAN §3.3-2) — por decisão, não por fallback. */
const CALL_RESOURCE_GROUP = 'default';
/** Chamadas de LLM são mais lentas que conectores: teto próprio, env própria. */
const AI_HTTP_TIMEOUT_MS = readPositiveIntEnv('AI_HTTP_TIMEOUT_MS', 60000);

// ── transporte indireto (mesmo motivo e forma de cf-events.js:90-95) ────────
let httpOverride = null;
/** Hook de teste: substitui o transporte HTTP. null = volta ao SDK. */
function _setHttp(fn) { httpOverride = typeof fn === 'function' ? fn : null; }
function http(destination, config) {
  // `fetchCsrfToken: false` MEDIDO (http-client.js:364 default true): o AI API
  // é bearer puro — sem a opção, todo POST paga um roundtrip extra de CSRF e
  // loga 2 WARNs por chamada (observado no E2E de 2026-09-02).
  return httpOverride ? httpOverride(destination, config)
    : executeHttpRequest(destination, config, { fetchCsrfToken: false });
}

// ── cache do deployment (molde do cache de destination, 60 s) ───────────────
const DEPLOYMENT_TTL_MS = 60000;
let deploymentCache = null; // { path, expiresAt }
/** Hook de teste/ops: derruba o cache do deployment. */
function _clearDeploymentCache() { deploymentCache = null; }

function truncate(v, n = 300) {
  try { return JSON.stringify(v).slice(0, n); } catch { return String(v).slice(0, n); }
}

/** Corpo/status de um erro axios → detalhe legível para `ai_call_failed`. */
function detailOf(err) {
  if (err && err.response) return `HTTP ${err.response.status}: ${truncate(err.response.data)}`;
  return String((err && err.message) || err).slice(0, 300);
}

/**
 * Path (relativo à destination) do deployment de orchestration RUNNING no RG
 * das chamadas. Nenhum RUNNING → falha alta (não existe modo degradado sem
 * deployment). Cacheado por 60 s.
 */
async function resolveDeploymentPath(destination, { operation, timeoutMs }) {
  const nowMs = Date.now();
  if (deploymentCache && deploymentCache.expiresAt > nowMs) return deploymentCache.path;

  let resp;
  try {
    resp = await http(destination, {
      method: 'GET',
      url: '/v2/lm/deployments?scenarioId=orchestration',
      headers: { 'AI-Resource-Group': CALL_RESOURCE_GROUP },
      timeout: timeoutMs,
    });
  } catch (err) {
    throw asError(aiCallFailed(operation, `lookup de deployment falhou — ${detailOf(err)}`));
  }
  const running = (((resp || {}).data || {}).resources || [])
    .find((d) => d && d.status === 'RUNNING' && d.deploymentUrl);
  if (!running) {
    throw asError(aiCallFailed(operation, 'nenhum deployment de orchestration RUNNING no RG default'));
  }
  let path;
  try {
    path = new URL(running.deploymentUrl).pathname;
  } catch {
    throw asError(aiCallFailed(operation, `deploymentUrl imparseável: ${String(running.deploymentUrl).slice(0, 120)}`));
  }
  deploymentCache = { path, expiresAt: nowMs + DEPLOYMENT_TTL_MS };
  return path;
}

/**
 * Chamada ponta a ponta via Orchestration.
 *
 * @param {object} opts
 *   - tenant     tenant do turno (metering + RG; obrigatório)
 *   - operation  chave do registry de política (obrigatória; desconhecida falha alto)
 *   - input      texto do usuário/consumidor — vira o template da chamada
 *   - db, cds    handles do CONTAINER DO TENANT (gate de teto + metering)
 *   - timeoutMs  teto POR REQUISIÇÃO (default AI_HTTP_TIMEOUT_MS)
 *   - logger
 * @returns {Promise<{content: string, usage: {promptTokens, completionTokens, totalTokens}, model: string}>}
 */
async function orchestrate({ tenant, operation, input, db, cds, timeoutMs = AI_HTTP_TIMEOUT_MS, logger = console }) {
  if (!tenant) throw new Error('orchestrate: tenant é obrigatório');
  if (!db || !cds) throw new Error('orchestrate: db e cds do container do tenant são obrigatórios (gate + metering)');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    // `timeout: 0` em axios significa SEM TIMEOUT — o socket pendurado que o
    // cabeçalho deste módulo existe para evitar.
    throw new Error(`orchestrate: timeoutMs inválido (${timeoutMs})`);
  }

  // 1. política — NUNCA HTTP para operação fora do registry
  const policy = policyOf(operation);
  if (!policy) throw asError(aiCallFailed(operation, 'operação fora do registry de política (model-policy.js)'));

  // 2. gate de teto — ANTES de qualquer chamada (M-IAF-2 vigia a ordem)
  const budget = await metering.checkBudget(db, cds, { tenant, logger });
  if (budget.exhausted) {
    throw asError(aiBudgetExhausted(policy.group, budget.cap, budget.used));
  }

  // 3. destination — ponto único (ADR-0023)
  const destination = await resolveChannelDestination(AI_DESTINATION);

  // 3b. RG do tenant: best-effort, 1× por processo (a garantia de existência
  // para artefatos futuros/BYO — a chamada abaixo NÃO depende dele).
  await ensureResourceGroup({ destination, tenant, http, timeoutMs, logger });

  // 4. deployment RUNNING no RG default (cacheado)
  const deploymentPath = await resolveDeploymentPath(destination, { operation, timeoutMs });

  // 5. completion — shape MEDIDO (cabeçalho)
  let resp;
  try {
    resp = await http(destination, {
      method: 'POST',
      url: `${deploymentPath}/completion`,
      headers: { 'AI-Resource-Group': CALL_RESOURCE_GROUP },
      timeout: timeoutMs,
      data: {
        orchestration_config: {
          module_configurations: {
            llm_module_config: { model_name: policy.model_name, model_params: policy.model_params },
            templating_module_config: { template: [{ role: 'user', content: String(input ?? '') }] },
          },
        },
      },
    });
  } catch (err) {
    throw asError(aiCallFailed(operation, detailOf(err)));
  }

  // 6. extração — shape ausente é falha alta, nunca undefined silencioso
  const result = resp && resp.data && resp.data.orchestration_result;
  const content = result && result.choices && result.choices[0]
    && result.choices[0].message && result.choices[0].message.content;
  const rawUsage = result && result.usage;
  if (typeof content !== 'string' || !rawUsage) {
    throw asError(aiCallFailed(operation, `resposta sem o shape esperado: ${truncate(resp && resp.data)}`));
  }
  const usage = {
    promptTokens: Number(rawUsage.prompt_tokens),
    completionTokens: Number(rawUsage.completion_tokens),
    totalTokens: Number(rawUsage.total_tokens),
  };
  if (![usage.promptTokens, usage.completionTokens, usage.totalTokens].every(Number.isFinite)) {
    // Achado da revisão adversarial (2026-09-02): `|| 0` aqui deixava um usage
    // PARCIAL do provider virar totalTokens=0 em silêncio — gate nunca sobe,
    // espelho nunca é somado, e a chamada paga é faturada como zero. Shape
    // ausente é falha alta VALE PARA CADA CAMPO, não só para o objeto.
    throw asError(aiCallFailed(operation, `usage sem os 3 contadores: ${truncate(rawUsage)}`));
  }

  // 7. metering no FECHO — falha loga e NÃO derruba a resposta (M-IAF-4 vigia)
  try {
    await metering.record(db, cds, {
      operation, group: policy.group, model: policy.model_name, usage, logger,
    });
  } catch (e) {
    logger.warn?.(`[ai] metering falhou para ${operation} (${e.message}) — resposta entregue mesmo assim`);
  }

  logger.info?.(`[ai] operation=${operation} model=${policy.model_name} tokens=${usage.totalTokens}`);
  return { content, usage, model: policy.model_name };
}

module.exports = {
  orchestrate,
  AI_DESTINATION,
  CALL_RESOURCE_GROUP,
  AI_HTTP_TIMEOUT_MS,
  _setHttp,
  _clearDeploymentCache,
};
