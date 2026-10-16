'use strict';

/**
 * context-builder-scoped.js — `AnalysisSpec` validado → CONTEXTO DO RECORTE
 * (PLAN_CTX_IA_CONVERSA §4.3b, §3.5-e/f; ADR-0038 r.6: "o modelo propõe a
 * análise; o perímetro decide e executa").
 *
 * Irmão do `context-builder.js` (contexto de UM achado) e com as mesmas três
 * propriedades — determinismo, allowlist estrutural e teto explícito —, mas
 * respondendo a outra pergunta: "como está ESTE recorte, nesta janela?".
 *
 * ── As duas regras que governam tudo aqui ──────────────────────────────────
 *
 *  1. **AGREGADO é a fonte das conclusões.** Todo número do contexto vem de
 *     consulta agregada NO BANCO (COUNT/GROUP BY em CQN). `comparisonPeriod`
 *     é a MESMA consulta na janela deslocada; as séries chegam rotuladas
 *     `current`/`previous` e o delta é calculado AQUI, no perímetro — nunca
 *     pelo modelo, que erra aritmética em silêncio e com convicção.
 *
 *  2. **LINHA é EXEMPLO.** As top-K linhas compactas vivem sob `examples`, e
 *     sob nenhum nome que sugira completude (`rows`, `findings`, `items` na
 *     raiz). Com milhões de achados, pedir ao modelo que raciocine sobre uma
 *     amostra de 10 produz "existem 10 falhas" — o defeito clássico. Por isso
 *     **toda lista truncada declara o universo** (`{shown, total}`): a defesa
 *     está na ESTRUTURA do contexto, não só na instrução do prompt, que é o
 *     lugar onde ela pode ser ignorada.
 *
 * ── CONTRATO: `context.analysis` é o que DE FATO virou consulta ────────────
 *
 * O executor é a FONTE DA VERDADE do que foi analisado. O bloco
 * `context.analysis` não repete o spec do planner: ele descreve a consulta que
 * realmente rodou, depois de toda re-validação, clamp e descarte deste módulo.
 * É ele que o handler persiste em `AiTraces.plan` e devolve em
 * `ChatResult.plan` — use `executedPlan(context)`, que é o nome estável desta
 * fronteira. **Nunca o spec do planner**: enquanto a tela e o trace afirmavam o
 * PEDIDO enquanto o banco respondia o EXECUTADO, um agrupamento descartado aqui
 * continuava aparecendo como chip "Análise aplicada", e o produto respondia com
 * convicção a uma pergunta diferente da que foi feita. Com o bloco vindo daqui,
 * divergência entre tela e consulta deixa de ser representável.
 *
 * O bloco declara, sempre e só, o efetivo:
 *
 *   `view` / `entity` / `timeField`  a vista e a coluna de tempo que rodaram
 *   `period`      janela EXECUTADA: `{days, from, to, partialDay}` — `to` é
 *                 EXCLUSIVO e é o instante do turno; `partialDay` é o dia UTC
 *                 que entra INCOMPLETO (null quando a janela fecha em dia cheio)
 *   `comparison`  a janela anterior, no mesmo formato, ou `null`
 *   `scope`       o TETO que foi ANDado em TODA consulta (só as dimensões que
 *                 esta vista sabe expressar — o resto vira nota)
 *   `filters`     só os que viraram cláusula CQN: `{field, path, op, value|values}`
 *                 e, para campo de catálogo, o `label`/`labels` AO LADO do valor
 *   `groupBy`     só as dimensões que viraram GROUP BY, `{field, path}` (`day`
 *                 é a série por faixa de dia e traz `bucket: 'day'`)
 *   `metrics`     só as que viraram coluna agregada (`count` sempre)
 *   `limit`       linhas de exemplo REALMENTE lidas (o teto do produto vence o
 *                 do plano: nenhum plano compra mais linhas)
 *   `notes`       o que foi DESCARTADO, do plano e daqui — ver abaixo
 *
 * ── CONTRATO: `notes` é a lista do que NÃO foi aplicado ────────────────────
 *
 * Uma lista só, semeada com as notas do PLANO (`spec.notes`) e completada com
 * as do executor. É o MESMO array em `context.notes` (onde o modelo a lê, e a
 * regra do `chat-scoped` o obriga a declarar a lacuna antes do número) e em
 * `context.analysis.notes` (onde o trace a persiste): uma referência só, para
 * que as duas leituras não possam divergir. Os códigos são disjuntos entre as
 * duas camadas de propósito — `filter_field_unknown`/`filter_out_of_scope` são
 * do planner, `filter_field_not_allowed`/`filter_outside_scope` são daqui —, e
 * é por eles que a auditoria sabe onde o recorte morreu.
 *
 * ── O que este módulo NÃO faz ──────────────────────────────────────────────
 *
 *  • Não planeja: recebe o spec JÁ validado pelo `analysis-planner.js`
 *    (allowlist, clamps, des-pseudonimização de valores, resolução name→ID).
 *    Ainda assim RE-APLICA o escopo e RE-VALIDA todo campo contra o registry
 *    local — defesa em profundidade contra plano de LLM (ver `DIMENSOES`).
 *  • Não pseudonimiza: o `contextHash` é calculado ANTES da redação, como no
 *    irmão (o hash é da EVIDÊNCIA, não do salt do tenant).
 *  • Não decide erro de escopo: devolve `scopeNames` com o que existe e uma
 *    nota; quem levanta `ai_scope_not_found` é o handler, ANTES de gerar.
 *
 * ── Medições que desenharam este arquivo (2026-09-03, SQLite/@cap-js ^3) ────
 *
 *  M1. `where({ detectedAt: { '>=': a, '<': b } })` — objeto com DOIS
 *      operadores na MESMA chave — devolveu a TABELA INTEIRA (3 de 3 linhas,
 *      esperado 1): o predicado é descartado em silêncio. A forma correta,
 *      medida, é uma cláusula por objeto encadeada com `.and()`. Toda janela
 *      deste módulo passa por `comClausulas` por causa disso — janela que não
 *      filtra é o pior defeito possível aqui (o número sai errado e plausível).
 *  M2. Caminho de associação FUNCIONA em `where` e em `groupBy`, com 1 e 2
 *      saltos: `event.source_ID` e `event.source.system_ID` — é assim que o
 *      escopo por conector/sistema compõe sem desnormalizar `Findings`.
 *  M3. `substring(detectedAt,1,10)` devolveu `"026-09-01T"` (a base do índice
 *      não é a do SQL) e em HANA dependeria de conversão implícita de
 *      TIMESTAMP → string. Por isso a série diária NÃO usa função de data:
 *      é um COUNT por FAIXA de dia, comparação de ISO — a mesma forma já
 *      provada no `context-builder.js`.
 */

const { canonical, hashOf } = require('./context-builder');
const { catalogFields } = require('../rule-attributes');
const { readPositiveIntEnv } = require('../destinations');

// ── Knobs (PLAN §4.9; registrados em docs/runtime/ENVIRONMENT_PARAMS.md) ────
const CONTEXT_MAX_FINDINGS = readPositiveIntEnv('AI_CHAT_CONTEXT_MAX_FINDINGS', 10);
const FINDING_ATTRS = readPositiveIntEnv('AI_CHAT_FINDING_ATTRS', 8);
const SPEC_MAX_DAYS = readPositiveIntEnv('AI_CHAT_SPEC_MAX_DAYS', 90);
const SPEC_MAX_ROWS = readPositiveIntEnv('AI_CHAT_SPEC_MAX_ROWS', 50);

// ── Constantes CONGELADAS: entram no contexto e, portanto, no hash. Se
// virassem env, dois ambientes produziriam hashes diferentes para a mesma
// evidência (mesmo raciocínio do `HISTORY_DAYS` do irmão). ────────────────────
const DEFAULT_PERIOD_DAYS = 30;   // plano sem período → retrato de 30 dias, DECLARADO em `analysis.period`
const MAX_BUCKETS = 10;           // faixas por dimensão no contexto (o universo vai junto)
const TOP_RULES_SHOWN = 5;        // "top 5 de N regras distintas" (§3.5-e)
const MAX_DAY_BUCKETS = 14;       // teto da série diária — ver `serieDiaria`
const MAX_DIMENSIONS = 3;         // agrupamentos por turno (cada um custa 1-2 consultas)
const MAX_IN_VALUES = 20;         // valores por filtro `in`
const INVENTORY_VIEW = 'inventory';   // a vista de CADASTRO — ver `inventario`
const INVENTORY_MAX_ROWS = 50;        // linhas POR COLEÇÃO do inventário (o universo vai junto, em `aggregates`)
const DIA_MS = 24 * 3600e3;

/**
 * Chave do bloco de IDs citáveis. MAIÚSCULA de propósito: é marcador de
 * protocolo com o modelo (o prompt `chat-scoped` cita `CITABLE_IDS` pelo
 * nome), não um campo de dado.
 */
const CITABLE_KEY = 'CITABLE_IDS';

const ENT = Object.freeze({
  FINDINGS: 'mav.context.Findings',
  JOBS: 'mav.context.Jobs',
  EVENTS: 'mav.context.Events',
  RULES: 'mav.context.Rules',
  MATRICES: 'mav.context.RuleMatrices',
  SOURCES: 'mav.context.Sources',
  SYSTEMS: 'mav.context.Systems',
});

/**
 * Rótulo humano de cada entidade de catálogo.
 *
 * `Sources` entra com `destinationName` porque **`Sources` NÃO tem coluna
 * `name`** (db/schema.cds:188 — o ponteiro para a destination é o rótulo que
 * existe). Inventar `name` aqui daria erro de compilação de CQN em runtime,
 * não em teste unitário.
 */
const CATALOGOS = Object.freeze({
  rule: Object.freeze({ entity: ENT.RULES, labelColumn: 'name' }),
  matrix: Object.freeze({ entity: ENT.MATRICES, labelColumn: 'name' }),
  source: Object.freeze({ entity: ENT.SOURCES, labelColumn: 'destinationName' }),
  system: Object.freeze({ entity: ENT.SYSTEMS, labelColumn: 'name' }),
});

