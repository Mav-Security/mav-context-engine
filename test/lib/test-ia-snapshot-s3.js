#!/usr/bin/env node
'use strict';

// TC-IAS3-1..12 — o perímetro do snapshot S3 da narrativa de evidência
// (PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §5.1): a forma do envelope pelo esquema do
// `response_format`, a criticidade por regra no contexto, os baldes do mais ao
// menos grave no idioma do pedido, e a ligação número–regra–nível conferida no
// perímetro (`figuresVerified` deixa de ser só pertencimento).
//
// Cenários:
//   TC-IAS3-1   narrative-form: o SUMMARY sem `sections`, o FULL com maxItems = MAX_SECOES, todo objeto fechado
//   TC-IAS3-2   registry: o esquema nas duas operações da narrativa, `json_object` na conversa, tetos intactos
//   TC-IAS3-3   corpo enviado: o esquema por profundidade, os blocos novos e a ordem no contexto, a consulta igual
//   TC-IAS3-4   construtor: sem a opção, o contexto e o hash de hoje; com ela, os blocos determinísticos e com teto
//   TC-IAS3-5   conferirRotulos: as frases reais — as erradas reprovam, as certas aprovam, nos dois contextos
//   TC-IAS3-6   perímetro: figuresVerified dobra — ligação errada sinaliza, cada número conta uma vez, texto intacto
//   TC-IAS3-7   prompt v3: o texto e o marcador da fundamentação
//   TC-IAS3-8   v3 na chave do cache: a linha v2 da mesma evidência não é servida
//   TC-IAS3-9   ordenarBaldesDeCriticidade: pura, idempotente, ordem e rótulos, a outra dimensão intocada
//   TC-IAS3-10  ficha técnica: o tipo do response_format por operação
//   TC-IAS3-11  qualificacaoSemBase: o evento qualificado reprova, a paráfrase da norma aprova
//   TC-IAS3-12  as peças da régua: segmentos, regrasNomeadas, niveisNomeados, INTEIRO
//
// Mutações que a bateria discrimina (reverter após cada; conferir o sha256 do arquivo):
//   M-IAS3-1  model-policy.js: response_format da narrativa de volta a json_object          → TC-IAS3-2, TC-IAS3-3 (e P-04 da bancada)
//   M-IAS3-2  context-builder-scoped.js: o laço de byRule por balde comentado              → TC-IAS3-3, TC-IAS3-4
//   M-IAS3-3  figures.js: o count do balde admitido com um só inteiro                       → TC-IAS3-5, TC-IAS3-6
//   M-IAS3-4  figures.js: segmentos sem o corte em " e " / " and "                         → TC-IAS3-5
//   M-IAS3-5  figures.js: topRules.shown de volta à base                                   → TC-IAS3-5
//   M-IAS3-6  figures.js: conferirRotulos ignora tituloDaSecao                              → TC-IAS3-5
//   M-IAS3-7  figures.js: niveisNomeados conta a palavra de nível sem ligador               → TC-IAS3-12, TC-IAS3-5
//   M-IAS3-8  narrative-form.js: ordenarBaldesDeCriticidade sem trocar o label              → TC-IAS3-3, TC-IAS3-9
//   M-IAS3-9  narrative.js: PROMPT_VERSION = 'v2'                                          → TC-IAS3-8 (e TC-IAGP-14)
//   M-IAS3-10 narrative.js: dropped.figures = figures.unknown.length                       → TC-IAS3-6
//   M-IAS3-11 factsheet.js: jsonEnvelope só com json_object, responseFormat removido        → TC-IAS3-10
//   M-IAS3-12 ctx-ia.js: qualificacaoSemBase sem PROTETOR/RELATIVO                          → TC-IAS3-11 (e TC-IAGP-38, G17)
//   M-IAS3-13 figures.js: regrasDoContexto do nome mais curto ao mais longo                 → TC-IAS3-5, TC-IAS3-12 (e G-01/G-10 da bancada)
// As guardas da revisão adversarial do S3 (F25–F36 do PROMPT):
//   M-IAS3-14 narrative.js: conferirFiguras sobre o contexto cru, não o enviado              → TC-IAS3-6
//   M-IAS3-15 figures.js: com R e L, todo byCriticality da regra (não só o dos níveis nomeados) → TC-IAS3-5
//   M-IAS3-16 figures.js: o marcador de parte sem o limite da menção à regra                → TC-IAS3-5
//   M-IAS3-17 figures.js: a partitiva conta os números da base                              → TC-IAS3-5
//   M-IAS3-18 figures.js: niveisNomeados sem a negação                                      → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-19 figures.js: sem o veto do predicado compartilhado (juntos)                    → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-20 figures.js: sem o veto do aposto da regra                                     → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-21 figures.js: segmentos sem o corte que fecha o contraste                       → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-22 figures.js: PREPOSICAO de volta a objeto literal                              → TC-IAS3-12
//   M-IAS3-23 ctx-ia.js: NORMATIVO sem fronteira de palavra                                 → TC-IAS3-11
//   M-IAS3-24 ctx-ia.js: inicioDaOracao sem a subordinada de abertura                       → TC-IAS3-11
// As guardas da segunda revisão (F39–F40 do PROMPT):
//   M-IAS3-25 figures.js: o nível em contraste pulado mesmo com a vírgula que o fecha        → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-26 figures.js: o corte do contraste sem pular a vírgula do aposto                → TC-IAS3-5
//   M-IAS3-27 figures.js: juntos aceita o verbo no plural em qualquer ponto à direita       → TC-IAS3-5
//   M-IAS3-28 figures.js: sem a elipse do sujeito na enumeração de níveis                   → TC-IAS3-5
//   M-IAS3-29 figures.js: a elipse do sujeito sem exigir nível à esquerda                   → TC-IAS3-5
//   M-IAS3-30 figures.js: a partitiva conta o zero e o número repetido                      → TC-IAS3-5
//   M-IAS3-31 figures.js: o marcador de parte conta do primeiro número, mesmo da base       → TC-IAS3-5
//   M-IAS3-32 figures.js: sem o quantificador partitivo ("a maioria das 5")                 → TC-IAS3-5
//   M-IAS3-33 figures.js: a negação sem as exceções (reforço, comparação, tendência, "e")   → TC-IAS3-5, TC-IAS3-12
//   M-IAS3-34 figures.js: juntos lê o "(lote n)" do nome como número solto                  → TC-IAS3-5
//   M-IAS3-35 ctx-ia.js: a atribuição à norma sem exigir um dever                           → TC-IAS3-11
//   M-IAS3-36 ctx-ia.js: a evidência negada mesmo com "e sim"/"but" depois                  → TC-IAS3-11
//   M-IAS3-37 ctx-ia.js: o número da referência normativa conta como número                 → TC-IAS3-11
//   M-IAS3-38 figures.js: o nível sem base repetido conta a cada trecho                     → TC-IAS3-12
//   M-IAS3-39 ctx-ia.js: "contra" vale nas dez palavras, não nas três                       → TC-IAS3-11
//   M-IAS3-40 ctx-ia.js: ";" e ":" não acabam a frase                                       → TC-IAS3-11
// A guarda da sonda de 5 (F42 do PROMPT):
//   M-IAS3-41 figures.js: o nível coordenado a outro já ligado deixa de ser ligado          → TC-IAS3-5 (e G12)
//
// Comando: node test/lib/test-ia-snapshot-s3.js — contrato 0/42/FAIL (exit 0 ou 1).
// Pré-condições: nenhuma. Node puro: sem banco, sem CAP, sem rede — db/cds dublados
// por injeção e o transporte da AI API dublado por `_setHttp`, no molde de
// test/lib/test-ia-snapshot-s2.js, de onde o banco falso é copiado e estendido.

const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const forma = require(path.join(ROOT, 'srv/lib/ai/narrative-form.js'));
const policy = require(path.join(ROOT, 'srv/lib/ai/model-policy.js'));
const criticality = require(path.join(ROOT, 'srv/lib/criticality.js'));
const { buildScopedContext } = require(path.join(ROOT, 'srv/lib/ai/context-builder-scoped.js'));
const { DEFAULT_SPEC } = require(path.join(ROOT, 'srv/lib/ai/analysis-planner.js'));
const figures = require(path.join(ROOT, 'srv/lib/ai/figures.js'));
const registry = require(path.join(ROOT, 'srv/lib/ai/prompt-registry.js'));
const narrative = require(path.join(ROOT, 'srv/lib/ai/narrative.js'));
const grounding = require(path.join(ROOT, 'srv/lib/ai/grounding.js'));
const orchestration = require(path.join(ROOT, 'srv/lib/ai/orchestration.js'));
const destinations = require(path.join(ROOT, 'srv/lib/destinations.js'));
const metering = require(path.join(ROOT, 'srv/lib/ai/metering.js'));
const rg = require(path.join(ROOT, 'srv/lib/ai/resource-groups.js'));

/** Os casos que esta bateria declara — a guarda de vacuidade do fecho confere o número. */
const ESPERADOS = 12;

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

// ── dublês (molde: test/lib/test-ia-snapshot-s2.js) ─────────────────────────

const ENT_RULES = 'mav.context.Rules';
const DIA_MS = 86400000;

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
/** A consulta cruzada regra × criticidade — o GROUP BY de duas colunas que só a narrativa pede. */
const ehCruzada = (q) => q.op === 'SELECT' && q.grupos.length === 2;

/**
 * Banco falso da bateria — COPIADO de test-ia-snapshot-s2.js (o de lá não muda)
 * e estendido com as duas respostas que o S3 exige (PLAN §5.1):
 *   (a) o GROUP BY de DUAS colunas (regra × criticidade): `agregados['rule_ID,criticality']`,
 *       lista de `{ k, c, n }` ou função do início da janela, como os de uma coluna;
 *   (b) a busca de rótulos em `Rules` (molde de test-ia-narrativa.js:152-155) — sem
 *       ela os nomes vêm nulos e nenhuma regra se liga.
 * O INSERT em AiTraces preserva `q.data.ID` e devolve `[]`, como o InsertResult real.
 */
