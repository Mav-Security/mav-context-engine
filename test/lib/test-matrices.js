#!/usr/bin/env node
'use strict';

// TC-M (ADR-0024) — units PURAS do snapshot de matriz: `srv/lib/matrices.js`.
//
// Este é o núcleo do modelo: o motor NÃO lê regra viva, lê o snapshot que o
// publish congelou. Então tudo o que decide o CONTEÚDO avaliado nasce aqui —
// quem entra, em que ordem, com que criticidade/notify/cooldown efetivos — e
// pode ser provado sem banco, sem cds e sem rede.
//
// Três invariantes justificam cada bloco abaixo:
//   1. regra sem `currentVersionNo` NÃO entra ("não existe detectar pelo
//      rascunho") — se entrasse, a matriz publicaria um vínculo que o motor não
//      sabe avaliar e a versão calaria em silêncio;
//   2. a ordem é DETERMINÍSTICA (sortOrder + desempate estável) — sem isso o
//      `snapshotHash` mudaria a cada publish do MESMO estado e deixaria de
//      servir como âncora de integridade/comparação;
//   3. liveness (`enabled` de vínculo/regra, `active` de matriz) NÃO viaja no
//      snapshot — é estado operacional do cliente, lido ao vivo (ADR-0024 §3.1).
//
// `parseSnapshot` fecha o par: snapshot corrompido devolve `[]` + warn, porque
// derrubar a varredura das OUTRAS matrizes por causa de uma seria pior.

