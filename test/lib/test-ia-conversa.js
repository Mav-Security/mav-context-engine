#!/usr/bin/env node
'use strict';

// TC-IAC2-1..40 — o copiloto CONVERSACIONAL (IA-F1c): conversa persistida,
// planner de análise, executor determinístico, idempotência do turno e
// visibilidade por dono.
//
// TC-CPR-6..10 e 15..19 — a vista de CADASTRO (`inventory`): "o que existe
// configurado aqui?" respondido com os NOMES do cadastro sob o teto da conversa,
// o recorte que essa vista não sabe executar descartado com nota por campo, e a
// vista de evento intacta ao lado. Os casos 15..19 medem o que os 6..10 tinham
// de graça: o UNIVERSO de cada coleção (nunca o tamanho da página), o TETO de
// linhas amarrado ao `limit` do plano, e a CASCATA de vínculos com dado real —
// as três coisas que passavam verdes com a guarda removida.
//
// ── A classe de defeito que os casos 31-40 fecham ───────────────────────────
//
// O planner aceitava recortes que o executor não sabe executar; o executor os
// descartava em silêncio na ponta; e o `plan` gravado no trace — mais os chips
// da tela, que leem o mesmo objeto — AFIRMAVAM um recorte que nunca virou
// consulta. O modelo recebia o total do escopo e respondia "existem 1.284
// achados de P000123" com convicção: responder com certeza a uma pergunta
// diferente da que foi feita, que é o defeito que este produto inteiro existe
// para evitar.
//
// As quatro decisões que fecham a classe, e onde cada uma é provada:
//   D1  o EXECUTOR é a fonte da verdade do que foi analisado (`context.analysis`
//       é o que vira `AiTraces.plan` e `ChatResult.plan`)     → 33, 20, 21, 18
//   D2  o planner só aceita o que o executor executa; o resto
//       é DESCARTADO com nota, nunca convertido               → 31, 32, 34, 35, 36
//   D3  as notas do plano chegam ao contexto do modelo        → 34
//   D4  o prompt do planner parou de prometer o inexistente   → (o próprio 31,
//       que é a régua do que pode ser prometido)
//
// ── Por que esta bateria não é um teste de unidade "puro" ───────────────────
//
// O desenho do PLAN_CTX_IA_CONVERSA vive na ORDEM das fases do handler `chat`
// (fast-path → validações → planner → tx1 → geração → tx2), e nenhuma função
// isolada carrega essa ordem. Testar as partes provaria que cada peça funciona
// sozinha — exatamente o que já é verdade quando o produto está quebrado.
//
// Então o handler REAL é executado, com três fronteiras dubladas e NENHUM
// atalho no meio:
//
//   • BANCO — motor em memória que interpreta **CQN de verdade** (`cds.ql`),
//     com caminho de associação (`event.source.system_ID`), GROUP BY, janela,
//     ordenação, limite e as DUAS unicidades de `AiMessages`. É isso que
//     permite ASSERTAR NO CQN CAPTURADO (TC-IAC2-22/23) em vez de acreditar no
//     resultado: a consulta é o contrato entre o perímetro e o dado.
//   • HTTP do Orchestration — dublado por `orchestration._setHttp`, falando o
//     shape MEDIDO do serviço (`orchestration_result.choices[0].message.content`
//     + `finish_reason` + `usage.*`; bloqueio = 400 com os marcadores do filtro).
//     O prompt que o produto monta viaja INTEIRO por aqui, e é dele que saem as
//     provas de histórico, escopo e pseudônimo — nunca de um espião interno.
//   • `cds.tx` — transação curta com rollback real (snapshot/restore) e contador
//     de transações ABERTAS, que é a régua da invariante do §3.1.
//
// Duas regras que valem para cada caso abaixo:
//
//   a) O dublê fala a língua do CONTRATO (nomes de campo como o servidor
//      publica: `event_ID`, `conversation_ID`, `clientTurnId`, `destinationName`),
//      nunca a do código sob teste.
//   b) Asserção de texto de prompt é por `includes()` LITERAL — regex dentro de
//      gerador de string quebra (lição medida na IA-F1).
//
// ── Mutações que esta bateria discrimina (reverter após cada) ───────────────
//   M1  remover `history` de `mensagens()`                  → TC-IAC2-2
//   M2  remover o WHERE de escopo do executor               → TC-IAC2-3
//   M3  remover o re-check de `turns` na fase 2             → TC-IAC2-7
//   M4  remover a guarda de dono da leitura                 → TC-IAC2-8
//   M5  `validateSpec` aceitar campo fora da vista          → TC-IAC2-20
//   M6  remover o AND do escopo na interseção               → TC-IAC2-22
//   M7  remover o filtro `anchorIds ⊆ CITABLE_IDS`          → TC-IAC2-26
//   M8  remover fast-path E árbitro do turno                → TC-IAC2-25
//   M9  remover a conferência de dono em `turnoPersistido`  → TC-IAC2-29
//   M10 remover a conferência da PERGUNTA na chave de idempotência → TC-IAC2-25
//       (suíte de superfície): id reusado com pergunta OUTRA devolvia a resposta
//       anterior em silêncio, `replayed: true` e custo zero — medido no vivo
//
// ── 2ª bateria (as correções da revisão adversarial), medida em 2026-09-03 ──
// 16 mutações aplicadas uma a uma, com os 4 arquivos conferidos por hash depois
// de cada reversão. **16/16 mortas.**
//   M10 `camposFiltraveis` aceita bucket (planner > executor)   → 31 (e 34)
//   M11 `ne` fora de FILTER_OPS + degradação para `eq`          → 32, 35
//   M12 o trace persiste o SPEC DO PLANNER                      → 33 (e 18/20/21/38)
//   M13 `buildScopedContext` começa `notas` vazio               → 34 (e 20/21/22/24/36)
//   M14 `ehEscalar` aceita objeto                               → 36
//   M15 `redigirNomesDoEscopo` devolve o nome CRU               → 37
//   M16 `janelaAnterior` desloca só o INÍCIO                    → 38
//   M17 derrota do token otimista por RETORNO, não exceção      → 39
//   M18 INSERT antecipado da conversa nova                      → 40 (e 12 outros)
//   M19 `arbitrarClientTurnId` sem conferência de dono          → 29
//   M20 `AiConversations` cortada por `createdAt`               → 14
//   M21 planner anuncia métrica `p95` inexistente no executor   → 31 (e 24)
//   M22 executor PERDE a dimensão `status` que o planner aceita → 31 (e 33/34/35)
//   M23 executor monta `=` para `ne`                            → 32, 35
//   M24 `analysis.groupBy` grava o PEDIDO, não o agregado       → 33 (e 20)
//   M25 `ChatResult.plan` diverge do `plan` do trace            → 33
//
// ── 3ª bateria (a vista de CADASTRO), medida em 2026-09-06 ─────────────────
// 5 mutações aplicadas uma a uma, com os arquivos conferidos por hash depois de
// cada reversão. **5/5 mortas.**
//   M-B1 remover `inventory` de `ANALYSIS_VIEWS`                → TC-CPR-6
//   M-B2 `validarInventario` deixa de anotar `period`           → TC-CPR-8
//   M-B3 `inventario()` não restringe `Systems` por `ID`        → TC-CPR-7
//   M-B4 `inventario()` não soma `system:<uuid>` a CITABLE_IDS  → TC-CPR-6
//   M-B5 remover o ramo `kind` da paridade                      → TC-CPR-10
//
// ── 4ª bateria (a revisão adversarial do inventário), 2026-09-06 ───────────
// A 3ª bateria deixou três guardas do executor SEM caso que as matasse: o
// universo de cada coleção só era conferido por `total >= 1`, o teto de linhas
// nunca virava asserção, e a cascata de vínculos (`porTipo`, a união de
// alternativas, `sistemasDasFontes`) só rodava no ramo degenerado — escopo com
// UUID que não existe em tabela nenhuma, em que todo vínculo sai nulo. Guarda
// sem caso que a mate é dead code com aparência de cobertura, e as três
// mutações abaixo passavam VERDES. 5 mutações, uma a uma, com o arquivo de
// produção conferido por hash depois de cada reversão. **5/5 mortas.**
//   M-B6  `lerColecao` larga o COUNT (`total: linhas.length`)      → TC-CPR-15
//   M-B7  `lerColecao` sem `.limit` e `topo` sem `.slice`          → TC-CPR-15
//   M-B8  `porTipo` perde a alternativa `connectorType` NULO       → TC-CPR-16, 18
//   M-B9  `if (tipoDaFonte && !s.matrix)` vira `if (tipoDaFonte)`  → TC-CPR-19
//   M-B10 sem o `notas.push` de `inventory_scope_axes_incompatible`→ TC-CPR-19
//
// ── 5ª bateria (o REGIME DE CACHE do trace), 2026-09-07 ────────────────────
// A colisão da UNIQUE `cache` de `AiTraces` atravessou uma entrega inteira com
// esta suíte VERDE, porque o motor abaixo emulava o SQLite: lá o nulo de
// `finding` isenta a linha da chave, no HANA ele PARTICIPA dela. Com a vista de
// cadastro — determinística, sem `period` — o 2º turno da mesma pergunta passou
// a chegar à UNIQUE com a tupla do 1º, derrubar a transação do turno e devolver
// 409 sobre plano e resposta já pagos. As duas correções que os casos discriminam
// são de camadas diferentes: o DISCRIMINADOR (`AiTraces.cacheKey`) e a
// CLASSIFICAÇÃO (colisão não provada não é corrida).
//   M-C1 `traceDoTurno` sem `cacheKey` (regime de cache indistinto) → 41
//   M-C2 `cacheKey` do chat = `contextHash` (o chat volta à chave)  → 41
//   M-C3 `cacheKey` do explain = uuid (a dedup do achado morre)     → 42
//   M-C4 `cacheKey` fora da `chave` do SELECT do cache (a linha de outro
//        modelo, ou a anterior à coluna, seria servida)              → 42
//   M-C5 `ocupada = true` sem a prova de `posicaoTomada`            → 43(a,b)
//   M-C6 sem a invariante de `conversaNova`                         → 44
//   M-C7 `posicaoTomada` fixo em `true` (over-correction ao contrário) → 43(a,b)
//   M-C8 `cacheKey` fora da `@assert.unique.cache` do schema          → 45
// O DETECTOR do dialeto não cabe em suíte: vive em `scripts/probe-aitraces-cache-null.js`
// (exige HANA e credencial de tenant — o cabeçalho dele explica).
//
// Node puro: sem servidor CAP, sem banco, sem rede.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const cds = require('@sap/cds');

// ── silêncio ANTES de qualquer módulo do produto ────────────────────────────
// `cds.log` é capturado no topo de `ai-service.js`; trocá-lo depois não teria
// efeito. TC-IAC2-43 e TC-IAC2-44 capturam `LOG.error` por `comLogDeErro`
// e afirmam seu diagnóstico; os outros casos usam o logger mudo.
const MUDO = { trace() {}, debug() {}, info() {}, log() {}, warn() {}, error() {} };
// `cds.debug` é derivado de `cds.log`: fixar o log MUDO o anula, e sem ele o
// carregador do modelo (`lib/compile/load.js`) quebra. Guardado aqui, ANTES do
// silêncio, para ser reposto só enquanto o CSN é lido (ver `carregarCSN`).
const CDS_DEBUG_REAL = cds.debug;
Object.defineProperty(cds, 'log', { value: () => MUDO, configurable: true, writable: true });

const orchestration = require('../../srv/lib/ai/orchestration.js');
const destinations = require('../../srv/lib/destinations.js');
const metering = require('../../srv/lib/ai/metering.js');
// A apuração da PLATAFORMA (ADR-0040): o espelho `aiTokens` é DECLARADO ao
// acumulador em memória — TC-IAC2-13 o lê de lá; o banco do dublê nunca o vê.
const plataforma = require('../../srv/lib/metering/index.js');
const planner = require('../../srv/lib/ai/analysis-planner.js');
const executor = require('../../srv/lib/ai/context-builder-scoped.js');
const redactor = require('../../srv/lib/ai/redactor.js');
const policy = require('../../srv/lib/ai/model-policy.js');
const retention = require('../../srv/lib/retention.js');

const ENT = {
  FINDINGS: 'mav.context.Findings',
  EVENTS: 'mav.context.Events',
  RULES: 'mav.context.Rules',
  RULE_VERSIONS: 'mav.context.RuleVersions',
  MATRICES: 'mav.context.RuleMatrices',
  SOURCES: 'mav.context.Sources',
  SYSTEMS: 'mav.context.Systems',
  JOBS: 'mav.context.Jobs',
  TRACES: 'mav.context.AiTraces',
  CONVERSATIONS: 'mav.context.AiConversations',
  MESSAGES: 'mav.context.AiMessages',
  AI_COUNTERS: 'mav.context.AiConsumptionCounters',
  COUNTERS: 'mav.context.ConsumptionCounters',
};

// ════════════════════════════════════════════════════════════════════════════
// MOTOR DE BANCO SOBRE CQN REAL
// ════════════════════════════════════════════════════════════════════════════

/**
 * Associações que o modelo declara (db/schema.cds) e que o CQN do produto
 * atravessa. Sem elas, `event.source.system_ID` — o caminho pelo qual o TETO da
 * conversa alcança `Findings` (ADR-0027: fonte e sistema NÃO são
 * desnormalizados) — seria `undefined`, e o teste do escopo passaria por vácuo.
 */
const ASSOCS = {
  [ENT.FINDINGS]: { event: { fk: 'event_ID', alvo: ENT.EVENTS } },
  [ENT.EVENTS]: { source: { fk: 'source_ID', alvo: ENT.SOURCES } },
  [ENT.SOURCES]: { system: { fk: 'system_ID', alvo: ENT.SYSTEMS } },
  [ENT.JOBS]: { source: { fk: 'source_ID', alvo: ENT.SOURCES } },
  [ENT.MESSAGES]: {
    conversation: { fk: 'conversation_ID', alvo: ENT.CONVERSATIONS },
    trace: { fk: 'trace_ID', alvo: ENT.TRACES },
  },
};

/**
 * As unicidades REAIS do schema. São árbitro de BANCO, não guarda de runtime —
 * emulá-las é o que torna honestos os casos de corrida (TC-IAC2-7), de retry
 * (TC-IAC2-25) e de dono alheio (TC-IAC2-29).
 *
 * O NULO PARTICIPA da chave sempre que ALGUMA coluna dela está preenchida — a
 * semântica MEDIDA do HANA no container do DEV, onde dois traces de chat com a
 * mesma tupla derrubam o INSERT com
 *   `code 301 ... unique constraint violated: Table(MAV_CONTEXT_AITRACES),
 *    Index(MAV_CONTEXT_AITRACES_CACHE) ... value=';11,chat-scoped;2,v1;64,7d0ef26055…'`
 * e o `;` inicial é o `finding` nulo ocupando a sua posição. Fica de fora só a
 * linha com a chave INTEIRA nula, e é isso que deixa a `turno` [clientTurnId]
 * aceitar uma mensagem de assistente por turno (todas com o campo nulo).
 *
 * Quem trata nulo como distinto é o SQLite. Este dublê emulava ESSE dialeto, e
 * é por isso que a colisão do 2º turno da mesma pergunta passava verde na suíte
 * e virava 409 em produção — a razão de o TC-IAC2-41 conferir as tuplas no
 * PAYLOAD que o produto envia, e não no veredito de quem o recebe.
 */
const UNICOS = {
  [ENT.MESSAGES]: [
    { nome: 'ordem', cols: ['conversation_ID', 'seq'] },
    { nome: 'turno', cols: ['clientTurnId'] },
  ],
  [ENT.TRACES]: [{ nome: 'cache', cols: ['finding_ID', 'promptId', 'promptVersion', 'contextHash', 'cacheKey', 'locale'] }],
  [ENT.AI_COUNTERS]: [{ nome: 'rica', cols: ['period', 'operation', 'model'] }],
  [ENT.COUNTERS]: [{ nome: 'espelho', cols: ['period', 'metric'] }],
};

/** Igualdade de COLUNA DE CHAVE: nulo casa com nulo, e nunca com string vazia. */
const ehNulo = (v) => v === null || v === undefined;
const mesmaColuna = (a, b) => (ehNulo(a) || ehNulo(b) ? ehNulo(a) && ehNulo(b) : String(a) === String(b));

const clone = (o) => JSON.parse(JSON.stringify(o));

/**
 * Nomes ACHATADOS que as projeções `@readonly` publicam (srv/ai-service.cds) —
 * a guarda de visibilidade roda na camada de SERVIÇO e filtra por eles, não
 * pelas colunas físicas. Sem esta tabela o dublê falaria a língua do banco onde
 * o produto fala a do contrato, e a guarda pareceria filtrar tudo.
 */
const ALIAS_DE_PROJECAO = {
  [ENT.MESSAGES]: { conversationId: 'conversation_ID', traceId: 'trace_ID' },
  [ENT.TRACES]: { conversationId: 'conversation_ID', findingId: 'finding_ID' },
  [ENT.CONVERSATIONS]: { systemId: 'system_ID', sourceId: 'source_ID', matrixId: 'matrix_ID' },
};

// ── O dublê é estrito contra o CSN ──────────────────────────────────────────
// Sem isto, um CQN sobre entidade que não existe devolvia `[]` e uma coluna
// inexistente devolvia `undefined` — e `renameConversation`/`deleteConversation`,
// que só rodam sob este dublê, ficavam sem prova: trocar o nome da entidade no
// CQN deles não derrubava caso nenhum (achado A18).
//
// A fonte da verdade é o CSN REAL (`cds.load` do schema, 117 ms medidos), nunca
// uma segunda lista mantida à mão — duas cópias do modelo divergiriam na
// primeira coluna nova. Do CSN saem o nome do elemento e, para associação, a
// chave achatada que o banco materializa (`conversation` ⇒ `conversation_ID`).
let CSN_COLS = null;   // Map<entidade, Set<coluna>>

async function carregarCSN() {
  // Repõe o `cds.debug` REAL (guardado antes do silêncio) só enquanto o modelo é
  // lido: forjar um substituto exigiria adivinhar a interface que o carregador
  // usa (`TRACE?.time`), e adivinhar contrato de lib é o que a Diretiva 7 proíbe.
  const debugAntes = cds.debug;
  Object.defineProperty(cds, 'debug', { value: CDS_DEBUG_REAL, configurable: true, writable: true });
  let csn;
  try {
    csn = await cds.load(path.join(__dirname, '..', '..', 'db', 'schema.cds'));
  } finally {
    Object.defineProperty(cds, 'debug', { value: debugAntes, configurable: true, writable: true });
  }
  CSN_COLS = new Map();
  for (const [nome, def] of Object.entries(csn.definitions)) {
    if (def.kind !== 'entity') continue;
    const cols = new Set();
    for (const [c, el] of Object.entries(def.elements || {})) {
      cols.add(c);
      if (el.type === 'cds.Association' || el.type === 'cds.Composition') cols.add(`${c}_ID`);
    }
    CSN_COLS.set(nome, cols);
  }
  return CSN_COLS.size;
}

function exigirEntidade(entidade) {
  if (!CSN_COLS) return;                       // antes do carregamento: nada a afirmar
  if (!CSN_COLS.has(entidade)) throw new Error(`entidade fora do CSN do dublê: ${entidade}`);
}

function exigirColuna(entidade, coluna) {
  if (!CSN_COLS) return;
  const cols = CSN_COLS.get(entidade);
  if (!cols) throw new Error(`entidade fora do CSN do dublê: ${entidade}`);
  if (!cols.has(coluna)) throw new Error(`coluna fora do CSN do dublê: ${entidade}.${coluna}`);
}

/** Valor de um `ref` do CQN, atravessando associação quando o ref tem saltos. */
function valorDe(banco, entidade, linha, ref) {
  if (!linha) return undefined;
  if (!Array.isArray(ref)) return undefined;
  if (ref.length === 1) {
    const coluna = (ALIAS_DE_PROJECAO[entidade] || {})[ref[0]] || ref[0];
    exigirColuna(entidade, coluna);
    return linha[coluna];
  }
  const assoc = (ASSOCS[entidade] || {})[ref[0]];
  if (!assoc) throw new Error(`associação não declarada no dublê: ${entidade}.${ref[0]}`);
  const alvo = (banco.tabelas[assoc.alvo] || []).find((r) => String(r.ID) === String(linha[assoc.fk]));
  return valorDe(banco, assoc.alvo, alvo, ref.slice(1));
}

/** Tokens planos do `where` → predicados legíveis (o produto só usa `and`). */
function predicados(where) {
  const t = where || [];
  const out = [];
  let i = 0;
  while (i < t.length) {
    if (t[i] === 'and') { i += 1; continue; }
    const esq = t[i];
    const op = t[i + 1];
    const dir = t[i + 2];
    if (!esq || !esq.ref) throw new Error(`where não suportado pelo dublê: ${JSON.stringify(t)}`);
    let valor;
    if (dir && Object.prototype.hasOwnProperty.call(dir, 'val')) valor = dir.val;
    else if (dir && dir.list) valor = dir.list.map((x) => x.val);
    out.push({ campo: esq.ref.join('.'), ref: esq.ref, op, valor });
    i += 3;
  }
  return out;
}

function casa(p, banco, entidade, linha) {
  const v = valorDe(banco, entidade, linha, p.ref);
  const igual = (a, b) => (b === null || b === undefined ? a === null || a === undefined : String(a) === String(b));
  switch (p.op) {
    case '=': return igual(v, p.valor);
    case '!=': return !igual(v, p.valor);
    case '>=': return v != null && String(v) >= String(p.valor);
    case '>': return v != null && String(v) > String(p.valor);
    case '<': return v != null && String(v) < String(p.valor);
    case '<=': return v != null && String(v) <= String(p.valor);
    case 'in': return (p.valor || []).some((x) => igual(v, x));
    default: throw new Error(`operador não suportado pelo dublê: ${p.op}`);
  }
}

function agregar(col, grupo, banco, entidade) {
  if (col.func === 'count') return grupo.length;
  if (col.func === 'avg') {
    const ns = grupo.map((l) => Number(valorDe(banco, entidade, l, col.args[0].ref))).filter(Number.isFinite);
    return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
  }
  throw new Error(`função não suportada pelo dublê: ${col.func}`);
}

