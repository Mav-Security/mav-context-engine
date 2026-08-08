#!/usr/bin/env node
'use strict';

// TC-CTX-3/12 + TC-F2-3..7 — integração do motor de regras contra o SERVIÇO REAL
// (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// Discriminadores das mutações do PROMPT (ETAPA 6):
//   M2 (comentar o guard de baseline)  → 'TC-F2-4: baseline protegida…' FALHA
//   M3 (comentar o piso de cadência)   → 'TC-CTX-3: cadência…'          FALHA
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
async function check(name, fn) {
  try { await fn(); say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Rejeição esperada: devolve o erro para inspeção de code/status. */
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

  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
    ]);
  } catch (e) {
    say(`SKIP: MainService não bootável localmente via cds.test — ${e.message}`);
    process.exit(42);
  }

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Sources, Rules, RuleVersions, Events, ContentPacks } = srv.entities;
  // Ingestão de eventos é da F4 (pipeline) — na API `Events` é @readonly. A
  // fixture escreve pela camada de banco, como o worker fará.
  const dbEvents = 'mav.context.Events';

  // ATENÇÃO: transação do SERVIÇO, não `cds.tx` — `cds.tx().run(query)` executa
  // direto no banco e passaria POR CIMA dos handlers (guards e actions), dando
  // falso verde em todo caso de rejeição.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  // ── Fixture ───────────────────────────────────────────────────────────────
  let sourceId;
  await check('TC-CTX-3: cadência — piso, teto e overlap rejeitados com code estável', async () => {
    // Piso: 5 min < 15
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-floor', scanEveryMinutes: 5,
    }))), 'cadence_below_floor');

    // Teto: 1500 min > 1440
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-ceiling', scanEveryMinutes: 1500,
    }))), 'cadence_above_ceiling');

    // Overlap > intervalo
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-overlap', scanEveryMinutes: 30, scanOverlapMinutes: 45,
    }))), 'overlap_exceeds_interval');

    // Válido: 15 min (fronteira exata do piso) com overlap 5
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'btp-audit-dev', scanEveryMinutes: 15, scanOverlapMinutes: 5,
    })));
    const created = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'btp-audit-dev' })));
    assert.ok(created, 'fonte válida não foi criada');
    sourceId = created.ID;

    // Nenhuma fonte inválida entrou.
    const all = await as((tx) => tx.run(SELECT.from(Sources)));
    assert.strictEqual(all.length, 1, `esperava 1 fonte, há ${all.length}`);
  });

  await check('TC-F2-6: enum inválido é recusado server-side (L10 — CAP não valida)', async () => {
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'r-bad', field: 'eventType', operator: 'LIKE',
    }))), 'field_invalid_value');
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'r-bad2', field: 'eventType', operator: 'EQ', criticality: 'URGENTE',
    }))), 'field_invalid_value');
    const rows = await as((tx) => tx.run(SELECT.from(Rules).where({ name: 'r-bad' })));
    assert.strictEqual(rows.length, 0, 'regra com enum inválido foi persistida');
  });

  // ── Ciclo regra → versão → avaliação → reversão ───────────────────────────
  let ruleId;
  await check('TC-CTX-12 (a): Upsert cria a regra sem publicar', async () => {
    const rule = await call('UpsertSimpleRule', {
      name: 'Falha de login', field: 'eventType', operator: 'EQ',
      value: 'authentication.failed', criticality: 'MEDIUM', sources: [sourceId],
    });
    assert.ok(rule?.ID, 'UpsertSimpleRule não devolveu a regra');
    ruleId = rule.ID;
    assert.strictEqual(rule.currentVersionNo, null, 'regra nasceu publicada — não deveria');
    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).where({ rule_ID: ruleId })));
    assert.strictEqual(versions.length, 0, 'upsert publicou versão');
  });

  await check('TC-CTX-12 (b): publish congela snapshot v1 e aponta currentVersionNo', async () => {
    const r = await call('publishRule', { rule: ruleId, note: 'inicial' });
    assert.strictEqual(r.versionNo, 1);
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(v1, 'versão 1 não persistida');
    const def = JSON.parse(v1.definition);
    assert.strictEqual(def.operator, 'EQ');
    assert.strictEqual(def.value, 'authentication.failed');
    assert.deepStrictEqual(def.sources, [sourceId], 'snapshot não carregou as fontes vinculadas');
    const rule = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: ruleId })));
    assert.strictEqual(rule.currentVersionNo, 1);
  });

  await check('TC-CTX-12 (c): dryRun avalia o snapshot publicado sobre eventos reais', async () => {
    const events = [
      { eventType: 'authentication.failed', actor: 'alice' },
      { eventType: 'authentication.failed', actor: 'bob' },
      { eventType: 'user.created', actor: 'carol' },
      { eventType: 'destination.updated', actor: 'dave' },
    ];
    await db.run(INSERT.into(dbEvents).entries(events.map((e, i) => ({
      source_ID: sourceId,
      nativeEventId: `evt-${i}`,
      payloadHash: `h${i}`,
      occurredAt: new Date(Date.now() - (i + 1) * 60000).toISOString(),
      actorId: e.actor,
      normalized: JSON.stringify(e),
    }))));

    const r = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(r.evaluated, 4, `avaliou ${r.evaluated} eventos`);
    assert.strictEqual(r.matched, 2, `esperava 2 matches, veio ${r.matched}`);
    assert.strictEqual(r.sample.length, 2);
    assert.ok(r.sample[0].event && r.sample[0].actorId, 'amostra sem identificação do evento');
  });

  await check('TC-CTX-12 (d): editar regra NÃO muda a avaliação até publicar', async () => {
    await call('UpsertSimpleRule', { ID: ruleId, operator: 'CONTAINS', value: 'destination' });
    const stillV1 = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(stillV1.matched, 2, 'edição sem publish mudou o comportamento (P3 violado)');

    const r2 = await call('publishRule', { rule: ruleId, note: 'v2 destinations' });
    assert.strictEqual(r2.versionNo, 2);
    const afterV2 = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(afterV2.matched, 1, 'v2 deveria casar só o destination.updated');
  });

  await check('TC-CTX-12 (e): revert republica o snapshot antigo como v3 (nunca UPDATE)', async () => {
    const r3 = await call('revertRule', { rule: ruleId, toVersionNo: 1 });
    assert.strictEqual(r3.versionNo, 3, 'revert deveria criar versão nova, não regravar');

    const after = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(after.matched, 2, 'pós-revert o comportamento deveria voltar ao da v1');

    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('versionNo', 'note').where({ rule_ID: ruleId }).orderBy('versionNo')));
    assert.deepStrictEqual(versions.map((v) => v.versionNo), [1, 2, 3], 'sequência de versões com buraco');
    assert.match(String(versions[2].note), /revert-to-1/);
    // v1 permanece byte a byte como publicada.
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.strictEqual(JSON.parse(v1.definition).value, 'authentication.failed', 'v1 foi alterada — imutabilidade quebrada');
  });

  await check('TC-F2-7: RuleVersions é imutável pela API (@readonly)', async () => {
    let updateBlocked = false;
    try {
      await as((tx) => tx.run(UPDATE(RuleVersions).set({ note: 'hack' }).where({ rule_ID: ruleId, versionNo: 1 })));
    } catch { updateBlocked = true; }
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(updateBlocked || v1.note !== 'hack', 'UPDATE em RuleVersions passou pela API');

    let deleteBlocked = false;
    try {
      await as((tx) => tx.run(DELETE.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    } catch { deleteBlocked = true; }
    const still = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(deleteBlocked || still, 'DELETE em RuleVersions passou pela API');
  });

  await check('TC-F2-3: publicações concorrentes — uma vence, a outra recebe 409', async () => {
    const results = await Promise.allSettled([
      call('publishRule', { rule: ruleId, note: 'corrida-a' }),
      call('publishRule', { rule: ruleId, note: 'corrida-b' }),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const err = results.filter((r) => r.status === 'rejected');
    // Serialização do sqlite pode deixar as duas passarem em sequência: o que
    // NÃO pode acontecer é versão duplicada ou buraco na sequência.
    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo')));
    const nums = versions.map((v) => v.versionNo);
    assert.deepStrictEqual(nums, [...new Set(nums)], 'versão duplicada gravada');
    assert.deepStrictEqual(nums, Array.from({ length: nums.length }, (_, i) => i + 1), `sequência com buraco: ${nums}`);
    if (err.length) {
      const code = err[0].reason?.code ?? err[0].reason?.error?.code;
      assert.strictEqual(String(code), 'rule_version_conflict', `conflito reportado como '${code}'`);
    }
    say(`      (corrida: ${ok.length} publicação(ões) aceita(s), ${err.length} com 409; versões=${nums})`);
  });

  await check('TC-F2-3b: o erro REAL do driver na PK de RuleVersions é classificado como conflito', async () => {
    // A corrida acima pode serializar (sqlite) e não exercitar o 409. O elo
    // frágil — o shape do erro do driver, medido na probe da ETAPA 0.4 — é
    // provado aqui contra a tabela REAL: se o driver mudar o shape, este caso
    // falha e o mapeamento 409 vira defeito visível (nunca silencioso).
    const { isUniqueViolation } = require('../../srv/lib/errors.js');
    const existing = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId }).orderBy('versionNo')));
    assert.ok(existing, 'sem versão para provocar o conflito');

    let real = null;
    try {
      await db.run(INSERT.into('mav.context.RuleVersions').entries({
        rule_ID: ruleId, versionNo: existing.versionNo,
        definition: '{}', publishedAt: new Date().toISOString(), publishedBy: 'probe', origin: 'USER',
      }));
    } catch (e) { real = e; }

    assert.ok(real, 'banco aceitou versão duplicada — a PK natural não está protegendo');
    assert.strictEqual(isUniqueViolation(real), true,
      `erro real não reconhecido como conflito: ${JSON.stringify({ code: real.code, errcode: real.errcode })}`);
  });

  await check('TC-F2-5: dryRun não persiste nada', async () => {
    const before = await as(async (tx) => ({
      versions: (await tx.run(SELECT.from(RuleVersions))).length,
      events: (await tx.run(SELECT.from(Events))).length,
      rules: (await tx.run(SELECT.from(Rules))).length,
    }));
    await call('dryRunRule', { definition: JSON.stringify({ field: 'eventType', operator: 'IS_SET' }), maxEvents: 10 });
    const after = await as(async (tx) => ({
      versions: (await tx.run(SELECT.from(RuleVersions))).length,
      events: (await tx.run(SELECT.from(Events))).length,
      rules: (await tx.run(SELECT.from(Rules))).length,
    }));
    assert.deepStrictEqual(after, before, 'dryRun alterou o estado persistido');
  });

  await check('TC-F2-5b: dryRun recusa definição inválida e regra não publicada', async () => {
    await rejects(call('dryRunRule', { definition: '{"field":"x","operator":"REGEX","value":".*"}' }), 'rule_definition_invalid');
    await rejects(call('dryRunRule', { definition: 'não é json' }), 'rule_definition_invalid');
    const virgin = await call('UpsertSimpleRule', { name: 'sem publicação', field: 'a', operator: 'IS_SET' });
    await rejects(call('dryRunRule', { rule: virgin.ID }), 'rule_not_published');
  });

  // ── Content packs ────────────────────────────────────────────────────────
  await check('TC-F2-4: pack instala, é idempotente e a baseline fica protegida', async () => {
    const first = await call('installContentPack', { packId: 'btp-audit-baseline' });
    assert.strictEqual(first.skipped, false);
    assert.strictEqual(first.rulesCreated, 6, `esperava 6 regras, vieram ${first.rulesCreated}`);

    const packRules = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(packRules.length, 6);
    assert.ok(packRules.every((r) => r.baselineProtected === true), 'baselineProtected não herdada do pack');
    assert.ok(packRules.every((r) => r.currentVersionNo === 1), 'regra de pack sem versão publicada');

    // Idempotência: segunda instalação não duplica nada.
    const second = await call('installContentPack', { packId: 'btp-audit-baseline' });
    assert.deepStrictEqual({ created: second.rulesCreated, skipped: second.skipped }, { created: 0, skipped: true });
    const afterSecond = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(afterSecond.length, 6, 'segunda instalação duplicou regras');

    // GUARDA (M2): baseline não pode ser removida nem desativada.
    const target = packRules[0];
    await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: target.ID }))), 'rule_baseline_protected');
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: target.ID }))), 'rule_baseline_protected');
    await rejects(call('UpsertSimpleRule', { ID: target.ID, value: 'outra-coisa' }), 'rule_baseline_protected');

    const still = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: target.ID })));
    assert.ok(still && still.enabled === true, 'regra de baseline foi removida/desativada');
  });

  await check('TC-F2-4b: catálogo reflete instalação; pack inexistente → 404', async () => {
    const list = await call('listContentPacks', {});
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].packId, 'btp-audit-baseline');
    assert.strictEqual(list[0].installed, true);
    assert.strictEqual(list[0].ruleCount, 6);
    await rejects(call('installContentPack', { packId: 'não-existe' }), 'content_pack_not_found');
  });

  await check('TC-F2-9: idempotência de Events é estrutural (UNIQUE composto)', async () => {
    const dup = {
      source_ID: sourceId, nativeEventId: 'evt-0', payloadHash: 'h0',
      occurredAt: new Date().toISOString(), normalized: '{}',
    };
    let blocked = false;
    try { await db.run(INSERT.into(dbEvents).entries(dup)); } catch { blocked = true; }
    const rows = await as((tx) => tx.run(SELECT.from(Events).where({ nativeEventId: 'evt-0' })));
    assert.ok(blocked, 'INSERT duplicado não foi bloqueado pelo UNIQUE composto');
    assert.strictEqual(rows.length, 1, `evento duplicado entrou (${rows.length} linhas)`);
  });

  await check('TC-F2-10: auditoria identifica o TITULAR ao ler dado pessoal', async () => {
    // O plugin @cap-js/audit-logging avisa e DESCARTA o titular quando não
    // alcança uma entidade DataSubject ("Skipping data-subject enrichment").
    // Trilha sem titular não responde à pergunta que a auditoria existe para
    // responder — este caso falha se a semântica de db/data-privacy.cds
    // regredir para 'Other' sem associação (ADR-0018).
    const captured = [];
    const realWarn = console.warn;
    const realLog = console.log;
    console.warn = (...a) => captured.push(a.join(' '));
    console.log = (...a) => { const s = a.join(' '); if (/DataSubject/i.test(s)) captured.push(s); };
    try {
      await as((tx) => tx.run(SELECT.from(Events).columns('ID', 'actorId')));
    } finally {
      console.warn = realWarn;
      console.log = realLog;
    }
    const skipped = captured.filter((w) => /Skipping data-subject enrichment/i.test(w));
    assert.strictEqual(skipped.length, 0,
      `plugin descartou o titular: ${skipped[0]?.slice(0, 160)}`);
  });

  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
