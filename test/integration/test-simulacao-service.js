#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-POL-18..26 (master E2) — os DOIS CONTEXTOS DE SIMULAÇÃO e as portas de
// escrita da política, contra o serviço real (cds.test, contrato 0/42/FAIL).
//
// O que só ESTA suíte prova:
//   TC-POL-18 (TC-MRA-10) `dryRunRule` com amostra COLADA não lê `Events`
//   TC-POL-19             a simulação conta avisos e supressões pela política
//   TC-POL-20             `explain` sobre amostra colada, sem valores do evento
//   TC-POL-21 (TC-MRA-10) `dryRunMatrix` simula a versão PUBLICADA e não grava
//                         nada — as quatro contagens de estado ficam iguais
//   TC-POL-22 (TC-MRA-09) classificar × simular a matriz dão os MESMOS números
//   TC-POL-23             portas de recusa do `dryRunMatrix` (409/404/escopo/403)
//   TC-POL-24             as quatro portas que validam a chave de supressão
//   TC-POL-25             cópia de regra/matriz e restore preservam a política
//   TC-POL-26             a chave é CONTEÚDO de pack: instala e é imutável
//
// Discriminadores (mutações — ETAPA 6.2 do PROMPT):
//   M-POL-5  matchesOf sem firstMatchWins              → TC-POL-22
//   M-POL-8  dryRunMatrix lendo vínculo vivo           → TC-POL-21
//   M-POL-9  simularSupressao gravando no banco        → TC-POL-21
//   M-POL-10 teto da amostra colada não aplicado       → TC-POL-18
//   M-POL-11 before Rules sem validarChaveDeSupressao  → TC-POL-24
//   M-POL-12 buildDefinition sem a chave               → TC-POL-25
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const classifier = require('../../srv/lib/classifier.js');
const packs = require('../../srv/lib/content-packs.js');
const { publishMatrixVersion } = require('../../srv/lib/pack-sync.js');
const { buildDefinition } = require('../../srv/lib/rule-definition.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Rejeição esperada: devolve o erro para inspeção de code/mensagem. */
async function rejects(promise, expectedCode) {
  try {
    await promise;
  } catch (e) {
    const code = e.code ?? e.error?.code ?? e.reason?.code;
    assert.strictEqual(String(code), expectedCode, `esperava code '${expectedCode}', veio '${code}' (${e.message})`);
    return e;
  }
  throw new Error(`esperava rejeição '${expectedCode}', mas a chamada teve sucesso`);
}

(async () => {
  const cds = require('@sap/cds');
  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', R = 'mav.context.Rules', RV = 'mav.context.RuleVersions';
  const E = 'mav.context.Events', F = 'mav.context.Findings';
  const C = 'mav.context.CooldownStates', SUP = 'mav.context.SuppressionStates';
  const RM = 'mav.context.RuleMatrices', MR = 'mav.context.MatrixRules';
  const MV = 'mav.context.MatrixVersions', MS = 'mav.context.MatrixSources';
  const AGG = 'mav.context.AggregateStates', AGGC = 'mav.context.AggregateContributions';
  const CP = 'mav.context.ContentPacks';

  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));
  // Usuários REAIS do produto — `Privileged` passaria por cima das guardas.
  const viewer = new cds.User({ id: 'u-viewer-pol', roles: ['Viewer'] });
  const admin = new cds.User({ id: 'u-admin-pol', roles: ['Viewer', 'Admin'] });
  const asUser = (user, fn) => srv.tx({ user }, fn);

  const silent = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

  async function clear() {
    for (const e of [F, C, SUP, AGGC, AGG, E, RV, MV, MR, MS, R, CP, RM, S]) await db.run(DELETE.from(e));
  }

  async function seedSource() {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true }));
    return ID;
  }

  async function seedRule({
    name, value = 'user.created', field = 'eventType', operator = 'EQ',
    criticality = 'HIGH', cooldownMinutes = 60, notify = true,
    suppressionKeyFields = null, definition = null,
  } = {}) {
    const ID = cds.utils.uuid();
    const linha = {
      ID, name: name || `regra-${ID.slice(0, 6)}`,
      field: definition ? null : field, operator: definition ? null : operator, value: definition ? null : value,
      definition, criticality, cooldownMinutes, notify, enabled: true,
      suppressionKeyFields, origin: 'USER', currentVersionNo: 1,
    };
    await db.run(INSERT.into(R).entries(linha));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ID, versionNo: 1,
      definition: JSON.stringify(buildDefinition(linha)),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    return ID;
  }

  async function seedMatrix({ name, firstMatchWins = false } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(RM).entries({
      ID, name: name || `matriz-${ID.slice(0, 8)}`,
      active: false, status: 'draft', firstMatchWins, origin: 'USER', baselineProtected: false,
      notificationChannel: 'SMTP_CENTRAL',
    }));
    return ID;
  }

  const bind = (matrix, rule, opts = {}) =>
    db.run(INSERT.into(MR).entries({ matrix_ID: matrix, rule_ID: rule, enabled: true, sortOrder: 0, ...opts }));
  const publish = (matrix) =>
    publishMatrixVersion(db, cds, matrix, { publishedBy: 'teste', comment: null, now: new Date().toISOString() });
  const setActive = (matrix, active) =>
    db.run(UPDATE(RM).set({ active, activeChangedBy: 'teste', activeChangedAt: new Date().toISOString() }).where({ ID: matrix }));

  let seq = 0;
  async function seedEvent(sourceId, { eventType = 'user.created', actorId = 'ana@mav' } = {}) {
    const ID = cds.utils.uuid();
    seq += 1;
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `n-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(Date.UTC(2026, 8, 16, 12, 0, seq)).toISOString(),
      actorId, normalized: JSON.stringify({ eventType, actorId }),
    }));
    return ID;
  }

  const contar = async (entidade) =>
    Number((await db.run(SELECT.one.from(entidade).columns('count(*) as c')))?.c ?? 0);
  const estadoDoTenant = async () => ({
    supressoes: await contar(SUP), cooldowns: await contar(C),
    achados: await contar(F), agregados: await contar(AGG),
  });

  const DEF_ATOR = {
    field: 'eventType', operator: 'EQ', value: 'user.created',
    criticality: 'HIGH', cooldownMinutes: 60, notify: true, suppressionKeyFields: ['actorId'], sources: [],
  };

  // ══════════════════════════════════════════════════════════════════════
  // Contexto 1 — amostra COLADA
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-POL-18 (TC-MRA-10): amostra colada responde sem ler Events, e o teto é aplicado', async () => {
    await clear();
    const src = await seedSource();
    // Base com eventos que NÃO deveriam entrar na conta: se entrarem, `evaluated`
    // denuncia — é a prova de que o contexto colado não toca a fonte.
    for (let i = 0; i < 4; i += 1) await seedEvent(src, { actorId: `ruido${i}@mav` });

    const amostra = JSON.stringify([
      { eventType: 'user.created', actorId: 'ana@mav' },
      { eventType: 'user.created', actorId: 'bob@mav' },
      { eventType: 'nada.a.ver', actorId: 'ana@mav' },
    ]);
    const r = await call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: amostra });

    assert.strictEqual(r.evaluated, 3, `avaliou ${r.evaluated} — a base da fonte vazou para a amostra colada`);
    assert.strictEqual(r.matched, 2);
    assert.strictEqual(r.context.kind, 'sample');
    assert.strictEqual(r.context.sampleSize, 3);
    assert.strictEqual(r.context.source, null, 'contexto colado não pode carregar fonte');
    assert.strictEqual(r.truncated, false);
    assert.strictEqual(r.sample.length, 2);
    for (const s of r.sample) {
      assert.strictEqual(s.event, null, 'evento colado não tem ID no banco');
      assert.ok(Number.isInteger(s.sampleIndex), 'a posição na amostra colada tem de vir preenchida');
    }

    // Teto: 101 eventos é recusa NOMINAL, não truncamento silencioso.
    const demais = JSON.stringify(Array.from({ length: 101 }, () => ({ eventType: 'user.created', actorId: 'x@mav' })));
    const err = await rejects(call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: demais }), 'dry_run_sample_invalid');
    assert.match(String(err.message), /100/, `a recusa tem de dizer o teto: ${err.message}`);
    // No limite, passa.
    const noLimite = JSON.stringify(Array.from({ length: 100 }, () => ({ eventType: 'user.created', actorId: 'x@mav' })));
    const ok = await call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: noLimite });
    assert.strictEqual(ok.evaluated, 100);

    // Forma: objeto, lista de não-objetos, JSON quebrado.
    await rejects(call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: '{}' }), 'dry_run_sample_invalid');
    await rejects(call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: '{' }), 'dry_run_sample_invalid');
    const itemRuim = await rejects(
      call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: '[{"eventType":"user.created"},42]' }),
      'dry_run_sample_invalid',
    );
    assert.match(String(itemRuim.message), /1/, `a recusa tem de nomear a posição: ${itemRuim.message}`);
  });

  await check('TC-POL-19: a simulação conta avisos e supressões pela política efetiva', async () => {
    await clear();
    // ana, bob, ana de novo (1 min depois) e ana muito depois (2 h).
    const t = (min) => new Date(Date.UTC(2026, 8, 16, 12, min, 0)).toISOString();
    const amostra = JSON.stringify([
      { eventType: 'user.created', actorId: 'ana@mav', occurredAt: t(0) },
      { eventType: 'user.created', actorId: 'bob@mav', occurredAt: t(0) },
      { eventType: 'user.created', actorId: 'ana@mav', occurredAt: t(1) },
      { eventType: 'user.created', actorId: 'ana@mav', occurredAt: new Date(Date.UTC(2026, 8, 16, 14, 0, 0)).toISOString() },
    ]);

    const r = await call('dryRunRule', { definition: JSON.stringify(DEF_ATOR), sampleEvents: amostra });
    assert.strictEqual(r.matched, 4);
    assert.strictEqual(r.notified, 3, 'ana avisa 2× (a 2ª fora da janela) e bob 1× — total 3');
    assert.strictEqual(r.suppressed, 1, 'só a repetição da ana dentro da janela é suprimida');
    assert.deepStrictEqual(r.policy.suppressionKeyFields, ['actorId']);
    assert.strictEqual(r.policy.suppressionKeyFieldsSource, 'rule');
    assert.strictEqual(r.policy.cooldownMinutes, 60);
    assert.strictEqual(r.policy.cooldownMinutesSource, 'rule');
    assert.strictEqual(r.policy.criticality, 'HIGH');
    assert.strictEqual(r.policy.notify, true);

    // SEM a chave, a janela é da regra: só o primeiro avisa.
    const semChave = { ...DEF_ATOR };
    delete semChave.suppressionKeyFields;
    const r2 = await call('dryRunRule', { definition: JSON.stringify(semChave), sampleEvents: amostra });
    assert.strictEqual(r2.notified, 2, 'sem chave: avisa o 1º e o que caiu fora da janela');
    assert.strictEqual(r2.suppressed, 2);
    assert.deepStrictEqual(r2.policy.suppressionKeyFields, []);

    // Regra que NÃO avisa não arma nem suprime — não há o que silenciar.
    const r3 = await call('dryRunRule', { definition: JSON.stringify({ ...DEF_ATOR, notify: false }), sampleEvents: amostra });
    assert.strictEqual(r3.matched, 4);
    assert.strictEqual(r3.notified, 0);
    assert.strictEqual(r3.suppressed, 0);
    assert.strictEqual(r3.policy.notify, false);
  });

  await check('TC-POL-20: `explain` sobre amostra colada traz a posição e nenhum valor do evento', async () => {
    await clear();
    const arvore = {
      when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }, { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } }] },
      criticality: 'HIGH', cooldownMinutes: 60, notify: true, sources: [],
    };
    const amostra = JSON.stringify([
      { eventType: 'user.created', actorId: 'ana@mav' },
      { eventType: 'user.created', actorId: 'sb-robo' },
    ]);

    const r = await call('dryRunRule', { definition: JSON.stringify(arvore), sampleEvents: amostra, explain: true });
    assert.strictEqual(r.matched, 1);
    assert.strictEqual(r.explanations.length, 1);
    const ex = r.explanations[0];
    assert.strictEqual(ex.event, null);
    assert.strictEqual(ex.sampleIndex, 0, 'a explicação tem de dizer QUAL item da amostra ela descreve');
    for (const n of ex.nodes) {
      assert.ok(!('value' in n), `nó vazou 'value': ${JSON.stringify(n)}`);
      assert.ok(!('actual' in n), `nó vazou 'actual': ${JSON.stringify(n)}`);
    }
    assert.strictEqual(ex.nodes[ex.nodes.length - 1].path, 'when');

    // Sem `explain`, nada muda no veredito e `explanations` vem vazio.
    const sem = await call('dryRunRule', { definition: JSON.stringify(arvore), sampleEvents: amostra });
    assert.deepStrictEqual(sem.explanations, []);
    assert.strictEqual(sem.matched, r.matched);

    // Contexto por FONTE preserva o ID do evento e deixa `sampleIndex` nulo.
    const src = await seedSource();
    await seedEvent(src, { actorId: 'ana@mav' });
    const porFonte = await call('dryRunRule', { definition: JSON.stringify(arvore), source: src, explain: true });
    assert.strictEqual(porFonte.context.kind, 'source');
    assert.strictEqual(porFonte.context.source, src);
    assert.ok(porFonte.explanations[0].event, 'no contexto por fonte a explicação tem de citar o evento');
    assert.strictEqual(porFonte.explanations[0].sampleIndex, null);
    assert.strictEqual(porFonte.sample[0].sampleIndex, null);
  });

  // ══════════════════════════════════════════════════════════════════════
  // Contexto 2 — a matriz
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-POL-21 (TC-MRA-10): dryRunMatrix simula a versão PUBLICADA e não grava nada', async () => {
    await clear();
    const src = await seedSource();
    const rA = await seedRule({ name: 'A — por ator', suppressionKeyFields: '["actorId"]' });
    const rB = await seedRule({ name: 'B — janela da regra' });
    const matrix = await seedMatrix({ name: 'Matriz de simulação' });
    await bind(matrix, rA, { sortOrder: 0 });
    await bind(matrix, rB, { sortOrder: 1, suppressionKeyFieldsOverride: '[]', criticalityOverride: 'LOW' });
    await publish(matrix);
    // Fica INATIVA de propósito: simular antes de ativar é o caso de uso.

    for (const a of ['ana@mav', 'bob@mav', 'ana@mav']) await seedEvent(src, { actorId: a });

    const antes = await estadoDoTenant();
    const r = await call('dryRunMatrix', { matrix, source: src });
    const depois = await estadoDoTenant();

    assert.deepStrictEqual(depois, antes,
      `a simulação alterou estado persistido: antes=${JSON.stringify(antes)} depois=${JSON.stringify(depois)}`);
    assert.strictEqual(r.active, false, 'a matriz inativa tem de ser simulável, e a resposta tem de dizer que está inativa');
    assert.strictEqual(r.inScope, true);
    assert.strictEqual(r.evaluated, 3);
    assert.strictEqual(r.rules.length, 2);

    const porRegra = new Map(r.rules.map((x) => [x.rule, x]));
    const a = porRegra.get(rA);
    assert.strictEqual(a.matched, 3);
    assert.strictEqual(a.notified, 2, 'por ator: ana e bob avisam');
    assert.strictEqual(a.suppressed, 1);
    assert.deepStrictEqual(a.policy.suppressionKeyFields, ['actorId']);
    assert.strictEqual(a.policy.suppressionKeyFieldsSource, 'rule');

    const b = porRegra.get(rB);
    assert.strictEqual(b.matched, 3);
    assert.strictEqual(b.notified, 1, 'com override `[]` a janela é da regra: só o primeiro avisa');
    assert.strictEqual(b.suppressed, 2);
    assert.deepStrictEqual(b.policy.suppressionKeyFields, []);
    assert.strictEqual(b.policy.suppressionKeyFieldsSource, 'override');
    assert.strictEqual(b.policy.criticality, 'LOW');
    assert.strictEqual(b.policy.criticalitySource, 'override');

    // Editar o vínculo em RASCUNHO não pode mudar a simulação: ela lê o SNAPSHOT.
    await db.run(UPDATE(MR).set({ criticalityOverride: 'CRITICAL', suppressionKeyFieldsOverride: null })
      .where({ matrix_ID: matrix, rule_ID: rB }));
    const r2 = await call('dryRunMatrix', { matrix, source: src });
    const b2 = r2.rules.find((x) => x.rule === rB);
    assert.strictEqual(b2.policy.criticality, 'LOW',
      'a simulação leu o vínculo VIVO — um rascunho passaria a valer sem ninguém publicar');
    assert.strictEqual(b2.notified, 1);
    assert.deepStrictEqual(await estadoDoTenant(), antes, 'a segunda simulação gravou algo');
  });

  await check('TC-POL-22 (TC-MRA-09): classificar e simular a matriz dão os MESMOS números por regra', async () => {
    await clear();
    const src = await seedSource();
    // Entrada de AGREGAÇÃO em primeiro lugar, com `firstMatchWins`: ela é
    // material em todo evento e consome a vez, mesmo sem cruzar o limiar (A67).
    const agg = await seedRule({
      name: 'Agregada', cooldownMinutes: 0,
      definition: JSON.stringify({
        when: { field: 'eventType', op: 'eq', value: 'user.created' },
        aggregate: { metric: 'count', window: '10m', groupBy: ['actorId'], threshold: { op: 'gte', value: 2 } },
      }),
    });
    const simples = await seedRule({ name: 'Simples', suppressionKeyFields: '["actorId"]' });
    const matrix = await seedMatrix({ name: 'Matriz firstMatchWins', firstMatchWins: true });
    await bind(matrix, agg, { sortOrder: 0 });
    await bind(matrix, simples, { sortOrder: 1 });
    await publish(matrix);
    await setActive(matrix, true);

    for (const a of ['ana@mav', 'ana@mav', 'bob@mav']) await seedEvent(src, { actorId: a });

    // Simula ANTES de classificar (a simulação não pode alterar o que virá).
    const sim = await call('dryRunMatrix', { matrix, source: src });
    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });

    const achados = await db.run(SELECT.from(F).columns('rule_ID', 'status'));
    for (const regra of [agg, simples]) {
      const meus = achados.filter((f) => f.rule_ID === regra);
      const real = {
        matched: meus.length,
        notified: meus.filter((f) => f.status === 'NEW').length,
        suppressed: meus.filter((f) => f.status === 'SUPPRESSED').length,
      };
      const simulado = sim.rules.find((x) => x.rule === regra);
      assert.deepStrictEqual(
        { matched: simulado.matched, notified: simulado.notified, suppressed: simulado.suppressed },
        real,
        `a simulação divergiu da classificação na regra ${regra}: simulado=${JSON.stringify(simulado)} real=${JSON.stringify(real)}`,
      );
    }
    // Anti-vacuidade: o cenário precisa ter produzido detecção de verdade.
    assert.ok(achados.length > 0, 'a fixture não gerou achado nenhum — a paridade passaria por vácuo');
    assert.strictEqual(sim.firstMatchWins, true);
  });

  await check('TC-POL-23: as portas de recusa do dryRunMatrix', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({});

    // Matriz DORMENTE: sem publicação não há snapshot a simular.
    const dormente = await seedMatrix({ name: 'Dormente' });
    await bind(dormente, rule);
    await rejects(call('dryRunMatrix', { matrix: dormente, source: src }), 'matrix_not_published');

    // Inexistentes.
    const publicada = await seedMatrix({ name: 'Publicada' });
    await bind(publicada, rule);
    await publish(publicada);
    await rejects(call('dryRunMatrix', { matrix: cds.utils.uuid(), source: src }), 'entity_not_found_by_id');
    await rejects(call('dryRunMatrix', { matrix: publicada, source: cds.utils.uuid() }), 'entity_not_found_by_id');
    await rejects(call('dryRunMatrix', { source: src }), 'field_required');
    await rejects(call('dryRunMatrix', { matrix: publicada }), 'field_required');

    // Escopada em OUTRA fonte: `inScope: false` e lista vazia — o motor também
    // não avaliaria nada aqui.
    const outra = await seedSource();
    await db.run(INSERT.into(MS).entries({ matrix_ID: publicada, source_ID: outra, active: true, processingOrder: 0 }));
    const fora = await call('dryRunMatrix', { matrix: publicada, source: src });
    assert.strictEqual(fora.inScope, false);
    assert.deepStrictEqual(fora.rules, []);
    assert.strictEqual(fora.evaluated, 0);
    assert.strictEqual(fora.version, 1, 'mesmo fora de escopo a resposta diz qual versão seria avaliada');

    // Simular é de Admin — Viewer não simula.
    await asUser(viewer, (tx) => rejects(tx.send('dryRunMatrix', { matrix: publicada, source: outra }), '403'));
    await asUser(admin, (tx) => tx.send('dryRunMatrix', { matrix: publicada, source: outra }));
  });

  // ══════════════════════════════════════════════════════════════════════
  // As portas que gravam política
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-POL-24: as quatro portas validam a chave de supressão', async () => {
    await clear();
    const rule = await seedRule({});
    const matrix = await seedMatrix({});
    await bind(matrix, rule);

    // 1) PATCH Rules
    const e1 = await rejects(
      as((tx) => tx.run(UPDATE(srv.entities.Rules).set({ suppressionKeyFields: '["naoExiste"]' }).where({ ID: rule }))),
      'rule_suppression_key_invalid',
    );
    assert.match(String(e1.message), /naoExiste/, `a recusa tem de nomear a chave: ${e1.message}`);

    // 2) UpsertSimpleRule — teto de 10
    const onze = JSON.stringify(Array.from({ length: 11 }, (_, i) => `c${i}`));
    const e2 = await rejects(
      call('UpsertSimpleRule', { ID: rule, name: 'x', suppressionKeyFields: onze }),
      'rule_suppression_key_invalid',
    );
    assert.match(String(e2.message), /10/, `a recusa tem de dizer o teto: ${e2.message}`);

    // 3) Override no vínculo
    await rejects(
      as((tx) => tx.run(UPDATE(srv.entities.MatrixRules)
        .set({ suppressionKeyFieldsOverride: 'nao é json' })
        .where({ matrix_ID: matrix, rule_ID: rule }))),
      'rule_suppression_key_invalid',
    );

    // 4) Pack do catálogo com chave fora do vocabulário
    packs._setPacksDir(path.join(ROOT, 'test/fixtures/packs-politicas-invalido'));
    try {
      const err = await rejects(call('installContentPack', { packId: 'pack-politicas-ruim' }), 'content_pack_invalid');
      assert.match(String(err.message), /suppressionKeyFields/, `o pack tem de recusar nomeando o campo: ${err.message}`);
    } finally {
      packs._setPacksDir(null);
    }

    // Válidas passam, e `'[]'` é gravado como `'[]'` (nunca null).
    await as((tx) => tx.run(UPDATE(srv.entities.Rules).set({ suppressionKeyFields: '["actorId"]' }).where({ ID: rule })));
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: rule }))).suppressionKeyFields, '["actorId"]');
    await as((tx) => tx.run(UPDATE(srv.entities.Rules).set({ suppressionKeyFields: '[]' }).where({ ID: rule })));
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: rule }))).suppressionKeyFields, '[]',
      "`'[]'` virou null — lista vazia é VALOR, e é como o cliente desliga a chave");
    await as((tx) => tx.run(UPDATE(srv.entities.MatrixRules)
      .set({ suppressionKeyFieldsOverride: '[]' }).where({ matrix_ID: matrix, rule_ID: rule })));
    assert.strictEqual(
      (await db.run(SELECT.one.from(MR).where({ matrix_ID: matrix, rule_ID: rule }))).suppressionKeyFieldsOverride, '[]');
  });

  await check('TC-POL-25: cópia e restore preservam a política', async () => {
    await clear();
    const rule = await seedRule({ suppressionKeyFields: '["actorId"]' });
    const matrix = await seedMatrix({ name: 'Original' });
    await bind(matrix, rule, { suppressionKeyFieldsOverride: '["eventType"]' });
    await publish(matrix);

    // A chave viaja na versão publicada.
    const versao = await db.run(SELECT.one.from(RV).where({ rule_ID: rule }).orderBy('versionNo desc'));
    assert.deepStrictEqual(JSON.parse(versao.definition).suppressionKeyFields, ['actorId'],
      'a chave não viajou na versão publicada — a política se perderia ao publicar');

    // ...e no snapshot da matriz, junto do override do vínculo.
    const snap = await db.run(SELECT.one.from(MV).where({ matrix_ID: matrix, version: 1 }));
    const entrada = JSON.parse(snap.snapshotRules)[0];
    assert.deepStrictEqual(entrada.suppressionKeyFields, ['actorId']);
    assert.deepStrictEqual(entrada.suppressionKeyFieldsOverride, ['eventType']);

    // copyRule leva a chave.
    const copia = await call('copyRule', { rule });
    const copiada = await db.run(SELECT.one.from(R).where({ ID: copia.ID }));
    assert.strictEqual(copiada.suppressionKeyFields, '["actorId"]', 'a cópia perdeu a chave de supressão');

    // copyMatrix leva o override do vínculo.
    const mCopia = await call('copyMatrix', { matrix });
    const vinculo = await db.run(SELECT.one.from(MR).where({ matrix_ID: mCopia.ID, rule_ID: rule }));
    assert.strictEqual(vinculo.suppressionKeyFieldsOverride, '["eventType"]', 'a cópia da matriz perdeu o override');

    // discardDraft restaura o override a partir do snapshot.
    await db.run(UPDATE(MR).set({ suppressionKeyFieldsOverride: null }).where({ matrix_ID: matrix, rule_ID: rule }));
    await db.run(UPDATE(RM).set({ status: 'draft' }).where({ ID: matrix }));
    await call('discardDraft', { matrix });
    const restaurado = await db.run(SELECT.one.from(MR).where({ matrix_ID: matrix, rule_ID: rule }));
    assert.strictEqual(restaurado.suppressionKeyFieldsOverride, '["eventType"]',
      'o restore do rascunho perdeu o override — o cliente veria a política sumir ao descartar um rascunho');
  });

  await check('TC-POL-26: a chave é CONTEÚDO de pack — instala e é imutável no tenant', async () => {
    await clear();
    packs._setPacksDir(path.join(ROOT, 'test/fixtures/packs-politicas'));
    try {
      await call('installContentPack', { packId: 'pack-politicas-teste' });
      const instalada = await db.run(SELECT.one.from(R).where({ ruleKey: 'POL_TESTE_ATOR' }));
      assert.ok(instalada, 'o pack de fixture não instalou a regra');
      assert.strictEqual(instalada.suppressionKeyFields, '["actorId"]',
        'a chave do catálogo não chegou à regra instalada');

      const versao = await db.run(SELECT.one.from(RV).where({ rule_ID: instalada.ID }).orderBy('versionNo desc'));
      assert.deepStrictEqual(JSON.parse(versao.definition).suppressionKeyFields, ['actorId']);

      assert.ok(packs.CONTENT_FIELDS.includes('suppressionKeyFields'),
        'suppressionKeyFields precisa ser CONTENT_FIELDS — senão o sync nunca converge a política');

      // Conteúdo de pack é imutável no tenant: editar a chave é 403.
      await rejects(
        as((tx) => tx.run(UPDATE(srv.entities.Rules).set({ suppressionKeyFields: '["eventType"]' }).where({ ID: instalada.ID }))),
        'rule_pack_content_immutable',
      );
    } finally {
      packs._setPacksDir(null);
    }
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
