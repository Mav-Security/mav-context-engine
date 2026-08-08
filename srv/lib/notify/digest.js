'use strict';

/**
 * digest.js — executor do kind `DIGEST` + a POLÍTICA `digest-schedule`.
 *
 * Mesma separação do ADR-0016 §4 que a F4 fixou: a fila é mecânica genérica; o
 * que é resumo, cadência e kill-switch vive aqui.
 *
 * Invariantes que os testes provam por mutação:
 *   M2  `SENT` exige identificador REAL do canal (o guard mora no mail-channel);
 *   M3  o claim de achados é set-based com guard `status='NEW'` — dois jobs
 *       concorrentes não enviam o mesmo achado duas vezes;
 *   M6  `digestEnabled=false` impede o ENFILEIRAMENTO (não há job no-op
 *       recorrente), e a detecção continua.
 *
 * Retomada de falha: o job carrega o ID da `Notification` no payload. No retry,
 * o executor reusa a MESMA notificação (os achados já estão marcados com a FK)
 * em vez de reivindicar um lote novo — senão uma falha de SMTP transformaria
 * um digest em dois e-mails.
 */

const queue = require('../job-queue');
const { affectedRows } = require('../job-queue');
const { renderDigest } = require('./renderer');
const mailChannel = require('./mail-channel');

const FINDINGS = 'mav.context.Findings';
const RULES = 'mav.context.Rules';
const EVENTS = 'mav.context.Events';
const JOBS = 'mav.context.Jobs';
const NOTIFICATIONS = 'mav.context.Notifications';
const TARGETS = 'mav.context.NotificationTargets';
const SETTINGS = 'mav.context.NotificationSettings';

/** Teto de achados por e-mail — o excedente flui no ciclo seguinte. */
function maxFindings() {
  const v = Number(process.env.DIGEST_MAX_FINDINGS);
  return Number.isInteger(v) && v > 0 ? v : 50;
}

/** Cadência mínima entre digests (minutos), com piso do produto. */
function everyMinutes() {
  const v = Number(process.env.DIGEST_EVERY_MINUTES);
  const wanted = Number.isInteger(v) && v > 0 ? v : 60;
  return Math.max(15, wanted);
}

/**
 * Kill-switch do cliente (P11). Linha ausente = habilitado — o default é
 * implícito para não exigir seed em cada assinatura.
 */
async function digestEnabled(db, cds) {
  const row = await db.run(cds.ql.SELECT.one.from(SETTINGS).columns('digestEnabled').where({ id: 'DEFAULT' }));
  if (!row) return true;
  return row.digestEnabled !== false;
}

/** Destinatários habilitados do tenant (tipados — L9). */
async function activeTargets(db, cds) {
  return await db.run(
    cds.ql.SELECT.from(TARGETS).columns('address').where({ enabled: true, channel: 'SMTP_CENTRAL' })
  );
}

/**
 * Reivindica achados `NEW` notificáveis para ESTA notificação.
 *
 * Set-based com guard de estado: o UPDATE só pega linhas que ainda estejam
 * `NEW`. Sob corrida (dois jobs), o segundo simplesmente não encontra nada e
 * completa como no-op — nunca envia o mesmo achado de novo.
 */
async function claimFindings(db, cds, notificationId, limit) {
  const { SELECT, UPDATE } = cds.ql;

  // Só regras que pedem notificação (a definição publicada mandou `notify`).
  const notifiable = await db.run(SELECT.from(RULES).columns('ID').where({ notify: true }));
  if (!notifiable.length) return 0;
  const ruleIds = notifiable.map((r) => r.ID);

  const candidates = await db.run(
    SELECT.from(FINDINGS).columns('ID')
      .where({ status: 'NEW', rule_ID: { in: ruleIds } })
      .orderBy('detectedAt asc')
      .limit(limit)
  );
  if (!candidates.length) return 0;

  const res = await db.run(
    UPDATE(FINDINGS)
      .set({ notification_ID: notificationId, status: 'NOTIFIED' })
      .where({ ID: { in: candidates.map((c) => c.ID) }, status: 'NEW' })
  );
  return affectedRows(res);
}

/** Devolve os achados a `NEW` (no-op por falta de destinatário, p.ex.). */
async function releaseFindings(db, cds, notificationId) {
  const res = await db.run(
    cds.ql.UPDATE(FINDINGS)
      .set({ notification_ID: null, status: 'NEW' })
      .where({ notification_ID: notificationId, status: 'NOTIFIED' })
  );
  return affectedRows(res);
}

/** Carrega o que o corpo do e-mail precisa (achado + regra + evento). */
async function loadForRender(db, cds, notificationId) {
  const { SELECT } = cds.ql;
  const rows = await db.run(
    SELECT.from(FINDINGS).columns('ID', 'criticality', 'rule_ID', 'event_ID', 'detectedAt')
      .where({ notification_ID: notificationId })
  );
  const out = [];
  for (const f of rows) {
    const rule = await db.run(SELECT.one.from(RULES).columns('name').where({ ID: f.rule_ID }));
    const event = await db.run(SELECT.one.from(EVENTS).columns('actorId', 'occurredAt', 'normalized').where({ ID: f.event_ID }));
    out.push({
      ID: f.ID,
      criticality: f.criticality,
      ruleName: rule?.name,
      actorId: event?.actorId,
      occurredAt: event?.occurredAt || f.detectedAt,
      normalized: event?.normalized,
    });
  }
  return out;
}

/**
 * Executor do kind DIGEST — contrato do registry (`srv/worker/executors.js`).
 */
