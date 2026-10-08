#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-IAGP-12/14/15/16/17/18/19/20/21/22/23/26/27 — a camada de IA conforme ao
// golden path (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH) contra o SERVIÇO REAL
// (`cds.test`, perfil test/sqlite; contrato de saída 0/42/FAIL de
// docs/standards/testing.md §2).
//
// A bancada unitária (`test/lib/test-ai-fundacao.js`) prova a porta de modelo e
// o desligamento sem CAP. O que SÓ aqui se prova, porque exige as actions
// despachadas e o SQLite gravando de verdade:
//
//   • IDENTIDADE: `modelo@versão` no resultado, na linha e no metering — e na
//     CHAVE do cache: trocar a identidade é miss nas duas superfícies que cacheiam.
//   • REGISTRO DE GERAÇÃO: a lista `generations` de cada superfície, com o par de
//     prompt que a ficha da capacidade publica; a linha FAILED, fora do cache, em
//     cada superfície que gera.
//   • DESLIGAMENTO: 503 tipado na entrada dos handlers, sem HTTP e sem cache; o
//     que não gera continua respondendo.
//   • DADO PESSOAL: a anotação no modelo servido, e zero eventos na trilha.
//
// A IDENTIDADE É ENVOLVIDA ANTES DE QUALQUER OUTRO `require` DE `srv/`. A porta,
// o serviço e a narrativa desestruturam `identidadeDoModelo` ao carregar; só
// trocando a função no objeto exportado ANTES disso os três enxergam o mesmo
// sufixo (TC-IAGP-15). É por isso que o `module.exports` do registry é objeto
// simples.
//
// Lições herdadas de test-ai-chat-surface.js: o dublê roteia `/completion`
// PRIMEIRO (a URL de completion contém "deployments"), e o isolamento é POR DADO
// — cada caso semeia o próprio sistema e os próprios achados e conversa com o
// próprio usuário; a narrativa de cada caso tem janela e escopo próprios.
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

// ── a identidade do modelo, controlável — ANTES de qualquer outro módulo de srv/ ─
const policy = require('../../srv/lib/ai/model-policy.js');
const identidadeOriginal = policy.identidadeDoModelo;
let sufixoDaIdentidade = '';
policy.identidadeDoModelo = (p) => `${identidadeOriginal(p)}${sufixoDaIdentidade}`;

const orchestration = require('../../srv/lib/ai/orchestration.js');
const destinations = require('../../srv/lib/destinations.js');
const metering = require('../../srv/lib/ai/metering.js');
const grounding = require('../../srv/lib/ai/grounding.js');

// ── dublê de transporte ─────────────────────────────────────────────────────
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example' };
const COLECAO = '05bee7a3-9ea0-486d-89bc-34b32684f0c7';
const MANIFESTO = grounding.manifesto();

/** Tokens por tipo de geração — números DIFERENTES, para dizer qual item contou o quê. */
const TOKENS = Object.freeze({
  plan: Object.freeze({ prompt: 40, completion: 12 }),
  chat: Object.freeze({ prompt: 700, completion: 120 }),
  title: Object.freeze({ prompt: 60, completion: 8 }),
  branch: Object.freeze({ prompt: 90, completion: 30 }),
  explain: Object.freeze({ prompt: 500, completion: 90 }),
  narrative: Object.freeze({ prompt: 800, completion: 150 }),
});
const TEXTO = Object.freeze({
  plan: '{"view":"findings"}',
  chat: JSON.stringify({ answer: 'Resposta de teste.', anchorIds: [], followUps: [] }),
  title: 'Título de teste',
  branch: 'Resumo herdado de teste',
  explain: 'Explicação de teste.\nANCHORS: []',
  narrative: JSON.stringify({ summary: 'Resumo da narrativa de teste.', sections: [] }),
});

let chamadas = [];          // completions atendidas: [{ tipo }]
let httpTotal = 0;          // TODA chamada que atravessou o transporte, de qualquer URL
let falhar = new Map();     // tipo → 'rede' | 'http500': a completion daquele tipo cai
let usoNaFalha = null;      // usage no corpo do erro http500, quando o caso pede

function maxTokensDe(config) {
  const mods = config && config.data && config.data.orchestration_config
    && config.data.orchestration_config.module_configurations;
  const llm = mods && mods.llm_module_config;
  return llm && llm.model_params && llm.model_params.max_tokens;
}

/**
 * Qual geração está sendo atendida — pelo TETO DE SAÍDA da política, o mesmo
 * critério das suítes irmãs: todas vão para a mesma URL, e o registry garante
 * tetos distintos (as duas profundidades da narrativa são o mesmo tipo aqui).
 */
function tipoDe(config) {
  const teto = maxTokensDe(config);
  const porTeto = {
    [policy.policyOf('copilot.plan').model_params.max_tokens]: 'plan',
    [policy.policyOf('copilot.chat').model_params.max_tokens]: 'chat',
    [policy.policyOf('copilot.title').model_params.max_tokens]: 'title',
    [policy.policyOf('copilot.branch').model_params.max_tokens]: 'branch',
    [policy.policyOf('finding.explain').model_params.max_tokens]: 'explain',
    [policy.policyOf('narrative.summary').model_params.max_tokens]: 'narrative',
    [policy.policyOf('narrative.full').model_params.max_tokens]: 'narrative',
  };
  const tipo = porTeto[teto];
  if (!tipo) throw new Error(`teto de saída fora do registry de política: ${teto}`);
  return tipo;
}

