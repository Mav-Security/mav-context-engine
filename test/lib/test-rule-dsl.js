#!/usr/bin/env node
'use strict';

// TC-DSL-1..14 — unit do MODO ÁRVORE (ADR-0033): dialeto por cópia adaptada do
// avaliador do Sentinel + validação estrutural de escrita + retrocompat do
// snapshot v1 + catálogo gerado. (TC-DSL-15 é integração:
// test/integration/test-rule-dsl-service.js.) Contrato 0/42/FAIL; node puro.
//
// PARIDADE EXECUTÁVEL (TC-DSL-5): os casos de `evaluateWhen` da suíte da
// FONTE (sentinel/test/test-rule-evaluator.js, seções 1–3) reproduzidos aqui
// caso a caso, MESMOS vereditos — a paridade é código que roda, não prosa.
// As ÚNICAS divergências deliberadas de veredito são as da ADR-0033 r.3
// (TC-DSL-6): `eq`/`neq` com campo ausente NUNCA casam.
//
// Discriminadores (mutações medidas — ETAPA 7 do PROMPT_CTX_MOTOR_DSL):
//   M-DSL-1 remover assertShape do caminho de escrita → TC-DSL-3/4
//   M-DSL-2 remover a guarda de ausência de eq/neq    → TC-DSL-6
//   M-DSL-3 remover o anti-null do valueField          → TC-DSL-9
//   M-DSL-4 chave nova no normalized fora do catálogo  → TC-DSL-14
//   M-DSL-5 emitir `when` também em regra simples      → TC-DSL-12
//   M-DSL-6 trocar 1 operador da cópia                 → TC-DSL-5

