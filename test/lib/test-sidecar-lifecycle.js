#!/usr/bin/env node
'use strict';

// TC-F1-7/8 — unit dos hooks de ciclo de vida do sidecar (contrato 0/42/FAIL).
//
// Discriminadores das mutações do PROMPT (ETAPA 3):
//   M1 (comentar o override do DELETE)   → 'M1: override registrado à frente…' FALHA
//   M2 (comentar o call site da deleção) → 'M2: sweep purga vencida…' FALHA
// Paridades: os espelhos do sidecar (derivePrefix, grace default) NUNCA podem
// divergir de srv/lib/* — o build torna os dois runtimes independentes.

const assert = require('node:assert');
const platform = require('../../mtx/sidecar/lib/platform.js');
const lifecycle = require('../../mtx/sidecar/lib/lifecycle.js');
const { deriveTenantIdentifiers } = require('../../srv/lib/tenant-identifiers.js');
const { defaultsForTier } = require('../../srv/lib/tenant-settings-registry.js');

// ── Stubs ────────────────────────────────────────────────────────────────────
function fakeDb(selects = []) {
  // selects: [{ needle, rows }] — primeiro needle contido no SQL responde.
  const calls = [];
  return {
    calls,
    async run(sql, params = []) {
      calls.push({ sql: String(sql), params });
      if (/^\s*SELECT/i.test(String(sql))) {
        const hit = selects.find((s) => String(sql).includes(s.needle));
        return hit ? (typeof hit.rows === 'function' ? hit.rows(params) : hit.rows) : [];
      }
      return { changes: 1 };
    },
  };
}

function fakeProvisioning() {
  const on = []; const after = []; const callbacks = [];
  return {
    on: (ev, ent, h) => on.push({ ev, ent, h, prepended: false }),
    after: (ev, ent, h) => after.push({ ev, ent, h }),
    prepend(fn) {
      const rec = [];
      fn({ on: (ev, ent, h) => rec.push({ ev, ent, h, prepended: true }) });
      on.unshift(...rec);
    },
    async _sendCallback(status, message) { callbacks.push({ status, message }); },
    _on: on, _after: after, _callbacks: callbacks,
  };
}

function fakeDeployment({ failFor = {}, tenants = [] } = {}) {
  const unsubscribed = []; const after = [];
  return {
    unsubscribed, _after: after,
    after: (ev, h) => after.push({ ev, h }),
    tx(_ctx, fn) {
      return fn({
        getTenants: async () => tenants,
        unsubscribe: async (t) => {
          if (failFor[t]) { const e = new Error(failFor[t].msg ?? 'boom'); e.statusCode = failFor[t].statusCode; throw e; }
          unsubscribed.push(t);
        },
      });
    },
  };
}

const silent = { info: () => {}, warn: () => {} };
const fakeCds = { User: { Privileged: class Privileged {} } };
const DAY = 24 * 60 * 60 * 1000;

// ── Suíte (async-aware) ──────────────────────────────────────────────────────
const checks = [];
function check(name, fn) { checks.push({ name, fn }); }

check('paridade: derivePrefix do sidecar ≡ deriveTenantIdentifiers do srv', () => {
  for (const zid of ['85ff9c61-55c3-4ce7-9ba3-adc5fa77aff7', 'tenant-x', 'abc']) {
    assert.strictEqual(platform.derivePrefix(zid), deriveTenantIdentifiers(zid).storagePrefix);
  }
});

check('paridade: grace default do sidecar ≡ registry (FREE)', () => {
  assert.strictEqual(String(platform.DEFAULT_PURGE_GRACE_DAYS), defaultsForTier('FREE').PURGE_GRACE_DAYS);
});

check('graceDaysFor: override > env > default; inválidos ignorados', () => {
  assert.strictEqual(lifecycle.graceDaysFor('7', {}), 7);
  assert.strictEqual(lifecycle.graceDaysFor('0', {}), 0);
  assert.strictEqual(lifecycle.graceDaysFor(undefined, {}), 30);
  assert.strictEqual(lifecycle.graceDaysFor('abc', {}), 30);
  assert.strictEqual(lifecycle.graceDaysFor('999', {}), 30);
  assert.strictEqual(lifecycle.graceDaysFor(undefined, { PURGE_GRACE_DAYS_DEFAULT: '2' }), 2);
  assert.strictEqual(lifecycle.graceDaysFor('5', { PURGE_GRACE_DAYS_DEFAULT: '2' }), 5);
});