/**
 * As duas formas de queda: `rede` é o socket que cai sem resposta (sem
 * `request_id`, sem consumo); `http500` é a resposta de erro do provedor, com o
 * `request_id` no corpo e, quando o caso pede, o consumo já medido.
 */
function quedaDe(tipo, forma) {
  if (forma === 'rede') {
    const e = new Error('socket hang up');
    e.code = 'ECONNRESET';
    return e;
  }
  const e = new Error('Request failed with status code 500');
  e.response = {
    status: 500,
    data: {
      request_id: `req-falha-${tipo}`, code: 500, message: 'Internal Server Error', location: 'LLM Module',
      ...(usoNaFalha ? { module_results: { llm: { usage: usoNaFalha } } } : {}),
    },
  };
  return e;
}

function armarTransporte() {
  chamadas = [];
  httpTotal = 0;
  falhar = new Map();
  usoNaFalha = null;
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => [] });
  orchestration._clearDeploymentCache();
  grounding._resetForTests();
  orchestration._setHttp(async (dest, config) => {
    httpTotal += 1;
    // ORDEM IMPORTA: a URL do completion CONTÉM "deployments".
    if (config.url.includes('/completion')) {
      const tipo = tipoDe(config);
      chamadas.push({ tipo });
      if (falhar.has(tipo)) throw quedaDe(tipo, falhar.get(tipo));
      const t = TOKENS[tipo];
      return {
        status: 200,
        data: {
          request_id: `req-${tipo}`,
          orchestration_result: {
            choices: [{ message: { role: 'assistant', content: TEXTO[tipo] }, finish_reason: 'stop' }],
            usage: { prompt_tokens: t.prompt, completion_tokens: t.completion, total_tokens: t.prompt + t.completion },
          },
        },
      };
    }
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

/**
 * UMA JANELA POR CASO de narrativa: a narrativa cacheia por escopo, janela,
 * profundidade, língua, acervo e modelo, e dois casos na mesma chave mediriam o
 * caminho errado em silêncio (lição da suíte da narrativa).
 */
const JANELA = Object.freeze({
  pares: { windowFrom: '2026-09-01T00:00:00.000Z', windowTo: '2026-09-08T00:00:00.000Z' },
  cache: { windowFrom: '2026-09-02T00:00:00.000Z', windowTo: '2026-09-09T00:00:00.000Z' },
  falha: { windowFrom: '2026-09-03T00:00:00.000Z', windowTo: '2026-09-10T00:00:00.000Z' },
  desligada: { windowFrom: '2026-09-04T00:00:00.000Z', windowTo: '2026-09-11T00:00:00.000Z' },
});

// ── plumbing da bateria ─────────────────────────────────────────────────────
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
const statusDe = (e) => Number(e?.status ?? e?.statusCode ?? 0);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * O par de prompt de cada operação, LIDO da seção 5 da ficha da capacidade que
 * responde por ela — a ficha é o documento que se audita, e o caso compara o
 * que o registro grava com o que ela publica.
 */
function paresDasFichas() {
  const pares = new Map();
  for (const cap of policy.capacidades()) {
    const texto = fs.readFileSync(path.join(ROOT, 'docs', 'ai', `FICHA_${cap}.md`), 'utf8').replace(/\r\n/g, '\n');
    const secao = texto.split('\n## ').find((s) => s.startsWith('5. Prompts'));
    assert.ok(secao, `a ficha de ${cap} não tem a seção 5`);
    for (const linha of secao.split('\n')) {
      const m = /^\|\s*`([a-z0-9-]+)`\s*\|\s*(v\d+)\s*\|(.+)\|\s*$/.exec(linha);
      if (!m) continue;
      for (const [, op] of m[3].matchAll(/`([a-z.]+)`/g)) {
        pares.set(op, { promptId: m[1], promptVersion: m[2], capability: cap });
      }
    }
  }
  return pares;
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
    falhaDeBoot(e, say, 'servi');
  }
  clearTimeout(CAO_BOOT);

  const ai = await cds.connect.to('AiAssistService');
  const { INSERT, SELECT } = cds.ql;
  // O serviço já carregou: este `require` devolve o MESMO módulo, com a mesma função.
  const { chaveDeCache } = require('../../srv/ai-service.js')._testables;

  const TENANT = 't-iagp';
  const como = (id, roles) => (fn) =>
    ai.tx({ user: new cds.User({ id, roles }), tenant: TENANT }, fn);
  const READ = ['Viewer', 'AI.Read'];
  const bruto = (fn) => cds.tx({ tenant: TENANT }, fn);

  // ── semeadura POR CASO ────────────────────────────────────────────────────
  const DIA = 86400e3;
  const agoraMs = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  let serie = 0;
  const uuid = (n) => `dddddddd-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const turnoId = (n) => `99999999-0000-4000-8000-${String(n).padStart(12, '0')}`;

  /** Sistema + conector + matriz + regra publicada + N achados, só deste caso. */
  async function semear(nome, achados) {
    const base = ++serie * 1000;
    const ids = {
      system: uuid(base + 1), source: uuid(base + 2), matrix: uuid(base + 3), rule: uuid(base + 4),
      findings: [],
    };
    await bruto(async (tx) => {
      await tx.run(INSERT.into('mav.context.Systems').entries({ ID: ids.system, type: 'IAS', name: `Sistema ${nome}` }));
      await tx.run(INSERT.into('mav.context.Sources').entries({
        ID: ids.source, destinationName: `D_${nome.toUpperCase().replace(/-/g, '_')}`, connectorType: 'AUDITLOG',
        enabled: false, system_ID: ids.system,
      }));
      await tx.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: ids.matrix, name: `Matriz ${nome}` }));
      await tx.run(INSERT.into('mav.context.Rules').entries({
        ID: ids.rule, name: `Regra ${nome}`, description: 'Detecta criação de role collection',
        criticality: 'HIGH', origin: 'USER',
      }));
      await tx.run(INSERT.into('mav.context.RuleVersions').entries({
        rule_ID: ids.rule, versionNo: 1,
        definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'rolecollection.created' }),
        publishedAt: iso(agoraMs - 30 * DIA), publishedBy: 'teste', origin: 'USER',
      }));
      for (let i = 0; i < achados.length; i += 1) {
        const { diasAtras, criticality } = achados[i];
        const ev = uuid(base + 100 + i * 2);
        const fi = uuid(base + 101 + i * 2);
        ids.findings.push(fi);
        await tx.run(INSERT.into('mav.context.Events').entries({
          ID: ev, source_ID: ids.source, nativeEventId: `${nome}-n${i}`, payloadHash: `${nome}-h${i}`,
          occurredAt: iso(agoraMs - diasAtras * DIA), classifiedAt: iso(agoraMs - diasAtras * DIA + 60e3),
          normalized: JSON.stringify({ eventType: 'rolecollection.created', category: 'btp.audit', actorId: 'ator@cliente.com' }),
        }));
        await tx.run(INSERT.into('mav.context.Findings').entries({
          ID: fi, event_ID: ev, rule_ID: ids.rule, matrix_ID: ids.matrix, versionNo: 1,
          criticality, status: 'NEW', detectedAt: iso(agoraMs - diasAtras * DIA),
        }));
      }
    });
    return ids;
  }

  const linhasDe = (where) => bruto((tx) => tx.run(SELECT.from('mav.context.AiTraces').where(where)));
  const conversasDe = (dono) => bruto((tx) => tx.run(
    SELECT.from('mav.context.AiConversations').where({ createdBy: dono })));
  const mensagensDe = (where) => bruto((tx) => tx.run(SELECT.from('mav.context.AiMessages').where(where)));
  const geracoesDe = (linha) => JSON.parse((linha && linha.generations) || '[]');
  const identidade = (op) => policy.identidadeDoModelo(policy.policyOf(op));
  const umTurno = (eu, seed, n) => eu((tx) => tx.send('chat', {
    message: 'Como está o ambiente?', scope: { system: seed.system }, clientTurnId: turnoId(n),
  }));

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-12 — a identidade no resultado, na linha e no metering
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-12: modelo@versão no ExplainResult, em AiTraces.model e na chave de AiConsumptionCounters', async () => {
    const seed = await semear('identidade', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('identidade@teste', READ);
    armarTransporte();
    const esperado = identidadeOriginal(policy.policyOf('finding.explain'));
    assert.match(esperado, /^gpt-4o-mini@\d{4}-\d{2}-\d{2}$/, `identidade fora da forma modelo@versão: ${esperado}`);
    const contadores = () => bruto((tx) => tx.run(
      SELECT.from('mav.context.AiConsumptionCounters').where({ operation: 'finding.explain' })));
    const chamadasDe = (linhas, modelo) => linhas
      .filter((l) => l.model === modelo).reduce((s, l) => s + Number(l.calls), 0);
    const antes = chamadasDe(await contadores(), esperado);

    const r = await eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));
    assert.strictEqual(r.cached, false, 'a explicação veio do cache de outro caso');
    assert.strictEqual(r.model, esperado, `ExplainResult.model — veio ${r.model}`);
    const [linha] = await linhasDe({ ID: r.traceId });
    assert.ok(linha, 'a linha da explicação não foi gravada');
    assert.strictEqual(linha.model, esperado, `AiTraces.model — veio ${linha.model}`);
    const depois = await contadores();
    assert.strictEqual(chamadasDe(depois, esperado), antes + 1,
      `o metering não contou a chamada sob a identidade ${esperado}: ${JSON.stringify(depois.map((l) => [l.model, l.calls]))}`);
    const semVersao = depois.filter((l) => !String(l.model).includes('@'));
    assert.strictEqual(semVersao.length, 0,
      `linha de metering com o nome do modelo sem versão: ${semVersao.map((l) => l.model).join(', ')}`);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-14 — o par de prompt de cada item é o da ficha
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-14: nas quatro superfícies, todo item de generations tem o par de prompt da seção 5 da ficha', async () => {
    const pares = paresDasFichas();
    const seed = await semear('pares', [{ diasAtras: 1, criticality: 'HIGH' }, { diasAtras: 2, criticality: 'LOW' }]);
    const DONO = 'pares@teste';
    const eu = como(DONO, READ);
    armarTransporte();

    const explicado = await eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));
    const turno = await umTurno(eu, seed, 1401);
    const narrado = await eu((tx) => tx.send('composeNarrative', {
      scope: { system: seed.system }, period: JANELA.pares, depth: 'SUMMARY',
    }));
    const preparo = await eu((tx) => tx.send('prepareBranch', { conversation: turno.conversationId }));
    assert.deepStrictEqual([explicado.outcome, turno.outcome, narrado.outcome], ['OK', 'OK', 'OK']);
    assert.strictEqual(preparo.generated, true, 'o preparo não gerou — a linha copilot.branch não existiria');

    const itens = (await linhasDe({ createdBy: DONO })).flatMap(geracoesDe);
    const operacoes = new Set(itens.map((i) => i.operation));
    for (const op of ['finding.explain', 'copilot.plan', 'copilot.title', 'copilot.chat', 'narrative.summary', 'copilot.branch']) {
      assert.ok(operacoes.has(op), `anti-vacuidade: nenhum item de ${op} nas linhas das quatro superfícies`);
    }
    for (const item of itens) {
      const par = pares.get(item.operation);
      assert.ok(par, `a operação ${item.operation} não aparece na seção 5 de ficha nenhuma`);
      assert.strictEqual(`${item.promptId}/${item.promptVersion}`, `${par.promptId}/${par.promptVersion}`,
        `${item.operation}: o registro grava um par de prompt que a ficha de ${par.capability} não publica`);
      assert.strictEqual(policy.policyOf(item.operation).capability, par.capability,
        `${item.operation} está na ficha de ${par.capability}, e o registry a dá a outra capacidade`);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-15 — o modelo na chave do cache, nas duas superfícies que cacheiam
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-15: identidade trocada é miss na explicação e na narrativa; a original volta a acertar; a chave é chaveDeCache', async () => {
    const seed = await semear('chave', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'chave@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    const explicar = () => eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));
    const narrar = () => eu((tx) => tx.send('composeNarrative', {
      scope: { system: seed.system }, period: JANELA.cache, depth: 'SUMMARY',
    }));
    const original = identidade('finding.explain');
    const TROCA = '#outra-versao';

    const e1 = await explicar();
    const n1 = await narrar();
    assert.deepStrictEqual([e1.cached, n1.cached], [false, false], 'a primeira geração veio do cache');
    const [linhaE1] = await linhasDe({ ID: e1.traceId });
    assert.strictEqual(linhaE1.cacheKey, chaveDeCache(linhaE1.contextHash, original),
      'a chave gravada da explicação não é chaveDeCache(contextHash, identidade)');
    assert.notStrictEqual(linhaE1.cacheKey, linhaE1.contextHash,
      'a chave da explicação é o contextHash cru — o modelo ficou fora dela');

    let e2;
    let n2;
    sufixoDaIdentidade = TROCA;
    try {
      e2 = await explicar();
      n2 = await narrar();
    } finally {
      sufixoDaIdentidade = '';
    }
    assert.strictEqual(e2.model, `${original}${TROCA}`,
      `a identidade trocada não chegou à porta de modelo — veio ${e2.model}`);
    assert.strictEqual(e2.cached, false, 'com a identidade trocada a explicação veio do cache: o modelo não está na chave');
    assert.strictEqual(n2.cached, false, 'com a identidade trocada a narrativa veio do cache: o modelo não está no hash');
    const [linhaE2] = await linhasDe({ ID: e2.traceId });
    assert.strictEqual(linhaE2.contextHash, linhaE1.contextHash,
      'a evidência mudou entre as chamadas — o miss não seria do modelo');
    assert.strictEqual(linhaE2.cacheKey, chaveDeCache(linhaE2.contextHash, `${original}${TROCA}`),
      'a chave da linha nova não é a da identidade trocada');

    const e3 = await explicar();
    const n3 = await narrar();
    assert.strictEqual(e3.cached, true, 'de volta à identidade original, a explicação tinha de acertar o cache');
    assert.strictEqual(e3.traceId, e1.traceId, 'o acerto da explicação não veio da linha original');
    assert.strictEqual(n3.cached, true, 'de volta à identidade original, a narrativa tinha de acertar o cache');
    assert.strictEqual(n3.traceId, n1.traceId, 'o acerto da narrativa não veio da linha original');
    assert.strictEqual((await linhasDe({ finding_ID: seed.findings[0] })).length, 2,
      'uma linha de explicação por identidade');
    assert.strictEqual((await linhasDe({ createdBy: DONO, operation: 'narrative.summary' })).length, 2,
      'uma linha de narrativa por identidade');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-16 — as gerações do 1º turno
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-16: o 1º turno lista plano, resposta e título — par de prompt, identidade, três contadores e OK em cada', async () => {
    const seed = await semear('turno', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('turno@teste', READ);
    armarTransporte();
    const r = await umTurno(eu, seed, 1601);
    assert.strictEqual(r.outcome, 'OK');
    const [linha] = await linhasDe({ conversation_ID: r.conversationId, operation: 'copilot.chat' });
    assert.ok(linha, 'a linha do turno não foi gravada');
    const itens = geracoesDe(linha);
    assert.strictEqual(itens.length, 3, `um item por chamada ao modelo — três no 1º turno; vieram ${itens.length}`);
    const tipoDaOp = { 'copilot.plan': 'plan', 'copilot.chat': 'chat', 'copilot.title': 'title' };
    assert.deepStrictEqual(itens.map((i) => i.operation).sort(), Object.keys(tipoDaOp).sort());
    for (const item of itens) {
      const tipo = tipoDaOp[item.operation];
      const t = TOKENS[tipo];
      assert.ok(item.promptId && item.promptVersion, `${item.operation} sem par de prompt`);
      assert.strictEqual(item.model, identidade(item.operation), `${item.operation}: identidade — veio ${item.model}`);
      assert.strictEqual(item.outcome, 'OK', `${item.operation}: desfecho — veio ${item.outcome}`);
      assert.deepStrictEqual([item.promptTokens, item.completionTokens, item.totalTokens],
        [t.prompt, t.completion, t.prompt + t.completion], `${item.operation}: os três contadores`);
      assert.strictEqual(item.requestId, `req-${tipo}`, `${item.operation}: request_id da resposta — veio ${item.requestId}`);
      assert.strictEqual(item.finishReason, 'stop');
      assert.ok(Number.isFinite(item.durationMs) && item.durationMs >= 0, `${item.operation}: duração inválida`);
    }
    assert.strictEqual(linha.promptTokens, itens.reduce((s, i) => s + i.promptTokens, 0),
      'a linha do turno soma os itens que lista');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-17 — falha na explicação
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-17: falha na explicação deixa linha FAILED fora do cache, e o pedido seguinte gera de novo', async () => {
    const seed = await semear('falha-explica', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('falha-explica@teste', READ);
    armarTransporte();
    falhar.set('explain', 'rede');
    const explicar = () => eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));

    const e = await falha(explicar());
    assert.ok(e, 'a explicação com o transporte caído não falhou');
    assert.strictEqual(codeDe(e), 'ai_call_failed', `veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(statusDe(e), 502);
    const linhas = await linhasDe({ finding_ID: seed.findings[0] });
    assert.strictEqual(linhas.length, 1, `a falha deixa UMA linha — vieram ${linhas.length}`);
    const [linha] = linhas;
    assert.strictEqual(linha.outcome, 'FAILED');
    assert.strictEqual(linha.cacheKey, linha.ID, 'a linha de falha disputa a chave do cache — cacheKey tem de ser o ID');
    assert.strictEqual(linha.output, null);
    assert.strictEqual(linha.model, identidade('finding.explain'));
    const itens = geracoesDe(linha);
    assert.strictEqual(itens.length, 1);
    assert.strictEqual(itens[0].outcome, 'FAILED');
    assert.strictEqual(itens[0].requestId, null, 'queda de rede não tem request_id');

    falhar.delete('explain');
    const r = await explicar();
    assert.strictEqual(r.cached, false, 'o pedido seguinte serviu a falha do cache');
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual((await linhasDe({ finding_ID: seed.findings[0] })).length, 2);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-18 — falha só na resposta do turno
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-18: falha só na resposta do turno deixa linha FAILED com plano e título OK, sem mensagem e sem conversa', async () => {
    const seed = await semear('falha-turno', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'falha-turno@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    falhar.set('chat', 'http500');
    usoNaFalha = { prompt_tokens: 650, completion_tokens: 0, total_tokens: 650 };
    const TURNO = turnoId(1801);
    const pedido = { message: 'Panorama do período.', scope: { system: seed.system }, clientTurnId: TURNO };

    const e = await falha(eu((tx) => tx.send('chat', pedido)));
    assert.ok(e, 'o turno com a resposta caída não falhou');
    assert.strictEqual(codeDe(e), 'ai_call_failed', `veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(statusDe(e), 502);
    assert.strictEqual((await conversasDe(DONO)).length, 0, 'a falha da resposta deixou conversa');
    assert.strictEqual((await mensagensDe({ clientTurnId: TURNO })).length, 0, 'a falha da resposta deixou mensagem');
    const linhas = await linhasDe({ createdBy: DONO });
    assert.strictEqual(linhas.length, 1, `a falha deixa UMA linha — vieram ${linhas.length}`);
    const [linha] = linhas;
    assert.strictEqual(linha.operation, 'copilot.chat');
    assert.strictEqual(linha.outcome, 'FAILED');
    assert.strictEqual(linha.conversation_ID, null, 'a conversa nova não nasceu, e a linha não pode apontar para ela');
    assert.strictEqual(linha.cacheKey, linha.ID);
    assert.strictEqual(linha.output, null);
    assert.ok(linha.plan && linha.plan.length > 2, 'o plano executado não ficou na linha de falha');
    const porOp = new Map(geracoesDe(linha).map((i) => [i.operation, i]));
    assert.deepStrictEqual([...porOp.keys()].sort(), ['copilot.chat', 'copilot.plan', 'copilot.title']);
    assert.strictEqual(porOp.get('copilot.plan').outcome, 'OK', 'o plano foi pago e tem de constar como OK');
    assert.strictEqual(porOp.get('copilot.title').outcome, 'OK', 'o título foi pago e tem de constar como OK');
    const resposta = porOp.get('copilot.chat');
    assert.strictEqual(resposta.outcome, 'FAILED');
    assert.strictEqual(resposta.requestId, 'req-falha-chat', 'o request_id do corpo de erro não chegou ao item');
    assert.deepStrictEqual([resposta.promptTokens, resposta.completionTokens, resposta.totalTokens], [650, 0, 650],
      'o consumo informado no corpo de erro não chegou ao item');
    assert.strictEqual(linha.promptTokens, TOKENS.plan.prompt + TOKENS.title.prompt + 650,
      'a linha de falha soma o plano, o título e o consumo da resposta que falhou');

    // O reenvio do MESMO turno, com o transporte de volta, é turno novo: a falha
    // não ocupou a chave de idempotência.
    falhar.delete('chat');
    usoNaFalha = null;
    const r = await eu((tx) => tx.send('chat', pedido));
    assert.strictEqual(r.replayed, false);
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual((await conversasDe(DONO)).length, 1);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-19 — falha na narrativa
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-19: falha na narrativa deixa linha FAILED fora do cache, e o pedido seguinte gera de novo', async () => {
    const seed = await semear('falha-narra', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'falha-narra@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    falhar.set('narrative', 'rede');
    const narrar = () => eu((tx) => tx.send('composeNarrative', {
      scope: { system: seed.system }, period: JANELA.falha, depth: 'SUMMARY',
    }));

    const e = await falha(narrar());
    assert.ok(e, 'a narrativa com o transporte caído não falhou');
    assert.strictEqual(codeDe(e), 'ai_call_failed', `veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(statusDe(e), 502);
    const linhas = await linhasDe({ createdBy: DONO });
    assert.strictEqual(linhas.length, 1, `a falha deixa UMA linha — vieram ${linhas.length}`);
    const [linha] = linhas;
    assert.strictEqual(linha.operation, 'narrative.summary');
    assert.strictEqual(linha.outcome, 'FAILED');
    assert.strictEqual(linha.cacheKey, linha.ID, 'a linha de falha disputa a chave do cache — cacheKey tem de ser o ID');
    assert.strictEqual(linha.output, null);
    assert.deepStrictEqual([linha.finding_ID, linha.conversation_ID], [null, null]);
    const itens = geracoesDe(linha);
    assert.deepStrictEqual(itens.map((i) => `${i.operation}:${i.outcome}`), ['narrative.summary:FAILED']);

    falhar.delete('narrative');
    const r = await narrar();
    assert.strictEqual(r.cached, false, 'o pedido seguinte serviu a falha do cache');
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual((await linhasDe({ createdBy: DONO })).length, 2);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-20 — a linha do preparo de bifurcação, e a estatística que não muda
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-20: o preparo grava copilot.branch na conversa de origem; a estatística segue igual, também com uma falha', async () => {
    const seed = await semear('bifurca', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'bifurca@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    const r1 = await umTurno(eu, seed, 2001);
    const conv = r1.conversationId;
    await eu((tx) => tx.send('chat', { conversation: conv, message: 'E os críticos?', clientTurnId: turnoId(2002) }));
    const estatistica = () => eu((tx) => tx.send('conversationStats', { conversation: conv }));
    const antes = await estatistica();
    assert.strictEqual(antes.turns, 2, `anti-vacuidade: a conversa tem dois turnos — veio ${antes.turns}`);

    const preparo = await eu((tx) => tx.send('prepareBranch', { conversation: conv }));
    assert.strictEqual(preparo.generated, true, 'o preparo não gerou — não haveria linha a medir');
    const ramos = await linhasDe({ conversation_ID: conv, operation: 'copilot.branch' });
    assert.strictEqual(ramos.length, 1, `o preparo deixa UMA linha copilot.branch na conversa de origem — vieram ${ramos.length}`);
    const [ramo] = ramos;
    assert.strictEqual(ramo.outcome, 'OK');
    assert.strictEqual(ramo.cacheKey, ramo.ID, 'a linha do preparo disputa a chave do cache');
    assert.strictEqual(ramo.output, preparo.summary, 'a linha não guarda o resumo que o preparo devolveu');
    assert.deepStrictEqual(geracoesDe(ramo).map((i) => `${i.operation}|${i.promptId}|${i.promptVersion}|${i.outcome}`),
      ['copilot.branch|chat-branch|v1|OK']);
    assert.strictEqual((await mensagensDe({ conversation_ID: conv })).length, 4, 'o preparo gravou mensagem');
    assert.strictEqual((await conversasDe(DONO)).length, 1, 'o preparo criou conversa');
    assert.deepStrictEqual(await estatistica(), antes, 'a linha do preparo entrou na estatística da conversa');

    // Um 3º turno que falha: a linha FAILED leva a conversa e também não é turno.
    falhar.set('chat', 'rede');
    const e = await falha(eu((tx) => tx.send('chat', { conversation: conv, message: 'E agora?', clientTurnId: turnoId(2003) })));
    falhar.delete('chat');
    assert.strictEqual(codeDe(e), 'ai_call_failed', `veio '${codeDe(e)}'`);
    const falhas = await linhasDe({ conversation_ID: conv, outcome: 'FAILED' });
    assert.strictEqual(falhas.length, 1, 'anti-vacuidade: a falha do 3º turno não deixou linha na conversa');
    assert.deepStrictEqual(await estatistica(), antes, 'a linha de falha entrou na estatística da conversa');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-21 — EXPLICAR_ACHADO desligada
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-21: EXPLICAR_ACHADO desligada — 503 sem HTTP, sem linha e sem servir o cache; a conversa responde', async () => {
    const seed = await semear('desliga-explica', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('desliga-explica@teste', READ);
    armarTransporte();
    const explicar = () => eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));
    await explicar();
    const controle = await explicar();
    assert.strictEqual(controle.cached, true, 'controle: a explicação tinha de estar em cache antes do desligamento');

    process.env.AI_DISABLED_CAPABILITIES = 'EXPLICAR_ACHADO';
    try {
      const http = httpTotal;
      let servida = null;
      const e = await falha(explicar().then((r) => { servida = r; }));
      assert.ok(!servida, `a capacidade desligada serviu a explicação (cached: ${servida && servida.cached})`);
      assert.strictEqual(codeDe(e), 'ai_capability_disabled', `veio '${codeDe(e)}': ${e && e.message}`);
      assert.strictEqual(statusDe(e), 503);
      assert.ok(String(e.message).includes('EXPLICAR_ACHADO'), `a mensagem não nomeia a capacidade: ${e.message}`);
      assert.strictEqual(httpTotal, http, 'a capacidade desligada chamou o transporte');
      assert.strictEqual((await linhasDe({ finding_ID: seed.findings[0] })).length, 1, 'o desligamento deixou linha');

      const turno = await umTurno(eu, seed, 2101);
      assert.strictEqual(turno.outcome, 'OK', 'a conversa caiu junto — o desligamento é por capacidade');
    } finally {
      delete process.env.AI_DISABLED_CAPABILITIES;
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-22 — CONVERSA_DE_RECORTE desligada
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-22: CONVERSA_DE_RECORTE desligada — 503 no turno novo, no replay e no preparo; renomear, listar e excluir respondem', async () => {
    const seed = await semear('desliga-conversa', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'desliga-conversa@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    const pedido = { message: 'Como está o ambiente?', scope: { system: seed.system }, clientTurnId: turnoId(2201) };
    const r1 = await eu((tx) => tx.send('chat', pedido));
    const conv = r1.conversationId;
    const controle = await eu((tx) => tx.send('chat', pedido));
    assert.strictEqual(controle.replayed, true, 'controle: o reenvio do mesmo turno tinha de ser replay');
    const linhasAntes = (await linhasDe({ createdBy: DONO })).length;

    process.env.AI_DISABLED_CAPABILITIES = 'CONVERSA_DE_RECORTE';
    try {
      const http = httpTotal;
      const novo = await falha(eu((tx) => tx.send('chat', {
        message: 'Outra pergunta.', scope: { system: seed.system }, clientTurnId: turnoId(2202),
      })));
      const replay = await falha(eu((tx) => tx.send('chat', pedido)));
      const preparo = await falha(eu((tx) => tx.send('prepareBranch', { conversation: conv })));
      for (const [nome, e] of [['turno novo', novo], ['replay', replay], ['preparo', preparo]]) {
        assert.ok(e, `${nome} respondeu com a capacidade desligada`);
        assert.strictEqual(codeDe(e), 'ai_capability_disabled', `${nome}: veio '${codeDe(e)}': ${e.message}`);
        assert.strictEqual(statusDe(e), 503, `${nome}: status`);
      }
      assert.strictEqual(httpTotal, http, 'a capacidade desligada chamou o transporte');
      assert.strictEqual((await linhasDe({ createdBy: DONO })).length, linhasAntes, 'o desligamento deixou linha');

      const TITULO = 'Renomeada com a capacidade desligada';
      await eu((tx) => tx.send('renameConversation', { conversation: conv, title: TITULO }));
      const lista = await eu((tx) => tx.run(SELECT.from(ai.entities.AiConversations)));
      const renomeada = (lista || []).find((c) => c.ID === conv);
      assert.ok(renomeada, 'a lista não trouxe a conversa do dono');
      assert.strictEqual(renomeada.title, TITULO, 'renomear não respondeu com a capacidade desligada');
      await eu((tx) => tx.send('deleteConversation', { conversation: conv }));
      assert.strictEqual((await conversasDe(DONO)).length, 0, 'excluir não respondeu com a capacidade desligada');
      assert.strictEqual(httpTotal, http, 'a manutenção da conversa chamou o transporte');
    } finally {
      delete process.env.AI_DISABLED_CAPABILITIES;
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-23 — NARRATIVA_DE_EVIDENCIA desligada
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-23: NARRATIVA_DE_EVIDENCIA desligada — 503 na narrativa, sem HTTP e sem linha; a ficha técnica responde', async () => {
    const seed = await semear('desliga-narra', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'desliga-narra@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    process.env.AI_DISABLED_CAPABILITIES = 'NARRATIVA_DE_EVIDENCIA';
    try {
      const http = httpTotal;
      const e = await falha(eu((tx) => tx.send('composeNarrative', {
        scope: { system: seed.system }, period: JANELA.desligada, depth: 'SUMMARY',
      })));
      assert.ok(e, 'a narrativa respondeu com a capacidade desligada');
      assert.strictEqual(codeDe(e), 'ai_capability_disabled', `veio '${codeDe(e)}': ${e.message}`);
      assert.strictEqual(statusDe(e), 503);
      assert.strictEqual((await linhasDe({ createdBy: DONO })).length, 0, 'o desligamento deixou linha');

      const ficha = JSON.parse(await eu((tx) => tx.send('aiFactsheet', {})));
      assert.ok(Array.isArray(ficha.operations) && ficha.operations.some((o) => o.operation === 'narrative.summary'),
        'a ficha técnica não respondeu com a capacidade desligada');
      assert.ok(ficha.limits.some((k) => k.name === 'AI_DISABLED_CAPABILITIES'),
        'a ficha servida não publica o knob do desligamento');
      assert.strictEqual(httpTotal, http, 'a capacidade desligada chamou o transporte');
    } finally {
      delete process.env.AI_DISABLED_CAPABILITIES;
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-26 — @PersonalData no modelo servido
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAGP-26: @PersonalData nas três entidades de IA do modelo servido, com os campos do PLAN §4.8', async () => {
    const def = (n) => cds.model.definitions[`mav.context.${n}`];
    const conversas = def('AiConversations');
    const mensagens = def('AiMessages');
    const linhas = def('AiTraces');
    assert.ok(conversas && mensagens && linhas, 'as entidades de IA não estão no modelo servido');
    const anot = (d, campo, chave) => (campo ? d.elements[campo] : d)[`@PersonalData.${chave}`];

    assert.deepStrictEqual([anot(conversas, null, 'EntitySemantics'), anot(conversas, null, 'DataSubjectRole')], ['DataSubject', 'User']);
    assert.strictEqual(anot(conversas, 'createdBy', 'FieldSemantics'), 'DataSubjectID');
    assert.strictEqual(anot(conversas, 'title', 'IsPotentiallyPersonal'), true);
    assert.strictEqual(anot(conversas, 'branchContext', 'IsPotentiallyPersonal'), true);

    assert.strictEqual(anot(mensagens, null, 'EntitySemantics'), 'Other');
    assert.strictEqual(anot(mensagens, 'conversation', 'FieldSemantics'), 'DataSubjectID');
    assert.strictEqual(anot(mensagens, 'content', 'IsPotentiallyPersonal'), true);

    assert.deepStrictEqual([anot(linhas, null, 'EntitySemantics'), anot(linhas, null, 'DataSubjectRole')], ['DataSubject', 'User']);
    assert.strictEqual(anot(linhas, 'createdBy', 'FieldSemantics'), 'DataSubjectID');
    assert.strictEqual(anot(linhas, 'output', 'IsPotentiallyPersonal'), true);

    // As projeções do serviço são o que o plugin de auditoria enxerga.
    for (const n of ['AiConversations', 'AiMessages', 'AiTraces']) {
      assert.ok(ai.entities[n] && ai.entities[n]['@PersonalData.EntitySemantics'],
        `a projeção ${n} do serviço não herdou a semântica de dado pessoal`);
    }
    // Nenhum campo sensível: é o que mantém a leitura fora da trilha (TC-IAGP-27).
    const sensiveis = [conversas, mensagens, linhas].flatMap((d) => Object.entries(d.elements)
      .filter(([, e]) => e['@PersonalData.IsPotentiallySensitive']).map(([k]) => `${d.name}.${k}`));
    assert.deepStrictEqual(sensiveis, [], 'campo marcado como sensível — a leitura passaria a gerar evento');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAGP-27 — zero eventos na trilha de auditoria, com controle positivo
  // ═══════════════════════════════════════════════════════════════════════════
  //
  // O observador é o mesmo canal do produto (`test-cud-guardrails.js`, TC-GTM-10b):
  // um `before('*')` no serviço `audit-log`, que roda no flush da outbox, depois
  // do commit. A emissão manual vem DEPOIS das operações: quando ela chega ao
  // observador, o que as operações tivessem emitido já teria chegado.
  await check('TC-IAGP-27: turno, leitura pela projeção e exclusão não emitem evento de auditoria; a emissão manual é contada', async () => {
    const audit = await cds.connect.to('audit-log');
    const eventos = [];
    let observando = true;
    audit.before('*', (req) => {
      if (observando) eventos.push({ evento: req.event, dados: JSON.stringify(req.data ?? null) });
    });
    try {
      const seed = await semear('auditoria', [{ diasAtras: 1, criticality: 'HIGH' }]);
      const DONO = 'auditoria@teste';
      const eu = como(DONO, READ);
      armarTransporte();
      const r = await umTurno(eu, seed, 2701);
      const conv = r.conversationId;
      const lidas = await eu((tx) => tx.run(SELECT.from(ai.entities.AiConversations).where({ ID: conv })));
      assert.strictEqual((lidas || []).length, 1, 'anti-vacuidade: a leitura pela projeção não trouxe a conversa');
      const msgs = await eu((tx) => tx.run(SELECT.from(ai.entities.AiMessages)));
      assert.ok((msgs || []).length >= 2, 'anti-vacuidade: a leitura pela projeção não trouxe as mensagens');
      const traces = await eu((tx) => tx.run(SELECT.from(ai.entities.AiTraces)));
      assert.ok((traces || []).length >= 1, 'anti-vacuidade: a leitura pela projeção não trouxe as linhas');
      await eu((tx) => tx.send('deleteConversation', { conversation: conv }));

      const MARCA = 'controle-positivo-tc-iagp-27@teste';
      await cds.tx({ tenant: TENANT, user: new cds.User.Privileged() }, async () => {
        await audit.log('SensitiveDataRead', {
          data_subject: { type: 'AiAssistService.AiConversations', role: 'User', id: { createdBy: MARCA } },
          object: { type: 'AiAssistService.AiConversations', id: { ID: conv } },
          attributes: [{ name: 'title' }],
        });
      });
      const prazo = Date.now() + 5000;
      while (!eventos.some((x) => x.dados.includes(MARCA)) && Date.now() < prazo) await espera(50);
      await espera(300);   // margem para o que ainda estivesse na fila

      const controle = eventos.filter((x) => x.dados.includes(MARCA));
      assert.strictEqual(controle.length, 1,
        'controle positivo: a emissão manual não chegou ao observador — a medição de zero não vale');
      const dasOperacoes = eventos.filter((x) => !x.dados.includes(MARCA));
      assert.strictEqual(dasOperacoes.length, 0,
        `as operações de IA emitiram ${dasOperacoes.length} evento(s) na trilha: ${dasOperacoes.map((x) => x.evento).join(', ')}`);
    } finally {
      observando = false;
    }
  });

  // ── desmontagem ───────────────────────────────────────────────────────────
  policy.identidadeDoModelo = identidadeOriginal;
  orchestration._setHttp(null);
  destinations._setLookup(null);
  metering._setPlatformReader(null);
  grounding._resetForTests();

  const ESPERADOS = 13;
  if (passed + failures !== ESPERADOS) {
    say(`ERRO DE VACUIDADE: esperados ${ESPERADOS} casos, executados ${passed + failures}`);
    process.exit(1);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
