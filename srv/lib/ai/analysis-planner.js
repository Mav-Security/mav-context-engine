'use strict';

/**
 * analysis-planner.js — a pergunta vira um PLANO declarativo, e quem decide o
 * que roda é o perímetro (ADR-0038 r.6; PLAN §3.5). Duas metades, e a fronteira
 * entre elas é a razão de o módulo existir:
 *
 *   • `planAnalysis` conversa com o modelo e devolve o `AnalysisSpec` CRU —
 *     texto de terceiro, sem nenhuma autoridade sobre o banco;
 *   • `validateSpec` é a ÚNICA porta pela qual um spec vira consulta: allowlist
 *     fechada de vistas (`ANALYSIS_VIEWS`), interseção com o TETO da conversa,
 *     tetos duros de período/linhas, resolução determinística de referência por
 *     nome e des-pseudonimização dos valores de filtro pelo dicionário do turno.
 *
 * NL→SQL/CQN gerado pelo modelo foi rejeitado no ADR-0038 (injeção direta,
 * acesso não limitável, auditoria ilegível). Aqui o modelo só escolhe entre
 * campos que o registry já declara: campo que ele invente não chega ao banco
 * porque não existe caminho de código que o traduza.
 *
 * **O PLANNER SÓ ACEITA O QUE O EXECUTOR EXECUTA.** Esta é a regra que rege
 * todas as allowlists abaixo, e ela nasceu de um defeito medido: o planner
 * aceitava campo (chave de vocabulário, `day` em filtro) e operador que o
 * `context-builder-scoped` descarta silenciosamente na ponta. O plano saía
 * PLANNED, sem nota, o CQN ia só com escopo + janela, e o trace/os chips da
 * tela AFIRMAVAM um recorte que nunca virou consulta — o modelo recebia o total
 * do escopo e respondia "existem 1.284 achados de P000123" com convicção. Um
 * produto que existe para não responder com convicção à pergunta errada não
 * pode ter esse defeito na sua própria porta.
 *
 * Daí as três consequências que valem para campo, operador e valor: recorte não
 * executável é DESCARTADO (nunca convertido em outro), sempre com NOTA TIPADA,
 * e o plano segue com o resto. Descartar alarga o recorte de forma visível;
 * converter responde outra pergunta com a mesma cara de certeza.
 *
 * **A resposta NUNCA é bloqueada pelo planner** (PLAN P8/§3.5-b). Plano
 * imparseável, vista desconhecida, timeout do modelo, política de operação
 * ainda inexistente no registry, banco fora do ar no lookup de nome — tudo
 * degrada para o retrato padrão com `outcome: 'FALLBACK'`, que fica gravado no
 * trace (`plannerOutcome`) e apaga os chips "Análise aplicada" na UI. Nenhuma
 * exceção escapa de `planAnalysis` nem de `validateSpec`: um planner que
 * derruba a conversa seria pior que um planner ausente.
 *
 * O que este módulo NÃO faz: consultar evidência (é o `context-builder-scoped`,
 * que recebe o spec APLICADO) e pseudonimizar (é o `redactor`, que entrega o
 * dicionário do turno já pronto).
 */

const { catalogFields } = require('../rule-attributes');
const { readPositiveIntEnv } = require('../destinations');
const promptRegistry = require('./prompt-registry');
const { extrairJson } = require('./json-response');
const { orchestrate, desfechoDaChamada, geracao } = require('./orchestration');
const { ORDEM: CRITICALITY_ORDER } = require('../criticality');

const cds = require('@sap/cds');
const LOG = cds.log('analysis-planner');

// ── operação, prompt e tetos ────────────────────────────────────────────────

/** Operação no registry de política — modelo, params e filtro vivem lá. */
const PLAN_OPERATION = 'copilot.plan';
const PLAN_PROMPT_ID = 'plan-analysis';
// v2 = v1 + vista `inventory`; o v1 permanece para trace antigo.
const PLAN_PROMPT_VERSION = 'v2';

/** Tetos duros do spec (PLAN §3.5-c/§4.9). Default = valor do knob registrado. */
const SPEC_MAX_DAYS = readPositiveIntEnv('AI_CHAT_SPEC_MAX_DAYS', 90);
const SPEC_MAX_ROWS = readPositiveIntEnv('AI_CHAT_SPEC_MAX_ROWS', 50);

/**
 * Janela do retrato padrão. É a MESMA do histórico correlato do
 * `context-builder` (30 dias): duas janelas default diferentes fariam a mesma
 * pergunta responder números diferentes conforme a superfície que a atendeu.
 */
const DEFAULT_PERIOD_DAYS = 30;
/**
 * Teto de linhas de EXEMPLO do turno. É o único uso que o executor dá ao
 * `limit` do plano (`context-builder-scoped.js`, `buildScopedContext` — ele só ESTREITA
 * `kExemplos`, nunca alarga além do knob do produto). A agregação não é
 * limitada por ele: o grupo é lido inteiro, porque toda dimensão agregável tem
 * cardinalidade de catálogo. Descrever isto como "linhas de ranking" fazia o
 * plano prometer um top-N que a consulta não recorta.
 */
const DEFAULT_LIMIT = 10;
/** Tetos de forma do plano (PLAN §3.5-c: "nº de filtros/grupos limitado"). */
const MAX_FILTERS = 6;
const MAX_GROUP_BY = 2;

/**
 * A vista de CADASTRO e o teto de linhas POR COLEÇÃO dela — ESPELHO das
 * constantes homônimas do executor (`context-builder-scoped.js`, `INVENTORY_VIEW`/`INVENTORY_MAX_ROWS`), no
 * mesmo regime do `FILTER_OPS`: o plano promete exatamente as linhas que o
 * executor lê. Prometer mais faria o trace registrar um `limit` que a consulta
 * não honra; a paridade dos dois lados é conferida pela bateria.
 */
const INVENTORY_VIEW = 'inventory';
const INVENTORY_MAX_ROWS = 50;

