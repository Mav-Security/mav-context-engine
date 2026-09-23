#!/usr/bin/env node
'use strict';

// TC-MET-1..12 — a apuração de consumo nas fronteiras de execução (ADR-0040;
// PLAN_CTX_MEDICAO_TRANSVERSAL §5.1). Node puro: `withTenant` injetado, db por
// dublê que interpreta a CQN REAL de `cds.ql` (as peças medidas usam o `cds`
// de verdade), sem banco, sem CAP servido, sem rede.
//
// O que cada bloco protege:
//   a) A FRONTEIRA DE JOB apura só o `completed`, DEPOIS do fecho comitado, e
//      grava o que o executor DECLAROU (`usage`) — falha e posse perdida não
//      apuram (TC-MET-1/2/3). INGEST real declara `inserted` (TC-MET-4).
//   b) A FRONTEIRA DE POLÍTICA apura só o sucesso (TC-MET-5).
//   c) `emit`/`flush`: chave por período, agregação, UMA transação por tenant,
//      retentativa sem duplicar (TC-MET-6/11).
//   d) A FRONTEIRA DE CANAL: 2xx com tenant apura, 4xx e sem tenant não;
//      OData só `system-user` e só no `succeeded` (TC-MET-7/8).
//   e) A AMOSTRA DIÁRIA é arbitrada pela UNIQUE (TC-MET-9).
//   f) PROIBITIVO: ninguém fora de `srv/lib/metering/` escreve contador
//      (TC-MET-10, com autoprova).
//   g) O EXTRATO separa cobrado × incluído e nunca inventa preço (TC-MET-12).
//
// Mutações que a bateria discrimina (ETAPA 8 do PROMPT; reverter após cada):
//   M-MET-1  remover o emit de jobRuns em runJob                    → TC-MET-1
//   M-MET-2  emitir jobRuns também no ramo `lost`                   → TC-MET-2
//   M-MET-3  mover os emit para ANTES do queue.complete             → TC-MET-3
//   M-MET-4  ingest devolve events.length em vez de inserted        → TC-MET-4
//   M-MET-5  policyTick emite também no catch                       → TC-MET-5
//   M-MET-6  flush não devolve as linhas quando withTenant lança    → TC-MET-6
//   M-MET-7  channel.express ignora o status                        → TC-MET-7
//   M-MET-8  channel.odata emite sem testar system-user             → TC-MET-8
//   M-MET-9  sample engole qualquer erro do INSERT como skipped     → TC-MET-9
//   M-MET-10 bumpCounter( plantado em scan.js                       → TC-MET-10
//   M-MET-11 flush abre UMA withTenant para todos os tenants        → TC-MET-11
//   M-MET-12 statement põe linha de peso 0 em `lines`               → TC-MET-12
//
// Contrato do runner (scripts/run-all-tests.js): exit 0 = PASS, 1 = FAIL.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const EventEmitter = require('node:events');