check('isPurgeDue: fronteira exata da grace', () => {
  const now = Date.parse('2026-08-07T00:00:00Z');
  const at = (days) => new Date(now - days * DAY).toISOString();
  assert.strictEqual(lifecycle.isPurgeDue(at(31), 30, now), true);
  assert.strictEqual(lifecycle.isPurgeDue(at(30), 30, now), true);
  assert.strictEqual(lifecycle.isPurgeDue(at(29), 30, now), false);
  assert.strictEqual(lifecycle.isPurgeDue(at(0.5), 0, now), true);
  assert.strictEqual(lifecycle.isPurgeDue(null, 0, now), false);
  assert.strictEqual(lifecycle.isPurgeDue('lixo', 0, now), false);
});

check('M1: override registrado à frente do default e SEM deleção de container', async () => {
  const provisioning = fakeProvisioning();
  provisioning.on('DELETE', 'tenant', async () => { throw new Error('default do mtxs rodou — grace furada'); });
  const deployment = fakeDeployment();
  const db = fakeDb();
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent, callbackDelayMs: 0 });

  const first = provisioning._on.find((h) => h.ev === 'DELETE' && h.ent === 'tenant');
  assert.ok(first?.prepended && first.h.__mavGraceHold, 'override do DELETE não está à frente do default');

  await first.h({ data: { subscribedTenantId: 'tz-1' } });
  const upd = db.calls.find((c) => /SET status = 'INACTIVE'/.test(c.sql));
  assert.ok(upd, 'markUnsubscribed não emitiu UPDATE→INACTIVE');
  assert.ok(upd.params.includes('tz-1'), 'tenant não foi bindado por placeholder');
  assert.strictEqual(deployment.unsubscribed.length, 0, 'container foi deletado no unsubscribe — grace furada');
  assert.strictEqual(provisioning._callbacks.length, 0, 'callback saiu ANTES da resposta do DELETE (corrida F17)');
  await new Promise((r) => setTimeout(r, 10)); // pós-resposta: o timer dispara
  assert.deepStrictEqual(provisioning._callbacks.at(-1)?.status, 'SUCCEEDED', 'callback assíncrono ao registry não foi enviado');
});

check('override do DELETE: falha de plataforma → propaga SEM callback (o não-2xx sinaliza)', async () => {
  const provisioning = fakeProvisioning();
  const deployment = fakeDeployment();
  const db = { calls: [], async run() { throw new Error('hdi indisponível'); } };
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent, callbackDelayMs: 0 });
  const first = provisioning._on.find((h) => h.ev === 'DELETE' && h.ent === 'tenant');
  await assert.rejects(() => first.h({ data: { subscribedTenantId: 'tz-9' } }), /hdi indisponível/);
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(provisioning._callbacks.length, 0, 'não pode haver callback em falha — a resposta HTTP é o sinal');
});

check('subscribe: upsert ONBOARDING + log idempotente; falha de anotação NÃO derruba a assinatura', async () => {
  const provisioning = fakeProvisioning();
  const deployment = fakeDeployment();
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent });

  const after = provisioning._after.find((h) => h.ev === 'UPDATE' && h.ent === 'tenant');
  await after.h(null, { data: { subscribedTenantId: 'tz-2', subscribedSubdomain: 'acme' } });
  const ins = db.calls.find((c) => /INSERT INTO mav_context_platform_Tenants/.test(c.sql));
  assert.ok(ins, 'INSERT do tenant não emitido');
  assert.ok(ins.params.includes('tz-2') && ins.params.includes('acme'));
  assert.ok(ins.params.includes(platform.derivePrefix('tz-2')), 'storagePrefix não derivado no insert');

  // Falha de ANOTAÇÃO não derruba a assinatura; falha da CRIAÇÃO DA LINHA
  // derruba (A12), e são coisas diferentes — este db separa as duas: o
  // `Tenants` grava, o `ProvisioningLog` não.
  const dbBroken = {
    async run(sql, ...r) {
      if (/ProvisioningLog/i.test(String(sql))) throw new Error('plataforma fora');
      return /^s*SELECT/i.test(String(sql)) ? [] : { changes: 1 };
    },
  };
  const p2 = fakeProvisioning();
  lifecycle.registerHooks({ provisioning: p2, deployment: fakeDeployment(), db: dbBroken, logger: silent });
  const after2 = p2._after.find((h) => h.ev === 'UPDATE' && h.ent === 'tenant');
  await after2.h(null, { data: { subscribedTenantId: 'tz-3', subscribedSubdomain: 'x' } }); // não pode lançar
});