async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, logger = console, tenant } = ctx;
  const cds = deps.cds;
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const nowIso = new Date().toISOString();

  let payload = {};
  try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }

  // Retomada: retry reusa a notificação do payload (achados já marcados).
  let notificationId = payload.notification;
  let notification = notificationId
    ? await db.run(SELECT.one.from(NOTIFICATIONS).where({ ID: notificationId }))
    : null;

  const targets = await deps.activeTargets(db, cds);
  const recipients = targets.map((t) => t.address);

  if (!notification) {
    notificationId = cds.utils.uuid();
    const claimed = await deps.claimFindings(db, cds, notificationId, maxFindings());
    if (!claimed) {
      logger.info?.('[digest] nenhum achado NEW notificável — nada a enviar');
      return;
    }
    if (!recipients.length) {
      // Sem destinatário não há entrega: devolve os achados e sai. Sem isso,
      // eles ficariam NOTIFIED sem nunca terem sido notificados.
      const back = await releaseFindings(db, cds, notificationId);
      logger.warn?.(`[digest] tenant sem destinatário habilitado — ${back} achado(s) devolvido(s) a NEW`);
      return;
    }
    await db.run(INSERT.into(NOTIFICATIONS).entries({
      ID: notificationId,
      status: 'PENDING',
      channel: 'SMTP_CENTRAL',
      recipients: recipients.join(', ').slice(0, 1000),
      findingCount: claimed,
    }));
    // A janela do job guarda o ID para o retry reusar a MESMA notificação.
    await db.run(UPDATE(JOBS).set({ payload: JSON.stringify({ ...payload, notification: notificationId }) })
      .where({ ID: job.ID, lockedBy: job.owner, status: 'RUNNING' }));
    notification = await db.run(SELECT.one.from(NOTIFICATIONS).where({ ID: notificationId }));
  }

  const findings = await deps.loadForRender(db, cds, notificationId);
  const totalPendingRow = await db.run(SELECT.from(FINDINGS).columns('ID').where({ status: 'NEW' }));
  const rendered = renderDigest({
    findings,
    totalPending: findings.length + totalPendingRow.length,
    tenantLabel: payload.tenantLabel || tenant,
  });

  let verdict;
  try {
    verdict = await deps.send(
      { subject: rendered.subject, html: rendered.html, text: rendered.text, recipients },
      { logger }
    );
  } catch (e) {
    // Falha de canal/config: registra e propaga (retry da fila reusa a notificação).
    await db.run(UPDATE(NOTIFICATIONS).set({
      status: 'FAILED',
      reason: String(e.message || e).slice(0, 500),
    }).where({ ID: notificationId }));
    throw e;
  }

  await db.run(UPDATE(NOTIFICATIONS).set({
    status: verdict.outcome,
    deliveryId: verdict.deliveryId,   // só id REAL do canal (L1) — nunca UUID interno
    reason: verdict.reason,
    sentAt: nowIso,
  }).where({ ID: notificationId }));

  logger.info?.(
    `[digest] notification=${notificationId} findings=${findings.length} `
    + `outcome=${verdict.outcome} deliveryId=${verdict.deliveryId || '—'}`
  );

  if (verdict.outcome === 'FAILED') {
    // Entrega não aconteceu: o job precisa falhar para a fila reagendar.
    const err = new Error(verdict.reason || 'entrega recusada pelo canal');
    err.code = 'notification_delivery_failed';
    throw err;
  }
}

/**
 * POLÍTICA `digest-schedule` — decide QUANDO existe trabalho de digest.
 *
 * Ordem das condições importa: o kill-switch do cliente é a PRIMEIRA (P11),
 * então tenant com envio desligado não paga nem uma consulta de achados.
 */
async function schedule(db, { logger = console, now = Date.now() } = {}, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const cds = deps.cds;
  const { SELECT } = cds.ql;

  if (!(await deps.digestEnabled(db, cds))) {
    return { skipped: 'digest_disabled' };
  }

  const live = await db.run(
    SELECT.one.from(JOBS).columns('ID').where({ kind: 'DIGEST', status: { in: ['QUEUED', 'RUNNING'] } })
  );
  if (live) return { skipped: 'digest_job_alive' };

  const notifiable = await db.run(SELECT.from(RULES).columns('ID').where({ notify: true }));
  if (!notifiable.length) return { skipped: 'no_notifiable_rules' };

  const pending = await db.run(
    SELECT.one.from(FINDINGS).columns('ID')
      .where({ status: 'NEW', rule_ID: { in: notifiable.map((r) => r.ID) } })
  );
  if (!pending) return { skipped: 'no_new_findings' };

  const last = await db.run(
    SELECT.one.from(NOTIFICATIONS).columns('sentAt').where({ status: { in: ['SENT', 'ACCEPTED_NO_ID'] } }).orderBy('sentAt desc')
  );
  if (last?.sentAt) {
    const elapsedMin = (now - new Date(last.sentAt).getTime()) / 60_000;
    if (elapsedMin < everyMinutes()) return { skipped: 'cadence_not_due', elapsedMin: Math.round(elapsedMin) };
  }

  const { ID } = await deps.enqueue(db, { kind: 'DIGEST', scheduledAt: now });
  logger.info?.(`[digest] job ${ID} enfileirado (achados NEW pendentes)`);
  return { enqueued: ID };
}

const defaultDeps = {
  cds: require('@sap/cds'),
  send: (mail, opts) => mailChannel.send(mail, opts),
  enqueue: (db, job) => queue.enqueue(db, job),
  claimFindings,
  releaseFindings,
  loadForRender,
  activeTargets,
  digestEnabled,
};

module.exports = {
  executor, schedule, claimFindings, releaseFindings, loadForRender,
  digestEnabled, activeTargets, maxFindings, everyMinutes, defaultDeps,
};
