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
 *
 * Modelo E versão são pinados (ai-capabilities §2.4.2): `model_version` viaja
 * no corpo, e a identidade `modelo@versão` (`identidadeDoModelo`) é o que o
 * registro de geração, o metering, o log e a chave de cache gravam. Temperatura,
 * `top_p`, as penalidades de presença e de frequência e `seed` ficam no default
 * do provedor — declarados aqui e na seção 4 das fichas, e não enviados: mudar
 * qualquer um muda o comportamento e é snapshot novo, avaliado.
 */

// O esquema do envelope da narrativa, por profundidade — vive em narrative-form.js,
// ao lado do teto de seções que o perímetro corta (S3, §3.1).
const { formatoDaResposta } = require('./narrative-form');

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

/**
 * Versão do gpt-4o-mini pinada em TODAS as operações (ai-capabilities §2.4.2).
 * MEDIDA em 2026-10-08 no Orchestration do DEV: a única versão publicada, marcada
 * como a mais recente — a mesma que a chamada sem versão resolvia —, já
 * descontinuada e com retirada prevista para 2027-04-14. Versão inválida responde
 * 400, então o pino vale. Trocar a versão é snapshot novo, avaliado (fichas,
 * seção 10), e tem de acontecer antes da retirada.
 */
const GPT_4O_MINI_VERSAO = '2024-07-18';