/**
 * REGISTRY DE VISTAS — a allowlist estrutural do executor.
 *
 * `dimensions` é o ÚNICO caminho de um nome vindo do plano do LLM até um nome
 * de coluna. Campo que não está aqui nunca vira coluna, nunca vira `groupBy` e
 * nunca vira filtro: sem essa trava, um plano hostil endereçaria colunas
 * arbitrárias da entidade (`pushCredentialHash`, por exemplo) e o contexto
 * levaria ao provedor de LLM dado que a evidência não deveria conter.
 *
 * O registry do `analysis-planner.js` (`ANALYSIS_VIEWS`) é a allowlist do
 * PLANO; esta é a do EXECUTOR. As duas existem de propósito — o executor é o
 * último portão antes do SQL e não confia em validação de terceiro.
 *
 * **Atributos do catálogo de vocabulário NÃO são agrupáveis** (o planner os
 * aceita como dimensão, §3.5-b): eles vivem dentro de `Events.normalized`, um
 * LargeString JSON. Não há extração de JSON portável entre SQLite e HANA, e
 * HANA sequer compara NCLOB em predicado. Agrupar por eles exigiria
 * materializar linhas e contar no perímetro — exatamente a amostra virando
 * base de cálculo que a regra 2 proíbe. Pedido assim vira nota
 * `dimension_not_aggregable`, e o contexto diz que a análise NÃO foi por
 * aquela dimensão (honestidade > número inventado).
 *
 * ── Dois regimes: vista de EVENTO × vista de CADASTRO ──────────────────────
 *
 * Este registry descreve as vistas de EVENTO: linha com carimbo de tempo,
 * contada dentro de uma janela e agrupada por dimensão — `timeColumn`,
 * `dimensions` e `exampleColumns` só têm sentido nesse regime. A vista de
 * CADASTRO (`inventory`) responde "o que existe configurado aqui?" sobre TRÊS
 * coleções de catálogo ao mesmo tempo, sem janela, sem agrupamento e sem
 * exemplo: ela não cabe neste shape e por isso NÃO tem entrada aqui —
 * `buildScopedContext` desvia para `inventario` antes de consultar o registry.
 * O teto do escopo dos dois regimes vive junto, em `ESCOPO_POR_VISTA`, que é a
 * allowlist comum: é lá que a paridade com o planner é conferida.
 */
const VIEWS = Object.freeze({
  findings: Object.freeze({
    entity: ENT.FINDINGS,
    timeColumn: 'detectedAt',
    idPrefix: 'finding',
    // dimensão → coluna/caminho (M2: caminho de associação é medido)
    dimensions: Object.freeze({
      criticality: 'criticality',
      status: 'status',
      rule: 'rule_ID',
      matrix: 'matrix_ID',
      source: 'event.source_ID',
      system: 'event.source.system_ID',
    }),
    catalogo: Object.freeze({ rule: 'rule', matrix: 'matrix', source: 'source', system: 'system' }),
    defaultDimensions: Object.freeze(['criticality', 'status']),
    metrics: Object.freeze({ count: 'count(1)' }),
    exampleColumns: Object.freeze(['ID', 'criticality', 'status', 'detectedAt', 'rule_ID', 'matrix_ID', 'event_ID']),
    orderExamples: Object.freeze(['detectedAt desc', 'ID asc']),
  }),
  jobs: Object.freeze({
    entity: ENT.JOBS,
    // `createdAt` (managed) e não `scheduledAt`: é o instante que o job
    // EXISTE, nunca nulo e nunca reescrito pelo backoff — janela reescrita
    // pelo próprio dado faria a comparação entre semanas mentir.
    timeColumn: 'createdAt',
    idPrefix: 'job',
    dimensions: Object.freeze({
      kind: 'kind',
      status: 'status',
      source: 'source_ID',
      matrix: 'matrix_ID',
      system: 'source.system_ID',
    }),
    catalogo: Object.freeze({ matrix: 'matrix', source: 'source', system: 'system' }),
    defaultDimensions: Object.freeze(['kind', 'status']),
    metrics: Object.freeze({ count: 'count(1)', avgAttempts: 'avg(attempts)' }),
    exampleColumns: Object.freeze(['ID', 'kind', 'status', 'attempts', 'createdAt', 'source_ID', 'matrix_ID', 'lastError']),
    orderExamples: Object.freeze(['createdAt desc', 'ID asc']),
  }),
});

/** Dimensões do escopo da conversa → coluna, por vista (o TETO, §3.5-c). */
const ESCOPO_POR_VISTA = Object.freeze({
  findings: Object.freeze({ matrix: 'matrix_ID', source: 'event.source_ID', system: 'event.source.system_ID' }),
  jobs: Object.freeze({ matrix: 'matrix_ID', source: 'source_ID', system: 'source.system_ID' }),
  // Vista de CADASTRO: cada eixo do escopo restringe a coleção HOMÔNIMA à
  // própria linha (`ID`) — "escopo em IAS Produção" é o sistema IAS Produção, e
  // não os sistemas de alguma coisa. O que atravessa para as OUTRAS duas
  // coleções é o vínculo REAL do dado (`inventario`), nunca um vínculo
  // inventado.
  inventory: Object.freeze({ system: 'ID', source: 'ID', matrix: 'ID' }),
});

/** Operadores de filtro aceitos. Fechado: `like`/`contains` fariam varredura. */
const OPS = Object.freeze(['eq', 'ne', 'in']);

/** Chaves do vocabulário (allowlist dos atributos dos exemplos). */
let _allowlist = null;
function allowlist() {
  if (!_allowlist) _allowlist = new Set(catalogFields().map((f) => f.key));
  return _allowlist;
}

// ─────────────────────────── utilitários ────────────────────────────────────

/**
 * Leitura defensiva de caixa (pitfall §3.1 / telemetry.js:44): alias vem
 * minúsculo com o modelo linkado, mas SQL cru e alguns caminhos devolvem
 * MAIÚSCULO — e `undefined` viraria `0` silencioso num agregado.
 */
function leia(row, alias) {
  if (!row || typeof row !== 'object') return undefined;
  if (row[alias] !== undefined) return row[alias];
  const up = alias.toUpperCase();
  if (row[up] !== undefined) return row[up];
  const low = alias.toLowerCase();
  return row[low];
}

function numero(row, alias) {
  const v = leia(row, alias);
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Encadeia cláusulas SEMPRE uma por objeto.
 *
 * Impede o defeito medido M1: `{campo: {'>=': a, '<': b}}` é descartado em
 * silêncio e a consulta devolve a tabela inteira — e também a colisão de dois
 * filtros sobre o MESMO campo, em que a segunda chave sobrescreveria a
 * primeira dentro de um único objeto.
 */
function comClausulas(q, clausulas) {
  let out = q;
  clausulas.forEach((c, i) => { out = i === 0 ? out.where(c) : out.and(c); });
  return out;
}

/**
 * Fecha o objeto de janela: ISO das duas pontas e o DIA EM CURSO declarado.
 *
 * `partialDay` é o dia UTC em que a janela termina NO MEIO. Sem ele, o modelo
 * lê o último balde da série diária como um dia fechado e anuncia "caiu hoje"
 * sobre um dia que ainda está acontecendo.
 */
function fecharJanela({ days, fromMs, toMs, dayEndMs }) {
  const to = new Date(toMs).toISOString();
  return {
    days, fromMs, toMs, dayEndMs,
    from: new Date(fromMs).toISOString(), to,
    partialDay: (toMs % DIA_MS === 0) ? null : to.slice(0, 10),
  };
}

/**
 * Janela do turno: INÍCIO ancorado no dia UTC, FIM no INSTANTE do turno.
 *
 *  a) O INÍCIO é sempre 00:00 UTC de um dia. "Últimos 7 dias" cobre 7 dias de
 *     calendário e não desliza a cada minuto — é o que mantém a série diária
 *     alinhada ao calendário e o rótulo `2026-09-03` significando o dia inteiro.
 *  b) O FIM EXCLUSIVO é `nowMs`, e NÃO o fim do dia de hoje. Fim no fim do dia
 *     é fim no FUTURO: não mudava nenhuma contagem (achado com data futura não
 *     existe), mas fazia a janela ATUAL terminar num dia em curso enquanto a
 *     ANTERIOR terminava num dia inteiro. As duas cobriam durações diferentes,
 *     e TODO delta nascia torto para baixo — "caiu 12%" quando só faltava o
 *     resto do dia acontecer, dito com a mesma convicção de um número medido.
 *
 * Com o fim no instante do turno, `janelaAnterior` vira um DESLOCAMENTO puro e
 * as duas janelas cobrem exatamente a mesma duração decorrida (`dias - 1` dias
 * completos + a MESMA fração do dia). O dia em curso continua DENTRO da janela
 * — quem pergunta "e hoje?" é respondido, que é a razão de não se ter escolhido
 * cortar em 00:00 de hoje —, e `partialDay` o declara em `analysis.period`.
 *
 * Determinismo preservado: as duas pontas derivam de `nowMs`, que o handler fixa
 * uma vez por turno (`nowMs: t0`, o mesmo instante do `asOf` do trace). Duas
 * execuções do MESMO turno continuam produzindo a MESMA janela e o mesmo hash.
 */
function janelaDeDias(nowMs, dias) {
  const d = new Date(nowMs);
  const inicioDeHoje = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dayEndMs = inicioDeHoje + DIA_MS;      // fim do dia UTC de hoje — âncora dos BALDES diários
  const fromMs = dayEndMs - dias * DIA_MS;     // 00:00 UTC do 1º dia da janela
  return fecharJanela({ days: dias, fromMs, toMs: nowMs, dayEndMs });
}

/**
 * Janela imediatamente ANTERIOR (§3.5-e): o MESMO recorte deslocado `dias` dias
 * para trás — INÍCIO E FIM. Deslocar só o início (o que o código fazia)
 * comparava uma janela em curso com uma janela fechada.
 *
 * O preço, e ele é declarado: o resto do dia de `dias` dias atrás fica fora das
 * DUAS janelas (é o intervalo entre `previous.to` e `current.from`). Deliberado
 * — comparar duração igual com duração igual vale mais do que cobrir um pedaço
 * de dia que a ponta atual não tem como parear.
 */
function janelaAnterior(j) {
  const desloc = j.days * DIA_MS;
  return fecharJanela({
    days: j.days, fromMs: j.fromMs - desloc, toMs: j.toMs - desloc, dayEndMs: j.dayEndMs - desloc,
  });
}

/** Cláusulas de janela — duas, separadas (M1). */
function clausulasDeJanela(coluna, j) {
  return [{ [coluna]: { '>=': j.from } }, { [coluna]: { '<': j.to } }];
}

/**
 * Delta calculado NO PERÍMETRO (§3.5-e). `percent` é `null` quando a janela
 * anterior é zero: `d/0` viraria `Infinity` e o modelo escreveria "aumento de
 * ∞%" — número inventado com cara de medição. "De 0 para 12" é a verdade, e o
 * modelo consegue dizê-la com `absolute`.
 */
function calcularDelta(atual, anterior) {
  if (anterior == null) return null;
  const absolute = atual - anterior;
  const percent = anterior > 0 ? Math.round((absolute / anterior) * 1000) / 10 : null;
  return { absolute, percent };
}

/** Inteiro positivo com teto — clamp explícito, nunca `undefined` viajando. */
function inteiroLimitado(valor, padrao, teto) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return Math.min(padrao, teto);
  return Math.min(Math.trunc(n), teto);
}

