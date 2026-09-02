#!/usr/bin/env node
'use strict';

// TC-ADM-1..6, 9, 10 — a superfície de administração do tenant (ADMIN_CONSUMO)
// contra o SERVIÇO REAL (cds.test, perfil test/sqlite; contrato 0/42/FAIL):
// `setTenantParameter`/`listTenantParameters` com os 3 papéis, ordem de guarda,
// fail-closed, fronteira de tenant e os papéis das actions de arquivo.
//
// DUBLAGEM DO PROVIDER (decidida aqui, sem precedente limpo nas suítes de
// integração — as demais usam o reader real, que sem binding é fail-open):
// esta suíte precisa OBSERVAR a escrita (`writeTenantSetting`) e alternar
// disponibilidade, então o módulo `srv/lib/platform-reader.js` é substituído
// VIA require.cache ANTES do boot — o handler o resolve preguiçosamente
// (`require('./lib/platform-reader').createPlatformReader`, srv/service.js) e
// outros consumidores (credit/tenant-plan/archive/push) o carregam no boot;
// trocar `exports` na entrada do cache intercepta TODOS pelo mesmo caminho.
// O dublê emula o contrato MEDIDO do reader real: leitura fail-open ([]/null),
// escrita FAIL-CLOSED com `e.code='platform_unavailable'`.
//
// Mutações que a bateria discrimina (tabela da ETAPA 4 do PROMPT):
//   M1 comentar `isClientWritable` no handler                → TC-ADM-3
//   M2 `validateSetting` vira passthrough no handler         → TC-ADM-4
//   M4 handler aceitando `tenant` do payload                 → TC-ADM-6
//   M5 `setArchiveMode` de volta para `Admin`                → TC-ADM-10
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

// ── Dublê do platform-reader (ANTES de qualquer módulo do srv carregar) ──────
const READER_PATH = require.resolve('../../srv/lib/platform-reader.js');
const realReader = require(READER_PATH);   // load sem efeito colateral; cria a entrada no cache

/** Estado compartilhado do provider dublado — os casos o inspecionam e alternam. */
const plataforma = {
  available: true,
  writes: [],               // {tenantId, name, value} — TODA escrita aceita passa aqui
  settings: new Map(),      // tenantId -> Map(paramName -> paramValue)
  planPorTenant: new Map(), // tenantId -> plan (ausente = STANDARD)
};
const settingsDe = (t) => {
  if (!plataforma.settings.has(t)) plataforma.settings.set(t, new Map());
  return plataforma.settings.get(t);
};

require.cache[READER_PATH].exports = {
  ...realReader,
  createPlatformReader: () => ({
    isAvailable: () => plataforma.available,
    async readTenant(tenantId) {
      if (!plataforma.available || !tenantId) return null;
      return { tenantId, subdomain: 'sub-teste', plan: plataforma.planPorTenant.get(tenantId) || 'STANDARD', status: 'ACTIVE' };
    },
    async readCreditGrants(tenantId) { return plataforma.available && tenantId ? [] : null; },
    async listActiveTenants() { return []; },
    async listTenantSettings(tenantId) {
      if (!plataforma.available || !tenantId) return [];   // leitura fail-open, como o real
      return [...settingsDe(tenantId).entries()].map(([paramName, paramValue]) => ({ paramName, paramValue }));
    },
    async writeTenantSetting(tenantId, name, value) {
      if (!plataforma.available) {
        // Contrato do real (srv/lib/platform-reader.js): fail-closed TIPADO.
        const e = new Error('platform database binding is not available — the setting was NOT written');
        e.code = 'platform_unavailable';
        e.status = 503;
        throw e;
      }
      if (!tenantId || !name) throw new Error('writeTenantSetting: tenantId e name obrigatórios');
      plataforma.writes.push({ tenantId, name, value: String(value) });
      settingsDe(tenantId).set(name, String(value));
    },
    close() {},
  }),
};

