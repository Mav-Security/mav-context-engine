#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTX-13 + TC-F3-3..7 — integração da fila única contra o BANCO REAL da
// suíte (sqlite via cds.test), exercitando claim/lease/fencing/reaper/shutdown.
//
// Discriminadores das mutações (ETAPA 7 do PROMPT):
//   M1 (tirar lockedBy do predicado de complete) → 'TC-CTX-13b …'  FALHA
//   M2 (tirar status='QUEUED' do claim)          → 'TC-CTX-13a …'  FALHA
//   M3 (não decrementar attempts no shutdown)    → 'TC-F3-4 …'     FALHA
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.
// A fila É a camada de banco, então os testes chamam a lib com `cds.db`
// diretamente (não `srv.tx`, que é para handlers de serviço — pitfall §6.9).

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const queue = require('../../srv/lib/job-queue.js');
const executors = require('../../srv/worker/executors.js');
const { createLoop } = require('../../srv/worker/loop.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

const silent = { info: () => {}, warn: () => {}, error: () => {} };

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
  const T = queue.TABLE;

  /** Insere um job direto, com estado arbitrário (setup de cenário). */
  async function seed(fields = {}) {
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
  const read = (ID) => queue.getById(db, ID);
  const clear = () => db.run(`DELETE FROM ${T}`);

  // ── TC-CTX-13a: claim exclusivo ─────────────────────────────────────────
  await check('TC-CTX-13a: claim exclusivo — 2 concorrentes, 1 vencedor', async () => {
    await clear();
    const ID = await seed();

    const [a, b] = await Promise.all([
      queue.claim(db, { owner: 'worker-A', leaseSeconds: 60, logger: silent }),
      queue.claim(db, { owner: 'worker-B', leaseSeconds: 60, logger: silent }),
    ]);

    const winners = [a, b].filter(Boolean);
    assert.strictEqual(winners.length, 1, `esperava 1 vencedor, houve ${winners.length}`);
    const row = await read(ID);
    assert.strictEqual(row.status, 'RUNNING');
    assert.strictEqual(row.lockedBy, winners[0].owner, 'dono gravado difere do vencedor');
    assert.strictEqual(Number(row.attempts), 1, 'attempts deve contar exatamente 1 execução iniciada');

    // Um terceiro claim não encontra mais nada elegível.
    const c = await queue.claim(db, { owner: 'worker-C', leaseSeconds: 60, logger: silent });
    assert.strictEqual(c, null, 'job já RUNNING foi reivindicado de novo');
  });

  // ── TC-F3-6: agendamento futuro ─────────────────────────────────────────
  await check('TC-F3-6: job com scheduledAt futuro não é reivindicado', async () => {
    await clear();
    const future = new Date(Date.now() + 3600_000).toISOString();
    const ID = await seed({ scheduledAt: future });
    const job = await queue.claim(db, { owner: 'w', leaseSeconds: 60, logger: silent });
    assert.strictEqual(job, null, 'claim pegou job agendado para o futuro');
    const row = await read(ID);
    assert.strictEqual(row.status, 'QUEUED');
    assert.strictEqual(Number(row.attempts), 0, 'job intocado não pode ter tentativa contada');
  });

  // ── TC-CTX-13b: fencing (GUARDA CRÍTICA — mutação M1) ───────────────────
  await check('TC-CTX-13b: fencing — dono antigo não escreve e não reporta sucesso', async () => {
    await clear();
    const ID = await seed();

    const jobA = await queue.claim(db, { owner: 'worker-A', leaseSeconds: 60, logger: silent });
    assert.ok(jobA, 'A deveria ter reivindicado');

    // Lease de A vence e o reaper devolve o job à fila.
    await db.run(`UPDATE ${T} SET leaseUntil = ? WHERE ID = ?`, [new Date(Date.now() - 60_000).toISOString(), ID]);
    const reaped = await queue.reap(db, { logger: silent });
    assert.strictEqual(reaped.requeued, 1, 'reaper deveria ter requeueado');

    // B assume (o job precisa estar elegível agora — o backoff empurrou o scheduledAt).
    await db.run(`UPDATE ${T} SET scheduledAt = ? WHERE ID = ?`, [new Date().toISOString(), ID]);
    const jobB = await queue.claim(db, { owner: 'worker-B', leaseSeconds: 60, logger: silent });
    assert.ok(jobB, 'B deveria ter reivindicado o job requeueado');

    // A, zumbi, tenta seguir trabalhando: TUDO precisa falhar.
    assert.strictEqual(await queue.renewLease(db, { ID, owner: 'worker-A', logger: silent }), false, 'A renovou lease alheia');
    assert.strictEqual(await queue.complete(db, { ID, owner: 'worker-A', logger: silent }), false, 'A fechou job alheio como COMPLETED');
    assert.strictEqual(await queue.fail(db, { ID, owner: 'worker-A', error: 'x', logger: silent }), false, 'A falhou job alheio');
    assert.strictEqual(await queue.releaseOnShutdown(db, { ID, owner: 'worker-A', logger: silent }), false, 'A devolveu job alheio');

    const row = await read(ID);
    assert.strictEqual(row.status, 'RUNNING', 'estado do job foi alterado pelo zumbi');
    assert.strictEqual(row.lockedBy, jobB.owner, 'posse mudou por escrita do zumbi');

    // E B, o dono legítimo, fecha normalmente.
    assert.strictEqual(await queue.complete(db, { ID, owner: jobB.owner, logger: silent }), true, 'dono legítimo não conseguiu fechar');
    assert.strictEqual((await read(ID)).status, 'COMPLETED');
  });

  // ── TC-CTX-13c/d: reaper ────────────────────────────────────────────────
  await check('TC-CTX-13c: reaper requeueia lease vencida com backoff, sem tocar attempts', async () => {
    await clear();
    const ID = await seed();
    const job = await queue.claim(db, { owner: 'w1', leaseSeconds: 60, logger: silent });
    const attemptsAfterClaim = Number((await read(ID)).attempts);
    assert.strictEqual(attemptsAfterClaim, 1);

    await db.run(`UPDATE ${T} SET leaseUntil = ? WHERE ID = ?`, [new Date(Date.now() - 1000).toISOString(), ID]);
    const r = await queue.reap(db, { backoffBaseSeconds: 30, logger: silent });
    assert.deepStrictEqual({ e: r.expired, rq: r.requeued, f: r.failed }, { e: 1, rq: 1, f: 0 });

    const row = await read(ID);
    assert.strictEqual(row.status, 'QUEUED');
    assert.strictEqual(row.lockedBy, null, 'posse não foi liberada');
    assert.strictEqual(Number(row.attempts), attemptsAfterClaim, 'reaper alterou attempts (contrato: só o claim conta)');
    assert.ok(new Date(row.scheduledAt).getTime() > Date.now() + 1000, 'backoff não empurrou o scheduledAt');
    assert.strictEqual(row.lastError, 'lease_expired');
    void job;
  });

  await check('TC-CTX-13d: reaper termina em FAILED quando as tentativas se esgotaram', async () => {
    await clear();
    const ID = await seed({ maxAttempts: 1 });
    await queue.claim(db, { owner: 'w1', leaseSeconds: 60, logger: silent });   // attempts → 1 = max
    await db.run(`UPDATE ${T} SET leaseUntil = ? WHERE ID = ?`, [new Date(Date.now() - 1000).toISOString(), ID]);

    const r = await queue.reap(db, { logger: silent });
    assert.deepStrictEqual({ rq: r.requeued, f: r.failed }, { rq: 0, f: 1 });
    const row = await read(ID);
    assert.strictEqual(row.status, 'FAILED');
    assert.strictEqual(row.lastError, 'lease_expired_max_attempts');
    assert.strictEqual(row.lockedBy, null);
  });

  await check('TC-CTX-13e: reaper não toca job vivo (lease renovada a tempo)', async () => {
    await clear();
    const ID = await seed();
    const job = await queue.claim(db, { owner: 'w1', leaseSeconds: 60, logger: silent });
    const r = await queue.reap(db, { logger: silent });
    assert.strictEqual(r.expired, 0, 'reaper considerou job com lease válida');
    assert.strictEqual((await read(ID)).status, 'RUNNING');
    void job;
  });

  // ── TC-F3-5: kind sem executor (P7) ─────────────────────────────────────
  await check('TC-F3-5: kind sem executor falha limpo, sofre backoff e termina FAILED', async () => {
    await clear();
    executors._reset();
    const ID = await seed({ kind: 'DIGEST', maxAttempts: 2 });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });

    const s1 = await loop.tick();
    assert.strictEqual(s1.claimed, 1);
    let row = await read(ID);
    assert.strictEqual(row.status, 'QUEUED', 'deveria voltar à fila com retry');
    assert.strictEqual(row.lastError, 'no_executor_for_kind');
    assert.strictEqual(Number(row.attempts), 1);
    assert.ok(new Date(row.scheduledAt).getTime() > Date.now(), 'sem backoff');

    // Segunda (e última) tentativa: termina FAILED, nunca preso em RUNNING.
    await db.run(`UPDATE ${T} SET scheduledAt = ? WHERE ID = ?`, [new Date().toISOString(), ID]);
    await loop.tick();
    row = await read(ID);
    assert.strictEqual(row.status, 'FAILED', `esperava FAILED, veio ${row.status}`);
    assert.strictEqual(Number(row.attempts), 2);
    assert.strictEqual(row.lockedBy, null);
  });

  // ── TC-F3-3: teto de runtime NA LINHA do job ────────────────────────────
  await check('TC-F3-3: teto de runtime aborta o job e não bloqueia o ciclo', async () => {
    await clear();
    executors._reset();
    let started = 0;
    executors.register('SCAN', async () => {
      started++;
      await new Promise((r) => setTimeout(r, 5000).unref());   // excede o teto
    });
    const ID = await seed({ runtimeCapSeconds: 1, maxAttempts: 1 });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });

    const t0 = Date.now();
    await loop.tick();
    const elapsed = Date.now() - t0;

    assert.strictEqual(started, 1, 'executor não foi chamado');
    assert.ok(elapsed < 4000, `ciclo levou ${elapsed}ms — o teto não abortou (job seguraria o poll)`);
    const row = await read(ID);
    assert.strictEqual(row.status, 'FAILED', 'job estourado deveria fechar (maxAttempts=1)');
    assert.match(String(row.lastError), /runtime_cap_exceeded/);
    executors._reset();
  });

  // ── TC-F3-4: SIGTERM devolve sem consumir tentativa (mutação M3) ─────────
  await check('TC-F3-4: devolução no shutdown não consome tentativa', async () => {
    await clear();
    executors._reset();
    const ID = await seed();

    let releaseNow;
    const gate = new Promise((r) => { releaseNow = r; });
    executors.register('SCAN', async () => { await gate; });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });

    const running = loop.tick();
    // Espera o job entrar em execução (in-flight registrado).
    for (let i = 0; i < 50 && loop.inFlight.size === 0; i++) await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(loop.inFlight.size, 1, 'job não entrou em execução');
    assert.strictEqual(Number((await read(ID)).attempts), 1, 'claim deveria ter contado 1');

    const { released } = await loop.releaseInFlight();
    assert.strictEqual(released, 1, 'shutdown não devolveu o job');

    const row = await read(ID);
    assert.strictEqual(row.status, 'QUEUED', 'job não voltou à fila');
    assert.strictEqual(row.lockedBy, null);
    assert.strictEqual(Number(row.attempts), 0, 'devolução consumiu tentativa (contrato violado)');

    releaseNow();
    await running.catch(() => {});
    executors._reset();
  });

  // ── ONDA 2 — concorrência: claim visível e tick não reentrante ──────────
  //
  // A transação de PRODUÇÃO, a mesma que `srv/worker/index.js:63` injeta. Os
  // casos acima usam `withTenant: async (_t, fn) => fn(db)`, que é autocommit:
  // nele o estado intermediário do claim nunca fica invisível, e por isso a
  // bancada não conseguia acusar o defeito.
  const txProd = (tenantId, fn) => cds.tx({ tenant: tenantId }, (tx) => fn(tx));

  /** Corre `p` com prazo: observador bloqueado FALHA o caso, nunca o pendura. */
  function comPrazo(p, ms, msg) {
    let t;
    return Promise.race([
      p,
      new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); }),
    ]).finally(() => clearTimeout(t));
  }

  await check('TC-AJ-WRK-2: com a tx de produção, o claim é visível durante a execução (A4)', async () => {
    await clear();
    executors._reset();
    const ID = await seed();

    // Linha do tempo das transações: prova a FRONTEIRA (o claim comitou antes
    // de o executor começar). O observador abaixo prova o EFEITO disso.
    const linhaDoTempo = [];
    const withTenantMedido = (tenantId, fn) => {
      linhaDoTempo.push('tx.abriu');
      return txProd(tenantId, fn).then(
        (r) => { linhaDoTempo.push('tx.comitou'); return r; },
        (e) => { linhaDoTempo.push('tx.falhou'); throw e; }
      );
    };

    let releaseNow;
    const gate = new Promise((r) => { releaseNow = r; });
    executors.register('SCAN', async () => { linhaDoTempo.push('executor.entrou'); await gate; });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: withTenantMedido,
    });

    const running = loop.tick();
    try {
      for (let i = 0; i < 100 && loop.inFlight.size === 0; i++) await new Promise((r) => setTimeout(r, 20));
      assert.strictEqual(loop.inFlight.size, 1, 'job não entrou em execução');

      const entrou = linhaDoTempo.indexOf('executor.entrou');
      const comitou = linhaDoTempo.indexOf('tx.comitou');
      assert.ok(comitou >= 0 && comitou < entrou,
        `nenhuma transação comitou antes de o executor começar (${linhaDoTempo.join(' → ')})`);

      // O observador externo: lê a linha FORA da transação do tick. É o reaper
      // de outro processo, o /health e o operador olhando a fila. Com claim e
      // execução na mesma transação, esta leitura nunca assenta — é o `exit 124`
      // que a MP29 produziu na revisão, e por isso ela corre com prazo próprio.
      const row = await comPrazo(read(ID), 5000, 'observador bloqueado — o claim não comitou antes do executor');
      assert.strictEqual(row.status, 'RUNNING', `observador viu status ${row.status} com o job em execução`);
      assert.strictEqual(row.lockedBy, loop.owner, 'observador não viu o dono do claim');
      assert.strictEqual(Number(row.attempts), 1, 'observador não viu o attempts+1 do claim');
    } finally {
      // SEMPRE libera o gate: sem isto, um assert que falha deixa a transação
      // aberta e a SUÍTE INTEIRA pendura no `clear()` do caso seguinte.
      //
      // E o fecho do tick espera com PRAZO. Com claim e execução na mesma
      // transação, o fecho abre uma transação aninhada e o driver síncrono
      // trava: o caso pendurava sem imprimir nada, que é o `exit 124` da MP29.
      // Uma mutação que pendura não é uma mutação que prova — ela precisa
      // DERRUBAR este caso, nomeadamente, e é o prazo que garante isso.
      releaseNow();
      await Promise.race([
        running.catch(() => {}),
        new Promise((r) => { const t = setTimeout(r, 10000); t.unref?.(); }),
      ]);
    }

    assert.strictEqual((await read(ID)).status, 'COMPLETED', 'a fronteira nova quebrou o fecho do caminho feliz');
    executors._reset();
  });

  await check('TC-AJ-WRK-2b: com a tx de produção, o fecho de falha sobrevive ao crash do executor (A4)', async () => {
    // Contraprova do caso acima: separar as transações não pode fazer o
    // `attempts+1` e o `lastError` do fecho voltarem junto com o rollback do
    // executor — é o fecho que decide retry × terminal.
    await clear();
    executors._reset();
    const ID = await seed({ maxAttempts: 3 });
    executors.register('SCAN', async () => { throw new Error('crash do executor'); });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: txProd,
    });
    const s = await loop.tick();
    assert.strictEqual(s.claimed, 1, 'o claim não contou');

    const row = await read(ID);
    assert.strictEqual(row.status, 'QUEUED', `esperava retry, veio ${row.status}`);
    assert.strictEqual(Number(row.attempts), 1, 'o attempts+1 não sobreviveu ao crash do executor');
    assert.match(String(row.lastError), /crash do executor/, 'o erro do executor não chegou à linha');
    executors._reset();
  });

  await check('TC-AJ-WRK-3: tick sobreposto não reivindica — 1 claim por tenant (A16)', async () => {
    // `criarTickGuardado` mora no índice do worker porque a guarda é do
    // AGENDADOR (`setInterval(runTick, 5000)`), não do laço: é o disparo de 5 s
    // que abre tick novo sobre a linha já reivindicada.
    const { criarTickGuardado } = require('../../srv/worker/index.js');
    assert.strictEqual(typeof criarTickGuardado, 'function',
      'guarda de reentrância ausente em srv/worker/index.js (A16)');

    await clear();
    executors._reset();
    await seed();
    let releaseNow;
    const gate = new Promise((r) => { releaseNow = r; });
    let execucoes = 0;
    executors.register('SCAN', async () => { execucoes++; await gate; });

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });
    const tickGuardado = criarTickGuardado(() => loop.tick(), { logger: silent, nome: 'poll' });

    const primeiro = tickGuardado();
    for (let i = 0; i < 100 && loop.inFlight.size === 0; i++) await new Promise((r) => setTimeout(r, 20));
    const segundo = await tickGuardado();   // sobreposto ao anterior
    assert.deepStrictEqual(segundo, { skipped: true }, 'o tick sobreposto EXECUTOU sobre a linha já reivindicada');

    releaseNow();
    const s = await primeiro;
    assert.strictEqual(s.claimed, 1, `${s.claimed} claim(s) por tenant no tick — esperado 1`);
    assert.strictEqual(execucoes, 1, `o executor rodou ${execucoes} vez(es) para o mesmo job`);
    executors._reset();
  });

  // ── TC-F3-7: kill-switch ────────────────────────────────────────────────
  await check('TC-F3-7: executor de sucesso fecha COMPLETED (caminho feliz)', async () => {
    await clear();
    executors._reset();
    executors.register('SCAN', async () => { /* trabalho instantâneo */ });
    const ID = await seed();

    const loop = createLoop({
      logger: silent,
      config: { leaseSeconds: 60, backoffBaseSeconds: 30 },
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });
    const s = await loop.tick();
    assert.deepStrictEqual({ c: s.claimed, ok: s.completed, f: s.failed }, { c: 1, ok: 1, f: 0 });
    const row = await read(ID);
    assert.strictEqual(row.status, 'COMPLETED');
    assert.strictEqual(row.lockedBy, null);
    assert.strictEqual(row.lastError, null);
    executors._reset();
  });

  await check('TC-F3-7b: enqueue devolve job elegível e o ciclo o consome', async () => {
    await clear();
    executors._reset();
    executors.register('EXPORT', async () => {});
    const { ID } = await queue.enqueue(db, { kind: 'EXPORT', payload: { foo: 'bar' }, maxAttempts: 2 });
    assert.ok(ID, 'enqueue não devolveu ID');
    const loop = createLoop({
      logger: silent, config: {},
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });
    const s = await loop.tick();
    assert.strictEqual(s.completed, 1);
    assert.strictEqual((await read(ID)).status, 'COMPLETED');
    executors._reset();
  });

  await check('TC-F3-7c: ciclo sem tenants não reivindica nada (R4 — lista vazia é visível)', async () => {
    await clear();
    await seed();
    const loop = createLoop({
      logger: silent, config: {},
      listTenants: async () => [],
      withTenant: async () => { throw new Error('não deveria abrir conexão sem tenant'); },
    });
    const s = await loop.tick();
    assert.deepStrictEqual({ t: s.tenants, c: s.claimed }, { t: 0, c: 0 });
  });

  await clear();
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