const assert = require('node:assert');
const crypto = require('node:crypto');
const {
  BINDING_FIELDS, OPTIONAL_BINDING_FIELDS, buildSnapshot, snapshotHash, parseSnapshot, compareBindings,
  effectiveCriticality, effectiveNotify, effectiveCooldownMinutes,
  effectiveSuppressionKeyFields, effectivePolicy, matchesOf,
} = require('../../srv/lib/matrices.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── Fixture: 3 regras publicadas + 1 sem publicação ──────────────────────────

const RULES = new Map([
  ['r-a', { ID: 'r-a', ruleKey: 'k-a', name: 'Regra A', criticality: 'HIGH', cooldownMinutes: 30, notify: true, currentVersionNo: 2 }],
  ['r-b', { ID: 'r-b', ruleKey: 'k-b', name: 'Regra B', criticality: 'LOW', cooldownMinutes: 60, notify: false, currentVersionNo: 1 }],
  ['r-c', { ID: 'r-c', ruleKey: 'k-c', name: 'Regra C', criticality: 'CRITICAL', cooldownMinutes: 5, notify: true, currentVersionNo: 7 }],
  // Rascunho: existe no catálogo, nunca foi publicada.
  ['r-draft', { ID: 'r-draft', ruleKey: 'k-draft', name: 'Regra em rascunho', criticality: 'MEDIUM', cooldownMinutes: 60, notify: true, currentVersionNo: null }],
]);

const DEFS = new Map([
  ['r-a', '{"field":"eventType","operator":"EQ","value":"a","sources":[]}'],
  ['r-b', '{"field":"eventType","operator":"EQ","value":"b","sources":[]}'],
  ['r-c', '{"field":"eventType","operator":"EQ","value":"c","sources":[]}'],
  // r-draft TEM definition de propósito: são DUAS guardas independentes
  // (`!rule.currentVersionNo` e `!definition`) e, se a fixture omitisse a
  // definition, remover a primeira não derrubaria teste nenhum — a segunda
  // faria o trabalho e a regressão passaria despercebida.
  ['r-draft', '{"field":"eventType","operator":"EQ","value":"rascunho","sources":[]}'],
]);

const keysOf = (snap) => snap.map((e) => e.ruleKey);

// ── buildSnapshot: quem entra ────────────────────────────────────────────────

check('TC-M: regra SEM currentVersionNo fica FORA do snapshot (não avaliável)', () => {
  const snap = buildSnapshot(
    [{ rule_ID: 'r-a', sortOrder: 0 }, { rule_ID: 'r-draft', sortOrder: 1 }, { rule_ID: 'r-b', sortOrder: 2 }],
    RULES, DEFS
  );
  assert.deepStrictEqual(keysOf(snap), ['k-a', 'k-b'],
    'a regra em rascunho entrou no snapshot — a matriz publicaria um vínculo que o motor não sabe avaliar');
});

check('TC-M: vínculo para regra inexistente (ou sem definition) é descartado, não quebra', () => {
  const snap = buildSnapshot(
    [{ rule_ID: 'r-a', sortOrder: 0 }, { rule_ID: 'r-fantasma', sortOrder: 1 }],
    RULES, DEFS
  );
  assert.deepStrictEqual(keysOf(snap), ['k-a']);

  // Publicada, mas sem a linha de RuleVersions carregada: mesma consequência.
  const semDef = buildSnapshot([{ rule_ID: 'r-c', sortOrder: 0 }], RULES, new Map());
  assert.deepStrictEqual(semDef, [], 'entrada sem `definition` viraria um predicado vazio no motor');
});

check('TC-M: snapshot vazio é resultado LEGÍTIMO (matriz sem regra publicável)', () => {
  assert.deepStrictEqual(buildSnapshot([], RULES, DEFS), []);
  assert.deepStrictEqual(buildSnapshot([{ rule_ID: 'r-draft', sortOrder: 0 }], RULES, DEFS), [],
    'publicar matriz só com rascunho tem de dar snapshot vazio, não erro');
});

// ── buildSnapshot: ordem determinística ──────────────────────────────────────

check('TC-M: ordena por sortOrder asc, independente da ordem de entrada', () => {
  const snap = buildSnapshot(
    [{ rule_ID: 'r-c', sortOrder: 9 }, { rule_ID: 'r-a', sortOrder: 1 }, { rule_ID: 'r-b', sortOrder: 5 }],
    RULES, DEFS
  );
  assert.deepStrictEqual(keysOf(snap), ['k-a', 'k-b', 'k-c']);
  assert.deepStrictEqual(snap.map((e) => e.sortOrder), [1, 5, 9]);
});

check('TC-M: EMPATE de sortOrder desempata por chave estável (ruleKey → name → ID)', () => {
  // A ordem do SELECT não é garantida; sem desempate, o mesmo estado geraria
  // hashes diferentes a cada publish e a versão deixaria de ser comparável.
  const entrada = [{ rule_ID: 'r-c', sortOrder: 0 }, { rule_ID: 'r-b', sortOrder: 0 }, { rule_ID: 'r-a', sortOrder: 0 }];
  assert.deepStrictEqual(keysOf(buildSnapshot(entrada, RULES, DEFS)), ['k-a', 'k-b', 'k-c']);
  assert.deepStrictEqual(keysOf(buildSnapshot([...entrada].reverse(), RULES, DEFS)), ['k-a', 'k-b', 'k-c'],
    'inverter a ordem de leitura mudou o snapshot — o desempate não é estável');

  // Sem ruleKey o critério cai para `name`; sem os dois, para o ID.
  const semKey = new Map([
    ['x1', { ID: 'x1', ruleKey: null, name: 'Zebra', criticality: 'LOW', cooldownMinutes: 1, notify: true, currentVersionNo: 1 }],
    ['x2', { ID: 'x2', ruleKey: null, name: 'Abelha', criticality: 'LOW', cooldownMinutes: 1, notify: true, currentVersionNo: 1 }],
  ]);
  const defs = new Map([['x1', '{}'], ['x2', '{}']]);
  assert.deepStrictEqual(
    buildSnapshot([{ rule_ID: 'x1', sortOrder: 0 }, { rule_ID: 'x2', sortOrder: 0 }], semKey, defs).map((e) => e.name),
    ['Abelha', 'Zebra']
  );
  assert.strictEqual(compareBindings({ rule_ID: 'a' }, { rule_ID: 'b' }), -1, 'último critério é o ID');
  assert.strictEqual(compareBindings({ rule_ID: 'a' }, { rule_ID: 'a' }), 0);
});

check('TC-M: sortOrder ausente/nulo conta como 0 (não vira NaN e some da ordenação)', () => {
  const snap = buildSnapshot(
    [{ rule_ID: 'r-c', sortOrder: 1 }, { rule_ID: 'r-a' }, { rule_ID: 'r-b', sortOrder: null }],
    RULES, DEFS
  );
  assert.deepStrictEqual(keysOf(snap), ['k-a', 'k-b', 'k-c'], 'vínculo sem sortOrder tem de valer 0, não NaN');
});

// ── buildSnapshot: shape da entrada ──────────────────────────────────────────

check('TC-M: entrada carrega conteúdo + overrides; ausentes viram null explícito', () => {
  const [comOverride, semOverride] = buildSnapshot(
    [
      { rule_ID: 'r-a', sortOrder: 0, criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0 },
      { rule_ID: 'r-b', sortOrder: 1 },
    ],
    RULES, DEFS
  );
  assert.deepStrictEqual(comOverride, {
    rule_ID: 'r-a', ruleKey: 'k-a', name: 'Regra A', versionNo: 2,
    definition: DEFS.get('r-a'),
    criticality: 'HIGH', notify: true, cooldownMinutes: 30,
    sortOrder: 0, criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0,
  });
  for (const f of BINDING_FIELDS.slice(1)) {
    assert.strictEqual(semOverride[f], null, `override ausente devia virar null, veio ${semOverride[f]}`);
  }
  assert.strictEqual(semOverride.versionNo, 1, 'o snapshot PINA a versão da regra — é o que o Finding registra');
  assert.strictEqual(semOverride.notify, false, '`notify: false` da regra tem de sobreviver ao snapshot');
});

check('TC-M: defaults do catálogo (criticality MEDIUM, notify true, cooldown 60)', () => {
  const magra = new Map([['m1', { ID: 'm1', currentVersionNo: 3 }]]);
  const [e] = buildSnapshot([{ rule_ID: 'm1' }], magra, new Map([['m1', '{}']]));
  assert.strictEqual(e.criticality, 'MEDIUM');
  assert.strictEqual(e.notify, true);
  assert.strictEqual(e.cooldownMinutes, 60);
  assert.strictEqual(e.ruleKey, null);
  assert.strictEqual(e.name, null);
});

check('TC-M: LIVENESS não viaja no snapshot (ADR-0024 §3.1)', () => {
  // Se `enabled` fosse congelado, desligar uma regra exigiria republicar a
  // matriz — exatamente a divergência que o ADR recusou.
  const [e] = buildSnapshot(
    [{ rule_ID: 'r-a', sortOrder: 0, enabled: false, ruleEnabled: false, active: false }],
    RULES, DEFS
  );
  for (const proibido of ['enabled', 'ruleEnabled', 'active']) {
    assert.ok(!(proibido in e), `'${proibido}' vazou para o snapshot — liveness é lido AO VIVO pelo motor`);
  }
  assert.deepStrictEqual(BINDING_FIELDS, ['sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride'],
    'BINDING_FIELDS é a lista fechada do que o vínculo congela');
});

check('TC-AFN-3: a afinidade da regra viaja na ENTRADA, e só quando existe', () => {
  // É esta chave que o motor lê para pular a entrada numa fonte de outro
  // conector. Fora do snapshot, o filtro leria a linha viva e uma edição em
  // rascunho mudaria a detecção sem publicação nenhuma.
  const regra = { ID: 't1', name: 'Com tipo', ruleKey: 'k-t', currentVersionNo: 1, criticality: 'HIGH', cooldownMinutes: 30, notify: true };
  const comTipo = new Map([['t1', regra]]);
  const defComTipo = new Map([['t1', JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'x', connectorType: 'AUDITLOG' })]]);
  const [entrada] = buildSnapshot([{ rule_ID: 't1', sortOrder: 0 }], comTipo, defComTipo);
  assert.strictEqual(entrada.connectorType, 'AUDITLOG');

  // Sem tipo (e com null/vazio) a entrada é byte a byte a de antes desta
  // frente: nenhum snapshot já publicado muda de hash por causa da chave nova.
  for (const ausente of [undefined, null, '']) {
    const defs = new Map([['t1', JSON.stringify({ field: 'eventType', connectorType: ausente })]]);
    const [e] = buildSnapshot([{ rule_ID: 't1', sortOrder: 0 }], comTipo, defs);
    assert.ok(!('connectorType' in e),
      `connectorType=${JSON.stringify(ausente)} emitiu a chave na entrada do snapshot`);
  }
});

