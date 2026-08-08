'use strict';

/**
 * rule-evaluator.js — compilação e avaliação de regra simples.
 *
 * CONTRATO CENTRAL (ADR-0015): o avaliador recebe SEMPRE o snapshot de uma
 * `RuleVersion` publicada — nunca a linha mutável de `Rules`. Editar a regra
 * não muda o que o sistema detecta; publicar, sim.
 *
 * Este módulo NÃO tem dependências (nem @sap/cds): roda com `require` direto
 * em unit, e é o mesmo código que a varredura (F4/F5) usará no worker.
 *
 * Segurança (PLAN R4): registry de operadores FECHADO, resolução de campo por
 * lookup plano — sem `eval`, sem construção dinâmica de função e sem regex
 * fornecida pelo usuário (ReDoS).
 *
 * Forma do snapshot (`definition`):
 *   {
 *     "field": "action",            // caminho PLANO no evento normalizado
 *     "operator": "EQ",             // ∈ OPERATORS
 *     "value": "user.create",       // IN_LIST: array ou JSON de array; IS_SET: ignorado
 *     "criticality": "HIGH",        // metadados carregados p/ o Finding (F5)
 *     "cooldownMinutes": 60,
 *     "notify": true,
 *     "sources": []                 // [] ou ausente = todas as fontes
 *   }
 */

/** Erro tipado; `code` segue o contrato snake_case (docs/api/00_Contrato_de_Erro.md). */
function invalidDefinition(detail) {
  const err = new Error(`definição de regra inválida: ${detail}`);
  err.code = 'rule_definition_invalid';
  err.detail = detail;
  return err;
}

/** Comparação textual canônica: string, trim, case-insensitive. */
function norm(v) {
  return String(v).trim().toLowerCase();
}

/**
 * REGISTRY FECHADO de operadores (v1).
 *
 * REGRA TRANSVERSAL — **campo ausente nunca casa**: se o evento não traz o
 * campo (ou traz vazio), a regra não dispara, qualquer que seja o operador.
 * Vale inclusive para NE/NOT_CONTAINS: num motor de detecção, casar por
 * ausência produziria alarme em todo evento de formato diferente. Quem quer
 * testar presença usa `IS_SET`.
 *
 * Cada entrada: needsValue (o operador exige `value`?) e test(actual, spec).
 */
const OPERATORS = {
  EQ:           { needsValue: true,  test: (a, s) => norm(a) === s.text },
  NE:           { needsValue: true,  test: (a, s) => norm(a) !== s.text },
  CONTAINS:     { needsValue: true,  test: (a, s) => norm(a).includes(s.text) },
  NOT_CONTAINS: { needsValue: true,  test: (a, s) => !norm(a).includes(s.text) },
  IN_LIST:      { needsValue: true,  test: (a, s) => s.list.includes(norm(a)) },
  IS_SET:       { needsValue: false, test: () => true },  // presença já foi verificada
};

/** Nomes válidos — a guarda que o service e os packs consultam. */
const OPERATOR_NAMES = Object.keys(OPERATORS);

/** Normaliza `value` de IN_LIST: array direto ou JSON de array. */
function parseList(value) {
  const raw = Array.isArray(value) ? value : (() => {
    try { return JSON.parse(String(value)); }
    catch { throw invalidDefinition(`IN_LIST espera array ou JSON de array, recebido '${String(value).slice(0, 40)}'`); }
  })();
  if (!Array.isArray(raw) || raw.length === 0) {
    throw invalidDefinition('IN_LIST espera array não-vazio');
  }
  return raw.map(norm);
}

/**
 * Compila um snapshot em um predicado reutilizável.
 * Falha ALTO (throw) em definição inválida — nunca avalia "meio certo".
 *
 * @param {object|string} definition  snapshot (objeto ou JSON)
 * @returns {{ test: (event: object) => boolean, field: string, operator: string }}
 */
function compile(definition) {
  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); }
    catch { throw invalidDefinition('JSON malformado'); }
  }
  if (!def || typeof def !== 'object' || Array.isArray(def)) {
    throw invalidDefinition('esperado objeto');
  }

  const { field, operator, value } = def;
  if (!field || typeof field !== 'string' || !field.trim()) {
    throw invalidDefinition("'field' é obrigatório");
  }
  if (!Object.prototype.hasOwnProperty.call(OPERATORS, operator)) {
    throw invalidDefinition(`operador '${operator}' fora do registry (aceitos: ${OPERATOR_NAMES.join(', ')})`);
  }

  const op = OPERATORS[operator];
  const spec = {};
  if (op.needsValue) {
    if (value === undefined || value === null || String(value).trim() === '') {
      throw invalidDefinition(`operador '${operator}' exige 'value'`);
    }
    if (operator === 'IN_LIST') spec.list = parseList(value);
    else spec.text = norm(value);
  }

  const key = field.trim();
  return {
    field: key,
    operator,
    test(event) {
      if (!event || typeof event !== 'object') return false;
      const actual = event[key];
      // Campo ausente/vazio nunca casa (regra transversal acima).
      if (actual === undefined || actual === null || String(actual).trim() === '') return false;
      return op.test(actual, spec);
    },
  };
}

/**
 * Avalia um snapshot contra uma coleção de eventos normalizados.
 * Função PURA: não persiste nada (o dry-run do serviço depende disso).
 *
 * @param {object|string} definition
 * @param {Array<object>} events        eventos normalizados (objetos planos)
 * @param {{maxSample?: number}} [opts]
 * @returns {{ evaluated: number, matched: number, sample: Array<object> }}
 */
function evaluate(definition, events, opts) {
  const { maxSample = 20 } = opts || {};
  const predicate = compile(definition);
  const list = Array.isArray(events) ? events : [];
  const sample = [];
  let matched = 0;

  for (const event of list) {
    if (!predicate.test(event)) continue;
    matched++;
    if (sample.length < maxSample) sample.push(event);
  }

  return { evaluated: list.length, matched, sample };
}

module.exports = { OPERATORS, OPERATOR_NAMES, compile, evaluate, invalidDefinition };