const ROOT = path.resolve(__dirname, '../..');
const cds = require('@sap/cds');
const metering = require(path.join(ROOT, 'srv/lib/metering/index.js'));
const channel = require(path.join(ROOT, 'srv/lib/metering/channel.js'));
const occupancy = require(path.join(ROOT, 'srv/lib/metering/occupancy.js'));
const { createLoop } = require(path.join(ROOT, 'srv/worker/loop.js'));
const executors = require(path.join(ROOT, 'srv/worker/executors.js'));
const policies = require(path.join(ROOT, 'srv/worker/policies.js'));
const credit = require(path.join(ROOT, 'srv/lib/credit.js'));
const { WEIGHTS, WEIGHTS_VERSION, weightOf } = require(path.join(ROOT, 'srv/lib/credit-weights.js'));
const { mascarar, semComentarios } = require(path.join(ROOT, 'scripts/lib/guarda.js'));

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}
// Cão de guarda SEM unref: promessa pendente não pode sair 0 (PLAN §4.3.1).
const cao = setTimeout(() => { console.error('FAIL  cão de guarda: a suíte não fechou em 90 s'); process.exit(1); }, 90000);

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const capturando = () => { const w = []; return { avisos: w, info() {}, error() {}, debug() {}, warn(...a) { w.push(a.join(' ')); } }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mes = () => new Date().toISOString().slice(0, 7);
const chave = (tenant, metric, dimension = '', periodo = mes()) => [periodo, tenant, metric, dimension].join(' ');

// ── dublê de db que interpreta a CQN REAL de cds.ql ─────────────────────────
const nomeDe = (x) => (typeof x === 'string' ? x : (x && x.ref ? x.ref[0] : undefined));
function descrever(q) {
  if (typeof q === 'string') return { op: 'SQL', sql: q };
  if (q && q.INSERT) return { op: 'INSERT', entity: nomeDe(q.INSERT.into), data: (q.INSERT.entries || [])[0] };
  if (q && q.UPDATE) return { op: 'UPDATE', entity: nomeDe(q.UPDATE.entity), data: q.UPDATE.data, where: q.UPDATE.where };
  if (q && q.SELECT) return { op: q.SELECT.one ? 'SELECT_ONE' : 'SELECT', entity: nomeDe(q.SELECT.from) };
  if (q && q.DELETE) return { op: 'DELETE', entity: nomeDe(q.DELETE.from) };
  return { op: '?' };
}
/** `script[op:entity]` ou `script[op]`: função `(d, q)` ou valor; default: SELECT [] / SELECT_ONE null / DML 1. */
function fakeDb(script = {}) {
  const calls = [];
  return {
    calls,
    async run(q) {
      const d = descrever(q);
      calls.push(d);
      const h = script[`${d.op}:${d.entity}`] ?? script[d.op];
      if (typeof h === 'function') return h(d, q);
      if (h !== undefined) return h;
      if (d.op === 'SELECT') return [];
      if (d.op === 'SELECT_ONE') return null;
      return 1;
    },
  };
}
const unique = () => Object.assign(new Error('UNIQUE constraint failed'), { errcode: 1555 });

/** Recorder da fronteira: o que o loop emitiu, sem tocar o módulo real. */
function recorder() { const emits = []; return { emits, emit: (e) => { emits.push(e); return true; } }; }
const job = (kind, extra = {}) => ({ ID: `j-${kind}`, kind, owner: null, attempts: 1, maxAttempts: 3, runtimeCapSeconds: 5, payload: null, source: null, ...extra });
function loopCom({ db, rec, logger = silent, tenants = [{ tenantId: 't1' }] }) {
  const loop = createLoop({
    listTenants: async () => tenants,
    withTenant: async (_t, fn) => fn(db),
    logger, metering: rec, weights: WEIGHTS,
    config: { leaseSeconds: 60, backoffBaseSeconds: 1 },
  });
  return loop;
}

(async () => {
  // ── a) fronteira de job ─────────────────────────────────────────────────────
  await check('TC-MET-1: fronteira de job — sucesso apura jobRuns e jobMillis DEPOIS do fecho; nada no banco antes do flush', async () => {
    executors._reset();
    const ordem = [];
    // O sono é o DOBRO do piso exigido de propósito. `setTimeout(n)` não
    // garante `n` milissegundos medidos por `Date.now()` — o libuv acorda pelo
    // tempo do loop em cache e as duas leituras são truncadas ao milissegundo,
    // então dormir 30 e exigir ≥30 mede a precisão do agendador, não a
    // fronteira. Com 60ms de sono e piso de 30, o caso continua reprovando o
    // que existe para pegar (jobMillis zero, ausente, ou emitido antes do
    // fecho) e para de falhar por 1ms de folga. Falha real no CI em 2026-09-22
    // (run 35775859978): `veio 29`.
    executors.register('X', async () => { await sleep(60); ordem.push('executor'); });
    const db = fakeDb({ SQL: (d) => { if (/COMPLETED/.test(d.sql)) ordem.push('complete'); return 1; } });
    const rec = { emits: [], emit: (e) => { ordem.push(`emit:${e.metric}`); rec.emits.push(e); return true; } };
    const loop = loopCom({ db, rec });
    const r = await loop.runJob('t1', job('X', { owner: loop.owner }), 'sub', 'STANDARD');
    assert.strictEqual(r.outcome, 'completed');
    const runs = rec.emits.find((e) => e.metric === 'jobRuns');
    const ms = rec.emits.find((e) => e.metric === 'jobMillis');
    assert.deepStrictEqual(runs && { tenant: runs.tenant, dimension: runs.dimension, units: runs.units }, { tenant: 't1', dimension: 'X', units: 1 }, 'jobRuns/X +1 não emitido');
    assert.ok(ms && ms.dimension === 'X' && ms.units >= 30, `jobMillis/X tem de refletir a duração (sono de 60ms, piso de 30ms) — veio ${ms && ms.units}`);
    assert.deepStrictEqual(ordem.slice(0, 2), ['executor', 'complete'], 'a apuração tem de vir DEPOIS do fecho comitado');
    assert.ok(ordem.indexOf('emit:jobRuns') > ordem.indexOf('complete'), `emit antes do complete: ${ordem.join(' → ')}`);
    assert.ok(!db.calls.some((d) => d.entity === 'mav.context.ConsumptionCounters'), 'a fronteira tocou ConsumptionCounters — só o flush escreve');
    executors._reset();
  });

  await check('TC-MET-2: fronteira de job — falha do executor e posse perdida NÃO apuram', async () => {
    executors._reset();
    executors.register('X', async () => { throw new Error('boom'); });
    executors.register('Y', async () => {});
    const rec = recorder();
    // X falha; Y conclui mas o complete devolve 0 linhas (posse de outro dono).
    const db = fakeDb({ SQL: (d) => (/COMPLETED/.test(d.sql) ? 0 : 1) });
    const loop = loopCom({ db, rec });
    const rx = await loop.runJob('t1', job('X', { owner: loop.owner }), 'sub', 'STANDARD');
    const ry = await loop.runJob('t1', job('Y', { owner: loop.owner }), 'sub', 'STANDARD');
    assert.strictEqual(rx.outcome, 'retry', `falha deveria ir a retry — veio ${rx.outcome}`);
    assert.strictEqual(ry.outcome, 'lost');
    assert.deepStrictEqual(rec.emits, [], `nada pode ser apurado em falha/lost — emitiu ${JSON.stringify(rec.emits)}`);
    executors._reset();
  });

  await check('TC-MET-3: quantidade declarada só no completed; chave fora da tarifa é WARN nominal e descarte', async () => {
    executors._reset();
    executors.register('X', async () => ({ usage: { ingestedEvents: 3, foo: 1 } }));
    executors.register('Z', async () => { const usage = { ingestedEvents: 9 }; if (usage) throw new Error('falhou depois de declarar'); });
    const rec = recorder();
    const logger = capturando();
    const loop = loopCom({ db: fakeDb(), rec, logger });
    await loop.runJob('t1', job('X', { owner: loop.owner }), 'sub', 'STANDARD');
    const decl = rec.emits.find((e) => e.metric === 'ingestedEvents');
    assert.ok(decl && decl.units === 3 && (decl.dimension === undefined || decl.dimension === ''), `ingestedEvents/'' = 3 esperado — ${JSON.stringify(decl)}`);
    assert.ok(!rec.emits.some((e) => e.metric === 'foo'), '`foo` não está na tarifa e não pode ser emitido');
    assert.ok(logger.avisos.some((a) => /declarou 'foo' sem tarifa/.test(a)), `WARN nominal de 'foo' ausente: ${logger.avisos.join(' | ')}`);
    const antes = rec.emits.length;
    await loop.runJob('t1', job('Z', { owner: loop.owner }), 'sub', 'STANDARD');
    assert.strictEqual(rec.emits.length, antes, 'executor que lançou depois de calcular usage não pode apurar nada');
    executors._reset();
  });

  await check('TC-MET-4: INGEST real declara `inserted` (3 novos + 2 replays deduplicados) — e fonte desligada não declara', async () => {
    const ingest = require(path.join(ROOT, 'srv/connectors/ingest.js'));
    const dups = new Set(['e2', 'e4']);
    const script = {
      'SELECT_ONE:mav.context.Sources': { ID: 's1', enabled: true, connectorType: 'S4_EVENTS' },
      'INSERT:mav.context.Events': (d) => { if (dups.has(d.data.nativeEventId)) throw unique(); return 1; },
    };
    const overrides = {
      normalize: (_type, ce) => ({ nativeEventId: ce.id, payloadHash: `h-${ce.id}`, occurredAt: '2026-09-19T10:00:00.000Z', actorId: null, normalized: '{}' }),
      classify: async () => ({ scanned: 3, matched: 0, suppressed: 0 }),
    };
    const events = ['e1', 'e2', 'e3', 'e4', 'e5'].map((id) => ({ id, source: 'urn:x', type: 'sap.s4.beh.x', specversion: '1.0' }));
    const db = fakeDb(script);
    const r = await ingest.executor({ ID: 'j1', kind: 'INGEST', source: 's1', payload: JSON.stringify({ events }) }, { db, tenant: 't1', logger: silent }, overrides);
    assert.deepStrictEqual(r, { usage: { ingestedEvents: 3 } }, `INGEST tem de declarar SÓ os inseridos — veio ${JSON.stringify(r)}`);
    assert.strictEqual(db.calls.filter((d) => d.op === 'INSERT' && d.entity === 'mav.context.Events').length, 5, 'os 5 INSERTs têm de ser tentados');
    assert.ok(!db.calls.some((d) => d.entity === 'mav.context.ConsumptionCounters'), 'o executor escreveu contador — quem apura é a fronteira');
    const off = fakeDb({ ...script, 'SELECT_ONE:mav.context.Sources': { ID: 's1', enabled: false, connectorType: 'S4_EVENTS' } });
    const r2 = await ingest.executor({ ID: 'j2', kind: 'INGEST', source: 's1', payload: JSON.stringify({ events }) }, { db: off, tenant: 't1', logger: silent }, overrides);
    assert.strictEqual(r2, undefined, 'fonte desligada é no-op e não declara nada');
  });

  // ── b) fronteira de política ────────────────────────────────────────────────
  await check('TC-MET-5: fronteira de política — só o sucesso apura policyRuns/policyMillis; falha fica no summary', async () => {
    policies._reset();
    policies.register('p1', async () => { await sleep(5); });
    policies.register('p2', async () => { throw new Error('quebrou'); });
    const rec = recorder();
    const loop = loopCom({ db: fakeDb(), rec });
    const summary = await loop.policyTick();
    assert.strictEqual(summary.failures, 1);
    const p1 = rec.emits.filter((e) => e.dimension === 'p1').map((e) => e.metric).sort();
    assert.deepStrictEqual(p1, ['policyMillis', 'policyRuns'], `p1 tem de apurar runs e millis — ${JSON.stringify(rec.emits)}`);
    assert.ok(rec.emits.find((e) => e.metric === 'policyMillis' && e.dimension === 'p1').units > 0, 'policyMillis/p1 tem de ser > 0');
    assert.ok(!rec.emits.some((e) => e.dimension === 'p2'), 'política que lançou não pode apurar');
    policies._reset();
  });

  // ── c) emit/flush ───────────────────────────────────────────────────────────
  await check('TC-MET-6: emit/flush — chave por período, agregação, tx por tenant, retentativa sem duplicar', async () => {
    metering._reset();
    assert.strictEqual(metering.emit({ metric: 'jobRuns', units: 1 }), false, 'sem tenant não é volume de cliente');
    assert.strictEqual(metering.emit({ tenant: 't1', metric: 'jobRuns', units: 0 }), false, 'units 0 não acumula');
    assert.strictEqual(metering.emit({ tenant: 't1', metric: '', units: 1 }), false, 'sem métrica não acumula');
    metering.emit({ tenant: 't1', metric: 'jobRuns', dimension: 'SCAN', units: 1 });
    metering.emit({ tenant: 't1', metric: 'jobRuns', dimension: 'SCAN', units: 1 });
    metering.emit({ tenant: 't1', metric: 'ingestedEvents', units: 3 });
    metering.emit({ tenant: 't2', metric: 'jobRuns', dimension: 'INGEST', units: 1 });
    metering.emit({ tenant: 't3', metric: 'policyRuns', dimension: 'x', units: 1 });
    // Período no INSTANTE do emit: 23:59:59 do mês passado cai no mês passado.
    metering.emit({ tenant: 't1', metric: 'auditRecords', units: 2, nowMs: Date.UTC(2026, 6, 31, 23, 59, 59) });
    assert.strictEqual(metering._pending().get(chave('t1', 'jobRuns', 'SCAN')), 2, 'a agregação em memória tem de somar');
    assert.strictEqual(metering._pending().get(chave('t1', 'auditRecords', '', '2026-07')), 2, 'o período é o do emit, não o do flush');

    const dbs = {};
    let t2Falhou = false;
    const withTenant = async (t, fn) => {
      if (t === 't2' && !t2Falhou) { t2Falhou = true; throw new Error('tx indisponível'); }
      dbs[t] = dbs[t] || fakeDb(t === 't3'
        ? { 'SELECT_ONE:mav.context.ConsumptionCounters': { value: 1 }, 'UPDATE:mav.context.ConsumptionCounters': 0 }   // concorrência esgotada
        : {});
      return fn(dbs[t]);
    };
    const logger = capturando();
    await metering.flush({ withTenant, logger });
    const ins = dbs.t1.calls.filter((d) => d.op === 'INSERT' && d.entity === 'mav.context.ConsumptionCounters').map((d) => d.data);
    assert.ok(ins.some((r) => r.metric === 'jobRuns' && r.dimension === 'SCAN' && r.value === 2), `t1 jobRuns/SCAN=2 não gravado: ${JSON.stringify(ins)}`);
    assert.ok(ins.some((r) => r.metric === 'ingestedEvents' && r.dimension === '' && r.value === 3), 'ingestedEvents sem dimensão tem de gravar dimension vazia');
    assert.ok(ins.some((r) => r.metric === 'auditRecords' && r.period === '2026-07'), 'a linha de julho tem de ir para o período de julho');
    assert.ok(logger.avisos.some((a) => /flush do tenant t2 falhou/.test(a)), 'falha de tx tem de avisar');
    assert.strictEqual(metering._pending().get(chave('t2', 'jobRuns', 'INGEST')), 1, 't2 tem de VOLTAR ao acumulador depois da falha');
    assert.strictEqual(metering._pending().get(chave('t3', 'policyRuns', 'x')), 1, 'concorrência esgotada devolve a linha ao acumulador');
    assert.strictEqual(metering._pending().get(chave('t1', 'jobRuns', 'SCAN')), undefined, 't1 gravado não pode ficar no acumulador (duplicaria)');
    await metering.flush({ withTenant, logger });
    assert.ok(dbs.t2.calls.some((d) => d.op === 'INSERT' && d.data.metric === 'jobRuns' && d.data.dimension === 'INGEST'), 't2 tem de gravar no 2º flush');
    assert.strictEqual(metering._pending().get(chave('t2', 'jobRuns', 'INGEST')), undefined);
    metering._reset();
  });

  // ── d) fronteira de canal ───────────────────────────────────────────────────
  await check('TC-MET-7: canal express — 2xx com tenant apura channelCalls/PUSH; 4xx e sem tenant não; canal fora do registry lança', async () => {
    metering._reset();
    const logger = capturando();
    const mw = channel.express('PUSH', { logger });
    const resposta = (status, tenant) => { const r = new EventEmitter(); r.statusCode = status; r.locals = tenant ? { tenant } : {}; return r; };
    let next = 0;
    for (const [status, tenant] of [[202, 't1'], [401, 't1'], [202, null], [500, 't1']]) {
      const res = resposta(status, tenant);
      mw({}, res, () => { next++; });
      res.emit('finish');
    }
    assert.strictEqual(next, 4, 'o middleware tem de chamar next() sempre');
    assert.strictEqual(metering._pending().get(chave('t1', 'channelCalls', 'PUSH')), 1, 'só o 202 com tenant apura');
    assert.strictEqual(metering._pending().size, 1);
    assert.ok(logger.avisos.some((a) => /sem tenant/.test(a)), '202 sem tenant tem de avisar');
    assert.throws(() => channel.express('UI'), /fora do registry/);
    assert.deepStrictEqual([...channel.CHANNELS], ['PUSH', 'API']);
    metering._reset();
  });

  await check('TC-MET-8: canal OData — só system-user e só no succeeded apura channelCalls/API', async () => {
    metering._reset();
    let handler = null;
    channel.odata({ before: (ev, h) => { assert.strictEqual(ev, '*'); handler = h; } });
    assert.ok(handler, 'before(\'*\') não instalado');
    const req = (systemUser, tenant, sucede) => ({
      user: { is: (r) => systemUser && r === 'system-user' },
      tenant,
      on: (ev, cb) => { if (ev === 'succeeded' && sucede) cb(); },
    });
    handler(req(false, 't1', true));      // humano
    handler(req(true, 't1', false));      // técnico que falha
    handler(req(true, null, true));       // técnico sem tenant
    handler(req(true, 't1', true));       // técnico que conclui
    assert.strictEqual(metering._pending().get(chave('t1', 'channelCalls', 'API')), 1, 'só o técnico que concluiu apura');
    assert.strictEqual(metering._pending().size, 1);
    metering._reset();
  });

  // ── e) amostra diária ───────────────────────────────────────────────────────
  await check('TC-MET-9: amostra diária arbitrada pela UNIQUE — 2º tick do dia é skipped; dia seguinte amostra de novo; erro que não é UNIQUE propaga', async () => {
    metering._reset();
    const dias = new Set();
    const db = fakeDb({
      'INSERT:mav.context.UsageSamples': (d) => { if (dias.has(d.data.day)) throw unique(); dias.add(d.data.day); return 1; },
      'SELECT_ONE:mav.context.A': { total: 5 },
      'SELECT_ONE:mav.context.B': { TOTAL: 7 },   // caixa do HANA
    });
    const owned = { 'mav.context.A': {}, 'mav.context.B': {} };
    const dia1 = Date.UTC(2026, 8, 19, 3, 0, 0);
    const r1 = await occupancy.sample(db, { tenant: 't1', logger: silent, now: dia1 }, { owned });
    assert.deepStrictEqual(r1, { day: '2026-09-19', amostra: { 'mav.context.A': 5, 'mav.context.B': 7 } });
    assert.strictEqual(metering._pending().get(chave('t1', 'recordDays', 'mav.context.A', '2026-09')), 5);
    assert.strictEqual(metering._pending().get(chave('t1', 'recordDays', 'mav.context.B', '2026-09')), 7);
    const r2 = await occupancy.sample(db, { tenant: 't1', logger: silent, now: dia1 + 3600 * 1000 }, { owned });
    assert.ok(r2.skipped, '2º tick do mesmo dia tem de ser skipped');
    assert.strictEqual(metering._pending().get(chave('t1', 'recordDays', 'mav.context.A', '2026-09')), 5, 'o 2º tick não pode somar');
    const r3 = await occupancy.sample(db, { tenant: 't1', logger: silent, now: dia1 + 24 * 3600 * 1000 }, { owned });
    assert.strictEqual(r3.day, '2026-09-20');
    assert.strictEqual(metering._pending().get(chave('t1', 'recordDays', 'mav.context.A', '2026-09')), 10, 'dia novo soma de novo');
    const quebrado = fakeDb({ 'INSERT:mav.context.UsageSamples': () => { throw Object.assign(new Error('connection lost'), { code: 'ECONN' }); } });
    await assert.rejects(() => occupancy.sample(quebrado, { tenant: 't1', logger: silent, now: dia1 }, { owned }), /connection lost/,
      'erro que NÃO é UNIQUE não pode virar skipped');
    metering._reset();
  });

  // ── f) proibitivo ───────────────────────────────────────────────────────────
  function escritoresForaDoModulo(raiz) {
    const achados = [];
    const visitar = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules') visitar(abs); continue; }
        if (!e.name.endsWith('.js')) continue;
        const rel = path.relative(raiz, abs).split(path.sep).join('/');
        if (rel.startsWith('srv/lib/metering/')) continue;
        const src = fs.readFileSync(abs, 'utf8');
        const codigo = mascarar(src);
        const comStrings = semComentarios(src);
        const linhas = comStrings.split('\n');
        codigo.split('\n').forEach((l, i) => {
          if (/\bbumpCounter\s*\(/.test(l)) achados.push(`${rel}:${i + 1}: bumpCounter(`);
          const s = linhas[i];
          if (/ConsumptionCounters/.test(s) && /INSERT\.into\(|UPDATE\(|DELETE\.from\(/.test(s)) achados.push(`${rel}:${i + 1}: DML em ConsumptionCounters`);
          if (/INSERT\.into\(COUNTERS|UPDATE\(COUNTERS/.test(l)) achados.push(`${rel}:${i + 1}: DML em COUNTERS`);
        });
      }
    };
    visitar(path.join(raiz, 'srv'));
    return achados;
  }
  await check('TC-MET-10 [proibitivo]: ninguém fora de srv/lib/metering/ escreve ConsumptionCounters — com autoprova', async () => {
    assert.deepStrictEqual(escritoresForaDoModulo(ROOT), [], 'escritor de contador fora do módulo');
    const mutante = path.join(ROOT, 'srv', 'zz-tc-met-10.tmp.js');
    try {
      fs.writeFileSync(mutante, "'use strict';\nmodule.exports = (db, cds) => bumpCounter(db, cds, { period: 'x', metric: 'y', delta: 1 });\n");
      const achados = escritoresForaDoModulo(ROOT);
      assert.ok(achados.some((a) => /zz-tc-met-10\.tmp\.js:2: bumpCounter\(/.test(a)), `a autoprova não achou o mutante: ${JSON.stringify(achados)}`);
    } finally {
      fs.rmSync(mutante, { force: true });
    }
    assert.ok(!fs.existsSync(mutante));
  });

  await check('TC-MET-11: isolamento de tenant — uma withTenant por tenant, cada uma só com as suas linhas', async () => {
    metering._reset();
    metering.emit({ tenant: 't1', metric: 'jobRuns', dimension: 'SCAN', units: 1 });
    metering.emit({ tenant: 't2', metric: 'jobRuns', dimension: 'INGEST', units: 1 });
    metering.emit({ tenant: 't1', metric: 'ingestedEvents', units: 4 });
    const aberturas = [];
    const dbs = {};
    await metering.flush({ withTenant: async (t, fn) => { aberturas.push(t); dbs[t] = fakeDb(); return fn(dbs[t]); }, logger: silent });
    assert.deepStrictEqual(aberturas.sort(), ['t1', 't2'], 'uma transação por tenant, nem mais nem menos');
    const de = (t) => dbs[t].calls.filter((d) => d.op === 'INSERT').map((d) => `${d.data.metric}/${d.data.dimension}`).sort();
    assert.deepStrictEqual(de('t1'), ['ingestedEvents/', 'jobRuns/SCAN']);
    assert.deepStrictEqual(de('t2'), ['jobRuns/INGEST']);
    assert.strictEqual(metering._pending().size, 0);
    metering._reset();
  });

  // ── g) extrato ──────────────────────────────────────────────────────────────
  await check('TC-MET-12: extrato — lines (cobrado, com weight/per) × included (peso 0); dimensão desconhecida cai no padrão; métrica desconhecida sai com WARN', async () => {
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => [{ ID: 'G', credits: 1000, grantedAt: '2026-08-01T00:00:00.000Z', expiresAt: '2027-08-01T00:00:00.000Z' }],
      listTenantSettings: async () => [],
    });
    const logger = capturando();
    const NOW = Date.UTC(2026, 8, 19);
    const s = await credit.statement({
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [
        { period: '2026-09', metric: 'jobRuns', dimension: 'SCAN', value: 3 },
        { period: '2026-09', metric: 'jobRuns', dimension: 'NOVO', value: 2 },
        { period: '2026-09', metric: 'policyRuns', dimension: 'x', value: 4 },
        { period: '2026-09', metric: 'aiTokens', dimension: '', value: 2000 },
        { period: '2026-09', metric: 'zzz', dimension: '', value: 1 },
      ],
    }, { tenant: 't1', logger, now: NOW });
    assert.strictEqual(s.weightsVersion, '2.0.0');
    assert.strictEqual(s.weightsVersion, WEIGHTS_VERSION);
    const scan = s.lines.find((l) => l.metric === 'jobRuns' && l.dimension === 'SCAN');
    assert.deepStrictEqual(scan && { units: scan.units, credits: scan.credits, weight: scan.weight, per: scan.per, group: scan.group }, { units: 3, credits: 3, weight: 1, per: 1, group: 'PLATFORM' });
    const novo = s.included.find((l) => l.metric === 'jobRuns' && l.dimension === 'NOVO');
    assert.deepStrictEqual(novo && { units: novo.units, credits: novo.credits, weight: novo.weight }, { units: 2, credits: 0, weight: 0 }, 'kind sem linha na tarifa cai no padrão 0 e vai a included');
    assert.ok(s.included.some((l) => l.metric === 'policyRuns' && l.dimension === 'x' && l.units === 4), 'política apurada aparece em included');
    assert.ok(!s.lines.some((l) => l.weight === 0), 'lines não pode ter peso 0');
    assert.ok(!s.included.some((l) => l.weight > 0), 'included não pode ter peso > 0');
    assert.ok(!s.lines.concat(s.included).some((l) => l.metric === 'zzz'), 'métrica desconhecida não pode virar linha');
    assert.ok(logger.avisos.some((a) => /'zzz' sem peso/.test(a)), 'métrica desconhecida tem de avisar');
    assert.ok(s.lines.some((l) => l.metric === 'jobRuns' && l.dimension === 'EXPORT' && l.units === 0), 'dimensão nomeada com peso > 0 aparece zerada');
    assert.ok(s.lines.some((l) => l.metric === 'channelCalls' && l.dimension === 'API' && l.units === 0));
    for (const l of s.lines.concat(s.included)) {
      const w = weightOf(l.metric, l.dimension);
      assert.strictEqual(l.weight, w.weight, `weight da linha ${l.metric}/${l.dimension} diverge da tarifa`);
      assert.strictEqual(l.per, w.per, `per da linha ${l.metric}/${l.dimension} diverge da tarifa`);
    }
    assert.strictEqual(s.monthDebit, 5, `3 (SCAN) + 2 (2000 tokens) arredondado uma vez — veio ${s.monthDebit}`);
  });

  const CASOS_ESPERADOS = 12;
  const executados = passed + failures;
  if (executados !== CASOS_ESPERADOS) {
    failures++;
    console.error(`FAIL  anti-vacuidade: ${executados} caso(s) executados, esperados ${CASOS_ESPERADOS}`);
  }
  clearTimeout(cao);
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error('ERRO FATAL:', e.stack || e.message); process.exit(1); });