/**
 * Operadores de filtro — registry FECHADO, no mesmo regime das vistas, e
 * ESPELHO EXATO do `OPS` do executor (`context-builder-scoped.js`, `OPS`), que é
 * quem monta a cláusula: `eq` → `{col: v}`, `ne` → `{col: {'!=': v}}`,
 * `in` → `{col: {in: [...]}}`.
 *
 * `ne` esteve fora desta lista enquanto o prompt já o anunciava, e o
 * normalizador degradava o operador desconhecido para `eq`: "tudo EXCETO X"
 * virava "igual a X" — o COMPLEMENTO EXATO do que foi perguntado, entregue com
 * a mesma convicção. Por isso a lista agora é derivada do que o executor
 * implementa, e operador fora dela DESCARTA o filtro (nunca vira outro): um
 * predicado invertido é pior que um filtro ausente, porque o filtro ausente ao
 * menos aparece como nota e alarga o recorte de forma visível.
 */
const FILTER_OPS = Object.freeze(['eq', 'ne', 'in']);

/** Desfechos possíveis — o que vai para `AiTraces.plannerOutcome`. */
const ANALYSIS_OUTCOMES = Object.freeze({
  PLANNED: 'PLANNED',   // o plano do modelo sobreviveu à validação e recorta algo
  DEFAULT: 'DEFAULT',   // plano válido, mas sem recorte analítico — retrato padrão
  FALLBACK: 'FALLBACK', // plano inválido/ausente — retrato padrão, degradação registrada
});

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

// ── ANALYSIS_VIEWS — a allowlist fechada (PLAN §3.5-b) ─────────────────────

/**
 * Registry de vistas: o custo é único (declarar campos), e vista nova é
 * REGISTRAR entradas e implementar as duas pontas: `validarInventario` aqui
 * e o ramo `inventario` em `context-builder-scoped.js` mostram a diferença.
 * Não há geração de consulta a partir de uma entrada isolada do registry.
 *
 * Cada entrada declara três coisas, e a terceira é a que protege o tenant:
 *
 *   • `dimensions` — o que o modelo PODE agrupar e filtrar. Cada uma traz o
 *     caminho REAL no modelo (`db/schema.cds`), porque o executor consulta por
 *     ele e não por adivinhação de nome;
 *   • `metrics` — o que ele PODE contar/medir;
 *   • `scopePaths` — como o TETO da conversa (sistema/conector/matriz) é
 *     expresso NESTA vista. Sem entrada aqui, a vista não sabe se limitar ao
 *     escopo — e por isso `validateSpec` recusa usá-la em conversa escopada
 *     (ver a guarda `vistaHonraOTeto`).
 *
 * `attributeSource` marca a vista cujas linhas carregam o payload normalizado
 * (`Events.normalized`). As chaves do catálogo de vocabulário (`rule-attributes`)
 * NÃO são campo de filtro nem de agrupamento — elas existem aqui só para o
 * planner RECONHECER o nome e recusá-lo com nota tipada em vez de tratá-lo como
 * invenção do modelo. Ver `motivoDoCampoRecusado`.
 *
 * `kind` separa os dois regimes de vista. Sem `kind`, a entrada é uma vista de
 * EVENTO: uma entidade (`entity`), uma coluna de tempo (`timeField`) e o recorte
 * normalizado campo a campo. Com `kind: 'inventory'`, a entrada é uma vista de
 * CADASTRO: várias entidades (`entities`), nenhuma janela, nenhuma dimensão — o
 * único shape executável é `{"view":"inventory"}`, e quem o confere é
 * `validarInventario`.
 */
const ANALYSIS_VIEWS = deepFreeze({
  // "quantos achados críticos por dia?", "qual conector causa mais incidentes?"
  findings: {
    entity: 'mav.context.Findings',
    timeField: 'detectedAt',
    attributeSource: 'event.normalized',
    dimensions: {
      criticality: { path: 'criticality', domain: CRITICALITY_ORDER },
      status: { path: 'status', domain: ['NEW', 'SUPPRESSED', 'NOTIFIED'] },
      rule: { path: 'rule_ID', ref: { entity: 'mav.context.Rules', nameColumn: 'name' } },
      matrix: { path: 'matrix_ID', scopeKey: 'matrix', ref: { entity: 'mav.context.RuleMatrices', nameColumn: 'name' } },
      // Fonte e sistema NÃO são desnormalizados em Findings (ADR-0027): o
      // caminho passa por Events → Sources → Systems, e é o caminho que o
      // registry publica.
      source: { path: 'event.source_ID', scopeKey: 'source', ref: { entity: 'mav.context.Sources', nameColumn: 'destinationName' } },
      system: { path: 'event.source.system_ID', scopeKey: 'system', ref: { entity: 'mav.context.Systems', nameColumn: 'name' } },
      day: { path: 'detectedAt', bucket: 'day' },
    },
    metrics: { count: { expr: 'count(1)' } },
    scopePaths: { system: 'event.source.system_ID', source: 'event.source_ID', matrix: 'matrix_ID' },
  },

  // "quais jobs pioraram desde segunda?" = FAILED por dia/fonte, comparado.
  jobs: {
    entity: 'mav.context.Jobs',
    // `createdAt` e não `modifiedAt` por determinismo: `modifiedAt` se move a
    // cada transição de status, então a MESMA janela devolveria conjuntos
    // diferentes a cada consulta e uma linha migraria entre as séries
    // `current`/`previous` depois de a comparação já ter sido respondida.
    timeField: 'createdAt',
    dimensions: {
      kind: { path: 'kind', domain: ['SCAN', 'DIGEST', 'EXPORT', 'INGEST', 'RETENTION', 'ARCHIVE'] },
      status: { path: 'status', domain: ['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED'] },
      source: { path: 'source_ID', scopeKey: 'source', ref: { entity: 'mav.context.Sources', nameColumn: 'destinationName' } },
      matrix: { path: 'matrix_ID', scopeKey: 'matrix', ref: { entity: 'mav.context.RuleMatrices', nameColumn: 'name' } },
      day: { path: 'createdAt', bucket: 'day' },
    },
    metrics: { count: { expr: 'count(1)' }, avgAttempts: { expr: 'avg(attempts)' } },
    // Jobs não tem sistema próprio — chega-se a ele pela fonte (ADR-0027).
    scopePaths: { system: 'source.system_ID', source: 'source_ID', matrix: 'matrix_ID' },
  },

  // "quais sistemas/conectores/matrizes estão configurados?" — vista de CADASTRO
  // do recorte: sem período, sem filtro, sem agrupamento, métrica única `count`.
  // O que o executor devolve (`context-builder-scoped.js`, `inventario`) é o
  // TETO desta vista; o planner só aceita o shape mínimo (Diretiva 10).
  inventory: {
    kind: 'inventory',
    entities: ['mav.context.Systems', 'mav.context.Sources', 'mav.context.RuleMatrices'],
    dimensions: {},
    metrics: { count: { expr: 'count(1)' } },
    scopePaths: { system: 'ID', source: 'ID', matrix: 'ID' },
  },
});

