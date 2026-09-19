#!/usr/bin/env node
'use strict';

/**
 * Prova HTTP do dry-run contextual contra o HANA real do tenant.
 *
 * O caller injeta em OVERLAY_ROOT o `service.cds` e o `service.js` da entrega,
 * sem alterar o droplet. O modelo físico continua sendo o HANA vinculado ao
 * app; a mudança desta frente é só de contrato/handler, sem DDL.
 */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const APP = process.env.APP_HOME || '/home/vcap/app';
const OVERLAY = process.env.OVERLAY_ROOT || '/tmp/ctx-dryrun-runtime';
process.chdir(APP);
process.env.NODE_ENV = 'production';
process.env.CDS_ROOT = OVERLAY;

const cds = require(path.join(APP, 'node_modules/@sap/cds'));
const express = require(path.join(APP, 'node_modules/express'));
const say = (message) => fs.writeSync(1, message + '\n');
const tenant = process.env.PROBE_TENANT;
let server;
let db;

if (!tenant) {
  say('FALHA — informe PROBE_TENANT=<uuid do tenant assinado>');
  process.exit(1);
}

(async () => {
  cds.env.requires.auth = {
    kind: 'mocked',
    users: { probe: { password: 'probe', tenant, roles: ['Admin', 'Viewer'] } },
  };
  cds.model = cds.linked(cds.compile.for.nodejs(await cds.load(path.join(OVERLAY, 'srv/service.cds'))));
  db = await cds.connect.to('db');
  assert.equal(db.kind, 'hana', 'o probe exige o adapter HANA vinculado');

  const app = express();
  await cds.serve('MainService').from(cds.model)
    .with(path.join(OVERLAY, 'srv/service.js')).in(app);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const auth = 'Basic ' + Buffer.from('probe:probe').toString('base64');
  const request = async (method, url, body, expected = 200) => {
    const response = await fetch(base + url, {
      method,
      signal: AbortSignal.timeout(60000),
      headers: { authorization: auth, 'content-type': 'application/json', 'accept-language': 'pt-BR' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, expected, `${method} ${url}: ${text.slice(0, 700)}`);
    return text ? JSON.parse(text) : null;
  };
  const { SELECT, INSERT, DELETE } = cds.ql;
  const asT = (fn) => cds.tx({ tenant }, fn);

  const idSystem = '00000000-0000-4000-8000-0000000000d1';
  const idAudit = '00000000-0000-4000-8000-0000000000d2';
  const idCf = '00000000-0000-4000-8000-0000000000d3';
  const idSemHistorico = '00000000-0000-4000-8000-0000000000d4';
  const idJobAudit = '00000000-0000-4000-8000-0000000000d5';
  const idJobCf = '00000000-0000-4000-8000-0000000000d6';
  const idEventAudit = '00000000-0000-4000-8000-0000000000d7';
  const idEventCf = '00000000-0000-4000-8000-0000000000d8';
  const idManaged = '00000000-0000-4000-8000-0000000000d9';
  const now = '2026-09-16T15:00:00.000Z';
  const definition = JSON.stringify({
    field: 'eventType', operator: 'EQ', value: 'probe.dryrun.affinity',
    criticality: 'LOW', cooldownMinutes: 0, notify: false,
    connectorType: 'AUDITLOG', sources: [],
  });

  const cleanup = async () => asT(async (tx) => {
    await tx.run(DELETE.from('mav.context.Events').where({ ID: { in: [idEventAudit, idEventCf] } }));
    await tx.run(DELETE.from('mav.context.Jobs').where({ ID: { in: [idJobAudit, idJobCf] } }));
    await tx.run(DELETE.from('mav.context.RuleVersions').where({ rule_ID: idManaged }));
    await tx.run(DELETE.from('mav.context.Rules').where({ ID: idManaged }));
    await tx.run(DELETE.from('mav.context.Sources').where({ ID: { in: [idAudit, idCf, idSemHistorico] } }));
    await tx.run(DELETE.from('mav.context.Systems').where({ ID: idSystem }));
  });

  try {
    await cleanup();
    await asT(async (tx) => {
      await tx.run(INSERT.into('mav.context.Systems').entries({
        ID: idSystem, type: 'BTP_SUBACCOUNT', name: 'PROBE dry-run',
      }));
      await tx.run(INSERT.into('mav.context.Sources').entries([
        { ID: idAudit, system_ID: idSystem, destinationName: 'probe-dryrun-audit', connectorType: 'AUDITLOG', scanEveryMinutes: 60, enabled: false },
        { ID: idCf, system_ID: idSystem, destinationName: 'probe-dryrun-cf', connectorType: 'CF_EVENTS', scanEveryMinutes: 60, enabled: false },
        { ID: idSemHistorico, system_ID: idSystem, destinationName: 'probe-dryrun-sem-historico', connectorType: 'AUDITLOG', scanEveryMinutes: 60, enabled: false },
      ]));
      await tx.run(INSERT.into('mav.context.Jobs').entries([
        { ID: idJobAudit, kind: 'SCAN', status: 'COMPLETED', source_ID: idAudit, scheduledAt: now, attempts: 1 },
        { ID: idJobCf, kind: 'SCAN', status: 'FAILED', source_ID: idCf, scheduledAt: now, attempts: 1 },
      ]));
      await tx.run(INSERT.into('mav.context.Events').entries([
        { ID: idEventAudit, source_ID: idAudit, nativeEventId: 'probe-dryrun-audit', payloadHash: 'probe-dryrun-audit', occurredAt: now, normalized: JSON.stringify({ eventType: 'probe.dryrun.affinity' }) },
        { ID: idEventCf, source_ID: idCf, nativeEventId: 'probe-dryrun-cf', payloadHash: 'probe-dryrun-cf', occurredAt: now, normalized: JSON.stringify({ eventType: 'probe.dryrun.affinity' }) },
      ]));
      await tx.run(INSERT.into('mav.context.Rules').entries({
        ID: idManaged, name: 'PROBE managed guard', field: 'eventType', operator: 'EQ', value: 'x',
        criticality: 'LOW', cooldownMinutes: 0, notify: false, enabled: true, origin: 'PACK',
      }));
    });

    const catalog = await request('GET', '/main/listDryRunSources()');
    const ids = catalog.value.map((row) => row.source);
    assert.ok(ids.includes(idAudit), 'fonte concluída ausente do catálogo');
    assert.ok(ids.includes(idCf), 'fonte com execução falha ausente do catálogo');
    assert.ok(!ids.includes(idSemHistorico), 'fonte sem tentativa apareceu no catálogo');
    assert.match(catalog.value.find((row) => row.source === idAudit).label, /PROBE dry-run/);
    say('  ok   E9a — catálogo HTTP lista somente fontes com execução iniciada e identifica o sistema');

    const automatic = await request('POST', '/main/dryRunRule', { definition, maxEvents: 5000 });
    assert.equal(automatic.matched, 1);
    say('  ok   E9b — sem fonte explícita, a afinidade exclui o conector incompatível');

    const selected = await request('POST', '/main/dryRunRule', {
      definition, source: idAudit,
      windowFrom: '2026-09-16T14:00:00.000Z', windowTo: '2026-09-16T16:00:00.000Z', maxEvents: 5000,
    });
    assert.deepEqual(
      { evaluated: selected.evaluated, matched: selected.matched },
      { evaluated: 1, matched: 1 },
    );
    say('  ok   E9c — fonte e janela escolhidas são consultadas na hora');

    const outside = await request('POST', '/main/dryRunRule', {
      definition, source: idAudit,
      windowFrom: '2026-09-17T00:00:00.000Z', windowTo: '2026-09-17T01:00:00.000Z', maxEvents: 5000,
    });
    assert.equal(outside.evaluated, 0);
    const incompatible = await request('POST', '/main/dryRunRule', { definition, source: idCf, maxEvents: 5000 });
    assert.deepEqual(
      { evaluated: incompatible.evaluated, matched: incompatible.matched, truncated: incompatible.truncated },
      { evaluated: 0, matched: 0, truncated: false },
    );
    say('  ok   E9d — janela exclui fora do período e fonte incompatível avalia zero');

    const forbidden = await request('PATCH', `/main/Rules(${idManaged})`, { connectorType: 'AUDITLOG' }, 403);
    assert.equal(forbidden.error?.code, 'rule_pack_content_immutable');
    const unchanged = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.Rules').columns('connectorType').where({ ID: idManaged }),
    ));
    assert.equal(unchanged.connectorType, null);
    say('  ok   E10 — PATCH HTTP em conteúdo managed → 403 rule_pack_content_immutable, sem escrita');

    say(`DRYRUN_HANA_RESULT=${JSON.stringify({ database: db.kind, tenant, catalog: 2, selected, incompatible })}`);
    say('OK — dry-run contextual e guard managed observados por HTTP no HANA real.');
  } finally {
    await cleanup();
    say('  (limpeza concluída)');
  }

  await new Promise((resolve) => server.close(resolve));
  await db.disconnect();
  process.exit(0);
})().catch(async (error) => {
  say('FALHA — ' + (error.stack || error.message));
  if (server) server.close();
  if (db) await db.disconnect().catch(() => {});
  process.exit(1);
});
