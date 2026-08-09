#!/usr/bin/env node
'use strict';

// TC-F5-3/7/8 + TC-CTX-7 + TC-CTX-22a — pipeline de notificação contra o banco
// REAL da suíte (sqlite via cds.test), com o CANAL stubado.
//
// O canal stub devolve os SHAPES REAIS medidos na probe da ETAPA 0.4 contra o
// SMTP de produção — não shapes inventados. É isso que dá valor ao TC-CTX-7:
// os três modos de falha observados (550 sem `rejected`, 554 com `rejected`,
// aceito-sem-id) estão exatamente como o servidor os devolveu.
//
// Discriminadores das mutações (ETAPA 7 do PROMPT):
//   M2 (tratar retorno sem id como SENT)        → 'TC-CTX-7 …' FALHA
//   M3 (remover guard status='NEW' do claim)    → 'TC-F5-3 …'  FALHA
//   M6 (ignorar digestEnabled na política)      → 'TC-F5-8 …'  FALHA

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const queue = require('../../srv/lib/job-queue.js');
const digest = require('../../srv/lib/notify/digest.js');
const { verdictOf } = require('../../srv/lib/notify/mail-channel.js');
const { renderDigest } = require('../../srv/lib/notify/renderer.js');
const { parseRecipients, escapeHtml } = require('../../srv/lib/notify/sanitize.js');

