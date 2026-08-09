#!/usr/bin/env node
'use strict';

// TC-F5-4/5/6 + TC-B5/TC-B6 — units do ciclo de vida do conteúdo managed
// (ADR-0022) e do casamento por `ruleKey` (P5).
//
// O que se prova aqui, sem banco: a DECISÃO do sync (`syncPlan` é pura) —
// conteúdo da MAV é sobrescrito, estado do cliente é preservado, cópia do
// cliente é intocada, regra que saiu do catálogo é desativada (nunca apagada),
// e sync sem mudança real não gera trabalho (não polui a trilha de auditoria).
//
// Discriminador da mutação (ETAPA 6 do PROMPT):
//   M-B3 (syncPlan casar por `name` mesmo com `ruleKey`) → 'TC-B5 …' FALHA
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
    { ruleKey: 'k1', name: 'R1', field: 'eventType', operator: 'EQ', value: 'novo.valor', criticality: 'HIGH', cooldownMinutes: 30, notify: true },
    { ruleKey: 'k2', name: 'R2', field: 'eventType', operator: 'IN_LIST', value: ['a.b', 'c.d'], criticality: 'MEDIUM' },
    { ruleKey: 'k3', name: 'R3-nova', field: 'actorId', operator: 'IS_SET', criticality: 'LOW' },
  ],
};

/** Estado instalado no tenant (v1): R1 com conteúdo velho e estado mexido pelo cliente. */
const instaladas = () => ([
  { ID: 'r1', name: 'R1', ruleKey: 'k1', origin: 'PACK', enabled: false, notify: false, cooldownMinutes: 999,
    field: 'eventType', operator: 'EQ', value: 'valor.velho', criticality: 'MEDIUM' },
  { ID: 'r2', name: 'R2', ruleKey: 'k2', origin: 'PACK', enabled: true, notify: true, cooldownMinutes: 60,
    field: 'eventType', operator: 'IN_LIST', value: '["a.b","c.d"]', criticality: 'MEDIUM' },
  { ID: 'r9', name: 'R9-removida', ruleKey: 'k9', origin: 'PACK', enabled: true,
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 'LOW' },
  { ID: 'u1', name: 'Cópia — R1', ruleKey: 'k1', origin: 'USER', enabled: true,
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
    { ID: 'r1', name: 'R1', ruleKey: 'k1', origin: 'PACK', enabled: false, field: 'eventType', operator: 'EQ', value: 'novo.valor', criticality: 'HIGH' },
    { ID: 'r2', name: 'R2', ruleKey: 'k2', origin: 'PACK', enabled: true, field: 'eventType', operator: 'IN_LIST', value: '["a.b","c.d"]', criticality: 'MEDIUM' },
    { ID: 'r3', name: 'R3-nova', ruleKey: 'k3', origin: 'PACK', enabled: true, field: 'actorId', operator: 'IS_SET', value: null, criticality: 'LOW' },
  ];
  const plan = packs.syncPlan(packV2, jaAtualizadas);
  assert.deepStrictEqual(
    { u: plan.toUpdate.length, c: plan.toCreate.length, d: plan.toDeactivate.length, k: plan.toKey.length },
    { u: 0, c: 0, d: 0, k: 0 },
    'sync repetido gerou trabalho — poluiria a trilha com versões idênticas'
  );
});

// ── Ciclo de ativação e identidade estável (ETAPA 6 — Frente B) ─────────────

check('TC-B5: rename no catálogo com ruleKey estável = UPDATE; estado do cliente preservado', () => {
  // O CENÁRIO DA DT (DT-CTX-PACK-RULEKEY-01): a MAV renomeia a regra no
  // catálogo e o cliente tinha DESLIGADO essa regra. Casando por nome, o sync
  // criaria uma regra nova (ligada!) e desativaria a antiga — o cliente
  // voltaria a receber exatamente o que mandou calar.
  const renomeado = JSON.parse(JSON.stringify(packV2));
  renomeado.rules[0].name = 'R1 — nome novo do catálogo';
  const plan = packs.syncPlan(renomeado, instaladas());

  assert.deepStrictEqual(plan.toCreate.map((r) => r.name), ['R3-nova'],
    'a regra renomeada foi tratada como nova — casamento por nome regrediu (mutação M-B3)');
  assert.deepStrictEqual(plan.toDeactivate.map((r) => r.name), ['R9-removida'],
    'a regra renomeada foi desativada — o estado do cliente seria perdido');
  const upd = plan.toUpdate.find((u) => u.ID === 'r1');
  assert.ok(upd, 'a regra renomeada deveria entrar como UPDATE da instalada r1');
  assert.strictEqual(upd.content.value, 'novo.valor');
  assert.ok(!('enabled' in upd.content), 'o plano tocou o enabled — estado do cliente é intocável');
  assert.strictEqual(plan.toKey.length, 0, 'instalada JÁ tem chave: não há migração a fazer');
});

