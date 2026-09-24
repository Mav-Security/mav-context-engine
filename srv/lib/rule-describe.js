'use strict';

/**
 * rule-describe.js — descrição SERVIDA de uma definição de regra (PLAN E1):
 * validade com o caminho do nó, resumo legível no idioma do request e a lista
 * de atributos que a definição referencia.
 *
 * ══ POR QUE ISTO VIVE NO SERVIDOR ══
 *
 * O produto de referência gera o mesmo resumo NO NAVEGADOR
 * (`generateRuleSummary`/`extractReferencedFields`), e com isso cada app passa a
 * conhecer o dialeto: operadores, precedência, forma da folha. Um operador novo
 * exige editar o motor E cada tela, e a tela que esquecer mostra a regra errada
 * sem ninguém perceber. Servindo daqui, lista, página, versões, diálogo de
 * publicação e vínculos mostram a MESMA frase, e nenhum app mantém cópia do
 * dialeto (ADR-0039 r.2).
 *
 * ══ SEDE ÚNICA DA VALIDADE ══
 *
 * Este módulo NÃO reimplementa recusa nenhuma: quem decide se a definição vale é
 * `compile()` (rule-evaluator), a mesma função das portas de escrita. Daqui sai
 * apenas a tradução do `detail` em `{errorPath, errorDetail}` — o caminho do nó
 * que `assertShape`/`assertAggregateShape` já escrevem na mensagem. Duas fontes
 * de verdade para "esta regra é válida?" divergiriam na primeira correção.
 *
 * O resumo é TEXTO DE CONTEÚDO do produto: allowlist `{pt, en}` com fallback
 * deliberado (`./i18n-content`), o mesmo regime do catálogo de atributos.
 *
 * Depende de `./rule-evaluator`, `./i18n-content` e `./rule-definition-detail`
 * — sem normalizador e sem persistência: carregável por `require` direto em
 * unit. O terceiro entrou quando a recusa do avaliador passou a ser traduzida:
 * ele é quem conhece o bundle, porque o avaliador não pode conhecê-lo.
 */

const { compile } = require('./rule-evaluator');
const { resolveLocale, pickText } = require('./i18n-content');
const { detalheTraduzido, detalheJsonMalformado } = require('./rule-definition-detail');

/**
 * Um texto por operador dos DOIS dialetos (árvore minúsculo, v1 CAIXA_ALTA).
 *
 * A cobertura é conferida por teste (TC-CTD-8 percorre `WHEN_OPS` e
 * `OPERATOR_NAMES` e reprova operador que apareça CRU no resumo): operador novo
 * sem frase aqui vira uma tela que mostra `eventType lte '5'` para o cliente.
 */
const OP_TEXT = Object.freeze({
  // ── dialeto de árvore (ADR-0033) ──
  eq:          { pt: 'é igual a',          en: 'equals' },
  neq:         { pt: 'é diferente de',     en: 'differs from' },
  in:          { pt: 'está em',            en: 'is in' },
  notIn:       { pt: 'não está em',        en: 'is not in' },
  contains:    { pt: 'contém',             en: 'contains' },
  notContains: { pt: 'não contém',         en: 'does not contain' },
  regex:       { pt: 'casa o padrão',      en: 'matches pattern' },
  notRegex:    { pt: 'não casa o padrão',  en: 'does not match pattern' },
  startsWith:  { pt: 'começa com',         en: 'starts with' },
  endsWith:    { pt: 'termina com',        en: 'ends with' },
  exists:      { pt: 'está presente',      en: 'is present' },
  gt:          { pt: 'é maior que',        en: 'is greater than' },
  gte:         { pt: 'é maior ou igual a', en: 'is at least' },
  lt:          { pt: 'é menor que',        en: 'is less than' },
  lte:         { pt: 'é menor ou igual a', en: 'is at most' },
  // ── modo v1 congelado (ADR-0033 r.2) ──
  EQ:           { pt: 'é igual a',      en: 'equals' },
  NE:           { pt: 'é diferente de', en: 'differs from' },
  CONTAINS:     { pt: 'contém',         en: 'contains' },
  NOT_CONTAINS: { pt: 'não contém',     en: 'does not contain' },
  IN_LIST:      { pt: 'está em',        en: 'is in' },
  IS_SET:       { pt: 'está presente',  en: 'is present' },
});

const TEXT = Object.freeze({
  all:       { pt: 'TODAS',  en: 'ALL' },
  any:       { pt: 'QUALQUER', en: 'ANY' },
  not:       { pt: 'NÃO',    en: 'NOT' },
  attribute: { pt: 'o atributo', en: 'the attribute' },
  count:     { pt: 'contar eventos', en: 'count events' },
  distinct:  { pt: 'contar valores distintos de {field}', en: 'count distinct values of {field}' },
  aggregate: {
    pt: '{metric} por {groupBy} em {window}; alarmar quando {op} {value}',
    en: '{metric} by {groupBy} within {window}; alarm when {op} {value}',
  },
});

/** Teto do resumo — o contrato OData declara String(2000). */
const MAX_SUMMARY = 2000;

const t = (key, locale, vars = {}) => Object.entries(vars)
  .reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), pickText(TEXT[key], locale) ?? key);

