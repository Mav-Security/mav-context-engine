#!/usr/bin/env node
'use strict';

// TC-IAF-1..11 — a fundação de IA (IA-F0): cliente Orchestration, política
// fechada, metering nas duas pontas, gate de teto e RG por tenant.
// TC-IAGP-10, 11, 13, 24, 25 e 31 — a conformidade com a norma de capacidades de IA
// (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH): versão pinada no registry e no corpo, nenhum
// literal de versão fora dele, o desligamento por capacidade na porta de modelo,
// com falha fechada para ID desconhecido, e o log de cada chamada com a requisição
// e a latência.
//
// O que cada bloco protege:
//   a) GATE ANTES DO HTTP (ADR-0011 r.4). Recusa de teto DEPOIS da chamada
//      ainda paga a chamada — TC-IAF-6 conta chamadas ao transporte, não só o
//      erro (M-IAF-1/M-IAF-2).
//   b) POLÍTICA É REGISTRY FECHADO (r.1). Operação desconhecida falha alto SEM
//      HTTP (TC-IAF-2); nenhum call site nomeia modelo por LITERAL fora de
//      model-policy.js (TC-IAF-3 — varredura estrutural; M-IAF-3).
//   c) METERING NO FECHO, NUNCA NO CAMINHO DA RESPOSTA. Falha de contador loga
//      e a resposta é entregue (TC-IAF-7 — M-IAF-4); as DUAS escritas saem de
//      uma chamada (linha rica + espelho `aiTokens` — TC-IAF-4/5).
//   d) P5: O CAMINHO CRÍTICO NÃO CONHECE IA. Nenhum executor/conector/
//      classificador importa `srv/lib/ai` (TC-IAF-10 — M-IAF-5).
//   e) A F8B NÃO FOI TOCADA. O espelho chega ao extrato pelo peso que a F8b
//      armou — TC-IAF-11 prova a linha AI com `credit.js` intacto.
//
// Mutações que a bateria discrimina (reverter após cada, hash conferido):
//   M-IAF-1  comentar o gate de teto (passo 2 do orchestrate)      → TC-IAF-6
//   M-IAF-2  mover o gate para DEPOIS do POST /completion          → TC-IAF-6
//   M-IAF-3  literal 'gpt-4o' plantado num call site fora do registry → TC-IAF-3
//   M-IAF-4  remover o try/catch do metering.record no fecho       → TC-IAF-7
//   M-IAF-5  require('../lib/ai/orchestration') plantado em scan.js → TC-IAF-10
//
// Node puro: sem banco, sem CAP, sem rede — transporte via `_setHttp`, lookup
// de destination via `_setLookup`, plataforma via `_setPlatformReader`, db/cds
// por dublês de cds.ql (mini-descritores que o db falso interpreta).

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const orchestration = require('../../srv/lib/ai/orchestration.js');
const metering = require('../../srv/lib/ai/metering.js');
// A apuração da PLATAFORMA (ADR-0040): desde o PROMPT_CTX_MEDICAO_TRANSVERSAL o
// espelho `aiTokens` é quantidade DECLARADA em memória, não escrita na tx do
// chamador — TC-IAF-4 lê o acumulador, e afirma que o db NÃO recebeu o espelho.
const plataforma = require('../../srv/lib/metering/index.js');
const rg = require('../../srv/lib/ai/resource-groups.js');
const destinations = require('../../srv/lib/destinations.js');
const credit = require('../../srv/lib/credit.js');
const policy = require('../../srv/lib/ai/model-policy.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

// ── dublês ──────────────────────────────────────────────────────────────────

const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com' };

/** mini-cds.ql: builders que produzem DESCRITORES que o db falso interpreta. */
const ql = {
  SELECT: Object.assign(
    (...a) => ql.SELECT.from(...a),
    {
      one: { from: (entity) => ({ op: 'SELECT_ONE', entity, cols: [], whereObj: null,
        columns(...c) { this.cols = c; return this; },
        where(w) { this.whereObj = w; return this; } }) },
      from: (entity) => ({ op: 'SELECT', entity, cols: [], whereObj: null,
        columns(...c) { this.cols = c; return this; },
        where(w) { this.whereObj = w; return this; } }),
    }
  ),
  INSERT: { into: (entity) => ({ op: 'INSERT', entity,
    entries(e) { this.data = e; return this; } }) },
  UPDATE: (entity) => ({ op: 'UPDATE', entity,
    set(s) { this.data = s; return this; },
    where(w) { this.whereObj = w; return this; } }),
};
const cdsFake = { ql };

/**
 * `cds` do container COM transação curta.
 *
 * `orchestrate` não recebe mais um `db` emprestado (PLAN_CTX_IA_CONVERSA §4.2):
 * o gate de teto e o metering abrem as PRÓPRIAS `cds.tx({tenant})`, justamente
 * para nenhuma transação ficar aberta durante o POST de completion. O dublê
 * resolve a tx no db do caso — explícito, e não num slot global, para o caso
 * declarar em qual banco ele mede.
 */
const cdsCom = (db) => ({ ql, tx: async (_ctx, fn) => fn(db) });

/** db falso scriptável: handlers por op+entity; registra tudo em `calls`. */
function fakeDb(script = {}) {
  const calls = [];
  return {
    calls,
    async run(q) {
      calls.push(q);
      const key = `${q.op}:${q.entity}`;
      const h = script[key] || script[q.op];
      if (typeof h === 'function') return h(q);
      if (h !== undefined) return h;
      if (q.op === 'SELECT') return [];
      if (q.op === 'SELECT_ONE') return null;
      return 1;   // INSERT/UPDATE: 1 linha
    },
  };
}

/** transporte scriptável: fn(config, n) por chamada; registra em `chamadas`. */
function transporte(fn) {
  const chamadas = [];
  orchestration._setHttp(async (dest, config) => {
    chamadas.push({ dest, config });
    return fn(config, chamadas.length);
  });
  return chamadas;
}

const COMPLETION_OK = {
  status: 200,
  data: {
    orchestration_result: {
      choices: [{ message: { role: 'assistant', content: 'OK' } }],
      usage: { prompt_tokens: 16, completion_tokens: 2, total_tokens: 18 },
    },
  },
};
const DEPLOYMENTS_OK = {
  status: 200,
  data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com/v2/inference/deployments/dep1' }] },
};

/** roteia o transporte pelo caminho da URL (RG / deployments / completion). */
function roteador({ rgResp, depResp, compResp } = {}) {
  return (config) => {
    if (config.url.includes('/admin/resourceGroups')) return rgResp || { status: 201, data: {} };
    if (config.url.includes('/lm/deployments')) return depResp || DEPLOYMENTS_OK;
    if (config.url.includes('/completion')) return compResp || COMPLETION_OK;
    throw new Error(`transporte: URL inesperada ${config.url}`);
  };
}

function reset({ settings = [] } = {}) {
  orchestration._setHttp(null);
  orchestration._clearDeploymentCache();
  rg._clearConfirmed();
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => settings });
}

