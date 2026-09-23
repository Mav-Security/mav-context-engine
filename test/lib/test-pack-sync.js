#!/usr/bin/env node
'use strict';

// TC-F5-4/5/6 + TC-B5/TC-B6 + TC-M13/M14/M15/M20 — ciclo de vida do conteúdo
// managed (ADR-0022) e da MATRIZ GERENCIADA que o pack instala (ADR-0024).
//
// Duas metades, de propósito:
//
//   1. DECISÃO do sync (`syncPlan` é pura, sem banco) — conteúdo da MAV é
//      sobrescrito, estado do cliente é preservado, cópia do cliente é
//      intocada, regra que saiu do catálogo é desativada (nunca apagada), e
//      sync sem mudança real não gera trabalho (não polui a trilha).
//
//   2. APLICAÇÃO transacional (`ensureManagedMatrix`/`syncInstalledPacks`/
//      `syncManagedTemplate`) contra um sqlite `:memory:` REAL, com o schema
//      do produto deployado. Aqui não cabe stub: o que se prova é o estado que
//      fica GRAVADO (matriz inativa, v1 congelada, vínculo preservado) — um
//      duplo de banco só provaria que o duplo concorda com o teste. O pack
//      desta metade é o `harness-baseline` de `test/fixtures/packs/`, lido por
//      `packs._setPacksDir` no `main()`: reorganizar o conteúdo do produto não
//      reescreve TC-M13..M15.
//
// Discriminadores das mutações (ETAPA 6 do PROMPT):
//   M-B3 (syncPlan casar por `name` mesmo com `ruleKey`)  → 'TC-B5 …'  FALHA
//   M-M4 (ensureManagedMatrix criar a matriz ATIVA)       → 'TC-M13 …' e 'TC-M14 …' FALHAM
//   M-M6 (ensureManagedMatrix não publicar v1)            → 'TC-M14 …' FALHA
//   M-M8 (sync sobrescrever a linha CUSTOM do template)   → 'TC-M20 …' FALHA
//   M-M15 (matriz gerenciada criada com o nome CRU do     → 'TC-M13c …' FALHA
//          pack, ignorando a UNIQUE de `name`)
//
// O guard por dimensão (403), o ciclo pelo OData e a cópia com proveniência
// são exercitados na integração, onde há service.

const assert = require('node:assert');
const path = require('node:path');
const cds = require('@sap/cds');
const packs = require('../../srv/lib/content-packs.js');
const packSync = require('../../srv/lib/pack-sync.js');
const { snapshotHash } = require('../../srv/lib/matrices.js');
// Importado para provar "0 avaliações até ativar" pelo MESMO predicado que o
// motor usa — afirmar `active === false` provaria só a coluna, não o efeito.
const { loadEligibleMatrices } = require('../../srv/lib/classifier.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

async function checkAsync(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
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
  // `connectorType` é conteúdo (a regra declara de que fonte trata) e por isso
  // está SEMPRE no plano — inclusive como `null`, que é o que faz o diff
  // convergir a regra que herda o cabeçalho do pack.
  assert.deepStrictEqual(campos.sort(), ['connectorType', 'criticality', 'field', 'operator', 'value']);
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
    ['connectorType', 'criticality', 'field', 'operator', 'value'],
    'contentOf deixou passar campo que é do cliente (ou metadado) — ADR-0022 violado'
  );
});

check('TC-F5-4c: connectorType efetivo — a regra manda, o cabeçalho é o default', () => {
  const pack = { packId: 'p', name: 'P', area: 'SECURITY', version: '1', connectorType: 'AUDITLOG', rules: [] };
  // Sem pack, a linha do banco vale por si (é assim que o `before` do diff lê).
  assert.strictEqual(packs.effectiveConnectorType({ connectorType: 'CF_EVENTS' }), 'CF_EVENTS');
  assert.strictEqual(packs.effectiveConnectorType({}), null);
  // Com pack: herda o cabeçalho, e a declaração da regra vence.
  assert.strictEqual(packs.effectiveConnectorType({}, pack), 'AUDITLOG');
  assert.strictEqual(packs.effectiveConnectorType({ connectorType: 'CF_EVENTS' }, pack), 'CF_EVENTS');
  // Aparado: espaço de borda deixaria de casar por igualdade em todo consumidor.
  assert.strictEqual(packs.effectiveConnectorType({ connectorType: '  AUDITLOG  ' }), 'AUDITLOG');
  assert.strictEqual(packs.effectiveConnectorType({ connectorType: '   ' }), null);
});

