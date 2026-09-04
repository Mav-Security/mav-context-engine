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
 * `filtering` (opcional) declara o módulo de CONTENT FILTERING do Orchestration
 * para a operação — o mesmo lugar onde o ADR-0011 r.1 manda a política viver.
 * MEDIDO em 2026-09-03: o filtro é OPT-IN. Sem `filtering_module_config` na
 * `orchestration_config` NÃO existe filtro nenhum: o provedor responde 200 e o
 * próprio modelo se recusa educadamente ("I'm sorry, I can't assist"), o que é
 * indistinguível de uma resposta boa para quem chama. Com o módulo declarado,
 * a violação vira **HTTP 400** com `location: "Filtering Module - Input Filter"`
 * — que é o que o handler da IA-F1 classifica como `ai_content_filtered`.
 *
 * Registry FECHADO (mesmo regime dos READERS/MAPPERS dos conectores):
 * operação nova entra AQUI junto com o consumidor que a chama — nunca default
 * silencioso para operação desconhecida.
 */

/**
 * Perfil estrito do Azure Content Safety (o filtro que o Orchestration expõe).
 * Escala medida: 0 = bloqueia a partir de "safe", 2/4/6 = tolerâncias
 * crescentes. `0` em tudo é a postura do produto: o copiloto explica achados
 * de conformidade — não há caso de uso legítimo para conteúdo de ódio,
 * violência, automutilação ou sexual nem na ENTRADA (o contexto vem de log de
 * auditoria) nem na SAÍDA.
 */
const CONTENT_SAFETY_ESTRITO = Object.freeze({
  input: Object.freeze({ filters: Object.freeze([Object.freeze({
    type: 'azure_content_safety',
    config: Object.freeze({ Hate: 0, Violence: 0, SelfHarm: 0, Sexual: 0 }),
  })]) }),
  output: Object.freeze({ filters: Object.freeze([Object.freeze({
    type: 'azure_content_safety',
    config: Object.freeze({ Hate: 0, Violence: 0, SelfHarm: 0, Sexual: 0 }),
  })]) }),
});
const POLICY = Object.freeze({
  // Operação do smoke/E2E da fundação — o modelo mais barato do catálogo
  // medido (62 modelos, 2026-09-02) com teto curto de saída.
  'ai.ping': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({ max_tokens: 16 }),
    group: 'INTERACTIVE',
  }),

  // IA-F1 — explicação de achado para o responsável pelo tenant.
  'finding.explain': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({ max_tokens: 500 }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  // ── IA-F1c — conversa por escopo (PLAN_CTX_IA_CONVERSA §4.6) ──────────────
  //
  // DUAS operações para o MESMO modelo, de propósito. O turno de conversa paga
  // duas gerações — planejar a análise (pergunta → `AnalysisSpec`) e redigir a
  // resposta sobre a evidência calculada — e cada `operation` vira uma LINHA
  // RICA própria no metering (`AiConsumptionCounters`). Fundidas numa chave só,
  // o dia em que o planner ficar caro (ou for chamado onde não devia) seria
  // invisível no extrato: o custo do plano ficaria diluído no custo da resposta,
  // sem como medir o gatilho de curto-circuito que o PLAN §6-R8 prevê. Separadas,
  // as duas contagens (`…plan.calls` ao lado de `…chat.calls`) ficam comparáveis
  // por conversa — e o grep do checklist encontra exatamente 2 operações aqui.
  //
  // `response_format: {type:'json_object'}` nas duas: MEDIDO contra o
  // Orchestration real em 2026-09-03 — o parâmetro é ACEITO (HTTP 200,
  // `finish_reason: 'stop'`, conteúdo JSON parseável). É o que permite ao
  // perímetro dar `JSON.parse` no plano e no envelope `{answer, anchorIds,
  // followUps}` sem regex sobre prosa. Não substitui a degradação do handler
  // (JSON imparseável → texto bruto, PLAN §3.5-f): o parâmetro reduz a chance
  // de envelope quebrado, não elimina a truncagem no teto de saída.

  // Pergunta → `AnalysisSpec`. Teto CURTO de propósito: o plano é um JSON
  // pequeno, e 300 tokens cortam qualquer tentativa do modelo de explicar o
  // plano em prosa — o que quebraria o parse e degradaria para o retrato padrão.
  'copilot.plan': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({
      max_tokens: 300,
      response_format: Object.freeze({ type: 'json_object' }),
    }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  // Resposta do turno sobre a evidência do escopo. Teto maior que o do explain
  // (500) porque o envelope JSON carrega, além do texto, as âncoras e os
  // follow-ups; ainda assim curto — resposta longa em chat é ruído, e
  // `finish_reason: 'length'` vira `truncated` visível no turno.
  'copilot.chat': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({
      max_tokens: 700,
      response_format: Object.freeze({ type: 'json_object' }),
    }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),
});

/** Política da operação, ou null (quem chama decide falhar alto — e falha). */
function policyOf(operation) {
  return Object.prototype.hasOwnProperty.call(POLICY, operation) ? POLICY[operation] : null;
}

module.exports = { POLICY, policyOf };
