#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-ARC-1..12 — arquivamento contínuo (F6b) contra o MODELO REAL (cds.test,
// sqlite em memória) com Object Store EM MEMÓRIA (stub que consome streams de
// verdade — os bytes reais são da ETAPA 8 no DEV). Contrato 0/42/FAIL.
//
// O que cada bloco protege:
//   TC-ARC-1   captura do RAW nas DUAS portas, na mesma passada do INSERT.
//   TC-ARC-2   janela fechada → objeto STORED (contagem/sha) → staging morto
//              → watermark; e a ORDEM: upload falhou ⇒ staging fica (M3).
//   TC-ARC-3   idempotência: reexecução recicla a PENDING; schedule não
//              duplica job vivo.
//   TC-ARC-4   retardatário vira part 2 e NÃO mexe no watermark (M4).
//   TC-ARC-5   buraco de janela NÃO avança watermark (M2).
//   TC-ARC-6   TC-CTX-25 proibitivo: knob ligado sem watermark → 0 deleções
//              + alerta nominal; coberto → deleta (M1).
//   TC-ARC-7   replay reconstrói a janela (dedupe pela UNIQUE, ID original).
//   TC-ARC-8   legado sem RAW arquiva normalized-only e libera o purge.
//   TC-ARC-9   TC-CTX-26: modo TENANT grava no bucket DO cliente; resolução
//              falha → job falha tipado; credencial não persiste/loga.
//   TC-ARC-10  sonda em 3 camadas com diagnóstico próprio por camada.
//   TC-ARC-11  janitor: expira arquivo do provider; PULA arquivo do cliente;
//              PENDING de arquivo com job ARCHIVE vivo não é reconciliado.
//   TC-ARC-12  registries: kind+política registrados; RawStaging classificada;
//              knob no registry de settings.
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const zlib = require('node:zlib');
const { Readable } = require('node:stream');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const archive = require('../../srv/connectors/archive.js');
const ingest = require('../../srv/connectors/ingest.js');
const scan = require('../../srv/connectors/scan.js');
const janitor = require('../../srv/lib/extract/janitor.js');
const retention = require('../../srv/lib/retention.js');
const settingsRegistry = require('../../srv/lib/tenant-settings-registry.js');
const storage = require('../../srv/lib/tenant-storage.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };
const DIA = 86_400_000;
const iso = (ms) => new Date(ms).toISOString();

/** Object Store em memória: consome streams DE VERDADE e devolve os bytes. */
function memStorage() {
  const objetos = new Map();          // key → { bytes, s3usado }
  const consume = (body) => new Promise((res, rej) => {
    if (Buffer.isBuffer(body) || typeof body === 'string') return res(Buffer.from(body));
    const chunks = [];
    body.on('data', (c) => chunks.push(c));
    body.on('end', () => res(Buffer.concat(chunks)));
    body.on('error', rej);
  });
  return {
    objetos,
    keyFor: storage.keyFor,
    tenantPrefix: storage.tenantPrefix,
    clientFromDestination: storage.clientFromDestination,
    async putStream({ key, body, s3 }) {
      const bytes = await consume(body);
      objetos.set(key, { bytes, s3usado: s3 || null });
      return { etag: 'mem' };
    },
    async headObject(key) { return objetos.has(key) ? { sizeBytes: objetos.get(key).bytes.length } : null; },
    async deleteObject(key) { objetos.delete(key); },
    async getStream({ key }) {
      const o = objetos.get(key);
      if (!o) { const e = new Error(`NoSuchKey: ${key}`); e.name = 'NoSuchKey'; throw e; }
      return Readable.from([o.bytes]);
    },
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
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', E = 'mav.context.Events', RS = 'mav.context.RawStaging';
  const REG = 'mav.context.ObjectRegistry', J = 'mav.context.Jobs', F = 'mav.context.Findings';

  async function clear() {
    for (const e of [F, RS, REG, E, J, S]) await db.run(DELETE.from(e));
  }
  const uuid = () => cds.utils.uuid();

  async function seedSource({ watermark = null } = {}) {
    const ID = uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true, archiveWatermarkTo: watermark }));
    return ID;
  }

  // Evento COM staging (o caminho pós-F6b), direto nas tabelas.
  async function seedEventComRaw(src, occMs, tag) {
    const ID = uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: src, nativeEventId: `n-${tag}`, payloadHash: `h-${tag}`,
      occurredAt: iso(occMs), classifiedAt: iso(occMs), normalized: JSON.stringify({ eventType: 'user.created', tag }),
    }));
    await db.run(INSERT.into(RS).entries({
      event_ID: ID, source_ID: src, occurredAt: iso(occMs), raw: JSON.stringify({ cru: tag }), capturedAt: iso(occMs + 1000),
    }));
    return ID;
  }

  // Janela D0 (dia UTC cheio, bem no passado — sempre "fechada").
  const D0 = Math.floor(Date.UTC(2026, 6, 10) / DIA) * DIA;
  const NOW = Date.UTC(2026, 7, 19, 12, 0, 0);
  const ctx = { tenant: 't1', subdomain: 'sub', plan: 'FREE', logger: silent, now: NOW };
  const winPayload = { mode: 'window', windowFrom: iso(D0), windowTo: iso(D0 + DIA) };

  const rodarJanela = (src, mem, extra = {}) => archive.executor(
    { ID: uuid(), source: src, payload: JSON.stringify(winPayload) },
    { ...ctx, db },
    { storage: mem, listTenantSettings: async () => [], ...extra }
  );
  const objetosDe = (mem) => [...mem.objetos.keys()];
  const gunzipLines = (bytes) => zlib.gunzipSync(bytes).toString('utf8').trim().split('\n').map((l) => JSON.parse(l));

  // ════════════════════════════════════════════════════════════════════
  await check('TC-ARC-1: captura do RAW nas duas portas, na mesma passada [M5]', async () => {
    await clear();
    // Porta PUSH — executor real.
    const srcPush = uuid();
    await db.run(INSERT.into(S).entries({ ID: srcPush, connectorType: 'S4_EVENTS', enabled: true }));
    const ce = { specversion: '1.0', id: 'ce-arc-1', source: '/s', type: 'sap.s4.beh.x.v1.X.Created.v1', time: iso(D0 + 1000) };
    await ingest.executor(
      { ID: uuid(), source: srcPush, payload: JSON.stringify({ events: [ce] }) },
      { db, logger: silent },
      { classify: async () => ({}) }
    );
    const stPush = await db.run(SELECT.from(RS).where({ source_ID: srcPush }));
    assert.strictEqual(stPush.length, 1, `push: ${stPush.length} staging`);
    assert.deepStrictEqual(JSON.parse(stPush[0].raw), ce, 'push: o RAW não é o CloudEvent');

    // Porta PULL — executor real com leitor stub.
    const srcPull = await seedSource();
    await db.run(INSERT.into(J).entries({ ID: 'job-arc1', kind: 'SCAN', status: 'RUNNING', scheduledAt: iso(NOW), attempts: 1, maxAttempts: 3, source_ID: srcPull }));
    await scan.executor(
      { ID: 'job-arc1', source: srcPull, owner: 'T' },
      { db, logger: silent },
      {
        resolve: async () => ({ connectorType: 'FAKE', destination: {} }),
        readers: { FAKE: { readWindow: async ({ onPage }) => { await onPage({ items: [{ id: 'r1', body: 'x' }] }); return { pages: 1, total: 1, truncated: false }; } } },
        normalize: (_t, raw) => ({ nativeEventId: `pull-${raw.id}`, payloadHash: 'hp1', occurredAt: iso(D0 + 2000), actorId: null, normalized: '{"eventType":"a.b"}' }),
        classify: async () => ({}),
        enqueue: async () => ({ ID: uuid() }),
      }
    );
    const stPull = await db.run(SELECT.from(RS).where({ source_ID: srcPull }));
    assert.strictEqual(stPull.length, 1, `pull: ${stPull.length} staging`);
    assert.deepStrictEqual(JSON.parse(stPull[0].raw), { id: 'r1', body: 'x' }, 'pull: o RAW não é o registro cru');

    // Dedupe NÃO duplica staging (replay do broker).
    await ingest.executor(
      { ID: uuid(), source: srcPush, payload: JSON.stringify({ events: [ce] }) },
      { db, logger: silent }, { classify: async () => ({}) }
    );
    assert.strictEqual((await db.run(SELECT.from(RS).where({ source_ID: srcPush }))).length, 1, 'replay duplicou staging');

    // Captura é OBRIGATÓRIA: staging indisponível ⇒ a página FALHA. Engolir o
    // INSERT (best-effort) reabriria em silêncio o buraco do archive-before-purge.
    const srcSab = await seedSource();
    await db.run(INSERT.into(J).entries({ ID: 'job-arc1b', kind: 'SCAN', status: 'RUNNING', scheduledAt: iso(NOW), attempts: 1, maxAttempts: 3, source_ID: srcSab }));
    const dbSabotado = Object.create(db);
    dbSabotado.run = (q) => {
      if (JSON.stringify(q?.INSERT?.into ?? '').includes('RawStaging')) {
        return Promise.reject(new Error('staging indisponível (sabotagem do teste)'));
      }
      return db.run(q);
    };
    await assert.rejects(
      scan.executor(
        { ID: 'job-arc1b', source: srcSab, owner: 'T' },
        { db: dbSabotado, logger: silent },
        {
          resolve: async () => ({ connectorType: 'FAKE', destination: {} }),
          readers: { FAKE: { readWindow: async ({ onPage }) => { await onPage({ items: [{ id: 'r2', body: 'y' }] }); return { pages: 1, total: 1, truncated: false }; } } },
          normalize: (_t, raw) => ({ nativeEventId: `pull-${raw.id}`, payloadHash: 'hp2', occurredAt: iso(D0 + 3000), actorId: null, normalized: '{"eventType":"a.b"}' }),
          classify: async () => ({}),
          enqueue: async () => ({ ID: uuid() }),
        }
      ),
      /staging indisponível/,
      'captura virou best-effort: falha do staging NÃO propagou'
    );
  });

  await check('TC-ARC-2: janela → STORED com contagem/sha → staging morto → watermark; ordem destrutiva [M3]', async () => {
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'a');
    await seedEventComRaw(src, D0 + 20_000, 'b');
    const mem = memStorage();

    // (a) ORDEM: upload que FALHA deixa staging intacto e registro PENDING.
    const quebrado = { ...mem, putStream: async ({ body }) => { body.resume?.(); throw new Error('bucket fora'); } };
    await assert.rejects(() => rodarJanela(src, quebrado), /bucket fora/);
    assert.strictEqual((await db.run(SELECT.from(RS).where({ source_ID: src }))).length, 2, 'staging morreu com upload falho');
    const pend = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(pend[0]?.status, 'PENDING', 'registro não ficou PENDING na falha');

    // (b) caminho feliz.
    await rodarJanela(src, mem);
    const [reg] = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(reg.status, 'STORED');
    assert.strictEqual(reg.recordCount, 2, `recordCount=${reg.recordCount}`);
    const linhas = gunzipLines(mem.objetos.get(reg.objectKey).bytes);
    assert.strictEqual(linhas.length, 2, 'linhas do NDJSON ≠ contagem');
    assert.ok(linhas[0].raw && linhas[0].normalized && linhas[0].nativeEventId, 'envelope incompleto');
    assert.strictEqual((await db.run(SELECT.from(RS).where({ source_ID: src }))).length, 0, 'staging sobrou após STORED');
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 + DIA), 'watermark não avançou para o fim da janela');
  });

  await check('TC-ARC-3: reexecução recicla a PENDING; schedule não duplica job vivo', async () => {
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'c');
    const mem = memStorage();
    await rodarJanela(src, mem);
    await seedEventComRaw(src, D0 + 30_000, 'd');   // retardatário — part 2 na próxima
    // O suplemento vem do SCHEDULE (`archive.js:217` sempre marca
    // `supplement: true`): sem esse sinal o executor entende reexecução do mesmo
    // job, que é outro caminho. Rodar sem ele simulava um payload que a
    // produção nunca emite.
    await archive.executor(
      { ID: uuid(), source: src, payload: JSON.stringify({ ...winPayload, supplement: true }) },
      { ...ctx, db },
      { storage: mem, listTenantSettings: async () => [] }
    );
    const regs = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(regs.length, 2, `${regs.length} registro(s) — esperado part 1 e 2`);
    assert.deepStrictEqual(regs.map((r) => r.part).sort(), [1, 2]);

    // schedule: job vivo → não enfileira de novo.
    await db.run(INSERT.into(J).entries({ ID: uuid(), kind: 'ARCHIVE', status: 'QUEUED', scheduledAt: iso(NOW), attempts: 0, maxAttempts: 3, source_ID: src }));
    const chamadas = [];
    await archive.schedule(db, ctx, { enqueue: async (_d, j) => { chamadas.push(j); return { ID: uuid() }; } });
    assert.strictEqual(chamadas.length, 0, 'schedule enfileirou com job vivo');
  });

  await check('TC-AJ-ARC-1: a sequência atravessa um dia UTC SEM evento (A1)', async () => {
    // O schedule deriva a janela do primeiro evento a partir da marca e o
    // executor só avança sob `marcaOk`. Com D1 vazio, a marca para no fim de D0
    // e NUNCA retoma: atrás dela ficam presos o expurgo de Events, o
    // arquivamento seguinte e o alerta fail-closed.
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'd0');
    await seedEventComRaw(src, D0 + 2 * DIA + 10_000, 'd2');   // D1 fica VAZIO
    const mem = memStorage();

    // Roda a sequência como o worker roda: schedule enfileira, executor executa.
    for (let volta = 0; volta < 6; volta++) {
      const pedidos = [];
      await archive.schedule(db, ctx, { enqueue: async (_d, j) => { pedidos.push(j); return { ID: uuid() }; } });
      if (!pedidos.length) break;
      for (const j of pedidos) {
        await archive.executor(
          { ID: uuid(), source: src, payload: JSON.stringify(j.payload) },
          { ...ctx, db },
          { storage: mem, listTenantSettings: async () => [] }
        );
      }
    }

    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 + 3 * DIA),
      `o watermark parou em ${fonte.archiveWatermarkTo} — o primeiro dia UTC sem evento travou a sequência`);
  });

  await check('TC-AJ-ARC-3: overrides do tenant indisponíveis NÃO viram expiresAt de default (A11)', async () => {
    // O `catch` de `retentionDays` segue com `overrides = []`, e o default do
    // tier é PERSISTIDO no `expiresAt` do objeto — o valor que o janitor lê
    // dez minutos depois para apagar bytes do cliente.
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'a11');
    const mem = memStorage();

    await assert.rejects(
      () => rodarJanela(src, mem, { listTenantSettings: async () => { throw new Error('plataforma fora'); } }),
      /plataforma fora|platform/i,
      'o job ARCHIVE não falhou com a leitura de overrides indisponível'
    );

    const regs = await db.run(SELECT.from(REG).where({ source_ID: src }));
    const confirmados = regs.filter((r) => r.status === 'STORED');
    assert.strictEqual(confirmados.length, 0,
      `objeto confirmado com expiresAt derivado de default de tier desconhecido: ${JSON.stringify(confirmados.map((r) => r.expiresAt))}`);
  });

  await check('TC-AJ-ARC-2: reexecução do MESMO job reconhece o STORED e avança o watermark (A10)', async () => {
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'r1');
    const mem = memStorage();

    // 1ª execução: morre DEPOIS de o objeto fechar. O primeiro DELETE do
    // executor é o do staging da janela (logo após `markArchiveStored`), então
    // é ali que a falha entra — o registro já está STORED quando ela acontece.
    const dbMorreDepoisDoStored = Object.create(db);
    dbMorreDepoisDoStored.run = async (q, ...resto) => {
      if (q && q.DELETE) throw new Error('worker morreu depois do STORED');
      return db.run(q, ...resto);
    };
    await assert.rejects(
      () => archive.executor(
        { ID: uuid(), source: src, payload: JSON.stringify(winPayload) },
        { ...ctx, db: dbMorreDepoisDoStored },
        { storage: mem, listTenantSettings: async () => [] }
      ),
      /worker morreu depois do STORED/
    );
    const apos1 = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(apos1.length, 1, `esperava 1 registro, veio ${apos1.length}`);
    assert.strictEqual(apos1[0].status, 'STORED', 'fixture: o objeto deveria ter fechado antes da falha');
    assert.strictEqual((await db.run(SELECT.from(S).where({ ID: src })))[0].archiveWatermarkTo, null,
      'fixture: o watermark não podia ter avançado — a falha veio antes dele');

    // 2ª execução: a fila reexecuta o MESMO job (payload sem `supplement`).
    await rodarJanela(src, mem);
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 + DIA),
      `a reexecução não avançou o watermark (${fonte.archiveWatermarkTo}) — a janela fica presa e o expurgo com ela`);
    const regs = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(regs.length, 1, `a reexecução abriu suplemento em vez de reconhecer o STORED: ${regs.length} registro(s)`);
  });

  await check('TC-ARC-4: retardatário vira part suplementar e NÃO mexe no watermark [M4]', async () => {
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'e');
    const mem = memStorage();
    await rodarJanela(src, mem);
    const marca = iso(D0 + DIA);

    // staging retardatário ABAIXO do watermark → schedule pede suplemento.
    await seedEventComRaw(src, D0 + 40_000, 'f');
    const jobs = [];
    await archive.schedule(db, ctx, { enqueue: async (_d, j) => { jobs.push(j); return { ID: uuid() }; } });
    const sup = jobs.find((j) => JSON.parse(JSON.stringify(j.payload)).supplement);
    assert.ok(sup, `schedule não pediu suplemento: ${JSON.stringify(jobs)}`);

    // Watermark ADIANTE do suplemento (outras janelas já arquivadas): é o
    // cenário em que avanço indevido REGRIDE — a mutação M4 é visível aqui.
    await db.run(UPDATE(S).set({ archiveWatermarkTo: iso(D0 + 3 * DIA) }).where({ ID: src }));
    await archive.executor({ ID: uuid(), source: src, payload: JSON.stringify(sup.payload) }, { ...ctx, db }, { storage: mem, listTenantSettings: async () => [] });
    const regs = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(Math.max(...regs.map((r) => r.part)), 2, 'suplemento não virou part 2');
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 + 3 * DIA), 'suplemento MEXEU no watermark (regrediu ou reescreveu)');
    void marca;
  });

  await check('TC-ARC-5: buraco de janela não avança watermark [M2]', async () => {
    await clear();
    // watermark 3 dias ANTES da janela — buraco entre eles.
    const src = await seedSource({ watermark: iso(D0 - 3 * DIA) });
    await seedEventComRaw(src, D0 + 10_000, 'g');
    const mem = memStorage();
    await rodarJanela(src, mem);
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 - 3 * DIA),
      `watermark pulou o buraco: ${fonte.archiveWatermarkTo}`);
  });

  await check('TC-ARC-6 (PROIBITIVO): archive-before-purge — sem watermark 0 deleções + alerta nominal [M1]', async () => {
    await clear();
    const src = await seedSource();                            // sem watermark
    const ev = await seedEventComRaw(src, NOW - 400 * DIA, 'h');
    await db.run(DELETE.from(RS).where({ source_ID: src }));   // isola o guard (staging fora)

    const avisos = [];
    const lg = { ...silent, warn: (m) => avisos.push(String(m)) };
    const rodarRetencao = () => retention.executor(
      { payload: { RETENTION_EVENTS_DAYS: 30 } },
      { db, tenant: 't1', plan: 'FREE', logger: lg, now: NOW }
    );

    await rodarRetencao();
    assert.strictEqual((await db.run(SELECT.from(E).where({ ID: ev }))).length, 1, 'deletou SEM arquivo confirmado');
    assert.ok(avisos.some((m) => m.includes('archive-before-purge') && m.includes(src)),
      `alerta não nomeia a fonte: ${JSON.stringify(avisos)}`);

    await db.run(UPDATE(S).set({ archiveWatermarkTo: iso(NOW) }).where({ ID: src }));
    await rodarRetencao();
    assert.strictEqual((await db.run(SELECT.from(E).where({ ID: ev }))).length, 0, 'não deletou janela coberta');
  });

  await check('TC-ARC-7: replay reconstrói a janela — ID original, dedupe pela UNIQUE', async () => {
    await clear();
    const src = await seedSource();
    const ev1 = await seedEventComRaw(src, D0 + 10_000, 'i');
    const ev2 = await seedEventComRaw(src, D0 + 20_000, 'j');
    const mem = memStorage();
    await rodarJanela(src, mem);
    const [reg] = await db.run(SELECT.from(REG).where({ source_ID: src }));

    // some 1 dos 2 (o outro fica para provar o dedupe)
    await db.run(DELETE.from(E).where({ ID: ev1 }));
    const classifyCalls = [];
    await archive.executor(
      { ID: uuid(), source: src, payload: JSON.stringify({ mode: 'replay', objectKey: reg.objectKey }) },
      { ...ctx, db },
      { storage: mem, listTenantSettings: async () => [], classify: async (_d, o) => { classifyCalls.push(o.sourceId); return {}; } }
    );
    const eventos = await db.run(SELECT.from(E).where({ source_ID: src }));
    assert.strictEqual(eventos.length, 2, `replay não restaurou: ${eventos.length}`);
    assert.ok(eventos.some((e) => e.ID === ev1), 'o ID original não voltou');
    assert.ok(eventos.some((e) => e.ID === ev2), 'o sobrevivente sumiu');
    assert.deepStrictEqual(classifyCalls, [src], 'replay não classificou');
  });

  await check('TC-ARC-8: legado sem RAW arquiva normalized-only e libera o purge', async () => {
    await clear();
    const src = await seedSource();
    // evento LEGADO: sem staging (ingerido antes da F6b)
    const ev = uuid();
    await db.run(INSERT.into(E).entries({
      ID: ev, source_ID: src, nativeEventId: 'legado-1', payloadHash: 'hl', occurredAt: iso(D0 + 5000),
      classifiedAt: iso(D0 + 5000), normalized: '{"eventType":"x.y"}',
    }));
    const mem = memStorage();
    await rodarJanela(src, mem);
    const [reg] = await db.run(SELECT.from(REG).where({ source_ID: src }));
    assert.strictEqual(reg.recordCount, 1);
    const [linha] = gunzipLines(mem.objetos.get(reg.objectKey).bytes);
    assert.strictEqual(linha.raw, undefined, 'legado saiu com raw — de onde?');
    assert.ok(linha.normalized, 'legado sem normalized');
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.strictEqual(fonte.archiveWatermarkTo, iso(D0 + DIA), 'legado não liberou o watermark');
  });

  await check('TC-ARC-9: TC-CTX-26 — modo TENANT usa o bucket do cliente; falha é tipada; credencial não persiste [M-destino]', async () => {
    await clear();
    const src = await seedSource();
    await seedEventComRaw(src, D0 + 10_000, 'k');
    await db.run(INSERT.into('mav.context.ArchiveSettings').entries({ id: 'DEFAULT', mode: 'TENANT_DESTINATION', destinationName: 'CLIENTE_ARCHIVE' }));
    const mem = memStorage();
    const SEGREDO = 'segredo-do-cliente-9x9';
    const resolveOk = async () => ({
      destination: { username: 'AKIA-cliente', password: SEGREDO, url: 'https://s3.cliente.example' },
      properties: { 'MAV.connectorType': 'ARCHIVE', 'MAV.bucket': 'bucket-do-cliente', 'MAV.host': 's3.cliente.example' },
      connectorType: 'ARCHIVE',
    });

    await rodarJanela(src, mem, { resolveDestination: resolveOk });
    const [key] = objetosDe(mem);
    assert.ok(!key.startsWith('t_'), `chave com prefixo do provider no bucket do cliente: ${key}`);
    assert.ok(mem.objetos.get(key).s3usado, 'upload não usou o cliente S3 da destination');
    assert.strictEqual(mem.objetos.get(key).s3usado.bucket, 'bucket-do-cliente');

    // credencial NÃO persistida: nem nas linhas novas, nem no registro.
    const dump = JSON.stringify(await db.run(SELECT.from(REG))) + JSON.stringify(await db.run(SELECT.from(S)));
    assert.ok(!dump.includes(SEGREDO), 'a credencial do cliente está no banco');

    // resolução falha → job falha TIPADO (retry da fila ⇒ watermark parado).
    await db.run(DELETE.from(REG)); await db.run(UPDATE(S).set({ archiveWatermarkTo: null }).where({ ID: src }));
    await seedEventComRaw(src, D0 + 50_000, 'k2');
    await assert.rejects(
      () => rodarJanela(src, mem, { resolveDestination: async () => { const e = new Error("Destination 'CLIENTE_ARCHIVE' not found"); e.code = 'destination_not_found'; throw e; } }),
      /destination_not_found|not found/i
    );
    const [fonte] = await db.run(SELECT.from(S).where({ ID: src }));
    assert.ok(!fonte.archiveWatermarkTo, 'watermark andou com destino quebrado');
  });

  await check('TC-ARC-10: sonda em 3 camadas com diagnóstico próprio', async () => {
    const mem = memStorage();
    const okDest = async () => ({
      destination: { username: 'AK', password: 'SK', url: 'https://s3.x' },
      properties: { 'MAV.connectorType': 'ARCHIVE', 'MAV.bucket': 'b', 'MAV.host': 's3.x' },
    });
    // camada 1: destination não resolve
    const r1 = await archive.probeDestination('X', { subdomain: 'sub' }, {
      storage: mem, resolveDestination: async () => { const e = new Error('nope'); e.code = 'destination_not_found'; throw e; },
    });
    assert.deepStrictEqual([r1.ok, r1.stage], [false, 'DESTINATION']);
    // camada 2: properties incompletas
    const r2 = await archive.probeDestination('X', { subdomain: 'sub' }, {
      storage: mem, resolveDestination: async () => ({ destination: {}, properties: { 'MAV.connectorType': 'ARCHIVE' } }),
    });
    assert.deepStrictEqual([r2.ok, r2.stage], [false, 'CLIENT']);
    // camada 3: sonda falha no PUT
    const r3 = await archive.probeDestination('X', { subdomain: 'sub' }, {
      storage: { ...mem, putStream: async () => { throw new Error('acesso negado'); } }, resolveDestination: okDest,
    });
    assert.deepStrictEqual([r3.ok, r3.stage, r3.code], [false, 'PROBE', 'archive_probe_failed']);
    // verde: grava, lê, apaga — e NÃO deixa sonda para trás.
    const r4 = await archive.probeDestination('X', { subdomain: 'sub' }, { storage: mem, resolveDestination: okDest });
    assert.strictEqual(r4.ok, true, r4.message);
    assert.strictEqual(mem.objetos.size, 0, 'objeto-sonda ficou no bucket do cliente');
  });

  await check('TC-ARC-11: janitor expira arquivo do provider, PULA o do cliente e respeita job ARCHIVE vivo', async () => {
    await clear();
    const src = await seedSource();
    const prefixo = storage.tenantPrefix('t1');
    const mem = memStorage();
    const vencido = iso(NOW - DIA);
    // provider (prefixado) vencido → expira; cliente (sem prefixo) vencido → pula.
    mem.objetos.set(`${prefixo}/archive/${src}/2026-07-01.ndjson.gz`, { bytes: Buffer.from('x'), s3usado: null });
    await db.run(INSERT.into(REG).entries([
      { ID: uuid(), source_ID: src, artifactType: 'ARCHIVE_NDJSON', part: 1, windowFrom: iso(D0), windowTo: iso(D0 + DIA), objectKey: `${prefixo}/archive/${src}/2026-07-01.ndjson.gz`, status: 'STORED', expiresAt: vencido, createdAt: vencido, modifiedAt: vencido },
      { ID: uuid(), source_ID: src, artifactType: 'ARCHIVE_NDJSON', part: 1, windowFrom: iso(D0 + DIA), windowTo: iso(D0 + 2 * DIA), objectKey: `ctx-archive/${src}/2026-07-02.ndjson.gz`, status: 'STORED', expiresAt: vencido, createdAt: vencido, modifiedAt: vencido },
    ]));
    // PENDING de arquivo com job ARCHIVE vivo → intocável mesmo velho.
    const antigo = iso(NOW - 10 * DIA);
    const regPend = uuid();
    await db.run(INSERT.into(REG).entries({ ID: regPend, source_ID: src, artifactType: 'ARCHIVE_NDJSON', part: 1, windowFrom: iso(D0 + 2 * DIA), windowTo: iso(D0 + 3 * DIA), objectKey: `${prefixo}/archive/${src}/2026-07-03.ndjson.gz`, status: 'PENDING', expiresAt: iso(NOW + 90 * DIA), createdAt: antigo, modifiedAt: antigo }));
    await db.run(INSERT.into(J).entries({ ID: uuid(), kind: 'ARCHIVE', status: 'QUEUED', scheduledAt: iso(NOW), attempts: 0, maxAttempts: 3, source_ID: src, payload: JSON.stringify({ mode: 'window', windowFrom: iso(D0 + 2 * DIA), windowTo: iso(D0 + 3 * DIA) }) }));

    await janitor.sweep(db, { tenant: 't1', logger: silent, now: NOW }, { storage: mem, cds });

    const regs = await db.run(SELECT.from(REG).columns('objectKey', 'status'));
    const porKey = Object.fromEntries(regs.map((r) => [r.objectKey, r.status]));
    assert.strictEqual(porKey[`${prefixo}/archive/${src}/2026-07-01.ndjson.gz`], 'EXPIRED', 'provider vencido não expirou');
    assert.strictEqual(porKey[`ctx-archive/${src}/2026-07-02.ndjson.gz`], 'STORED', 'arquivo do CLIENTE foi mexido');
    assert.strictEqual(porKey[`${prefixo}/archive/${src}/2026-07-03.ndjson.gz`], 'PENDING', 'PENDING com job ARCHIVE vivo foi reconciliado');
  });

  await check('TC-ARC-12: registries síncronos — kind, política, EXEMPT e knob', async () => {
    const executors = require('../../srv/worker/executors.js');
    const policies = require('../../srv/worker/policies.js');
    executors._reset(); policies._reset();
    require('../../srv/connectors/index.js').registerAll();
    assert.strictEqual(typeof executors.get('ARCHIVE'), 'function', 'executor ARCHIVE fora do registry');
    assert.ok(policies.all().map(([n]) => n).includes('archive-schedule'), 'política archive-schedule fora do registry');
    assert.ok(Object.keys(cds.model.definitions['mav.context.JobKind'].enum).includes('ARCHIVE'), 'JobKind sem ARCHIVE');
    assert.ok('mav.context.RawStaging' in retention.RETENTION_EXEMPT, 'RawStaging sem decisão de retenção');
    assert.ok('mav.context.ArchiveSettings' in retention.RETENTION_EXEMPT, 'ArchiveSettings sem decisão de retenção');
    assert.ok(settingsRegistry.isKnownParam('ARCHIVE_RETENTION_DAYS'), 'knob fora do registry de settings');
    // defaultsForTier devolve STRINGS (contrato do registry — vira TenantSettings.paramValue)
    assert.strictEqual(settingsRegistry.defaultsForTier('FREE').ARCHIVE_RETENTION_DAYS, '90', 'tier FREE sem override de 90d');
  });

  say('');
  say(failures === 0 ? `OK — ${passed} caso(s), nenhum falhou.` : `FALHOU — ${failures} de ${passed + failures} caso(s).`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