/**
 * Retrato padrão: o que a conversa analisa quando a pergunta não pede recorte
 * ("como está?") e o que ela analisa quando o plano do modelo é imprestável.
 *
 * Já NORMALIZADO de propósito. `{view:'findings'}` puro obrigaria o executor a
 * defaultar `period`/`metrics` por conta própria — um SEGUNDO lugar para
 * defaultar e divergir — e faria o trace gravar um `plan` que não diz qual
 * janela produziu os números que o usuário leu.
 */
const DEFAULT_SPEC = deepFreeze({
  view: 'findings',
  period: { days: DEFAULT_PERIOD_DAYS },
  filters: [],
  groupBy: [],
  metrics: ['count'],
  limit: DEFAULT_LIMIT,
});

/** Chaves do vocabulário — lazy para o teste poder dublar o catálogo. */
let _atributos = null;
function atributosDoCatalogo() {
  if (!_atributos) _atributos = new Set(catalogFields().map((f) => f.key));
  return _atributos;
}
/** Hook de teste: recarrega o catálogo (dublagem do vocabulário). */
function _clearCatalog() { _atributos = null; }

/**
 * PARIDADE COM O EXECUTOR (a regra que este bloco inteiro existe para manter):
 * o planner só aceita o que o `context-builder-scoped` sabe EXECUTAR. Aceitar
 * mais é produzir um plano que afirma um recorte que nunca virou consulta — o
 * executor descarta o excedente lá na ponta, em silêncio, e o número que chega
 * ao modelo é o do escopo inteiro enquanto o chip da tela diz "filtrado por X".
 *
 * FILTRO (`context-builder-scoped.js`, `filtrosDoSpec`): `view.dimensions[campo]` é o
 * ÚNICO caminho de nome→coluna. Duas famílias de nome ficam de fora:
 *
 *   • chave do vocabulário (`actorId`, `ip`, `eventType`…) — mora dentro de
 *     `Events.normalized`, um LargeString JSON. Não há extração de JSON portável
 *     entre SQLite e HANA e, pior, **HANA não compara NCLOB em predicado**
 *     (lição registrada no repo: o `WHERE lob = ?` passa no teste com SQLite e
 *     só estoura em produção). Filtrar por atributo exigiria materializar linhas
 *     e contar no perímetro — a amostra virando base de cálculo, que a regra 2
 *     proíbe;
 *   • `day` — não é coluna, é um BUCKET derivado do timestamp (`bucket:'day'`).
 *     O executor sabe AGRUPAR por dia (`context-builder-scoped.js`, `serieDiaria`), mas não
 *     tem predicado para ele: a janela já é o `period`.
 *
 * AGRUPAMENTO (`context-builder-scoped.js`, `dimensoesDoSpec`): as dimensões declaradas, `day` incluído.
 */
function camposFiltraveis(vista) {
  const nomes = new Set();
  for (const [nome, campo] of Object.entries(vista.dimensions || {})) {
    if (campo && campo.bucket) continue;   // bucket agrupa, não filtra
    nomes.add(nome);
  }
  return nomes;
}

/** Nomes agrupáveis = as dimensões declaradas (inclui os buckets de tempo). */
function camposAgrupaveis(vista) {
  return new Set(Object.keys(vista.dimensions || {}));
}

/** Descritor do campo no registry da vista — a fonte da verdade do caminho. */
function campoDaVista(vista, nome) {
  if (vista.dimensions && Object.prototype.hasOwnProperty.call(vista.dimensions, nome)) {
    return vista.dimensions[nome];
  }
  return null;
}

/**
 * Por que este nome foi recusado — vira o `reason` da nota, e a nota é o que
 * permite ao assistente dizer "não consigo filtrar por usuário; segue o total
 * do escopo" em vez de apresentar o total como se o recorte tivesse valido.
 *
 * `null` = nome que não existe em lugar nenhum (invenção do modelo, ou campo de
 * outra vista): esse continua sendo `*_unknown`, porque a explicação ao usuário
 * é outra ("esse campo não existe" ≠ "esse campo existe mas não é consultável").
 */
function motivoDoCampoRecusado(vista, nome) {
  const campo = vista.dimensions && vista.dimensions[nome];
  if (campo && campo.bucket) return 'time_bucket';
  if (vista.attributeSource && atributosDoCatalogo().has(nome)) return 'vocabulary_attribute';
  return null;
}

/**
 * Valor de filtro aceitável: só ESCALAR. O modelo escreve `value` livremente, e
 * um objeto/array aninhado ali (`{"!=":"X"}`, `{"like":"%adm%"}`, `{">":10}`)
 * atravessaria o `FILTER_OPS` por dentro do valor e chegaria ao CQN como
 * operador que o registry recusa na porta da frente. Escalar é a única forma
 * que o executor sabe encaixar em `{coluna: valor}` / `{in: [...]}`.
 */
function ehEscalar(v) {
  const t = typeof v;
  if (t === 'string' || t === 'boolean') return true;
  return t === 'number' && Number.isFinite(v);   // NaN/Infinity viram NULL em SQL
}

// ── planAnalysis: o modelo PROPÕE ──────────────────────────────────────────


