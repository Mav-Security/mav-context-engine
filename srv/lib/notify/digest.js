'use strict';

/**
 * digest.js — executor do kind `DIGEST` + a POLÍTICA `digest-schedule`.
 *
 * Mesma separação do ADR-0016 §4 que a F4 fixou: a fila é mecânica genérica; o
 * que é resumo, cadência e kill-switch vive aqui.
 *
 * **A unidade de envio é a MATRIZ** (ADR-0024 decisão 7): os achados
 * reivindicados são agrupados por matriz e cada grupo vira UMA `Notification` e
 * UM e-mail, endereçado à lista DAQUELA matriz. Uma matriz sem destinatário não
 * cala as outras — os achados dela voltam a `NEW` e saem no ciclo em que o
 * cliente configurar a lista.
 *
 * **O agendamento também é POR MATRIZ** (ADR-0026): cada matriz tem sua
 * cadência (`digestEveryMinutes`, herdando o default do produto quando nula) e
 * seu próprio job — a matriz urgente avisa de hora em hora sem esperar o resumo
 * diário das outras.
 *
 * Invariantes que os testes provam por mutação:
 *   M2  `SENT` exige identificador REAL do canal (o guard mora no mail-channel);
 *   M3  o claim de achados é set-based com guard `status='NEW'` — dois jobs
 *       concorrentes não enviam o mesmo achado duas vezes;
 *   M6  `digestEnabled=false` impede o ENFILEIRAMENTO (não há job no-op
 *       recorrente), e a detecção continua;
 *   M-M7 o agrupamento por matriz — mandar tudo para a primeira lista vaza
 *       achados de uma matriz para o público de outra;
 *   M-M17..M-M19 a granularidade por matriz (cadência própria, guard de job
 *       vivo por matriz, claim restrito à matriz do job).
 *
 * Retomada de falha: o job carrega os IDs das `Notification` no payload. No
 * retry, o executor reusa as MESMAS notificações (os achados já estão marcados
 * com a FK) e pula as que já foram entregues — senão uma falha de SMTP no
 * segundo grupo transformaria o primeiro digest em dois e-mails.
 */

const queue = require('../job-queue');
const { affectedRows } = require('../job-queue');
const { effectiveNotify } = require('../matrices');
// O digest não conhece mais renderer nem transporte: quem os conhece é o
// registry de canais. Trocar/estender canal deixa de significar editar aqui.
const { CHANNELS } = require('./channels');
const { asError, notifyUnknownChannel } = require('../errors');
const { parseRecipients } = require('./sanitize');
const { readPositiveIntEnv } = require('../destinations');

const cds = require('@sap/cds');
const LOG = cds.log('digest');

const FINDINGS = 'mav.context.Findings';
const RULES = 'mav.context.Rules';
const EVENTS = 'mav.context.Events';
const JOBS = 'mav.context.Jobs';
const NOTIFICATIONS = 'mav.context.Notifications';
const MATRICES = 'mav.context.RuleMatrices';
const MATRIX_RULES = 'mav.context.MatrixRules';
const TARGETS = 'mav.context.MatrixNotificationTargets';
const TEMPLATES = 'mav.context.NotificationTemplates';
const SETTINGS = 'mav.context.NotificationSettings';

/** `Notifications.recipients : String(1000)` — o snapshot da lista cabe nisto. */
const RECIPIENTS_MAX_CHARS = 1000;

/** Estados em que a entrega já aconteceu — o retry não repete. */
const DELIVERED = ['SENT', 'ACCEPTED_NO_ID'];

/** Teto de achados por e-mail — o excedente flui no ciclo seguinte. */
function maxFindings() {
  return readPositiveIntEnv('DIGEST_MAX_FINDINGS', 50);
}

/** Default de cadência do produto (minutos), com piso — herdável (ADR-0026). */
function everyMinutes() {
  return Math.max(15, readPositiveIntEnv('DIGEST_EVERY_MINUTES', 60));
}

/**
 * Cadência EFETIVA de uma matriz (ADR-0026): o campo dela vence o default do
 * produto; NULL herda. O piso vale nos dois caminhos — um valor gravado antes
 * de o guard do service existir não fura o limite do produto.
 */
