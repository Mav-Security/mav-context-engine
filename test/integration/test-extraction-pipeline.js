#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTX-14/15/20 + TC-E1..E4 (tabela do PLAN_CTX_EVIDENCIA §5) — pipeline de
// EXTRAÇÃO de evidência contra o banco REAL da suíte (sqlite via cds.test), com
// o Object Store STUBADO.
//
// A cadeia inteira roda de verdade: `requestExtraction` pelo SERVIÇO (com os
// handlers, as validações e o 409), o job `EXPORT` reivindicado pela FILA real
// (`job-queue.claim`), o executor materializando os dois artefatos, o
// `getDownloadUrl` assinando a partir do `ObjectRegistry` e o `storage-janitor`
// varrendo. O único duplo é o client do bucket — e é duplo porque o bucket é
// externo, não porque a mecânica é cara.
//
// ── FIDELIDADE DO STUB (contrato MEDIDO na probe da ETAPA 0, us10-001,
//    2026-08-09 — nada aqui é shape inventado) ─────────────────────────────
//   · `send(command)` cobre PutObject (emitido pelo `Upload` do lib-storage),
//     Create/UploadPart/Complete/AbortMultipartUpload, HeadObject, DeleteObject
//     e ListObjectsV2;
//   · `config.endpoint()` → `{ protocol, hostname }`: sem ele o `Upload` falha
//     com "config.endpointProvider is not set" ANTES de chamar `send` (medido);
//   · HeadObject de objeto ausente lança `name: 'NotFound'` com
//     `$metadata.httpStatusCode: 404`;
//   · DeleteObject de chave ausente NÃO lança (o bucket devolve 204) — é o que
//     torna o janitor re-executável sobre a mesma lista;
//   · ListObjectsV2 casa por STRING de `Prefix` e devolve `{ KeyCount, Contents,
//     IsTruncated }`;
//   · `getSignedUrl(command, { expiresIn })` existe SÓ no stub — o S3Client real
//     não tem esse método (protótipo medido: constructor/destroy/send), e é esse
//     duck-typing que `tenant-storage.presignGet` usa para discriminar.
//   O que o stub NÃO emula, de propósito: latência, 404 do bucket em URL
//   assinada e criptografia — nada disso é decidido por código nosso.
//
// ── Discriminadores MEDIDOS (mutação aplicada no arquivo de produção, suíte
//    rodada, arquivo revertido por CÓPIA e conferido por sha1sum — ETAPA 6) ──
//   M-E2  exporter.js: upload ANTES do INSERT do registro
//         → 'TC-CTX-15 (a) …'  FALHA (o stub registra 1 upload onde exige 0)
//   M-E3  janitor.js: sweep ignorando a vida do job (sem `alive.has(...)`)
//         → 'TC-CTX-15 (c) …'  FALHA (apaga o artefato de um job em execução)
//   M-E4  service.js: 409 de extração ativa removido
//         → 'TC-CTX-20 (409) …' FALHA (2ª extração da mesma fonte é aceita)
//   (M-E1, remover o prefixo do `keyFor`, é discriminado por
//    test/lib/test-tenant-storage.js — TC-CTX-16, proibitivo no CI.)
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.
//
// Execução:  node test/integration/test-extraction-pipeline.js

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

// `exceljs` e o SDK do S3 são dependências instaláveis: ausentes ⇒ SKIP de
// AMBIENTE (§2 do testing.md). Erro vindo dos NOSSOS módulos é defeito e sobe.
let ExcelJS, storage, exporter, excel, janitor, queue, metering;
try {
  ExcelJS = require('exceljs');
  storage = require('../../srv/lib/tenant-storage.js');
  exporter = require('../../srv/lib/extract/exporter.js');
  metering = require('../../srv/lib/metering/index.js');
  excel = require('../../srv/lib/extract/excel.js');
  janitor = require('../../srv/lib/extract/janitor.js');
  queue = require('../../srv/lib/job-queue.js');
} catch (e) {
  if (e && e.code === 'MODULE_NOT_FOUND' && /exceljs|@aws-sdk/.test(e.message || '')) {
    say(`SKIP: dependência de artefato/SDK ausente (${e.message}) — rode \`npm install\`.`);
    process.exit(42);
  }
  throw e;
}

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.stack || e.message}`); }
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

const silent = { info: () => {}, warn: () => {}, error: () => {} };

const TENANT = '90ea880a-1111-4c2b-9d3e-444455556666';
const BUCKET = 'mav-ctx-bucket';
const OWNER = 'w-teste';

// Janela de 31 dias — dentro do teto `EXPORT_MAX_WINDOW_DAYS` (90).
const WINDOW_FROM = '2026-03-01T00:00:00.000Z';
const WINDOW_TO = '2026-04-01T00:00:00.000Z';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// ── Bucket falso (contrato medido — ver cabeçalho) ───────────────────────────

function fakeObjectStore() {
  const objects = new Map();          // key → { body: Buffer, contentType }
  const multipart = new Map();        // uploadId → { key, contentType, parts }
  const calls = { put: [], head: [], del: [], list: [], presign: [] };
  let seq = 0;

  /** O `Upload` entrega Buffer no put simples e Buffer por parte no multipart. */
  const toBuffer = async (body) => {
    if (body == null) return Buffer.alloc(0);
    if (Buffer.isBuffer(body)) return body;
    if (body instanceof Uint8Array) return Buffer.from(body);
    if (typeof body === 'string') return Buffer.from(body);
    const chunks = [];
    for await (const c of body) chunks.push(Buffer.from(c));
    return Buffer.concat(chunks);
  };
  const notFound = () => {
    const e = new Error('NotFound');
    e.name = 'NotFound';
    e.$metadata = { httpStatusCode: 404 };
    throw e;
  };

  const client = {
    config: { endpoint: async () => ({ protocol: 'https:', hostname: `${BUCKET}.s3.amazonaws.com` }) },
    async send(command) {
      const name = command.constructor.name;
      const input = command.input || {};
      switch (name) {
        case 'PutObjectCommand': {
          const body = await toBuffer(input.Body);
          objects.set(input.Key, { body, contentType: input.ContentType });
          calls.put.push(input.Key);
          return { ETag: `"${crypto.createHash('md5').update(body).digest('hex')}"` };
        }
        // Multipart não é exercitado pelas fixturas (os artefatos ficam abaixo
        // do `partSize` de 5 MB), mas é emulado para o teste não passar a
        // depender do tamanho do dataset.
        case 'CreateMultipartUploadCommand': {
          const UploadId = `up-${++seq}`;
          multipart.set(UploadId, { key: input.Key, contentType: input.ContentType, parts: new Map() });
          return { UploadId };
        }
        case 'UploadPartCommand': {
          const up = multipart.get(input.UploadId) || notFound();
          up.parts.set(Number(input.PartNumber), await toBuffer(input.Body));
          return { ETag: `"part-${input.PartNumber}"` };
        }
        case 'CompleteMultipartUploadCommand': {
          const up = multipart.get(input.UploadId) || notFound();
          const ordered = [...up.parts.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
          objects.set(up.key, { body: Buffer.concat(ordered), contentType: up.contentType });
          multipart.delete(input.UploadId);
          calls.put.push(up.key);
          return { ETag: '"multipart"' };
        }
        case 'AbortMultipartUploadCommand': {
          multipart.delete(input.UploadId);
          return {};
        }
        case 'HeadObjectCommand': {
          calls.head.push(input.Key);
          const o = objects.get(input.Key);
          if (!o) notFound();
          return { ContentLength: o.body.length, ContentType: o.contentType, ServerSideEncryption: 'AES256' };
        }
        case 'DeleteObjectCommand': {
          calls.del.push(input.Key);
          objects.delete(input.Key);   // chave ausente NÃO é erro (204 do bucket)
          return {};
        }
        case 'ListObjectsV2Command': {
          calls.list.push(input.Prefix);
          const hits = [...objects.entries()]
            .filter(([k]) => k.startsWith(input.Prefix))
            .map(([Key, o]) => ({ Key, Size: o.body.length }));
          return { KeyCount: hits.length, Contents: hits, IsTruncated: false };
        }
        default:
          throw new Error(`stub do Object Store: comando não emulado — ${name}`);
      }
    },
    async getSignedUrl(command, opts) {
      calls.presign.push([command.input.Key, opts?.expiresIn]);
      return `https://${BUCKET}.s3.amazonaws.com/${command.input.Key}`
        + `?X-Amz-Expires=${opts.expiresIn}&X-Amz-Signature=assinatura-de-teste`;
    },
  };

  return {
    client, objects, calls,
    keys: () => [...objects.keys()].sort(),
    body: (key) => objects.get(key)?.body,
    reset() { objects.clear(); multipart.clear(); for (const k of Object.keys(calls)) calls[k].length = 0; },
  };
}

// ── Leitura dos artefatos (prova de que o byte gravado é legível) ─────────────

/** Linhas do corpus: gunzip → NDJSON → objetos, na ordem em que foram escritas. */
function corpusLines(buf) {
  return zlib.gunzipSync(buf).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** Relê o XLSX pelo exceljs — arquivo corrompido faz isto lançar. */
async function readXlsx(buf) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const rows = [];
  for (let n = 1; n <= ws.rowCount; n++) {
    rows.push(Array.from({ length: ws.columnCount }, (_, i) => ws.getRow(n).getCell(i + 1).value));
  }
  return { ws, rows, header: rows[0] || [], data: rows.slice(1) };
}

