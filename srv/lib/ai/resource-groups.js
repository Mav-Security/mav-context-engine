'use strict';

const cds = require('@sap/cds');
const LOG = cds.log('resource-groups');

/**
 * resource-groups.js — resource group POR TENANT no AI Core (ADR-0011 r.3).
 *
 * O RG do tenant existe para ARTEFATOS futuros (grounding/vector da IA-F2) e
 * para o BYO (r.2: a diferença é destination + RG, nunca fork) — as CHAMADAS
 * da IA-F0 rodam no deployment do RG `default` por decisão registrada
 * (PLAN §3.3-2). Dois call sites, a mesma garantia:
 *   1. hook de subscribe do sidecar (best-effort — `mtx/sidecar/lib/ai-rg.js`,
 *      mini-cliente próprio: a raiz de build do sidecar não enxerga srv/);
 *   2. primeira chamada de IA do processo por tenant (aqui, via orchestration).
 *
 * BEST-EFFORT SEMPRE: falha loga warn e retorna false — a chamada de IA (RG
 * default) e a assinatura NUNCA dependem deste POST. 409/"já existe" = sucesso
 * idempotente. Marco operacional do r.3 (pedido de cota no tenant nº 35, teto
 * 50) vive no runbook, não aqui.
 */

/** id determinístico do RG do tenant. */
function resourceGroupIdOf(tenant) { return `ctx-${tenant}`; }

// Tenants já confirmados NESTE processo — evita repetir o POST a cada chamada.
const confirmed = new Set();
// Falhas recentes por tenant → próximo instante em que vale TENTAR de novo.
// Achado da revisão adversarial (2026-09-02): sem memo de falha, um admin
// plane pendurado faria CADA chamada de IA pagar o timeout do ensure de novo.
const cooldown = new Map();
const FAILURE_COOLDOWN_MS = 60000;
/** Teto PRÓPRIO e curto do best-effort: nunca o timeout da chamada inteira. */
const ENSURE_TIMEOUT_MS = 5000;
/** Hook de teste: esquece os tenants confirmados e os cooldowns. */
function _clearConfirmed() { confirmed.clear(); cooldown.clear(); }

/**
 * Garante (best-effort) o RG do tenant. `http` é o transporte de quem chama
 * (o `_setHttp` do orchestration dubla este caminho junto).
 * @returns {Promise<boolean>} true = existe/criado; false = falha tolerada.
 */
async function ensureResourceGroup({ destination, tenant, http, timeoutMs, logger = LOG, nowMs = Date.now() }) {
  if (!tenant || confirmed.has(tenant)) return confirmed.has(tenant);
  if ((cooldown.get(tenant) || 0) > nowMs) return false;   // falha recente: não paga de novo agora
  const resourceGroupId = resourceGroupIdOf(tenant);
  try {
    await http(destination, {
      method: 'POST',
      url: '/v2/admin/resourceGroups',
      timeout: Math.min(ENSURE_TIMEOUT_MS, timeoutMs || ENSURE_TIMEOUT_MS),
      data: { resourceGroupId },
    });
    confirmed.add(tenant);
    logger.info?.(`[ai] resource group ${resourceGroupId} garantido`);
    return true;
  } catch (err) {
    const status = err && err.response && err.response.status;
    if (status === 409) {   // já existe = exatamente o que queríamos
      confirmed.add(tenant);
      return true;
    }
    cooldown.set(tenant, nowMs + FAILURE_COOLDOWN_MS);
    logger.warn?.(`[ai] resource group ${resourceGroupId} não pôde ser garantido `
      + `(${status ? `HTTP ${status}` : (err && err.message) || err}) — chamada segue no RG default; nova tentativa em ${FAILURE_COOLDOWN_MS / 1000}s`);
    return false;
  }
}

module.exports = { ensureResourceGroup, _clearConfirmed };
