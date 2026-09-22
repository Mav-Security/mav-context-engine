#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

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

// ── Dublê de `destinations` (A145): o handler o resolve por `require` tardio,
// então trocar `exports` no cache alcança as duas actions do caso.
const DEST_PATH = require.resolve('../../srv/lib/destinations.js');
const realDest = require(DEST_PATH);
const destinos = { modo: 'real' };   // 'real' | 'defeito' | 'tipado'
const lancaConformeModo = () => {
  if (destinos.modo === 'defeito') {
    // Defeito de PROGRAMAÇÃO: sem `code`/`status`, é o que distingue o caso.
    return null.qualquerCoisa;   // TypeError
  }
  if (destinos.modo === 'tipado') {
    const e = new Error('destination não resolvida');
    e.code = 'destination_not_found';
    e.status = 404;
    throw e;
  }
  return undefined;
};
require.cache[DEST_PATH].exports = {
  ...realDest,
  async listSourceCandidates(...args) {
    lancaConformeModo();
    return realDest.listSourceCandidates(...args);
  },
  async checkSourceDestination(...args) {
    lancaConformeModo();
    return realDest.checkSourceDestination(...args);
  },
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
  // ══ ONDA 3.2 — o que o serviço diz × o que ele faz ═══════════════════════

  await check('TC-AJ-SVC-7: plano fora do catálogo — listagem e guarda dizem a MESMA coisa (A76)', async () => {
    // `listTenantParameters` normaliza plano desconhecido para FREE por conta
    // própria, enquanto as guardas de escrita leem `limitsFor`, que devolve
    // `{ conhecido: false, maxSources: null, minScanMinutes: 0 }`. A tela mostra
    // um limite e a escrita aplica outro — e o cliente descobre pela recusa.
    const tenantPlan = require('../../srv/lib/tenant-plan.js');
    plataforma.planPorTenant.set('t-a76', 'PLANO-QUE-NAO-EXISTE');

    const limites = await tenantPlan.limitsFor('t-a76', { logger: { info: () => {}, warn: () => {} } });
    const rows = await tenantAdmin('t-a76')((tx) => tx.send('listTenantParameters'));
    const porNome = new Map(rows.map((r) => [r.name, r]));

    const maxSources = porNome.get('MAX_SOURCES');
    const minScan = porNome.get('MIN_SCAN_MINUTES');
    assert.ok(maxSources && minScan, 'fixture: as duas chaves precisam estar no registry');

    if (limites.maxSources === null || limites.maxSources === undefined) {
      assert.ok(maxSources.effective === null || maxSources.effective === undefined,
        `a listagem afirma MAX_SOURCES=${maxSources.effective} para um plano que limitsFor não conhece (maxSources=${limites.maxSources})`);
    } else {
      assert.strictEqual(Number(maxSources.effective), Number(limites.maxSources));
    }
    assert.strictEqual(Number(minScan.effective), Number(limites.minScanMinutes),
      `listagem diz MIN_SCAN_MINUTES=${minScan.effective}, a guarda aplica ${limites.minScanMinutes}`);
  });

  await check('TC-AJ-SVC-2: PATCH {connectorType:null} NÃO apaga o pin do SCAN (A35)', async () => {
    // A guarda do before recusa tipo PREENCHIDO incompatível, mas `null` e `''`
    // passam — e o pin só é regravado onde `connectorType` é nulo, então uma
    // fonte push perde o regime e a porta fica sem dono.
    const db = await cds.connect.to('db');
    const S = 'mav.context.Sources';
    const ID = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into(S).entries({ ID, connectorType: 'S4_EVENTS', enabled: true }));

    for (const valor of [null, '']) {
      let recusou = false;
      try {
        await admin('t-a35')((tx) => tx.run(cds.ql.UPDATE('MainService.Sources').set({ connectorType: valor }).where({ ID })));
      } catch { recusou = true; }
      const depois = await db.run(cds.ql.SELECT.one.from(S).columns('connectorType').where({ ID }));
      assert.ok(recusou || depois.connectorType === 'S4_EVENTS',
        `PATCH {connectorType: ${JSON.stringify(valor)}} apagou o pin — a fonte ficou sem regime (${JSON.stringify(depois.connectorType)})`);
    }

    // Par legítimo: trocar por outro tipo conhecido continua aceito.
    await admin('t-a35')((tx) => tx.run(cds.ql.UPDATE('MainService.Sources').set({ connectorType: 'S4_EVENTS' }).where({ ID })));
  });

  await check('TC-AJ-SVC-3: PATCH de Admin NÃO grava estado de executor (A36)', async () => {
    // `scanWatermarkTo`, `archiveWatermarkTo` e o orçamento de API são estado
    // que os executores escrevem sob anti-retrocesso no WHERE. Pelo PATCH eles
    // entram sem guarda nenhuma — e uma marca movida para trás refaz janela já
    // arquivada; movida para frente, pula evento sem ninguém perceber.
    const db = await cds.connect.to('db');
    const S = 'mav.context.Sources';
    const ID = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into(S).entries({
      ID, destinationName: 'a36-dest', enabled: true, scanEveryMinutes: 60,
      scanWatermarkTo: '2026-08-01T00:00:00.000Z',
    }));

    const estado = {
      scanWatermarkTo: '2020-01-01T00:00:00.000Z',
      archiveWatermarkTo: '2020-01-01T00:00:00.000Z',
      apiBudgetTokens: 999999,
    };
    try {
      await admin('t-a36')((tx) => tx.run(cds.ql.UPDATE('MainService.Sources').set(estado).where({ ID })));
    } catch { /* recusa também é desfecho aceito */ }

    const depois = await db.run(cds.ql.SELECT.one.from(S).columns('scanWatermarkTo', 'archiveWatermarkTo', 'apiBudgetTokens').where({ ID }));
    assert.strictEqual(String(depois.scanWatermarkTo), '2026-08-01T00:00:00.000Z',
      `o PATCH moveu o watermark do SCAN para trás (${depois.scanWatermarkTo}) — janela já arquivada volta a ser varrida`);
    assert.ok(depois.archiveWatermarkTo == null, `o PATCH gravou archiveWatermarkTo=${depois.archiveWatermarkTo}`);
    assert.ok(depois.apiBudgetTokens == null || Number(depois.apiBudgetTokens) !== 999999,
      `o PATCH gravou o orçamento de API (${depois.apiBudgetTokens})`);

    // Par legítimo: a configuração continua editável.
    await admin('t-a36')((tx) => tx.run(cds.ql.UPDATE('MainService.Sources').set({ scanEveryMinutes: 120 }).where({ ID })));
    const cfg = await db.run(cds.ql.SELECT.one.from(S).columns('scanEveryMinutes').where({ ID }));
    assert.strictEqual(Number(cfg.scanEveryMinutes), 120, 'a cadência deixou de ser editável');
  });

  await check('TC-AJ-SVC-8: setMatrixActive repetido por OUTRO usuário não troca o autor (A118)', async () => {
    // O handler lê só `ID` e `name` e regrava `active`, `activeChangedBy` e
    // `activeChangedAt` sem comparar com o estado atual — e o assistente do
    // shell envia sempre `active: true`. Quem ativou vira quem clicou por
    // último, e a trilha de quem pôs a vigilância no ar deixa de existir.
    const db = await cds.connect.to('db');
    const M = 'mav.context.RuleMatrices';
    const ID = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into(M).entries({
      ID, name: `a118-${ID.slice(0, 8)}`, active: false, status: 'draft',
      firstMatchWins: false, origin: 'USER', baselineProtected: false, notificationChannel: 'SMTP_CENTRAL',
    }));

    const comoUsuario = (id) => (fn) => srv.tx({ user: new cds.User({ id, roles: ['Viewer', 'TenantAdmin', 'Admin'] }), tenant: 't-a118' }, fn);
    await comoUsuario('primeiro@teste')((tx) => tx.send('setMatrixActive', { matrix: ID, active: true }));
    const apos1 = await db.run(cds.ql.SELECT.one.from(M).columns('active', 'activeChangedBy', 'activeChangedAt').where({ ID }));
    assert.strictEqual(apos1.active, true, 'fixture: a matriz deveria ter ficado ativa');

    await comoUsuario('segundo@teste')((tx) => tx.send('setMatrixActive', { matrix: ID, active: true }));
    const apos2 = await db.run(cds.ql.SELECT.one.from(M).columns('activeChangedBy', 'activeChangedAt').where({ ID }));
    assert.strictEqual(apos2.activeChangedBy, apos1.activeChangedBy,
      `repetir o MESMO valor trocou o autor da ativação: ${apos1.activeChangedBy} → ${apos2.activeChangedBy}`);
    assert.strictEqual(String(apos2.activeChangedAt), String(apos1.activeChangedAt),
      'repetir o mesmo valor moveu o instante da ativação');

    // Par legítimo: a transição REAL atualiza os dois.
    await comoUsuario('terceiro@teste')((tx) => tx.send('setMatrixActive', { matrix: ID, active: false }));
    const apos3 = await db.run(cds.ql.SELECT.one.from(M).columns('active', 'activeChangedBy').where({ ID }));
    assert.strictEqual(apos3.active, false);
    assert.strictEqual(apos3.activeChangedBy, 'terceiro@teste', 'a transição real deixou de registrar o autor');
  });

  await check('TC-AJ-SVC-4: replayArchive — sobreposição, janela descoberta e N objetos (A40)', async () => {
    // A action não tinha UM caso sequer: o predicado de sobreposição, a recusa
    // da janela sem objeto e a contagem de jobs viviam só na leitura do código.
    const db = await cds.connect.to('db');
    const S = 'mav.context.Sources';
    const REG = 'mav.context.ObjectRegistry';
    const J = 'mav.context.Jobs';
    const src = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into(S).entries({ ID: src, destinationName: 'a40-dest', enabled: true }));

    const dia = (n) => new Date(Date.UTC(2026, 6, n)).toISOString();
    for (const [n, parte] of [[10, 1], [11, 1]]) {
      await db.run(cds.ql.INSERT.into(REG).entries({
        ID: cds.utils.uuid(), source_ID: src, artifactType: 'ARCHIVE_NDJSON', part: parte,
        windowFrom: dia(n), windowTo: dia(n + 1), objectKey: `k-${n}`, status: 'STORED',
        expiresAt: dia(300), createdAt: dia(n), modifiedAt: dia(n),
      }));
    }
    const jobsDe = async () => (await db.run(cds.ql.SELECT.from(J).columns('ID').where({ kind: 'ARCHIVE', source_ID: src }))).length;

    // (a) Janela que cobre os dois objetos → N jobs ARCHIVE.
    const antes = await jobsDe();
    const r = await tenantAdmin('t-a40')((tx) => tx.send('replayArchive', { source: src, windowFrom: dia(10), windowTo: dia(12) }));
    const depois = await jobsDe();
    assert.ok(r, 'replayArchive não devolveu resultado');
    assert.strictEqual(depois - antes, 2, `esperava 2 jobs (um por objeto), veio ${depois - antes}`);

    // (b) Janela SEM objeto que a cubra → recusa, e nenhum job novo.
    const antesB = await jobsDe();
    let recusou = false;
    try {
      await tenantAdmin('t-a40')((tx) => tx.send('replayArchive', { source: src, windowFrom: dia(20), windowTo: dia(21) }));
    } catch { recusou = true; }
    assert.ok(recusou, 'janela descoberta por objeto nenhum foi aceita — o replay prometeria dado que não existe');
    assert.strictEqual(await jobsDe(), antesB, 'a recusa deixou job para trás');

    // (c) Papel: quem não é TenantAdmin não replica arquivo.
    const e = await falha(admin('t-a40')((tx) => tx.send('replayArchive', { source: src, windowFrom: dia(10), windowTo: dia(11) })));
    assert.ok(e && is403(e), `Admin sem TenantAdmin deveria receber 403 — veio ${e ? codeDe(e) : 'sucesso'}`);
  });

  await check('TC-AJ-SVC-9 / TC-INS-6: erro NÃO tipado é relançado como defeito e deixa marcador no logger (A145)', async () => {
    // `catch (e) { return req.reject(e) }` converte qualquer erro em rejeição
    // tipada — inclusive um `TypeError`, que é defeito de programação. O cliente
    // recebe algo que parece resposta de negócio, o alerta não dispara e o
    // defeito vive. O molde certo está no mesmo arquivo: só o que tem `code` E
    // `status` vira rejeição; o resto sobe.
    // O handler recusa ANTES de chamar a lib quando não há subdomínio no
    // contexto (ADR-0023). Para alcançar o `catch`, o usuário do teste carrega
    // o claim `ext_attr.zdn`, que é de onde `subdomainOf` o lê.
    const comSubdominio = (fn) => srv.tx({
      user: Object.assign(new cds.User({ id: 'a145@teste', roles: ['Viewer', 'TenantAdmin', 'Admin'] }), {
        tokenInfo: { getPayload: () => ({ ext_attr: { zdn: 'sub-a145' } }) },
      }),
      tenant: 't-a145',
    }, fn);

    // O que distingue `throw e` de `req.reject(e)` NÃO está na resposta (medido
    // na onda 3.2, 2026-09-12): está no logger `main-service`, que é o MESMO
    // objeto que o serviço capturou no boot — `cds.log` cacheia por id
    // (`node_modules/@sap/cds/lib/log/cds-log.js:46-48`). Trocar `.error` aqui
    // alcança o `LOG` de `srv/service.js`, e é isso que paga o limite que a
    // onda 3.2 deixou registrado.
    const LOGM = cds.log('main-service');
    const errorOriginal = LOGM.error;
    const coletado = [];
    LOGM.error = (...args) => {
      coletado.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    };

    try {
      // `checkSourceDestination` recusa antes da lib sem contexto de tenant
      // completo (destination_tenant_context_required): não é alcançável nesta
      // suíte. Consequência DECLARADA: o marcador do `checkSourceDestination`
      // (srv/service.js) fica sem caso que o defenda — apagá-lo não deixa
      // nenhuma suíte vermelha. Registrado em `DT-CTX-MARCADOR-CHECKDEST-SEM-PROVA-01`,
      // com o caminho para alcançá-lo (o contexto de tenant que a action exige).
      for (const acao of ['listSourceCandidates']) {
        destinos.modo = 'defeito';
        coletado.length = 0;
        const e = await falha(comSubdominio((tx) => tx.send(acao, acao === 'checkSourceDestination' ? { destinationName: 'x' } : {})));
        assert.ok(e, `${acao}: o defeito não chegou a lugar nenhum`);
        const code = codeDe(e);
        // O lado que a RESPOSTA prova: erro sem `code`/`status` não sai com
        // código de negócio. A onda 3.2 mediu que este lado, sozinho, não
        // discrimina — `req.reject(e)` e `throw e` produzem a mesma resposta
        // para um TypeError. A asserção seguinte é a que paga esse limite.
        assert.ok(!/^[a-z_]+$/.test(code) || /platform|destination_tenant/i.test(code),
          `${acao}: TypeError saiu com código de negócio '${code}'`);
        assert.ok(coletado.some((l) => l.includes(`${acao}: defeito não tratado, relançado`)),
          `${acao}: o defeito subiu sem marcador no logger — é ele, e só ele, que distingue relançar de converter`);

        // Par legítimo: erro TIPADO continua virando rejeição tipada — e NÃO
        // escreve o marcador. Sem este sentido, um `LOG.error` incondicional no
        // catch passaria pela asserção de cima.
        destinos.modo = 'tipado';
        coletado.length = 0;
        const t = await falha(comSubdominio((tx) => tx.send(acao, acao === 'checkSourceDestination' ? { destinationName: 'x' } : {})));
        assert.ok(t, `${acao}: o erro tipado deixou de rejeitar`);
        assert.strictEqual(codeDe(t), 'destination_not_found', `${acao}: o erro tipado perdeu o código`);
        assert.strictEqual(coletado.filter((l) => l.includes('defeito não tratado')).length, 0,
          `${acao}: erro tipado escreveu o marcador de defeito — o marcador deixou de discriminar`);
      }
    } finally {
      destinos.modo = 'real';
      LOGM.error = errorOriginal;
    }
  });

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
  const CASOS_ESPERADOS = 14;   // +5: TC-AJ-SVC-7/2/3/8/4 (A76, A35, A36, A118, A40)
  const executados = passed + failures;
  if (executados !== CASOS_ESPERADOS) {
    failures++;
    say(`FAIL  anti-vacuidade: ${executados} caso(s) executados, esperados ${CASOS_ESPERADOS}`);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