// ───────────────────── normalização do spec (defesa em profundidade) ────────

/**
 * Período do plano → janela. Aceita `{days}` e número puro; qualquer outra
 * forma cai no padrão DECLARADO (nunca em "desde sempre": consulta sem janela
 * varreria a tabela inteira, e é isso que o clamp em `SPEC_MAX_DAYS` impede
 * mesmo se o planner tiver deixado passar).
 */
function periodoDoSpec(spec, nowMs, notas) {
  const p = spec.period;
  let dias = null;
  if (typeof p === 'number') dias = p;
  else if (p && typeof p === 'object' && p.days != null) dias = Number(p.days);
  if (dias != null && (!Number.isFinite(dias) || dias <= 0)) {
    notas.push({ code: 'period_invalid', value: String(p && p.days != null ? p.days : p) });
    dias = null;
  }
  if (dias == null) dias = DEFAULT_PERIOD_DAYS;
  if (dias > SPEC_MAX_DAYS) {
    notas.push({ code: 'period_clamped', requested: Math.trunc(dias), applied: SPEC_MAX_DAYS });
    dias = SPEC_MAX_DAYS;
  }
  return janelaDeDias(nowMs, Math.trunc(dias));
}

/** `comparisonPeriod` presente em qualquer forma = comparar com a janela anterior. */
function querComparacao(spec) {
  const c = spec.comparisonPeriod;
  if (c == null || c === false) return false;
  if (typeof c === 'object' && Object.keys(c).length === 0) return true;
  return true;
}

/**
 * Filtros do plano → cláusulas CQN.
 *
 * GUARDA (a mais importante do módulo): `dimensions[campo]` é o único caminho
 * de nome-vindo-do-LLM para nome-de-coluna. Campo fora do registry vira nota e
 * NÃO vira consulta — impede que um plano endereça coluna arbitrária da
 * entidade (segredo, watermark) e a leve ao provedor de LLM como evidência.
 */
function filtrosDoSpec(view, spec, notas) {
  const clausulas = [];
  const aplicados = [];
  const brutos = Array.isArray(spec.filters) ? spec.filters : [];
  for (const f of brutos) {
    if (!f || typeof f !== 'object') continue;
    const campo = String(f.field ?? f.dimension ?? '');
    // `Object.hasOwn`, nunca truthiness (A58): `constructor` e `toString`
    // devolvem FUNÇÃO e passavam pelos dois pontos de validação, gerando
    // cláusula CQN a partir de chave que o catálogo não tem. Este módulo se
    // declara defesa em PROFUNDIDADE — a 1ª trava é do planner, e uma trava
    // que só funciona quando a outra já funcionou não é profundidade nenhuma.
    if (!Object.hasOwn(view.dimensions, campo)) { notas.push({ code: 'filter_field_not_allowed', field: campo || null }); continue; }
    const coluna = view.dimensions[campo];
    const op = String(f.op ?? f.operator ?? 'eq').toLowerCase();
    if (!OPS.includes(op)) { notas.push({ code: 'filter_op_not_allowed', field: campo, op }); continue; }

    if (op === 'in') {
      let valores = Array.isArray(f.values) ? f.values : (Array.isArray(f.value) ? f.value : null);
      if (!valores || valores.length === 0) { notas.push({ code: 'filter_values_missing', field: campo }); continue; }
      if (valores.length > MAX_IN_VALUES) {
        notas.push({ code: 'filter_values_truncated', field: campo, requested: valores.length, applied: MAX_IN_VALUES });
        valores = valores.slice(0, MAX_IN_VALUES);
      }
      clausulas.push({ [coluna]: { in: valores } });
      aplicados.push({ field: campo, op, values: valores });
      continue;
    }
    const valor = Array.isArray(f.value) ? f.value[0] : f.value;
    clausulas.push(op === 'eq' ? { [coluna]: valor ?? null } : { [coluna]: { '!=': valor ?? null } });
    aplicados.push({ field: campo, op, value: valor ?? null });
  }
  return { clausulas, aplicados };
}

/**
 * Dimensões pedidas → dimensões AGREGÁVEIS, com o padrão da vista quando o
 * plano não pede nenhuma (retrato padrão do escopo, §3.5-a).
 *
 * O agrupamento chega nas DUAS formas, e as duas são legítimas: o spec APLICADO
 * do `analysis-planner` traz DESCRITORES (`{field, path, bucket}` — é o que o
 * trace grava e a UI mostra como chip), e um spec escrito à mão traz o nome
 * puro. Ler só a segunda forma fazia todo agrupamento planejado virar
 * `"[object Object]"`, cair na nota `dimension_not_aggregable` e voltar
 * SILENCIOSAMENTE para as dimensões default da vista — com o `plan` do trace
 * afirmando um recorte que a evidência não teve. O nome, venha de onde vier,
 * continua sendo re-validado contra `view.dimensions` logo abaixo.
 */
function nomeDaDimensao(d) {
  if (d && typeof d === 'object') return String(d.field ?? d.dimension ?? '');
  return String(d ?? '');
}

function dimensoesDoSpec(view, spec, notas) {
  const pedidas = Array.isArray(spec.groupBy) ? spec.groupBy.map(nomeDaDimensao) : [];
  const out = [];
  for (const d of pedidas) {
    if (d === 'day') { if (!out.includes('day')) out.push('day'); continue; }
    if (!Object.hasOwn(view.dimensions, d)) { notas.push({ code: 'dimension_not_aggregable', dimension: d }); continue; }   // A58
    if (!out.includes(d)) out.push(d);
  }
  if (out.length > MAX_DIMENSIONS) {
    notas.push({ code: 'group_by_truncated', requested: out.length, applied: MAX_DIMENSIONS });
    out.length = MAX_DIMENSIONS;
  }
  return out.length ? out : [...view.defaultDimensions];
}

/** Métricas extras (além do `count`, que é sempre calculado). */
function metricasDoSpec(view, spec, notas) {
  const pedidas = Array.isArray(spec.metrics) ? spec.metrics.map((m) => String(m)) : [];
  const out = [];
  for (const m of pedidas) {
    if (m === 'count') continue;                       // já é `total`
    if (!view.metrics[m]) { notas.push({ code: 'metric_not_allowed', metric: m }); continue; }
    if (!out.includes(m)) out.push(m);
  }
  return out;
}

// ─────────────────────────────── escopo ─────────────────────────────────────

/**
 * Nomes do escopo — e quais IDs NÃO existem no tenant.
 *
 * Separado do build porque o handler precisa dos nomes ANTES da geração: o
 * planner recebe `scopeNames` (§4.3) e `ai_scope_not_found` é levantado antes
 * de qualquer chamada ao modelo (§3.5-e). Nome de fonte é `destinationName`
 * (Sources não tem `name` — ver `CATALOGOS`).
 *
 * @returns {Promise<{names: {system, source, matrix}, missing: string[]}>}
 */
async function resolveScopeNames(db, cds, scope) {
  const { SELECT } = cds.ql;
  const s = scope || {};
  const names = { system: null, source: null, matrix: null };
  const missing = [];
  const alvos = [
    ['system', s.system, ENT.SYSTEMS, 'name'],
    ['source', s.source, ENT.SOURCES, 'destinationName'],
    ['matrix', s.matrix, ENT.MATRICES, 'name'],
  ];
  await Promise.all(alvos.map(async ([dim, id, entidade, coluna]) => {
    if (!id) return;
    const row = await db.run(SELECT.one.from(entidade).columns('ID', coluna).where({ ID: id }));
    if (!row) { missing.push(dim); return; }
    names[dim] = { id, name: leia(row, coluna) ?? null };
  }));
  return { names, missing };
}

/**
 * Cláusulas do TETO. Compõem por AND com os filtros do turno, sempre — o turno
 * ESTREITA, nunca alarga (P3b/§3.5-c).
 *
 * Guarda: sem estas cláusulas, uma conversa escopada em "IAS Produção"
 * responderia com achados de OUTROS sistemas do tenant e o usuário não teria
 * como perceber (o texto continuaria plausível). É a mutação M2/M6 da bateria.
 *
 * Devolve TAMBÉM o teto EFETIVAMENTE aplicado (`aplicado`), e não o pedido: uma
 * dimensão de escopo que esta vista não sabe expressar não vira cláusula e, por
 * isso, não pode aparecer em `analysis.scope` como se tivesse limitado a
 * consulta. O que limitou é o que fica registrado; o resto é nota.
 */
function clausulasDeEscopo(viewName, scope, notas) {
  const mapa = ESCOPO_POR_VISTA[viewName] || {};
  const clausulas = [];
  const aplicado = {};
  const s = scope || {};
  for (const dim of ['matrix', 'source', 'system']) {
    const id = s[dim];
    if (!id) continue;
    const coluna = mapa[dim];
    if (!coluna) { notas.push({ code: 'scope_dimension_unsupported', dimension: dim, view: viewName }); continue; }
    clausulas.push({ [coluna]: id });
    aplicado[dim] = String(id);
  }
  return { clausulas, aplicado };
}

/**
 * Filtro que aponta para FORA do teto: a evidência daquela faceta sai vazia
 * pelo próprio AND (nada a fazer na consulta) — a nota existe para o contexto
 * DIZER isso, e o prompt instruir "fora do escopo desta conversa, abra outra"
 * em vez de o modelo concluir "não há achados críticos" (§3.5-c).
 */
