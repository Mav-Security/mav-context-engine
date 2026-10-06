#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-IAC2-1/2/3/4/6/8/15/16/18/25/26 — a CONVERSA (`chat`, `conversationStats`
// e as projeções de leitura) contra o SERVIÇO REAL (`cds.test`, perfil
// test/sqlite; contrato de saída 0/42/FAIL de docs/standards/testing.md §2).
//
// A bateria unitária (`test/lib/test-ia-conversa.js`) prova as regras com
// dublês de banco. O que SÓ aqui se prova, porque exige o CAP de pé, a action
// despachada e o SQLite gravando de verdade:
//
//   • DIÁLOGO: o 2º turno leva o 1º no prompt. A prova é o corpo capturado no
//     transporte — `[system, user₁, assistant₁, user₂]` —, não um grep no
//     source: `mensagens()` pode montar a ordem certa e o handler não lhe
//     passar histórico nenhum, e o grep continuaria verde.
//   • IDEMPOTÊNCIA: o retry do MESMO `clientTurnId` devolve o turno pronto sem
//     tocar o transporte, nas DUAS variantes — com `conversation` e SEM ele
//     (o retry do 1º turno nunca soube o `conversationId`). O SQL conta as
//     linhas: zero conversa, zero trace, zero mensagem a mais.
//   • FILTERED NO MEIO: a recusa vira linha `assistant` com `content` NULO e
//     trace `FILTERED` — e o turno SEGUINTE funciona, sem a string "null"
//     viajando como fala do assistente.
//   • VISIBILIDADE: a projeção OData é a porta real. Leitura é do DONO, sem
//     exceção de papel: B não lê as de A nem com `$filter` próprio, e nem o
//     `Admin` lê alheia por aqui (auditar tem porta própria — §4.2 do contrato).
//   • TRANSAÇÕES CURTAS (TC-IAC2-15 / DT-CTX-AI-TX-ABERTA-01): `cds.tx` é
//     instrumentado com spans e o transporte anota QUAIS spans estavam abertos
//     no instante da chamada ao modelo. A invariante do PLAN §3.1 é
//     verificável: nenhum span aberto atravessa o HTTP.
//   • PLANNER NO FLUXO: o dublê devolve um `AnalysisSpec` de comparação e a
//     evidência do 2º prompt carrega as séries `current`/`previous` rotuladas,
//     calculadas no banco e limitadas ao escopo da conversa.
//
// DUAS LIÇÕES MEDIDAS que este arquivo respeita (herdadas de test-ai-surface.js):
//
//  (a) o dublê HTTP roteia `/completion` PRIMEIRO. A URL de completion é
//      `/v2/inference/deployments/<id>/completion` — ela CONTÉM "deployments".
//      Testar o lookup antes faria o POST de geração receber a LISTA de
//      deployments e o produto acusaria "resposta sem o shape esperado": um
//      falso defeito nascido do dublê.
//  (b) isolamento POR DADO. Cada caso semeia o seu próprio sistema/conector/
//      matriz/achados e conversa com o seu próprio usuário. DELETE entre casos
//      não isola: um DELETE que falhe em silêncio vira falso verde no caso
//      seguinte, e aqui as linhas de conversa são contadas como asserção.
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
// O registry de política é a FONTE dos tetos que classificam cada geração
// (`tipoDe`). Ler daqui, e não repetir os números, é o que faz o dublê seguir o
// produto quando um teto mudar — em vez de classificar errado em silêncio.
const policy = require('../../srv/lib/ai/model-policy.js');

// ── dublês de fronteira ─────────────────────────────────────────────────────
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example' };

/** Tokens do dublê. Números DIFERENTES por operação de propósito: é o que
 *  permite dizer QUAL geração o trace contabilizou (o planner e a resposta são
 *  duas chamadas pagas por turno — PLAN §6-R8). */
const PLAN_TOKENS = Object.freeze({ prompt: 40, completion: 12 });
const CHAT_TOKENS = Object.freeze({ prompt: 700, completion: 120 });
const TITLE_TOKENS = Object.freeze({ prompt: 60, completion: 8 });
const BRANCH_TOKENS = Object.freeze({ prompt: 90, completion: 30 });

let chamadas = [];             // [{ tipo, template, maxTokens, corpo }]
let respostaPlan = null;       // função(config) → resposta ou throw
let respostaChat = null;
let respostaTitle = null;      // 1º turno apenas — geração do título da conversa
let respostaBranch = null;     // `prepareBranch` — o resumo herdado da bifurcação

// ── relógio LÓGICO e spans de transação (TC-IAC2-15) ────────────────────────
//
// Relógio lógico, e não `Date.now()`: as fases do turno são curtas o bastante
// para empatarem em milissegundo, e um empate entre "tx fechou" e "HTTP
// começou" tornaria a asserção de ordem indecidível — exatamente onde ela
// precisa decidir.
let relogio = 0;
const tick = () => ++relogio;
let spansAbertos = new Set();          // ids de transação em voo AGORA
let spans = [];                        // [{ id, abriu, fechou }]
let txSemCallback = 0;                 // `cds.tx(ctx)` sem função — ver o wrapper
let janelasHttp = [];                  // [{ tipo, inicio, fim, abertos: [...] }]
let instrumentado = false;

function templateDe(config) {
  const mods = config && config.data && config.data.orchestration_config
    && config.data.orchestration_config.module_configurations;
  const t = mods && mods.templating_module_config;
  return (t && t.template) || [];
}
function maxTokensDe(config) {
  const mods = config && config.data && config.data.orchestration_config
    && config.data.orchestration_config.module_configurations;
  const llm = mods && mods.llm_module_config;
  return llm && llm.model_params && llm.model_params.max_tokens;
}
/**
 * Qual geração está sendo atendida? O discriminador é o TETO DE SAÍDA da
 * política — TODAS vão para a MESMA URL de completion, e distingui-las pela
 * ordem de chegada quebraria em qualquer caso que não chame todas.
 *
 * Era o marcador do template (`SCOPE:` do plan-analysis contra o resto), e
 * deixou de servir quando o título entrou: o `chat-title.v1` também abre por
 * `SCOPE:`, e a classificação por prefixo passaria a chamar o título de plano.
 *
 * AS QUATRO OPERAÇÕES ESTÃO AQUI, e não só as três do turno: este dublê também
 * serve o `explainFinding` (TC-IAC2-15 exercita os dois caminhos). Mapear só as
 * do chat fazia a chamada de explicação cair em "teto fora do registry" —
 * medido na primeira execução desta bancada. O teto é o mesmo critério do dublê
 * unitário (`porTeto` em `test/lib/test-ia-conversa.js`), e o registry garante
 * que os quatro sejam distintos. Teto desconhecido é falha ALTA — nunca
 * classificação silenciosa que faria dois casos medirem a mesma chamada.
 */
function tipoDe(config) {
  const teto = maxTokensDe(config);
  const porTeto = {
    [policy.policyOf('copilot.plan').model_params.max_tokens]: 'plan',
    [policy.policyOf('copilot.chat').model_params.max_tokens]: 'chat',
    [policy.policyOf('copilot.title').model_params.max_tokens]: 'title',
    [policy.policyOf('finding.explain').model_params.max_tokens]: 'explain',
    [policy.policyOf('copilot.branch').model_params.max_tokens]: 'branch',
  };
  const tipo = porTeto[teto];
  if (!tipo) throw new Error(`teto de saída fora do registry de política: ${teto}`);
  return tipo;
}

