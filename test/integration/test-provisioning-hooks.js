#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTX-8p-local — integração dos hooks de ciclo de vida no SIDECAR REAL
// (perfil test: sqlite em memória; contrato 0/42/FAIL).
//
// O que este teste prova que os units com stub não provam:
//   1. server.js liga os hooks nos serviços mtxs REAIS (nomes/ordem na cadeia);
//   2. o DELETE via serviço real NÃO deleta o container (grace de verdade);
//   3. o purge-sweep deleta container REAL via DeploymentService, só após a grace.
// Pré-condição de AMBIENTE: sidecar bootável localmente via cds.test → senão SKIP 42.

process.env.PURGE_SWEEP_ENABLED = 'false'; // varredura só manual, dentro do teste
process.env.NODE_ENV = 'test';

const path = require('node:path');
const fs = require('node:fs');
// cds.test captura console.log/error — escrever direto no fd 2 (pitfall conhecido)
const say = (s) => fs.writeSync(2, s + '\n');
const assert = require('node:assert');
const SIDECAR = path.resolve(__dirname, '../../mtx/sidecar');

const DAY = 24 * 60 * 60 * 1000;
const DDL = [
  `CREATE TABLE mav_context_platform_Tenants (
     createdAt TEXT, createdBy TEXT, modifiedAt TEXT, modifiedBy TEXT,
     tenantId TEXT PRIMARY KEY, subdomain TEXT NOT NULL,
     plan TEXT NOT NULL DEFAULT 'FREE', storagePrefix TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'ONBOARDING', subscribedAt TEXT, unsubscribedAt TEXT)`,
  `CREATE TABLE mav_context_platform_TenantSettings (
     createdAt TEXT, createdBy TEXT, modifiedAt TEXT, modifiedBy TEXT,
     tenant_tenantId TEXT NOT NULL, paramName TEXT NOT NULL, paramValue TEXT NOT NULL,
     PRIMARY KEY(tenant_tenantId, paramName))`,
  `CREATE TABLE mav_context_platform_ProvisioningLog (
     ID TEXT PRIMARY KEY, tenant TEXT NOT NULL, step TEXT NOT NULL,
     status TEXT NOT NULL, detail TEXT, "AT" TEXT NOT NULL)`,
];

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