/** Lista sai como lista; o resto entre aspas simples, para o olho achar a borda. */
function valorTexto(value) {
  if (Array.isArray(value)) return `[${value.map((v) => `'${String(v)}'`).join(', ')}]`;
  return `'${String(value)}'`;
}

function folhaTexto(node, locale) {
  const op = pickText(OP_TEXT[node.op], locale) ?? node.op;
  if (node.op === 'exists' || node.op === 'IS_SET') return `${node.field} ${op}`;
  if (node.valueField !== undefined && node.valueField !== null) {
    return `${node.field} ${op} ${t('attribute', locale)} ${node.valueField}`;
  }
  return `${node.field} ${op} ${valorTexto(node.value)}`;
}

function noTexto(node, locale) {
  if (Array.isArray(node.all)) return `${t('all', locale)}(${node.all.map((c) => noTexto(c, locale)).join('; ')})`;
  if (Array.isArray(node.any)) return `${t('any', locale)}(${node.any.map((c) => noTexto(c, locale)).join('; ')})`;
  if (node.not) return `${t('not', locale)}(${noTexto(node.not, locale)})`;
  return folhaTexto(node, locale);
}

/** Resumo legível de um snapshot JÁ VALIDADO, nos três modos. */
function summarize(def, locale) {
  let texto;
  if (def.when !== undefined) {
    texto = noTexto(def.when, locale);
    if (def.aggregate) {
      const a = def.aggregate;
      const metric = a.metric === 'distinctCount'
        ? t('distinct', locale, { field: a.distinctField })
        : t('count', locale);
      texto += ` · ${t('aggregate', locale, {
        metric,
        groupBy: a.groupBy.join(', '),
        window: a.window,
        op: pickText(OP_TEXT[a.threshold.op], locale) ?? a.threshold.op,
        value: a.threshold.value,
      })}`;
    }
  } else {
    texto = folhaTexto({ field: def.field, op: def.operator, value: def.value }, locale);
  }
  // Truncar é melhor que estourar o contrato: 100 nós rendem um resumo longo, e
  // o cliente vê o começo com a reticência em vez de um 500.
  return texto.length > MAX_SUMMARY ? `${texto.slice(0, MAX_SUMMARY - 1)}…` : texto;
}

/**
 * Chaves do evento que a definição LÊ, na ordem de leitura e sem repetição.
 *
 * Inclui o OUTRO lado de uma comparação campo-a-campo (`valueField`) e as
 * chaves do bloco de agregação (`groupBy`, `distinctField`): esquecer qualquer
 * um deles daria ao autor uma lista que não corresponde ao que a regra precisa
 * do evento — e é sobre essa lista que ele decide se a fonte fornece os dados.
 */
function referencedFields(def) {
  const out = [];
  const add = (k) => { if (typeof k === 'string' && k && !out.includes(k)) out.push(k); };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.all)) { node.all.forEach(walk); return; }
    if (Array.isArray(node.any)) { node.any.forEach(walk); return; }
    if (node.not) { walk(node.not); return; }
    add(node.field);
    add(node.valueField);
  };
  if (def.when !== undefined) walk(def.when); else add(def.field);
  if (def.aggregate) {
    (def.aggregate.groupBy || []).forEach(add);
    add(def.aggregate.distinctField);
  }
  return out;
}

/**
 * O caminho do nó que `assertShape`/`assertAggregateShape` já escrevem no
 * `detail` (`when.all[1].any: array vazio`). Extrair aqui evita que cada
 * cliente parseie a mensagem por conta própria — e mensagem parseada por
 * cliente é contrato acidental.
 */
function pathOf(detail) {
  const m = String(detail).match(/^((?:when|aggregate)[^:]*):/);
  return m ? m[1] : '';
}

function modeOf(def) {
  if (def.aggregate !== undefined) return 'aggregate';
  return def.when !== undefined ? 'tree' : 'v1';
}

/**
 * Descreve uma definição: validade, modo, caminho do nó em erro, resumo
 * legível e atributos referenciados. Não persiste nada e não avalia evento.
 *
 * @param {object|string} definition
 * @param {{locale?: string, knownKeys?: string[]}} [opts]
 *   `knownKeys` é o vocabulário avaliável — sem ele a validade não confere
 *   pertencimento de chave, exatamente como em `compile`.
 * @returns {{valid: boolean, mode: string, errorPath: string, errorDetail: string,
 *   summary: string, referencedFields: string[]}}
 */
function describe(definition, opts = {}) {
  const locale = resolveLocale(opts.locale);
  // O caminho vem do campo próprio quando o erro o carrega, e do texto quando
  // não — `pathOf` continua valendo porque o prefixo (`when.all[0]`) é o mesmo
  // em qualquer idioma.
  const invalido = (detail, nodePath) => ({
    valid: false, mode: '', errorPath: nodePath || pathOf(detail), errorDetail: detail,
    summary: '', referencedFields: [],
  });

  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); }
    catch { return invalido(detalheJsonMalformado(locale)); }
  }

  try {
    compile(def, { knownKeys: opts.knownKeys });   // a MESMA recusa das portas de escrita
  } catch (e) {
    return invalido(detalheTraduzido(e, locale), e.nodePath);
  }

  return {
    valid: true,
    mode: modeOf(def),
    errorPath: '',
    errorDetail: '',
    summary: summarize(def, locale),
    referencedFields: referencedFields(def),
  };
}

module.exports = { describe };