const { REGISTRY, TIER_DEFAULTS } = require('../../srv/lib/tenant-settings-registry.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Devolve o erro da rejeição esperada (null = a chamada teve sucesso). */
async function falha(promise) {
  try { await promise; } catch (e) { return e; }
  return null;
}
const codeDe = (e) => String(e?.code ?? e?.error?.code ?? e?.reason?.code ?? '');
const is403 = (e) => Number(e?.code) === 403 || /403|forbidden/i.test(`${codeDe(e)} ${e?.message}`);

(async () => {
  const cds = require('@sap/cds');
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
    ]);
  } catch (e) {
    say(`SKIP: MainService não bootável localmente via cds.test — ${e.message}`);
    process.exit(42);
  }

  const srv = await cds.connect.to('MainService');

  // Transação do SERVIÇO com papel + tenant do CONTEXTO — nunca cds.tx direto
  // (passaria por cima dos guards, falso verde em toda rejeição).
  const como = (roles, tenant) => (fn) =>
    srv.tx({ user: new cds.User({ id: `${roles[roles.length - 1].toLowerCase()}@teste`, roles }), tenant }, fn);
  const viewer = (t) => como(['Viewer'], t);
  const admin = (t) => como(['Viewer', 'Admin'], t);
  const tenantAdmin = (t) => como(['Viewer', 'TenantAdmin'], t);

  // ── TC-ADM-1 — happy path do teto ────────────────────────────────────────
  await check('TC-ADM-1: TenantAdmin grava CREDIT_MONTHLY_CAP=500 → 200; resposta é a linha RE-LIDA (OVERRIDE/500)', async () => {
    const antes = plataforma.writes.length;
    const r = await tenantAdmin('t-adm1')((tx) => tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: '500' }));
    assert.ok(r, 'a action não devolveu a linha');
    assert.strictEqual(r.name, 'CREDIT_MONTHLY_CAP');
    assert.strictEqual(r.source, 'OVERRIDE', `a resposta tem de refletir a linha RE-LIDA — veio source '${r.source}'`);
    assert.strictEqual(Number(r.effective), 500, `effective deveria ser 500 — veio ${r.effective}`);
    assert.strictEqual(String(r.value), '500', 'o override cru deveria estar na resposta');
    assert.strictEqual(!!r.clientWritable, true);
    // E a escrita chegou ao ponto único, para o tenant do CONTEXTO.
    assert.strictEqual(plataforma.writes.length, antes + 1, 'a action respondeu sucesso SEM escrever no provider');
    assert.deepStrictEqual(plataforma.writes.at(-1), { tenantId: 't-adm1', name: 'CREDIT_MONTHLY_CAP', value: '500' });
  });

  // ── TC-ADM-2 — guard de papel ────────────────────────────────────────────
  await check('TC-ADM-2: Viewer e Admin → 403 na action (só TenantAdmin escreve); nada escrito', async () => {
    const antes = plataforma.writes.length;
    for (const [rotulo, ator] of [['Viewer', viewer('t-adm2')], ['Admin', admin('t-adm2')]]) {
      const e = await falha(ator((tx) => tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: '10' })));
      assert.ok(e, `${rotulo} executou setTenantParameter sem TenantAdmin`);
      assert.ok(is403(e), `${rotulo}: esperava 403 de papel — veio '${codeDe(e)}': ${e.message}`);
    }
    assert.strictEqual(plataforma.writes.length, antes, 'houve escrita apesar do 403');
  });

  // ── TC-ADM-3 [M1] — allowlist clientWritable ─────────────────────────────
  await check('TC-ADM-3: chave não-writable (RETENTION_EVENTS_DAYS) → 403 setting_not_client_writable; NADA escrito', async () => {
    const antes = plataforma.writes.length;
    const e = await falha(tenantAdmin('t-adm3')((tx) => tx.send('setTenantParameter', { name: 'RETENTION_EVENTS_DAYS', value: '90' })));
    assert.ok(e, 'a action aceitou chave fora da allowlist clientWritable');
    assert.strictEqual(codeDe(e), 'setting_not_client_writable', `veio '${codeDe(e)}': ${e.message}`);
    // O stub prova que a recusa veio ANTES de qualquer escrita.
    assert.strictEqual(plataforma.writes.length, antes, 'o provider recebeu escrita de chave não-writable');
    assert.ok(!settingsDe('t-adm3').has('RETENTION_EVENTS_DAYS'), 'a linha apareceu no provider dublado');
  });

  // ── TC-ADM-4 [M2] — faixa do registry ────────────────────────────────────
  await check('TC-ADM-4: -1 e 1000001 → 400 setting_out_of_range com a faixa NA MENSAGEM; nada escrito', async () => {
    const antes = plataforma.writes.length;
    for (const valor of ['-1', '1000001']) {
      const e = await falha(tenantAdmin('t-adm4')((tx) => tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: valor })));
      assert.ok(e, `valor ${valor} fora da faixa foi aceito`);
      assert.strictEqual(codeDe(e), 'setting_out_of_range', `valor ${valor}: veio '${codeDe(e)}': ${e.message}`);
      assert.ok(/0[–-]1000000/.test(e.message), `a faixa (0–1000000) não está na mensagem: ${e.message}`);
    }
    assert.strictEqual(plataforma.writes.length, antes, 'valor fora da faixa chegou ao provider');
  });

  // ── TC-ADM-5 — fail-closed da escrita ────────────────────────────────────
  await check('TC-ADM-5: sem binding de plataforma → 503 platform_unavailable; o stub prova que NADA foi escrito', async () => {
    const antes = plataforma.writes.length;
    plataforma.available = false;
    try {
      const e = await falha(tenantAdmin('t-adm5')((tx) => tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: '100' })));
      assert.ok(e, 'a action aceitou a escrita sem binding — fail-open indevido');
      assert.strictEqual(codeDe(e), 'platform_unavailable', `veio '${codeDe(e)}': ${e.message}`);
      assert.strictEqual(plataforma.writes.length, antes, 'o fail-closed registrou escrita mesmo assim');
    } finally {
      plataforma.available = true;
    }
  });

  // ── TC-ADM-6 [M4] — fronteira de tenant ──────────────────────────────────
  await check('TC-ADM-6: campo `tenant` estranho no payload é IGNORADO — a escrita vai para req.tenant', async () => {
    const antes = plataforma.writes.length;
    // O type da action NÃO tem parâmetro tenant; se o runtime recusar o campo
    // desconhecido, também serve (o payload não carrega tenant de jeito nenhum)
    // — mas em NENHUMA hipótese a escrita pode usar o tenant do payload.
    const e = await falha(tenantAdmin('t-adm6')((tx) =>
      tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: '123', tenant: 'tenant-do-mal' })));
    const escritas = plataforma.writes.slice(antes);
    assert.ok(!escritas.some((w) => w.tenantId === 'tenant-do-mal'),
      `a escrita usou o tenant do PAYLOAD: ${JSON.stringify(escritas)}`);
    if (!e) {
      assert.strictEqual(escritas.length, 1, `esperava exatamente 1 escrita — vieram ${escritas.length}`);
      assert.strictEqual(escritas[0].tenantId, 't-adm6',
        `a escrita não foi para o tenant do CONTEXTO: ${JSON.stringify(escritas)}`);
    } else {
      // Runtime recusou o campo desconhecido: prova pelo caminho limpo que o
      // contexto manda — e que nada nasceu no tenant forjado.
      await tenantAdmin('t-adm6')((tx) => tx.send('setTenantParameter', { name: 'CREDIT_MONTHLY_CAP', value: '123' }));
      assert.strictEqual(plataforma.writes.at(-1).tenantId, 't-adm6');
    }
    assert.ok(!plataforma.settings.has('tenant-do-mal'), 'nasceu linha no tenant forjado do payload');
  });

  // ── TC-ADM-9 — listagem completa com origem por chave ────────────────────
  await check('TC-ADM-9: listTenantParameters → TODAS as chaves do REGISTRY (contagem dinâmica) com source correto', async () => {
    const total = Object.keys(REGISTRY).length;
    // Anti-vacuidade: a lista cresceu para 10 chaves hoje (AI_MONTHLY_TOKEN_CAP);
    // NUNCA hardcode 9 — mas com menos de 10 a listagem regrediu.
    assert.ok(total >= 10, `registry com ${total} chaves (< 10) — cadê a AI_MONTHLY_TOKEN_CAP?`);
    settingsDe('t-adm9').set('CREDIT_MONTHLY_CAP', '777');   // override semeado no provider dublado

    const rows = await tenantAdmin('t-adm9')((tx) => tx.send('listTenantParameters'));
    assert.ok(Array.isArray(rows), `esperava array — veio ${typeof rows}`);
    assert.strictEqual(rows.length, total, `esperava ${total} chaves (Object.keys(REGISTRY).length) — vieram ${rows.length}`);
    assert.deepStrictEqual(new Set(rows.map((r) => r.name)), new Set(Object.keys(REGISTRY)),
      'o conjunto de nomes diverge do registry');

    const porNome = new Map(rows.map((r) => [r.name, r]));
    // OVERRIDE: a linha semeada, com o efetivo clampado do valor cru.
    const cap = porNome.get('CREDIT_MONTHLY_CAP');
    assert.strictEqual(cap.source, 'OVERRIDE', `CREDIT_MONTHLY_CAP com override deveria vir OVERRIDE — veio ${cap.source}`);
    assert.strictEqual(Number(cap.effective), 777);
    assert.strictEqual(String(cap.value), '777');
    // TIER: todas as chaves que o plan STANDARD sobrepõe.
    for (const k of Object.keys(TIER_DEFAULTS.STANDARD)) {
      assert.strictEqual(porNome.get(k).source, 'TIER', `${k} sem override deveria vir do TIER — veio ${porNome.get(k).source}`);
    }
    assert.strictEqual(Number(porNome.get('MAX_SOURCES').effective), 10, 'efetivo do TIER STANDARD não aplicado');
    // DEFAULT: sem override e sem entrada no tier.
    const pg = porNome.get('PURGE_GRACE_DAYS');
    assert.strictEqual(pg.source, 'DEFAULT');
    assert.strictEqual(Number(pg.effective), 30);
    assert.ok(pg.value === null || pg.value === undefined, `sem linha o value é nulo — veio ${JSON.stringify(pg.value)}`);
    // Faixa presente em TODAS e flag coerente com a allowlist: os DOIS tetos
    // do cliente (coerência A×B da revisão adversarial de 2026-09-02 — o 429
    // de teto de IA manda ajustar AI_MONTHLY_TOKEN_CAP pela mesma superfície).
    for (const r of rows) assert.ok(Number.isInteger(r.min) && Number.isInteger(r.max), `faixa ausente em ${r.name}`);
    assert.deepStrictEqual(rows.filter((r) => r.clientWritable).map((r) => r.name).sort(),
      ['AI_MONTHLY_TOKEN_CAP', 'CREDIT_MONTHLY_CAP'],
      'clientWritable divergiu da allowlist (os dois tetos do cliente)');
  });

  // ── TC-ADM-10 [M5] — papéis das actions de arquivo ───────────────────────
  await check('TC-ADM-10: setArchiveMode — Admin puro → 403; TenantAdmin atravessa a porta de papel (nunca 403)', async () => {
    // Admin (sem TenantAdmin): barrado NA PORTA — a mutação M5 (voltar a
    // exigir Admin) faz este ator passar e o caso reprovar.
    const e1 = await falha(admin('t-adm10')((tx) => tx.send('setArchiveMode', { mode: 'PROVIDER' })));
    assert.ok(e1, 'Admin sem TenantAdmin executou setArchiveMode');
    assert.ok(is403(e1), `esperava 403 de papel — veio '${codeDe(e1)}': ${e1.message}`);

    // TenantAdmin: o corpo pode até recusar por outra razão (400/422) — o que
    // este caso PROÍBE é 403 de papel.
    let resultado = null;
    const e2 = await falha((async () => {
      resultado = await tenantAdmin('t-adm10')((tx) => tx.send('setArchiveMode', { mode: 'PROVIDER' }));
    })());
    if (e2) assert.ok(!is403(e2), `TenantAdmin barrado na porta de papel: '${codeDe(e2)}': ${e2.message}`);
    else assert.strictEqual(resultado && resultado.mode, 'PROVIDER', `setArchiveMode não devolveu a linha: ${JSON.stringify(resultado)}`);
  });

  // Anti-vacuidade da suíte: caso removido/engolido tem de derrubar o exit code.
  const CASOS_ESPERADOS = 8;
  const executados = passed + failures;
  if (executados !== CASOS_ESPERADOS) {
    failures++;
    say(`FAIL  anti-vacuidade: ${executados} caso(s) executados, esperados ${CASOS_ESPERADOS}`);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
