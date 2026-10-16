#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-IAN-13 + TC-IAN-14 — a narrativa de evidência contra o SERVIÇO REAL
// (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// O que só aqui se prova (a bateria unit não boota CAP):
//
//   • DADO PESSOAL FORA DO PROMPT, E O TRACE SÓ PARA O DONO. A evidência semeada
//     chega ao prompt e o ator dela não chega cru — a prova é o corpo capturado
//     no transporte, porque o caminho inteiro (escopo → spec → executor → redação
//     → prompt) é o que pode vazar. O isolamento entre tenants não se prova aqui:
//     o banco é um SQLite único (ver o TC-IAN-13).
//   • ESCOPO É A PORTA. Sem `AI.Read`, 403; sem autenticação nenhuma, 401 — e o
//     403 tem de barrar ANTES de qualquer chamada ao modelo.
//   • DESFECHO NO RESULTADO. Bloqueio do content filter volta como 200 com
//     `outcome: 'FILTERED'`, e não como envelope de erro — se voltasse como erro,
//     a transação seria desfeita e levaria o trace junto.
//   • ERRO TIPADO ANTES DE GERAR. Escopo inexistente é 404 `ai_scope_not_found`
//     sem uma única chamada paga.
//   • A FICHA É SERVIDA. `aiFactsheet` devolve JSON sem geração e sem custo.
//
// O transporte HTTP é dublado por injeção (`orchestration._setHttp`) — o MESMO
// seam cobre a completion e a Vector API, então nenhuma chamada real de IA sai.
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const orchestration = require('../../srv/lib/ai/orchestration.js');
const destinations = require('../../srv/lib/destinations.js');
const metering = require('../../srv/lib/ai/metering.js');
const grounding = require('../../srv/lib/ai/grounding.js');

const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example' };
const COLECAO = '05bee7a3-9ea0-486d-89bc-34b32684f0c7';

const MANIFESTO = grounding.manifesto();
const DOC = MANIFESTO.documents[0];
const ID1 = grounding.chunkId(DOC, DOC.chunks[0]);

let chamadasHttp = [];
let respostaCompletion = null;

function armarTransporte() {
  chamadasHttp = [];
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => [] });
  orchestration._clearDeploymentCache();
  grounding._resetForTests();
  orchestration._setHttp(async (dest, config) => {
    chamadasHttp.push(config);
    // ORDEM IMPORTA: a URL do completion CONTÉM "deployments" (o mesmo cuidado
    // da suíte irmã). Casar o caminho mais específico primeiro.
    if (config.url.includes('/completion')) return respostaCompletion(config);
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/document-grounding/')) {
      if (config.method === 'GET') {
        return { status: 200, data: { count: 1, resources: [{
          id: COLECAO, title: grounding.collectionName(),
          embeddingConfig: { modelName: 'text-embedding-3-large' },
          metadata: [{ key: 'hash', value: [MANIFESTO.hash] }],
        }] } };
      }
      return { status: 202, data: {} };
    }
    if (config.url.includes('/lm/deployments')) {
      return { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/d1' }] } };
    }
    throw new Error(`URL inesperada: ${config.url}`);
  });
}

const envelope = (summary, sections = []) => JSON.stringify({ summary, sections });

