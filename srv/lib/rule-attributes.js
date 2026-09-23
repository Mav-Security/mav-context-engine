'use strict';

/**
 * rule-attributes.js — catálogo de atributos avaliáveis pela DSL (ADR-0033),
 * publicado por `listRuleAttributes` (srv/service.js).
 *
 * GERADO, nunca mantido à mão: cada entrada vem de uma fonte que já é única —
 *
 *   • `FIELD_LISTS` (srv/connectors/normalize.js) — a projeção das listas de
 *     campos POR ORIGEM de ingestão, composta a partir dos descritores em
 *     `srv/connectors/adapters/`: as chaves que cada mapper PRODUZ, com
 *     rótulo/descrição/exemplo. Como cada mapper itera a SUA lista, chave
 *     avaliável fora do catálogo é estruturalmente impossível (TC-DSL-14); e
 *     como a união deriva da composição, origem nova entra por um diretório
 *     de adaptador e este arquivo não muda.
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
 *
 * Carrega o registry pela fachada, e com ele o CAP e o SDK de HTTP: medido,
 * ~360 ms num `require` frio, dos quais ~240 são do SDK. Aceito — nenhum
 * consumidor deste módulo está em caminho quente, e o que se ganha é a união
 * derivar da composição em vez de uma lista à parte.
 */

const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, producersOf } = require('../connectors/normalize');
const { resolveLocale, pickText } = require('./i18n-content');

/**
 * UNIÃO ordenada dos vocabulários de TODAS as portas de ingestão (ADR-0034
 * r.1: nenhum conector é privilegiado). Chave que aparece em mais de um mapper
 * entra UMA vez: a composição já recusou, antes de qualquer consumidor existir,
 * duas origens que a descrevessem de formas diferentes — chave compartilhada
 * descreve a mesma coisa vista por portas diferentes, nunca significados
 * diferentes. Ficar com a primeira ocorrência é só dizer de onde o objeto vem,
 * não uma escolha entre versões concorrentes.
 *
 * A união DERIVA de `FIELD_LISTS` (`srv/connectors/normalize.js`), que por sua
 * vez é a projeção da composição dos adaptadores — origem de ingestão nova
 * entra por um diretório em `srv/connectors/adapters/` e este arquivo não
 * muda. A ordem é a da composição (a data em que cada origem entrou no
 * produto), e é ela que define a ordem do catálogo servido.
 *
 * Devolve as entradas CRUAS (com `pick` e `personalData`): é o insumo do teste
 * de drift de dado pessoal. O que sai pela API é a projeção de
 * `listAttributes`, que desde a E1 **inclui** `personalData` — a flag deixou de
 * ser interna quando ganhou consumidor: a autoria marca o atributo na escolha e
 * o diagnóstico da simulação decide, com ela, o que pode aparecer na tela.
 */
function catalogFields() {
  const out = [];
  const vistos = new Set();
  for (const f of Object.values(FIELD_LISTS).flat()) {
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
 * `{ key, label, description, example, values, personalData, type, producers }`.
 * `values` vazio = texto livre; `personalData` é a declaração da ADR-0034, não
 * o dado; `type` é a natureza do valor, que orienta operador e exemplo na
 * autoria; e a última entrada diz quem emite a chave, com que alcance e — onde
 * o alcance depende da categoria do registro — de quais.
 *
 * As seis primeiras chaves ficam nas MESMAS posições de antes: o que a E4b
 * acrescenta vai no fim, e o catálogo de ontem continua sendo um prefixo do de
 * hoje.
 *
 * @param {*} rawLocale  normalmente `req.locale`
 * @returns {Array<{key:string,label:string,description:string,example:string,values:string[],personalData:boolean,type:string,producers:Array<object>}>}
 */
function listAttributes(rawLocale) {
  const locale = resolveLocale(rawLocale);
  return catalogFields().map((f) => ({
    key: f.key,
    label: pickText(f.label, locale) ?? f.key,
    description: pickText(f.description, locale) ?? '',
    example: f.example ?? '',
    values: DERIVED_VALUES[f.key] ? DERIVED_VALUES[f.key]() : (f.values ?? []),
    // Booleano SEMPRE presente: a entrada do registry só carrega a flag quando
    // é verdadeira, e um `undefined` no shape OData faria a tela tratar
    // "não declarado" e "declarado como não-pessoal" como a mesma coisa.
    personalData: f.personalData === true,
    type: f.type,
    producers: producersOf(f.key),
  }));
}

module.exports = { listAttributes, catalogFields, eventTypeValues, categoryValues };