function notasDeConflito(scope, filtros, notas) {
  const s = scope || {};
  for (const f of filtros) {
    const alvo = s[f.field];
    if (!alvo) continue;
    if (f.op === 'eq' && f.value != null && f.value !== alvo) {
      notas.push({ code: 'filter_outside_scope', dimension: f.field });
    } else if (f.op === 'in' && Array.isArray(f.values) && !f.values.includes(alvo)) {
      notas.push({ code: 'filter_outside_scope', dimension: f.field });
    } else if (f.op === 'ne' && f.value === alvo) {
      notas.push({ code: 'filter_outside_scope', dimension: f.field });
    }
  }
}

// ──────────────────────────── consultas ─────────────────────────────────────

/** COUNT do recorte numa janela. */
async function contar(db, cds, view, clausulasBase, j) {
  const { SELECT } = cds.ql;
  const q = comClausulas(SELECT.from(view.entity).columns('count(1) as n'),
    [...clausulasBase, ...clausulasDeJanela(view.timeColumn, j)]);
  const linhas = await db.run(q) || [];
  return numero(linhas[0], 'n');
}

/** Métrica extra (avg) do recorte numa janela. */
async function medir(db, cds, view, expr, clausulasBase, j) {
  const { SELECT } = cds.ql;
  const q = comClausulas(SELECT.from(view.entity).columns(`${expr} as v`),
    [...clausulasBase, ...clausulasDeJanela(view.timeColumn, j)]);
  const linhas = await db.run(q) || [];
  const v = leia(linhas[0], 'v');
  return v == null ? null : Math.round(Number(v) * 100) / 100;
}

/**
 * GROUP BY de uma dimensão, SEM limite de SQL.
 *
 * Ler o grupo inteiro é seguro — e deliberado — porque toda dimensão
 * agregável tem cardinalidade de CATÁLOGO, não de evento: enum fechado
 * (criticality/status/kind) ou FK para tabela que o cliente cadastra
 * (Rules/RuleMatrices/Sources/Systems), sempre dezenas ou centenas de linhas.
 * É isso que permite declarar o UNIVERSO exato (`total`) sem uma segunda
 * consulta `count(distinct)` — e é por isso que atributo de vocabulário (que
 * teria cardinalidade de evento) está fora do registry.
 */
async function agrupar(db, cds, view, coluna, clausulasBase, j) {
  const { SELECT } = cds.ql;
  const q = comClausulas(SELECT.from(view.entity).columns(`${coluna} as k`, 'count(1) as n'),
    [...clausulasBase, ...clausulasDeJanela(view.timeColumn, j)]).groupBy(coluna);
  const linhas = await db.run(q) || [];
  const mapa = new Map();
  for (const l of linhas) {
    const k = leia(l, 'k');
    mapa.set(k == null ? null : String(k), numero(l, 'n'));
  }
  return mapa;
}

/**
 * GROUP BY duplo — regra × criticidade — para a narrativa (PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3
 * §3.3): `Map<ruleId, Map<criticality, n>>`. Cardinalidade de catálogo × enum
 * fechado, como `agrupar`; uma consulta a mais na mesma tx curta, só quando
 * `criticidadePorRegra` é pedida.
 */
async function agruparRegraPorCriticidade(db, cds, view, clausulasBase, j) {
  const { SELECT } = cds.ql;
  const q = comClausulas(SELECT.from(view.entity).columns(`${view.dimensions.rule} as k`, `${view.dimensions.criticality} as c`, 'count(1) as n'),
    [...clausulasBase, ...clausulasDeJanela(view.timeColumn, j)]).groupBy(view.dimensions.rule, view.dimensions.criticality);
  const linhas = await db.run(q) || [];
  const mapa = new Map();
  for (const l of linhas) {
    const k = String(leia(l, 'k'));
    const c = String(leia(l, 'c'));
    if (!mapa.has(k)) mapa.set(k, new Map());
    mapa.get(k).set(c, numero(l, 'n'));
  }
  return mapa;
}

/**
 * Série diária por FAIXA de dia, um COUNT por dia (M3: não há função de data
 * portável entre SQLite e HANA, e `substring` mediu errado).
 *
 * Sequencial de propósito: são consultas curtas na MESMA conexão da tx — o
 * paralelismo não compra latência ali e a IA-F1 já mediu travamento com
 * concorrência dentro de transação. O teto `MAX_DAY_BUCKETS` limita o custo e
 * a lista declara o universo: `{shown, total}` com `total` = dias da janela.
 *
 * Os baldes são ancorados em `dayEndMs` (fim do dia UTC), NUNCA no `toMs` da
 * janela — que é o instante do turno. Ancorar no instante daria baldes de 24h
 * atravessando a meia-noite com o rótulo de UM dia só: cada linha da série
 * passaria a somar o fim de um dia com o começo do outro, e o rótulo mentiria.
 * O último balde é o dia em curso, e `partialDay` diz isso ao modelo.
 */
async function serieDiaria(db, cds, view, clausulasBase, j) {
  const total = j.days;
  const shown = Math.min(total, MAX_DAY_BUCKETS);
  const primeiroMs = j.dayEndMs - shown * DIA_MS;
  const buckets = [];
  for (let i = 0; i < shown; i += 1) {
    const ini = primeiroMs + i * DIA_MS;
    const dia = new Date(ini).toISOString().slice(0, 10);
    const n = await contar(db, cds, view, clausulasBase,
      { from: new Date(ini).toISOString(), to: new Date(ini + DIA_MS).toISOString() });
    buckets.push({ day: dia, count: n });
  }
  return {
    shown, total, windowFrom: new Date(primeiroMs).toISOString(),
    partialDay: j.partialDay, buckets,
  };
}

/** Rótulos de um catálogo para um conjunto BOUNDED de IDs. */
async function rotulos(db, cds, chave, ids) {
  const alvo = CATALOGOS[chave];
  const unicos = [...new Set(ids.filter((x) => x != null))];
  if (!alvo || unicos.length === 0) return new Map();
  const { SELECT } = cds.ql;
  const linhas = await db.run(SELECT.from(alvo.entity).columns('ID', alvo.labelColumn)
    .where({ ID: { in: unicos } })) || [];
  const m = new Map();
  for (const l of linhas) m.set(String(leia(l, 'ID')), leia(l, alvo.labelColumn) ?? null);
  return m;
}

/**
 * Top-K linhas COMPACTAS — os `examples`.
 *
 * Ordenação FIXA (`detectedAt desc, ID asc` / `createdAt desc, ID asc`),
 * independente do `orderBy` do plano: exemplo não é ranking. Ordenar exemplo
 * pelo critério da pergunta convidaria o modelo a lê-los como "os maiores" e a
 * concluir a partir deles — o desempate por ID existe para o hash não mudar
 * entre execuções com timestamps iguais.
 */
async function exemplos(db, cds, view, clausulasBase, j, k) {
  const { SELECT } = cds.ql;
  const q = comClausulas(SELECT.from(view.entity).columns(...view.exampleColumns),
    [...clausulasBase, ...clausulasDeJanela(view.timeColumn, j)])
    .orderBy(...view.orderExamples).limit(k);
  return await db.run(q) || [];
}

/**
 * Atributos do evento por achado de exemplo: allowlist do catálogo, ordem
 * ALFABÉTICA e teto (`maxAttrs`) — as mesmas três travas do irmão. Corte por
 * ordem de chegada mudaria o hash entre execuções.
 */
async function atributosDosExemplos(db, cds, linhas, maxAttrs) {
  const ids = [...new Set(linhas.map((l) => leia(l, 'event_ID')).filter(Boolean))];
  if (ids.length === 0) return new Map();
  const { SELECT } = cds.ql;
  const eventos = await db.run(SELECT.from(ENT.EVENTS).columns('ID', 'normalized', 'occurredAt')
    .where({ ID: { in: ids } })) || [];
  const permitidas = allowlist();
  const out = new Map();
  for (const e of eventos) {
    let norm = null;
    try { norm = JSON.parse(leia(e, 'normalized')); } catch { norm = null; }
    const atributos = {};
    let truncated = false;
    if (norm && typeof norm === 'object') {
      const chaves = Object.keys(norm).filter((c) => permitidas.has(c) && norm[c] != null).sort();
      const usadas = chaves.slice(0, maxAttrs);
      truncated = chaves.length > usadas.length;
      for (const c of usadas) atributos[c] = norm[c];
    }
    out.set(String(leia(e, 'ID')), { occurredAt: leia(e, 'occurredAt') ?? null, attributes: atributos, truncated });
  }
  return out;
}

// ───────────────────────────── montagem ─────────────────────────────────────

/**
 * Faixas de uma dimensão prontas para o contexto: ordenação determinística
 * (contagem desc, chave asc — empate resolvido pela chave, senão o hash
 * oscila), corte em `MAX_BUCKETS` e o UNIVERSO declarado.
 */
function montarBuckets(atual, anterior, labelDe) {
  const chaves = [...atual.keys()];
  if (anterior) for (const k of anterior.keys()) if (!chaves.includes(k)) chaves.push(k);
  chaves.sort((a, b) => {
    const d = (atual.get(b) || 0) - (atual.get(a) || 0);
    if (d !== 0) return d;
    return String(a).localeCompare(String(b));
  });
  const usadas = chaves.slice(0, MAX_BUCKETS);
  const buckets = usadas.map((k) => {
    const cur = atual.get(k) || 0;
    const prev = anterior ? (anterior.get(k) || 0) : null;
    return {
      key: k, label: labelDe ? (labelDe(k) ?? null) : k,
      count: cur, previousCount: prev, delta: calcularDelta(cur, prev),
    };
  });
  return { shown: buckets.length, total: chaves.length, buckets };
}

/** `null` vira `none` no ID citável — chave estável e legível para o chip. */
function chaveCitavel(k) { return k == null ? 'none' : String(k); }

/**
 * Enumera EXATAMENTE os elementos presentes no contexto.
 *
 * É contra esta lista que o handler valida `anchorIds` (§3.5-f): âncora fora
 * dela é descartada em silêncio. Enumerar o que não está no contexto criaria
 * chip apontando para o vácuo; omitir o que está descartaria citação legítima
 * — as duas falhas são invisíveis no texto da resposta, por isso a lista é
 * derivada do objeto montado, nunca escrita à mão.
 */
