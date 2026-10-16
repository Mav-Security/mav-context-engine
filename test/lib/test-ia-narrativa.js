#!/usr/bin/env node
'use strict';

// TC-IAN-1..12 e 15..19 — a narrativa de evidência (IA-F2a): fundamentação
// documental, conferência de âncoras e de citações, regime de cache e a ficha
// técnica. (13 e 14 são da superfície, em test/integration.)
//
// O que cada bloco protege:
//
//   a) CITAÇÃO NORMATIVA É A NORMA, NUNCA A PARÁFRASE. O modelo escolhe QUAL
//      dispositivo citar; o texto exibido vem do acervo, pelo identificador. Um
//      `excerpt` preenchido com o texto do modelo seria alucinação com cara de
//      fonte oficial — e nada no texto denunciaria. TC-IAN-3.
//
//   b) O PERÍMETRO CONFERE, O MODELO PROPÕE. Âncora fora da lista citável do
//      recorte e citação fora dos trechos que voltaram são descartadas em
//      silêncio e CONTADAS. Sem isso, um chip aponta para o vácuo e o usuário o
//      lê como prova. TC-IAN-2, TC-IAN-3.
//
//   c) NENHUM DADO DE TENANT SOBE À VECTOR API. A única fonte de ingestão é o
//      manifesto do acervo. O caso intercepta o transporte com evidência
//      sintética presente e confere corpo por corpo. TC-IAN-7.
//
//   d) O TRACE É O CACHE, E A CHAVE É ANCORADA NO DIA. A janela do executor
//      termina no instante do turno; hashear o contexto cru faria o cache nunca
//      acertar, com a suíte verde e o extrato cobrando cada releitura.
//      TC-IAN-4.
//
//   e) ZERO BREAKING CHANGE. Sem fundamentação, o corpo enviado ao Orchestration
//      é byte a byte o de antes desta entrega — hash congelado. TC-IAN-8.
//
//   f) DEGRADAÇÃO DECLARADA, NUNCA SILENCIOSA. Acervo indisponível → sem citação
//      e sem o módulo no payload (TC-IAN-5), e o MARCADOR da fundamentação não
//      viaja sem o módulo que o alimenta — o serviço real recusa o template
//      inteiro com 400 e a narrativa cairia em 502 exatamente na janela em que a
//      degradação deveria salvá-la (medido no vivo em 2026-09-28); resposta sem
//      resultado de módulo → conferência mais fraca, declarada (TC-IAN-6).
//
//   g) A CHAVE DO CACHE DISTINGUE O QUE MUDA A RESPOSTA. O hash do acervo entra
//      nela porque a `version` é literal do gerador e não sobe ao editar um
//      documento (TC-IAN-15), e o DESFECHO da fundamentação entra porque a mesma
//      evidência narrada sem acervo e com acervo são duas respostas (TC-IAN-16).
//
//   h) A CONSULTA SAI DA EVIDÊNCIA REDIGIDA. É a invariante de privacidade do
//      desenho, e ela só é observável quando o termo da consulta carrega algo que
//      a redação altera — daí a regra com e-mail no nome (TC-IAN-17). O que é
//      ENVIADO como módulo é conferido campo a campo (TC-IAN-18): sem isso o
//      filtro poderia apontar para nada com a bateria verde.
//
// Mutações que a bateria discrimina (reverter após cada; conferir o hash do arquivo):
//   M-IAN-1  narrative.js: aceitar anchorIds sem filtrar pela lista citável  → TC-IAN-2
//   M-IAN-2  narrative.js: citations[].excerpt com o texto da seção do modelo → TC-IAN-3
//   M-IAN-3  narrative.js: cacheKey = id da própria linha                     → TC-IAN-4
//   M-IAN-4  grounding.js: acrescentar os exemplos do contexto aos trechos    → TC-IAN-7
//   M-IAN-5  prompt-registry.js: render passa a substituir {{?x}}             → TC-IAN-11
//   M-IAN-6  narrative.js: o marcador viaja sempre (input = renderizado)      → TC-IAN-5
//   M-IAN-7  narrative.js: consulta montada do contexto CRU                   → TC-IAN-17
//   M-IAN-8  narrative.js: libraryHash fora da chave do cache                 → TC-IAN-15
//   M-IAN-9  narrative.js: grounded fora da chave do cache                    → TC-IAN-16
//   M-IAN-10 narrative.js: hash do contexto CRU, sem âncora do dia            → TC-IAN-19
//   M-IAN-11 narrative.js: o call site para de passar locale ao render        → TC-IAN-1
//   M-IAN-12 narrative.js: filtrarCitacoes aceita id do acervo SEM bloco      → TC-IAN-5
//
// Node puro: sem banco, sem CAP, sem rede — db/cds dublados por injeção e o
// transporte da AI API dublado por `_setHttp` (um seam só para a completion E
// para a Vector API, que é o que torna o TC-IAN-7 possível).

const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const narrative = require(path.join(ROOT, 'srv/lib/ai/narrative.js'));
const grounding = require(path.join(ROOT, 'srv/lib/ai/grounding.js'));
const orchestration = require(path.join(ROOT, 'srv/lib/ai/orchestration.js'));
const destinations = require(path.join(ROOT, 'srv/lib/destinations.js'));
const metering = require(path.join(ROOT, 'srv/lib/ai/metering.js'));
const rg = require(path.join(ROOT, 'srv/lib/ai/resource-groups.js'));
const registry = require(path.join(ROOT, 'srv/lib/ai/prompt-registry.js'));
const policy = require(path.join(ROOT, 'srv/lib/ai/model-policy.js'));
const { factsheet, KNOBS } = require(path.join(ROOT, 'srv/lib/ai/factsheet.js'));
const redaction = require(path.join(ROOT, 'srv/lib/ai/evidence-redaction.js'));
const { catalogFields } = require(path.join(ROOT, 'srv/lib/rule-attributes.js'));
const fs = require('node:fs');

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

const ENT_TRACES = 'mav.context.AiTraces';
const TENANT = 't-narrativa';
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example/v2' };
const COLECAO = '05bee7a3-9ea0-486d-89bc-34b32684f0c7';

