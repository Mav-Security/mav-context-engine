#!/usr/bin/env node
'use strict';

// TC-F5-1/2 + TC-CTX-6 — classificação contra o BANCO REAL da suíte (sqlite via
// cds.test): snapshot publicado, idempotência, crash-safety e cooldown.
//
// Discriminador da mutação (ETAPA 7 do PROMPT):
//   M1 (remover a consulta de cooldown no classifier) → 'TC-CTX-6 …' FALHA
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const classifier = require('../../srv/lib/classifier.js');

let failures = 0;
async function check(name, fn) {
  try { await fn(); say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

(async () => {
  const cds = require('@sap/cds');
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
    ]);
  } catch (e) {
    say(`SKIP: modelo não bootável localmente via cds.test — ${e.message}`);
    process.exit(42);
  }

  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', R = 'mav.context.Rules', RV = 'mav.context.RuleVersions';
  const E = 'mav.context.Events', F = 'mav.context.Findings', C = 'mav.context.CooldownStates';

  async function clear() {
    for (const e of [F, C, E, RV, 'mav.context.RuleSources', R, S]) await db.run(DELETE.from(e));
  }

  async function seedSource() {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true }));
    return ID;
  }

  /** Regra publicada (o classificador só enxerga snapshot publicado). */
  async function seedRule({ value = 'user.created', cooldownMinutes = 60, notify = true, enabled = true, sources = [] } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID, name: `regra-${ID.slice(0, 6)}`, field: 'eventType', operator: 'EQ', value,
      criticality: 'HIGH', cooldownMinutes, notify, enabled, origin: 'USER', currentVersionNo: 1,
    }));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ID, versionNo: 1,
      definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value, criticality: 'HIGH', cooldownMinutes, notify, sources }),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    if (sources.length) {
      await db.run(INSERT.into('mav.context.RuleSources').entries(sources.map((s) => ({ rule_ID: ID, source_ID: s }))));
    }
    return ID;
  }

  async function seedEvent(sourceId, eventType, i = 0) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `n-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(Date.UTC(2026, 7, 8, 12, 0, i)).toISOString(),
      actorId: 'ator@teste', normalized: JSON.stringify({ eventType, actorId: 'ator@teste' }),
    }));
    return ID;
  }

  const findings = () => db.run(SELECT.from(F).columns('ID', 'status', 'versionNo', 'criticality'));
  const pending = async () => (await db.run(SELECT.from(E).columns('ID').where({ classifiedAt: null }))).length;

  // ── TC-F5-1: caminho básico + idempotência ──────────────────────────────
  await check('TC-F5-1: classifica pendentes, grava versionNo do snapshot e é idempotente', async () => {
    await clear();
    const src = await seedSource();
    await seedRule({ value: 'user.created' });
    await seedEvent(src, 'user.created', 1);
    await seedEvent(src, 'user.created', 2);
    await seedEvent(src, 'nada.a.ver', 3);

    const r1 = await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual(r1.scanned, 3, 'deveria varrer os 3 pendentes');
    assert.strictEqual(await pending(), 0, 'todo evento varrido precisa ficar com classifiedAt');

    const f1 = await findings();
    assert.strictEqual(f1.length, 2, `esperava 2 achados, veio ${f1.length}`);
    assert.ok(f1.every((f) => f.versionNo === 1), 'achado sem o versionNo do snapshot avaliado');
    assert.ok(f1.every((f) => f.criticality === 'HIGH'), 'criticality deveria vir do snapshot');

    // Reexecução não acha nada pendente e não duplica.
    const r2 = await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual(r2.scanned, 0);
    assert.strictEqual((await findings()).length, 2, 'reexecução duplicou achados');
  });

  // ── TC-F5-2: crash-safety (o predicado é o que salva) ───────────────────
  await check('TC-F5-2: evento inserido e NÃO classificado é pego na execução seguinte', async () => {
    await clear();
    const src = await seedSource();
    await seedRule({ value: 'user.created' });
    const orfao = await seedEvent(src, 'user.created', 1);

    // Simula o crash: o evento existe, nada foi classificado.
    assert.strictEqual(await pending(), 1);

    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual(await pending(), 0, 'o órfão continuou pendente — o estágio não o alcançou');
    const f = await findings();
    assert.strictEqual(f.length, 1, 'o evento órfão não gerou achado');
    void orfao;
  });

  await check('TC-F5-2b: reprocesso após crash PARCIAL não duplica (UNIQUE event+rule)', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created' });
    const ev = await seedEvent(src, 'user.created', 1);

    // Achado gravado, mas o evento ficou sem marca (crash entre INSERT e UPDATE).
    await db.run(INSERT.into(F).entries({
      ID: cds.utils.uuid(), event_ID: ev, rule_ID: rule, versionNo: 1,
      criticality: 'HIGH', status: 'NEW', detectedAt: new Date().toISOString(),
    }));
    assert.strictEqual(await pending(), 1);

    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual((await findings()).length, 1, 'a re-classificação duplicou o achado');
    assert.strictEqual(await pending(), 0);
  });

  // ── TC-CTX-6: cooldown na origem (mutação M1) ───────────────────────────
  await check('TC-CTX-6: 2º match dentro do cooldown vira SUPPRESSED (e não notifica)', async () => {
    await clear();
    const src = await seedSource();
    await seedRule({ value: 'user.created', cooldownMinutes: 60 });

    await seedEvent(src, 'user.created', 1);
    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    let f = await findings();
    assert.strictEqual(f.length, 1);
    assert.strictEqual(f[0].status, 'NEW', '1º match deveria ser NEW e armar o cooldown');

    const cd = await db.run(SELECT.from(C));
    assert.strictEqual(cd.length, 1, 'cooldown não foi armado');

    // 2º evento, mesma regra/fonte, DENTRO da janela.
    await seedEvent(src, 'user.created', 2);
    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    f = await findings();
    assert.strictEqual(f.length, 2, 'o 2º match precisa existir como achado (supressão é visível)');
    const suprimidos = f.filter((x) => x.status === 'SUPPRESSED');
    assert.strictEqual(suprimidos.length, 1,
      `esperava 1 SUPPRESSED, veio ${suprimidos.length} (guard de cooldown ausente? — mutação M1)`);
  });

  await check('TC-CTX-6b: cooldown VENCIDO volta a notificar', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 60 });
    await seedEvent(src, 'user.created', 1);
    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });

    // Empurra a janela para o passado.
    await db.run(UPDATE(C).set({ suppressUntil: new Date(Date.now() - 60_000).toISOString() })
      .where({ rule_ID: rule, source_ID: src }));

    await seedEvent(src, 'user.created', 2);
    await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    const novos = (await findings()).filter((f) => f.status === 'NEW');
    assert.strictEqual(novos.length, 2, 'cooldown vencido deveria permitir novo NEW');
  });

  await check('TC-CTX-6c: cooldown é por (regra, fonte) — outra fonte não é suprimida', async () => {
    await clear();
    const srcA = await seedSource();
    const srcB = await seedSource();
    await seedRule({ value: 'user.created', cooldownMinutes: 60 });

    await seedEvent(srcA, 'user.created', 1);
    await classifier.classifyPending(db, { cds, sourceId: srcA, logger: silent });
    await seedEvent(srcB, 'user.created', 2);
    await classifier.classifyPending(db, { cds, sourceId: srcB, logger: silent });

    const novos = (await findings()).filter((f) => f.status === 'NEW');
    assert.strictEqual(novos.length, 2, 'o cooldown de uma fonte suprimiu a outra');
  });

  // ── Escopo por vínculo e estado da regra ────────────────────────────────
  await check('TC-F5-1b: regra vinculada a OUTRA fonte não avalia; sem vínculo vale para todas', async () => {
    await clear();
    const srcA = await seedSource();
    const srcB = await seedSource();
    await seedRule({ value: 'user.created', sources: [srcB] });   // só a fonte B
    await seedEvent(srcA, 'user.created', 1);

    await classifier.classifyPending(db, { cds, sourceId: srcA, logger: silent });
    assert.strictEqual((await findings()).length, 0, 'regra de outra fonte avaliou indevidamente');
    assert.strictEqual(await pending(), 0, 'evento sem regra aplicável ainda assim precisa ser marcado');
  });

  await check('TC-F5-1c: regra desabilitada ou sem publicação NÃO avalia', async () => {
    await clear();
    const src = await seedSource();
    await seedRule({ value: 'user.created', enabled: false });
    // regra sem versão publicada
    const semPub = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: semPub, name: 'rascunho', field: 'eventType', operator: 'EQ', value: 'user.created',
      criticality: 'LOW', enabled: true, origin: 'USER',
    }));
    await seedEvent(src, 'user.created', 1);

    const r = await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual(r.rules, 0, 'nem desabilitada nem rascunho podem entrar na avaliação');
    assert.strictEqual((await findings()).length, 0);
  });

  await check('TC-F5-1d: evento com normalized ilegível é marcado e não trava o estágio', async () => {
    await clear();
    const src = await seedSource();
    await seedRule({ value: 'user.created' });
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: src, nativeEventId: 'x', payloadHash: 'y',
      occurredAt: new Date().toISOString(), normalized: '{quebrado',
    }));
    await seedEvent(src, 'user.created', 2);

    const r = await classifier.classifyPending(db, { cds, sourceId: src, logger: silent });
    assert.strictEqual(r.scanned, 2);
    assert.strictEqual(await pending(), 0, 'evento ilegível ficou pendente para sempre');
    assert.strictEqual((await findings()).length, 1, 'o evento bom deveria ter gerado achado');
  });

  await clear();
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