function enumerarCitaveis(context) {
  const ids = new Set(['agg:total', 'series:current']);
  if (context.series.previous) ids.add('series:previous');
  for (const m of context.aggregates.metrics) ids.add(`agg:metric:${m.metric}`);
  for (const d of context.aggregates.byDimension) {
    for (const b of d.buckets) ids.add(`agg:${d.dimension}:${chaveCitavel(b.key)}`);
  }
  if (context.aggregates.byDay) {
    for (const b of context.aggregates.byDay.buckets) ids.add(`agg:day:${b.day}`);
  }
  if (context.aggregates.topRules) {
    for (const r of context.aggregates.topRules.items) ids.add(`rule:${r.ruleId}`);
  }
  for (const e of context.examples.items) ids.add(`${context.examples.idPrefix}:${e.id}`);
  return [...ids].sort();
}

// ─────────────────── vista de CADASTRO: o INVENTÁRIO ────────────────────────

/**
 * Vínculos REAIS do recorte — as colunas de que a cascata do inventário depende
 * e que `resolveScopeNames` (que traz só o rótulo) não lê.
 *
 * Vêm do BANCO, e não do escopo: fonte pertence a sistema por
 * `Sources.system_ID`, fonte e matriz se falam pelo `connectorType` dos dois
 * lados, e sistema e matriz NÃO têm vínculo nenhum. Deduzir qualquer um deles
 * do que a conversa escolheu produziria uma lista plausível e errada — o pior
 * defeito possível numa resposta de cadastro, porque nada no texto denunciaria.
 */
async function vinculosDoEscopo(db, cds, s) {
  const { SELECT } = cds.ql;
  const out = { fonte: null, matriz: null };
  await Promise.all([
    (async () => {
      if (!s.source) return;
      out.fonte = await db.run(SELECT.one.from(ENT.SOURCES)
        .columns('ID', 'system_ID', 'connectorType').where({ ID: s.source })) || null;
    })(),
    (async () => {
      if (!s.matrix) return;
      out.matriz = await db.run(SELECT.one.from(ENT.MATRICES)
        .columns('ID', 'connectorType').where({ ID: s.matrix })) || null;
    })(),
  ]);
  return out;
}

/**
 * UMA coleção do inventário: as linhas do topo e o UNIVERSO sob as MESMAS
 * cláusulas (regra 2 — lista truncada declara o total).
 *
 * `alternativas` é uma UNIÃO de conjuntos de cláusulas, e existe por causa da
 * tolerância a NULL do motor (`db/schema.cds`, `RuleMatrices.connectorType`:
 * pula-se só quando os DOIS lados são conhecidos e diferem). "tipo = X OU tipo
 * é nulo" não cabe numa cláusula: `IN (X, NULL)` nunca casa NULL em SQL — casa
 * no dublê de teste, que é onde a divergência passaria despercebida — e um `or`
 * dentro do `where` abandonaria o encadeamento uma-cláusula-por-objeto que a
 * medição M1 exige. Cada alternativa vira leitura própria, e elas são DISJUNTAS
 * por construção (`= X` e `IS NULL` não compartilham linha): somar os `count`
 * dá o universo exato, sem contagem dupla.
 */
async function lerColecao(db, cds, { entidade, colunas, ordem, alternativas, teto }) {
  const { SELECT } = cds.ql;
  let total = 0;
  const linhas = [];
  for (const clausulas of alternativas) {
    const contagem = await db.run(comClausulas(SELECT.from(entidade).columns('count(1) as n'), clausulas)) || [];
    total += numero(contagem[0], 'n');
    const pagina = await db.run(comClausulas(SELECT.from(entidade).columns(...colunas), clausulas)
      .orderBy(...ordem).limit(teto)) || [];
    linhas.push(...pagina);
  }
  return { linhas, total };
}

/**
 * Sistemas alcançáveis pelas fontes do recorte — o vínculo que faz o eixo
 * MATRIZ chegar à coleção de sistemas (matriz→fonte por tipo, fonte→sistema por
 * `system_ID`).
 *
 * Lê os IDs DISTINTOS em consulta própria, e não dos itens já materializados: a
 * lista de fontes está cortada no teto e derivar dela faria o corte de uma
 * coleção sumir com sistemas da outra — número errado sem nada a denunciá-lo. É
 * seguro ler o grupo inteiro pelo mesmo motivo do `agrupar`: fonte tem
 * cardinalidade de CATÁLOGO.
 */
async function sistemasDasFontes(db, cds, alternativas) {
  const { SELECT } = cds.ql;
  const ids = new Set();
  for (const clausulas of alternativas) {
    const linhas = await db.run(comClausulas(SELECT.from(ENT.SOURCES).columns('system_ID'), clausulas)
      .groupBy('system_ID')) || [];
    for (const l of linhas) {
      const v = leia(l, 'system_ID');
      if (v != null) ids.add(String(v));
    }
  }
  return [...ids].sort();
}

/**
 * Enumera os citáveis do inventário — os três agregados e cada linha PRESENTE.
 *
 * Derivada do objeto montado, como a irmã das vistas de evento: é contra esta
 * lista que o handler valida `anchorIds`, e um id enumerado que não esteja no
 * contexto vira chip apontando para o vácuo.
 */
function citaveisDoInventario(context) {
  const ids = new Set(['agg:inventory:systems', 'agg:inventory:sources', 'agg:inventory:matrices']);
  for (const i of context.inventory.systems.items) ids.add(`system:${i.id}`);
  for (const i of context.inventory.sources.items) ids.add(`source:${i.id}`);
  for (const i of context.inventory.matrices.items) ids.add(`matrix:${i.id}`);
  return [...ids].sort();
}

/**
 * Contexto da vista de CADASTRO: o que EXISTE configurado no recorte — sistemas,
 * conectores e matrizes, por nome e por contagem.
 *
 * Regime diferente do das vistas de evento e por isso fora do registry `VIEWS`
 * (ver o comentário de lá): sem janela, sem agrupamento, sem `examples`. As duas
 * regras do módulo continuam valendo — número só de `aggregates` (cada coleção
 * declara `shown`/`total`) e lista truncada com o universo ao lado.
 *
 * ── O TETO, e o que ele NÃO inventa ────────────────────────────────────────
 *
 * Cada eixo do escopo restringe a coleção HOMÔNIMA à própria linha
 * (`ESCOPO_POR_VISTA.inventory`). Para as outras duas coleções, atravessa só o
 * vínculo que EXISTE no dado:
 *
 *   sistema → fontes daquele sistema (`Sources.system_ID`); as MATRIZES não se
 *             restringem, porque sistema e matriz não têm vínculo — e o contexto
 *             diz isso na nota `inventory_matrices_not_linked_to_system`, em vez
 *             de devolver uma lista filtrada por um vínculo imaginado;
 *   fonte   → o sistema DELA (fonte sem sistema é estado legítimo e permanente:
 *             a lista de sistemas sai VAZIA com a nota
 *             `inventory_source_without_system`) e as matrizes compatíveis por
 *             tipo, com a mesma tolerância a NULL do motor;
 *   matriz  → as fontes compatíveis por tipo e os sistemas alcançados por essas
 *             fontes.
 *
 * Eixos combinados compõem por AND **das restrições aplicáveis**: a travessia
 * por tipo é da coleção SEM eixo próprio, e some quando aquela coleção já tem o
 * seu. Com fonte E matriz no escopo, a fonte é o teto das fontes e a matriz o
 * teto das matrizes — ANDar o tipo do outro eixo esvaziava a coleção HOMÔNIMA
 * (ver a cascata). Tipos conhecidos e diferentes nos dois eixos viram a nota
 * `inventory_scope_axes_incompatible`: as listas estão certas, o recorte é que
 * não existe no dado.
 *
 * @returns {Promise<{context: object, contextHash: string, scopeNames: object}>}
 */