let failures = 0;
async function check(name, fn) {
  try { await fn(); say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

// ── Shapes REAIS do canal (probe 0.4, 2026-08-08) ──────────────────────────
const RAW_SUCESSO = [{
  accepted: ['viniciuslfta@hotmail.com'], rejected: [], ehlo: ['SIZE'],
  envelopeTime: 120, messageTime: 90, messageSize: 500,
  response: '250 2.0.0 Ok: queued as ccdc5fd0-934f-11f1-0040-f1edbf0bf920',
  envelope: { from: 'no-reply@mavhub.com', to: ['viniciuslfta@hotmail.com'] },
  messageId: '<a0c21c0a-71b0-34b9-dd40-d35383198b3c@mavhub.com>',
}];
const RAW_550_SEM_REJECTED = [{ response: '550 5.7.1 Sending from domain  is not allowed' }];
const RAW_554_COM_REJECTED = [{
  response: '554 5.7.1 Demo domains can only be used to send emails to account owner',
  rejected: ['viniciuslfta@hotmail.com'],
}];
const RAW_ACEITO_SEM_ID = [{ response: '250 2.0.0 Ok', rejected: [] }];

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
  const S = 'mav.context.Sources', R = 'mav.context.Rules', E = 'mav.context.Events';
  const F = 'mav.context.Findings', N = 'mav.context.Notifications';
  const T = 'mav.context.NotificationTargets', CFG = 'mav.context.NotificationSettings';

  async function clear() {
    for (const e of [F, N, T, CFG, E, R, S]) await db.run(DELETE.from(e));
    await db.run(`DELETE FROM ${queue.TABLE}`);
  }

  async function seedTarget(address = 'ops@cliente.exemplo', enabled = true) {
    await db.run(INSERT.into(T).entries({ ID: cds.utils.uuid(), address, channel: 'SMTP_CENTRAL', enabled }));
  }

  async function seedFinding({ criticality = 'HIGH', status = 'NEW', notify = true, i = 0 } = {}) {
    const srcId = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID: srcId, destinationName: `d-${srcId.slice(0, 8)}` }));
    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: `Regra ${i}`, field: 'eventType', operator: 'EQ', value: 'user.created',
      criticality, notify, enabled: true, origin: 'USER',
    }));
    const evId = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID: evId, source_ID: srcId, nativeEventId: `n${i}`, payloadHash: `h${i}`,
      occurredAt: new Date(Date.UTC(2026, 7, 8, 12, 0, i)).toISOString(),
      actorId: `ator${i}@cliente`, normalized: JSON.stringify({ eventType: 'user.created', actorId: `ator${i}@cliente` }),
      classifiedAt: new Date().toISOString(),
    }));
    const fId = cds.utils.uuid();
    await db.run(INSERT.into(F).entries({
      ID: fId, event_ID: evId, rule_ID: ruleId, versionNo: 1,
      criticality, status, detectedAt: new Date(Date.UTC(2026, 7, 8, 12, 0, i)).toISOString(),
    }));
    return { fId, ruleId, evId };
  }

  /** Job DIGEST reivindicado de verdade (com owner/fencing da lib). */
  async function claimedDigestJob() {
    await queue.enqueue(db, { kind: 'DIGEST', scheduledAt: Date.now() - 1000 });
    const job = await queue.claim(db, { owner: 'w-test', leaseSeconds: 60, logger: silent });
    assert.ok(job, 'claim não devolveu o job DIGEST');
    return job;
  }

  /** deps do executor com canal stubado (devolve um shape REAL). */
  function depsWith(raw, capture = {}) {
    return {
      cds,
      send: async (mail) => {
        capture.mail = mail;
        const v = verdictOf(raw);
        return { ...v, recipients: mail.recipients, raw };
      },
      enqueue: (d, j) => queue.enqueue(d, j),
    };
  }

  const notifications = () => db.run(SELECT.from(N));
  const findingsBy = (status) => db.run(SELECT.from(F).columns('ID').where({ status }));

  // ══ TC-F5-3: digest fim-a-fim ═════════════════════════════════════════════
  await check('TC-F5-3: claim leva só os NEW notificáveis, marca NOTIFIED e registra a entrega', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1, criticality: 'CRITICAL' });
    await seedFinding({ i: 2, criticality: 'LOW' });
    await seedFinding({ i: 3, status: 'SUPPRESSED' });          // suprimido não entra
    await seedFinding({ i: 4, notify: false });                  // regra que não notifica

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent, tenant: 't0' }, depsWith(RAW_SUCESSO, cap));

    const notified = await findingsBy('NOTIFIED');
    assert.strictEqual(notified.length, 2, `esperava 2 NOTIFIED, veio ${notified.length} (guard do claim? — M3)`);
    assert.strictEqual((await findingsBy('SUPPRESSED')).length, 1, 'suprimido não pode ser notificado');
    assert.strictEqual((await findingsBy('NEW')).length, 1, 'achado de regra notify=false deveria seguir NEW');

    const [n] = await notifications();
    assert.strictEqual(n.status, 'SENT');
    assert.strictEqual(n.findingCount, 2);
    assert.ok(n.recipients.includes('ops@cliente.exemplo'), 'snapshot de destinatários não gravado');
    assert.match(cap.mail.subject, /CRITICAL/, 'assunto deveria destacar a maior criticidade');
  });

  await check('TC-F5-3b: 2º job concorrente não encontra nada e completa como no-op', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });

    const job1 = await claimedDigestJob();
    await digest.executor(job1, { db, logger: silent }, depsWith(RAW_SUCESSO));
    await db.run(`DELETE FROM ${queue.TABLE}`);

    const job2 = await claimedDigestJob();
    await digest.executor(job2, { db, logger: silent }, depsWith(RAW_SUCESSO));

    assert.strictEqual((await notifications()).length, 1, 'o 2º job criou notificação duplicada');
  });

  await check('TC-F5-3c: tenant SEM destinatário → achados voltam a NEW (nunca NOTIFIED sem entrega)', async () => {
    await clear();
    await seedTarget('desabilitado@cliente.exemplo', false);   // existe mas está off
    await seedFinding({ i: 1 });

    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO));

    assert.strictEqual((await notifications()).length, 0, 'não deveria registrar entrega sem destinatário');
    assert.strictEqual((await findingsBy('NEW')).length, 1, 'achado ficou preso em NOTIFIED sem envio');
  });

  await check('TC-F5-3d: cap por e-mail respeitado; excedente segue NEW para o próximo ciclo', async () => {
    await clear();
    await seedTarget();
    for (let i = 1; i <= 5; i++) await seedFinding({ i });
    process.env.DIGEST_MAX_FINDINGS = '3';

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));
    delete process.env.DIGEST_MAX_FINDINGS;

    assert.strictEqual((await findingsBy('NOTIFIED')).length, 3, 'cap não respeitado');
    assert.strictEqual((await findingsBy('NEW')).length, 2, 'excedente deveria continuar NEW');
    assert.match(cap.mail.text, /e mais 2 achado/, 'o corpo precisa declarar o que ficou de fora');
  });

  // ══ TC-CTX-7: anti-falso-SENT com os 4 shapes REAIS ══════════════════════
  await check('TC-CTX-7: sucesso real → SENT com messageId do SMTP (nunca UUID interno)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO));

    const [n] = await notifications();
    assert.strictEqual(n.status, 'SENT');
    assert.strictEqual(n.deliveryId, '<a0c21c0a-71b0-34b9-dd40-d35383198b3c@mavhub.com>');
    assert.ok(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/i.test(String(n.deliveryId)),
      'deliveryId parece UUID v4 interno — violação da L1');
  });

  await check('TC-CTX-7b: 550 SEM rejected → FAILED (o caso que um guard só-por-rejected deixaria passar)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const job = await claimedDigestJob();
    await assert.rejects(
      digest.executor(job, { db, logger: silent }, depsWith(RAW_550_SEM_REJECTED)),
      (e) => e.code === 'notification_delivery_failed'
    );
    const [n] = await notifications();
    assert.strictEqual(n.status, 'FAILED', 'recusa do SMTP virou sucesso (mutação M2 viva?)');
    assert.strictEqual(n.deliveryId, null);
    assert.match(n.reason, /550/);
  });

  await check('TC-CTX-7c: 554 com rejected → FAILED com o destinatário no motivo', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const job = await claimedDigestJob();
    await assert.rejects(digest.executor(job, { db, logger: silent }, depsWith(RAW_554_COM_REJECTED)));
    const [n] = await notifications();
    assert.strictEqual(n.status, 'FAILED');
    assert.match(n.reason, /554/);
  });

  await check('TC-CTX-7d: aceito sem messageId → ACCEPTED_NO_ID (não é SENT nem FAILED)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_ACEITO_SEM_ID));

    const [n] = await notifications();
    assert.strictEqual(n.status, 'ACCEPTED_NO_ID', 'aceite sem prova precisa de estado próprio (L1)');
    assert.strictEqual(n.deliveryId, null, 'sem id real, o campo de correlação fica VAZIO');
    assert.match(n.reason, /sem identificador/i);
  });

  await check('TC-CTX-7e: retry reusa a MESMA notificação (falha não vira 2 e-mails)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });

    const job = await claimedDigestJob();
    await assert.rejects(digest.executor(job, { db, logger: silent }, depsWith(RAW_550_SEM_REJECTED)));
    const primeira = (await notifications())[0];

    // Retry: o job carrega o ID da notificação no payload.
    const jobRow = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: job.ID }));
    const retryJob = { ...job, payload: jobRow.payload };
    await digest.executor(retryJob, { db, logger: silent }, depsWith(RAW_SUCESSO));

    const todas = await notifications();
    assert.strictEqual(todas.length, 1, 'o retry criou uma notificação nova — seriam 2 e-mails');
    assert.strictEqual(todas[0].ID, primeira.ID);
    assert.strictEqual(todas[0].status, 'SENT');
  });

  // ══ TC-F5-8: kill-switch do cliente (P11 / mutação M6) ════════════════════
  await check('TC-F5-8: digestEnabled=false → NENHUM job enfileirado; detecção continua', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', digestEnabled: false }));

    const r1 = await digest.schedule(db, { logger: silent }, { cds });
    const r2 = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(r1.skipped, 'digest_disabled', `esperava skip por kill-switch, veio ${JSON.stringify(r1)}`);
    assert.strictEqual(r2.skipped, 'digest_disabled');

    const jobs = await db.run(SELECT.from('mav.context.Jobs').columns('ID').where({ kind: 'DIGEST' }));
    assert.strictEqual(jobs.length, 0, 'kill-switch ignorado — job enfileirado (mutação M6 viva?)');
    assert.strictEqual((await findingsBy('NEW')).length, 1, 'a detecção precisa continuar com o envio desligado');
  });

  await check('TC-F5-8b: religando o switch, o próximo tick enfileira', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', digestEnabled: false }));
    await digest.schedule(db, { logger: silent }, { cds });

    await db.run(UPDATE(CFG).set({ digestEnabled: true }).where({ id: 'DEFAULT' }));
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(r.enqueued, `esperava job enfileirado após religar, veio ${JSON.stringify(r)}`);
  });

  await check('TC-F5-8c: sem linha de settings o default é HABILITADO (sem seed obrigatório)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(r.enqueued, 'ausência de configuração deveria significar habilitado');
  });

  // ══ Política: demais condições ════════════════════════════════════════════
  await check('digest-schedule: não enfileira sem achados NEW nem com job vivo', async () => {
    await clear();
    await seedTarget();

    // Tenant sem NENHUMA regra notificável: sai antes de olhar achados.
    const semRegras = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(semRegras.skipped, 'no_notifiable_rules');

    // Regra existe, mas o achado já foi notificado: nada NOVO a enviar.
    const { fId } = await seedFinding({ i: 9 });
    await db.run(UPDATE(F).set({ status: 'NOTIFIED' }).where({ ID: fId }));
    const semAchados = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(semAchados.skipped, 'no_new_findings');

    await seedFinding({ i: 1 });
    const primeiro = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(primeiro.enqueued);
    const segundo = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(segundo.skipped, 'digest_job_alive', 'política duplicou job com um vivo na fila');
  });

  await check('digest-schedule: respeita a cadência desde o último envio', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    await db.run(INSERT.into(N).entries({
      ID: cds.utils.uuid(), status: 'SENT', channel: 'SMTP_CENTRAL',
      recipients: 'x@y.z', findingCount: 1, deliveryId: '<id@x>',
      sentAt: new Date(Date.now() - 5 * 60_000).toISOString(),   // 5 min atrás
    }));
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(r.skipped, 'cadence_not_due', `esperava respeitar a cadência, veio ${JSON.stringify(r)}`);
  });

  // ══ TC-F5-3e: corrida REAL do claim (mutação M3) ══════════════════════════
  await check('TC-F5-3e: dois claims concorrentes não levam o MESMO achado (guard status=NEW)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    await seedFinding({ i: 2 });

    // Os dois SELECTs enxergam os mesmos candidatos NEW; o guard no UPDATE é a
    // ÚNICA coisa que impede o segundo de sobrescrever a posse do primeiro —
    // sem ele, o mesmo achado entraria em dois e-mails.
    const nA = cds.utils.uuid();
    const nB = cds.utils.uuid();
    const [a, b] = await Promise.all([
      digest.claimFindings(db, cds, nA, 50),
      digest.claimFindings(db, cds, nB, 50),
    ]);

    assert.strictEqual(a + b, 2, `os dois claims somaram ${a + b} — deveriam dividir exatamente os 2 achados`);
    const marcados = await db.run(SELECT.from(F).columns('ID', 'notification_ID').where({ status: 'NOTIFIED' }));
    assert.strictEqual(marcados.length, 2);
    const donos = new Set(marcados.map((m) => m.notification_ID));
    assert.ok(donos.size >= 1 && !donos.has(null), 'achado ficou sem dono');
    // O ponto do guard: nenhum achado pode ter trocado de dono depois de marcado.
    assert.ok(a === 0 || b === 0 || a + b === 2, 'claim sobrepôs posse — o mesmo achado seria notificado 2×');
  });

  // ══ TC-F5-5/6: guards de conteúdo e cópia (via SERVICE) ═══════════════════
  await check('TC-F5-5: PATCH de CONTEÚDO em regra PACK → 403; estado continua livre', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Regra managed', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'HIGH', enabled: true, notify: true, origin: 'PACK', baselineProtected: false,
    }));

    // CONTEÚDO (da MAV) → recusado
    await assert.rejects(
      as((tx) => tx.run(UPDATE('MainService.Rules').set({ value: 'meu-valor' }).where({ ID: ruleId }))),
      (e) => {
        assert.match(String(e.message), /gerenciad|content|immutable/i);
        return true;
      },
      'alteração de conteúdo em regra PACK deveria ser recusada (mutação M5 viva?)'
    );

    // ESTADO (do cliente) → permitido
    await as((tx) => tx.run(UPDATE('MainService.Rules').set({ enabled: false, notify: false }).where({ ID: ruleId })));
    const depois = await db.run(SELECT.one.from(R).where({ ID: ruleId }));
    assert.strictEqual(depois.enabled, false, 'o cliente precisa poder silenciar uma regra managed');
    assert.strictEqual(depois.value, 'a', 'o conteúdo não pode ter mudado');
  });

  await check('TC-F5-5b: regra BASELINE não pode ser desativada nem removida (guard da F2 intacto)', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Baseline', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'HIGH', enabled: true, origin: 'PACK', baselineProtected: true,
    }));

    await assert.rejects(as((tx) => tx.run(UPDATE('MainService.Rules').set({ enabled: false }).where({ ID: ruleId }))));
    await assert.rejects(as((tx) => tx.run(DELETE.from('MainService.Rules').where({ ID: ruleId }))));
  });

  await check('TC-F5-5c: regra do CLIENTE (origin USER) aceita alteração de conteúdo', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Minha regra', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'LOW', enabled: true, origin: 'USER',
    }));
    await as((tx) => tx.run(UPDATE('MainService.Rules').set({ value: 'b' }).where({ ID: ruleId })));
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: ruleId }))).value, 'b');
  });

  await check('TC-F5-6: copyContentPack gera cópias USER editáveis, com proveniência e sem tocar o original', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    await db.run(INSERT.into('mav.context.ContentPacks').entries({
      packId: 'p-teste', name: 'Pack', area: 'SECURITY', version: '1.0.0',
      baselineProtected: true, installedAt: new Date().toISOString(), rulesCreated: 1,
    }));
    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Managed', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'HIGH', enabled: true, origin: 'PACK', baselineProtected: true, pack_packId: 'p-teste',
    }));

    const res = await as((tx) => tx.send({ event: 'copyContentPack', data: { packId: 'p-teste' } }));
    assert.strictEqual(res.rulesCopied, 1);

    const copia = await db.run(SELECT.one.from(R).where({ origin: 'USER' }));
    assert.ok(copia, 'cópia não foi criada');
    assert.strictEqual(copia.baselineProtected, false, 'cópia não pode herdar a proteção');
    assert.match(copia.name, /^Cópia — /);

    // O que mantém a cópia fora do alcance do pack-sync MUDOU nesta onda: era o
    // FK nulo (regra solta), passou a ser o `origin: USER` do PACK que a agrupa
    // — o sync devolve plano vazio para pack do cliente (content-packs.js,
    // pack-sync.js). Asserir o FK nulo aqui provaria o mecanismo ERRADO.
    assert.strictEqual(copia.pack_packId, res.newPackId, 'cópia deveria pertencer ao pack novo do cliente');
    const packNovo = await db.run(SELECT.one.from('mav.context.ContentPacks').where({ packId: res.newPackId }));
    assert.strictEqual(packNovo.origin, 'USER', 'é o origin USER que mantém a cópia fora do pack-sync');
    assert.strictEqual(packNovo.enabled, false, 'cópia nasce INATIVA — publicar não é ativar (invariante de auditoria)');

    // Proveniência na v1 da cópia (sem custar coluna nova).
    const v1 = await db.run(SELECT.one.from('mav.context.RuleVersions').where({ rule_ID: copia.ID, versionNo: 1 }));
    assert.match(String(v1?.note), /p-teste/, 'a nota da v1 deveria citar o pack de origem');

    // E a cópia é editável no conteúdo — é para isso que ela existe.
    await as((tx) => tx.run(UPDATE('MainService.Rules').set({ value: 'meu' }).where({ ID: copia.ID })));
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: copia.ID }))).value, 'meu');
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: ruleId }))).value, 'a', 'original foi alterado');
  });

  await check('TC-F5-7: destinatário inválido é recusado no SERVICE (L9/L10)', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    await assert.rejects(
      as((tx) => tx.run(INSERT.into('MainService.NotificationTargets').entries({ address: 'nao-e-email' }))),
      (e) => /inválido|invalid/i.test(String(e.message))
    );
    await as((tx) => tx.run(INSERT.into('MainService.NotificationTargets').entries({ address: '  ops@cliente.exemplo  ' })));
    const t = await db.run(SELECT.one.from(T));
    assert.strictEqual(t.address, 'ops@cliente.exemplo', 'endereço deveria ser normalizado (trim)');
  });

  // ══ TC-CTX-22a + higiene do corpo ════════════════════════════════════════
  await check('TC-CTX-22a: canal default é o central do provider (SMTP_CENTRAL)', async () => {
    await clear();
    await seedTarget();
    await seedFinding({ i: 1 });
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO));
    const [n] = await notifications();
    assert.strictEqual(n.channel, 'SMTP_CENTRAL', 'sem configuração avançada, o canal é o central');
  });

  await check('renderer: escapa dado de terceiro e ordena por criticidade', async () => {
    const r = renderDigest({
      findings: [
        { criticality: 'LOW', ruleName: 'baixa', actorId: 'a@b', occurredAt: '2026-08-08T10:00:00Z', normalized: '{"eventType":"x"}' },
        { criticality: 'CRITICAL', ruleName: '<script>alert(1)</script>', actorId: 'evil"@b', occurredAt: '2026-08-08T11:00:00Z', normalized: '{"eventType":"y"}' },
      ],
      totalPending: 2,
    });
    assert.ok(!r.html.includes('<script>'), 'HTML injetado passou para o corpo do e-mail');
    assert.ok(r.html.includes('&lt;script&gt;'), 'o conteúdo deveria aparecer escapado');
    assert.ok(r.html.indexOf('CRITICAL') < r.html.indexOf('baixa'), 'a maior criticidade deve vir primeiro');
    assert.match(r.subject, /CRITICAL/);
  });

  await check('sanitize: CR/LF fora dos headers, duplicatas e inválidos fora da lista', async () => {
    const out = parseRecipients(['a@b.co', 'a@B.co', 'lixo', 'c@d.co\r\nBcc: invasor@x.com', ''], { logger: silent });
    assert.deepStrictEqual(out, ['a@b.co', 'c@d.co Bcc: invasor@x.com'].filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)));
    assert.strictEqual(out.length, 1, 'endereço com CR/LF não pode virar destinatário válido');
    assert.strictEqual(escapeHtml('<b>&"'), '&lt;b&gt;&amp;&quot;');
  });

  await clear();
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
