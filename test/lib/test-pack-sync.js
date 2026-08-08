#!/usr/bin/env node
'use strict';

// TC-F5-4/5/6 — units do ciclo de vida do conteúdo managed (ADR-0022).
//
// O que se prova aqui, sem banco: a DECISÃO do sync (`syncPlan` é pura) —
// conteúdo da MAV é sobrescrito, estado do cliente é preservado, cópia do
// cliente é intocada, regra que saiu do catálogo é desativada (nunca apagada),
// e sync sem mudança real não gera trabalho (não polui a trilha de auditoria).
//
// O guard por dimensão (403) e a cópia com proveniência são exercitados na
// integração (test-notify-pipeline.js), onde há service e banco.

const assert = require('node:assert');
const packs = require('../../srv/lib/content-packs.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

/** Pack de catálogo mínimo e válido (compilável pelo avaliador). */
const packV2 = {
  packId: 'p1', name: 'Pack de teste', area: 'SECURITY', version: '2.0.0',
  baselineProtected: true,
  rules: [
    { name: 'R1', field: 'eventType', operator: 'EQ', value: 'novo.valor', criticality: 'HIGH', cooldownMinutes: 30, notify: true },
    { name: 'R2', field: 'eventType', operator: 'IN_LIST', value: ['a.b', 'c.d'], criticality: 'MEDIUM' },
    { name: 'R3-nova', field: 'actorId', operator: 'IS_SET', criticality: 'LOW' },
  ],
};

/** Estado instalado no tenant (v1): R1 com conteúdo velho e estado mexido pelo cliente. */
const instaladas = () => ([
  { ID: 'r1', name: 'R1', origin: 'PACK', enabled: false, notify: false, cooldownMinutes: 999,
    field: 'eventType', operator: 'EQ', value: 'valor.velho', criticality: 'MEDIUM' },
  { ID: 'r2', name: 'R2', origin: 'PACK', enabled: true, notify: true, cooldownMinutes: 60,
    field: 'eventType', operator: 'IN_LIST', value: '["a.b","c.d"]', criticality: 'MEDIUM' },
  { ID: 'r9', name: 'R9-removida', origin: 'PACK', enabled: true,
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 'LOW' },
  { ID: 'u1', name: 'Cópia — R1', origin: 'USER', enabled: true,
    field: 'eventType', operator: 'EQ', value: 'meu.valor', criticality: 'CRITICAL' },
]);

check('TC-F5-4: conteúdo divergente entra no plano; idêntico NÃO entra', () => {
  const plan = packs.syncPlan(packV2, instaladas());
  const nomes = plan.toUpdate.map((u) => u.name);
  assert.deepStrictEqual(nomes, ['R1'], `esperava só R1 no toUpdate, veio ${JSON.stringify(nomes)}`);
  assert.strictEqual(plan.toUpdate[0].content.value, 'novo.valor');
  assert.strictEqual(plan.toUpdate[0].content.criticality, 'HIGH');
  // R2 é idêntica (array do catálogo × string no banco) — normalização evita
  // republicar versão igual a cada tick.
  assert.ok(!nomes.includes('R2'), 'R2 idêntica não deveria entrar no plano');
});

check('TC-F5-4: estado do cliente NUNCA entra no plano (só CONTENT_FIELDS)', () => {
  const plan = packs.syncPlan(packV2, instaladas());
  const campos = Object.keys(plan.toUpdate[0].content);
  for (const proibido of ['enabled', 'notify', 'cooldownMinutes']) {
    assert.ok(!campos.includes(proibido), `'${proibido}' é estado do cliente e vazou para o plano`);
  }
  assert.deepStrictEqual(campos.sort(), ['criticality', 'field', 'operator', 'value']);
});

check('TC-F5-4b: contentOf DESCARTA estado mesmo quando presente na entrada (mutação M4)', () => {
  // A guarda real está aqui: no plano acima o catálogo simplesmente não traz
  // `enabled`, então o filtro nunca era exercido. Com o campo PRESENTE, um
  // `contentOf` frouxo o carregaria para o UPDATE e o sync sobrescreveria a
  // escolha do cliente no primeiro deploy de pack.
  const comEstado = {
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 'HIGH',
    enabled: true, notify: false, cooldownMinutes: 5, name: 'R', description: 'd',
  };
  assert.deepStrictEqual(
    Object.keys(packs.contentOf(comEstado)).sort(),
    ['criticality', 'field', 'operator', 'value'],
    'contentOf deixou passar campo que é do cliente (ou metadado) — ADR-0022 violado'
  );
});

check('TC-F5-4: regra nova do catálogo é criada', () => {
  const plan = packs.syncPlan(packV2, instaladas());
  assert.deepStrictEqual(plan.toCreate.map((r) => r.name), ['R3-nova']);
});

check('TC-F5-4: regra que saiu do catálogo é DESATIVADA (nunca deletada)', () => {
  const plan = packs.syncPlan(packV2, instaladas());
  assert.deepStrictEqual(plan.toDeactivate.map((r) => r.name), ['R9-removida']);
  assert.ok(!('toDelete' in plan), 'o plano não pode ter caminho de deleção — achados apontam para a regra');
});

check('TC-F5-6: cópia do cliente (origin USER) é INTOCADA pelo sync', () => {
  const plan = packs.syncPlan(packV2, instaladas());
  const todas = [...plan.toUpdate, ...plan.toDeactivate].map((r) => r.name);
  assert.ok(!todas.some((n) => n.startsWith('Cópia')), 'cópia do cliente entrou no plano de sync');
});

check('TC-F5-4: 2º sync sobre o estado já atualizado não gera trabalho (idempotente)', () => {
  const jaAtualizadas = [
    { ID: 'r1', name: 'R1', origin: 'PACK', enabled: false, field: 'eventType', operator: 'EQ', value: 'novo.valor', criticality: 'HIGH' },
    { ID: 'r2', name: 'R2', origin: 'PACK', enabled: true, field: 'eventType', operator: 'IN_LIST', value: '["a.b","c.d"]', criticality: 'MEDIUM' },
    { ID: 'r3', name: 'R3-nova', origin: 'PACK', enabled: true, field: 'actorId', operator: 'IS_SET', value: null, criticality: 'LOW' },
  ];
  const plan = packs.syncPlan(packV2, jaAtualizadas);
  assert.deepStrictEqual(
    { u: plan.toUpdate.length, c: plan.toCreate.length, d: plan.toDeactivate.length },
    { u: 0, c: 0, d: 0 },
    'sync repetido gerou trabalho — poluiria a trilha com versões idênticas'
  );
});

check('TC-F5-5: CONTENT_FIELDS é a fonte única da dimensão conteúdo', () => {
  assert.deepStrictEqual(packs.CONTENT_FIELDS, ['field', 'operator', 'value', 'criticality']);
  // O guard do service e o sync leem a MESMA lista — se alguém adicionar um
  // campo de conteúdo só num dos lados, este teste denuncia.
  const svc = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../srv/service.js'), 'utf8');
  assert.match(svc, /CONTENT_FIELDS/, 'o guard do service não usa CONTENT_FIELDS');
  assert.ok(!/\['field',\s*'operator',\s*'value',\s*'criticality'\]/.test(svc),
    'service.js duplica a lista de campos de conteúdo em vez de importar CONTENT_FIELDS');
});

check('TC-F5-4: pack inválido não gera plano (falha alto antes de escrever)', () => {
  assert.throws(() => packs.syncPlan({ packId: 'x', name: 'x', area: 'SECURITY', version: '1', rules: [] }, []),
    (e) => e.code === 'content_pack_invalid');
});

check('normalizeValue: array do catálogo vira JSON string (comparável ao banco)', () => {
  assert.strictEqual(packs.normalizeValue(['a', 'b']), '["a","b"]');
  assert.strictEqual(packs.normalizeValue('texto'), 'texto');
  assert.strictEqual(packs.normalizeValue(undefined), null);
});

// ── Conferência do catálogo real (o bump que corrige o tenant DEV) ──────────

check('baseline foi bumpado para 1.0.1 com a correção service-binding (F4/F5)', () => {
  packs._resetCache();
  const pack = packs.byId('btp-audit-baseline');
  assert.ok(pack, 'pack baseline sumiu do catálogo');
  assert.strictEqual(pack.version, '1.0.1', 'sem bump de versão o pack-sync não propaga a correção');
  const regra = pack.rules.find((r) => /service key/i.test(r.name));
  assert.ok(regra, 'regra de service key não encontrada');
  assert.strictEqual(regra.value, 'service-binding',
    'a regra continua casando um eventType que nenhuma fonte emite (defeito F5 da F4)');
});

process.exit(failures === 0 ? 0 : 1);