const POLICY = Object.freeze({
  // IA-F1 — explicação de achado para o responsável pelo tenant.
  'finding.explain': Object.freeze({
    capability: 'EXPLICAR_ACHADO', // a ficha docs/ai/FICHA_EXPLICAR_ACHADO.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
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
    capability: 'CONVERSA_DE_RECORTE', // a ficha docs/ai/FICHA_CONVERSA_DE_RECORTE.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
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
    capability: 'CONVERSA_DE_RECORTE', // a ficha docs/ai/FICHA_CONVERSA_DE_RECORTE.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
    model_params: Object.freeze({
      max_tokens: 700,
      response_format: Object.freeze({ type: 'json_object' }),
    }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  // Título da conversa, gerado UMA vez, no 1º turno
  // (PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO §3.2). Corre em PARALELO com o
  // planner e a resposta, e por isso não custa latência ao turno.
  //
  // TETO 40, e ele é ÚNICO no registry de propósito: os dublês de teste
  // reconhecem a operação pelo teto de saída (`porTeto` em
  // `test/lib/test-ia-conversa.js`, `tipoDe` em
  // `test/integration/test-ai-chat-surface.js`) — o `model_name` é o mesmo em
  // todas as operações. Teto repetido faria dois casos medirem a MESMA chamada.
  // Um título cabe em 60 caracteres; 40 tokens cortam qualquer tentativa de
  // explicar a escolha em prosa.
  //
  // SEM `response_format`: as duas operações acima pedem JSON porque carregam
  // envelope (plano, âncoras, follow-ups). O título é uma linha de texto — pedir
  // JSON aqui gastaria tokens de chaves e aspas para embrulhar uma string, e
  // ainda daria ao parse uma forma a mais para falhar.
  'copilot.title': Object.freeze({
    capability: 'CONVERSA_DE_RECORTE', // a ficha docs/ai/FICHA_CONVERSA_DE_RECORTE.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
    model_params: Object.freeze({ max_tokens: 40 }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  // Resumo herdado na BIFURCAÇÃO de uma conversa
  // (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA §3.1): gerado UMA vez, no preparo, e
  // reapresentado ao modelo em todo turno da conversa nova como contexto de
  // fundo — por isso compensa condensar (≈150 tokens por turno, contra os
  // milhares de um transcript reapresentado).
  //
  // TETO 200, ÚNICO no registry pelo mesmo motivo do título: os dublês de
  // teste reconhecem a operação pelo teto de saída, e 200 não colide com
  // nenhum outro teto do registry. Sem `response_format`: o resumo é prosa,
  // como o título. Cai no fallback determinístico em qualquer falha (Diretiva 9 do
  // PROMPT) — a bifurcação nunca depende do modelo para existir.
  'copilot.branch': Object.freeze({
    capability: 'CONVERSA_DE_RECORTE', // a ficha docs/ai/FICHA_CONVERSA_DE_RECORTE.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
    model_params: Object.freeze({ max_tokens: 200 }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  // ── IA-F2a — narrativa de evidência (PLAN_CTX_IA_NARRATIVA §3.4-e) ────────
  //
  // DUAS profundidades, duas operações, pelo mesmo motivo que separa plano de
  // resposta na conversa: cada uma vira LINHA RICA própria no metering, e o
  // resumo executivo (barato, pedido de relance) não pode ficar diluído no custo
  // do texto completo, que é o que o relatório da IA-F2b embute.
  //
  // TETOS 600 e 2400 (S2, PLAN_CTX_IA_SNAPSHOT_S2 §3.4), e os dois são ÚNICOS no
  // registry de propósito: os dublês de teste reconhecem a operação pelo teto de
  // saída, porque `model_name` é o mesmo em todas as operações. Repetir um teto
  // faria dois casos medirem a MESMA chamada — os sete seguem distintos (40, 200,
  // 300, 500, 700, 600, 2400). 600 cabe o resumo de até 1.000 caracteres com as
  // listas da raiz (`anchorIds`, `citationIds`); 2400 cabe o resumo e seis seções
  // de até 700 caracteres com as listas de cada uma. No S1, com 350, seis
  // envelopes do SUMMARY estouraram o teto escrevendo seções.
  //
  // `response_format` com ESQUEMA por profundidade (S3, PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §3.1):
  // o envelope do SUMMARY não tem `sections`, e o do FULL as limita ao teto do
  // perímetro. MEDIDO em 2026-10-15 contra o Orchestration real, aqui em
  // `model_params`: aceito para gpt-4o-mini@2024-07-18, `strict`, com `maxItems`.
  // No S2, com o envelope livre, o modelo escreveu seções no resumo em 17 de 30
  // amostras e cortou 7 no teto; com o esquema, 0 em 48. O perímetro continua
  // dando `JSON.parse` sem regex sobre prosa, e o descarte de seções do SUMMARY
  // continua como rede para o provedor que ignorar o esquema; envelope
  // imparseável ou cortado segue UNREADABLE.
  'narrative.summary': Object.freeze({
    capability: 'NARRATIVA_DE_EVIDENCIA', // a ficha docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
    model_params: Object.freeze({
      max_tokens: 600,
      response_format: formatoDaResposta('narrative.summary'),
    }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),

  'narrative.full': Object.freeze({
    capability: 'NARRATIVA_DE_EVIDENCIA', // a ficha docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md responde por esta operação
    model_name: 'gpt-4o-mini',
    model_version: GPT_4O_MINI_VERSAO,
    model_params: Object.freeze({
      max_tokens: 2400,
      response_format: formatoDaResposta('narrative.full'),
    }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),
});

/** Política da operação, ou null (quem chama decide falhar alto — e falha). */
function policyOf(operation) {
  return Object.prototype.hasOwnProperty.call(POLICY, operation) ? POLICY[operation] : null;
}

/** "modelo@versão": a identidade que o registro, o metering, o log e a chave de cache gravam. */
function identidadeDoModelo(policy) { return `${policy.model_name}@${policy.model_version}`; }

/** As capacidades do registry, ordenadas — a lista que o desligamento aceita. */
function capacidades() { return [...new Set(Object.values(POLICY).map((p) => p.capability))].sort(); }

// Objeto simples, não congelado: a suíte de conformidade troca a identidade
// antes de o serviço carregar (TC-IAGP-15), e todo consumidor desestrutura as
// funções ao carregar.
module.exports = {
  policyOf,
  identidadeDoModelo,
  capacidades,
  // O registry INTEIRO, só para LEITURA — `policyOf` continua a porta de
  // produção, e nenhum call site monta configuração a partir daqui. O consumidor
  // é a ficha técnica de IA, que publica modelo, teto e filtro por operação: ela
  // precisa ENUMERAR as operações, e enumerar é o que `policyOf` não faz.
  // Congelado na origem (`Object.freeze` em cada entrada e no mapa), então expor
  // a referência não abre caminho de escrita.
  _registry: POLICY,
};
