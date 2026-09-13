#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-M18/M19/M21/M23 + ordenação do corpo + os casos F5 que sobreviveram ao
// ADR-0024 — pipeline de notificação contra o banco REAL da suíte (sqlite via
// cds.test), com o CANAL stubado.
//
// O canal stub devolve os SHAPES REAIS medidos na probe da ETAPA 0.4 contra o
// SMTP de produção — não shapes inventados. É isso que dá valor ao TC-CTX-7:
// os três modos de falha observados (550 sem `rejected`, 554 com `rejected`,
// aceito-sem-id) estão exatamente como o servidor os devolveu.
//
// O que MUDOU com o ADR-0024: a unidade de envio é a MATRIZ. Todo achado deste
// arquivo nasce com `matrix_ID` e toda lista de destinatários é
// `MatrixNotificationTargets` (a `NotificationTargets` global morreu). Os casos
// F5 preservados foram reescritos para esse modelo — não deletados.
//
// Discriminadores das mutações:
//   M2   (tratar retorno sem id como SENT)          → 'TC-CTX-7 …'  FALHA
//   M3   (remover guard status='NEW' do claim)      → 'TC-F5-3 …'   FALHA
//   M6   (ignorar digestEnabled na política)        → 'TC-F5-8 …'   FALHA
//   M-M7 (digest ignora a matriz e manda tudo       → 'TC-M18 …'    FALHA
//         para a PRIMEIRA lista)
//   CRIT_DISPLAY_ORDER trocado por CRIT_SEVERITY    → 'ORDENAÇÃO …' FALHA
//         no renderer (ordem de exibição vira ordem de severidade)
//   M-M11 (claim lê `Rules.notify` vivo e ignora    → 'TC-M8c …'    FALHA
//          o `notifyOverride` do vínculo)
//   M-M12 (snapshot de destinatários cortado por    → 'lista longa …' FALHA
//          CARACTERE em vez de por endereço)
//   M-M13 (payload das notificações gravado só no   → 'retomada …'  FALHA
//          FIM do laço de matrizes)
//   M-M14 ('matrixName' acrescentado a RAW_TOKENS   → 'renderer: escapa …' FALHA
//          no renderer — nome da matriz vai CRU)

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const queue = require('../../srv/lib/job-queue.js');
const digest = require('../../srv/lib/notify/digest.js');
const { verdictOf } = require('../../srv/lib/notify/mail-channel.js');
const { renderDigest, RAW_TOKENS } = require('../../srv/lib/notify/renderer.js');
const { parseRecipients, escapeHtml } = require('../../srv/lib/notify/sanitize.js');
const { CHANNELS } = require('../../srv/lib/notify/channels.js');

/** O template oficial (o mesmo arquivo que o pack-sync semeia na linha MANAGED). */
const MANAGED_HTML = fs.readFileSync(
  path.join(ROOT, 'srv', 'templates', 'digest-email.v1.0.0.html'), 'utf8'
);

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

/** Logger que GRAVA — os casos de fallback precisam provar que houve warn. */
function recorder() {
  const infos = [], warns = [], errors = [];
  return {
    infos, warns, errors,
    logger: {
      info: (...a) => infos.push(a.join(' ')),
      warn: (...a) => warns.push(a.join(' ')),
      error: (...a) => errors.push(a.join(' ')),
    },
  };
}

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

/**
 * Template de PROVA da ordenação: marcas curtas e sem ambiguidade, para a ordem
 * das cópias poder ser afirmada por igualdade de string exata em vez de por
 * `indexOf` no meio da marcação do template oficial.
 */
const PROBE_TEMPLATE =
  '<html><body>CELLS[<!-- CRITCELL:START -->(c:{{critLabel}}={{critCount}})<!-- CRITCELL:END -->{{summaryCells}}]'
  + 'ROWS[<!-- ROW:START -->(r:{{criticality}}/{{ruleName}})<!-- ROW:END -->{{findingsRows}}{{moreRow}}]</body></html>';

/** Células de resumo, na ordem em que saíram no HTML do template OFICIAL. */
function summaryCellsOf(html) {
  return [...html.matchAll(/<td width="25%" bgcolor="(#[0-9A-Fa-f]{6})"[^>]*>([A-Z]+)<br>(\d+)<\/td>/g)]
    .map((m) => ({ color: m[1], label: m[2], count: Number(m[3]) }));
}