const completionOk = (summary, sections) => () => ({
  status: 200,
  data: {
    orchestration_result: {
      choices: [{ message: { role: 'assistant', content: envelope(summary, sections) }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 700, completion_tokens: 120, total_tokens: 820 },
    },
    module_results: { grounding: { message: 'ok', data: { grounding_query: 'grounding call', grounding_result: `[${ID1}] trecho` } } },
  },
});

/** Erro do Orchestration com o corpo MEDIDO do content filter (2026-09-03). */
const completionFiltrada = () => () => {
  const e = new Error('bloqueio');
  e.response = {
    status: 400,
    data: {
      request_id: 'x', code: 400,
      message: '400 - Filtering Module - Input Filter: Filtering module blocked content: content violated a configured category.',
      location: 'Filtering Module - Input Filter',
    },
  };
  throw e;
};

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
async function falha(promise) {
  try { await promise; } catch (e) { return e; }
  return null;
}
const codeDe = (e) => String(e?.code ?? e?.error?.code ?? e?.reason?.code ?? '');
const is403 = (e) => Number(e?.code) === 403 || /403|forbidden/i.test(`${codeDe(e)} ${e?.message}`);

/**
 * UMA JANELA POR CASO — isolamento por DADO, como a suíte irmã.
 *
 * A narrativa é cacheável: escopo + janela + profundidade + língua + versão do
 * acervo dão a chave. Dois casos com a mesma janela fariam o segundo acertar o
 * cache do primeiro e medir o caminho errado em silêncio — foi o que aconteceu na
 * primeira execução desta suíte, e o sintoma foi um envelope sem seções que
 * ninguém tinha pedido. Janela própria por caso, e o comprimento é o nome do caso.
 *
 * As datas são RELATIVAS ao relógio. O produto executa "os últimos N dias até
 * agora", com N do comprimento da janela pedida (`diasDaJanela`,
 * srv/lib/ai/narrative.js); o fim pedido só decide a nota
 * `narrative_window_anchored_now`, quando fica mais de um dia antes de agora, e
 * entra na chave do cache. Todas terminam no começo de hoje (UTC), sem a nota, e
 * a semeadura cai dois dias antes, dentro de todas. Com data fixa, o achado
 * semeado saiu dos "últimos 21 dias" em 2026-10-11, e o TC-IAN-13 passou a
 * reprovar sem que nada no produto tivesse mudado.
 */
const DIA_MS = 86400000;
const HOJE = Math.floor(Date.now() / DIA_MS) * DIA_MS;
const iso = (ms) => new Date(ms).toISOString();
const janela = (dias) => ({ windowFrom: iso(HOJE - dias * DIA_MS), windowTo: iso(HOJE) });
const JANELA = { escopo: janela(30), tenant: janela(21), feliz: janela(7), filtrado: janela(14) };
/** O instante do evento semeado: há dois dias, 09:00 UTC. */
const SEMEADO = HOJE - 2 * DIA_MS + 9 * 3600000;

(async () => {
  const cds = require('@sap/cds');
  let CAO_BOOT;
  let teste;
  try {
    teste = cds.test(ROOT);
    await Promise.race([
      teste,
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'servi');
  }
  clearTimeout(CAO_BOOT);

  const ai = await cds.connect.to('AiAssistService');
  const { INSERT, SELECT } = cds.ql;

  const TENANT_A = 't-ian-a';
  const TENANT_B = 't-ian-b';
  const como = (tenant, roles) => (fn) =>
    ai.tx({ user: new cds.User({ id: `${roles.join('-')}@${tenant}`, roles }), tenant }, fn);
  const A = como(TENANT_A, ['Viewer', 'AI.Read']);
  const semAiRead = como(TENANT_A, ['Viewer']);

  // ── semeadura: cada tenant com a SUA evidência, e um sentinela por tenant ──
  const SENTINELA = { [TENANT_A]: 'ATOR-SO-DO-A@exemplo.test', [TENANT_B]: 'ATOR-SO-DO-B@exemplo.test' };
  const uid = (p, n) => `${p}-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  async function semear(tenant, marca) {
    await cds.tx({ tenant }, async (tx) => {
      await tx.run(INSERT.into('mav.context.Sources').entries({ ID: uid(marca, 1), destinationName: `D_${marca}`, connectorType: 'AUDITLOG', enabled: false }));
      await tx.run(INSERT.into('mav.context.Rules').entries({ ID: uid(marca, 2), name: `Regra do ${marca}`, description: 'x', criticality: 'HIGH', origin: 'USER' }));
      await tx.run(INSERT.into('mav.context.RuleVersions').entries({ rule_ID: uid(marca, 2), versionNo: 1, definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'rolecollection.created' }), publishedAt: '2026-08-01T00:00:00Z', publishedBy: 'teste', origin: 'USER' }));
      await tx.run(INSERT.into('mav.context.Events').entries({
        ID: uid(marca, 3), source_ID: uid(marca, 1), nativeEventId: `n-${marca}`, payloadHash: `h-${marca}`,
        occurredAt: iso(SEMEADO), classifiedAt: iso(SEMEADO + 60000),
        normalized: JSON.stringify({ eventType: 'rolecollection.created', category: 'btp.audit', actorId: SENTINELA[tenant] }),
      }));
      await tx.run(INSERT.into('mav.context.Findings').entries({
        ID: uid(marca, 4), event_ID: uid(marca, 3), rule_ID: uid(marca, 2), versionNo: 1,
        criticality: 'HIGH', status: 'NEW', detectedAt: iso(SEMEADO + 120000),
      }));
    });
  }
  await semear(TENANT_A, 'aaaaaaaa');
  await semear(TENANT_B, 'bbbbbbbb');

  const corpoDaGeracao = () => {
    const c = chamadasHttp.filter((x) => x.url.includes('/completion')).pop();
    return c ? JSON.stringify(c.data) : '';
  };

  // ── TC-IAN-13 (proibitivo) ────────────────────────────────────────────────
  //
  // ESCOPO DESTE CASO, e o que ele deliberadamente NÃO mede. O isolamento entre
  // TENANTS no banco é propriedade do CONTÊINER (um HDI por assinante), não de
  // uma cláusula `WHERE` do produto — e este degrau roda sobre um SQLite único.
  // Medido na primeira execução desta suíte: dado semeado sob um tenant é
  // visível na transação do outro, porque não há dois bancos. Afirmar isolamento
  // de tenant aqui seria afirmar o que o ambiente não pode provar; ele é
  // exercido na porta de runtime, contra o contêiner real.
  //
  // O que ESTE degrau prova, e prova de verdade: as portas de autorização (401,
  // 403, antes de qualquer chamada paga), a visibilidade POR DONO — que é código
  // deste serviço, não do contêiner — e que o dado pessoal do próprio tenant não
  // chega cru ao provedor.
  await check('TC-IAN-13: portas de autorização barram antes de gerar, a leitura é do dono e o dado pessoal não sai cru', async () => {
    armarTransporte();
    respostaCompletion = completionOk('nunca chamado');

    // (a) 403 sem AI.Read, ANTES de qualquer chamada paga.
    const e403 = await falha(semAiRead((tx) => tx.send('composeNarrative', { scope: {}, period: JANELA.escopo, depth: 'SUMMARY' })));
    assert.ok(e403, 'usuário sem AI.Read narrou');
    assert.ok(is403(e403), `esperava 403 de escopo — veio '${codeDe(e403)}': ${e403.message}`);
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, 0,
      'o 403 tem de barrar ANTES de qualquer chamada ao modelo');

    // (b) 401 sem autenticação nenhuma — a porta HTTP, não a do serviço.
    const semToken = await teste.post('/ai/composeNarrative', { scope: {}, period: JANELA.escopo, depth: 'SUMMARY' })
      .then((r) => ({ status: r.status }), (err) => ({ status: err?.response?.status ?? err?.status ?? 0 }));
    assert.strictEqual(semToken.status, 401, `esperava 401 sem autenticação — veio ${semToken.status}`);

    // (c) a evidência do tenant chega ao prompt, e o dado pessoal dela NÃO chega cru.
    armarTransporte();
    respostaCompletion = completionOk('Resumo do recorte de A.');
    const rA = await A((tx) => tx.send('composeNarrative', { scope: {}, period: JANELA.tenant, depth: 'FULL' }));
    assert.ok(rA && rA.summary, 'a narrativa não devolveu resumo');
    const corpoA = corpoDaGeracao();
    assert.ok(corpoA.includes('Regra do aaaaaaaa'),
      'o prompt não carrega a evidência semeada — o caso mediria o vácuo');
    assert.ok(!corpoA.includes(SENTINELA[TENANT_A]),
      'o ator foi ao modelo CRU — a redação não alcançou os atributos da linha de exemplo');
    assert.ok(!corpoA.includes(SENTINELA[TENANT_B]),
      'um valor que este recorte não contém apareceu no prompt');

    // (d) VISIBILIDADE POR DONO: a projeção do serviço filtra por `createdBy`, e
    // isso é código deste serviço — outro usuário não lê o trace alheio.
    const doDono = await A((tx) => tx.read('AiTraces'));
    assert.ok(doDono.length >= 1, 'o dono não enxerga o próprio trace');
    assert.ok(doDono.every((t) => String(t.operation).startsWith('narrative.')),
      `o dono enxergou trace de outra superfície: ${doDono.map((t) => t.operation).join(', ')}`);
    const deOutro = await ai.tx(
      { user: new cds.User({ id: 'ninguem@t-ian-a', roles: ['Viewer', 'AI.Read'] }), tenant: TENANT_A },
      (tx) => tx.read('AiTraces'),
    );
    assert.strictEqual(deOutro.length, 0,
      `outro usuário do MESMO tenant enxergou ${deOutro.length} trace(s) que não são dele`);
  });

  // ── TC-IAN-14 ─────────────────────────────────────────────────────────────
  await check('TC-IAN-14: 200 pela action real, FILTERED como desfecho, escopo inexistente 404 tipado, e a ficha servida', async () => {
    // (a) 200 com fundamentação e citação conferida.
    armarTransporte();
    respostaCompletion = completionOk('Resumo.', [{ title: 'Dado pessoal', text: 'Há tratamento.', anchorIds: ['agg:total'], citationIds: [ID1] }]);
    const ok = await A((tx) => tx.send('composeNarrative', { scope: {}, period: JANELA.feliz, depth: 'FULL' }));
    assert.strictEqual(ok.cached, false, 'o caminho feliz veio do cache de outro caso — janela própria por caso');
    assert.strictEqual(ok.outcome, 'OK');
    assert.strictEqual(ok.grounded, true, 'o acervo estava dublado como pronto e a narrativa não se declarou fundamentada');
    assert.strictEqual(ok.citationsVerified, true);
    assert.strictEqual(JSON.parse(ok.sections).length, 1, 'a seção do envelope não chegou ao resultado');
    const citacoes = JSON.parse(ok.citations);
    assert.strictEqual(citacoes.length, 1, `esperava 1 citação conferida — veio ${citacoes.length}`);
    assert.strictEqual(citacoes[0].excerpt, DOC.chunks[0].text, 'o excerto exibido não é o texto do acervo');
    assert.ok(ok.traceId, 'a narrativa não devolveu o trace');
    assert.strictEqual(ok.libraryVersion, MANIFESTO.version);

    // (b) FILTERED é DESFECHO no resultado, não envelope de erro — e o trace fica.
    armarTransporte();
    respostaCompletion = completionFiltrada();
    const filtrado = await A((tx) => tx.send('composeNarrative', { scope: {}, period: JANELA.filtrado, depth: 'SUMMARY' }));
    assert.strictEqual(filtrado.outcome, 'FILTERED', 'o bloqueio não voltou como desfecho no resultado');
    assert.strictEqual(filtrado.summary, null, 'texto entregue num turno bloqueado');
    assert.ok(filtrado.traceId, 'o bloqueio não deixou trace — erro e registro viraram mutuamente exclusivos');
    // Leitura no NÍVEL DO BANCO: a tx do serviço resolve nomes contra as
    // projeções dele, e o que interessa aqui é o que FOI PERSISTIDO.
    const traceFiltrado = await cds.tx({ tenant: TENANT_A },
      (tx) => tx.run(SELECT.one.from('mav.context.AiTraces').where({ ID: filtrado.traceId })));
    assert.strictEqual(traceFiltrado.outcome, 'FILTERED');
    assert.strictEqual(traceFiltrado.output, null, 'o trace de bloqueio guardou texto');

    // (c) escopo inexistente → 404 tipado, sem uma única chamada paga.
    armarTransporte();
    respostaCompletion = completionOk('nunca chamado');
    const e404 = await falha(A((tx) => tx.send('composeNarrative', {
      scope: { system: 'cccccccc-0000-4000-8000-000000000099' }, period: JANELA.feliz, depth: 'SUMMARY',
    })));
    assert.ok(e404, 'escopo inexistente foi aceito');
    assert.match(codeDe(e404), /ai_scope_not_found/, `esperava ai_scope_not_found — veio '${codeDe(e404)}': ${e404.message}`);
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, 0,
      'o escopo inexistente foi conferido DEPOIS de gerar');

    // (d) profundidade inválida → 400 tipado, também antes de gerar.
    const e400 = await falha(A((tx) => tx.send('composeNarrative', { scope: {}, period: JANELA.feliz, depth: 'PROFUNDA' })));
    assert.ok(e400, 'profundidade inválida foi aceita');
    assert.match(codeDe(e400), /ai_narrative_depth_invalid/, `esperava ai_narrative_depth_invalid — veio '${codeDe(e400)}'`);

    // (e) janela invertida → 400 tipado.
    const eJanela = await falha(A((tx) => tx.send('composeNarrative', {
      scope: {}, period: { windowFrom: JANELA.feliz.windowTo, windowTo: JANELA.feliz.windowFrom }, depth: 'SUMMARY',
    })));
    assert.ok(eJanela, 'janela invertida foi aceita');
    assert.match(codeDe(eJanela), /ai_narrative_period_invalid/, `esperava ai_narrative_period_invalid — veio '${codeDe(eJanela)}'`);

    // (f) a ficha é servida, sem geração e sem custo.
    const nAntes = chamadasHttp.length;
    const ficha = await A((tx) => tx.send('aiFactsheet', {}));
    const f = JSON.parse(ficha);
    assert.ok(Array.isArray(f.operations), 'a ficha não trouxe as operações');
    assert.ok(f.operations.some((o) => o.operation === 'narrative.full'), 'a ficha servida não lista a operação da narrativa');
    assert.strictEqual(f.regulatoryLibrary.hash, MANIFESTO.hash, 'a ficha servida não publica o acervo em vigor');
    assert.deepStrictEqual(f.scopes, ['AI.Read']);
    assert.strictEqual(chamadasHttp.length, nAntes, 'a ficha fez chamada ao modelo — ela é leitura de configuração');
  });

  orchestration._setHttp(null);
  destinations._setLookup(null);
  metering._setPlatformReader(null);
  grounding._resetForTests();

  if (passed + failures !== 2) {
    say(`ERRO DE VACUIDADE: esperados 2 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