/**
 * Pergunta (JÁ pseudonimizada — P7) → `AnalysisSpec` CRU, ou `null`.
 *
 * `null` não é erro: é o sinal de "sem plano", que `validateSpec` traduz em
 * retrato padrão com `FALLBACK`. Por isso TUDO aqui está dentro do try — a
 * operação pode nem existir ainda no `model-policy`, o template pode faltar, o
 * modelo pode devolver prosa, a rede pode cair. Nenhum desses casos pode
 * impedir o usuário de receber a resposta do turno.
 *
 * @param {object} opts
 *   - tenant      tenant do turno (obrigatório — metering e RG são da IA-F0)
 *   - question    pergunta pseudonimizada
 *   - scopeNames  resumo legível do escopo da conversa (objeto ou string)
 *   - cds, db     handles do container do tenant, repassados ao `orchestrate`
 *   - usageOut    out-param OPCIONAL (mesmo molde do `dicionario` do redactor):
 *                 recebe `{promptTokens, completionTokens}` do planner, incluindo
 *                 uma retentativa quando ela ocorrer. O turno soma planner,
 *                 resposta e, no primeiro turno, título; sem este canal os tokens do planner
 *                 sumiriam do `ChatResult` e da aba Desempenho, que é justamente
 *                 a régua criada para vigiar o custo do plano (PLAN §6-R8). O
 *                 metering por operação continua separando as duas linhas.
 *   - geracoesOut out-param OPCIONAL, no molde de `usageOut`: recebe um item de
 *                 `AiTraces.generations` por chamada ao modelo — `OK`, `FILTERED` ou
 *                 `FAILED`, com par de prompt, identidade do modelo, consumo e
 *                 `requestId`. Portão (teto, capacidade desligada) não chama o
 *                 modelo e não empurra item. É o canal que deixa a linha do turno
 *                 dizer como o plano foi produzido mesmo quando ele degrada.
 *   - logger
 * @returns {Promise<object|null>}
 */
async function planAnalysis({ tenant, question, scopeNames, cds, db, usageOut = null, geracoesOut = null, logger = LOG }) {
  try {
    if (!tenant || typeof question !== 'string' || !question.trim()) return null;

    const tpl = promptRegistry.load(PLAN_PROMPT_ID, PLAN_PROMPT_VERSION);
    // Placeholders do template (`srv/ai/prompts/plan-analysis.v2.md`):
    // `{scope}` e `{question}` no bloco `# user`. Nome desconhecido fica
    // LITERAL no texto (prompt-registry.render) — nunca vaza valor errado.
    const escopo = (scopeNames && typeof scopeNames === 'object')
      ? JSON.stringify(scopeNames) : String(scopeNames ?? '');
    const system = tpl.system;
    const input = promptRegistry.render(tpl.user, { scope: escopo, question });

    const item = { operation: PLAN_OPERATION, promptId: PLAN_PROMPT_ID, promptVersion: PLAN_PROMPT_VERSION };
    const t0 = Date.now();
    let r;
    try {
      r = await orchestrate({
        tenant, operation: PLAN_OPERATION, input, system, cds,
        // `db` some da assinatura do `orchestrate` quando ele passa a abrir as
        // próprias transações curtas (PLAN §4.2). Repassar só quando o chamador
        // ainda o tem mantém este módulo válido nos dois regimes; argumento
        // ausente é ignorado pelo destino.
        ...(db ? { db } : {}),
        logger,
      });
    } catch (e) {
      const desfecho = desfechoDaChamada(e);
      if (geracoesOut && desfecho) geracoesOut.push(geracao({ ...item, erro: e, outcome: desfecho, durationMs: Date.now() - t0 }));
      throw e;   // o catch abaixo degrada para o retrato padrão, como sempre
    }
    if (geracoesOut) geracoesOut.push(geracao({ ...item, r, outcome: 'OK', durationMs: Date.now() - t0 }));
    if (usageOut && r && r.usage) {
      usageOut.promptTokens = Number(r.usage.promptTokens) || 0;
      usageOut.completionTokens = Number(r.usage.completionTokens) || 0;
    }
    const spec = extrairJson(r && r.content);
    if (!spec) logger.warn?.(`[ai] ${PLAN_OPERATION} devolveu conteúdo sem JSON de plano — retrato padrão`);
    return spec;
  } catch (e) {
    // Inclui o bloqueio por content filter no PLANNER: a pergunta segue para a
    // geração de resposta, que tem o próprio desfecho FILTERED (PLAN §4.4).
    logger.warn?.(`[ai] ${PLAN_OPERATION} falhou (${(e && e.message) || e}) — seguindo com o retrato padrão`);
    return null;
  }
}

// ── validateSpec: o perímetro DECIDE ───────────────────────────────────────

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Forma do pseudônimo (`<nome>_<10 hex>`) — só para explicar o vazio na nota. */
const RE_PSEUDONIMO = /^[A-Za-z][A-Za-z0-9]*_[0-9a-f]{10}$/;

function nota(notas, code, extra) { notas.push({ code, ...(extra || {}) }); }

