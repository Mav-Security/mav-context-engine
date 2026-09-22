#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTX-5/10/17 + TC-F4-3/4/5 + TC-CTX-23a — integração do pipeline de SCAN
// contra o banco REAL da suíte (sqlite via cds.test): janela por watermark,
// dedupe ESTRUTURAL pela UNIQUE, orçamento por fonte, scheduleNext/recovery.
//
// O leitor é STUB injetado (deps do executor) — a API real é exercitada na
// ETAPA 10 do PROMPT (cadeia 1.3 em us10-001); o que se prova aqui é a
// MECÂNICA: quem paga página antes de ler, quem grava watermark, quem agenda.
//
// Discriminadores das mutações (ETAPA 6 do PROMPT):
//   M1 (remover guard anti-retrocesso do watermark) → 'TC-F4-5 …'   FALHA
//   M2 (não consumir orçamento por página)          → 'TC-CTX-17 …' FALHA
//   M3 (remover predicado anti-duplicação)          → 'TC-CTX-10 …' FALHA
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
const executors = require('../../srv/worker/executors.js');
const policies = require('../../srv/worker/policies.js');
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
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const SOURCES = 'mav.context.Sources';
  const EVENTS = 'mav.context.Events';
  const JOBS = 'mav.context.Jobs';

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
      apiBudgetRefillAt: new Date(Date.now() + 3600_000).toISOString(),   // não vence durante o teste
      enabled: true,
      ...fields,
    }));
    return ID;
  }

  /** Job SCAN reivindicado de verdade (claim da lib — job com owner/fencing). */
  async function claimedScanJob(sourceId) {
    await queue.enqueue(db, { kind: 'SCAN', source: sourceId, scheduledAt: Date.now() - 1000 });
    const job = await queue.claim(db, { owner: 'w-test', leaseSeconds: 60, logger: silent });
    assert.ok(job, 'claim não devolveu o job semeado');
    return job;
  }

  /** Registro cru no shape MEDIDO da probe (audit.configuration/users). */
  function rawRecord(i, crud = 'CREATE') {
    return {
      message_uuid: `uuid-${String(i).padStart(4, '0')}`,
      time: new Date(Date.UTC(2026, 7, 7, 12, 0, i)).toISOString(),
      tenant: 't', org_id: 'o', space_id: 's',
      app_or_service_id: 'xsuaa', als_service_id: 'auditlog', format_version: '2.2',
      user: `user-${i}`, category: 'audit.configuration',
      message: JSON.stringify({
        uuid: `uuid-${i}`, user: `user-${i}`, success: true,
        object: { type: 'users', id: { tableName: 'users', crudType: crud } },
        attributes: [{ name: 'operation', old: '', new: crud }],
        status: 'END', category: 'audit.configuration', tenant: 't', customDetails: {},
      }),
    };
  }

  /** Leitor stub: mesmo contrato do cliente real — página paga ANTES da leitura;
   *  com onPage (streaming) nada é acumulado e `total` conta os registros. */
  function stubReader(pages) {
    return async ({ budget, onPage }) => {
      const records = [];
      let total = 0;
      let pageIndex = 0;
      for (const items of pages) {
        pageIndex++;
        budget.consume(1);
        total += items.length;
        if (onPage) await onPage({ items, pageIndex, nextHandle: pageIndex < pages.length ? 'h' : null });
        else records.push(...items);
      }
      return { records, pages: pageIndex, total, truncated: false };
    };
  }

  function deps(pages) {
    return {
      resolve: async () => ({ connectorType: 'AUDITLOG', destination: { url: 'stub://' }, properties: {} }),
      // O leitor entra pelo REGISTRY (o executor despacha por connectorType),
      // não mais por uma costura `readWindow` única.
      readers: { AUDITLOG: { readWindow: stubReader(pages) } },
      normalize,
      enqueue: (d, j) => queue.enqueue(d, j),
    };
  }

  const eventCount = async () => (await db.run(SELECT.from(EVENTS).columns('ID'))).length;
  const readSource = (ID) => db.run(SELECT.one.from(SOURCES).where({ ID }));

  // ── Registro real do boot (call site da F4 sobre o registry da F3) ───────
  await check('registerAll: executores SCAN/INGEST/DIGEST/EXPORT/RETENTION/ARCHIVE e as 9 políticas do boot registrados', async () => {
    executors._reset(); policies._reset();
    require('../../srv/connectors/index.js').registerAll();
    assert.strictEqual(typeof executors.get('SCAN'), 'function', 'SCAN ausente do registry');
    // A F5 acrescentou `pack-sync` no mesmo registro de boot (ADR-0022); a F6, o
    // `storage-janitor` — ÚNICO apagador do Object Store (P7); a F4c, o
    // `silence-watchdog` — quem transforma fonte muda em evento; a F6b, o
    // `archive-schedule` — sem ele nenhuma janela vira arquivo e o expurgo de
    // `Events` fica bloqueado para sempre pelo archive-before-purge; a apuração
    // (ADR-0040), o `usage-sampler` — sem ele nenhuma ocupação é amostrada e o
    // extrato nunca mostra `recordDays`. Sem esta lista NOMINAL, apagar o
    // registro de qualquer política deixaria a suíte VERDE com o housekeeping
    // correspondente desligado (guarda E call site).
    assert.deepStrictEqual(policies.all().map(([n]) => n).sort(),
      ['archive-schedule', 'credit-watch', 'digest-schedule', 'pack-sync', 'retention-schedule', 'scan-recovery', 'silence-watchdog', 'storage-janitor', 'usage-sampler']);
    assert.strictEqual(typeof executors.get('DIGEST'), 'function', 'DIGEST ausente do registry');
    // F6: sem o executor registrado, todo job EXPORT morre sem dono e nenhuma
    // extração jamais materializa artefato — com as guardas do exporter verdes.
    assert.strictEqual(typeof executors.get('EXPORT'), 'function', 'EXPORT ausente do registry');
    // Retenção: o par executor+política é o que liga o expurgo de TABELAS. Sem o
    // executor, todo job RETENTION morre com `no_executor_for_kind`; sem a
    // política, nenhum sweep é enfileirado e as tabelas crescem para sempre —
    // nos dois casos, em silêncio.
    assert.strictEqual(typeof executors.get('RETENTION'), 'function', 'RETENTION ausente do registry');
    // F6b: mesmo par para o ARQUIVO — executor sem registro deixa a janela
    // eternamente QUEUED; política sem registro nunca fecha janela nenhuma.
    assert.strictEqual(typeof executors.get('ARCHIVE'), 'function', 'ARCHIVE ausente do registry');
  });

  // ── TC-CTX-5: dedupe estrutural com janelas sobrepostas ─────────────────
  await check('TC-CTX-5: 2 execuções com overlap → zero duplicata (UNIQUE do banco decide)', async () => {
    await clear();
    const sourceId = await seedSource();
    const thirty = [...Array(30)].map((_, i) => rawRecord(i));

    const job1 = await claimedScanJob(sourceId);
    await scan.executor(job1, { db, logger: silent }, deps([thirty.slice(0, 10), thirty.slice(10, 20), thirty.slice(20)]));
    assert.strictEqual(await eventCount(), 30, '1ª execução deveria inserir 30');
    const wm1 = (await readSource(sourceId)).scanWatermarkTo;
    assert.ok(wm1, 'watermark não gravado no fecho');

    // 2ª execução relê TUDO (janela sobreposta) + 5 registros novos.
    await db.run(`DELETE FROM ${queue.TABLE}`);   // limpa o scheduleNext da 1ª p/ semear a 2ª
    const extra = [...Array(5)].map((_, i) => rawRecord(100 + i));
    const job2 = await claimedScanJob(sourceId);
    await scan.executor(job2, { db, logger: silent }, deps([[...thirty, ...extra]]));

    assert.strictEqual(await eventCount(), 35, 'duplicatas entraram (ou novos ficaram de fora)');
    const wm2 = (await readSource(sourceId)).scanWatermarkTo;
    assert.ok(new Date(wm2) >= new Date(wm1), 'watermark da 2ª execução não avançou');
  });

  // ── TC-F4-3: janela por watermark ───────────────────────────────────────
  await check('TC-F4-3: 1ª janela = lookback; seguintes = watermark − overlap; nunca futuro', async () => {
    const now = Date.UTC(2026, 7, 8, 12, 0, 0);
    const noWm = scan.computeWindow({ scanOverlapMinutes: 5, scanLookbackMinutes: 1440 }, now);
    assert.strictEqual(noWm.windowFrom, new Date(now - 1440 * 60_000).toISOString());
    assert.strictEqual(noWm.windowTo, new Date(now).toISOString());

    const wm = new Date(now - 30 * 60_000).toISOString();
    const withWm = scan.computeWindow({ scanWatermarkTo: wm, scanOverlapMinutes: 5 }, now);
    assert.strictEqual(withWm.windowFrom, new Date(now - 35 * 60_000).toISOString(), 'watermark − overlap');

    const futureWm = new Date(now + 3600_000).toISOString();
    const clamped = scan.computeWindow({ scanWatermarkTo: futureWm, scanOverlapMinutes: 5 }, now);
    assert.ok(new Date(clamped.windowFrom).getTime() <= now, 'janela começou no futuro');
  });

  // ── TC-CTX-17: orçamento esgota → sem watermark; refill → completa ──────
  await check('TC-CTX-17: budget esgota no meio → falha tipada SEM watermark; pós-refill completa', async () => {
    await clear();
    const sourceId = await seedSource({ apiBudgetTokens: 2 });
    const five = [...Array(5)].map((_, i) => [rawRecord(i)]);   // 5 páginas de 1

    const job1 = await claimedScanJob(sourceId);
    await assert.rejects(
      scan.executor(job1, { db, logger: silent }, deps(five)),
      (e) => e.code === 'source_budget_exhausted'
    );
    const s1 = await readSource(sourceId);
    assert.strictEqual(s1.scanWatermarkTo, null, 'watermark gravado com janela INCOMPLETA (P4 violada)');
    assert.strictEqual(await eventCount(), 2, 'páginas pagas antes do estouro deveriam ter entrado (UNIQUE absorve depois)');

    // Refill vence: o executor repõe a capacidade e completa a janela.
    await db.run(UPDATE(SOURCES).set({ apiBudgetRefillAt: new Date(Date.now() - 1000).toISOString() }).where({ ID: sourceId }));
    await db.run(`DELETE FROM ${queue.TABLE}`);
    const job2 = await claimedScanJob(sourceId);
    await scan.executor(job2, { db, logger: silent }, deps(five));
    const s2 = await readSource(sourceId);
    assert.ok(s2.scanWatermarkTo, 'watermark deveria avançar após completar');
    assert.strictEqual(await eventCount(), 5);
    assert.ok(Number(s2.apiBudgetTokens) <= 115, `refill não repôs/consumiu direito (tokens=${s2.apiBudgetTokens})`);
  });

  // ── TC-F4-4: scheduleNext agenda e não duplica ──────────────────────────
  await check('TC-F4-4: fecho agenda próximo SCAN ≈ now+cadência; repetição não insere 2º', async () => {
    await clear();
    const sourceId = await seedSource({ scanEveryMinutes: 60 });
    const job = await claimedScanJob(sourceId);
    const before = Date.now();
    await scan.executor(job, { db, logger: silent }, deps([[rawRecord(1)]]));

    const rows = await db.run(SELECT.from(JOBS).where({ kind: 'SCAN', source_ID: sourceId, status: 'QUEUED' }));
    assert.strictEqual(rows.length, 1, `esperava 1 job agendado, há ${rows.length}`);
    const delta = new Date(rows[0].scheduledAt).getTime() - before;
    assert.ok(delta > 55 * 60_000 && delta < 65 * 60_000, `scheduledAt fora de now+60min (delta=${Math.round(delta / 1000)}s)`);

    // Fecho repetido (retry idempotente do caller) não duplica.
    const source = await readSource(sourceId);
    const r = await scan.scheduleNext(db, source, Date.now(), undefined, silent);
    assert.strictEqual(r.scheduled, 0, 'scheduleNext inseriu com job vivo presente');
    const again = await db.run(SELECT.from(JOBS).where({ kind: 'SCAN', source_ID: sourceId, status: 'QUEUED' }));
    assert.strictEqual(again.length, 1);
  });

  // ── TC-CTX-10: recovery insere cadeia quebrada e não duplica (M3) ───────
  await check('TC-CTX-10: fonte enabled sem job vivo → recovery insere; com QUEUED → não duplica', async () => {
    await clear();
    const sourceId = await seedSource();
    const disabledId = await seedSource({ enabled: false });

    const r1 = await scan.recovery(db, { logger: silent });
    assert.strictEqual(r1.recovered, 1, 'recovery deveria inserir exatamente 1 (fonte desabilitada fora)');
    const rows = await db.run(SELECT.from(JOBS).where({ kind: 'SCAN', status: 'QUEUED' }));
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].source_ID, sourceId);
    assert.ok(new Date(rows[0].scheduledAt).getTime() <= Date.now() + 1000, 'recovery agenda para AGORA');

    const r2 = await scan.recovery(db, { logger: silent });
    assert.strictEqual(r2.recovered, 0, 'recovery duplicou job vivo (mutação M3 viva?)');
    void disabledId;
  });

  await check('TC-CTX-10b: policyTick do worker executa a política registrada por tenant', async () => {
    await clear();
    const sourceId = await seedSource();
    policies._reset();
    policies.register('scan-recovery', (d, ctx) => scan.recovery(d, ctx));
    const loop = createLoop({
      logger: silent, config: {},
      listTenants: async () => [{ tenantId: 't0' }],
      withTenant: async (_t, fn) => fn(db),
    });
    const s = await loop.policyTick();
    assert.deepStrictEqual({ t: s.tenants, p: s.policies, f: s.failures }, { t: 1, p: 1, f: 0 });
    const rows = await db.run(SELECT.from(JOBS).where({ kind: 'SCAN', source_ID: sourceId, status: 'QUEUED' }));
    assert.strictEqual(rows.length, 1, 'policyTick não inseriu via recovery');
    policies._reset();
  });

  // ── Frente A (ADR-0023): o subdomínio do assinante atravessa até o resolve ─
  // A guarda vive em destinations.js (test/lib/test-destinations.js, TC-CTX-27);
  // aqui se prova o CALL SITE — guarda com fiação rompida é guarda inerte.
  await check('TC-CTX-27 (call site): executor entrega o ctx do job a deps.resolve', async () => {
    await clear();
    const sourceId = await seedSource();
    const destinationName = (await readSource(sourceId)).destinationName;
    const job = await claimedScanJob(sourceId);
    let recebido = null;
    await scan.executor(job, { db, logger: silent, tenant: 't0', subdomain: 'acme' }, {
      ...deps([[rawRecord(1)]]),
      resolve: async (name, type, ctx) => {
        recebido = { name, type, subdomain: ctx?.subdomain };
        return { connectorType: 'AUDITLOG', destination: { url: 'stub://' }, properties: {} };
      },
    });
    // `type: null` é o contrato NOVO (OCP): o tipo não é mais imposto pelo
    // executor — ele vem da destination (`MAV.connectorType`, ADR-0023) e só
    // depois é usado para despachar o leitor no registry. O que este caso
    // guarda continua sendo o `subdomain`: sem ele a resolução cairia na
    // subaccount do provider.
    assert.deepStrictEqual(recebido, { name: destinationName, type: null, subdomain: 'acme' },
      'o executor resolveu a fonte sem repassar o ctx do tenant');
  });

  await check('TC-CTX-27 (fiação real): defaultDeps.resolve sem subdomain falha ANTES do lookup', async () => {
    const destinations = require('../../srv/lib/destinations.js');
    destinations._clearCache();
    destinations._setUaaDomain('auth.x');
    let calls = 0;
    destinations._setLookup(async () => { calls++; return null; });
    try {
      // `defaultDeps.resolve` é a fiação de PRODUÇÃO (sem overrides do teste).
      await assert.rejects(
        scan.defaultDeps.resolve('dest-x', 'AUDITLOG', { tenant: 't0', db }),
        (e) => e.code === 'destination_tenant_context_required'
      );
      assert.strictEqual(calls, 0, 'lookup disparado sem contexto de assinante — chance de cair no provider');

      let opts = null;
      destinations._setLookup(async (o) => { opts = o; return null; });
      await assert.rejects(
        scan.defaultDeps.resolve('dest-x', 'AUDITLOG', { tenant: 't0', subdomain: 'acme' }),
        (e) => e.code === 'destination_not_found'
      );
      assert.strictEqual(opts?.iss, 'https://acme.auth.x', 'iss do assinante não chegou ao SDK');
    } finally {
      destinations._setLookup(null);
      destinations._setUaaDomain(null);
      destinations._clearCache();
    }
  });

  await check('TC-CTX-27 (loop): tick e policyTick levam o subdomain do listTenants ao ctx', async () => {
    await clear();
    const sourceId = await seedSource();
    executors._reset(); policies._reset();
    let ctxExecutor = null;
    let ctxPolitica = null;
    executors.register('SCAN', async (_job, ctx) => { ctxExecutor = ctx; });
    policies.register('captura', async (_db, ctx) => { ctxPolitica = ctx; });
    await queue.enqueue(db, { kind: 'SCAN', source: sourceId, scheduledAt: Date.now() - 1000 });

    const loop = createLoop({
      logger: silent, config: {},
      listTenants: async () => [{ tenantId: 't0', subdomain: 'acme' }],
      withTenant: async (_t, fn) => fn(db),
    });
    const s = await loop.tick();
    await loop.policyTick();

    assert.strictEqual(s.completed, 1, `o job não foi executado (claimed=${s.claimed})`);
    assert.strictEqual(ctxExecutor?.tenant, 't0');
    assert.strictEqual(ctxExecutor?.subdomain, 'acme', 'ctx do executor sem subdomain — a fonte seria irresolvível (ADR-0023)');
    assert.strictEqual(ctxPolitica?.subdomain, 'acme', 'ctx das políticas sem subdomain');

    // Registries voltam ao estado do boot para os casos seguintes.
    executors._reset(); policies._reset();
    require('../../srv/connectors/index.js').registerAll();
  });

  // ── TC-F4-5: watermark nunca retrocede (M1) ─────────────────────────────
  await check('TC-F4-5: executor com janela antiga NÃO retrocede o watermark', async () => {
    await clear();
    const future = new Date(Date.now() + 2 * 3600_000).toISOString();
    const sourceId = await seedSource({ scanWatermarkTo: future });
    const job = await claimedScanJob(sourceId);
    await scan.executor(job, { db, logger: silent }, deps([[rawRecord(1)]]));
    const s = await readSource(sourceId);
    assert.strictEqual(new Date(s.scanWatermarkTo).toISOString(), new Date(future).toISOString(),
      `watermark retrocedeu para ${s.scanWatermarkTo} (guard M1 ausente?)`);
  });

  // ── TC-F4-6: fonte desabilitada é no-op ─────────────────────────────────
  await check('TC-F4-6: fonte desabilitada → executor completa sem ler nem agendar', async () => {
    await clear();
    const sourceId = await seedSource({ enabled: false });
    const job = await claimedScanJob(sourceId);
    let read = false;
    await scan.executor(job, { db, logger: silent }, {
      ...deps([]),
      readers: { AUDITLOG: { readWindow: async () => { read = true; return { records: [], pages: 0 }; } } },
    });
    assert.strictEqual(read, false, 'executor leu fonte desabilitada');
    assert.strictEqual(await eventCount(), 0);
  });

  // ── TC-OCP-1/2: o despacho do leitor vem do REGISTRY (OCP) ─────────────
  //
  // ── TC-PORT-15: o CALL SITE da afinidade de conector ─────────────────────
  // A afinidade de matriz por conector (M5) compara o tipo da matriz com o tipo
  // da FONTE. No regime PULL esse tipo NÃO existe em `Sources.connectorType` —
  // a coluna é push-only por decisão da ADR-0023 e fica NULL — e vive só na
  // destination, resolvida aqui dentro do scan. Se o executor não repassar o
  // tipo à classificação, o filtro fica INERTE justamente no regime principal:
  // a matriz do pack de Audit Log avaliaria fonte de qualquer conector, e
  // nenhum teste do classificador pegaria, porque lá o tipo chega por parâmetro.
  // Guarda sem call site é gap aberto — este caso é o call site.
  await check('TC-PORT-15: o scan REPASSA o connectorType da destination à classificação', async () => {
    const sourceId = await seedSource();
    const job = await claimedScanJob(sourceId);

    let optsRecebidas = null;
    let colunaNoClassify;
    await scan.executor(job, { db, logger: silent }, {
      ...deps([[rawRecord(1)]]),
      classify: async (_db, opts) => {
        optsRecebidas = opts;
        // A coluna medida NO INSTANTE do repasse (não depois): é aqui que ela
        // precisa estar vazia para o caso provar alguma coisa. A guarda R4
        // pina o tipo no FECHO, junto do watermark — depois desta chamada.
        const durante = await readSource(sourceId);
        colunaNoClassify = durante.connectorType ?? null;
        return { scanned: 0, matched: 0 };
      },
    });

    assert.ok(optsRecebidas, 'o executor não chamou a classificação');
    // O valor tem de ser o que `resolve` devolveu (o stub devolve AUDITLOG):
    // sem o repasse ele chega `undefined` e o filtro cai no ramo "desconhecido".
    assert.strictEqual(optsRecebidas.connectorType, 'AUDITLOG',
      `a classificação recebeu connectorType=${JSON.stringify(optsRecebidas.connectorType)} — sem ele a afinidade por conector é inerte no PULL`);
    // A coluna estava VAZIA quando o valor foi repassado: é isso que torna o
    // repasse necessário, e é o que impede alguém de religar a classificação
    // para ler da coluna sem que este caso perceba.
    assert.strictEqual(colunaNoClassify, null,
      'fixture inválida: a coluna já tinha connectorType durante a classificação, e aí o caso não prova o repasse');
    // E, no fecho, a guarda R4 pinou o tipo que escreveu o watermark.
    const fonte = await readSource(sourceId);
    assert.strictEqual(fonte.connectorType, 'AUDITLOG',
      'a guarda R4 não pinou o connectorType após a varredura que gravou o watermark');
  });

  // O valor do registry não é a indireção — é poder ESTENDER sem editar o
  // executor. TC-OCP-1 prova isso com um tipo que não existe no produto:
  // se o executor ainda tivesse `'AUDITLOG'` literal, o caso não passaria.
  await check('TC-OCP-1: tipo NOVO despacha pelo registry sem editar scan.js', async () => {
    await clear();
    const sourceId = await seedSource({});
    const job = await claimedScanJob(sourceId);
    let leuPeloFake = false;

    await scan.executor(job, { db, logger: silent }, {
      ...deps([]),
      // A destination diz que o tipo é FAKE (ADR-0023: o tipo vem de lá).
      resolve: async () => ({ connectorType: 'FAKE', destination: { url: 'stub://fake' }, properties: {} }),
      readers: {
        FAKE: {
          readWindow: async ({ budget, onPage }) => {
            leuPeloFake = true;
            budget.consume(1);
            const items = [{ id: 'fake-1', time: new Date().toISOString(), payload: { a: 1 } }];
            if (onPage) await onPage({ items, pageIndex: 1, nextHandle: null });
            return { records: onPage ? [] : items, pages: 1, total: 1, truncated: false };
          },
        },
      },
      // Normalizador do tipo novo — o mapper real não conhece FAKE.
      normalize: () => ({
        nativeEventId: 'fake-1', occurredAt: new Date().toISOString(),
        eventType: 'fake.event', actorId: 'a', payloadHash: 'hfake', normalized: '{}',
      }),
    });

    assert.strictEqual(leuPeloFake, true, 'o leitor FAKE não foi despachado — o executor não usou o registry');
    assert.strictEqual(await eventCount(), 1, 'o evento lido pelo leitor FAKE não foi persistido');
    const src = await readSource(sourceId);
    assert.ok(src.scanWatermarkTo, 'o watermark não avançou — a varredura não completou');
  });

  await check('TC-OCP-2: tipo FORA do registry → connector_not_available, e nada é lido', async () => {
    await clear();
    const sourceId = await seedSource({});
    const job = await claimedScanJob(sourceId);
    let leu = false;

    // `readers` DEFAULT (o registry real): o executor tem de recusar antes de ler.
    const espiao = { AUDITLOG: { readWindow: async () => { leu = true; return { records: [], pages: 0, total: 0 }; } } };
    let erro = null;
    try {
      await scan.executor(job, { db, logger: silent }, {
        ...deps([]),
        resolve: async () => ({ connectorType: 'NAO_EXISTE', destination: { url: 'stub://' }, properties: {} }),
        readers: espiao,
      });
    } catch (e) { erro = e; }

    assert.ok(erro, 'tipo fora do registry foi ACEITO');
    assert.strictEqual(String(erro.code ?? erro.error?.code), 'connector_not_available',
      `esperava connector_not_available, veio '${erro.code}' (${erro.message})`);
    assert.strictEqual(leu, false, 'o leitor foi chamado apesar do tipo desconhecido');
    assert.strictEqual(await eventCount(), 0, 'evento persistido com tipo desconhecido');
  });

  // ── TC-F7-4/5/6: PRIMEIRA VARREDURA IMEDIATA (F7 / TC-CTX-21) ──────────
  //
  // A promessa do produto é "terminou o wizard, tem resumo em ≤ 60 s". Quem a
  // cumpre é o hook `after CREATE Sources` do SERVIÇO — por isso estes casos
  // passam por `srv.tx`, e não pelo `db` como o resto desta suíte: escrevendo
  // direto no banco o hook nem existiria, e o teste daria falso verde.
  {
    const srv = await cds.connect.to('MainService');
    const { Sources: SrvSources } = srv.entities;
    // Usuário com papel real: `CREATE Sources` exige Admin desde a F7.
    const admin = new cds.User({ id: 'u-admin-scan', roles: ['Viewer', 'Admin'] });
    const asAdmin = (fn) => srv.tx({ user: admin }, fn);
    const liveScanJobs = (sourceId) => db.run(
      SELECT.from(JOBS).columns('ID', 'status', 'scheduledAt')
        .where({ kind: 'SCAN', source_ID: sourceId, status: { in: ['QUEUED', 'RUNNING'] } })
    );

    await check('TC-F7-4: fonte nova habilitada ganha SCAN para AGORA (não em 10 min)', async () => {
      await clear();
      const t0 = Date.now();
      await asAdmin((tx) => tx.run(INSERT.into(SrvSources).entries({ destinationName: 'd-imediato' })));
      const [fonte] = await db.run(SELECT.from(SOURCES).columns('ID').where({ destinationName: 'd-imediato' }));
      assert.ok(fonte, 'fonte não foi criada');

      const jobs = await liveScanJobs(fonte.ID);
      assert.strictEqual(jobs.length, 1, `esperava 1 job SCAN vivo, veio ${jobs.length}`);
      assert.strictEqual(jobs[0].status, 'QUEUED');
      const atraso = Date.parse(jobs[0].scheduledAt) - t0;
      assert.ok(atraso <= 60_000,
        `SCAN agendado para +${Math.round(atraso / 1000)}s — a promessa do produto é ≤ 60 s`);
    });

    await check('TC-F7-5: fonte criada DESABILITADA não agenda nada', async () => {
      await clear();
      await asAdmin((tx) => tx.run(INSERT.into(SrvSources).entries({
        destinationName: 'd-desabilitada', enabled: false,
      })));
      const [fonte] = await db.run(SELECT.from(SOURCES).columns('ID').where({ destinationName: 'd-desabilitada' }));
      assert.strictEqual((await liveScanJobs(fonte.ID)).length, 0,
        'fonte desabilitada não pode ter job SCAN — varreria uma fonte que o cliente desligou');
    });

    await check('TC-F7-6: job SCAN vivo pré-existente não vira duplicata', async () => {
      await clear();
      // Simula a corrida real: o `recovery` chegou primeiro e já enfileirou.
      const ID = cds.utils.uuid();
      await db.run(INSERT.into(SOURCES).entries({
        ID, destinationName: 'd-corrida', scanEveryMinutes: 60, scanOverlapMinutes: 5, enabled: true,
      }));
      await queue.enqueue(db, { kind: 'SCAN', source: ID, scheduledAt: Date.now() });
      assert.strictEqual((await liveScanJobs(ID)).length, 1, 'fixture deveria ter 1 job');

      // O hook roda no CREATE de OUTRA fonte; para exercitar o predicado sobre
      // ESTA, chamamos o mesmo caminho do service com a fonte já existente.
      const antes = (await liveScanJobs(ID)).length;
      if (!(await scan.hasLiveScanJob(db, ID))) {
        await queue.enqueue(db, { kind: 'SCAN', source: ID, scheduledAt: Date.now() });
      }
      const depois = (await liveScanJobs(ID)).length;
      assert.strictEqual(depois, antes,
        'o predicado anti-duplicação deixou passar um segundo job vivo para a mesma fonte');
    });

    await check('TC-F7-6b: o hook usa o MESMO predicado do worker (não uma cópia)', async () => {
      // Se o service reimplementasse o predicado, os dois divergiriam em
      // silêncio na primeira mudança de critério. O export é o contrato.
      assert.strictEqual(typeof scan.hasLiveScanJob, 'function',
        'scan.js precisa exportar hasLiveScanJob — o service depende dele');
      const src = fs.readFileSync(path.join(ROOT, 'srv/service.js'), 'utf8');
      assert.ok(/scan\.hasLiveScanJob\(/.test(src),
        'o service deveria chamar scan.hasLiveScanJob, não uma checagem própria');
    });
  }

  // ── TC-F4-7: modelo carregado no boot do worker (defeito F10) ───────────
  await check('TC-F4-7: worker carrega o CSN ANTES de conectar — sem isso o CQN degrada no HANA', async () => {
    // Comentários fora: o próprio bloco que EXPLICA o defeito cita
    // `cds.connect.to('db')` antes do fix e envenenaria a comparação de ordem.
    const src = fs.readFileSync(path.join(ROOT, 'srv/worker/index.js'), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join('\n');
    const load = src.search(/cds\.model\s*=\s*await\s+cds\.load\(/);
    const connect = src.search(/await\s+cds\.connect\.to\('db'\)/);
    assert.ok(load !== -1, 'worker não carrega o modelo (cds.model = await cds.load(...)) — CQN vira SQL genérico');
    assert.ok(connect !== -1, 'referência de cds.connect.to(db) sumiu — teste desatualizado');
    assert.ok(load < connect,
      'cds.load precisa vir ANTES de cds.connect.to(db): conectar primeiro deixa cds.model vazio e o CQN degrada');
    // Este caso é ESTRUTURAL por necessidade: o sintoma (colunas MAIÚSCULAS,
    // Boolean 1/0) só existe no HANA — em sqlite a leitura sem modelo continua
    // devolvendo a caixa pedida, então nenhum teste local o reproduz.
  });

  // ── TC-CTX-23a: GET-only estrutural (P6/P12) ────────────────────────────
  await check('TC-CTX-23a: nenhum método de escrita HTTP em srv/connectors/ + destinations.js', async () => {
    // Recursivo desde que os leitores passaram a viver em
    // `srv/connectors/adapters/<IDENTIDADE>/`: listar só o nível de cima
    // deixaria de fora justamente o código que fala com o sistema do cliente.
    const jsSob = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
      e.isDirectory() ? jsSob(path.join(dir, e.name)) : (e.name.endsWith('.js') ? [path.join(dir, e.name)] : [])
    ));
    const targets = [
      ...jsSob(path.join(ROOT, 'srv/connectors')),
      path.join(ROOT, 'srv/lib/destinations.js'),
    ];
    assert.ok(targets.length >= 20, `varredura fraca: só ${targets.length} arquivo(s) — os adaptadores não entraram`);
    const offender = /method:\s*['"](POST|PUT|PATCH|DELETE)/i;
    for (const file of targets) {
      const src = fs.readFileSync(file, 'utf8');
      assert.ok(!offender.test(src), `método de escrita HTTP em ${path.basename(file)}`);
    }
    // E o caminho positivo existe: o cliente declara GET literal.
    const client = fs.readFileSync(path.join(ROOT, 'srv/connectors/adapters/AUDITLOG/reader.js'), 'utf8');
    assert.match(client, /method:\s*'GET'/, 'cliente sem método GET literal');
  });

  // ── TC-CTX-23b: ponto ÚNICO de resolução (diretiva 8 do PROMPT) ─────────
  await check('TC-CTX-23b: nenhum arquivo de srv/ resolve destination fora de srv/lib/destinations.js', async () => {
    // Estrutural por necessidade: o isolamento fonte×canal é "estrutural, não
    // convenção" (diretiva 8), mas até aqui a única barreira era um grep manual
    // do smoke. Um call site que volte ao lookup cru devolve o canal ao default
    // `subscriberFirst` do SDK — o vazamento do finding F1 — com a suíte verde.
    const walk = (dir, acc = []) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p, acc);
        else if (entry.name.endsWith('.js')) acc.push(p);
      }
      return acc;
    };
    const pontoUnico = path.resolve(ROOT, 'srv/lib/destinations.js');
    const offender = /getDestination(FromDestinationService|WithTimeout)?\s*\(/;
    for (const file of walk(path.join(ROOT, 'srv'))) {
      if (path.resolve(file) === pontoUnico) continue;
      // Comentários fora: prosa que CITA o resolvedor (a nota de versão do
      // mail-channel, p.ex.) não é call site.
      const src = fs.readFileSync(file, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      assert.ok(!offender.test(src),
        `${path.relative(ROOT, file)} resolve destination por fora do ponto único (diretiva 8 / ADR-0023): `
        + 'use resolveSourceDestination (fonte) ou resolveChannelDestination (canal)');
    }
    // Caminho positivo: os dois pontos nomeados existem e são exportados.
    const único = fs.readFileSync(pontoUnico, 'utf8');
    assert.match(único, /resolveSourceDestination,/);
    assert.match(único, /resolveChannelDestination,/);
  });

  // ── TC-CTX-23c: a ORIGEM do subdomain (elo antes do loop) ───────────────
  await check('TC-CTX-23c: platform-reader projeta o alias "subdomain" que o ctx do ADR-0023 consome', async () => {
    // Estrutural porque o elo não roda local (exige binding `platform-db`):
    // perder o alias deixa `t?.subdomain` undefined em loop.js e TODO scan de
    // TODO tenant passa a falhar com destination_tenant_context_required —
    // falha fechada, mas nenhuma suíte a via.
    const src = fs.readFileSync(path.join(ROOT, 'srv/lib/platform-reader.js'), 'utf8');
    assert.match(src, /SUBDOMAIN\s+AS\s+"subdomain"/,
      'listActiveTenants deixou de projetar o alias "subdomain" (SQL cru devolve colunas em MAIÚSCULAS)');
    const loop = fs.readFileSync(path.join(ROOT, 'srv/worker/loop.js'), 'utf8');
    assert.match(loop, /t\?\.subdomain/, 'o consumidor do alias sumiu de loop.js — teste desatualizado');
  });

  await clear();
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
