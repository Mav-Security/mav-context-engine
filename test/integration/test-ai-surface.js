#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-IAC-11 + TC-IAC-5b/7b/8b — o `AiAssistService` contra o SERVIÇO REAL
// (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// O que só aqui se prova (a bateria unit não boota CAP):
//
//   • ESCOPO: `AI.Read` é porta de entrada real — sem ele a action responde
//     403, e a action NÃO existe no `MainService` (M-IAC-5). Escopo é o único
//     controle; a UI apenas esconde o botão.
//   • CACHE PONTA A PONTA: a 2ª chamada com a MESMA evidência devolve
//     `cached: true` SEM tocar o transporte — provado contando as chamadas ao
//     dublê de HTTP, não confiando no flag da resposta.
//   • FILTRO: erro do Orchestration com o marcador MEDIDO vira 422
//     `ai_content_filtered` e grava trace `FILTERED` (com output nulo).
//   • TRACE: a linha nasce no banco com as colunas do contrato.
//   • VERSÃO NA CHAVE (TC-IAS2-10): a linha `v1` gravada com a MESMA evidência,
//     modelo e locale não é servida como resposta do `v2` — a chave leva
//     `promptVersion`, e a linha antiga continua lá.
//
// O transporte HTTP é dublado por injeção (`orchestration._setHttp`) e a
// destination por `destinations._setLookup` — nenhuma chamada real de IA.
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

// ── dublês de fronteira ─────────────────────────────────────────────────────
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example' };
let chamadasHttp = [];
let respostaCompletion = null;   // função(config) → resposta ou throw

function armarTransporte() {
  chamadasHttp = [];
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => [] });
  orchestration._clearDeploymentCache();
  orchestration._setHttp(async (dest, config) => {
    chamadasHttp.push(config);
    // ORDEM IMPORTA: a URL do completion é `/v2/inference/deployments/<id>/completion`
    // — ela CONTÉM "deployments". Testar o lookup primeiro faria o dublê
    // responder a lista de deployments à chamada de geração, e o produto
    // acusaria "resposta sem o shape esperado" — um falso defeito nascido do
    // dublê. Casar o caminho mais específico primeiro.
    if (config.url.includes('/completion')) return respostaCompletion(config);
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/lm/deployments')) {
      return { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/d1' }] } };
    }
    throw new Error(`URL inesperada: ${config.url}`);
  });
}

