#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-OBS-1/2/6/6b/8/8b/9 — observabilidade do worker contra o BANCO REAL da
// suíte (sqlite via cds.test): agregado da fila, telemetria com gate de matriz
// ativa, marcador de falha terminal e fecho do servidor de saúde.
//
// O que esta suíte protege, e por que cada bloco existe:
//
//   a) O AGREGADO É PROMESSA DE API. `JobStatusSummary` nasce com consumidor
//      (invariante 11) e é `@readonly` + `Viewer`: quem move status é a
//      mecânica da fila (ADR-0016). TC-OBS-1 prova o número; TC-OBS-2 prova que
//      a view não vira porta de escrita.
//
//   b) PAUSA ≠ ATRASO (o coração do E3). Tenant sem matriz ativa e publicada
//      tem backlog POR DESENHO — o classificador adia de propósito. Warnar ali
//      seria alarme perpétuo em todo assinante novo: no DEV, 427 eventos
//      pendentes há dias por esse motivo exato. TC-OBS-6b é o caso que morde
//      quem "simplificar" o gate; TC-OBS-6 garante que, COM matriz ativa, a
//      métrica continua saindo cheia.
//
//   c) RETRY NÃO É MORTE. Antes do marcador, retry e desistência definitiva
//      saíam com o mesmo texto de log. TC-OBS-8b é o discriminador: o mesmo
//      executor que lança produz 1 linha `job_terminal_failure` quando esgota e
//      NENHUMA quando ainda vai tentar de novo.
//
//   d) O HEALTH SERVER PRECISA MORRER DIREITO. Ele segura uma porta; shutdown
//      que não fecha vaza a porta entre restarts (TC-OBS-9).
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.
// Chamadas de banco usam `cds.db`; o que é regra de serviço (restrict/readonly)
// passa por `MainService` (pitfall §6.9).

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const http = require('node:http');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const queue = require('../../srv/lib/job-queue.js');
const executors = require('../../srv/worker/executors.js');
const { createLoop } = require('../../srv/worker/loop.js');
const telemetry = require('../../srv/worker/telemetry.js');
const { createHealthServer } = require('../../srv/worker/health.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

const silent = { info: () => {}, warn: () => {}, error: () => {} };

/** Logger que ACUMULA as linhas — os asserts procuram o TOKEN, não a frase. */
function recorder() {
  const lines = [];
  const push = (level) => (msg, fields) => lines.push({ level, msg: String(msg), fields });
  return {
    lines,
    logger: { info: push('info'), warn: push('warn'), error: push('error') },
    with: (token) => lines.filter((l) => l.msg.includes(token)),
  };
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
  const { SELECT, INSERT } = cds.ql;
  const T = queue.TABLE;
  const S = 'mav.context.Sources', E = 'mav.context.Events', M = 'mav.context.RuleMatrices';

  /** Insere um job direto, com estado arbitrário (setup de cenário). */
  async function seedJob(fields = {}) {
    const now = new Date().toISOString();
    const ID = require('node:crypto').randomUUID();
    const row = {
      ID, createdAt: now, modifiedAt: now,
      kind: 'SCAN', status: 'QUEUED', payload: null,
      scheduledAt: now, leaseUntil: null, lockedBy: null,
      attempts: 0, maxAttempts: 3, runtimeCapSeconds: 300, lastError: null,
      ...fields,
    };
    await db.run(
      `INSERT INTO ${T} (ID, createdAt, modifiedAt, kind, status, payload, scheduledAt, leaseUntil, lockedBy, attempts, maxAttempts, runtimeCapSeconds, lastError)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [row.ID, row.createdAt, row.modifiedAt, row.kind, row.status, row.payload, row.scheduledAt,
       row.leaseUntil, row.lockedBy, row.attempts, row.maxAttempts, row.runtimeCapSeconds, row.lastError]
    );
    return ID;
  }

  async function seedSource() {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true }));
    return ID;
  }

  /** Evento com `occurredAt` a N minutos atrás; `classified` marca classifiedAt. */
  async function seedEvent(sourceId, minutesAgo, { classified = false } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `n-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(Date.now() - minutesAgo * 60000).toISOString(),
      actorId: 'ator@teste', normalized: JSON.stringify({ eventType: 'x', actorId: 'ator@teste' }),
      classifiedAt: classified ? new Date().toISOString() : null,
    }));
    return ID;
  }

  /** Matriz do tenant. `active`+`publishedVersion` são o gate do classificador. */
  async function seedMatrix({ active = true, publishedVersion = 1 } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(M).entries({
      ID, name: `Matriz ${ID.slice(0, 6)}`, active, status: 'published', publishedVersion,
      firstMatchWins: false, origin: 'USER', baselineProtected: false, notificationChannel: 'SMTP_CENTRAL',
    }));
    return ID;
  }

  const clearJobs = () => db.run(`DELETE FROM ${T}`);
  const clearAll = async () => {
    await clearJobs();
    await db.run(`DELETE FROM mav_context_Events`);
    await db.run(`DELETE FROM mav_context_RuleMatrices`);
    await db.run(`DELETE FROM mav_context_Sources`);
  };

  /** Loop de teste com 1 tenant e a config injetada. */
  const loopWith = (logger, config = {}) => createLoop({
    logger, config: { leaseSeconds: 60, backoffBaseSeconds: 30, ...config },
    listTenants: async () => [{ tenantId: 't0' }],
    withTenant: async (_t, fn) => fn(db),
  });

  // ══ TC-OBS-1/2: o agregado da fila ════════════════════════════════════════
  await check('TC-OBS-1: JobStatusSummary agrega a fila por kind+status', async () => {
    await clearJobs();
    await seedJob({ kind: 'SCAN', status: 'FAILED' });
    await seedJob({ kind: 'SCAN', status: 'FAILED' });
    await seedJob({ kind: 'DIGEST', status: 'COMPLETED' });

    const srv = await cds.connect.to('MainService');
    const rows = await srv.tx({ user: new cds.User.Privileged() },
      (tx) => tx.run(SELECT.from('MainService.JobStatusSummary')));

    assert.strictEqual(rows.length, 2, `esperava 2 grupos, veio ${rows.length}: ${JSON.stringify(rows)}`);
    const scanFailed = rows.find((r) => r.kind === 'SCAN' && r.status === 'FAILED');
    assert.ok(scanFailed, `grupo ('SCAN','FAILED') ausente: ${JSON.stringify(rows)}`);
    assert.strictEqual(Number(scanFailed.total), 2, 'o agregado é o número que substitui varrer JobRuns linha a linha');
    assert.ok(scanFailed.lastChangeAt, 'sem lastChangeAt não dá para saber se o FAILED é de agora ou de junho');
    const digest = rows.find((r) => r.kind === 'DIGEST');
    assert.strictEqual(Number(digest.total), 1);
  });

  await check('TC-OBS-2: a view é só leitura — escrita recusada; sem papel, leitura recusada', async () => {
    await clearJobs();
    await seedJob({ kind: 'SCAN', status: 'FAILED' });
    const srv = await cds.connect.to('MainService');

    // Escrita: `@readonly` recusa mesmo com usuário privilegiado — quem move
    // status é a fila, nunca a API (ADR-0016).
    await assert.rejects(
      srv.tx({ user: new cds.User.Privileged() },
        (tx) => tx.run(INSERT.into('MainService.JobStatusSummary').entries({ kind: 'SCAN', status: 'FAILED', total: 99 }))),
      'INSERT na projeção agregada deveria ser recusado (@readonly)'
    );
    await assert.rejects(
      srv.tx({ user: new cds.User.Privileged() },
        (tx) => tx.run(cds.ql.UPDATE('MainService.JobStatusSummary').set({ total: 0 }))),
      'UPDATE na projeção agregada deveria ser recusado (@readonly)'
    );

    // Leitura sem papel: o restrict é `Viewer`.
    await assert.rejects(
      srv.tx({ user: new cds.User({ id: 'anon', roles: [] }) },
        (tx) => tx.run(SELECT.from('MainService.JobStatusSummary'))),
      (e) => Number(e.code) === 403 || e.code === 403 || /403|forbidden/i.test(String(e.message)),
      'leitura sem papel Viewer deveria ser recusada'
    );
  });

  // ══ TC-OBS-6/6b: telemetria e o gate de matriz ativa ══════════════════════
  await check('TC-OBS-6: com matriz ativa, a telemetria publica jobs, idade do backlog e duração', async () => {
    await clearAll();
    await seedMatrix({ active: true, publishedVersion: 1 });
    const src = await seedSource();
    await seedEvent(src, 120);                        // 2 h atrás, pendente
    await seedEvent(src, 60);                         // 1 h atrás, pendente
    await seedEvent(src, 30, { classified: true });   // já classificado
    await seedJob({ kind: 'SCAN', status: 'COMPLETED' });

    const snap = await telemetry.collect(db);
    assert.strictEqual(snap.hasActiveMatrix, true, 'matriz ativa e publicada não foi reconhecida');
    assert.ok(Math.abs(snap.oldestUnclassifiedAgeSeconds - 7200) <= 60,
      `idade do backlog fora da faixa: ${snap.oldestUnclassifiedAgeSeconds}s (esperado ~7200)`);
    assert.ok(snap.jobs.some((j) => j.kind === 'SCAN' && j.status === 'COMPLETED'),
      `agregado de jobs não veio no snapshot: ${JSON.stringify(snap.jobs)}`);

    const rec = recorder();
    const out = await loopWith(rec.logger, { backlogWarnSeconds: 60, backlogWarnCooldownSeconds: 3600 }).telemetryTick();
    const linhas = rec.with('[worker] telemetry');
    assert.strictEqual(linhas.length, 1, `esperava 1 linha de telemetria por tenant, veio ${linhas.length}`);
    const f = linhas[0].fields;
    assert.strictEqual(f.tenant, 't0');
    assert.ok(Array.isArray(f.jobs), 'a linha precisa carregar o agregado da fila');
    assert.ok(f.oldestUnclassifiedAgeSeconds > 7000, 'a linha precisa carregar a idade do backlog');
    assert.strictEqual(f.hasActiveMatrix, true);
    assert.strictEqual(typeof f.tickDurationMs, 'number', 'sem tickDurationMs não se mede o custo da própria telemetria');
    assert.strictEqual(out.tenants.length, 1, 'o retorno alimenta o /health — snapshot vazio deixaria o endpoint mudo');

    // Tudo classificado → idade nula (não zero: "não há backlog" ≠ "backlog de 0s").
    await db.run(`UPDATE mav_context_Events SET classifiedAt = ? WHERE classifiedAt IS NULL`,
      [new Date().toISOString()]);
    assert.strictEqual((await telemetry.collect(db)).oldestUnclassifiedAgeSeconds, null);
  });

  await check('TC-OBS-6b: SEM matriz ativa, backlog velho NÃO warna (pausa de onboarding ≠ atraso)', async () => {
    await clearAll();
    const src = await seedSource();
    await seedEvent(src, 600);   // 10 h de backlog — muito além de qualquer limiar
    await seedEvent(src, 300);

    // (a) Matriz inexistente.
    const rec1 = recorder();
    const loop1 = loopWith(rec1.logger, { backlogWarnSeconds: 60, backlogWarnCooldownSeconds: 3600 });
    await loop1.telemetryTick();
    await loop1.telemetryTick();
    assert.strictEqual(rec1.with('unclassified_backlog').length, 0,
      'tenant sem matriz ativa warnou — todo assinante novo viraria alarme perpétuo');
    const linha1 = rec1.with('[worker] telemetry')[0];
    assert.strictEqual(linha1.fields.hasActiveMatrix, false);
    assert.ok(linha1.fields.oldestUnclassifiedAgeSeconds > 30000,
      'a idade CRUA tem de continuar publicada mesmo em pausa (a F4c vai querer o valor)');

    // (b) Matriz existente porém INATIVA, e matriz ativa porém não publicada:
    //     nenhuma das duas classifica, nenhuma das duas pode warnar.
    await seedMatrix({ active: false, publishedVersion: 1 });
    await seedMatrix({ active: true, publishedVersion: null });
    const rec2 = recorder();
    await loopWith(rec2.logger, { backlogWarnSeconds: 60, backlogWarnCooldownSeconds: 3600 }).telemetryTick();
    assert.strictEqual(rec2.with('unclassified_backlog').length, 0, 'matriz inativa/não publicada não liga o warn');
    assert.strictEqual((await telemetry.collect(db)).hasActiveMatrix, false);

    // (c) Ativando de verdade, o MESMO backlog passa a warnar — 1 vez.
    await seedMatrix({ active: true, publishedVersion: 1 });
    const rec3 = recorder();
    const loop3 = loopWith(rec3.logger, { backlogWarnSeconds: 60, backlogWarnCooldownSeconds: 3600 });
    await loop3.telemetryTick();
    await loop3.telemetryTick();
    assert.strictEqual(rec3.with('unclassified_backlog').length, 1,
      'com matriz ativa o backlog TEM de warnar — e só uma vez por janela');
  });

  // ══ TC-OBS-8/8b: marcador de falha terminal ═══════════════════════════════
  await check('TC-OBS-8: kind sem executor esgotado → job_terminal_failure + FAILED no banco', async () => {
    await clearJobs();
    executors._reset();
    const ID = await seedJob({ kind: 'DIGEST', maxAttempts: 1 });

    const rec = recorder();
    await loopWith(rec.logger).tick();

    const marcas = rec.with('job_terminal_failure');
    assert.strictEqual(marcas.length, 1, `esperava 1 marcador, veio ${marcas.length}`);
    assert.strictEqual(marcas[0].fields.ID, ID);
    assert.strictEqual(marcas[0].fields.kind, 'DIGEST');
    assert.strictEqual(marcas[0].fields.error, 'no_executor_for_kind');
    assert.strictEqual((await queue.getById(db, ID)).status, 'FAILED');
  });

  await check('TC-OBS-8b: DISCRIMINADOR retry × terminal — só a desistência definitiva marca', async () => {
    // (a) Última tentativa: o executor lança e o job morre → 1 marcador.
    await clearJobs();
    executors._reset();
    executors.register('SCAN', async () => { throw new Error('falha do executor'); });
    const idTerminal = await seedJob({ kind: 'SCAN', maxAttempts: 1 });

    const recA = recorder();
    await loopWith(recA.logger).tick();
    const marcasA = recA.with('job_terminal_failure');
    assert.strictEqual(marcasA.length, 1, `esperava 1 marcador no desfecho terminal, veio ${marcasA.length}`);
    assert.deepStrictEqual(
      { ID: marcasA[0].fields.ID, kind: marcasA[0].fields.kind, attempts: marcasA[0].fields.attempts },
      { ID: idTerminal, kind: 'SCAN', attempts: 1 },
      'o marcador precisa dizer QUAL job, de que kind e em que tentativa morreu'
    );
    assert.strictEqual(marcasA[0].fields.error, 'falha do executor');
    assert.strictEqual((await queue.getById(db, idTerminal)).status, 'FAILED');

    // (b) Mesmo executor, mas ainda há tentativa sobrando → NENHUM marcador.
    await clearJobs();
    const idRetry = await seedJob({ kind: 'SCAN', maxAttempts: 3 });
    const recB = recorder();
    await loopWith(recB.logger).tick();
    assert.strictEqual(recB.with('job_terminal_failure').length, 0,
      'retry ganhou marcador de morte — o alerta passaria a disparar em toda falha transitória');
    assert.strictEqual((await queue.getById(db, idRetry)).status, 'QUEUED', 'job com tentativa sobrando volta à fila');
    executors._reset();
  });

  // ══ TC-OBS-9: o health server morre direito ═══════════════════════════════
  await check('TC-OBS-9: shutdown fecha o health server e libera a porta', async () => {
    const state = {
      enabled: true, pollIntervalMs: 5000, owner: 'test', platformBinding: true,
      inFlight: 0, bootAt: Date.now(), lastTickAt: Date.now(), lastBeatAt: Date.now(), lastReapAt: null,
      lastTelemetry: null, cycle: 1,
    };
    const h = await createHealthServer({ port: 0, getState: () => state, logger: silent });
    const porta = h.port;

    // `agent: false` = conexão NOVA a cada request. Com o agente global (que no
    // Node moderno é keep-alive), o segundo request reusaria o socket do pool e
    // devolveria ECONNRESET mesmo com o listener fechado — mediria o cliente,
    // não o servidor.
    const call = (opts = {}) => new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port: porta, path: '/health', agent: false, ...opts },
        (res) => { res.resume(); res.on('end', () => resolve({ status: res.statusCode })); });
      req.on('error', (e) => resolve({ error: e.code }));
      req.end();
    });

    assert.strictEqual((await call()).status, 200, 'server no ar deveria responder 200');

    // Conexão KEEP-ALIVE viva no momento do fecho: é o cliente real (o
    // health-check da plataforma bate de novo e de novo). Sem derrubar
    // conexões, `server.close()` não resolve e o shutdown pendura.
    const keepAlive = new http.Agent({ keepAlive: true });
    await call({ agent: keepAlive });

    const fechou = await Promise.race([
      h.close().then(() => 'fechou'),
      new Promise((r) => setTimeout(() => r('PENDUROU'), 3000).unref()),
    ]);
    assert.strictEqual(fechou, 'fechou',
      'close() não resolveu em 3 s com conexão keep-alive aberta — o SIGTERM ficaria preso até o CF matar o processo');
    keepAlive.destroy();

    assert.strictEqual((await call()).error, 'ECONNREFUSED',
      `porta ${porta} continuou aceitando conexão após close() — o server vaza entre restarts`);
  });

  await clearAll();
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