function inteiroDe(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Dias pedidos, em qualquer das formas que o modelo costuma produzir. */
function diasDe(p) {
  if (p == null) return null;
  if (typeof p === 'number' || typeof p === 'string') return inteiroDe(p);
  if (typeof p !== 'object') return null;
  for (const k of ['days', 'lastDays', 'windowDays', 'dias']) {
    if (p[k] != null) return inteiroDe(p[k]);
  }
  for (const k of ['hours', 'lastHours', 'horas']) {
    // Janela ancorada no DIA UTC (PLAN §3.5-e): "últimas 48h" vira 2 dias.
    const h = inteiroDe(p[k]);
    if (h != null) return Math.max(1, Math.ceil(h / 24));
  }
  return null;
}

function normalizarPeriodo(bruto, maxDays, notas) {
  const padrao = Math.min(DEFAULT_PERIOD_DAYS, maxDays);
  const pedido = diasDe(bruto);
  if (pedido == null || pedido <= 0) return { days: padrao };
  if (pedido > maxDays) {
    nota(notas, 'period_clamped', { requestedDays: pedido, appliedDays: maxDays });
    return { days: maxDays };
  }
  return { days: pedido };
}

/** O modelo pede comparação de muitas formas; aqui só interessa se pediu. */
function pediuComparacao(v) {
  if (v === true) return true;
  if (typeof v === 'string') return ['previous', 'preceding', 'prior', 'anterior', 'true', 'yes'].includes(v.trim().toLowerCase());
  return !!(v && typeof v === 'object' && Object.keys(v).length > 0);
}

/**
 * Dicionário do turno INVERTIDO (pseudônimo → bruto). Aceita Map ou objeto.
 * Colisão de pseudônimo entre dois valores brutos é teoricamente possível
 * (HMAC truncado em 10 hex) — nesse caso vence o último, e o efeito é um filtro
 * que devolve o conjunto errado, nunca um vazamento: o bruto já era do tenant.
 */
function inverterDicionario(turnDict) {
  const inv = new Map();
  if (!turnDict) return inv;
  const pares = (typeof turnDict.entries === 'function') ? turnDict.entries() : Object.entries(turnDict);
  for (const [bruto, pseudo] of pares) if (typeof pseudo === 'string') inv.set(pseudo, bruto);
  return inv;
}

/**
 * Lookup determinístico `nome → ID`, tenant-scoped pelo próprio handle.
 *
 * Comparação EXATA de propósito: casamento aproximado ("LGPD" → "Matriz LGPD")
 * é chute, e um chute aqui muda silenciosamente sobre o que o usuário está
 * sendo informado. Nome que não bate exatamente vira nota — o ADR-0038 r.6 diz
 * "nunca chute", e é isto.
 *
 * @returns {(ref: object, nome: string) => Promise<{status:'ok'|'not_found'|'ambiguous', id?: string}>}
 */
function makeRefLookup(db, cds) {
  if (!db || !cds || !cds.ql) return null;
  const { SELECT } = cds.ql;
  return async function lookupRef(ref, nome) {
    const alvo = String(nome).trim();
    if (!alvo || !ref || !ref.entity) return { status: 'not_found' };
    const linhas = await db.run(SELECT.from(ref.entity).columns('ID').where({ [ref.nameColumn]: alvo }).limit(2));
    const achadas = Array.isArray(linhas) ? linhas : (linhas ? [linhas] : []);
    if (achadas.length === 0) return { status: 'not_found' };
    if (achadas.length > 1) return { status: 'ambiguous' };   // nome repetido: nota, nunca o primeiro
    return { status: 'ok', id: achadas[0].ID };
  };
}

/**
 * Um valor de filtro: des-pseudonimiza, normaliza domínio fechado e resolve
 * referência por nome. Devolve `{ valor, resolvido }` sempre — o valor
 * irresolvível segue LITERAL de propósito (ver `filter_ref_unresolved` abaixo).
 *
 * `resolvido: false` marca o valor que NÃO corresponde a nada real (pseudônimo
 * de outro turno, valor fora do domínio fechado, nome sem correspondência ou
 * ambíguo). O chamador precisa desse sinal porque o efeito do literal depende do
 * OPERADOR: em `eq`/`in` ele devolve vazio (fim seguro, e a nota explica o
 * vazio), mas em `ne` ele devolve TUDO — a exclusão de algo que não existe não
 * exclui nada, e o plano ficaria afirmando um recorte inerte sobre o total do
 * escopo. Ver a guarda `filter_op_inert` em `normalizarFiltros`.
 */
async function resolverValor(bruto, campo, { invDict, lookupRef, notas, field }) {
  let v = bruto;
  if (typeof v === 'string') {
    // Des-pseudonimização (PLAN §3.5-d): o planner recebeu a pergunta
    // pseudonimizada, então um filtro por pessoa volta com o pseudônimo.
    if (invDict.has(v)) {
      v = invDict.get(v);
    } else if (RE_PSEUDONIMO.test(v)) {
      // Pseudônimo que não é deste turno: filtra por igualdade literal e
      // devolve vazio — a nota existe para o assistente explicar o vazio em
      // vez de o usuário concluir que não há dado.
      nota(notas, 'pseudonym_unresolved', { field, value: v });
      return { valor: v, resolvido: false };
    }
  }

  if (campo.domain && typeof v === 'string') {
    const alvo = v.trim().toUpperCase();
    if (campo.domain.includes(alvo)) return { valor: alvo, resolvido: true };
    nota(notas, 'filter_value_unknown', { field, value: String(v) });
    return { valor: v, resolvido: false };
  }

  if (campo.ref && typeof v === 'string' && !RE_UUID.test(v)) {
    if (!lookupRef) {
      nota(notas, 'filter_ref_unresolved', { field, name: v, reason: 'lookup indisponível' });
      return { valor: v, resolvido: false };
    }
    const achado = await lookupRef(campo.ref, v);
    if (achado.status === 'ok') return { valor: achado.id, resolvedFrom: v, resolvido: true };
    // Descartar o filtro irresolvível devolveria o retrato do tenant INTEIRO
    // como se fosse o da matriz/fonte pedida — plausível e errado. Mantê-lo
    // literal devolve vazio, e a nota diz por quê.
    nota(notas, achado.status === 'ambiguous' ? 'filter_ref_ambiguous' : 'filter_ref_not_found', { field, name: v });
    return { valor: v, resolvido: false };
  }

  return { valor: v, resolvido: true };
}

/** Filtros do spec → filtros aplicáveis, com todas as guardas de campo/valor. */
async function normalizarFiltros(brutos, vista, ctx) {
  const { scope, notas } = ctx;
  const campos = camposFiltraveis(vista);
  const out = [];
  const lista = Array.isArray(brutos) ? brutos : (brutos && typeof brutos === 'object' ? [brutos] : []);

  for (let i = 0; i < lista.length; i += 1) {
    const f = lista[i];
    if (!f || typeof f !== 'object') continue;
    const field = String(f.field ?? f.dimension ?? f.name ?? '').trim();
    if (!campos.has(field)) {
      // Clamp: campo que o executor não sabe filtrar é DESCARTADO e o plano
      // segue (PLAN §3.5-b). É a guarda que impede o modelo de inventar coluna
      // — a mutação M5 da bateria remove exatamente este `if`. A nota TIPADA
      // separa "não existe" de "existe e não é filtrável": sem essa distinção,
      // um pedido por `actorId` saía como plano PLANNED sem nota nenhuma e a
      // resposta citava o total do escopo como se fosse o total daquela pessoa.
      const motivo = motivoDoCampoRecusado(vista, field);
      if (motivo) nota(notas, 'filter_field_not_filterable', { field, reason: motivo });
      else nota(notas, 'filter_field_unknown', { field: field || String(f.field ?? '') });
      continue;
    }
    const campo = campoDaVista(vista, field);

    // Operador AUSENTE não é operador desconhecido: sem `op`, o padrão é `eq`
    // (ou `in`, se o modelo já mandou uma lista). Só string PRESENTE e fora do
    // registry descarta — e descarta, nunca converte (ver `FILTER_OPS`).
    const opInformado = f.op ?? f.operator;
    const temLista = Array.isArray(f.values) || Array.isArray(f.value);
    const opBruto = (opInformado == null || String(opInformado).trim() === '')
      ? (temLista ? 'in' : 'eq')
      : String(opInformado).trim().toLowerCase();
    if (!FILTER_OPS.includes(opBruto)) {
      nota(notas, 'filter_op_unknown', { field, op: opBruto });
      continue;
    }

    const brutosValor = Array.isArray(f.values) ? f.values
      : (Array.isArray(f.value) ? f.value : [f.value ?? f.values]);
    const valores = [];
    let valorInvalido = false;
    let algumIrresolvido = false;
    for (const bv of brutosValor) {
      if (bv == null) continue;
      if (!ehEscalar(bv)) {
        // O filtro INTEIRO cai: aproveitar os outros valores da lista aplicaria
        // um recorte MENOR que o pedido e o plano continuaria afirmando o
        // recorte cheio.
        nota(notas, 'filter_value_invalid', { field, valueType: Array.isArray(bv) ? 'array' : typeof bv });
        valorInvalido = true;
        break;
      }
      const { valor, resolvido } = await resolverValor(bv, campo, { ...ctx, field });
      if (resolvido === false) algumIrresolvido = true;
      valores.push(valor);
    }
    if (valorInvalido) continue;
    if (valores.length === 0) { nota(notas, 'filter_without_value', { field }); continue; }

    let op = opBruto;
    if (op === 'ne' && algumIrresolvido) {
      // Exclusão INERTE: `ne <valor que não existe>` casa TODAS as linhas. Em
      // `eq`/`in` o valor irresolvível é mantido literal de propósito (devolve
      // vazio, e a nota explica o vazio); aqui o mesmo literal faria o oposto —
      // devolveria o total do escopo com o plano afirmando "exceto X". Filtro
      // que não recorta nada não pode aparecer como recorte.
      nota(notas, 'filter_op_inert', { field, op, reason: 'unresolved_value' });
      continue;
    }
    if (op === 'ne' && valores.length > 1) {
      // `ne` com vários valores não tem forma executável: o executor monta um
      // único `!=`. Ficar com o primeiro excluiria MENOS do que foi pedido, e
      // promover para `in` inverteria o predicado (excluir A e B viraria
      // "somente A ou B"). Descartar alarga o recorte de forma VISÍVEL na nota.
      nota(notas, 'filter_op_unsupported', { field, op, reason: 'multiple_values' });
      continue;
    }
    if (op === 'eq' && valores.length > 1) {
      // Único alargamento permitido, e ainda assim anotado: `eq` com lista é
      // "um destes" (o executor guardaria só o primeiro valor e responderia
      // sobre um recorte mais estreito que o do chip). `in` preserva a
      // intenção; a nota impede que a troca seja silenciosa.
      nota(notas, 'filter_op_widened', { field, from: 'eq', to: 'in', values: valores.length });
      op = 'in';
    }

    const filtro = op === 'in'
      ? { field, op: 'in', values: valores, path: campo.path }
      : { field, op, value: valores[0], path: campo.path };

    // Interseção com o TETO (P3b/PLAN §3.5-c): o filtro que aponta para fora do
    // escopo da conversa NÃO é corrigido nem removido — ele é ANDado com o
    // teto, e o AND devolve vazio. Corrigi-lo responderia outra pergunta;
    // removê-lo alargaria o recorte. A nota é o que permite ao assistente
    // dizer "fora do escopo desta conversa".
    const chaveEscopo = campo.scopeKey;
    if (chaveEscopo && scope && scope[chaveEscopo]) {
      const teto = String(scope[chaveEscopo]);
      const pedidos = filtro.op === 'in' ? filtro.values.map(String) : [String(filtro.value)];
      // Em `ne` a contradição é a INVERSA: excluir justamente o único valor que
      // o teto admite esvazia o AND. É a mesma leitura do executor (`context-builder-scoped.js`, `notasDeConflito`).
      const contraditorio = filtro.op === 'ne' ? pedidos.includes(teto) : !pedidos.includes(teto);
      if (contraditorio) nota(notas, 'filter_out_of_scope', { field, scopeKey: chaveEscopo });
    }

    out.push(filtro);
    if (out.length >= MAX_FILTERS) {
      if (i < lista.length - 1) nota(notas, 'filters_truncated', { max: MAX_FILTERS });
      break;
    }
  }
  return out;
}

function normalizarGroupBy(bruto, vista, notas) {
  const campos = camposAgrupaveis(vista);
  const lista = Array.isArray(bruto) ? bruto : (typeof bruto === 'string' ? [bruto] : []);
  const out = [];
  for (const g of lista) {
    const nome = String(g && (g.field ?? g.dimension ?? g) || '').trim();
    if (!campos.has(nome)) {
      // Mesma distinção do filtro: chave do vocabulário é nome REAL que o
      // executor não consegue agregar (cardinalidade de evento dentro de um
      // JSON — ver `camposFiltraveis`), e o usuário merece essa explicação em
      // vez de "campo desconhecido". O executor recusa igual, com
      // `dimension_not_aggregable`, e voltaria para as dimensões DEFAULT da
      // vista — com o plano afirmando o agrupamento que não houve.
      const motivo = motivoDoCampoRecusado(vista, nome);
      if (motivo) nota(notas, 'group_field_not_aggregable', { field: nome, reason: motivo });
      else nota(notas, 'group_field_unknown', { field: nome });
      continue;
    }
    if (out.some((x) => x.field === nome)) continue;
    if (out.length >= MAX_GROUP_BY) { nota(notas, 'groups_truncated', { max: MAX_GROUP_BY }); break; }
    const campo = campoDaVista(vista, nome);
    out.push({
      field: nome, path: campo.path,
      ...(campo.bucket ? { bucket: campo.bucket } : {}),
    });
  }
  return out;
}

function normalizarMetricas(bruto, vista, notas) {
  const disponiveis = Object.keys(vista.metrics || {});
  const lista = Array.isArray(bruto) ? bruto : (typeof bruto === 'string' ? [bruto] : []);
  const out = [];
  for (const m of lista) {
    const nome = String(m && (m.metric ?? m.name ?? m) || '').trim();
    if (!disponiveis.includes(nome)) { nota(notas, 'metric_unknown', { metric: nome }); continue; }
    if (!out.includes(nome)) out.push(nome);
  }
  // `count` sempre existe em toda vista: métrica nenhuma sobreviver não pode
  // produzir uma consulta sem número nenhum para o modelo citar.
  return out.length ? out : ['count'];
}

/**
 * `orderBy` NÃO EXISTE do lado do executor, e por isso não sai daqui.
 *
 * A ordenação é fixa nos dois lugares que produzem linha: a agregação lê o
 * grupo INTEIRO (`context-builder-scoped.js`, `agrupar`, sem `ORDER BY` — cardinalidade
 * de catálogo) e os exemplos saem sempre por `detectedAt desc, ID asc` (`context-builder-scoped.js`, `exemplos`),
 * de propósito, para que o modelo não os leia como ranking. Nada consome
 * `spec.orderBy` — `context.analysis` sequer tem a chave.
 *
 * Deixá-lo entrar no plano aplicado criava CAMPO MORTO com aparência de
 * recorte: virava chip "ordenado por count desc" na tela e linha no trace,
 * afirmando um critério que nenhuma consulta honrou. Optamos por DESCARTAR com
 * nota (em vez de clampar) porque não há nada a que clampar: não existe grau
 * de ordenação parcialmente executado. A nota preserva a intenção do modelo no
 * trace e diz ao assistente que o "top N" pedido foi respondido pela contagem.
 */
function descartarOrderBy(bruto, notas) {
  if (bruto == null || bruto === '' || bruto === false) return;
  const nome = String((bruto && typeof bruto === 'object' ? (bruto.metric ?? bruto.field ?? '') : bruto) ?? '').trim();
  nota(notas, 'order_by_not_executed', nome ? { metric: nome } : undefined);
}

/**
 * Guarda de teto por vista: a conversa escopada só pode ser respondida por uma
 * vista que saiba expressar TODAS as chaves do escopo. Impede o vazamento em
 * que uma vista sem caminho para "sistema" responderia o tenant inteiro dentro
 * de uma conversa que o usuário abriu para UM sistema.
 */
function vistaHonraOTeto(vista, scope) {
  const caminhos = vista.scopePaths || {};
  return Object.keys(scope || {})
    .filter((k) => scope[k])
    .every((k) => !!caminhos[k]);
}

/** Escopo normalizado: só as chaves realmente preenchidas. */
function normalizarEscopo(scope) {
  const out = {};
  for (const k of ['system', 'source', 'matrix']) {
    if (scope && scope[k]) out[k] = String(scope[k]);
  }
  return out;
}

/**
 * Retrato padrão APLICÁVEL: o `DEFAULT_SPEC` mais o teto e as notas do turno.
 * O escopo entra sempre — teto não é opcional, nem no fallback.
 */
function retratoPadrao(vista, scope, notas, maxDays, maxRows) {
  return {
    ...DEFAULT_SPEC,
    period: { days: Math.min(DEFAULT_PERIOD_DAYS, maxDays) },
    filters: [],
    groupBy: [],
    metrics: ['count'],
    limit: Math.min(DEFAULT_LIMIT, maxRows),
    entity: vista.entity,
    timeField: vista.timeField,
    scope: normalizarEscopo(scope),
    scopePaths: { ...vista.scopePaths },
    notes: notas,
  };
}

/**
 * Campos que a vista de cadastro NÃO sabe executar, com os apelidos que o modelo
 * costuma escrever para a comparação. Cada um presente no spec vira uma nota
 * própria: o usuário precisa saber QUAL recorte ficou de fora.
 */
const RECORTES_DO_INVENTARIO = Object.freeze([
  'period', 'comparisonPeriod', 'comparison', 'compareTo', 'filters', 'groupBy', 'orderBy',
]);

/**
 * Recorte realmente PEDIDO. `filters: []` e `groupBy: []` são o shape mínimo
 * escrito por extenso — anotá-los como descarte faria a resposta declarar uma
 * lacuna que a pergunta nunca abriu.
 */
function recorteInformado(v) {
  if (v == null || v === '' || v === false) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

/** `count` é a única métrica da vista: pedir só ela não é recorte descartado. */
function metricaAlemDeCount(bruto) {
  if (!recorteInformado(bruto)) return false;
  const lista = Array.isArray(bruto) ? bruto : [bruto];
  return lista.some((m) => String(m && (m.metric ?? m.name ?? m) || '').trim().toLowerCase() !== 'count');
}

/**
 * A vista de CADASTRO ("o que existe configurado aqui?") tem UM shape
 * executável: `{"view":"inventory"}`. O executor lê as três coleções de catálogo
 * sob o teto do escopo e conta — não há janela, dimensão nem métrica alternativa
 * do outro lado.
 *
 * Por isso todo recorte pedido junto ("os sistemas criados este mês", "só as
 * matrizes ativas") é DESCARTADO com nota tipada, uma por campo. É a mesma regra
 * do filtro e do operador, pelo mesmo motivo: aceitar `period` e ignorá-lo
 * gravaria no trace — e no chip da tela — uma janela que nenhuma consulta usou,
 * e a resposta citaria o cadastro INTEIRO como se fosse o do mês. A nota alarga
 * o recorte de forma visível, e o `chat-scoped` obriga a resposta a declarar
 * a lacuna antes do número.
 *
 * `period` fica FORA do plano aplicado, e não zerado: o chip de período da tela
 * nasce da presença da chave, e uma janela declarada seria recorte fantasma.
 */
function validarInventario(spec, vista, scope, notas, tetoLinhas) {
  for (const campo of RECORTES_DO_INVENTARIO) {
    if (recorteInformado(spec[campo])) nota(notas, 'inventory_cut_unsupported', { field: campo });
  }
  if (metricaAlemDeCount(spec.metrics)) nota(notas, 'inventory_cut_unsupported', { field: 'metrics' });

  return {
    applied: {
      view: INVENTORY_VIEW,
      // Três coleções de uma vez: `entities` no plural, porque `entity` no
      // singular descreveria menos do que roda.
      entities: vista.entities,
      filters: [],
      groupBy: [],
      metrics: ['count'],
      limit: Math.min(INVENTORY_MAX_ROWS, tetoLinhas),
      scope: normalizarEscopo(scope),
      scopePaths: { ...vista.scopePaths },
      notes: notas,
    },
    outcome: ANALYSIS_OUTCOMES.PLANNED,
  };
}

/**
 * Spec cru → spec APLICÁVEL + desfecho. Esta função é a fronteira de segurança
 * do planner; abaixo dela nada do modelo sobrevive sem estar declarado no
 * registry.
 *
 * É `async` porque a resolução de referência por NOME (PLAN §3.5-d) é um
 * lookup no banco — injetado por `lookupRef` para o módulo continuar testável
 * sem I/O. Sem o lookup, nome vira nota; nunca chute.
 *
 * @param {object|null} spec  saída de `planAnalysis` (pode ser null)
 * @param {object} opts
 *   - scope     TETO da conversa `{system?, source?, matrix?}` (ADR-0038 r.1)
 *   - turnDict  dicionário do turno (Map bruto→pseudônimo) do redactor
 *   - views     registry de vistas (injetável no teste)
 *   - maxDays / maxRows  tetos duros (knobs `AI_CHAT_SPEC_MAX_*`)
 *   - lookupRef resolução `nome → ID` (de `makeRefLookup`)
 * @returns {Promise<{applied: object, outcome: 'PLANNED'|'DEFAULT'|'FALLBACK'}>}
 */
async function validateSpec(spec, {
  scope = {}, turnDict = null, views = ANALYSIS_VIEWS,
  maxDays = SPEC_MAX_DAYS, maxRows = SPEC_MAX_ROWS, lookupRef = null,
} = {}) {
  const notas = [];
  const vistaPadrao = views.findings || ANALYSIS_VIEWS.findings;
  const tetoDias = Math.max(1, inteiroDe(maxDays) || SPEC_MAX_DAYS);
  const tetoLinhas = Math.max(1, inteiroDe(maxRows) || SPEC_MAX_ROWS);

  try {
    const nomeVista = spec && typeof spec === 'object' ? String(spec.view ?? spec.entity ?? '').trim() : '';
    const vista = nomeVista && Object.prototype.hasOwnProperty.call(views, nomeVista) ? views[nomeVista] : null;

    // Plano inteiro inválido — null, não-objeto, vista fora da allowlist.
    if (!vista) {
      if (spec) nota(notas, 'view_unknown', { view: nomeVista || null });
      return {
        applied: retratoPadrao(vistaPadrao, scope, notas, tetoDias, tetoLinhas),
        outcome: ANALYSIS_OUTCOMES.FALLBACK,
      };
    }
    // Vista que não sabe expressar o teto não responde conversa escopada.
    if (!vistaHonraOTeto(vista, scope)) {
      nota(notas, 'view_cannot_honor_scope', { view: nomeVista });
      return {
        applied: retratoPadrao(vistaPadrao, scope, notas, tetoDias, tetoLinhas),
        outcome: ANALYSIS_OUTCOMES.FALLBACK,
      };
    }
    // Vista de CADASTRO: o recorte não é normalizado, é descartado com nota —
    // o executor só sabe rodar o shape mínimo desta vista (ver
    // `validarInventario`).
    if (vista.kind === INVENTORY_VIEW) return validarInventario(spec, vista, scope, notas, tetoLinhas);

    const invDict = inverterDicionario(turnDict);
    const period = normalizarPeriodo(spec.period, tetoDias, notas);
    const filters = await normalizarFiltros(spec.filters, vista, { scope, invDict, lookupRef, notas });
    const groupBy = normalizarGroupBy(spec.groupBy, vista, notas);
    const metrics = normalizarMetricas(spec.metrics, vista, notas);
    descartarOrderBy(spec.orderBy, notas);

    const limitePedido = inteiroDe(spec.limit);
    let limit = Math.min(DEFAULT_LIMIT, tetoLinhas);
    if (limitePedido != null && limitePedido > 0) {
      limit = Math.min(limitePedido, tetoLinhas);
      if (limitePedido > tetoLinhas) nota(notas, 'limit_clamped', { requestedRows: limitePedido, appliedRows: tetoLinhas });
    }

    // Comparação é SEMPRE a janela imediatamente anterior e do MESMO tamanho:
    // comparar 7 dias contra 30 produziria um delta que mede o tamanho da
    // janela, não a evolução — e o texto diria "aumento de 300%" com convicção.
    const comparisonPeriod = pediuComparacao(spec.comparisonPeriod ?? spec.comparison ?? spec.compareTo)
      ? { days: period.days } : null;

    const applied = {
      view: nomeVista,
      entity: vista.entity,
      timeField: vista.timeField,
      period,
      ...(comparisonPeriod ? { comparisonPeriod } : {}),
      filters,
      groupBy,
      metrics,
      limit,
      // O TETO viaja DENTRO do plano aplicado: o executor ANDa `scope` (pelos
      // `scopePaths`) em toda consulta, e o trace mostra o teto que valeu. É o
      // AND que a mutação M6 remove — sem ele, um filtro de outro sistema
      // deixaria de devolver vazio e passaria a devolver dado de fora do
      // escopo declarado da conversa.
      scope: normalizarEscopo(scope),
      scopePaths: { ...vista.scopePaths },
      notes: notas,
    };

    // Sem recorte analítico = o retrato padrão que a pergunta "como está?"
    // pede — desfecho DEFAULT, e a UI não mostra chips de análise que não houve.
    // `orderBy` saiu desta conta junto com o campo: um plano cujo único
    // "recorte" era a ordenação descartada marcaria PLANNED e acenderia os
    // chips "Análise aplicada" sobre um retrato padrão.
    const temRecorte = filters.length > 0 || groupBy.length > 0 || !!comparisonPeriod
      || period.days !== Math.min(DEFAULT_PERIOD_DAYS, tetoDias)
      || metrics.length !== 1 || metrics[0] !== 'count' || nomeVista !== 'findings';

    return { applied, outcome: temRecorte ? ANALYSIS_OUTCOMES.PLANNED : ANALYSIS_OUTCOMES.DEFAULT };
  } catch (e) {
    // Nenhuma exceção escapa: o turno responde com o retrato padrão e a
    // degradação fica no trace. Um planner que derruba a conversa é pior que
    // um planner ausente (PLAN §3.7 — "planner obrigatório" foi rejeitado).
    nota(notas, 'validation_failed', { detail: String((e && e.message) || e).slice(0, 200) });
    return {
      applied: retratoPadrao(vistaPadrao, scope, notas, tetoDias, tetoLinhas),
      outcome: ANALYSIS_OUTCOMES.FALLBACK,
    };
  }
}

module.exports = {
  planAnalysis, validateSpec, makeRefLookup,
  ANALYSIS_VIEWS, DEFAULT_SPEC, ANALYSIS_OUTCOMES, FILTER_OPS,
  camposFiltraveis, camposAgrupaveis, campoDaVista,
  atributosDoCatalogo, inverterDicionario,
  PLAN_OPERATION,
  SPEC_MAX_DAYS, SPEC_MAX_ROWS, DEFAULT_PERIOD_DAYS,
};