check('TC-AFN-3b: o tipo vem da versão CONGELADA, nunca da linha viva', () => {
  // O defeito que este caso trava: com o tipo lido da linha, bastava republicar
  // a MATRIZ — por um `sortOrder` que mudou, por exemplo — para um rascunho de
  // regra nunca publicado passar a valer e calar a regra na fonte em que ela
  // detectava. A entrada teria a condição de uma versão e o tipo de outra.
  const linhaViva = new Map([['t1', {
    ID: 't1', name: 'Editada em rascunho', currentVersionNo: 1,
    criticality: 'HIGH', cooldownMinutes: 30, notify: true, connectorType: 'CF_EVENTS',
  }]]);
  const congelada = new Map([['t1', JSON.stringify({ field: 'eventType', connectorType: 'AUDITLOG' })]]);
  const [e] = buildSnapshot([{ rule_ID: 't1', sortOrder: 0 }], linhaViva, congelada);
  assert.strictEqual(e.connectorType, 'AUDITLOG',
    `entrada saiu com '${e.connectorType}' — o snapshot leu a linha viva em vez da versão publicada`);

  // `definition` ilegível não pode derrubar a publicação: entra sem tipo.
  const [f] = buildSnapshot([{ rule_ID: 't1', sortOrder: 0 }], linhaViva, new Map([['t1', 'nao é json']]));
  assert.ok(!('connectorType' in f), 'definition ilegível vazou um tipo para a entrada');
});