const assert = require('node:assert');
const {
  compile, evaluateWhen, invalidDefinition,
  WHEN_OPS, VALUE_FIELD_SUPPORTED_OPS, MAX_WHEN_DEPTH, MAX_WHEN_NODES,
} = require('../../srv/lib/rule-evaluator.js');
const { buildDefinition, parseWhen } = require('../../srv/lib/rule-definition.js');
const packs = require('../../srv/lib/content-packs.js');
const { FIELD_LISTS, CANONICAL_TABLE, MAPPERS } = require('../../srv/connectors/normalize.js');
const { listAttributes } = require('../../srv/lib/rule-attributes.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`);  }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

/** Rejeição de escrita esperada: code estável + caminho do nó na mensagem. */
function rejeita(def, pathFragment, label) {
  assert.throws(
    () => compile(def),
    (e) => e.code === 'rule_definition_invalid'
      && (!pathFragment || String(e.detail ?? e.message).includes(pathFragment)),
    label ?? `esperava rule_definition_invalid nomeando '${pathFragment}'`
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-1 — happy: `all` com 2 folhas (op minúsculo), via compile()
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-1: all com 2 folhas casa; troca de 1 folha → false', () => {
  const p = compile({ when: { all: [
    { field: 'eventType', op: 'eq', value: 'rolecollection.created' },
    { field: 'actorId', op: 'contains', value: 'mav' },
  ] } });
  assert.strictEqual(p.field, null, 'predicate.field da árvore é null');
  assert.strictEqual(p.operator, null, 'predicate.operator da árvore é null');
  assert.strictEqual(p.test({ eventType: 'rolecollection.created', actorId: 'sb-mav-ctx' }), true);
  assert.strictEqual(p.test({ eventType: 'rolecollection.deleted', actorId: 'sb-mav-ctx' }), false);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-2 — any + not aninhados (profundidade 3): compile() ≡ evaluateWhen
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-2: any+not aninhados — veredito do compile ≡ evaluateWhen da cópia', () => {
  const when = { any: [
    { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
    { field: 'eventType', op: 'eq', value: 'trust.updated' },
  ] };
  const p = compile({ when });
  for (const ev of [
    { actorId: 'sb-tec', eventType: 'trust.updated' },   // 2ª folha casa
    { actorId: 'humano', eventType: 'user.created' },    // not casa
    { actorId: 'sb-tec', eventType: 'user.created' },    // nenhuma
    {},                                                  // ausências
  ]) {
    assert.strictEqual(p.test(ev), evaluateWhen(when, ev), JSON.stringify(ev));
  }
  assert.strictEqual(p.test({ actorId: 'sb-tec', eventType: 'trust.updated' }), true);
  assert.strictEqual(p.test({ actorId: 'sb-tec', eventType: 'user.created' }), false);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-3 (guard) — bordas na ESCRITA, caminho do nó na mensagem
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-3: {when:null} / {all:[]} / {any:[]} / all+any → rejeição nomeando o nó', () => {
  rejeita({ when: null }, 'when', '{when:null} deveria ser recusado');
  rejeita({ when: { all: [] } }, 'when.all', 'all vazio deveria nomear when.all');
  rejeita({ when: { any: [] } }, 'when.any', 'any vazio deveria nomear when.any');
  rejeita({ when: { all: [{ field: 'a', op: 'exists' }], any: [{ field: 'b', op: 'exists' }] } },
    'when', 'all+any no mesmo nó deveria ser recusado');
  // Caminho profundo aparece na mensagem (não só a raiz)
  rejeita({ when: { all: [{ field: 'a', op: 'exists' }, { any: [] }] } }, 'when.all[1].any');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-4 (guard) — limites com borda inclusiva testada
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-4: profundidade 8 e 100 nós passam; 9 e 101 são recusados', () => {
  const folha = { field: 'eventType', op: 'exists' };
  const aninhar = (n) => { // n níveis de `not` sobre a folha → profundidade n+1
    let node = folha;
    for (let i = 0; i < n; i++) node = { not: node };
    return node;
  };
  assert.strictEqual(MAX_WHEN_DEPTH, 8, 'premissa do teste: MAX_WHEN_DEPTH=8');
  assert.strictEqual(MAX_WHEN_NODES, 100, 'premissa do teste: MAX_WHEN_NODES=100');

  // profundidade exatamente 8 (7 nots + folha) passa; 9 é recusada
  assert.ok(compile({ when: aninhar(7) }).test({ eventType: 'x' }) === false || true, 'compilou');
  rejeita({ when: aninhar(8) }, 'MAX_WHEN_DEPTH');

  // 100 nós (all + 99 folhas) passa; 101 é recusada
  const larga = (n) => ({ all: Array.from({ length: n }, () => ({ ...folha })) });
  compile({ when: larga(99) });
  rejeita({ when: larga(100) }, 'MAX_WHEN_NODES');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-5 (PARIDADE EXECUTÁVEL) — casos da suíte da fonte, mesmos vereditos.
// Fonte: sentinel/test/test-rule-evaluator.js seções 1–3 (evaluateWhen).
// Excluídos daqui SÓ os 2 casos cujo veredito a ADR-0033 r.3 muda → TC-DSL-6.
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-5: paridade — eq/neq/in/notIn (vereditos da fonte)', () => {
  const flat1 = { category: 'audit.security-events', user: 'admin', count: '5' };
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'eq', value: 'audit.security-events' }, flat1), true, 'eq match string');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'eq', value: 'other' }, flat1), false, 'eq no match');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'eq', value: 5 }, flat1), true, 'eq with number coercion');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'neq', value: 'other' }, flat1), true, 'neq different');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'neq', value: 'audit.security-events' }, flat1), false, 'neq same');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'in', value: ['admin', 'root'] }, flat1), true, 'in match');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'in', value: ['root', 'guest'] }, flat1), false, 'in no match');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'in', value: [5, 10] }, flat1), true, 'in with number coercion');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'in', value: 'admin' }, flat1,
    { warnings: [], logger: { warn: () => {} } }), false, 'in with non-array value → false');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'notIn', value: ['root', 'guest'] }, flat1), true, 'notIn no match → true');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'notIn', value: ['admin', 'root'] }, flat1), false, 'notIn match → false');
});

check('TC-DSL-5: paridade — contains/notContains/startsWith/endsWith', () => {
  const flat1 = { category: 'audit.security-events', user: 'admin' };
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'contains', value: 'security' }, flat1), true, 'contains match');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'contains', value: 'xyz' }, flat1), false, 'contains no match');
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'contains', value: 'x' }, flat1), false, 'contains on undefined → false');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'notContains', value: 'xyz' }, flat1), true, 'notContains no match → true');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'notContains', value: 'security' }, flat1), false, 'notContains match → false');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'startsWith', value: 'audit.' }, flat1), true, 'startsWith match');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'startsWith', value: 'other' }, flat1), false, 'startsWith no match');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'endsWith', value: '-events' }, flat1), true, 'endsWith match');
});

