#!/usr/bin/env node
'use strict';

// TC-AGG-1..6 + 13 (unit) — a ARITMÉTICA da agregação (ADR-0035) e a validação
// do bloco na escrita. Contrato 0/42/FAIL; node puro.
//
// O que esta suíte protege:
//   • JANELA como função pura do instante do EVENTO (TC-AGG-1) — o dia em que
//     alguém trocar por relógio do processo, dois workers passam a discordar
//     sobre a mesma rajada.
//   • RECUSA na escrita (TC-AGG-3/4) — a origem corrigia operador de limiar
//     desconhecido para `gte` em silêncio, transformando "exatamente N" em
//     "N ou mais" sem ninguém saber.
//   • Semântica de contagem e de distintos idêntica à origem (TC-AGG-5/6).
//
// Discriminadores (mutações medidas — ETAPA 6 do PROMPT_CTX_MOTOR_AGREGACAO):
//   M-AGG-2 fallback silencioso de threshold.op → TC-AGG-4
//   M-AGG-3 âncora da janela no relógio do processo → TC-AGG-1
// (M-AGG-1/4/5 são de integração — test/integration/test-aggregate-flow.js.)

const assert = require('node:assert');
const {
  parseWindow, janelaDe, chaveDoGrupo, cruzaThreshold, aplicar,
  MAX_WINDOW_MINUTES, DISTINCT_WARN, DISTINCT_HARD_CAP, THRESHOLD_OPS, AGGREGATE_METRICS,
} = require('../../srv/lib/aggregate-matcher.js');
const { compile } = require('../../srv/lib/rule-evaluator.js');
const { catalogFields } = require('../../srv/lib/rule-attributes.js');
const { buildDefinition } = require('../../srv/lib/rule-definition.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

const knownKeys = catalogFields().map((f) => f.key);
const WHEN = { field: 'eventType', op: 'eq', value: 'authentication.failed' };
const AGG = (over = {}) => ({ window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 3 }, ...over });
const def = (over = {}) => ({ when: WHEN, aggregate: AGG(over) });