// ══════════════════════════════════════════════════════════════════════
// Política efetiva e travessia (master E2)
// ══════════════════════════════════════════════════════════════════════

check('TC-POL-4 (TC-MRA-08): política efetiva com a ORIGEM; `false`, `0` e `[]` são valores', () => {
  // O defeito que este caso trava é o clássico do `||`: um override `false`,
  // `0` ou `[]` cair no default porque o código testou veracidade em vez de
  // presença. Os três são escolhas explícitas do cliente.
  const base = { criticality: 'HIGH', notify: true, cooldownMinutes: 30, suppressionKeyFields: ['actorId'] };

  const semOverride = effectivePolicy({ ...base });
  assert.strictEqual(semOverride.criticality, 'HIGH');
  assert.strictEqual(semOverride.criticalitySource, 'rule');
  assert.strictEqual(semOverride.notify, true);
  assert.strictEqual(semOverride.notifySource, 'rule');
  assert.strictEqual(semOverride.cooldownMinutes, 30);
  assert.strictEqual(semOverride.cooldownMinutesSource, 'rule');
  assert.deepStrictEqual(semOverride.suppressionKeyFields, ['actorId']);
  assert.strictEqual(semOverride.suppressionKeyFieldsSource, 'rule');

  const comOverride = effectivePolicy({
    ...base,
    criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0, suppressionKeyFieldsOverride: [],
  });
  assert.strictEqual(comOverride.criticality, 'LOW');
  assert.strictEqual(comOverride.criticalitySource, 'override');
  assert.strictEqual(comOverride.notify, false, '`notifyOverride: false` caiu no default');
  assert.strictEqual(comOverride.notifySource, 'override');
  assert.strictEqual(comOverride.cooldownMinutes, 0, '`cooldownMinutesOverride: 0` caiu no default');
  assert.strictEqual(comOverride.cooldownMinutesSource, 'override');
  assert.deepStrictEqual(comOverride.suppressionKeyFields, [],
    '`suppressionKeyFieldsOverride: []` foi lido como "herdar" — dois atores voltariam a se silenciar');
  assert.strictEqual(comOverride.suppressionKeyFieldsSource, 'override',
    'lista vazia do override é PRESENÇA: a tela precisa poder dizer "ajustado aqui"');

  // Entrada sem nada: defaults do catálogo, e a origem diz `default`.
  const nua = effectivePolicy({});
  assert.strictEqual(nua.criticality, 'MEDIUM');
  assert.strictEqual(nua.criticalitySource, 'default');
  assert.strictEqual(nua.notify, true);
  assert.strictEqual(nua.notifySource, 'default');
  assert.strictEqual(nua.cooldownMinutes, 60);
  assert.strictEqual(nua.cooldownMinutesSource, 'default');
  assert.deepStrictEqual(nua.suppressionKeyFields, []);
  assert.strictEqual(nua.suppressionKeyFieldsSource, 'default');

  // A função de chave isolada, que é quem o classificador chama.
  assert.deepStrictEqual(effectiveSuppressionKeyFields({ suppressionKeyFields: ['actorId'] }), ['actorId']);
  assert.deepStrictEqual(effectiveSuppressionKeyFields({ suppressionKeyFields: ['actorId'], suppressionKeyFieldsOverride: [] }), []);
  assert.deepStrictEqual(effectiveSuppressionKeyFields({ suppressionKeyFields: ['actorId'], suppressionKeyFieldsOverride: ['target'] }), ['target']);
  assert.deepStrictEqual(effectiveSuppressionKeyFields({ suppressionKeyFields: ['actorId'], suppressionKeyFieldsOverride: null }), ['actorId'],
    'override null tem de HERDAR a chave da regra');
  assert.deepStrictEqual(effectiveSuppressionKeyFields({}), []);
});