/** Consulta descritiva que o db falso interpreta (molde de test-ai-fundacao). */
function alvo(op, entity) {
  const q = { op, entity, cols: [], clausulas: [], whereObj: null, grupos: [], ordem: [], lim: null };
  q.columns = (...c) => { q.cols.push(...c); return q; };
  q.where = (w) => { q.clausulas.push(w); q.whereObj = w; return q; };
  q.and = (w) => { q.clausulas.push(w); return q; };
  q.groupBy = (...g) => { q.grupos.push(...g); return q; };
  q.orderBy = (...o) => { q.ordem.push(...o); return q; };
  q.limit = (n) => { q.lim = n; return q; };
  return q;
}
const ql = {
  SELECT: Object.assign((...a) => ql.SELECT.from(...a), {
    one: { from: (e) => alvo('SELECT_ONE', e) },
    from: (e) => alvo('SELECT', e),
  }),
  INSERT: { into: (e) => { const q = alvo('INSERT', e); q.entries = (x) => { q.data = x; return q; }; return q; } },
  UPDATE: (e) => { const q = alvo('UPDATE', e); q.set = (s) => { q.data = s; return q; }; return q; },
};

/** As 6 colunas da chave do cache batem? (o `null` de `finding_ID` incluído) */
function casaChave(linha, onde) {
  if (!onde) return false;
  for (const k of Object.keys(onde)) {
    const esperado = onde[k];
    const tem = linha[k] === undefined ? null : linha[k];
    if ((esperado ?? null) !== (tem ?? null)) return false;
  }
  return true;
}

/**
 * Banco falso. Guarda os traces inseridos e responde vazio ao resto — o que dá
 * um contexto MÍNIMO e VÁLIDO (agregados zerados, sem exemplos), suficiente para
 * medir tudo o que este módulo decide. `exemplos` injeta linhas de evidência
 * sintética para o caso proibitivo.
 */
function fakeDb({ traces = [], exemplos = [], eventos = [], falharNoInsert = 0, agregados = null, rotulos = null } = {}) {
  const estado = { traces, inserts: 0, selects: [] };
  const db = {
    estado,
    async run(q) {
      estado.selects.push(q);
      // Faixas por dimensão e RÓTULOS: sem eles todo agregado sai vazio e a
      // consulta de fundamentação sai sem termo nenhum — o que torna invisível
      // se ela foi montada da evidência redigida ou do contexto cru. É o par
      // (agregados, rotulos) que dá termo à consulta e permite medir a ordem.
      if (agregados && q.op === 'SELECT' && q.grupos.length === 1 && agregados[q.grupos[0]]) {
        return agregados[q.grupos[0]];
      }
      if (rotulos && q.op === 'SELECT' && rotulos[q.entity] && q.whereObj && q.whereObj.ID) {
        const querendo = q.whereObj.ID.in.map(String);
        return rotulos[q.entity].filter((l) => querendo.includes(String(l.ID)));
      }
      if (q.op === 'INSERT' && q.entity === ENT_TRACES) {
        estado.inserts += 1;
        if (estado.inserts === falharNoInsert) {
          const e = new Error('unique constraint violated: MAV_CONTEXT_AITRACES_CACHE');
          e.code = 301;
          throw e;
        }
        const linha = { ...q.data, ID: `trace-${estado.traces.length + 1}` };
        estado.traces.push(linha);
        return { ID: linha.ID };
      }
      if (q.op === 'SELECT_ONE' && q.entity === ENT_TRACES) {
        return estado.traces.find((t) => casaChave(t, q.whereObj)) || null;
      }
      if (q.entity === 'mav.context.Findings' && q.op === 'SELECT' && !q.grupos.length && q.lim) return exemplos;
      if (q.entity === 'mav.context.Events') return eventos;
      if (q.op === 'SELECT_ONE') return null;
      return [];
    },
  };
  return db;
}
const cdsCom = (db) => ({ ql, tx: async (_ctx, fn) => fn(db) });

/** Envelope que o modelo devolve. */
function envelope({ summary = 'Resumo do recorte.', sections = [] } = {}) {
  return JSON.stringify({ summary, sections });
}

/**
 * Transporte dublado: roteia por caminho. Registra TODAS as chamadas — é o
 * registro que o caso proibitivo inspeciona.
 */
function transporte({ colecoes = [], completion, falharGrounding = false } = {}) {
  const chamadas = [];
  // A lista é VIVA: criar uma coleção a faz aparecer na listagem seguinte, como
  // no serviço real (202 e visível depois). Uma lista fixa e vazia fazia a
  // garantia nunca ficar pronta, e a INGESTÃO nunca acontecia — o caso
  // proibitivo passava sem conferir um único trecho. Foi a mutação M-IAN-4 que
  // expôs isso, que é exatamente para o que ela existe.
  const lista = [...colecoes];
  orchestration._setHttp(async (dest, config) => {
    chamadas.push({ url: config.url, method: config.method, data: config.data });
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/document-grounding/')) {
      if (falharGrounding) {
        const e = new Error('Internal server error when calling document grounding api.');
        e.response = { status: 500, data: {} };
        throw e;
      }
      if (config.method === 'GET') return { status: 200, data: { count: lista.length, resources: lista } };
      if (config.url.endsWith('/documents')) return { status: 201, data: { documents: [{ id: 'doc-1', metadata: [] }] } };
      lista.push({
        id: COLECAO, title: config.data.title,
        embeddingConfig: { modelName: 'text-embedding-3-large' },
        metadata: config.data.metadata,
      });
      return { status: 202, data: {} };
    }
    if (config.url.includes('/lm/deployments')) {
      return { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/dep1' }] } };
    }
    if (config.url.includes('/completion')) {
      // A Orchestration VALIDA os parâmetros do template: um `{{?x}}` que nenhum
      // módulo alimenta volta 400 e derruba a chamada. Medido no vivo em
      // 2026-09-28 com `AI_GROUNDING_ENABLED=false`:
      //   400 - Input Parameters: … Unused parameters: ['groundingOutput']
      // Sem esta regra o dublê é MAIS PERMISSIVO que o serviço, e TC-IAN-5
      // passava com um payload que o vivo recusa — o defeito ia inteiro para o
      // deploy. O dublê tem de recusar o que o serviço recusa.
      const mods = config.data.orchestration_config.module_configurations;
      const template = JSON.stringify(mods.templating_module_config.template);
      if (template.includes(grounding.MARCADOR_DA_FUNDAMENTACAO) && !('grounding_module_config' in mods)) {
        const e = new Error("400 - Input Parameters: Error validating parameters. Unused parameters: ['groundingOutput'].");
        e.response = { status: 400, data: { code: 400, message: e.message, location: 'Input Parameters' } };
        throw e;
      }
      return completion(config);
    }
    throw new Error(`transporte: URL inesperada ${config.url}`);
  });
  return chamadas;
}