function effectiveEveryMinutes(matrix) {
  const own = Number(matrix?.digestEveryMinutes);
  if (Number.isInteger(own) && own > 0) return Math.max(15, own);
  return everyMinutes();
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

/** Destinatários habilitados DESTA matriz (tipados — L9). */
async function matrixTargets(db, cds, matrixId) {
  const rows = await db.run(
    cds.ql.SELECT.from(TARGETS).columns('address').where({ matrix_ID: matrixId, enabled: true })
  );
  return rows.map((t) => t.address);
}

/**
 * Template do e-mail (ADR-0025): `templateMode` escolhe a linha. CUSTOM ausente
 * ou sem o token obrigatório cai para MANAGED com warn — o e-mail nunca deixa
 * de sair por causa do template; sem nenhuma das duas linhas, o renderer usa o
 * embutido dele.
 */
async function loadTemplate(db, cds, { logger = LOG } = {}) {
  const { SELECT } = cds.ql;
  const settings = await db.run(SELECT.one.from(SETTINGS).columns('templateMode').where({ id: 'DEFAULT' }));
  if (settings?.templateMode === 'CUSTOM') {
    const custom = await db.run(SELECT.one.from(TEMPLATES).columns('html').where({ id: 'CUSTOM' }));
    if (custom?.html && String(custom.html).includes('{{findingsRows}}')) return custom.html;
    logger.warn?.('[digest] templateMode=CUSTOM sem linha válida ({{findingsRows}} ausente) — usando o MANAGED');
  }
  const managed = await db.run(SELECT.one.from(TEMPLATES).columns('html').where({ id: 'MANAGED' }));
  return managed?.html || null;
}

/**
 * Regras notificáveis EM CADA matriz.
 *
 * `Rules.notify` não decide sozinho: `MatrixRules.notifyOverride` vence por
 * matriz (ADR-0024 / P6 — a mesma função `effectiveNotify` que o classifier usa
 * para armar o cooldown). Sem isto, a matriz em que o cliente pediu silêncio
 * continua recebendo o e-mail, e a que ligou o override sobre uma regra muda
 * nunca recebe nada — o campo existiria documentado e inerte.
 *
 * Vínculo AUSENTE cai no `notify` da regra: o rascunho pode ter tirado a regra
 * DEPOIS de o achado nascer, e um achado que já existe não pode virar silêncio
 * permanente.
 *
 * @returns {Promise<Map<string, string[]>>} matrix_ID → rule_IDs entregáveis
 */
async function notifiableRulesByMatrix(db, cds, matrixIds) {
  const { SELECT } = cds.ql;
  const out = new Map();
  if (!matrixIds.length) return out;

  const rules = await db.run(SELECT.from(RULES).columns('ID', 'notify'));
  if (!rules.length) return out;

  const bindings = await db.run(
    SELECT.from(MATRIX_RULES).columns('matrix_ID', 'rule_ID', 'notifyOverride')
      .where({ matrix_ID: { in: matrixIds } })
  );
  const overrideByPair = new Map();
  for (const b of bindings) {
    if (b.notifyOverride === null || b.notifyOverride === undefined) continue;
    overrideByPair.set(`${b.matrix_ID}#${b.rule_ID}`, b.notifyOverride);
  }

  for (const matrixId of matrixIds) {
    const allowed = [];
    for (const rule of rules) {
      const key = `${matrixId}#${rule.ID}`;
      const notifyOverride = overrideByPair.has(key) ? overrideByPair.get(key) : null;
      if (effectiveNotify({ notify: rule.notify, notifyOverride })) allowed.push(rule.ID);
    }
    if (allowed.length) out.set(matrixId, allowed);
  }
  return out;
}

/**
 * Candidatos ao próximo digest: `NEW`, notificáveis NAQUELA matriz e **com
 * matriz**.
 *
 * O filtro de matriz é a própria coleção de matrizes existentes, em vez de
 * `IS NOT NULL`: a CQN não tem uma forma portável do segundo, e o efeito aqui é
 * o mesmo — achado do histórico anterior ao ADR-0024 (`matrix` NULL) fica FORA,
 * porque não há lista de destinatários a quem entregá-lo.
 *
 * CONSTRANGIMENTO: um SELECT por matriz, com o filtro em SQL — e nunca um
 * descarte em memória depois do `limit`. Pós-filtrar deixaria os achados
 * silenciados ocupando para sempre a janela ordenada por `detectedAt`, e os
 * notificáveis mais novos nunca chegariam ao e-mail. O teto é do CICLO: as
 * páginas por matriz são fundidas por antiguidade e cortadas uma vez só.
 */
async function claimableFindings(db, cds, limit, { matrixId } = {}) {
  const { SELECT } = cds.ql;

  // `matrixId` restringe a UMA matriz (job por matriz — ADR-0026); sem ele,
  // todas (caminho legado do executor).
  const matrices = matrixId
    ? [{ ID: matrixId }]
    : await db.run(SELECT.from(MATRICES).columns('ID'));
  if (!matrices.length) return [];
  const allowedByMatrix = await notifiableRulesByMatrix(db, cds, matrices.map((m) => m.ID));
  if (!allowedByMatrix.size) return [];

  const rows = [];
  for (const [mId, ruleIds] of allowedByMatrix) {
    rows.push(...await db.run(
      SELECT.from(FINDINGS).columns('ID', 'matrix_ID', 'detectedAt')
        .where({ status: 'NEW', matrix_ID: mId, rule_ID: { in: ruleIds } })
        .orderBy('detectedAt asc')
        .limit(limit)
    ));
  }
  rows.sort(byDetectedAt);
  return rows.length > limit ? rows.slice(0, limit) : rows;
}

/** Ordena por antiguidade; data ilegível vai para o fim, nunca derruba o lote. */
function byDetectedAt(a, b) {
  const ta = Date.parse(a.detectedAt);
  const tb = Date.parse(b.detectedAt);
  return (Number.isFinite(ta) ? ta : Infinity) - (Number.isFinite(tb) ? tb : Infinity);
}

/**
 * Reivindica um lote de achados para ESTA notificação.
 *
 * Set-based com guard de estado: o UPDATE só pega linhas que ainda estejam
 * `NEW`. Sob corrida (dois jobs), o segundo simplesmente não encontra nada e
 * completa como no-op — nunca envia o mesmo achado de novo.
 */
async function claimFindings(db, cds, notificationId, ids = []) {
  if (!ids.length) return 0;
  const res = await db.run(
    cds.ql.UPDATE(FINDINGS)
      .set({ notification_ID: notificationId, status: 'NOTIFIED' })
      .where({ ID: { in: ids }, status: 'NEW' })
  );
  return affectedRows(res);
}

/** Devolve os achados a `NEW` (matriz sem destinatário, p.ex.). */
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
 * Destinatários gravados NA notificação — o snapshot do instante do claim. É
 * ele que o retry reusa: reconsultar a lista faria o reenvio sair para um
 * público diferente do que a linha de auditoria registra.
 */
function recipientsOf(notification) {
  return String(notification?.recipients || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Snapshot dos destinatários que CABE na coluna, cortado por ENDEREÇO.
 *
 * `slice(0, 1000)` cru corta no meio de um endereço: `recipientsOf` devolveria
 * um fragmento, e um fragmento pode continuar casando com o `EMAIL_RE`
 * (`carlos@empresa.com.br` → `carlos@empresa.com`) — entrega para o destinatário
 * ERRADO. Quem sobra fica de fora com warn: perder público em silêncio é o
 * mesmo defeito que a matriz sem lista existe para denunciar.
 */
function recipientsSnapshot(recipients, { logger = LOG } = {}) {
  const list = parseRecipients(recipients, { logger });
  const kept = [];
  for (const address of list) {
    const next = kept.length ? `${kept.join(', ')}, ${address}` : address;
    if (next.length > RECIPIENTS_MAX_CHARS) break;
    kept.push(address);
  }
  if (kept.length < list.length) {
    logger.warn?.(
      `[digest] lista de destinatários não cabe em ${RECIPIENTS_MAX_CHARS} caracteres — `
      + `${list.length - kept.length} de ${list.length} ficaram FORA deste envio`
    );
  }
  return kept;
}

/** Janela coberta pelo e-mail (do achado mais antigo ao mais novo do grupo). */
function periodOf(findings = []) {
  const times = findings
    .map((f) => new Date(f.occurredAt).getTime())
    .filter((t) => Number.isFinite(t));
  if (!times.length) return { from: null, to: null };
  return {
    from: new Date(Math.min(...times)).toISOString(),
    to: new Date(Math.max(...times)).toISOString(),
  };
}

/**
 * Renderiza e entrega UMA notificação (= uma matriz). Lança quando a entrega
 * não aconteceu — o chamador decide o que fazer com os outros grupos.
 */
async function deliver(db, cds, deps, { notification, template, logger = LOG }) {
  const { SELECT, UPDATE } = cds.ql;
  const notificationId = notification.ID;

  const findings = await deps.loadForRender(db, cds, notificationId);
  const matrix = await db.run(SELECT.one.from(MATRICES).columns('name').where({ ID: notification.matrix_ID }));
  // "e mais N": o que sobrou DESTA matriz — o resumo é dela, não do tenant — e
  // só o que ela AINDA VAI entregar: achado silenciado por `notifyOverride` fica
  // NEW para sempre, e contá-lo prometeria um resumo seguinte que nunca vem.
  const notifiable = (await notifiableRulesByMatrix(db, cds, [notification.matrix_ID])).get(notification.matrix_ID);
  const stillPending = notifiable?.length
    ? await db.run(SELECT.from(FINDINGS).columns('ID')
      .where({ status: 'NEW', matrix_ID: notification.matrix_ID, rule_ID: { in: notifiable } }))
    : [];
  const period = periodOf(findings);

  // O CANAL da linha decide o transporte (e o render). Antes daqui, `deliver`
  // chamava um sender fixo e o `channel` gravado na Notification era decorativo.
  const impl = deps.channels[notification.channel];
  if (!impl) {
    // Linha pré-G6 ou corrompida: falha TIPADA e visível. NUNCA cair num
    // default silencioso — o default certo já foi decidido na ESCRITA, e
    // "entregar por outro canal" é pior que não entregar.
    const err = asError(notifyUnknownChannel(String(notification.channel)));
    // O CÓDIGO entra no `reason` porque esta linha é o único rastro: job de
    // fundo não devolve resposta HTTP, e a prosa é traduzível/mutável — o
    // código é o que liga a falha ao contrato de erro (§6).
    await db.run(UPDATE(NOTIFICATIONS).set({
      status: 'FAILED',
      reason: `${err.code}: ${err.message}`.slice(0, 500),
    }).where({ ID: notificationId }));
    throw err;
  }

  const rendered = impl.render({
    findings,
    totalPending: findings.length + stillPending.length,
    matrixName: matrix?.name,
    periodFrom: period.from,
    periodTo: period.to,
    template,
    logger,
  });

  const recipients = recipientsOf(notification);
  let verdict;
  try {
    verdict = await impl.send({ ...rendered, recipients }, { logger });
  } catch (e) {
    // Falha de canal/config: registra e propaga (o retry reusa a notificação).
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
    sentAt: new Date().toISOString(),
  }).where({ ID: notificationId }));

  logger.info?.(
    `[digest] notification=${notificationId} matrix=${notification.matrix_ID} `
    + `findings=${findings.length} outcome=${verdict.outcome} deliveryId=${verdict.deliveryId || '—'}`
  );

  if (verdict.outcome === 'FAILED') {
    // Entrega não aconteceu: o job precisa falhar para a fila reagendar.
    const err = new Error(verdict.reason || 'entrega recusada pelo canal');
    err.code = 'notification_delivery_failed';
    throw err;
  }
  return verdict.outcome;
}

/**
 * Executor do kind DIGEST — contrato do registry (`srv/worker/executors.js`).
 */
async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, logger = LOG } = ctx;
  const cds = deps.cds;
  const { SELECT, INSERT, UPDATE } = cds.ql;

  let payload;
  try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }

  // Retomada. `notification` (singular) continua sendo lido: é o formato dos
  // jobs enfileirados ANTES do digest por matriz, que podem estar em voo no
  // upgrade da frota.
  const resumeIds = [
    ...(Array.isArray(payload.notifications) ? payload.notifications : []),
    ...(payload.notification ? [payload.notification] : []),
  ];
  const groups = [];
  let resumed = false;
  for (const id of resumeIds) {
    const row = await db.run(SELECT.one.from(NOTIFICATIONS).where({ ID: id }));
    if (!row) continue;                                  // sumiu: cai no claim novo
    resumed = true;
    if (DELIVERED.includes(row.status)) continue;        // já entregue neste job
    groups.push(row);
  }

  if (!resumed) {
    // Job POR MATRIZ (ADR-0026): reivindica só os achados dela. Job SEM matriz
    // é LEGADO — enfileirado antes do upgrade, em voo — e mantém o agrupamento
    // por todas até a fila drenar; a política nova nunca cria jobs assim.
    const candidates = await deps.claimableFindings(
      db, cds, maxFindings(), job.matrix_ID ? { matrixId: job.matrix_ID } : {}
    );
    if (!candidates.length) {
      logger.info?.('[digest] nenhum achado NEW notificável — nada a enviar');
      return;
    }

    // Agrupamento POR MATRIZ — a linha que separa os públicos (M-M7). Com o
    // job por matriz o mapa tem uma entrada só; o laço é o mesmo dos legados.
    const byMatrix = new Map();
    for (const c of candidates) {
      if (!byMatrix.has(c.matrix_ID)) byMatrix.set(c.matrix_ID, []);
      byMatrix.get(c.matrix_ID).push(c.ID);
    }

    for (const [matrixId, ids] of byMatrix) {
      const notificationId = cds.utils.uuid();
      const claimed = await deps.claimFindings(db, cds, notificationId, ids);
      if (!claimed) continue;   // outro job levou o lote entre o SELECT e o UPDATE

      const matrix = await db.run(
        SELECT.one.from(MATRICES).columns('ID', 'name', 'notificationChannel').where({ ID: matrixId })
      );
      const recipients = recipientsSnapshot(await deps.matrixTargets(db, cds, matrixId), { logger });
      if (!recipients.length) {
        // Sem destinatário não há entrega: devolve os achados DESTE grupo e
        // segue para a próxima matriz. Sem isso, eles ficariam NOTIFIED sem
        // nunca terem sido notificados.
        const back = await deps.releaseFindings(db, cds, notificationId);
        logger.warn?.(
          `[digest] matriz '${matrix?.name || matrixId}' sem destinatário habilitado — `
          + `${back} achado(s) devolvido(s) a NEW`
        );
        continue;
      }

      await db.run(INSERT.into(NOTIFICATIONS).entries({
        ID: notificationId,
        status: 'PENDING',
        channel: matrix?.notificationChannel || 'SMTP_CENTRAL',
        matrix_ID: matrixId,
        recipients: recipients.join(', '),
        findingCount: claimed,
      }));
      groups.push(await db.run(SELECT.one.from(NOTIFICATIONS).where({ ID: notificationId })));

      // Payload gravado A CADA grupo, e não no fim do laço: entre o INSERT da
      // notificação e o registro do ID, os achados já estão `NOTIFIED` apontando
      // para uma `Notification PENDING`. Um restart nessa janela deixaria a
      // retomada sem os IDs, e o claim novo — que só enxerga `NEW` — nunca mais
      // alcançaria aqueles achados. Custo: 1 UPDATE por matriz, com o MESMO
      // fencing do claim do job.
      await db.run(UPDATE(JOBS)
        .set({ payload: JSON.stringify({ ...payload, notifications: groups.map((g) => g.ID) }) })
        .where({ ID: job.ID, lockedBy: job.owner, status: 'RUNNING' }));
    }
  }

  if (!groups.length) return;
  const template = await deps.loadTemplate(db, cds, { logger });

  let firstError = null;
  let enviados = 0;
  for (const notification of groups) {
    try {
      const outcome = await deliver(db, cds, deps, { notification, template, logger });
      if (DELIVERED.includes(outcome)) enviados += 1;
    } catch (e) {
      // Um grupo que falha não pode calar os outros: cada matriz tem público
      // próprio. O job ainda falha no fim — a fila reagenda e a retomada reenvia
      // SÓ o que não saiu.
      firstError = firstError || e;
      logger.error?.(`[digest] matriz ${notification.matrix_ID}: ${e.message}`);
    }
  }
  if (firstError) throw firstError;

  // MEDIÇÃO (ADR-0040 r.2) — recurso de terceiro (relay SMTP) DECLARADO ao
  // fecho: só as entregas que o canal confirmou (`DELIVERED`). O job que lançou
  // acima não declara nada; a fronteira do worker grava isto só no `completed`.
  return { usage: { notificationsSent: enviados } };
}