/** Varre .js de srv/ (pulando node_modules/gen) — molde de test-licoes. */
function fontes(sub) {
  const raiz = path.join(__dirname, '..', '..', sub);
  const out = [];
  (function anda(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'gen') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) anda(p);
      else if (e.name.endsWith('.js')) out.push(p);
    }
  })(raiz);
  return out;
}

(async () => {
  // ── TC-IAF-1: happy — cadeia completa com o shape MEDIDO ──────────────────
  await it('TC-IAF-1: orchestrate happy — content, usage e modelo do registry', async () => {
    reset();
    const ch = transporte(roteador());
    const db = fakeDb();
    const r = await orchestration.orchestrate({
      tenant: 't1', operation: 'copilot.title', input: 'diga OK', cds: cdsCom(db), logger: { info() {}, warn() {} },
    });
    assert.strictEqual(r.content, 'OK');
    assert.deepStrictEqual(r.usage, { promptTokens: 16, completionTokens: 2, totalTokens: 18 });
    // A identidade é a do registry, `modelo@versão` (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.5).
    assert.strictEqual(r.model, `gpt-4o-mini@${policy.policyOf('copilot.title').model_version}`);
    const comp = ch.find((c) => c.config.url.includes('/completion'));
    assert.ok(comp, 'não houve chamada de completion');
    assert.strictEqual(comp.config.url, '/v2/inference/deployments/dep1/completion',
      `completion deve usar SÓ o pathname do deployment (SDK reinjeta host/auth): ${comp.config.url}`);
    assert.strictEqual(comp.config.headers['AI-Resource-Group'], 'default');
    const llm = comp.config.data.orchestration_config.module_configurations.llm_module_config;
    assert.strictEqual(llm.model_name, 'gpt-4o-mini', 'modelo tem de vir do registry');
    assert.strictEqual(llm.model_version, policy.policyOf('copilot.title').model_version, 'a versão também vem do registry');
    assert.ok(Number.isInteger(comp.config.timeout) && comp.config.timeout > 0, 'completion sem timeout explícito');
  });

  // ── TC-IAF-2: operação fora do registry — falha alta SEM HTTP ─────────────
  await it('TC-IAF-2: operação desconhecida lança ai_call_failed sem nenhuma chamada', async () => {
    reset();
    const ch = transporte(roteador());
    await assert.rejects(
      orchestration.orchestrate({ tenant: 't1', operation: 'ai.inexistente', cds: cdsCom(fakeDb()) }),
      (e) => e.code === 'ai_call_failed'
    );
    assert.strictEqual(ch.length, 0, `esperado 0 chamadas HTTP, houve ${ch.length}`);
  });

  // ── TC-IAF-3: nenhum LITERAL de modelo fora do registry (M-IAF-3) ─────────
  await it('TC-IAF-3: literal de model_name só existe em model-policy.js', () => {
    const violacoes = [];
    for (const f of fontes('srv')) {
      if (f.endsWith(path.join('lib', 'ai', 'model-policy.js'))) continue;
      const s = fs.readFileSync(f, 'utf8');
      if (/model_name\s*:\s*['"]/.test(s)) violacoes.push(path.relative(process.cwd(), f));
    }
    assert.deepStrictEqual(violacoes, [],
      `call site nomeando modelo por literal (política é do registry): ${violacoes.join(', ')}`);
  });

  // ── TC-IAF-4: record grava as DUAS pontas ─────────────────────────────────
  await it('TC-IAF-4: metering.record — linha rica na tx + espelho aiTokens DECLARADO ao acumulador da plataforma', async () => {
    reset();
    plataforma._reset();
    const db = fakeDb();
    await metering.record(db, cdsFake, {
      tenant: 't-iaf', operation: 'copilot.title', group: 'GENERATION', model: 'gpt-4o-mini',
      usage: { promptTokens: 16, completionTokens: 2, totalTokens: 18 }, logger: { warn() {} },
    });
    const insRico = db.calls.find((q) => q.op === 'INSERT' && q.entity === metering.AI_COUNTERS);
    assert.ok(insRico, 'linha rica não inserida');
    assert.strictEqual(insRico.data.operationGroup, 'GENERATION');
    assert.strictEqual(insRico.data.totalTokens, 18);
    assert.strictEqual(insRico.data.period, new Date().toISOString().slice(0, 7),
      'período tem de vir do relógio (pitfalls §6.13)');
    // O espelho NÃO toca o banco na tx do chamador (ADR-0040 r.7): vai ao
    // acumulador, por tenant, e o flush do módulo é quem grava.
    assert.ok(!db.calls.some((q) => q.entity === 'mav.context.ConsumptionCounters'),
      'o espelho aiTokens escreveu ConsumptionCounters na tx do chamador — só o flush de srv/lib/metering escreve contador');
    const chave = [new Date().toISOString().slice(0, 7), 't-iaf', 'aiTokens', ''].join(' ');
    assert.strictEqual(plataforma._pending().get(chave), 18, `espelho aiTokens não declarado ao acumulador (chave ${chave})`);
    // Sem tenant não é volume de cliente: nada é declarado (a linha rica segue).
    plataforma._reset();
    await metering.record(fakeDb(), cdsFake, {
      operation: 'copilot.title', group: 'GENERATION', model: 'gpt-4o-mini',
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 }, logger: { warn() {} },
    });
    assert.strictEqual(plataforma._pending().size, 0, 'sem tenant, o espelho não pode ser declarado');
  });

  // ── TC-IAF-5: upsert AGREGA na linha existente (retry otimista) ───────────
  await it('TC-IAF-5: segunda chamada soma na linha (UPDATE condicional), não duplica', async () => {
    reset();
    const db = fakeDb({
      [`SELECT_ONE:${metering.AI_COUNTERS}`]: { calls: 1, promptTokens: 16, completionTokens: 2, totalTokens: 18 },
    });
    await metering.record(db, cdsFake, {
      operation: 'copilot.title', group: 'GENERATION', model: 'gpt-4o-mini',
      usage: { promptTokens: 16, completionTokens: 2, totalTokens: 18 }, logger: { warn() {} },
    });
    const upd = db.calls.find((q) => q.op === 'UPDATE' && q.entity === metering.AI_COUNTERS);
    assert.ok(upd, 'linha existente deveria virar UPDATE');
    assert.strictEqual(upd.data.calls, 2);
    assert.strictEqual(upd.data.totalTokens, 36);
    assert.strictEqual(upd.whereObj.calls, 1,
      'o árbitro da corrida é `calls` (monotônico em TODA escrita — revisão adversarial: totalTokens degenerava com delta 0)');
    assert.ok(!db.calls.some((q) => q.op === 'INSERT' && q.entity === metering.AI_COUNTERS),
      'não pode inserir linha nova quando a chave já existe');
  });

  // ── TC-IAF-6: teto estourado — recusa tipada ANTES do HTTP (M-IAF-1/2) ────
  // O fake HONRA o predicado de período (revisão adversarial: um fake que
  // ignora o WHERE deixaria o teto contar tokens de toda a história).
  const mesCorrente = new Date().toISOString().slice(0, 7);
  const mesAnterior = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15)).toISOString().slice(0, 7);
  const tabelaTokens = (linhas) => (q) => {
    if (!q.whereObj || q.whereObj.period === undefined) return linhas;   // sem predicado = tudo
    return linhas.filter((l) => l.period === q.whereObj.period);
  };
  await it('TC-IAF-6: AI_MONTHLY_TOKEN_CAP estourado recusa 429 com 0 chamadas HTTP', async () => {
    reset({ settings: [{ paramName: 'AI_MONTHLY_TOKEN_CAP', paramValue: '10' }] });
    const ch = transporte(roteador());
    const db = fakeDb({ [`SELECT:${metering.AI_COUNTERS}`]: tabelaTokens([{ period: mesCorrente, totalTokens: 18 }]) });
    await assert.rejects(
      orchestration.orchestrate({ tenant: 't1', operation: 'copilot.title', cds: cdsCom(db), logger: { warn() {} } }),
      (e) => e.code === 'ai_budget_exhausted' && e.status === 429
    );
    assert.strictEqual(ch.length, 0,
      `gate tem de rodar ANTES de qualquer chamada — houve ${ch.length} (M-IAF-2)`);
  });

  // ── TC-IAF-6b: o teto conta SÓ o mês corrente (o predicado importa) ───────
  await it('TC-IAF-6b: tokens de meses anteriores NÃO contam no teto do mês', async () => {
    reset({ settings: [{ paramName: 'AI_MONTHLY_TOKEN_CAP', paramValue: '1000' }] });
    const ch = transporte(roteador());
    const db = fakeDb({ [`SELECT:${metering.AI_COUNTERS}`]: tabelaTokens([
      { period: mesAnterior, totalTokens: 5000 },   // história: NÃO pode contar
      { period: mesCorrente, totalTokens: 18 },
    ]) });
    const r = await orchestration.orchestrate({
      tenant: 't1', operation: 'copilot.title', cds: cdsCom(db), logger: { info() {}, warn() {} },
    });
    assert.strictEqual(r.content, 'OK',
      'com 18/1000 no mês a chamada tem de passar — se recusou, usedThisMonth somou a história inteira (predicado de período ignorado)');
    assert.ok(ch.length >= 1, 'a chamada deveria ter acontecido');
  });

  // ── TC-IAF-7: falha do metering NÃO derruba a resposta (M-IAF-4) ──────────
  await it('TC-IAF-7: metering lançando ⇒ resposta entregue + warn', async () => {
    reset();
    transporte(roteador());
    const avisos = [];
    const db = fakeDb({ INSERT: () => { throw new Error('banco caiu no fecho'); } });
    const r = await orchestration.orchestrate({
      tenant: 't1', operation: 'copilot.title', cds: cdsCom(db),
      logger: { info() {}, warn: (m) => avisos.push(m) },
    });
    assert.strictEqual(r.content, 'OK', 'a resposta tem de sobreviver ao contador');
    assert.ok(avisos.some((m) => /metering falhou/.test(m)), 'falha de metering tem de virar warn');
  });

  // ── TC-IAF-8: ensureResourceGroup idempotente (409 = sucesso) ─────────────
  await it('TC-IAF-8: RG — 201 e 409 são sucesso; tenant confirmado não repete POST', async () => {
    rg._clearConfirmed();
    const chamadas = [];
    const http = async (dest, config) => {
      chamadas.push(config);
      if (chamadas.length === 2) { const e = new Error('conflito'); e.response = { status: 409 }; throw e; }
      return { status: 201, data: {} };
    };
    assert.strictEqual(await rg.ensureResourceGroup({ destination: DEST, tenant: 'tA', http, timeoutMs: 1000, logger: { info() {}, warn() {} } }), true);
    assert.strictEqual(await rg.ensureResourceGroup({ destination: DEST, tenant: 'tB', http, timeoutMs: 1000, logger: { info() {}, warn() {} } }), true, '409 tem de contar como sucesso');
    await rg.ensureResourceGroup({ destination: DEST, tenant: 'tA', http, timeoutMs: 1000, logger: { info() {}, warn() {} } });
    assert.strictEqual(chamadas.length, 2, 'tenant já confirmado não pode repetir o POST');
    assert.strictEqual(chamadas[0].data.resourceGroupId, 'ctx-tA');
  });

  // ── TC-IAF-9: best-effort NUNCA lança + call site sob annotate ────────────
  await it('TC-IAF-9: falha de RG não derruba nada — ensure(srv) e ensure(sidecar) engolem', async () => {
    rg._clearConfirmed();
    const http = async () => { const e = new Error('AI API fora'); e.response = { status: 503 }; throw e; };
    const ok = await rg.ensureResourceGroup({ destination: DEST, tenant: 'tX', http, timeoutMs: 1000, logger: { warn() {} } });
    assert.strictEqual(ok, false, 'falha tolerada retorna false, nunca lança');

    const aiRg = require('../../mtx/sidecar/lib/ai-rg.js');
    // Revisão adversarial: sem VCAP o fluxo retornava ANTES do fetch e o stub
    // que lança nunca era invocado (perna vácua). Com VCAP falso, o caminho
    // chega ao token do Destination Service e o fetch explode DE VERDADE.
    const vcapOriginal = process.env.VCAP_SERVICES;
    process.env.VCAP_SERVICES = JSON.stringify({
      destination: [{ credentials: { uri: 'https://dest.example', url: 'https://uaa.example', clientid: 'c', clientsecret: 's' } }],
    });
    const fetchOriginal = global.fetch;
    let fetchInvocado = 0;
    global.fetch = async () => { fetchInvocado++; throw new Error('rede fora'); };
    try {
      assert.strictEqual(await aiRg.ensure('tY', { warn() {} }), false, 'sidecar ensure não pode lançar');
      assert.strictEqual(await aiRg.remove('tY', { warn() {} }), false, 'sidecar remove não pode lançar');
      assert.ok(fetchInvocado >= 2, `o caminho de rede tem de ser exercitado (fetch invocado ${fetchInvocado}×)`);
      // E a perna sem binding continua tolerada (o caminho antigo):
      delete process.env.VCAP_SERVICES;
      assert.strictEqual(await aiRg.ensure('tZ', { warn() {} }), false, 'sem VCAP: delegar ao ensure do srv, sem lançar');
    } finally {
      global.fetch = fetchOriginal;
      if (vcapOriginal === undefined) delete process.env.VCAP_SERVICES;
      else process.env.VCAP_SERVICES = vcapOriginal;
    }

    // Guarda E call site (lição L8): o hook existe E está sob annotate.
    const lc = fs.readFileSync(path.join(__dirname, '..', '..', 'mtx', 'sidecar', 'lib', 'lifecycle.js'), 'utf8');
    assert.ok(/annotate\(\(\) => aiRg\.ensure\(tenant, logger\), 'ai-resource-group'\)/.test(lc),
      'call site do RG no subscribe tem de estar dentro do annotate (falha nunca derruba assinatura)');
    assert.strictEqual((lc.match(/aiRg\.remove\(/g) || []).length, 2,
      'o purge tem de remover o RG nos DOIS caminhos (normal e 404)');
  });

  // ── TC-IAF-10: P5 — caminho crítico não conhece IA (M-IAF-5) ──────────────
  await it('TC-IAF-10: nenhum require de lib/ai em connectors/, worker/ ou classifier', () => {
    const alvos = [...fontes('srv/connectors'), ...fontes('srv/worker'),
      path.join(__dirname, '..', '..', 'srv', 'lib', 'classifier.js')];
    assert.ok(alvos.length >= 10, `anti-vacuidade: esperado ≥10 arquivos no caminho crítico, achei ${alvos.length}`);
    const violacoes = alvos.filter((f) => /require\([^)]*lib\/ai\//.test(fs.readFileSync(f, 'utf8')));
    assert.deepStrictEqual(violacoes.map((f) => path.relative(process.cwd(), f)), [],
      'caminho crítico importando IA viola a premissa P5 do PLAN');
  });

  // ── TC-IAF-11: o espelho chega ao extrato SEM tocar a F8b ─────────────────
  await it('TC-IAF-11: linha aiTokens no extrato pelo peso armado — credit.js intacto', async () => {
    const mes = new Date().toISOString().slice(0, 7);
    const daquiUmAno = new Date(Date.now() + 365 * 24 * 3600e3).toISOString();
    const s = await credit.statement({
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      reader: {
        readCreditGrants: async () => [{ ID: 'g1', kind: 'PURCHASE', credits: 100, grantedAt: new Date().toISOString(), expiresAt: daquiUmAno }],
        listTenantSettings: async () => [],
      },
      readCounters: async () => [{ period: mes, metric: 'aiTokens', value: 18000 }],
    }, { tenant: 't1', logger: { warn() {} } });
    const linhaAi = s.lines.find((l) => l.metric === 'aiTokens');
    assert.ok(linhaAi, 'extrato sem linha aiTokens');
    assert.strictEqual(linhaAi.group, 'AI');
    assert.strictEqual(linhaAi.units, 18000);
    assert.strictEqual(linhaAi.credits, 18, 'peso 1/1000 da F8b tem de converter 18000 tokens em 18 créditos');
    assert.strictEqual(s.monthDebit, 18);
    // E a prova estrutural: a fundação NÃO editou o extrato para isso.
    const creditSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'srv', 'lib', 'credit.js'), 'utf8');
    assert.ok(!/lib\/ai\//.test(creditSrc), 'credit.js não pode importar a fundação de IA');
  });

  // ══ Conformidade com a norma de capacidades de IA ══════════════════════════
  // PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.5 e §3.7: versão pinada e desligamento
  // por capacidade, provados na porta de modelo.

  // ── TC-IAGP-10: toda operação tem versão pinada ───────────────────────────
  await it('TC-IAGP-10: toda operação do registry tem a versão da constante — não vazia, nunca `latest`', () => {
    const fonte = fs.readFileSync(path.join(__dirname, '..', '..', 'srv', 'lib', 'ai', 'model-policy.js'), 'utf8');
    const m = /^const GPT_4O_MINI_VERSAO = '([^']+)';/m.exec(fonte);
    assert.ok(m, 'a constante da versão sumiu do registry');
    const entradas = Object.entries(policy._registry);
    assert.strictEqual(entradas.length, 7, `anti-vacuidade: sete operações no registry — vieram ${entradas.length}`);
    for (const [op, p] of entradas) {
      assert.strictEqual(p.model_version, m[1], `${op}: versão diferente da constante`);
      assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(p.model_version), `${op}: versão fora do formato medido (${p.model_version})`);
      assert.notStrictEqual(p.model_version, 'latest', `${op}: \`latest\` não é versão pinada`);
      assert.strictEqual(policy.identidadeDoModelo(p), `${p.model_name}@${p.model_version}`);
    }
  });

  // ── TC-IAGP-11: o corpo leva a versão (M-IAGP-3) ──────────────────────────
  await it('TC-IAGP-11: o corpo de cada operação leva a versão do registry em `llm_module_config`', async () => {
    reset();
    const ch = transporte(roteador());
    const ops = Object.keys(policy._registry);
    for (const operation of ops) {
      await orchestration.orchestrate({
        tenant: 't1', operation, input: 'diga OK', cds: cdsCom(fakeDb()), logger: { info() {}, warn() {} },
      });
    }
    const llms = ch.filter((c) => c.config.url.includes('/completion'))
      .map((c) => c.config.data.orchestration_config.module_configurations.llm_module_config);
    assert.strictEqual(llms.length, ops.length, 'anti-vacuidade: uma completion por operação');
    llms.forEach((llm, i) => {
      assert.strictEqual(llm.model_name, policy.policyOf(ops[i]).model_name, `${ops[i]}: modelo fora do registry`);
      assert.strictEqual(llm.model_version, policy.policyOf(ops[i]).model_version, `${ops[i]}: a versão não viajou no corpo`);
    });
  });

  // ── TC-IAGP-13: literal de versão só no registry ──────────────────────────
  await it('TC-IAGP-13: literal de versão de modelo só existe em model-policy.js', () => {
    // As duas formas de fixar a versão fora do registry: o campo do corpo e a
    // identidade `modelo@AAAA-MM-DD` escrita à mão — esta passaria pela chave do
    // cache e pelo metering sem nunca ter passado por `identidadeDoModelo`.
    const violacoes = [];
    for (const f of fontes('srv')) {
      if (f.endsWith(path.join('lib', 'ai', 'model-policy.js'))) continue;
      const s = fs.readFileSync(f, 'utf8');
      if (/model_version\s*:\s*['"]/.test(s)) violacoes.push(`${path.relative(process.cwd(), f)} (model_version)`);
      if (/['"`][\w.-]+@\d{4}-\d{2}-\d{2}['"`]/.test(s)) violacoes.push(`${path.relative(process.cwd(), f)} (identidade)`);
    }
    assert.deepStrictEqual(violacoes, [],
      `call site fixando versão por literal (a versão é do registry): ${violacoes.join(', ')}`);
  });

  // ── TC-IAGP-24: a porta de modelo também desliga (M-IAGP-8) ───────────────
  await it('TC-IAGP-24: capacidade desligada — a porta recusa antes do teto, sem banco e sem HTTP', async () => {
    reset();
    let leiturasDoTeto = 0;
    metering._setPlatformReader({ listTenantSettings: async () => { leiturasDoTeto += 1; return []; } });
    const ch = transporte(roteador());
    const db = fakeDb();
    const antes = process.env.AI_DISABLED_CAPABILITIES;
    process.env.AI_DISABLED_CAPABILITIES = 'CONVERSA_DE_RECORTE';
    try {
      await assert.rejects(
        orchestration.orchestrate({ tenant: 't1', operation: 'copilot.title', cds: cdsCom(db), logger: { warn() {} } }),
        (e) => e.code === 'ai_capability_disabled' && e.status === 503
      );
      assert.strictEqual(ch.length, 0, `capacidade desligada fez ${ch.length} chamada(s) HTTP`);
      assert.strictEqual(leiturasDoTeto, 0, 'o teto foi lido antes do desligamento');
      assert.strictEqual(db.calls.length, 0, 'o banco foi tocado antes do desligamento');
      // Controle: a capacidade que não foi desligada segue chamando o modelo.
      await orchestration.orchestrate({
        tenant: 't1', operation: 'finding.explain', input: 'x', cds: cdsCom(fakeDb()), logger: { info() {}, warn() {} },
      });
      assert.ok(ch.some((c) => c.config.url.includes('/completion')), 'a capacidade ligada deixou de chamar o modelo');
    } finally {
      if (antes === undefined) delete process.env.AI_DISABLED_CAPABILITIES;
      else process.env.AI_DISABLED_CAPABILITIES = antes;
    }
  });

  // ── TC-IAGP-25: falha fechada (M-IAGP-9) ──────────────────────────────────
  await it('TC-IAGP-25: ID desconhecido desliga TODAS e loga uma vez; `*` desliga todas; vazio, nenhuma', () => {
    const { capacidadeDesligada } = require('../../srv/lib/ai/desligamento.js');
    const todas = policy.capacidades();
    assert.strictEqual(todas.length, 3, `anti-vacuidade: três capacidades no registry — vieram ${todas.length}`);
    const desligadasCom = (valor) => todas.filter((c) => capacidadeDesligada(c, { AI_DISABLED_CAPABILITIES: valor }));
    const logAi = require('@sap/cds').log('ai');
    const original = logAi.error;
    const registros = [];
    logAi.error = (...a) => { registros.push(a.join(' ')); };
    try {
      assert.deepStrictEqual(desligadasCom('CONVERSA_DE_RECORT'), todas,
        'um erro de digitação num ato de emergência tem de desligar TODAS, nunca nenhuma');
      assert.deepStrictEqual(desligadasCom('CONVERSA_DE_RECORT'), todas);
      const doId = registros.filter((r) => r.includes('CONVERSA_DE_RECORT'));
      assert.strictEqual(doId.length, 1, `o ID desconhecido é logado UMA vez por processo — foram ${doId.length}`);
      assert.ok(doId[0].includes(todas.join(', ')), 'o log lista as capacidades conhecidas');
      assert.deepStrictEqual(desligadasCom('*'), todas);
      assert.deepStrictEqual(desligadasCom(''), []);
      assert.deepStrictEqual(desligadasCom(undefined), []);
      assert.deepStrictEqual(desligadasCom(' EXPLICAR_ACHADO , NARRATIVA_DE_EVIDENCIA '),
        ['EXPLICAR_ACHADO', 'NARRATIVA_DE_EVIDENCIA'], 'lista com espaços desliga exatamente as citadas');
    } finally {
      logAi.error = original;
    }
  });

  // ── TC-IAGP-31: log por chamada com requisição e latência (norma §2.7, item 3) ──
  await it('TC-IAGP-31: o log de cada chamada leva o request_id do provedor e a latência — no sucesso e na falha', async () => {
    const infos = [];
    const avisos = [];
    const logger = { info: (m) => infos.push(String(m)), warn: (m) => avisos.push(String(m)) };

    reset();
    transporte(roteador({ compResp: { ...COMPLETION_OK, data: { ...COMPLETION_OK.data, request_id: 'req-sucesso' } } }));
    await orchestration.orchestrate({ tenant: 't1', operation: 'copilot.title', input: 'diga OK', cds: cdsCom(fakeDb()), logger });
    const sucesso = infos.find((m) => m.startsWith('[ai] operation=copilot.title'));
    assert.ok(sucesso, `a chamada não deixou linha de log: ${JSON.stringify(infos)}`);
    assert.match(sucesso, /model=gpt-4o-mini@\d{4}-\d{2}-\d{2} request=req-sucesso\b.*\bms=\d+/,
      `a linha da chamada não leva requisição e latência: ${sucesso}`);

    reset();
    transporte((config) => {
      if (config.url.includes('/completion')) {
        const e = new Error('Request failed with status code 500');
        e.response = { status: 500, data: { request_id: 'req-falha', message: 'Internal Server Error' } };
        throw e;
      }
      return roteador()(config);
    });
    await assert.rejects(
      orchestration.orchestrate({ tenant: 't1', operation: 'copilot.title', input: 'diga OK', cds: cdsCom(fakeDb()), logger }),
      (e) => e.code === 'ai_call_failed',
    );
    const falha = avisos.find((m) => m.startsWith('[ai] operation=copilot.title') && m.includes('request='));
    assert.ok(falha, `a chamada que falha não deixou linha de log com a requisição: ${JSON.stringify(avisos)}`);
    assert.match(falha, /request=req-falha\b.*\bms=\d+/, `a linha da falha não leva requisição e latência: ${falha}`);
  });

  // anti-vacuidade: os 18 casos TÊM de ter rodado (runner async — a cicatriz
  // do test-licoes: caso async em runner sync passa sem assertar).
  if (passed + failures !== 18) {
    console.error(`ERRO DE VACUIDADE: esperados 18 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  orchestration._setHttp(null);
  destinations._setLookup(null);
  metering._setPlatformReader(null);
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