const completionOk = (texto) => () => ({
  status: 200,
  data: {
    orchestration_result: {
      choices: [{ message: { role: 'assistant', content: texto } }],
      usage: { prompt_tokens: 700, completion_tokens: 120, total_tokens: 820 },
    },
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
  const main = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { INSERT, SELECT, DELETE } = cds.ql;

  const TENANT = 't-iac';
  const como = (roles) => (fn) =>
    ai.tx({ user: new cds.User({ id: `${roles.join('-')}@teste`, roles }), tenant: TENANT }, fn);
  const comAiRead = como(['Viewer', 'AI.Read']);
  const semAiRead = como(['Viewer']);

  // ── semear um achado POR CASO ────────────────────────────────────────────
  // Isolamento por DADO, não por limpeza: cada caso tem o seu achado, então o
  // cache de um nunca contamina o outro (e um DELETE que falhe em silêncio não
  // vira falso verde no caso seguinte).
  const CASOS = ['escopo', 'cache', 'redacao', 'filtro', 'locale', 'colisao', 'versao'];
  const idDe = (nome, i) => `aaaaaaaa-0000-4000-8000-0000000000${String(i + 10).padStart(2, '0')}`;
  const finding = {};
  await cds.tx({ tenant: TENANT }, async (tx) => {
    await tx.run(INSERT.into('mav.context.Sources').entries({ ID: 'aaaaaaaa-0000-4000-8000-00000000000f', destinationName: 'D_IAC', connectorType: 'AUDITLOG', enabled: false }));
    await tx.run(INSERT.into('mav.context.Rules').entries({ ID: 'aaaaaaaa-0000-4000-8000-000000000003', name: 'Regra do copiloto', description: 'Detecta criação de role collection', criticality: 'HIGH', origin: 'USER' }));
    await tx.run(INSERT.into('mav.context.RuleVersions').entries({ rule_ID: 'aaaaaaaa-0000-4000-8000-000000000003', versionNo: 1, definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'rolecollection.created' }), publishedAt: '2026-08-01T00:00:00Z', publishedBy: 'teste', origin: 'USER' }));
    for (let i = 0; i < CASOS.length; i++) {
      const ev = idDe('ev', i * 2);
      const fi = idDe('fi', i * 2 + 1);
      finding[CASOS[i]] = fi;
      await tx.run(INSERT.into('mav.context.Events').entries({
        ID: ev, source_ID: 'aaaaaaaa-0000-4000-8000-00000000000f', nativeEventId: `n${i}`, payloadHash: `h${i}`,
        occurredAt: '2026-09-03T09:00:00Z', classifiedAt: '2026-09-03T09:01:00Z',
        normalized: JSON.stringify({ eventType: 'rolecollection.created', category: 'btp.audit', actorId: 'ator@cliente.com', ip: '198.51.100.7' }),
      }));
      await tx.run(INSERT.into('mav.context.Findings').entries({
        ID: fi, event_ID: ev, rule_ID: 'aaaaaaaa-0000-4000-8000-000000000003', versionNo: 1,
        criticality: 'HIGH', status: 'NEW', detectedAt: '2026-09-03T09:02:00Z',
      }));
    }
  });

  const tracesDe = (fi) => cds.tx({ tenant: TENANT }, (tx) => tx.run(SELECT.from('mav.context.AiTraces').where({ finding_ID: fi })));

  // ── TC-IAC-11: escopo é a porta; a action não vive no MainService ─────────
  await check('TC-IAC-11: sem AI.Read → 403; com AI.Read → 200; a action NÃO existe no MainService (M-IAC-5)', async () => {
    const ALVO = finding['escopo'];
    armarTransporte();
    respostaCompletion = completionOk('Explicação.\nANCHORS: ["Regra do copiloto"]');

    const e = await falha(semAiRead((tx) => tx.send('explainFinding', { finding: ALVO })));
    assert.ok(e, 'usuário sem AI.Read executou a geração');
    assert.ok(is403(e), `esperava 403 de escopo — veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, 0,
      'o 403 tem de barrar ANTES de qualquer chamada ao modelo');

    const r = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
    assert.ok(r && r.content, 'a geração não devolveu conteúdo');

    // M-IAC-5: a superfície geradora não pode ser duplicada no MainService — a
    // prova é o MODELO do serviço, não a chamada (um `send` de operação
    // inexistente pode resolver `undefined` sem lançar, e isso passaria).
    const opsMain = Object.keys(main.operations ? main.operations : {});
    assert.ok(opsMain.length >= 5, `anti-vacuidade: MainService com ${opsMain.length} operações`);
    assert.ok(!opsMain.some((o) => String(o).includes('explainFinding')),
      `explainFinding NÃO pode existir no MainService (serviço apartado — P1): ${opsMain.join(', ')}`);
    const opsAi = Object.keys(ai.operations ? ai.operations : {});
    assert.ok(opsAi.some((o) => String(o).includes('explainFinding')),
      `a action tem de viver no AiAssistService: ${opsAi.join(', ')}`);
  });

  await check('TC-AJ-IAC-1: dois cliques SIMULTÂNEOS — o perdedor da UNIQUE devolve a resposta do vencedor (A39)', async () => {
    // EXECUTA a corrida, em vez de aferir o texto do fonte. O caso antigo lia
    // `ai-service.js` com `readFileSync` e afirmava que o `catch` da UNIQUE
    // relê o trace: isso prova que o CÓDIGO existe, nunca que ele funciona —
    // e uma refatoração que o quebrasse mantendo as palavras passaria verde.
    const ALVO = finding['corrida'] || finding['escopo'];
    armarTransporte();
    respostaCompletion = completionOk('Resposta do vencedor.\nANCHORS: []');

    const antes = chamadasHttp.filter((c) => c.url.includes('/completion')).length;
    // CONCORRENTES, não sequenciais: é a simultaneidade que produz a colisão
    // na UNIQUE do cache — em sequência o 2º acha o trace e nem chega lá.
    const [a, b] = await Promise.all([
      comAiRead((tx) => tx.send('explainFinding', { finding: ALVO })),
      comAiRead((tx) => tx.send('explainFinding', { finding: ALVO })),
    ]);

    assert.ok(a && a.content, 'a 1ª chamada não devolveu conteúdo');
    assert.ok(b && b.content, 'a 2ª chamada não devolveu conteúdo — o perdedor da corrida ficou sem resposta');
    assert.strictEqual(a.content, b.content,
      'os dois cliques devolveram textos DIFERENTES — o perdedor gerou de novo em vez de reler o vencedor');

    const depois = chamadasHttp.filter((c) => c.url.includes('/completion')).length;
    assert.ok(depois - antes <= 2,
      `${depois - antes} chamadas ao modelo para 2 cliques do mesmo achado — a colisão não foi absorvida`);
  });

  // ── TC-INS-7: a colisão de UNIQUE, FORÇADA em vez de esperada ────────────
  //
  // `TC-AJ-IAC-1` dispara dois cliques em `Promise.all` e conta com a corrida
  // acontecer. No sqlite ela não acontece: o banco serializa, o 2º clique acha
  // o trace no cache e nem chega ao `catch` da UNIQUE — medido na onda 3.3, e é
  // por isso que a mutação que remove esse `catch` deixava o caso VERDE.
  //
  // Aqui a colisão é produzida: um `before('INSERT')` lança a violação com a
  // forma que `isUniqueViolation` reconhece no sqlite (errcode 2067), e um
  // `on('READ')` devolve o "vencedor" SÓ DEPOIS disso — antes fica inerte, para
  // não sequestrar a consulta de cache que roda ANTES do INSERT
  // (`ai-service.js`: lookup → INSERT → releitura).
  //
  // Os dois ganchos são `async` DE PROPÓSITO (medido em
  // `node_modules/@sap/cds/lib/srv/srv-handlers.js:137`): o CAP embrulha handler
  // síncrono em `async(handler)`, e o embrulho quebra a identidade de que a
  // remoção do `finally` depende — o gancho ficaria vivo e vazaria para os
  // casos seguintes. Com handler já assíncrono, `async()` devolve a MESMA
  // função. A asserção de sanidade no fim é o que torna um vazamento barulhento.
  await check('TC-INS-7: colisão de UNIQUE FORÇADA — o perdedor relê e devolve a resposta do vencedor com cached:true (A39)', async () => {
    const ALVO = finding['colisao'];
    armarTransporte();
    respostaCompletion = completionOk('Resposta do perdedor.\nANCHORS: []');

    const ENT = 'mav.context.AiTraces';
    let colidiu = false;
    let chamadasBefore = 0;
    let leiturasDepois = 0;
    const VENCEDOR = {
      ID: 'aaaaaaaa-0000-4000-8000-0000000000c1', finding_ID: ALVO, output: 'Resposta do VENCEDOR.', anchors: '[]',
      model: 'gpt-teste', outcome: 'OK', locale: 'en', durationMs: 7, truncated: false, promptTokens: 1, completionTokens: 1,
    };
    const antesDoInsert = async () => {
      chamadasBefore++;
      colidiu = true;
      throw Object.assign(new Error('UNIQUE constraint failed: mav_context_AiTraces.cacheKey'), { errcode: 2067 });
    };
    const leituraDoVencedor = async (req, next) => {
      if (!colidiu) return next();
      leiturasDepois++;
      return req.query.SELECT?.one ? VENCEDOR : [VENCEDOR];
    };
    // prepend: antes do handler genérico do banco (srv-dispatch.js) — registrado
    // depois, nunca rodaria.
    db.prepend((s) => { s.before('INSERT', ENT, antesDoInsert); s.on('READ', ENT, leituraDoVencedor); });
    try {
      const r = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
      // Premissa de framework: os dois ganchos têm de ter agido, e nesta ordem.
      assert.strictEqual(chamadasBefore, 1, `before INSERT chamado ${chamadasBefore}× — o gancho não alcançou o INSERT do trace`);
      assert.ok(leiturasDepois >= 1, 'o on READ não respondeu depois da colisão — o perdedor não releu o vencedor');
      assert.strictEqual(r.cached, true, 'o perdedor da UNIQUE tem de devolver cached:true');
      assert.strictEqual(r.content, 'Resposta do VENCEDOR.', `o perdedor devolveu '${r.content}' em vez de reler o vencedor`);
      assert.strictEqual(r.traceId, VENCEDOR.ID, 'o traceId devolvido não é o do vencedor');
    } finally {
      db.handlers.before = db.handlers.before.filter((h) => h.handler !== antesDoInsert);
      db.handlers.on = db.handlers.on.filter((h) => h.handler !== leituraDoVencedor);
    }
    // Sanidade FORTE: se a remoção não tivesse funcionado, o on READ continuaria
    // devolvendo o vencedor sintético — e um `Array.isArray` passaria feliz.
    const linhas = await tracesDe(ALVO);
    assert.ok(Array.isArray(linhas), 'a remoção dos ganchos não restaurou o READ do banco');
    assert.ok(!linhas.some((t) => t.ID === VENCEDOR.ID),
      'o gancho de READ sobreviveu ao finally — os casos seguintes leriam o vencedor sintético');
  });

  // ── TC-IAC-5b: cache ponta a ponta — 2ª chamada não toca o transporte ────
  await check('TC-IAC-5b: 2ª chamada com a MESMA evidência ⇒ cached:true e ZERO chamadas ao modelo', async () => {
    const ALVO = finding['cache'];
    armarTransporte();
    respostaCompletion = completionOk('Primeira explicação.\nANCHORS: ["Regra do copiloto", "rolecollection.created"]');

    const r1 = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
    const chamadas1 = chamadasHttp.filter((c) => c.url.includes('/completion')).length;
    assert.strictEqual(r1.cached, false, 'a primeira chamada não pode vir do cache');
    assert.strictEqual(chamadas1, 1, `esperava 1 chamada ao modelo, houve ${chamadas1}`);
    assert.ok(r1.durationMs >= 0 && r1.promptTokens === 700 && r1.completionTokens === 120,
      `régua de performance ausente: ${JSON.stringify({ d: r1.durationMs, p: r1.promptTokens, c: r1.completionTokens })}`);
    assert.ok(String(r1.anchors).includes('Regra do copiloto'), 'âncoras não foram separadas do corpo');
    assert.ok(!String(r1.content).includes('ANCHORS:'), 'a linha de âncoras não pode sobrar no texto');

    respostaCompletion = () => { throw new Error('a 2ª chamada NÃO podia chegar ao modelo'); };
    const r2 = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
    assert.strictEqual(r2.cached, true, 'a 2ª chamada deveria vir do cache');
    assert.strictEqual(r2.content, r1.content, 'o cache tem de devolver o MESMO texto');
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, chamadas1,
      'houve chamada nova ao modelo apesar do cache');

    const traces = await tracesDe(ALVO);
    assert.strictEqual(traces.length, 1, `duas chamadas deveriam deixar UM trace — vieram ${traces.length}`);
    const t = traces[0];
    assert.strictEqual(t.operation, 'finding.explain');
    assert.strictEqual(t.promptId, 'explain-finding');
    assert.strictEqual(t.promptVersion, 'v2');
    assert.strictEqual(t.outcome, 'OK');
    assert.strictEqual(t.maskingProfile, 'catalog-v1');
    assert.strictEqual(String(t.contextHash).length, 64);
    assert.ok(t.createdBy && t.createdBy.includes('@'), 'o trace tem de registrar o usuário do turno');
  });

  // ── TC-IAC-4c: o valor pessoal NÃO chega ao modelo (ponta a ponta) ───────
  await check('TC-IAC-4c: prompt enviado ao modelo não contém o valor pessoal cru do evento', async () => {
    const ALVO = finding['redacao'];
    armarTransporte();
    let corpoEnviado = null;
    respostaCompletion = (config) => {
      corpoEnviado = JSON.stringify(config.data);
      return completionOk('ok\nANCHORS: []')(config);
    };
    await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
    assert.ok(corpoEnviado, 'o transporte não capturou o corpo');
    assert.ok(!corpoEnviado.includes('ator@cliente.com'), 'actorId cru vazou para o prompt');
    assert.ok(!corpoEnviado.includes('198.51.100.7'), 'ip cru vazou para o prompt');
    assert.ok(corpoEnviado.includes('actorId_'), 'o pseudônimo deveria estar no prompt');
    assert.ok(corpoEnviado.includes('rolecollection.created'), 'o dado NÃO pessoal deveria chegar ao modelo');
  });

  // ── TC-IAC-8b: content filter → 422 tipado + trace FILTERED ─────────────
  await check('TC-IAC-8b: bloqueio do filtro vira outcome FILTERED (resultado, não erro) + trace registrado', async () => {
    const ALVO = finding['filtro'];
    armarTransporte();
    respostaCompletion = completionFiltrada();
    const r = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
    assert.ok(r, 'o bloqueio não devolveu resultado');
    assert.strictEqual(r.outcome, 'FILTERED', `esperava outcome FILTERED — veio '${r.outcome}'`);
    assert.strictEqual(r.code, 'ai_content_filtered', `esperava code tipado — veio '${r.code}'`);
    assert.ok(r.message && r.message.length > 20, 'a recusa tem de trazer mensagem própria (r.5)');
    assert.ok(!r.content, 'bloqueio não pode devolver texto');

    const traces = await tracesDe(ALVO);
    assert.strictEqual(traces.length, 1, 'o bloqueio TEM de deixar trace (registro no Trace Store — r.5)');
    assert.strictEqual(traces[0].outcome, 'FILTERED');
    assert.ok(!traces[0].output, 'trace de bloqueio não pode ter output');
  });

  // ── TC-IAC-6b: achado inexistente → 404 tipado, sem chamada ──────────────
  await check('TC-IAC-6b: achado inexistente → 404 tipado antes de qualquer trabalho', async () => {
    armarTransporte();
    respostaCompletion = completionOk('não deveria ser chamado');
    const e = await falha(comAiRead((tx) => tx.send('explainFinding', { finding: 'ffffffff-0000-4000-8000-000000000000' })));
    assert.ok(e, 'achado inexistente não rejeitou');
    assert.strictEqual(codeDe(e), 'entity_not_found_by_id', `esperava 404 tipado — veio '${codeDe(e)}'`);
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, 0,
      'não pode haver chamada ao modelo para achado inexistente');
  });

  // ── TC-IAC-13b: locale distinto ⇒ trace distinto (cache por idioma) ──────
  await check('TC-IAC-13b: pt e en do mesmo achado geram DOIS traces e duas chamadas', async () => {
    const ALVO = finding['locale'];
    armarTransporte();
    respostaCompletion = completionOk('texto\nANCHORS: []');
    const comLocale = (loc) => ai.tx(
      { user: new cds.User({ id: 'u@teste', roles: ['Viewer', 'AI.Read'] }), tenant: TENANT, locale: loc },
      (tx) => tx.send('explainFinding', { finding: ALVO }));
    const pt = await comLocale('pt');
    const en = await comLocale('en');
    assert.strictEqual(pt.locale, 'pt');
    assert.strictEqual(en.locale, 'en');
    assert.strictEqual(en.cached, false, 'o outro idioma NÃO pode vir do cache do primeiro (M-IAC-4)');
    const traces = await tracesDe(ALVO);
    assert.strictEqual(traces.length, 2, `esperava 2 traces (um por idioma) — vieram ${traces.length}`);
    assert.deepStrictEqual(traces.map((t) => t.locale).sort(), ['en', 'pt']);
  });

  // ── TC-IAS2-10: o `v1` gravado não é servido como `v2` ───────────────────
  //
  // A linha `v1` é semeada com a tupla que a chamada produziria — o mesmo
  // `contextHash`, a mesma `cacheKey` (`chaveDeCache` com a identidade do modelo)
  // e o mesmo locale —, mudando só a versão. A anti-vacuidade fica no fim: a
  // linha nova tem de repetir a tupla da `v1` exceto a versão; sem isso, uma
  // chave semeada errada daria o miss por outro motivo e o caso passaria vazio.
  await check('TC-IAS2-10: linha v1 com a mesma evidência, modelo e locale ⇒ miss, linha v2 nova e a v1 intacta', async () => {
    const ALVO = finding['versao'];
    armarTransporte();
    respostaCompletion = completionOk('Explicação do v2.\nANCHORS: ["Regra do copiloto"]');
    const { buildContext } = require('../../srv/lib/ai/context-builder.js');
    const { chaveDeCache } = require('../../srv/ai-service.js')._testables;
    const policy = require('../../srv/lib/ai/model-policy.js');
    const LOCALE = 'en';
    const identidade = policy.identidadeDoModelo(policy.policyOf('finding.explain'));

    const V1 = await cds.tx({ tenant: TENANT }, async (tx) => {
      const { contextHash } = await buildContext(tx, cds, { findingId: ALVO });
      const linha = {
        ID: 'aaaaaaaa-0000-4000-8000-0000000000d1', finding_ID: ALVO, operation: 'finding.explain',
        promptId: 'explain-finding', promptVersion: 'v1', model: identidade,
        contextHash, cacheKey: chaveDeCache(contextHash, identidade),
        maskingProfile: 'catalog-v1', locale: LOCALE, outcome: 'OK', output: 'Explicação do v1.', anchors: '[]',
        promptTokens: 1, completionTokens: 1, durationMs: 1, truncated: false,
        createdBy: 'semente@teste', createdAt: new Date().toISOString(),
      };
      await tx.run(INSERT.into('mav.context.AiTraces').entries(linha));
      return linha;
    });

    const r = await ai.tx(
      { user: new cds.User({ id: 'u@teste', roles: ['Viewer', 'AI.Read'] }), tenant: TENANT, locale: LOCALE },
      (tx) => tx.send('explainFinding', { finding: ALVO }));
    assert.strictEqual(r.cached, false, 'a linha v1 foi servida como resposta do v2 — a chave não leva promptVersion');
    assert.strictEqual(r.content, 'Explicação do v2.', `o miss devolveu '${r.content}' em vez da geração nova`);
    assert.strictEqual(chamadasHttp.filter((c) => c.url.includes('/completion')).length, 1, 'o miss tem de gerar uma vez');

    const traces = await tracesDe(ALVO);
    assert.strictEqual(traces.length, 2, `esperava a linha v1 e a nova — vieram ${traces.length}`);
    const v1 = traces.find((t) => t.ID === V1.ID);
    const v2 = traces.find((t) => t.ID !== V1.ID);
    assert.ok(v1 && v1.promptVersion === 'v1' && v1.output === 'Explicação do v1.', 'a linha v1 tem de continuar intacta');
    assert.strictEqual(v2.promptVersion, 'v2');
    assert.strictEqual(v2.contextHash, V1.contextHash, 'anti-vacuidade: a evidência semeada não é a da chamada');
    assert.strictEqual(v2.cacheKey, V1.cacheKey, 'anti-vacuidade: a cacheKey semeada não é a da chamada');
    assert.strictEqual(v2.locale, V1.locale, 'anti-vacuidade: o locale semeado não é o da chamada');
  });

  orchestration._setHttp(null);
  destinations._setLookup(null);
  metering._setPlatformReader(null);

  if (passed + failures !== 9) {
    say(`ERRO DE VACUIDADE: esperados 9 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