/** Selos de criticidade das LINHAS, na ordem em que saíram no HTML oficial. */
function rowBadgesOf(html) {
  return [...html.matchAll(/font-weight:700;background:(#[0-9A-Fa-f]{6});">([A-Z]+)<\/span>/g)]
    .map((m) => ({ color: m[1], label: m[2] }));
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
    falhaDeBoot(e, say, 'modelo');
  }
  clearTimeout(CAO_BOOT);

  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', R = 'mav.context.Rules', E = 'mav.context.Events';
  const F = 'mav.context.Findings', N = 'mav.context.Notifications';
  const M = 'mav.context.RuleMatrices', T = 'mav.context.MatrixNotificationTargets';
  const MXR = 'mav.context.MatrixRules';
  const TPL = 'mav.context.NotificationTemplates', CFG = 'mav.context.NotificationSettings';

  // Filhas ANTES das mães: a limpeza roda na camada de banco, onde a composição
  // não apaga em cascata como apagaria pelo serviço.
  const WIPE = [
    F, N, T, 'mav.context.MatrixRules', 'mav.context.MatrixVersions', 'mav.context.MatrixSources',
    'mav.context.ContentPacks', M, 'mav.context.CooldownStates', 'mav.context.RuleVersions',
    E, R, S, TPL, CFG,
  ];

  async function clear() {
    for (const e of WIPE) await db.run(DELETE.from(e));
    await db.run(`DELETE FROM ${queue.TABLE}`);
  }

  /**
   * Matriz de fixture. Nasce inativa por design (P3) — aqui ela é ATIVADA
   * explicitamente porque o achado só existe se a matriz avaliou.
   */
  async function seedMatrix(name, { channel = 'SMTP_CENTRAL' } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(M).entries({
      ID, name, active: true, status: 'published', publishedVersion: 1,
      firstMatchWins: false, origin: 'USER', baselineProtected: false,
      notificationChannel: channel,
    }));
    return ID;
  }

  async function seedTarget(matrixId, address = 'ops@cliente.exemplo', enabled = true) {
    await db.run(INSERT.into(T).entries({ ID: cds.utils.uuid(), matrix_ID: matrixId, address, enabled }));
  }

  async function seedManagedTemplate() {
    await db.run(INSERT.into(TPL).entries({
      id: 'MANAGED', html: MANAGED_HTML, version: '1.0.0', lastSyncAt: new Date().toISOString(),
    }));
  }

  /**
   * Achado completo (fonte + regra + evento + finding). `matrix` null reproduz
   * o histórico anterior ao ADR-0024 (TC-M23).
   */
  async function seedFinding({
    matrix = null, criticality = 'HIGH', status = 'NEW', notify = true, i = 0, ruleName,
  } = {}) {
    const srcId = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID: srcId, destinationName: `d-${srcId.slice(0, 8)}` }));
    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: ruleName || `Regra ${i}`, field: 'eventType', operator: 'EQ', value: 'user.created',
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
      ID: fId, event_ID: evId, rule_ID: ruleId, matrix_ID: matrix, versionNo: 1,
      criticality, status, detectedAt: new Date(Date.UTC(2026, 7, 8, 12, 0, i)).toISOString(),
    }));
    return { fId, ruleId, evId };
  }

  /** Job DIGEST reivindicado de verdade (com owner/fencing da lib). */
  async function claimedDigestJob({ matrix } = {}) {
    await queue.enqueue(db, { kind: 'DIGEST', matrix: matrix ?? null, scheduledAt: Date.now() - 1000 });
    const job = await queue.claim(db, { owner: 'w-test', leaseSeconds: 60, logger: silent });
    assert.ok(job, 'claim não devolveu o job DIGEST');
    return job;
  }

  /** deps do executor com canal stubado (devolve um shape REAL). */
  function depsWith(raw, capture = {}) {
    capture.mails = [];
    return {
      cds,
      // O canal entra pelo REGISTRY (o `deliver` despacha por
      // `notification.channel`); o `render` real fica, então as asserções
      // sobre `subject`/`recipients` continuam valendo.
      channels: {
        SMTP_CENTRAL: {
          render: CHANNELS.SMTP_CENTRAL.render,
          send: async (mail) => {
            capture.mails.push(mail);
            capture.mail = mail;      // último enviado — os casos de 1 matriz usam este
            const v = verdictOf(raw);
            return { ...v, recipients: mail.recipients, raw };
          },
        },
      },
      enqueue: (d, j) => queue.enqueue(d, j),
    };
  }

  const notifications = () => db.run(SELECT.from(N));
  const findingsBy = (status) => db.run(SELECT.from(F).columns('ID').where({ status }));

  // ══ TC-F5-3: digest fim-a-fim (por matriz) ════════════════════════════════
  await check('TC-F5-3: claim leva só os NEW notificáveis, marca NOTIFIED e registra a entrega', async () => {
    await clear();
    const mx = await seedMatrix('Matriz F5-3');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1, criticality: 'CRITICAL' });
    await seedFinding({ matrix: mx, i: 2, criticality: 'LOW' });
    await seedFinding({ matrix: mx, i: 3, status: 'SUPPRESSED' });   // suprimido não entra
    await seedFinding({ matrix: mx, i: 4, notify: false });          // regra que não notifica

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
    assert.strictEqual(n.matrix_ID, mx, 'a entrega precisa apontar para a matriz que a originou');
    assert.ok(n.recipients.includes('ops@cliente.exemplo'), 'snapshot de destinatários não gravado');
    assert.match(cap.mail.subject, /CRITICAL/, 'assunto deveria destacar a maior criticidade');
  });

  await check('TC-F5-3b: 2º job concorrente não encontra nada e completa como no-op', async () => {
    await clear();
    const mx = await seedMatrix('Matriz F5-3b');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });

    const job1 = await claimedDigestJob();
    await digest.executor(job1, { db, logger: silent }, depsWith(RAW_SUCESSO));
    await db.run(`DELETE FROM ${queue.TABLE}`);

    const job2 = await claimedDigestJob();
    await digest.executor(job2, { db, logger: silent }, depsWith(RAW_SUCESSO));

    assert.strictEqual((await notifications()).length, 1, 'o 2º job criou notificação duplicada');
  });

  await check('TC-F5-3d: cap por e-mail respeitado; excedente segue NEW para o próximo ciclo', async () => {
    await clear();
    const mx = await seedMatrix('Matriz F5-3d');
    await seedTarget(mx);
    for (let i = 1; i <= 5; i++) await seedFinding({ matrix: mx, i });
    process.env.DIGEST_MAX_FINDINGS = '3';

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));
    delete process.env.DIGEST_MAX_FINDINGS;

    assert.strictEqual((await findingsBy('NOTIFIED')).length, 3, 'cap não respeitado');
    assert.strictEqual((await findingsBy('NEW')).length, 2, 'excedente deveria continuar NEW');
    assert.match(cap.mail.text, /e mais 2 achado/, 'o corpo precisa declarar o que ficou de fora');
  });

  // ══ TC-M18: um e-mail POR matriz, para a lista DELA ═══════════════════════
  await check('TC-M18: 2 matrizes ativas com listas distintas → 2 envios, cada um à SUA lista', async () => {
    await clear();
    const seg = await seedMatrix('Matriz Segurança');
    const fin = await seedMatrix('Matriz Financeiro');
    await seedTarget(seg, 'seg@cliente.exemplo');
    await seedTarget(seg, 'soc@cliente.exemplo');
    await seedTarget(fin, 'fin@cliente.exemplo');

    const a1 = await seedFinding({ matrix: seg, i: 1, criticality: 'CRITICAL' });
    const a2 = await seedFinding({ matrix: seg, i: 2, criticality: 'LOW' });
    const b1 = await seedFinding({ matrix: fin, i: 3, criticality: 'MEDIUM' });

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));

    // Uma Notification POR matriz, cada uma com a FK preenchida.
    const todas = await notifications();
    assert.strictEqual(todas.length, 2, `esperava 1 notificação por matriz, veio ${todas.length}`);
    const nSeg = todas.find((n) => n.matrix_ID === seg);
    const nFin = todas.find((n) => n.matrix_ID === fin);
    assert.ok(nSeg && nFin, 'Notifications.matrix precisa apontar para as DUAS matrizes');
    assert.strictEqual(nSeg.findingCount, 2);
    assert.strictEqual(nFin.findingCount, 1);
    assert.strictEqual(nSeg.recipients, 'seg@cliente.exemplo, soc@cliente.exemplo');
    assert.strictEqual(nFin.recipients, 'fin@cliente.exemplo');

    // Dois e-mails, cada um endereçado ao público DAQUELA matriz (M-M7).
    assert.strictEqual(cap.mails.length, 2, `esperava 2 envios, veio ${cap.mails.length}`);
    const mSeg = cap.mails.find((m) => m.subject.includes('Matriz Segurança'));
    const mFin = cap.mails.find((m) => m.subject.includes('Matriz Financeiro'));
    assert.ok(mSeg && mFin, 'o assunto de cada e-mail precisa citar o nome da SUA matriz');
    assert.deepStrictEqual(mSeg.recipients, ['seg@cliente.exemplo', 'soc@cliente.exemplo'],
      'o e-mail da matriz de segurança saiu para a lista errada (M-M7 viva?)');
    assert.deepStrictEqual(mFin.recipients, ['fin@cliente.exemplo'],
      'o e-mail da matriz financeira saiu para a lista errada (M-M7 viva?)');
    assert.ok(!mSeg.recipients.includes('fin@cliente.exemplo'), 'vazamento de público entre matrizes');
    assert.ok(!mFin.recipients.some((r) => r.startsWith('seg@') || r.startsWith('soc@')),
      'vazamento de público entre matrizes');

    // Assunto = nome da matriz + contagem + a criticidade mais grave DELA.
    assert.strictEqual(mSeg.subject, '[MAV Context Engine] Matriz Segurança — 2 achado(s) · CRITICAL');
    assert.strictEqual(mFin.subject, '[MAV Context Engine] Matriz Financeiro — 1 achado(s) · MEDIUM');

    // Cada achado ficou preso à notificação da SUA matriz.
    const fins = await db.run(SELECT.from(F).columns('ID', 'notification_ID', 'status'));
    const donoDe = (id) => fins.find((f) => f.ID === id);
    assert.strictEqual(donoDe(a1.fId).notification_ID, nSeg.ID);
    assert.strictEqual(donoDe(a2.fId).notification_ID, nSeg.ID);
    assert.strictEqual(donoDe(b1.fId).notification_ID, nFin.ID);
    assert.ok(fins.every((f) => f.status === 'NOTIFIED'), 'todos os 3 achados deveriam estar NOTIFIED');
  });

  // ══ TC-M8c: notifyOverride do vínculo manda na ENTREGA ═══════════════════
  await check('TC-M8c: notifyOverride=false cala a MATRIZ que pediu silêncio, não as outras', async () => {
    await clear();
    const calada = await seedMatrix('Matriz que pediu silêncio');
    const ouvinte = await seedMatrix('Matriz que quer receber');
    await seedTarget(calada, 'silencio@cliente.exemplo');
    await seedTarget(ouvinte, 'recebe@cliente.exemplo');

    // A MESMA regra nas duas matrizes: o mesmo evento gera 2 achados (a dedup é
    // por matriz — TC-M9) e o override decide quais deles viram e-mail.
    const a = await seedFinding({ matrix: ouvinte, i: 1 });
    const fCalado = cds.utils.uuid();
    await db.run(INSERT.into(F).entries({
      ID: fCalado, event_ID: a.evId, rule_ID: a.ruleId, matrix_ID: calada, versionNo: 1,
      criticality: 'HIGH', status: 'NEW', detectedAt: new Date(Date.UTC(2026, 7, 8, 12, 0, 1)).toISOString(),
    }));
    await db.run(INSERT.into(MXR).entries([
      { matrix_ID: ouvinte, rule_ID: a.ruleId, enabled: true, sortOrder: 0 },
      { matrix_ID: calada, rule_ID: a.ruleId, enabled: true, sortOrder: 0, notifyOverride: false },
    ]));

    const candidatos = await digest.claimableFindings(db, cds, 50);
    assert.deepStrictEqual(candidatos.map((c) => c.ID), [a.fId],
      'o achado da matriz com notifyOverride=false entrou no claim — o silêncio pedido não valeu na entrega');

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));

    assert.strictEqual(cap.mails.length, 1, 'a matriz silenciada recebeu e-mail assim mesmo');
    assert.deepStrictEqual(cap.mails[0].recipients, ['recebe@cliente.exemplo']);
    const porId = Object.fromEntries((await db.run(SELECT.from(F).columns('ID', 'status'))).map((f) => [f.ID, f.status]));
    assert.strictEqual(porId[a.fId], 'NOTIFIED');
    assert.strictEqual(porId[fCalado], 'NEW',
      'o achado silenciado precisa continuar VISÍVEL como NEW — supressão nunca é apagar');

    // Caminho INVERSO: regra muda no catálogo + override que LIGA no vínculo.
    // Sem ele, `notifyOverride` seria documentado e inerte num dos dois sentidos.
    await db.run(UPDATE(R).set({ notify: false }).where({ ID: a.ruleId }));
    await db.run(UPDATE(MXR).set({ notifyOverride: true }).where({ matrix_ID: calada, rule_ID: a.ruleId }));
    const agora = await digest.claimableFindings(db, cds, 50);
    assert.deepStrictEqual(agora.map((c) => c.ID), [fCalado],
      'notifyOverride=true sobre regra notify=false continua sem chegar ao e-mail');

    // E a política não pode sair antes pelo atalho de `Rules.notify`: com a
    // regra muda, `notify=true` não existe em lugar nenhum do tenant e só o
    // override do vínculo mantém o digest vivo.
    await db.run(`DELETE FROM ${queue.TABLE}`);
    await db.run(UPDATE(N).set({ sentAt: new Date(Date.now() - 24 * 60 * 60_000).toISOString() }));  // fora da cadência
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(r.enqueued, `o atalho por Rules.notify matou o digest da matriz com override: ${JSON.stringify(r)}`);
  });

  // ══ TC-M19: matriz sem destinatário habilitado ════════════════════════════
  await check('TC-M19: matriz sem destinatário LIBERA os achados dela; as outras seguem', async () => {
    await clear();
    const ok = await seedMatrix('Matriz com lista');
    const off = await seedMatrix('Matriz com lista desligada');
    const vazia = await seedMatrix('Matriz sem lista nenhuma');
    await seedTarget(ok, 'ops@cliente.exemplo');
    await seedTarget(off, 'desabilitado@cliente.exemplo', false);   // existe mas está off
    // `vazia` não tem nem linha de destinatário.

    const fOk = await seedFinding({ matrix: ok, i: 1 });
    const fOff = await seedFinding({ matrix: off, i: 2 });
    const fVazia = await seedFinding({ matrix: vazia, i: 3 });

    const rec = recorder();
    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: rec.logger }, depsWith(RAW_SUCESSO, cap));

    // Só a matriz com lista gerou entrega — e nenhuma linha órfã ficou para trás.
    const todas = await notifications();
    assert.strictEqual(todas.length, 1, `só a matriz com lista deveria notificar, vieram ${todas.length}`);
    assert.strictEqual(todas[0].matrix_ID, ok);
    assert.strictEqual(cap.mails.length, 1, 'matriz sem destinatário não pode gerar envio');

    // Os achados dos grupos sem público VOLTAM a NEW (nunca NOTIFIED sem entrega).
    const porId = Object.fromEntries((await db.run(SELECT.from(F).columns('ID', 'status', 'notification_ID')))
      .map((f) => [f.ID, f]));
    assert.strictEqual(porId[fOk.fId].status, 'NOTIFIED');
    assert.strictEqual(porId[fOff.fId].status, 'NEW', 'achado ficou preso em NOTIFIED sem envio');
    assert.strictEqual(porId[fVazia.fId].status, 'NEW', 'achado ficou preso em NOTIFIED sem envio');
    assert.strictEqual(porId[fOff.fId].notification_ID, null, 'a liberação precisa soltar também a FK');
    assert.strictEqual(porId[fVazia.fId].notification_ID, null, 'a liberação precisa soltar também a FK');

    // O operador tem que enxergar POR QUE aquele grupo não saiu.
    const semDestinatario = rec.warns.filter((w) => /sem destinat/i.test(w));
    assert.strictEqual(semDestinatario.length, 2, `esperava 1 warn por matriz sem lista, veio ${rec.warns.length}`);
    assert.ok(semDestinatario.some((w) => w.includes('Matriz com lista desligada')));
    assert.ok(semDestinatario.some((w) => w.includes('Matriz sem lista nenhuma')));
  });

  await check('TC-M19b: configurada a lista, o ciclo seguinte entrega o que tinha sido liberado', async () => {
    await clear();
    const mx = await seedMatrix('Matriz que ganhou lista depois');
    const f = await seedFinding({ matrix: mx, i: 1 });

    const job1 = await claimedDigestJob();
    await digest.executor(job1, { db, logger: silent }, depsWith(RAW_SUCESSO));
    assert.strictEqual((await notifications()).length, 0, 'sem lista não há entrega');
    await db.run(`DELETE FROM ${queue.TABLE}`);

    await seedTarget(mx, 'tarde@cliente.exemplo');
    const cap = {};
    const job2 = await claimedDigestJob();
    await digest.executor(job2, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));

    const [n] = await notifications();
    assert.strictEqual(n.status, 'SENT', 'o achado liberado precisa sair no ciclo seguinte');
    assert.strictEqual(n.matrix_ID, mx);
    assert.deepStrictEqual(cap.mail.recipients, ['tarde@cliente.exemplo']);
    const [row] = await db.run(SELECT.from(F).columns('status').where({ ID: f.fId }));
    assert.strictEqual(row.status, 'NOTIFIED');
  });

  // ══ TC-M23: legado (matrix NULL) fora do claim ════════════════════════════
  await check('TC-M23: Findings legados com matrix NULL não entram no claim', async () => {
    await clear();
    const mx = await seedMatrix('Matriz nova');
    await seedTarget(mx);
    const novo = await seedFinding({ matrix: mx, i: 1 });
    const legado = await seedFinding({ matrix: null, i: 2 });

    const candidatos = await digest.claimableFindings(db, cds, 50);
    assert.deepStrictEqual(candidatos.map((c) => c.ID), [novo.fId],
      'achado sem matriz não tem lista a quem entregar — não pode ser candidato');

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));

    const [n] = await notifications();
    assert.strictEqual(n.findingCount, 1, 'o legado entrou no e-mail de uma matriz que não o produziu');
    const porId = Object.fromEntries((await db.run(SELECT.from(F).columns('ID', 'status')))
      .map((f) => [f.ID, f.status]));
    assert.strictEqual(porId[novo.fId], 'NOTIFIED');
    assert.strictEqual(porId[legado.fId], 'NEW', 'o legado precisa continuar visível como NEW, não NOTIFIED');
  });

  await check('TC-M23b: tenant só com legado NÃO enfileira digest (mesmo predicado do claim)', async () => {
    await clear();
    // A matriz existe (senão o curto-circuito `sem matrizes` esconderia o filtro).
    const mx = await seedMatrix('Matriz sem achado');
    await seedTarget(mx);
    await seedFinding({ matrix: null, i: 1 });

    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(r.enqueued, undefined, 'achado legado não pode acordar o digest');
    assert.strictEqual(r.skipped[mx], 'no_new_findings',
      `o skip é POR matriz (ADR-0026), veio ${JSON.stringify(r)}`);
  });

  // ══ TC-CTX-7: anti-falso-SENT com os 4 shapes REAIS ══════════════════════
  await check('TC-CTX-7: sucesso real → SENT com messageId do SMTP (nunca UUID interno)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz CTX-7');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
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
    const mx = await seedMatrix('Matriz CTX-7b');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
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
    const mx = await seedMatrix('Matriz CTX-7c');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    const job = await claimedDigestJob();
    await assert.rejects(
      digest.executor(job, { db, logger: silent }, depsWith(RAW_554_COM_REJECTED)),
      (e) => e.code === 'notification_delivery_failed'
    );
    const [n] = await notifications();
    assert.strictEqual(n.status, 'FAILED');
    assert.match(n.reason, /554/);
  });

  await check('TC-CTX-7d: aceito sem messageId → ACCEPTED_NO_ID (não é SENT nem FAILED)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz CTX-7d');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_ACEITO_SEM_ID));

    const [n] = await notifications();
    assert.strictEqual(n.status, 'ACCEPTED_NO_ID', 'aceite sem prova precisa de estado próprio (L1)');
    assert.strictEqual(n.deliveryId, null, 'sem id real, o campo de correlação fica VAZIO');
    assert.match(n.reason, /sem identificador/i);
  });

  await check('TC-CTX-7e: retry reusa a MESMA notificação (falha não vira 2 e-mails)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz CTX-7e');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });

    const job = await claimedDigestJob();
    await assert.rejects(digest.executor(job, { db, logger: silent }, depsWith(RAW_550_SEM_REJECTED)));
    const primeira = (await notifications())[0];

    // Retry: o job carrega os IDs das notificações no payload.
    const jobRow = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: job.ID }));
    assert.match(String(jobRow.payload), /"notifications"/, 'o payload precisa guardar os grupos para a retomada');
    const retryJob = { ...job, payload: jobRow.payload };
    await digest.executor(retryJob, { db, logger: silent }, depsWith(RAW_SUCESSO));

    const todas = await notifications();
    assert.strictEqual(todas.length, 1, 'o retry criou uma notificação nova — seriam 2 e-mails');
    assert.strictEqual(todas[0].ID, primeira.ID);
    assert.strictEqual(todas[0].status, 'SENT');
  });

  await check('TC-CTX-7f: falha numa matriz não cala as outras (retomada reenvia só o que faltou)', async () => {
    await clear();
    const boa = await seedMatrix('Matriz A que entrega');
    const ruim = await seedMatrix('Matriz B que falha');
    await seedTarget(boa, 'a@cliente.exemplo');
    await seedTarget(ruim, 'b@cliente.exemplo');
    await seedFinding({ matrix: boa, i: 1 });
    await seedFinding({ matrix: ruim, i: 2 });

    // Canal que recusa SÓ o e-mail da matriz B — o teste do isolamento.
    const enviados = [];
    const deps = {
      cds,
      channels: {
        SMTP_CENTRAL: {
          render: CHANNELS.SMTP_CENTRAL.render,
          send: async (mail) => {
            enviados.push(mail.subject);
            const raw = mail.recipients.includes('b@cliente.exemplo') ? RAW_550_SEM_REJECTED : RAW_SUCESSO;
            return { ...verdictOf(raw), recipients: mail.recipients, raw };
          },
        },
      },
      enqueue: (d, j) => queue.enqueue(d, j),
    };

    const job = await claimedDigestJob();
    await assert.rejects(digest.executor(job, { db, logger: silent }, deps),
      (e) => e.code === 'notification_delivery_failed');
    assert.strictEqual(enviados.length, 2, 'a falha de um grupo não pode impedir a tentativa do outro');

    const porMatriz = Object.fromEntries((await notifications()).map((n) => [n.matrix_ID, n]));
    assert.strictEqual(porMatriz[boa].status, 'SENT');
    assert.strictEqual(porMatriz[ruim].status, 'FAILED');

    // Retomada: só a que não saiu é reenviada.
    const jobRow = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: job.ID }));
    const cap = {};
    await digest.executor({ ...job, payload: jobRow.payload }, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));
    assert.strictEqual(cap.mails.length, 1, 'a retomada reenviou um grupo que já tinha sido entregue');
    assert.deepStrictEqual(cap.mails[0].recipients, ['b@cliente.exemplo']);
    assert.strictEqual((await notifications()).length, 2, 'a retomada não pode criar notificação nova');
  });

  await check('retomada: o payload guarda cada grupo ASSIM que ele é criado (queda no meio do laço)', async () => {
    await clear();
    const a = await seedMatrix('Matriz A do payload');
    const b = await seedMatrix('Matriz B do payload');
    await seedTarget(a, 'a@cliente.exemplo');
    await seedTarget(b, 'b@cliente.exemplo');
    await seedFinding({ matrix: a, i: 1 });
    await seedFinding({ matrix: b, i: 2 });

    // Queda DEPOIS de a 1ª notificação existir e de os achados dela já estarem
    // NOTIFIED. Com o payload gravado só no fim do laço, a retomada não acha os
    // IDs, cai no claim novo — que só enxerga `NEW` — e aqueles achados de
    // segurança nunca mais entram em digest nenhum, sem erro e sem warn.
    let matrizes = 0;
    const deps = {
      cds,
      channels: {
        SMTP_CENTRAL: {
          render: CHANNELS.SMTP_CENTRAL.render,
          send: async () => { throw new Error('a queda acontece antes do envio'); },
        },
      },
      enqueue: (d, j) => queue.enqueue(d, j),
      matrixTargets: async (d, c, matrixId) => {
        if (++matrizes > 1) throw new Error('queda simulada do processo');
        return digest.matrixTargets(d, c, matrixId);
      },
    };
    const job = await claimedDigestJob();
    await assert.rejects(digest.executor(job, { db, logger: silent }, deps), /queda simulada/);

    const criadas = (await notifications()).map((n) => n.ID);
    assert.strictEqual(criadas.length, 1, 'fixture: só a 1ª matriz deveria ter virado notificação');
    const jobRow = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: job.ID }));
    const payload = JSON.parse(jobRow.payload || '{}');
    assert.deepStrictEqual(payload.notifications, criadas,
      'o job caiu com achados NOTIFIED e sem o ID da notificação no payload — eles nunca mais sairiam');
    assert.strictEqual((await findingsBy('NOTIFIED')).length, 2,
      'fixture: o claim acontece ANTES da notificação existir — é exatamente por isso que o ID '
      + 'precisa ir para o payload na hora, e não no fim do laço');
  });

  // ══ TC-M21: seleção e fallback do template (ADR-0025) ════════════════════
  await check('TC-M21: templateMode=CUSTOM usa a linha CUSTOM', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do template');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await seedManagedTemplate();
    await db.run(INSERT.into(TPL).entries({
      id: 'CUSTOM', html: '<html><body>MARCA-DO-CLIENTE {{findingsRows}}</body></html>',
    }));
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', templateMode: 'CUSTOM' }));

    const rec = recorder();
    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: rec.logger }, depsWith(RAW_SUCESSO, cap));

    assert.ok(cap.mail.html.includes('MARCA-DO-CLIENTE'), 'o modo CUSTOM não usou a moldura do cliente');
    assert.ok(!cap.mail.html.includes('finding(s) ·'), 'saiu a moldura MANAGED com o modo em CUSTOM');
    assert.strictEqual(rec.warns.length, 0, `CUSTOM válido não deveria gerar warn: ${rec.warns.join(' | ')}`);
  });

  await check('TC-M21b: CUSTOM AUSENTE com templateMode=CUSTOM → MANAGED + warn', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do template');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await seedManagedTemplate();
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', templateMode: 'CUSTOM' }));   // sem linha CUSTOM

    const rec = recorder();
    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: rec.logger }, depsWith(RAW_SUCESSO, cap));

    // `finding(s) ·` é do arquivo oficial (inglês); o embutido do renderer diz
    // `achado(s) ·` — é assim que se distingue MANAGED de último-recurso.
    assert.ok(cap.mail.html.includes('finding(s) ·'), 'o fallback deveria ser a linha MANAGED do banco');
    assert.ok(cap.mail.html.includes('MAV Context Engine — Matriz do template'));
    assert.ok(rec.warns.some((w) => w.includes('CUSTOM')), `esperava warn citando CUSTOM: ${rec.warns.join(' | ')}`);
    const [n] = await notifications();
    assert.strictEqual(n.status, 'SENT', 'template inválido não pode impedir a entrega');
  });

  await check('TC-M21c: CUSTOM SEM {{findingsRows}} → MANAGED + warn (e-mail nunca sai vazio)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do template');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await seedManagedTemplate();
    // Inserida NA CAMADA DE BANCO de propósito: pela action a linha seria
    // recusada com `template_invalid` (TC-M22). O fallback existe para a linha
    // que entrou por outro caminho — migração, script, seed manual.
    await db.run(INSERT.into(TPL).entries({
      id: 'CUSTOM', html: '<html><body>MARCA-DO-CLIENTE sem token nenhum</body></html>',
    }));
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', templateMode: 'CUSTOM' }));

    const rec = recorder();
    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: rec.logger }, depsWith(RAW_SUCESSO, cap));

    assert.ok(!cap.mail.html.includes('MARCA-DO-CLIENTE'), 'moldura sem {{findingsRows}} foi usada mesmo assim');
    assert.ok(cap.mail.html.includes('finding(s) ·'), 'deveria ter caído para a linha MANAGED');
    assert.ok(rec.warns.some((w) => w.includes('{{findingsRows}}')),
      `o warn precisa dizer QUAL token falta: ${rec.warns.join(' | ')}`);
  });

  await check('TC-M21d: templateMode=MANAGED ignora a linha CUSTOM existente', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do template');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await seedManagedTemplate();
    await db.run(INSERT.into(TPL).entries({
      id: 'CUSTOM', html: '<html><body>MARCA-DO-CLIENTE {{findingsRows}}</body></html>',
    }));
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', templateMode: 'MANAGED' }));

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));
    assert.ok(!cap.mail.html.includes('MARCA-DO-CLIENTE'), 'o modo MANAGED não pode escolher a linha do cliente');
    assert.ok(cap.mail.html.includes('finding(s) ·'));
  });

  // ══ ORDENAÇÃO do corpo (ADR-0025 decisão 2) ══════════════════════════════
  await check('ORDENAÇÃO fim-a-fim: linhas e células saem do MENOR para o MAIOR no HTML entregue', async () => {
    await clear();
    const mx = await seedMatrix('Matriz da ordem');
    await seedTarget(mx);
    await seedManagedTemplate();
    // Semeados na ordem INVERSA da exibição (o claim ordena por detectedAt):
    // sem a ordenação do renderer, o HTML sairia CRITICAL→LOW.
    await seedFinding({ matrix: mx, i: 1, criticality: 'CRITICAL', ruleName: 'regra-critical' });
    await seedFinding({ matrix: mx, i: 2, criticality: 'HIGH', ruleName: 'regra-high' });
    await seedFinding({ matrix: mx, i: 3, criticality: 'MEDIUM', ruleName: 'regra-medium' });
    await seedFinding({ matrix: mx, i: 4, criticality: 'LOW', ruleName: 'regra-low' });

    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO, cap));
    const html = cap.mail.html;

    const linhas = rowBadgesOf(html);
    assert.strictEqual(linhas.length, 4, `esperava 4 linhas no HTML, achei ${linhas.length}`);
    assert.deepStrictEqual(linhas.map((l) => l.label), ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      'as linhas não saíram do menor para o maior (CRIT_DISPLAY_ORDER trocada por CRIT_SEVERITY?)');
    assert.deepStrictEqual(linhas.map((l) => l.color), ['#4CAF50', '#FF9800', '#F44336', '#D32F2F'],
      'a cor do selo não acompanhou a criticidade da linha');

    const celulas = summaryCellsOf(html);
    assert.strictEqual(celulas.length, 4, `esperava 4 células de resumo, achei ${celulas.length}`);
    assert.deepStrictEqual(celulas.map((c) => c.label), ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      'as células de resumo não saíram do menor para o maior');
    assert.deepStrictEqual(celulas.map((c) => c.count), [1, 1, 1, 1]);

    // A ordem dos NOMES DE REGRA confirma que quem foi reordenado foi a linha
    // inteira, não só o selo de criticidade.
    const idx = ['regra-low', 'regra-medium', 'regra-high', 'regra-critical'].map((n) => html.indexOf(n));
    assert.ok(idx.every((v) => v > 0), 'algum nome de regra não chegou ao corpo');
    assert.deepStrictEqual([...idx].sort((a, b) => a - b), idx, 'as linhas não foram reordenadas inteiras');

    // E o ASSUNTO continua anunciando a MAIS GRAVE — as duas ordens são distintas.
    assert.strictEqual(cap.mail.subject, '[MAV Context Engine] Matriz da ordem — 4 achado(s) · CRITICAL');

    // O texto alternativo segue a MESMA ordem de exibição.
    const posTexto = ['[LOW]', '[MEDIUM]', '[HIGH]', '[CRITICAL]'].map((t) => cap.mail.text.indexOf(t));
    assert.ok(posTexto.every((v) => v > 0), 'o corpo em texto perdeu alguma criticidade');
    assert.deepStrictEqual([...posTexto].sort((a, b) => a - b), posTexto,
      'o corpo em texto não seguiu a ordem de exibição');
  });

  await check('ORDENAÇÃO (renderer puro): cópias do molde saem em LOW→MEDIUM→HIGH→CRITICAL', async () => {
    const r = renderDigest({
      findings: [
        { criticality: 'HIGH', ruleName: 'r-high', actorId: 'a@b', occurredAt: '2026-08-08T10:00:00Z', normalized: '{}' },
        { criticality: 'CRITICAL', ruleName: 'r-critical', actorId: 'a@b', occurredAt: '2026-08-08T11:00:00Z', normalized: '{}' },
        { criticality: 'LOW', ruleName: 'r-low', actorId: 'a@b', occurredAt: '2026-08-08T09:00:00Z', normalized: '{}' },
        { criticality: 'MEDIUM', ruleName: 'r-medium', actorId: 'a@b', occurredAt: '2026-08-08T08:00:00Z', normalized: '{}' },
      ],
      totalPending: 4,
      matrixName: 'Matriz da ordem',
      template: PROBE_TEMPLATE,
      logger: silent,
    });

    assert.ok(r.html.includes('CELLS[(c:LOW=1)(c:MEDIUM=1)(c:HIGH=1)(c:CRITICAL=1)]'),
      `ordem das células errada: ${r.html}`);
    assert.ok(r.html.includes('ROWS[(r:LOW/r-low)(r:MEDIUM/r-medium)(r:HIGH/r-high)(r:CRITICAL/r-critical)]'),
      `ordem das linhas errada: ${r.html}`);
    assert.match(r.subject, /· CRITICAL$/, 'o assunto precisa citar a MAIS GRAVE (ordem de severidade)');
  });

  // ══ TC-F5-8: kill-switch do cliente (P11 / mutação M6) ════════════════════
  await check('TC-F5-8: digestEnabled=false → NENHUM job enfileirado; detecção continua', async () => {
    await clear();
    const mx = await seedMatrix('Matriz F5-8');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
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
    const mx = await seedMatrix('Matriz F5-8b');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await db.run(INSERT.into(CFG).entries({ id: 'DEFAULT', digestEnabled: false }));
    await digest.schedule(db, { logger: silent }, { cds });

    await db.run(UPDATE(CFG).set({ digestEnabled: true }).where({ id: 'DEFAULT' }));
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(r.enqueued, `esperava job enfileirado após religar, veio ${JSON.stringify(r)}`);
  });

  await check('TC-F5-8c: sem linha de settings o default é HABILITADO (sem seed obrigatório)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz F5-8c');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(r.enqueued, 'ausência de configuração deveria significar habilitado');
  });

  // ══ Política: demais condições ════════════════════════════════════════════
  await check('digest-schedule: não enfileira sem achados NEW nem com job vivo', async () => {
    await clear();
    const mx = await seedMatrix('Matriz da política');
    await seedTarget(mx);

    // Tenant sem NENHUMA regra notificável: sai antes de olhar achados.
    const semRegras = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(semRegras.skipped, 'no_notifiable_rules');

    // Regra existe, mas o achado já foi notificado: nada NOVO a enviar.
    const { fId } = await seedFinding({ matrix: mx, i: 9 });
    await db.run(UPDATE(F).set({ status: 'NOTIFIED' }).where({ ID: fId }));
    const semAchados = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(semAchados.skipped[mx], 'no_new_findings');

    await seedFinding({ matrix: mx, i: 1 });
    const primeiro = await digest.schedule(db, { logger: silent }, { cds });
    assert.ok(primeiro.enqueued);
    const segundo = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(segundo.skipped[mx], 'digest_job_alive', 'política duplicou job com um vivo na fila da MESMA matriz');
  });

  await check('digest-schedule: respeita a cadência desde o último envio', async () => {
    await clear();
    const mx = await seedMatrix('Matriz da cadência');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await db.run(INSERT.into(N).entries({
      ID: cds.utils.uuid(), status: 'SENT', channel: 'SMTP_CENTRAL', matrix_ID: mx,
      recipients: 'x@y.z', findingCount: 1, deliveryId: '<id@x>',
      sentAt: new Date(Date.now() - 5 * 60_000).toISOString(),   // 5 min atrás
    }));
    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(r.skipped[mx], 'cadence_not_due', `esperava respeitar a cadência, veio ${JSON.stringify(r)}`);
  });

  // ══ TC-M25..M27: cadência de digest POR MATRIZ (ADR-0026) ═════════════════

  await check('TC-M25: cadência independente — a matriz urgente enfileira, a vizinha respeita o relógio dela', async () => {
    await clear();
    // O caso do operador: "RH" avisa de hora em hora (aqui: 15 min), o resto é
    // resumo diário. A geral acabou de entregar; a urgente tem achado novo.
    const urgente = await seedMatrix('RH — acessos críticos');
    await db.run(UPDATE(M).set({ digestEveryMinutes: 15 }).where({ ID: urgente }));
    const geral = await seedMatrix('Resumo geral');
    await db.run(UPDATE(M).set({ digestEveryMinutes: 1440 }).where({ ID: geral }));
    await seedTarget(urgente); await seedTarget(geral);

    await seedFinding({ matrix: urgente, i: 1 });
    await seedFinding({ matrix: geral, i: 2 });
    // A urgente entregou há 30 min (fora da janela de 15); a geral há 30 min
    // (DENTRO da janela de 1440) — só a urgente está vencida.
    for (const [mx, minAgo] of [[urgente, 30], [geral, 30]]) {
      await db.run(INSERT.into(N).entries({
        ID: cds.utils.uuid(), status: 'SENT', channel: 'SMTP_CENTRAL', matrix_ID: mx,
        recipients: 'x@y.z', findingCount: 1, deliveryId: '<id@x>',
        sentAt: new Date(Date.now() - minAgo * 60_000).toISOString(),
      }));
    }

    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.deepStrictEqual(Array.isArray(r.enqueued) ? r.enqueued.length : 0, 1,
      `esperava UM job (só a urgente), veio ${JSON.stringify(r)}`);
    assert.strictEqual(r.skipped[geral], 'cadence_not_due', 'a geral deveria respeitar a própria cadência');

    // O job gravado carrega a MATRIZ (R1 do PLAN: sem isso ele cai no caminho
    // legado em silêncio e o teste ainda passaria pelo formato do retorno).
    const jobs = await db.run(`SELECT matrix_ID AS "matrix_ID" FROM ${queue.TABLE} WHERE kind = 'DIGEST' AND status = 'QUEUED'`);
    assert.strictEqual(jobs.length, 1);
    assert.strictEqual(jobs[0].matrix_ID, urgente, 'o job precisa nascer com a matriz da janela vencida');
  });

  await check('TC-M26: job vivo de UMA matriz não bloqueia a política para as outras', async () => {
    await clear();
    const a = await seedMatrix('Matriz A');
    const b = await seedMatrix('Matriz B');
    await seedTarget(a); await seedTarget(b);
    await seedFinding({ matrix: a, i: 1 });
    await seedFinding({ matrix: b, i: 2 });

    // Job vivo SÓ de A.
    await queue.enqueue(db, { kind: 'DIGEST', matrix: a, scheduledAt: Date.now() });

    const r = await digest.schedule(db, { logger: silent }, { cds });
    assert.strictEqual(r.skipped[a], 'digest_job_alive', 'A tem job vivo — não pode duplicar');
    assert.strictEqual(Array.isArray(r.enqueued) ? r.enqueued.length : 0, 1,
      `B deveria enfileirar mesmo com A ocupada, veio ${JSON.stringify(r)}`);
    const jobs = await db.run(`SELECT matrix_ID AS "matrix_ID" FROM ${queue.TABLE} WHERE kind = 'DIGEST' AND status = 'QUEUED'`);
    assert.deepStrictEqual(new Set(jobs.map((j) => j.matrix_ID)), new Set([a, b]));
  });

  await check('TC-M27: executor com matriz entrega SÓ ela; job legado (sem matriz) entrega todas', async () => {
    await clear();
    const a = await seedMatrix('Matriz A');
    const b = await seedMatrix('Matriz B');
    await seedTarget(a, 'a@cliente.exemplo'); await seedTarget(b, 'b@cliente.exemplo');
    await seedFinding({ matrix: a, i: 1 });
    await seedFinding({ matrix: b, i: 2 });

    // 1º ato — job COM matriz: só A sai; o achado de B permanece NEW.
    const capture = {};
    const jobA = await claimedDigestJob({ matrix: a });
    assert.strictEqual(jobA.matrix_ID, a, 'a fila precisa devolver a matriz do job ao executor');
    await digest.executor(jobA, { db, logger: silent }, depsWith(RAW_SUCESSO, capture));
    assert.strictEqual(capture.mails.length, 1, 'um job por matriz = um e-mail');
    assert.deepStrictEqual(capture.mails[0].recipients, ['a@cliente.exemplo']);
    const statusPorMatriz = async () => Object.fromEntries(
      (await db.run(SELECT.from(F).columns('matrix_ID', 'status'))).map((f) => [f.matrix_ID, f.status]));
    let st = await statusPorMatriz();
    assert.strictEqual(st[a], 'NOTIFIED');
    assert.strictEqual(st[b], 'NEW', 'o job da matriz A não pode reivindicar o achado de B');

    // 2º ato — job LEGADO (sem matriz, em voo no upgrade): comportamento antigo.
    const capture2 = {};
    const legado = await claimedDigestJob();
    await digest.executor(legado, { db, logger: silent }, depsWith(RAW_SUCESSO, capture2));
    assert.strictEqual(capture2.mails.length, 1, 'só B tinha achado NEW — um e-mail');
    assert.deepStrictEqual(capture2.mails[0].recipients, ['b@cliente.exemplo']);
    st = await statusPorMatriz();
    assert.strictEqual(st[b], 'NOTIFIED', 'o caminho legado precisa continuar entregando');
  });

  // ══ TC-F5-3e: corrida REAL do claim (mutação M3) ══════════════════════════
  await check('TC-F5-3e: dois claims concorrentes não levam o MESMO achado (guard status=NEW)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz da corrida');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    await seedFinding({ matrix: mx, i: 2 });

    // Os dois claims recebem a MESMA lista de candidatos; o guard no UPDATE é a
    // ÚNICA coisa que impede o segundo de sobrescrever a posse do primeiro —
    // sem ele, o mesmo achado entraria em dois e-mails.
    const ids = (await digest.claimableFindings(db, cds, 50)).map((c) => c.ID);
    assert.strictEqual(ids.length, 2, 'fixture: os 2 achados deveriam ser candidatos');

    const nA = cds.utils.uuid();
    const nB = cds.utils.uuid();
    const [a, b] = await Promise.all([
      digest.claimFindings(db, cds, nA, ids),
      digest.claimFindings(db, cds, nB, ids),
    ]);

    assert.strictEqual(a + b, 2, `os dois claims somaram ${a + b} — deveriam dividir exatamente os 2 achados`);
    const marcados = await db.run(SELECT.from(F).columns('ID', 'notification_ID').where({ status: 'NOTIFIED' }));
    assert.strictEqual(marcados.length, 2);
    const donos = new Set(marcados.map((m) => m.notification_ID));
    assert.ok(!donos.has(null), 'achado ficou sem dono');
    assert.ok([...donos].every((d) => d === nA || d === nB), 'posse foi parar num id fora dos dois claims');
  });

  await check('releaseFindings devolve só o que ESTA notificação reivindicou', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do release');
    const meu = await seedFinding({ matrix: mx, i: 1 });
    const alheio = await seedFinding({ matrix: mx, i: 2 });

    const nA = cds.utils.uuid(), nB = cds.utils.uuid();
    await digest.claimFindings(db, cds, nA, [meu.fId]);
    await digest.claimFindings(db, cds, nB, [alheio.fId]);

    const soltos = await digest.releaseFindings(db, cds, nA);
    assert.strictEqual(soltos, 1, `esperava soltar 1 achado, soltou ${soltos}`);
    const porId = Object.fromEntries((await db.run(SELECT.from(F).columns('ID', 'status', 'notification_ID')))
      .map((f) => [f.ID, f]));
    assert.strictEqual(porId[meu.fId].status, 'NEW');
    assert.strictEqual(porId[meu.fId].notification_ID, null);
    assert.strictEqual(porId[alheio.fId].status, 'NOTIFIED', 'a liberação vazou para o lote de outra notificação');
    assert.strictEqual(porId[alheio.fId].notification_ID, nB);
  });

  // ══ TC-F5-5: guards de conteúdo de regra (via SERVICE) ════════════════════
  //
  // TC-F5-6 (copyContentPack) foi REMOVIDO: a action deixou de existir no
  // ADR-0024 — o pack agora é uma matriz gerenciada e a cópia inerte é provada
  // por `copyMatrix`/`copyRule` em test-rule-motor.js.
  await check('TC-F5-5: PATCH de CONTEÚDO em regra PACK → 403; estado continua livre', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Regra managed', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'HIGH', enabled: true, notify: true, origin: 'PACK', baselineProtected: false,
    }));

    // CONTEÚDO (da MAV) → recusado, ancorado no CÓDIGO do contrato de erro.
    await assert.rejects(
      as((tx) => tx.run(UPDATE('MainService.Rules').set({ value: 'meu-valor' }).where({ ID: ruleId }))),
      (e) => e.code === 'rule_pack_content_immutable',
      'alteração de conteúdo em regra PACK deveria ser recusada (mutação M5 viva?)'
    );

    // ESTADO (do cliente) → permitido
    await as((tx) => tx.run(UPDATE('MainService.Rules').set({ enabled: false, notify: false }).where({ ID: ruleId })));
    const depois = await db.run(SELECT.one.from(R).where({ ID: ruleId }));
    assert.strictEqual(depois.enabled, false, 'o cliente precisa poder silenciar uma regra managed');
    assert.strictEqual(depois.value, 'a', 'o conteúdo não pode ter mudado');
  });

  await check('TC-F5-5d: a ACTION honra a mesma imutabilidade do PATCH (DT-CTX-UPSERT-PACK-GUARD-01)', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: 'Regra managed (action)', field: 'eventType', operator: 'EQ', value: 'a',
      criticality: 'HIGH', enabled: true, notify: true, origin: 'PACK', baselineProtected: false,
    }));

    // A action era a porta dos fundos: o MESMO pedido que o PATCH recusa com
    // 403 passava por aqui e reescrevia conteúdo gerenciado.
    await assert.rejects(
      as((tx) => tx.send('UpsertSimpleRule', { ID: ruleId, value: 'meu-valor' })),
      (e) => e.code === 'rule_pack_content_immutable',
      'a action contorna a imutabilidade que o PATCH aplica'
    );
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: ruleId }))).value, 'a',
      'a action reescreveu conteúdo managed no banco');

    // O ESTADO operacional continua livre pela action (a guarda é por dimensão).
    await as((tx) => tx.send('UpsertSimpleRule', { ID: ruleId, enabled: false }));
    assert.strictEqual((await db.run(SELECT.one.from(R).where({ ID: ruleId }))).enabled, false,
      'a guarda passou a bloquear o estado operacional, que é do cliente');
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

    await assert.rejects(
      as((tx) => tx.run(UPDATE('MainService.Rules').set({ enabled: false }).where({ ID: ruleId }))),
      (e) => e.code === 'rule_baseline_protected'
    );
    await assert.rejects(
      as((tx) => tx.run(DELETE.from('MainService.Rules').where({ ID: ruleId }))),
      (e) => e.code === 'rule_baseline_protected'
    );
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

  // ══ TC-F5-7: destinatário tipado, agora POR MATRIZ (L9/L10) ══════════════
  await check('TC-F5-7: destinatário inválido da MATRIZ é recusado no SERVICE (L9/L10)', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
    const mx = await seedMatrix('Matriz dos destinatários');

    await assert.rejects(
      as((tx) => tx.run(INSERT.into('MainService.MatrixNotificationTargets')
        .entries({ matrix_ID: mx, address: 'nao-e-email' }))),
      (e) => e.code === 'notification_target_invalid'
    );
    await assert.rejects(
      as((tx) => tx.run(INSERT.into('MainService.MatrixNotificationTargets')
        .entries({ matrix_ID: mx, address: '   ' }))),
      (e) => e.code === 'notification_target_invalid'
    );

    await as((tx) => tx.run(INSERT.into('MainService.MatrixNotificationTargets')
      .entries({ matrix_ID: mx, address: '  ops@cliente.exemplo  ' })));
    const t = await db.run(SELECT.one.from(T));
    assert.strictEqual(t.address, 'ops@cliente.exemplo', 'endereço deveria ser normalizado (trim)');
    assert.strictEqual(t.matrix_ID, mx, 'o destinatário precisa nascer preso à SUA matriz');
    assert.strictEqual(t.enabled, true, 'destinatário novo nasce habilitado');
  });

  // ══ TC-CTX-22a + higiene do corpo ════════════════════════════════════════
  await check('TC-CTX-22a: canal da entrega é o declarado NA MATRIZ (default SMTP_CENTRAL)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do canal');
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, depsWith(RAW_SUCESSO));
    const [n] = await notifications();
    assert.strictEqual(n.channel, 'SMTP_CENTRAL', 'sem configuração avançada, o canal é o central');
  });

  // ══ TC-OCP-4/5: o canal da linha DESPACHA (registry aberto a extensão) ═════
  await check('TC-OCP-4: canal novo entrega pelo registry — digest.js não é editado', async () => {
    await clear();
    // A matriz declara um canal que o produto não conhece; o registry injetado
    // sim. Se `deliver` voltasse a chamar um transporte fixo, o `render` do FAKE
    // não veria achado nenhum e o `deliveryId` viria do canal errado.
    const mx = await seedMatrix('Matriz do canal novo', { channel: 'FAKE' });
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });

    const visto = {};
    const deps = {
      cds,
      channels: {
        FAKE: {
          // Shape PRÓPRIO do canal — o pipeline não pode presumir {subject,html}.
          render: (input) => {
            visto.findings = input.findings;
            visto.matrixName = input.matrixName;
            return { corpoDoCanalFake: `achados=${input.findings.length}` };
          },
          send: async (payload) => {
            visto.payload = payload;
            return { outcome: 'SENT', deliveryId: 'fake-1', reason: null };
          },
        },
      },
      enqueue: (d, j) => queue.enqueue(d, j),
    };

    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: silent }, deps);

    const [n] = await notifications();
    assert.strictEqual(n.status, 'SENT');
    assert.strictEqual(n.deliveryId, 'fake-1', 'o id de entrega não veio do canal declarado na linha');
    assert.strictEqual(visto.findings?.length, 1, 'o render do canal novo não recebeu os achados');
    assert.strictEqual(visto.matrixName, 'Matriz do canal novo');
    assert.strictEqual(visto.payload?.corpoDoCanalFake, 'achados=1',
      'o send recebeu um shape que não é o do render deste canal');
    assert.deepStrictEqual(visto.payload?.recipients, ['ops@cliente.exemplo']);
  });

  await check('TC-OCP-5: canal sem implementação falha TIPADO — nunca cai em default silencioso', async () => {
    await clear();
    const mx = await seedMatrix('Matriz do canal órfão', { channel: 'XPTO' });
    await seedTarget(mx);
    await seedFinding({ matrix: mx, i: 1 });

    // `channels` DEFAULT (registry real): 'XPTO' não existe em lugar nenhum.
    const job = await claimedDigestJob();
    await assert.rejects(
      digest.executor(job, { db, logger: silent }, { cds, enqueue: (d, j) => queue.enqueue(d, j) }),
      (e) => e.code === 'notify_unknown_channel'
    );

    const [n] = await notifications();
    assert.strictEqual(n.status, 'FAILED', 'entrega impossível não pode ficar PENDING em silêncio');
    assert.match(String(n.reason), /notify_unknown_channel/,
      `o motivo gravado não traz o código do contrato de erro: ${n.reason}`);
    assert.match(String(n.reason), /XPTO/, 'o motivo não diz QUAL canal faltou');
    assert.strictEqual(n.deliveryId, null, 'sem envio não há id de entrega');
  });

  await check('renderer: escapa dado de terceiro antes de entrar na moldura (linha E esqueleto)', async () => {
    const r = renderDigest({
      findings: [
        { criticality: 'LOW', ruleName: 'baixa', actorId: 'a@b', occurredAt: '2026-08-08T10:00:00Z', normalized: '{"eventType":"x"}' },
        { criticality: 'CRITICAL', ruleName: '<script>alert(1)</script>', actorId: 'evil"@b', occurredAt: '2026-08-08T11:00:00Z', normalized: '{"eventType":"y"}' },
      ],
      totalPending: 2,
      // O nome da matriz é dado do CLIENTE (String(200) sem validação de
      // conteúdo no CREATE) e entra no ESQUELETO, não no molde de linha: sem
      // este par, um token novo em RAW_TOKENS injetaria HTML no cabeçalho do
      // digest de todos os destinatários daquela matriz sem nenhum caso falhar.
      matrixName: '<img src=x onerror=alert(1)>',
      template: MANAGED_HTML,
      logger: silent,
    });
    assert.ok(!r.html.includes('<script>'), 'HTML injetado passou para o corpo do e-mail');
    assert.ok(r.html.includes('&lt;script&gt;'), 'o conteúdo deveria aparecer escapado');
    assert.ok(!r.html.includes('<img src=x'), 'o nome da matriz entrou CRU no esqueleto do template');
    assert.ok(r.html.includes('&lt;img'), 'o nome da matriz deveria aparecer escapado');
    assert.ok(!/\{\{\w+\}\}/.test(r.html), 'token do template vazou sem valor para o e-mail');
    assert.ok(!r.html.includes('ROW:START') && !r.html.includes('CRITCELL:START'),
      'a marca do molde ficou no e-mail — o bloco é gabarito, não conteúdo');
    assert.match(r.subject, /CRITICAL/);

    // A lista de tokens NÃO escapados é contrato fechado: tudo o que está nela
    // é HTML que o próprio renderer montou. Acrescentar um token de DADO aqui é
    // o que transforma o parágrafo acima em injeção.
    assert.deepStrictEqual(RAW_TOKENS, ['summaryCells', 'findingsRows', 'moreRow'],
      'RAW_TOKENS mudou — todo token novo aqui passa a ser interpolado CRU no e-mail');
  });

  await check('lista longa de destinatários: o snapshot é cortado por ENDEREÇO, com warn (nunca fragmento)', async () => {
    await clear();
    const mx = await seedMatrix('Matriz da lista longa');
    // Endereços realistas: 40 deles não cabem em `Notifications.recipients`
    // (String(1000)), e o corte por CARACTERE produziria um fragmento que ainda
    // casa com o EMAIL_RE — entrega para o destinatário errado.
    const enderecos = Array.from({ length: 40 }, (_, k) =>
      `destinatario.numero.${String(k + 1).padStart(2, '0')}@empresa-cliente.com.br`);
    for (const address of enderecos) await seedTarget(mx, address);
    await seedFinding({ matrix: mx, i: 1 });

    const rec = recorder();
    const cap = {};
    const job = await claimedDigestJob();
    await digest.executor(job, { db, logger: rec.logger }, depsWith(RAW_SUCESSO, cap));

    const [n] = await notifications();
    assert.ok(n.recipients.length <= digest.RECIPIENTS_MAX_CHARS,
      `o snapshot não cabe na coluna: ${n.recipients.length} caracteres`);
    const gravados = digest.recipientsOf(n);
    assert.deepStrictEqual(gravados.filter((a) => !enderecos.includes(a)), [],
      'endereço DEFORMADO no snapshot — o corte foi por caractere');
    assert.deepStrictEqual(cap.mail.recipients, gravados,
      'o envio saiu para uma lista diferente da registrada na auditoria');
    assert.ok(rec.warns.some((w) => /ficaram FORA/.test(w)),
      `perder destinatário em silêncio é o defeito: ${rec.warns.join(' | ')}`);
  });

  await check('sanitize: CR/LF fora dos headers, duplicatas e inválidos fora da lista', async () => {
    const out = parseRecipients(['a@b.co', 'a@B.co', 'lixo', 'c@d.co\r\nBcc: invasor@x.com', ''], { logger: silent });
    assert.deepStrictEqual(out, ['a@b.co', 'c@d.co Bcc: invasor@x.com'].filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)));
    assert.strictEqual(out.length, 1, 'endereço com CR/LF não pode virar destinatário válido');
    assert.strictEqual(escapeHtml('<b>&"'), '&lt;b&gt;&amp;&quot;');
  });

  await clear();
  say(`\n${failures} failed`);
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