check('fluxo síncrono: container já presente no subscribe ⇒ ACTIVE imediato', async () => {
  const provisioning = fakeProvisioning();
  const deployment = fakeDeployment({ tenants: ['tz-sync'] });
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent });
  const after = provisioning._after.find((h) => h.ev === 'UPDATE' && h.ent === 'tenant');
  await after.h(null, { data: { subscribedTenantId: 'tz-sync', subscribedSubdomain: 's' } });
  assert.ok(db.calls.some((c) => /SET status = 'ACTIVE'/.test(c.sql) && c.params.includes('tz-sync')),
    'subscribe com container presente não promoveu a ACTIVE');
});

check('fluxo assíncrono: container ausente no subscribe ⇒ permanece ONBOARDING', async () => {
  const provisioning = fakeProvisioning();
  const deployment = fakeDeployment({ tenants: [] });
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent });
  const after = provisioning._after.find((h) => h.ev === 'UPDATE' && h.ent === 'tenant');
  await after.h(null, { data: { subscribedTenantId: 'tz-async', subscribedSubdomain: 's' } });
  assert.ok(!db.calls.some((c) => /SET status = 'ACTIVE'/.test(c.sql)),
    'promoveu a ACTIVE sem container deployado');
});

check('container deployado → ACTIVE (e t0 é ignorado)', async () => {
  const provisioning = fakeProvisioning();
  const deployment = fakeDeployment();
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  lifecycle.registerHooks({ provisioning, deployment, db, logger: silent });
  const sub = deployment._after.find((h) => h.ev === 'subscribe');
  await sub.h(null, { data: { tenant: 'tz-4' } });
  assert.ok(db.calls.some((c) => /SET status = 'ACTIVE'/.test(c.sql) && c.params.includes('tz-4')));
  const before = db.calls.length;
  await sub.h(null, { data: { tenant: 't0' } });
  assert.strictEqual(db.calls.length, before, 't0 não pode gerar anotação de produto');
});

check('M2: sweep purga vencida via DeploymentService e poupa dentro da grace', async () => {
  const now = Date.now();
  const rows = [
    { tenantId: 'tz-due', unsubscribedAt: new Date(now - 31 * DAY).toISOString(), graceOverride: null },
    { tenantId: 'tz-hold', unsubscribedAt: new Date(now - 29 * DAY).toISOString(), graceOverride: null },
    { tenantId: 'tz-ovr', unsubscribedAt: new Date(now - 1 * DAY).toISOString(), graceOverride: '0' },
  ];
  const db = fakeDb([{ needle: "t.status = 'INACTIVE'", rows }, { needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  const deployment = fakeDeployment();
  const res = await lifecycle.purgeSweep({ deployment, db, cds: fakeCds, nowMs: now, logger: silent });
  assert.deepStrictEqual(deployment.unsubscribed.sort(), ['tz-due', 'tz-ovr'], 'deleção via mtxs divergiu do vencimento');
  assert.strictEqual(res.purged, 2);
  const purgedSql = db.calls.filter((c) => /SET status = 'PURGED'/.test(c.sql));
  assert.strictEqual(purgedSql.length, 2);
  assert.ok(!purgedSql.some((c) => c.params.includes('tz-hold')), 'tenant dentro da grace foi purgado');
});

check('sweep: 404 = container já ausente → PURGED; erro real → FAILED e sem PURGED', async () => {
  const now = Date.now();
  const rows = [
    { tenantId: 'tz-404', unsubscribedAt: new Date(now - 40 * DAY).toISOString(), graceOverride: null },
    { tenantId: 'tz-err', unsubscribedAt: new Date(now - 40 * DAY).toISOString(), graceOverride: null },
  ];
  const db = fakeDb([{ needle: "t.status = 'INACTIVE'", rows }, { needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  const deployment = fakeDeployment({ failFor: { 'tz-404': { statusCode: 404 }, 'tz-err': { msg: 'sm caiu' } } });
  const res = await lifecycle.purgeSweep({ deployment, db, cds: fakeCds, nowMs: now, logger: silent });
  assert.strictEqual(res.purged, 1);
  const purged = db.calls.filter((c) => /SET status = 'PURGED'/.test(c.sql));
  assert.ok(purged.some((c) => c.params.includes('tz-404')) && !purged.some((c) => c.params.includes('tz-err')));
  assert.ok(db.calls.some((c) => /INSERT INTO mav_context_platform_ProvisioningLog/.test(c.sql) && c.params.includes('FAILED')));
});

check('higiene SQL: nenhum valor de tenant interpolado em string (sempre placeholder)', async () => {
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 0 }] }]);
  await platform.upsertOnSubscribe(db, { tenantId: "tz'; DROP TABLE x;--", subdomain: 's', now: 'T' });
  await platform.markUnsubscribed(db, "tz'; --", 'T');
  await platform.log(db, "tz'--", 'step', 'FAILED', "d'etail", 'T');
  for (const c of db.calls) assert.ok(!/tz'/.test(c.sql), `valor vazou para o SQL: ${c.sql}`);
});

check('log idempotente por passo: OK repetido não insere; FAILED sempre insere', async () => {
  const db1 = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 1 }] }]);
  assert.deepStrictEqual(await platform.log(db1, 't', 's', 'OK', null, 'T'), { inserted: false });
  const db2 = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 1 }] }]);
  assert.deepStrictEqual(await platform.log(db2, 't', 's', 'FAILED', 'e', 'T'), { inserted: true });
});