(async () => {
  const cds = require('@sap/cds');

  // ── Boot do sidecar real (SKIP 42 se o ambiente não sustentar) ────────────
  let CAO_BOOT;
  try {
    const booted = cds.test(SIDECAR);
    await Promise.race([
      booted,
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'sidecar');
  }
  clearTimeout(CAO_BOOT);

  const provisioning = cds.services['cds.xt.SaasProvisioningService'];
  const deployment = cds.services['cds.xt.DeploymentService'];
  const lifecycle = require('../../mtx/sidecar/lib/lifecycle.js');

  if (!provisioning || !deployment) {
    say('FAIL  serviços mtxs ausentes após o boot — perfil do sidecar quebrado');
    process.exit(1);
  }

  const db = await cds.connect.to('platform-db');
  for (const ddl of DDL) await db.run(ddl);

  const priv = () => ({ user: new cds.User.Privileged() });

  await check('override do DELETE é o PRIMEIRO handler na cadeia REAL do mtxs', async () => {
    const chain = provisioning.handlers?.on ?? provisioning._handlers?.on;
    assert.ok(Array.isArray(chain), 'introspecção de handlers indisponível (API interna mudou)');
    const dels = chain.filter((h) => String(h.on ?? h.event) === 'DELETE');
    assert.ok(dels.length >= 2, `esperava override + default do DELETE na cadeia, achei ${dels.length}`);
    assert.ok(dels[0].handler?.__mavGraceHold, 'o primeiro handler de DELETE não é o grace-hold');
  });

  await check('subscribe real: containers criados e anotados na plataforma', async () => {
    for (const t of ['itg-due', 'itg-hold']) {
      await deployment.tx(priv(), (tx) => tx.subscribe(t, {}));
      const platform = require('../../mtx/sidecar/lib/platform.js');
      const now = new Date().toISOString();
      await platform.upsertOnSubscribe(db, { tenantId: t, subdomain: t, now });
      await platform.markActive(db, t, now);
    }
    const tenants = await deployment.tx(priv(), (tx) => tx.getTenants());
    assert.ok(tenants.includes('itg-due') && tenants.includes('itg-hold'),
      `containers ausentes após subscribe: ${JSON.stringify(tenants)}`);
  });

  await check('unsubscribe via serviço real: INACTIVE mas container SOBREVIVE (grace)', async () => {
    for (const t of ['itg-due', 'itg-hold']) {
      await provisioning.tx(priv(), (tx) => tx.send('DELETE', 'tenant', { subscribedTenantId: t }));
    }
    const rows = await db.run(
      `SELECT tenantId AS "tenantId", status AS "status", unsubscribedAt AS "unsubscribedAt"
         FROM mav_context_platform_Tenants ORDER BY tenantId`);
    assert.deepStrictEqual(rows.map((r) => r.status), ['INACTIVE', 'INACTIVE']);
    assert.ok(rows.every((r) => r.unsubscribedAt), 'unsubscribedAt não marcado');
    const tenants = await deployment.tx(priv(), (tx) => tx.getTenants());
    assert.ok(tenants.includes('itg-due') && tenants.includes('itg-hold'),
      'container deletado no unsubscribe — a grace foi furada (M1 real)');
  });

  await check('purge-sweep real: só a grace vencida perde o container', async () => {
    const old = new Date(Date.now() - 40 * DAY).toISOString();
    await db.run(`UPDATE mav_context_platform_Tenants SET unsubscribedAt = ? WHERE tenantId = ?`, [old, 'itg-due']);
    const res = await lifecycle.purgeSweep({ deployment, db, cds, logger: { info: () => {}, warn: () => {} } });
    assert.strictEqual(res.inactive, 2, `esperava 2 INACTIVE, veio ${res.inactive}`);
    assert.strictEqual(res.purged, 1, `esperava 1 purga, veio ${res.purged}`);
    const tenants = await deployment.tx(priv(), (tx) => tx.getTenants());
    assert.ok(!tenants.includes('itg-due'), 'container vencido não foi deletado (M2 real)');
    assert.ok(tenants.includes('itg-hold'), 'container dentro da grace foi deletado');
    const rows = await db.run(
      `SELECT tenantId AS "tenantId", status AS "status" FROM mav_context_platform_Tenants ORDER BY tenantId`);
    assert.deepStrictEqual(rows.map((r) => ({ tenantId: r.tenantId, status: r.status })), [
      { tenantId: 'itg-due', status: 'PURGED' },
      { tenantId: 'itg-hold', status: 'INACTIVE' },
    ]);
    const log = await db.run(
      `SELECT step AS "step", status AS "status" FROM mav_context_platform_ProvisioningLog WHERE tenant = 'itg-due' ORDER BY "AT"`);
    assert.ok(log.some((l) => l.step === 'container-purged' && l.status === 'OK'), 'log de purga ausente');
  });

  await check('expurgo apaga TenantSettings e a reassinatura NÃO herda override (DT-CTX-PURGE-SETTINGS-01)', async () => {
    // Override em DOIS tenants: o que vai ser purgado e o que está na grace.
    // Sem o segundo, um DELETE largo demais passaria despercebido.
    // O de controle leva grace LONGA de propósito: com 0 ele venceria junto e
    // o caso não distinguiria "apagou o certo" de "apagou tudo".
    for (const [t, grace] of [['itg-due', '0'], ['itg-hold', '365']]) {
      await db.run(
        `INSERT INTO mav_context_platform_TenantSettings (tenant_tenantId, paramName, paramValue) VALUES (?, ?, ?)`,
        [t, 'PURGE_GRACE_DAYS', grace]);
    }
    const contaSettings = async (t) => Number((await db.run(
      `SELECT COUNT(*) AS "n" FROM mav_context_platform_TenantSettings WHERE tenant_tenantId = ?`, [t]))?.[0]?.n);
    assert.strictEqual(await contaSettings('itg-due'), 1, 'setup: o override do tenant a purgar não foi semeado');

    const old = new Date(Date.now() - 40 * DAY).toISOString();
    await db.run(`UPDATE mav_context_platform_Tenants SET status = 'INACTIVE', unsubscribedAt = ? WHERE tenantId = ?`, [old, 'itg-due']);
    await lifecycle.purgeSweep({ deployment, db, cds, logger: { info: () => {}, warn: () => {} } });

    assert.strictEqual(await contaSettings('itg-due'), 0,
      'o expurgo deixou o override para trás — reassinar herdaria decisão de outra assinatura');
    assert.strictEqual(await contaSettings('itg-hold'), 1,
      'o expurgo apagou o override de um tenant que NÃO foi purgado (DELETE largo demais)');

    // Ciclo fechado: reassinar o mesmo tenantId nasce sem override herdado.
    const now = new Date().toISOString();
    const platform = require('../../mtx/sidecar/lib/platform.js');
    await platform.upsertOnSubscribe(db, { tenantId: 'itg-due', subdomain: 'itg-due', now });
    assert.strictEqual(await contaSettings('itg-due'), 0, 'a reassinatura ressuscitou o override antigo');
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