async function inventario(db, cds, { scope, notas, spec }) {
  const s = scope || {};
  const mapa = ESCOPO_POR_VISTA[INVENTORY_VIEW];
  // O teto é do PRODUTO e vale POR COLEÇÃO; o plano só pode estreitá-lo, nunca
  // comprar linha (mesmo contrato dos exemplos das vistas de evento).
  const teto = inteiroLimitado(spec.limit, INVENTORY_MAX_ROWS, INVENTORY_MAX_ROWS);

  const { names: scopeNames, missing } = await resolveScopeNames(db, cds, s);
  for (const dim of missing) notas.push({ code: 'scope_not_found', dimension: dim });

  // ── O teto, coleção por coleção ──────────────────────────────────────────
  const clSistemas = [];
  const clFontes = [];
  const clMatrizes = [];
  const alvoDoEixo = { system: clSistemas, source: clFontes, matrix: clMatrizes };
  const escopoAplicado = {};
  for (const dim of ['matrix', 'source', 'system']) {
    const id = s[dim];
    if (!id) continue;
    const coluna = mapa[dim];
    if (!coluna) { notas.push({ code: 'scope_dimension_unsupported', dimension: dim, view: INVENTORY_VIEW }); continue; }
    alvoDoEixo[dim].push({ [coluna]: id });
    escopoAplicado[dim] = String(id);
  }

  // ── A cascata: só vínculo REAL atravessa de uma coleção para a outra ─────
  const vinculos = await vinculosDoEscopo(db, cds, s);
  // União de cláusulas por tipo de conector (tolerância a NULL — ver `lerColecao`).
  const porTipo = (tipo) => [[{ connectorType: tipo }], [{ connectorType: null }]];
  let altFontes = null;
  let altMatrizes = null;
  // Sem sistema NENHUM a listar: é resposta, não erro — e sai com a nota que
  // explica por quê, para o modelo não ler a lista vazia como "não há sistemas
  // cadastrados".
  let sistemasVazio = false;

  if (s.system) {
    clFontes.push({ system_ID: s.system });
    notas.push({ code: 'inventory_matrices_not_linked_to_system', dimension: 'system' });
  }
  const tipoDaFonte = vinculos.fonte ? (leia(vinculos.fonte, 'connectorType') ?? null) : null;
  const tipoDaMatriz = vinculos.matriz ? (leia(vinculos.matriz, 'connectorType') ?? null) : null;
  if (vinculos.fonte) {
    const sistemaDaFonte = leia(vinculos.fonte, 'system_ID') ?? null;
    if (sistemaDaFonte) clSistemas.push({ ID: sistemaDaFonte });
    else { sistemasVazio = true; notas.push({ code: 'inventory_source_without_system', dimension: 'source' }); }
  }

  // A travessia por tipo é para a coleção SEM eixo próprio — e SÓ para ela.
  //
  // Com `s.matrix` no escopo, a matriz do recorte JÁ é o teto da coleção de
  // matrizes (`ESCOPO_POR_VISTA.inventory.matrix = 'ID'`): ANDar por cima disso
  // o tipo da FONTE fazia a coleção HOMÔNIMA do eixo sair VAZIA sempre que os
  // dois eixos não se falavam por tipo. E o par não é hipotético — a tela o
  // PERMITE: `Sources.connectorType` nasce NULL e só é pinado pelo executor SCAN
  // na 1ª varredura (`db/schema.cds`), então "fonte sem tipo ⇒ todas as matrizes"
  // deixa criar a conversa; depois da varredura o tipo aparece e o escopo já
  // congelou (ADR-0038 r.1). A partir daí `[{ID:M},{connectorType:X}]` e
  // `[{ID:M},{connectorType:null}]` casavam ZERO linhas e o contexto saía com
  // `matrices {shown:0,total:0}` enquanto `context.scope.matrix` trazia o NOME
  // dessa mesma matriz — o modelo respondia "não há nenhuma matriz configurada
  // neste recorte" sobre a matriz que dá nome ao recorte. Simétrico para
  // `s.source` sobre a coleção de fontes.
  if (tipoDaFonte && !s.matrix) altMatrizes = porTipo(tipoDaFonte);
  if (tipoDaMatriz && !s.source) altFontes = porTipo(tipoDaMatriz);

  // Os DOIS eixos no escopo, os dois tipos conhecidos e DIFERENTES — a regra de
  // leitura do motor (`db/schema.cds`: só pula quando os dois lados são
  // conhecidos e diferem), aplicada ao nível da MATRIZ. Quando ela dispara, o
  // par é mesmo inoperante. O que ela NÃO alcança é o segundo nível: desde a
  // afinidade por REGRA, uma matriz sem tipo próprio pode conter só regras de um
  // conector e ser igualmente muda naquela fonte, sem esta nota disparar
  // (`DT-COPILOT-AFINIDADE-POR-REGRA-1`). Cada coleção continua correta, porque
  // cada eixo é o teto da sua; o que não existe é o RECORTE: aquela matriz nunca
  // avalia aquela fonte. Sem esta nota o contexto entregaria as duas listas como se o par
  // fosse operante, e o modelo responderia com convicção sobre uma combinação
  // que jamais produz achado. Ela é o que permite declarar a incompatibilidade
  // ANTES do número (regra das notas em `chat-scoped`) — e é o que distingue
  // "os dois eixos não se falam" de "o cadastro está vazio", que era a leitura
  // indistinguível de antes.
  if (tipoDaFonte && tipoDaMatriz && tipoDaFonte !== tipoDaMatriz) {
    notas.push({
      code: 'inventory_scope_axes_incompatible',
      dimensions: ['source', 'matrix'],
      sourceConnectorType: tipoDaFonte,
      matrixConnectorType: tipoDaMatriz,
    });
  }

  const combinar = (base, alternativas) => (alternativas ? alternativas.map((a) => [...base, ...a]) : [base]);
  const altDeFontes = combinar(clFontes, altFontes);
  if (s.matrix && !sistemasVazio) {
    const idsDeSistema = await sistemasDasFontes(db, cds, altDeFontes);
    // `in []` não é consulta: nenhuma fonte compatível significa nenhum sistema
    // alcançado, e a coleção sai vazia sem ir ao banco.
    if (idsDeSistema.length === 0) sistemasVazio = true;
    else clSistemas.push({ ID: { in: idsDeSistema } });
  }

  // ── As três leituras ─────────────────────────────────────────────────────
  const rotuloSistema = CATALOGOS.system.labelColumn;
  // `Sources` NÃO tem coluna `name` — o rótulo que existe é o ponteiro para a
  // destination (ver `CATALOGOS`).
  const rotuloFonte = CATALOGOS.source.labelColumn;
  const rotuloMatriz = CATALOGOS.matrix.labelColumn;
  const [sistemas, fontes, matrizes] = await Promise.all([
    sistemasVazio
      ? Promise.resolve({ linhas: [], total: 0 })
      : lerColecao(db, cds, {
        entidade: ENT.SYSTEMS,
        colunas: ['ID', rotuloSistema],
        ordem: [`${rotuloSistema} asc`, 'ID asc'],
        alternativas: [clSistemas],
        teto,
      }),
    lerColecao(db, cds, {
      entidade: ENT.SOURCES,
      colunas: ['ID', rotuloFonte, 'connectorType', 'system_ID', 'enabled'],
      ordem: [`${rotuloFonte} asc`, 'ID asc'],
      alternativas: altDeFontes,
      teto,
    }),
    lerColecao(db, cds, {
      entidade: ENT.MATRICES,
      colunas: ['ID', rotuloMatriz, 'connectorType', 'active', 'status'],
      ordem: [`${rotuloMatriz} asc`, 'ID asc'],
      alternativas: combinar(clMatrizes, altMatrizes),
      teto,
    }),
  ]);

  /**
   * Ordena pelo rótulo e corta no teto. O desempate por ID não é zelo: rótulo
   * NULO (fonte push) e rótulo repetido são estados legítimos do cadastro, e sem
   * ele duas execuções da MESMA evidência entregariam ordens diferentes — logo,
   * hashes diferentes. O corte acontece aqui porque a união por tipo traz o topo
   * de CADA alternativa; o topo da união é o topo dos dois topos.
   */
  const topo = (linhas, coluna) => linhas.slice().sort((a, b) => {
    const ra = String(leia(a, coluna) ?? '');
    const rb = String(leia(b, coluna) ?? '');
    return ra.localeCompare(rb) || String(leia(a, 'ID')).localeCompare(String(leia(b, 'ID')));
  }).slice(0, teto);

  const itensSistemas = topo(sistemas.linhas, rotuloSistema).map((l) => ({
    id: String(leia(l, 'ID')),
    name: leia(l, rotuloSistema) ?? null,
  }));
  const itensFontes = topo(fontes.linhas, rotuloFonte).map((l) => {
    const tipo = leia(l, 'connectorType') ?? null;
    // Fonte PUSH não tem destination por contrato (ADR-0017: o broker entrega,
    // o produto não conecta): o rótulo que existe é o tipo do conector.
    const destino = leia(l, rotuloFonte) ?? null;
    return {
      id: String(leia(l, 'ID')),
      label: destino ?? tipo,
      connectorType: tipo,
      systemId: leia(l, 'system_ID') ?? null,
      enabled: leia(l, 'enabled') ?? null,
    };
  });
  const itensMatrizes = topo(matrizes.linhas, rotuloMatriz).map((l) => ({
    id: String(leia(l, 'ID')),
    name: leia(l, rotuloMatriz) ?? null,
    connectorType: leia(l, 'connectorType') ?? null,
    active: leia(l, 'active') ?? null,
    status: leia(l, 'status') ?? null,
  }));

  const context = {
    scope: {
      unscoped: !scopeNames.system && !scopeNames.source && !scopeNames.matrix,
      system: scopeNames.system, source: scopeNames.source, matrix: scopeNames.matrix,
    },
    // O CONTRATO DO QUE FOI EXECUTADO, no mesmo lugar das vistas de evento — é
    // este bloco que vira `AiTraces.plan` e `ChatResult.plan` (`executedPlan`).
    // SEM `period`: a vista não tem janela, e declarar uma faria a tela exibir um
    // chip de período que nenhuma consulta deste turno usou.
    analysis: {
      view: INVENTORY_VIEW,
      // Três coleções de uma vez: `entities` no plural, porque `entity` no
      // singular descreveria menos do que rodou.
      entities: [ENT.SYSTEMS, ENT.SOURCES, ENT.MATRICES],
      scope: escopoAplicado,
      filters: [],
      groupBy: [],
      metrics: ['count'],
      limit: teto,
      // MESMO array de `context.notes` (uma referência só, por contrato).
      notes: notas,
    },
    // De onde o modelo tira número — inclusive o universo de cada coleção, que
    // é o que impede "existem 3 sistemas" a partir de uma lista cortada em 50.
    aggregates: {
      inventory: {
        systems: { shown: itensSistemas.length, total: sistemas.total },
        sources: { shown: itensFontes.length, total: fontes.total },
        matrices: { shown: itensMatrizes.length, total: matrizes.total },
      },
    },
    // As linhas do cadastro. Sob `inventory`, e nunca sob `examples`: aqui a
    // lista É a resposta ("quais sistemas existem"), não uma amostra de evento.
    inventory: {
      systems: { items: itensSistemas },
      sources: { items: itensFontes },
      matrices: { items: itensMatrizes },
    },
    notes: notas,
  };
  context[CITABLE_KEY] = citaveisDoInventario(context);

  // Hash ANTES de qualquer redação — o hash é da EVIDÊNCIA, não do pseudônimo.
  return { context, contextHash: hashOf(context), scopeNames };
}

/**
 * Monta o contexto do RECORTE.
 *
 * @param {object} db    handle JÁ tenant-scoped (o módulo não resolve tenant)
 * @param {object} cds
 * @param {{scope: object, spec: object, nowMs?: number, maxFindings?: number, maxAttrs?: number}} opts
 *   `spec` é OBRIGATÓRIO: o retrato padrão é o `DEFAULT_SPEC` do planner,
 *   passado explicitamente. Default silencioso aqui faria 18 chamadas
 *   analisarem a janela errada com a suíte verde — parâmetro que muda a
 *   RESPOSTA nunca é opcional.
 * @returns {Promise<{context: object, contextHash: string, scopeNames: object}>}
 */