function armarTransporte() {
  chamadas = [];
  janelasHttp = [];
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => [] });
  orchestration._clearDeploymentCache();
  orchestration._setHttp(async (dest, config) => {
    // ORDEM IMPORTA — lição (a) do cabeçalho: `/completion` PRIMEIRO.
    if (config.url.includes('/completion')) {
      const tipo = tipoDe(config);
      const janela = { tipo, inicio: tick(), fim: null, abertos: [...spansAbertos] };
      janelasHttp.push(janela);
      chamadas.push({
        tipo, template: templateDe(config), maxTokens: maxTokensDe(config),
        corpo: JSON.stringify(config.data),
      });
      try {
        // O título tem default PRÓPRIO: ele nasce em todo 1º turno, e um caso
        // que fala de outra coisa não deveria ter de armá-lo.
        // `completionOk(texto, tokens)` JÁ devolve a função `(config) =>
        // resposta` — embrulhá-la noutra arrow entregaria a FUNÇÃO ao
        // orchestrate no lugar da resposta HTTP, a geração falharia e o título
        // cairia no fallback em silêncio. Foi o que aconteceu na primeira
        // execução desta bancada, e quem acusou foi a asserção de tokens.
        if (tipo === 'title') {
          return (respostaTitle || completionOk('Achados do ambiente', TITLE_TOKENS))(config);
        }
        // O resumo da bifurcação tem default próprio pelo mesmo motivo do título:
        // nasce em todo `prepareBranch`, e um caso que fala de outra coisa não
        // deveria ter de armá-lo.
        if (tipo === 'branch') {
          return (respostaBranch || completionOk('Resumo herdado de teste', BRANCH_TOKENS))(config);
        }
        // `explain` segue em `respostaChat` como sempre — ele ganhou tipo
        // próprio para não ser classificado junto com a resposta do chat, mas o
        // dublê que o atende continua sendo o mesmo.
        return (tipo === 'plan' ? respostaPlan : respostaChat)(config);
      } finally {
        janela.fim = tick();
      }
    }
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/lm/deployments')) {
      return {
        status: 200,
        data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/d1' }] },
      };
    }
    throw new Error(`URL inesperada: ${config.url}`);
  });
}