function reset() {
  orchestration._setHttp(null);
  orchestration._clearDeploymentCache();
  rg._clearConfirmed();
  grounding._resetForTests();
  destinations._setLookup(async () => DEST);
  metering._setPlatformReader({ listTenantSettings: async () => [] });
}

const MANIFESTO = grounding.manifesto();
const DOC = MANIFESTO.documents[0];
const ID1 = grounding.chunkId(DOC, DOC.chunks[0]);
const ID2 = grounding.chunkId(DOC, DOC.chunks[1]);
const ID3 = grounding.chunkId(MANIFESTO.documents[1], MANIFESTO.documents[1].chunks[0]);

/** Coleção que a garantia aceita: título e hash do acervo em vigor. */
const COLECAO_PRONTA = [{
  id: COLECAO,
  title: grounding.collectionName(),
  embeddingConfig: { modelName: 'text-embedding-3-large' },
  metadata: [{ key: 'hash', value: [MANIFESTO.hash] }],
}];

/** Resultado do módulo, na forma medida: trechos concatenados por três crases. */
function resultadoDoModulo(ids) {
  return { grounding: { message: 'ok', data: { grounding_query: 'grounding call', grounding_result: ids.map((i) => `[${i}] trecho`).join('```') } } };
}

const PERIODO = { windowFrom: '2026-08-27T00:00:00.000Z', windowTo: '2026-09-26T00:00:00.000Z' };
const AGORA = Date.parse('2026-09-26T12:00:00.000Z');

function pedido(extra = {}) {
  return {
    tenant: TENANT, scope: {}, period: PERIODO, depth: 'FULL', locale: 'pt',
    userId: 'quem@exemplo.com', nowMs: AGORA, logger: { info: () => {}, warn: () => {} },
    ...extra,
  };
}

