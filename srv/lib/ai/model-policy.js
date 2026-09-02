'use strict';

/**
 * model-policy.js — política de modelo POR OPERAÇÃO (ADR-0011 r.1).
 *
 * A `orchestration_config` enviada ao Orchestration é montada EXCLUSIVAMENTE
 * a partir deste registry: call site NUNCA nomeia modelo (guarda executável
 * TC-IAF-3 — `model_name` fora deste arquivo é defeito). Trocar o modelo de
 * uma operação é editar UMA linha aqui; "configurada no Orchestration, não em
 * código" significa exatamente isto — a política vive num registry fechado,
 * fora do código de quem chama.
 *
 * `group` decide o regime de recusa do teto (ADR-0011 r.4):
 *   INTERACTIVE — recusa com mensagem própria quando o teto estoura;
 *   GENERATION  — idem na IA-F0; a degradação para cache chega com a IA-F1,
 *                 que é quem TEM cache (decisão registrada no PLAN §3.3-4).
 *
 * Registry FECHADO (mesmo regime dos READERS/MAPPERS dos conectores):
 * operação nova entra AQUI junto com o consumidor que a chama — nunca default
 * silencioso para operação desconhecida.
 */
const POLICY = Object.freeze({
  // Operação do smoke/E2E da fundação — o modelo mais barato do catálogo
  // medido (62 modelos, 2026-09-02) com teto curto de saída.
  'ai.ping': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({ max_tokens: 16 }),
    group: 'INTERACTIVE',
  }),
});

/** Política da operação, ou null (quem chama decide falhar alto — e falha). */
function policyOf(operation) {
  return Object.prototype.hasOwnProperty.call(POLICY, operation) ? POLICY[operation] : null;
}

module.exports = { POLICY, policyOf };