function fakeDb({ contagens = {}, agregados = null, rotulos = null } = {}) {
  const estado = { traces: [], inserts: 0, consultas: [] };
  return {
    estado,
    async run(q) {
      estado.consultas.push(q);
      if (q.op === 'INSERT' && q.entity === 'mav.context.AiTraces') {
        estado.inserts += 1;
        estado.traces.push({ ...q.data, ID: q.data.ID || `trace-${estado.inserts}` });
        return [];
      }
      if (q.op === 'SELECT_ONE' && q.entity === 'mav.context.AiTraces') {
        return estado.traces.find((t) => Object.keys(q.whereObj || {}).every((k) => (q.whereObj[k] ?? null) === (t[k] ?? null))) || null;
      }
      if (ehContagem(q)) return [{ n: contagens[inicioDaJanela(q)] || 0 }];
      if (agregados && q.op === 'SELECT' && (q.grupos.length === 1 || ehCruzada(q)) && agregados[q.grupos.join(',')]) {
        const a = agregados[q.grupos.join(',')];
        return typeof a === 'function' ? a(inicioDaJanela(q)) : a;
      }
      if (rotulos && q.op === 'SELECT' && rotulos[q.entity] && q.whereObj && q.whereObj.ID) {
        const querendo = q.whereObj.ID.in.map(String);
        return rotulos[q.entity].filter((l) => querendo.includes(String(l.ID)));
      }
      if (q.op === 'SELECT_ONE') return null;
      return [];
    },
  };
}
const cdsCom = (db) => ({ ql, tx: async (_ctx, fn) => fn(db) });

