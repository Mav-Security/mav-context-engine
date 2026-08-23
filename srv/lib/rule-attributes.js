'use strict';

/**
 * rule-attributes.js — catálogo de atributos avaliáveis pela DSL (ADR-0033),
 * publicado por `listRuleAttributes` (srv/service.js).
 *
 * GERADO, nunca mantido à mão: cada entrada vem de uma fonte que já é única —
 *
 *   • `NORMALIZED_FIELDS` (srv/connectors/normalize.js) — as chaves que o
 *     mapper PRODUZ, com rótulo/descrição/exemplo. Como o próprio mapAuditlog
 *     itera essa lista, chave avaliável fora do catálogo é estruturalmente
 *     impossível (TC-DSL-14).
 *   • `CANONICAL_TABLE` + `SYNTHETIC_EVENT_TYPES` (idem) — o domínio fechado
 *     de `eventType` (tipos por categoria + fallbacks + sintéticos) e o de
 *     `category` (as categorias registradas, sem o curinga `*`).
 *
 * Os OPERADORES não saem daqui: a fonte única é `srv/lib/rule-evaluator.js`
 * (`WHEN_OPS` para a árvore, `OPERATOR_NAMES` para o modo v1) — o consumidor
 * de UI (M4) importa de lá, nunca de uma cópia neste catálogo.
 *
 * Texto humano no locale do request — mesmo regime do `system-types.js`:
 * allowlist `{pt, en}` + fallback deliberado (`srv/lib/i18n-content.js`).
 * Sem `@sap/cds`, de propósito: carregável por `require` direto em unit.
 */

const { NORMALIZED_FIELDS, S4_FIELDS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../connectors/normalize');
const { resolveLocale, pickText } = require('./i18n-content');

/**
 * UNIÃO ordenada dos vocabulários de TODAS as portas de ingestão (ADR-0034
 * r.1: nenhum conector é privilegiado). Chave que aparece em mais de um mapper
 * entra UMA vez, com os metadados da PRIMEIRA ocorrência — chave compartilhada
 * descreve a mesma coisa vista por portas diferentes, nunca significados
 * diferentes (TC-VOC-7 acusa metadado divergente).
 *
 * Devolve as entradas CRUAS (com `pick` e `personalData`): é o insumo do teste
 * de drift de dado pessoal. O que sai pela API é a projeção de
 * `listAttributes` — a flag não entra no shape OData.
 */
function catalogFields() {
  const out = [];
  const vistos = new Set();
  for (const f of [...NORMALIZED_FIELDS, ...S4_FIELDS]) {
    if (vistos.has(f.key)) continue;
    vistos.add(f.key);
    out.push(f);
  }
  return out;
}

/** Domínio de `eventType`: tipos canônicos + fallbacks enumeráveis + sintéticos. */
function eventTypeValues() {
  const out = [];
  const push = (v) => { if (v && !v.includes('<') && !out.includes(v)) out.push(v); };
  for (const [cat, spec] of Object.entries(CANONICAL_TABLE)) {
    if (cat === '*') continue;              // curinga: fallback com placeholder, não-enumerável
    for (const t of spec.types) push(t);
    push(spec.fallback);
  }
  for (const t of SYNTHETIC_EVENT_TYPES) push(t);
  return out;
}

/** Domínio de `category`: as categorias registradas na tabela, sem o curinga. */
function categoryValues() {
  return Object.keys(CANONICAL_TABLE).filter((k) => k !== '*');
}

/** Domínios derivados por chave — o resto vem estático da própria entrada. */
const DERIVED_VALUES = {
  eventType: eventTypeValues,
  category: categoryValues,
};

/**
 * Catálogo no locale pedido — shape do `type RuleAttribute` do service:
 * `{ key, label, description, example, values }`. `values` vazio = texto livre.
 *
 * @param {*} rawLocale  normalmente `req.locale`
 * @returns {Array<{key:string,label:string,description:string,example:string,values:string[]}>}
 */
function listAttributes(rawLocale) {
  const locale = resolveLocale(rawLocale);
  return catalogFields().map((f) => ({
    key: f.key,
    label: pickText(f.label, locale) ?? f.key,
    description: pickText(f.description, locale) ?? '',
    example: f.example ?? '',
    values: DERIVED_VALUES[f.key] ? DERIVED_VALUES[f.key]() : (f.values ?? []),
  }));
}

module.exports = { listAttributes, catalogFields, eventTypeValues, categoryValues };