async function buildScopedContext(db, cds, {
  scope, spec, nowMs = Date.now(), maxFindings, maxAttrs, analysisFallback = false,
  // `criticidadePorRegra`: a agregação cruzada regra × nível, que SÓ a narrativa
  // pede (PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §3.3). Sem a opção o contexto é byte
  // a byte o de hoje — a conversa nunca a passa, e TC-IAS3-4 prova.
  criticidadePorRegra = false,
} = {}) {
  if (!db || !cds) throw new TypeError('buildScopedContext: db e cds são obrigatórios');
  if (!spec || typeof spec !== 'object') {
    throw new TypeError('buildScopedContext: spec é obrigatório (use o DEFAULT_SPEC do planner explicitamente)');
  }
  // ── NOTAS: as do PLANO entram PRIMEIRO ───────────────────────────────────
  // `spec.notes` é o registro do que o `validateSpec` já teve de descartar:
  // campo fora da vista, nome de matriz que não resolveu, valor de domínio
  // inválido, pseudônimo de outro turno, filtro que aponta para fora do teto.
  // Começar a lista vazia APAGAVA esse registro, e o efeito era o pior possível:
  // "matriz LGPD" que não resolveu segue como filtro por um nome inexistente, a
  // consulta devolve ZERO, e o modelo — sem nenhuma nota no contexto — lê o zero
  // como "não há achados" e entrega um falso negativo com convicção. A nota é o
  // que permite à resposta dizer "não consegui resolver esse rótulo" ANTES do
  // número (regra das notas em `chat-scoped`).
  //
  // Cópia rasa de propósito: o array é do chamador (o plano aplicado ainda vive
  // no handler) e as notas do EXECUTOR não podem aparecer lá por efeito colateral
  // — o plano do planner descreve o planejamento, este bloco descreve a execução.
  const notas = (Array.isArray(spec.notes) ? spec.notes : [])
    .filter((n) => n && typeof n === 'object' && !Array.isArray(n))
    .map((n) => ({ ...n }));

  // A vista de CADASTRO sai por aqui, com as notas do plano JÁ semeadas: ela lê
  // três coleções de catálogo e não tem janela, dimensão nem exemplo, então
  // nada do fluxo abaixo (período, agrupamento, série, top-K) se aplica a ela.
  // O desvio vem ANTES do `viewName` de propósito — no registry das vistas de
  // evento `inventory` não existe, e cair no default mandaria a pergunta "o que
  // está configurado?" para o retrato de achados com uma nota `view_unknown`.
  if (spec.view === INVENTORY_VIEW) return inventario(db, cds, { scope, notas, spec });

  const viewName = VIEWS[spec.view] ? spec.view : 'findings';
  if (!VIEWS[spec.view]) notas.push({ code: 'view_unknown', requested: spec.view == null ? null : String(spec.view) });
  const view = VIEWS[viewName];

  const k = inteiroLimitado(maxFindings, CONTEXT_MAX_FINDINGS, CONTEXT_MAX_FINDINGS);
  const atributosPorLinha = inteiroLimitado(maxAttrs, FINDING_ATTRS, FINDING_ATTRS);
  // `limit` do plano só pode ESTREITAR os exemplos: `maxFindings` é o teto do
  // produto e `SPEC_MAX_ROWS` o teto do plano — nenhum plano compra mais linhas.
  const limitePedido = inteiroLimitado(spec.limit, k, SPEC_MAX_ROWS);
  const kExemplos = Math.min(limitePedido, k);

  const janela = periodoDoSpec(spec, nowMs, notas);
  const comparar = querComparacao(spec);
  const anterior = comparar ? janelaAnterior(janela) : null;

  const { names: scopeNames, missing } = await resolveScopeNames(db, cds, scope);
  for (const dim of missing) notas.push({ code: 'scope_not_found', dimension: dim });

  const { clausulas: clausulasEscopo, aplicado: escopoAplicado } = clausulasDeEscopo(viewName, scope, notas);
  const { clausulas: clausulasFiltro, aplicados: filtrosAplicados } = filtrosDoSpec(view, spec, notas);
  notasDeConflito(scope, filtrosAplicados, notas);
  const base = [...clausulasEscopo, ...clausulasFiltro];

  const dimensoes = dimensoesDoSpec(view, spec, notas);
  const metricas = metricasDoSpec(view, spec, notas);

  // ── Agregados: TUDO no banco, atual e (quando pedida) a janela deslocada ──
  const totalAtual = await contar(db, cds, view, base, janela);
  const totalAnterior = anterior ? await contar(db, cds, view, base, anterior) : null;

  // Paralelismo no MESMO molde do irmão (context-builder.js:112 — 4 consultas
  // em `Promise.all` sobre o handle da tx): poucas consultas, todas curtas.
  // `MAX_DIMENSIONS` é o teto que mantém a rajada nessa ordem de grandeza —
  // sem ele, um plano com 8 agrupamentos viraria 16 consultas concorrentes
  // dentro da tx, que é onde a IA-F1 mediu travamento.
  const dimensoesAgrupaveis = dimensoes.filter((d) => d !== 'day');
  const gruposAtuais = await Promise.all(dimensoesAgrupaveis.map((d) => agrupar(db, cds, view, view.dimensions[d], base, janela)));
  const gruposAnteriores = anterior
    ? await Promise.all(dimensoesAgrupaveis.map((d) => agrupar(db, cds, view, view.dimensions[d], base, anterior)))
    : null;

  // Regras: bloco próprio porque "quais regras disparam mais" é a pergunta que
  // o recorte de conformidade sempre acaba fazendo. Reusa o grupo já lido
  // quando `rule` também foi pedida como dimensão — nunca uma consulta a mais.
  let grupoRegras = null;
  if (view.dimensions.rule) {
    const idx = dimensoesAgrupaveis.indexOf('rule');
    grupoRegras = idx >= 0 ? gruposAtuais[idx] : await agrupar(db, cds, view, view.dimensions.rule, base, janela);
  }
  // S3 — a criticidade por regra (§3.3), lida AQUI, antes dos rótulos, para que
  // toda regra que ela cita tenha nome no catálogo mesmo quando `rule` não é uma
  // dimensão pedida. Sem a opção, nenhuma consulta a mais.
  const cruzado = (criticidadePorRegra && grupoRegras && view.dimensions.criticality)
    ? await agruparRegraPorCriticidade(db, cds, view, base, janela)
    : null;

  const serieDia = dimensoes.includes('day') ? await serieDiaria(db, cds, view, base, janela) : null;

  const metricasCalculadas = [];
  for (const m of metricas) {
    const cur = await medir(db, cds, view, view.metrics[m], base, janela);
    const prev = anterior ? await medir(db, cds, view, view.metrics[m], base, anterior) : null;
    metricasCalculadas.push({ metric: m, current: cur, previous: prev, delta: (cur != null && prev != null) ? calcularDelta(cur, prev) : null });
  }

  // ── Exemplos (linhas) e rótulos ─────────────────────────────────────────
  const linhas = await exemplos(db, cds, view, base, janela, kExemplos);
  const atributos = viewName === 'findings' ? await atributosDosExemplos(db, cds, linhas, atributosPorLinha) : new Map();

  // Rótulos: um lookup por catálogo, com a união BOUNDED dos IDs que o
  // contexto realmente cita (faixas + top de regras + exemplos + filtros).
  const idsPorCatalogo = new Map();
  const anote = (cat, id) => {
    if (!cat || id == null) return;
    if (!idsPorCatalogo.has(cat)) idsPorCatalogo.set(cat, []);
    idsPorCatalogo.get(cat).push(String(id));
  };
  dimensoesAgrupaveis.forEach((d, i) => {
    const cat = view.catalogo[d];
    if (!cat) return;
    for (const key of gruposAtuais[i].keys()) anote(cat, key);
  });
  if (grupoRegras) [...grupoRegras.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_RULES_SHOWN).forEach(([id]) => anote('rule', id));
  if (cruzado) for (const id of cruzado.keys()) anote('rule', id);
  for (const l of linhas) { anote(view.catalogo.rule, leia(l, 'rule_ID')); anote(view.catalogo.matrix, leia(l, 'matrix_ID')); anote(view.catalogo.source, leia(l, 'source_ID')); }
  for (const f of filtrosAplicados) {
    const cat = view.catalogo[f.field];
    if (!cat) continue;
    if (f.op === 'in') f.values.forEach((v) => anote(cat, v)); else anote(cat, f.value);
  }
  const mapasDeRotulo = new Map();
  await Promise.all([...idsPorCatalogo.entries()].map(async ([cat, ids]) => {
    mapasDeRotulo.set(cat, await rotulos(db, cds, cat, ids));
  }));
  const rotuloDe = (cat, id) => (id == null ? null : (mapasDeRotulo.get(cat)?.get(String(id)) ?? null));

  // ── Contexto ─────────────────────────────────────────────────────────────
  const byDimension = dimensoesAgrupaveis.map((d, i) => {
    const cat = view.catalogo[d];
    const bloco = montarBuckets(gruposAtuais[i], gruposAnteriores ? gruposAnteriores[i] : null,
      cat ? (kk) => rotuloDe(cat, kk) : null);
    return { dimension: d, shown: bloco.shown, total: bloco.total, buckets: bloco.buckets };
  });

  let topRules = null;
  if (grupoRegras) {
    const ordenadas = [...grupoRegras.entries()].sort((a, b) => (b[1] - a[1]) || String(a[0]).localeCompare(String(b[0])));
    topRules = {
      shown: Math.min(ordenadas.length, TOP_RULES_SHOWN),
      total: ordenadas.length,          // universo: nº de regras DISTINTAS no recorte
      items: ordenadas.slice(0, TOP_RULES_SHOWN).map(([id, n]) => ({ ruleId: id, name: rotuloDe('rule', id), count: n })),
    };
  }

  // S3 — a criticidade por regra, dos dois lados (§3.3): `byCriticality` em cada
  // item de topRules e `byRule` em cada balde de criticidade — as regras do
  // recorte naquele nível, até MAX_BUCKETS, com `byRuleTotal` quando houver corte
  // (o universo sempre declarado, como nas outras listas). Ordem determinística
  // (contagem decrescente, desempate pela chave), porque os dois blocos entram no
  // hash. Sem a opção, nada disto existe e o contexto é o de hoje.
  if (cruzado) {
    if (topRules) {
      for (const it of topRules.items) {
        const porNivel = cruzado.get(String(it.ruleId)) || new Map();
        it.byCriticality = Object.fromEntries([...porNivel.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0])));
      }
    }
    const dimCrit = byDimension.find((d) => d.dimension === 'criticality');
    if (dimCrit) {
      for (const b of dimCrit.buckets) {
        const todas = [...cruzado.entries()]
          .filter(([, porNivel]) => porNivel.has(String(b.key)))
          .map(([ruleId, porNivel]) => ({ ruleId, name: rotuloDe('rule', ruleId), count: porNivel.get(String(b.key)) }))
          .sort((x, y) => (y.count - x.count) || String(x.ruleId).localeCompare(String(y.ruleId)));
        b.byRule = todas.slice(0, MAX_BUCKETS);
        if (todas.length > MAX_BUCKETS) b.byRuleTotal = todas.length;
      }
    }
  }

  const itensDeExemplo = linhas.map((l) => {
    const id = String(leia(l, 'ID'));
    const base_ = { id };
    for (const col of view.exampleColumns) {
      if (col === 'ID' || col === 'event_ID') continue;
      const v = leia(l, col);
      if (col.endsWith('_ID')) {
        const dim = col.slice(0, -3);
        base_[dim] = v == null ? null : { id: v, name: rotuloDe(view.catalogo[dim], v) };
      } else {
        base_[col] = v ?? null;
      }
    }
    const ev = atributos.get(String(leia(l, 'event_ID')));
    if (ev) { base_.occurredAt = ev.occurredAt; base_.attributes = ev.attributes; base_.attributesTruncated = ev.truncated; }
    return base_;
  });

  const context = {
    scope: {
      // `unscoped` explícito: sem ele, contexto sem escopo é indistinguível de
      // contexto com escopo que não resolveu — e o modelo generalizaria para o
      // tenant inteiro sem saber.
      unscoped: !scopeNames.system && !scopeNames.source && !scopeNames.matrix,
      system: scopeNames.system, source: scopeNames.source, matrix: scopeNames.matrix,
    },
    // O CONTRATO DO QUE FOI EXECUTADO (ver o cabeçalho). Cada campo aqui é o
    // EFETIVO, nunca o pedido: é este bloco que o handler persiste como
    // `AiTraces.plan` e devolve em `ChatResult.plan`, e é por ele ser derivado
    // da própria consulta que tela, trace e banco não podem mais divergir.
    analysis: {
      view: viewName,
      // Entidade e coluna de tempo viajam junto porque o bloco é lido anos
      // depois pela auditoria, quando o registry de vistas já mudou: `view`
      // sozinho não diz o que foi consultado se o registry evoluiu.
      entity: view.entity,
      timeField: view.timeColumn,
      period: {
        days: janela.days, from: janela.from, to: janela.to,
        // O dia em curso ENTRA na janela; declará-lo é o que impede o modelo de
        // tratar o último dia como fechado (ver `janelaDeDias`).
        partialDay: janela.partialDay,
      },
      // A janela anterior é o MESMO recorte deslocado — mesmas horas decorridas
      // nas duas pontas. É a comparabilidade que torna o delta uma medição.
      comparison: anterior
        ? { days: anterior.days, from: anterior.from, to: anterior.to, partialDay: anterior.partialDay }
        : null,
      // O TETO que foi ANDado em TODA consulta deste turno. Sem ele o bloco
      // descreveria um recorte mais largo do que o que rodou.
      scope: escopoAplicado,
      // Só os filtros que viraram CLÁUSULA, cada um com a coluna que ele
      // endereçou (`path`) e o valor que a cláusula usou.
      //
      // O RÓTULO vem AO LADO do valor, nunca no lugar dele. No lugar dele, o
      // registro deixava de reproduzir a consulta: "matriz = LGPD" não diz qual
      // linha foi filtrada, e um rótulo repetido ou renomeado depois torna o
      // trace inauditável. Ao lado, o modelo continua citando "matriz LGPD"
      // (§3.5-d) — o identificador que ele lê é o do contexto REDIGIDO, onde a
      // varredura de padrão do perímetro já trocou o UUID por pseudônimo; o
      // valor cru só existe nesta cópia, que é a que o trace persiste.
      filters: filtrosAplicados.map((f) => {
        const cat = view.catalogo[f.field];
        const identidade = { field: f.field, path: view.dimensions[f.field], op: f.op };
        const valores = f.op === 'in' ? { values: f.values } : { value: f.value };
        if (!cat) return { ...identidade, ...valores };
        return f.op === 'in'
          ? { ...identidade, ...valores, labels: f.values.map((v) => rotuloDe(cat, v)) }
          : { ...identidade, ...valores, label: rotuloDe(cat, f.value) };
      }),
      // Só os agrupamentos que viraram GROUP BY, com a coluna real: `source` na
      // vista de achados é `event.source_ID`, e é o caminho — não o apelido —
      // que descreve a consulta executada.
      groupBy: dimensoes.map((d) => (d === 'day'
        // `day` não é coluna: é a série por FAIXA de dia sobre a coluna de tempo
        // (não há função de data portável entre SQLite e HANA — ver `serieDiaria`).
        ? { field: 'day', path: view.timeColumn, bucket: 'day' }
        : { field: d, path: view.dimensions[d] })),
      metrics: ['count', ...metricas],
      // A marca da agregação cruzada (S3 §4.4), só quando ela rodou: o plano
      // gravado continua reproduzindo a consulta executada.
      ...(cruzado ? { criticalityByRule: true } : {}),
      // `limit` = linhas de EXEMPLO lidas de fato. O `limit` do plano só pode
      // estreitar: gravar o pedido faria o trace afirmar 50 linhas onde o teto
      // do produto leu 10.
      limit: kExemplos,
      // MESMO array de `context.notes` (uma referência só, por contrato): a
      // lista que o modelo lê e a que o trace persiste não podem divergir.
      notes: notas,
    },
    aggregates: {
      // O total do recorte. É daqui que sai "existem 1.284 falhas" — nunca do
      // tamanho de `examples`.
      total: { current: totalAtual, previous: totalAnterior, delta: calcularDelta(totalAtual, totalAnterior) },
      byDimension, topRules, byDay: serieDia, metrics: metricasCalculadas,
    },
    series: {
      current: { label: 'current', from: janela.from, to: janela.to, days: janela.days, total: totalAtual },
      previous: anterior ? { label: 'previous', from: anterior.from, to: anterior.to, days: anterior.days, total: totalAnterior } : null,
    },
    examples: {
      // Nome, `shown`/`total` e a nota de ordenação juntos: o modelo precisa
      // ler "10 de 1284 exemplos" sem depender de lembrar a regra do prompt.
      idPrefix: view.idPrefix,
      shown: itensDeExemplo.length,
      total: totalAtual,
      orderBy: view.orderExamples.join(', '),
      items: itensDeExemplo,
    },
    // O QUE NÃO FOI APLICADO — plano e executor na MESMA lista, na raiz porque é
    // aqui que a regra do `chat-scoped` manda o modelo olhar antes de dar
    // qualquer número. É o MESMO array de `analysis.notes` de propósito: são a
    // mesma verdade, e duas cópias poderiam divergir.
    notes: notas,
  };
  // Marcador estrutural da degradação (ADR-0038 r.6): o plano do turno foi
  // inválido nas DUAS tentativas, e a regra de prompt obriga a resposta a
  // ABRIR declarando que o recorte pedido não pôde ser aplicado — a degradação
  // nunca é silenciosa. A chave só existe quando verdadeira: turno normal não
  // a carrega, e o hash dos contextos normais não muda por causa dela.
  if (analysisFallback) context.analysisFallback = true;
  context[CITABLE_KEY] = enumerarCitaveis(context);

  // Hash ANTES de qualquer redação — o hash é da EVIDÊNCIA, não do pseudônimo
  // (mesmo contrato do irmão; a serialização canônica é a dele).
  return { context, contextHash: hashOf(context), scopeNames };
}