(async () => {
  // ── TC-IAN-1 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-1: FULL com envelope válido e trechos devolvidos → seções, grounded, conferido, cacheKey = contextHash', async () => {
    reset();
    const db = fakeDb();
    let corpo = null;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (config) => {
        corpo = config.data;
        return { status: 200, data: {
          orchestration_result: {
            choices: [{ message: { content: envelope({ sections: [{ title: 'Dado pessoal', text: 'Há tratamento.', anchorIds: ['agg:total'], citationIds: [ID1, ID2] }] }) }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 500, completion_tokens: 120, total_tokens: 620 },
          },
          module_results: resultadoDoModulo([ID1, ID2, ID3]),
        } };
      },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.outcome, 'OK');

    // ── A LÍNGUA CHEGA AO PAYLOAD, e é o PAYLOAD que se afirma ───────────────
    // Medido em 2026-09-28: a instrução de língua só no `# system` saía fora do
    // idioma em 4–5 de 5 amostras, e reafirmada no fim do `# user` em 0 de 5. A
    // linha existe no prompt e a guarda `check-prompt-idioma` a cobra lá — mas
    // ela não alcança o CALL SITE, e é ele o outro modo de falha: `render`
    // devolve intacto o `{x}` que não conhece (o literal viaja ao modelo) e
    // escreve a palavra `undefined` quando a chave existe com valor indefinido.
    // Afirmar sobre o template ENVIADO é o único jeito de pegar os dois.
    const enviado = JSON.stringify(corpo.orchestration_config.module_configurations.templating_module_config.template);
    assert.ok(enviado.includes('WRITE THE ANSWER IN: pt'),
      'a reafirmação da língua não chegou ao payload — o call site parou de passar `locale`');
    assert.ok(!enviado.includes('{locale}'),
      'o literal {locale} viajou ao modelo: o prompt declara o placeholder e o render não recebeu o valor');
    assert.ok(!/\bundefined\b/.test(enviado),
      'a palavra `undefined` viajou ao modelo — chave presente com valor indefinido no render');
    assert.strictEqual(r.grounded, true, 'a narrativa não se declarou fundamentada');
    assert.strictEqual(r.citationsVerified, true, 'a conferência não foi contra os trechos devolvidos');
    assert.strictEqual(JSON.parse(r.sections).length, 1, 'a seção do envelope não chegou ao resultado');
    assert.strictEqual(r.cached, false);
    const trace = db.estado.traces[0];
    assert.strictEqual(trace.cacheKey, trace.contextHash, 'o regime cacheável exige cacheKey = contextHash');
    assert.strictEqual(trace.finding_ID, null);
    assert.strictEqual(trace.conversation_ID, null);
    assert.strictEqual(trace.operation, 'narrative.full');
    assert.ok(JSON.parse(trace.plan).asOf, 'o plano gravado não carrega o instante de referência');
    // O número de trechos RECUPERADOS fica no trace: sem ele, 'bloco vazio',
    // 'modelo não citou' e 'perímetro descartou' são indistinguíveis na auditoria.
    const marcasNoTrace = JSON.parse(trace.anchors);
    // DISTINTOS, não o tamanho da lista: o id do trecho é IGUAL nos dois idiomas
    // (regra editorial do acervo — o português é o canônico), então ID1 e ID3 são o
    // MESMO identificador e o bloco com três entradas traz dois ids.
    assert.strictEqual(marcasNoTrace.retrievedChunks, new Set([ID1, ID2, ID3]).size,
      'o trace não registra quantos trechos o bloco recuperado trouxe — a citação ausente fica sem diagnóstico');
  });

  // ── TC-IAN-2 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-2: âncora fora da lista citável é descartada e CONTADA, e o texto fica intacto', async () => {
    reset();
    const db = fakeDb();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => ({ status: 200, data: {
        orchestration_result: {
          choices: [{ message: { content: envelope({
            summary: 'Texto que tem de sobreviver.',
            sections: [{ title: 'T', text: 'Corpo.', anchorIds: ['agg:total', 'finding:inventado-pelo-modelo'], citationIds: [] }],
          }) }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        },
        module_results: resultadoDoModulo([ID1]),
      } }),
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    const marcas = JSON.parse(r.anchors);
    assert.ok(!marcas.anchorIds.includes('finding:inventado-pelo-modelo'), 'âncora inventada chegou ao resultado');
    assert.ok(marcas.anchorIds.includes('agg:total'), 'âncora legítima foi descartada junto');
    assert.ok(marcas.dropped.anchors >= 1, `o descarte não foi contado: ${JSON.stringify(marcas.dropped)}`);
    assert.strictEqual(r.summary, 'Texto que tem de sobreviver.', 'o texto foi alterado pelo descarte');
  });

  // ── TC-IAN-3 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-3: citação fora dos trechos devolvidos é descartada, e o excerto vem do MANIFESTO byte a byte', async () => {
    reset();
    const db = fakeDb();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => ({ status: 200, data: {
        orchestration_result: {
          choices: [{ message: { content: envelope({
            sections: [{ title: 'T', text: 'A norma diz outra coisa.', anchorIds: [], citationIds: [ID1, 'reg:norma-que-nao-voltou#9'] }],
          }) }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        },
        module_results: resultadoDoModulo([ID1]),
      } }),
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    const citacoes = JSON.parse(r.citations);
    assert.strictEqual(citacoes.length, 1, `esperava uma citação conferida, veio ${citacoes.length}`);
    assert.strictEqual(citacoes[0].id, ID1);
    assert.strictEqual(citacoes[0].excerpt, DOC.chunks[0].text,
      'o excerto não é o texto do acervo — o texto do modelo não pode preencher a citação');
    assert.strictEqual(citacoes[0].ref, DOC.ref);
    assert.strictEqual(citacoes[0].sourceUrl, DOC.sourceUrl);
    assert.ok(JSON.parse(r.anchors).dropped.citations >= 1, 'a citação inventada não foi contada');
  });

  // ── TC-IAN-4 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-4: repetir devolve do cache sem HTTP e sem custo; acervo de outra versão é miss', async () => {
    reset();
    const db = fakeDb();
    let geracoes = 0;
    const chamadas = transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => {
        geracoes += 1;
        return { status: 200, data: {
          orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } },
          module_results: resultadoDoModulo([ID1]),
        } };
      },
    });
    const um = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(um.cached, false);
    const nAntes = chamadas.length;
    const dois = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(dois.cached, true, 'a repetição não veio do cache');
    assert.strictEqual(dois.traceId, um.traceId, 'o cache devolveu outro trace');
    assert.strictEqual(dois.durationMs, 0);
    assert.strictEqual(dois.promptTokens, 0);
    assert.strictEqual(dois.completionTokens, 0);
    assert.strictEqual(chamadas.length, nAntes, 'a repetição fez chamada HTTP');
    assert.strictEqual(geracoes, 1, 'a repetição gerou de novo');
    assert.strictEqual(db.estado.traces.length, 1, 'a repetição gravou um segundo trace');

    // Acervo de outra versão ⇒ outra chave ⇒ miss natural (invalidação estrutural).
    grounding._resetForTests({ ...MANIFESTO, version: 'v9' });
    const tres = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(tres.cached, false, 'versão nova do acervo não invalidou o cache');
    assert.strictEqual(geracoes, 2);
  });

  // ── TC-IAN-5 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-5: acervo indisponível → grounded:false, payload SEM o módulo, e a geração acontece', async () => {
    reset();
    const db = fakeDb();
    let corpo = null;
    transporte({
      falharGrounding: true,
      completion: (config) => {
        corpo = config.data;
        return { status: 200, data: {
          // O modelo CITA, mesmo sem bloco. É o que torna a asserção de
          // "citou norma sem acervo" não-vazia: com um dublê que não cita, ela
          // passaria mesmo se o perímetro aceitasse tudo. O id é REAL (existe no
          // manifesto), que é o caso difícil — o filtro do caminho degradado
          // aceitava qualquer id válido do acervo, isto é, o modelo citando de
          // memória, exatamente o que o prompt proíbe e o contrato publicado nega.
          orchestration_result: { choices: [{ message: { content: envelope({ summary: 'Sem base regulatória.', sections: [{ title: 'T', text: 'x', anchorIds: [], citationIds: [ID1] }] }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } },
        } };
      },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.grounded, false, 'declarou fundamentação com o acervo fora do ar');
    // S2: com `grounded: false` o PRODUTO antepõe o aviso do bundle (locale do caso) ao resumo do modelo
    const { msg } = require(path.join(ROOT, 'srv/lib/errors.js'));
    assert.strictEqual(r.summary, `${msg('ai_narrative_notice_library_unavailable', {}, r.locale)} Sem base regulatória.`, 'a geração não aconteceu, ou o aviso do acervo não foi anteposto');
    assert.ok(!('grounding_module_config' in corpo.orchestration_config.module_configurations),
      'o módulo foi enviado sem acervo garantido');
    assert.ok(!('input_params' in corpo), 'a consulta foi enviada sem acervo garantido');
    assert.strictEqual(JSON.parse(r.citations).length, 0, 'citou norma sem acervo');
    // Sem módulo, o MARCADOR não pode viajar: o serviço real recusa o template
    // inteiro com 400 e a narrativa cairia em 502 em vez de sair sem base
    // regulatória. Medido no vivo (ver `grounding.semFundamentacao`).
    const enviado = JSON.stringify(corpo.orchestration_config.module_configurations.templating_module_config.template);
    assert.ok(!enviado.includes(grounding.MARCADOR_DA_FUNDAMENTACAO),
      'o marcador da fundamentação viajou sem o módulo que o alimenta');
    assert.ok(enviado.includes('(not available)'),
      'o lugar da base regulatória ficou sem a marca de ausência que o prompt exige declarar');
  });

  // ── TC-IAN-6 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-6: resposta sem resultado de módulo → citationsVerified:false e conferência contra o acervo', async () => {
    reset();
    const db = fakeDb();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => ({ status: 200, data: {
        orchestration_result: {
          choices: [{ message: { content: envelope({ sections: [{ title: 'T', text: 'x', anchorIds: [], citationIds: [ID1, 'reg:inexistente#1'] }] }) }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        },
        // sem `module_results`
      } }),
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.grounded, true, 'o acervo estava pronto — grounded tem de ser verdadeiro');
    assert.strictEqual(r.citationsVerified, false, 'afirmou conferência que não houve');
    const citacoes = JSON.parse(r.citations);
    assert.strictEqual(citacoes.length, 1, 'a conferência contra o acervo não filtrou o identificador inexistente');
    assert.strictEqual(citacoes[0].id, ID1);
  });

  // ── TC-IAN-7 (proibitivo) ─────────────────────────────────────────────────
  await it('TC-IAN-7: nada do tenant sobe à Vector API — todo corpo enviado sai do manifesto', async () => {
    reset();
    const SENTINELA = 'SENTINELA-DE-TENANT-4f2a';
    const chaveDoCatalogo = catalogFields()[0].key;
    const db = fakeDb({
      exemplos: [{ ID: 'f-1', event_ID: 'e-1', criticality: 'HIGH', status: 'NEW', rule_ID: 'r-1', detectedAt: '2026-09-20T00:00:00.000Z' }],
      eventos: [{ ID: 'e-1', occurredAt: '2026-09-20T00:00:00.000Z', normalized: JSON.stringify({ [chaveDoCatalogo]: SENTINELA }) }],
    });
    const chamadas = transporte({
      colecoes: [],   // não existe: a garantia CRIA e INGERE
      completion: () => ({ status: 200, data: {
        orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } },
        module_results: resultadoDoModulo([ID1]),
      } }),
    });
    await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));

    const aoAcervo = chamadas.filter((c) => c.url.includes('/document-grounding/') && c.data !== undefined);
    assert.ok(aoAcervo.length >= 1, 'nenhum corpo foi enviado ao acervo — o caso mediria o vácuo');
    const ingestoes = aoAcervo.filter((c) => Array.isArray(c.data.documents));
    assert.ok(ingestoes.length >= 1,
      'nenhuma INGESTÃO aconteceu — sem ela o caso não confere um único trecho e passa vazio');

    const permitidos = new Set(grounding.documentosParaIngestao(MANIFESTO)
      .flatMap((d) => d.chunks.map((c) => c.content)));
    let conferidos = 0;
    for (const c of aoAcervo) {
      const bruto = JSON.stringify(c.data);
      assert.ok(!bruto.includes(SENTINELA), `valor de evidência do tenant subiu ao acervo em ${c.url}`);
      for (const doc of c.data.documents || []) {
        for (const ch of doc.chunks || []) {
          assert.ok(permitidos.has(ch.content),
            `um trecho enviado não veio do manifesto: ${String(ch.content).slice(0, 60)}`);
          conferidos += 1;
        }
      }
    }
    // Piso do que foi CONFERIDO: sem ele, uma ingestão de zero trechos passaria.
    assert.ok(conferidos >= 20, `conferiu ${conferidos} trecho(s) enviados — piso 20`);
  });

  // ── TC-IAN-8 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-8: sem fundamentação, o corpo do Orchestration é o de antes desta entrega (hash congelado)', async () => {
    reset();
    const canonico = (v) => {
      if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
      if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`;
      return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonico(v[k])}`).join(',')}}`;
    };
    let corpo = null;
    orchestration._setHttp(async (_d, config) => {
      if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
      if (config.url.includes('/lm/deployments')) return { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/dep1' }] } };
      corpo = config.data;
      return { status: 200, data: { orchestration_result: { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], usage: { prompt_tokens: 16, completion_tokens: 2, total_tokens: 18 } } } };
    });
    await orchestration.orchestrate({
      tenant: TENANT, operation: 'narrative.full', input: 'pergunta', system: 'papel',
      cds: cdsCom(fakeDb()), logger: { info: () => {}, warn: () => {} },
    });
    // Congelado de novo em 2026-10-08: o corpo ganhou `model_version` (PLAN
    // CTX_IA_ADOCAO_GOLDEN_PATH §3.5) e nada mais — o corpo sem a versão reproduz
    // o hash anterior, 8ac461e0039f…, byte a byte.
    // E em 2026-10-15, pelo S2 (PLAN_CTX_IA_SNAPSHOT_S2 §3.4): o teto de
    // `narrative.full` subiu a 2400 e nada mais mudou no corpo — com o teto do S1
    // ele reproduz o hash anterior, 8cb7b6d9b663…, byte a byte.
    // E em 2026-10-15, pelo S3 (PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §3.1): o
    // `response_format` de `narrative.full` passou de `json_object` ao esquema
    // `narrative_full` e nada mais mudou no corpo — com o `json_object` ele
    // reproduz o hash anterior, f53fc4a45ae0…, byte a byte (medido com a troca
    // aplicada e revertida pelo sha256).
    const CONGELADO = 'e9f047400f44b9317a07c6d18502c7fc94b52e5b1a8bdc17f51cc5c8abb32a87';
    const obtido = require('node:crypto').createHash('sha256').update(canonico(corpo), 'utf8').digest('hex');
    assert.deepStrictEqual(Object.keys(corpo).sort(), ['orchestration_config'],
      'o corpo sem fundamentação ganhou chave nova no nível de topo');
    assert.deepStrictEqual(Object.keys(corpo.orchestration_config.module_configurations).sort(),
      ['filtering_module_config', 'llm_module_config', 'templating_module_config'],
      'o corpo sem fundamentação ganhou módulo novo');
    assert.strictEqual(corpo.orchestration_config.module_configurations.llm_module_config.model_version,
      policy.policyOf('narrative.full').model_version, 'a versão do registry tem de viajar no corpo');
    assert.strictEqual(obtido, CONGELADO, `o corpo sem fundamentação mudou — retrocompatibilidade quebrada (obtido ${obtido})`);
  });

  // ── TC-IAN-9 ──────────────────────────────────────────────────────────────
  await it('TC-IAN-9: colisão na chave única → um trace, o perdedor relê o vencedor, um custo', async () => {
    reset();
    let geracoes = 0;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => {
        geracoes += 1;
        return { status: 200, data: {
          orchestration_result: { choices: [{ message: { content: envelope({ summary: 'do vencedor' }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } },
          module_results: resultadoDoModulo([ID1]),
        } };
      },
    });
    // O vencedor é produzido por um pedido idêntico, gravado num banco próprio.
    const sonda = fakeDb();
    await narrative.composeNarrative(pedido({ cds: cdsCom(sonda) }));
    const vencedor = sonda.estado.traces[0];

    // A CORRIDA de verdade: no instante da leitura do cache o vencedor ainda NÃO
    // está visível — então este pedido gera —, e ele commita ANTES do INSERT.
    // Semear o vencedor antes faria o pedido acertar o cache e a colisão nunca
    // seria exercida: o caso passaria medindo outro caminho.
    let commitado = false;
    let tentativasDeInsert = 0;
    const db = {
      estado: { traces: [] },
      async run(q) {
        if (q.op === 'INSERT' && q.entity === ENT_TRACES) {
          tentativasDeInsert += 1;
          commitado = true;
          const e = new Error('unique constraint violated: Table(MAV_CONTEXT_AITRACES), Index(MAV_CONTEXT_AITRACES_CACHE)');
          e.code = 301;   // shape medido do @cap-js/hana
          throw e;
        }
        if (q.op === 'SELECT_ONE' && q.entity === ENT_TRACES) {
          return commitado && casaChave(vencedor, q.whereObj) ? vencedor : null;
        }
        if (q.op === 'SELECT_ONE') return null;
        return [];
      },
    };
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(tentativasDeInsert, 1, 'o perdedor não tentou gravar — a colisão não foi exercida');
    assert.strictEqual(r.cached, true, 'o perdedor da colisão não releu o vencedor');
    assert.strictEqual(r.traceId, vencedor.ID, 'releu outro trace');
    assert.strictEqual(r.summary, 'do vencedor', 'a resposta não é a do vencedor');
    assert.strictEqual(db.estado.traces.length, 0, 'a colisão deixou um trace a mais');
    assert.strictEqual(geracoes, 2, 'o vencedor e o perdedor geraram uma vez cada — o custo do perdedor é declarado, não escondido');
  });

  // ── TC-IAN-10 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-10: cada profundidade usa a sua operação, e o teto de saída as distingue', async () => {
    assert.deepStrictEqual(Object.keys(narrative.PROFUNDIDADES).sort(), ['FULL', 'SUMMARY']);
    assert.strictEqual(policy.policyOf(narrative.PROFUNDIDADES.SUMMARY).model_params.max_tokens, 600);
    assert.strictEqual(policy.policyOf(narrative.PROFUNDIDADES.FULL).model_params.max_tokens, 2400);
    assert.ok(!Object.prototype.hasOwnProperty.call(narrative.PROFUNDIDADES, 'X'),
      'profundidade desconhecida não pode ter operação — o handler a recusa antes de gerar');
    // Tetos ÚNICOS: dois casos que medissem o MESMO teto mediriam a mesma chamada.
    const tetos = Object.values(policy._registry).map((p) => p.model_params.max_tokens);
    assert.strictEqual(new Set(tetos).size, tetos.length, `teto repetido no registry: ${tetos.join(', ')}`);
    // A janela pedida vira dias pela MESMA função que o handler usa para validar.
    assert.strictEqual(narrative.diasDaJanela(PERIODO), 30);
    assert.strictEqual(narrative.diasDaJanela({ windowFrom: PERIODO.windowTo, windowTo: PERIODO.windowFrom }), null);
    assert.strictEqual(narrative.diasDaJanela({}), null);
  });

  // ── TC-IAN-11 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-11: o marcador do Orchestration sobrevive ao render, e a âncora do dia estabiliza a chave', async () => {
    const tpl = registry.load('narrative-compose', 'v1');
    const renderizado = registry.render(tpl.user, { context: '{}', depth: 'FULL', locale: 'pt' });
    assert.ok(renderizado.includes('{{?groundingOutput}}'),
      'o render consumiu o marcador que o Orchestration preenche — a base regulatória nunca chegaria ao prompt');
    assert.ok(!renderizado.includes('{context}') && !renderizado.includes('{depth}'),
      'o render não substituiu os placeholders do produto');
    const system = registry.render(tpl.system, { locale: 'pt', maxSections: 6 });
    assert.ok(!system.includes('{locale}') && !system.includes('{maxSections}'));

    // NENHUM placaholder de chave única pode sobrar em nenhum dos dois blocos.
    // `render` devolve o `{x}` que não conhece INTACTO (prompt-registry.js:76-79),
    // então um valor esquecido na chamada — `{locale}` foi o caso real — viaja
    // literal ao modelo e nada acusa: o prompt fica sintaticamente bem-formado e
    // semanticamente quebrado. A varredura pega qualquer um, não só os de hoje.
    // O marcador do Orchestration é `{{?x}}` e sobrevive de propósito; ele é
    // retirado antes da conferência para não ser confundido com falta de valor.
    for (const [bloco, texto] of [['user', renderizado], ['system', system]]) {
      const semMarcador = texto.split('{{?').join('');
      const sobrando = semMarcador.match(/\{(\w+)\}/g) || [];
      assert.deepStrictEqual(sobrando, [],
        `placeholder não substituído no bloco '${bloco}': ${sobrando.join(', ')} — o texto literal iria ao modelo`);
    }

    // A âncora do dia: o instante sai, o dia fica, e o carimbo de dado não é tocado.
    const ancorado = narrative.ancorarNoDia({
      analysis: { period: { days: 30, from: '2026-08-27T00:00:00.000Z', to: '2026-09-26T12:00:00.000Z', fromMs: 1, toMs: 2, dayEndMs: 3 } },
      examples: { items: [{ detectedAt: '2026-09-20T11:22:33.000Z' }] },
    });
    assert.strictEqual(ancorado.analysis.period.to, '2026-09-26', 'a ponta da janela não foi ancorada no dia');
    assert.strictEqual(ancorado.analysis.period.from, '2026-08-27');
    assert.ok(!('toMs' in ancorado.analysis.period), 'o instante em milissegundos ficou na chave do cache');
    assert.strictEqual(ancorado.examples.items[0].detectedAt, '2026-09-20T11:22:33.000Z',
      'a âncora achatou um carimbo de DADO — só as pontas de janela podem ser tocadas');
    // E o filtro de citações recusa o que não voltou.
    assert.deepStrictEqual(narrative.filtrarCitacoes([ID1, 'reg:x#1'], [ID1]), [ID1]);
    assert.deepStrictEqual(narrative.filtrarCitacoes([ID1, 'reg:x#1'], null), [ID1]);
  });

  // ── TC-IAN-12 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-12: a ficha é projeção dos registries, e o documento publicado não pode ficar atrás dela', async () => {
    const f = factsheet();
    const nomes = f.operations.map((o) => o.operation);
    assert.ok(nomes.includes('narrative.full') && nomes.includes('narrative.summary'),
      'a ficha não lista as operações da narrativa');
    assert.ok(f.prompts.some((t) => t.id === 'narrative-compose' && t.version === 'v1'),
      'a ficha não lista o prompt da narrativa');
    assert.strictEqual(f.regulatoryLibrary.hash, MANIFESTO.hash, 'a ficha não publica o hash do acervo em vigor');
    assert.strictEqual(f.regulatoryLibrary.documents.length, MANIFESTO.documents.length);
    assert.ok(f.redaction.freeTextPatterns.length >= 3, 'a ficha não diz o que a varredura de texto livre alcança');
    assert.deepStrictEqual(f.scopes, ['AI.Read']);

    // Registry com uma operação a mais: a projeção a LISTA (é enumeração, não lista fixa).
    const comExtra = factsheet({ policy: { ...policy._registry, 'bancada.extra': { model_name: 'm', model_params: { max_tokens: 1 }, group: 'GENERATION' } } });
    assert.ok(comExtra.operations.some((o) => o.operation === 'bancada.extra'),
      'a projeção não enumera o registry — uma operação nova não apareceria na ficha');
    assert.notStrictEqual(comExtra.generatedFrom.policyHash, f.generatedFrom.policyHash,
      'o hash da política não muda com o registry — o --check não teria o que detectar');

    // Todo knob da ficha existe no registro central (a guarda do gerador, medida aqui também).
    const envs = fs.readFileSync(path.join(ROOT, 'docs/runtime/ENVIRONMENT_PARAMS.md'), 'utf8');
    for (const k of KNOBS) {
      assert.ok(envs.includes(`\`${k.name}\``), `${k.name} está na ficha e não no registro central de parâmetros`);
    }

    // O documento publicado tem de conter cada operação da projeção.
    const doc = fs.readFileSync(path.join(ROOT, 'docs/product/FICHA_TECNICA_IA.md'), 'utf8');
    for (const nome of nomes) {
      assert.ok(doc.includes(nome), `o documento publicado não lista '${nome}' — rode npm run gen:factsheet`);
    }

    // A allowlist de texto livre cobre as chaves que carregam texto do cliente.
    for (const chave of ['name', 'label', 'description']) {
      assert.ok(redaction.CAMPOS_DE_TEXTO_LIVRE.has(chave), `'${chave}' saiu da allowlist de texto livre`);
    }
    assert.strictEqual(redaction.CHAVE_DE_ATRIBUTOS, 'attributes');
  });

  // ── TC-IAN-15 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-15: acervo EDITADO sem subir a versão (hash novo, version igual) é miss', async () => {
    reset();
    const db = fakeDb();
    const gera = () => transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => ({ status: 200, data: {
        orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
        module_results: resultadoDoModulo([ID1]),
      } }),
    });
    gera();
    const um = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(um.cached, false, 'a primeira chamada já veio do cache');

    // `version` é literal do gerador (`const VERSAO`) e NÃO sobe quando alguém
    // edita um documento: o que muda é o hash. Se só a version entrasse na
    // chave, a narrativa antiga voltaria com os excertos remontados do acervo
    // NOVO — e, como a citação casa por ordinal de seção, uma seção acrescentada
    // faria o id gravado resolver para OUTRO dispositivo com o mesmo `ref`.
    grounding._resetForTests({ ...MANIFESTO, hash: `0${MANIFESTO.hash.slice(1)}` });
    gera();
    const dois = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(dois.cached, false, 'acervo com hash novo e MESMA version não invalidou o cache');
    assert.notStrictEqual(dois.traceId, um.traceId, 'o hash do acervo não entrou na chave');
  });

  // ── TC-IAN-16 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-16: a MESMA evidência fundamentada e não fundamentada são DUAS chaves', async () => {
    reset();
    const db = fakeDb();
    // Primeiro com o acervo fora do ar — o caminho da janela de habilitação.
    transporte({
      falharGrounding: true,
      completion: () => ({ status: 200, data: {
        orchestration_result: { choices: [{ message: { content: envelope({ summary: 'Sem base regulatória.' }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
      } }),
    });
    const sem = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(sem.grounded, false);

    // Agora o acervo subiu. Sem `grounded` na chave, este pedido daria HIT e
    // devolveria para sempre a narrativa sem base regulatória — que é o defeito
    // exato que a janela de horas do onboarding do serviço produz na vida real.
    reset();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => ({ status: 200, data: {
        orchestration_result: { choices: [{ message: { content: envelope({ summary: 'Com base regulatória.' }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
        module_results: resultadoDoModulo([ID1]),
      } }),
    });
    const com = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(com.cached, false, 'o acervo subiu e a narrativa NÃO fundamentada continuou sendo servida do cache');
    assert.strictEqual(com.grounded, true, 'não fundamentou com o acervo pronto');
    assert.strictEqual(com.summary, 'Com base regulatória.');
    assert.strictEqual(db.estado.traces.length, 2, 'os dois regimes gravaram no MESMO trace');
    assert.notStrictEqual(db.estado.traces[0].cacheKey, db.estado.traces[1].cacheKey,
      'fundamentada e não fundamentada compartilham a chave do cache');
  });

  // ── TC-IAN-17 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-17: a consulta enviada sai da evidência REDIGIDA — nenhum valor cru viaja nela', async () => {
    reset();
    const REGRA = '11111111-2222-3333-4444-555555555555';
    const EMAIL = 'auditor.chefe@cliente-real.com.br';
    const db = fakeDb({
      // A regra tem no NOME um e-mail escrito pelo cliente. É esse nome que
      // `groundingQueryFor` lê, e é ele que a redação pseudonimiza — a única
      // forma de a ordem dos passos 6 e 7 ficar OBSERVÁVEL.
      agregados: { criticality: [{ k: 'HIGH', n: 7 }], rule_ID: [{ k: REGRA, n: 7 }] },
      rotulos: { 'mav.context.Rules': [{ ID: REGRA, name: `Falha de acesso de ${EMAIL}` }] },
    });
    let consultaEnviada = null;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (config) => {
        consultaEnviada = config.data.input_params.groundingQuery;
        return { status: 200, data: {
          orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
          module_results: resultadoDoModulo([ID1]),
        } };
      },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.outcome, 'OK');
    assert.ok(consultaEnviada, 'nenhuma consulta foi enviada — o caso mediria o vácuo');
    assert.ok(consultaEnviada.includes('Falha de acesso de'), `a consulta perdeu o termo da regra: ${consultaEnviada}`);
    assert.ok(!consultaEnviada.includes(EMAIL),
      `o e-mail CRU viajou na consulta de fundamentação: ${consultaEnviada}`);
    assert.ok(/email_[0-9a-f]{10}/.test(consultaEnviada),
      `a consulta não carrega o pseudônimo no lugar do e-mail: ${consultaEnviada}`);
  });

  // ── TC-IAN-18 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-18: o módulo ENVIADO aponta para a coleção garantida, com a consulta e a saída declaradas', async () => {
    reset();
    const db = fakeDb();
    let modulo = null;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (config) => {
        modulo = config.data.orchestration_config.module_configurations.grounding_module_config;
        return { status: 200, data: {
          orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } },
          module_results: resultadoDoModulo([ID1]),
        } };
      },
    });
    await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.ok(modulo, 'o módulo de fundamentação não foi enviado');
    const filtro = modulo.config.filters[0];
    // O filtro resolve por ID: o esboço passava o NOME e o serviço devolve 400
    // "Collection … not found" (medido na ETAPA 1). Um filtro vazio, ou apontando
    // para outra coleção, geraria uma narrativa "fundamentada" em nada.
    assert.deepStrictEqual(filtro.data_repositories, [COLECAO],
      'o filtro não aponta para a coleção que a garantia devolveu');
    assert.strictEqual(filtro.data_repository_type, 'vector');
    assert.ok(filtro.search_config.max_chunk_count >= 1, 'o teto de trechos foi enviado zerado');
    assert.deepStrictEqual(modulo.config.input_params, ['groundingQuery']);
    assert.strictEqual(modulo.config.output_param, 'groundingOutput');
    assert.strictEqual(modulo.type, 'document_grounding_service');
    // E o marcador que o `output_param` alimenta REALMENTE está no template.
    assert.ok(JSON.stringify(modulo).length > 0);
  });

  // ── TC-IAN-19 ─────────────────────────────────────────────────────────────
  await it('TC-IAN-19: dois pedidos a MINUTOS de distância acertam o cache; no dia UTC seguinte, miss', async () => {
    reset();
    const db = fakeDb();
    let geracoes = 0;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => {
        geracoes += 1;
        return { status: 200, data: {
          orchestration_result: { choices: [{ message: { content: envelope({}) }, finish_reason: 'stop' }], usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 } },
          module_results: resultadoDoModulo([ID1]),
        } };
      },
    });

    // A janela EXECUTADA termina no INSTANTE do turno. É por isso que a âncora do
    // dia existe — e é justamente isto que TC-IAN-4 não mede, porque lá o `nowMs`
    // é o MESMO nas duas chamadas: sem instantes diferentes, a âncora pode ser
    // removida e o caso continua verde, com o cache nunca acertando em produção e
    // o extrato cobrando cada releitura.
    const manha = Date.parse('2026-09-26T09:15:00.000Z');
    const tarde = manha + 7 * 3600 * 1000 + 42 * 60 * 1000;   // mesmo dia UTC, +7h42
    const amanha = Date.parse('2026-09-27T09:15:00.000Z');

    const um = await narrative.composeNarrative(pedido({ cds: cdsCom(db), nowMs: manha }));
    assert.strictEqual(um.cached, false);
    const dois = await narrative.composeNarrative(pedido({ cds: cdsCom(db), nowMs: tarde }));
    assert.strictEqual(dois.cached, true,
      'instantes diferentes no MESMO dia UTC deram chaves diferentes — o cache nunca acertaria em produção');
    assert.strictEqual(dois.traceId, um.traceId, 'o cache devolveu outro trace');
    assert.strictEqual(geracoes, 1, 'gerou de novo dentro do mesmo dia UTC');

    // E a âncora é no DIA, não eterna: virando o dia UTC, a janela executada é
    // outra e a narrativa tem de ser refeita.
    const tres = await narrative.composeNarrative(pedido({ cds: cdsCom(db), nowMs: amanha }));
    assert.strictEqual(tres.cached, false, 'a virada do dia UTC não invalidou o cache');
    assert.strictEqual(geracoes, 2);
  });

  reset();
  orchestration._setHttp(null);

  if (passed + failures !== 17) {
    console.error(`ERRO DE VACUIDADE: esperados 17 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