/** Env temporário: os knobs são lidos a CADA chamada, então basta emoldurar. */
async function comEnv(vars, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = String(v);
  }
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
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
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

  const SOURCES = 'mav.context.Sources';
  const RULES = 'mav.context.Rules';
  const MATRICES = 'mav.context.RuleMatrices';
  const EVENTS = 'mav.context.Events';
  const FINDINGS = 'mav.context.Findings';
  const EXTRACTIONS = 'mav.context.Extractions';
  const REGISTRY = 'mav.context.ObjectRegistry';
  const ACCESS = 'mav.context.ObjectAccessLog';
  const COUNTERS = 'mav.context.ConsumptionCounters';

  // Transação do SERVIÇO (nunca `cds.tx`): `cds.tx().run()` passaria POR CIMA
  // dos handlers e daria falso verde em todo caso de rejeição.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  const bucket = fakeObjectStore();
  storage._setClient(bucket.client, BUCKET);
  const PREFIX = storage.tenantPrefix(TENANT);

  /** Chaves que o executor MANDOU subir — conta a intenção, sem corrida. */
  const puts = [];

  /**
   * Deps do executor com espião no ponto único. É sobre `puts` que
   * TC-CTX-15 (a) discrimina M-E2: contar só o objeto no bucket deixaria a
   * asserção correr contra o `send` assíncrono do `Upload`.
   */
  function execDeps(extra = {}) {
    return {
      storage: {
        ...storage,
        putStream: async (args) => { puts.push(args.key); return storage.putStream(args); },
      },
      ...extra,
    };
  }

  async function clear() {
    await db.run(DELETE.from(ACCESS));
    await db.run(DELETE.from(REGISTRY));
    await db.run(DELETE.from(EXTRACTIONS));
    await db.run(DELETE.from(FINDINGS));
    await db.run(DELETE.from(EVENTS));
    await db.run(DELETE.from(COUNTERS));
    await db.run(`DELETE FROM ${queue.TABLE}`);
    await db.run(DELETE.from(MATRICES));
    await db.run(DELETE.from(RULES));
    await db.run(DELETE.from(SOURCES));
    bucket.reset();
    puts.length = 0;
  }

  const nowIso = () => new Date().toISOString();

  async function seedSource(destinationName) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(SOURCES).entries({
      ID, destinationName, scanEveryMinutes: 60, scanOverlapMinutes: 5, enabled: true,
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    return ID;
  }

  async function seedRule(name) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(RULES).entries({
      ID, name, field: 'eventType', operator: 'EQ', value: 'x', criticality: 'HIGH',
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    return ID;
  }

  async function seedMatrix(name) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(MATRICES).entries({
      ID, name, active: true, status: 'published', publishedVersion: 1,
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    return ID;
  }

  /** Evento dentro da janela: o índice vira minuto, então a ordem é estável. */
  async function seedEvent(sourceId, i, extra = {}) {
    const ID = cds.utils.uuid();
    const occurredAt = new Date(Date.UTC(2026, 2, 10, 12, i, 0)).toISOString();
    await db.run(INSERT.into(EVENTS).entries({
      ID,
      source_ID: sourceId,
      nativeEventId: `nat-${i}-${ID.slice(0, 8)}`,
      payloadHash: sha256(`p-${i}-${ID}`).slice(0, 64),
      occurredAt,
      actorId: `user-${i}`,
      normalized: JSON.stringify({ eventType: `TIPO_${i}`, actorId: `user-${i}`, seq: i }),
      ...extra,
    }));
    return { ID, occurredAt };
  }

  async function seedFinding(eventId, ruleId, matrixId, criticality = 'HIGH') {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(FINDINGS).entries({
      ID, event_ID: eventId, rule_ID: ruleId, matrix_ID: matrixId,
      versionNo: 1, criticality, status: 'NEW', detectedAt: nowIso(),
    }));
    return ID;
  }

  /**
   * Reivindica o job da FILA REAL e roda o executor de produção. `ctx` acrescenta
   * campos ao contexto do worker (é por ele que entra o `signal` do
   * `AbortController`, que em produção vem do `loop.js`).
   */
  async function runExport({ deps, ctxDb, ctx } = {}) {
    const job = await queue.claim(db, { owner: OWNER, leaseSeconds: 120, kinds: ['EXPORT'], logger: silent });
    assert.ok(job, 'nenhum job EXPORT elegível na fila');
    try {
      const resultado = await exporter.executor(job, { db: ctxDb || db, tenant: TENANT, logger: silent, ...ctx }, execDeps(deps));
      const ok = await queue.complete(db, { ID: job.ID, owner: OWNER, logger: silent });
      // A FRONTEIRA (ADR-0040), no contrato de `srv/worker/loop.js#runJob`: só o
      // fecho comitado apura a run e o que o executor DECLAROU; o flush grava
      // no mesmo db da suíte. A fronteira em si é provada por TC-MET-1..3 —
      // aqui ela é emulada para que o contador siga sendo o oráculo do caso.
      job.usage = resultado && resultado.usage;
      if (ok) {
        metering.emit({ tenant: TENANT, metric: 'jobRuns', dimension: job.kind, units: 1 });
        for (const [metric, units] of Object.entries(job.usage || {})) metering.emit({ tenant: TENANT, metric, units });
        await metering.flush({ withTenant: (_t, fn) => fn(db), logger: silent });
      }
    } catch (e) {
      await queue.fail(db, {
        ID: job.ID, owner: OWNER, error: e,
        attempts: job.attempts, maxAttempts: job.maxAttempts, logger: silent,
      });
      throw e;
    }
    return job;
  }

  const readExtraction = (ID) => db.run(SELECT.one.from(EXTRACTIONS).where({ ID }));
  const readRegistry = (extractionId) => db.run(
    SELECT.from(REGISTRY).where({ extraction_ID: extractionId }).orderBy('artifactType asc', 'part asc')
  );
  const counter = async (metric, dimension = '') => {
    const period = new Date().toISOString().slice(0, 7);
    const row = await db.run(SELECT.one.from(COUNTERS).columns('value').where({ period, metric, dimension }));
    return Number(row?.value ?? 0);
  };

  /** Espera o efeito de um hook `req.on('done')` (fora da transação da request). */
  async function aguardaStatus(registryId, status, budgetMs = 3000) {
    const t0 = Date.now();
    for (;;) {
      const r = await db.run(SELECT.one.from(REGISTRY).columns('status').where({ ID: registryId }));
      if (r?.status === status) return true;
      if (Date.now() - t0 > budgetMs) return false;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  // ══ TC-CTX-14 — dual + histórico (2 execuções, zero sobrescrita) ══════════

  let fx = {};
  await check('TC-CTX-14: 2 execuções da mesma fonte → 2 Extractions, 4 objetos, ZERO sobrescrita', async () => {
    await clear();
    const sourceId = await seedSource('btp-audit-dev');
    const matrixId = await seedMatrix('Matriz de Acessos');
    const ruleA = await seedRule('Acesso privilegiado');
    const ruleB = await seedRule('Alteração de papel');

    // e1 → 2 achados (regras distintas na mesma matriz), e2 → 1, e3 → nenhum.
    // "Varri e não detectei" também é evidência: e3 entra com colunas vazias.
    const e1 = await seedEvent(sourceId, 1);
    const e2 = await seedEvent(sourceId, 2);
    const e3 = await seedEvent(sourceId, 3);
    await seedFinding(e1.ID, ruleA, matrixId, 'CRITICAL');
    await seedFinding(e1.ID, ruleB, matrixId, 'HIGH');
    await seedFinding(e2.ID, ruleA, matrixId, 'MEDIUM');

    const pedido = { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO };

    const x1 = await call('requestExtraction', pedido);
    assert.strictEqual(x1.status, 'QUEUED', 'a action deveria devolver a linha QUEUED');
    const jobs1 = await db.run(SELECT.from('mav.context.Jobs').where({ kind: 'EXPORT' }));
    assert.strictEqual(jobs1.length, 1, `esperava 1 job EXPORT, há ${jobs1.length}`);
    assert.strictEqual(JSON.parse(jobs1[0].payload).extraction, x1.ID, 'o payload do job não aponta a extração');

    await runExport();
    const r1 = await readExtraction(x1.ID);
    assert.strictEqual(r1.status, 'COMPLETED', `1ª execução terminou ${r1.status} (${r1.error})`);

    // Bytes da 1ª execução, congelados ANTES da 2ª: é contra estes hashes que a
    // ausência de sobrescrita é afirmada.
    const antes = new Map(bucket.keys().map((k) => [k, sha256(bucket.body(k))]));
    assert.strictEqual(antes.size, 2, `1ª execução deveria ter 2 objetos, há ${antes.size}`);

    // Só agora a fonte está livre — o 409 vale para QUEUED/RUNNING (TC-CTX-20).
    const x2 = await call('requestExtraction', pedido);
    assert.notStrictEqual(x2.ID, x1.ID, 'a 2ª execução reusou a linha da 1ª — histórico sobrescrito');
    await runExport();
    const r2 = await readExtraction(x2.ID);
    assert.strictEqual(r2.status, 'COMPLETED', `2ª execução terminou ${r2.status} (${r2.error})`);

    const todas = await db.run(SELECT.from(EXTRACTIONS));
    assert.strictEqual(todas.length, 2, `esperava 2 linhas de histórico, há ${todas.length}`);

    const chaves = bucket.keys();
    assert.strictEqual(chaves.length, 4, `esperava 4 objetos no bucket, há ${chaves.length}: ${chaves.join(', ')}`);
    assert.strictEqual(new Set(chaves).size, 4, 'chaves repetidas — uma execução escreveu por cima da outra');
    for (const k of chaves) {
      assert.ok(k.startsWith(`${PREFIX}/`), `chave sem o prefixo do tenant (ADR-0008): ${k}`);
    }
    for (const [k, hash] of antes) {
      assert.ok(bucket.objects.has(k), `objeto da 1ª execução sumiu: ${k}`);
      assert.strictEqual(sha256(bucket.body(k)), hash, `bytes da 1ª execução mudaram após a 2ª: ${k}`);
    }
    assert.deepStrictEqual(puts.slice().sort(), chaves, 'o executor subiu chave que não é a registrada');

    fx = { sourceId, matrixId, ruleA, ruleB, e1, e2, e3, x1: x1.ID, x2: x2.ID };
  });

  await check('TC-CTX-14: contagens declaradas conferem com o artefato REALMENTE escrito', async () => {
    const r1 = await readExtraction(fx.x1);
    // 3 eventos; 3 achados; a planilha tem UMA linha por achado e uma linha para
    // o evento sem achado → 2 + 1 + 1 = 4 linhas de dados.
    assert.deepStrictEqual(
      { e: r1.eventCount, f: r1.findingCount, p: r1.xlsxParts, o: r1.xlsxOmittedReason },
      { e: 3, f: 3, p: 1, o: null }
    );

    const objetos = await readRegistry(fx.x1);
    assert.strictEqual(objetos.length, 2, `esperava 2 registros (dual), há ${objetos.length}`);
    assert.deepStrictEqual(objetos.map((o) => o.artifactType), ['CORPUS_NDJSON', 'EVIDENCE_XLSX']);
    for (const o of objetos) {
      assert.strictEqual(o.status, 'STORED', `registro ${o.artifactType} ficou ${o.status}`);
      assert.ok(o.expiresAt, 'objeto sem expiresAt (ADR-0009 decisão 2)');
      const body = bucket.body(o.objectKey);
      assert.ok(body, `registro STORED sem bytes no bucket: ${o.objectKey}`);
      // sha256/sizeBytes são medidos EM TRÂNSITO — conferir contra o objeto real
      // é o que prova que descrevem o que subiu, e não outra fonte.
      assert.strictEqual(Number(o.sizeBytes), body.length, `sizeBytes ≠ bytes reais em ${o.artifactType}`);
      assert.strictEqual(o.sha256, sha256(body), `sha256 ≠ hash dos bytes reais em ${o.artifactType}`);
    }

    const corpus = objetos.find((o) => o.artifactType === 'CORPUS_NDJSON');
    const linhas = corpusLines(bucket.body(corpus.objectKey));
    assert.strictEqual(linhas.length, r1.eventCount, 'corpus com número de linhas ≠ eventCount declarado');
    assert.deepStrictEqual(linhas.map((l) => l.eventId), [fx.e1.ID, fx.e2.ID, fx.e3.ID], 'corpus fora da ordem da janela');
    assert.strictEqual(linhas[0].normalized.eventType, 'TIPO_1', 'normalized não voltou reidratado no corpus');

    const evidencia = objetos.find((o) => o.artifactType === 'EVIDENCE_XLSX');
    const { header, data } = await readXlsx(bucket.body(evidencia.objectKey));
    assert.deepStrictEqual(header, excel.XLSX_HEADERS, 'header da evidência fora do contrato posicional');
    assert.strictEqual(data.length, 4, `esperava 4 linhas de dados, há ${data.length}`);
    // Célula vazia volta do exceljs como `null` (a célula não é escrita) — o que
    // o contrato exige é que NÃO volte o texto "null", que o auditor leria como
    // dado. Daí a normalização em vez de comparar com `''` cru.
    const cel = (v) => (v === null || v === undefined ? '' : v);
    assert.deepStrictEqual(data.map((r) => cel(r[6])), Array(4).fill('btp-audit-dev'),
      'coluna de fonte sem o rótulo legível');
    // Ordem ENTRE eventos é contrato (janela ordenada); ordem entre os achados do
    // MESMO evento não é — `loadFindings` não ordena, e travar isso aqui seria
    // afirmar um detalhe do plano de execução do banco.
    assert.deepStrictEqual(data.slice(0, 2).map((r) => cel(r[3])).sort(), ['CRITICAL', 'HIGH'],
      'as duas linhas do evento com 2 achados saíram erradas');
    assert.deepStrictEqual(data.slice(0, 2).map((r) => cel(r[4])).sort(),
      ['Acesso privilegiado', 'Alteração de papel'], 'coluna da regra sem o rótulo legível');
    assert.strictEqual(cel(data[2][3]), 'MEDIUM', 'linha do evento com 1 achado saiu errada');
    assert.deepStrictEqual(data[3].slice(3, 6).map(cel), ['', '', ''],
      'evento SEM achado deveria entrar com as colunas de detecção vazias');

    // ADR-0040: a run é da FRONTEIRA (`jobRuns/EXPORT`, emulada em `runExport`
    // com o contrato de `loop.js`) e os bytes são DECLARADOS pelo executor —
    // 2 execuções e a soma do que sobreviveu ao fecho.
    assert.strictEqual(await counter('jobRuns', 'EXPORT'), 2, 'jobRuns/EXPORT não contou as duas execuções');
    const stored = await db.run(SELECT.from(REGISTRY).columns('sizeBytes').where({ status: 'STORED' }));
    const soma = stored.reduce((acc, o) => acc + Number(o.sizeBytes || 0), 0);
    assert.strictEqual(await counter('storageBytes'), soma, 'storageBytes ≠ soma dos objetos armazenados');
    assert.strictEqual(await counter('exportRuns'), 0, 'a métrica legada exportRuns não pode voltar a ser somada');
  });

  await check('getDownloadUrl: URL assinada do REGISTRO + 1 linha de trilha por emissão (ADR-0008)', async () => {
    const objetos = await readRegistry(fx.x1);
    const evidencia = objetos.find((o) => o.artifactType === 'EVIDENCE_XLSX');

    const r = await call('getDownloadUrl', { extraction: fx.x1, artifactType: 'EVIDENCE_XLSX' });
    assert.strictEqual(r.expiresIn, 300, 'TTL fora do default PRESIGNED_TTL_SECONDS');
    assert.strictEqual(r.part, 1);
    assert.ok(r.url.includes(evidencia.objectKey), 'a URL não foi assinada sobre a chave do registro');
    assert.ok(r.url.includes(`${PREFIX}/`), 'o prefixo do tenant não aparece no PATH da URL assinada');

    const trilha = await db.run(SELECT.from(ACCESS).where({ registry_ID: evidencia.ID }));
    assert.strictEqual(trilha.length, 1, `esperava 1 linha de trilha, há ${trilha.length}`);
    assert.strictEqual(Number(trilha[0].ttlSeconds), 300);

    // Segunda emissão = segunda linha: a trilha é append-only e é a ÚNICA
    // resposta para "quem baixou a evidência" (o download não passa pelo CAP).
    await call('getDownloadUrl', { extraction: fx.x1, artifactType: 'EVIDENCE_XLSX' });
    const trilha2 = await db.run(SELECT.from(ACCESS).where({ registry_ID: evidencia.ID }));
    assert.strictEqual(trilha2.length, 2, 'a 2ª emissão não gerou trilha própria');
  });

  await check('getDownloadUrl: parte inexistente → 404 artifact_not_available e SEM trilha', async () => {
    const antes = (await db.run(SELECT.from(ACCESS))).length;
    await rejects(call('getDownloadUrl', { extraction: fx.x1, artifactType: 'EVIDENCE_XLSX', part: 99 }),
      'artifact_not_available');
    await rejects(call('getDownloadUrl', { extraction: fx.x1, artifactType: 'CHAVE_ALHEIA' }), 'field_invalid_value');
    const depois = (await db.run(SELECT.from(ACCESS))).length;
    assert.strictEqual(depois, antes, 'emissão NEGADA gravou trilha — a trilha diria que houve download');
  });

  // ══ TC-E3 — expiração (janitor apaga; download vencido é 410) ═════════════

  await check('TC-E3: expiresAt vencido → 410 artifact_expired, janitor apaga os bytes e marca EXPIRED', async () => {
    const doX1 = await readRegistry(fx.x1);
    const doX2 = await readRegistry(fx.x2);
    const evidencia = doX1.find((o) => o.artifactType === 'EVIDENCE_XLSX');   // vence pela emissão
    const corpus = doX2.find((o) => o.artifactType === 'CORPUS_NDJSON');      // vence pela varredura (a)
    const vencido = new Date(Date.now() - 86400000).toISOString();
    await db.run(UPDATE(REGISTRY).set({ expiresAt: vencido }).where({ ID: { in: [evidencia.ID, corpus.ID] } }));

    // (1) Emissão de artefato vencido: 410 e nenhuma trilha — a trilha registra
    // download EMITIDO, e aqui não houve.
    const antes = (await db.run(SELECT.from(ACCESS))).length;
    const e = await rejects(call('getDownloadUrl', { extraction: fx.x1, artifactType: 'EVIDENCE_XLSX' }),
      'artifact_expired');
    assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 410, 'artifact_expired precisa ser 410');
    assert.strictEqual((await db.run(SELECT.from(ACCESS))).length, antes, 'emissão vencida gravou trilha');

    // (2) auto-EXPIRED do harvest ③: a marcação acontece FORA da transação da
    // request (hook `done`), porque o `reject` faz rollback do que estiver nela.
    assert.ok(await aguardaStatus(evidencia.ID, 'EXPIRED'),
      'o registro vencido não foi marcado EXPIRED na emissão negada (auto-EXPIRED)');

    // (3) O janitor é o ÚNICO apagador (P7). `now` adiantado 2 h porque a
    // varredura de órfãos preserva o que foi TOCADO dentro do grace — e estas
    // extrações acabaram de fechar. Adiantar o relógio é o que separa "resíduo"
    // de "execução em curso" sem precisar forjar timestamps no banco.
    const futuro = Date.now() + 2 * 3600_000;
    const r = await janitor.sweep(db, { tenant: TENANT, logger: silent, now: futuro });

    // O corpus de x2 estava STORED → varredura (a). A evidência de x1 já estava
    // EXPIRED com os bytes VIVOS (auto-EXPIRED não apaga) → varredura (c).
    assert.strictEqual(r.expired, 1, `esperava 1 expiração pela retenção, veio ${r.expired}`);
    assert.strictEqual(r.orphans, 1, `esperava 1 resíduo do auto-EXPIRED varrido, veio ${r.orphans}`);
    assert.ok(!bucket.objects.has(corpus.objectKey), 'objeto vencido continua no bucket');
    assert.ok(!bucket.objects.has(evidencia.objectKey), 'bytes do auto-EXPIRED ficaram órfãos no bucket para sempre');
    const depoisCorpus = await db.run(SELECT.one.from(REGISTRY).columns('status').where({ ID: corpus.ID }));
    assert.strictEqual(depoisCorpus.status, 'EXPIRED', 'objeto apagado sem o registro virar EXPIRED');

    // O que NÃO venceu continua de pé — o janitor não é uma vassoura cega.
    const vivos = await db.run(SELECT.from(REGISTRY).where({ status: 'STORED' }));
    assert.strictEqual(vivos.length, 2, `esperava 2 objetos vivos, há ${vivos.length}`);
    for (const o of vivos) assert.ok(bucket.objects.has(o.objectKey), `objeto vivo apagado: ${o.objectKey}`);
  });

  // ══ TC-CTX-20 — quota e unicidade (política no service, nunca constraint) ══

  await check('TC-CTX-20 (409): 2ª extração ATIVA da mesma fonte → extraction_active_conflict', async () => {
    await clear();
    const sourceId = await seedSource('fonte-409');
    const pedido = { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO };

    const x1 = await call('requestExtraction', pedido);
    const e = await rejects(call('requestExtraction', pedido), 'extraction_active_conflict');
    assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 409);

    // A recusa é TOTAL: nem linha de histórico, nem job na fila.
    assert.strictEqual((await db.run(SELECT.from(EXTRACTIONS))).length, 1, 'o pedido recusado criou histórico');
    assert.strictEqual((await db.run(SELECT.from('mav.context.Jobs').where({ kind: 'EXPORT' }))).length, 1,
      'o pedido recusado enfileirou job');

    // RUNNING também ocupa a fonte; COMPLETED/FAILED a liberam no mesmo instante.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x1.ID }));
    await rejects(call('requestExtraction', pedido), 'extraction_active_conflict');
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'COMPLETED' }).where({ ID: x1.ID }));
    const x2 = await call('requestExtraction', pedido);
    assert.ok(x2.ID && x2.ID !== x1.ID, 'fonte liberada não aceitou pedido novo');

    // Fonte diferente nunca é bloqueada pela ocupação de outra.
    const outra = await seedSource('fonte-409-b');
    const x3 = await call('requestExtraction', { ...pedido, source: outra });
    assert.ok(x3.ID, 'o 409 vazou para outra fonte');
  });

  await check('TC-CTX-20 (429): acima de EXPORT_MAX_RUNS_PER_DAY → quota_exceeded', async () => {
    await clear();
    const sourceId = await seedSource('fonte-429');
    await comEnv({ EXPORT_MAX_RUNS_PER_DAY: 2 }, async () => {
      const pedido = { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO };
      const x1 = await call('requestExtraction', pedido);
      await db.run(UPDATE(EXTRACTIONS).set({ status: 'COMPLETED' }).where({ ID: x1.ID }));
      const x2 = await call('requestExtraction', pedido);
      await db.run(UPDATE(EXTRACTIONS).set({ status: 'COMPLETED' }).where({ ID: x2.ID }));

      const e = await rejects(call('requestExtraction', pedido), 'quota_exceeded');
      assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 429);
      assert.strictEqual((await db.run(SELECT.from(EXTRACTIONS))).length, 2, 'o pedido acima do teto criou histórico');
    });
    // Teto é DIÁRIO e por tenant — sem o knob, o default (20) volta a valer.
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    assert.ok(x.ID, 'o 429 sobreviveu ao knob que o causou');
  });

  await check('TC-CTX-20 (400): janela invertida, ausente ou acima do teto → extraction_window_invalid', async () => {
    await clear();
    const sourceId = await seedSource('fonte-400');
    const base = { source: sourceId };

    await rejects(call('requestExtraction', { ...base, windowTo: WINDOW_TO }), 'extraction_window_invalid');
    await rejects(call('requestExtraction', { ...base, windowFrom: WINDOW_FROM }), 'extraction_window_invalid');
    await rejects(call('requestExtraction', { ...base, windowFrom: WINDOW_TO, windowTo: WINDOW_FROM }),
      'extraction_window_invalid');
    // Janela degenerada (from == to) não é "vazia", é pedido sem sentido.
    await rejects(call('requestExtraction', { ...base, windowFrom: WINDOW_FROM, windowTo: WINDOW_FROM }),
      'extraction_window_invalid');
    // 200 dias > teto de 90 (EXPORT_MAX_WINDOW_DAYS).
    const e = await rejects(call('requestExtraction', {
      ...base, windowFrom: '2026-01-01T00:00:00Z', windowTo: '2026-07-20T00:00:00Z',
    }), 'extraction_window_invalid');
    assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 400);

    // Filtro apontando para linha inexistente produziria evidência vazia que
    // parece prova de que "não houve nada".
    await rejects(call('requestExtraction', {
      source: cds.utils.uuid(), windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
    }), 'entity_not_found_by_id');

    assert.strictEqual((await db.run(SELECT.from(EXTRACTIONS))).length, 0, 'pedido inválido criou histórico');
    assert.strictEqual((await db.run(`SELECT ID FROM ${queue.TABLE}`)).length, 0, 'pedido inválido enfileirou job');
  });

  // ══ TC-CTX-15 — registry-first e reconciliação ════════════════════════════

  await check('TC-CTX-15 (a): INSERT do registro falhando → job aborta com ZERO upload e bucket VAZIO', async () => {
    await clear();
    const sourceId = await seedSource('fonte-registry-first');
    await seedEvent(sourceId, 1);
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    /**
     * Fachada de banco que recusa APENAS o INSERT no `ObjectRegistry` — o
     * modo de falha do PASSO (1) da ordem imutável. Tudo o mais (o DELETE de
     * retomada, o UPDATE para RUNNING, as leituras) passa direto: a prova é
     * que NENHUM byte é oferecido ao bucket quando o catálogo recusa.
     */
    const alvo = (q) => {
      const into = q?.INSERT?.into;
      const nome = typeof into === 'string' ? into : (into?.ref?.[0] ?? into?.name);
      return String(nome || '') === REGISTRY;
    };
    const dbSemRegistro = {
      run: (q, ...rest) => {
        if (q && q.INSERT && alvo(q)) return Promise.reject(new Error('INSERT no ObjectRegistry recusado (falha simulada)'));
        return db.run(q, ...rest);
      },
    };

    await assert.rejects(runExport({ ctxDb: dbSemRegistro }), /ObjectRegistry recusado/);

    assert.strictEqual(puts.length, 0,
      `o executor ofereceu ${puts.length} upload(s) com o registro recusado — ordem registry-first invertida (M-E2)`);
    assert.deepStrictEqual(bucket.keys(), [], 'bytes no bucket sem registro que os explique');
    assert.strictEqual((await db.run(SELECT.from(REGISTRY))).length, 0, 'registro fantasma sobrou');

    // Com tentativa restante o histórico continua RUNNING: o pedido ainda está
    // de pé, e anunciar FAILED mandaria o auditor refazê-lo à toa.
    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'RUNNING');
    assert.match(r.error || '', /ObjectRegistry recusado/, 'a causa da falha não ficou no histórico');
  });

  await check('TC-CTX-15 (b): PENDING de job MORTO → sweep apaga os bytes e marca EXPIRED', async () => {
    await clear();
    const sourceId = await seedSource('fonte-sweep-morto');
    const extractionId = cds.utils.uuid();
    const velho = new Date(Date.now() - 3 * 3600_000).toISOString();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'FAILED', createdAt: velho, modifiedAt: velho,
    }));
    const key = exporter.corpusKey(PREFIX, extractionId);
    bucket.objects.set(key, { body: Buffer.from('bytes-de-um-job-morto'), contentType: 'application/gzip' });
    const registryId = cds.utils.uuid();
    await db.run(INSERT.into(REGISTRY).entries({
      ID: registryId, extraction_ID: extractionId, artifactType: 'CORPUS_NDJSON', part: 1,
      objectKey: key, status: 'PENDING',
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      createdAt: velho, modifiedAt: velho,
    }));

    // Sem job EXPORT na fila: ninguém está escrevendo este objeto.
    const r = await janitor.sweep(db, { tenant: TENANT, logger: silent });
    assert.strictEqual(r.expired, 1, `esperava 1 reconciliação, veio ${r.expired}`);
    assert.ok(!bucket.objects.has(key), 'o vestígio de job morto continua no bucket');
    const depois = await db.run(SELECT.one.from(REGISTRY).columns('status').where({ ID: registryId }));
    assert.strictEqual(depois.status, 'EXPIRED', `registro reconciliado ficou ${depois.status}`);
  });

  await check('TC-CTX-15 (c): PENDING de job VIVO → sweep PRESERVA os bytes e o status', async () => {
    await clear();
    const sourceId = await seedSource('fonte-sweep-vivo');
    const extractionId = cds.utils.uuid();
    const velho = new Date(Date.now() - 3 * 3600_000).toISOString();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'RUNNING', createdAt: velho, modifiedAt: velho,
    }));
    const key = exporter.corpusKey(PREFIX, extractionId);
    bucket.objects.set(key, { body: Buffer.from('bytes-em-plena-escrita'), contentType: 'application/gzip' });
    const registryId = cds.utils.uuid();
    await db.run(INSERT.into(REGISTRY).entries({
      ID: registryId, extraction_ID: extractionId, artifactType: 'CORPUS_NDJSON', part: 1,
      objectKey: key, status: 'PENDING',
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      createdAt: velho, modifiedAt: velho,
    }));

    // Job RUNNING com lease NO FUTURO — o mesmo predicado de posse da fila. É
    // esta linha que a mutação M-E3 ignora, apagando artefato em escrita.
    await queue.enqueue(db, { kind: 'EXPORT', source: sourceId, payload: { extraction: extractionId } });
    const job = await queue.claim(db, { owner: OWNER, leaseSeconds: 600, kinds: ['EXPORT'], logger: silent });
    assert.ok(job, 'fixture: o job EXPORT não foi reivindicado');

    const r = await janitor.sweep(db, { tenant: TENANT, logger: silent });
    assert.deepStrictEqual(r, { expired: 0, orphans: 0 }, 'o sweep tocou o vestígio de um job VIVO (M-E3)');
    assert.ok(bucket.objects.has(key), 'o janitor apagou o objeto de um job em execução');
    const depois = await db.run(SELECT.one.from(REGISTRY).columns('status').where({ ID: registryId }));
    assert.strictEqual(depois.status, 'PENDING', `registro de job vivo virou ${depois.status}`);
    assert.strictEqual(bucket.calls.del.length, 0, `o janitor emitiu ${bucket.calls.del.length} delete(s) indevido(s)`);

    // A lease vencida NÃO é vida: o zumbi devolve o vestígio ao sweep.
    await db.run(`UPDATE ${queue.TABLE} SET leaseUntil = ? WHERE ID = ?`,
      [new Date(Date.now() - 60_000).toISOString(), job.ID]);
    const r2 = await janitor.sweep(db, { tenant: TENANT, logger: silent });
    assert.strictEqual(r2.expired, 1, 'lease vencida continuou protegendo o vestígio');
    assert.ok(!bucket.objects.has(key), 'o vestígio de job zumbi continua no bucket');
  });

  // ══ TC-E1 — particionamento e teto absoluto ═══════════════════════════════

  await check('TC-E1: acima de XLSX_MAX_ROWS_PER_FILE → N partes registradas, todas legíveis', async () => {
    await clear();
    const sourceId = await seedSource('fonte-particao');
    const matrixId = await seedMatrix('Matriz de Partição');
    const ruleId = await seedRule('Regra de partição');
    for (let i = 1; i <= 7; i++) {
      const ev = await seedEvent(sourceId, i);
      await seedFinding(ev.ID, ruleId, matrixId);          // 1 achado por evento → 7 linhas
    }
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    // 7 linhas com rotação a cada 3 → partes de 3, 3 e 1.
    await comEnv({ XLSX_MAX_ROWS_PER_FILE: 3 }, () => runExport());

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED', `execução terminou ${r.status} (${r.error})`);
    assert.strictEqual(r.xlsxParts, 3, `esperava 3 partes declaradas, veio ${r.xlsxParts}`);
    assert.strictEqual(r.xlsxOmittedReason, null, 'planilha particionada não pode ser omitida');

    const partes = (await readRegistry(x.ID)).filter((o) => o.artifactType === 'EVIDENCE_XLSX');
    assert.deepStrictEqual(partes.map((o) => o.part), [1, 2, 3], 'partes fora de sequência no registry');
    assert.deepStrictEqual(new Set(partes.map((o) => o.status)), new Set(['STORED']));
    assert.strictEqual(new Set(partes.map((o) => o.objectKey)).size, 3, 'partes compartilhando a MESMA chave');

    const contagens = [];
    for (const p of partes) {
      const { header, data } = await readXlsx(bucket.body(p.objectKey));
      assert.deepStrictEqual(header, excel.XLSX_HEADERS, `parte ${p.part} sem o header completo`);
      contagens.push(data.length);
    }
    assert.deepStrictEqual(contagens, [3, 3, 1], `distribuição de linhas errada: ${contagens.join('+')}`);
    assert.strictEqual(contagens.reduce((a, b) => a + b, 0), r.findingCount, 'linhas ≠ findingCount declarado');

    // Cada parte é um arquivo por si — o download é por (tipo, parte).
    const url = await call('getDownloadUrl', { extraction: x.ID, artifactType: 'EVIDENCE_XLSX', part: 3 });
    assert.ok(url.url.includes(partes[2].objectKey), 'getDownloadUrl assinou a parte errada');
  });

  await check('TC-E1: acima de XLSX_MAX_ROWS_ABS → XLSX omitido com motivo e NDJSON íntegro', async () => {
    await clear();
    const sourceId = await seedSource('fonte-teto-absoluto');
    const matrixId = await seedMatrix('Matriz do Teto');
    const ruleId = await seedRule('Regra do teto');
    for (let i = 1; i <= 6; i++) {
      const ev = await seedEvent(sourceId, i);
      await seedFinding(ev.ID, ruleId, matrixId);
    }
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    await comEnv({ XLSX_MAX_ROWS_ABS: 2 }, () => runExport());

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED', `execução terminou ${r.status} (${r.error})`);
    assert.strictEqual(r.xlsxParts, 0, 'planilha omitida não pode declarar partes');
    assert.match(r.xlsxOmittedReason || '', /teto/, 'omissão sem motivo tipado — o auditor não saberia explicar o vazio');
    // O corpus NUNCA é omitido (ADR-0009 decisão 5): é o insumo do Analyze.
    assert.strictEqual(r.eventCount, 6, 'o corpus parou junto com a planilha');

    const objetos = await readRegistry(x.ID);
    const corpus = objetos.find((o) => o.artifactType === 'CORPUS_NDJSON');
    assert.strictEqual(corpus.status, 'STORED', `corpus ficou ${corpus.status} com a planilha omitida`);
    assert.strictEqual(corpusLines(bucket.body(corpus.objectKey)).length, 6, 'corpus incompleto');

    const evidencia = objetos.filter((o) => o.artifactType === 'EVIDENCE_XLSX');
    assert.ok(!evidencia.some((o) => o.status === 'STORED'), 'planilha omitida ficou anunciada como STORED');
    // A parte em voo morreu antes de virar objeto: nada de meia-planilha no
    // bucket, e o registro PENDING é o que o janitor varre.
    assert.deepStrictEqual(bucket.keys(), [corpus.objectKey], `bucket com resíduo: ${bucket.keys().join(', ')}`);

    await rejects(call('getDownloadUrl', { extraction: x.ID, artifactType: 'EVIDENCE_XLSX' }), 'artifact_not_available');
  });

  // ══ TC-E2 — filtro por matriz (P4) ════════════════════════════════════════

  await check('TC-E2: filtro por matriz → só evento com achado DAQUELA matriz; coluna da matriz preenchida', async () => {
    await clear();
    const sourceId = await seedSource('fonte-matriz');
    const matrizA = await seedMatrix('Acessos privilegiados');
    const matrizB = await seedMatrix('Configuração');
    const ruleA = await seedRule('Regra A');
    const ruleB = await seedRule('Regra B');

    const e1 = await seedEvent(sourceId, 1);   // achado da matriz A → entra
    const e2 = await seedEvent(sourceId, 2);   // achado da matriz B → fica fora
    const e3 = await seedEvent(sourceId, 3);   // sem achado         → fica fora
    const e4 = await seedEvent(sourceId, 4);   // achados das DUAS   → entra, só a linha de A
    await seedFinding(e1.ID, ruleA, matrizA, 'CRITICAL');
    await seedFinding(e2.ID, ruleB, matrizB, 'HIGH');
    await seedFinding(e4.ID, ruleA, matrizA, 'MEDIUM');
    await seedFinding(e4.ID, ruleB, matrizB, 'LOW');

    const x = await call('requestExtraction', {
      source: sourceId, matrix: matrizA, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
    });
    await runExport();

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED', `execução terminou ${r.status} (${r.error})`);
    // Com filtro de detecção, evento sem achado QUALIFICADO fica fora dos DOIS
    // artefatos — inclusive do corpus.
    assert.deepStrictEqual({ e: r.eventCount, f: r.findingCount }, { e: 2, f: 2 });

    const objetos = await readRegistry(x.ID);
    const linhas = corpusLines(bucket.body(objetos.find((o) => o.artifactType === 'CORPUS_NDJSON').objectKey));
    assert.deepStrictEqual(linhas.map((l) => l.eventId), [e1.ID, e4.ID],
      'o corpus levou evento que a matriz filtrada não detectou');
    void e3;

    const { data } = await readXlsx(bucket.body(objetos.find((o) => o.artifactType === 'EVIDENCE_XLSX').objectKey));
    assert.strictEqual(data.length, 2, `esperava 2 linhas de evidência, há ${data.length}`);
    assert.deepStrictEqual(data.map((r2) => r2[5]), ['Acessos privilegiados', 'Acessos privilegiados'],
      'a coluna da MATRIZ não saiu preenchida com o rótulo legível (P4)');
    assert.deepStrictEqual(data.map((r2) => r2[4]), ['Regra A', 'Regra A'], 'coluna da regra sem rótulo legível');
    assert.ok(!data.some((r2) => r2[5] === 'Configuração'), 'achado de OUTRA matriz entrou na evidência');
  });

  // ══ TC-E4 — streaming (o dataset nunca é materializado de uma vez) ════════

  await check('TC-E4: EXPORT_PAGE_SIZE pequeno → reader chamado N vezes, nunca o dataset inteiro', async () => {
    await clear();
    const sourceId = await seedSource('fonte-streaming');
    const matrixId = await seedMatrix('Matriz de Streaming');
    const ruleId = await seedRule('Regra de streaming');
    for (let i = 1; i <= 7; i++) {
      const ev = await seedEvent(sourceId, i);
      await seedFinding(ev.ID, ruleId, matrixId);
    }
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    // Espião sobre o reader de PRODUÇÃO (envelopa, não substitui): o que se
    // afirma é a MECÂNICA de paginação, não um duplo do SQL.
    const chamadas = [];
    const readEventsEspiao = async (d, c, args) => {
      const page = await exporter.readEvents(d, c, args);
      chamadas.push({ offset: args.offset, limit: args.limit, devolvidos: page.length });
      return page;
    };

    await comEnv({ EXPORT_PAGE_SIZE: 3 }, () => runExport({ deps: { readEvents: readEventsEspiao } }));

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED', `execução terminou ${r.status} (${r.error})`);
    assert.strictEqual(r.eventCount, 7, 'o export perdeu evento na paginação');

    // 7 eventos / página de 3 → 3 leituras (3, 3, 1). A última página curta
    // encerra o laço: nenhuma leitura extra para descobrir o fim.
    assert.strictEqual(chamadas.length, 3, `esperava 3 páginas, houve ${chamadas.length}`);
    assert.deepStrictEqual(chamadas.map((c) => c.offset), [0, 3, 6], 'offsets fora da sequência de paginação');
    assert.ok(chamadas.every((c) => c.limit === 3), 'o executor pediu página maior que EXPORT_PAGE_SIZE');
    // A asserção que importa: NENHUMA leitura trouxe o dataset inteiro.
    assert.ok(chamadas.every((c) => c.devolvidos <= 3),
      `uma leitura materializou ${Math.max(...chamadas.map((c) => c.devolvidos))} eventos de uma vez`);
    assert.strictEqual(chamadas.reduce((a, c) => a + c.devolvidos, 0), 7, 'a soma das páginas ≠ dataset');

    // Sem o knob, a página volta ao default (2000) e um dataset destes cabe em
    // UMA leitura — o comportamento não é acidente da fixture.
    const x2 = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    chamadas.length = 0;
    await runExport({ deps: { readEvents: readEventsEspiao } });
    assert.strictEqual(chamadas.length, 1, `com página default esperava 1 leitura, houve ${chamadas.length}`);
    assert.strictEqual((await readExtraction(x2.ID)).eventCount, 7);
  });

  // ══ Reparos da revisão adversarial (2026-08-09) ═══════════════════════════
  // Cada caso abaixo nasceu de um defeito MEDIDO que a bateria acima não via.
  // Todos são discriminantes: desfazer o reparo correspondente derruba o caso.

  await check('TC-CTX-14b (retomada): re-execução RECICLA a linha, não duplica (tipo,parte) e PRESERVA a trilha', async () => {
    await clear();
    const sourceId = await seedSource('fonte-retomada');
    const matrixId = await seedMatrix('Matriz de Retomada');
    const ruleId = await seedRule('Regra de retomada');
    const eventos = [];
    for (let i = 1; i <= 7; i++) {
      const ev = await seedEvent(sourceId, i);
      await seedFinding(ev.ID, ruleId, matrixId);
      eventos.push(ev);
    }
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    await comEnv({ XLSX_MAX_ROWS_PER_FILE: 3 }, () => runExport());   // corpus + partes 1, 2 e 3

    const antes = await readRegistry(x.ID);
    assert.strictEqual(antes.length, 4, `fixture: esperava corpus + 3 partes, há ${antes.length}`);
    const idDe = new Map(antes.map((o) => [`${o.artifactType}#${o.part}`, o.ID]));

    // Trilha sobre a parte 3 — é ela que a re-execução mais curta devolve a
    // PENDING, e é por baixo dela que o DELETE de retomada apagava a emissão
    // (composição `accesses` → deep delete do @cap-js/db-service).
    await call('getDownloadUrl', { extraction: x.ID, artifactType: 'EVIDENCE_XLSX', part: 1 });
    await call('getDownloadUrl', { extraction: x.ID, artifactType: 'EVIDENCE_XLSX', part: 3 });
    const trilha = (await db.run(SELECT.from(ACCESS))).length;
    assert.strictEqual(trilha, 2, 'fixture: esperava 2 emissões registradas');

    // Dataset ENCOLHE entre as tentativas e a extração volta a RUNNING — o job
    // que morreu e foi re-enfileirado é exatamente este estado.
    const sumidos = eventos.slice(2).map((e) => e.ID);
    await db.run(DELETE.from(FINDINGS).where({ event_ID: { in: sumidos } }));
    await db.run(DELETE.from(EVENTS).where({ ID: { in: sumidos } }));
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x.ID }));
    await queue.enqueue(db, { kind: 'EXPORT', source: sourceId, payload: { extraction: x.ID } });
    await comEnv({ XLSX_MAX_ROWS_PER_FILE: 3 }, () => runExport());

    const depois = await readRegistry(x.ID);
    assert.strictEqual(depois.length, 4, `a re-execução criou linha nova (há ${depois.length} registros)`);
    const tripla = depois.map((o) => `${o.artifactType}#${o.part}`);
    assert.strictEqual(new Set(tripla).size, tripla.length,
      'duas linhas para a MESMA (tipo, parte) — o getDownloadUrl viraria sorteio entre elas');
    for (const o of depois) {
      assert.strictEqual(o.ID, idDe.get(`${o.artifactType}#${o.part}`),
        `linha ${o.artifactType}#${o.part} foi RECRIADA em vez de reciclada — a trilha dela ficou órfã`);
    }
    const status = new Map(depois.filter((o) => o.artifactType === 'EVIDENCE_XLSX').map((o) => [o.part, o.status]));
    assert.strictEqual(status.get(1), 'STORED', 'a parte reescrita não voltou a STORED');
    assert.deepStrictEqual([status.get(2), status.get(3)], ['PENDING', 'PENDING'],
      'sobras da tentativa mais longa não voltaram a PENDING para o sweep');
    assert.strictEqual((await db.run(SELECT.from(ACCESS))).length, trilha,
      'a re-execução apagou trilha de emissão — ObjectAccessLog é append-only (ADR-0008)');

    // 3ª execução: agora a trilha está sobre uma linha PENDING — o caso EXATO
    // do DELETE de retomada, que levava linha e emissão juntas em cascata.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x.ID }));
    await queue.enqueue(db, { kind: 'EXPORT', source: sourceId, payload: { extraction: x.ID } });
    await comEnv({ XLSX_MAX_ROWS_PER_FILE: 3 }, () => runExport());
    assert.strictEqual((await db.run(SELECT.from(ACCESS))).length, trilha,
      'trilha sobre registro PENDING apagada em cascata pela retomada');
    assert.strictEqual((await readRegistry(x.ID)).length, 4, 'a 3ª execução duplicou registro');
  });

  await check('TC-CTX-14c (janela semiaberta): evento em windowFrom ENTRA, evento em windowTo fica de FORA', async () => {
    await clear();
    const sourceId = await seedSource('fonte-fronteira');
    // As fixturas de cima semeiam sempre no MEIO da janela — a fronteira, que é
    // o que impede duas extrações vizinhas de contarem o mesmo evento duas
    // vezes, só é exercitada aqui.
    const dentro = await seedEvent(sourceId, 1, { occurredAt: WINDOW_FROM });
    const meio = await seedEvent(sourceId, 2);
    const fora = await seedEvent(sourceId, 3, { occurredAt: WINDOW_TO });

    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    await runExport();

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.eventCount, 2, `[from, to) deveria contar 2 eventos, contou ${r.eventCount}`);
    const objetos = await readRegistry(x.ID);
    const ids = corpusLines(bucket.body(objetos.find((o) => o.artifactType === 'CORPUS_NDJSON').objectKey))
      .map((l) => l.eventId);
    assert.deepStrictEqual(ids, [dentro.ID, meio.ID], 'o evento exatamente em windowFrom ficou fora da janela');
    assert.ok(!ids.includes(fora.ID),
      'evento exatamente em windowTo entrou — a extração vizinha o contaria de novo (janela deixou de ser semiaberta)');
  });

  await check('getDownloadUrl: extração NÃO COMPLETED → 404 e sem trilha (planilha truncada não é evidência)', async () => {
    await clear();
    const sourceId = await seedSource('fonte-truncada');
    const extractionId = cds.utils.uuid();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'FAILED', error: 'rede caiu no meio do export', createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    // Estado real de uma falha no meio: a rotação fechou a parte 1 (STORED, com
    // sha256 e 30 dias de retenção) e o job morreu antes das demais.
    const key = exporter.evidenceKey(PREFIX, extractionId, 1);
    const body = Buffer.from('parte-1-de-uma-planilha-truncada');
    bucket.objects.set(key, { body, contentType: exporter.XLSX_CONTENT_TYPE });
    await db.run(INSERT.into(REGISTRY).entries({
      ID: cds.utils.uuid(), extraction_ID: extractionId, artifactType: 'EVIDENCE_XLSX', part: 1,
      objectKey: key, status: 'STORED', sizeBytes: body.length, sha256: sha256(body),
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));

    const e = await rejects(call('getDownloadUrl', { extraction: extractionId, artifactType: 'EVIDENCE_XLSX' }),
      'artifact_not_available');
    assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 404);
    assert.match(String(e.message || e.reason?.message || ''), /FAILED/,
      'a recusa precisa dizer o STATUS da extração — é ele que explica o vazio');
    assert.strictEqual((await db.run(SELECT.from(ACCESS))).length, 0, 'emissão negada gravou trilha');
    assert.strictEqual(bucket.calls.presign.length, 0, 'a URL da evidência truncada chegou a ser assinada');

    // `RUNNING` (parte fechada pela rotação com o job ainda em curso) responde
    // igual: a evidência só é evidência quando a execução FECHA.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: extractionId }));
    await rejects(call('getDownloadUrl', { extraction: extractionId, artifactType: 'EVIDENCE_XLSX' }),
      'artifact_not_available');
  });

  await check('getDownloadUrl: EXPIRED com expiresAt no FUTURO → 404 (reconciliação não é retenção vencida)', async () => {
    await clear();
    const sourceId = await seedSource('fonte-reconciliado');
    const extractionId = cds.utils.uuid();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'COMPLETED', xlsxParts: 0, xlsxOmittedReason: 'dataset acima do teto',
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    // Estado que a varredura (b) do janitor produz: PENDING de job morto vira
    // EXPIRED com o `expiresAt` ORIGINAL, 30 dias à frente. O artefato nunca
    // existiu — responder 410 afirmaria "existiu e morreu pela retenção".
    const futuro = new Date(Date.now() + 30 * 86400000).toISOString();
    await db.run(INSERT.into(REGISTRY).entries({
      ID: cds.utils.uuid(), extraction_ID: extractionId, artifactType: 'EVIDENCE_XLSX', part: 1,
      objectKey: exporter.evidenceKey(PREFIX, extractionId, 1), status: 'EXPIRED',
      expiresAt: futuro, createdAt: nowIso(), modifiedAt: nowIso(),
    }));

    const e = await rejects(call('getDownloadUrl', { extraction: extractionId, artifactType: 'EVIDENCE_XLSX' }),
      'artifact_not_available');
    assert.strictEqual(e.status ?? e.error?.status ?? e.reason?.status, 404,
      'artefato que nunca existiu não pode responder 410 com vencimento no futuro');
  });

  await check('getDownloadUrl (posse): chave de OUTRO tenant no registro → recusa ANTES de assinar (ADR-0008)', async () => {
    await clear();
    const sourceId = await seedSource('fonte-posse-service');
    const extractionId = cds.utils.uuid();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'COMPLETED', xlsxParts: 1, createdAt: nowIso(), modifiedAt: nowIso(),
    }));
    const key = exporter.evidenceKey(PREFIX, extractionId, 1);
    const body = Buffer.from('evidencia-do-tenant-dono');
    bucket.objects.set(key, { body, contentType: exporter.XLSX_CONTENT_TYPE });
    await db.run(INSERT.into(REGISTRY).entries({
      ID: cds.utils.uuid(), extraction_ID: extractionId, artifactType: 'EVIDENCE_XLSX', part: 1,
      objectKey: key, status: 'STORED', sizeBytes: body.length, sha256: sha256(body),
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      createdAt: nowIso(), modifiedAt: nowIso(),
    }));

    // A tx carrega o tenant do contexto (é o que o mtx entrega em produção): a
    // chave prefixada por t_<hash> de OUTRO tenant tem formato PERFEITO e passa
    // pela guarda do ponto único — quem sabe de quem ela é, é só este call site.
    const comTenant = (tenant) => srv.tx({ tenant, user: new cds.User.Privileged() },
      (tx) => tx.send('getDownloadUrl', { extraction: extractionId, artifactType: 'EVIDENCE_XLSX' }));

    const ok = await comTenant(TENANT);
    assert.ok(ok.url.includes(key), 'o dono da chave não conseguiu assinar a própria evidência');
    const trilha = (await db.run(SELECT.from(ACCESS))).length;
    assert.strictEqual(trilha, 1, 'a emissão legítima não gerou trilha');

    const presignsAntes = bucket.calls.presign.length;
    await rejects(comTenant('11111111-2222-3333-4444-555555555555'), 'artifact_not_available');
    assert.strictEqual(bucket.calls.presign.length, presignsAntes,
      'a URL foi assinada para um tenant que não é dono da chave');
    assert.strictEqual((await db.run(SELECT.from(ACCESS))).length, trilha, 'emissão recusada gravou trilha');
  });

  await check('TC-CTX-15 (d): extração presa sem job vivo → janitor marca FAILED e a fonte volta a exportar', async () => {
    await clear();
    const sourceId = await seedSource('fonte-presa');
    const pedido = { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO };
    const x = await call('requestExtraction', pedido);

    // Job reivindicado e o processo morre: o reaper termina a LINHA DA FILA, mas
    // o `catch` do executor — único lugar que grava FAILED — nunca roda.
    const job = await queue.claim(db, { owner: OWNER, leaseSeconds: 120, kinds: ['EXPORT'], logger: silent });
    assert.ok(job, 'fixture: job EXPORT não reivindicado');
    await db.run(`UPDATE ${queue.TABLE} SET status = 'FAILED', leaseUntil = NULL WHERE ID = ?`, [job.ID]);
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x.ID }));

    // Dentro do grace nada acontece: o pedido pode ter acabado de nascer.
    await janitor.sweep(db, { tenant: TENANT, logger: silent });
    assert.strictEqual((await readExtraction(x.ID)).status, 'RUNNING',
      'o janitor terminou uma extração ainda dentro do grace');
    await rejects(call('requestExtraction', pedido), 'extraction_active_conflict');

    // Passado o grace, a reconciliação fecha o histórico e libera o 409.
    await janitor.sweep(db, { tenant: TENANT, logger: silent, now: Date.now() + 2 * 3600_000 });
    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'FAILED', `extração presa continuou ${r.status} — a fonte nunca mais exportaria`);
    assert.match(r.error || '', /janitor|reaper|crash/i, 'FAILED sem explicar de onde veio');
    const x2 = await call('requestExtraction', pedido);
    assert.ok(x2.ID && x2.ID !== x.ID, 'o 409 sobreviveu à reconciliação');

    // Extração com job VIVO nunca é reconciliada, por mais velha que pareça.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x2.ID }));
    await janitor.sweep(db, { tenant: TENANT, logger: silent, now: Date.now() + 48 * 3600_000 });
    assert.strictEqual((await readExtraction(x2.ID)).status, 'RUNNING',
      'o janitor derrubou a extração de um job VIVO (o pedido novo entrou QUEUED na fila)');
  });

  await check('TC-CTX-15 (e): chave BEM-FORMADA de OUTRO tenant → o janitor não apaga (posse, ADR-0008)', async () => {
    await clear();
    const sourceId = await seedSource('fonte-posse');
    const extractionId = cds.utils.uuid();
    const velho = new Date(Date.now() - 3 * 3600_000).toISOString();
    await db.run(INSERT.into(EXTRACTIONS).entries({
      ID: extractionId, source_ID: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO,
      status: 'FAILED', createdAt: velho, modifiedAt: velho,
    }));
    // Prefixo PERFEITO — só que de outro tenant. `assertPrefixedKey` valida
    // formato, não titularidade: sem a guarda de posse esta linha vira delete.
    const alheia = exporter.corpusKey(storage.tenantPrefix('outro-tenant-99999999'), extractionId);
    const registryId = cds.utils.uuid();
    const gravaLinha = (status) => db.run(INSERT.into(REGISTRY).entries({
      ID: registryId, extraction_ID: extractionId, artifactType: 'CORPUS_NDJSON', part: 1,
      objectKey: alheia, status,
      expiresAt: new Date(Date.now() - 86400000).toISOString(),   // vencida: alvo da varredura (a)
      createdAt: velho, modifiedAt: velho,
    }));
    bucket.objects.set(alheia, { body: Buffer.from('bytes de outro tenant'), contentType: 'application/gzip' });

    for (const status of ['STORED', 'PENDING']) {
      await db.run(DELETE.from(REGISTRY).where({ ID: registryId }));
      await gravaLinha(status);
      const r = await janitor.sweep(db, { tenant: TENANT, logger: silent });
      assert.strictEqual(r.expired, 0, `varredura de ${status} tratou chave alheia como sua`);
      assert.strictEqual(bucket.calls.del.length, 0, `o janitor emitiu delete sobre chave de outro tenant (${status})`);
      assert.ok(bucket.objects.has(alheia), `bytes de outro tenant apagados (${status})`);
      const linha = await db.run(SELECT.one.from(REGISTRY).columns('status').where({ ID: registryId }));
      assert.strictEqual(linha.status, status, `registro alheio marcado ${linha.status} sem os bytes terem sido apagados`);
    }
  });

  await check('TC-E5 (abort): ctx.signal abortado → o executor PARA de escrever e não fecha COMPLETED', async () => {
    await clear();
    const sourceId = await seedSource('fonte-abort');
    for (let i = 1; i <= 6; i++) await seedEvent(sourceId, i);
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    // O `loop.js` só ABORTA o controller quando o teto de runtime estoura ou a
    // lease se perde — a promessa do executor continua viva. Sem ler o sinal,
    // este run seguiria escrevendo no bucket em paralelo com a tentativa nova.
    const controller = new AbortController();
    const abortaNaPrimeiraPagina = async (d, c, args) => {
      const page = await exporter.readEvents(d, c, args);
      controller.abort();
      return page;
    };

    await assert.rejects(
      comEnv({ EXPORT_PAGE_SIZE: 2 }, () => runExport({
        deps: { readEvents: abortaNaPrimeiraPagina },
        ctx: { signal: controller.signal },
      })),
      /abortado pelo worker/
    );

    const r = await readExtraction(x.ID);
    assert.notStrictEqual(r.status, 'COMPLETED', 'run abandonado pelo worker fechou a extração assim mesmo');
    assert.strictEqual(await counter('jobRuns', 'EXPORT'), 0, 'run abandonado cobrou uma execução');
    assert.strictEqual(await counter('storageBytes'), 0, 'run abandonado declarou bytes');
    const objetos = await readRegistry(x.ID);
    assert.ok(objetos.length > 0 && objetos.every((o) => o.status === 'PENDING'),
      'run abortado deixou registro STORED — artefato truncado anunciado como completo');
  });

  await check('TC-E5 (fecho idempotente): run abandonado que chega ATRASADO não re-fecha nem re-cobra', async () => {
    await clear();
    const sourceId = await seedSource('fonte-fecho');
    for (let i = 1; i <= 4; i++) await seedEvent(sourceId, i);
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    const autoritativo = await runExport();
    assert.strictEqual(await counter('jobRuns', 'EXPORT'), 1, 'fixture: o run autoritativo deveria ter contado 1');
    const bytes = await counter('storageBytes');
    assert.ok(autoritativo.usage && autoritativo.usage.storageBytes === bytes, 'fixture: o autoritativo declarou os bytes que o flush gravou');

    // O run que o worker abandonou foi solto ANTES do fecho do autoritativo e só
    // chega ao fim agora: encontra a extração já COMPLETED. `status != COMPLETED`
    // no predicado do fecho é o que impede a segunda cobrança (P8) e a
    // sobrescrita das contagens entregues.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING', eventCount: 0 }).where({ ID: x.ID }));
    await queue.enqueue(db, { kind: 'EXPORT', source: sourceId, payload: { extraction: x.ID } });
    const fechaPorFora = async (d, c, args) => {
      const page = await exporter.readEvents(d, c, args);
      await db.run(UPDATE(EXTRACTIONS).set({ status: 'COMPLETED', eventCount: 99 }).where({ ID: x.ID }));
      return page;
    };
    const tardio = await runExport({ deps: { readEvents: fechaPorFora } });

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED');
    assert.strictEqual(Number(r.eventCount), 99, 'o run atrasado sobrescreveu o fecho do run autoritativo');
    // ADR-0040 r.2: o run que encontra a extração já COMPLETED não DECLARA nada
    // — sem `usage`, a fronteira não tem bytes para cobrar de novo. (A run em si
    // é apurada pela fronteira só se o fecho da FILA vencer o fencing; no
    // worker real o run abandonado perdeu a posse e sai `lost` — TC-MET-2.)
    assert.strictEqual(tardio.usage, undefined, 'o run atrasado declarou consumo de um pedido já fechado');
    assert.strictEqual(await counter('storageBytes'), bytes, 'o run atrasado somou os bytes de novo');
  });

  await check('TC-AJ-EXT-1: o catch do run abandonado NÃO sobrescreve o COMPLETED do autoritativo (A37)', async () => {
    // Irmão do TC-E5 (fecho idempotente), pelo outro lado: lá o run atrasado
    // chega ao FECHO e é barrado por `status != COMPLETED`; aqui ele chega ao
    // CATCH, que gravava `where { ID }` sem estado — e desfazia, com FAILED ou
    // RUNNING, uma extração já entregue ao auditor.
    await clear();
    const sourceId = await seedSource('fonte-catch');
    for (let i = 1; i <= 4; i++) await seedEvent(sourceId, i);
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });
    await runExport();
    assert.strictEqual((await readExtraction(x.ID)).status, 'COMPLETED', 'fixture: o run autoritativo deveria ter fechado');
    const contagemEntregue = Number((await readExtraction(x.ID)).eventCount);

    // O run abandonado: a extração é fechada por fora (o autoritativo) e, logo
    // depois, ESTE run morre. `maxAttempts` esgotado ⇒ o catch grava FAILED.
    await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING' }).where({ ID: x.ID }));
    await queue.enqueue(db, { kind: 'EXPORT', source: sourceId, payload: { extraction: x.ID }, maxAttempts: 1 });
    const fechaPorForaELanca = async () => {
      await db.run(UPDATE(EXTRACTIONS).set({ status: 'COMPLETED' }).where({ ID: x.ID }));
      throw new Error('run abandonado morreu depois do fecho autoritativo');
    };
    await assert.rejects(
      () => runExport({ deps: { readEvents: fechaPorForaELanca } }),
      /run abandonado morreu depois do fecho autoritativo/
    );

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED',
      `o catch do run abandonado sobrescreveu o fecho autoritativo: extração ficou ${r.status}`);
    assert.strictEqual(Number(r.eventCount), contagemEntregue, 'as contagens entregues foram sobrescritas pelo catch');
    assert.ok(!r.error, `o catch escreveu erro sobre uma extração entregue: ${r.error}`);
  });

  await check('TC-E6 (HANA): payload que chega como BUFFER é entendido igual à string', async () => {
    // O sqlite desta suíte devolve `Jobs.payload` (LargeString) como STRING; o
    // HANA devolve **Buffer**. Como Buffer é `typeof 'object'`, o atalho
    // "já é objeto" do parsePayload entregava o Buffer cru e TODO job EXPORT
    // morria com "payload sem `extraction`" — defeito que só apareceu no
    // primeiro runtime real (us10-001, 2026-08-09) porque nenhum caso local
    // reproduzia o tipo. Este caso injeta o Buffer à mão e fecha o buraco.
    await clear();
    const sourceId = await seedSource('dest-buffer-payload');
    await seedEvent(sourceId, 1);
    const x = await call('requestExtraction', { source: sourceId, windowFrom: WINDOW_FROM, windowTo: WINDOW_TO });

    const job = await queue.claim(db, { owner: OWNER, leaseSeconds: 120, kinds: ['EXPORT'], logger: silent });
    assert.ok(job, 'fixture: job EXPORT deveria estar na fila');
    // O shape EXATO que o driver do HANA entrega ao executor.
    job.payload = Buffer.from(String(job.payload), 'utf8');

    await exporter.executor(job, { db, tenant: TENANT, logger: silent }, execDeps());
    await queue.complete(db, { ID: job.ID, owner: OWNER, logger: silent });

    const r = await readExtraction(x.ID);
    assert.strictEqual(r.status, 'COMPLETED',
      `payload em Buffer não foi entendido — extração ficou ${r.status} (${r.error || 'sem erro'})`);
    assert.ok(Number(r.eventCount) >= 1, 'a extração fechou sem materializar evento nenhum');
  });

  await clear();
  storage._resetClient();
  say(`\nResultado: ${passed} passed, ${failures} failed`);
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
