#!/usr/bin/env node
'use strict';

// TC-F2-1/2 — unit do avaliador de regras + classificador de UNIQUE
// (contrato 0/42/FAIL; node puro, sem @sap/cds).
//
// Discriminador da mutação M1 (ETAPA 2 do PROMPT):
//   remover a validação de operador contra o registry em compile()
//   → 'TC-F2-1: operador fora do registry é recusado' FALHA.

const assert = require('node:assert');
const { OPERATOR_NAMES, compile, evaluate } = require('../../srv/lib/rule-evaluator.js');
const { isUniqueViolation, ruleVersionConflict, cadenceBelowFloor, MESSAGES } = require('../../srv/lib/errors.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

const def = (o) => ({ field: 'action', operator: 'EQ', value: 'user.create', ...o });
const ev = (o) => ({ action: 'user.create', actor: 'alice@mav', ...o });

// ── Registry ────────────────────────────────────────────────────────────────
check('TC-F2-1: registry fechado tem exatamente os 6 operadores da v1', () => {
  assert.deepStrictEqual(
    [...OPERATOR_NAMES].sort(),
    ['CONTAINS', 'EQ', 'IN_LIST', 'IS_SET', 'NE', 'NOT_CONTAINS']
  );
});

check('TC-F2-1: operador fora do registry é recusado', () => {
  for (const bad of ['LIKE', 'REGEX', 'eq', '', null, undefined, 'constructor', '__proto__']) {
    assert.throws(
      () => compile(def({ operator: bad })),
      (e) => e.code === 'rule_definition_invalid',
      `operador '${bad}' deveria ser recusado`
    );
  }
});

// ── Matriz de verdade dos operadores ────────────────────────────────────────
check('TC-F2-1: EQ / NE (case-insensitive, com trim)', () => {
  assert.strictEqual(compile(def({ operator: 'EQ' })).test(ev()), true);
  assert.strictEqual(compile(def({ operator: 'EQ' })).test(ev({ action: 'USER.CREATE' })), true);
  assert.strictEqual(compile(def({ operator: 'EQ' })).test(ev({ action: '  user.create ' })), true);
  assert.strictEqual(compile(def({ operator: 'EQ' })).test(ev({ action: 'user.delete' })), false);
  assert.strictEqual(compile(def({ operator: 'NE' })).test(ev({ action: 'user.delete' })), true);
  assert.strictEqual(compile(def({ operator: 'NE' })).test(ev()), false);
});

check('TC-F2-1: CONTAINS / NOT_CONTAINS', () => {
  const c = compile(def({ operator: 'CONTAINS', value: 'create' }));
  const n = compile(def({ operator: 'NOT_CONTAINS', value: 'create' }));
  assert.strictEqual(c.test(ev()), true);
  assert.strictEqual(c.test(ev({ action: 'user.delete' })), false);
  assert.strictEqual(n.test(ev({ action: 'user.delete' })), true);
  assert.strictEqual(n.test(ev()), false);
});

check('TC-F2-1: IN_LIST aceita array e JSON de array', () => {
  const fromArray = compile(def({ operator: 'IN_LIST', value: ['user.create', 'user.delete'] }));
  const fromJson = compile(def({ operator: 'IN_LIST', value: '["USER.CREATE","x"]' }));
  assert.strictEqual(fromArray.test(ev()), true);
  assert.strictEqual(fromArray.test(ev({ action: 'role.update' })), false);
  assert.strictEqual(fromJson.test(ev()), true, 'membership deve ser case-insensitive');
  assert.throws(() => compile(def({ operator: 'IN_LIST', value: 'user.create' })), (e) => e.code === 'rule_definition_invalid');
  assert.throws(() => compile(def({ operator: 'IN_LIST', value: '[]' })), (e) => e.code === 'rule_definition_invalid');
});

check('TC-F2-1: IS_SET testa presença e dispensa value', () => {
  const p = compile({ field: 'actor', operator: 'IS_SET' });
  assert.strictEqual(p.test(ev()), true);
  assert.strictEqual(p.test(ev({ actor: '' })), false);
  assert.strictEqual(p.test(ev({ actor: '   ' })), false);
  assert.strictEqual(p.test({ action: 'x' }), false);
});

check('TC-F2-2: campo ausente NUNCA casa — inclusive nos operadores negativos', () => {
  for (const operator of ['EQ', 'NE', 'CONTAINS', 'NOT_CONTAINS']) {
    const p = compile(def({ operator, value: 'user.create' }));
    assert.strictEqual(p.test({ outro: 'x' }), false, `${operator} casou com campo ausente`);
    assert.strictEqual(p.test({ action: null }), false, `${operator} casou com campo null`);
    assert.strictEqual(p.test({ action: '' }), false, `${operator} casou com campo vazio`);
  }
  assert.strictEqual(compile(def({ operator: 'IN_LIST', value: ['a'] })).test({}), false);
});

// ── Definição inválida ──────────────────────────────────────────────────────
check('TC-F2-2: definição inválida falha alto (nunca avalia meio certo)', () => {
  const bad = [
    undefined, null, 'não é json', '[]', '{"operator":"EQ","value":"x"}',   // sem field
    { field: '  ', operator: 'EQ', value: 'x' },
    { field: 'a', operator: 'EQ' },                                          // sem value
    { field: 'a', operator: 'EQ', value: '   ' },
  ];
  for (const d of bad) {
    assert.throws(() => compile(d), (e) => e.code === 'rule_definition_invalid', `deveria recusar: ${JSON.stringify(d)}`);
  }
});

check('TC-F2-2: snapshot como STRING JSON compila igual ao objeto', () => {
  const asObj = compile(def());
  const asStr = compile(JSON.stringify(def()));
  assert.strictEqual(asObj.test(ev()), asStr.test(ev()));
  assert.strictEqual(asStr.field, 'action');
  assert.strictEqual(asStr.operator, 'EQ');
});

// ── evaluate() ──────────────────────────────────────────────────────────────
check('TC-F2-2: evaluate conta avaliados/matches e limita a amostra', () => {
  const events = Array.from({ length: 50 }, (_, i) => ev({ action: i % 2 ? 'user.create' : 'user.delete' }));
  const r = evaluate(def(), events);
  assert.strictEqual(r.evaluated, 50);
  assert.strictEqual(r.matched, 25);
  assert.strictEqual(r.sample.length, 20, 'amostra default deve ser 20');
  const r2 = evaluate(def(), events, { maxSample: 3 });
  assert.strictEqual(r2.matched, 25);
  assert.strictEqual(r2.sample.length, 3);
  assert.deepStrictEqual(evaluate(def(), []), { evaluated: 0, matched: 0, sample: [] });
});

check('TC-F2-2: evaluate com definição inválida propaga o erro tipado', () => {
  assert.throws(() => evaluate({ field: 'a', operator: 'LIKE', value: 'x' }, [ev()]),
    (e) => e.code === 'rule_definition_invalid');
});

// ── Classificador de UNIQUE (finding F4 — contrato medido na probe 0.4) ─────
check('TC-F2-8: isUniqueViolation ancora em chave numérica, não em texto', () => {
  assert.strictEqual(isUniqueViolation({ code: 'ERR_SQLITE_ERROR', errcode: 1555 }), true, 'sqlite PK');
  assert.strictEqual(isUniqueViolation({ code: 'ERR_SQLITE_ERROR', errcode: 2067 }), true, 'sqlite UNIQUE');
  assert.strictEqual(isUniqueViolation({ code: 301 }), true, 'HANA unique constraint violated');
  // Outros erros NÃO podem virar 409:
  assert.strictEqual(isUniqueViolation({ code: 'ERR_SQLITE_ERROR', errcode: 1299 }), false, 'NOT NULL não é conflito');
  assert.strictEqual(isUniqueViolation({ code: 'ERR_SQLITE_ERROR', errcode: 787 }), false, 'FK não é conflito');
  assert.strictEqual(isUniqueViolation({ code: 'ERR_SQLITE_ERROR' }), false, 'code genérico sozinho não basta');
  assert.strictEqual(isUniqueViolation({ message: 'UNIQUE constraint failed: x' }), false, 'texto não é discriminador');
  assert.strictEqual(isUniqueViolation({ code: 259 }), false, 'outro erro HANA');
  assert.strictEqual(isUniqueViolation(null), false);
  assert.strictEqual(isUniqueViolation(undefined), false);
});

check('TC-F2-8: códigos novos existem e são snake_case com template', () => {
  const novos = [
    'cadence_below_floor', 'cadence_above_ceiling', 'overlap_exceeds_interval',
    'rule_definition_invalid', 'rule_version_conflict', 'rule_version_not_found',
    'rule_not_published', 'rule_baseline_protected',
    'content_pack_not_found', 'content_pack_invalid',
  ];
  for (const code of novos) {
    assert.ok(MESSAGES[code], `template ausente para '${code}'`);
    assert.match(code, /^[a-z][a-z0-9_]*$/, `'${code}' não é snake_case`);
  }
  assert.deepStrictEqual(ruleVersionConflict('r-1').status, 409);
  const e = cadenceBelowFloor(5, 15);
  assert.strictEqual(e.status, 400);
  assert.ok(e.message.includes('5') && e.message.includes('15'), 'placeholders não interpolados');
  assert.ok(!e.message.includes('{'), 'placeholder literal sobrou na mensagem');
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