/** Recusa de escrita esperada, nomeando o campo. */
function recusa(definition, fragmento, label) {
  assert.throws(
    () => compile(definition, { knownKeys }),
    (e) => e.code === 'rule_definition_invalid' && String(e.detail ?? e.message).includes(fragmento),
    label ?? `esperava recusa nomeando '${fragmento}'`
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-1 — janela: função pura do instante do evento, ancorada na época
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-1: pertencimento por floor(ts/janela)·janela; borda separa janelas (M-AGG-3)', () => {
  const W = parseWindow('10m');
  assert.strictEqual(W, 600_000);
  const inicio = (iso) => new Date(janelaDe(iso, W)).toISOString();
  assert.strictEqual(inicio('2026-08-21T10:07:33.000Z'), '2026-08-21T10:00:00.000Z');
  assert.strictEqual(inicio('2026-08-21T10:09:59.999Z'), '2026-08-21T10:00:00.000Z');
  assert.strictEqual(inicio('2026-08-21T10:10:00.000Z'), '2026-08-21T10:10:00.000Z', 'a borda tem de abrir janela NOVA');
  // Pureza: o MESMO instante dá a MESMA janela, independente de quando se calcula.
  const a = janelaDe('2026-08-21T10:07:33.000Z', W);
  const b = janelaDe(new Date('2026-08-21T10:07:33.000Z'), W);
  const c = janelaDe(Date.parse('2026-08-21T10:07:33.000Z'), W);
  assert.ok(a === b && b === c, 'string, Date e epoch têm de dar a mesma janela');
  // Janela de 1h e de 2h ancoram na época (alinham com a hora cheia).
  assert.strictEqual(new Date(janelaDe('2026-08-21T10:47:00Z', parseWindow('1h'))).toISOString(), '2026-08-21T10:00:00.000Z');
  assert.strictEqual(new Date(janelaDe('2026-08-21T11:47:00Z', parseWindow('2h'))).toISOString(), '2026-08-21T10:00:00.000Z');
  // Instante inválido é ERRO do chamador — nunca "janela do agora".
  assert.throws(() => janelaDe(undefined, W), (e) => e.code === 'aggregate_event_time_invalid');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-2 — chave do grupo
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-2: hash do grupo respeita ordem, separa grupos e trata ausência', () => {
  const h = (ev, gb) => chaveDoGrupo(ev, gb);
  assert.strictEqual(h({ a: '1', b: '2' }, ['a', 'b']), h({ a: '1', b: '2' }, ['a', 'b']), 'estável');
  assert.notStrictEqual(h({ a: '1', b: '2' }, ['a', 'b']), h({ a: '2', b: '1' }, ['a', 'b']), 'valores trocados = grupos diferentes');
  assert.notStrictEqual(h({ a: '1', b: '2' }, ['a', 'b']), h({ a: '1', b: '2' }, ['b', 'a']), 'a ORDEM do groupBy faz parte da chave');
  assert.notStrictEqual(h({ principalRef: 'sb-a' }, ['principalRef']), h({ principalRef: 'sb-b' }, ['principalRef']));
  // Campo ausente = '' — o grupo "sem valor" existe e é distinto de qualquer valor.
  assert.strictEqual(h({}, ['principalRef']), h({ principalRef: null }, ['principalRef']));
  assert.notStrictEqual(h({}, ['principalRef']), h({ principalRef: '' }, ['principalRef']) === undefined ? 'x' : h({ principalRef: 'x' }, ['principalRef']));
  assert.match(h({}, ['principalRef']), /^[0-9a-f]{64}$/);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-3 (guard) — as recusas da escrita, nomeando o campo
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-3: bloco inválido é RECUSADO na escrita, nomeando o campo', () => {
  recusa(def({ window: '10x' }), 'aggregate.window');
  recusa(def({ window: `${MAX_WINDOW_MINUTES + 1}m` }), 'aggregate.window', 'janela acima do teto');
  recusa(def({ groupBy: [] }), 'aggregate.groupBy');
  recusa(def({ groupBy: ['naoExisteNoCatalogo'] }), 'não existe no vocabulário');
  recusa(def({ groupBy: ['secEvent.principalRef'] }), 'tem ponto');
  recusa(def({ metric: 'sum' }), 'aggregate.metric');
  recusa(def({ metric: 'distinctCount' }), 'aggregate.distinctField', 'distinctCount sem distinctField');
  recusa(def({ metric: 'distinctCount', distinctField: 'principalRef' }), 'também está no groupBy');
  recusa(def({ distinctField: 'actorId' }), "só faz sentido com metric 'distinctCount'");
  recusa(def({ threshold: { op: 'lt', value: 3 } }), 'aggregate.threshold.op');
  recusa(def({ threshold: { op: 'gte', value: 0 } }), 'aggregate.threshold.value');
  recusa(def({ threshold: { op: 'gte', value: 1.5 } }), 'aggregate.threshold.value');
  // Regra de agregação SEM `when` nunca contaria nada — na origem, silêncio total.
  recusa({ aggregate: AGG() }, "exige 'when'");
  // Modos não se misturam.
  recusa({ when: WHEN, aggregate: AGG(), field: 'eventType', operator: 'EQ' }, 'um modo por definição');
  // E o válido compila com kind próprio.
  const p = compile(def(), { knownKeys });
  assert.strictEqual(p.kind, 'aggregate');
  assert.strictEqual(p.test({ eventType: 'authentication.failed' }), true, 'test responde MATERIAL');
  assert.strictEqual(p.test({ eventType: 'user.created' }), false);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-4 (correção) — operador de limiar desconhecido é recusado, não corrigido
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-4: threshold.op desconhecido RECUSADO na escrita e no cálculo (M-AGG-2)', () => {
  recusa(def({ threshold: { op: 'banana', value: 3 } }), 'aggregate.threshold.op');
  recusa(def({ threshold: { value: 3 } }), 'aggregate.threshold.op', 'op ausente também é recusa');
  // E o cálculo não tem default: quem chamar com op inválido recebe erro.
  assert.throws(() => cruzaThreshold(99, { op: 'banana', value: 1 }), (e) => e.code === 'aggregate_threshold_op_unknown');
  assert.deepStrictEqual([...THRESHOLD_OPS], ['gte', 'gt', 'eq']);
  assert.deepStrictEqual([...AGGREGATE_METRICS], ['count', 'distinctCount']);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-5 — count: gte/gt/eq com a semântica da origem
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-5: count cruza no evento certo em gte/gt/eq', () => {
  const conta = (threshold, n) => {
    const estado = {}; const agg = { metric: 'count', threshold };
    return Array.from({ length: n }, () => aplicar(estado, {}, agg).cruzou);
  };
  assert.deepStrictEqual(conta({ op: 'gte', value: 3 }, 4), [false, false, true, true], 'gte: do 3º em diante');
  assert.deepStrictEqual(conta({ op: 'gt', value: 3 }, 4), [false, false, false, true], 'gt: só a partir do 4º');
  assert.deepStrictEqual(conta({ op: 'eq', value: 3 }, 4), [false, false, true, false], 'eq: exatamente no 3º');
  // O contador continua subindo depois do cruzamento (fire-once é do chamador).
  const estado = {};
  for (let i = 0; i < 5; i++) aplicar(estado, {}, { metric: 'count', threshold: { op: 'gte', value: 2 } });
  assert.strictEqual(estado.count, 5);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-6 — distinctCount: ausência, repetição, teto e aviso
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-6: distinctCount conta valores distintos; ausente e repetido não contam', () => {
  const agg = { metric: 'distinctCount', distinctField: 'targetUserId', threshold: { op: 'gte', value: 3 } };
  const estado = {};
  const r = [
    { targetUserId: 'a' }, { targetUserId: 'b' }, { targetUserId: 'a' },
    {}, { targetUserId: '' }, { targetUserId: null },
  ].map((ev) => aplicar(estado, ev, agg));
  assert.deepStrictEqual(r.map((x) => x.contabilizou), [true, true, false, false, false, false]);
  assert.strictEqual(estado.distintos.size, 2);
  assert.ok(!r.some((x) => x.cruzou), '2 distintos não cruzam gte 3');
  const terceiro = aplicar(estado, { targetUserId: 'c' }, agg);
  assert.ok(terceiro.cruzou, 'o 3º valor distinto cruza');
  // Objetos não colapsam num único distinto.
  const e2 = {};
  aplicar(e2, { targetUserId: { id: 'u1' } }, agg);
  aplicar(e2, { targetUserId: { id: 'u2' } }, agg);
  assert.strictEqual(e2.distintos.size, 2, 'objetos distintos não podem virar [object Object]');
  // Teto duro: acima dele, valor novo é DESCARTADO com aviso — nunca falha.
  const avisos = [];
  const e3 = { distintos: new Set(Array.from({ length: DISTINCT_HARD_CAP }, (_, i) => `"v${i}"`)) };
  const res = aplicar(e3, { targetUserId: 'novo' }, agg, { logger: { warn: (m) => avisos.push(m) } });
  assert.strictEqual(res.contabilizou, false);
  assert.strictEqual(e3.distintos.size, DISTINCT_HARD_CAP, 'o teto não pode ser ultrapassado');
  assert.ok(avisos.some((a) => a.includes('teto')), 'o teto tem de avisar');
  assert.strictEqual(DISTINCT_WARN, 10_000);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-13 (parcial, unit) — snapshot carrega o bloco; árvore pura não muda
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-13: buildDefinition propaga `aggregate` no snapshot (F3) e preserva o shape da árvore', () => {
  const linha = { definition: JSON.stringify(def()), criticality: 'HIGH', cooldownMinutes: 60, notify: false };
  const snap = buildDefinition(linha, []);
  assert.deepStrictEqual(Object.keys(snap), ['when', 'aggregate', 'criticality', 'cooldownMinutes', 'notify', 'sources']);
  assert.deepStrictEqual(snap.aggregate, AGG(), 'o bloco tem de viajar inteiro para o snapshot');
  // Compilar o snapshot devolve regra de agregação — é o que o classificador lê.
  assert.strictEqual(compile(JSON.stringify(snap), { knownKeys }).kind, 'aggregate');
  // Árvore pura: shape antigo, sem chave a mais.
  const arvore = buildDefinition({ definition: JSON.stringify({ when: WHEN }), criticality: 'LOW', cooldownMinutes: 30, notify: true }, []);
  assert.deepStrictEqual(Object.keys(arvore), ['when', 'criticality', 'cooldownMinutes', 'notify', 'sources']);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-AGG-14 — as 4 regras portáveis do corpus, traduzidas para chaves planas
// ═══════════════════════════════════════════════════════════════════════════
check('TC-AGG-14: as 4 regras de agregação portáveis compilam e contam como esperado', () => {
  const REGRAS = {
    // rajada de falha de autenticação por principal
    AUTH_BURST: {
      when: { all: [{ field: 'category', op: 'eq', value: 'audit.security-events' }, { field: 'eventName', op: 'eq', value: 'PrincipalAuthenticationFailure' }] },
      aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 10 } },
    },
    // revogação em massa: 3+ alvos distintos por autor em 5 min
    MASS_ROLE_REVOKE: {
      when: { all: [{ field: 'objectTypeNorm', op: 'eq', value: 'xsrolecollection2user' }, { field: 'crudType', op: 'eq', value: 'DELETE' }, { field: 'isSystemUser', op: 'eq', value: 'false' }] },
      aggregate: { window: '5m', groupBy: ['actorId'], metric: 'distinctCount', distinctField: 'targetUserId', threshold: { op: 'gte', value: 3 } },
    },
    MASS_SUBACCOUNT_DELETE: {
      when: { all: [{ field: 'objectEntity', op: 'contains', value: 'Subaccount' }, { field: 'crudType', op: 'eq', value: 'DELETE' }] },
      aggregate: { window: '1h', groupBy: ['actorId'], metric: 'count', threshold: { op: 'gte', value: 2 } },
    },
    MASS_USER_DELETE: {
      when: { all: [{ field: 'objectTypeNorm', op: 'eq', value: 'scimuser' }, { field: 'crudType', op: 'eq', value: 'DELETE' }] },
      aggregate: { window: '5m', groupBy: ['actorId'], metric: 'count', threshold: { op: 'gte', value: 3 } },
    },
  };
  for (const [nome, definicao] of Object.entries(REGRAS)) {
    const p = compile(definicao, { knownKeys });
    assert.strictEqual(p.kind, 'aggregate', `${nome} deveria compilar como agregação`);
    for (const chave of p.aggregate.groupBy) assert.ok(knownKeys.includes(chave), `${nome}: groupBy '${chave}' fora do catálogo`);
    if (p.aggregate.distinctField) assert.ok(knownKeys.includes(p.aggregate.distinctField), `${nome}: distinctField fora do catálogo`);
  }
  // Contagem de ponta a ponta numa delas: 3 alvos distintos do mesmo autor cruzam.
  const p = compile(REGRAS.MASS_ROLE_REVOKE, { knownKeys });
  const estado = {};
  const alvos = ['u1', 'u2', 'u2', 'u3'];
  const cruzou = alvos.map((alvo) => {
    const ev = { objectTypeNorm: 'xsrolecollection2user', crudType: 'DELETE', isSystemUser: 'false', actorId: 'admin@mav', targetUserId: alvo };
    if (!p.test(ev)) return false;
    return aplicar(estado, ev, p.aggregate).cruzou;
  });
  assert.deepStrictEqual(cruzou, [false, false, false, true], 'o 3º alvo DISTINTO é que cruza');
  // Evento de conta técnica não é material (o `when` filtra antes de contar).
  assert.strictEqual(p.test({ objectTypeNorm: 'xsrolecollection2user', crudType: 'DELETE', isSystemUser: 'true' }), false);
});

console.log(failures ? `\n${failures} caso(s) falharam` : '\nOK — nenhum caso falhou.');
process.exit(failures ? 1 : 0);