check('TC-POL-5 (TC-MRA-06): a chave nova NÃO muda o hash de quem não a usa', () => {
  // `HASH_PRE_E2` foi medido na ETAPA 0.4 do PROMPT, contra o código ANTERIOR a
  // esta entrega. É isso que faz o caso provar retrocompatibilidade em vez de
  // comparar o código com ele mesmo: se a E2 acrescentar qualquer chave à
  // entrada de quem não escolheu atributos, o hash muda e este caso cai — e com
  // ele cairia a trilha de auditoria de toda matriz republicada sem mudança real.
  const HASH_PRE_E2 = '0db0f2c64f4348ded0300aef76642587a84869dd1ea99a2feaa2d2c35a3713e0';
  const snap = buildSnapshot(
    [
      { rule_ID: 'r-a', sortOrder: 0, criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0 },
      { rule_ID: 'r-b', sortOrder: 1 },
    ],
    RULES, DEFS,
  );
  assert.strictEqual(snapshotHash(JSON.stringify(snap)), HASH_PRE_E2,
    'o snapshot de vínculos SEM chave de supressão mudou de bytes desde a E2');
  for (const e of snap) {
    assert.ok(!('suppressionKeyFields' in e), 'entrada sem chave emitiu `suppressionKeyFields`');
    assert.ok(!('suppressionKeyFieldsOverride' in e), 'vínculo sem override emitiu `suppressionKeyFieldsOverride`');
  }

  // COM chave na versão congelada, a entrada a carrega — e o override entra
  // SOMENTE quando o vínculo o declara, inclusive quando é `[]`.
  const defsComChave = new Map([
    ['r-a', JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'a', suppressionKeyFields: ['actorId'], sources: [] })],
  ]);
  const [comChave] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }], RULES, defsComChave);
  assert.deepStrictEqual(comChave.suppressionKeyFields, ['actorId'],
    'a chave congelada na versão não viajou para a entrada do snapshot');
  assert.ok(!('suppressionKeyFieldsOverride' in comChave), 'override ausente não pode virar chave na entrada');

  const [comOverrideVazio] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0, suppressionKeyFieldsOverride: '[]' }], RULES, defsComChave);
  assert.deepStrictEqual(comOverrideVazio.suppressionKeyFieldsOverride, [],
    "override '[]' tem de viajar como lista vazia — é a decisão de desligar os atributos neste vínculo");
  const [comOverrideLista] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0, suppressionKeyFieldsOverride: '["target"]' }], RULES, defsComChave);
  assert.deepStrictEqual(comOverrideLista.suppressionKeyFieldsOverride, ['target']);

  // Override ilegível não derruba a publicação nem inventa política: fica fora.
  const [ilegivel] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0, suppressionKeyFieldsOverride: '{' }], RULES, defsComChave);
  assert.ok(!('suppressionKeyFieldsOverride' in ilegivel), 'override ilegível vazou para a entrada');

  // A chave sai da versão CONGELADA, nunca da linha viva (mesmo regime do tipo).
  const linhaViva = new Map([['r-a', { ...RULES.get('r-a'), suppressionKeyFields: '["naoDeveriaValer"]' }]]);
  const [congelada] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }], linhaViva, DEFS);
  assert.ok(!('suppressionKeyFields' in congelada),
    'o snapshot leu a chave da linha viva — uma edição em rascunho mudaria a supressão sem publicar');

  assert.deepStrictEqual(OPTIONAL_BINDING_FIELDS, ['suppressionKeyFieldsOverride'],
    'OPTIONAL_BINDING_FIELDS é a lista fechada do que o vínculo congela SÓ quando presente');
});

