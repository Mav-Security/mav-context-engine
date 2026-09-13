#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CFE-10/12 — as duas pendências que o ROTEIRO §4.5c registrou para o
// 2º LEITOR, contra o banco real da suíte (sqlite via cds.test).
//
// O que cada bloco protege, e por que só existe agora:
//
//   a) GUARDA R4 — TROCA DE TIPO SOB FONTE EM USO. Com UM leitor, trocar o
//      `MAV.connectorType` da destination caía em `connector_not_available` e
//      a guarda seria inerte. Com DOIS, a troca passaria a despachar o OUTRO
//      leitor usando o MESMO watermark: o cursor de uma API aplicado a outra,
//      pulando eventos sem avisar ninguém. TC-CFE-10 é o call site da guarda —
//      e exige que NADA seja lido antes da recusa.
//
//   b) O REGISTRY COM DUAS FONTES ATIVAS NO MESMO CICLO. Até aqui a
//      extensibilidade era provada com um tipo `FAKE` (TC-OCP-1). TC-CFE-12
//      prova o que o ROTEIRO §4.5c:215 deixou pendente "para a frente que
//      trouxer o 2º leitor": duas fontes REAIS de tipos diferentes, no mesmo
//      ciclo, cada uma lida pelo SEU leitor, com watermarks independentes.
//
//   c) O PIN NÃO ATRAPALHA O REGIME PUSH. Fonte push não tem destination e
//      nunca passa por aqui; o que se prova é que a coluna dela (gravada no
//      CREATE) continua intocada pelo caminho do pull.
//
// Mutações que a bateria discrimina (reverter após cada):
//   M-CFE-1  comentar a comparação `source.connectorType !== connectorType`
//            em `srv/connectors/scan.js` → TC-CFE-10 FALHA
//   M-CFE-1b remover a ESCRITA do pin (o UPDATE no fecho) → TC-CFE-10b FALHA
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const queue = require('../../srv/lib/job-queue.js');
const scan = require('../../srv/connectors/scan.js');
const { normalize } = require('../../srv/connectors/normalize.js');