check('re-subscribe dentro da grace: UPDATE reativa e limpa unsubscribedAt', async () => {
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 1 }] }]);
  const r = await platform.upsertOnSubscribe(db, { tenantId: 'tz-5', subdomain: 'novo', now: 'T' });
  assert.strictEqual(r.existed, true);
  const upd = db.calls.find((c) => /unsubscribedAt = NULL/.test(c.sql));
  assert.ok(upd && /status = 'ONBOARDING'/.test(upd.sql), 're-subscribe não reativou a linha');
});

// ══ ONDA 3.3 — provisionamento: a linha que não pode faltar e a trilha ══════

check('TC-AJ-SID-2: passo que CARREGA VALOR registra cada ocorrência (A73)', async () => {
  // A dedupe por (tenant, passo, OK) é certa para passo IDEMPOTENTE — "o
  // container foi criado" não precisa de duas linhas. Para `plan-changed` ela
  // é errada: da SEGUNDA mudança de plano em diante nada é registrado, e a
  // trilha de provisionamento passa a mentir sobre o histórico comercial do
  // assinante, que é justamente o que ela existe para guardar.
  const db = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 1 }] }]);   // já existe um OK deste passo
  const r = await platform.log(db, 't-a73', 'plan-changed', 'OK', JSON.stringify({ from: 'FREE', to: 'STANDARD' }), 'T');
  assert.strictEqual(r.inserted, true,
    'a 2ª mudança de plano não foi registrada — a dedupe cega apagou a história do assinante');

  // Par legítimo: passo IDEMPOTENTE continua deduplicado.
  const db2 = fakeDb([{ needle: 'COUNT(*)', rows: [{ n: 1 }] }]);
  assert.deepStrictEqual(await platform.log(db2, 't-a73', 'container-created', 'OK', null, 'T'), { inserted: false },
    'passo idempotente deixou de ser deduplicado');
});

check('TC-AJ-SID-1: subscribe cuja criação da linha falha NÃO deixa o tenant ACTIVE sem `Tenants` (A12)', async () => {
  // `upsertOnSubscribe` roda dentro do `annotate`, que engole a falha com
  // `logger.warn`. A assinatura segue ACTIVE na plataforma **sem linha em
  // Tenants**: nenhum job é agendado para ela, a porta push responde 404 e
  // `markUnsubscribed` atualiza zero linhas sem lançar. O tenant existe para o
  // cockpit e não existe para o produto.
  const original = platform.upsertOnSubscribe;
  platform.upsertOnSubscribe = async () => { throw new Error('container do tenant indisponível'); };
  try {
    const prov = fakeProvisioning();
    const db = fakeDb();
    const avisos = [];
    lifecycle.registerHooks({
      provisioning: prov, deployment: fakeDeployment(), db,
      logger: { warn: (...a) => avisos.push(a.join(' ')), info: () => {}, error: () => {} },
    });
    const handler = prov._after.find((h) => h.ev === 'UPDATE' && h.ent === 'tenant');
    assert.ok(handler, 'fixture: o handler de subscribe não foi registrado');

    let subiu = false;
    try {
      await handler.h(null, { data: { subscribedTenantId: 't-a12', subscribedSubdomain: 'sub-a12' } });
    } catch { subiu = true; }

    assert.ok(subiu,
      `a falha de criação da linha foi ENGOLIDA (avisos: ${JSON.stringify(avisos)}) — o tenant fica ACTIVE sem linha em Tenants`);
  } finally {
    platform.upsertOnSubscribe = original;
  }
});

(async () => {
  let failures = 0;
  let passed = 0;
  for (const { name, fn } of checks) {
    try { await fn(); passed++; console.log(`  ok  ${name}`); }
    catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})();