check('TC-POL-6: `matchesOf` é a travessia — ordem do snapshot e `firstMatchWins`', () => {
  // A mesma função que o classificador usa no laço quente e que o `dryRunMatrix`
  // usa para simular. Se as duas travessias divergirem, a simulação mente.
  const casa = (v) => ({ ruleKey: v, predicate: { test: (ev) => ev.eventType === v } });
  const entries = [casa('a'), casa('b'), casa('c')];
  const ev = { eventType: 'a' };

  assert.deepStrictEqual(matchesOf(entries, false, ev).map((e) => e.ruleKey), ['a']);
  assert.deepStrictEqual(matchesOf(entries, false, { eventType: 'z' }).map((e) => e.ruleKey), [],
    'nenhuma entrada casa: a lista tem de vir vazia');

  // Duas entradas que casam o MESMO evento: sem firstMatchWins saem as duas, na
  // ordem do snapshot; com firstMatchWins sai só a primeira.
  const duas = [casa('a'), { ruleKey: 'a2', predicate: { test: (e) => e.eventType === 'a' } }, casa('c')];
  assert.deepStrictEqual(matchesOf(duas, false, ev).map((e) => e.ruleKey), ['a', 'a2'],
    'sem firstMatchWins, TODAS as entradas que casam entram, na ordem do snapshot');
  assert.deepStrictEqual(matchesOf(duas, true, ev).map((e) => e.ruleKey), ['a'],
    'com firstMatchWins, só a PRIMEIRA entrada material consome a vez');
});

check('TC-M: buildSnapshot é PURO — não muta os vínculos recebidos', () => {
  const bindings = [{ rule_ID: 'r-a', sortOrder: 0 }, { rule_ID: 'r-b', sortOrder: 1 }];
  const antes = JSON.stringify(bindings);
  buildSnapshot(bindings, RULES, DEFS);
  assert.strictEqual(JSON.stringify(bindings), antes, 'o array de vínculos foi reordenado/mexido in place');
});

// ── snapshotHash ─────────────────────────────────────────────────────────────