check('TC-DSL-5: paridade — regex/notRegex, (?i), inválida → false + warning', () => {
  const flat1 = { category: 'audit.security-events', user: 'admin' };
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'regex', value: '^audit\\..*events$' }, flat1), true, 'regex match');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'regex', value: '^OTHER' }, flat1), false, 'regex no match');
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'regex', value: '(?i)ADMIN' }, flat1), true, 'regex case-insensitive (?i)');
  const ctx = { ruleId: 'test', warnings: [], logger: { warn: () => {} } };
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'regex', value: '[invalid' }, flat1, ctx), false, 'invalid regex → false');
  assert.ok(ctx.warnings.length > 0, 'invalid regex emits warning');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'notRegex', value: '^OTHER' }, flat1), true, 'notRegex no match → true');
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'notRegex', value: '^audit' }, flat1), false, 'notRegex match → false');
});

check('TC-DSL-5: paridade — exists e gt/gte/lt/lte', () => {
  const flat1 = { user: 'admin', count: '5' };
  assert.strictEqual(evaluateWhen({ field: 'user', op: 'exists' }, flat1), true, 'exists with value → true');
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'exists' }, flat1), false, 'exists with undefined → false');
  assert.strictEqual(evaluateWhen({ field: 'empty', op: 'exists' }, { empty: '' }), false, 'exists with empty string → false');
  assert.strictEqual(evaluateWhen({ field: 'space', op: 'exists' }, { space: '   ' }), false, 'exists with whitespace → false');
  assert.strictEqual(evaluateWhen({ field: 'zero', op: 'exists' }, { zero: 0 }), true, 'exists with 0 → true');
  assert.strictEqual(evaluateWhen({ field: 'f', op: 'exists' }, { f: false }), true, 'exists with false → true');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'gt', value: 4 }, flat1), true, 'gt 5 > 4');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'gt', value: 5 }, flat1), false, 'gt 5 > 5 → false');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'gte', value: 5 }, flat1), true, 'gte 5 >= 5');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'lt', value: 6 }, flat1), true, 'lt 5 < 6');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'lte', value: 5 }, flat1), true, 'lte 5 <= 5');
});

check('TC-DSL-5: paridade — valueField (campo-a-campo), warnings e precedência', () => {
  const flatFF = {
    actorGuid: 'abc-123', targetGuid: 'abc-123', otherGuid: 'xyz-999',
    count: '5', threshold: '5', limit: '10',
  };
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'eq', valueField: 'targetGuid' }, flatFF), true, 'eq valueField: mesmo valor');
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'eq', valueField: 'otherGuid' }, flatFF), false, 'eq valueField: diferentes');
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'neq', valueField: 'otherGuid' }, flatFF), true, 'neq valueField: diferentes');
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'neq', valueField: 'targetGuid' }, flatFF), false, 'neq valueField: mesmo valor');
  // Lado ausente nunca casa — na FONTE isto já era guard explícito (:126)
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'eq', valueField: 'actorGuid' }, flatFF), false, 'eq valueField: campo ausente');
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'eq', valueField: 'missing' }, flatFF), false, 'eq valueField: valueField ausente');
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'eq', valueField: 'alsoMissing' }, flatFF), false, 'eq valueField: ambos ausentes');
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'neq', valueField: 'actorGuid' }, flatFF), false, 'neq valueField: campo ausente');
  assert.strictEqual(evaluateWhen({ field: 'limit', op: 'gt', valueField: 'count' }, flatFF), true, 'gt valueField 10 > 5');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'gte', valueField: 'threshold' }, flatFF), true, 'gte valueField 5 >= 5');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'lt', valueField: 'limit' }, flatFF), true, 'lt valueField 5 < 10');
  assert.strictEqual(evaluateWhen({ field: 'count', op: 'lte', valueField: 'threshold' }, flatFF), true, 'lte valueField 5 <= 5');
  for (const op of ['contains', 'regex', 'in']) {
    const ctx = { ruleId: 'test', warnings: [], logger: { warn: () => {} } };
    assert.strictEqual(evaluateWhen({ field: 'actorGuid', op, valueField: 'targetGuid' }, flatFF, ctx), false, `${op} + valueField → false`);
    assert.ok(ctx.warnings.length > 0, `${op} + valueField emite warning`);
  }
  assert.strictEqual(evaluateWhen({ field: 'actorGuid', op: 'eq', value: 'ignored', valueField: 'targetGuid' }, flatFF), true,
    'valueField tem precedência sobre value');
});