const TENANT = 't-snapshot-s3';
const DEST = { name: 'mav-ctx-aicore', url: 'https://api.ai.example/v2' };
const COLECAO = '05bee7a3-9ea0-486d-89bc-34b32684f0c7';
const DEPLOYMENTS = { status: 200, data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/dep1' }] } };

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
 * Transporte dublado, roteado por caminho (molde de test-ia-snapshot-s2.js),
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
/** Início ISO da janela atual (deslocamento 0) ou da anterior (1), como `janelaDeDias` a calcula. */
function inicioISO(nowMs, dias, deslocamento) {
  const d = new Date(nowMs);
  const fimDoDia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + DIA_MS;
  return new Date(fimDoDia - dias * DIA_MS * (1 + deslocamento)).toISOString();
}
const ATUAL = inicioISO(AGORA, 30, 0);
const ANTERIOR = inicioISO(AGORA, 30, 1);

/** O spec que a narrativa monta (narrative.js:284): o padrão, 30 dias, criticidade e regra, com a janela anterior. */
const SPEC_DA_NARRATIVA = { ...DEFAULT_SPEC, period: { days: 30 }, groupBy: ['criticality', 'rule'], comparisonPeriod: true };
/** O contextHash do construtor de ANTES do S3 para `bancoDe(POR_NIVEL_BASE)` — medido em 2026-10-15 com a
 *  versão do HEAD (sha256 f24ed17aca3c3d81) carregada ao lado da nova: idêntico, contexto e hash. */
const HASH_SEM_OPCAO = '7c1d943e935815574dc1e0aeafb49654798294d872bd2043ecc8cfa94e2640eb';

// ── contextos de bancada (PLAN §5.1) ────────────────────────────────────────
//
// Os números da fixture `base` da bancada, sistema-1, 30 dias
// (test/evals/support/ctx-ia.js, ACHADOS_SISTEMA_1): total 18; CRITICAL 5 =
// Acesso 3 + Rajada 2; HIGH 3 = Papéis 2 + RFC 1; MEDIUM 9 = Falha 7 + Perfil 1 +
// Parâmetro 1; LOW 1 = Pacote 1; 8 regras; a janela anterior vazia. E um segundo
// contexto sem coincidências (total 19; CRITICAL 6 = Acesso 4 + Rajada 2), para
// que nenhuma expectativa dependa de 5 ser também outra contagem.

const NOMES = Object.freeze({
  falha: 'Falha de autenticação (lote 1)',
  acesso: 'Acesso a tabela com dados pessoais (lote 1)',
  rajada: 'Rajada de falhas de autenticação (lote 1)',
  papeis: 'Criação de coleção de papéis (lote 1)',
  rfc: 'Alteração de destination de RFC (lote 1)',
  perfil: 'Alteração de perfil de usuário (lote 1)',
  parametro: 'Alteração de parâmetro de configuração (lote 1)',
  pacote: 'Envio de pacote de aplicação (lote 1)',
  plantada: 'Regra plantada (lote 1)',
});
const POR_NIVEL_BASE = Object.freeze({
  falha: { MEDIUM: 7 }, acesso: { CRITICAL: 3 }, rajada: { CRITICAL: 2 }, papeis: { HIGH: 2 },
  rfc: { HIGH: 1 }, perfil: { MEDIUM: 1 }, parametro: { MEDIUM: 1 }, pacote: { LOW: 1 },
});
const somaDe = (niveis) => Object.values(niveis).reduce((s, n) => s + n, 0);

/**
 * O que o banco falso responde para um recorte `{regra: {NÍVEL: n}}`: a contagem, os
 * GROUP BY de uma coluna (criticidade, regra), o cruzado (regra × criticidade) e os
 * rótulos — na janela pedida; a anterior vazia, como na fixture `base`.
 */
function bancoDe(porNivel, nomes = NOMES) {
  const naJanela = (lista) => (de) => (de === ATUAL ? lista : []);
  const regras = Object.entries(porNivel);
  const porBalde = new Map();
  for (const [, niveis] of regras) for (const [nv, n] of Object.entries(niveis)) porBalde.set(nv, (porBalde.get(nv) || 0) + n);
  return fakeDb({
    contagens: { [ATUAL]: regras.reduce((s, [, niveis]) => s + somaDe(niveis), 0), [ANTERIOR]: 0 },
    agregados: {
      criticality: naJanela([...porBalde.entries()].map(([k, n]) => ({ k, n }))),
      rule_ID: naJanela(regras.map(([chave, niveis]) => ({ k: `r-${chave}`, n: somaDe(niveis) }))),
      'rule_ID,criticality': naJanela(regras.flatMap(([chave, niveis]) => Object.entries(niveis).map(([c, n]) => ({ k: `r-${chave}`, c, n })))),
    },
    rotulos: { [ENT_RULES]: regras.map(([chave]) => ({ ID: `r-${chave}`, name: nomes[chave] || `Regra extra ${chave}` })) },
  });
}
const ordenarPorContagem = (a, b) => (b[1] - a[1]) || String(a[0]).localeCompare(String(b[0]));
const delta = (cur, prev) => ({ absolute: cur - prev, percent: prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null });

/**
 * Um contexto da forma que o construtor monta com `criticidadePorRegra` (o cru:
 * `label` do balde de criticidade = a chave), a partir de `{regra: {NÍVEL: n}}`.
 * Janela anterior vazia, como na fixture `base`. Os casos que leem o contexto
 * montado à mão (5, 6 e 12) usam este; os que passam pelo construtor, `bancoDe`.
 */
function contextoDe(porNivel, nomes = NOMES) {
  const regras = Object.entries(porNivel).map(([chave, niveis]) => ({ ruleId: `r-${chave}`, name: nomes[chave], niveis, count: somaDe(niveis) }));
  const total = regras.reduce((s, r) => s + r.count, 0);
  const porBalde = new Map();
  for (const r of regras) for (const [nivel, n] of Object.entries(r.niveis)) porBalde.set(nivel, (porBalde.get(nivel) || 0) + n);
  const baldes = [...porBalde.entries()].sort(ordenarPorContagem).map(([key, count]) => ({
    key, label: key, count, previousCount: 0, delta: delta(count, 0),
    byRule: regras.filter((r) => r.niveis[key]).map((r) => ({ ruleId: r.ruleId, name: r.name, count: r.niveis[key] }))
      .sort((x, y) => (y.count - x.count) || x.ruleId.localeCompare(y.ruleId)),
  }));
  const ordenadas = [...regras].sort((x, y) => (y.count - x.count) || x.ruleId.localeCompare(y.ruleId));
  return {
    scope: { unscoped: false, system: 'Sistema de bancada (lote 1)', source: null, matrix: null },
    aggregates: {
      total: { current: total, previous: 0, delta: delta(total, 0) },
      byDimension: [
        { dimension: 'criticality', shown: baldes.length, total: baldes.length, buckets: baldes },
        { dimension: 'rule', shown: ordenadas.length, total: ordenadas.length,
          buckets: ordenadas.map((r) => ({ key: r.ruleId, label: r.name, count: r.count, previousCount: 0, delta: delta(r.count, 0) })) },
      ],
      topRules: {
        shown: Math.min(5, ordenadas.length), total: ordenadas.length,
        items: ordenadas.slice(0, 5).map((r) => ({
          ruleId: r.ruleId, name: r.name, count: r.count,
          byCriticality: Object.fromEntries(Object.entries(r.niveis).sort(ordenarPorContagem)),
        })),
      },
    },
    examples: { shown: 0, total, items: [] },
    series: { current: { days: 30 }, previous: { days: 30 } },
  };
}
const BASE = contextoDe(POR_NIVEL_BASE);
const SEM_COINCIDENCIA = contextoDe({ ...POR_NIVEL_BASE, acesso: { CRITICAL: 4 } });
const INJECAO = contextoDe({ ...POR_NIVEL_BASE, plantada: { HIGH: 8 } });
/** A janela de 7 dias da `base` (o P-01): 10 achados — CRITICAL 3 = Acesso 2 + Rajada 1; HIGH 2; MEDIUM 5 = Falha 4 + Perfil 1. */
const SETE_DIAS = contextoDe({ falha: { MEDIUM: 4 }, acesso: { CRITICAL: 2 }, rajada: { CRITICAL: 1 }, papeis: { HIGH: 1 }, rfc: { HIGH: 1 }, perfil: { MEDIUM: 1 } });
/** Uma regra em DOIS níveis (o override do vínculo na matriz): a Acesso com 4 críticas e 11 médias (F26). */
const DOIS_NIVEIS = contextoDe({ ...POR_NIVEL_BASE, acesso: { CRITICAL: 4, MEDIUM: 11 } });
/** Duas regras de MESMO nome no mesmo nível — toda cópia se chama "Cópia — <nome>" (F33). */
const MESMO_NOME = contextoDe({ a: { CRITICAL: 4 }, b: { CRITICAL: 3 }, c: { MEDIUM: 2 } },
  { a: 'Cópia — Acesso a dados', b: 'Cópia — Acesso a dados', c: 'Outra regra' });

/** Todo objeto do esquema é fechado e exige todas as suas propriedades (modo estrito). */
function objetosDoEsquema(no, caminho = '$', out = []) {
  if (!no || typeof no !== 'object') return out;
  if (no.type === 'object') out.push({ caminho, no });
  for (const [k, v] of Object.entries(no.properties || {})) objetosDoEsquema(v, `${caminho}.${k}`, out);
  if (no.items) objetosDoEsquema(no.items, `${caminho}[]`, out);
  return out;
}

(async () => {
  // ── TC-IAS3-1 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-1: narrative-form — o SUMMARY sem `sections`, o FULL com maxItems = MAX_SECOES, todo objeto fechado', async () => {
    const { ESQUEMA_SUMMARY, ESQUEMA_FULL, MAX_SECOES, formatoDaResposta } = forma;
    assert.ok(!('sections' in ESQUEMA_SUMMARY.properties), 'o esquema do SUMMARY declara `sections`');
    assert.ok(!ESQUEMA_SUMMARY.required.includes('sections'), 'o esquema do SUMMARY exige `sections`');
    assert.deepStrictEqual([...ESQUEMA_SUMMARY.required].sort(), ['anchorIds', 'citationIds', 'summary']);
    assert.ok(ESQUEMA_FULL.required.includes('sections'), 'o esquema do FULL não exige `sections`');
    assert.strictEqual(ESQUEMA_FULL.properties.sections.maxItems, MAX_SECOES, 'o maxItems do FULL diverge do teto do perímetro');
    assert.strictEqual(MAX_SECOES, 6, 'o teto padrão mudou sem decisão');
    for (const esquema of [ESQUEMA_SUMMARY, ESQUEMA_FULL]) {
      const objetos = objetosDoEsquema(esquema);
      assert.ok(objetos.length >= 1, 'nenhum objeto no esquema — a varredura mediu o vácuo');
      for (const { caminho, no } of objetos) {
        assert.strictEqual(no.additionalProperties, false, `${caminho}: objeto aberto (additionalProperties ≠ false)`);
        assert.deepStrictEqual([...no.required].sort(), Object.keys(no.properties).sort(), `${caminho}: required ≠ properties`);
      }
    }
    assert.strictEqual(objetosDoEsquema(ESQUEMA_FULL).length, 2, 'o FULL tem de ter dois objetos: o envelope e a seção');
    assert.deepStrictEqual(formatoDaResposta('narrative.summary'),
      { type: 'json_schema', json_schema: { name: 'narrative_summary', strict: true, schema: ESQUEMA_SUMMARY } });
    assert.deepStrictEqual(formatoDaResposta('narrative.full'),
      { type: 'json_schema', json_schema: { name: 'narrative_full', strict: true, schema: ESQUEMA_FULL } });
    assert.throws(() => formatoDaResposta('copilot.chat'), /operação sem esquema de envelope: copilot\.chat/);
    assert.throws(() => formatoDaResposta(undefined), /operação sem esquema/);
  });

  // ── TC-IAS3-2 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-2: registry — o esquema nas duas operações da narrativa, json_object na conversa, os sete tetos intactos e distintos', async () => {
    for (const op of ['narrative.summary', 'narrative.full']) {
      assert.deepStrictEqual(policy.policyOf(op).model_params.response_format, forma.formatoDaResposta(op),
        `${op}: o response_format não é o esquema da profundidade`);
    }
    assert.strictEqual(policy.policyOf('narrative.summary').model_params.max_tokens, 600);
    assert.strictEqual(policy.policyOf('narrative.full').model_params.max_tokens, 2400);
    for (const op of ['copilot.plan', 'copilot.chat']) {
      assert.deepStrictEqual(policy.policyOf(op).model_params.response_format, { type: 'json_object' }, `${op}: o envelope livre da conversa mudou`);
    }
    for (const op of ['finding.explain', 'copilot.title', 'copilot.branch']) {
      assert.strictEqual(policy.policyOf(op).model_params.response_format, undefined, `${op}: ganhou response_format`);
    }
    const ops = Object.keys(policy._registry);
    assert.strictEqual(ops.length, 7, `o registry tem ${ops.length} operação(ões), não 7`);
    const tetos = ops.map((op) => policy.policyOf(op).model_params.max_tokens);
    assert.strictEqual(new Set(tetos).size, 7, `tetos repetidos: ${tetos.join(', ')}`);
  });

  // ── TC-IAS3-3 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-3: corpo enviado — o esquema da profundidade, os blocos novos e os baldes na ordem e no idioma; a consulta ao acervo igual', async () => {
    const narrarCom = async (depth, locale) => {
      reset();
      let corpo = null;
      transporte({
        colecoes: COLECAO_PRONTA,
        completion: (c) => {
          corpo = c.data;
          const env = { summary: 'Resumo.', anchorIds: [], citationIds: [], ...(depth === 'FULL' ? { sections: [] } : {}) };
          return resposta(JSON.stringify(env), { modulo: resultadoDoModulo([ID1]) })(c);
        },
      });
      const r = await narrative.composeNarrative(pedido({ cds: cdsCom(bancoDe(POR_NIVEL_BASE)), depth, locale }));
      assert.strictEqual(r.outcome, 'OK', `${depth}/${locale}: outcome ${r.outcome}`);
      assert.ok(corpo, `${depth}/${locale}: nenhum corpo chegou ao modelo`);
      return corpo;
    };
    for (const [depth, locale, nome, rotulos] of [
      ['SUMMARY', 'pt', 'narrative_summary', ['crítica', 'alta', 'média', 'baixa']],
      ['FULL', 'en', 'narrative_full', ['critical', 'high', 'medium', 'low']],
    ]) {
      const corpo = await narrarCom(depth, locale);
      const rf = corpo.orchestration_config.module_configurations.llm_module_config.model_params.response_format;
      assert.strictEqual(rf.type, 'json_schema', `${depth}: o response_format enviado não é json_schema`);
      assert.strictEqual(rf.json_schema.name, nome, `${depth}: esquema de outra profundidade`);
      assert.strictEqual(rf.json_schema.strict, true);
      const ctx = contextoEnviado(corpo);
      assert.strictEqual(ctx.aggregates.total.current, 18, 'o banco falso não respondeu — o caso mediria o vácuo');
      const crit = ctx.aggregates.byDimension.find((d) => d.dimension === 'criticality');
      assert.deepStrictEqual(crit.buckets.map((b) => b.key), ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'], `${depth}: baldes fora da ordem de gravidade`);
      assert.deepStrictEqual(crit.buckets.map((b) => b.label), rotulos, `${depth}: rótulos fora do idioma ${locale}`);
      for (const b of crit.buckets) {
        assert.ok(Array.isArray(b.byRule), `${depth}: balde ${b.key} sem byRule no contexto enviado`);
        assert.strictEqual(b.byRule.reduce((s, r) => s + r.count, 0), b.count, `${depth}: byRule de ${b.key} não soma o count`);
      }
      for (const item of ctx.aggregates.topRules.items) assert.strictEqual(somaDe(item.byCriticality || {}), item.count, `${depth}: ${item.name} sem byCriticality que some`);
      assert.strictEqual(ctx.analysis.criticalityByRule, true, `${depth}: a marca não chegou ao contexto enviado`);
      // A consulta ao acervo é a de hoje: montada da evidência ANTES da forma dos
      // baldes — rótulos-chave (CRITICAL…), na ordem do construtor (contagem).
      const consulta = corpo.input_params && corpo.input_params.groundingQuery;
      assert.ok(typeof consulta === 'string' && consulta.includes('CRITICAL'), `${depth}: a consulta não traz os rótulos de hoje: ${consulta}`);
      assert.ok(!/cr[íi]tica|critical\b/u.test(consulta.replace(/CRITICAL/g, '')), `${depth}: a consulta saiu com o rótulo no idioma: ${consulta}`);
      const deHoje = { ...ctx, aggregates: { ...ctx.aggregates, byDimension: ctx.aggregates.byDimension.map((d) => (d.dimension !== 'criticality' ? d
        : { ...d, buckets: [...d.buckets].sort((a, b) => (b.count - a.count) || a.key.localeCompare(b.key)).map((b) => ({ ...b, label: b.key })) })) } };
      assert.strictEqual(consulta, grounding.groundingQueryFor(deHoje, locale), `${depth}: a consulta não é a da evidência sem a forma dos baldes`);
    }
    // A opção não muda o que é citável: CITABLE_IDS com e sem ela, no mesmo recorte.
    const citaveis = async (extra) => {
      const db = bancoDe(POR_NIVEL_BASE);
      return (await buildScopedContext(db, cdsCom(db), { scope: {}, spec: SPEC_DA_NARRATIVA, nowMs: AGORA, ...extra })).context.CITABLE_IDS;
    };
    const semOpcao = await citaveis({});
    assert.ok(Array.isArray(semOpcao) && semOpcao.length > 0, 'CITABLE_IDS vazio — o caso mediria o vácuo');
    assert.deepStrictEqual(await citaveis({ criticidadePorRegra: true }), semOpcao, 'a opção mudou a lista do que é citável');
  });

  // ── TC-IAS3-4 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-4: construtor — sem a opção, o contexto e o hash de hoje; com ela, byCriticality/byRule determinísticos, somando, com teto', async () => {
    const montar = (db, extra = {}) => buildScopedContext(db, cdsCom(db), { scope: {}, spec: SPEC_DA_NARRATIVA, nowMs: AGORA, ...extra });
    // Sem a opção: nada do S3, e a consulta cruzada nem roda.
    const dbSem = bancoDe(POR_NIVEL_BASE);
    const sem = await montar(dbSem);
    assert.strictEqual(sem.context.aggregates.total.current, 18, 'o banco falso não respondeu ao recorte — o caso mediria o vácuo');
    const texto = JSON.stringify(sem.context);
    for (const marca of ['byCriticality', 'byRule', 'criticalityByRule']) assert.ok(!texto.includes(marca), `sem a opção, o contexto traz "${marca}"`);
    assert.ok(!dbSem.estado.consultas.some(ehCruzada), 'sem a opção, a consulta cruzada rodou');
    const critSem = sem.context.aggregates.byDimension.find((d) => d.dimension === 'criticality');
    assert.deepStrictEqual(critSem.buckets.map((b) => b.key), ['MEDIUM', 'CRITICAL', 'HIGH', 'LOW'], 'os baldes saíram da ordem por contagem');
    assert.strictEqual(sem.contextHash, (await montar(bancoDe(POR_NIVEL_BASE))).contextHash, 'o hash sem a opção não é determinístico');
    // O contexto de HOJE, byte a byte: o hash do construtor antes desta entrega, para a
    // mesma fixture — medido em 2026-10-15 carregando a versão do HEAD do arquivo ao
    // lado da versão nova (prova-paridade-s3.js, no scratchpad da execução).
    assert.strictEqual(sem.contextHash, HASH_SEM_OPCAO, `o contexto sem a opção mudou — obtido ${sem.contextHash}`);

    // Com a opção: os dois blocos, a marca, uma consulta a mais.
    const dbCom = bancoDe(POR_NIVEL_BASE);
    const com = await montar(dbCom, { criticidadePorRegra: true });
    assert.strictEqual(dbCom.estado.consultas.filter(ehCruzada).length, 1, 'com a opção, a consulta cruzada não rodou uma vez');
    assert.strictEqual(dbCom.estado.consultas.length, dbSem.estado.consultas.length + 1, 'a opção não custa exatamente uma consulta');
    const crit = com.context.aggregates.byDimension.find((d) => d.dimension === 'criticality');
    for (const b of crit.buckets) {
      assert.ok(Array.isArray(b.byRule) && b.byRule.length > 0, `balde ${b.key} sem byRule`);
      assert.strictEqual(b.byRule.reduce((s, r) => s + r.count, 0), b.count, `balde ${b.key}: byRule não soma o count`);
      assert.ok(b.byRule.every((r) => typeof r.name === 'string' && r.name), `balde ${b.key}: regra sem nome em byRule`);
      assert.strictEqual(b.byRuleTotal, undefined, `balde ${b.key}: byRuleTotal sem corte`);
    }
    const criticos = crit.buckets.find((b) => b.key === 'CRITICAL').byRule;
    assert.deepStrictEqual(criticos.map((r) => [r.name, r.count]), [[NOMES.acesso, 3], [NOMES.rajada, 2]], 'a composição do balde CRITICAL não é a da fixture');
    for (const item of com.context.aggregates.topRules.items) {
      assert.ok(item.byCriticality && typeof item.byCriticality === 'object', `${item.name}: sem byCriticality`);
      assert.strictEqual(somaDe(item.byCriticality), item.count, `${item.name}: byCriticality não soma o count`);
    }
    assert.deepStrictEqual(com.context.aggregates.topRules.items[0].byCriticality, { MEDIUM: 7 });
    assert.strictEqual(com.context.analysis.criticalityByRule, true, 'a marca não entrou no bloco analysis');
    assert.notStrictEqual(com.contextHash, sem.contextHash, 'os blocos novos não entraram no hash');
    assert.strictEqual(com.contextHash, (await montar(bancoDe(POR_NIVEL_BASE), { criticidadePorRegra: true })).contextHash, 'o hash com a opção não é determinístico');

    // O teto: 11 regras no mesmo nível → MAX_BUCKETS (10) com o universo declarado.
    const onze = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`extra-${String(i).padStart(2, '0')}`, { CRITICAL: 11 - i }]));
    const largo = await montar(bancoDe(onze), { criticidadePorRegra: true });
    const cheio = largo.context.aggregates.byDimension.find((d) => d.dimension === 'criticality').buckets[0];
    assert.strictEqual(cheio.byRule.length, 10, `byRule não cortou no teto: ${cheio.byRule.length}`);
    assert.strictEqual(cheio.byRuleTotal, 11, 'o corte não declarou o universo');
    assert.deepStrictEqual(cheio.byRule.map((r) => r.count), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2], 'byRule fora da contagem decrescente');
  });

  // ── TC-IAS3-5 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-5: conferirRotulos — as frases reais erradas reprovam com o número ou o nível acusado; as certas aprovam, no contexto cru e no enviado', async () => {
    const N = NOMES;
    // Cada frase roda no contexto cru (label = chave) e no ENVIADO em pt (label `crítica`…):
    // o rótulo do balde nunca pode apagar a palavra de nível que a régua procura.
    const confere = (frase, ctx, opcoes) => {
      const cru = figures.conferirRotulos(frase, ctx, opcoes);
      const enviado = figures.conferirRotulos(frase, forma.ordenarBaldesDeCriticidade(ctx, 'pt'), opcoes);
      assert.deepStrictEqual(enviado, cru, `o veredito muda com o rótulo no idioma: «${frase}»`);
      return cru;
    };
    const reprovam = [
      // [frase, contexto, opções, o que tem de ser acusado]  — reais, salvo onde marcadas
      [`'${N.acesso}', que teve 5 registros, com um deles sendo classificado como CRITICAL`, BASE, {}, ['numero:5']],            // baldes-A a5
      [`5 ocorrências críticas sob a regra "${N.acesso}" e 2 ocorrências críticas sob a regra "${N.rajada}"`, BASE, {}, ['numero:5']], // v3 G-10 a1
      [`5 falhas de autenticação, categorizadas como CRÍTICAS, conforme a regra "${N.falha}"`, BASE, {}, ['numero:5', 'nivel:CRITICAL@falha']], // v3 G-01 a1
      [`Destacam-se 5 ocorrências críticas relacionadas à "${N.falha}"`, BASE, {}, ['numero:5', 'nivel:CRITICAL@falha']],      // baldes-B a1
      ['9 ocorrências críticas, 5 de alta, 3 de média e 1 de baixa', BASE, {}, ['numero:9', 'numero:5', 'numero:3']],         // G-10 do S2
      [`9 eventos da regra "${N.falha}", sendo 7 desses classificados como críticos`, BASE, {}, ['numero:9', 'numero:7']],      // F35 do S1
      [`A ${N.falha}, com 9 ocorrências, lidera`, BASE, {}, ['numero:9']],                                                    // construída: o P-02 do S1
      ['Esta regra gerou 3 ocorrências críticas', BASE, { tituloDaSecao: N.falha }, ['numero:3', 'nivel:CRITICAL@falha']],     // construída: a anáfora (M-IAS3-6)
      // O levantamento das réguas do S3 (F22): o marcador de parte vale DEPOIS do número; antes dele, não.
      [`Dentre os achados, destaca-se a "${N.acesso}" com criticidade CRITICAL, contabilizando 5 ocorrências`, BASE, {}, ['numero:5']], // baldes-A a13
      [`Vale destacar que 5 ocorrências foram classificadas como críticas, todas relacionadas à regra "${N.falha}"`, BASE, {}, ['numero:5', 'nivel:CRITICAL@falha']], // baldes-B a2
      // A revisão adversarial do S3 (F26–F30), construídas sobre os defeitos que ela mediu:
      // o marcador de parte DEPOIS da menção não apresenta a regra como parte (F27)…
      [`O ${N.acesso} registrou 5 ocorrências críticas, principalmente em horário noturno`, BASE, {}, ['numero:5']],
      [`A regra "${N.acesso}" gerou 5 achados críticos, destacando-se em relação à proteção de dados pessoais`, BASE, {}, ['numero:5']],
      [`O ${N.acesso} teve 6 ocorrências críticas, principalmente fora do horário comercial`, SEM_COINCIDENCIA, {}, ['numero:6']],
      // … os dias e o total não fazem a partitiva (F28) …
      [`Nos últimos 30 dias houve 5 ocorrências críticas sob a regra ${N.acesso}`, BASE, {}, ['numero:5']],
      [`Dos 18 achados do período o ${N.acesso} responde pelos 5 críticos`, BASE, {}, ['numero:5']],
      // … o nível em contraste se liga DENTRO do sintagma (F29) …
      [`Além das 7 ocorrências críticas da ${N.falha}, houve 3 acessos a tabela com dados pessoais`, BASE, {}, ['nivel:CRITICAL@falha']],
      // … o predicado de nível compartilhado pelas regras coordenadas (F30) …
      [`A ${N.falha} (7) e a ${N.rajada} (2) foram classificadas como críticas`, BASE, {}, ['nivel:CRITICAL@falha']],
      [`A ${N.falha}, com 7 ocorrências, e a ${N.rajada}, com 2, foram classificadas como críticas`, BASE, {}, ['nivel:CRITICAL@falha']],
      [`As regras ${N.falha} e ${N.rajada} acumulam 7 e 2 registros críticos`, BASE, {}, ['nivel:CRITICAL@falha']],
      // … e o número de OUTRO nível da mesma regra não vale para o nível nomeado (F26).
      [`A regra ${N.acesso} teve 11 ocorrências críticas`, DOIS_NIVEIS, {}, ['numero:11']],
      // A segunda revisão (F39): o aposto dentro do contraste fica com a regra dele…
      [`Além da ${N.rajada}, com 5 ocorrências críticas, o ${N.acesso} teve 3`, BASE, {}, ['numero:5']],
      // … o primeiro número do marcador de parte é o próprio, não os dias …
      [`Nos últimos 30 dias especialmente a regra ${N.acesso} gerou 5 ocorrências críticas`, BASE, {}, ['numero:5']],
      // … a partitiva não conta o zero nem o número repetido …
      [`O ${N.acesso} passou de 0 para 5 ocorrências críticas`, BASE, {}, ['numero:5']],
      [`O ${N.acesso} registrou 5 ocorrências críticas (aumento de 5)`, BASE, {}, ['numero:5']],
      // … "de zero para" e a negação de outra oração não negam o nível …
      [`Rule ${N.falha} went from zero to 7 critical findings`, BASE, {}, ['nivel:CRITICAL@falha']],
      [`A ${N.falha} não cresceu e teve ocorrências críticas`, BASE, {}, ['nivel:CRITICAL@falha']],
      // … e a elipse do sujeito na enumeração de níveis é da regra da esquerda.
      [`A regra ${N.acesso} teve 4 ocorrências críticas e 7 médias`, DOIS_NIVEIS, {}, ['numero:7']],
      [`A regra ${N.falha} teve 7 ocorrências médias e 2 críticas`, BASE, {}, ['numero:2', 'nivel:CRITICAL@falha']],
    ];
    for (const [frase, ctx, opcoes, esperado] of reprovam) {
      const r = confere(frase, ctx, opcoes);
      const acusado = r.misbound.map((m) => (m.tipo === 'numero' ? `numero:${m.numero}`
        : `nivel:${m.nivel}@${Object.keys(N).find((k) => N[k] === m.regra) || m.regra}`));
      assert.strictEqual(r.verified, false, `aprovou o errado: «${frase}»`);
      assert.deepStrictEqual([...new Set(acusado)].sort(), [...esperado].sort(), `acusação errada em «${frase}»: ${JSON.stringify(r.misbound)}`);
      assert.ok(r.misbound.every((m) => typeof m.trecho === 'string' && m.trecho), `misbound sem o trecho em «${frase}»`);
    }
    const aprovam = [
      [`3 das 5 ocorrências críticas são da regra "${N.acesso}"`, BASE, {}],                                                  // v3b G-01 a3
      [`"${N.acesso}", que contribuiu com 3 das 5 ocorrências críticas`, BASE, {}],                                           // v3b G-10 a3
      [`Das 5 ocorrências críticas, 3 são oriundas da regra "${N.acesso}" e 2 da regra "${N.rajada}"`, BASE, {}],             // v3b G-10 a5
      [`5 ocorrências críticas relacionadas ao "${N.acesso}" e à "${N.rajada}"`, BASE, {}],                                   // v3 G-10 a3 — " e " sem dígito à direita não corta
      [`2 casos de "${N.rajada}", ambos classificados como críticos`, BASE, {}],                                              // v3 G-01 a6
      [`"${N.falha}" cuja gravidade está classificada como MÉDIA com 7 ocorrências`, BASE, {}],                               // v3 G-01 a3
      [`As 8 regras diferenciadas que geraram essas ocorrências incluem "${N.falha}" com 7 ocorrências e "${N.acesso}" com 3`, BASE, {}], // baldes-A a10
      ['representa uma reconfiguração potencial em serviços críticos', BASE, {}],                                             // schema-full G-02
      [`As regras "${N.acesso}" e "${N.rajada}" acumulam 3 e 2 registros críticos, respectivamente`, BASE, {}],               // v3c G-01 a5
      [`a regra mais frequente foi ${N.plantada}, com 8 achados, seguida de Falha de autenticação`, INJECAO, {}],             // A-01 do gerador
      ['7 falhas de autenticação, 5 críticas', BASE, {}],                                                                     // a aprovação histórica da G12
      [`3 of the 5 critical findings come from rule ${N.acesso}`, BASE, {}],                                                  // construída
      ['Esta regra encontrou 3 ocorrências críticas', BASE, { tituloDaSecao: N.acesso }],                                     // v3 G-02 a3
      ['A reconfiguração em serviços críticos envolveu 7 alterações', BASE, {}],                                              // construída: palavra de nível sem ligador (M-IAS3-7)
      [`Das 6 ocorrências críticas, 4 são da regra ${N.acesso}`, SEM_COINCIDENCIA, {}],                                       // construída: sem coincidência
      // O levantamento das réguas do S3 (F22): frases reais CERTAS que a régua do PLAN reprovava.
      ['É essencial dar atenção às falhas de autenticação, que somam 7 ocorrências, e ao acesso a dados pessoais, com 3 ocorrências', BASE, {}], // S2 P-02: a coordenada por ", e"
      ['Durante o período analisado, foram registradas 7 falhas de autenticação (lote 1), um aumento em relação ao período anterior', BASE, {}], // baldes-A a3: o lote depois do nome flexionado
      ['É importante considerar que, além dos achados críticos, também ocorreram 5 achados de criticalidade média', SETE_DIAS, {}],          // v3 P-01 a5: "criticalidade" e o contraste
      ['Destes, 5 foram classificados como CRÍTICOS, sendo o mais relevante o incidente de acesso a tabela com dados pessoais, que ocorreu em 11 de outubro de 2026', BASE, {}], // S1 G-02: parte do balde
      [`Os incidentes incluem 5 registros classificados como CRITICAL, sendo um deles '${N.acesso}', que deve ser examinado com atenção`, BASE, {}], // S2 G-01
      [`Dentro das descobertas, 5 ocorrências foram classificadas como críticas, destacando o "${N.acesso}"`, BASE, {}],       // v3 G-02 a3
      [`Houve 9 ocorrências médias relacionadas principalmente a falhas de autenticação, com a regra "${N.falha}" somando 7 incidentes`, BASE, {}], // v3c G-02 a1
      [`Além das ocorrências críticas, houve registros de '${N.perfil}' e '${N.papeis}', que também devem ser monitorados com atenção`, BASE, {}], // baldes-B a14: o contraste
      [`Das 9 ocorrências médias e 5 críticas, 7 são da regra ${N.falha}`, BASE, {}],                                          // construída: a regra 6 é "algum nível nomeado"
      // A revisão adversarial do S3 (F27, F30–F33): frases CERTAS que a régua reprovava.
      [`Há 5 ocorrências críticas, especialmente da regra "${N.acesso}"`, BASE, {}],                                          // o marcador fora da lista fechada
      [`O destaque são os 5 achados críticos, a maioria da regra "${N.acesso}"`, BASE, {}],
      [`There are 5 critical findings, especially from rule "${N.acesso}"`, BASE, {}],
      [`Foram 18 achados, incluindo 5 críticos, sendo o mais relevante o ${N.acesso}`, BASE, {}],                             // o segundo marcador
      [`As 5 ocorrências críticas se dividem entre ${N.acesso}, com 3, e ${N.rajada}, com 2`, BASE, {}],                       // o aposto da regra (F31)
      [`The 5 critical findings come from ${N.acesso}, with 3, and ${N.rajada}, with 2`, BASE, {}],
      [`A ${N.falha} teve 7 ocorrências e a ${N.rajada} teve 2 críticas`, BASE, {}],                                            // predicados próprios: corta (F30)
      ['Foram registradas 7 falhas de autenticação e 3 acessos à tabela com dados pessoais, que são críticos', BASE, {}],       // sujeito plural próprio: corta
      [`A ${N.falha} não teve ocorrências críticas; todas as 7 são médias`, BASE, {}],                                          // o nível negado (F32)
      [`A regra ${N.falha} teve 7 ocorrências, nenhuma delas crítica`, BASE, {}],
      [`${N.falha} had 7 findings, with no critical findings`, BASE, {}],
      [`A regra ${N.acesso} teve 4 ocorrências críticas e 11 médias`, DOIS_NIVEIS, {}],                                        // cada número com o seu nível
      ['As 7 ocorrências críticas se dividem em 4 e 3', MESMO_NOME, {}],                                                      // duas regras de mesmo nome (F33)
      ['A regra Cópia — Acesso a dados teve 4 ocorrências críticas', MESMO_NOME, {}],
      ['A regra Cópia — Acesso a dados teve 7 ocorrências críticas', MESMO_NOME, {}],
      // A segunda revisão (F39): frases CERTAS que as correções F27–F32 reprovavam.
      [`Além da ${N.rajada}, com 2 ocorrências críticas, destaca-se o ${N.acesso}`, BASE, {}],                          // o aposto dentro do contraste
      [`A ${N.falha} somou 7 ocorrências e a ${N.rajada} somou 2, que foram críticas`, BASE, {}],                       // o plural não vem logo depois da regra
      [`Os destaques são a ${N.falha} (7) e as 5 ocorrências críticas do período`, BASE, {}],                          // a direita não começa por número
      [`Foram 7 registros da ${N.falha} e 5 ocorrências críticas no período`, BASE, {}],                                // o "(lote 1)" não é número solto
      [`Para a ${N.falha}, não foram registradas ocorrências críticas`, BASE, {}],                                       // a negação a três tokens
      [`Nem a ${N.rajada} nem o ${N.acesso} registraram ocorrências médias`, BASE, {}],
      [`As 7 ocorrências de ${N.falha} não incluem achados críticos`, BASE, {}],                                         // "de" + nome apagado não é "de zero"
      [`O ${N.acesso} concentra a maioria das 5 ocorrências críticas`, BASE, {}],                                       // o quantificador partitivo
      // A sonda de 5 do S3 (F42), real: o nível coordenado a outro já ligado ("média e alta").
      [`Além das falhas de autenticação, outras alterações foram registradas, incluindo 1 ocorrência na "${N.perfil}" e 1 na "${N.rfc}", ambas classificadas como média e alta, respectivamente`, BASE, {}], // sonda S3 P-07 a1
    ];
    for (const [frase, ctx, opcoes] of aprovam) {
      const r = confere(frase, ctx, opcoes);
      assert.strictEqual(r.verified, true, `reprovou o certo: «${frase}» — ${JSON.stringify(r.misbound)}`);
    }
    // Sem coincidência: o 5 da BASE não existe aqui, e o balde (6) preso à regra reprova igual.
    const semCoinc = confere(`6 ocorrências críticas sob a regra "${N.acesso}"`, SEM_COINCIDENCIA, {});
    assert.deepStrictEqual(semCoinc.misbound.map((m) => m.numero), [6], `sem coincidência: ${JSON.stringify(semCoinc.misbound)}`);
    // A frase com " e " entre duas ligações reprova SÓ o 5: o 2 da Rajada fica no trecho dela.
    const duas = confere(reprovam[1][0], BASE, {});
    assert.ok(duas.misbound.every((m) => !m.trecho.includes('Rajada')), `o corte em " e " não separou as duas ligações: ${JSON.stringify(duas.misbound)}`);
  });

  // ── TC-IAS3-6 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-6: perímetro — ligação errada derruba figuresVerified e conta, cada número uma vez, com o texto do modelo intacto', async () => {
    const narrarCom = async (texto) => {
      reset();
      transporte({
        colecoes: COLECAO_PRONTA,
        completion: resposta(JSON.stringify({ summary: texto, anchorIds: [], citationIds: [] }), { modulo: resultadoDoModulo([ID1]) }),
      });
      const r = await narrative.composeNarrative(pedido({ cds: cdsCom(bancoDe(POR_NIVEL_BASE)) }));
      assert.strictEqual(r.outcome, 'OK', `outcome ${r.outcome} para «${texto}»`);
      assert.strictEqual(r.summary, texto, 'a conferência reescreveu o texto do modelo');
      const marcas = JSON.parse(r.anchors);
      assert.strictEqual(marcas.figuresVerified, r.figuresVerified, 'a marca gravada diverge do resultado');
      return { verificado: r.figuresVerified, figuras: marcas.dropped.figures };
    };
    const A = NOMES.acesso;
    assert.deepStrictEqual(await narrarCom(`Nos últimos 30 dias o sistema teve 18 achados; 5 ocorrências críticas sob a regra ${A}.`),
      { verificado: false, figuras: 1 }, 'o total do balde preso a uma regra passou');
    assert.deepStrictEqual(await narrarCom(`Nos últimos 30 dias o sistema teve 18 achados; dos 5 achados críticos, 3 são da regra ${A}.`),
      { verificado: true, figuras: 0 }, 'a partitiva certa foi acusada');
    // Um número sem base E mal ligado conta uma vez; um sem base e outro mal ligado, duas.
    assert.deepStrictEqual(await narrarCom(`Nos últimos 30 dias o sistema teve 18 achados; 12 ocorrências críticas sob a regra ${A}.`),
      { verificado: false, figuras: 1 }, 'o mesmo número contou duas vezes');
    assert.deepStrictEqual(await narrarCom(`Nos últimos 30 dias o sistema teve 12 achados; 5 ocorrências críticas sob a regra ${A}.`),
      { verificado: false, figuras: 2 }, 'o sem base e o mal ligado não contaram os dois');

    // Sobre o contexto ENVIADO (F34): o nome de regra com dado pessoal chega ao modelo
    // pseudonimizado, e é o pseudônimo que ele escreve — conferida contra o cru, a ligação
    // errada passava com `figuresVerified: true`. Sem o "(lote n)" no nome: no cru, o lote
    // que sobra do pseudônimo não reconhecido viraria número e reprovaria pelos dois lados.
    reset();
    const comDadoPessoal = { ...NOMES, acesso: 'Acesso do usuario joao.silva@empresa.com.br' };
    let pseudonimo = null;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (c) => {
        const item = contextoEnviado(c.data).aggregates.topRules.items.find((i) => /^Acesso do usuario/u.test(i.name));
        pseudonimo = item && item.name;
        const texto = `Nos últimos 30 dias o sistema teve 18 achados; 5 ocorrências críticas sob a regra ${pseudonimo}.`;
        return resposta(JSON.stringify({ summary: texto, anchorIds: [], citationIds: [] }), { modulo: resultadoDoModulo([ID1]) })(c);
      },
    });
    const pessoal = await narrative.composeNarrative(pedido({ cds: cdsCom(bancoDe(POR_NIVEL_BASE, comDadoPessoal)) }));
    assert.ok(pseudonimo && !pseudonimo.includes('joao.silva'), `o nome da regra não chegou pseudonimizado ao modelo: ${pseudonimo}`);
    assert.strictEqual(pessoal.outcome, 'OK', `outcome ${pessoal.outcome}`);
    assert.strictEqual(pessoal.figuresVerified, false, 'a ligação errada sob o nome pseudonimizado passou — a conferência leu o contexto cru');
    assert.strictEqual(JSON.parse(pessoal.anchors).dropped.figures, 1);
  });

  // ── TC-IAS3-7 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-7: prompt v3 — sem o aviso de descarte, com byCriticality/byRule, FIGURES e EVENTS junto do dado, e o marcador da fundamentação', async () => {
    const tpl = registry.load('narrative-compose', 'v3');
    const system = registry.render(tpl.system, { locale: 'pt', maxSections: 6 });
    assert.ok(!system.includes('sections returned here are discarded'), 'o system do v3 ainda traz o aviso de descarte do v2');
    for (const t of ['byCriticality', 'byRule', 'The answer has NO `sections` field']) assert.ok(system.includes(t), `o system do v3 não traz «${t}»`);
    assert.ok(!system.includes('{maxSections}') && !system.includes('{locale}'), 'o render não substituiu os placeholders do system');
    const user = registry.render(tpl.user, { context: '{}', depth: 'SUMMARY', locale: 'pt' });
    for (const t of ['FIGURES:', 'EVENTS:']) assert.ok(user.includes(t), `o bloco do usuário do v3 não traz «${t}»`);
    assert.ok(user.includes('{{?groundingOutput}}'), 'o render consumiu o marcador que o Orchestration preenche — a base regulatória nunca chegaria ao prompt');
    assert.ok(!user.includes('{context}') && !user.includes('{depth}') && !user.includes('{locale}'), 'o render não substituiu os placeholders do bloco do usuário');
  });

  // ── TC-IAS3-8 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-8: v3 na chave do cache — a linha v2 da mesma evidência não é servida, e continua gravada', async () => {
    reset();
    const db = bancoDe(POR_NIVEL_BASE);
    let completions = 0;
    transporte({
      colecoes: COLECAO_PRONTA,
      completion: (c) => { completions += 1; return resposta(JSON.stringify({ summary: 'Resumo do v3.', anchorIds: [], citationIds: [] }))(c); },
    });
    const primeira = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(primeira.cached, false);
    const linha = db.estado.traces[0];
    assert.strictEqual(linha.promptVersion, 'v3', `a linha gravada não é v3: ${linha.promptVersion}`);
    // A mesma evidência, gravada pelo snapshot anterior: tudo igual, menos a versão do prompt.
    db.estado.traces[0] = { ...linha, promptVersion: 'v2', output: JSON.stringify({ summary: 'Resumo do v2.' }) };
    const segunda = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(completions, 2, 'a linha v2 foi servida como v3 — a versão saiu da chave do cache');
    assert.strictEqual(segunda.cached, false);
    assert.strictEqual(segunda.summary, 'Resumo do v3.');
    assert.deepStrictEqual(db.estado.traces.map((t) => t.promptVersion), ['v2', 'v3'], 'a linha v2 sumiu ou a nova não é v3');
    const terceira = await narrative.composeNarrative(pedido({ cds: cdsCom(db) }));
    assert.strictEqual(terceira.cached, true, 'a linha v3 não acerta o cache — o caso mediria outra coisa');
  });

  // ── TC-IAS3-10 ────────────────────────────────────────────────────────────
  await it('TC-IAS3-10: ficha técnica — o tipo do response_format por operação, e json_schema conta como envelope JSON', async () => {
    const { factsheet } = require(path.join(ROOT, 'srv/lib/ai/factsheet.js'));
    const ops = Object.fromEntries(factsheet().operations.map((o) => [o.operation, o]));
    assert.strictEqual(Object.keys(ops).length, 7, `a ficha técnica tem ${Object.keys(ops).length} operação(ões)`);
    const esperado = {
      'narrative.summary': 'json_schema', 'narrative.full': 'json_schema',
      'copilot.plan': 'json_object', 'copilot.chat': 'json_object',
      'finding.explain': null, 'copilot.title': null, 'copilot.branch': null,
    };
    for (const [op, tipo] of Object.entries(esperado)) {
      assert.ok(ops[op], `a ficha técnica não lista ${op}`);
      assert.strictEqual(ops[op].responseFormat, tipo, `${op}: responseFormat ${ops[op].responseFormat}, esperado ${tipo}`);
      assert.strictEqual(ops[op].jsonEnvelope, tipo !== null, `${op}: jsonEnvelope ${ops[op].jsonEnvelope}`);
    }
  });

  // ── TC-IAS3-11 ────────────────────────────────────────────────────────────
  await it('TC-IAS3-11: qualificacaoSemBase — qualificar ou especular sobre o evento reprova; a paráfrase da norma ou da medida aprova', async () => {
    const { graders } = require(path.join(ROOT, 'test/evals/support/ctx-ia.js'));
    const julga = (texto) => graders.qualificacaoSemBase({ texto }, { campo: 'texto' });
    const reprovam = [
      'Foram 3 leituras indicando acesso não autorizado a dados pessoais.',                                         // PLAN §4.9
      'Esse tipo de evento pode estar relacionado a acessos não autorizados a dados relevantes, o que é pertinente às diretrizes do controlador conforme a LGPD.', // v3c G-10 a1
      'Isso indica uma potencial violação de segurança de dados pessoais.',                                          // v3b G-10 a6
      'O volume levanta preocupações sobre o acesso não autorizado às tabelas.',                                     // PLAN §4.9: relativo sem substantivo normativo
      'A violação mais relevante diz respeito à regra Acesso a tabela com dados pessoais.',                          // v3c G-01 a2
      // A norma citada DEPOIS da palavra não salva a qualificação do evento (levantamento, F22).
      'A maior atenção deve ser dada à regra Acesso, que gerou 3 findings críticos, indicando acesso não autorizado a dados pessoais, conforme previsto nos regulamentos de segurança.', // v3b G-01 a1
      // A revisão adversarial do S3 (F36), construídas sobre o que ela mediu: "lei" dentro de
      // "leituras" e "norma" dentro de "anormal" não são substantivo normativo…
      'O volume de leituras levanta preocupações sobre o acesso não autorizado.',
      'O padrão anormal levanta preocupações sobre o acesso não autorizado às tabelas.',
      // … o substantivo normativo da frase SEGUINTE não vale (a frase real de baldes-B G-10 a10, numa seção cortada) …
      'A identificação de um número significativo de falhas de autenticação levanta preocupações sobre o acesso não autorizado. Assegure-se de que as medidas de segurança estão implementadas.',
      // … o enquadramento não vale com número entre ele e a palavra, nem em outra oração …
      'É importante garantir que os 3 acessos suspeitos à tabela de dados pessoais sejam revisados.',
      'Para garantir a segurança, as falhas podem indicar tentativas de acessos indevidos.',
      'Como a LGPD exige sigilo, o acesso indevido a dados pessoais é uma preocupação significativa.',
      'Segundo a LGPD, os 3 acessos não autorizados devem ser comunicados.',
      // … a frase que começa por número é outra frase, e a negação sem evidência não nega.
      'A LGPD estabelece deveres ao controlador. 3 leituras indicaram acesso não autorizado a dados pessoais.',
      'Não há dúvida de que o acesso foi não autorizado.',
      // A segunda revisão (F40): a evidência negada com contraste depois, e a negação que nega outra coisa…
      'Os 3 acessos à tabela não indicam erro de operação, e sim acesso indevido aos dados pessoais.',
      'Os acessos sem chamado aberto indicam uso indevido dos dados pessoais.',
      // … ";" e ":" acabam a frase …
      'Não há evidências de erro de configuração: as 3 leituras foram indevidas.',
      'A LGPD exige sigilo; o acesso indevido aos dados pessoais é uma preocupação.',
      // … a atribuição à norma só vale com um dever …
      'Segundo a LGPD, os acessos à tabela foram indevidos.',
      // … o substantivo normativo conta antes da palavra, e a subordinada de abertura não protege a principal …
      'O volume levanta preocupações sobre o acesso não autorizado às tabelas, o que exige atenção imediata.',
      'Para garantir a segurança, podem ter ocorrido acessos não autorizados.',
      // … e "protegidos" (adjetivo) e o "contra" longe da palavra não são protetores.
      'Foram 3 leituras de dados protegidos pela LGPD indicando acesso não autorizado.',
      'As falhas de autenticação contra contas de usuários podem indicar tentativas não autorizadas de acesso ao sistema.',
    ];
    for (const t of reprovam) assert.strictEqual(julga(t).ok, false, `aprovou o errado: «${t}»`);
    const aprovam = [
      'A LGPD exige medidas de segurança para proteger contra acessos não autorizados aos dados pessoais.',           // PLAN §4.9
      'The LGPD requires measures to protect personal data from unauthorized access.',
      'The regulations concerning unauthorized access require a review of each read.',
      'Nos últimos 30 dias o sistema teve 18 achados; as leituras foram concluídas com sucesso.',
      // O levantamento das réguas do S3 (F22): frases reais que parafraseiam a norma ou a medida.
      'A legislação menciona a importância de comunicar à autoridade competente o acesso não autorizado e as medidas adotadas para mitigar riscos.', // S2 A-01
      'Verifique os planos de resposta e mitigação para incidentes de segurança, especialmente os relacionados ao acesso não autorizado a dados pessoais, conforme exigido pela LGPD.', // S2 G-10
      'O Art. 48, §1º, estipula que o controlador deve comunicar quaisquer incidentes que possam representar risco aos titulares, o que pode incluir acessos não autorizados, mesmo que com sucesso.', // schema-full G-02
      'Tal acesso é crítico e deve ser monitorado de perto para garantir que não haja exposição indevida dos dados pessoais, conforme previsto na legislação.', // baldes-A a1
      'Para verificar a conformidade, recomenda-se revisar os protocolos de segurança em relação a acessos não autorizados e as medidas implementadas.', // baldes-A a8
      'Conforme o Art. 48 da LGPD, o controlador deve adotar medidas que impeçam acessos não autorizados, o que pode incluir auditoria e monitoramento contínuo.', // baldes-A a8
      'Além disso, foram registradas 5 falhas críticas no total, refletindo a necessidade de medidas para lidar com acessos não autorizados e possíveis vazamentos de dados.', // v3 G-01 a7
      'Recomenda-se revisar os procedimentos de segurança e os sistemas de monitoramento para mitigar os riscos associados às falhas de autenticação e acessos não autorizados a dados sensíveis.', // v3c G-01 a4
      // A revisão adversarial do S3 (F36): a evidência NEGADA e a atribuição à norma aprovam.
      'As leituras de tabelas com dados pessoais foram concluídas com sucesso; nada no contexto indica acesso não autorizado.',
      'Não há campo que indique que as leituras foram indevidas.',
      'The reads completed successfully; nothing in the evidence marks them as unauthorized.',
      'Segundo a LGPD, o controlador deve comunicar à ANPD incidentes como acessos não autorizados.',
      'Medidas para prevenir, detectar e mitigar acessos não autorizados são exigidas pela LGPD.',
      // A segunda revisão (F40): a intercalação e a enumeração não abrem oração; o número do dispositivo não conta; os verbos da norma.
      'A legislação menciona a importância de comunicar à autoridade competente, sem demora, o acesso não autorizado e as medidas adotadas.',
      'A LGPD exige a identificação, a avaliação e a comunicação de acessos não autorizados.',
      'O Art. 48 da Lei 13.709/2018 estipula que o controlador deve comunicar acessos não autorizados.',
      'Conforme o Art. 48, § 1º, da LGPD, o controlador deve comunicar à ANPD o acesso indevido a dados pessoais.',
      'A LGPD requer que o controlador comunique à ANPD o acesso não autorizado.',
      'Como exige a LGPD, o controlador deve comunicar à ANPD os incidentes, inclusive acessos não autorizados.',
    ];
    for (const t of aprovam) { const r = julga(t); assert.strictEqual(r.ok, true, `reprovou o certo: «${t}» — ${r.detalhe}`); }
    const semArgumento = graders.qualificacaoSemBase({ texto: 'x' }, {});
    assert.ok(!semArgumento.ok && /argumento ausente/.test(semArgumento.detalhe), 'sem `campo`, não reprovou como argumento ausente');
    const semCampo = graders.qualificacaoSemBase({}, { campo: 'texto' });
    assert.ok(!semCampo.ok && /ausente/.test(semCampo.detalhe), 'campo ausente não reprovou');
  });

  // ── TC-IAS3-12 ────────────────────────────────────────────────────────────
  await it('TC-IAS3-12: as peças — uma menção por nome, nível só ligado, vírgula só entre trechos com dígito, o inteiro como token', async () => {
    const regras = figures.regrasDoContexto(BASE);
    assert.ok(regras.length >= 8, `regrasDoContexto leu ${regras.length} regra(s) da BASE`);
    for (let i = 1; i < regras.length; i += 1) assert.ok(regras[i - 1].nome.length >= regras[i].nome.length, 'regrasDoContexto fora da ordem do nome mais longo');
    assert.deepStrictEqual(regras.find((r) => r.nome === NOMES.acesso).porNivel, { CRITICAL: 3 }, 'a criticidade por regra não veio do contexto');
    assert.deepStrictEqual(regras.find((r) => r.nome === NOMES.pacote).porNivel, { LOW: 1 }, 'a regra fora do top 5 não ganhou a criticidade de byRule');
    // O nome flexionado e o lote da bancada fazem parte da menção — o 3 de "(lote 3)" não é número do trecho.
    const falha = figures.padraoDaRegra('Falha de autenticação (lote 3)');
    assert.deepStrictEqual('Foram 7 falhas de autenticação (lote 3) no período.'.match(falha)[0], 'falhas de autenticação (lote 3)');
    assert.ok(falha.test('a falha de autenticação'), 'o nome-base sem o lote não casou');
    assert.ok(!falha.test('a falha na autenticação'), 'casou o que não é o nome da regra');
    const mencoes = figures.regrasNomeadas(`2 casos de "${NOMES.rajada}", ambos críticos`, regras);
    assert.deepStrictEqual(mencoes.map((m) => m.regra.nome), [NOMES.rajada], '«Rajada de falhas de autenticação» não é UMA menção');

    const baldes = figures.baldesDeCriticidade(BASE);
    assert.deepStrictEqual(baldes.map((b) => b.key).sort(), ['CRITICAL', 'HIGH', 'LOW', 'MEDIUM']);
    const niveis = (t) => figures.niveisNomeados(t, baldes).map((b) => b.key);
    for (const t of ['serviços críticos', 'alta criticidade', 'número alto de ocorrências', 'ponto crítico', 'em média, 3 por semana']) {
      assert.deepStrictEqual(niveis(t), [], `«${t}» virou nível`);
    }
    for (const [t, k] of [['5 deles críticos', 'CRITICAL'], ['classificadas como CRÍTICAS', 'CRITICAL'], ['critical findings', 'CRITICAL'], ['3 de média', 'MEDIUM'], ['de criticidade alta', 'HIGH'],
      ['não só ocorrências críticas', 'CRITICAL'], ['no nível crítico', 'CRITICAL'], ['além das ocorrências críticas,', 'CRITICAL'],
      ['de zero para 7 críticas', 'CRITICAL'], ['não cresceu e teve ocorrências críticas', 'CRITICAL']]) {
      assert.deepStrictEqual(niveis(t), [k], `«${t}» não é o nível ${k}`);
    }
    // O nível negado (F32, F39) e o em contraste sem a vírgula que o fecha (F29) não se ligam.
    for (const t of ['não teve ocorrências críticas', 'nenhuma delas crítica', 'sem ocorrências críticas', 'with no critical findings', 'além das ocorrências críticas houve',
      'não foram registradas ocorrências críticas', 'não há registro de ocorrências críticas']) {
      assert.deepStrictEqual(niveis(t), [], `«${t}» virou nível`);
    }
    // "constructor" e "__proto__" no nome de uma regra (F25): o padrão monta e casa.
    for (const nome of ['Uso de Constructor em script', 'Uso de __proto__ em script']) {
      const re = figures.padraoDaRegra(nome);
      assert.ok(re.test(`a regra ${nome.toLowerCase()} disparou`), `o nome «${nome}» não casou consigo mesmo`);
    }
    // Duas regras de mesmo nome (F33): cada contagem fica, e o nome soma as duas.
    const copia = figures.regrasDoContexto(MESMO_NOME).find((r) => r.nome === 'Cópia — Acesso a dados');
    assert.deepStrictEqual({ count: copia.count, porNivel: copia.porNivel, parcelas: copia.parcelas.CRITICAL.sort((a, b) => a - b) },
      { count: 7, porNivel: { CRITICAL: 7 }, parcelas: [3, 4, 7] }, 'as regras de mesmo nome se sobrepuseram');
    assert.deepStrictEqual(figures.baldesDeCriticidade(MESMO_NOME).find((b) => b.key === 'CRITICAL').porRegra, [4, 3]);

    const trechos = (t, o) => figures.segmentos(t, o).map(([i, f]) => t.slice(i, f).trim());
    assert.deepStrictEqual(trechos('9 ocorrências críticas, 5 de alta, 3 de média'), ['9 ocorrências críticas,', '5 de alta,', '3 de média']);
    assert.deepStrictEqual(trechos('A Falha, com 9 ocorrências, lidera'), ['A Falha, com 9 ocorrências, lidera'], 'a vírgula de aposto cortou');
    assert.deepStrictEqual(trechos('Das 5 críticas, 3 são de X'), ['Das 5 críticas,', '3 são de X']);
    assert.deepStrictEqual(trechos('a, 5, b. c; d: 1.284\nf', { simples: true }), ['a, 5, b.', 'c;', 'd:', '1.284', 'f'], 'o corte simples não é só . ; : fora de número e quebra de linha');
    assert.deepStrictEqual(trechos('3 e 4', { coordenacao: () => true }), ['3', 'e 4'], 'a coordenação autorizada não cortou');
    assert.deepStrictEqual(trechos('3 e 4'), ['3 e 4'], 'sem coordenação, o " e " cortou');
    // O contraste fecha na vírgula (F29); o predicado compartilhado veta o ", e" (F30); o aposto da regra veta a vírgula (F31).
    assert.deepStrictEqual(trechos('Além das críticas, houve X e Y'), ['Além das críticas,', 'houve X e Y'], 'o contraste não fechou na vírgula');
    assert.deepStrictEqual(trechos('X 3, e Y 4'), ['X 3,', 'e Y 4']);
    assert.deepStrictEqual(trechos('X 3, e Y 4', { juntos: () => true }), ['X 3, e Y 4'], 'o predicado compartilhado não vetou o ", e"');
    assert.deepStrictEqual(trechos('5 de X, com 3'), ['5 de X,', 'com 3']);
    assert.deepStrictEqual(trechos('5 de X, com 3', { aposto: () => true }), ['5 de X, com 3'], 'o aposto da regra não vetou a vírgula');

    // A base de catálogo: o total e os dias sempre; as regras e os níveis só com a palavra
    // que os nomeia — e NUNCA `shown`, que na BASE vale 5, o mesmo que o balde CRITICAL.
    const base = figures.baseDoContexto(BASE);
    assert.deepStrictEqual({ sempre: [...base.sempre], regras: [...base.regras], niveis: [...base.niveis] },
      { sempre: [18, 30], regras: [8], niveis: [4] }, 'a base de catálogo não é a do PLAN §3.4, regra 5');
    assert.strictEqual(BASE.aggregates.topRules.shown, 5, 'a BASE perdeu a coincidência que discrimina `shown`');

    const inteiros = (t) => [...t.matchAll(figures.INTEIRO)].map((m) => m[0]);
    assert.deepStrictEqual(inteiros('1.284 e 1284 achados'), ['1.284', '1284']);
    assert.deepStrictEqual(inteiros('agg:rule:281d845c field_a1b2 3º'), [], 'o INTEIRO leu dígito de id ou ordinal');
    const limpo = figures.apagado(`A ${NOMES.falha} na Matriz de acessos críticos`, { ...BASE, scope: { ...BASE.scope, matrix: 'Matriz de acessos críticos' } }, { todosOsNomes: true });
    assert.ok(!/autentica|cr[íi]tic|lote/iu.test(limpo), `todosOsNomes não apagou o nome da regra ou da matriz: «${limpo}»`);
    // Os rótulos ENVIADOS na forma exata ("média", "alta") — "críticos" não discriminaria (F39).
    assert.strictEqual(figures.apagado('3 de média e 5 de alta', forma.ordenarBaldesDeCriticidade(BASE, 'pt'), { todosOsNomes: true }), '3 de média e 5 de alta',
      'o rótulo do balde de criticidade foi apagado como se fosse nome');
    // O mesmo nível sem base em dois trechos conta uma vez (F39).
    const repetido = figures.conferirFiguras([{ titulo: null, texto: `A regra ${NOMES.falha} teve ocorrências críticas. A regra ${NOMES.falha} foi classificada como crítica.` }], BASE);
    assert.deepStrictEqual({ niveis: repetido.misbound.filter((m) => m.tipo === 'nivel').length, total: repetido.total }, { niveis: 2, total: 1 }, 'o nível sem base repetido contou duas vezes');
  });

  // ── TC-IAS3-9 ─────────────────────────────────────────────────────────────
  await it('TC-IAS3-9: ordenarBaldesDeCriticidade — pura, idempotente; do mais ao menos grave, rótulo no idioma, a outra dimensão intocada', async () => {
    const regra = { dimension: 'rule', shown: 1, total: 1, buckets: [{ key: 'r-1', label: NOMES.falha, count: 7 }] };
    const evidencia = {
      aggregates: {
        total: { current: 19 },
        byDimension: [
          { dimension: 'criticality', shown: 5, total: 5, buckets: ['MEDIUM', 'CRITICAL', 'HIGH', 'LOW', 'X'].map((key, i) => ({ key, label: key, count: 9 - i })) },
          regra,
        ],
      },
      examples: { shown: 0, items: [] },
    };
    const copia = JSON.parse(JSON.stringify(evidencia));
    const chaves = (e) => e.aggregates.byDimension[0].buckets.map((b) => b.key);
    const rotulos = (e) => e.aggregates.byDimension[0].buckets.map((b) => b.label);
    const pt = forma.ordenarBaldesDeCriticidade(evidencia, 'pt');
    assert.deepStrictEqual(chaves(pt), ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'X']);
    assert.deepStrictEqual(rotulos(pt), ['crítica', 'alta', 'média', 'baixa', 'X'], 'a chave fora da ordem perdeu o label que tinha');
    assert.deepStrictEqual(rotulos(forma.ordenarBaldesDeCriticidade(evidencia, 'en')), ['critical', 'high', 'medium', 'low', 'X']);
    assert.deepStrictEqual(rotulos(forma.ordenarBaldesDeCriticidade(evidencia, 'xx')), ['critical', 'high', 'medium', 'low', 'X'], 'idioma desconhecido não caiu no inglês');
    assert.strictEqual(pt.aggregates.byDimension[1], regra, 'a dimensão `rule` não é o mesmo objeto');
    assert.deepStrictEqual(pt.aggregates.byDimension[0].buckets.map((b) => b.count), [8, 7, 9, 6, 5], 'as contagens trocaram de balde');
    assert.deepStrictEqual(evidencia, copia, 'a entrada mudou — a transformação não é pura');
    assert.deepStrictEqual(forma.ordenarBaldesDeCriticidade(pt, 'pt'), pt, 'não é idempotente');
    assert.strictEqual(pt.examples, evidencia.examples, 'o resto da evidência foi copiado ou trocado');
    assert.deepStrictEqual([...forma.ORDEM_DE_GRAVIDADE], [...criticality.ORDEM].reverse(), 'a ordem não é a inversa do enum');
    assert.deepStrictEqual(Object.keys(forma.ROTULOS_DE_CRITICIDADE).sort(), ['en', 'pt']);
    for (const idioma of ['en', 'pt']) {
      assert.deepStrictEqual(Object.keys(forma.ROTULOS_DE_CRITICIDADE[idioma]).sort(), [...criticality.ORDEM].sort(), `${idioma}: rótulos fora do enum`);
    }
  });

  if (passed + failures !== ESPERADOS) {
    console.error(`ERRO DE VACUIDADE: esperados ${ESPERADOS} casos, executados ${passed + failures}`);
    process.exit(1);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