const completionOk = (texto, tokens) => () => ({
  status: 200,
  data: {
    orchestration_result: {
      choices: [{ message: { role: 'assistant', content: texto }, finish_reason: 'stop' }],
      usage: {
        prompt_tokens: tokens.prompt, completion_tokens: tokens.completion,
        total_tokens: tokens.prompt + tokens.completion,
      },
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

/** Plano padrão do dublê: sem recorte analítico ⇒ retrato padrão do escopo. */
const planoSimples = () => completionOk('{"view":"findings"}', PLAN_TOKENS);
/** Envelope de resposta no contrato §3.5-f. */
const respostaJson = (answer, anchorIds = [], followUps = []) =>
  completionOk(JSON.stringify({ answer, anchorIds, followUps }), CHAT_TOKENS);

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

/**
 * Extrai o bloco CONTEXT do template renderizado (`chat-scoped.v2` `# user`).
 * O v2 traz o bloco INHERITED CONTEXT entre o CONTEXT e a QUESTION — vazio na
 * conversa comum, mas presente como moldura em todo turno.
 */
function contextoDoPrompt(template) {
  const ultima = template[template.length - 1];
  const texto = String((ultima && ultima.content) || '');
  const fim = texto.indexOf('\n\nINHERITED CONTEXT:');
  assert.ok(texto.startsWith('CONTEXT:') && fim > 0,
    'a última mensagem não é o template de resposta (CONTEXT/INHERITED CONTEXT/QUESTION)');
  return JSON.parse(texto.slice(texto.indexOf('\n') + 1, fim));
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

  // ── instrumentação de `cds.tx` (TC-IAC2-15) ───────────────────────────────
  //
  // O handler e o `orchestrate` abrem transações SÓ por `cds.tx({tenant}, fn)`
  // na fachada do `cds` (nunca `cds.tx(req)`), então envolver esta função é o
  // ponto único onde as fases do turno passam. O span vai da CHAMADA até a
  // promessa da transação assentar — depois do commit, portanto —, o que
  // SUPERESTIMA a janela aberta: é o lado seguro do erro (a asserção é de
  // ausência).
  //
  // `cds.tx(ctx)` SEM função devolve uma transação que o chamador precisa
  // commitar, e não há como saber aqui quando isso acontece — por isso ela é
  // CONTADA, não estimada: se aparecer uma, a medição deixa de valer e o caso
  // falha dizendo isso, em vez de reportar "nenhum span aberto" sobre uma
  // transação que ele não sabia rastrear.
  const txOriginal = cds.tx;
  let seqSpan = 0;
  cds.tx = function instrumentada(...args) {
    const fn = args.find((a) => typeof a === 'function');
    if (!fn) { txSemCallback += 1; return txOriginal.apply(this, args); }
    const span = { id: ++seqSpan, abriu: tick(), fechou: null };
    spans.push(span);
    spansAbertos.add(span.id);
    let r;
    try {
      r = txOriginal.apply(this, args);
    } catch (e) {
      spansAbertos.delete(span.id); span.fechou = tick(); throw e;
    }
    return Promise.resolve(r).finally(() => {
      spansAbertos.delete(span.id);
      span.fechou = tick();
    });
  };
  instrumentado = cds.tx !== txOriginal && cds.tx.name === 'instrumentada';

  const ai = await cds.connect.to('AiAssistService');
  const db = await cds.connect.to('db');
  const { INSERT, SELECT } = cds.ql;

  const TENANT = 't-iac2';
  const como = (id, roles) => (fn) =>
    ai.tx({ user: new cds.User({ id, roles }), tenant: TENANT }, fn);
  const READ = ['Viewer', 'AI.Read'];
  const ADMIN = ['Viewer', 'AI.Read', 'Admin'];
  const bruto = (fn) => cds.tx({ tenant: TENANT }, fn);

  // Espião das COLUNAS lidas em `AiTraces` (TC-IAC2-16): a promessa de
  // `conversationStats` é somar sem arrastar o `output` LargeString
  // (DT-CTX-AI-LEITURA-SEM-TETO-01), e isso só é verificável olhando a CONSULTA.
  let espiaoLigado = false;
  const colunasDeTraces = [];
  db.before('READ', '*', (req) => {
    if (!espiaoLigado) return;
    if (!req.target || req.target.name !== 'mav.context.AiTraces') return;
    const cols = req.query && req.query.SELECT && req.query.SELECT.columns;
    colunasDeTraces.push(cols ? cols.map((c) => (c && c.ref ? c.ref.join('.') : String(c && c.func || '?'))) : null);
  });

  // ── semeadura POR CASO (lição (b)) ────────────────────────────────────────
  const DIA = 86400e3;
  const agoraMs = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  let serie = 0;
  const uuid = (n) => `bbbbbbbb-0000-4000-8000-${String(n).padStart(12, '0')}`;

  /**
   * Um conjunto COMPLETO e próprio: sistema + conector + matriz + regra
   * publicada + N achados. `achados` descreve cada linha em dias-atrás e
   * criticidade, para o caso escolher o que cai dentro de cada janela.
   */
  async function semear(nome, achados) {
    const base = ++serie * 1000;
    const ids = {
      system: uuid(base + 1), source: uuid(base + 2), matrix: uuid(base + 3), rule: uuid(base + 4),
      findings: [],
    };
    await bruto(async (tx) => {
      await tx.run(INSERT.into('mav.context.Systems').entries({
        ID: ids.system, type: 'IAS', name: `Sistema ${nome}`,
      }));
      await tx.run(INSERT.into('mav.context.Sources').entries({
        ID: ids.source, destinationName: `D_${nome.toUpperCase()}`, connectorType: 'AUDITLOG',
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
          normalized: JSON.stringify({
            eventType: 'rolecollection.created', category: 'btp.audit',
            actorId: 'ator@cliente.com', ip: '198.51.100.7',
          }),
        }));
        await tx.run(INSERT.into('mav.context.Findings').entries({
          ID: fi, event_ID: ev, rule_ID: ids.rule, matrix_ID: ids.matrix, versionNo: 1,
          criticality, status: 'NEW', detectedAt: iso(agoraMs - diasAtras * DIA),
        }));
      }
    });
    return ids;
  }

  const contarMensagens = (conv) => bruto((tx) => tx.run(
    SELECT.from('mav.context.AiMessages').where({ conversation_ID: conv }).orderBy('seq')));
  const contarTraces = (conv) => bruto((tx) => tx.run(
    SELECT.from('mav.context.AiTraces').where({ conversation_ID: conv })));
  const conversasDe = (dono) => bruto((tx) => tx.run(
    SELECT.from('mav.context.AiConversations').where({ createdBy: dono })));

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-1 + TC-IAC2-2 — conversa de DOIS turnos ponta a ponta
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-1/2: 2 turnos pela action — o 2º prompt carrega o histórico do 1º', async () => {
    const seed = await semear('dialogo', [
      { diasAtras: 1, criticality: 'CRITICAL' },
      { diasAtras: 2, criticality: 'MEDIUM' },
    ]);
    const eu = como('dialogo@teste', READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Nos últimos 30 dias há 2 achados.', ['agg:total'], ['E os críticos?']);

    const P1 = 'Como está este sistema?';
    const r1 = await eu((tx) => tx.send('chat', {
      message: P1, scope: { system: seed.system },
      clientTurnId: '11111111-1111-4111-8111-000000000001',
    }));
    assert.ok(r1.conversationId, 'o 1º turno tem de devolver o conversationId (é assim que a UI o descobre)');
    assert.strictEqual(r1.seq, 2, `a resposta do 1º turno é seq 2 — veio ${r1.seq}`);
    assert.strictEqual(r1.outcome, 'OK');
    assert.strictEqual(r1.replayed, false);
    assert.ok(String(r1.content).includes('2 achados'), 'o texto do modelo não chegou ao resultado');

    // ── A LÍNGUA CHEGA AO PAYLOAD DE CADA GERAÇÃO ────────────────────────────
    // Medido em 2026-09-28: a instrução de língua só no bloco `# system` saía
    // fora do idioma em 4–5 de 5 amostras, e na CONVERSA é pior — o histórico
    // reapresenta as respostas anteriores verbatim, então a primeira em inglês
    // vira exemplo em inglês colado antes de cada pergunta nova. A guarda
    // `check-prompt-idioma` cobra a linha no arquivo do prompt; ela NÃO alcança o
    // call site, e é ele o outro modo de falha: `render` devolve intacto o `{x}`
    // que não conhece e escreve a palavra `undefined` quando a chave existe com
    // valor indefinido. Afirmar sobre o template ENVIADO pega os dois.
    // O locale destes casos é o default do produto (`en`, ADR-0032): sem
    // `Accept-Language`, `resolveLocale` cai nele.
    for (const tipo of ['chat', 'title']) {
      const gerada = chamadas.filter((c) => c.tipo === tipo);
      assert.ok(gerada.length, `nenhuma geração do tipo '${tipo}' — a asserção mediria o vácuo`);
      const enviado = JSON.stringify(gerada[0].template);
      assert.ok(/WRITE THE (ANSWER|TITLE) IN: en/.test(enviado),
        `a reafirmação da língua não chegou ao payload de '${tipo}' — o call site parou de passar \`locale\``);
      assert.ok(!enviado.includes('{locale}'),
        `o literal {locale} viajou ao modelo em '${tipo}': o prompt declara o placeholder e o render não recebeu o valor`);
      assert.ok(!/\bundefined\b/.test(enviado),
        `a palavra \`undefined\` viajou ao modelo em '${tipo}' — chave presente com valor indefinido no render`);
    }
    // TOTAIS DO TURNO (contrato publicado no `ChatResult` — PLAN §4.1/§4.4): o
    // turno paga DUAS gerações e a régua soma as duas. Somar só a resposta
    // esconderia o custo do planner exatamente na tela criada para vigiá-lo
    // (PLAN §6-R8) — e é por isso que os dois dublês têm números diferentes.
    // No 1º turno são TRÊS gerações: planner, resposta e título. A régua soma
    // as três — o título é geração paga como as outras, e escondê-la seria o
    // mesmo defeito que esconder o planner.
    assert.strictEqual(r1.promptTokens, CHAT_TOKENS.prompt + PLAN_TOKENS.prompt + TITLE_TOKENS.prompt,
      `promptTokens do turno = planner + resposta + título — veio ${r1.promptTokens}`);
    assert.strictEqual(r1.completionTokens,
      CHAT_TOKENS.completion + PLAN_TOKENS.completion + TITLE_TOKENS.completion,
      `completionTokens do turno = planner + resposta + título — veio ${r1.completionTokens}`);
    // O TÍTULO CHEGA NO RESULTADO do 1º turno: é assim que o cabeçalho da tela
    // o mostra sem esperar a lista recarregar.
    assert.strictEqual(r1.title, 'Achados do ambiente',
      `o 1º turno devolve o título gerado — veio ${JSON.stringify(r1.title)}`);

    // Turno 1: o dublê viu as três gerações. A ORDEM das duas pagas do caminho
    // crítico continua plan→chat; o título é paralelo e pode chegar em qualquer
    // posição entre elas — afirmar posição dele seria afirmar o escalonamento do
    // event loop, que não é contrato.
    const doTurno1 = chamadas.slice();
    const pagasDoTurno1 = doTurno1.filter((c) => c.tipo !== 'title');
    assert.deepStrictEqual(pagasDoTurno1.map((c) => c.tipo), ['plan', 'chat'],
      `esperava plan→chat — veio ${pagasDoTurno1.map((c) => c.tipo).join('→')}`);
    assert.strictEqual(pagasDoTurno1[0].maxTokens, 300, 'o planner tem teto próprio de saída (copilot.plan)');
    assert.strictEqual(pagasDoTurno1[1].maxTokens, 700, 'a resposta tem teto próprio de saída (copilot.chat)');
    assert.strictEqual(doTurno1.filter((c) => c.tipo === 'title').length, 1,
      `o 1º turno gera o título UMA vez — veio ${doTurno1.filter((c) => c.tipo === 'title').length}`);
    assert.deepStrictEqual(pagasDoTurno1[1].template.map((m) => m.role), ['system', 'user'],
      'o 1º turno não pode levar histórico nenhum');

    const marca = chamadas.length;
    const P2 = 'E os críticos, mudaram?';
    respostaChat = respostaJson('O crítico é um só.', ['agg:total'], []);
    const r2 = await eu((tx) => tx.send('chat', {
      conversation: r1.conversationId, message: P2,
      clientTurnId: '11111111-1111-4111-8111-000000000002',
    }));
    assert.strictEqual(r2.conversationId, r1.conversationId);
    assert.strictEqual(r2.seq, 4, `a resposta do 2º turno é seq 4 — veio ${r2.seq}`);
    // O TÍTULO É DO 1º TURNO, E SÓ DELE: nenhuma geração de título depois da
    // marca, e o resultado do 2º turno não carrega `title`. Sem esta asserção,
    // um título gerado a cada turno passaria — e cobraria o cliente por conversa
    // em vez de por criação.
    assert.strictEqual(chamadas.slice(marca).filter((c) => c.tipo === 'title').length, 0,
      'o 2º turno NÃO pode gerar título — ele já existe desde o 1º');
    assert.strictEqual(r2.title, null,
      `o 2º turno devolve title nulo (a tela não pode sobrescrever o do cabeçalho) — veio ${JSON.stringify(r2.title)}`);

    // ── A prova do histórico: o corpo que o transporte recebeu ──────────────
    const chat2 = chamadas.slice(marca).find((c) => c.tipo === 'chat');
    assert.ok(chat2, 'o 2º turno não chamou a geração de resposta');
    const papeis = chat2.template.map((m) => m.role);
    assert.deepStrictEqual(papeis, ['system', 'user', 'assistant', 'user'],
      `o diálogo tem de chegar como system→user₁→assistant₁→user₂ — veio ${papeis.join('→')}`);
    assert.ok(String(chat2.template[1].content).includes(P1),
      'a PERGUNTA do 1º turno não está no prompt do 2º (histórico ausente)');
    assert.ok(String(chat2.template[2].content).includes('2 achados'),
      'a RESPOSTA do 1º turno não está no prompt do 2º (histórico ausente)');
    assert.ok(String(chat2.template[3].content).includes(P2),
      'a pergunta ATUAL tem de ser a última mensagem');

    // ── E o que o banco guardou ─────────────────────────────────────────────
    const msgs = await contarMensagens(r1.conversationId);
    assert.deepStrictEqual(msgs.map((m) => [m.seq, m.role]),
      [[1, 'user'], [2, 'assistant'], [3, 'user'], [4, 'assistant']],
      `transcript fora de ordem: ${JSON.stringify(msgs.map((m) => [m.seq, m.role]))}`);
    // A pergunta é persistida CRUA (o transcript é do cliente); o pseudônimo
    // protege o que SAI para o provedor.
    assert.strictEqual(msgs[0].content, P1);
    assert.strictEqual(msgs[0].clientTurnId, '11111111-1111-4111-8111-000000000001');
    assert.strictEqual(msgs[1].clientTurnId, null, 'só a linha `user` carrega a chave de idempotência');
    const traces = await contarTraces(r1.conversationId);
    assert.strictEqual(traces.length, 2, `2 turnos ⇒ 2 traces — vieram ${traces.length}`);
    assert.ok(traces.every((t) => t.operation === 'copilot.chat' && t.promptId === 'chat-scoped'),
      'o trace do turno tem de nomear a operação e o prompt da conversa');
    const conv = (await conversasDe('dialogo@teste'))[0];
    assert.strictEqual(conv.turns, 2, `o token de concorrência tem de valer 2 — veio ${conv.turns}`);
    // O TÍTULO É GERADO, e por isso NÃO é a 1ª pergunta: era exatamente esse o
    // ponto de gerá-lo. Afirmar o texto do dublê (e não só "é diferente")
    // impede que um fallback silencioso — geração que falha e cai em
    // `tituloDe` — passe como sucesso: a diferença sozinha seria satisfeita
    // por qualquer truncamento.
    assert.strictEqual(conv.title, 'Achados do ambiente',
      `o título do 1º turno é o GERADO — veio ${JSON.stringify(conv.title)}`);
    assert.notStrictEqual(conv.title, P1, 'o título gerado não pode ser a 1ª pergunta crua');
    assert.strictEqual(conv.system_ID, seed.system, 'o escopo declarado tem de ficar gravado na conversa');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-INS-8 — o plano inválido, forçado ponta a ponta (A135)
  // ══════════════════════════════════════════════════════════════════════
  //
  // A correção do A135 fez o plano gravado passar pela fronteira nomeada
  // `executedPlan(context)`, para que `analysisFallback` chegue ao
  // `AiTraces.plan` e ao `ChatResult.plan`. Nenhum caso a exercitava: a mutação
  // que troca `executedPlan(preparo.context)` por `preparo.context.analysis`
  // deixava a bateria verde (onda 3.3).
  //
  // O que força o fallback é o próprio dublê de transporte desta suíte, que já
  // distingue a geração do planner da geração da resposta pelo teto de saída da
  // política (`tipoDe`): basta a chamada do planner devolver algo que não é
  // JSON. O planner tem UMA retentativa (ADR-0038 r.6) — as duas caem, e a
  // contagem de chamadas prova que a retentativa existe E que ela para.
  await check('TC-INS-8: plano inválido do planner cai em FALLBACK e o marcador analysisFallback chega ao ChatResult.plan E ao AiTraces.plan (A135)', async () => {
    const seed = await semear('fallback', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('fallback@teste', READ);
    armarTransporte();
    // Prosa SEM JSON nenhum. Medido ao escrever este caso: `extrairJson` é
    // tolerante e recupera um objeto embutido em prosa — um `{"view":"findings"}`
    // no meio da frase seria ACEITO, e o caso passaria a medir o caminho feliz.
    // Sem chave nenhuma, `spec` volta null e o perímetro cai no retrato padrão
    // com `FALLBACK` (`analysis-planner.js`: `if (!vista) … FALLBACK`).
    respostaPlan = completionOk('Desculpe, não consigo montar esse plano agora — pode reformular a pergunta?', PLAN_TOKENS);
    respostaChat = respostaJson('Nos últimos 30 dias há 2 achados.', ['agg:total'], []);

    const r = await eu((tx) => tx.send('chat', {
      message: 'Compare as duas últimas janelas', scope: { system: seed.system },
      clientTurnId: '11111111-1111-4111-8111-00000000f135',
    }));

    assert.strictEqual(r.outcome, 'OK', `o turno tem de responder mesmo com plano inválido — veio ${r.outcome}`);
    const planoDaResposta = JSON.parse(r.plan);
    assert.strictEqual(planoDaResposta.analysisFallback, true,
      `ChatResult.plan sem analysisFallback: ${r.plan}`);

    const planners = chamadas.filter((c) => c.tipo === 'plan').length;
    assert.strictEqual(planners, 2,
      `${planners} chamada(s) ao planner — a retentativa única (ADR-0038 r.6) tem de existir E parar`);

    // E o outro lado da fronteira: o marcador também tem de estar no que foi
    // PERSISTIDO — é o trace que a tela lê depois.
    const traces = await contarTraces(r.conversationId);
    const doTurno = traces.find((t) => t.plan && JSON.parse(t.plan).analysisFallback === true);
    assert.ok(doTurno, `nenhum AiTraces.plan da conversa carrega analysisFallback:true (${traces.length} trace(s))`);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-25 — retry idempotente, DUAS variantes
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-25: retry do MESMO clientTurnId (com e SEM conversation) ⇒ replayed, custo zero, zero linha nova', async () => {
    const seed = await semear('retry', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const DONO = 'retry@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Há 1 achado neste recorte.', ['agg:total'], []);

    const TURNO_1 = '22222222-2222-4222-8222-000000000001';
    const P1 = 'Resuma o período.';
    const r1 = await eu((tx) => tx.send('chat', {
      message: P1, scope: { system: seed.system }, clientTurnId: TURNO_1,
    }));
    const conversa = r1.conversationId;
    const chamadasApos1 = chamadas.length;
    assert.strictEqual(chamadasApos1, 3, 'o 1º turno paga planner + resposta + título');

    // ── Variante B: retry do PRIMEIRO turno, SEM `conversation` ─────────────
    // É o caso traiçoeiro: a resposta que informaria o `conversationId` foi
    // exatamente a que se perdeu. Sem o fast-path global, isto criaria uma
    // conversa NOVA e uma segunda geração paga.
    const bSemConversa = await eu((tx) => tx.send('chat', {
      message: P1, scope: { system: seed.system }, clientTurnId: TURNO_1,
    }));
    assert.strictEqual(bSemConversa.replayed, true, 'o retry sem conversation tinha de ser replay');
    assert.strictEqual(bSemConversa.conversationId, conversa,
      'o replay tem de DEVOLVER o conversationId que o cliente nunca recebeu');
    assert.strictEqual(bSemConversa.seq, r1.seq);
    assert.strictEqual(bSemConversa.content, r1.content, 'o replay tem de devolver o MESMO texto');
    assert.strictEqual(bSemConversa.durationMs, 0, 'nada foi executado: o replay não cobra latência');
    assert.strictEqual(bSemConversa.promptTokens, 0, 'nada foi gerado: o replay não cobra tokens');
    // O REPLAY DO 1º TURNO DEVOLVE O TÍTULO. É o caso que motiva o campo: a
    // resposta que se perdeu era justamente a que carregava o título para o
    // cabeçalho. Um replay sem ele deixaria a tela que reenviou pior do que a
    // que não reenviou — e sem nada acusando.
    assert.strictEqual(bSemConversa.title, r1.title,
      `o replay tem de devolver o MESMO título — veio ${JSON.stringify(bSemConversa.title)}`);
    assert.strictEqual(chamadas.length, chamadasApos1,
      'o retry TOCOU o modelo — nem o planner nem o título podem rodar (custo ZERO é contrato)');
    assert.strictEqual((await conversasDe(DONO)).length, 1,
      'o retry sem conversation criou uma conversa duplicada');
    assert.strictEqual((await contarMensagens(conversa)).length, 2, 'o retry criou mensagem nova');
    assert.strictEqual((await contarTraces(conversa)).length, 1, 'o retry criou trace novo');

    // ── Variante A: retry de um turno seguinte, COM `conversation` ──────────
    const TURNO_2 = '22222222-2222-4222-8222-000000000002';
    const P2 = 'E por criticidade?';
    respostaChat = respostaJson('Um HIGH.', ['agg:total'], []);
    const r2 = await eu((tx) => tx.send('chat', {
      conversation: conversa, message: P2, clientTurnId: TURNO_2,
    }));
    assert.strictEqual(r2.replayed, false);
    const chamadasApos2 = chamadas.length;
    // 3 do 1º turno (planner + resposta + título) + 2 do 2º: o título NÃO
    // reaparece, porque a conversa já tem um.
    assert.strictEqual(chamadasApos2, 5, 'o 2º turno paga planner + resposta, e nenhum título');

    const aComConversa = await eu((tx) => tx.send('chat', {
      conversation: conversa, message: P2, clientTurnId: TURNO_2,
    }));
    assert.strictEqual(aComConversa.replayed, true, 'o retry com conversation tinha de ser replay');
    assert.strictEqual(aComConversa.conversationId, conversa);
    assert.strictEqual(aComConversa.seq, r2.seq);
    assert.strictEqual(aComConversa.content, r2.content);
    assert.strictEqual(chamadas.length, chamadasApos2, 'o retry com conversation tocou o modelo');

    // ── O SQL é o árbitro: 2 turnos ⇒ 4 mensagens, 2 traces, turns = 2 ──────
    const msgs = await contarMensagens(conversa);
    assert.strictEqual(msgs.length, 4, `2 turnos + 2 retries ⇒ 4 mensagens — vieram ${msgs.length}`);
    assert.strictEqual((await contarTraces(conversa)).length, 2,
      'dois retries não podem deixar trace nenhum a mais');
    const idsDeTurno = msgs.map((m) => m.clientTurnId).filter(Boolean).sort();
    assert.deepStrictEqual(idsDeTurno, [TURNO_1, TURNO_2].sort(),
      'cada clientTurnId tem de aparecer UMA vez (a UNIQUE global é o árbitro)');
    const conv = (await conversasDe(DONO))[0];
    assert.strictEqual(conv.turns, 2, `turns tem de valer 2 — veio ${conv.turns}`);
    assert.strictEqual((await conversasDe(DONO)).length, 1, 'nenhuma conversa a mais pôde nascer');

    // ── A porta lateral da idempotência: `clientTurnId` é gerado pelo CLIENTE ─
    // Dois usuários podem chegar com o mesmo id (colisão, cliente sem fonte
    // criptográfica, id copiado). A chave é GLOBAL no tenant de propósito, então
    // sem a conferência de dono o replay entregaria a conversa alheia a quem não
    // pode nem lê-la — vazamento cross-user pela porta da confiabilidade.
    const INTRUSO = 'retry-intruso@teste';
    let doIntruso = null;
    const eIntruso = await falha(como(INTRUSO, READ)((tx) => tx.send('chat', {
      message: 'reusando o id de turno de outro', scope: { system: seed.system },
      clientTurnId: TURNO_1,
    })).then((r) => { doIntruso = r; }));
    if (doIntruso) {
      assert.notStrictEqual(doIntruso.conversationId, conversa,
        'o intruso recebeu a CONVERSA de outro dono pelo replay do clientTurnId');
      assert.notStrictEqual(doIntruso.content, r1.content,
        'o intruso recebeu a RESPOSTA de outro dono pelo replay do clientTurnId');
    } else {
      assert.ok(eIntruso, 'nem resultado nem erro — o caso não exercitou nada');
      // Erro PRÓPRIO e terminal, não `ai_conversation_busy`: as duas recusas são
      // 409, mas "busy" a UI traduz como "aguarde e tente de novo" — instrução
      // que transforma um beco sem saída em reenvio infinito, e cada volta
      // custaria duas gerações para morrer na mesma UNIQUE.
      assert.strictEqual(codeDe(eIntruso), 'ai_client_turn_id_in_use',
        `a colisão de id de turno entre donos precisa de recusa TERMINAL — veio '${codeDe(eIntruso)}'`);
    }
    assert.strictEqual((await contarMensagens(conversa)).length, 4,
      'o intruso escreveu no transcript alheio');
    assert.ok(!(await conversasDe(INTRUSO)).some((c) => c.ID === conversa),
      'a conversa de outro dono apareceu como sendo do intruso');

    // ── A OUTRA porta lateral: o id é do PRÓPRIO dono, a pergunta é OUTRA ────
    // Medido no vivo em 2026-09-28: sem conferir a pergunta, o fast-path devolvia
    // a resposta do turno ANTERIOR para a pergunta nova — `replayed: true`, `seq`
    // inalterado, custo zero — e nada no envelope denunciava. Num produto de
    // conformidade é a pior saída possível: resposta plausível para a pergunta
    // errada. Recusar é a única saída, porque a UNIQUE global `[clientTurnId]`
    // impede gravar um segundo turno com a mesma chave.
    const chamadasAntesDaDivergente = chamadas.length;
    let daDivergente = null;
    const eDivergente = await falha(eu((tx) => tx.send('chat', {
      conversation: conversa, message: 'uma pergunta COMPLETAMENTE diferente', clientTurnId: TURNO_2,
    })).then((r) => { daDivergente = r; }));
    assert.ok(!daDivergente,
      `pergunta nova com id reusado teve de ser RECUSADA — voltou ${JSON.stringify(daDivergente && daDivergente.content)}`);
    assert.strictEqual(codeDe(eDivergente), 'ai_client_turn_id_reused',
      `a recusa tem de ser a do id reusado, e não a do id alheio — veio '${codeDe(eDivergente)}'`);
    assert.strictEqual(chamadas.length, chamadasAntesDaDivergente,
      'a recusa tocou o modelo — ela acontece ANTES de qualquer chamada paga');
    assert.strictEqual((await contarMensagens(conversa)).length, 4,
      'a recusa gravou mensagem: nada deste envio pode entrar no transcript');
    assert.strictEqual((await contarTraces(conversa)).length, 2, 'a recusa gravou trace');

    // E o retry LEGÍTIMO continua funcionando depois disso: mesma pergunta,
    // mesmo id ⇒ replay. A conferência não pode ter matado a idempotência.
    const retryAindaVale = await eu((tx) => tx.send('chat', {
      conversation: conversa, message: P2, clientTurnId: TURNO_2,
    }));
    assert.strictEqual(retryAindaVale.replayed, true,
      'a conferência da pergunta matou o retry legítimo — a idempotência virou decorativa');
    assert.strictEqual(retryAindaVale.content, r2.content);
    assert.strictEqual(chamadas.length, chamadasAntesDaDivergente, 'o retry legítimo tocou o modelo');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-6 — FILTERED no MEIO da conversa
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-6: recusa do filtro persiste assistant com content NULO + trace FILTERED; o turno seguinte funciona', async () => {
    const seed = await semear('filtro', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('filtro@teste', READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Tudo calmo por aqui.', ['agg:total'], []);

    const r1 = await eu((tx) => tx.send('chat', {
      message: 'Panorama, por favor.', scope: { system: seed.system },
      clientTurnId: '33333333-3333-4333-8333-000000000001',
    }));
    const conversa = r1.conversationId;

    // 2º turno: o PLANNER continua respondendo; a GERAÇÃO DA RESPOSTA é que é
    // bloqueada — é o desfecho previsto do ADR-0011 r.5, não uma falha.
    respostaChat = completionFiltrada();
    const r2 = await eu((tx) => tx.send('chat', {
      conversation: conversa, message: 'Pergunta que o filtro recusa.',
      clientTurnId: '33333333-3333-4333-8333-000000000002',
    }));
    assert.strictEqual(r2.outcome, 'FILTERED', `esperava FILTERED — veio '${r2.outcome}'`);
    assert.strictEqual(r2.code, 'ai_chat_content_filtered', `code tipado ausente: '${r2.code}'`);
    assert.ok(r2.message && r2.message.length > 20, 'a recusa tem de trazer mensagem própria');
    assert.ok(!r2.content, 'bloqueio não pode devolver texto');
    assert.strictEqual(r2.seq, 4, 'a recusa ocupa a posição do turno, como qualquer resposta');

    const msgs = await contarMensagens(conversa);
    assert.strictEqual(msgs.length, 4, 'a recusa TEM de virar linha no transcript (a recusa é história)');
    assert.strictEqual(msgs[3].role, 'assistant');
    assert.strictEqual(msgs[3].content, null, 'o assistant recusado é persistido com content NULO');
    const traces = await contarTraces(conversa);
    assert.strictEqual(traces.length, 2);
    const filtrado = traces.find((t) => t.outcome === 'FILTERED');
    assert.ok(filtrado, 'o bloqueio tem de deixar trace (registro no Trace Store — ADR-0011 r.5)');
    assert.ok(!filtrado.output, 'trace de bloqueio não pode ter output');
    assert.ok(filtrado.plan && filtrado.plan.length > 2, 'o plano aplicado é gravado mesmo na recusa');

    // ── E o turno SEGUINTE funciona normalmente ─────────────────────────────
    const marca = chamadas.length;
    respostaChat = respostaJson('Voltamos ao normal.', ['agg:total'], []);
    const r3 = await eu((tx) => tx.send('chat', {
      conversation: conversa, message: 'E agora, resumindo?',
      clientTurnId: '33333333-3333-4333-8333-000000000003',
    }));
    assert.strictEqual(r3.outcome, 'OK', 'a conversa tem de continuar viva depois da recusa');
    assert.strictEqual(r3.seq, 6);
    const chat3 = chamadas.slice(marca).find((c) => c.tipo === 'chat');
    const papeis = chat3.template.map((m) => m.role);
    assert.deepStrictEqual(papeis, ['system', 'user', 'assistant', 'user', 'user'],
      `a mensagem recusada (content nulo) não pode ser reapresentada — veio ${papeis.join('→')}`);
    assert.ok(!chat3.template.some((m) => m.content === 'null' || m.content === null),
      'o content NULO do turno recusado viajou como a string "null" para o modelo');
    const conv = (await conversasDe('filtro@teste'))[0];
    assert.strictEqual(conv.turns, 3, 'o turno recusado CONTA como turno concluído');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-8 — visibilidade pela projeção OData
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-8: leitura é do DONO — B não lê as de A (nem com $filter próprio), e nem o Admin lê alheia por este serviço', async () => {
    const seed = await semear('visib', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const A = 'visib-a@teste';
    const B = 'visib-b@teste';
    const SEM_NADA = 'visib-c@teste';
    const ADM = 'visib-adm@teste';
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Resposta.', [], []);

    const rA = await como(A, READ)((tx) => tx.send('chat', {
      message: 'Conversa do A.', scope: { system: seed.system },
      clientTurnId: '44444444-4444-4444-8444-00000000000a',
    }));
    const rB = await como(B, READ)((tx) => tx.send('chat', {
      message: 'Conversa do B.', scope: { system: seed.system },
      clientTurnId: '44444444-4444-4444-8444-00000000000b',
    }));
    assert.notStrictEqual(rA.conversationId, rB.conversationId);

    const ENT_CONV = ai.entities.AiConversations;
    const ENT_MSG = ai.entities.AiMessages;
    assert.ok(ENT_CONV && ENT_MSG, 'as projeções de conversa/transcript não estão publicadas no serviço');

    const idsDe = (linhas) => (linhas || []).map((l) => l.ID);
    const vistoPorB = idsDe(await como(B, READ)((tx) => tx.run(SELECT.from(ENT_CONV))));
    assert.ok(vistoPorB.includes(rB.conversationId),
      'anti-vacuidade: B tem de ver a PRÓPRIA conversa');
    assert.ok(!vistoPorB.includes(rA.conversationId),
      'B leu a conversa de A pela projeção — a guarda de dono não está no serviço');

    // O `$filter` do cliente é a porta lateral: a guarda tem de compor por AND
    // com o predicado que o usuário mandar, nunca ser substituída por ele.
    const comFiltro = idsDe(await como(B, READ)((tx) =>
      tx.run(SELECT.from(ENT_CONV).where({ createdBy: A }))));
    assert.strictEqual(comFiltro.length, 0,
      `B pediu explicitamente as conversas de A e recebeu ${comFiltro.length}`);

    // O AUDITOR também não lê o alheio POR ESTE SERVIÇO. Este é o serviço do
    // copiloto — alguém conversando sobre o próprio recorte. Enquanto o bypass
    // de papel vivia aqui, a lista do `ctx-copilot` mostrava ao TenantAdmin as
    // conversas dos colegas, e nenhuma tela decidiu isso: ela pede a coleção sem
    // filtro e recebia o que o papel permitisse. Auditar segue legítimo, por uma
    // projeção própria criada com o app que a consome (07_IA_Copiloto §4.2).
    const vistoPorAdm = idsDe(await como(ADM, ADMIN)((tx) => tx.run(SELECT.from(ENT_CONV))));
    assert.ok(!vistoPorAdm.includes(rA.conversationId) && !vistoPorAdm.includes(rB.conversationId),
      `o papel de auditoria voltou a ler conversas alheias por este serviço (viu ${vistoPorAdm.length})`);

    // `AiMessages` não tem `createdBy`: o dono é o da CONVERSA, e a guarda
    // restringe pela lista de conversas visíveis.
    const msgsDeB = await como(B, READ)((tx) => tx.run(SELECT.from(ENT_MSG)));
    const convsNasMsgsDeB = new Set((msgsDeB || []).map((m) => m.conversationId));
    assert.ok(convsNasMsgsDeB.has(rB.conversationId), 'anti-vacuidade: B tem de ler o próprio transcript');
    assert.ok(!convsNasMsgsDeB.has(rA.conversationId), 'B leu o transcript de A');
    // Usuário SEM conversa nenhuma. MEDIDO: no SQLite da suíte, `{in: []}` já
    // resolve para predicado falso, então esta asserção passa COM e SEM a
    // sentinela `NENHUMA_CONVERSA` (mutação executada em 2026-09-03) — ela vale
    // como comportamento observável, não como prova da sentinela, cujo motivo é
    // o dialeto que traduz `in []` como sempre-verdadeiro.
    const msgsDeNinguem = await como(SEM_NADA, READ)((tx) => tx.run(SELECT.from(ENT_MSG)));
    assert.strictEqual((msgsDeNinguem || []).length, 0,
      `usuário sem conversa nenhuma leu ${(msgsDeNinguem || []).length} mensagens do tenant`);

    // ── Ler e CONTINUAR são duas portas: Admin atravessa a 1ª, não a 2ª ─────
    const marca = chamadas.length;
    const e = await falha(como(ADM, ADMIN)((tx) => tx.send('chat', {
      conversation: rA.conversationId, message: 'entrando na conversa alheia',
      clientTurnId: '44444444-4444-4444-8444-00000000000c',
    })));
    assert.ok(e, 'Admin CONTINUOU a conversa de outro dono');
    assert.strictEqual(codeDe(e), 'ai_conversation_forbidden',
      `esperava 403 tipado — veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(chamadas.length, marca,
      'a recusa por dono tem de vir ANTES de qualquer chamada paga');
    assert.strictEqual((await contarMensagens(rA.conversationId)).length, 2,
      'a tentativa do Admin não pode ter deixado nada no transcript de A');

    const eB = await falha(como(B, READ)((tx) => tx.send('chat', {
      conversation: rA.conversationId, message: 'idem',
      clientTurnId: '44444444-4444-4444-8444-00000000000d',
    })));
    assert.strictEqual(codeDe(eB), 'ai_conversation_forbidden',
      `B continuou a conversa de A — veio '${codeDe(eB)}'`);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-16 — conversationStats
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-16: conversationStats devolve os SEIS números da conversa e não toca o campo `output`', async () => {
    const seed = await semear('stats', [
      { diasAtras: 1, criticality: 'HIGH' }, { diasAtras: 3, criticality: 'LOW' },
    ]);
    const DONO = 'stats@teste';
    const eu = como(DONO, READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Dois achados.', ['agg:total'], []);

    const alvo = await eu((tx) => tx.send('chat', {
      message: 'Panorama.', scope: { system: seed.system },
      clientTurnId: '55555555-5555-4555-8555-000000000001',
    }));
    await eu((tx) => tx.send('chat', {
      conversation: alvo.conversationId, message: 'E agora?',
      clientTurnId: '55555555-5555-4555-8555-000000000002',
    }));
    // Uma SEGUNDA conversa do mesmo dono, com o mesmo escopo: é o que
    // discrimina "somou a conversa certa" de "somou tudo o que achou".
    const outra = await eu((tx) => tx.send('chat', {
      message: 'Outra conversa.', scope: { system: seed.system },
      clientTurnId: '55555555-5555-4555-8555-000000000003',
    }));
    assert.notStrictEqual(outra.conversationId, alvo.conversationId);

    espiaoLigado = true;
    colunasDeTraces.length = 0;
    const st = await eu((tx) => tx.send('conversationStats', { conversation: alvo.conversationId }));
    espiaoLigado = false;

    assert.strictEqual(st.turns, 2, `turns — veio ${st.turns}`);
    assert.strictEqual(st.filtered, 0, `filtered — veio ${st.filtered}`);
    assert.strictEqual(st.truncated, 0, `truncated — veio ${st.truncated}`);
    assert.ok(Number.isFinite(st.avgDurationMs) && st.avgDurationMs >= 0,
      `avgDurationMs inválido: ${st.avgDurationMs}`);
    // O extrato da conversa soma os TOTAIS de cada turno, porque é o custo do
    // turno que a aba Desempenho publica. Dois turnos: o 1º paga TRÊS gerações
    // (planner + resposta + título), o 2º paga duas — o título nasce uma vez
    // por conversa. O metering por operação continua separando `copilot.plan`,
    // `copilot.chat` e `copilot.title` — separar lá e somar aqui é o desenho.
    assert.strictEqual(st.promptTokens,
      2 * (CHAT_TOKENS.prompt + PLAN_TOKENS.prompt) + TITLE_TOKENS.prompt,
      `promptTokens — veio ${st.promptTokens}`);
    assert.strictEqual(st.completionTokens,
      2 * (CHAT_TOKENS.completion + PLAN_TOKENS.completion) + TITLE_TOKENS.completion,
      `completionTokens — veio ${st.completionTokens}`);
    const somaGeral = (await bruto((tx) => tx.run(SELECT.from('mav.context.AiTraces')
      .where({ createdBy: DONO })))).reduce((s, t) => s + (Number(t.promptTokens) || 0), 0);
    assert.ok(somaGeral > st.promptTokens,
      'anti-vacuidade: o dono tem mais traces do que os desta conversa — a soma tinha de ser MENOR que a geral');

    // ── A promessa cara: somar sem arrastar o `output` ──────────────────────
    assert.ok(colunasDeTraces.length >= 1,
      'o espião não capturou nenhuma leitura de AiTraces — a medição não vale');
    for (const cols of colunasDeTraces) {
      assert.ok(Array.isArray(cols) && cols.length > 0,
        'a leitura de AiTraces saiu com `SELECT *` — o LargeString `output` vem junto');
      assert.ok(!cols.includes('output'),
        `conversationStats leu a coluna \`output\`: ${JSON.stringify(cols)}`);
      assert.ok(cols.includes('promptTokens'),
        `a leitura não trouxe as colunas do agregado: ${JSON.stringify(cols)}`);
    }
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-15 — transações curtas (DT-CTX-AI-TX-ABERTA-01)
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-15: nenhuma transação aberta atravessa a chamada HTTP ao modelo (chat E explainFinding)', async () => {
    assert.ok(instrumentado,
      'NÃO foi possível instrumentar `cds.tx` — sem isso este caso não mede nada e não deve ser lido como prova');

    const seed = await semear('spans', [{ diasAtras: 1, criticality: 'HIGH' }]);
    const eu = como('spans@teste', READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('Resposta curta.', ['agg:total'], []);

    const spansAntes = spans.length;
    const semCallbackAntes = txSemCallback;
    await eu((tx) => tx.send('chat', {
      message: 'Como está?', scope: { system: seed.system },
      clientTurnId: '66666666-6666-4666-8666-000000000001',
    }));

    // Guarda da própria medição: `cds.tx(ctx)` SEM callback devolve uma
    // transação cujo fim este instrumento não enxerga. Se aparecer uma, a
    // ausência de span aberto deixa de ser prova — e é isso que se diz.
    assert.strictEqual(txSemCallback, semCallbackAntes,
      'apareceu `cds.tx(ctx)` sem callback: o instrumento não rastreia o fim dessa transação e a medição não vale');

    const doTurno = janelasHttp.filter((j) => j.tipo === 'plan' || j.tipo === 'chat');
    assert.strictEqual(doTurno.length, 2,
      `anti-vacuidade: esperava 2 chamadas ao modelo no turno — houve ${doTurno.length}`);
    for (const j of doTurno) {
      assert.strictEqual(j.abertos.length, 0,
        `havia ${j.abertos.length} transação(ões) aberta(s) durante a chamada '${j.tipo}' `
        + `(ids ${j.abertos.join(',')}) — o pool do tenant fica preso durante a geração`);
    }

    // Anti-vacuidade forte: não basta "nenhum span aberto" — é preciso provar
    // que HOUVE transações, que uma FECHOU antes da geração e que outra ABRIU
    // depois. Um handler que não tocasse o banco também passaria no teste acima.
    const doCaso = spans.slice(spansAntes);
    assert.ok(doCaso.length >= 3,
      `anti-vacuidade: o turno abriu ${doCaso.length} transação(ões); o desenho tem tx0/tx1/tx2 + as do orchestrate`);
    const primeiroHttp = doTurno[0].inicio;
    const ultimoHttp = doTurno[doTurno.length - 1].fim;
    assert.ok(doCaso.some((s) => s.fechou !== null && s.fechou < primeiroHttp),
      'nenhuma transação FECHOU antes da 1ª chamada ao modelo — a fase de leitura não está curta');
    assert.ok(doCaso.some((s) => s.abriu > ultimoHttp),
      'nenhuma transação ABRIU depois da última chamada ao modelo — a persistência do turno não está apartada');

    // ── CONTROLE do instrumento: dentro de uma tx, ele TEM de ver o span ────
    // Sem este controle, "zero spans abertos" seria indistinguível de um
    // detector quebrado que nunca vê nada.
    let vistoDentroDaTx = null;
    await cds.tx({ tenant: TENANT }, async (tx) => {
      await tx.run(SELECT.one.from('mav.context.AiConversations'));
      vistoDentroDaTx = [...spansAbertos];
    });
    assert.ok(vistoDentroDaTx && vistoDentroDaTx.length >= 1,
      'o detector não enxergou nem a transação em que ele mesmo estava rodando');

    // ── A MESMA invariante vale para o `explainFinding` migrado (PLAN §3.1) ──
    janelasHttp = [];
    respostaChat = completionOk('Explicação.\nANCHORS: []', CHAT_TOKENS);
    const explicado = await eu((tx) => tx.send('explainFinding', { finding: seed.findings[0] }));
    assert.ok(explicado && explicado.content, 'o explainFinding não devolveu conteúdo');
    assert.strictEqual(janelasHttp.length, 1, 'o explain paga UMA geração');
    assert.strictEqual(janelasHttp[0].abertos.length, 0,
      `explainFinding segurou ${janelasHttp[0].abertos.length} transação(ões) durante a geração`);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-18 (+3, +26) — o PLANNER de verdade no fluxo
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-18: spec de comparação ⇒ evidência com séries current/previous rotuladas, dentro do escopo, com âncoras conferidas', async () => {
    // Janela de 7 dias ancorada no dia UTC: `current` cobre [hoje-6, amanhã),
    // `previous` cobre [hoje-13, hoje-6). Os 4 primeiros achados caem na atual,
    // o de 9 dias na anterior e o de 40 dias em nenhuma das duas.
    const seed = await semear('planner', [
      { diasAtras: 1, criticality: 'CRITICAL' },
      { diasAtras: 2, criticality: 'CRITICAL' },
      { diasAtras: 3, criticality: 'MEDIUM' },
      { diasAtras: 4, criticality: 'MEDIUM' },
      { diasAtras: 9, criticality: 'MEDIUM' },
      { diasAtras: 40, criticality: 'CRITICAL' },
    ]);
    // Achado de OUTRO sistema, na MESMA janela: se o teto do escopo não
    // compusesse por AND, ele entraria nos agregados e ninguém perceberia (o
    // texto continuaria plausível).
    const fora = await semear('planner-fora', [{ diasAtras: 1, criticality: 'CRITICAL' }]);
    assert.notStrictEqual(fora.system, seed.system);

    const eu = como('planner@teste', READ);
    armarTransporte();
    respostaPlan = completionOk(
      '{"view":"findings","period":{"lastDays":7},"comparisonPeriod":"previous",'
      + '"groupBy":["criticality"],"metrics":["count"]}', PLAN_TOKENS);
    respostaChat = respostaJson(
      'Foram 4 achados, contra 1 na janela anterior.',
      ['series:previous', 'agg:criticality:CRITICAL', 'agg:nao-existe:99'],
      ['Quais regras dispararam mais?']);

    const r = await eu((tx) => tx.send('chat', {
      message: 'Compare esta semana com a semana anterior.', scope: { system: seed.system },
      clientTurnId: '77777777-7777-4777-8777-000000000001',
    }));
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(r.plannerOutcome, 'PLANNED',
      `o plano do modelo tinha recorte — veio '${r.plannerOutcome}'`);
    // O `plan` é o bloco do EXECUTOR: descreve a consulta que RODOU, com a
    // janela já resolvida nas duas pontas. `comparisonPeriod` era o nome do
    // PEDIDO no spec do planner; o que se grava chama-se `comparison` porque é
    // a janela executada.
    const plano = JSON.parse(r.plan);
    assert.strictEqual(plano.view, 'findings');
    assert.strictEqual(plano.period.days, 7, `o período pedido não sobreviveu: ${JSON.stringify(plano.period)}`);
    assert.ok(plano.period.from && plano.period.to, 'a janela EXECUTADA tem de trazer as duas pontas');
    assert.ok(plano.comparison, 'a comparação pedida não sobreviveu à validação');
    assert.strictEqual(plano.comparison.days, 7);
    assert.strictEqual(plano.scope.system, seed.system, 'o TETO tem de viajar dentro do plano aplicado');
    assert.strictEqual(plano.scopePaths, undefined,
      'o spec do PLANNER voltou ao resultado — o que se publica é o que o executor rodou');

    // ── A evidência que o modelo LEU ───────────────────────────────────────
    const chat = chamadas.find((c) => c.tipo === 'chat');
    assert.ok(chat, 'a geração de resposta não aconteceu');
    const ctx = contextoDoPrompt(chat.template);

    assert.strictEqual(ctx.analysis.period.days, 7);
    assert.ok(ctx.analysis.comparison, 'a janela de comparação não chegou ao contexto');
    assert.strictEqual(ctx.series.current.label, 'current');
    assert.ok(ctx.series.previous, 'a série anterior não foi rotulada no contexto');
    assert.strictEqual(ctx.series.previous.label, 'previous');
    assert.strictEqual(ctx.series.current.total, 4,
      `a série atual devia contar 4 achados do escopo — veio ${ctx.series.current.total}`);
    assert.strictEqual(ctx.series.previous.total, 1,
      `a série anterior devia contar 1 achado — veio ${ctx.series.previous.total}`);
    assert.strictEqual(ctx.aggregates.total.current, 4);
    assert.strictEqual(ctx.aggregates.total.previous, 1);
    assert.deepStrictEqual(ctx.aggregates.total.delta, { absolute: 3, percent: 300 },
      `o delta é calculado no perímetro: ${JSON.stringify(ctx.aggregates.total.delta)}`);

    const porCriticidade = ctx.aggregates.byDimension.find((d) => d.dimension === 'criticality');
    assert.ok(porCriticidade, 'o agrupamento pedido não chegou ao contexto');
    const faixa = (k) => porCriticidade.buckets.find((b) => b.key === k);
    assert.strictEqual(faixa('CRITICAL').count, 2, 'faixa CRITICAL da janela atual');
    assert.strictEqual(faixa('MEDIUM').count, 2, 'faixa MEDIUM da janela atual');
    assert.strictEqual(faixa('MEDIUM').previousCount, 1, 'a faixa tem de trazer o valor da janela anterior');

    // Escopo: o sistema declarado, e SÓ ele.
    assert.strictEqual(ctx.scope.unscoped, false);
    assert.strictEqual(ctx.scope.system.id, seed.system);
    assert.ok(!chat.corpo.includes(fora.findings[0]),
      'um achado de OUTRO sistema chegou ao prompt — o teto do escopo não compôs por AND');
    // Lista truncada declara o universo, e a amostra nunca é a base de cálculo.
    assert.strictEqual(ctx.examples.total, 4, 'os exemplos têm de declarar o universo de onde saíram');
    assert.ok(ctx.examples.items.length <= 4);
    assert.ok(!chat.corpo.includes('ator@cliente.com'), 'o valor pessoal cru vazou para o prompt');
    assert.ok(!chat.corpo.includes('198.51.100.7'), 'o IP cru vazou para o prompt');

    // ── Âncoras: o modelo escolhe, o perímetro confere (§3.5-f) ─────────────
    assert.ok(ctx.CITABLE_IDS.includes('series:previous'),
      'a série anterior tem de ser citável quando existe');
    const ancoras = JSON.parse(r.anchors);
    assert.deepStrictEqual(ancoras, ['series:previous', 'agg:criticality:CRITICAL'],
      `âncora fora de CITABLE_IDS tinha de ser descartada em silêncio — veio ${JSON.stringify(ancoras)}`);
    assert.deepStrictEqual(JSON.parse(r.followUps), ['Quais regras dispararam mais?']);

    const traces = await contarTraces(r.conversationId);
    assert.strictEqual(traces.length, 1);
    assert.strictEqual(traces[0].plannerOutcome, 'PLANNED');
    // O plano do trace é o MESMO objeto que a tela recebeu: tela e auditoria
    // falando de leituras diferentes foi o defeito de origem.
    assert.strictEqual(String(traces[0].plan), r.plan,
      'o plano persistido diverge do que o `ChatResult` devolveu à tela');
    assert.ok(String(traces[0].plan).includes('"comparison"'),
      'a janela de comparação EXECUTADA tem de ficar gravada no trace para a auditoria');
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TC-IAC2-4 — escopo inexistente
  // ═══════════════════════════════════════════════════════════════════════════
  await check('TC-IAC2-4: escopo inexistente → ai_scope_not_found ANTES de qualquer geração, sem linha nenhuma', async () => {
    const eu = como('escopo@teste', READ);
    armarTransporte();
    respostaPlan = planoSimples();
    respostaChat = respostaJson('não devia ser chamado', [], []);

    const e = await falha(eu((tx) => tx.send('chat', {
      message: 'E este sistema?', scope: { system: 'ffffffff-0000-4000-8000-000000000000' },
      clientTurnId: '88888888-8888-4888-8888-000000000001',
    })));
    assert.ok(e, 'escopo inexistente não foi recusado');
    assert.strictEqual(codeDe(e), 'ai_scope_not_found', `esperava 404 tipado — veio '${codeDe(e)}': ${e.message}`);
    assert.strictEqual(chamadas.length, 0,
      'houve chamada ao modelo para um escopo que não existe — a resposta "não há achados" seria paga e falsa');
    assert.strictEqual((await conversasDe('escopo@teste')).length, 0,
      'a recusa por escopo não pode deixar conversa nenhuma para trás');
  });

  // ── desmontagem ───────────────────────────────────────────────────────────
  cds.tx = txOriginal;
  orchestration._setHttp(null);
  destinations._setLookup(null);
  metering._setPlatformReader(null);

  const ESPERADOS = 9;
  if (passed + failures !== ESPERADOS) {
    say(`ERRO DE VACUIDADE: esperados ${ESPERADOS} casos, executados ${passed + failures}`);
    process.exit(1);
  }
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