check('TC-B6: instalada sem ruleKey casa por nome UMA vez e a 2ª passada casa por chave', () => {
  const semChave = instaladas().map(({ ruleKey, ...r }) => r);   // estado pré-migração
  const p1 = packs.syncPlan(packV2, semChave);
  assert.deepStrictEqual(
    p1.toKey.map((k) => `${k.ID}:${k.ruleKey}`).sort(),
    ['r1:k1', 'r2:k2'],
    'a 1ª passada precisa devolver a gravação da chave para as instaladas casadas por nome'
  );
  assert.deepStrictEqual(p1.toCreate.map((r) => r.name), ['R3-nova'], 'casamento por nome falhou na migração');
  assert.deepStrictEqual(p1.toDeactivate.map((r) => r.name), ['R9-removida']);

  // 2ª passada: o pack-sync já gravou as chaves; agora o nome pode até mudar.
  const migradas = semChave.map((r) => ({ ...r, ruleKey: { R1: 'k1', R2: 'k2' }[r.name] }));
  const renomeado = JSON.parse(JSON.stringify(packV2));
  renomeado.rules[0].name = 'R1 — renomeada depois da migração';
  const p2 = packs.syncPlan(renomeado, migradas);
  assert.strictEqual(p2.toKey.length, 0, 'a migração deveria acontecer UMA vez só');
  assert.deepStrictEqual(p2.toCreate.map((r) => r.name), ['R3-nova'],
    'após migrada, a regra renomeada voltou a ser tratada como nova');
});

check('TC-B5b: guarda REDUNDANTE — syncPlan de pack origin USER devolve plano VAZIO', () => {
  // Defesa em profundidade, não o caminho de produção: `pack-sync.js:88` já dá
  // `continue` no pack `origin: USER` ANTES de chamar syncPlan (e a guarda de
  // produção quem prova é TC-B7, na integração). Esta aqui cobre o dia em que
  // alguém chamar a função pura direto.
  const plan = packs.syncPlan(packV2, instaladas(), { packId: 'user-abc', origin: 'USER' });
  assert.deepStrictEqual(
    { u: plan.toUpdate.length, c: plan.toCreate.length, d: plan.toDeactivate.length, k: plan.toKey.length },
    { u: 0, c: 0, d: 0, k: 0 },
    'o sync entrou num pack do cliente — conteúdo dele não é managed (ADR-0022)'
  );
});

check('TC-B5c: assertValid exige ruleKey presente e único', () => {
  const semKey = { packId: 'x', name: 'x', area: 'SECURITY', version: '1',
    rules: [{ name: 'A', field: 'f', operator: 'IS_SET' }] };
  assert.throws(() => packs.assertValid(semKey), (e) => e.code === 'content_pack_invalid' && /ruleKey/.test(e.detail),
    'pack sem ruleKey deveria ser recusado — o sync não teria identidade estável');

  const duplicado = { packId: 'x', name: 'x', area: 'SECURITY', version: '1',
    rules: [
      { ruleKey: 'dup', name: 'A', field: 'f', operator: 'IS_SET' },
      { ruleKey: 'dup', name: 'B', field: 'f', operator: 'IS_SET' },
    ] };
  assert.throws(() => packs.assertValid(duplicado), (e) => e.code === 'content_pack_invalid' && /duplicado/.test(e.detail));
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

check('baseline foi bumpado para 1.0.2 com ruleKey em todas as regras (Frente B)', () => {
  packs._resetCache();
  const pack = packs.byId('btp-audit-baseline');
  assert.ok(pack, 'pack baseline sumiu do catálogo');
  assert.strictEqual(pack.version, '1.0.2', 'sem bump de versão o pack-sync não propaga a chave aos tenants');
  const regra = pack.rules.find((r) => /service key/i.test(r.name));
  assert.ok(regra, 'regra de service key não encontrada');
  assert.strictEqual(regra.value, 'service-binding',
    'a regra continua casando um eventType que nenhuma fonte emite (defeito F5 da F4)');

  const chaves = pack.rules.map((r) => r.ruleKey);
  assert.ok(chaves.every((k) => typeof k === 'string' && k.length > 0), `regra sem ruleKey: ${chaves}`);
  assert.strictEqual(new Set(chaves).size, pack.rules.length, 'ruleKey repetido no catálogo real');
  assert.doesNotThrow(() => packs.assertValid(pack), 'o catálogo real precisa passar no assertValid novo');
});

process.exit(failures === 0 ? 0 : 1);