check('TC-F5-4d: diff do connectorType converge UMA vez e depois é no-op', () => {
  const catalogo = {
    packId: 'p', name: 'P', area: 'SECURITY', version: '2', connectorType: 'AUDITLOG',
    rules: [{ ruleKey: 'k', name: 'R', field: 'eventType', operator: 'EQ', value: 'x', criticality: 'HIGH' }],
  };
  const instalada = (tipo) => ([{
    ID: 'r1', name: 'R', ruleKey: 'k', origin: 'PACK', enabled: true,
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 'HIGH', connectorType: tipo,
  }]);
  // 1ª passada: a regra herda o cabeçalho e a coluna ainda está vazia.
  const antes = packs.syncPlan(catalogo, instalada(null));
  assert.strictEqual(antes.toUpdate.length, 1, 'o default do cabeçalho não entrou no diff');
  assert.strictEqual(antes.toUpdate[0].content.connectorType, 'AUDITLOG');
  // 2ª passada: nada mudou de fato — sync que republica a cada tick polui a trilha.
  assert.strictEqual(packs.syncPlan(catalogo, instalada('AUDITLOG')).toUpdate.length, 0,
    'o sync voltou a "atualizar" uma regra idêntica — o default não está sendo resolvido dos dois lados');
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

check('TC-F5-6c: pack DESCONTINUADO desativa só as regras PACK — a linha USER com pack_packId fica fora do plano', () => {
  // O SELECT do pack-sync filtra só por pack_packId: uma linha USER criada com o
  // pack_packId do pack chega ao syncPlan, e o ramo do descontinuado não pode
  // desligá-la.
  const plan = packs.syncPlan({ ...packV2, deprecated: { replacedBy: ['p2'] } }, instaladas());
  assert.deepStrictEqual(plan.toDeactivate.map((r) => r.ID).sort(), ['r1', 'r2', 'r9'],
    `o descontinuado desativaria ${plan.toDeactivate.map((r) => r.ID).join(', ')}`);
  assert.ok(!plan.toDeactivate.some((r) => r.ID === 'u1'), 'o descontinuado desativaria a cópia do CLIENTE');
  assert.deepStrictEqual([plan.toCreate.length, plan.toUpdate.length, plan.toKey.length], [0, 0, 0],
    'o descontinuado criou, atualizou ou migrou regra');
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
  renomeado.rules[0].name = { en: 'R1 — new catalog name', pt: 'R1 — nome novo do catálogo' };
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
  renomeado.rules[0].name = { en: 'R1 — renamed after migration', pt: 'R1 — renomeada depois da migração' };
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
    rules: [{ name: 'A', field: 'eventType', operator: 'IS_SET' }] };
  assert.throws(() => packs.assertValid(semKey), (e) => e.code === 'content_pack_invalid' && /ruleKey/.test(e.detail),
    'pack sem ruleKey deveria ser recusado — o sync não teria identidade estável');

  const duplicado = { packId: 'x', name: 'x', area: 'SECURITY', version: '1',
    rules: [
      { ruleKey: 'dup', name: 'A', field: 'eventType', operator: 'IS_SET' },
      { ruleKey: 'dup', name: 'B', field: 'eventType', operator: 'IS_SET' },
    ] };
  assert.throws(() => packs.assertValid(duplicado), (e) => e.code === 'content_pack_invalid' && /duplicado/.test(e.detail));
});

check('TC-F5-5: CONTENT_FIELDS é a fonte única da dimensão conteúdo', () => {
  assert.deepStrictEqual(packs.CONTENT_FIELDS,
    ['field', 'operator', 'value', 'criticality', 'definition', 'connectorType', 'suppressionKeyFields']);
  // O guard do service e o sync leem a MESMA lista — se alguém adicionar um
  // campo de conteúdo só num dos lados, este teste denuncia.
  const svc = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../srv/service.js'), 'utf8');
  assert.match(svc, /CONTENT_FIELDS/, 'o guard do service não usa CONTENT_FIELDS');
  assert.ok(!/\['field',\s*'operator',\s*'value',\s*'criticality'\]/.test(svc),
    'service.js duplica a lista de campos de conteúdo em vez de importar CONTENT_FIELDS');
});

check('TC-F5-5b: o SELECT do sync traz TODA a dimensão conteúdo', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../srv/lib/pack-sync.js'), 'utf8');
  // Coluna de conteúdo que falte no SELECT das regras instaladas chega ao diff
  // como `undefined` e o campo aparece como "mudado" em TODA passada: o sync
  // republica versões idênticas para sempre, e a trilha de auditoria vira ruído.
  // O caso é estrutural de propósito — o pack real do harness abaixo não tem
  // regra de árvore, então nenhum caso funcional daqui discriminaria a falta de
  // `definition`.
  const linha = src.split('\n').find((l) => /\.columns\(.*'ruleKey'.*'origin'/.test(l));
  assert.ok(linha, 'o SELECT de regras instaladas do sync mudou de forma — reveja este teste');
  for (const campo of packs.CONTENT_FIELDS) {
    assert.ok(linha.includes(`'${campo}'`),
      `o SELECT do sync não traz '${campo}' — diff eterno nesse campo`);
  }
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

check('baseline descontinuada em 2.0.0, substituída pelas 4 áreas, com ruleKey em todas as regras', () => {
  packs._resetCache();
  const pack = packs.byId('btp-audit-baseline');
  assert.ok(pack, 'pack baseline sumiu do catálogo');
  assert.strictEqual(pack.version, '2.0.0', 'sem bump de versão o pack-sync não esvazia a baseline dos tenants');
  assert.deepStrictEqual(pack.deprecated?.replacedBy,
    ['btp-auditlog-identity', 'btp-auditlog-security', 'btp-auditlog-compliance', 'btp-auditlog-platform'],
    'a baseline descontinuada não aponta para as 4 áreas — o 409 do install devolveria o destino errado');
  // O catálogo é bilíngue; o canônico que o banco grava é o en ([ADR-0032]).
  const regra = pack.rules.find((r) => /service key/i.test(packs.canonicalText(r.name)));
  assert.ok(regra, 'regra de service key não encontrada');
  assert.strictEqual(regra.value, 'service-binding',
    'a regra continua casando um eventType que nenhuma fonte emite (defeito F5 da F4)');

  const chaves = pack.rules.map((r) => r.ruleKey);
  assert.ok(chaves.every((k) => typeof k === 'string' && k.length > 0), `regra sem ruleKey: ${chaves}`);
  assert.strictEqual(new Set(chaves).size, pack.rules.length, 'ruleKey repetido no catálogo real');
  assert.doesNotThrow(() => packs.assertValid(pack), 'o catálogo real precisa passar no assertValid novo');
});

// ═══════════════════════════════════════════════════════════════════════════
// APLICAÇÃO — matriz gerenciada e template contra um banco REAL (ADR-0024/0025)
// ═══════════════════════════════════════════════════════════════════════════

const ROOT = path.resolve(__dirname, '..', '..');
const E = {
  rules: 'mav.context.Rules',
  ruleVersions: 'mav.context.RuleVersions',
  packs: 'mav.context.ContentPacks',
  matrices: 'mav.context.RuleMatrices',
  bindings: 'mav.context.MatrixRules',
  versions: 'mav.context.MatrixVersions',
  scopes: 'mav.context.MatrixSources',
  targets: 'mav.context.MatrixNotificationTargets',
  templates: 'mav.context.NotificationTemplates',
  findings: 'mav.context.Findings',
  cooldowns: 'mav.context.CooldownStates',
};

/** Logger mudo que ainda deixa os avisos inspecionáveis. */
function silentLogger() {
  const warns = [];
  const infos = [];
  return { warns, infos, info: (...a) => infos.push(a.join(' ')), warn: (...a) => warns.push(a.join(' ')) };
}

/**
 * `cds.root` é fixado no repositório porque a suíte também roda por caminho
 * absoluto (o runner faz `node <arquivo>`): sem isso o cds procuraria o modelo
 * a partir do cwd de quem chamou.
 */
async function bootDb() {
  cds.root = ROOT;
  const db = await cds.connect.to('db', { kind: 'sqlite', credentials: { url: ':memory:' } });
  await cds.deploy(path.join(ROOT, 'db')).to(db);
  cds.model = db.model;          // sem isso o CQN roda sem modelo e degrada em silêncio
  return db;
}

/** Zera o que cada caso semeia — `cds.connect.to('db')` devolve SEMPRE a mesma conexão. */
async function reset(db) {
  const { DELETE } = cds.ql;
  for (const entity of [
    E.findings, E.cooldowns, E.versions, E.bindings, E.scopes, E.targets,
    E.ruleVersions, E.rules, E.packs, E.matrices, E.templates,
  ]) await db.run(DELETE.from(entity));
}

const NOW = '2026-08-08T10:00:00.000Z';
const CATALOG = () => packs.byId('harness-baseline');
/** ruleKey → posição editorial no arquivo do pack (a ordem que vira `sortOrder`). */
const catalogKeys = () => CATALOG().rules.map((r) => r.ruleKey);

/**
 * Semeia uma regra de pack como o `installContentPack` a deixa: publicada na v1
 * (`currentVersionNo` + `RuleVersions`), senão ela ficaria FORA do snapshot.
 */
async function seedRule(db, spec) {
  const { INSERT } = cds.ql;
  const ID = spec.ID || cds.utils.uuid();
  const value = packs.normalizeValue(spec.value);
  await db.run(INSERT.into(E.rules).entries({
    ID,
    name: spec.name,
    field: spec.field ?? 'eventType',
    operator: spec.operator ?? 'EQ',
    value,
    criticality: spec.criticality ?? 'MEDIUM',
    cooldownMinutes: spec.cooldownMinutes ?? 60,
    notify: spec.notify !== false,
    enabled: spec.enabled !== false,
    origin: 'PACK',
    baselineProtected: true,
    pack_packId: spec.packId,
    ruleKey: spec.ruleKey,
    currentVersionNo: 1,
  }));
  await db.run(INSERT.into(E.ruleVersions).entries({
    rule_ID: ID,
    versionNo: 1,
    definition: JSON.stringify({
      field: spec.field ?? 'eventType', operator: spec.operator ?? 'EQ', value,
      criticality: spec.criticality ?? 'MEDIUM', cooldownMinutes: spec.cooldownMinutes ?? 60,
      notify: spec.notify !== false, sources: [],
    }),
    publishedAt: NOW, publishedBy: 'pack-install', origin: 'PACK',
    note: `pack ${spec.packId} v1`,
  }));
  return ID;
}

/** Linha de `ContentPacks` — o registro de instalação (sem matriz, como no pré-ADR-0024). */
async function seedInstalledPack(db, { version, matrixId = null } = {}) {
  const { INSERT } = cds.ql;
  const pack = CATALOG();
  await db.run(INSERT.into(E.packs).entries({
    packId: pack.packId, name: pack.name, area: pack.area,
    version: version ?? pack.version, baselineProtected: true,
    installedAt: NOW, installedBy: 'tester', rulesCreated: pack.rules.length,
    matrix_ID: matrixId,
  }));
}

async function main() {
  // Catálogo da APLICAÇÃO: a fixture do harness (PLAN §3.8). A metade DECISÃO
  // já rodou acima, no nível do módulo, sobre packs inline e o catálogo real.
  packs._setPacksDir(path.join(ROOT, 'test', 'fixtures', 'packs'));
  const db = await bootDb();
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const pack = CATALOG();

  // ── TC-M13 — install: matriz MAV publicada v1 e INATIVA ───────────────────
  await checkAsync('TC-M13: install cria matriz MAV publicada v1 INATIVA, vínculos na ordem do catálogo', async () => {
    await reset(db);
    const log = silentLogger();
    const idByKey = new Map();
    // Inseridas na ordem INVERSA do catálogo: se o `sortOrder` viesse da ordem
    // de leitura do banco, o caso passaria por acidente.
    for (const r of [...pack.rules].reverse()) {
      idByKey.set(r.ruleKey, await seedRule(db, { ...r, packId: pack.packId }));
    }
    await seedInstalledPack(db, {});

    const res = await packSync.ensureManagedMatrix(db, cds, pack, { now: NOW, by: 'pack-install', logger: log });
    assert.strictEqual(res.created, true, 'a instalação precisa CRIAR a matriz');

    const m = await db.run(SELECT.one.from(E.matrices).where({ ID: res.matrixId }));
    assert.strictEqual(m.origin, 'MAV', 'a matriz do pack é gerenciada — o sync é dono da composição dela');
    assert.strictEqual(m.baselineProtected, true, 'baselineProtected do pack não chegou à matriz');
    // [ADR-0032]: o banco é monolíngue em en; o catálogo carrega {pt,en}.
    assert.strictEqual(m.name, packs.canonicalText(pack.name));
    assert.strictEqual(m.status, 'published');
    assert.strictEqual(m.publishedVersion, 1);
    assert.strictEqual(m.draftVersion, null);
    assert.strictEqual(m.publishedBy, 'pack-install', 'a trilha tem de dizer que quem publicou foi a instalação');
    assert.strictEqual(m.active, false,
      'a matriz gerenciada nasceu ATIVA — P3/ADR-0024: ativar é sempre ato do cliente (mutação M-M4)');
    assert.strictEqual(m.activeChangedBy, null, 'nasceu inativa: não existe trilha de ativação a registrar');

    // `sortOrder` = posição editorial no arquivo do pack (com firstMatchWins é
    // ela que decide QUEM vence).
    const binds = await db.run(SELECT.from(E.bindings).where({ matrix_ID: res.matrixId }).orderBy('sortOrder'));
    assert.deepStrictEqual(
      binds.map((b) => [...idByKey.entries()].find(([, id]) => id === b.rule_ID)?.[0]),
      catalogKeys(),
      'os vínculos não seguiram a ordem do catálogo'
    );
    assert.deepStrictEqual(binds.map((b) => b.sortOrder), catalogKeys().map((_, i) => i));
    assert.ok(binds.every((b) => b.enabled === true && b.criticalityOverride === null),
      'o vínculo nasce sem override e habilitado — os valores sugeridos são os do catálogo');

    const versions = await db.run(SELECT.from(E.versions).where({ matrix_ID: res.matrixId }));
    assert.strictEqual(versions.length, 1, 'a instalação publica UMA versão');
    const [v1] = versions;
    assert.strictEqual(v1.version, 1);
    assert.strictEqual(v1.publishedBy, 'pack-install');
    assert.match(v1.snapshotHash, /^[0-9a-f]{64}$/);
    assert.strictEqual(v1.snapshotHash, snapshotHash(v1.snapshotRules),
      'o hash gravado não é o sha256 do snapshot — o elo 5 do runtime não fecharia');
    assert.deepStrictEqual(JSON.parse(v1.snapshotRules).map((e) => e.ruleKey), catalogKeys(),
      'o snapshot congelado saiu fora da ordem do catálogo');

    const cp = await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }));
    assert.strictEqual(cp.matrix_ID, res.matrixId, 'o registro de instalação não ficou ligado à matriz');
    assert.strictEqual(log.warns.length, 0, `install limpo não devia avisar nada: ${log.warns.join(' | ')}`);

    // O que "inativa" SIGNIFICA: o motor não enxerga a matriz.
    const sourceId = cds.utils.uuid();
    assert.deepStrictEqual(await loadEligibleMatrices(db, cds, sourceId, log), [],
      '0 avaliações até ativar: matriz publicada porém INATIVA não pode chegar ao motor (mutação M-M4)');

    // Ativação explícita — em teste e no DEV ela é ato do setup, nunca do código.
    await db.run(UPDATE(E.matrices).set({ active: true, activeChangedBy: 'tester', activeChangedAt: NOW }).where({ ID: res.matrixId }));
    const elegiveis = await loadEligibleMatrices(db, cds, sourceId, log);
    assert.strictEqual(elegiveis.length, 1, 'ativada, a matriz passa a ser elegível');
    assert.strictEqual(elegiveis[0].entries.length, pack.rules.length,
      'todas as regras publicadas do pack precisam chegar ao motor pelo snapshot');
    assert.strictEqual(elegiveis[0].version, 1);
  });

  await checkAsync('TC-M13b: 2ª chamada é idempotente — pack com matriz não ganha outra', async () => {
    const cp = await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }));
    const log = silentLogger();
    const again = await packSync.ensureManagedMatrix(db, cds, cp, { now: NOW, by: 'pack-install', logger: log });
    assert.strictEqual(again.created, false);
    assert.strictEqual(again.matrixId, cp.matrix_ID);
    assert.strictEqual((await db.run(SELECT.from(E.matrices))).length, 1, 'a 2ª passada criou matriz duplicada');
    assert.strictEqual((await db.run(SELECT.from(E.versions))).length, 1, 'a 2ª passada republicou sem motivo');
  });

  await checkAsync('TC-M13c: nome do pack já tomado por matriz do cliente → sufixo, nunca UNIQUE crua', async () => {
    await reset(db);
    const log = silentLogger();
    for (const r of pack.rules) await seedRule(db, { ...r, packId: pack.packId });
    await seedInstalledPack(db, {});
    // Matriz do CLIENTE com o nome do pack. `RuleMatrices.name` é
    // `@assert.unique`: sem tratar a colisão, o INSERT da matriz gerenciada
    // estoura o erro CRU do driver — no install o cliente receberia um 500 fora
    // do envelope de erro, e na MIGRAÇÃO automática a exceção derrubaria a
    // passada INTEIRA da política (os packs seguintes nunca sincronizariam).
    await db.run(INSERT.into(E.matrices).entries({
      ID: cds.utils.uuid(), name: packs.canonicalText(pack.name), active: false, status: 'draft', origin: 'USER',
    }));

    const res = await packSync.ensureManagedMatrix(db, cds, pack, { now: NOW, by: 'pack-install', logger: log });
    assert.strictEqual(res.created, true, 'a colisão de nome impediu a criação da matriz gerenciada');

    const m = await db.run(SELECT.one.from(E.matrices).where({ ID: res.matrixId }));
    assert.notStrictEqual(m.name, packs.canonicalText(pack.name), 'duas matrizes com o mesmo nome — a UNIQUE do modelo não permite');
    assert.match(m.name, /\(2\)$/, `esperava sufixo de desambiguação, veio '${m.name}'`);
    assert.strictEqual(m.origin, 'MAV');
    assert.strictEqual(m.publishedVersion, 1, 'a matriz renomeada precisa nascer publicada como qualquer outra');
    assert.strictEqual(
      (await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }))).matrix_ID, res.matrixId,
      'o registro de instalação não ficou ligado à matriz renomeada'
    );
    assert.ok(log.warns.some((w) => /já pertence a outra matriz/.test(w)),
      `renomear em silêncio esconde a colisão do operador: ${log.warns.join(' | ')}`);
  });

  // ── TC-M14 — migração automática do pack pré-ADR-0024 ─────────────────────
  await checkAsync('TC-M14: pack SEM matriz ganha a dele no 1º pack-sync (publicada, INATIVA)', async () => {
    await reset(db);
    const log = silentLogger();
    for (const r of pack.rules) await seedRule(db, { ...r, packId: pack.packId });
    // Conteúdo JÁ em dia (version == catálogo): é o estado real do tenant DEV
    // antes deste modelo — a checagem de versão não pode abortar antes da matriz.
    await seedInstalledPack(db, { version: pack.version });

    const total = await packSync.syncInstalledPacks(db, { cds, logger: log, now: NOW });
    assert.strictEqual(total.matrices, 1, 'a migração não criou a matriz do pack instalado');
    assert.strictEqual(total.skipped, 1, 'conteúdo em dia continua sendo "skipped" — só a matriz é novidade');
    assert.strictEqual(total.packs, 0);

    const m = await db.run(SELECT.one.from(E.matrices));
    assert.strictEqual(m.origin, 'MAV');
    assert.strictEqual(m.status, 'published', 'a migração precisa deixar a matriz PUBLICADA (mutação M-M6)');
    assert.strictEqual(m.publishedVersion, 1, 'sem v1 publicada a matriz fica dormente para sempre (mutação M-M6)');
    assert.strictEqual(m.publishedBy, 'pack-sync-migration',
      'a trilha precisa distinguir migração de instalação');
    assert.strictEqual(m.active, false,
      'a migração ativou a matriz — a detecção voltaria sozinha após o deploy (mutação M-M4)');

    const v = await db.run(SELECT.from(E.versions).where({ matrix_ID: m.ID }));
    assert.strictEqual(v.length, 1, 'a migração não congelou snapshot nenhum (mutação M-M6)');
    assert.match(v[0].snapshotHash, /^[0-9a-f]{64}$/);
    assert.deepStrictEqual(JSON.parse(v[0].snapshotRules).map((e) => e.ruleKey), catalogKeys());

    const cp = await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }));
    assert.strictEqual(cp.matrix_ID, m.ID, 'a migração não ligou o pack à matriz — o 2º sync criaria outra');
    assert.deepStrictEqual(await loadEligibleMatrices(db, cds, cds.utils.uuid(), log), [],
      'após a migração a detecção PARA até o cliente ativar (P3 — elo 2 da cadeia de runtime)');
  });

  await checkAsync('TC-M14b: 2º pack-sync NÃO duplica matriz, vínculos nem versão', async () => {
    const log = silentLogger();
    const antes = await db.run(SELECT.one.from(E.matrices));
    const total = await packSync.syncInstalledPacks(db, { cds, logger: log, now: '2026-08-08T11:00:00.000Z' });
    assert.strictEqual(total.matrices, 0, 'o 2º sync criou matriz de novo');
    assert.strictEqual(total.republished, 0, 'sem mudança de catálogo não há o que republicar');

    assert.strictEqual((await db.run(SELECT.from(E.matrices))).length, 1);
    assert.strictEqual((await db.run(SELECT.from(E.versions))).length, 1);
    assert.strictEqual((await db.run(SELECT.from(E.bindings))).length, pack.rules.length,
      'os vínculos foram inseridos duas vezes');
    const depois = await db.run(SELECT.one.from(E.matrices));
    assert.strictEqual(depois.ID, antes.ID, 'a matriz trocou de identidade entre passadas');
    assert.strictEqual(depois.publishedVersion, 1, 'o 2º sync publicou uma versão sem novidade');
    assert.strictEqual(depois.active, false);
  });

  // ── TC-M15 — o sync respeita o estado operacional do cliente ──────────────
  await checkAsync('TC-M15: sync preserva active da matriz, enabled/overrides do vínculo e destinatários', async () => {
    await reset(db);
    const log = silentLogger();
    const [primeira, ...resto] = pack.rules;
    const ultima = resto[resto.length - 1];

    const idByKey = new Map();
    // A 1ª regra chega com conteúdo VELHO e renomeada no catálogo (o cenário do
    // TC-B5): o casamento é por `ruleKey`, então ela é UPDATE, nunca create+deactivate.
    idByKey.set(primeira.ruleKey, await seedRule(db, {
      ...primeira, packId: pack.packId,
      name: `${primeira.name} (rótulo antigo do tenant)`,
      value: 'valor.velho.do.tenant',
      enabled: false,                      // o cliente CALOU esta regra
    }));
    // A última do catálogo fica de fora: ela é a `toCreate` deste upgrade.
    for (const r of resto.slice(0, -1)) {
      idByKey.set(r.ruleKey, await seedRule(db, { ...r, packId: pack.packId }));
    }
    // Regra que saiu do catálogo — vira `toDeactivate` + vínculo removido.
    const extintaId = await seedRule(db, {
      packId: pack.packId, ruleKey: 'k-extinta', name: 'Regra extinta', value: 'x.y', enabled: true,
    });

    await seedInstalledPack(db, { version: '1.0.0' });            // anterior ao catálogo
    const inst = await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }));
    const { matrixId } = await packSync.ensureManagedMatrix(db, cds, inst, { now: NOW, by: 'pack-install', logger: log });

    // ESTADO DO CLIENTE, posto DEPOIS da instalação — é ele que tem de sobreviver.
    await db.run(UPDATE(E.matrices).set({ active: true, activeChangedBy: 'cliente', activeChangedAt: NOW }).where({ ID: matrixId }));
    await db.run(UPDATE(E.bindings)
      .set({ enabled: false, criticalityOverride: 'LOW', cooldownMinutesOverride: 5 })
      .where({ matrix_ID: matrixId, rule_ID: idByKey.get(primeira.ruleKey) }));
    await db.run(INSERT.into(E.targets).entries({
      ID: cds.utils.uuid(), matrix_ID: matrixId, address: 'seguranca@cliente.exemplo', enabled: true,
    }));

    const total = await packSync.syncInstalledPacks(db, { cds, logger: log, now: '2026-08-08T12:00:00.000Z' });
    assert.strictEqual(total.packs, 1, 'o pack desatualizado não entrou no sync');
    assert.strictEqual(total.republished, 1, 'catálogo mudou e a matriz não foi republicada — o motor não veria o conteúdo novo');
    assert.strictEqual(total.matrices, 0, 'a matriz já existia: nada a criar');

    const m = await db.run(SELECT.one.from(E.matrices).where({ ID: matrixId }));
    assert.strictEqual(m.active, true, 'o sync desligou a matriz do cliente — estado operacional é dele (ADR-0024 decisão 4)');
    assert.strictEqual(m.activeChangedBy, 'cliente', 'a trilha de ativação do cliente foi sobrescrita pelo sync');
    assert.strictEqual(m.publishedVersion, 2, 'republish tem de gerar versão NOVA (histórico denso)');
    assert.strictEqual(m.publishedBy, 'pack-sync');

    // Vínculo: os ajustes do cliente atravessam o upgrade intactos.
    const bindPrimeira = await db.run(SELECT.one.from(E.bindings)
      .where({ matrix_ID: matrixId, rule_ID: idByKey.get(primeira.ruleKey) }));
    assert.strictEqual(bindPrimeira.enabled, false, 'o sync religou um vínculo que o cliente havia desligado');
    assert.strictEqual(bindPrimeira.criticalityOverride, 'LOW', 'override de criticidade do cliente foi perdido');
    assert.strictEqual(bindPrimeira.cooldownMinutesOverride, 5, 'override de cooldown do cliente foi perdido');

    const targets = await db.run(SELECT.from(E.targets).where({ matrix_ID: matrixId }));
    assert.deepStrictEqual(targets.map((t) => `${t.address}:${t.enabled}`), ['seguranca@cliente.exemplo:true'],
      'o sync mexeu na lista de destinatários da matriz');

    // TC-B5 no banco: rename no catálogo NÃO recria a regra nem reseta o estado.
    const regra = await db.run(SELECT.one.from(E.rules).where({ ruleKey: primeira.ruleKey, pack_packId: pack.packId }));
    assert.strictEqual(regra.ID, idByKey.get(primeira.ruleKey), 'a regra renomeada foi recriada — o estado do cliente se perderia');
    assert.strictEqual(regra.enabled, false, 'a regra que o cliente desligou voltou ligada pelo sync');
    assert.strictEqual(regra.value, packs.normalizeValue(primeira.value), 'o CONTEÚDO da regra não foi atualizado pelo sync');
    assert.strictEqual(regra.currentVersionNo, 2, 'conteúdo novo precisa virar RuleVersion nova (auditoria local)');

    // Composição: entra a regra nova do catálogo, sai a que morreu.
    const bindings = await db.run(SELECT.from(E.bindings).where({ matrix_ID: matrixId }));
    const ruleById = new Map((await db.run(SELECT.from(E.rules))).map((r) => [r.ID, r]));
    const keysVinculadas = bindings.map((b) => ruleById.get(b.rule_ID)?.ruleKey).sort();
    assert.deepStrictEqual(keysVinculadas, [...catalogKeys()].sort(),
      'a composição da matriz não acompanhou o catálogo (nova sem vínculo ou extinta ainda vinculada)');
    assert.ok(!bindings.some((b) => b.rule_ID === extintaId), 'o vínculo da regra extinta não foi removido');
    assert.strictEqual((await db.run(SELECT.one.from(E.rules).where({ ID: extintaId }))).enabled, false,
      'regra que saiu do catálogo é DESATIVADA, nunca deletada');
    const novo = bindings.find((b) => ruleById.get(b.rule_ID)?.ruleKey === ultima.ruleKey);
    assert.strictEqual(novo.sortOrder, catalogKeys().indexOf(ultima.ruleKey),
      'o vínculo da regra nova entrou fora da posição editorial do catálogo');

    // O snapshot v2 reflete os overrides VIVOS e a composição nova.
    const v2 = await db.run(SELECT.one.from(E.versions).where({ matrix_ID: matrixId, version: 2 }));
    const snap = JSON.parse(v2.snapshotRules);
    const entrada = snap.find((e) => e.ruleKey === primeira.ruleKey);
    assert.strictEqual(entrada.criticalityOverride, 'LOW', 'o republish congelou o catálogo em vez do estado vivo do vínculo');
    assert.strictEqual(entrada.versionNo, 2, 'o snapshot novo continua apontando para a versão velha da regra');
    assert.ok(!snap.some((e) => e.ruleKey === 'k-extinta'), 'a regra extinta continua no snapshot publicado');
    assert.ok(snap.some((e) => e.ruleKey === ultima.ruleKey), 'a regra nova do catálogo não entrou no snapshot');
    assert.ok(!('enabled' in entrada), 'liveness vazou para o snapshot — desligar exigiria republicar');

    const cp = await db.run(SELECT.one.from(E.packs).where({ packId: pack.packId }));
    assert.strictEqual(cp.version, pack.version, 'a linha de instalação não avançou de versão');
  });

  // ── TC-M20 — template gerenciado (ADR-0025) ──────────────────────────────
  await checkAsync('TC-M20: sync semeia a linha MANAGED a partir do arquivo do produto', async () => {
    await reset(db);
    const log = silentLogger();
    const file = packSync.latestManagedTemplate();
    assert.ok(file, 'nenhum srv/templates/digest-email.v*.html — o digest ficaria sem moldura');
    assert.match(file.version, /^\d+(\.\d+)*$/, 'a versão sai do NOME do arquivo, e é ela que o sync compara');
    assert.match(file.html, /\{\{findingsRows\}\}/, 'o token obrigatório do ADR-0025 sumiu do template oficial');

    const first = await packSync.syncManagedTemplate(db, cds, { now: NOW, logger: log });
    assert.deepStrictEqual(first, { synced: true, version: file.version });
    const row = await db.run(SELECT.one.from(E.templates).where({ id: 'MANAGED' }));
    assert.strictEqual(row.html, file.html);
    assert.strictEqual(row.version, file.version);
    assert.strictEqual(row.lastSyncAt, NOW);

    // Mesma versão → nenhuma escrita (não polui `lastSyncAt` a cada tick).
    const again = await packSync.syncManagedTemplate(db, cds, { now: '2026-08-09T00:00:00.000Z', logger: log });
    assert.deepStrictEqual(again, { synced: false, version: file.version });
    const mesmo = await db.run(SELECT.one.from(E.templates).where({ id: 'MANAGED' }));
    assert.strictEqual(mesmo.lastSyncAt, NOW, 'sync sem novidade reescreveu a linha');
  });

  await checkAsync('TC-M20: bump de versão atualiza a MANAGED e NÃO toca a CUSTOM', async () => {
    await reset(db);
    const log = silentLogger();
    const file = packSync.latestManagedTemplate();

    // Estado do tenant: MANAGED atrasada (equivale ao arquivo ter sido bumpado)
    // e CUSTOM do cliente, que o sync não pode alcançar nem para "consertar".
    const CUSTOM_HTML = '<html><body>MEU TEMPLATE {{findingsRows}}</body></html>';
    await db.run(INSERT.into(E.templates).entries([
      { id: 'MANAGED', html: '<html>VERSAO ANTIGA {{findingsRows}}</html>', version: '0.0.1', lastSyncAt: '2026-01-01T00:00:00.000Z' },
      { id: 'CUSTOM', html: CUSTOM_HTML, version: null, lastSyncAt: null },
    ]));

    const res = await packSync.syncManagedTemplate(db, cds, { now: NOW, logger: log });
    assert.deepStrictEqual(res, { synced: true, version: file.version });

    const managed = await db.run(SELECT.one.from(E.templates).where({ id: 'MANAGED' }));
    assert.strictEqual(managed.version, file.version, 'a MANAGED não acompanhou o bump do arquivo');
    assert.strictEqual(managed.html, file.html);
    assert.strictEqual(managed.lastSyncAt, NOW);

    const custom = await db.run(SELECT.one.from(E.templates).where({ id: 'CUSTOM' }));
    assert.strictEqual(custom.html, CUSTOM_HTML,
      'o sync sobrescreveu o template do CLIENTE — a linha CUSTOM é intocável (mutação M-M8)');
    assert.strictEqual(custom.version, null, 'a versão do arquivo vazou para a linha CUSTOM (mutação M-M8)');
    assert.strictEqual(custom.lastSyncAt, null, 'o sync carimbou lastSyncAt na CUSTOM (mutação M-M8)');
  });

  await checkAsync('TC-M20b: o template viaja na mesma passada do pack-sync (tenant sem pack também)', async () => {
    await reset(db);
    const log = silentLogger();
    const total = await packSync.syncInstalledPacks(db, { cds, logger: log, now: NOW });
    assert.strictEqual(total.templateSynced, true, 'tenant sem pack instalado ficaria sem moldura para o digest');
    assert.ok(await db.run(SELECT.one.from(E.templates).where({ id: 'MANAGED' })));
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error(`FAIL  bootstrap do banco em memória: ${e.stack}`); process.exit(1); });