check('TC-M: snapshotHash é sha256 hex de 64 e determinístico para o MESMO estado', () => {
  const bindings = [{ rule_ID: 'r-b', sortOrder: 2 }, { rule_ID: 'r-a', sortOrder: 1 }];
  const h1 = snapshotHash(JSON.stringify(buildSnapshot(bindings, RULES, DEFS)));
  const h2 = snapshotHash(JSON.stringify(buildSnapshot([...bindings].reverse(), RULES, DEFS)));
  assert.match(h1, /^[0-9a-f]{64}$/, 'hash fora do contrato de String(64) do schema');
  assert.strictEqual(h1, h2, 'mesmo estado publicado duas vezes gerou hashes diferentes');
  assert.strictEqual(h1, crypto.createHash('sha256').update(JSON.stringify(buildSnapshot(bindings, RULES, DEFS)), 'utf8').digest('hex'),
    'o hash não é o sha256 do JSON — o recomputo do smoke de runtime (elo 5) não fecharia');
});

check('TC-M: qualquer mudança de CONTEÚDO muda o hash', () => {
  const base = JSON.stringify(buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }], RULES, DEFS));
  const h = snapshotHash(base);
  const variacoes = [
    [{ rule_ID: 'r-a', sortOrder: 1 }],                                   // ordem
    [{ rule_ID: 'r-a', sortOrder: 0, criticalityOverride: 'LOW' }],       // override
    [{ rule_ID: 'r-a', sortOrder: 0 }, { rule_ID: 'r-b', sortOrder: 1 }], // composição
  ];
  for (const v of variacoes) {
    assert.notStrictEqual(snapshotHash(JSON.stringify(buildSnapshot(v, RULES, DEFS))), h,
      `mudança não alterou o hash: ${JSON.stringify(v)}`);
  }
  // Regra republicada com definition nova → hash novo (o elo do TC-M3).
  const defsNovas = new Map(DEFS);
  defsNovas.set('r-a', '{"field":"eventType","operator":"EQ","value":"a-EDITADO","sources":[]}');
  assert.notStrictEqual(snapshotHash(JSON.stringify(buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }], RULES, defsNovas))), h);
});

check('TC-M: snapshotHash aceita string crua sem lançar (entrada não-JSON)', () => {
  assert.strictEqual(snapshotHash('x').length, 64);
  assert.strictEqual(snapshotHash('[]'), snapshotHash('[]'));
});

// ── parseSnapshot: tolerância ────────────────────────────────────────────────

check('TC-M: parseSnapshot devolve [] + warn em JSON inválido (matriz não derruba a varredura)', () => {
  const warns = [];
  const logger = { warn: (m) => warns.push(String(m)) };
  const out = parseSnapshot({ matrix_ID: 'm1', version: 3, snapshotRules: '[{"rule_ID":' }, logger);
  assert.deepStrictEqual(out, []);
  assert.strictEqual(warns.length, 1, 'snapshot corrompido tem de deixar rastro no log, não sumir');
  assert.match(warns[0], /m1/, 'o warn precisa identificar a matriz para o operador achar a linha');
});

check('TC-M: parseSnapshot — ausências e shapes não-array viram [] em silêncio', () => {
  const mudo = { warn: () => { throw new Error('não devia avisar para ausência de snapshot'); } };
  assert.deepStrictEqual(parseSnapshot(null, mudo), []);
  assert.deepStrictEqual(parseSnapshot({}, mudo), []);
  assert.deepStrictEqual(parseSnapshot({ snapshotRules: '' }, mudo), []);
  // JSON válido mas não-array: parse não falha, então não há warn — só [].
  assert.deepStrictEqual(parseSnapshot({ snapshotRules: '{"rule_ID":"x"}' }), []);
  assert.deepStrictEqual(parseSnapshot({ snapshotRules: 'null' }), []);
});

check('TC-M: parseSnapshot devolve o array íntegro (ida e volta com buildSnapshot)', () => {
  const snap = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }, { rule_ID: 'r-c', sortOrder: 1 }], RULES, DEFS);
  const volta = parseSnapshot({ snapshotRules: JSON.stringify(snap) });
  assert.deepStrictEqual(volta, snap, 'o que o publish grava precisa ser exatamente o que o motor lê');
});