/**
 * O PLANO DE REGISTRO do turno: o que o handler grava em `AiTraces.plan` e
 * devolve em `ChatResult.plan`.
 *
 * É `context.analysis` — o bloco que descreve a consulta que RODOU —, mais o
 * marcador de degradação quando ele existe. Existe como função exportada, e não
 * como "pegue `context.analysis`", para que a fronteira tenha UM nome: quando o
 * bloco crescer, o handler e a UI não precisam saber. Devolve `null` para
 * contexto sem `analysis` — nunca um objeto vazio, que passaria por plano.
 *
 * NUNCA persista o spec do planner no lugar disto: o spec é o PEDIDO, e foi a
 * divergência entre o pedido gravado e a consulta executada que fez a tela
 * exibir chips de um recorte que nunca virou consulta.
 */
function executedPlan(context) {
  if (!context || typeof context !== 'object' || !context.analysis) return null;
  return {
    ...context.analysis,
    ...(context.analysisFallback ? { analysisFallback: true } : {}),
  };
}

/**
 * Ids propostos pelo modelo → só os que ESTÃO na lista citável do turno.
 *
 * Mora ao lado de `enumerarCitaveis` porque é a outra metade do mesmo contrato:
 * uma função enumera o que pode ser citado, a outra recusa o que não foi. Nasceu
 * no handler da conversa e ganhou o segundo consumidor com a narrativa (IA-F2a) —
 * duas cópias da mesma recusa divergiriam na primeira correção que alcançasse
 * uma só, e a correção aqui decide se um chip aponta para elemento real ou para
 * o vácuo.
 *
 * Descarte SILENCIOSO de propósito: âncora inválida é ausência de âncora, nunca
 * erro que derrube a resposta (a lição do `ANCHORS` malformado da IA-F1). Ordem
 * de chegada preservada e sem repetição.
 */
function filtrarAncoras(anchorIds, citaveis) {
  const permitidos = new Set(Array.isArray(citaveis) ? citaveis : []);
  const out = [];
  for (const a of Array.isArray(anchorIds) ? anchorIds : []) {
    if (typeof a === 'string' && permitidos.has(a) && !out.includes(a)) out.push(a);
  }
  return out;
}

module.exports = {
  buildScopedContext, resolveScopeNames, executedPlan, filtrarAncoras,
  // Exportadas para que a 2ª trava tenha quem a acuse DIRETAMENTE — sem
  // passar pelo planner, que é justamente a 1ª. Consumidor: TC-AJ-IA-4.
  filtrosDoSpec, dimensoesDoSpec,
  VIEWS, ESCOPO_POR_VISTA, OPS, CITABLE_KEY,
  // `FINDING_ATTRS` sai para a ficha técnica de IA, ao lado do irmão do contexto
  // de um achado: são os dois tetos que decidem quanto de cada linha vai ao modelo.
  CONTEXT_MAX_FINDINGS, FINDING_ATTRS, SPEC_MAX_DAYS, SPEC_MAX_ROWS,
  DEFAULT_PERIOD_DAYS, INVENTORY_MAX_ROWS, hashOf,
};