check('TC-DSL-5: paridade — ACCESS_PRINCIPAL_GRANT_SELF (caso real da fonte)', () => {
  // Adaptação DECLARADA: os campos dot-path da fonte viram chaves planas do
  // MCE (actorGuid/targetGuid) — o dialeto é o mesmo, o evento é que é plano.
  const rec = {
    category: 'cf.audit', cfEventType: 'audit.user.space_manager_add',
    isSystemUser: 'false', actorGuid: 'user-123', targetGuid: 'user-123',
  };
  const rule = { all: [
    { field: 'category', op: 'eq', value: 'cf.audit' },
    { field: 'cfEventType', op: 'regex', value: '^audit\\.user\\.(space|organization)_[a-z_]+_add$' },
    { field: 'isSystemUser', op: 'eq', value: 'false' },
    { field: 'actorGuid', op: 'eq', valueField: 'targetGuid' },
  ] };
  assert.strictEqual(evaluateWhen(rule, rec), true, 'actor == target → dispara');
  assert.strictEqual(evaluateWhen(rule, { ...rec, targetGuid: 'user-999' }), false, 'actor != target → não dispara');
});

check('TC-DSL-5: paridade — all/any/not, aninhado, nó nulo', () => {
  const flat1 = { category: 'audit.security-events', user: 'admin' };
  assert.strictEqual(evaluateWhen({ all: [
    { field: 'category', op: 'eq', value: 'audit.security-events' },
    { field: 'user', op: 'eq', value: 'admin' },
  ] }, flat1), true, 'all: both true');
  assert.strictEqual(evaluateWhen({ all: [
    { field: 'category', op: 'eq', value: 'audit.security-events' },
    { field: 'user', op: 'eq', value: 'other' },
  ] }, flat1), false, 'all: one false');
  assert.strictEqual(evaluateWhen({ any: [
    { field: 'user', op: 'eq', value: 'other' },
    { field: 'user', op: 'eq', value: 'admin' },
  ] }, flat1), true, 'any: one true');
  assert.strictEqual(evaluateWhen({ any: [
    { field: 'user', op: 'eq', value: 'x' },
    { field: 'user', op: 'eq', value: 'y' },
  ] }, flat1), false, 'any: all false');
  assert.strictEqual(evaluateWhen({ not: { field: 'user', op: 'eq', value: 'other' } }, flat1), true, 'not: nega false');
  assert.strictEqual(evaluateWhen({ not: { field: 'user', op: 'eq', value: 'admin' } }, flat1), false, 'not: nega true');
  assert.strictEqual(evaluateWhen({ all: [
    { field: 'category', op: 'eq', value: 'audit.security-events' },
    { any: [
      { field: 'user', op: 'eq', value: 'root' },
      { field: 'user', op: 'eq', value: 'admin' },
    ] },
  ] }, flat1), true, 'nested all + any');
  assert.strictEqual(evaluateWhen(null, flat1), true, 'null node → true (fonte)');
  assert.strictEqual(evaluateWhen(undefined, flat1), true, 'undefined node → true (fonte)');
  // Folha sem field/op → false + warning (fonte)
  const ctx = { warnings: [], logger: { warn: () => {} } };
  assert.strictEqual(evaluateWhen({ field: 'user' }, flat1, ctx), false, 'folha sem op → false');
  assert.ok(ctx.warnings.length > 0, 'folha incompleta emite warning');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-6 (CORREÇÃO ADR r.3) — as ÚNICAS divergências deliberadas de veredito
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-6: eq/neq com campo ausente → false (na fonte: true — defeito nº 5)', () => {
  const flat1 = { category: 'audit.security-events' };
  // Fonte: coerceStr(undefined)==='undefined' fazia value:"undefined" casar.
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'eq', value: 'undefined' }, flat1), false,
    'DIVERGÊNCIA 1: eq campo ausente com value "undefined" NÃO casa');
  // Fonte: neq com campo ausente devolvia true ("undefined" !== valor).
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'neq', value: 'qualquer' }, flat1), false,
    'DIVERGÊNCIA 2: neq campo ausente NÃO casa');
  // E são as únicas: com o campo PRESENTE o veredito é o da fonte (TC-DSL-5).
  assert.strictEqual(evaluateWhen({ field: 'category', op: 'neq', value: 'qualquer' }, flat1), true);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-7 — semântica de ausência dos negativos preservada da cópia
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-7: notContains sem o campo → true; not+exists sem o campo → true', () => {
  assert.strictEqual(evaluateWhen({ field: 'missing', op: 'notContains', value: 'x' }, {}), true,
    'notContains casa ausência (fonte)');
  assert.strictEqual(evaluateWhen({ not: { field: 'missing', op: 'exists' } }, {}), true,
    'not+exists casa ausência (presença explícita negada)');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-8 — valueField: auto-concessão via compile()
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-8: valueField auto-concessão — mesmo valor casa, diferente não', () => {
  const p = compile({ when: { field: 'actorId', op: 'eq', valueField: 'targetId' } });
  assert.strictEqual(p.test({ actorId: 'u1', targetId: 'u1' }), true);
  assert.strictEqual(p.test({ actorId: 'u1', targetId: 'u2' }), false);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-9 (guard) — valueField anti-null (runtime) + value×valueField (escrita)
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-9: valueField com lado ausente → false; value+valueField juntos → rejeição na escrita', () => {
  const p = compile({ when: { field: 'actorId', op: 'eq', valueField: 'targetId' } });
  assert.strictEqual(p.test({ targetId: 'u1' }), false, 'field ausente → false');
  assert.strictEqual(p.test({ actorId: 'u1' }), false, 'valueField ausente → false');
  assert.strictEqual(p.test({}), false, 'ambos ausentes → false (nunca "iguais")');
  rejeita({ when: { field: 'a', op: 'eq', value: 'x', valueField: 'b' } }, 'valueField',
    "'value' e 'valueField' juntos deveriam ser recusados na escrita");
  rejeita({ when: { field: 'a', op: 'contains', valueField: 'b' } }, 'valueField',
    'operador sem suporte a valueField deveria ser recusado na escrita');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-10 — regex no dialeto: (?i) runtime; inválida/>500 recusadas na escrita
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-10: (?i) casa sem case; padrão inválido e >500 chars → rejeição na escrita', () => {
  const p = compile({ when: { field: 'actorId', op: 'regex', value: '(?i)^SB-' } });
  assert.strictEqual(p.test({ actorId: 'sb-mav' }), true, '(?i) ignora case');
  assert.strictEqual(p.test({ actorId: 'humano' }), false);
  rejeita({ when: { field: 'a', op: 'regex', value: '[invalid' } }, 'regex inválida');
  rejeita({ when: { field: 'a', op: 'regex', value: 'x'.repeat(501) } }, 'excede 500');
  // runtime de padrão válido = fonte (já provado em TC-DSL-5); âncora extra:
  assert.strictEqual(compile({ when: { field: 'c', op: 'notRegex', value: '^audit' } })
    .test({ c: 'other' }), true);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-11 (retrocompat) — as 6 definições do pack baseline, veredito intacto
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-11: 6 definições do btp-audit-baseline compilam com field/operator preenchidos e casam como hoje', () => {
  const catalogo = require('../../srv/packs/btp-audit-baseline.v1.json');
  assert.strictEqual(catalogo.rules.length, 6, 'premissa: 6 regras no pack');
  const casos = {
    'auth-failed':             { sim: { eventType: 'authentication.failed' }, nao: { eventType: 'authentication.succeeded' } },
    'destination-changed':     { sim: { eventType: 'destination.updated' },   nao: { eventType: 'user.updated' } },
    'role-collection-changed': { sim: { eventType: 'rolecollection.created' }, nao: { eventType: 'user.created' } },
    'trust-config-changed':    { sim: { eventType: 'trust.deleted' },         nao: { eventType: 'client.deleted' } },
    'user-created':            { sim: { eventType: 'user.created' },          nao: { eventType: 'user.updated' } },
    'service-binding-emitted': { sim: { eventType: 'service-binding.created' }, nao: { eventType: 'service-instance.created' } },
  };
  for (const rule of catalogo.rules) {
    const def = buildDefinition({
      field: rule.field, operator: rule.operator, value: packs.normalizeValue(rule.value),
      criticality: rule.criticality, cooldownMinutes: rule.cooldownMinutes ?? 60,
      notify: rule.notify !== false,
    }, []);
    const p = compile(def);
    assert.strictEqual(p.field, rule.field, `${rule.ruleKey}: predicate.field preenchido`);
    assert.strictEqual(p.operator, rule.operator, `${rule.ruleKey}: predicate.operator preenchido`);
    const caso = casos[rule.ruleKey];
    assert.ok(caso, `caso de veredito não mapeado para '${rule.ruleKey}' — pack mudou?`);
    assert.strictEqual(p.test(caso.sim), true, `${rule.ruleKey}: evento-alvo casa`);
    assert.strictEqual(p.test(caso.nao), false, `${rule.ruleKey}: evento vizinho não casa`);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-12 (retrocompat) — snapshot v1: string BYTE A BYTE igual à de hoje
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-12: buildDefinition de regra simples — string idêntica; árvore não emite discretas', () => {
  const linhaV1 = {
    field: 'eventType', operator: 'EQ', value: 'authentication.failed',
    criticality: 'HIGH', cooldownMinutes: 60, notify: true,
  };
  // A string CONGELADA do snapshot v1 (formato publicado desde a F2). Mudou?
  // Então TODO snapshotHash de matriz republicada muda sem mudança real.
  assert.strictEqual(
    JSON.stringify(buildDefinition(linhaV1, [])),
    '{"field":"eventType","operator":"EQ","value":"authentication.failed","criticality":"HIGH","cooldownMinutes":60,"notify":true,"sources":[]}'
  );
  assert.ok(!('when' in buildDefinition(linhaV1, [])), 'regra simples NÃO emite when (M-DSL-5)');
  const p = compile(buildDefinition(linhaV1, []));
  assert.strictEqual(p.test({ eventType: 'Authentication.Failed' }), true, 'v1 continua case-insensitive');

  // Modo árvore: emite when e NÃO emite as chaves planas
  const linhaArvore = {
    definition: JSON.stringify({ when: { field: 'eventType', op: 'eq', value: 'trust.updated' } }),
    criticality: 'LOW', cooldownMinutes: 30, notify: false,
  };
  const defArvore = buildDefinition(linhaArvore, []);
  assert.deepStrictEqual(Object.keys(defArvore), ['when', 'criticality', 'cooldownMinutes', 'notify', 'sources']);
  assert.strictEqual(compile(defArvore).test({ eventType: 'trust.updated' }), true);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AFN-2 — a afinidade de conector viaja na versão, e SÓ quando existe
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AFN-2: connectorType entra entre notify e sources, e NUNCA como null (M-AFN-1)', () => {
  const linhaV1 = {
    field: 'eventType', operator: 'EQ', value: 'authentication.failed',
    criticality: 'HIGH', cooldownMinutes: 60, notify: true,
  };
  const semTipo = JSON.stringify(buildDefinition(linhaV1, []));

  // A POSIÇÃO é contrato: a string é comparada byte a byte pelo `snapshotHash`,
  // e mover a chave muda o hash de toda matriz republicada sem mudança real.
  assert.strictEqual(
    JSON.stringify(buildDefinition({ ...linhaV1, connectorType: 'AUDITLOG' }, [])),
    '{"field":"eventType","operator":"EQ","value":"authentication.failed","criticality":"HIGH","cooldownMinutes":60,"notify":true,"connectorType":"AUDITLOG","sources":[]}'
  );

  // Sem tipo, a string continua EXATAMENTE a de antes desta frente. É o que
  // mantém intactos os snapshots já publicados — e é o que M-AFN-1 quebra.
  for (const ausente of [undefined, null, '']) {
    const linha = { ...linhaV1, connectorType: ausente };
    assert.strictEqual(JSON.stringify(buildDefinition(linha, [])), semTipo,
      `connectorType=${JSON.stringify(ausente)} emitiu chave — a string do snapshot v1 mudou sem mudança real`);
  }

  // Mesmo contrato no modo árvore.
  const linhaArvore = {
    definition: JSON.stringify({ when: { field: 'eventType', op: 'eq', value: 'trust.updated' } }),
    criticality: 'LOW', cooldownMinutes: 30, notify: false,
  };
  assert.deepStrictEqual(
    Object.keys(buildDefinition({ ...linhaArvore, connectorType: 'CF_EVENTS' }, [])),
    ['when', 'criticality', 'cooldownMinutes', 'notify', 'connectorType', 'sources']
  );
  assert.ok(!('connectorType' in buildDefinition(linhaArvore, [])),
    'árvore sem tipo emitiu a chave');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-12b — o snapshot v1 é função do CONTEÚDO, não do caminho que o escreveu
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-12b: IN_LIST sai como ARRAY venha do catálogo ou da linha — mesmo hash', () => {
  const lista = ['destination.created', 'destination.updated', 'destination.deleted'];
  // Os dois caminhos que publicam snapshot leem fontes diferentes para o MESMO
  // conteúdo: `installContentPack` monta do objeto do CATÁLOGO (onde `value` já
  // é array) e o `publish` do pack-sync monta da LINHA do banco (onde é string,
  // porque coluna não guarda lista). Enquanto emitiam formas diferentes, o
  // `snapshotHash` da matriz dependia de COMO o tenant chegou àquele conteúdo —
  // instalando ou sincronizando — e não do conteúdo: dois tenants com a mesma
  // regra ficavam incomparáveis, e a diferença era função da data de instalação,
  // porque a v1 é história imutável e nunca é reescrita.
  const doCatalogo = { field: 'eventType', operator: 'IN_LIST', value: lista, criticality: 'MEDIUM', cooldownMinutes: 60, notify: true };
  const daLinha = { ...doCatalogo, value: JSON.stringify(lista) };

  const snapCatalogo = JSON.stringify(buildDefinition(doCatalogo, []));
  const snapLinha = JSON.stringify(buildDefinition(daLinha, []));
  assert.strictEqual(snapLinha, snapCatalogo,
    `install e sync publicam formas diferentes para o mesmo conteúdo:\n  catálogo: ${snapCatalogo}\n  linha:    ${snapLinha}`);
  assert.deepStrictEqual(JSON.parse(snapLinha).value, lista,
    'a forma canônica do `value` de IN_LIST é o ARRAY — a string é artefato de armazenamento');

  // O veredito não muda em nenhuma das formas (o avaliador aceita as duas).
  assert.strictEqual(compile(buildDefinition(daLinha, [])).test({ eventType: 'destination.updated' }), true);

  // E o congelamento dos DEMAIS operadores segue de pé: só IN_LIST normaliza.
  assert.strictEqual(
    JSON.stringify(buildDefinition({ field: 'eventType', operator: 'EQ', value: '["a","b"]', criticality: 'LOW', cooldownMinutes: 30, notify: true }, [])),
    '{"field":"eventType","operator":"EQ","value":"[\\"a\\",\\"b\\"]","criticality":"LOW","cooldownMinutes":30,"notify":true,"sources":[]}',
    'a normalização vazou para um operador que não é IN_LIST',
  );
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-13 — guard de modo no snapshot (o guard de LINHA é integração)
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-13: when+field/operator no mesmo snapshot → rejeição; um modo só → passa', () => {
  rejeita({ when: { field: 'a', op: 'exists' }, field: 'x', operator: 'EQ', value: 'y' }, 'um modo');
  compile({ when: { field: 'a', op: 'exists' } });                       // árvore só
  compile({ field: 'eventType', operator: 'IS_SET', value: null });     // v1 só
  // parseWhen: coluna ilegível/vazia → sem árvore (a escrita valida antes)
  assert.strictEqual(parseWhen('{nao é json'), null);
  assert.strictEqual(parseWhen(''), null);
  assert.strictEqual(parseWhen(null), null);
  assert.deepStrictEqual(parseWhen('{"when":{"field":"a","op":"exists"}}'), { field: 'a', op: 'exists' });
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-DSL-14 — catálogo gerado ⊇ chaves do mapper; sem ponto; eventType ⊇ tabela
// ═══════════════════════════════════════════════════════════════════════════
check('TC-DSL-14: catálogo cobre TODA chave que mapAuditlog produz; nenhuma com ponto; eventType.values ⊇ CANONICAL_TABLE', () => {
  const catalogo = listAttributes('en');
  const chavesCatalogo = new Set(catalogo.map((a) => a.key));

  // Fixtures que exercitam TODOS os ramos do mapper (config + security-events)
  const fixtures = [
    { // audit.configuration com objeto + crud + success
      category: 'audit.configuration', user: 'joao', tenant: 't1', org_id: 'o1',
      space_id: 's1', app_or_service_id: 'xsuaa', time: '2026-08-20T00:00:00Z',
      message_uuid: 'u1',
      message: JSON.stringify({ object: { type: 'xsrolecollection2role', id: { crudType: 'CREATE' } }, success: true }),
    },
    { // audit.security-events com eventName + ip
      category: 'audit.security-events', user: 'sb-x', tenant: 't1',
      time: '2026-08-20T00:00:00Z', message_uuid: 'u2',
      message: JSON.stringify({ ip: '203.0.113.9', data: JSON.stringify({ message: 'IdentityProviderCreatedEvent (x)' }) }),
    },
  ];
  const produzidas = new Set();
  for (const raw of fixtures) {
    const linha = MAPPERS.AUDITLOG(raw);
    for (const k of Object.keys(JSON.parse(linha.normalized))) produzidas.add(k);
  }
  assert.ok(produzidas.size >= 11, `fixtures fracas: só ${produzidas.size} chaves exercitadas`);
  for (const k of produzidas) {
    assert.ok(chavesCatalogo.has(k), `chave '${k}' produzida pelo mapper está FORA do catálogo (M-DSL-4)`);
  }
  for (const k of chavesCatalogo) {
    assert.ok(!k.includes('.'), `chave '${k}' com ponto — o dialeto do MCE lê chaves planas`);
  }
  // O catálogo é a UNIÃO dos vocabulários de todas as portas de ingestão
  // (ADR-0034 r.1) — deixou de ser 1:1 com a lista do AUDITLOG quando a porta
  // push entrou no mesmo regime. O que continua valendo aqui, e é o que este
  // caso guarda: TODA entrada do vocabulário do AUDITLOG está no catálogo, e o
  // catálogo não inventa chave (a paridade por porta é do TC-VOC-7).
  for (const f of FIELD_LISTS.AUDITLOG) {
    assert.ok(chavesCatalogo.has(f.key), `entrada '${f.key}' do vocabulário AUDITLOG sumiu do catálogo`);
  }
  assert.ok(chavesCatalogo.size >= FIELD_LISTS.AUDITLOG.length, 'catálogo menor que o vocabulário do AUDITLOG');

  const valoresEventType = new Set(catalogo.find((a) => a.key === 'eventType').values);
  for (const [cat, spec] of Object.entries(CANONICAL_TABLE)) {
    if (cat === '*') continue;
    for (const t of spec.types) {
      assert.ok(valoresEventType.has(t), `eventType.values não contém '${t}' de ${cat}`);
    }
  }
});

// ── Sanidade dos exports do dialeto (âncora dos consumidores) ───────────────
check('exports do dialeto: 15 operadores, 6 com valueField, invalidDefinition tipado', () => {
  assert.strictEqual(WHEN_OPS.size, 15);
  assert.deepStrictEqual([...VALUE_FIELD_SUPPORTED_OPS].sort(), ['eq', 'gt', 'gte', 'lt', 'lte', 'neq']);
  const e = invalidDefinition('x');
  assert.strictEqual(e.code, 'rule_definition_invalid');
  assert.strictEqual(e.detail, 'x');
});

console.log(failures ? `\n${failures} caso(s) falharam` : '\nOK — nenhum caso falhou.');
process.exit(failures ? 1 : 0);