check('TC-M: parseSnapshot sem logger não explode (default console)', () => {
  const original = console.warn;
  console.warn = () => {};
  try { assert.deepStrictEqual(parseSnapshot({ snapshotRules: '{' }), []); }
  finally { console.warn = original; }
});

// ── effective*(): override do vínculo vence o do catálogo ────────────────────

check('TC-M8: effectiveCriticality — override vence; ausente cai na regra; nada cai em MEDIUM', () => {
  assert.strictEqual(effectiveCriticality({ criticality: 'HIGH', criticalityOverride: 'LOW' }), 'LOW');
  assert.strictEqual(effectiveCriticality({ criticality: 'HIGH', criticalityOverride: null }), 'HIGH');
  assert.strictEqual(effectiveCriticality({ criticality: 'HIGH' }), 'HIGH');
  assert.strictEqual(effectiveCriticality({}), 'MEDIUM');
});

check('TC-M8: effectiveNotify — `false` do override é decisão, não ausência', () => {
  // O caso que um `||` derrubaria: o cliente calou a regra NESTA matriz.
  assert.strictEqual(effectiveNotify({ notify: true, notifyOverride: false }), false);
  assert.strictEqual(effectiveNotify({ notify: false, notifyOverride: true }), true, 'override também LIGA o aviso');
  assert.strictEqual(effectiveNotify({ notify: true, notifyOverride: null }), true);
  assert.strictEqual(effectiveNotify({ notify: false, notifyOverride: null }), false);
  assert.strictEqual(effectiveNotify({ notify: false }), false);
  assert.strictEqual(effectiveNotify({}), true, 'sem informação nenhuma, o padrão do produto é notificar');
});

check('TC-M8: effectiveCooldownMinutes — override 0 é janela válida (nunca vira o default)', () => {
  // 0 significa "sem supressão"; um `??` trocado por `||` transformaria isso em
  // 60 minutos de silêncio que o cliente não pediu.
  assert.strictEqual(effectiveCooldownMinutes({ cooldownMinutes: 30, cooldownMinutesOverride: 0 }), 0);
  assert.strictEqual(effectiveCooldownMinutes({ cooldownMinutes: 30, cooldownMinutesOverride: 5 }), 5);
  assert.strictEqual(effectiveCooldownMinutes({ cooldownMinutes: 30, cooldownMinutesOverride: null }), 30);
  assert.strictEqual(effectiveCooldownMinutes({ cooldownMinutes: 0 }), 0);
  assert.strictEqual(effectiveCooldownMinutes({}), 60);
  assert.ok(Number.isFinite(effectiveCooldownMinutes({ cooldownMinutes: '45' })), 'string do banco tem de virar número');
  assert.strictEqual(effectiveCooldownMinutes({ cooldownMinutes: '45' }), 45);
});

check('TC-M8: os três effective*() leem a MESMA entrada que buildSnapshot produz', () => {
  // Paridade de shape: se o builder renomear um campo, este caso denuncia antes
  // de o motor passar a aplicar silenciosamente o valor do catálogo.
  const [entry] = buildSnapshot(
    [{ rule_ID: 'r-a', sortOrder: 0, criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0 }],
    RULES, DEFS
  );
  assert.strictEqual(effectiveCriticality(entry), 'LOW');
  assert.strictEqual(effectiveNotify(entry), false);
  assert.strictEqual(effectiveCooldownMinutes(entry), 0);

  const [semOverride] = buildSnapshot([{ rule_ID: 'r-a', sortOrder: 0 }], RULES, DEFS);
  assert.strictEqual(effectiveCriticality(semOverride), 'HIGH');
  assert.strictEqual(effectiveNotify(semOverride), true);
  assert.strictEqual(effectiveCooldownMinutes(semOverride), 30);
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