let failures = 0;
async function check(name, fn) {
  try { await fn(); say(`  ok  ${name}`); }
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
  const { SELECT, INSERT, DELETE } = cds.ql;
  const SOURCES = 'mav.context.Sources';
  const EVENTS = 'mav.context.Events';

  async function clear() {
    await db.run(DELETE.from(EVENTS));
    await db.run(`DELETE FROM ${queue.TABLE}`);
    await db.run(DELETE.from(SOURCES));
  }

  async function seedSource(fields = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(SOURCES).entries({
      ID,
      destinationName: `dest-${ID.slice(0, 8)}`,
      scanEveryMinutes: 60,
      scanOverlapMinutes: 5,
      scanLookbackMinutes: 1440,
      apiBudgetTokens: 120,
      apiBudgetRefillAt: new Date(Date.now() + 3600_000).toISOString(),
      enabled: true,
      ...fields,
    }));
    return ID;
  }

  async function claimedScanJob(sourceId, owner = 'w-test') {
    await queue.enqueue(db, { kind: 'SCAN', source: sourceId, scheduledAt: Date.now() - 1000 });
    const job = await queue.claim(db, { owner, leaseSeconds: 60, logger: silent });
    assert.ok(job, 'claim não devolveu o job semeado');
    return job;
  }

  const readSource = (ID) => db.run(SELECT.one.from(SOURCES).where({ ID }));

  /** Audit event do CF no shape MEDIDO no DEV (2026-09-01). */
  function cfEvent(i) {
    return {
      guid: `cf-guid-${String(i).padStart(4, '0')}`,
      created_at: new Date(Date.UTC(2026, 8, 1, 12, 0, i)).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      updated_at: new Date(Date.UTC(2026, 8, 1, 12, 0, i)).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      type: 'audit.app.update',
      actor: { guid: 'actor-guid', type: 'user', name: `user-${i}@empresa.com` },
      target: { guid: 'app-guid', type: 'app', name: 'mav-ctx-srv' },
      data: { request: { state: 'STARTED' } },
      space: { guid: 'space-guid' },
      organization: { guid: 'org-guid' },
      links: {},
    };
  }

  /** Registro cru do AUDITLOG (shape medido da F4). */
  function auditlogRecord(i) {
    return {
      message_uuid: `al-uuid-${String(i).padStart(4, '0')}`,
      time: new Date(Date.UTC(2026, 8, 1, 12, 0, i)).toISOString(),
      user: `user-${i}`, category: 'audit.configuration',
      message: JSON.stringify({
        uuid: `al-${i}`, user: `user-${i}`, success: true,
        object: { type: 'users', id: { tableName: 'users', crudType: 'CREATE' } },
        attributes: [{ name: 'operation', old: '', new: 'CREATE' }],
        status: 'END', category: 'audit.configuration', tenant: 't', customDetails: {},
      }),
    };
  }

  /** Leitor stub que REGISTRA quem o chamou e com qual destination. */
  function stubReader(registro, rotulo, items) {
    return {
      readWindow: async ({ destination, budget, onPage, windowFrom, windowTo }) => {
        registro.push({ rotulo, destination: destination && destination.url, windowFrom, windowTo });
        budget.consume(1);
        if (onPage) await onPage({ items, pageIndex: 1 });
        return { records: onPage ? [] : items, pages: 1, total: items.length, truncated: false };
      },
    };
  }

  // ── TC-CFE-10 — a guarda R4 morde ────────────────────────────────────────
  await check('TC-CFE-10: destination trocou de tipo sob fonte em uso → connector_type_changed, e NADA é lido', async () => {
    await clear();
    // Fonte que já ingeriu por AUDITLOG: a coluna está pinada e o watermark andou.
    const sourceId = await seedSource({
      connectorType: 'AUDITLOG',
      scanWatermarkTo: new Date(Date.UTC(2026, 8, 1, 10, 0, 0)).toISOString(),
    });
    const job = await claimedScanJob(sourceId);
    const chamadas = [];

    let erro = null;
    try {
      await scan.executor(job, { db, logger: silent }, {
        // A destination agora declara OUTRO tipo.
        resolve: async () => ({ connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} }),
        readers: {
          AUDITLOG: stubReader(chamadas, 'AUDITLOG', [auditlogRecord(1)]),
          CF_EVENTS: stubReader(chamadas, 'CF_EVENTS', [cfEvent(1)]),
        },
        normalize,
        enqueue: (d, j) => queue.enqueue(d, j),
      });
    } catch (e) { erro = e; }

    assert.ok(erro, 'o executor aceitou a troca de tipo em silêncio');
    assert.strictEqual(erro.code, 'connector_type_changed',
      `esperava connector_type_changed, veio ${erro.code}: ${erro.message}`);
    // O que discrimina: nenhum leitor foi chamado. A recusa é ANTES da leitura.
    assert.strictEqual(chamadas.length, 0,
      `algum leitor foi chamado (${chamadas.map((c) => c.rotulo)}) — a guarda tem de recusar antes de qualquer página`);
    // E o estado da fonte não foi tocado: watermark e pin intactos.
    const fonte = await readSource(sourceId);
    assert.strictEqual(fonte.connectorType, 'AUDITLOG', 'a guarda reescreveu o vínculo da fonte');
    assert.strictEqual(
      new Date(fonte.scanWatermarkTo).toISOString(),
      new Date(Date.UTC(2026, 8, 1, 10, 0, 0)).toISOString(),
      'o watermark avançou numa varredura recusada'
    );
    assert.strictEqual((await db.run(SELECT.from(EVENTS).columns('ID'))).length, 0, 'entrou evento numa varredura recusada');
  });

  await check('TC-CFE-10b: 1ª varredura PINA o tipo resolvido; a 2ª com o mesmo tipo passa (idempotente)', async () => {
    await clear();
    const sourceId = await seedSource();   // coluna NULL — fonte pull nova
    assert.strictEqual((await readSource(sourceId)).connectorType ?? null, null, 'fixture: a coluna tinha de nascer NULL');

    const chamadas = [];
    const dependencias = {
      resolve: async () => ({ connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} }),
      readers: { CF_EVENTS: stubReader(chamadas, 'CF_EVENTS', [cfEvent(1)]) },
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    };

    await scan.executor(await claimedScanJob(sourceId), { db, logger: silent }, dependencias);
    assert.strictEqual((await readSource(sourceId)).connectorType, 'CF_EVENTS',
      'a 1ª varredura não pinou o tipo — a guarda R4 fica inerte para sempre');

    // 2ª varredura, mesmo tipo: passa sem erro e sem regravar.
    await scan.executor(await claimedScanJob(sourceId, 'w-test-2'), { db, logger: silent }, dependencias);
    assert.strictEqual((await readSource(sourceId)).connectorType, 'CF_EVENTS');
    assert.strictEqual(chamadas.length, 2, 'a 2ª varredura devia ter lido normalmente');
  });

  await check('TC-CFE-10c: o evento do CF entra em `Events` com o eventType canônico e o guid da origem', async () => {
    await clear();
    const sourceId = await seedSource();
    await scan.executor(await claimedScanJob(sourceId), { db, logger: silent }, {
      resolve: async () => ({ connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} }),
      readers: { CF_EVENTS: stubReader([], 'CF_EVENTS', [cfEvent(1), cfEvent(2)]) },
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    });
    const linhas = await db.run(SELECT.from(EVENTS).columns('nativeEventId', 'actorId'));
    assert.strictEqual(linhas.length, 2, `esperava 2 eventos, vieram ${linhas.length}`);
    assert.ok(linhas.every((l) => l.nativeEventId.startsWith('cf-guid-')), 'a identidade não veio do guid do CF');
  });

  // ── TC-CFE-12 — duas fontes ativas no MESMO ciclo ────────────────────────
  await check('TC-CFE-12: duas fontes de tipos diferentes no mesmo ciclo, cada uma no SEU leitor', async () => {
    await clear();
    const idAuditlog = await seedSource();
    const idCf = await seedSource();

    const chamadas = [];
    const readers = {
      AUDITLOG: stubReader(chamadas, 'AUDITLOG', [auditlogRecord(1)]),
      CF_EVENTS: stubReader(chamadas, 'CF_EVENTS', [cfEvent(1), cfEvent(2)]),
    };
    // O tipo vem da DESTINATION (ADR-0023): o resolve responde por fonte.
    const porDestination = {};
    porDestination[(await readSource(idAuditlog)).destinationName] = { connectorType: 'AUDITLOG', destination: { url: 'stub://al' }, properties: {} };
    porDestination[(await readSource(idCf)).destinationName] = { connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} };

    const dependencias = {
      resolve: async (nome) => porDestination[nome],
      readers,
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    };

    // MESMO ciclo: os dois jobs são reivindicados e executados em sequência,
    // como o worker faz num tick.
    await scan.executor(await claimedScanJob(idAuditlog), { db, logger: silent }, dependencias);
    await scan.executor(await claimedScanJob(idCf, 'w-test-2'), { db, logger: silent }, dependencias);

    // 1. Cada fonte foi lida pelo SEU leitor, com a SUA destination.
    assert.deepStrictEqual(chamadas.map((c) => c.rotulo), ['AUDITLOG', 'CF_EVENTS'],
      `o despacho por tipo não separou as fontes: ${JSON.stringify(chamadas.map((c) => c.rotulo))}`);
    assert.strictEqual(chamadas[0].destination, 'stub://al');
    assert.strictEqual(chamadas[1].destination, 'stub://cf');

    // 2. Cada fonte foi pinada com o seu próprio tipo.
    assert.strictEqual((await readSource(idAuditlog)).connectorType, 'AUDITLOG');
    assert.strictEqual((await readSource(idCf)).connectorType, 'CF_EVENTS');

    // 3. Watermarks independentes, e os dois avançaram.
    const wmAl = (await readSource(idAuditlog)).scanWatermarkTo;
    const wmCf = (await readSource(idCf)).scanWatermarkTo;
    assert.ok(wmAl && wmCf, 'alguma fonte ficou sem watermark');

    // 4. Os eventos das duas convivem, cada um com a identidade da sua origem —
    //    e nenhum vazou para a outra fonte.
    const doAuditlog = await db.run(SELECT.from(EVENTS).columns('nativeEventId').where({ source_ID: idAuditlog }));
    const doCf = await db.run(SELECT.from(EVENTS).columns('nativeEventId').where({ source_ID: idCf }));
    assert.strictEqual(doAuditlog.length, 1, `AUDITLOG ingeriu ${doAuditlog.length} eventos`);
    assert.strictEqual(doCf.length, 2, `CF_EVENTS ingeriu ${doCf.length} eventos`);
    assert.ok(doAuditlog.every((l) => l.nativeEventId.startsWith('al-uuid-')), 'evento de AUDITLOG com identidade de outra fonte');
    assert.ok(doCf.every((l) => l.nativeEventId.startsWith('cf-guid-')), 'evento de CF com identidade de outra fonte');
  });

  await check('TC-CFE-12b: a mesma janela re-lida NÃO duplica (a UNIQUE absorve o overlap do CF também)', async () => {
    await clear();
    const sourceId = await seedSource();
    const dependencias = {
      resolve: async () => ({ connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} }),
      readers: { CF_EVENTS: stubReader([], 'CF_EVENTS', [cfEvent(1), cfEvent(2)]) },
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    };
    await scan.executor(await claimedScanJob(sourceId), { db, logger: silent }, dependencias);
    await scan.executor(await claimedScanJob(sourceId, 'w-test-2'), { db, logger: silent }, dependencias);
    const linhas = await db.run(SELECT.from(EVENTS).columns('ID'));
    assert.strictEqual(linhas.length, 2, `a re-leitura duplicou: ${linhas.length} linhas para 2 eventos distintos`);
  });

  // ── TC-CFE-13 — o pin NÃO pode tornar a fonte pull ineditável ────────────
  // Achado da revisão adversarial (2026-09-01): o guard de regime do service
  // lia "tem connectorType ⇒ é push" sobre o ESTADO EFETIVO. Depois do pin,
  // toda fonte pull varrida passava a ter os dois campos e QUALQUER PATCH era
  // recusado com `connector_not_available` — o tipo pinado não está (nem deve
  // estar) no PUSH_TYPES. Nenhum caso da entrega cobria escrita depois da
  // varredura; este cobre.
  await check('TC-CFE-13: fonte pull PINADA continua editável (PATCH de cadência não é recusado)', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const sourceId = await seedSource();

    // 1ª varredura: pina o tipo, como em produção.
    await scan.executor(await claimedScanJob(sourceId), { db, logger: silent }, {
      resolve: async () => ({ connectorType: 'CF_EVENTS', destination: { url: 'stub://cf' }, properties: {} }),
      readers: { CF_EVENTS: stubReader([], 'CF_EVENTS', [cfEvent(1)]) },
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    });
    assert.strictEqual((await readSource(sourceId)).connectorType, 'CF_EVENTS', 'setup: o pin não gravou');

    // PATCH pelo SERVIÇO (é o guard de regime que se quer exercitar), como
    // Admin — o mesmo caminho da tela.
    const user = new cds.User({ id: 'admin@teste', roles: ['Viewer', 'Admin', 'TenantAdmin'] });
    await srv.tx({ user }, async (tx) => {
      await tx.run(cds.ql.UPDATE('MainService.Sources').set({ scanEveryMinutes: 90 }).where({ ID: sourceId }));
    });
    assert.strictEqual((await readSource(sourceId)).scanEveryMinutes, 90,
      'o PATCH de cadência numa fonte pull JÁ PINADA foi engolido ou recusado — o pin tornou a fonte ineditável');

    // E a exclusão, se for recusada, tem de ser pela integridade referencial —
    // NUNCA pelo regime. `connector_not_available` aqui significaria que o pin
    // voltou a ser lido como declaração de fonte push.
    let erroDelete = null;
    try {
      await srv.tx({ user }, (tx) => tx.run(cds.ql.DELETE.from('MainService.Sources').where({ ID: sourceId })));
    } catch (e) { erroDelete = e; }
    if (erroDelete) {
      assert.ok(!/connector_not_available/.test(String(erroDelete.code) + erroDelete.message),
        `a exclusão foi recusada pelo REGIME, não pela integridade: ${erroDelete.message}`);
    }
  });

  await check('TC-CFE-13b: o cliente CONTINUA proibido de declarar connectorType numa fonte com destination', async () => {
    await clear();
    const srv = await cds.connect.to('MainService');
    const user = new cds.User({ id: 'admin@teste', roles: ['Viewer', 'Admin', 'TenantAdmin'] });
    let erro = null;
    try {
      await srv.tx({ user }, (tx) => tx.run(
        cds.ql.INSERT.into('MainService.Sources').entries({ destinationName: 'dest-x', connectorType: 'S4_EVENTS' })
      ));
    } catch (e) { erro = e; }
    assert.ok(erro, 'o service aceitou fonte declarando destination E connectorType — as duas identidades voltaram a conviver');
  });

  say(failures === 0 ? `\nOK — nenhum caso falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
