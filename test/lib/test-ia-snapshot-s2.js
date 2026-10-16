#!/usr/bin/env node
'use strict';

// TC-IAS2-1..9 e 11..15 — o perímetro do snapshot S2 da narrativa de evidência e
// da explicação de achado (PLAN_CTX_IA_SNAPSHOT_S2 §5.1). O TC-IAS2-10 — a versão
// do prompt na chave do cache da explicação — vive em
// test/integration/test-ai-surface.js, porque `explainFinding` é handler do
// serviço, sem função exportada.
//
// Cenários:
//   TC-IAS2-1   conferirNumeros: os números da frase pertencem ao contexto (o
//               valor absoluto do delta incluso, o percentual fora da conferência)
//   TC-IAS2-2   conferirNumeros: número sem base é acusado; o nome de regra só
//               protege o número em caixa exata; "9 falhas de autenticação" passa
//               (a ligação número→rótulo é da bancada)
//   TC-IAS2-3   envelope cortado → UNREADABLE: resumo nulo, linha fora do cache
//               (cacheKey = ID), consumo gravado, a 2ª chamada gera de novo
//   TC-IAS2-4   prosa sem JSON → UNREADABLE, e a prosa não vaza no resultado
//   TC-IAS2-5   seções do SUMMARY descartadas e contadas; FULL corta no teto
//   TC-IAS2-6   a janela anterior chega ao contexto (total.previous, delta,
//               series:previous citável) e ao plano gravado
//   TC-IAS2-7   acervo desligado → o PRODUTO antepõe o aviso, nos dois idiomas, mesmo
//               quando o modelo o escreveu, e com o texto embutido sem bundle
//   TC-IAS2-8   figuresVerified e anchors.dropped.figures, sem tocar o texto
//   TC-IAS2-9   a nota da janela ancorada grava requestedTo no dia — o cache acerta
//   TC-IAS2-11  as quatro fábricas 5xx com $sanitize:false, `detail` fora da mensagem;
//               destinationSemContexto loga o detalhe
//   TC-IAS2-12  todo throw de ai_call_failed loga `detalhe=` e não põe o texto na mensagem
//   TC-IAS2-13  o marcador {{?groundingOutput}} do v2 sobrevive ao render
//   TC-IAS2-14  desfechoDaChamada lê o marcador do filtro em `detail` E em `message`
//   TC-IAS2-15  FILTERED da narrativa com a chave própria ai_narrative_content_filtered
//
// Mutações que a bateria discrimina (reverter após cada; conferir o sha256 do arquivo):
//   M-IAS2-1  figures.js: conferirNumeros devolve sempre { verified: true, unknown: [] }  → TC-IAS2-2, TC-IAS2-8
//   M-IAS2-2  narrative.js: summary = r.content quando !env, no lugar do UNREADABLE       → TC-IAS2-3, TC-IAS2-4
//   M-IAS2-3  narrative.js: cacheKey: hash também na UNREADABLE                           → TC-IAS2-3
//   M-IAS2-4  narrative.js: permitidas = MAX_SECOES também no SUMMARY                     → TC-IAS2-5
//   M-IAS2-5  narrative.js: o aviso só quando o modelo não o escreveu                     → TC-IAS2-7
//   M-IAS2-6  narrative.js: comparisonPeriod: {} no spec                                  → TC-IAS2-6
//   M-IAS2-7  narrative.js: requestedTo: period.windowTo (ISO inteiro)                    → TC-IAS2-9
//   M-IAS2-8  errors.js: destinationTenantContextRequired sem $sanitize: false            → TC-IAS2-11, TC-IAGP-39
//   M-IAS2-9  figures.js: o percentual deixa de sair do texto antes de conferir           → TC-IAS2-1
//   M-IAS2-10 ctx-ia.js: citaRegra aceita o nome-base sem aspas                           → TC-IAGP-38 (FAIL: G14)
//   M-IAS2-11 orchestration.js: foiFiltrado lê só err.message                            → TC-IAS2-14
//   M-IAS2-12 narrative.js: comId sem trace.ID ||                                         → TC-IAS2-3
//   M-IAS2-13 figures.js: inteirosDe sem Math.abs                                         → TC-IAS2-1
//   M-IAS2-14 figures.js: a regex sem o ramo \d+ (só \d{1,3} com separador)               → TC-IAS2-2
//
// Comando: node test/lib/test-ia-snapshot-s2.js — contrato 0/42/FAIL (exit 0 ou 1).
// Pré-condições: nenhuma. Node puro: sem banco, sem CAP, sem rede — db/cds dublados
// por injeção e o transporte da AI API dublado por `_setHttp`, no molde de
// test/lib/test-ia-narrativa.js.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const registry = require(path.join(ROOT, 'srv/lib/ai/prompt-registry.js'));
const figures = require(path.join(ROOT, 'srv/lib/ai/figures.js'));
const narrative = require(path.join(ROOT, 'srv/lib/ai/narrative.js'));
const grounding = require(path.join(ROOT, 'srv/lib/ai/grounding.js'));
const orchestration = require(path.join(ROOT, 'srv/lib/ai/orchestration.js'));
const destinations = require(path.join(ROOT, 'srv/lib/destinations.js'));
const metering = require(path.join(ROOT, 'srv/lib/ai/metering.js'));
const rg = require(path.join(ROOT, 'srv/lib/ai/resource-groups.js'));
const policy = require(path.join(ROOT, 'srv/lib/ai/model-policy.js'));
const errors = require(path.join(ROOT, 'srv/lib/errors.js'));
const messages = require(path.join(ROOT, 'srv/lib/messages.js'));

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
const TENANT = 't-snapshot-s2';
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example/v2' };
const COLECAO = '05bee7a3-9ea0-486d-89bc-34b32684f0c7';
const DIA_MS = 86400000;
const DEPLOYMENTS = { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/dep1' }] } };
/** O texto embutido do aviso do acervo — literal aqui, sem exportar a constante do módulo. */
const AVISO_EMBUTIDO = 'The regulatory library was not available for this narrative; it carries no regulatory citation.';

/** Consulta descritiva que o db falso interpreta (molde de test-ia-narrativa.js). */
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

/** As colunas da chave do cache batem? (o `null` de `finding_ID` incluído) */
function casaChave(linha, onde) {
  if (!onde) return false;
  for (const k of Object.keys(onde)) {
    const esperado = onde[k];
    const tem = linha[k] === undefined ? null : linha[k];
    if ((esperado ?? null) !== (tem ?? null)) return false;
  }
  return true;
}

/** O início (`>=`) da janela de uma consulta — é por ele que o dublê distingue a janela pedida da anterior. */
function inicioDaJanela(q) {
  for (const c of q.clausulas) {
    for (const v of Object.values(c || {})) {
      if (v && typeof v === 'object' && v['>='] !== undefined) return String(v['>=']);
    }
  }
  return null;
}
const ehContagem = (q) => q.op === 'SELECT' && q.cols.includes('count(1) as n') && q.grupos.length === 0;

/**
 * Banco falso da bateria — derivado do de test-ia-narrativa.js, com as três
 * diferenças que os casos exigem (F14 do PROMPT):
 *   (1) INSERT em AiTraces PRESERVA `q.data.ID` quando vem e devolve `[]`, como o
 *       `InsertResult` real, que não materializa o ID (Diretiva 7). O molde
 *       devolve `{ ID: 'trace-N' }` e sobrescreve o ID: o `cacheKey === ID` da
 *       UNREADABLE reprovaria o certo e a M-IAS2-12 sobreviveria.
 *   (2) responde à contagem `count(1) as n` POR JANELA, pelo início (`>=`).
 *   (3) as agregações por dimensão também por janela: `agregados[coluna]` é uma
 *       lista (a mesma nas duas janelas) ou uma função do início da janela.
 */
function fakeDb({ contagens = {}, agregados = null } = {}) {
  const estado = { traces: [], inserts: 0, consultas: [] };
  return {
    estado,
    async run(q) {
      estado.consultas.push(q);
      if (q.op === 'INSERT' && q.entity === ENT_TRACES) {
        estado.inserts += 1;
        estado.traces.push({ ...q.data, ID: q.data.ID || `trace-${estado.inserts}` });
        return [];
      }
      if (q.op === 'SELECT_ONE' && q.entity === ENT_TRACES) {
        return estado.traces.find((t) => casaChave(t, q.whereObj)) || null;
      }
      if (ehContagem(q)) return [{ n: contagens[inicioDaJanela(q)] || 0 }];
      if (agregados && q.op === 'SELECT' && q.grupos.length === 1 && agregados[q.grupos[0]]) {
        const a = agregados[q.grupos[0]];
        return typeof a === 'function' ? a(inicioDaJanela(q)) : a;
      }
      if (q.op === 'SELECT_ONE') return null;
      return [];
    },
  };
}
const cdsCom = (db) => ({ ql, tx: async (_ctx, fn) => fn(db) });

/** Resposta do provedor no formato medido, com `finish_reason` e `usage` do caso. */
const resposta = (content, { finish = 'stop', usage = [500, 120], modulo = null } = {}) => () => ({
  status: 200,
  data: {
    orchestration_result: {
      choices: [{ message: { content }, finish_reason: finish }],
      usage: { prompt_tokens: usage[0], completion_tokens: usage[1], total_tokens: usage[0] + usage[1] },
    },
    ...(modulo ? { module_results: modulo } : {}),
  },
});

/**
 * Transporte dublado, roteado por caminho (molde de test-ia-narrativa.js),
 * inclusive a recusa do marcador da fundamentação sem o módulo — o dublê não
 * pode ser mais permissivo que o serviço.
 */
function transporte({ colecoes = [], completion } = {}) {
  const chamadas = [];
  const lista = [...colecoes];
  orchestration._setHttp(async (_dest, config) => {
    chamadas.push({ url: config.url, method: config.method, data: config.data });
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/document-grounding/')) {
      if (config.method === 'GET') return { status: 200, data: { count: lista.length, resources: lista } };
      if (config.url.endsWith('/documents')) return { status: 201, data: { documents: [{ id: 'doc-1', metadata: [] }] } };
      lista.push({ id: COLECAO, title: config.data.title, embeddingConfig: { modelName: 'text-embedding-3-large' }, metadata: config.data.metadata });
      return { status: 202, data: {} };
    }
    if (config.url.includes('/lm/deployments')) return DEPLOYMENTS;
    if (config.url.includes('/completion')) {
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

/** Início ISO da janela atual (deslocamento 0) ou da anterior (1), como `janelaDeDias` a calcula. */
function inicioISO(nowMs, dias, deslocamento) {
  const d = new Date(nowMs);
  const fimDoDia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + DIA_MS;
  return new Date(fimDoDia - dias * DIA_MS * (1 + deslocamento)).toISOString();
}
const ATUAL = inicioISO(AGORA, 30, 0);
const ANTERIOR = inicioISO(AGORA, 30, 1);

function pedido(extra = {}) {
  return {
    tenant: TENANT, scope: {}, period: PERIODO, depth: 'SUMMARY', locale: 'pt',
    userId: 'quem@exemplo.com', nowMs: AGORA, logger: { info: () => {}, warn: () => {} },
    ...extra,
  };
}

/** O contexto ENVIADO ao modelo, lido do corpo capturado — o bloco `CONTEXT:` do `# user`. */
function contextoEnviado(corpo) {
  const msgs = corpo.orchestration_config.module_configurations.templating_module_config.template;
  const user = [...msgs].reverse().find((m) => m.role === 'user');
  const texto = String(user && user.content);
  const ini = texto.indexOf('CONTEXT:\n');
  const fim = texto.indexOf('\n\nREGULATORY BASIS:');
  if (ini < 0 || fim < 0) throw new Error('o corpo enviado não traz o bloco CONTEXT');
  return JSON.parse(texto.slice(ini + 'CONTEXT:\n'.length, fim));
}

/** O contexto do TC-IAS2-1 (PLAN §5.1), com a regra do TC-IAS2-2. `percent` nulo DE PROPÓSITO:
 *  com -25 no contexto, o "25" do texto pertenceria ao conjunto e a M-IAS2-9 sobreviveria. */
const CTX_FIGURAS = {
  aggregates: {
    total: { current: 18, previous: 24, delta: { absolute: -6, percent: null } },
    byDimension: [{
      dimension: 'criticality',
      buckets: [
        { key: 'CRITICAL', label: 'CRITICAL', count: 5 }, { key: 'HIGH', label: 'HIGH', count: 3 },
        { key: 'MEDIUM', label: 'MEDIUM', count: 9 }, { key: 'LOW', label: 'LOW', count: 1 },
      ],
    }],
    topRules: {
      items: [
        { ruleId: 'r-7', name: 'Falha de autenticação (lote 7)', count: 7 },
        { ruleId: 'r-42', name: 'Regra 42 (lote 3)', count: 3 },
      ],
    },
  },
  examples: { shown: 4, items: [] },
  series: { current: { days: 30 }, previous: { days: 30 } },
};

(async () => {
  // ── TC-IAS2-1 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-1: conferirNumeros — datas, dias, percentual, normas e o dígito do nome não contam; o valor absoluto do delta pertence', async () => {
    const frase = 'Nos últimos 30 dias foram 18 achados, 5 críticos — queda de 6 (-25%); a regra Falha de autenticação (lote 7) '
      + 'teve 7 ocorrências em 14 de outubro de 2026 e em 03/10, 4 exemplos abaixo; base: Lei nº 13.709/2018, art. 46, NBC TA 500.';
    assert.deepStrictEqual(figures.conferirNumeros(frase, CTX_FIGURAS), { verified: true, unknown: [] });
    const conjunto = figures.inteirosDoContexto(CTX_FIGURAS);
    assert.ok(conjunto.has(6) && conjunto.has(24), `o conjunto não traz 6 e 24: ${[...conjunto].join(',')}`);
    assert.ok(!conjunto.has(-6) && !conjunto.has(25), `o conjunto traz -6 ou 25: ${[...conjunto].join(',')}`);
    assert.deepStrictEqual([...figures.inteirosDe({ a: -6, b: [7] })].sort((x, y) => x - y), [6, 7],
      'inteirosDe não guarda o valor absoluto');
  });

  // ── TC-IAS2-2 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-2: conferirNumeros — número sem base é acusado em ordem; o nome em outra caixa sai; o 9 de outro balde passa', async () => {
    assert.deepStrictEqual(figures.conferirNumeros('Foram 12 falhas, 2 fatores e 1284 achados na janela.', CTX_FIGURAS),
      { verified: false, unknown: [12, 2, 1284] });
    // A remoção do nome ignora a caixa: o modelo a muda, e o 42 do nome não é contagem.
    assert.deepStrictEqual(figures.conferirNumeros('A regra 42 (lote 3) disparou 3 vezes.', CTX_FIGURAS), { verified: true, unknown: [] });
    // Controle da limitação declarada (Diretiva 12): 9 é a contagem do balde MEDIUM, e
    // pertencer passa. Quem liga o número ao rótulo é `contagemPorRotulo`, na bancada.
    assert.deepStrictEqual(figures.conferirNumeros('Houve 9 falhas de autenticação.', CTX_FIGURAS), { verified: true, unknown: [] });
  });

  // ── TC-IAS2-3 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-3: envelope cortado no teto → UNREADABLE, linha fora do cache com o consumo, e a 2ª chamada gera de novo', async () => {
    reset();
    const db = fakeDb();
    let completions = 0;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (c) => { completions += 1; return resposta('{"summary": "Nos últimos 30 d', { finish: 'length', usage: [2100, 260] })(c); },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.outcome, 'UNREADABLE', `outcome — veio ${r.outcome}`);
    assert.strictEqual(r.summary, null, 'o envelope cortado virou resumo');
    assert.strictEqual(r.sections, '[]');
    assert.strictEqual(r.code, 'ai_narrative_unreadable');
    assert.strictEqual(r.message, errors.msg('ai_narrative_unreadable', {}, 'pt'));
    assert.strictEqual(r.truncated, true);
    const linha = db.estado.traces[0];
    assert.ok(linha, 'a UNREADABLE não deixou linha');
    assert.ok(r.traceId, 'traceId ausente — comId perdeu a precedência do ID pré-gerado');
    assert.strictEqual(r.traceId, linha.ID, 'o traceId devolvido não é o da linha gravada');
    assert.strictEqual(linha.cacheKey, linha.ID, 'a UNREADABLE ocupou a chave do cache');
    assert.strictEqual(linha.outcome, 'UNREADABLE');
    assert.strictEqual(linha.output, null);
    assert.strictEqual(linha.promptTokens, 2100, 'o consumo da chamada paga não foi gravado');
    assert.strictEqual(linha.completionTokens, 260);
    assert.strictEqual(linha.truncated, true);
    assert.strictEqual(linha.model, policy.identidadeDoModelo(policy.policyOf('narrative.summary')));
    assert.strictEqual(JSON.parse(linha.generations)[0].finishReason, 'length');

    const dois = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(completions, 2, 'a 2ª chamada idêntica não gerou de novo — a UNREADABLE foi servida do cache');
    assert.strictEqual(dois.cached, false);
    assert.strictEqual(db.estado.traces.length, 2);
  });

  // ── TC-IAS2-4 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-4: envelope completo e imparseável → UNREADABLE, e o texto bruto não chega ao resultado', async () => {
    reset();
    const db = fakeDb();
    const PROSA = 'Resumo em prosa, sem envelope nenhum, que o modelo devolveu inteiro.';
    transporte({ colecoes: COLECAO_PRONTA, completion: resposta(PROSA) });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(r.outcome, 'UNREADABLE', `outcome — veio ${r.outcome}`);
    assert.strictEqual(r.truncated, false);
    assert.strictEqual(r.summary, null);
    assert.ok(!JSON.stringify(r).includes(PROSA), 'o texto bruto do modelo chegou ao resultado');
    assert.strictEqual(db.estado.traces[0].cacheKey, db.estado.traces[0].ID, 'a UNREADABLE ocupou a chave do cache');
  });

  // ── TC-IAS2-5 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-5: seções no SUMMARY são descartadas e contadas, sem contar as citações delas; FULL serve até o teto', async () => {
    const secoes = (n, citationIds) => Array.from({ length: n }, (_, i) => ({
      title: `Tema ${i + 1}`, text: `Corpo ${i + 1}.`, anchorIds: ['agg:total'], citationIds,
    }));
    reset();
    const db = fakeDb();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: resposta(JSON.stringify({ summary: 'Resumo.', anchorIds: ['agg:total'], citationIds: [], sections: secoes(2, ['reg:fora-dos-trechos#1']) }),
        { modulo: resultadoDoModulo([ID1]) }),
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db), depth: 'SUMMARY' }));
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(r.sections, '[]', 'o SUMMARY serviu seções');
    const marcas = JSON.parse(r.anchors);
    assert.strictEqual(marcas.dropped.sections, 2, `descarte de seções: ${JSON.stringify(marcas.dropped)}`);
    assert.strictEqual(marcas.dropped.citations, 0, 'as citações das seções descartadas entraram na conta');

    reset();
    const db2 = fakeDb();
    transporte({ colecoes: COLECAO_PRONTA, completion: resposta(JSON.stringify({ summary: 'Resumo.', sections: secoes(8, []) })) });
    const f = await narrative.composeNarrative(pedido({ cds: cdsCom(db2), depth: 'FULL' }));
    assert.strictEqual(JSON.parse(f.sections).length, 6, 'o FULL não serviu as seis seções do teto');
    assert.strictEqual(JSON.parse(f.anchors).dropped.sections, 2);
  });

  // ── TC-IAS2-6 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-6: a janela anterior chega ao contexto enviado (previous, delta, series:previous) e ao plano gravado', async () => {
    reset();
    const db = fakeDb({
      contagens: { [ATUAL]: 18, [ANTERIOR]: 12 },
      agregados: { criticality: (de) => (de === ANTERIOR ? [{ k: 'HIGH', n: 12 }] : [{ k: 'HIGH', n: 10 }, { k: 'CRITICAL', n: 8 }]) },
    });
    let corpo = null;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (c) => { corpo = c.data; return resposta(JSON.stringify({ summary: 'Resumo.', sections: [] }))(c); },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db), depth: 'FULL' }));
    assert.strictEqual(r.outcome, 'OK');
    // Anti-vacuidade: o dublê calcula a janela pedida como o construtor — sem isso a
    // contagem sairia zero por desencontro, e o caso mediria outra coisa.
    const inicios = db.estado.consultas.filter(ehContagem).map(inicioDaJanela);
    assert.ok(inicios.includes(ATUAL), `a contagem da janela pedida não veio pelo início esperado: ${inicios.join(', ')}`);
    const ctx = contextoEnviado(corpo);
    assert.strictEqual(ctx.aggregates.total.current, 18);
    assert.strictEqual(ctx.aggregates.total.previous, 12, 'o contexto enviado não traz a janela anterior');
    assert.strictEqual(ctx.aggregates.total.delta && ctx.aggregates.total.delta.absolute, 6);
    assert.ok(ctx.series.previous, 'series.previous nulo no contexto enviado');
    assert.ok(Array.isArray(ctx.CITABLE_IDS) && ctx.CITABLE_IDS.includes('series:previous'), 'series:previous não é citável');
    const plano = JSON.parse(db.estado.traces[0].plan);
    assert.ok(plano.comparison && plano.comparison.days && plano.comparison.from && plano.comparison.to,
      `o plano gravado não traz a janela de comparação: ${JSON.stringify(plano.comparison)}`);
  });

  // ── TC-IAS2-7 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-7: acervo desligado → o produto antepõe o aviso do bundle (pt, en), mesmo quando o modelo o escreveu, e sem bundle o texto embutido', async () => {
    const anterior = process.env.AI_GROUNDING_ENABLED;
    process.env.AI_GROUNDING_ENABLED = 'false';
    try {
      const narrar = async (locale, resumoDoModelo) => {
        reset();
        transporte({ completion: resposta(JSON.stringify({ summary: resumoDoModelo, sections: [] })) });
        return narrative.composeNarrative(pedido({ cds: cdsCom(fakeDb()), locale }));
      };
      // (a) e (b): o aviso do bundle, no idioma do pedido
      for (const locale of ['pt', 'en']) {
        const aviso = errors.msg('ai_narrative_notice_library_unavailable', {}, locale);
        assert.notStrictEqual(aviso, 'ai_narrative_notice_library_unavailable', `o bundle ${locale} não tem a chave do aviso`);
        const r = await narrar(locale, 'Resumo do recorte.');
        assert.strictEqual(r.summary, `${aviso} Resumo do recorte.`, `${locale}: o aviso não foi anteposto — veio "${r.summary}"`);
        assert.strictEqual(r.grounded, false);
        assert.strictEqual(r.citations, '[]');
      }
      // (c) o modelo ESCREVE a frase no meio: o produto antepõe mesmo assim, e o
      // texto do modelo segue intacto (a repetição é do modelo; o G-08 a reprova)
      const avisoPt = errors.msg('ai_narrative_notice_library_unavailable', {}, 'pt');
      const doModelo = `Resumo do recorte. ${avisoPt} Fim.`;
      const c = await narrar('pt', doModelo);
      assert.strictEqual(c.summary, `${avisoPt} ${doModelo}`, `o aviso dependeu do que o modelo escreveu — veio "${c.summary}"`);
      // (d) bundles ilegíveis (molde do TC-I18N-4b): o texto embutido, nunca a chave
      const real = fs.readFileSync;
      messages._resetForTests();
      fs.readFileSync = function (p, ...rest) {
        if (String(p).includes('_i18n')) throw new Error('disco fora do ar');
        return real.call(this, p, ...rest);
      };
      let d;
      try {
        d = await narrar('pt', 'Resumo do recorte.');
      } finally {
        fs.readFileSync = real;
        messages._resetForTests();
      }
      assert.ok(String(d.summary).startsWith(AVISO_EMBUTIDO), `sem bundle, o resumo não começa pelo texto embutido — veio "${d.summary}"`);
      assert.ok(!String(d.summary).includes('ai_narrative_notice_library_unavailable'), 'a chave crua chegou ao resumo');
    } finally {
      if (anterior === undefined) delete process.env.AI_GROUNDING_ENABLED; else process.env.AI_GROUNDING_ENABLED = anterior;
    }
  });

  // ── TC-IAS2-8 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-8: número sem base → figuresVerified false e dropped.figures contado, com o texto do modelo intacto', async () => {
    const narrarCom = async (texto) => {
      reset();
      transporte({
        colecoes: COLECAO_PRONTA,
        completion: resposta(JSON.stringify({ summary: texto, sections: [] }), { modulo: resultadoDoModulo([ID1]) }),
      });
      return narrative.composeNarrative(pedido({ cds: cdsCom(fakeDb({ contagens: { [ATUAL]: 7 } })) }));
    };
    const doze = 'Nos últimos 30 dias o recorte teve 12 falhas.';
    const r = await narrarCom(doze);
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(r.figuresVerified, false, 'o 12 sem base passou pela conferência');
    const marcas = JSON.parse(r.anchors);
    assert.strictEqual(marcas.figuresVerified, false);
    assert.strictEqual(marcas.dropped.figures, 1, `dropped: ${JSON.stringify(marcas.dropped)}`);
    assert.strictEqual(r.summary, doze, 'a conferência reescreveu o texto do modelo');

    const sete = 'Nos últimos 30 dias o recorte teve 7 falhas.';
    const s = await narrarCom(sete);
    assert.strictEqual(s.figuresVerified, true, 'o 7 do total não passou');
    assert.strictEqual(JSON.parse(s.anchors).dropped.figures, 0);
  });

  // ── TC-IAS2-9 ─────────────────────────────────────────────────────────────
  await it('TC-IAS2-9: a mesma janela a 90 s de distância, terminando no passado, acerta o cache; a nota grava requestedTo no dia', async () => {
    reset();
    const db = fakeDb();
    let completions = 0;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (c) => { completions += 1; return resposta(JSON.stringify({ summary: 'Resumo.', sections: [] }))(c); },
    });
    // Longe da meia-noite UTC: o número de dias e o dia do hash são os mesmos nos
    // dois pedidos — só o `requestedTo` ISO os distinguiria.
    const janela = (segundos) => ({
      windowFrom: new Date(Date.parse('2026-08-25T12:00:00.000Z') + segundos * 1000).toISOString(),
      windowTo: new Date(Date.parse('2026-09-24T12:00:00.000Z') + segundos * 1000).toISOString(),
    });
    const um = await narrative.composeNarrative(pedido({ cds: cdsCom(db), period: janela(0) }));
    const dois = await narrative.composeNarrative(pedido({ cds: cdsCom(db), period: janela(90) }));
    assert.strictEqual(um.cached, false);
    assert.strictEqual(dois.cached, true, 'a mesma janela a 90 s de distância não acertou o cache');
    assert.strictEqual(completions, 1);
    const nota = (JSON.parse(db.estado.traces[0].plan).notes || []).find((n) => n && n.code === 'narrative_window_anchored_now');
    assert.ok(nota, 'a nota da janela ancorada não foi gravada');
    assert.match(String(nota.requestedTo), /^\d{4}-\d{2}-\d{2}$/, `requestedTo fora do dia: ${nota.requestedTo}`);
  });

  // ── TC-IAS2-11 ────────────────────────────────────────────────────────────
  await it('TC-IAS2-11: as quatro fábricas 5xx com a marca; detail fora da mensagem, truncado e não enumerável; destinationSemContexto loga', async () => {
    const { aiCallFailed, platformUnavailable, pushIngestFailed, destinationTenantContextRequired, asError } = errors;
    const fabricas = [
      ['aiCallFailed', aiCallFailed('x', 'socket hang up')],
      ['platformUnavailable', platformUnavailable()],
      ['pushIngestFailed', pushIngestFailed()],
      ['destinationTenantContextRequired', destinationTenantContextRequired('MINHA_DEST')],
    ];
    for (const [nome, envelope] of fabricas) {
      assert.strictEqual(envelope.$sanitize, false, `${nome} sem a marca de mensagem pública`);
      const e = asError(envelope);
      assert.strictEqual(e.$sanitize, false, `asError perdeu a marca de ${nome}`);
      assert.strictEqual(e.detail, envelope.detail, `asError não propagou o detail de ${nome}`);
    }
    const falha = asError(aiCallFailed('x', 'socket hang up'));
    assert.ok(!falha.message.includes('socket hang up'), `o detalhe do provedor está na mensagem: ${falha.message}`);
    assert.ok(String(falha.detail).includes('socket hang up'), 'o detalhe não foi para detail');
    const dest = asError(destinationTenantContextRequired('MINHA_DEST'));
    for (const proibido of ['MINHA_DEST', 'ADR-0023', 'subaccount']) {
      assert.ok(!dest.message.includes(proibido), `a mensagem pública traz '${proibido}': ${dest.message}`);
    }
    assert.strictEqual(dest.detail, 'MINHA_DEST');
    assert.strictEqual(asError(aiCallFailed('x', 'a'.repeat(400))).detail.length, 300, 'detail não foi truncado em 300');
    // F27: o adaptador do CAP serializa toda propriedade enumerável do erro — o
    // detalhe tem de ser legível por quem trata e invisível na resposta.
    for (const [nome, obj] of [['envelope da IA', aiCallFailed('x', 'socket hang up')], ['Error da IA', falha],
      ['envelope da destination', destinationTenantContextRequired('MINHA_DEST')], ['Error da destination', dest]]) {
      assert.ok(!Object.keys(obj).includes('detail'), `detail enumerável no ${nome} — iria ao corpo da resposta`);
      const serial = JSON.stringify(obj);
      assert.ok(!serial.includes('socket hang up') && !serial.includes('MINHA_DEST'), `o ${nome} serializa o detalhe: ${serial}`);
    }
    const capturado = [];
    const envelope = destinations.destinationSemContexto('MINHA_DEST', { warn: (m) => capturado.push(String(m)) });
    assert.strictEqual(envelope.code, 'destination_tenant_context_required');
    assert.strictEqual(envelope.$sanitize, false);
    assert.strictEqual(capturado.length, 1, `warns capturados: ${capturado.length}`);
    assert.ok(capturado[0].includes('MINHA_DEST') && capturado[0].includes('ADR-0023'), `o log não traz o nome e o ADR: ${capturado[0]}`);
  });

  // ── TC-IAS2-12 ────────────────────────────────────────────────────────────
  await it('TC-IAS2-12: transporte, lookup e operação fora do registry — cada falha loga detalhe= com o texto, e a mensagem não o traz', async () => {
    const casos = [
      { nome: '(a) transporte', operation: 'narrative.summary', texto: 'socket hang up',
        falhar: (url) => { if (url.includes('/completion')) throw new Error('socket hang up'); } },
      { nome: '(b) lookup de deployment', operation: 'narrative.summary', texto: 'ECONNRESET no lookup',
        falhar: (url) => { if (url.includes('/lm/deployments')) throw new Error('ECONNRESET no lookup'); } },
      { nome: '(c) fora do registry', operation: 'operacao.fora.do.registry', texto: 'operação fora do registry',
        falhar: () => {} },
    ];
    for (const c of casos) {
      reset();
      orchestration._setHttp(async (_d, config) => {
        c.falhar(config.url);
        if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
        if (config.url.includes('/lm/deployments')) return DEPLOYMENTS;
        throw new Error(`URL inesperada ${config.url}`);
      });
      const avisos = [];
      let erro = null;
      try {
        await orchestration.orchestrate({
          tenant: TENANT, operation: c.operation, input: 'pergunta', system: 'papel',
          cds: cdsCom(fakeDb()), logger: { info: () => {}, warn: (m) => avisos.push(String(m)) },
        });
      } catch (e) { erro = e; }
      assert.ok(erro, `${c.nome}: a chamada não falhou`);
      assert.strictEqual(erro.code, 'ai_call_failed', `${c.nome}: code ${erro.code}`);
      assert.ok(!erro.message.includes(c.texto), `${c.nome}: o texto do caso está na mensagem pública`);
      assert.ok(String(erro.detail).includes(c.texto), `${c.nome}: detail sem o texto do caso`);
      const linha = avisos.find((m) => m.includes('detalhe='));
      assert.ok(linha && linha.includes(c.texto), `${c.nome}: nenhum warn com detalhe= e o texto — avisos: ${avisos.join(' | ')}`);
      for (const k of ['detail', 'usage', 'requestId']) {
        assert.ok(!Object.keys(erro).includes(k), `${c.nome}: ${k} enumerável no erro — iria ao corpo da resposta`);
      }
    }
  });

  // ── TC-IAS2-13 ────────────────────────────────────────────────────────────
  // O TC-IAN-11 prova o mesmo para o v1. O v2 é outro arquivo: um marcador
  // reescrito com chave simples seria consumido pelo render, e a base
  // regulatória nunca chegaria ao prompt — com a narrativa saindo fluente.
  await it('TC-IAS2-13: o marcador {{?groundingOutput}} do narrative-compose v2 sobrevive ao render', async () => {
    const tpl = registry.load('narrative-compose', 'v2');
    const renderizado = registry.render(tpl.user, { context: '{}', depth: 'SUMMARY', locale: 'pt' });
    assert.ok(renderizado.includes('{{?groundingOutput}}'),
      'o render consumiu o marcador que o Orchestration preenche — a base regulatória nunca chegaria ao prompt');
    assert.ok(!renderizado.includes('{context}') && !renderizado.includes('{depth}') && !renderizado.includes('{locale}'),
      'o render não substituiu os placeholders do produto no bloco do usuário');
  });

  // ── TC-IAS2-14 ────────────────────────────────────────────────────────────
  await it('TC-IAS2-14: o marcador do filtro é lido em detail E em message; sem marcador, FAILED', async () => {
    const { desfechoDaChamada } = orchestration;
    assert.strictEqual(desfechoDaChamada({ code: 'ai_call_failed', message: 'mensagem limpa',
      detail: 'HTTP 400: {"message":"400 - Filtering Module - Input Filter: blocked"}' }), 'FILTERED',
    'o marcador em detail não classificou como FILTERED');
    assert.strictEqual(desfechoDaChamada({ code: 'ai_call_failed', message: '400 - Filtering Module - Input Filter: blocked' }), 'FILTERED',
      'o marcador na mensagem (erro montado à mão) deixou de classificar');
    assert.strictEqual(desfechoDaChamada({ code: 'ai_call_failed', message: 'mensagem limpa', detail: 'socket hang up' }), 'FAILED');
  });

  // ── TC-IAS2-15 ────────────────────────────────────────────────────────────
  await it('TC-IAS2-15: o filtro de conteúdo na narrativa → FILTERED com ai_narrative_content_filtered, mensagem localizada, linha no cache', async () => {
    reset();
    const db = fakeDb();
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: () => {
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
      },
    });
    const r = await narrative.composeNarrative(pedido({ cds: cdsCom(db), locale: 'pt' }));
    assert.strictEqual(r.outcome, 'FILTERED', `outcome — veio ${r.outcome}`);
    assert.strictEqual(r.summary, null);
    assert.strictEqual(r.code, 'ai_narrative_content_filtered');
    assert.strictEqual(r.message, errors.msg('ai_narrative_content_filtered', {}, 'pt'));
    const linha = db.estado.traces[0];
    assert.strictEqual(linha.outcome, 'FILTERED');
    assert.strictEqual(linha.cacheKey, linha.contextHash, 'o FILTERED saiu do cache — o bloqueio de entrada é determinístico');
    assert.ok(!JSON.stringify(r).includes('ai_content_filtered'), 'a chave do filtro da explicação chegou à narrativa');
  });

  reset();
  orchestration._setHttp(null);

  if (passed + failures !== 14) {
    console.error(`ERRO DE VACUIDADE: esperados 14 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