function rodarSelect(banco, q) {
  const S = q.SELECT;
  const entidade = S.from.ref.join('.');
  const todas = banco.tabelas[entidade] || [];
  const preds = predicados(S.where);
  // A coluna do predicado é conferida ANTES do filtro: o banco recusa `WHERE
  // colunaQueNaoExiste = ?` mesmo com a tabela vazia, e conferir só dentro do
  // filtro faria a estritura depender de haver linha semeada.
  for (const p of preds) {
    if (p.ref.length !== 1) continue;
    exigirColuna(entidade, (ALIAS_DE_PROJECAO[entidade] || {})[p.ref[0]] || p.ref[0]);
  }
  let linhas = todas.filter((l) => preds.every((p) => casa(p, banco, entidade, l)));

  const temAgregado = (S.columns || []).some((c) => c.func);
  if (temAgregado) {
    const grupos = new Map();
    if (S.groupBy) {
      for (const l of linhas) {
        const k = S.groupBy.map((g) => {
          const v = valorDe(banco, entidade, l, g.ref);
          return v == null ? ' null' : String(v);
        }).join('');
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(l);
      }
    } else {
      grupos.set('*', linhas);
    }
    return [...grupos.values()].map((grupo) => {
      const o = {};
      for (const c of S.columns) {
        if (c.func) o[c.as] = agregar(c, grupo, banco, entidade);
        else o[c.as || c.ref[c.ref.length - 1]] = valorDe(banco, entidade, grupo[0], c.ref);
      }
      return o;
    });
  }

  if (S.orderBy) {
    linhas = linhas.slice().sort((a, b) => {
      for (const o of S.orderBy) {
        const va = valorDe(banco, entidade, a, o.ref);
        const vb = valorDe(banco, entidade, b, o.ref);
        if (va === vb) continue;
        const cmp = String(va) < String(vb) ? -1 : 1;
        return o.sort === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }
  if (S.limit && S.limit.rows) linhas = linhas.slice(0, Number(S.limit.rows.val));

  const projetadas = linhas.map((l) => {
    if (!S.columns) return { ...l };
    const o = {};
    for (const c of S.columns) o[c.as || c.ref[c.ref.length - 1]] = valorDe(banco, entidade, l, c.ref);
    return o;
  });
  return S.one ? (projetadas[0] ?? null) : projetadas;
}

function violacaoUnica(entidade, nome) {
  // Shape MEDIDO do @cap-js/sqlite (errors.js:289 classifica por `errcode`, não
  // por texto — nome de constraint difere entre dialetos).
  const e = new Error(`UNIQUE constraint failed: ${entidade}.${nome}`);
  e.errcode = 2067;
  return e;
}

/**
 * SABOTAGEM DE INSERT — `(entidade, linha) => nome do índice | null`.
 *
 * É o único jeito de exercitar, pelo handler REAL, uma colisão que ele NÃO
 * modela: as chaves modeladas (`ordem`, `turno`) têm cenário natural, mas uma
 * chave de OUTRA tabela — a `cache` de `AiTraces`, que foi o defeito de campo —
 * só colide quando o dado do tenant a leva a colidir, e semear esse dado aqui
 * seria reencenar o defeito em vez de medir a REAÇÃO a ele. O que os casos 43/44
 * precisam é da reação: colisão não provada NÃO pode virar `ai_conversation_busy`.
 *
 * `montar()` a desarma, para uma sabotagem esquecida não envenenar o caso vizinho.
 */
let sabotarInsert = null;

function executar(banco, q) {
  if (q.SELECT) {
    const entidade = q.SELECT.from.ref.join('.');
    exigirEntidade(entidade);
    banco.ops.push({ tipo: 'SELECT', entidade, q });
    return rodarSelect(banco, q);
  }
  if (q.INSERT) {
    const entidade = q.INSERT.into.ref.join('.');
    exigirEntidade(entidade);
    banco.ops.push({ tipo: 'INSERT', entidade, q });
    const linhas = banco.tabelas[entidade] || (banco.tabelas[entidade] = []);
    let ultimo = null;
    for (const bruta of q.INSERT.entries) {
      const linha = { ID: bruta.ID || cds.utils.uuid(), ...bruta };
      const sabotado = sabotarInsert && sabotarInsert(entidade, linha);
      if (sabotado) throw violacaoUnica(entidade, sabotado);
      for (const u of UNICOS[entidade] || []) {
        // Só a linha com a chave INTEIRA nula fica fora do índice (semântica
        // medida do HANA — ver UNICOS); com qualquer coluna preenchida, os nulos
        // das outras comparam IGUAIS entre si.
        if (u.cols.every((c) => ehNulo(linha[c]))) continue;
        if (linhas.some((r) => u.cols.every((c) => mesmaColuna(r[c], linha[c])))) {
          throw violacaoUnica(entidade, u.nome);
        }
      }
      linhas.push(linha);
      ultimo = linha;
    }
    return { ID: ultimo && ultimo.ID };
  }
  if (q.UPDATE) {
    const entidade = q.UPDATE.entity.ref.join('.');
    exigirEntidade(entidade);
    banco.ops.push({ tipo: 'UPDATE', entidade, q });
    const preds = predicados(q.UPDATE.where);
    const alvo = (banco.tabelas[entidade] || []).filter((l) => preds.every((p) => casa(p, banco, entidade, l)));
    for (const l of alvo) Object.assign(l, q.UPDATE.data);
    return { changes: alvo.length };
  }
  if (q.DELETE) {
    // Molde do UPDATE: mesmos predicados, mesmo `{ changes }`. A diferença é
    // que a linha SAI da tabela — e é por isso que o ramo precisa existir aqui
    // em vez de ser simulado por um `UPDATE` de bandeira: o que a exclusão da
    // conversa promete é que uma contagem posterior devolva ZERO, e uma linha
    // marcada continua sendo contada.
    //
    // `DELETE` SEM `where` apaga a tabela inteira, como no banco de verdade.
    // Não é permissividade do dublê: é o que torna a anti-vacuidade do caso da
    // árvore capaz de morder — um `DELETE` a que o handler esqueceu o
    // predicado leva junto a conversa VIZINHA, e o caso mede exatamente isso.
    const entidade = q.DELETE.from.ref.join('.');
    exigirEntidade(entidade);
    banco.ops.push({ tipo: 'DELETE', entidade, q });
    const preds = predicados(q.DELETE.where);
    const linhas = banco.tabelas[entidade] || (banco.tabelas[entidade] = []);
    const restantes = linhas.filter((l) => !preds.every((p) => casa(p, banco, entidade, l)));
    const apagadas = linhas.length - restantes.length;
    banco.tabelas[entidade] = restantes;
    return { changes: apagadas };
  }
  throw new Error(`consulta não suportada pelo dublê: ${JSON.stringify(q).slice(0, 160)}`);
}

function criarBanco(tabelas) {
  const banco = { tabelas: clone(tabelas), ops: [] };
  banco.handle = { run: async (q) => executar(banco, q) };
  banco.linhas = (e) => banco.tabelas[e] || [];
  banco.selects = (e) => banco.ops.filter((o) => o.tipo === 'SELECT' && o.entidade === e);
  banco.inserts = (e) => banco.ops.filter((o) => o.tipo === 'INSERT' && o.entidade === e);
  banco.updates = (e) => banco.ops.filter((o) => o.tipo === 'UPDATE' && o.entidade === e);
  banco.deletes = (e) => banco.ops.filter((o) => o.tipo === 'DELETE' && o.entidade === e);
  return banco;
}

// ── cds.tx: transação CURTA, atômica, e contada ────────────────────────────
let BANCO = null;
let txAbertas = 0;
cds.tx = async (ctx, fn) => {
  if (!BANCO) throw new Error('nenhum banco montado para esta transação');
  const antes = clone(BANCO.tabelas);
  txAbertas += 1;
  try {
    return await fn(BANCO.handle);
  } catch (e) {
    BANCO.tabelas = antes;   // rollback REAL — nada meio-gravado
    throw e;
  } finally {
    txAbertas -= 1;
  }
};
// Consulta AWAITADA sem tx (guarda de visibilidade de `AiMessages`).
cds.db = { run: async (q) => executar(BANCO, q) };

// ════════════════════════════════════════════════════════════════════════════
// DUBLÊ DO ORCHESTRATION — fala o shape MEDIDO do serviço
// ════════════════════════════════════════════════════════════════════════════

const MAX_TOKENS_PLANO = policy.policyOf('copilot.plan').model_params.max_tokens;
const MAX_TOKENS_CHAT = policy.policyOf('copilot.chat').model_params.max_tokens;
const MAX_TOKENS_EXPLAIN = policy.policyOf('finding.explain').model_params.max_tokens;
const MAX_TOKENS_TITULO = policy.policyOf('copilot.title').model_params.max_tokens;
const MAX_TOKENS_BRANCH = policy.policyOf('copilot.branch').model_params.max_tokens;
const TETOS_DA_BANCADA = [MAX_TOKENS_PLANO, MAX_TOKENS_CHAT, MAX_TOKENS_EXPLAIN, MAX_TOKENS_TITULO, MAX_TOKENS_BRANCH];
assert.strictEqual(new Set(TETOS_DA_BANCADA).size, TETOS_DA_BANCADA.length,
  'todas as operações da bancada precisam de tetos distintos para identificar a geração');

let chamadas = [];
let spansHttp = [];       // nº de transações ABERTAS no instante de cada POST

const USO_PLANO = { prompt: 120, completion: 40 };
const USO_CHAT = { prompt: 700, completion: 120 };
// Números PRÓPRIOS, e distintos dos outros dois: é assim que um caso prova que
// o consumo do título foi somado ao trace do turno — com uso igual ao do plano,
// a soma certa e a soma errada dariam o mesmo total.
const USO_TITULO = { prompt: 60, completion: 12 };
// O resumo da bifurcação é gerado no PREPARO, fora de turno — não há trace onde
// somá-lo; o que os casos medem é a linha rica da operação e o texto que voltou.
const USO_BRANCH = { prompt: 90, completion: 30 };

function corpoOk(texto, { finishReason = 'stop', uso }) {
  return {
    status: 200,
    data: {
      orchestration_result: {
        choices: [{ message: { role: 'assistant', content: texto }, finish_reason: finishReason }],
        usage: {
          prompt_tokens: uso.prompt,
          completion_tokens: uso.completion,
          total_tokens: uso.prompt + uso.completion,
        },
      },
    },
  };
}

/** Erro do Orchestration com o corpo MEDIDO do content filter (2026-09-03). */
function erroDeFiltro() {
  const e = new Error('bloqueio');
  e.response = {
    status: 400,
    data: {
      request_id: 'x',
      code: 400,
      message: '400 - Filtering Module - Input Filter: Filtering module blocked content: '
        + 'content violated a configured category.',
      location: 'Filtering Module - Input Filter',
    },
  };
  throw e;
}

/**
 * @param {object} roteiro
 *   - plano: (config, n) => string|throw   resposta de `copilot.plan`
 *   - chat:  (config, n) => string|throw   resposta de `copilot.chat`
 *   - finishReasonChat: 'stop' | 'length'
 */
function armarHttp(roteiro = {}) {
  chamadas = [];
  spansHttp = [];
  destinations._setLookup(async () => ({ name: 'mav-ctx-aicore', url: 'https://api.ai.example' }));
  metering._setPlatformReader({ listTenantSettings: async () => [] });
  orchestration._clearDeploymentCache();
  orchestration._setHttp(async (dest, config) => {
    // ORDEM IMPORTA: a URL do completion CONTÉM "deployments" (lição IA-F1).
    if (config.url.includes('/completion')) {
      spansHttp.push(txAbertas);
      const mods = config.data.orchestration_config.module_configurations;
      // Quem identifica a geração é o TETO DE SAÍDA da política — o
      // `model_name` é o mesmo em todas as operações de `porTeto`.
      // Teto desconhecido significa
      // operação fora do registry: falha alta, nunca classificação silenciosa
      // que faria dois casos medirem a mesma chamada.
      const maxTokens = mods.llm_module_config.model_params.max_tokens;
      const porTeto = {
        [MAX_TOKENS_PLANO]: 'copilot.plan',
        [MAX_TOKENS_CHAT]: 'copilot.chat',
        [MAX_TOKENS_EXPLAIN]: 'finding.explain',
        [MAX_TOKENS_TITULO]: 'copilot.title',
        [MAX_TOKENS_BRANCH]: 'copilot.branch',
      };
      const modelos = new Set(Object.values(porTeto).map((op) => policy.policyOf(op).model_name));
      assert.strictEqual(modelos.size, 1, 'model_name deve ser igual em todas as operações de porTeto');
      const operacao = porTeto[maxTokens];
      if (!operacao) throw new Error(`teto de saída fora do registry de política: ${maxTokens}`);
      const chamada = {
        operacao,
        template: mods.templating_module_config.template,
        params: mods.llm_module_config.model_params,
        filtering: mods.filtering_module_config,
      };
      chamadas.push(chamada);
      const n = chamadas.filter((c) => c.operacao === operacao).length;
      if (operacao === 'copilot.plan') {
        const f = roteiro.plano || (() => '{"view":"findings"}');
        return corpoOk(await f(config, n), { uso: USO_PLANO });
      }
      // TÍTULO: texto puro, não envelope JSON. O roteiro pode LANÇAR (falha de
      // transporte) ou devolver texto — os dois desfechos caem no fallback do
      // produto, e é isso que o TC-TIT-3 mede.
      if (operacao === 'copilot.title') {
        const f = roteiro.titulo || (() => 'Achados críticos no ambiente');
        return corpoOk(await f(config, n), { finishReason: roteiro.finishReasonTitulo || 'stop', uso: USO_TITULO });
      }
      // RESUMO da bifurcação: texto puro, como o título. O roteiro pode LANÇAR
      // ou devolver `-`/vazio — os desfechos caem no trecho literal (TC-BRC-2).
      if (operacao === 'copilot.branch') {
        const f = roteiro.resumo || (() => 'O usuário investigava falhas de login; as respostas apontaram achados críticos; ficou em aberto quem é o ator.');
        return corpoOk(await f(config, n), { finishReason: 'stop', uso: USO_BRANCH });
      }
      const f = roteiro.chat || (() => JSON.stringify({ answer: 'Resposta padrão.', anchorIds: [], followUps: [] }));
      return corpoOk(await f(config, n), { finishReason: roteiro.finishReasonChat || 'stop', uso: USO_CHAT });
    }
    if (config.url.includes('/admin/resourceGroups')) return { status: 201, data: {} };
    if (config.url.includes('/lm/deployments')) {
      return {
        status: 200,
        data: { resources: [{ status: 'RUNNING', deploymentUrl: 'https://api.ai.example/v2/inference/deployments/d1' }] },
      };
    }
    throw new Error(`URL inesperada no dublê: ${config.url}`);
  });
}

const deChat = () => chamadas.filter((c) => c.operacao === 'copilot.chat');
const dePlano = () => chamadas.filter((c) => c.operacao === 'copilot.plan');
const deTitulo = () => chamadas.filter((c) => c.operacao === 'copilot.title');
const deResumo = () => chamadas.filter((c) => c.operacao === 'copilot.branch');

/** Texto INTEIRO que viajou ao provedor numa chamada (system + histórico + user). */
const textoDoPrompt = (c) => c.template.map((m) => m.content).join('\n');

/** O CONTEXT: do prompt de resposta, de volta a objeto — a evidência que o modelo leu. */
function contextoDoPrompt(c) {
  const user = c.template[c.template.length - 1].content;
  const i = user.indexOf('CONTEXT:');
  // v2: entre o CONTEXT e a QUESTION mora o bloco herdado da bifurcação — vazio
  // na conversa comum, mas presente como moldura em TODO turno.
  const j = user.indexOf('\n\nINHERITED CONTEXT:');
  assert.ok(i >= 0 && j > i, 'o prompt de resposta perdeu a moldura CONTEXT:/INHERITED CONTEXT:/QUESTION:');
  return JSON.parse(user.slice(i + 'CONTEXT:'.length, j).trim());
}

/** O bloco HERDADO como o modelo o recebeu — string vazia na conversa comum. */
function herancaDoPrompt(c) {
  const user = c.template[c.template.length - 1].content;
  const i = user.indexOf('INHERITED CONTEXT:');
  const j = user.indexOf('\n\nQUESTION:');
  assert.ok(i >= 0 && j > i, 'o prompt de resposta perdeu a moldura INHERITED CONTEXT:/QUESTION:');
  return user.slice(i + 'INHERITED CONTEXT:'.length, j).trim();
}

/** A pergunta como o modelo a recebeu. */
function perguntaDoPrompt(c) {
  const user = c.template[c.template.length - 1].content;
  const j = user.indexOf('\n\nQUESTION:');
  return user.slice(j + '\n\nQUESTION:'.length);
}

/**
 * O bloco `SCOPE:` do prompt do PLANNER, de volta a objeto — lido do corpo axios
 * CAPTURADO, e não do que o produto acha que mandou. É por aqui que se prova que
 * o nome do sistema/conector/matriz chegou ao provedor pseudonimizado: o escopo
 * viaja no MESMO prompt que a pergunta redigida, e mandar um cru e outro
 * pseudonimizado entregaria de graça a correlação que a redação existe para
 * impedir.
 */
function escopoDoPromptDePlano(cfg) {
  const user = cfg.data.orchestration_config.module_configurations
    .templating_module_config.template.slice(-1)[0].content;
  const i = user.indexOf('SCOPE:');
  const j = user.indexOf('\n\nQUESTION:');
  assert.ok(i >= 0 && j > i, 'o prompt do planner perdeu a moldura SCOPE:/QUESTION:');
  return JSON.parse(user.slice(i + 'SCOPE:'.length, j).trim());
}

// ── instrumentos da PARIDADE (planner ⊆ executor) ───────────────────────────

/** SELECTs de uma entidade dentro de uma FATIA de operações do banco. */
const selectsDe = (ops, entidade) => ops.filter((o) => o.tipo === 'SELECT' && o.entidade === entidade);
const predsDe = (op) => predicados(op.q.SELECT.where);
const comoTexto = (p) => `${p.campo}${p.op}${p.valor}`;

/**
 * As DUAS consultas que `lerColecao` emite por alternativa, separadas pelo CQN:
 * a do UNIVERSO (`count(1)`, sem teto) e a da PÁGINA (a que carrega o teto de
 * linhas). É a separação que permite parear uma com a outra e provar que o
 * `total` não é o tamanho da página disfarçado de universo.
 *
 * `SELECT.one` de `resolveScopeNames`/`vinculosDoEscopo` não é nem uma nem outra
 * (sem função de agregação e sem `limit`) e fica fora das duas listas — senão o
 * pareamento por índice contaria consulta alheia e a asserção mediria outra
 * coisa.
 */
const ehContagem = (op) => (op.q.SELECT.columns || []).some((c) => c.func === 'count');
const ehPagina = (op) => !!(op.q.SELECT.limit && op.q.SELECT.limit.rows);
/** As cláusulas de UMA consulta, em texto — uma alternativa da união por tipo. */
const alternativaDe = (op) => predsDe(op).map(comoTexto).join(' & ');

/**
 * Leituras de COLEÇÃO de uma entidade: tudo menos o `SELECT.one` por ID
 * (`resolveScopeNames`, `vinculosDoEscopo`), que lê o rótulo/vínculo de UMA linha
 * e injetaria um `ID=<uuid>` que não é alternativa de recorte nenhuma.
 */
const leiturasDe = (ops, entidade) => selectsDe(ops, entidade).filter((o) => !o.q.SELECT.one);

/**
 * O CONJUNTO de alternativas de cláusula que uma coleção emitiu, deduplicado.
 *
 * Cada alternativa da união por tipo vira consulta própria — contagem, página e,
 * nas fontes, a travessia de `sistemasDasFontes` — todas com as MESMAS cláusulas.
 * Ler o conjunto, e não uma lista por consulta, mantém a asserção medindo a
 * UNIÃO: quantas consultas cada alternativa custa (e se elas carregam teto ou
 * COUNT) é assunto do TC-CPR-15, e amarrar as duas coisas faria um caso reprovar
 * com a mensagem do outro.
 */
const alternativasEm = (ops, entidade) => [...new Set(leiturasDe(ops, entidade).map(alternativaDe))].sort();

/**
 * UUID que não existe em tabela nenhuma. Serve de valor para dimensão de
 * REFERÊNCIA na bateria de paridade: sendo UUID, `validateSpec` pula o lookup
 * por nome (não é chute) e o predicado sai com o valor literal — que é o que se
 * quer conferir. Um nome qualquer viraria `filter_ref_not_found` e o caso
 * mediria a nota, não a cláusula.
 */
const UUID_DE_TESTE = '55555555-5555-4555-8555-555555555555';

/** Valor aceitável para uma dimensão, segundo o que o REGISTRY declara dela. */
function valorDeTeste(descritor) {
  if (descritor.domain) return descritor.domain[0];
  if (descritor.ref) return UUID_DE_TESTE;
  return 'valor-de-teste';
}

/**
 * Roda um spec CRU pela porta real — `validateSpec` → `buildScopedContext` —
 * sobre o banco montado, devolvendo o plano aplicado, o contexto e o CQN que a
 * execução emitiu.
 *
 * SEM o handler de propósito: a paridade é um contrato entre as DUAS allowlists,
 * e prová-lo não pode depender de HTTP, prompt, redação ou persistência — um
 * caso que atravessasse tudo isso falharia por dez motivos que não são o
 * contrato sob teste, e a bateria genérica pararia de ser lida.
 */
async function executarSpec(specCru, { scope = {} } = {}) {
  const marca = BANCO.ops.length;
  const { applied, outcome } = await planner.validateSpec(specCru, {
    scope, lookupRef: planner.makeRefLookup(BANCO.handle, cds),
  });
  const { context } = await executor.buildScopedContext(BANCO.handle, cds, {
    scope, spec: applied, nowMs: AGORA,
  });
  return { applied, outcome, context, ops: BANCO.ops.slice(marca) };
}

/** O regime de vista que a paridade confere pelo ramo próprio (D2). */
const VISTA_DE_CADASTRO = 'inventory';

/**
 * Coleção que CADA eixo do teto restringe na vista de CADASTRO: a HOMÔNIMA, e
 * só ela (`ESCOPO_POR_VISTA.inventory` endereça `ID` nas três). A vista de
 * evento tem UMA entidade e o teto cai sobre ela; aqui são três coleções ao
 * mesmo tempo, e conferir o predicado do eixo na coleção errada passaria por
 * vácuo — nenhuma consulta a inspecionar, nenhuma asserção a falhar.
 */
const COLECAO_DO_EIXO = Object.freeze({
  system: ENT.SYSTEMS, source: ENT.SOURCES, matrix: ENT.MATRICES,
});

/**
 * A dimensão de domínio FECHADO que exercita os três operadores — e a guarda
 * anti-vácuo que vem junto.
 *
 * A vista de CADASTRO não filtra: ela não declara dimensão nenhuma e devolve
 * `null`, porque o que ELA promete (o teto, as três coleções) é conferido no
 * ramo próprio. Qualquer outra vista sem dimensão de domínio fechado faria os
 * laços de operador rodarem em cima de nada, e continua REPROVANDO aqui.
 */
function dimensaoDeDominioFechado(nomeVista, vista) {
  const entrada = Object.entries(vista.dimensions).find(([, d]) => Array.isArray(d.domain));
  if (entrada) return entrada;
  assert.strictEqual(vista.kind, VISTA_DE_CADASTRO,
    `'${nomeVista}' não tem dimensão de domínio fechado para exercitar os operadores`);
  return null;
}

/**
 * O RAMO da vista de CADASTRO na bateria de paridade (D2).
 *
 * Ela não tem entidade única, coluna de tempo nem dimensão — os laços das vistas
 * de EVENTO não teriam o que iterar nela. Afrouxá-los para "pular vista sem
 * dimensão" apagaria a guarda anti-vácuo de todas as outras vistas, presentes e
 * futuras; então ela é conferida pelo que ELA promete: as três ENTIDADES
 * anunciadas viram três consultas, a métrica única sobrevive nos dois lados e o
 * teto é a allowlist comum (`ESCOPO_POR_VISTA`).
 *
 * @returns {Promise<number>} pares conferidos — um por entidade anunciada
 */
async function conferirVistaDeCadastro(nomeVista, vista) {
  assert.strictEqual(executor.VIEWS[nomeVista], undefined,
    `'${nomeVista}' é vista de CADASTRO e ganhou entrada no registry de EVENTO — `
    + 'o executor passaria a exigir dela `timeColumn`/`exampleColumns` que ela não tem');
  assert.deepStrictEqual({ ...vista.scopePaths }, { ...executor.ESCOPO_POR_VISTA[nomeVista] },
    `'${nomeVista}': o teto aponta para colunas diferentes nos dois lados`);
  assert.deepStrictEqual(Object.keys(vista.dimensions), [],
    `'${nomeVista}' declara dimensão numa vista que não filtra nem agrupa — o planner prometeria recorte que o executor descarta`);
  assert.deepStrictEqual(Object.keys(vista.metrics), ['count'],
    `'${nomeVista}': a vista de cadastro conta, e só conta`);

  const { applied, context, ops } = await executarSpec({ view: nomeVista });
  assert.deepStrictEqual(applied.entities, [...vista.entities],
    `'${nomeVista}': o plano aplicado não declara as entidades do registry`);
  assert.deepStrictEqual(context.analysis.entities, [...vista.entities],
    `'${nomeVista}': o executor rodou sobre entidades diferentes das anunciadas`);
  assert.deepStrictEqual(context.analysis.metrics, ['count'],
    `'${nomeVista}': a métrica do registry não é a que o executor calculou`);

  let conferidos = 0;
  for (const entidade of vista.entities) {
    assert.ok(selectsDe(ops, entidade).length > 0,
      `'${nomeVista}': ${entidade} é anunciada no registry e NUNCA foi consultada — `
      + 'a coleção sairia ausente e o modelo leria a ausência como "não há"');
    conferidos += 1;
  }
  return conferidos;
}

// ════════════════════════════════════════════════════════════════════════════
// SERVIÇO
// ════════════════════════════════════════════════════════════════════════════

const CAMINHO_SERVICO = require.resolve('../../srv/ai-service.js');

function carregarServico() {
  delete require.cache[CAMINHO_SERVICO];
  const impl = require('../../srv/ai-service.js');
  // `after` entrou junto com a coluna `mine`: sem declará-lo aqui, o módulo
  // inteiro deixa de carregar (`this.after is not a function`) e TODOS os casos
  // morrem na bancada — falha que se parece com defeito de produção e não é.
  const h = { on: {}, before: {}, after: {} };
  impl.call({
    on(evento, a, b) { h.on[evento] = b || a; },
    before(evento, entidade, fn) { h.before[`${evento}:${entidade}`] = fn; },
    after(evento, entidade, fn) { h.after[`${evento}:${entidade}`] = fn; },
  });
  return { h, testables: impl._testables };
}

let SERVICO = carregarServico();

const TENANT = 't-iac2';
const DONA = 'ana@mav.com.br';
const OUTRO = 'bruno@mav.com.br';
const AUDITOR = 'auditoria@mav.com.br';

function pedido({ data = {}, user = DONA, roles = ['AI.Read'], locale = 'pt', query = null }) {
  return {
    data,
    tenant: TENANT,
    locale,
    query,
    user: { id: user, is: (papel) => roles.includes(papel) },
    reject(erro) { throw erro; },
  };
}

const chat = (data, opts = {}) => SERVICO.h.on.chat(pedido({ data, ...opts }));
const stats = (data, opts = {}) => SERVICO.h.on.conversationStats(pedido({ data, ...opts }));
const explain = (data, opts = {}) => SERVICO.h.on.explainFinding(pedido({ data, ...opts }));

async function falha(promessa) {
  try { await promessa; } catch (e) { return e; }
  return null;
}

// ════════════════════════════════════════════════════════════════════════════
// SEMENTES — nomes de campo como o SERVIDOR publica
// ════════════════════════════════════════════════════════════════════════════

const SYS_A = '11111111-1111-4111-8111-aaaaaaaaaaaa';
const SYS_B = '11111111-1111-4111-8111-bbbbbbbbbbbb';
const SRC_A = '22222222-2222-4222-8222-aaaaaaaaaaaa';
const SRC_B = '22222222-2222-4222-8222-bbbbbbbbbbbb';
/** Fonte PUSH: `destinationName` NULO por contrato (o broker entrega, o produto não conecta). */
const SRC_PUSH = '22222222-2222-4222-8222-dddddddddddd';
const MTX = '33333333-3333-4333-8333-333333333333';

// ── Os estados de cadastro que a CASCATA do inventário tem de distinguir ─────
// Todos são estados LEGÍTIMOS e permanentes do dado real; é por não existirem no
// catálogo padrão que `porTipo`, a união de alternativas e `sistemasDasFontes`
// rodavam só no ramo degenerado (escopo com UUID inexistente, todo vínculo nulo).
/** Matriz de tipo NULO: o motor a aplica a QUALQUER fonte (só pula quando os dois lados são conhecidos e diferem). */
const MTX_NULA = '33333333-3333-4333-8333-000000000000';
/** Matriz de tipo INCOMPATÍVEL com as fontes IAS do catálogo — o par que a tela permite montar e que nunca produz achado. */
const MTX_CPI = '33333333-3333-4333-8333-cccccccccccc';
/** Fonte SEM sistema: desanexada é estado permanente, não transitório. */
const SRC_ORFA = '22222222-2222-4222-8222-000000000000';
/** Fonte de tipo NULO: `connectorType` nasce assim e só é pinado pelo SCAN na 1ª varredura. */
const SRC_TIPO_NULO = '22222222-2222-4222-8222-eeeeeeeeeeee';
/** Sistema alcançável SÓ por fonte de tipo CPI — o de FORA da travessia por tipo. */
const SYS_C = '11111111-1111-4111-8111-dddddddddddd';
const SRC_CPI = '22222222-2222-4222-8222-ffffffffffff';
const RULE_AUTH = '44444444-4444-4444-8444-aaaaaaaaaaaa';
const RULE_ALHEIA = '44444444-4444-4444-8444-bbbbbbbbbbbb';
const RULE_PESSOA = '44444444-4444-4444-8444-cccccccccccc';
const SENTINELA_ALHEIA = 'REGRA-DE-OUTRO-SISTEMA-SENTINELA';
const EMAIL = 'fulano@cliente.com';

/**
 * Sistema batizado com o responsável no nome — o caso MEDIDO pela revisão
 * adversarial. `Systems.name` é texto escrito pelo cliente e viaja no bloco
 * `SCOPE:` do prompt do planner: sem varredura, o e-mail inteiro ia ao provedor.
 */
const SYS_PESSOAL = '11111111-1111-4111-8111-cccccccccccc';
const SRC_PESSOAL = '22222222-2222-4222-8222-cccccccccccc';
const NOME_PESSOAL = `S4 PRD (resp. ${EMAIL})`;

const D = 24 * 3600e3;
const AGORA = Date.now();
const iso = (ms) => new Date(ms).toISOString();

function acha(id, { rule = RULE_AUTH, crit = 'HIGH', status = 'NEW', ev, quandoMs, matrix = MTX }) {
  return {
    ID: id, criticality: crit, status, detectedAt: iso(quandoMs), versionNo: 1,
    event_ID: ev, rule_ID: rule, matrix_ID: matrix,
  };
}

function evento(id, { src = SRC_A, quandoMs, normalized = { eventType: 'auth.failed' } }) {
  return { ID: id, occurredAt: iso(quandoMs), normalized: JSON.stringify(normalized), source_ID: src };
}

/** Catálogo comum a todos os cenários. */
function catalogo() {
  return {
    [ENT.SYSTEMS]: [
      { ID: SYS_A, name: 'IAS Producao' },
      { ID: SYS_B, name: 'IAS Sandbox' },
    ],
    // `connectorType`/`enabled` nas fontes e `connectorType`/`active`/`status`
    // nas matrizes são as colunas que a vista de CADASTRO publica em cada item
    // (`inventory.sources`/`inventory.matrices`): sem elas a lista sairia com
    // campos nulos e os casos do inventário mediriam o dublê, não o produto.
    [ENT.SOURCES]: [
      { ID: SRC_A, destinationName: 'ias-prod', connectorType: 'IAS', system_ID: SYS_A, enabled: true },
      { ID: SRC_B, destinationName: 'ias-sbx', connectorType: 'IAS', system_ID: SYS_B, enabled: false },
    ],
    [ENT.MATRICES]: [{ ID: MTX, name: 'Matriz LGPD', connectorType: 'IAS', active: true, status: 'PUBLISHED' }],
    [ENT.RULES]: [
      { ID: RULE_AUTH, name: 'Falha de autenticacao', description: 'Detecta falha', criticality: 'HIGH' },
      { ID: RULE_ALHEIA, name: SENTINELA_ALHEIA, description: 'Regra do outro sistema', criticality: 'LOW' },
      // Regra batizada com o e-mail da conta monitorada: é assim que o valor
      // pessoal entra num campo de CATÁLOGO e vira alvo de filtro por nome.
      { ID: RULE_PESSOA, name: EMAIL, description: 'Conta monitorada', criticality: 'HIGH' },
    ],
    [ENT.RULE_VERSIONS]: [
      { rule_ID: RULE_AUTH, versionNo: 1, definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'auth.failed' }), publishedAt: iso(AGORA - 60 * D) },
    ],
    [ENT.CONVERSATIONS]: [],
    [ENT.MESSAGES]: [],
    [ENT.TRACES]: [],
  };
}

/**
 * Cenário padrão: 2 achados do sistema A (dentro da janela de 30 dias) e 1 do
 * sistema B — o intruso que o TETO tem de manter fora (TC-IAC2-3).
 */
function semear(extra = {}) {
  const t = catalogo();
  t[ENT.EVENTS] = [
    evento('e1', { quandoMs: AGORA - 2 * 3600e3, normalized: { eventType: 'auth.failed', actorId: EMAIL, ip: '203.0.113.45' } }),
    evento('e2', { quandoMs: AGORA - 26 * 3600e3, normalized: { eventType: 'auth.failed', actorId: 'outro@cliente.com' } }),
    evento('e9', { src: SRC_B, quandoMs: AGORA - 3 * 3600e3, normalized: { eventType: 'role.created' } }),
  ];
  t[ENT.FINDINGS] = [
    acha('f0000001-0000-4000-8000-000000000001', { ev: 'e1', quandoMs: AGORA - 2 * 3600e3, crit: 'CRITICAL' }),
    acha('f0000001-0000-4000-8000-000000000002', { ev: 'e2', quandoMs: AGORA - 26 * 3600e3, crit: 'MEDIUM' }),
    acha('f0000001-0000-4000-8000-000000000009', { ev: 'e9', quandoMs: AGORA - 3 * 3600e3, crit: 'LOW', rule: RULE_ALHEIA }),
  ];
  return { ...t, ...extra };
}

const ACHADO_A1 = 'f0000001-0000-4000-8000-000000000001';
const ACHADO_A2 = 'f0000001-0000-4000-8000-000000000002';
const ACHADO_ALHEIO = 'f0000001-0000-4000-8000-000000000009';

/**
 * O cadastro da CASCATA — os estados que fazem cada ramo de `inventario()`
 * escolher um caminho DIFERENTE, todos presentes ao mesmo tempo.
 *
 * Sem eles a cascata passava por vácuo: com o catálogo padrão (tudo IAS, toda
 * fonte com sistema, nenhuma matriz de tipo nulo), perder a alternativa
 * `connectorType` NULO ou atravessar o tipo pela coleção errada não muda
 * NENHUMA lista — e a mutação passa verde. Cada linha aqui existe para que uma
 * mutação específica mude uma lista específica:
 *
 *   `SRC_TIPO_NULO` / `MTX_NULA`  a alternativa NULA da união por tipo (M-B8)
 *   `SRC_CPI` / `SYS_C`           o que a travessia por tipo tem de DEIXAR de fora
 *   `SRC_ORFA`                    fonte sem sistema — lista vazia com nota, não erro
 *   `MTX_CPI`                     o eixo incompatível com as fontes IAS (M-B9/M-B10)
 */
function comCadastroDeCascata(t = semear()) {
  t[ENT.SYSTEMS].push({ ID: SYS_C, name: 'CPI Producao' });
  t[ENT.SOURCES].push(
    { ID: SRC_ORFA, destinationName: 'ias-orfa', connectorType: 'IAS', system_ID: null, enabled: true },
    { ID: SRC_TIPO_NULO, destinationName: 'sem-tipo-ainda', connectorType: null, system_ID: SYS_A, enabled: true },
    { ID: SRC_CPI, destinationName: 'cpi-prod', connectorType: 'CPI', system_ID: SYS_C, enabled: true },
  );
  t[ENT.MATRICES].push(
    { ID: MTX_NULA, name: 'Matriz de qualquer conector', connectorType: null, active: true, status: 'PUBLISHED' },
    { ID: MTX_CPI, name: 'Matriz CPI', connectorType: 'CPI', active: true, status: 'PUBLISHED' },
  );
  return t;
}

/**
 * Universo de fontes ACIMA do teto por coleção — o cenário do tenant real em que
 * a diferença entre "o que foi lido" e "o que existe" muda a resposta.
 *
 * 120 fontes sob o mesmo sistema: com o teto em 50, `total` e `shown` PRECISAM
 * divergir. Com o catálogo padrão (2 fontes) todo defeito de contagem some —
 * página e universo têm o mesmo tamanho, e `{shown:2,total:2}` é verdade mesmo
 * quando o COUNT foi jogado fora.
 */
const FONTES_DO_SISTEMA = 120;
function comMuitasFontes(t = semear()) {
  const jaCadastradas = t[ENT.SOURCES].filter((l) => l.system_ID === SYS_A).length;
  for (let i = jaCadastradas; i < FONTES_DO_SISTEMA; i += 1) {
    t[ENT.SOURCES].push({
      ID: `22222222-2222-4222-8222-1${String(i).padStart(11, '0')}`,
      destinationName: `ias-prod-${String(i).padStart(3, '0')}`,
      connectorType: 'IAS', system_ID: SYS_A, enabled: true,
    });
  }
  return t;
}

function montar(tabelas = semear(), roteiro = {}) {
  BANCO = criarBanco(tabelas);
  sabotarInsert = null;
  armarHttp(roteiro);
  return BANCO;
}

/**
 * Captura os `LOG.error` do handler durante `fn`, devolvendo `[mensagem, extra]`.
 *
 * `cds.log` foi fixado no MUDO lá em cima e o `ai-service.js` o capturou no topo
 * do módulo: trocar o objeto agora não teria efeito, mas trocar o MÉTODO tem —
 * é o mesmo objeto que o produto segura. Sem isto, o diagnóstico do driver (o
 * que nomeia o índice que colidiu) seria escrito e nunca conferido, e o dia em
 * que ele parasse de carregar o `driverMessage` passaria verde.
 */
async function comLogDeErro(fn) {
  const original = MUDO.error;
  const registro = [];
  MUDO.error = (...args) => registro.push(args);
  try { return { registro, resultado: await fn() }; } finally { MUDO.error = original; }
}

const ESCOPO_A = { system: SYS_A };
let seqTurno = 0;
const turnoId = () => `99999999-0000-4000-8000-${String(seqTurno += 1).padStart(12, '0')}`;

/** Um turno completo, com `clientTurnId` novo (o caminho comum da UI). */
const turno = (message, extra = {}, opts = {}) =>
  chat({ message, scope: ESCOPO_A, clientTurnId: turnoId(), ...extra }, opts);

// ════════════════════════════════════════════════════════════════════════════
// RUNNER
// ════════════════════════════════════════════════════════════════════════════

let failures = 0;
let passed = 0;
const falhados = [];
async function it(nome, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${nome}`);
  } catch (e) {
    failures += 1;
    falhados.push(nome.split(':')[0]);
    console.error(`FAIL  ${nome}: ${e.message}`);
  }
}

// Cão de guarda NÃO-unref'd: um caso que trave em `await` deixaria o event loop
// vazio e o Node sairia com 0 SEM imprimir o fecho — verde por silêncio.
const CAO_DE_GUARDA = setTimeout(() => {
  console.error('ERRO FATAL: a bateria travou (60 s sem concluir)');
  process.exit(1);
}, 60000);

(async () => {
  // O dublê passa a recusar o que o modelo não tem. Carregado UMA vez, antes do
  // primeiro caso: daqui em diante, CQN sobre entidade ou coluna fora do CSN
  // lança, como em produção.
  const entidadesNoCSN = await carregarCSN();

  await it('TC-IAC2-0a: o dublê recusa CQN sobre entidade fora do CSN', async () => {
    const banco = montar();
    assert.ok(entidadesNoCSN > 20, `o CSN carregou só ${entidadesNoCSN} entidades — o schema não foi lido`);
    assert.throws(
      () => executar(banco, { SELECT: { from: { ref: ['mav.context.NaoExiste'] } } }),
      /entidade fora do CSN do dublê: mav\.context\.NaoExiste/,
      'CQN sobre entidade inexistente tem de lançar, como o CAP faz',
    );
  });

  await it('TC-IAC2-0b: o dublê recusa coluna que o modelo não tem', async () => {
    const banco = montar();
    assert.throws(
      () => executar(banco, {
        SELECT: { from: { ref: [ENT.CONVERSATIONS] }, where: [{ ref: ['colunaQueNaoExiste'] }, '=', { val: 'x' }] },
      }),
      /coluna fora do CSN do dublê: mav\.context\.AiConversations\.colunaQueNaoExiste/,
      'predicado sobre coluna inexistente devolvia undefined e passava em silêncio',
    );
  });

  await it('TC-IAC2-0c: entidade declarada e ainda não semeada continua devolvendo lista vazia', async () => {
    const banco = montar();
    delete banco.tabelas[ENT.JOBS];
    const r = executar(banco, { SELECT: { from: { ref: [ENT.JOBS] } } });
    assert.deepStrictEqual(r, [], 'tabela vazia não é erro — o regime estrito não pode confundir as duas coisas');
  });

  // ══ TC-IAC2-1 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-1: 1º turno cria conversa com escopo, 2 mensagens e trace do turno', async () => {
    const banco = montar();
    const r = await turno('  Como está\neste sistema?  ');

    assert.ok(r.conversationId, 'ChatResult sem conversationId');
    assert.strictEqual(r.seq, 2, 'a resposta é a mensagem 2 do turno 1');
    assert.strictEqual(r.replayed, false);
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(r.locale, 'pt');
    assert.strictEqual(r.content, 'Resposta padrão.');

    const conversas = banco.linhas(ENT.CONVERSATIONS);
    assert.strictEqual(conversas.length, 1);
    const c = conversas[0];
    // O título é GERADO (o default do dublê), não a 1ª pergunta: é o que a
    // operação `copilot.title` existe para fazer. As duas asserções juntas —
    // o texto exato E a diferença — impedem que um fallback silencioso passe:
    // sozinha, "é diferente" seria satisfeita por qualquer truncamento.
    assert.strictEqual(c.title, 'Achados críticos no ambiente',
      `título = o GERADO pela operação copilot.title — veio ${JSON.stringify(c.title)}`);
    assert.notStrictEqual(c.title, 'Como está este sistema?',
      'o título gerado não pode ser a 1ª pergunta crua (seria o fallback disfarçado de sucesso)');
    assert.strictEqual(deTitulo().length, 1, 'o 1º turno gera o título UMA vez');
    assert.strictEqual(c.system_ID, SYS_A, 'o escopo declarado tem de ficar gravado na conversa');
    assert.strictEqual(c.source_ID, null);
    assert.strictEqual(c.turns, 1, 'o token de concorrência tem de subir para 1');
    assert.ok(c.lastAt && c.createdAt, 'lastAt/createdAt são not null no schema');
    assert.strictEqual(c.createdBy, DONA);

    const msgs = banco.linhas(ENT.MESSAGES).slice().sort((a, b) => a.seq - b.seq);
    assert.deepStrictEqual(msgs.map((m) => [m.seq, m.role]), [[1, 'user'], [2, 'assistant']]);
    assert.ok(msgs[0].content.includes('Como está'), 'a pergunta é persistida CRUA (o transcript é do cliente)');
    assert.ok(msgs[0].clientTurnId, 'a mensagem do usuário carrega a chave de idempotência');
    assert.strictEqual(msgs[1].clientTurnId, undefined, 'no assistant o clientTurnId fica NULL (não disputa a UNIQUE)');
    assert.strictEqual(msgs[1].trace_ID, banco.linhas(ENT.TRACES)[0].ID, 'o trace é do assistant, 1:1 com a geração');

    const traces = banco.linhas(ENT.TRACES);
    assert.strictEqual(traces.length, 1);
    assert.strictEqual(traces[0].conversation_ID, c.ID, 'trace do chat aponta para a CONVERSA');
    assert.strictEqual(traces[0].finding_ID, undefined, 'turno de conversa não tem achado dono');
    assert.strictEqual(traces[0].operation, 'copilot.chat');
  });

  // ══ TC-IAC2-2 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-2: o 2º turno leva [system, user₁ᵖˢᵉᵘᵈ, assistant₁, user₂] — histórico PRESENTE e pseudonimizado', async () => {
    montar(semear(), {
      chat: (cfg, n) => JSON.stringify({ answer: `resposta ${n}`, anchorIds: [], followUps: [] }),
    });
    const r1 = await turno(`quantas falhas de ${EMAIL}?`);
    const r2 = await turno('e os críticos?', { conversation: r1.conversationId });
    assert.strictEqual(r2.seq, 4, 'o 2º turno ocupa as posições 3 e 4');

    const c2 = deChat()[1];
    const papeis = c2.template.map((m) => m.role);
    assert.deepStrictEqual(papeis, ['system', 'user', 'assistant', 'user'],
      `o diálogo chegou ao modelo como ${papeis.join(',')} — sem histórico, o 2º turno responde no vácuo`);
    assert.ok(c2.template[0].content.includes('CITABLE_IDS'), 'o system é o prompt versionado do chat');
    assert.strictEqual(c2.template[2].content, 'resposta 1', 'a fala do assistente do turno 1 tem de voltar íntegra');
    assert.ok(c2.template[3].content.includes('e os críticos?'), 'a pergunta atual é a ÚLTIMA mensagem');

    // A mensagem do usuário reapresentada vai PSEUDONIMIZADA — o transcript é
    // cru no banco do cliente, nunca no provedor de LLM.
    const pseudo = redactor.pseudonimo('email', EMAIL, TENANT);
    assert.ok(c2.template[1].content.includes(pseudo),
      `histórico sem o pseudônimo esperado: ${c2.template[1].content}`);
    assert.ok(!textoDoPrompt(c2).includes(EMAIL), 'e-mail CRU vazou no histórico reapresentado');

    // Anti-vacuidade: o 1º turno NÃO tem histórico (senão o caso passaria com
    // um `mensagens` que injeta qualquer coisa).
    assert.deepStrictEqual(deChat()[0].template.map((m) => m.role), ['system', 'user']);
  });

  // ══ TC-IAC2-3 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-3: achado de OUTRO sistema fica AUSENTE do prompt (prova por ausência)', async () => {
    montar();
    await turno('como está?');
    const c = deChat()[0];
    const texto = textoDoPrompt(c);

    assert.ok(!texto.includes(SENTINELA_ALHEIA),
      'a regra do sistema B apareceu no prompt — o TETO da conversa não filtrou');
    assert.ok(!texto.includes(ACHADO_ALHEIO), 'o achado do sistema B apareceu no prompt');

    const ctx = contextoDoPrompt(c);
    assert.strictEqual(ctx.aggregates.total.current, 2,
      'o total do recorte tem de contar SÓ os achados do sistema escopado');
    assert.deepStrictEqual(ctx.examples.items.map((i) => i.id).sort(), [ACHADO_A1, ACHADO_A2].sort());
    assert.strictEqual(ctx.scope.system.name, 'IAS Producao', 'o escopo resolvido viaja no contexto');

    // E a consulta que produziu o número carrega o teto (o WHERE, não o filtro
    // em JS): sem isto, o número certo poderia sair de um recorte errado.
    const cons = BANCO.selects(ENT.FINDINGS);
    assert.ok(cons.length > 0, 'anti-vacuidade: nenhuma consulta a Findings foi emitida');
    for (const s of cons) {
      const p = predicados(s.q.SELECT.where).map((x) => `${x.campo}=${x.valor}`);
      assert.ok(p.includes(`event.source.system_ID=${SYS_A}`),
        `consulta sem o teto do escopo: ${p.join(' & ')}`);
    }
  });

  // ══ TC-IAC2-4 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-4: escopo inexistente ⇒ ai_scope_not_found ANTES de qualquer geração', async () => {
    const banco = montar();
    const e = await falha(chat({
      message: 'como está?', scope: { system: '00000000-0000-4000-8000-000000000000' }, clientTurnId: turnoId(),
    }));
    assert.ok(e, 'escopo inexistente tem de recusar');
    assert.strictEqual(e.code, 'ai_scope_not_found');
    assert.strictEqual(e.status, 404);
    assert.strictEqual(chamadas.length, 0, 'recusa DEPOIS de gerar cobraria o cliente por nada');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 0);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 0);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 0);
  });

  // ══ TC-IAC2-5 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-5: pergunta e evidência convergem no MESMO pseudônimo; o e-mail cru não sai', async () => {
    // O e-mail está nos DOIS lados: na pergunta (texto livre do usuário) e na
    // evidência (nome da regra do achado + `actorId` do evento).
    const t = semear();
    t[ENT.FINDINGS][0].rule_ID = RULE_PESSOA;
    montar(t);
    await turno(`o que houve com ${EMAIL}?`);

    const c = deChat()[0];
    const texto = textoDoPrompt(c);
    assert.ok(!texto.includes(EMAIL), 'e-mail CRU chegou ao provedor de LLM');

    const pseudoLivre = redactor.pseudonimo('email', EMAIL, TENANT);
    assert.ok(perguntaDoPrompt(c).includes(pseudoLivre), 'a pergunta não foi pseudonimizada');
    const ctx = contextoDoPrompt(c);
    const nomes = JSON.stringify(ctx.examples.items) + JSON.stringify(ctx.aggregates.topRules);
    assert.ok(nomes.includes(pseudoLivre),
      'o MESMO pseudônimo da pergunta tem de aparecer na evidência — é o que preserva a correlação');

    // O atributo declarado `personalData` usa o NOME DO CAMPO como prefixo, mas
    // o HMAC é do VALOR: o sufixo é idêntico, e é ele que correlaciona as duas
    // superfícies (catálogo × texto livre).
    const pseudoAtributo = redactor.pseudonimo('actorId', EMAIL, TENANT);
    const sufixo = pseudoLivre.split('_')[1];
    assert.strictEqual(pseudoAtributo.split('_')[1], sufixo);
    const exemplo = ctx.examples.items.find((i) => i.id === ACHADO_A1);
    assert.strictEqual(exemplo.attributes.actorId, pseudoAtributo,
      'o actorId do exemplo tem de ir pseudonimizado (allowlist do catálogo)');
    assert.ok(!JSON.stringify(exemplo.attributes).includes('203.0.113.45'), 'IP do evento vazou');
  });

  // ══ TC-IAC2-6 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-6: FILTERED persiste a recusa (content nulo) e a conversa continua', async () => {
    const banco = montar(semear(), {
      chat: (cfg, n) => (n === 1 ? erroDeFiltro() : JSON.stringify({ answer: 'agora vai', anchorIds: [], followUps: [] })),
    });
    const r1 = await turno('pergunta reprovada');
    assert.strictEqual(r1.outcome, 'FILTERED');
    assert.strictEqual(r1.content, null);
    assert.strictEqual(r1.code, 'ai_chat_content_filtered');
    assert.ok(r1.message && r1.message.length > 10, 'a recusa precisa de mensagem própria (ADR-0011 r.5)');

    const msgs = banco.linhas(ENT.MESSAGES).slice().sort((a, b) => a.seq - b.seq);
    assert.strictEqual(msgs.length, 2, 'a recusa é parte da história — a linha assistant é gravada');
    assert.strictEqual(msgs[1].content, null);
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].outcome, 'FILTERED');
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].output, null);

    const r2 = await turno('e agora?', { conversation: r1.conversationId });
    assert.strictEqual(r2.outcome, 'OK');
    assert.strictEqual(r2.seq, 4);
    // A mensagem de conteúdo NULO é pulada no histórico: reapresentá-la mandaria
    // a string "null" como se o assistente a tivesse dito.
    assert.deepStrictEqual(deChat()[1].template.map((m) => m.role), ['system', 'user', 'user']);
  });

  // ══ TC-IAC2-7 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-7: corrida de turno — um vence, o outro recebe ai_conversation_busy e NADA meio-gravado', async () => {
    let liberar;
    const portao = new Promise((r) => { liberar = r; });
    let chegou;
    const chegouNoPortao = new Promise((r) => { chegou = r; });

    const banco = montar(semear(), {
      chat: async (cfg, n) => {
        // A 2ª geração é o turno A: congelado DEPOIS de montar a evidência (com
        // `turns` = 1) e ANTES da fase de persistência — a janela exata do §3.4.
        if (n === 2) { chegou(); await portao; }
        return JSON.stringify({ answer: `resposta ${n}`, anchorIds: [], followUps: [] });
      },
    });
    const r0 = await turno('primeira');            // conversa nasce com turns=1
    const conversa = r0.conversationId;

    const pA = turno('A', { conversation: conversa });
    await chegouNoPortao;                          // A já montou a evidência com turns=1
    const rB = await turno('B', { conversation: conversa });   // B conclui e vira turns=2
    assert.strictEqual(rB.seq, 4, 'B é o vencedor da corrida');

    const marca = banco.ops.length;
    liberar();
    const eA = await falha(pA);
    assert.ok(eA, 'o turno perdedor tinha de ser recusado');
    assert.strictEqual(eA.code, 'ai_conversation_busy');
    assert.strictEqual(eA.status, 409);

    // NADA meio-gravado: 2 turnos concluídos, 4 mensagens, 2 traces.
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS)[0].turns, 2);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 4);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 2);
    // E o perdedor não CHEGOU a escrever: quem recusa é o token otimista, não a
    // constraint. Recusar só na constraint gastaria escrita e faria o desfecho
    // depender do dialeto que arbitra a colisão.
    const escritas = banco.ops.slice(marca).filter((o) => o.tipo === 'INSERT');
    assert.deepStrictEqual(escritas.map((o) => o.entidade), [],
      `o perdedor tentou escrever: ${escritas.map((o) => o.entidade).join(', ')}`);
  });

  // ══ TC-IAC2-8 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-8: leitura é do DONO, sem exceção — nem o auditor lê a conversa alheia por este serviço', async () => {
    montar();
    const r = await turno('minha conversa');
    const banco = BANCO;
    // Uma conversa de outro usuário, para a leitura ter o que separar.
    banco.linhas(ENT.CONVERSATIONS).push({
      ID: 'c-de-bruno', title: 'do bruno', turns: 1, lastAt: iso(AGORA), createdBy: OUTRO, createdAt: iso(AGORA),
    });
    banco.linhas(ENT.MESSAGES).push({
      ID: 'm-de-bruno', conversation_ID: 'c-de-bruno', seq: 1, role: 'user', content: 'segredo do bruno', createdAt: iso(AGORA),
    });

    // (a) LEITURA — a guarda é executada e o predicado é EXERCITADO no banco.
    const q = cds.ql.SELECT.from(ENT.CONVERSATIONS);
    const req = pedido({ query: q, user: DONA });
    await SERVICO.h.before['READ:AiConversations'](req);
    const visiveis = await banco.handle.run(req.query);
    assert.deepStrictEqual(visiveis.map((c) => c.createdBy), [DONA],
      'a leitura de conversas não pode devolver as de outro dono');

    const qm = cds.ql.SELECT.from(ENT.MESSAGES);
    const reqM = pedido({ query: qm, user: DONA });
    await SERVICO.h.before['READ:AiMessages'](reqM);
    const conteudos = (await banco.handle.run(reqM.query)).map((m) => m.content);
    assert.ok(!conteudos.includes('segredo do bruno'), 'mensagem de outro dono vazou pela projeção');
    assert.ok(conteudos.length >= 2, 'anti-vacuidade: o dono continua vendo as próprias mensagens');

    // Usuário sem conversa nenhuma NÃO pode cair num `in` vazio permissivo.
    const qz = cds.ql.SELECT.from(ENT.MESSAGES);
    const reqZ = pedido({ query: qz, user: 'ninguem@mav.com.br' });
    await SERVICO.h.before['READ:AiMessages'](reqZ);
    assert.strictEqual((await banco.handle.run(reqZ.query)).length, 0,
      'usuário sem conversas passou a enxergar TODAS as mensagens do tenant');

    // (b) O AUDITOR também NÃO lê a conversa alheia POR ESTE SERVIÇO.
    //
    // Este é o serviço do COPILOTO: alguém conversando sobre o próprio recorte.
    // Enquanto o bypass de auditoria vivia aqui, a lista do `ctx-copilot`
    // mostrava ao TenantAdmin as conversas dos colegas misturadas às dele — e
    // ninguém decidiu isso para aquela tela: ela pede a coleção sem filtro e
    // recebia o que o papel permitisse. Auditar continua sendo legítimo; o que
    // mudou é a PORTA: uma projeção própria, no app de auditoria.
    const qa = cds.ql.SELECT.from(ENT.CONVERSATIONS);
    const reqA = pedido({ query: qa, user: AUDITOR, roles: ['AI.Read', 'TenantAdmin'] });
    await SERVICO.h.before['READ:AiConversations'](reqA);
    const doAuditor = await banco.handle.run(reqA.query);
    assert.deepStrictEqual(doAuditor.map((c) => c.createdBy), [],
      'o auditor voltou a ler conversas alheias pelo serviço do copiloto — a exceção tem de viver na porta de auditoria');

    // E o mesmo vale para o transcript e para os números: as três leituras
    // fecham juntas, senão a que sobrar vira a porta que as outras fecharam.
    const qmA = cds.ql.SELECT.from(ENT.MESSAGES);
    const reqMA = pedido({ query: qmA, user: AUDITOR, roles: ['AI.Read', 'TenantAdmin'] });
    await SERVICO.h.before['READ:AiMessages'](reqMA);
    assert.strictEqual((await banco.handle.run(reqMA.query)).length, 0,
      'o auditor leu mensagens alheias — a guarda de AiMessages ficou com a exceção antiga');

    const eStatsAuditor = await falha(stats({ conversation: r.conversationId },
      { user: AUDITOR, roles: ['AI.Read', 'TenantAdmin'] }));
    assert.strictEqual(eStatsAuditor && eStatsAuditor.code, 'ai_conversation_forbidden',
      'o auditor leu os NÚMEROS de uma conversa alheia — a exceção antiga ficou no agregado');

    // (c) …e NÃO continua a conversa de outro; nem um usuário comum.
    const eOutro = await falha(chat({ message: 'entrei', conversation: r.conversationId, clientTurnId: turnoId() }, { user: OUTRO }));
    assert.strictEqual(eOutro.code, 'ai_conversation_forbidden');
    assert.strictEqual(eOutro.status, 403);
    const eAuditor = await falha(chat({ message: 'entrei', conversation: r.conversationId, clientTurnId: turnoId() },
      { user: AUDITOR, roles: ['AI.Read', 'TenantAdmin'] }));
    assert.strictEqual(eAuditor.code, 'ai_conversation_forbidden', 'nem Admin escreve na conversa de outro');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId).turns, 1);
  });

  // ══ TC-IAC2-9 ═══════════════════════════════════════════════════════════
  await it('TC-IAC2-9: o locale é da SESSÃO e fica registrado POR TURNO', async () => {
    const banco = montar();
    const r1 = await turno('em português', {}, { locale: 'pt-BR' });
    const r2 = await turno('in english', { conversation: r1.conversationId }, { locale: 'en' });
    assert.strictEqual(r1.locale, 'pt');
    assert.strictEqual(r2.locale, 'en');
    const traces = banco.linhas(ENT.TRACES);
    assert.deepStrictEqual(traces.map((t) => t.locale), ['pt', 'en'],
      'o idioma é atributo do TURNO — a conversa não o congela');
    // A asserção anterior era VAZIA: olhava `template[0]` (o `# system`) e procurava
    // a string 'en', que a própria legenda do prompt escreve — "('pt' = Brazilian
    // Portuguese, 'en' = English)" — e portanto passava para QUALQUER locale.
    // O que discrimina é a reafirmação no ÚLTIMO item do template, que é a mensagem
    // do turno atual: é ela que fica perto de onde o modelo escreve.
    const ultima = (i) => { const t = deChat()[i].template; return String(t[t.length - 1].content); };
    assert.ok(ultima(0).includes('WRITE THE ANSWER IN: pt') && !ultima(0).includes('WRITE THE ANSWER IN: en'),
      'o turno em pt não levou a língua da sessão ao fim do bloco do usuário');
    assert.ok(ultima(1).includes('WRITE THE ANSWER IN: en') && !ultima(1).includes('WRITE THE ANSWER IN: pt'),
      'o turno em en não levou a língua da sessão ao fim do bloco do usuário');
  });

  // ══ TC-IAC2-10 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-10: pergunta acima do teto ⇒ ai_input_too_long, zero geração, zero linha', async () => {
    const banco = montar();
    const teto = SERVICO.testables.CHAT_INPUT_MAX_CHARS;
    assert.strictEqual(teto, 4000, 'default do knob AI_CHAT_INPUT_MAX_CHARS mudou sem registro');
    const e = await falha(chat({ message: 'x'.repeat(teto + 1), scope: ESCOPO_A, clientTurnId: turnoId() }));
    assert.strictEqual(e.code, 'ai_input_too_long');
    assert.strictEqual(e.status, 400);
    assert.strictEqual(chamadas.length, 0);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 0);
    // No teto exato ainda passa (o corte é `>`, não `>=`).
    const ok = await chat({ message: 'y'.repeat(teto), scope: ESCOPO_A, clientTurnId: turnoId() });
    assert.strictEqual(ok.outcome, 'OK');
    // E a falta do clientTurnId é recusada: sem ele a idempotência seria decorativa.
    const semTurno = await falha(chat({ message: 'oi', scope: ESCOPO_A }));
    assert.strictEqual(semTurno.code, 'field_required');
  });

  // ══ TC-IAC2-11 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-11: finish_reason=length marca truncated no trace E no ChatResult', async () => {
    const banco = montar(semear(), {
      finishReasonChat: 'length',
      chat: () => '{"answer":"resposta cortada no me',
    });
    const r = await turno('resposta longa');
    assert.strictEqual(r.truncated, true, 'truncagem no teto de saída tem de ser reportada');
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].truncated, true);
    // Envelope cortado no meio NÃO derruba o turno (§3.5-f).
    assert.strictEqual(r.outcome, 'OK');
    assert.ok(r.content.includes('resposta cortada'), 'o texto sobreviveu ao envelope quebrado');
  });

  // ══ TC-IAC2-12 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-12: com AI_CHAT_HISTORY_MAX_TURNS=2, o 4º turno leva SÓ os 2 últimos turnos', async () => {
    const anterior = process.env.AI_CHAT_HISTORY_MAX_TURNS;
    process.env.AI_CHAT_HISTORY_MAX_TURNS = '2';
    SERVICO = carregarServico();
    try {
      assert.strictEqual(SERVICO.testables.CHAT_HISTORY_MAX_TURNS, 2, 'o knob não foi relido');
      montar(semear(), { chat: (cfg, n) => JSON.stringify({ answer: `A${n}`, anchorIds: [], followUps: [] }) });
      const r1 = await turno('P1');
      await turno('P2', { conversation: r1.conversationId });
      await turno('P3', { conversation: r1.conversationId });
      await turno('P4', { conversation: r1.conversationId });

      const ultimo = deChat()[3];
      const historico = ultimo.template.slice(1, -1);
      assert.strictEqual(historico.length, 4, 'a janela é de 2 TURNOS = 4 mensagens');
      assert.ok(historico[0].content.includes('P2'), `a janela começou em ${historico[0].content}`);
      assert.strictEqual(historico[1].content, 'A2');
      assert.ok(historico[2].content.includes('P3'));
      assert.strictEqual(historico[3].content, 'A3');
      const texto = textoDoPrompt(ultimo);
      assert.ok(!texto.includes('P1'), 'o turno 1 tinha de ter saído da janela');
    } finally {
      if (anterior === undefined) delete process.env.AI_CHAT_HISTORY_MAX_TURNS;
      else process.env.AI_CHAT_HISTORY_MAX_TURNS = anterior;
      SERVICO = carregarServico();
    }
  });

  // ══ TC-IAC2-13 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-13: metering separa plano e resposta, e o trace soma o TURNO inteiro', async () => {
    const banco = montar();
    plataforma._reset();
    await turno('quanto custa?');

    const ricas = banco.linhas(ENT.AI_COUNTERS);
    const plano = ricas.find((l) => l.operation === 'copilot.plan');
    const resposta = ricas.find((l) => l.operation === 'copilot.chat');
    // O TÍTULO TEM LINHA PRÓPRIA, e é isso que faz o custo dele ser separável
    // no extrato sem precisar de trace próprio (o trace é do TURNO).
    const titulo = ricas.find((l) => l.operation === 'copilot.title');
    assert.ok(plano && resposta && titulo,
      `as três operações do 1º turno têm de ter linha própria: ${ricas.map((l) => l.operation).join(',')}`);
    assert.strictEqual(plano.calls, 1);
    assert.strictEqual(titulo.calls, 1, 'o título é UMA chamada por conversa nova');
    assert.strictEqual(plano.totalTokens, USO_PLANO.prompt + USO_PLANO.completion);
    assert.strictEqual(resposta.totalTokens, USO_CHAT.prompt + USO_CHAT.completion);
    assert.strictEqual(titulo.totalTokens, USO_TITULO.prompt + USO_TITULO.completion);

    // ADR-0040 r.7: o espelho mensal `aiTokens` é DECLARADO ao acumulador da
    // plataforma (por tenant), nunca escrito na tx do chamador — o banco do
    // dublê não pode ter recebido ConsumptionCounters, e o acumulador soma as
    // TRÊS gerações do 1º turno.
    assert.strictEqual(banco.linhas(ENT.COUNTERS).length, 0,
      'o espelho aiTokens escreveu ConsumptionCounters na tx do chamador — só o flush de srv/lib/metering escreve contador');
    const espelhos = [...plataforma._pending().entries()].filter(([k]) => k.split(' ')[2] === 'aiTokens');
    assert.strictEqual(espelhos.length, 1, `o espelho mensal aiTokens tem de ser declarado UMA chave (tenant, período) — ${JSON.stringify(espelhos)}`);
    assert.strictEqual(espelhos[0][1],
      USO_PLANO.prompt + USO_PLANO.completion
      + USO_CHAT.prompt + USO_CHAT.completion
      + USO_TITULO.prompt + USO_TITULO.completion,
      'o espelho tem de somar as TRÊS gerações do 1º turno');

    // O contrato publicado (docs/api/07_IA_Copiloto.md) diz "Totais do turno".
    // Medir só a resposta esconderia o custo do planner e o do título
    // justamente na régua criada para vigiá-los (PLAN §6-R8). Os três dublês
    // têm números DIFERENTES de propósito: com números iguais, a soma certa e a
    // soma errada dariam o mesmo total.
    const t = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(t.promptTokens, USO_PLANO.prompt + USO_CHAT.prompt + USO_TITULO.prompt,
      'o trace tem de somar os tokens de prompt do plano, da resposta E do título');
    assert.strictEqual(t.completionTokens,
      USO_PLANO.completion + USO_CHAT.completion + USO_TITULO.completion);
  });

  // ══ TC-IAC2-14 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-14: a cadeia da IA entra no expurgo na ordem de referência, e a conversa envelhece por USO', async () => {
    const mapa = Object.keys(retention.RETENTION_OWNED);
    const i = (e) => mapa.indexOf(e);
    for (const e of [ENT.MESSAGES, ENT.TRACES, ENT.CONVERSATIONS]) {
      assert.ok(i(e) >= 0, `${e} fora de RETENTION_OWNED — o expurgo ITERA o mapa, declarar é ligar`);
      assert.strictEqual(retention.RETENTION_OWNED[e].knob, 'RETENTION_FINDINGS_DAYS',
        `${e} tem de sair na MESMA janela do achado que a conversa explica`);
    }
    assert.ok(i(ENT.MESSAGES) < i(ENT.TRACES), 'mensagem não pode sobreviver ao próprio trace');
    assert.ok(i(ENT.TRACES) < i(ENT.CONVERSATIONS), 'trace não pode sobreviver à própria conversa');
    assert.ok(i(ENT.CONVERSATIONS) < i(ENT.FINDINGS), 'a cadeia da IA sai ANTES de Findings');

    // Filhas são IMUTÁVEIS: nascem no turno e nunca mudam, então `createdAt` é
    // literalmente a idade delas.
    assert.strictEqual(retention.RETENTION_OWNED[ENT.MESSAGES].key, 'createdAt');
    assert.strictEqual(retention.RETENTION_OWNED[ENT.TRACES].key, 'createdAt');

    // A conversa é um CONTINENTE que envelhece pelo USO. Cortá-la por
    // `createdAt` apagaria um diálogo aberto há 91 dias e usado ONTEM — no meio
    // do uso — enquanto as mensagens e os traces do turno de ontem sobreviveriam
    // por direito próprio, deixando a trilha PENDURADA: linhas apontando um
    // `conversation_ID` que não existe, e com ele o TETO (system/source/matrix)
    // sob o qual a resposta foi produzida. `lastAt` é escrito na mesma transação
    // atômica do turno, logo `lastAt >= max(createdAt das filhas)`.
    const conversa = retention.RETENTION_OWNED[ENT.CONVERSATIONS];
    assert.strictEqual(conversa.key, 'lastAt',
      'a conversa cortada por `createdAt` some no meio do uso e deixa mensagem/trace órfãos');
    assert.deepStrictEqual(conversa.antiJoin, { entity: ENT.MESSAGES, fk: 'conversation_ID' },
      'o 2º cadeado: enquanto sobrar mensagem viva, a conversa fica — `lastAt` é disciplina, o anti-join é fato do banco');

    // INVARIANTE DE CLASSE (fecha a família, não o caso): anti-join sem cursor
    // faz o laço reler eternamente um lote inteiramente retido, sem apagar nada.
    // Escrito sobre o mapa INTEIRO para que uma entidade futura com anti-join e
    // sem cursor quebre este teste sozinha.
    for (const [entidade, spec] of Object.entries(retention.RETENTION_OWNED)) {
      if (!spec.antiJoin) continue;
      assert.strictEqual(spec.cursor, true,
        `${entidade} declara anti-join sem cursor — o lote retido por inteiro trava o laço`);
    }
    assert.ok(Object.values(retention.RETENTION_OWNED).some((s) => s.antiJoin),
      'anti-vacuidade: nenhuma entrada com anti-join para o invariante conferir');
  });

  // ══ TC-IAC2-15 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-15: NENHUMA transação aberta atravessa a chamada HTTP (chat E explain)', async () => {
    const t = semear();
    montar(t);
    await turno('primeira');
    await turno('segunda', { conversation: BANCO.linhas(ENT.CONVERSATIONS)[0].ID });
    assert.ok(spansHttp.length >= 4, `anti-vacuidade: só ${spansHttp.length} chamada(s) medida(s)`);
    assert.deepStrictEqual([...new Set(spansHttp)], [0],
      `transação aberta durante a geração: ${spansHttp.join(',')} — o pool do tenant fica preso por conversa em voo`);

    // O `explainFinding` migrou para o MESMO padrão (PROMPT ETAPA 2.3).
    montar(t, { chat: () => 'Explicação.\nANCHORS: []' });
    const r = await explain({ finding: ACHADO_A1 });
    assert.strictEqual(r.outcome, 'OK');
    assert.deepStrictEqual([...new Set(spansHttp)], [0], 'explainFinding voltou a segurar a tx do request');
    assert.strictEqual(BANCO.linhas(ENT.TRACES)[0].finding_ID, ACHADO_A1);
  });

  // ══ TC-IAC2-16 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-16: conversationStats agrega o diálogo sem arrastar `output`', async () => {
    const banco = montar(semear(), {
      chat: (cfg, n) => (n === 2 ? erroDeFiltro() : JSON.stringify({ answer: 'ok', anchorIds: [], followUps: [] })),
    });
    const r1 = await turno('t1');
    await turno('t2', { conversation: r1.conversationId });

    const s = await stats({ conversation: r1.conversationId });
    assert.strictEqual(s.turns, 2);
    assert.strictEqual(s.filtered, 1, 'a recusa entra no extrato da conversa');
    assert.strictEqual(s.truncated, 0);
    const traces = banco.linhas(ENT.TRACES);
    assert.strictEqual(s.promptTokens, traces.reduce((a, t) => a + t.promptTokens, 0));
    assert.strictEqual(s.avgDurationMs, Math.round(traces.reduce((a, t) => a + t.durationMs, 0) / 2));

    const cons = banco.selects(ENT.TRACES).pop();
    const colunas = cons.q.SELECT.columns.map((c) => c.ref[0]);
    assert.ok(!colunas.includes('output'),
      'a aba Desempenho é AGREGADO: arrastar o LargeString de cada turno é DT-CTX-AI-LEITURA-SEM-TETO-01 de volta');
    assert.deepStrictEqual(colunas.sort(), ['completionTokens', 'durationMs', 'outcome', 'promptTokens', 'truncated']);

    const e = await falha(stats({ conversation: r1.conversationId }, { user: OUTRO }));
    assert.strictEqual(e.code, 'ai_conversation_forbidden', 'stats de conversa alheia não pode responder');
  });

  // ══ TC-IAC2-17 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-17: escopo sem achados responde com contagens ZERO declaradas (não alucina)', async () => {
    const t = semear();
    t[ENT.FINDINGS] = [];
    montar(t);
    const r = await turno('como está?');
    assert.strictEqual(r.outcome, 'OK', 'grounding vazio não pode derrubar a conversa');
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.aggregates.total.current, 0);
    assert.strictEqual(ctx.examples.shown, 0);
    assert.strictEqual(ctx.examples.total, 0);
    assert.deepStrictEqual(ctx.examples.items, []);
    assert.strictEqual(ctx.series.current.total, 0);
    assert.strictEqual(ctx.scope.unscoped, false, 'a conversa É escopada — o modelo precisa saber disso');
  });

  // ══ TC-IAC2-18 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-18: plano de comparação ⇒ séries current/previous rotuladas e plannerOutcome PLANNED', async () => {
    const t = semear();
    t[ENT.EVENTS].push(evento('e3', { quandoMs: AGORA - 8 * D }));
    t[ENT.FINDINGS].push(acha('f0000001-0000-4000-8000-000000000003', { ev: 'e3', quandoMs: AGORA - 8 * D }));
    const banco = montar(t, {
      plano: () => JSON.stringify({ view: 'findings', period: { days: 7 }, comparisonPeriod: { days: 7 } }),
    });
    await turno('compare esta semana com a anterior');

    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.series.current.label, 'current');
    assert.strictEqual(ctx.series.previous.label, 'previous');
    assert.strictEqual(ctx.series.current.total, 2, 'janela atual = os 2 achados recentes do escopo');
    assert.strictEqual(ctx.series.previous.total, 1, 'janela anterior = o achado de 8 dias');
    assert.deepStrictEqual(ctx.aggregates.total.delta, { absolute: 1, percent: 100 },
      'o delta é calculado no PERÍMETRO — o modelo erra aritmética em silêncio');

    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED');
    const plan = JSON.parse(trace.plan);
    assert.strictEqual(plan.view, 'findings');
    // O `plan` gravado é o bloco do EXECUTOR (D1): a janela já RESOLVIDA em
    // `from`/`to`, e não o `{days:7}` que o planner pediu. Um período que só diz
    // "7 dias" não reproduz consulta nenhuma meses depois — a auditoria precisa
    // das duas pontas e do dia em curso declarado.
    assert.strictEqual(plan.period.days, 7);
    assert.ok(plan.period.from && plan.period.to, 'a janela EXECUTADA tem de trazer as duas pontas');
    assert.ok(Object.prototype.hasOwnProperty.call(plan.period, 'partialDay'),
      '`partialDay` declara o dia em curso; sem a chave o leitor lê o último dia como fechado');
    // A janela anterior viaja como `comparison` — o nome do EXECUTADO. O
    // `comparisonPeriod` do spec era o PEDIDO, e nunca mais é o que se grava.
    assert.strictEqual(plan.comparisonPeriod, undefined,
      'o nome do PEDIDO não pode voltar ao trace: o que se grava é o executado');
    assert.strictEqual(plan.comparison.days, 7);
    assert.ok(plan.comparison.from && plan.comparison.to);
  });

  // ══ TC-IAC2-19 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-19: "só CRITICAL, 48h" restringe a evidência — o MEDIUM some do prompt', async () => {
    const t = semear();
    t[ENT.EVENTS].push(evento('e4', { quandoMs: AGORA - 10 * D }));
    t[ENT.FINDINGS].push(acha('f0000001-0000-4000-8000-000000000004', { ev: 'e4', quandoMs: AGORA - 10 * D, crit: 'CRITICAL' }));
    montar(t, {
      plano: () => JSON.stringify({
        view: 'findings', period: { hours: 48 }, filters: [{ field: 'criticality', op: 'eq', value: 'critical' }],
      }),
    });
    await turno('só os críticos das últimas 48h');

    const c = deChat()[0];
    const ctx = contextoDoPrompt(c);
    assert.strictEqual(ctx.analysis.period.days, 2, '"últimas 48h" é ancorado no DIA UTC (2 dias)');
    assert.strictEqual(ctx.aggregates.total.current, 1);
    assert.deepStrictEqual(ctx.examples.items.map((i) => i.id), [ACHADO_A1]);
    const texto = textoDoPrompt(c);
    assert.ok(!texto.includes(ACHADO_A2), 'o achado MEDIUM continuou no prompt');
    assert.ok(!texto.includes('f0000001-0000-4000-8000-000000000004'), 'o achado fora da janela continuou no prompt');

    // O filtro chegou NORMALIZADO ao domínio fechado ('critical' → 'CRITICAL').
    const cons = BANCO.selects(ENT.FINDINGS).map((s) => predicados(s.q.SELECT.where).map((p) => `${p.campo}=${p.valor}`));
    assert.ok(cons.every((p) => p.includes('criticality=CRITICAL')), `filtro ausente da consulta: ${JSON.stringify(cons[0])}`);
  });

  // ══ TC-IAC2-20 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-20: plano imprestável degrada para o retrato padrão — a resposta NUNCA é bloqueada', async () => {
    // (a) vista fora da allowlist
    let banco = montar(semear(), { plano: () => JSON.stringify({ view: 'ai_traces', metrics: ['count'] }) });
    let r = await turno('me dê os traces');
    assert.strictEqual(r.outcome, 'OK', 'plano inválido não pode derrubar o turno');
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].plannerOutcome, 'FALLBACK');
    let plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    // O retrato padrão é o `DEFAULT_SPEC` explícito, com o teto do turno junto —
    // nada da vista recusada sobrevive.
    assert.strictEqual(plan.view, planner.DEFAULT_SPEC.view);
    assert.deepStrictEqual(plan.filters, []);
    assert.deepStrictEqual(plan.metrics, ['count']);
    assert.strictEqual(plan.period.days, planner.DEFAULT_PERIOD_DAYS);
    assert.deepStrictEqual(plan.scope, { system: SYS_A }, 'o teto entra até no fallback');
    assert.ok(plan.notes.some((n) => n.code === 'view_unknown'), 'a degradação tem de ficar registrada');
    // D1: mesmo no fallback o `groupBy` gravado é o que o executor AGRUPOU — as
    // dimensões default da vista —, e não a lista vazia do spec. Gravar `[]`
    // afirmaria um retrato sem recorte enquanto o CQN agrupava por duas colunas:
    // a auditoria descreveria uma consulta que não foi a executada.
    assert.deepStrictEqual(plan.groupBy.map((g) => g.field), [...executor.VIEWS.findings.defaultDimensions],
      'o plano do fallback tem de declarar as dimensões que o executor realmente agrupou');
    for (const g of plan.groupBy) {
      assert.strictEqual(g.path, executor.VIEWS.findings.dimensions[g.field],
        `o caminho gravado (${g.path}) não é a coluna que o executor endereçou`);
    }
    // Plano inteiro inválido ganha UMA retentativa (ADR-0038 r.6) — nem zero
    // (degradar sem tentar de novo), nem mais de uma (custo sem teto).
    assert.strictEqual(dePlano().length, 2, 'FALLBACK definitivo exige DUAS tentativas de plano');
    // …e a degradação viaja NO CONTEXTO: é o marcador que a regra de prompt
    // converte em declaração de abertura na resposta (fallback nunca silencioso).
    assert.strictEqual(contextoDoPrompt(deChat()[0]).analysisFallback, true,
      'contexto do turno FALLBACK tem de carregar `analysisFallback: true`');

    // (b) o modelo devolveu prosa — sem JSON não há plano
    banco = montar(semear(), { plano: () => 'Claro! Vou analisar os achados para você.' });
    r = await turno('como está?');
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].plannerOutcome, 'FALLBACK');

    // (c) CAMPO fora da vista: é CLAMP, não fallback — o campo é descartado e o
    // resto do plano sobrevive. Sem a guarda, um nome inventado pelo modelo
    // viraria endereço de coluna.
    banco = montar(semear(), {
      plano: () => JSON.stringify({
        view: 'findings',
        period: { days: 7 },
        filters: [{ field: 'pushCredentialHash', op: 'eq', value: 'x' }, { field: 'criticality', op: 'eq', value: 'CRITICAL' }],
      }),
    });
    r = await turno('quais críticos?');
    assert.strictEqual(r.outcome, 'OK');
    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED', 'o plano tinha recorte válido além do campo inventado');
    assert.strictEqual(dePlano().length, 1, 'clamp parcial NÃO é fallback — plano válido não ganha retentativa');
    plan = JSON.parse(trace.plan);
    assert.deepStrictEqual(plan.filters.map((f) => f.field), ['criticality'],
      'campo fora da vista NÃO pode virar filtro');
    assert.ok(plan.notes.some((n) => n.code === 'filter_field_unknown' && n.field === 'pushCredentialHash'),
      `a nota do descarte sumiu: ${JSON.stringify(plan.notes)}`);
    const consultas = JSON.stringify(BANCO.selects(ENT.FINDINGS).map((s) => s.q.SELECT.where));
    assert.ok(!consultas.includes('pushCredentialHash'), 'o campo inventado chegou ao WHERE');
  });

  // ══ TC-IAC2-21 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-21: period e limit são clampados, e o trace grava o APLICADO (não o pedido)', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({ view: 'findings', period: { days: 400 }, limit: 9999, groupBy: ['criticality'] }),
    });
    await turno('me dê tudo, de sempre');

    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.strictEqual(plan.period.days, planner.SPEC_MAX_DAYS, 'o período tem de ser cortado no teto do knob');
    // DOIS tetos em série, e o gravado é o de baixo: o planner corta 9999 no teto
    // do plano (`SPEC_MAX_ROWS`) e o executor corta de novo no teto do PRODUTO
    // (`CONTEXT_MAX_FINDINGS`), que é quantas linhas ele de fato leu. Gravar o
    // teto do plano faria o trace afirmar 50 exemplos onde a consulta pediu 10.
    assert.ok(planner.SPEC_MAX_ROWS > executor.CONTEXT_MAX_FINDINGS,
      'anti-vacuidade: com os dois tetos iguais este caso não distingue nada');
    assert.strictEqual(plan.limit, executor.CONTEXT_MAX_FINDINGS,
      '`limit` do plano é o nº de linhas de exemplo REALMENTE lidas');
    // E o número gravado é o que foi ao CQN, não uma constante copiada: o
    // `.limit(k)` da consulta de exemplos é a fonte da verdade.
    const comLimite = BANCO.selects(ENT.FINDINGS).filter((s) => s.q.SELECT.limit);
    assert.strictEqual(comLimite.length, 1, 'só a consulta de EXEMPLOS pode carregar limite');
    assert.strictEqual(Number(comLimite[0].q.SELECT.limit.rows.val), plan.limit,
      'o `limit` gravado divergiu do LIMIT que a consulta de exemplos executou');
    assert.ok(plan.notes.some((n) => n.code === 'period_clamped' && n.requestedDays === 400 && n.appliedDays === planner.SPEC_MAX_DAYS),
      `nota do clamp de período ausente: ${JSON.stringify(plan.notes)}`);
    assert.ok(plan.notes.some((n) => n.code === 'limit_clamped' && n.requestedRows === 9999),
      'nota do clamp de linhas ausente');

    // E o que foi ANALISADO é o aplicado: o contexto declara 90 dias, não 400.
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.analysis.period.days, planner.SPEC_MAX_DAYS);
    assert.ok(ctx.examples.shown <= executor.CONTEXT_MAX_FINDINGS,
      'nenhum plano compra mais linhas de exemplo que o teto do produto');
  });

  // ══ TC-IAC2-22 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-22: plano que aponta para FORA do teto devolve vazio — a consulta nunca sai do escopo', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({
        view: 'findings', period: { days: 30 }, filters: [{ field: 'system', op: 'eq', value: SYS_B }],
      }),
    });
    await turno('e no sistema Sandbox?');

    // (1) A CONSULTA: toda leitura de Findings carrega o teto E o filtro do
    // turno — o AND é o que devolve vazio em vez de dado de fora do escopo.
    const cons = BANCO.selects(ENT.FINDINGS);
    assert.ok(cons.length > 0, 'anti-vacuidade: nenhuma consulta emitida');
    for (const s of cons) {
      const p = predicados(s.q.SELECT.where).map((x) => `${x.campo}${x.op}${x.valor}`);
      assert.ok(p.includes(`event.source.system_ID=${SYS_A}`), `consulta sem o TETO: ${p.join(' & ')}`);
      assert.ok(p.includes(`event.source.system_ID=${SYS_B}`), `consulta sem o filtro do turno: ${p.join(' & ')}`);
    }

    // (2) A EVIDÊNCIA: faceta vazia + nota estruturada, para o assistente poder
    // dizer "fora do escopo desta conversa" em vez de "não há achados".
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.aggregates.total.current, 0);
    assert.deepStrictEqual(ctx.examples.items, []);
    assert.ok(ctx.notes.some((n) => n.code === 'filter_outside_scope' && n.dimension === 'system'),
      `nota de conflito ausente no contexto: ${JSON.stringify(ctx.notes)}`);

    // (3) A AUDITORIA: o teto que valeu viaja DENTRO do plano aplicado; sem
    // isso o trace mostraria um recorte que não descreve a consulta executada.
    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.deepStrictEqual(plan.scope, { system: SYS_A }, 'o plano gravado tem de declarar o teto aplicado');
    assert.ok(plan.notes.some((n) => n.code === 'filter_out_of_scope'), 'o planner tem de anotar o conflito com o teto');
  });

  // ══ TC-IAC2-23 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-23: filtro por valor pessoal — planner vê o pseudônimo, o CQN filtra pelo CRU', async () => {
    const t = semear();
    t[ENT.FINDINGS][1].rule_ID = RULE_PESSOA;   // o 2º achado é da "regra da pessoa"
    const banco = montar(t, {
      // O planner recebeu a pergunta pseudonimizada; devolve o PSEUDÔNIMO como
      // valor de filtro — é exatamente o que acontece em produção (§3.5-d).
      plano: (cfg) => {
        const pergunta = cfg.data.orchestration_config.module_configurations
          .templating_module_config.template.slice(-1)[0].content;
        const pseudo = pergunta.match(/email_[0-9a-f]{10}/)[0];
        return JSON.stringify({ view: 'findings', filters: [{ field: 'rule', op: 'eq', value: pseudo }] });
      },
    });
    await turno(`quantos achados da regra ${EMAIL}?`);

    const pseudo = redactor.pseudonimo('email', EMAIL, TENANT);
    // (1) o planner NUNCA viu o valor cru
    const promptDoPlano = textoDoPrompt(dePlano()[0]);
    assert.ok(promptDoPlano.includes(pseudo), 'a pergunta do planner tinha de estar pseudonimizada');
    assert.ok(!promptDoPlano.includes(EMAIL), 'o valor cru vazou para o planner');

    // (2) a des-pseudonimização acontece no PERÍMETRO: o lookup name→ID vai ao
    // banco com o valor CRU (é o único caminho legítimo de volta — o dicionário
    // do turno, dentro do turno).
    const lookups = banco.selects(ENT.RULES).map((s) => predicados(s.q.SELECT.where).map((p) => `${p.campo}=${p.valor}`));
    assert.ok(lookups.some((p) => p.includes(`name=${EMAIL}`)),
      `o lookup por nome não usou o valor cru: ${JSON.stringify(lookups)}`);

    // (3) e a consulta de evidência filtra pelo ID resolvido
    const cons = BANCO.selects(ENT.FINDINGS).map((s) => predicados(s.q.SELECT.where).map((p) => `${p.campo}=${p.valor}`));
    assert.ok(cons.every((p) => p.includes(`rule_ID=${RULE_PESSOA}`)), `filtro resolvido ausente: ${JSON.stringify(cons[0])}`);
    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    // O TRACE é a cópia CRUA: guarda o ID que a cláusula usou e a COLUNA que ela
    // endereçou. Rótulo no lugar do valor ("regra = fulano@…") não reproduz a
    // consulta — um rótulo repetido ou renomeado depois torna o trace inauditável.
    assert.deepStrictEqual(plan.filters.map((f) => [f.field, f.path, f.op, f.value]),
      [['rule', executor.VIEWS.findings.dimensions.rule, 'eq', RULE_PESSOA]]);

    // (4) o prompt de RESPOSTA continua sem o cru — inclusive no rótulo do filtro
    const c = deChat()[0];
    assert.ok(!textoDoPrompt(c).includes(EMAIL), 'o e-mail cru voltou pelo rótulo da análise');
    // A cópia que o MODELO lê é a REDIGIDA: mesmo bloco, mesmos campos, com o
    // rótulo e o valor pseudonimizados. As duas cópias descrevem a MESMA
    // cláusula — é o que impede tela e banco de contarem histórias diferentes.
    const doModelo = contextoDoPrompt(c).analysis.filters;
    assert.deepStrictEqual(doModelo.map((f) => [f.field, f.path, f.op]),
      plan.filters.map((f) => [f.field, f.path, f.op]),
      'a cópia redigida descreve uma cláusula diferente da que o trace persistiu');
    assert.strictEqual(doModelo[0].label, pseudo, 'o rótulo do filtro tem de ir pseudonimizado');
    assert.notStrictEqual(doModelo[0].value, RULE_PESSOA,
      'o identificador do filtro chegou cru ao provedor — a varredura não alcançou `value`');
  });

  // ══ TC-IAC2-24 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-24: vista `jobs` agrega por dia/fonte com comparação e respeita o registry da vista', async () => {
    const t = semear();
    t[ENT.JOBS] = [
      { ID: 'j1', kind: 'SCAN', status: 'FAILED', attempts: 3, createdAt: iso(AGORA - 2 * 3600e3), source_ID: SRC_A, matrix_ID: MTX },
      { ID: 'j2', kind: 'SCAN', status: 'FAILED', attempts: 1, createdAt: iso(AGORA - 26 * 3600e3), source_ID: SRC_A, matrix_ID: MTX },
      { ID: 'j3', kind: 'SCAN', status: 'COMPLETED', attempts: 1, createdAt: iso(AGORA - 2 * 3600e3), source_ID: SRC_A, matrix_ID: MTX },
      { ID: 'j4', kind: 'SCAN', status: 'FAILED', attempts: 9, createdAt: iso(AGORA - 2 * 3600e3), source_ID: SRC_B, matrix_ID: MTX },
      { ID: 'j5', kind: 'SCAN', status: 'FAILED', attempts: 5, createdAt: iso(AGORA - 9 * D), source_ID: SRC_A, matrix_ID: MTX },
    ];
    const banco = montar(t, {
      plano: () => JSON.stringify({
        view: 'jobs', period: { days: 7 }, comparisonPeriod: true,
        filters: [{ field: 'status', op: 'eq', value: 'FAILED' }],
        groupBy: ['day', 'source', 'criticality'],
        metrics: ['count', 'avgAttempts', 'p95'],
      }),
    });
    await turno('quais jobs pioraram?');

    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.strictEqual(plan.view, 'jobs');
    assert.deepStrictEqual(plan.groupBy.map((g) => g.field), ['day', 'source'],
      'criticality não é dimensão de `jobs` — o registry é POR VISTA');
    assert.deepStrictEqual(plan.metrics, ['count', 'avgAttempts'], 'métrica fora da vista tem de ser descartada');
    assert.ok(plan.notes.some((n) => n.code === 'group_field_unknown' && n.field === 'criticality'));
    assert.ok(plan.notes.some((n) => n.code === 'metric_unknown' && n.metric === 'p95'));

    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.analysis.view, 'jobs');
    assert.strictEqual(ctx.aggregates.total.current, 2, 'só os FAILED do escopo A na janela de 7 dias');
    assert.strictEqual(ctx.series.previous.total, 1, 'o job de 9 dias cai na janela anterior');
    assert.ok(ctx.aggregates.byDay, 'a série diária tem de existir quando `day` é pedido');
    assert.strictEqual(ctx.aggregates.byDay.total, 7, 'a lista diária declara o universo (dias da janela)');
    const porFonte = ctx.aggregates.byDimension.find((d) => d.dimension === 'source');
    assert.deepStrictEqual(porFonte.buckets.map((b) => b.label), ['ias-prod'],
      'a fonte do sistema B não pode aparecer: o teto vale também na vista jobs');
    const media = ctx.aggregates.metrics.find((m) => m.metric === 'avgAttempts');
    assert.strictEqual(media.current, 2, 'avg(attempts) dos 2 jobs do recorte = (3+1)/2');
  });

  // ══ TC-IAC2-25 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-25: retry do MESMO clientTurnId replica o turno — com e SEM conversationId', async () => {
    // (a) retry COM conversation (o caso comum: a UI já sabia o id)
    let banco = montar();
    const t1 = turnoId();
    const primeiro = await chat({ message: 'pergunta', scope: ESCOPO_A, clientTurnId: t1 });
    const antes = { chamadas: chamadas.length, msgs: banco.linhas(ENT.MESSAGES).length, traces: banco.linhas(ENT.TRACES).length };
    const replay = await chat({ message: 'pergunta', scope: ESCOPO_A, clientTurnId: t1, conversation: primeiro.conversationId });
    assert.strictEqual(replay.replayed, true);
    assert.strictEqual(replay.conversationId, primeiro.conversationId);
    assert.strictEqual(replay.content, primeiro.content);
    assert.strictEqual(replay.seq, primeiro.seq);
    assert.strictEqual(chamadas.length, antes.chamadas, 'o retry PAGOU uma geração — o contrato promete custo zero');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, antes.msgs);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, antes.traces);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 1);
    assert.strictEqual(replay.promptTokens, 0, 'replay não executou nada — cobrar tokens mediria o retry como trabalho');

    // (b) retry SEM conversation — o caso que decide o desenho: a resposta que
    // informaria o conversationId foi exatamente a que se perdeu.
    banco = montar();
    const t2 = turnoId();
    const original = await chat({ message: 'pergunta', scope: ESCOPO_A, clientTurnId: t2 });
    const antes2 = { chamadas: chamadas.length, contadores: JSON.stringify(banco.linhas(ENT.AI_COUNTERS)) };
    const replay2 = await chat({ message: 'pergunta', scope: ESCOPO_A, clientTurnId: t2 });
    assert.strictEqual(replay2.replayed, true);
    assert.strictEqual(replay2.conversationId, original.conversationId,
      'o replay tem de DEVOLVER o conversationId que o cliente nunca soube');
    assert.strictEqual(replay2.content, original.content);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 1, 'o retry criou uma conversa DUPLICADA');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 2);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 1);
    assert.strictEqual(chamadas.length, antes2.chamadas);
    assert.strictEqual(JSON.stringify(banco.linhas(ENT.AI_COUNTERS)), antes2.contadores, 'o metering subiu no retry');
  });

  // ══ TC-IAC2-26 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-26: âncora fora de CITABLE_IDS é DESCARTADA (o chip nunca aponta para o vácuo)', async () => {
    const inventada = 'finding:00000000-0000-4000-8000-000000000404';
    const banco = montar(semear(), {
      chat: () => JSON.stringify({
        answer: 'Existem 2 achados.',
        anchorIds: ['agg:total', inventada, 'agg:total', `finding:${ACHADO_A1}`, 42],
        followUps: ['e os críticos?', '  ', 'x'.repeat(200), 'a', 'b'],
      }),
    });
    const r = await turno('resuma');

    const ctx = contextoDoPrompt(deChat()[0]);
    assert.ok(ctx.CITABLE_IDS.includes('agg:total'), 'o contexto tem de enumerar os citáveis');
    assert.ok(!ctx.CITABLE_IDS.includes(inventada), 'anti-vacuidade: a âncora falsa não pode existir no contexto');

    const ancoras = JSON.parse(r.anchors);
    assert.deepStrictEqual(ancoras, ['agg:total', `finding:${ACHADO_A1}`],
      'só as âncoras validadas contra CITABLE_IDS podem chegar ao resultado (e sem repetição)');
    assert.strictEqual(JSON.parse(banco.linhas(ENT.TRACES)[0].anchors).includes(inventada), false);

    const seguidas = JSON.parse(r.followUps);
    assert.strictEqual(seguidas.length, SERVICO.testables.FOLLOW_UPS_MAX, 'o teto de sugestões é do PERÍMETRO');
    assert.ok(seguidas.every((f) => f.length <= SERVICO.testables.FOLLOW_UP_MAX_CHARS));
  });

  // ══ TC-IAC2-27 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-27: envelope imparseável degrada para texto bruto — a resposta não se perde', async () => {
    const banco = montar(semear(), { chat: () => 'Não consegui devolver JSON, mas a análise é: existem 2 achados.' });
    const r = await turno('resuma');
    assert.strictEqual(r.outcome, 'OK');
    assert.ok(r.content.includes('existem 2 achados'), 'o texto do modelo tem de sobreviver ao envelope quebrado');
    assert.deepStrictEqual(JSON.parse(r.anchors), []);
    assert.deepStrictEqual(JSON.parse(r.followUps), []);
    assert.strictEqual(banco.linhas(ENT.MESSAGES)[1].content, r.content, 'o transcript guarda o que o usuário leu');

    // Cerca de markdown é recuperação, não tolerância a lixo.
    montar(semear(), { chat: () => '```json\n{"answer":"com cerca","anchorIds":["agg:total"]}\n```' });
    const r2 = await turno('resuma');
    assert.strictEqual(r2.content, 'com cerca');
    assert.deepStrictEqual(JSON.parse(r2.anchors), ['agg:total']);
  });

  // ══ TC-IAC2-28 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-28: agregados são a fonte, linhas são `examples`, e CITABLE_IDS enumera o que existe', async () => {
    const t = semear();
    // 12 achados no escopo: mais que o teto de exemplos, para o universo importar.
    for (let i = 10; i < 22; i += 1) {
      const ev = `ex${i}`;
      t[ENT.EVENTS].push(evento(ev, { quandoMs: AGORA - (i - 9) * 3600e3 }));
      t[ENT.FINDINGS].push(acha(`f0000001-0000-4000-8000-0000000000${i}`, { ev, quandoMs: AGORA - (i - 9) * 3600e3 }));
    }
    montar(t);
    await turno('como está?');
    const ctx = contextoDoPrompt(deChat()[0]);

    // (1) o número vem do BANCO, não do tamanho da amostra
    assert.strictEqual(ctx.aggregates.total.current, 14);
    assert.strictEqual(ctx.examples.shown, executor.CONTEXT_MAX_FINDINGS);
    assert.strictEqual(ctx.examples.total, 14, 'lista truncada TEM de declarar o universo');
    assert.ok(ctx.examples.total > ctx.examples.shown, 'anti-vacuidade: o corte precisa ter acontecido');
    assert.strictEqual(ctx.aggregates.topRules.total, 1, 'topRules declara o nº de regras DISTINTAS do recorte');

    // (2) as linhas vivem sob `examples`, e sob nenhum nome que sugira completude
    assert.ok(Array.isArray(ctx.examples.items));
    for (const proibido of ['rows', 'findings', 'items']) {
      assert.strictEqual(Object.prototype.hasOwnProperty.call(ctx, proibido), false,
        `\`${proibido}\` na raiz do contexto convida o modelo a contar a amostra`);
    }
    assert.ok(ctx.examples.orderBy.includes('detectedAt desc'), 'exemplo tem ordenação FIXA, não a da pergunta');

    // (3) CITABLE_IDS = exatamente os elementos presentes. A lista esperada é
    // derivada AQUI do contexto publicado — não copiada do código do executor.
    const esperados = new Set(['agg:total', 'series:current']);
    if (ctx.series.previous) esperados.add('series:previous');
    for (const m of ctx.aggregates.metrics) esperados.add(`agg:metric:${m.metric}`);
    for (const d of ctx.aggregates.byDimension) for (const b of d.buckets) esperados.add(`agg:${d.dimension}:${b.key ?? 'none'}`);
    if (ctx.aggregates.byDay) for (const b of ctx.aggregates.byDay.buckets) esperados.add(`agg:day:${b.day}`);
    for (const r of ctx.aggregates.topRules.items) esperados.add(`rule:${r.ruleId}`);
    for (const e of ctx.examples.items) esperados.add(`${ctx.examples.idPrefix}:${e.id}`);
    assert.deepStrictEqual(ctx.CITABLE_IDS, [...esperados].sort(),
      'CITABLE_IDS divergiu dos elementos realmente presentes no contexto');
    assert.ok(ctx.CITABLE_IDS.length >= 12, `anti-vacuidade: só ${ctx.CITABLE_IDS.length} citáveis`);
  });

  // ══ TC-IAC2-29 (segurança — além da tabela do PLAN) ═════════════════════
  await it('TC-IAC2-29: clientTurnId de OUTRO dono é BECO SEM SAÍDA com erro próprio, e não custa geração', async () => {
    // `clientTurnId` é gerado pelo CLIENTE e a UNIQUE é GLOBAL: um id previsível
    // (ou repetido) de outro usuário não pode virar porta de leitura da conversa
    // dele. A guarda existe nos DOIS degraus — fast-path e colisão da UNIQUE.
    const banco = montar();
    const compartilhado = turnoId();
    const daAna = await chat({ message: 'assunto da ana', scope: ESCOPO_A, clientTurnId: compartilhado });
    assert.strictEqual(daAna.replayed, false);
    const antes = {
      msgs: banco.linhas(ENT.MESSAGES).length,
      traces: banco.linhas(ENT.TRACES).length,
      chamadas: chamadas.length,
    };

    const e = await falha(chat({ message: 'reenvio do bruno', scope: ESCOPO_A, clientTurnId: compartilhado }, { user: OUTRO }));
    assert.ok(e, 'o envio do outro dono não podia ter SUCESSO com o turno alheio');
    // Chave PRÓPRIA, e não `ai_conversation_busy`: as duas recusas são 409, mas
    // a REAÇÃO do cliente é oposta. "Busy" a UI traduz como "aguarde e tente de
    // novo" — instrução que transforma um beco sem saída em reenvio infinito, e
    // cada volta custaria DUAS gerações (plano + resposta) para morrer na mesma
    // UNIQUE. O erro terminal diz a única coisa que resolve: gerar id novo.
    assert.strictEqual(e.code, 'ai_client_turn_id_in_use',
      'colisão de id entre donos precisa de erro TERMINAL — "busy" convida ao reenvio eterno');
    assert.strictEqual(e.status, 409);
    assert.ok(/new turn id/i.test(String(e.message)),
      `a mensagem tem de instruir a gerar id novo: ${e.message}`);
    // E a recusa acontece no FAST-PATH, ANTES de gastar: é o degrau que torna o
    // beco barato. Deixar seguir até a UNIQUE pagaria as duas gerações.
    assert.strictEqual(chamadas.length, antes.chamadas,
      'o beco sem saída pagou geração — a recusa tem de vir antes de qualquer chamada');

    // A conversa da Ana continua intacta e nada dela foi devolvido ao Bruno.
    const daAnaAgora = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === daAna.conversationId);
    assert.strictEqual(daAnaAgora.turns, 1);
    assert.strictEqual(daAnaAgora.createdBy, DONA);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === daAna.conversationId).length, antes.msgs);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, antes.traces, 'o turno alheio não pode gerar trace novo');

    // E a recusa é do dono ERRADO, não da chave: o DONO continua recebendo o
    // replay do próprio turno. A pergunta tem de ser a MESMA — um retry reenvia o
    // mesmo corpo, e a chave de idempotência confere a pergunta desde 2026-09-28
    // (id reusado com pergunta OUTRA devolvia a resposta anterior em silêncio, e
    // hoje é `ai_client_turn_id_reused`; o caso da divergência mora no
    // TC-IAC2-25 da suíte de superfície).
    const seuTurno = await chat({ message: 'assunto da ana', scope: ESCOPO_A, clientTurnId: compartilhado });
    assert.strictEqual(seuTurno.replayed, true, 'o DONO continua recebendo o replay do próprio turno');
    assert.strictEqual(seuTurno.content, daAna.content);
  });

  // ══ TC-IAC2-30 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-30: planner erra na 1ª e acerta na retentativa — PLANNED com o spec da 2ª', async () => {
    let vez = 0;
    const banco = montar(semear(), {
      plano: () => {
        vez += 1;
        // 1ª tentativa: prosa (sem JSON não há plano). 2ª: plano válido — a
        // retentativa existe exatamente para este caso: um soluço do modelo
        // não pode custar ao usuário a análise que ele pediu.
        if (vez === 1) return 'Claro! Vou analisar os achados para você.';
        return JSON.stringify({
          view: 'findings',
          period: { days: 2 },
          filters: [{ field: 'criticality', op: 'eq', value: 'CRITICAL' }],
        });
      },
    });
    const r = await turno('só os críticos das últimas 48h');
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(dePlano().length, 2, 'exatamente duas chamadas de planner — a retentativa é ÚNICA');
    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED', 'o spec da retentativa vale como plano do turno');
    const plan = JSON.parse(trace.plan);
    assert.strictEqual(plan.period.days, 2);
    assert.deepStrictEqual(plan.filters.map((f) => f.field), ['criticality']);
    // Plano persistido sozinho não reproduz análise nenhuma (os dados evoluem):
    // `asOf` + modelo do planner viajam DENTRO do JSON — junto do contextHash,
    // é o trio de reprodutibilidade do ADR-0038.
    assert.ok(plan.asOf && !Number.isNaN(Date.parse(plan.asOf)), 'asOf embutido e parseável');
    assert.strictEqual(plan.plannerModel, policy.policyOf('copilot.plan').model_name);
    assert.strictEqual(contextoDoPrompt(deChat()[0]).analysisFallback, undefined,
      'turno PLANNED não carrega o marcador de degradação');
  });

  // ══ TC-IAC2-31 (T-PARIDADE) ═════════════════════════════════════════════
  //
  // A REGRA: o planner só pode aceitar o que o executor sabe executar. Enquanto
  // ele aceitava mais, o excedente era descartado em SILÊNCIO na ponta — o plano
  // saía PLANNED, o CQN ia só com escopo + janela, e o trace e os chips da tela
  // AFIRMAVAM um recorte que nunca virou consulta. O produto respondia com
  // convicção a uma pergunta diferente da que foi feita.
  //
  // Escrito ITERANDO as allowlists, e não sobre uma lista fixa de campos: um
  // campo, operador ou métrica que alguém acrescente ao registry do planner sem
  // suporte no executor faz este caso falhar sozinho, no dia em que for
  // acrescentado. É a diferença entre fechar um defeito e fechar a CLASSE dele.
  await it('TC-IAC2-31: T-PARIDADE — todo campo/agrupamento/métrica que `validateSpec` aceita vira cláusula no CQN', async () => {
    montar();
    let conferidos = 0;

    for (const [nomeVista, doPlanner] of Object.entries(planner.ANALYSIS_VIEWS)) {
      // Vista de CADASTRO: outro regime (três entidades, nenhuma janela, nenhuma
      // dimensão). Ela é conferida pelo que promete, no ramo próprio — e a
      // asserção logo abaixo continua reprovando qualquer vista que exista no
      // planner sem existir no executor.
      if (doPlanner.kind === VISTA_DE_CADASTRO) {
        conferidos += await conferirVistaDeCadastro(nomeVista, doPlanner);
        continue;
      }
      const doExecutor = executor.VIEWS[nomeVista];
      assert.ok(doExecutor, `a vista '${nomeVista}' existe no planner e NÃO no executor — todo plano nela vira retrato padrão`);
      assert.strictEqual(doExecutor.entity, doPlanner.entity,
        `'${nomeVista}': o planner planeja sobre ${doPlanner.entity} e o executor consulta ${doExecutor.entity}`);
      assert.strictEqual(doExecutor.timeColumn, doPlanner.timeField,
        `'${nomeVista}': a coluna de tempo do plano não é a que recorta a janela na consulta`);
      const entidade = doPlanner.entity;

      // ── FILTROS: nome aceito → predicado na cláusula ────────────────────
      for (const campo of planner.camposFiltraveis(doPlanner)) {
        const descritor = planner.campoDaVista(doPlanner, campo);
        const coluna = doExecutor.dimensions[campo];
        assert.ok(coluna, `'${nomeVista}.${campo}': o planner o aceita como filtro e o executor não tem coluna para ele`);
        assert.strictEqual(coluna, descritor.path,
          `'${nomeVista}.${campo}': o caminho declarado no plano (${descritor.path}) não é a coluna que o executor endereça (${coluna})`);

        const valor = valorDeTeste(descritor);
        const { applied, context, ops } = await executarSpec({
          view: nomeVista, filters: [{ field: campo, op: 'eq', value: valor }],
        });
        assert.deepStrictEqual(applied.filters.map((f) => f.field), [campo],
          `anti-vacuidade: o próprio planner descartou '${campo}' — o caso não prova paridade nenhuma`);
        const aplicado = context.analysis.filters.find((f) => f.field === campo);
        assert.ok(aplicado,
          `'${nomeVista}.${campo}': o planner aceitou e o executor DESCARTOU — o plano afirmaria um recorte que não houve`);
        assert.strictEqual(aplicado.path, coluna);
        const consultas = selectsDe(ops, entidade);
        assert.ok(consultas.length > 0, `'${nomeVista}.${campo}': nenhuma consulta a ${entidade}`);
        for (const s of consultas) {
          const p = predsDe(s).map(comoTexto);
          assert.ok(p.includes(`${coluna}=${valor}`),
            `'${nomeVista}.${campo}': consulta sem o predicado do filtro — ${p.join(' & ')}`);
        }
        conferidos += 1;
      }

      // ── AGRUPAMENTOS: nome aceito → GROUP BY (ou série, no bucket) ──────
      for (const campo of planner.camposAgrupaveis(doPlanner)) {
        const descritor = planner.campoDaVista(doPlanner, campo);
        const { applied, context, ops } = await executarSpec({ view: nomeVista, groupBy: [campo] });
        assert.deepStrictEqual(applied.groupBy.map((g) => g.field), [campo],
          `anti-vacuidade: o planner descartou o agrupamento por '${campo}'`);
        const aplicado = context.analysis.groupBy.find((g) => g.field === campo);
        assert.ok(aplicado,
          `'${nomeVista}.${campo}': agrupamento aceito pelo planner e descartado pelo executor — ele voltaria às dimensões default com o plano afirmando outra coisa`);
        assert.ok(!context.notes.some((n) => n.code === 'dimension_not_aggregable' && n.dimension === campo),
          `'${nomeVista}.${campo}': o executor anotou `
          + '`dimension_not_aggregable` para uma dimensão que o planner aceita');

        if (descritor.bucket) {
          // `day` não é coluna: é COUNT por FAIXA de dia sobre a coluna de tempo
          // (não há função de data portável entre SQLite e HANA).
          assert.strictEqual(aplicado.bucket, descritor.bucket);
          assert.strictEqual(aplicado.path, doExecutor.timeColumn);
          assert.ok(context.aggregates.byDay && context.aggregates.byDay.buckets.length > 0,
            `'${nomeVista}.${campo}': o bucket de tempo não produziu série diária`);
        } else {
          assert.strictEqual(aplicado.path, doExecutor.dimensions[campo]);
          const agrupadas = new Set();
          for (const s of selectsDe(ops, entidade)) {
            for (const g of (s.q.SELECT.groupBy || [])) agrupadas.add(g.ref.join('.'));
          }
          assert.ok(agrupadas.has(aplicado.path),
            `'${nomeVista}.${campo}': nenhum GROUP BY por ${aplicado.path} — só ${[...agrupadas].join(', ') || 'nenhum'}`);
          assert.ok(context.aggregates.byDimension.some((d) => d.dimension === campo),
            `'${nomeVista}.${campo}': a faceta do agrupamento não chegou ao contexto`);
        }
        conferidos += 1;
      }

      // ── MÉTRICAS: nome aceito → coluna agregada ─────────────────────────
      for (const metrica of Object.keys(doPlanner.metrics)) {
        const expr = doExecutor.metrics[metrica];
        assert.ok(expr, `'${nomeVista}.${metrica}': métrica que o planner aceita e o executor não sabe calcular`);
        const { applied, context, ops } = await executarSpec({ view: nomeVista, metrics: [metrica] });
        assert.ok(applied.metrics.includes(metrica), `anti-vacuidade: o planner descartou a métrica '${metrica}'`);
        assert.ok(context.analysis.metrics.includes(metrica),
          `'${nomeVista}.${metrica}': o executor descartou a métrica — o plano prometeria um número que não foi medido`);
        assert.ok(!context.notes.some((n) => n.code === 'metric_not_allowed' && n.metric === metrica));
        if (metrica !== 'count') {
          assert.ok(context.aggregates.metrics.some((m) => m.metric === metrica),
            `'${nomeVista}.${metrica}': a métrica não virou número no contexto`);
          const funcao = expr.slice(0, expr.indexOf('('));
          const usadas = selectsDe(ops, entidade)
            .flatMap((s) => (s.q.SELECT.columns || []).filter((c) => c.func).map((c) => c.func));
          assert.ok(usadas.includes(funcao),
            `'${nomeVista}.${metrica}': nenhuma coluna agregada '${funcao}' no CQN — só ${usadas.join(', ') || 'nenhuma'}`);
        }
        conferidos += 1;
      }
    }

    // Anti-vacuidade da bateria inteira: um registry que encolhesse a zero faria
    // todos os laços acima passarem sem conferir nada. O piso inclui as três
    // coleções da vista de CADASTRO (TC-CPR-10).
    assert.ok(conferidos >= 23, `só ${conferidos} pares campo×lado conferidos — a paridade virou vácuo`);
  });

  // ══ TC-IAC2-32 (T-PARIDADE, 2ª metade) ══════════════════════════════════
  await it('TC-IAC2-32: T-PARIDADE — cada operador de FILTER_OPS e cada scopePath viram a cláusula com a semântica certa', async () => {
    montar();
    // Os dois registries de operador são o MESMO conjunto, por contrato: o do
    // planner é derivado do que o executor implementa. Enquanto `ne` faltava de
    // um lado, o normalizador o degradava para `eq` — o COMPLEMENTO EXATO do
    // pedido, entregue com a mesma convicção.
    assert.deepStrictEqual([...planner.FILTER_OPS].sort(), [...executor.OPS].sort(),
      'as allowlists de operador divergiram: o que sobra num lado morre em silêncio no outro');

    const NO_CQN = { eq: '=', ne: '!=', in: 'in' };
    let conferidos = 0;

    for (const [nomeVista, vista] of Object.entries(planner.ANALYSIS_VIEWS)) {
      const entidade = vista.entity;
      // Dimensão de domínio FECHADO: valores previsíveis nos três operadores,
      // sem depender de lookup nem de linha semeada. A vista de CADASTRO não
      // filtra — ela devolve `null` aqui e é conferida pelo TETO, no laço
      // seguinte; toda outra vista sem dimensão continua reprovando.
      const entrada = dimensaoDeDominioFechado(nomeVista, vista);
      if (entrada) {
        const [campo, descritor] = entrada;

        for (const op of planner.FILTER_OPS) {
          const filtro = op === 'in'
            ? { field: campo, op, values: [descritor.domain[0], descritor.domain[1]] }
            : { field: campo, op, value: descritor.domain[0] };
          const { applied, context, ops } = await executarSpec({ view: nomeVista, filters: [filtro] });

          assert.strictEqual(applied.filters.length, 1, `'${nomeVista}': o planner descartou o operador '${op}'`);
          assert.strictEqual(applied.filters[0].op, op,
            `'${nomeVista}': '${op}' foi CONVERTIDO em '${applied.filters[0].op}' — conversão silenciosa responde outra pergunta`);
          assert.strictEqual(context.analysis.filters[0].op, op,
            `'${nomeVista}': o executor trocou o operador '${op}' por '${context.analysis.filters[0].op}'`);

          const consultas = selectsDe(ops, entidade);
          assert.ok(consultas.length > 0);
          for (const s of consultas) {
            const p = predsDe(s).find((x) => x.campo === descritor.path);
            assert.ok(p, `'${nomeVista}.${op}': consulta sem predicado em ${descritor.path}`);
            assert.strictEqual(p.op, NO_CQN[op],
              `'${nomeVista}.${op}': o CQN saiu com '${p.op}' — um predicado invertido é pior que filtro nenhum`);
          }
          conferidos += 1;
        }
      }

      // ── TETO: toda chave de escopo que o plano declara vira AND na consulta ──
      for (const [chave, caminho] of Object.entries(vista.scopePaths)) {
        assert.strictEqual(executor.ESCOPO_POR_VISTA[nomeVista][chave], caminho,
          `'${nomeVista}': o teto '${chave}' aponta para colunas diferentes nos dois lados`);
        const { context, ops } = await executarSpec({ view: nomeVista }, { scope: { [chave]: UUID_DE_TESTE } });
        assert.strictEqual(context.analysis.scope[chave], UUID_DE_TESTE,
          `'${nomeVista}': o teto '${chave}' não ficou registrado como APLICADO`);
        assert.ok(!context.notes.some((n) => n.code === 'scope_dimension_unsupported' && n.dimension === chave));
        // Vista de evento: a entidade única. Vista de CADASTRO: a coleção
        // HOMÔNIMA do eixo — é ela que o teto restringe à própria linha.
        const alvo = entidade || COLECAO_DO_EIXO[chave];
        const consultas = selectsDe(ops, alvo);
        assert.ok(consultas.length > 0, `'${nomeVista}': nenhuma consulta a ${alvo} sob o teto '${chave}'`);
        for (const s of consultas) {
          const p = predsDe(s).map(comoTexto);
          assert.ok(p.includes(`${caminho}=${UUID_DE_TESTE}`),
            `'${nomeVista}': consulta SEM o teto '${chave}' — ${p.join(' & ')}`);
        }
        conferidos += 1;
      }
    }
    // O piso inclui os três eixos do teto da vista de CADASTRO (TC-CPR-10).
    assert.ok(conferidos >= 13, `só ${conferidos} combinações conferidas — a paridade de operador/teto virou vácuo`);
  });

  // ══ TC-IAC2-33 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-33: o `plan` gravado é DERIVÁVEL do CQN — trace, tela e consulta descrevem o mesmo recorte', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({
        view: 'findings', period: { days: 7 }, limit: 50,
        filters: [{ field: 'criticality', op: 'in', values: ['CRITICAL', 'MEDIUM'] }],
        groupBy: ['status'], metrics: ['count'],
      }),
    });
    const r = await turno('críticos e médios, por status');
    const traceGravado = banco.linhas(ENT.TRACES)[0];
    const plan = JSON.parse(traceGravado.plan);

    // (0) TELA ≡ TRACE: as duas leituras são do MESMO objeto. Divergirem era o
    // defeito de origem — a UI acendia chip de um recorte que o banco não teve.
    assert.strictEqual(r.plan, traceGravado.plan,
      'o `ChatResult.plan` que a tela lê não é o mesmo que a auditoria persistiu');

    // (0b) E é o bloco do EXECUTOR, não o spec do planner: `scopePaths` existe só
    // no spec aplicado e NÃO no bloco `analysis`. A ausência dele é a prova
    // estrutural de qual dos dois objetos foi persistido.
    assert.strictEqual(plan.scopePaths, undefined,
      'o spec do PLANNER voltou ao trace — o que se grava é o que o executor rodou');

    const consultas = BANCO.selects(ENT.FINDINGS);
    assert.ok(consultas.length >= 3, `anti-vacuidade: só ${consultas.length} consulta(s) a Findings`);

    // (1) JANELA — as duas pontas gravadas são as que TODA consulta usou.
    for (const s of consultas) {
      const p = predsDe(s).map(comoTexto);
      assert.ok(p.includes(`detectedAt>=${plan.period.from}`), `janela gravada ≠ janela consultada: ${p.join(' & ')}`);
      assert.ok(p.includes(`detectedAt<${plan.period.to}`), `janela gravada ≠ janela consultada: ${p.join(' & ')}`);
    }

    // (2) FILTROS — cada filtro gravado é cláusula em TODA consulta, com o mesmo
    // operador e os mesmos valores.
    assert.strictEqual(plan.filters.length, 1);
    for (const f of plan.filters) {
      for (const s of consultas) {
        const p = predsDe(s).find((x) => x.campo === f.path);
        assert.ok(p, `filtro gravado em '${f.path}' não existe na consulta`);
        assert.strictEqual(p.op, 'in');
        assert.deepStrictEqual(p.valor.map(String), f.values.map(String));
      }
    }

    // (3) AGRUPAMENTOS — o que o plano declara é o que virou GROUP BY, e as
    // facetas do contexto são exatamente essas dimensões.
    const agrupadas = new Set();
    for (const s of consultas) for (const g of (s.q.SELECT.groupBy || [])) agrupadas.add(g.ref.join('.'));
    for (const g of plan.groupBy) {
      assert.ok(agrupadas.has(g.path), `'${g.field}' gravado sem GROUP BY correspondente: ${[...agrupadas].join(', ')}`);
    }
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.deepStrictEqual(ctx.aggregates.byDimension.map((d) => d.dimension),
      plan.groupBy.filter((g) => !g.bucket).map((g) => g.field),
      'as facetas da evidência não são as dimensões que o plano gravado declara');

    // (4) LIMITE — o gravado é o LIMIT que a consulta de exemplos executou, e
    // não o `limit: 50` que o plano pediu.
    const comLimite = consultas.filter((s) => s.q.SELECT.limit);
    assert.strictEqual(comLimite.length, 1);
    assert.strictEqual(plan.limit, Number(comLimite[0].q.SELECT.limit.rows.val));
    assert.notStrictEqual(plan.limit, 50, 'o pedido do plano foi gravado como se tivesse valido');

    // (5) TETO — o escopo gravado é cláusula em toda consulta.
    assert.deepStrictEqual(plan.scope, { system: SYS_A });
    for (const s of consultas) {
      assert.ok(predsDe(s).map(comoTexto).includes(`event.source.system_ID=${SYS_A}`));
    }
    assert.deepStrictEqual(plan.metrics, ['count']);

    // (6) O TESTE SÓ VALE ONDE PEDIDO E EXECUTADO DIVERGEM. Acima os dois
    // coincidem (o agrupamento pedido sobreviveu), e nesse cenário gravar o
    // pedido produz exatamente o mesmo texto — um plano que copiasse o spec
    // passaria. A divergência existe de fato quando o plano NÃO pede
    // agrupamento: o executor agrupa pelas dimensões DEFAULT da vista, e é isso
    // que a auditoria tem de ler.
    const banco2 = montar(semear(), {
      plano: () => JSON.stringify({ view: 'findings', period: { days: 7 } }),
    });
    await turno('e no geral, como está?');
    const plan2 = JSON.parse(banco2.linhas(ENT.TRACES)[0].plan);
    assert.deepStrictEqual(plan2.groupBy.map((g) => g.field), [...executor.VIEWS.findings.defaultDimensions],
      'o plano gravou o groupBy PEDIDO (vazio) enquanto o CQN agrupava pelas dimensões default');
    const ctx2 = contextoDoPrompt(deChat()[0]);
    assert.deepStrictEqual(ctx2.aggregates.byDimension.map((d) => d.dimension),
      plan2.groupBy.filter((g) => !g.bucket).map((g) => g.field));
    const agrupadas2 = new Set();
    for (const s of BANCO.selects(ENT.FINDINGS)) {
      for (const g of (s.q.SELECT.groupBy || [])) agrupadas2.add(g.ref.join('.'));
    }
    for (const g of plan2.groupBy) {
      assert.ok(agrupadas2.has(g.path), `'${g.field}' gravado sem GROUP BY correspondente no CQN`);
    }
  });

  // ══ TC-IAC2-34 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-34: atributo de vocabulário vira NOTA TIPADA, e a nota chega ao modelo (não vira campo fantasma)', async () => {
    // Anti-vacuidade: os nomes usados são chaves REAIS do catálogo. Com nomes
    // inventados o caso mediria `*_unknown` e não a distinção que importa.
    assert.ok(planner.atributosDoCatalogo().has('actorId') && planner.atributosDoCatalogo().has('ip'),
      'o catálogo de vocabulário não declara actorId/ip — o caso perdeu o alvo');

    const banco = montar(semear(), {
      plano: () => JSON.stringify({
        view: 'findings', period: { days: 7 },
        filters: [
          { field: 'actorId', op: 'eq', value: 'alguem@cliente.com' },
          { field: 'day', op: 'eq', value: '2026-09-01' },
          { field: 'criticality', op: 'eq', value: 'CRITICAL' },
        ],
        groupBy: ['ip', 'status'],
      }),
    });
    const r = await turno('quantos achados desse usuário?');
    assert.strictEqual(r.outcome, 'OK');
    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED',
      'descarte de campo é CLAMP — o resto do plano sobrevive e não vira fallback');

    const plan = JSON.parse(trace.plan);
    assert.deepStrictEqual(plan.filters.map((f) => f.field), ['criticality']);
    assert.deepStrictEqual(plan.groupBy.map((g) => g.field), ['status']);

    // A NOTA É TIPADA porque a explicação ao usuário é diferente em cada caso:
    // "esse campo não existe" ≠ "esse campo existe e não é consultável".
    const nota = (code, campo) => plan.notes.find((n) => n.code === code && n.field === campo);
    assert.strictEqual(nota('filter_field_not_filterable', 'actorId')?.reason, 'vocabulary_attribute',
      `atributo do vocabulário sem nota tipada: ${JSON.stringify(plan.notes)}`);
    assert.strictEqual(nota('filter_field_not_filterable', 'day')?.reason, 'time_bucket',
      '`day` é bucket derivado: agrupa, não filtra — e o motivo tem de dizer isso');
    assert.strictEqual(nota('group_field_not_aggregable', 'ip')?.reason, 'vocabulary_attribute');
    assert.ok(!plan.notes.some((n) => n.code === 'filter_field_unknown'),
      'nome REAL do vocabulário reportado como invenção do modelo — a explicação ao usuário fica errada');

    // D3: a nota CHEGA AO CONTEXTO que o modelo lê. É ela que permite a resposta
    // dizer "não consigo filtrar por usuário; segue o total do escopo" em vez de
    // apresentar o total como se o recorte pedido tivesse sido aplicado.
    const ctx = contextoDoPrompt(deChat()[0]);
    for (const code of ['filter_field_not_filterable', 'group_field_not_aggregable']) {
      assert.ok(ctx.notes.some((n) => n.code === code),
        `a nota '${code}' não chegou ao modelo: ${JSON.stringify(ctx.notes)}`);
    }
    // Uma lista só, por contrato: a que o modelo lê e a que o trace persiste não
    // podem divergir.
    assert.deepStrictEqual(ctx.analysis.notes, ctx.notes);

    // E nada do vocabulário chegou ao WHERE.
    const onde = JSON.stringify(BANCO.selects(ENT.FINDINGS).map((s) => s.q.SELECT.where));
    for (const nome of ['actorId', 'ip']) {
      assert.ok(!onde.includes(nome), `'${nome}' virou predicado — não há JSON extraível portável, e HANA não compara NCLOB`);
    }
    // O número que o modelo recebe é o do recorte que SOBROU, e é justamente por
    // isso que a nota precisa acompanhá-lo.
    assert.strictEqual(ctx.aggregates.total.current, 1,
      'o total é o do filtro sobrevivente (criticality), não o do recorte pedido');
  });

  // ══ TC-IAC2-35 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-35: `ne` monta `!=` e NUNCA vira `eq`; forma inexecutável é descartada COM nota', async () => {
    const t = semear();
    t[ENT.EVENTS].push(evento('e5', { quandoMs: AGORA - 4 * 3600e3 }));
    t[ENT.FINDINGS].push(acha('f0000001-0000-4000-8000-000000000005',
      { ev: 'e5', quandoMs: AGORA - 4 * 3600e3, status: 'SUPPRESSED' }));
    const banco = montar(t, {
      plano: () => JSON.stringify({
        view: 'findings', period: { days: 7 },
        filters: [{ field: 'status', op: 'ne', value: 'SUPPRESSED' }],
      }),
    });
    await turno('tudo menos os suprimidos');

    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.deepStrictEqual(plan.filters.map((f) => [f.field, f.op, f.value]), [['status', 'ne', 'SUPPRESSED']]);
    for (const s of BANCO.selects(ENT.FINDINGS)) {
      const p = predsDe(s).find((x) => x.campo === 'status');
      assert.ok(p, 'consulta sem o predicado de status');
      assert.strictEqual(p.op, '!=',
        `'ne' saiu como '${p.op}' no CQN — degradar para '=' devolve o COMPLEMENTO EXATO do que foi perguntado`);
    }
    // Semântica, não só forma: o suprimido sai e os outros ficam.
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.aggregates.total.current, 2, 'o `ne` não recortou o que devia');
    assert.ok(!ctx.examples.items.some((i) => i.id.endsWith('005')), 'o achado SUPPRESSED sobreviveu ao `ne`');

    // (b) operador FORA do registry é DESCARTADO, nunca degradado para `eq`.
    const desconhecido = await planner.validateSpec(
      { view: 'findings', filters: [{ field: 'status', op: 'gt', value: 'NEW' }] }, {});
    assert.deepStrictEqual(desconhecido.applied.filters, [], 'operador desconhecido virou filtro');
    assert.ok(desconhecido.applied.notes.some((n) => n.code === 'filter_op_unknown' && n.op === 'gt'),
      'descarte silencioso: sem nota, o plano afirma um recorte que não houve');

    // (c) `ne <valor que não existe>` casa TODAS as linhas: filtro que não
    // recorta nada não pode aparecer como recorte.
    const inerte = await planner.validateSpec(
      { view: 'findings', filters: [{ field: 'criticality', op: 'ne', value: 'INEXISTENTE' }] }, {});
    assert.deepStrictEqual(inerte.applied.filters, []);
    assert.ok(inerte.applied.notes.some((n) => n.code === 'filter_op_inert' && n.field === 'criticality'));

    // (d) `ne` com vários valores não tem forma executável — ficar com o
    // primeiro excluiria MENOS que o pedido; promover a `in` INVERTERIA o
    // predicado. Descartar alarga de forma visível.
    const varios = await planner.validateSpec(
      { view: 'findings', filters: [{ field: 'status', op: 'ne', values: ['NEW', 'NOTIFIED'] }] }, {});
    assert.deepStrictEqual(varios.applied.filters, []);
    assert.ok(varios.applied.notes.some((n) => n.code === 'filter_op_unsupported' && n.reason === 'multiple_values'));

    // (e) o ÚNICO alargamento permitido (`eq` com lista → `in`) é anotado.
    const alargado = await planner.validateSpec(
      { view: 'findings', filters: [{ field: 'status', op: 'eq', values: ['NEW', 'NOTIFIED'] }] }, {});
    assert.strictEqual(alargado.applied.filters[0].op, 'in');
    assert.ok(alargado.applied.notes.some((n) => n.code === 'filter_op_widened' && n.from === 'eq' && n.to === 'in'),
      'a troca de operador ficou SILENCIOSA');
  });

  // ══ TC-IAC2-36 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-36: valor de filtro não-escalar é recusado INTEIRO — nenhum operador entra por dentro do valor', async () => {
    montar();
    // O modelo escreve `value` livremente: um objeto ali atravessaria o registry
    // de operadores POR DENTRO e chegaria ao CQN como predicado que a porta da
    // frente recusa.
    const casos = [
      ['objeto com operador', { field: 'criticality', op: 'eq', value: { '!=': 'HIGH' } }, 'object'],
      ['objeto com like', { field: 'criticality', op: 'eq', value: { like: '%adm%' } }, 'object'],
      ['array dentro da lista', { field: 'status', op: 'in', values: ['NEW', ['NOTIFIED']] }, 'array'],
      ['NaN', { field: 'criticality', op: 'eq', value: Number('não-é-número') }, 'number'],
    ];
    for (const [nome, filtro, tipo] of casos) {
      const { applied } = await planner.validateSpec({ view: 'findings', filters: [filtro] }, {});
      assert.deepStrictEqual(applied.filters, [], `${nome}: o valor não-escalar virou filtro`);
      assert.ok(applied.notes.some((n) => n.code === 'filter_value_invalid' && n.valueType === tipo),
        `${nome}: descarte sem nota tipada — ${JSON.stringify(applied.notes)}`);
    }
    // Aproveitar os valores VÁLIDOS de uma lista com um item inválido aplicaria
    // um recorte MENOR que o pedido, com o plano continuando a afirmar o cheio:
    // o filtro cai INTEIRO.
    const parcial = await planner.validateSpec(
      { view: 'findings', filters: [{ field: 'status', op: 'in', values: ['NEW', ['NOTIFIED']] }] }, {});
    assert.deepStrictEqual(parcial.applied.filters, []);

    // No fluxo inteiro: nada disso vira WHERE, e o turno não é derrubado.
    const banco = montar(semear(), {
      plano: () => JSON.stringify({ view: 'findings', filters: [{ field: 'criticality', op: 'eq', value: { '!=': 'HIGH' } }] }),
    });
    const r = await turno('só os que não são altos');
    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(banco.linhas(ENT.TRACES)[0].plannerOutcome, 'DEFAULT',
      'plano válido sem recorte sobrevivente é DEFAULT — descarte não é degradação do plano inteiro');
    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.deepStrictEqual(plan.filters, []);
    assert.ok(plan.notes.some((n) => n.code === 'filter_value_invalid' && n.field === 'criticality'));
    const onde = JSON.stringify(BANCO.selects(ENT.FINDINGS).map((s) => s.q.SELECT.where));
    assert.ok(!onde.includes('criticality'), 'o valor não-escalar chegou ao WHERE');
    assert.ok(!onde.includes('object Object'), 'o objeto foi coagido a string e virou predicado');
  });

  // ══ TC-IAC2-37 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-37: nome do ESCOPO vai pseudonimizado ao planner, e volta resolvido pelo dicionário do turno', async () => {
    const t = semear();
    t[ENT.SYSTEMS].push({ ID: SYS_PESSOAL, name: NOME_PESSOAL });
    t[ENT.SOURCES].push({ ID: SRC_PESSOAL, destinationName: 'ias-pessoal', system_ID: SYS_PESSOAL });
    t[ENT.EVENTS].push(evento('e6', { src: SRC_PESSOAL, quandoMs: AGORA - 5 * 3600e3 }));
    t[ENT.FINDINGS].push(acha('f0000001-0000-4000-8000-000000000006', { ev: 'e6', quandoMs: AGORA - 5 * 3600e3 }));

    const banco = montar(t, {
      // O modelo ECOA o nome do escopo como valor de filtro — é o que ele faz em
      // produção, porque foi o nome que ele leu.
      plano: (cfg) => {
        const escopo = escopoDoPromptDePlano(cfg);
        return JSON.stringify({
          view: 'findings', filters: [{ field: 'system', op: 'eq', value: escopo.system.name }],
        });
      },
    });
    await chat({ message: 'como está?', scope: { system: SYS_PESSOAL }, clientTurnId: turnoId() });

    const pseudo = redactor.pseudonimo('email', EMAIL, TENANT);
    const noPlanner = textoDoPrompt(dePlano()[0]);
    assert.ok(!noPlanner.includes(EMAIL), 'o e-mail dentro do NOME DO SISTEMA vazou no prompt do planner');
    assert.ok(noPlanner.includes(pseudo), 'o nome do escopo tinha de chegar PSEUDONIMIZADO, não omitido');
    assert.ok(noPlanner.includes(SYS_PESSOAL),
      'o ID do escopo é chave NOSSA e continua cru — pseudonimizá-lo faria o teto comparar coisas diferentes');

    // CORRELAÇÃO: o MESMO pseudônimo nas duas chamadas do turno. Mandar o cru
    // numa e o pseudônimo na outra não é meia proteção, é nenhuma — o provedor
    // recebe a ligação de graça.
    const noChat = textoDoPrompt(deChat()[0]);
    assert.ok(!noChat.includes(EMAIL), 'o e-mail do nome do sistema vazou no prompt de resposta');
    assert.ok(noChat.includes(pseudo));

    // O ciclo fecha: o nome INTEIRO entrou no dicionário do turno, então o valor
    // ecoado volta des-pseudonimizável e o lookup vai ao banco com o valor CRU.
    // Sem esse par, o pseudônimo embutido no meio do rótulo não casaria chave
    // nenhuma e um filtro legítimo viraria `filter_ref_not_found`.
    const lookups = banco.selects(ENT.SYSTEMS).map((s) => predsDe(s).map(comoTexto));
    assert.ok(lookups.some((p) => p.includes(`name=${NOME_PESSOAL}`)),
      `o lookup nome→ID não usou o nome cru: ${JSON.stringify(lookups)}`);
    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.deepStrictEqual(plan.filters.map((f) => [f.field, f.value]), [['system', SYS_PESSOAL]],
      'o nome ecoado não voltou a ser o ID do sistema — o recorte pedido morreria como nota');
  });

  // ══ TC-IAC2-38 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-38: as janelas de comparação são SIMÉTRICAS — mesma duração decorrida nas duas pontas', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({ view: 'findings', period: { days: 7 }, comparisonPeriod: 'previous' }),
    });
    await turno('compare com a semana anterior');

    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    const atual = plan.period;
    const anterior = plan.comparison;
    assert.ok(anterior, 'a comparação pedida não virou janela executada');
    assert.strictEqual(atual.days, anterior.days);

    const ms = (i) => Date.parse(i);
    // (1) MESMA duração decorrida. Comparar uma janela EM CURSO com uma janela
    // FECHADA fazia todo delta nascer torto para baixo — "caiu 12%" quando só
    // faltava o resto do dia acontecer, dito com a convicção de um número medido.
    assert.strictEqual(ms(atual.to) - ms(atual.from), ms(anterior.to) - ms(anterior.from),
      `durações diferentes: atual=${ms(atual.to) - ms(atual.from)}ms, anterior=${ms(anterior.to) - ms(anterior.from)}ms`);
    // (2) DESLOCAMENTO PURO: as DUAS pontas andam exatamente `days` dias.
    // Deslocar só o início era o defeito.
    const deslocamento = 7 * 24 * 3600e3;
    assert.strictEqual(ms(atual.from) - ms(anterior.from), deslocamento, 'o INÍCIO não deslocou uma janela inteira');
    assert.strictEqual(ms(atual.to) - ms(anterior.to), deslocamento, 'o FIM não deslocou junto com o início');
    // (3) o dia em curso é declarado nas DUAS ou em nenhuma.
    assert.strictEqual(atual.partialDay === null, anterior.partialDay === null,
      'uma janela declara dia parcial e a outra não — elas não cobrem a mesma fração de dia');

    // (4) e o CQN executou EXATAMENTE essas duas janelas, nem uma a mais.
    const janelas = new Set();
    for (const s of BANCO.selects(ENT.FINDINGS)) {
      const p = predsDe(s);
      const de = p.find((x) => x.campo === 'detectedAt' && x.op === '>=');
      const ate = p.find((x) => x.campo === 'detectedAt' && x.op === '<');
      assert.ok(de && ate, 'consulta sem janela: sem as duas pontas, a leitura varre a tabela inteira');
      janelas.add(`${de.valor}|${ate.valor}`);
    }
    assert.deepStrictEqual([...janelas].sort(),
      [`${atual.from}|${atual.to}`, `${anterior.from}|${anterior.to}`].sort(),
      'as janelas do CQN não são as duas que o plano gravado declara');

    // (5) o delta é do PERÍMETRO, e `previous` existe no contexto.
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.ok(ctx.series.previous && ctx.aggregates.total.delta, 'a comparação não chegou ao modelo');
  });

  // ══ TC-IAC2-39 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-39: derrota na JANELA RESIDUAL da tx2 reverte o que já estava escrito', async () => {
    const banco = montar();
    const r0 = await turno('primeira');
    const conversa = r0.conversationId;
    const antes = {
      msgs: banco.linhas(ENT.MESSAGES).length,
      traces: banco.linhas(ENT.TRACES).length,
      turns: banco.linhas(ENT.CONVERSATIONS)[0].turns,
    };

    // A corrida acontece na janela EXATA que o desenho declara: outro turno
    // conclui ENTRE o re-check de `turns` e o UPDATE otimista. Quem perde aqui
    // já inseriu o trace e as DUAS mensagens NESTA transação — sinalizar a
    // derrota por valor de retorno commitaria tudo isso e o cliente receberia
    // "nada deste turno foi gravado" com o turno gravado.
    const rodarOriginal = banco.handle.run;
    let sabotado = false;
    banco.handle = {
      run: async (q) => {
        const res = await rodarOriginal(q);
        const S = q.SELECT;
        const ehReCheck = S && S.one && S.from.ref.join('.') === ENT.CONVERSATIONS
          && (S.columns || []).some((c) => c.ref && c.ref[0] === 'turns');
        if (!sabotado && ehReCheck) {
          sabotado = true;
          const linha = banco.tabelas[ENT.CONVERSATIONS].find((c) => String(c.ID) === String(conversa));
          linha.turns = Number(linha.turns) + 1;   // o concorrente commitou AGORA
        }
        return res;
      },
    };

    const marca = banco.ops.length;
    const e = await falha(turno('segunda', { conversation: conversa }));
    banco.handle = { run: rodarOriginal };

    assert.ok(sabotado, 'anti-vacuidade: o re-check de `turns` não aconteceu — a janela não foi exercitada');
    assert.ok(e, 'o turno perdedor não foi recusado');
    assert.strictEqual(e.code, 'ai_conversation_busy');
    assert.strictEqual(e.status, 409);

    // A tx CHEGOU a escrever — é isto que distingue este caso do re-check
    // (TC-IAC2-7, onde nada é sequer tentado).
    const escritas = banco.ops.slice(marca).filter((o) => o.tipo === 'INSERT').map((o) => o.entidade);
    assert.ok(escritas.includes(ENT.TRACES) && escritas.includes(ENT.MESSAGES),
      `a tx2 nem chegou a inserir — o caso virou uma cópia do TC-IAC2-7: ${escritas.join(', ') || 'nada'}`);

    // …e NADA sobrou: a exceção é o único mecanismo que desfaz o já escrito, e é
    // ela que torna verdadeira a promessa publicada pela própria recusa.
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, antes.msgs, 'mensagem meio-gravada sobreviveu à derrota');
    assert.strictEqual(banco.linhas(ENT.TRACES).length, antes.traces, 'trace meio-gravado sobreviveu à derrota');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS)[0].turns, antes.turns,
      'o token otimista avançou por um turno que não foi gravado');
  });

  // ══ TC-IAC2-40 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-40: turno que MORRE depois do planner não deixa conversa órfã — nem na 3ª tentativa', async () => {
    const banco = montar(semear(), {
      chat: () => { throw new Error('transporte caiu no meio da geração'); },
    });
    const mesmoTurno = turnoId();
    for (let i = 1; i <= 3; i += 1) {
      const e = await falha(chat({ message: 'pergunta que não será respondida', scope: ESCOPO_A, clientTurnId: mesmoTurno }));
      assert.ok(e, `a ${i}ª tentativa devolveu sucesso com o transporte caído`);
      assert.strictEqual(e.code, 'ai_call_failed', `falha de transporte tem de subir intacta — veio '${e.code}'`);
    }

    // GUARDA: a conversa nasce em MEMÓRIA (id pré-gerado) e só vira linha na tx2,
    // junto do turno que a justifica. Um INSERT antecipado depositaria uma
    // conversa `turns = 0` sem mensagem nenhuma a CADA turno que morresse depois
    // dele — e, com o teto de tokens esgotado, lixo novo na lista do usuário a
    // cada clique, indefinidamente. O retry nem replayaria: nada foi persistido.
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 0,
      `${banco.linhas(ENT.CONVERSATIONS).length} conversa(s) órfã(s) ficaram para trás`);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 0);
    // Cada tentativa deixa a LINHA DE FALHA do turno (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH
    // §3.6, regras 1 e 2): sem conversa — a nova nunca chegou a existir — e fora
    // do cache, com `cacheKey` igual ao próprio ID. Nada mais sobra.
    const falhas = banco.linhas(ENT.TRACES);
    assert.strictEqual(falhas.length, 3, `esperadas 3 linhas de falha, uma por tentativa — vieram ${falhas.length}`);
    for (const t of falhas) {
      assert.strictEqual(t.outcome, 'FAILED');
      assert.ok(!t.conversation_ID, 'a linha de falha apontou para uma conversa que não existe');
      assert.strictEqual(t.cacheKey, t.ID, 'a linha de falha ocupou a chave de cache');
    }

    // Anti-vacuidade: as 3 tentativas CHEGARAM à geração (o planner rodou, a
    // resposta foi tentada) — o caso não morreu numa validação anterior.
    assert.strictEqual(dePlano().length, 3, `o planner devia ter rodado 3 vezes — rodou ${dePlano().length}`);
    assert.strictEqual(deChat().length, 3, `a geração devia ter sido tentada 3 vezes — foram ${deChat().length}`);

    // E quando o transporte volta, o MESMO id grava UMA conversa só: o id não
    // ficou "queimado" por nenhum resíduo das tentativas anteriores.
    armarHttp({});
    const ok = await chat({ message: 'pergunta que não será respondida', scope: ESCOPO_A, clientTurnId: mesmoTurno });
    assert.strictEqual(ok.replayed, false, 'não havia turno persistido para replayar');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 1);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 2);
  });

  // ══ TC-CPR-6 ════════════════════════════════════════════════════════════
  await it('TC-CPR-6: "quais sistemas estão configurados?" roda a vista `inventory` — nomes do cadastro, âncoras conferidas e trace PLANNED', async () => {
    const t = semear();
    // Fonte PUSH: sem destination por contrato (ADR-0017 — o broker entrega, o
    // produto não conecta). É o caso em que o rótulo da lista cai no tipo do
    // conector, e não pode virar item sem nome.
    t[ENT.SOURCES].push({
      ID: SRC_PUSH, destinationName: null, connectorType: 'AUDITLOG', system_ID: SYS_A, enabled: true,
    });
    const banco = montar(t, {
      plano: () => JSON.stringify({ view: 'inventory' }),
      chat: () => JSON.stringify({
        answer: 'O sistema IAS Producao está configurado.',
        // A última âncora é de um sistema REAL do tenant que está FORA deste
        // recorte: o filtro do handler confere contra a evidência do turno, não
        // contra o banco.
        anchorIds: [`system:${SYS_A}`, 'agg:inventory:systems', `system:${SYS_B}`],
        followUps: [],
      }),
    });
    const r = await turno('quais sistemas estão configurados?');

    assert.strictEqual(r.outcome, 'OK');
    assert.strictEqual(r.plannerOutcome, 'PLANNED',
      'a vista de cadastro é PLANO, não degradação — FALLBACK aqui responderia "fora do escopo" à pergunta mais básica do produto');
    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED');
    assert.strictEqual(r.plan, trace.plan, 'tela e auditoria leem o MESMO plano');
    const plan = JSON.parse(r.plan);
    assert.strictEqual(plan.view, 'inventory');
    assert.deepStrictEqual(plan.entities, [ENT.SYSTEMS, ENT.SOURCES, ENT.MATRICES],
      'o plano gravado tem de nomear as três coleções que a vista lê');
    // A vista não tem janela: uma chave `period` no plano acenderia na tela um
    // chip de período que nenhuma consulta deste turno usou.
    assert.strictEqual(Object.prototype.hasOwnProperty.call(plan, 'period'), false,
      'o plano do inventário declarou um período que não existe');

    // A EVIDÊNCIA: nome do cadastro na lista, número só de `aggregates`.
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.deepStrictEqual(ctx.inventory.systems.items.map((i) => i.name), ['IAS Producao'],
      'a lista de sistemas tem de trazer o NOME do cadastro — id sozinho não responde à pergunta');
    assert.ok(ctx.aggregates.inventory.systems.total >= 1, 'o universo da coleção não chegou ao modelo');
    assert.strictEqual(ctx.aggregates.inventory.systems.shown, ctx.inventory.systems.items.length,
      '`shown` tem de descrever a lista que viajou junto');
    const push = ctx.inventory.sources.items.find((i) => i.id === SRC_PUSH);
    assert.ok(push, `a fonte push sumiu da lista: ${JSON.stringify(ctx.inventory.sources.items)}`);
    assert.strictEqual(push.label, 'AUDITLOG', 'fonte sem destination tem de aparecer pelo tipo do conector');
    // Sem `examples` nesta vista: aqui a lista É a resposta, e um nome que
    // sugerisse amostra convidaria o modelo a contar as linhas que recebeu.
    assert.strictEqual(Object.prototype.hasOwnProperty.call(ctx, 'examples'), false,
      '`examples` na vista de cadastro faria o modelo contar a amostra');

    // As ÂNCORAS: o id do sistema listado é citável; o de fora do recorte é
    // descartado, e o chip nunca aponta para o vácuo.
    assert.ok(ctx.CITABLE_IDS.includes(`system:${SYS_A}`),
      `o sistema listado tem de ser citável: ${JSON.stringify(ctx.CITABLE_IDS)}`);
    assert.ok(!ctx.CITABLE_IDS.includes(`system:${SYS_B}`),
      'anti-vacuidade: o sistema fora do recorte não pode estar entre os citáveis');
    assert.deepStrictEqual(JSON.parse(r.anchors), [`system:${SYS_A}`, 'agg:inventory:systems'],
      'só as âncoras conferidas contra CITABLE_IDS podem chegar ao resultado');
  });

  // ══ TC-CPR-7 ════════════════════════════════════════════════════════════
  await it('TC-CPR-7: o TETO da conversa vale no cadastro — o sistema de fora fica AUSENTE e a cláusula está no CQN', async () => {
    const banco = montar(semear(), { plano: () => JSON.stringify({ view: 'inventory' }) });
    // Anti-vacuidade: o intruso EXISTE no cadastro do tenant, então a ausência
    // abaixo é recorte — e não catálogo vazio.
    assert.ok(banco.linhas(ENT.SYSTEMS).some((l) => l.ID === SYS_B),
      'o sistema de fora precisa existir para a prova por ausência valer');
    assert.ok(banco.linhas(ENT.SOURCES).some((l) => l.system_ID === SYS_B));

    await turno('o que está configurado aqui?');
    const ctx = contextoDoPrompt(deChat()[0]);
    assert.deepStrictEqual(ctx.inventory.systems.items.map((i) => i.id), [SYS_A],
      'a conversa escopada listou sistema de outro recorte');
    assert.ok(!ctx.CITABLE_IDS.includes(`system:${SYS_B}`));
    assert.deepStrictEqual(ctx.inventory.sources.items.map((i) => i.systemId), [SYS_A],
      'a lista de conectores tem de atravessar o vínculo `Sources.system_ID` — nenhuma fonte de outro sistema');
    // O vínculo que NÃO existe é declarado, nunca inventado: sistema e matriz não
    // se falam no modelo, e é a nota que impede o modelo de ler a lista completa
    // de matrizes como "as matrizes deste sistema".
    assert.ok(ctx.notes.some((n) => n.code === 'inventory_matrices_not_linked_to_system'),
      `a nota do vínculo inexistente não chegou ao modelo: ${JSON.stringify(ctx.notes)}`);

    // E a CLÁUSULA: o número certo não pode sair de um recorte errado, então o
    // teto é predicado na coleção homônima e vínculo real na coleção vizinha.
    const { context, ops } = await executarSpec({ view: 'inventory' }, { scope: { system: SYS_A } });
    assert.strictEqual(context.analysis.scope.system, SYS_A, 'o teto tem de ficar registrado como APLICADO');
    const deSistemas = selectsDe(ops, ENT.SYSTEMS);
    assert.ok(deSistemas.length > 0, 'anti-vacuidade: nenhuma consulta a Systems');
    for (const s of deSistemas) {
      const p = predsDe(s).map(comoTexto);
      assert.ok(p.includes(`ID=${SYS_A}`), `consulta a Systems sem o teto: ${p.join(' & ')}`);
    }
    const deFontes = selectsDe(ops, ENT.SOURCES);
    assert.ok(deFontes.length > 0, 'anti-vacuidade: nenhuma consulta a Sources');
    for (const s of deFontes) {
      const p = predsDe(s).map(comoTexto);
      assert.ok(p.includes(`system_ID=${SYS_A}`), `consulta a Sources sem o vínculo do sistema: ${p.join(' & ')}`);
    }
  });

  // ══ TC-CPR-8 ════════════════════════════════════════════════════════════
  await it('TC-CPR-8: recorte pedido junto do inventário é DESCARTADO com nota POR CAMPO, e a lacuna chega ao modelo', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({
        view: 'inventory',
        period: { lastDays: 7 },
        filters: [{ field: 'status', op: 'eq', value: 'NEW' }],
      }),
    });
    await turno('quais sistemas foram cadastrados nos últimos 7 dias?');

    const trace = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(trace.plannerOutcome, 'PLANNED',
      'descarte de recorte é CLAMP — a vista pedida sobrevive e o turno não degrada');
    const plan = JSON.parse(trace.plan);
    assert.strictEqual(plan.view, 'inventory');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(plan, 'period'), false,
      'a janela pedida voltou ao trace como se tivesse valido');
    assert.deepStrictEqual(plan.filters, []);

    // A porta canônica, sem HTTP no meio: o que `validateSpec` deixa passar.
    const { applied, outcome } = await planner.validateSpec({
      view: 'inventory',
      period: { lastDays: 7 },
      filters: [{ field: 'status', op: 'eq', value: 'NEW' }],
    }, {});
    assert.strictEqual(outcome, 'PLANNED');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(applied, 'period'), false,
      '`period` zerado ainda é chave, e o chip de período da tela nasce da PRESENÇA dela');
    assert.deepStrictEqual(applied.filters, []);
    assert.deepStrictEqual(applied.metrics, ['count']);
    assert.deepStrictEqual(
      applied.notes.filter((n) => n.code === 'inventory_cut_unsupported').map((n) => n.field),
      ['period', 'filters'],
      `uma nota POR CAMPO pedido, e só pelos campos pedidos: ${JSON.stringify(applied.notes)}`);

    // O shape MÍNIMO escrito por extenso não abre lacuna nenhuma: anotar
    // `filters: []` faria a resposta declarar um recorte que ninguém pediu.
    const minimo = await planner.validateSpec(
      { view: 'inventory', filters: [], groupBy: [], metrics: ['count'] }, {});
    assert.deepStrictEqual(minimo.applied.notes, [],
      `o shape mínimo virou lacuna declarada: ${JSON.stringify(minimo.applied.notes)}`);

    // A NOTA CHEGA AO MODELO — é ela que permite "não consigo recortar o
    // cadastro por período; segue o que existe configurado" antes do número
    // (regra das notas do `chat-scoped.v1`).
    const ctx = contextoDoPrompt(deChat()[0]);
    for (const campo of ['period', 'filters']) {
      assert.ok(ctx.notes.some((n) => n.code === 'inventory_cut_unsupported' && n.field === campo),
        `a lacuna de '${campo}' não chegou ao modelo: ${JSON.stringify(ctx.notes)}`);
    }
    assert.deepStrictEqual(ctx.analysis.notes, ctx.notes, 'uma lista só, por contrato');

    // E nada do recorte descartado virou cláusula: as ÚNICAS colunas no WHERE
    // das três coleções são as do teto da conversa.
    const camposNoWhere = new Set();
    for (const entidade of [ENT.SYSTEMS, ENT.SOURCES, ENT.MATRICES]) {
      for (const s of BANCO.selects(entidade)) for (const p of predsDe(s)) camposNoWhere.add(p.campo);
    }
    assert.deepStrictEqual([...camposNoWhere].sort(), ['ID', 'system_ID'],
      `recorte descartado chegou ao WHERE: ${[...camposNoWhere].join(', ')}`);
  });

  // ══ TC-CPR-9 ════════════════════════════════════════════════════════════
  await it('TC-CPR-9: a pergunta de postura comum continua na vista `findings`, com janela e exemplos', async () => {
    const banco = montar(semear(), {
      plano: () => JSON.stringify({ view: 'findings', period: { days: 7 }, metrics: ['count'] }),
    });
    const r = await turno('como está este sistema?');
    assert.strictEqual(r.outcome, 'OK');

    const plan = JSON.parse(banco.linhas(ENT.TRACES)[0].plan);
    assert.strictEqual(plan.view, 'findings');
    assert.strictEqual(plan.period.days, 7);
    assert.ok(plan.period.from && plan.period.to, 'a janela executada continua com as duas pontas');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(plan, 'inventory'), false);

    const ctx = contextoDoPrompt(deChat()[0]);
    assert.strictEqual(ctx.analysis.view, 'findings');
    assert.ok(ctx.analysis.period, 'a vista de evento continua declarando o período analisado');
    assert.strictEqual(ctx.aggregates.total.current, 2, 'o retrato de achados conta o mesmo recorte de sempre');
    assert.ok(Array.isArray(ctx.examples.items) && ctx.examples.items.length > 0);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(ctx, 'inventory'), false,
      'a vista de evento ganhou o bloco de cadastro — dois regimes num contexto só');

    // Pela porta canônica: o regime de EVENTO segue com entidade e coluna de
    // tempo no singular, e a vista nova não vazou para o plano padrão.
    const { applied, outcome } = await planner.validateSpec({ view: 'findings', period: { days: 7 } }, {});
    assert.strictEqual(outcome, 'PLANNED');
    assert.strictEqual(applied.view, 'findings');
    assert.strictEqual(applied.entity, executor.VIEWS.findings.entity);
    assert.strictEqual(applied.timeField, executor.VIEWS.findings.timeColumn);
    assert.strictEqual(applied.period.days, 7);
    assert.strictEqual(planner.DEFAULT_SPEC.view, 'findings', 'o retrato padrão continua sendo o de achados');
  });

  // ══ TC-CPR-10 (T-PARIDADE, ramo da vista de CADASTRO) ═══════════════════
  //
  // D2: a vista `inventory` não tem entidade única, coluna de tempo nem
  // dimensão — os laços de TC-IAC2-31/32 não teriam o que iterar nela. Afrouxar
  // a asserção para "pular vista sem dimensão" apagaria a guarda anti-vácuo de
  // TODA vista futura; o ramo próprio confere o que ELA promete e a guarda fica
  // de pé. Este caso exercita o ramo direto e prova as duas coisas.
  await it('TC-CPR-10: T-PARIDADE — a vista de CADASTRO é conferida pelo ramo próprio, e a guarda anti-vácuo continua reprovando vista sem dimensão', async () => {
    montar();
    const nomeVista = VISTA_DE_CADASTRO;
    const vista = planner.ANALYSIS_VIEWS[nomeVista];
    assert.strictEqual(vista.kind, VISTA_DE_CADASTRO,
      'é o `kind` que declara o regime — sem ele a vista entraria nos laços de evento e reprovaria por vácuo');

    // (1) O RAMO: as três entidades anunciadas viram três consultas.
    assert.strictEqual(await conferirVistaDeCadastro(nomeVista, vista), 3,
      'o ramo tem de conferir uma coleção por entidade anunciada no registry');

    // (2) O TETO, eixo por eixo: predicado `ID=<uuid>` na coleção HOMÔNIMA e o
    // eixo registrado como APLICADO no plano que a auditoria lê.
    let conferidos = 0;
    for (const [chave, caminho] of Object.entries(vista.scopePaths)) {
      assert.strictEqual(executor.ESCOPO_POR_VISTA[nomeVista][chave], caminho,
        `'${nomeVista}': o teto '${chave}' aponta para colunas diferentes nos dois lados`);
      const { context, ops } = await executarSpec({ view: nomeVista }, { scope: { [chave]: UUID_DE_TESTE } });
      assert.strictEqual(context.analysis.scope[chave], UUID_DE_TESTE,
        `'${nomeVista}': o teto '${chave}' não ficou registrado como APLICADO`);
      const consultas = selectsDe(ops, COLECAO_DO_EIXO[chave]);
      assert.ok(consultas.length > 0, `'${nomeVista}': nenhuma consulta a ${COLECAO_DO_EIXO[chave]}`);
      for (const s of consultas) {
        const p = predsDe(s).map(comoTexto);
        assert.ok(p.includes(`${caminho}=${UUID_DE_TESTE}`),
          `'${nomeVista}': consulta SEM o teto '${chave}' — ${p.join(' & ')}`);
      }
      conferidos += 1;
    }
    assert.strictEqual(conferidos, 3, 'os três eixos do teto têm de ser exercitados');

    // (3) Todo recorte proibido sai com nota, um código por campo PEDIDO — e o
    // teto de linhas por coleção é o mesmo nos dois lados.
    const proibidos = {
      period: { days: 7 }, comparisonPeriod: 'previous', comparison: 'previous', compareTo: 'previous',
      filters: [{ field: 'status', op: 'eq', value: 'NEW' }], groupBy: ['status'],
      orderBy: ['name'], metrics: ['avgAttempts'],
    };
    const { applied, outcome } = await planner.validateSpec({ view: nomeVista, ...proibidos }, {});
    assert.strictEqual(outcome, 'PLANNED', 'recorte descartado é CLAMP, nunca degradação da vista');
    const anotados = applied.notes.filter((n) => n.code === 'inventory_cut_unsupported').map((n) => n.field);
    for (const campo of Object.keys(proibidos)) {
      assert.ok(anotados.includes(campo),
        `'${campo}' foi aceito e ignorado em silêncio — nota ausente: ${JSON.stringify(applied.notes)}`);
    }
    assert.deepStrictEqual(applied.filters, []);
    assert.deepStrictEqual(applied.groupBy, []);
    assert.deepStrictEqual(applied.metrics, ['count']);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(applied, 'period'), false);
    assert.strictEqual(applied.limit, executor.INVENTORY_MAX_ROWS,
      'o teto de linhas por coleção do plano não é o que o executor lê');

    // (4) A GUARDA ANTI-VÁCUO segue de pé: vista sem dimensão e SEM regime
    // declarado continua reprovando com a asserção original — é ela que faz uma
    // vista futura sem domínio fechado quebrar este arquivo sozinha.
    assert.strictEqual(dimensaoDeDominioFechado(nomeVista, vista), null,
      'a vista de cadastro não filtra: ela não pode oferecer dimensão ao laço de operadores');
    assert.throws(
      () => dimensaoDeDominioFechado('vista_sem_dimensao', { dimensions: {}, scopePaths: {} }),
      /não tem dimensão de domínio fechado/,
      'vista sem dimensão e sem regime declarado passou pela guarda anti-vácuo');
  });

  // ══ TC-CPR-15 ═══════════════════════════════════════════════════════════
  //
  // O UNIVERSO e a PÁGINA, medidos um contra o outro num recorte que estoura o
  // teto. Enquanto o único número conferido era `total >= 1`, `lerColecao` podia
  // largar o COUNT e devolver `total: linhas.length` com a bateria verde: num
  // tenant com 120 conectores sob um sistema, o contexto sairia
  // `{shown:50,total:50}` e o modelo responderia "há 50 conectores" havendo 120.
  // O mesmo silêncio cobria o teto: sem `.limit`/`.slice`, as 120 linhas viajam
  // inteiras dentro do `CONTEXT:` (custo e todo `destinationName` do cadastro no
  // provedor) enquanto o `plan` do trace e da tela afirmam `limit: 50` — a classe
  // "o trace afirma a consulta que nunca rodou".
  await it('TC-CPR-15: o inventário declara o UNIVERSO e respeita o TETO — 120 fontes viram `{shown:50,total:120}`, com o COUNT sob as MESMAS cláusulas da página', async () => {
    const banco = montar(comMuitasFontes());
    assert.ok(FONTES_DO_SISTEMA > executor.INVENTORY_MAX_ROWS,
      'o cenário precisa ESTOURAR o teto por coleção, senão universo e página coincidem e nada é medido');
    assert.strictEqual(banco.linhas(ENT.SOURCES).filter((l) => l.system_ID === SYS_A).length, FONTES_DO_SISTEMA,
      'a semente não montou o universo esperado sob o sistema do recorte');
    assert.ok(banco.linhas(ENT.SOURCES).length > FONTES_DO_SISTEMA,
      'anti-vacuidade: precisa existir fonte FORA do recorte, senão o universo do recorte é o da tabela');

    const { applied, context, ops } = await executarSpec({ view: 'inventory' }, { scope: { system: SYS_A } });

    // (1) OS TRÊS NÚMEROS JUNTOS. Sozinhos, cada um passa com o defeito: `shown`
    // descreve a lista que viajou, `total` tem de descrever o cadastro.
    const agg = context.aggregates.inventory.sources;
    assert.strictEqual(agg.total, FONTES_DO_SISTEMA,
      `o universo declarado ao modelo foi ${agg.total} — com o COUNT largado, "há 50 conectores" sai com convicção havendo ${FONTES_DO_SISTEMA}`);
    assert.strictEqual(agg.shown, applied.limit,
      'a página lida não é a que o plano prometeu');
    assert.ok(agg.total > agg.shown,
      'universo igual à página: a lista truncada deixou de declarar que é truncada');
    assert.strictEqual(context.inventory.sources.items.length, applied.limit,
      `${context.inventory.sources.items.length} linhas viajaram no CONTEXT: enquanto o plano afirma limit=${applied.limit}`);
    assert.strictEqual(context.analysis.limit, applied.limit,
      'o `limit` que o trace persiste tem de ser o que a consulta usou');

    // (2) O CQN das TRÊS coleções: uma contagem por página, sob as MESMAS
    // cláusulas, e o teto só na página. Contar com teto contaria a PÁGINA; contar
    // sob cláusulas diferentes declararia o universo de OUTRO recorte.
    for (const entidade of [ENT.SYSTEMS, ENT.SOURCES, ENT.MATRICES]) {
      const consultas = selectsDe(ops, entidade);
      const contagens = consultas.filter(ehContagem);
      const paginas = consultas.filter(ehPagina);
      assert.ok(contagens.length > 0,
        `${entidade}: nenhuma consulta de \`count(1)\` — o universo saiu de algum lugar que não é o banco`);
      assert.strictEqual(paginas.length, contagens.length,
        `${entidade}: ${paginas.length} página(s) para ${contagens.length} contagem(ns) — o par não fecha`);
      for (let i = 0; i < paginas.length; i += 1) {
        assert.deepStrictEqual(predsDe(contagens[i]).map(comoTexto), predsDe(paginas[i]).map(comoTexto),
          `${entidade}: o COUNT rodou sob cláusulas diferentes da página — o universo é de outro recorte`);
        assert.strictEqual(paginas[i].q.SELECT.limit.rows.val, applied.limit,
          `${entidade}: a página não carrega o teto do plano`);
        assert.strictEqual(contagens[i].q.SELECT.limit, undefined,
          `${entidade}: o COUNT com teto contaria a página, e o universo viraria o tamanho dela`);
      }
    }
  });

  // ══ TC-CPR-16 ═══════════════════════════════════════════════════════════
  //
  // A CASCATA com dado real, ramo fonte→(sistema, matrizes). A união de
  // alternativas existe porque o motor pula a matriz só quando os DOIS lados são
  // conhecidos e diferem (db/schema.cds): matriz de tipo nulo vale para toda
  // fonte. Perder a alternativa NULA não quebra nada visível — o usuário lê uma
  // lista plausível e errada, com as matrizes que o motor de fato aplicaria
  // faltando.
  await it('TC-CPR-16: escopo na FONTE — sistema pelo vínculo real, matrizes pelo tipo DELA mais as de tipo nulo, com as duas alternativas no CQN', async () => {
    const banco = montar(comCadastroDeCascata());
    // Anti-vacuidade: a matriz incompatível EXISTE no cadastro, então a ausência
    // dela abaixo é filtro — e não catálogo pequeno.
    assert.ok(banco.linhas(ENT.MATRICES).some((l) => l.ID === MTX_CPI && l.connectorType === 'CPI'),
      'a matriz de tipo incompatível precisa existir para a prova por ausência valer');
    assert.ok(banco.linhas(ENT.MATRICES).some((l) => l.ID === MTX_NULA && l.connectorType === null),
      'a matriz de tipo NULO é o que a alternativa nula existe para trazer');

    const { context, ops } = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_A } });

    assert.deepStrictEqual(context.inventory.sources.items.map((i) => i.id), [SRC_A],
      'a coleção HOMÔNIMA do eixo é a própria linha do escopo');
    assert.deepStrictEqual(context.inventory.systems.items.map((i) => i.id), [SYS_A],
      'o sistema tem de vir do `Sources.system_ID` da fonte, nunca deduzido do que a conversa escolheu');
    assert.deepStrictEqual(context.inventory.matrices.items.map((i) => i.id).sort(), [MTX, MTX_NULA].sort(),
      `as matrizes do recorte são as do tipo da fonte MAIS as de tipo nulo: ${JSON.stringify(context.inventory.matrices.items)}`);
    assert.ok(!context.inventory.matrices.items.some((i) => i.id === MTX_CPI),
      'matriz de tipo incompatível entrou na lista — o modelo citaria uma matriz que nunca avalia esta fonte');

    // O CQN: as DUAS alternativas, uma consulta cada. Provar só pelo resultado
    // deixaria passar um filtro em JS sobre a tabela inteira.
    const alternativas = alternativasEm(ops, ENT.MATRICES);
    assert.deepStrictEqual(alternativas, ['connectorType=IAS', 'connectorType=null'].sort(),
      `a união por tipo perdeu uma alternativa no CQN: ${JSON.stringify(alternativas)}`);
    const deSistemas = leiturasDe(ops, ENT.SYSTEMS);
    assert.ok(deSistemas.length > 0, 'anti-vacuidade: nenhuma leitura da coleção de Systems');
    for (const s of deSistemas) {
      assert.ok(predsDe(s).map(comoTexto).includes(`ID=${SYS_A}`),
        `consulta a Systems sem o vínculo da fonte: ${alternativaDe(s)}`);
    }
    assert.ok(context.CITABLE_IDS.includes(`matrix:${MTX_NULA}`),
      'a matriz de tipo nulo precisa ser citável — senão a resposta a lista e o chip não a alcança');
  });

  // ══ TC-CPR-17 ═══════════════════════════════════════════════════════════
  //
  // Fonte SEM sistema é estado legítimo e permanente do cadastro, e a lista vazia
  // sozinha é ambígua: sem a nota, o modelo lê "nenhum sistema" como "não há
  // sistemas cadastrados neste tenant".
  await it('TC-CPR-17: fonte SEM sistema — a coleção de sistemas sai vazia COM nota, e a mesma semente com uma fonte anexada a preenche', async () => {
    const banco = montar(comCadastroDeCascata());
    assert.ok(banco.linhas(ENT.SYSTEMS).length >= 2,
      'anti-vacuidade: o tenant TEM sistemas cadastrados — a lista vazia abaixo é do vínculo, não do catálogo');

    const orfa = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_ORFA } });
    assert.deepStrictEqual(orfa.context.inventory.systems.items, [],
      'fonte desanexada não pode alcançar sistema nenhum');
    assert.deepStrictEqual(orfa.context.aggregates.inventory.systems, { shown: 0, total: 0 },
      'o universo de sistemas deste recorte é zero — e é isso que o modelo tem de ler');
    assert.ok(orfa.context.notes.some((n) => n.code === 'inventory_source_without_system' && n.dimension === 'source'),
      `a nota que explica o vazio não chegou ao modelo: ${JSON.stringify(orfa.context.notes)}`);
    assert.ok(!orfa.context.CITABLE_IDS.some((id) => id.startsWith('system:')),
      'nenhum sistema no contexto pode virar âncora citável');
    assert.strictEqual(leiturasDe(orfa.ops, ENT.SYSTEMS).length, 0,
      '`in []` não é consulta: sem sistema alcançado, a coleção sai vazia SEM ir ao banco');

    // O controle, na MESMA semente: com a fonte anexada, a coleção enche e a
    // cláusula aparece. É o que separa "o vínculo não existe" de "o executor
    // parou de ler sistemas".
    const anexada = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_A } });
    assert.deepStrictEqual(anexada.context.inventory.systems.items.map((i) => i.id), [SYS_A],
      'a fonte anexada tem de trazer o sistema dela — senão o vazio acima não prova nada');
    assert.ok(!anexada.context.notes.some((n) => n.code === 'inventory_source_without_system'),
      'a nota do vínculo ausente saiu num recorte que TEM o vínculo');
    const lidas = leiturasDe(anexada.ops, ENT.SYSTEMS);
    assert.ok(lidas.length > 0, 'a coleção de sistemas do recorte anexado tem de ser lida do banco');
    for (const s of lidas) {
      assert.ok(predsDe(s).map(comoTexto).includes(`ID=${SYS_A}`),
        `leitura de Systems sem o vínculo da fonte: ${alternativaDe(s)}`);
    }
  });

  // ══ TC-CPR-18 ═══════════════════════════════════════════════════════════
  //
  // O ramo mais longo da cascata: matriz→fontes por tipo→sistemas alcançados por
  // essas fontes. `sistemasDasFontes` lê os IDs distintos em consulta própria (e
  // não dos itens já cortados no teto), e o resultado vira `ID in (...)`.
  await it('TC-CPR-18: escopo na MATRIZ — fontes pelo tipo (com as de tipo nulo) e sistemas por `ID in (...)`, com um sistema do tenant deliberadamente de FORA', async () => {
    const banco = montar(comCadastroDeCascata());
    // Anti-vacuidade: SYS_C existe e tem fonte — só que de tipo incompatível.
    // Sem ele, "a lista trouxe todos os sistemas" seria indistinguível de "a
    // travessia por tipo funcionou".
    assert.ok(banco.linhas(ENT.SYSTEMS).some((l) => l.ID === SYS_C),
      'o sistema de fora precisa existir para a prova por ausência valer');
    assert.ok(banco.linhas(ENT.SOURCES).some((l) => l.system_ID === SYS_C && l.connectorType === 'CPI'),
      'o sistema de fora precisa ser alcançável só por fonte de tipo incompatível');

    const { context, ops } = await executarSpec({ view: 'inventory' }, { scope: { matrix: MTX } });

    assert.deepStrictEqual(context.inventory.matrices.items.map((i) => i.id), [MTX],
      'a coleção HOMÔNIMA do eixo é a própria linha do escopo');
    assert.deepStrictEqual(context.inventory.sources.items.map((i) => i.id).sort(),
      [SRC_A, SRC_B, SRC_TIPO_NULO, SRC_ORFA].sort(),
      `as fontes do recorte são as do tipo da matriz MAIS as de tipo nulo: ${JSON.stringify(context.inventory.sources.items.map((i) => i.id))}`);
    assert.ok(!context.inventory.sources.items.some((i) => i.id === SRC_CPI),
      'fonte de tipo incompatível entrou na lista');
    // A fonte DESANEXADA está na lista de conectores e não traz sistema nenhum:
    // é o que separa "sistemas derivados dos itens materializados" de "sistemas
    // lidos em consulta própria, pulando o vínculo nulo".
    assert.deepStrictEqual(context.inventory.systems.items.map((i) => i.id).sort(), [SYS_A, SYS_B].sort(),
      'os sistemas são os alcançados pelas fontes compatíveis — o de fora não pode aparecer');
    assert.ok(!context.CITABLE_IDS.includes(`system:${SYS_C}`),
      'o sistema fora da travessia virou âncora citável');

    // O CQN das duas travessias: união por tipo nas fontes, `in` derivado nos
    // sistemas. Conferir só as listas deixaria passar um recorte feito em JS.
    const alternativas = alternativasEm(ops, ENT.SOURCES);
    assert.deepStrictEqual(alternativas, ['connectorType=IAS', 'connectorType=null'].sort(),
      `a união por tipo perdeu uma alternativa no CQN das fontes: ${JSON.stringify(alternativas)}`);
    const deSistemas = leiturasDe(ops, ENT.SYSTEMS);
    assert.ok(deSistemas.length > 0, 'anti-vacuidade: nenhuma leitura da coleção de Systems');
    for (const s of deSistemas) {
      const pIn = predsDe(s).find((p) => p.campo === 'ID' && p.op === 'in');
      assert.ok(pIn, `a leitura de Systems não carrega o \`ID in (...)\` da travessia: ${alternativaDe(s)}`);
      assert.deepStrictEqual(pIn.valor.slice().sort(), [SYS_A, SYS_B].sort(),
        `o conjunto derivado das fontes não é o esperado: ${JSON.stringify(pIn.valor)}`);
    }
  });

  // ══ TC-CPR-19 ═══════════════════════════════════════════════════════════
  //
  // Os DOIS eixos no escopo com tipos conhecidos e diferentes. Cada coleção
  // continua certa — cada eixo é o teto da sua —, mas o RECORTE não existe no
  // dado: aquela matriz nunca avalia aquela fonte. Sem a nota, o par incompatível
  // fica indistinguível do compatível, e o modelo responde com convicção sobre
  // uma combinação que jamais produz achado.
  await it('TC-CPR-19: escopo de DOIS eixos incompatíveis — as três coleções trazem o recorte E a nota `inventory_scope_axes_incompatible` declara a incompatibilidade', async () => {
    montar(comCadastroDeCascata());
    const { context } = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_A, matrix: MTX_CPI } });

    // (1) Cada eixo é o teto da SUA coleção — nenhuma sai vazia por ANDar o tipo
    // do outro eixo por cima do próprio `ID`.
    assert.deepStrictEqual(context.inventory.matrices.items.map((i) => i.id), [MTX_CPI],
      'a matriz que dá nome ao recorte sumiu da própria coleção — o modelo diria "não há matriz configurada" sobre ela');
    assert.deepStrictEqual(context.inventory.sources.items.map((i) => i.id), [SRC_A],
      'a fonte que dá nome ao recorte sumiu da própria coleção');
    assert.deepStrictEqual(context.inventory.systems.items.map((i) => i.id), [SYS_A],
      'a cascata `sistemasDasFontes` tem de rodar sobre a fonte REAL do recorte, não sobre um conjunto vazio');
    assert.deepStrictEqual(context.aggregates.inventory, {
      systems: { shown: 1, total: 1 }, sources: { shown: 1, total: 1 }, matrices: { shown: 1, total: 1 },
    }, `os agregados do recorte incompatível saíram zerados: ${JSON.stringify(context.aggregates.inventory)}`);
    for (const id of [`matrix:${MTX_CPI}`, `source:${SRC_A}`, `system:${SYS_A}`]) {
      assert.ok(context.CITABLE_IDS.includes(id),
        `${id} está no contexto e não é citável: ${JSON.stringify(context.CITABLE_IDS)}`);
    }

    // (2) A NOTA, com o shape que o modelo lê — os dois tipos, para a resposta
    // poder dizer POR QUE o par não opera.
    const nota = context.notes.find((n) => n.code === 'inventory_scope_axes_incompatible');
    assert.ok(nota, `a incompatibilidade não foi declarada: ${JSON.stringify(context.notes)}`);
    assert.deepStrictEqual(nota, {
      code: 'inventory_scope_axes_incompatible',
      dimensions: ['source', 'matrix'],
      sourceConnectorType: 'IAS',
      matrixConnectorType: 'CPI',
    });
    assert.strictEqual(context.notes, context.analysis.notes,
      'uma REFERÊNCIA só: o que o modelo lê e o que o trace persiste não podem divergir');
    assert.deepStrictEqual(context.analysis.scope, { matrix: MTX_CPI, source: SRC_A },
      'os dois eixos continuam registrados como APLICADOS');

    // (3) A condição de emissão, pelos dois lados que a desligam. Sem estes
    // controles, um `notas.push` incondicional passaria: toda conversa escopada
    // nos dois eixos sairia "incompatível", e a nota deixaria de significar algo.
    const compativel = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_A, matrix: MTX } });
    assert.ok(!compativel.context.notes.some((n) => n.code === 'inventory_scope_axes_incompatible'),
      'par de MESMO tipo foi declarado incompatível');
    const comTipoNulo = await executarSpec({ view: 'inventory' }, { scope: { source: SRC_TIPO_NULO, matrix: MTX_CPI } });
    assert.ok(!comTipoNulo.context.notes.some((n) => n.code === 'inventory_scope_axes_incompatible'),
      'tipo NULO de um dos lados não é incompatibilidade — o motor aplica a matriz, e a nota mentiria');
  });

  // ══ TC-IAC2-41 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-41: dois turnos da MESMA pergunta de cadastro — evidência IDÊNTICA e chave de cache DIFERENTE', async () => {
    const banco = montar(semear(), { plano: () => JSON.stringify({ view: 'inventory' }) });
    const PERGUNTA = 'quais sistemas estão configurados?';
    const r1 = await turno(PERGUNTA);
    // O 2º turno pode ser ACEITO ou RECUSADO pelo banco, e é exatamente isso que
    // muda de dialeto para dialeto — por isso a asserção central deste caso é
    // sobre a TUPLA QUE O PRODUTO ENVIA, nunca sobre o veredito de quem a recebe.
    // Foi a asserção "o banco aceitou" (verde no SQLite) que deixou o defeito
    // atravessar uma entrega inteira.
    const recusa = await falha(turno(PERGUNTA, { conversation: r1.conversationId }));

    // As linhas TENTADAS, lidas das operações capturadas: o dublê registra o
    // INSERT antes de julgá-lo, então este caso enxerga o payload mesmo quando a
    // chave o rejeita — que é o que o torna independente de dialeto.
    const tentativas = banco.inserts(ENT.TRACES).map((o) => o.q.INSERT.entries[0]);
    assert.strictEqual(tentativas.length, 2, `anti-vacuidade: ${tentativas.length} INSERT(s) de trace`);
    const [a, b] = tentativas;

    // (1) A PREMISSA do defeito, medida e não suposta. A vista de CADASTRO não
    // tem `period`: a evidência é determinística e permanente, então os dois
    // turnos chegam à UNIQUE com a mesma impressão digital, o mesmo prompt, o
    // mesmo locale e o mesmo `finding` nulo. Sem esta metade o caso mediria uma
    // colisão hipotética.
    assert.strictEqual(a.contextHash, b.contextHash,
      'a vista de cadastro deixou de ser determinística — sem hash repetido não há colisão a discriminar');
    assert.ok(ehNulo(a.finding_ID) && ehNulo(b.finding_ID), 'turno de chat não tem achado dono (ADR-0038)');
    const tuplaSemDiscriminador = (t) => [t.finding_ID || null, t.promptId, t.promptVersion, t.contextHash, t.locale];
    assert.deepStrictEqual(tuplaSemDiscriminador(a), tuplaSemDiscriminador(b),
      'anti-vacuidade: sem a tupla repetida não havia defeito nenhum a corrigir');

    // (2) O DISCRIMINADOR. A chave EFETIVA de hoje separa os dois turnos porque
    // `cacheKey` é a identidade da PRÓPRIA linha — único por construção, e não
    // por sorte de conteúdo. `contextHash` continua gravado igual nas duas: é a
    // impressão digital da evidência, e há caso que trava a sua estabilidade.
    const chaveDeCache = (t) => [t.finding_ID || null, t.promptId, t.promptVersion, t.contextHash, t.cacheKey, t.locale];
    assert.notDeepStrictEqual(chaveDeCache(a), chaveDeCache(b),
      'os dois turnos chegam à UNIQUE com a MESMA tupla: no HANA o 2º derruba a transação do turno e '
      + 'devolve 409 sobre plano e resposta JÁ PAGOS');
    assert.ok(a.cacheKey && b.cacheKey, 'cacheKey nulo devolve os dois turnos à mesma tupla');
    assert.strictEqual(a.cacheKey, a.ID, 'o discriminador do chat é o ID do próprio trace');
    assert.strictEqual(b.cacheKey, b.ID);

    // (3) COROLÁRIO no dialeto que este motor emula (HANA, nulo participando da
    // chave): o 2º turno é aceito. É a diferença entre responder à pergunta mais
    // comum do produto e recusá-la da segunda vez em diante.
    assert.strictEqual(recusa, null,
      `o 2º turno foi recusado: ${recusa && (recusa.code || recusa.message)}`);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 2);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS)[0].turns, 2, 'a conversa tem de ter avançado');
  });

  // ══ TC-IAC2-42 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-42: a dedup do explainFinding vale com o modelo na chave, e a linha anterior a ela vira UM miss', async () => {
    const banco = montar(semear(), { chat: () => 'Explicação.\nANCHORS: []' });
    const geracoes = () => chamadas.filter((c) => c.operacao === 'finding.explain').length;
    const identidade = policy.identidadeDoModelo(policy.policyOf('finding.explain'));

    // (a) 1º clique paga e grava — `cacheKey` é o hash da evidência COM a identidade
    // do modelo (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.6, regra 5): dois cliques
    // simultâneos no mesmo achado seguem disputando a mesma chave, e o banco
    // segue arbitrando; troca de modelo muda a chave.
    const r1 = await explain({ finding: ACHADO_A1 });
    assert.strictEqual(r1.cached, false);
    assert.strictEqual(geracoes(), 1, 'anti-vacuidade: o 1º clique tem de pagar uma geração');
    const t1 = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(t1.cacheKey, SERVICO.testables.chaveDeCache(t1.contextHash, identidade),
      'a chave da explicação é a evidência com o modelo');
    assert.notStrictEqual(t1.cacheKey, t1.contextHash, 'sem o modelo na chave, o cache serviria texto de outro modelo');

    // (b) 2º clique é HIT: nem geração nem linha nova.
    const r2 = await explain({ finding: ACHADO_A1 });
    assert.strictEqual(r2.cached, true, 'o achado já explicado voltou a pagar');
    assert.strictEqual(geracoes(), 1);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 1);

    // (c) A LINHA ANTERIOR À CHAVE COM MODELO — `cacheKey` igual ao `contextHash`
    // (como a superfície gravava) e, depois, nulo (como o HDI deixa as linhas de
    // antes da coluna): cada uma vira UM miss pago e uma linha nova, por desenho
    // (R3 do PLAN), e o clique seguinte volta a ser hit.
    for (const legado of [t1.contextHash, null]) {
      for (const l of banco.linhas(ENT.TRACES)) l.cacheKey = legado;
      const antes = geracoes();
      const nLinhas = banco.linhas(ENT.TRACES).length;
      const miss = await explain({ finding: ACHADO_A1 });
      assert.strictEqual(miss.cached, false, `linha com cacheKey ${legado === null ? 'nulo' : 'igual ao contextHash'} serviu o cache`);
      assert.strictEqual(geracoes(), antes + 1, 'o miss tem de pagar UMA geração');
      assert.strictEqual(banco.linhas(ENT.TRACES).length, nLinhas + 1, 'o miss grava a linha nova ao lado da antiga');
      const hit = await explain({ finding: ACHADO_A1 });
      assert.strictEqual(hit.cached, true, 'depois do miss, a chave nova serve o cache');
      assert.strictEqual(geracoes(), antes + 1);
    }
  });

  // ══ TC-IAC2-43 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-43: colisão de UNIQUE que o handler não PROVA não vira ai_conversation_busy — e a que ele prova continua 409', async () => {
    const naTabelaDeTraces = (ent) => (ent === ENT.TRACES ? 'cache' : null);

    // (a) CONVERSA NOVA. A `cache` de `AiTraces` não é chave de corrida: chamar
    // isso de "a conversa avançou, tente de novo" manda o usuário repetir para
    // sempre um turno que nunca grava, pagando plano + resposta a cada volta.
    const bancoA = montar();
    sabotarInsert = naTabelaDeTraces;
    const a = await comLogDeErro(() => falha(turno('quantos achados críticos?')));
    sabotarInsert = null;
    const eA = a.resultado;
    assert.ok(eA, 'o turno tinha de falhar');
    assert.notStrictEqual(eA.code, 'ai_conversation_busy',
      'colisão não provada classificada como corrida — é o defeito que custa dinheiro por clique');
    assert.notStrictEqual(eA.status, 409);
    assert.strictEqual(Number(eA.errcode), 2067,
      'o erro do driver tem de subir INTACTO: 500 aparece no monitoramento, 409 não');
    const [msgA, diagA] = a.registro[a.registro.length - 1] || [];
    assert.ok(String(msgA).includes('NÃO MODELADA'), `o log não denunciou a colisão desconhecida: ${msgA}`);
    assert.ok(diagA && String(diagA.driverMessage).includes(`${ENT.TRACES}.cache`),
      `o diagnóstico não nomeia o índice que colidiu: ${JSON.stringify(diagA)} — foi essa pista que faltou no defeito de campo`);
    assert.strictEqual(diagA.conversaNova, true);
    assert.strictEqual(bancoA.linhas(ENT.CONVERSATIONS).length, 0, 'nada meio-gravado');
    assert.strictEqual(bancoA.linhas(ENT.MESSAGES).length, 0);

    // (b) 2º TURNO de conversa existente — o cenário REAL do defeito de campo,
    // e o único em que a invariante de conversa nova não cobriria o erro.
    const bancoB = montar();
    const r1 = await turno('primeira');
    sabotarInsert = naTabelaDeTraces;
    const b = await comLogDeErro(() => falha(turno('segunda', { conversation: r1.conversationId })));
    sabotarInsert = null;
    const eB = b.resultado;
    assert.ok(eB);
    assert.notStrictEqual(eB.code, 'ai_conversation_busy',
      'sem posição tomada não há corrida a afirmar: ninguém ocupou o lugar deste turno');
    assert.strictEqual(Number(eB.errcode), 2067);
    assert.ok(String((b.registro[b.registro.length - 1] || [])[0]).includes('NÃO MODELADA'));
    assert.strictEqual(bancoB.linhas(ENT.CONVERSATIONS)[0].turns, 1, 'o turno recusado não pode ter avançado a conversa');
    assert.strictEqual(bancoB.linhas(ENT.MESSAGES).length, 2);

    // (c) ANTI-CORREÇÃO EXCESSIVA: a colisão MODELADA de `ordem` continua sendo
    // 409. Exigir prova positiva não pode ter transformado toda disputa real de
    // turno num erro inesperado — a UI perderia o convite ao reenvio, que ali é
    // a instrução certa.
    const bancoC = montar();
    const r0 = await turno('primeira');
    bancoC.linhas(ENT.MESSAGES).push({
      ID: 'm-de-outra-aba', conversation_ID: r0.conversationId, seq: 3, role: 'user',
      content: 'turno de outra aba', createdAt: iso(AGORA),
    });
    const eC = await falha(turno('segunda', { conversation: r0.conversationId }));
    assert.ok(eC, 'a posição estava tomada — o turno tinha de ser recusado');
    assert.strictEqual(eC.code, 'ai_conversation_busy', 'a posição TOMADA é a prova positiva que o 409 exige');
    assert.strictEqual(eC.status, 409);
  });

  // ══ TC-IAC2-44 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-44: "conversa ocupada" numa conversa criada NESTE request é defeito nosso — a invariante lança, não convida ao reenvio', async () => {
    const banco = montar();
    // A conversa nova nasce com um id que JÁ TEM mensagem gravada — a única
    // forma de "outro turno tomou o lugar" numa conversa que ninguém viu ainda,
    // e o que a invariante existe para denunciar. Fixar o uuid é o que torna o
    // cenário alcançável pelo handler REAL; a asserção do índice `ordem` abaixo
    // confirma que foi o id da CONVERSA que ficou fixo — se não fosse, a colisão
    // seria outra e este caso reprovaria em vez de medir vácuo.
    const ID_FIXO = 'cccccccc-0000-4000-8000-cccccccccccc';
    banco.linhas(ENT.MESSAGES).push({
      ID: 'm-fantasma', conversation_ID: ID_FIXO, seq: 1, role: 'user',
      content: 'gravada antes deste request', createdAt: iso(AGORA),
    });
    const uuidReal = cds.utils.uuid;
    cds.utils.uuid = () => ID_FIXO;
    let capturado;
    try {
      capturado = await comLogDeErro(() => falha(turno('primeira pergunta desta conversa')));
    } finally {
      cds.utils.uuid = uuidReal;
    }

    const e = capturado.resultado;
    assert.ok(e, 'o turno tinha de falhar');
    assert.ok(String(e.message).includes(`${ENT.MESSAGES}.ordem`),
      `a colisão medida foi outra — o cenário não foi montado: ${e.message}`);
    assert.notStrictEqual(e.code, 'ai_conversation_busy',
      '409 aqui manda o usuário repetir para sempre um turno que nunca vai gravar: a conversa nasceu neste '
      + 'request, com id gerado aqui e nunca publicado — não havia o que disputar');
    assert.strictEqual(Number(e.errcode), 2067);
    const [msg, diag] = capturado.registro[capturado.registro.length - 1] || [];
    assert.ok(String(msg).includes('INVARIANTE VIOLADA'), `o log não denunciou a invariante: ${msg}`);
    assert.strictEqual(diag.conversaNova, true);
    assert.ok(String(diag.driverMessage).includes('ordem'), 'o diagnóstico tem de carregar o índice do driver');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 0, 'nada meio-gravado');
    assert.deepStrictEqual(banco.linhas(ENT.MESSAGES).map((m) => m.ID), ['m-fantasma'],
      'só a mensagem que já estava lá pode ter sobrado');
  });

  // ══ TC-IAC2-45 ══════════════════════════════════════════════════════════
  await it('TC-IAC2-45: a chave `cache` emulada é a DECLARADA no schema — o dublê não pode divergir do banco', async () => {
    // O motor deste arquivo é a ÚNICA emulação da UNIQUE que a suíte tem. Quando
    // ele diverge do schema, os casos deixam de medir o produto e passam a medir
    // um banco que não existe — foi assim que a colisão do 2º turno atravessou
    // uma entrega inteira com tudo verde. A sincronia é conferida, não confiada.
    const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.cds'), 'utf8');
    const m = schema.match(/annotate\s+AiTraces\s+with\s+@assert\.unique\.cache\s*:\s*\[([^\]]*)\]/);
    assert.ok(m, 'a UNIQUE `cache` de AiTraces sumiu do schema');
    const declarada = m[1].split(',').map((c) => c.trim()).filter(Boolean)
      // No CDS a chave nomeia a ASSOCIAÇÃO; no banco (e neste dublê) a coluna é a FK.
      .map((c) => (c === 'finding' ? 'finding_ID' : c));
    assert.deepStrictEqual(UNICOS[ENT.TRACES][0].cols, declarada,
      `o dublê emula [${UNICOS[ENT.TRACES][0].cols.join(', ')}] e o banco declara [${declarada.join(', ')}]`);

    // E a forma da chave é a que o upgrade do assinante exige: `cacheKey` foi
    // ACRESCENTADO a uma chave que já vigora em cada container HDI, nunca posto
    // NO LUGAR de `contextHash`. Índice novo que não seja REFINAMENTO do atual
    // pode encontrar duplicata pré-existente e quebrar o deploy no upgrade
    // (ADR-0030, pré-condição operacional da Decisão 4).
    assert.ok(declarada.includes('contextHash'),
      'trocar `contextHash` por `cacheKey` dá uma chave incomparável com a que já existe: os traces de chat '
      + 'antigos, todos com `cacheKey` nulo e `finding` nulo, colidem entre si NA CRIAÇÃO DO ÍNDICE');
    assert.ok(declarada.includes('cacheKey'),
      'sem o discriminador na chave, dois turnos com a mesma evidência voltam a disputá-la');
  });


  // ══ MANUTENÇÃO DA CONVERSA (renomear, excluir) ══════════════════════════

  const rename = (data, opts = {}) => SERVICO.h.on.renameConversation(pedido({ data, ...opts }));
  const excluir = (data, opts = {}) => SERVICO.h.on.deleteConversation(pedido({ data, ...opts }));

  /** Uma conversa com DOIS turnos e os traces deles, mais uma VIZINHA intacta. */
  async function comDuasConversas() {
    const banco = montar();
    const a = await turno('primeira pergunta');
    await turno('segunda pergunta', { conversation: a.conversationId });
    const b = await turno('conversa vizinha', {}, { user: OUTRO });
    return { banco, alvo: a.conversationId, vizinha: b.conversationId };
  }

  await it('TC-MAN-1: rename escreve SÓ o título — lastAt, turns e escopo intactos', async () => {
    const banco = montar();
    const r = await turno('pergunta original', ESCOPO_A);
    const antes = { ...banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId) };

    await rename({ conversation: r.conversationId, title: '  Título   NOVO  ' });

    const depois = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId);
    assert.strictEqual(depois.title, 'Título NOVO', '`tituloDe` normaliza espaços');
    // O INVARIANTE (PLAN §3.2): `lastAt` é a chave temporal do expurgo, e a
    // conversa envelhece PELO USO. Renomear não é uso — um handler que gravasse
    // `lastAt` adiaria por 90 dias o expurgo de uma conversa parada, com a
    // suíte verde e a lista reordenando sem que ninguém ligasse uma coisa à outra.
    assert.strictEqual(depois.lastAt, antes.lastAt, 'o rename tocou `lastAt` — a retenção foi esticada em silêncio');
    assert.strictEqual(depois.turns, antes.turns, 'o rename tocou `turns` — é o token de concorrência do `chat`');
    assert.strictEqual(depois.system_ID, antes.system_ID, 'o rename tocou o escopo, que é IMUTÁVEL (ADR-0038 r.1)');
    assert.strictEqual(depois.createdBy, antes.createdBy, 'o rename tocou o dono');
    // E o UPDATE que saiu contém UMA coluna só — a asserção acima passaria
    // mesmo com `set({ title, lastAt: <o mesmo valor> })`.
    const up = banco.updates(ENT.CONVERSATIONS).at(-1);
    assert.deepStrictEqual(Object.keys(up.q.UPDATE.data), ['title'],
      `o UPDATE do rename escreveu ${JSON.stringify(Object.keys(up.q.UPDATE.data))}`);
  });

  await it('TC-MAN-2: rename recusa título vazio e TRUNCA o longo — nenhum erro novo', async () => {
    const banco = montar();
    const r = await turno('pergunta');
    const original = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId).title;

    for (const vazio of ['', '   ', null, undefined]) {
      const e = await falha(rename({ conversation: r.conversationId, title: vazio }));
      assert.strictEqual(e.code, 'field_required', `título ${JSON.stringify(vazio)} devia ser recusado`);
      assert.strictEqual(e.status, 400);
    }
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId).title, original,
      'a recusa gravou alguma coisa');

    // Acima de 120 NÃO é recusa: `tituloDe` trunca, como já faz com o título que
    // nasce da primeira pergunta. Recusar o que a coluna aceita truncado seria
    // inventar uma regra que o produto não tem.
    await rename({ conversation: r.conversationId, title: 'x'.repeat(400) });
    const t = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId).title;
    assert.strictEqual(t.length, 120, `o título longo virou ${t.length} caracteres`);
  });

  await it('TC-MAN-3: excluir apaga a ÁRVORE inteira — e não encosta na conversa vizinha', async () => {
    const { banco, alvo, vizinha } = await comDuasConversas();
    const msgsVizinha = banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === vizinha).length;
    const traVizinha = banco.linhas(ENT.TRACES).filter((t) => t.conversation_ID === vizinha).length;
    assert.ok(msgsVizinha > 0 && traVizinha > 0, 'pré-condição: a vizinha tem filhas para poderem ser levadas junto');

    await excluir({ conversation: alvo });

    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).filter((c) => c.ID === alvo).length, 0);
    assert.strictEqual(banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === alvo).length, 0,
      'sobrou mensagem órfã — ela continua ocupando o clientTurnId da UNIQUE global');
    assert.strictEqual(banco.linhas(ENT.TRACES).filter((t) => t.conversation_ID === alvo).length, 0,
      'sobrou trace órfão');
    // ANTI-VACUIDADE: um DELETE sem predicado apagaria a tabela inteira e as
    // três asserções acima passariam do mesmo jeito.
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).filter((c) => c.ID === vizinha).length, 1,
      'a conversa vizinha foi levada junto');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === vizinha).length, msgsVizinha,
      'as mensagens da vizinha foram levadas junto');
    assert.strictEqual(banco.linhas(ENT.TRACES).filter((t) => t.conversation_ID === vizinha).length, traVizinha,
      'os traces da vizinha foram levados junto');
  });

  await it('TC-MAN-4: a exclusão é ATÔMICA — falha no meio reverte as três tabelas', async () => {
    const { banco, alvo } = await comDuasConversas();
    const antes = {
      conversas: banco.linhas(ENT.CONVERSATIONS).length,
      mensagens: banco.linhas(ENT.MESSAGES).length,
      traces: banco.linhas(ENT.TRACES).length,
    };

    // Sabotagem no SEGUNDO passo: as mensagens já saíram quando o trace estoura.
    // Sem reversão real, o estado ficaria com a conversa viva e as mensagens
    // apagadas — a pior das combinações, porque nada mais liga uma à outra.
    const original = banco.handle.run;
    banco.handle.run = async (q) => {
      if (q.DELETE && q.DELETE.from.ref.join('.') === ENT.TRACES) throw new Error('falha injetada no 2º passo');
      return original(q);
    };
    const e = await falha(excluir({ conversation: alvo }));
    banco.handle.run = original;

    assert.ok(e, 'a falha do meio da árvore foi engolida');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, antes.conversas, 'conversas não voltaram ao estado inicial');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, antes.mensagens, 'mensagens não voltaram ao estado inicial');
    assert.strictEqual(banco.linhas(ENT.TRACES).length, antes.traces, 'traces não voltaram ao estado inicial');
  });

  await it('TC-MAN-5: autorização das duas actions — dono e auditor passam, terceiro é barrado e o banco fica intacto', async () => {
    const { banco, alvo } = await comDuasConversas();
    const AUD = { user: AUDITOR, roles: ['AI.Read', 'TenantAdmin'] };

    // (a) TERCEIRO: 403 nas duas, e NADA muda no banco.
    const antesTitulo = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === alvo).title;
    const eR = await falha(rename({ conversation: alvo, title: 'invadido' }, { user: OUTRO }));
    assert.strictEqual(eR.code, 'ai_conversation_forbidden');
    assert.strictEqual(eR.status, 403);
    const eD = await falha(excluir({ conversation: alvo }, { user: OUTRO }));
    assert.strictEqual(eD.code, 'ai_conversation_forbidden');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === alvo).title, antesTitulo,
      'o terceiro barrado mesmo assim escreveu');

    // (b) CONVERSA INEXISTENTE responde "não existe", nunca "é de outro" — a
    //     mensagem de proibição sobre um id que não existe vaza a informação de
    //     que ele existe.
    const eN = await falha(rename({ conversation: '00000000-0000-4000-8000-000000000000', title: 'x' }));
    assert.strictEqual(eN.code, 'ai_conversation_not_found');

    // (c) DONO renomeia; (d) AUDITOR renomeia e exclui conversa alheia — é a
    //     extensão deliberada do PLAN P2, e por não decorrer do princípio
    //     existente (auditor LÊ, não escreve) ela tem caso próprio.
    await rename({ conversation: alvo, title: 'pelo dono' });
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === alvo).title, 'pelo dono');
    await rename({ conversation: alvo, title: 'pelo auditor' }, AUD);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === alvo).title, 'pelo auditor');
    await excluir({ conversation: alvo }, AUD);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).filter((c) => c.ID === alvo).length, 0,
      'o auditor não conseguiu excluir — a extensão do P2 não chegou ao delete');
  });

  await it('TC-MAN-6: `ANULA` — a conversa SOBREVIVE ao cadastro excluído, com o escopo nulo', async () => {
    const { CHILD_EDGES, ANULA, LIMPA, cleanupOperationalRows } = require('../../srv/lib/referential-integrity.js');
    const banco = montar();
    const r = await turno('sobre o sistema A', ESCOPO_A);
    const msgs = banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === r.conversationId).length;
    assert.ok(msgs > 0, 'pré-condição: a conversa tem mensagens');

    // O modo declarado no mapa é o que o guard de DELETE executa.
    const aresta = CHILD_EDGES.find((p) => p.parent === ENT.SYSTEMS).edges
      .find((e) => e.entity === ENT.CONVERSATIONS);
    assert.strictEqual(aresta.mode, ANULA,
      `a aresta Systems→AiConversations voltou para '${aresta.mode}': ${aresta.mode === LIMPA
        ? 'LIMPA APAGA a conversa e deixa mensagens e traces pendurados — o defeito que esta onda corrigiu'
        : 'modo inesperado'}`);

    await cleanupOperationalRows(banco.handle, ENT.SYSTEMS, [SYS_A]);

    const conversa = banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === r.conversationId);
    assert.ok(conversa, 'a conversa foi APAGADA junto com o sistema — a promessa do schema continua falsa');
    assert.strictEqual(conversa.system_ID, null, 'o escopo não foi anulado');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).filter((m) => m.conversation_ID === r.conversationId).length, msgs,
      'as mensagens da conversa sobrevivente sumiram');
  });

  await it('TC-MAN-12: excluir a conversa NÃO mexe no extrato de créditos (P7, provado)', async () => {
    const { banco, alvo } = await comDuasConversas();
    const contadores = () => JSON.stringify(banco.linhas('mav.context.ConsumptionCounters') || []);
    const antes = contadores();

    await excluir({ conversation: alvo });

    // O metering grava no fecho de CADA chamada, em `ConsumptionCounters`; o
    // extrato lê esse espelho e `AiTraces` não participa dele. Apagar a conversa
    // não devolve crédito — e é isso que a confirmação da tela diz ao usuário.
    assert.strictEqual(contadores(), antes,
      'a exclusão mexeu nos contadores de consumo — o extrato passaria a depender de AiTraces');
  });

  await it('TC-MAN-13: a LEITURA não muda com o papel — o mesmo pedido devolve o mesmo conjunto para usuário comum e para TenantAdmin', async () => {
    const banco = montar();
    const daDona = await turno('minha conversa');
    await turno('conversa do outro', {}, { user: OUTRO });

    // O INVARIANTE, em forma positiva: neste serviço a leitura é do DONO, e o
    // papel não a alarga. Medir assim — o MESMO pedido sob dois papéis — pega
    // qualquer bypass que volte, inclusive um que alguém acrescente num
    // handler novo: não é preciso enumerar as exceções possíveis, só exigir
    // que as duas leituras coincidam.
    const ler = async (user, roles) => {
      const q = cds.ql.SELECT.from(ENT.CONVERSATIONS);
      const req = pedido({ query: q, user, roles });
      await SERVICO.h.before['READ:AiConversations'](req);
      return (await banco.handle.run(req.query)).map((c) => c.ID).sort();
    };

    const comum = await ler(DONA, ['AI.Read']);
    const admin = await ler(DONA, ['AI.Read', 'TenantAdmin']);
    assert.deepStrictEqual(admin, comum,
      `o papel alargou a leitura: comum=${JSON.stringify(comum)} admin=${JSON.stringify(admin)} — `
      + 'a visão de auditoria tem de viver na porta própria, não num if de papel aqui');
    assert.deepStrictEqual(comum, [daDona.conversationId],
      'a dona não viu exatamente a própria conversa — sem isto o caso passaria com as duas leituras vazias');

    // ANTI-VACUIDADE: o tenant TEM conversa de outro dono para poder vazar.
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 2,
      'a semente não tem conversa alheia — as asserções acima passariam por vácuo');
  });

  // ── fecho ────────────────────────────────────────────────────────────────
  // ══ TC-TIT-1 ════════════════════════════════════════════════════════════
  await it('TC-TIT-1: 1º turno grava o título GERADO, devolve-o no resultado e soma o custo dele no trace', async () => {
    const banco = montar(semear(), { titulo: () => 'Falhas de login no IAS' });
    const r = await turno('quantas falhas de login tivemos esta semana?');

    const c = banco.linhas(ENT.CONVERSATIONS)[0];
    assert.strictEqual(c.title, 'Falhas de login no IAS',
      `o título gravado é o GERADO — veio ${JSON.stringify(c.title)}`);
    assert.notStrictEqual(c.title, SERVICO.testables.tituloDe('quantas falhas de login tivemos esta semana?'),
      'o título gerado não pode coincidir com o fallback (seria o fallback disfarçado de sucesso)');
    assert.strictEqual(r.title, c.title,
      `o ChatResult devolve o MESMO título que foi gravado — veio ${JSON.stringify(r.title)}`);
    assert.strictEqual(deTitulo().length, 1, 'UMA geração de título por conversa nova');

    // O CUSTO DO TÍTULO ENTRA NO TRACE DO TURNO, como o do planner. Os três
    // dublês têm números distintos: com números iguais, somar dois ou três
    // daria o mesmo total e o caso não discriminaria nada.
    const t = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(t.promptTokens, USO_PLANO.prompt + USO_CHAT.prompt + USO_TITULO.prompt,
      `o trace tem de somar plano + resposta + título — veio ${t.promptTokens}`);
    assert.strictEqual(t.completionTokens,
      USO_PLANO.completion + USO_CHAT.completion + USO_TITULO.completion);
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 1,
      'o título NÃO cria trace próprio: o trace é do TURNO (ADR-0038 r.4)');

    // O QUE SAIU para o provedor: o prompt do título carrega a pergunta, e o
    // `system` dele carrega o locale da sessão.
    const chamada = deTitulo()[0];
    assert.ok(textoDoPrompt(chamada).includes('quantas falhas de login'),
      'a pergunta não chegou ao prompt do título');
    assert.strictEqual(chamada.params.max_tokens, MAX_TOKENS_TITULO,
      'a chamada do título tem de usar o teto da política dela');
  });

  // ══ TC-TIT-2 ════════════════════════════════════════════════════════════
  await it('TC-TIT-2: o título nasce UMA vez — o 2º turno não gera, e o resultado dele traz title nulo', async () => {
    const banco = montar(semear(), { titulo: () => 'Primeiro assunto' });
    const r1 = await turno('primeira pergunta');
    assert.strictEqual(deTitulo().length, 1, 'o 1º turno gera o título');

    const r2 = await turno('segunda pergunta', { conversation: r1.conversationId });
    assert.strictEqual(deTitulo().length, 1,
      `o 2º turno NÃO pode gerar título — vieram ${deTitulo().length} chamadas no total`);
    assert.strictEqual(r2.title, null,
      `o 2º turno devolve title nulo — veio ${JSON.stringify(r2.title)}`);

    // E o título GRAVADO não se mexeu: regerá-lo por turno cobraria o cliente
    // por conversa em vez de por criação, e ainda por cima sobrescreveria um
    // rename feito no meio da conversa.
    const c = banco.linhas(ENT.CONVERSATIONS)[0];
    assert.strictEqual(c.title, 'Primeiro assunto', 'o título da conversa mudou no 2º turno');
    assert.strictEqual(c.turns, 2, 'anti-vacuidade: os dois turnos aconteceram mesmo');
  });

  // ══ TC-TIT-3 ════════════════════════════════════════════════════════════
  await it('TC-TIT-3: título que falha, vem vazio ou vem imprestável cai no fallback — e o turno responde igual', async () => {
    const PERGUNTA = 'como está o ambiente?';
    const ESPERADO = SERVICO.testables.tituloDe(PERGUNTA);

    // Os quatro desfechos que o `catch`/higiene de `gerarTitulo` cobre. Um só
    // deles passaria com a guarda meio-feita: quem trata exceção pode não
    // tratar vazio, e quem trata vazio pode não tratar o `-` do prompt.
    const casos = [
      ['a geração LANÇA', () => { throw new Error('transporte caiu'); }],
      ['a geração devolve vazio', () => ''],
      ['a geração devolve só espaço', () => '   '],
      ['a geração devolve o "-" que o prompt manda quando não há o que nomear', () => '-'],
    ];
    for (const [nome, fn] of casos) {
      const banco = montar(semear(), { titulo: fn });
      const r = await turno(PERGUNTA);
      const c = banco.linhas(ENT.CONVERSATIONS)[0];
      assert.strictEqual(c.title, ESPERADO, `${nome}: o título tinha de cair no fallback — veio ${JSON.stringify(c.title)}`);
      assert.strictEqual(r.title, ESPERADO, `${nome}: o ChatResult tem de trazer o título que foi GRAVADO`);
      // O TURNO NÃO CAI. É o invariante que separa esta entrega da classe da
      // `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`: falha no título derrubaria um
      // turno cujo planner e cuja resposta já foram pagos.
      assert.strictEqual(r.outcome, 'OK', `${nome}: o turno tinha de responder normalmente`);
      assert.strictEqual(r.content, 'Resposta padrão.', `${nome}: a resposta do turno se perdeu`);
      assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 2, `${nome}: o transcript ficou incompleto`);
    }
  });

  // ══ TC-TIT-4 ════════════════════════════════════════════════════════════
  await it('TC-TIT-4: AI_CHAT_TITLE_GENERATED=false devolve o comportamento de hoje, sem chamada nenhuma', async () => {
    const anterior = process.env.AI_CHAT_TITLE_GENERATED;
    try {
      process.env.AI_CHAT_TITLE_GENERATED = 'false';
      const banco = montar(semear(), { titulo: () => 'NÃO DEVERIA SER GERADO' });
      const r = await turno('pergunta com o interruptor desligado');

      assert.strictEqual(deTitulo().length, 0,
        `desligado, NENHUMA chamada de título pode sair — vieram ${deTitulo().length}`);
      const c = banco.linhas(ENT.CONVERSATIONS)[0];
      assert.strictEqual(c.title, SERVICO.testables.tituloDe('pergunta com o interruptor desligado'),
        `desligado, o título é a 1ª pergunta truncada — veio ${JSON.stringify(c.title)}`);
      assert.strictEqual(r.title, c.title, 'o resultado devolve o título gravado, gerado ou não');
      // E o custo do título não entra no trace, porque não houve custo.
      const t = banco.linhas(ENT.TRACES)[0];
      assert.strictEqual(t.promptTokens, USO_PLANO.prompt + USO_CHAT.prompt,
        'desligado, o trace volta a somar só plano + resposta');
    } finally {
      if (anterior === undefined) delete process.env.AI_CHAT_TITLE_GENERATED;
      else process.env.AI_CHAT_TITLE_GENERATED = anterior;
    }

    // ANTI-VACUIDADE: religado, o título volta a ser gerado NO MESMO PROCESSO.
    // Sem esta metade, um knob lido uma vez na carga do módulo passaria no caso
    // acima e o desligamento nunca teria sido provado reversível.
    const banco2 = montar(semear(), { titulo: () => 'De volta ao ar' });
    await turno('pergunta com o interruptor religado');
    assert.strictEqual(deTitulo().length, 1, 'religado, o título tinha de voltar a ser gerado');
    assert.strictEqual(banco2.linhas(ENT.CONVERSATIONS)[0].title, 'De volta ao ar');
  });

  // ══ TC-TIT-5 ════════════════════════════════════════════════════════════
  await it('TC-TIT-5: o provedor vê o PSEUDÔNIMO; o título gravado carrega o valor real', async () => {
    const EMAIL = 'joao.silva@cliente.com';
    // Só a mensagem do USUÁRIO, nunca o template inteiro: o `# system` do
    // `chat-title.v1` ENSINA o formato do pseudônimo com um exemplo literal
    // (`email_9f3c1a77b2`), e um regex sobre o template todo casaria o EXEMPLO.
    // Foi o que aconteceu na primeira execução deste caso: o dublê ecoou o
    // exemplo do prompt, a reversão não tinha o que reverter, e a asserção de
    // "o pseudônimo chegou" passava por vácuo. Medir o papel `user` é o que
    // separa o que o TURNO mandou do que o PROMPT já dizia.
    const doUsuario = (c) => c.template.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
    // O dublê ECOA o pseudônimo que recebeu: é assim que o caso prova a volta
    // sem depender de saber qual HMAC saiu.
    const banco = montar(semear(), {
      titulo: (config) => {
        const texto = doUsuario({
          template: config.data.orchestration_config.module_configurations
            .templating_module_config.template,
        });
        const m = texto.match(/email_[0-9a-f]+/);
        return `Falhas de ${m ? m[0] : 'NENHUM_PSEUDONIMO'}`;
      },
    });
    await turno(`quais falhas do usuário ${EMAIL}?`);

    // ① O que SAIU: nenhuma chamada de título pode conter o valor cru.
    const saiu = textoDoPrompt(deTitulo()[0]);
    assert.ok(!saiu.includes(EMAIL),
      'o e-mail CRU viajou no prompt do título — a redação foi pulada (ADR-0038 r.3)');
    assert.ok(/email_[0-9a-f]+/.test(doUsuario(deTitulo()[0])),
      'o pseudônimo do TURNO não chegou à mensagem de usuário do prompt do título');

    // ② O que FICOU: o título gravado tem o valor real, revertido DENTRO do
    //    perímetro. Um título com pseudônimo na lista seria inútil ao usuário.
    const c = banco.linhas(ENT.CONVERSATIONS)[0];
    assert.ok(c.title.includes(EMAIL),
      `o título gravado tinha de ter o valor revertido — veio ${JSON.stringify(c.title)}`);
    assert.ok(!/email_[0-9a-f]+/.test(c.title),
      `sobrou pseudônimo no título gravado — veio ${JSON.stringify(c.title)}`);
  });

  // ══ TC-TIT-6 ════════════════════════════════════════════════════════════
  await it('TC-TIT-6: higiene do título — sem aspas, sem ponto final, cortado em 60, no idioma da sessão', async () => {
    const banco = montar(semear(), { titulo: () => '  "Um título com aspas e ponto final."  ' });
    await turno('pergunta qualquer');
    const c = banco.linhas(ENT.CONVERSATIONS)[0];
    assert.strictEqual(c.title, 'Um título com aspas e ponto final',
      `aspas/ponto/espaço tinham de sair — veio ${JSON.stringify(c.title)}`);

    // O TETO É 60, e não os 120 da coluna: acima disso o item da lista vira
    // reticências, e um título que não cabe não cumpre a função que justificou
    // gerá-lo.
    const banco2 = montar(semear(), { titulo: () => 'x'.repeat(200) });
    await turno('outra pergunta');
    const c2 = banco2.linhas(ENT.CONVERSATIONS)[0];
    assert.strictEqual(c2.title.length, 60,
      `o título tinha de ser cortado em 60 — veio ${c2.title.length}`);

    // O IDIOMA vem da sessão (ADR-0038 r.5), e chega ao modelo pelo `system`.
    assert.ok(textoDoPrompt(deTitulo()[0]).includes('pt'),
      'o locale da sessão não chegou ao prompt do título');
  });

  // ══ TC-BRC — BIFURCAÇÃO (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA §5.1) ═══════════
  const preparar = (data, opts = {}) => SERVICO.h.on.prepareBranch(pedido({ data, ...opts }));
  const conversaDoBanco = (banco, id) => banco.linhas(ENT.CONVERSATIONS).find((c) => c.ID === id);
  const NAO_EXISTE = '00000000-0000-4000-8000-000000000000';

  await it('TC-BRC-1: prepareBranch devolve o resumo GERADO, revertido, com a origem e o ambiente dela — e grava só a linha da geração', async () => {
    const RESUMO = 'Investigava falhas de login; as respostas apontaram achados críticos; ficou em aberto o ator.';
    const banco = montar(semear(), { resumo: () => RESUMO });
    const r1 = await turno('quais falhas de login tivemos?');
    await turno('e os críticos?', { conversation: r1.conversationId });
    const p = await preparar({ conversation: r1.conversationId });

    assert.strictEqual(p.generated, true, 'o resumo veio do modelo');
    assert.strictEqual(p.summary, RESUMO);
    assert.strictEqual(p.sourceTitle, conversaDoBanco(banco, r1.conversationId).title,
      'o preview nomeia a conversa de origem pelo título dela');
    assert.deepStrictEqual(p.scope, { system: SYS_A, source: null, matrix: null },
      'o ambiente da origem volta para pré-preencher os seletores');
    assert.strictEqual(deResumo().length, 1, 'UMA geração de resumo por preparo');
    const texto = textoDoPrompt(deResumo()[0]);
    assert.ok(texto.includes('User: quais falhas de login tivemos?') && texto.includes('Copilot: Resposta padrão.'),
      'o transcript da origem não chegou ao prompt do resumo');
    assert.ok(texto.includes('SCOPE:') && texto.includes('TRANSCRIPT:'), 'moldura do prompt do resumo');
    assert.strictEqual(deResumo()[0].params.max_tokens, MAX_TOKENS_BRANCH,
      'a chamada do resumo tem de usar o teto da política dela');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, 1, 'o preparo NÃO grava conversa');
    assert.strictEqual(banco.linhas(ENT.MESSAGES).length, 4, 'o preparo NÃO grava mensagem');
    // O preparo que CHAMOU o modelo grava a linha `copilot.branch` do registro de
    // geração (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.6): com a conversa de origem, fora
    // do cache e com a geração listada. Os dois turnos seguem com uma linha cada.
    const traces = banco.linhas(ENT.TRACES);
    assert.strictEqual(traces.length, 3, 'dois turnos e o preparo');
    const doPreparo = traces.filter((t) => t.operation === 'copilot.branch');
    assert.strictEqual(doPreparo.length, 1, 'UMA linha por preparo que gerou');
    assert.strictEqual(doPreparo[0].conversation_ID, r1.conversationId, 'a linha aponta a conversa de origem');
    assert.strictEqual(doPreparo[0].cacheKey, doPreparo[0].ID, 'a linha do preparo não disputa a chave de cache');
    assert.strictEqual(doPreparo[0].outcome, 'OK');
    assert.strictEqual(doPreparo[0].output, RESUMO);
    const geracoes = JSON.parse(doPreparo[0].generations);
    assert.deepStrictEqual(geracoes.map((g) => `${g.operation}|${g.promptId}|${g.promptVersion}|${g.outcome}`),
      ['copilot.branch|chat-branch|v1|OK'], 'a lista diz a geração do resumo');
  });

  await it('TC-BRC-2: sem modelo (lança, "-", vazio, flag desligada) o resumo cai no trecho literal — e o preparo responde igual', async () => {
    const PERGUNTA = 'quais falhas de login tivemos?';
    const casos = [
      ['a geração LANÇA', () => { throw new Error('transporte caiu'); }],
      ['a geração devolve "-"', () => '-'],
      ['a geração devolve vazio', () => ''],
    ];
    for (const [nome, resumo] of casos) {
      montar(semear(), { resumo });
      const r1 = await turno(PERGUNTA);
      const p = await preparar({ conversation: r1.conversationId });
      assert.strictEqual(p.generated, false, `${nome}: generated tinha de ser false`);
      assert.ok(p.summary.startsWith('Conversa «'), `${nome}: o trecho literal abre nomeando a conversa — veio ${p.summary.slice(0, 40)}`);
      assert.ok(p.summary.includes(`— Você: ${PERGUNTA}`) && p.summary.includes('— Copiloto: Resposta padrão.'),
        `${nome}: o trecho literal não trouxe as mensagens`);
      assert.ok(p.summary.length <= SERVICO.testables.BRANCH_CONTEXT_MAX_CHARS, `${nome}: acima do teto`);
    }
    // Flag desligada: NENHUMA chamada sai, e o preparo responde do mesmo jeito.
    process.env.AI_CHAT_BRANCH_SUMMARY_GENERATED = 'false';
    try {
      montar(semear(), { resumo: () => 'não deveria ser chamado' });
      const r1 = await turno(PERGUNTA);
      const p = await preparar({ conversation: r1.conversationId });
      assert.strictEqual(deResumo().length, 0, 'com a flag desligada nenhuma geração de resumo pode sair');
      assert.strictEqual(p.generated, false);
      assert.ok(p.summary.includes(`— Você: ${PERGUNTA}`));
    } finally {
      delete process.env.AI_CHAT_BRANCH_SUMMARY_GENERATED;
    }
  });

  await it('TC-BRC-3: o preparo é só do DONO — outro usuário recebe forbidden, conversa inexistente not_found, e nada é gerado', async () => {
    montar(semear());
    const r1 = await turno('pergunta');
    const e = await falha(preparar({ conversation: r1.conversationId }, { user: OUTRO }));
    assert.strictEqual(e && e.code, 'ai_conversation_forbidden', `veio ${e && e.code}`);
    const e2 = await falha(preparar({ conversation: NAO_EXISTE }));
    assert.strictEqual(e2 && e2.code, 'ai_conversation_not_found', `veio ${e2 && e2.code}`);
    const e3 = await falha(preparar({}));
    assert.ok(e3, 'sem `conversation` o preparo tem de recusar');
    assert.strictEqual(deResumo().length, 0, 'a recusa acontece ANTES de qualquer geração');
  });

  await it('TC-BRC-4: o 1º turno bifurcado grava origem e texto herdado; a origem fica INTACTA; origem inexistente ou alheia é recusada sem criar nada', async () => {
    const banco = montar(semear(), { resumo: () => 'Resumo da origem.' });
    const rA = await turno('quais falhas?');
    const antes = { ...conversaDoBanco(banco, rA.conversationId) };
    const p = await preparar({ conversation: rA.conversationId });

    const rB = await chat({
      message: 'e no outro sistema?', scope: { system: SYS_B }, clientTurnId: turnoId(),
      branchOf: rA.conversationId, branchContext: p.summary,
    });
    assert.notStrictEqual(rB.conversationId, rA.conversationId, 'a bifurcação é conversa NOVA');
    const B = conversaDoBanco(banco, rB.conversationId);
    assert.strictEqual(B.branchOf_ID, rA.conversationId, 'a bifurcada registra de onde veio');
    assert.strictEqual(B.branchContext, p.summary, 'o texto gravado é o texto exibido');
    assert.strictEqual(B.system_ID, SYS_B, 'o escopo da bifurcada é o escolhido, não o da origem');
    const depois = conversaDoBanco(banco, rA.conversationId);
    assert.strictEqual(depois.turns, antes.turns, 'a origem ganhou turno — o servidor aceitou a bifurcação como continuação');
    assert.strictEqual(depois.lastAt, antes.lastAt, 'a origem foi tocada');
    assert.strictEqual(depois.branchOf_ID ?? null, null, 'a origem não vira bifurcada');

    // Origem INEXISTENTE: recusada, e nada é criado (senão o retry depositaria lixo).
    const n = banco.linhas(ENT.CONVERSATIONS).length;
    const e = await falha(chat({
      message: 'x', scope: ESCOPO_A, clientTurnId: turnoId(), branchOf: NAO_EXISTE, branchContext: 'y',
    }));
    assert.strictEqual(e && e.code, 'ai_conversation_not_found', `veio ${e && e.code}`);
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, n, 'origem inexistente não pode criar conversa');

    // Origem de OUTRO dono: recusada pelo mesmo erro de continuar conversa alheia.
    const rO = await chat({ message: 'de outro', scope: ESCOPO_A, clientTurnId: turnoId() }, { user: OUTRO });
    const e2 = await falha(chat({
      message: 'x', scope: ESCOPO_A, clientTurnId: turnoId(), branchOf: rO.conversationId, branchContext: 'y',
    }));
    assert.strictEqual(e2 && e2.code, 'ai_conversation_forbidden', `veio ${e2 && e2.code}`);
  });

  await it('TC-BRC-5: o bloco herdado vai ao modelo em TODO turno da bifurcada, PSEUDONIMIZADO — e vazio na conversa comum', async () => {
    const banco = montar(semear());
    const rA = await turno('quem é o ator?');
    const CONTEXTO = `Investigava o ator ${EMAIL}; ficou em aberto o horário.`;
    const rB = await chat({
      message: 'e no outro sistema?', scope: { system: SYS_B }, clientTurnId: turnoId(),
      branchOf: rA.conversationId, branchContext: CONTEXTO,
    });
    await chat({ message: 'e depois?', conversation: rB.conversationId, clientTurnId: turnoId() });

    const chats = deChat();
    assert.strictEqual(chats.length, 3, `três respostas (A, B1, B2) — vieram ${chats.length}`);
    assert.strictEqual(herancaDoPrompt(chats[0]), '', 'a conversa comum leva o bloco VAZIO');
    for (const c of chats.slice(1)) {
      const h = herancaDoPrompt(c);
      assert.ok(h.includes('Investigava o ator') && h.includes('ficou em aberto'),
        `o bloco herdado não chegou ao prompt deste turno: ${JSON.stringify(h)}`);
      assert.ok(!h.includes(EMAIL), 'o nome REAL do contexto herdado vazou ao provedor');
      assert.ok(/email_[0-9a-f]{6,}/.test(h), `o e-mail do contexto herdado não virou pseudônimo: ${h}`);
    }
    assert.strictEqual(conversaDoBanco(banco, rB.conversationId).branchContext, CONTEXTO,
      'no banco o texto é LEGÍVEL, como as mensagens — a pseudonimização é do que sai');
    assert.ok(chats[1].template[0].content.includes('INHERITED CONTEXT block'),
      'a regra "não é evidência" do bloco herdado não está no system prompt v2');
  });

  await it('TC-BRC-6: contexto herdado acima do teto é recusado ANTES de qualquer geração; no teto exato, passa', async () => {
    const banco = montar(semear());
    const rA = await turno('pergunta');
    const TETO = SERVICO.testables.BRANCH_CONTEXT_MAX_CHARS;
    const n = banco.linhas(ENT.CONVERSATIONS).length;
    const marca = chamadas.length;
    const e = await falha(chat({
      message: 'x', scope: ESCOPO_A, clientTurnId: turnoId(),
      branchOf: rA.conversationId, branchContext: 'a'.repeat(TETO + 1),
    }));
    assert.strictEqual(e && e.code, 'ai_branch_context_too_long', `veio ${e && e.code}`);
    assert.strictEqual(chamadas.length, marca, 'nenhuma geração pode sair antes da recusa');
    assert.strictEqual(banco.linhas(ENT.CONVERSATIONS).length, n, 'nada gravado');
    const ok = await chat({
      message: 'x', scope: ESCOPO_A, clientTurnId: turnoId(),
      branchOf: rA.conversationId, branchContext: 'a'.repeat(TETO),
    });
    assert.ok(ok.conversationId, 'no teto exato a bifurcação passa');
  });

  await it('TC-BRC-7: numa CONTINUAÇÃO branchOf/branchContext são IGNORADOS — a conversa não muda de origem', async () => {
    const banco = montar(semear());
    const rA = await turno('pergunta');
    const r2 = await chat({
      message: 'segunda', conversation: rA.conversationId, clientTurnId: turnoId(),
      branchOf: NAO_EXISTE, branchContext: 'forjado',
    });
    assert.strictEqual(r2.conversationId, rA.conversationId, 'a continuação seguiu na mesma conversa');
    const A = conversaDoBanco(banco, rA.conversationId);
    assert.strictEqual(A.branchOf_ID ?? null, null, 'a continuação gravou uma origem');
    assert.strictEqual(A.branchContext ?? null, null, 'a continuação gravou um contexto herdado');
    assert.strictEqual(herancaDoPrompt(deChat()[1]), '', 'o texto forjado foi ao modelo');
  });

  await it('TC-BRC-8: excluir a origem ANULA o ponteiro da bifurcada e preserva o texto herdado — ela continua respondendo', async () => {
    const banco = montar(semear(), { resumo: () => 'Resumo da origem.' });
    const rA = await turno('pergunta A');
    const p = await preparar({ conversation: rA.conversationId });
    const rB = await chat({
      message: 'pergunta B', scope: { system: SYS_B }, clientTurnId: turnoId(),
      branchOf: rA.conversationId, branchContext: p.summary,
    });
    assert.strictEqual(conversaDoBanco(banco, rB.conversationId).branchOf_ID, rA.conversationId, 'anti-vacuidade: apontava para a origem');
    await excluir({ conversation: rA.conversationId });
    assert.ok(!conversaDoBanco(banco, rA.conversationId), 'anti-vacuidade: a origem foi mesmo excluída');

    const B = conversaDoBanco(banco, rB.conversationId);
    assert.ok(B, 'a exclusão da origem NÃO pode levar a bifurcada junto (LIMPA seria apagar uma conversa por causa de outra)');
    assert.strictEqual(B.branchOf_ID ?? null, null,
      'o ponteiro para a origem tem de ser ANULADO (aresta do mapa de integridade) — ponteiro pendurado é órfã');
    assert.strictEqual(B.branchContext, p.summary, 'o texto herdado é coluna da bifurcada e FICA');

    const r3 = await chat({ message: 'continua?', conversation: rB.conversationId, clientTurnId: turnoId() });
    assert.strictEqual(r3.conversationId, rB.conversationId, 'a bifurcada parou de responder depois da exclusão da origem');
    assert.ok(herancaDoPrompt(deChat().slice(-1)[0]).includes('Resumo da origem.'),
      'o bloco herdado deixou de ir ao modelo depois da exclusão da origem');
  });

  await it('TC-BRC-9: retrocompat — a conversa comum nasce com as colunas NULAS, bloco vazio, sem resumo, e o trace diz v2', async () => {
    const banco = montar(semear());
    const r = await turno('pergunta');
    const c = conversaDoBanco(banco, r.conversationId);
    assert.strictEqual(c.branchOf_ID ?? null, null);
    assert.strictEqual(c.branchContext ?? null, null);
    assert.strictEqual(herancaDoPrompt(deChat()[0]), '');
    assert.strictEqual(deResumo().length, 0, 'conversa comum não gera resumo');
    const t = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(t.promptId, 'chat-scoped');
    assert.strictEqual(t.promptVersion, 'v2', 'o trace da conversa carrega a versão nova do prompt');
    assert.strictEqual(banco.linhas(ENT.TRACES).length, 1, 'um turno, um trace');
  });

  // A explicação tem versão própria: a subida da conversa à v2 não a arrastou, e o
  // snapshot S2 a levou à v2 por decisão própria (PLAN_CTX_IA_SNAPSHOT_S2 §4.6). Com a
  // conversa também em v2, o literal da versão já não distingue as duas constantes; o
  // template que viajou distingue: a frase que manda abrir citando o nome da regra, no fim
  // da penúltima instrução do bloco do usuário, antes da do idioma, só existe no v2.
  await it('TC-BRC-10: o explainFinding grava a versão do próprio prompt e envia o template dele — v2 desde o S2', async () => {
    const banco = montar(semear());
    await explain({ finding: ACHADO_A1 });
    const t = banco.linhas(ENT.TRACES)[0];
    assert.strictEqual(t.promptId, 'explain-finding');
    assert.strictEqual(t.promptVersion, 'v2', 'a linha da explicação não grava o explain-finding.v2 do S2');
    const enviada = chamadas.find((c) => c.operacao === 'finding.explain');
    assert.ok(enviada, 'a explicação não chamou o modelo');
    assert.ok(textoDoPrompt(enviada).includes('Open by quoting the rule name exactly as it appears in `rule.name`'),
      'o template enviado ao modelo não é o do explain-finding.v2');
  });

  clearTimeout(CAO_DE_GUARDA);
  const ESPERADOS = 82;   // 79 + TC-IAC2-0a/0b/0c (dublê estrito contra o CSN, A18)
  if (passed + failures !== ESPERADOS) {
    console.error(`ERRO DE VACUIDADE: esperados ${ESPERADOS} casos, executados ${passed + failures}`);
    process.exit(1);
  }
  if (failures) console.error(`\ncasos que falharam: ${falhados.join(', ')}`);
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
