'use strict';

/**
 * narrative-form.js — a FORMA da narrativa, dos dois lados da chamada ao modelo
 * (PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §3.1 e §3.3).
 *
 * SAÍDA: o esquema JSON do envelope, um por profundidade, imposto pelo
 * `response_format` do registry (model-policy.js). No S2 o prompt pedia
 * `sections: []` no SUMMARY e o modelo escreveu seções em 17 de 30 amostras,
 * cortando 7 no teto; com o esquema, o campo não existe — 0 em 48. `strict`
 * exige todo objeto fechado (`additionalProperties: false`) e toda propriedade
 * em `required`; foi assim que a sonda de pré-aprovação enviou e teve aceito
 * (2026-10-15, lugar `llm_module_config.model_params`; `maxItems` aceito —
 * o corte pelo provedor acima do teto não foi observado, e o perímetro segue
 * cortando em MAX_SECOES).
 *
 * ENTRADA: a ordem e o rótulo dos baldes de criticidade que vão ao modelo. Só a
 * narrativa os transforma, e só na evidência que o modelo lê — depois da consulta
 * de fundamentação, que continua montada dos rótulos de hoje —, por isso a
 * função vive aqui e não em context-builder-scoped.js.
 *
 * O teto de seções é lido UMA vez, aqui: narrative.js o importa, e o esquema e o
 * corte do perímetro não têm como divergir (ENVIRONMENT_PARAMS.md ancora o knob
 * neste arquivo).
 */

const { readPositiveIntEnv } = require('../destinations');
const { ORDEM_SEVERIDADE } = require('../criticality');

const MAX_SECOES = readPositiveIntEnv('AI_NARRATIVE_MAX_SECTIONS', 6);

const LISTA_DE_IDS = Object.freeze({ type: 'array', items: Object.freeze({ type: 'string' }) });
const SECAO = Object.freeze({
  type: 'object',
  properties: Object.freeze({ title: { type: 'string' }, text: { type: 'string' }, anchorIds: LISTA_DE_IDS, citationIds: LISTA_DE_IDS }),
  required: Object.freeze(['title', 'text', 'anchorIds', 'citationIds']),
  additionalProperties: false,
});

/** O envelope do resumo: NÃO tem `sections` — é a forma, não a redação, que impede a seção no resumo. */
const ESQUEMA_SUMMARY = Object.freeze({
  type: 'object',
  properties: Object.freeze({ summary: { type: 'string' }, anchorIds: LISTA_DE_IDS, citationIds: LISTA_DE_IDS }),
  required: Object.freeze(['summary', 'anchorIds', 'citationIds']),
  additionalProperties: false,
});

/** O envelope completo: até MAX_SECOES seções — o mesmo teto que o perímetro corta. */
const ESQUEMA_FULL = Object.freeze({
  type: 'object',
  properties: Object.freeze({
    summary: { type: 'string' }, anchorIds: LISTA_DE_IDS, citationIds: LISTA_DE_IDS,
    sections: Object.freeze({ type: 'array', items: SECAO, maxItems: MAX_SECOES }),
  }),
  required: Object.freeze(['summary', 'anchorIds', 'citationIds', 'sections']),
  additionalProperties: false,
});

const FORMATOS = Object.freeze({
  'narrative.summary': Object.freeze({ type: 'json_schema', json_schema: Object.freeze({ name: 'narrative_summary', strict: true, schema: ESQUEMA_SUMMARY }) }),
  'narrative.full': Object.freeze({ type: 'json_schema', json_schema: Object.freeze({ name: 'narrative_full', strict: true, schema: ESQUEMA_FULL }) }),
});

/** O `response_format` da operação — lança para operação que não é da narrativa. */
function formatoDaResposta(operation) {
  if (!Object.prototype.hasOwnProperty.call(FORMATOS, operation)) throw new Error(`narrative-form: operação sem esquema de envelope: ${operation}`);
  return FORMATOS[operation];
}

/** Do mais ao menos grave: `ORDEM_SEVERIDADE` de criticality.js — a inversa da ORDEM do enum, importada, nunca redigitada. */
const ORDEM_DE_GRAVIDADE = ORDEM_SEVERIDADE;
const ROTULOS_DE_CRITICIDADE = Object.freeze({
  pt: Object.freeze({ CRITICAL: 'crítica', HIGH: 'alta', MEDIUM: 'média', LOW: 'baixa' }),
  en: Object.freeze({ CRITICAL: 'critical', HIGH: 'high', MEDIUM: 'medium', LOW: 'low' }),
});

/**
 * A evidência com os baldes de `criticality` do mais ao menos grave e o `label` no
 * idioma do pedido — e NADA mais tocado. Devolve um objeto novo. Chave fora da
 * ORDEM vai ao fim, na ordem em que veio, com o label que tinha. Idempotente.
 */
function ordenarBaldesDeCriticidade(evidencia, locale) {
  const rotulos = ROTULOS_DE_CRITICIDADE[locale] || ROTULOS_DE_CRITICIDADE.en;
  const pos = (k) => { const i = ORDEM_DE_GRAVIDADE.indexOf(k); return i < 0 ? ORDEM_DE_GRAVIDADE.length : i; };
  const byDimension = ((evidencia.aggregates || {}).byDimension || []).map((d) => {
    if (!d || d.dimension !== 'criticality') return d;
    const buckets = [...d.buckets].sort((a, b) => pos(a.key) - pos(b.key)).map((b) => ({ ...b, label: rotulos[b.key] || b.label }));
    return { ...d, buckets };
  });
  return { ...evidencia, aggregates: { ...evidencia.aggregates, byDimension } };
}

module.exports = {
  ESQUEMA_SUMMARY, ESQUEMA_FULL, MAX_SECOES, formatoDaResposta, ordenarBaldesDeCriticidade,
  // Lidos pela bateria (TC-IAS3-1, TC-IAS3-9) e pelo levantamento das réguas.
  ORDEM_DE_GRAVIDADE, ROTULOS_DE_CRITICIDADE,
};