/**
 * POLÍTICA `digest-schedule` — decide QUANDO existe trabalho de digest,
 * **matriz a matriz** (ADR-0026).
 *
 * Ordem das condições importa: o kill-switch do cliente é a PRIMEIRA (P11),
 * então tenant com envio desligado não paga nem uma consulta de achados. O
 * atalho de "nenhuma regra notificável" também continua GLOBAL — 1 consulta
 * antes do laço, para o tenant vazio não pagar N.
 *
 * Por matriz, as três condições: (a) nenhum job DIGEST vivo DELA — o guard por
 * matriz é o que impede uma entrega lenta de represar as outras; (b) achado
 * NEW entregável DELA (mesmo predicado do claim — job que o executor não pode
 * reivindicar seria no-op a cada tick); (c) a última entrega DELA é mais velha
 * que a cadência EFETIVA (`digestEveryMinutes ?? default` — é aqui que a
 * matriz urgente ganha o próprio relógio sem mexer nas demais).
 */
async function schedule(db, { logger = LOG, now = Date.now() } = {}, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const cds = deps.cds;
  const { SELECT } = cds.ql;

  if (!(await deps.digestEnabled(db, cds))) {
    return { skipped: 'digest_disabled' };
  }

  // Atalho barato GLOBAL: deixou de ser EXCLUSIVO por `Rules.notify` — um
  // `notifyOverride` ligado no vínculo torna notificável uma regra que pede
  // silêncio, e sair aqui por ela mataria o digest daquela matriz para sempre.
  const notifiable = await db.run(SELECT.from(RULES).columns('ID').where({ notify: true }));
  if (!notifiable.length) {
    const ligadoNoVinculo = await db.run(
      SELECT.one.from(MATRIX_RULES).columns('rule_ID').where({ notifyOverride: true })
    );
    if (!ligadoNoVinculo) return { skipped: 'no_notifiable_rules' };
  }

  const matrices = await db.run(
    SELECT.from(MATRICES).columns('ID', 'name', 'digestEveryMinutes')
  );
  if (!matrices.length) return { skipped: 'no_matrices' };

  const enqueued = [];
  const skipped = {};
  for (const matrix of matrices) {
    // (a) job vivo POR MATRIZ — nunca global: o guard global faria a matriz de
    // cadência curta esperar a entrega (possivelmente lenta) de outra.
    const live = await db.run(
      SELECT.one.from(JOBS).columns('ID')
        .where({ kind: 'DIGEST', matrix_ID: matrix.ID, status: { in: ['QUEUED', 'RUNNING'] } })
    );
    if (live) { skipped[matrix.ID] = 'digest_job_alive'; continue; }

    // (b) MESMO predicado do claim, restrito à matriz.
    const pending = await deps.claimableFindings(db, cds, 1, { matrixId: matrix.ID });
    if (!pending.length) { skipped[matrix.ID] = 'no_new_findings'; continue; }

    // (c) cadência EFETIVA da matriz, medida pela última entrega DELA.
    const last = await db.run(
      SELECT.one.from(NOTIFICATIONS).columns('sentAt')
        .where({ matrix_ID: matrix.ID, status: { in: DELIVERED } })
        .orderBy('sentAt desc')
    );
    if (last?.sentAt) {
      const elapsedMin = (now - new Date(last.sentAt).getTime()) / 60_000;
      if (elapsedMin < effectiveEveryMinutes(matrix)) {
        skipped[matrix.ID] = 'cadence_not_due';
        continue;
      }
    }

    const { ID } = await deps.enqueue(db, { kind: 'DIGEST', matrix: matrix.ID, scheduledAt: now });
    enqueued.push(ID);
    logger.info?.(`[digest] job ${ID} enfileirado para a matriz '${matrix.name}' (achados NEW pendentes)`);
  }

  if (!enqueued.length) return { skipped };
  return { enqueued, skipped };
}

const defaultDeps = {
  cds: require('@sap/cds'),
  channels: CHANNELS,
  enqueue: (db, job) => queue.enqueue(db, job),
  claimableFindings,
  claimFindings,
  releaseFindings,
  loadForRender,
  matrixTargets,
  loadTemplate,
  digestEnabled,
};

module.exports = {
  executor, schedule,
  claimableFindings, claimFindings, releaseFindings, digestEnabled, matrixTargets,
  recipientsOf, RECIPIENTS_MAX_CHARS, everyMinutes, effectiveEveryMinutes,
};
