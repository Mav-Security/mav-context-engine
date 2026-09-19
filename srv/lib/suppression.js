'use strict';

/**
 * suppression.js — chave de supressão por atributos e livro de janelas
 * (master E2). SEDE ÚNICA de três perguntas que classificador e simulações
 * fazem igual: "qual é a chave desta política?", "esta chave está suprimida?"
 * e "por quanto tempo armar?". O classificador espelha as respostas no banco
 * (`CooldownStates`/`SuppressionStates`); a simulação as mantém em memória —
 * o mesmo código decide nos dois contextos (RF-COM-02).
 *
 * O hash reusa a canonização do `groupBy` da agregação (`chaveDoGrupo`):
 * valor ausente vira string vazia e é distinto de qualquer valor presente.
 * NUNCA devolve o valor: o que vai para a tabela é o hex do SHA-256.
 *
 * Sem @sap/cds: carregável por `require` direto em unit.
 */

const { chaveDoGrupo } = require('./aggregate-matcher');

const MAX_SUPPRESSION_KEY_FIELDS = 10;
const MAX_KEY_FIELD_LEN = 60;   // 10 × (60 + 4) + 2 cabe em String(1000)

/**
 * Recusa da chave, com uma RAZÃO de domínio em vez de texto ou de chave de
 * bundle: este módulo é puro e não conhece i18n. Quem apresenta traduz — o
 * service num `msg('detail_suppression_key_*')` literal (é o que deixa a guarda
 * anti-órfã de `test-messages.js` enxergar os call sites), e o validador de
 * pack num detalhe técnico, que não passa por bundle nenhum.
 *
 * Razões: `not_array` (forma), `too_many` (teto), `duplicate`, `unknown`.
 */
class SuppressionKeyError extends Error {
  constructor(reason, params = {}) {
    super(reason);
    this.code = 'rule_suppression_key_invalid';
    this.reason = reason;
    this.params = params;
  }
}

/**
 * Leitura TOLERANTE (snapshot, coluna, definição congelada): ilegível ⇒ null.
 * `'[]'` ⇒ `[]` — lista vazia é valor (override explícito), não ausência.
 *
 * @param {string|string[]|null|undefined} raw
 * @returns {string[]|null}
 */
function parseKeyFields(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  let v = raw;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (!Array.isArray(v)) return null;
  return v.every((k) => typeof k === 'string' && k) ? v : null;
}

/**
 * Leitura ESTRITA (portas de escrita): devolve o array normalizado, `null`
 * para ausente, ou lança `SuppressionKeyError` com a razão e o campo.
 *
 * @param {string|string[]|null|undefined} raw
 * @param {string[]} [knownKeys] vocabulário avaliável (ADR-0034)
 * @returns {string[]|null}
 */
function assertKeyFields(raw, knownKeys) {
  if (raw === undefined || raw === null || raw === '') return null;
  let v = raw;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { throw new SuppressionKeyError('not_array'); }
  }
  if (!Array.isArray(v)) throw new SuppressionKeyError('not_array');
  if (v.length > MAX_SUPPRESSION_KEY_FIELDS) {
    throw new SuppressionKeyError('too_many', { max: MAX_SUPPRESSION_KEY_FIELDS });
  }
  const vistos = new Set();
  for (const k of v) {
    if (typeof k !== 'string' || !k || k.length > MAX_KEY_FIELD_LEN) {
      throw new SuppressionKeyError('not_array');
    }
    if (vistos.has(k)) throw new SuppressionKeyError('duplicate', { field: k });
    if (Array.isArray(knownKeys) && knownKeys.length && !knownKeys.includes(k)) {
      throw new SuppressionKeyError('unknown', { field: k });
    }
    vistos.add(k);
  }
  return v;
}

/**
 * SHA-256 hex da combinação de valores — a MESMA canonização do groupBy.
 *
 * @param {object} normalized evento normalizado (chaves planas)
 * @param {string[]} fields
 * @returns {string} hex de 64 chars
 */
function attributeHashOf(normalized, fields) {
  return chaveDoGrupo(normalized, fields);
}

/** Chave do livro: sem hash é a chave legada (matriz#regra), com hash a por atributos. */
function ledgerKey(matrixId, ruleId, attributeHash = '') {
  return attributeHash ? `${matrixId}#${ruleId}#${attributeHash}` : `${matrixId}#${ruleId}`;
}

/**
 * Livro de janelas em memória. No classificador carrega o que o banco tem e
 * é espelhado a cada arme; na simulação nasce vazio e morre com a chamada.
 */
class SuppressionLedger {
  constructor() { this.until = new Map(); }

  load(key, untilMs) { this.until.set(key, Number(untilMs) || 0); }

  isSuppressed(key, nowMs) { return (this.until.get(key) ?? 0) > nowMs; }

  /** Arma/renova e devolve o fim da janela em ms. `0` minutos = janela nula (nunca suprime). */
  arm(key, nowMs, cooldownMinutes) {
    const until = nowMs + Number(cooldownMinutes ?? 0) * 60_000;
    this.until.set(key, until);
    return until;
  }
}

module.exports = {
  MAX_SUPPRESSION_KEY_FIELDS,
  SuppressionKeyError,
  parseKeyFields,
  assertKeyFields,
  attributeHashOf,
  ledgerKey,
  SuppressionLedger,
};
