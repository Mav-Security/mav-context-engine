'use strict';

/**
 * classifier.js — estágio de CLASSIFICAÇÃO: eventos normalizados × MATRIZES
 * publicadas e ativas → `Findings`.
 *
 * Desenho central (PLAN F5 §3.1): é um estágio **idempotente sobre
 * `Events.classifiedAt IS NULL`**, não um passo acoplado ao laço de inserção
 * da ingestão. A diferença importa: se o processo morre entre inserir e
 * classificar, o dedupe estrutural da F4 impediria a re-inserção do evento —
 * ele nunca mais seria classificado, e o buraco seria silencioso. Com o
 * predicado no banco, a execução seguinte simplesmente o pega.
 *
 * A unidade de avaliação é a MATRIZ (ADR-0024), não a regra:
 *  - **conteúdo vem do SNAPSHOT** da `publishedVersion` (`MatrixVersions`) —
 *    este módulo não lê a versão viva da regra nem `Rules.field/operator/value`.
 *    Editar e republicar uma regra não muda a detecção até alguém republicar a
 *    MATRIZ;
 *  - **liveness vem AO VIVO** (`RuleMatrices.active`, `MatrixSources.active`,
 *    `MatrixRules.enabled`, `Rules.enabled`) — desligar não exige republicar.
 *    Ler qualquer um desses do snapshot é o defeito que TC-M3/TC-M4 pegam;
 *  - cooldown por `(rule, source, matrix)` é a ÚNICA supressão automática (P3): dentro
 *    da janela, o achado nasce `SUPPRESSED` — visível, nunca silêncio;
 *  - `Findings` tem UNIQUE `(event, rule, matrix)`: reprocessar é seguro por
 *    construção, e a MESMA regra em duas matrizes ativas gera DOIS achados do
 *    mesmo evento (cada matriz tem seu público e seu relatório).
 */

const { compile } = require('./rule-evaluator');
const { isUniqueViolation } = require('./errors');
const { affectedRows } = require('./job-queue');

const cds = require('@sap/cds');
const LOG = cds.log('classifier');
const {
  parseSnapshot,
  compareBindings,
  effectiveCriticality,
  effectiveNotify,
  effectiveCooldownMinutes,
  effectiveSuppressionKeyFields,
  matchesOf,
} = require('./matrices');
const { attributeHashOf, ledgerKey, SuppressionLedger } = require('./suppression');
const {
  // `cruzaThreshold` do matcher NÃO entra aqui: ele avalia igualdade
  // instantânea, correta para a simulação (evento a evento, estado efêmero) e
  // errada para o caminho persistido, onde a decisão é por TRAVESSIA sobre o
  // livro (ADR-0036 r.2). Quem decide aqui é `cruzouPorTravessia`, abaixo.
  parseWindow, janelaDe, chaveDoGrupo,
  MAX_WINDOW_MINUTES, DISTINCT_WARN, DISTINCT_HARD_CAP,
} = require('./aggregate-matcher');

const EVENTS = 'mav.context.Events';
const RULES = 'mav.context.Rules';
const RULE_MATRICES = 'mav.context.RuleMatrices';
const MATRIX_RULES = 'mav.context.MatrixRules';
const MATRIX_VERSIONS = 'mav.context.MatrixVersions';
const MATRIX_SOURCES = 'mav.context.MatrixSources';
const SOURCES = 'mav.context.Sources';
const FINDINGS = 'mav.context.Findings';
const COOLDOWNS = 'mav.context.CooldownStates';
const SUPPRESSIONS = 'mav.context.SuppressionStates';
const AGGREGATE_STATES = 'mav.context.AggregateStates';
const AGGREGATE_CONTRIBUTIONS = 'mav.context.AggregateContributions';
const CLASSIFY_LEASES = 'mav.context.ClassifyLeases';

/** Lote por volta do laço — janela grande não vira uma query gigante. */
const DEFAULT_BATCH = 500;

/**
 * Folga do expurgo de estado de agregação: uma janela pode estar sendo contada
 * agora, e o instante que a define é o do EVENTO — que pode chegar atrasado.
 * Só se apaga o que nem o evento mais atrasado plausível alcançaria.
 */
const AGGREGATE_PURGE_SLACK_MS = 60 * 60_000;

/**
 * Tentativas do compare-and-swap do conjunto de distintos. Cada perda significa
 * que outra execução gravou entre a leitura e a escrita — relê e refaz sobre o
 * valor novo. O teto existe para não girar para sempre sob contenção; estourá-lo
 * descarta a contribuição DESTE evento (erro sempre para menos, nunca alarme
 * falso) com aviso.
 */
const DISTINCT_CAS_RETRIES = 5;

/** Linhas afetadas por um DML — o adapter devolve `{changes}` ou `{rowCount}`,
 *  nunca rows (RETURNING é descartado). É o veredito do disparo único, e por
 *  isso usa o normalizador CANÔNICO da lição L5 (`affectedRows` da lib de fila,
 *  mesmo import que `srv/connectors/scan.js` faz) em vez de uma redução local:
 *  a cópia que vivia aqui não tinha o guard de `Number.isFinite` nem o ramo de
 *  array, e um shape inesperado virava veredito silencioso na contagem
 *  exactly-once (ADR-0036). Consolidado em 2026-09-02 pela suíte TC-CTX-11/L5. */
const linhasAfetadas = (r) => affectedRows(r);

/**
 * Duração do lease por fonte e folga de renovação (ADR-0036 r.3). Curto de
 * propósito: se o detentor morrer, a fonte volta a ser classificável rápido —
 * o lease é otimização, e uma fonte parada esperando lease morto seria pior que
 * a sobreposição que ele evita.
 */
const LEASE_MS = 2 * 60_000;
const LEASE_CLAIM_TIMEOUT_MS = 3_000;

/**
 * Exclusão mútua por fonte — OTIMIZAÇÃO, nunca correção (ADR-0036 r.3). A
 * exatidão da contagem vem do livro; o lease só evita trabalho duplicado.
 *
 * Roda em transação PRÓPRIA e curta: escrita feita na transação de quem chama
 * só ficaria visível no commit dela — tarde demais para excluir alguém.
 *
 * **Condicionado ao dialeto.** Em bancos cujo write-lock é do arquivo inteiro
 * (SQLite), abrir uma transação própria enquanto a do chamador está aberta e
 * suja simplesmente TRAVA — medido no smoke da ETAPA 0 (timeout de 5 s). Fora
 * de HANA, portanto, a classificação segue sem lease: mais lenta sob
 * sobreposição, nunca errada.
 *
 * @returns {Promise<{ok: boolean, holder?: string, motivo?: string}>}
 */
async function adquirirLease(cds, tenant, sourceId, logger) {
  const kind = cds.db?.kind ?? cds.env?.requires?.db?.kind;
  if (kind !== 'hana') return { ok: true, semLease: true, motivo: `dialeto ${kind ?? '?'}` };
  if (!tenant) return { ok: true, semLease: true, motivo: 'tenant não informado pelo chamador' };

  const holder = cds.utils.uuid();
  const ate = new Date(Date.now() + LEASE_MS).toISOString();
  const agora = new Date().toISOString();
  const { UPDATE, INSERT } = cds.ql;

  const claim = cds.tx({ tenant }, async (tx) => {
    // Vencedor é quem afeta a linha — o mesmo árbitro do disparo e do claim da
    // fila. Lease vencido é adquirível: crash não tranca a fonte.
    const r = await tx.run(UPDATE(CLASSIFY_LEASES)
      .set({ holder, leaseUntil: ate })
      .where({ source_ID: sourceId, leaseUntil: { '<': agora } }));
    if (linhasAfetadas(r) === 1) return true;
    try {
      await tx.run(INSERT.into(CLASSIFY_LEASES).entries({ source_ID: sourceId, holder, leaseUntil: ate }));
      return true;                       // primeira classificação desta fonte
    } catch (e) {
      if (isUniqueViolation(e)) return false;   // alguém detém e está vivo
      throw e;
    }
  });

  try {
    const venceu = await Promise.race([
      claim,
      new Promise((r) => setTimeout(() => r('timeout'), LEASE_CLAIM_TIMEOUT_MS).unref?.()),
    ]);
    if (venceu === 'timeout') {
      logger.warn?.(`[classifier] source=${sourceId} claim de lease não respondeu em ${LEASE_CLAIM_TIMEOUT_MS} ms — seguindo SEM lease`);
      return { ok: true, semLease: true, motivo: 'timeout no claim' };
    }
    return venceu ? { ok: true, holder } : { ok: false, motivo: 'outra execução detém o lease' };
  } catch (e) {
    // Falha do mecanismo NUNCA bloqueia a classificação (a exatidão é do livro).
    logger.warn?.(`[classifier] source=${sourceId} lease indisponível (${e.message}) — seguindo SEM lease`);
    return { ok: true, semLease: true, motivo: 'erro no claim' };
  }
}

/**
 * Renova o lease por lote — só o DETENTOR, e só se a linha ainda for dele.
 *
 * O `holder` é o fencing: um detentor obsoleto (que dormiu além do vencimento
 * e teve a fonte tomada por outra execução) não afeta linha nenhuma e recebe
 * `false`. Sem renovação, execução mais longa que a duração do lease perderia
 * a fonte no meio e outra entraria — a contagem seguiria exata (é o livro que
 * a garante), mas o trabalho duplicado que o lease existe para evitar voltaria
 * justamente no lote grande, que é quando ele mais importa.
 *
 * @returns {Promise<boolean>} `false` = perdeu a posse; quem chama para de
 *   renovar e segue sem lease (nunca aborta: correção não depende disto).
 */
async function renovarLease(cds, tenant, sourceId, holder, logger) {
  if (!holder) return false;
  try {
    const { UPDATE } = cds.ql;
    const r = await cds.tx({ tenant }, (tx) => tx.run(UPDATE(CLASSIFY_LEASES)
      .set({ leaseUntil: new Date(Date.now() + LEASE_MS).toISOString() })
      .where({ source_ID: sourceId, holder })));
    const manteve = linhasAfetadas(r) === 1;
    if (!manteve) {
      logger.warn?.(`[classifier] source=${sourceId} lease perdido para outra execução — seguindo SEM lease (a contagem segue exata pelo livro)`);
    }
    return manteve;
  } catch (e) {
    logger.debug?.(`[classifier] source=${sourceId} renovação de lease falhou (${e.message}) — seguindo sem renovar`);
    return false;
  }
}

/** Libera o lease — só o detentor, e só se ainda for dele (fencing). */
async function liberarLease(cds, tenant, sourceId, holder, logger) {
  if (!holder) return;
  try {
    const { UPDATE } = cds.ql;
    await cds.tx({ tenant }, (tx) => tx.run(UPDATE(CLASSIFY_LEASES)
      .set({ leaseUntil: new Date(0).toISOString() })
      .where({ source_ID: sourceId, holder })));
  } catch (e) {
    // Lease não liberado expira sozinho: perde-se eficiência, nunca correção.
    logger.debug?.(`[classifier] source=${sourceId} lease não liberado (${e.message}) — expira em ${LEASE_MS} ms`);
  }
}

/**
 * Registra a contribuição de UM evento a UMA janela/grupo — o ato de contar
 * (ADR-0036 r.1). A PK natural `(matriz, regra, evento)` é o árbitro.
 *
 * `recordedAt` é o instante REAL da escrita, medido aqui — nunca o relógio
 * congelado no início da execução. A diferença é a correção de um defeito
 * medido: o expurgo separa a era morta da era nova comparando `recordedAt` com
 * o início do fecho, e uma execução longa que começou ANTES do purgador
 * gravaria contribuições com carimbo velho, embora escritas depois. O fecho as
 * apagaria como "era velha" e pouparia o estado (que tem `lastEventAt`
 * fresco) — deixando estado vivo com livro vazio, que é falso negativo e
 * recontagem ao mesmo tempo. Carimbo tardio + corte cedo é o par seguro.
 *
 * @returns {Promise<boolean>} `true` se ESTE evento contou agora; `false` se já
 *   havia contado (reapresentação, retentativa ou execução concorrente). O
 *   `false` NÃO é erro e não interrompe a avaliação: quem já contou ainda pode
 *   ser a apresentação que retoma um disparo interrompido.
 */
async function registrarContribuicao(db, cds, pk, eventId) {
  const { INSERT } = cds.ql;
  try {
    await db.run(INSERT.into(AGGREGATE_CONTRIBUTIONS).entries({
      ...pk, event_ID: eventId, recordedAt: new Date().toISOString(),
    }));
    return true;                       // venceu: este evento conta
  } catch (e) {
    if (isUniqueViolation(e)) return false;   // "já contou" — nada a repetir
    throw e;
  }
}

/**
 * Total do grupo segundo o LIVRO (ADR-0036 r.2) — a única leitura que decide o
 * limiar enquanto a janela não disparou.
 *
 * Forma canônica `{func, args, as}` de propósito: é a que o compilador CQN
 * traduz igual em todos os dialetos (a string `'count(*) as total'` também
 * funciona, mas depende do parser). Nunca materializar o grupo para contar em
 * memória: o custo cresceria com a rajada, que é o momento crítico.
 */
async function contarLivro(db, cds, chave) {
  const { SELECT } = cds.ql;
  const r = await db.run(
    SELECT.from(AGGREGATE_CONTRIBUTIONS)
      .columns({ func: 'count', args: [{ val: 1 }], as: 'total' })
      .where(chave)
  );
  const linha = Array.isArray(r) ? r[0] : r;
  return Number(linha?.total ?? linha?.TOTAL ?? 0);
}

/**
 * Limiar cruzado? Semântica de TRAVESSIA (ADR-0036 r.2), não de igualdade
 * instantânea: como o livro cresce de um em um e nunca encolhe, `total >= alvo`
 * prova que a contagem PASSOU pelo valor exato — mesmo que a apresentação que
 * observa só chegue depois dele (retomada de um disparo interrompido com um
 * evento intercalado). `gt` continua estrito por definição do operador.
 */
function cruzouPorTravessia(total, threshold) {
  const alvo = Number(threshold?.value);
  switch (threshold?.op) {
    case 'gt': return total > alvo;
    case 'gte':
    case 'eq': return total >= alvo;
    default: {
      const err = new Error(`operador de limiar desconhecido: ${JSON.stringify(threshold?.op)}`);
      err.code = 'aggregate_threshold_op_unknown';
      throw err;
    }
  }
}


/**
 * Compila a `definition` pinada no snapshot, com cache no escopo da execução.
 *
 * A chave é a própria `definition`: ela é IMUTÁVEL dentro de uma
 * `(matriz, versão)` publicada, e a mesma regra costuma estar em várias
 * matrizes — cachear por conteúdo compila uma vez só, sem risco de servir o
 * predicado de outra versão.
 *
 * Definição inválida devolve `null` (e é cacheada como tal): a entrada é
 * pulada, sem derrubar a matriz nem a varredura das outras.
 */
function compilePinned(cache, definition, logger, label) {
  if (typeof definition !== 'string' || !definition) return null;
  if (cache.has(definition)) return cache.get(definition);
  let predicate = null;
  try {
    predicate = compile(definition);
  } catch (e) {
    logger.warn?.(`[classifier] definição inválida no snapshot (${label}) — entrada ignorada: ${e.message}`);
  }
  cache.set(definition, predicate);
  return predicate;
}

/**
 * Carrega, UMA vez por execução, as matrizes que avaliam esta fonte — já com o
 * conteúdo publicado e os flags vivos aplicados.
 *
 * Elegibilidade (semântica herdada do resolvedor de matrizes do Sentinel):
 * `active = true` ∧ `publishedVersion IS NOT NULL`. Matriz nunca publicada é
 * **dormente** — não avalia nem em draft; matriz em draft que já publicou
 * continua avaliando a `publishedVersion` (o rascunho não vaza para o motor).
 *
 * @returns {Promise<Array<{matrixId:string, name:string, firstMatchWins:boolean, entries:Array<object>}>>}
 */
/**
 * Existe ALGUMA matriz ativa e publicada no tenant?
 *
 * Pergunta diferente da que `loadEligibleMatrices` responde: aquela é "quem
 * avalia ESTA fonte", esta é "existe avaliação neste tenant". A distinção é o
 * que separa o estado transitório do onboarding (nada ativado ainda) de uma
 * configuração deliberada (fonte fora do escopo das matrizes que existem) —
 * ver o bloco em `classifyPending`.
 *
 * Dormência filtrada em JS pelo mesmo motivo de `loadEligibleMatrices`: a
 * semântica de `!=` com NULL varia por dialeto, e a tabela tem unidades de
 * linhas.
 *
 * @returns {Promise<boolean>}
 */
async function hasAnyActiveMatrix(db, cds) {
  const { SELECT } = cds.ql;
  const ativas = await db.run(
    SELECT.from(RULE_MATRICES).columns('ID', 'publishedVersion').where({ active: true })
  );
  return ativas.some((m) => m.publishedVersion !== null && m.publishedVersion !== undefined);
}

/**
 * @param {object} [stats] quando informado, recebe `skippedByType` com o TOTAL
 *   de entradas descartadas pelo filtro de conector nesta execução — inclusive
 *   as de matrizes que ficaram sem nenhuma entrada e por isso não entram no
 *   retorno. Sem este parâmetro o número se perderia exatamente no caso que ele
 *   existe para distinguir ("a matriz não avaliou nada porque nenhuma regra
 *   dela é desta fonte" × "a matriz não tinha o que avaliar").
 * @param {{matrixId?: string}} [opts] `matrixId` carrega UMA matriz pelo ID,
 *   ativa ou não — é o que a simulação de matriz pede, porque o "antes de
 *   ativar" é justamente o que ela existe para mostrar. Todo o resto do
 *   caminho (dormência, escopo por fonte, afinidade, `enabled` vivo) segue
 *   idêntico: a simulação usa a MESMA elegibilidade do motor, nunca uma cópia.
 */
async function loadEligibleMatrices(db, cds, sourceId, logger = LOG, connectorTypeInformado = null, stats = null, opts = {}) {
  const { SELECT } = cds.ql;
  // Acumulado da EXECUÇÃO inteira, e não por matriz: uma matriz cujas entradas
  // foram TODAS descartadas pelo filtro sai do retorno (`if (!entries.length)
  // continue`), e com ela sairia a contagem — justo no caso que o número existe
  // para nomear. Por isso o total sobe por `finalizar`, que é a única saída.
  let totalPuladoPorTipo = 0;
  const finalizar = (resultado) => {
    if (stats) stats.skippedByType = totalPuladoPorTipo;
    return resultado;
  };

  // `firstMatchWins` NÃO entra neste SELECT: ele é CONTEÚDO (viaja em
  // `MatrixVersions`, é congelado no publish e abre rascunho quando editado) e
  // não está na lista de liveness do ADR-0024 §3.1. Lido da linha viva, ligá-lo
  // em RASCUNHO calaria todas as regras menos a de menor `sortOrder`, sem
  // publicação nenhuma e sem mexer no `publishedVersion` que a auditoria ancora.
  const active = await db.run(
    SELECT.from(RULE_MATRICES)
      .columns('ID', 'name', 'publishedVersion', 'connectorType')
      .where(opts.matrixId ? { ID: opts.matrixId } : { active: true })
  );
  // Dormência filtrada em JS, e não com `publishedVersion != null` no CQN: a
  // tabela é pequena (unidades de matrizes) e a semântica de `!=` com NULL varia
  // por dialeto — aqui ela é o critério de "não avalia nada", caro demais para
  // depender de tradução.
  const publicadas = active.filter((m) => m.publishedVersion !== null && m.publishedVersion !== undefined);
  if (!publicadas.length) return finalizar([]);

  // ── AFINIDADE DE CONECTOR ─────────────────────────────────────────────────
  // Regra é sempre específica de um conector: a folha que casa um evento de
  // Audit Log jamais casa um changelog de IAS. Avaliar contra fonte de OUTRO
  // conector é custo por evento sem chance de achado.
  //
  // A afinidade é declarada em DOIS níveis, e eles compõem por E:
  //   • REGRA (`Rules.connectorType`, no snapshot) — a sede canônica: a matriz
  //     é a ÁREA (acessos, segurança…) e pode conter a mesma detecção em
  //     variantes por conector, cada uma com a sua condição. O filtro por
  //     entrada está no laço de compilação, adiante.
  //   • MATRIZ (`RuleMatrices.connectorType`) — escopo grosso opcional do
  //     cliente, e o que a matriz gerenciada herda de um pack que o declara.
  //
  // Pula-se SOMENTE quando os DOIS lados são conhecidos e diferem. Fonte de
  // tipo desconhecido é avaliada; matriz/regra com a coluna NULL vale para
  // todas as fontes. Na dúvida, avalia-se: falso negativo por filtro é pior que
  // avaliação a mais, e o `when` da regra é quem decide.
  //
  // DE ONDE VEM O TIPO DA FONTE. Três origens, nesta ordem:
  //   1. o parâmetro do chamador (`opts.connectorType`) — no scan o tipo está
  //      em escopo desde a resolução da destination (ADR-0023), sem chamada de
  //      rede nova e sem cache a divergir;
  //   2. a coluna `Sources.connectorType` — preenchida pelo produto no PUSH
  //      (F4b) e, no PULL, gravada no fecho da primeira varredura bem-sucedida
  //      (o pin da guarda de troca de tipo, `srv/connectors/scan.js`), então
  //      ela responde por quem não passa o parâmetro (watchdog, replay);
  //   3. nenhuma das duas ⇒ desconhecido ⇒ avalia-se tudo.
  //
  // Resolvido UMA vez por execução (no máximo 1 SELECT), porque o filtro por
  // ENTRADA precisa dele mesmo quando nenhuma matriz declara afinidade.
  const tipoDaFonte = connectorTypeInformado
    || (await db.run(SELECT.one.from(SOURCES).columns('connectorType').where({ ID: sourceId })))?.connectorType
    || null;
  let matrices = publicadas;
  if (tipoDaFonte && publicadas.some((m) => m.connectorType)) {
    matrices = publicadas.filter((m) => !m.connectorType || m.connectorType === tipoDaFonte);
    const puladas = publicadas.length - matrices.length;
    if (puladas) {
      logger.debug?.(`[classifier] ${puladas} matriz(es) puladas na fonte ${sourceId}: afinidade ≠ ${tipoDaFonte}`);
    }
    if (!matrices.length) return finalizar([]);
  }

  // Escopo por fonte — 1 SELECT para a coleção inteira.
  const scopes = await db.run(
    SELECT.from(MATRIX_SOURCES)
      .columns('matrix_ID', 'source_ID', 'active', 'processingOrder')
      .where({ matrix_ID: { in: matrices.map((m) => m.ID) } })
  );
  const scopeByMatrix = new Map();
  for (const s of scopes) {
    const list = scopeByMatrix.get(s.matrix_ID);
    if (list) list.push(s);
    else scopeByMatrix.set(s.matrix_ID, [s]);
  }

  const inScope = [];
  for (const m of matrices) {
    const links = scopeByMatrix.get(m.ID);
    // Sem NENHUMA linha em `MatrixSources` = vale para TODAS as fontes
    // (divergência deliberada da referência, ADR-0024): a baseline detecta no
    // onboarding sem ninguém ter configurado escopo.
    if (!links || !links.length) {
      inScope.push({ matrix: m, processingOrder: 0 });
      continue;
    }
    const link = links.find((l) => l.source_ID === sourceId && l.active !== false);
    if (!link) continue;   // escopada em OUTRAS fontes: esta não é avaliada
    inScope.push({ matrix: m, processingOrder: Number(link.processingOrder ?? 0) });
  }
  if (!inScope.length) return finalizar([]);

  // Ordem de processamento das matrizes; desempate por nome para a varredura ser
  // determinística (o SELECT não garante ordem sem ORDER BY).
  inScope.sort((a, b) => (
    a.processingOrder - b.processingOrder
    || String(a.matrix.name ?? '').localeCompare(String(b.matrix.name ?? ''))
  ));

  // Vínculos VIVOS da coleção — 1 SELECT. `enabled` jamais vem do snapshot.
  const bindings = await db.run(
    SELECT.from(MATRIX_RULES)
      .columns('matrix_ID', 'rule_ID', 'enabled')
      .where({ matrix_ID: { in: inScope.map((x) => x.matrix.ID) } })
  );
  const bindingDisabled = new Set();
  for (const b of bindings) {
    if (b.enabled === false) bindingDisabled.add(`${b.matrix_ID}#${b.rule_ID}`);
  }

  // Conteúdo: o snapshot da `publishedVersion`. 1 SELECT POR MATRIZ (e não um
  // `IN` da coleção) porque `snapshotRules` é LargeString — carregar a tabela
  // toda arrastaria o histórico inteiro de publicações junto.
  const loaded = [];
  const ruleIds = new Set();
  for (const { matrix } of inScope) {
    const row = await db.run(
      SELECT.one.from(MATRIX_VERSIONS)
        .columns('matrix_ID', 'version', 'firstMatchWins', 'snapshotRules')
        .where({ matrix_ID: matrix.ID, version: matrix.publishedVersion })
    );
    if (!row) {
      // Ponteiro para versão inexistente: a matriz cala, o resto da varredura segue.
      logger.warn?.(`[classifier] matriz ${matrix.ID} aponta para a versão ${matrix.publishedVersion}, que não existe — 0 regras`);
      continue;
    }
    const snapshot = parseSnapshot(row, logger);
    if (!snapshot.length) continue;
    for (const entry of snapshot) if (entry?.rule_ID) ruleIds.add(entry.rule_ID);
    loaded.push({ matrix, version: row, snapshot });
  }
  if (!loaded.length) return finalizar([]);

  // `Rules.enabled` vivo — 1 SELECT com IN de todos os IDs do snapshot.
  const rulesEnabled = new Map();
  if (ruleIds.size) {
    const rows = await db.run(
      SELECT.from(RULES).columns('ID', 'enabled').where({ ID: { in: [...ruleIds] } })
    );
    for (const r of rows) rulesEnabled.set(r.ID, r.enabled !== false);
  }

  const compiled = new Map();
  const out = [];
  for (const { matrix, version, snapshot } of loaded) {
    const entries = [];
    let puladasPorTipo = 0;
    // O snapshot já nasce ordenado por `sortOrder` (matrices.compareBindings);
    // reordenar aqui é barato e garante a ordem mesmo para snapshot antigo.
    for (const entry of [...snapshot].sort(compareBindings)) {
      if (!entry?.rule_ID) continue;
      if (bindingDisabled.has(`${matrix.ID}#${entry.rule_ID}`)) continue;
      // Vínculo AUSENTE não exclui: significa que o rascunho o removeu, e a
      // versão publicada continua sendo o que vale até o próximo publish.
      // Regra ausente, sim: o achado apontaria para uma regra que sumiu do
      // catálogo e ficaria inexplicável.
      const enabled = rulesEnabled.get(entry.rule_ID);
      if (enabled === undefined || enabled === false) continue;

      // AFINIDADE POR ENTRADA — a regra diz de que fonte ela é (o bloco de
      // afinidade acima explica os dois níveis). Pula SOMENTE com os dois lados
      // conhecidos e diferentes: fonte de tipo desconhecido avalia tudo, e o
      // `when` decide. Lê o SNAPSHOT (`entry.connectorType`), nunca a linha viva
      // de `Rules`: o tipo é CONTEÚDO, e conteúdo só muda republicando — lido ao
      // vivo, uma edição em rascunho mudaria a detecção sem publicação nenhuma.
      // Antes de compilar, de propósito: o predicado nem chega a ser montado.
      if (entry.connectorType && tipoDaFonte && entry.connectorType !== tipoDaFonte) {
        puladasPorTipo++;
        continue;
      }

      const predicate = compilePinned(compiled, entry.definition, logger, `matriz ${matrix.name ?? matrix.ID} / regra ${entry.ruleKey ?? entry.rule_ID}`);
      if (!predicate) continue;
      entries.push({ ...entry, predicate });
    }
    // Sobe ANTES do `continue` abaixo, senão a matriz zerada pelo filtro levaria
    // a própria contagem embora.
    totalPuladoPorTipo += puladasPorTipo;
    if (puladasPorTipo) {
      logger.debug?.(`[classifier] matriz ${matrix.name ?? matrix.ID}: ${puladasPorTipo} entrada(s) puladas na fonte ${sourceId}: afinidade ≠ ${tipoDaFonte}`);
    }
    if (!entries.length) continue;
    out.push({
      matrixId: matrix.ID,
      name: matrix.name,
      // Do SNAPSHOT, nunca da linha viva — ver o SELECT das matrizes acima.
      firstMatchWins: version.firstMatchWins === true,
      version: matrix.publishedVersion,
      entries,
      // Observabilidade POR MATRIZ. O total da execução NÃO se obtém somando
      // este campo sobre o retorno: matriz sem entrada sobrevivente não está
      // aqui. O total vem do parâmetro `stats`.
      skippedByType: puladasPorTipo,
    });
  }
  return finalizar(out);
}

/**
 * Fecho do estado de agregação por INATIVIDADE (ADR-0035 r.6).
 *
 * Vive numa função porque DOIS caminhos passam por ele: a classificação
 * normal e o ramo DEFERIDO (tenant sem matriz ativa). O ramo deferido
 * retornava antes daqui, e era justamente o caso que o critério do fecho diz
 * alcançar — "estado de matriz desativada, despublicada ou fora do escopo não
 * é alcançado por execução nenhuma". Como `AggregateStates` é ISENTA de
 * retenção, ninguém mais o apagaria: o estado ficava imortal (A68).
 */
async function fecharAgregadosInativos(db, cds, { sourceId, cutoffInatividade, cds_now, logger }) {
  const { SELECT, DELETE } = cds.ql;
  // ── Expurgo do estado morto (ADR-0035 r.6) ────────────────────────────────
  // Quem apaga é este estágio, nunca um TTL cego: janela encerrada é estado
  // morto, mas janela VIVA apagada zeraria o contador no meio da contagem —
  // rajada viraria falso negativo silencioso. É o call site que a entrada
  // `RETENTION_EXEMPT` de AggregateStates declara.
  //
  // O critério é SÓ a inatividade, sem filtrar por matriz elegível e sem exigir
  // que esta execução tenha regra de agregação: estado de matriz desativada,
  // despublicada ou fora do escopo desta fonte não é alcançado por execução
  // nenhuma — e, como a entidade é isenta de retenção, ninguém mais o apagaria.
  // Filtrar tornaria o estado órfão imortal, que é o oposto do que a isenção
  // promete.
  //
  // TRÊS FASES, e cada uma existe por um motivo diferente:
  //   1. o ESTADO morre, re-qualificado por inatividade no próprio statement —
  //      execução concorrente que tenha revivido a chave (replay de evento
  //      tardio é caminho de primeira classe) tem `lastEventAt` fresco e fica;
  //   2. o LIVRO DA ERA QUE MORREU some: contribuições das chaves mortas cujo
  //      `recordedAt` é anterior ao início deste fecho. A re-qualificação por
  //      instante é o que separa a era velha da nova — se um revive recriar a
  //      MESMA chave, a contagem dele precisa começar do zero (é o "recomeça do
  //      zero" que a semântica de janela promete), e sem esta fase o livro
  //      antigo ressuscitaria junto com o estado;
  //   3. varredura de ÓRFÃOS: contribuição cuja chave não tem mais estado
  //      nenhum — autocura de assimetria deixada por crash entre as fases, de
  //      agora ou de qualquer execução anterior.
  // Nunca a ordem inversa: livro que sobreviva ao seu estado responderia "já
  // contou" a uma contagem recomeçada, e a janela ficaria muda para sempre.
  const inicioDoFecho = cds_now;
  const candidatas = await db.run(
    SELECT.from(AGGREGATE_STATES)
      .columns('matrix_ID', 'rule_ID', 'windowStart', 'groupHash')
      .where({ lastEventAt: { '<': cutoffInatividade } })
  );
  // Fases 1 e 2 andam JUNTAS, chave a chave — e o elo entre elas é o número de
  // linhas afetadas, não a lista lida. A lista é uma FOTO: entre lê-la e
  // apagar, uma execução concorrente pode reviver a chave, e aí o estado
  // sobrevive (o predicado re-qualificado deixa de casar). Iterar a foto para
  // apagar o livro puniria justamente quem reviveu — estado vivo com o livro
  // da sua janela apagado, que é falso negativo e recontagem ao mesmo tempo.
  // Só apaga o livro de quem MORREU de fato, e o banco é quem diz isso.
  let n = 0;
  for (const chave of candidatas) {
    const alvo = {
      matrix_ID: chave.matrix_ID, rule_ID: chave.rule_ID,
      windowStart: chave.windowStart, groupHash: chave.groupHash,
    };
    const morreu = await db.run(
      DELETE.from(AGGREGATE_STATES).where({ ...alvo, lastEventAt: { '<': cutoffInatividade } })
    );
    if (linhasAfetadas(morreu) !== 1) continue;   // revivida no intervalo: fica intacta
    n += 1;
    // O livro da ERA que morreu: a re-qualificação por instante separa a era
    // velha da nova, para que um revive posterior recomece do zero.
    await db.run(DELETE.from(AGGREGATE_CONTRIBUTIONS).where({
      ...alvo, recordedAt: { '<': inicioDoFecho },
    }));
  }
  // Fase 3 — ÓRFÃOS, e só quando pode haver órfão novo.
  //
  // Esta varredura é a autocura de assimetria deixada por crash entre as
  // fases: contribuição cuja chave não tem mais estado nenhum. Ela custa duas
  // leituras SEM filtro — o conjunto de estados e as chaves distintas do
  // livro do tenant —, ou seja, cresce com o volume de eventos materiais, não
  // com o de grupos. Rodá-la em TODA execução fazia todo job pagar esse preço
  // inclusive quando não classificou um único evento e nada morreu.
  //
  // Órfão só nasce quando um estado morre. Por isso a varredura roda apenas
  // quando esta execução matou alguma chave (`n > 0`). Consequência declarada:
  // um órfão deixado por crash é curado na PRÓXIMA execução em que alguma
  // janela morrer — garantia eventual, não imediata. Como janelas morrem
  // continuamente num tenant ativo, a espera é curta; e a assimetria que ele
  // representa (livro sem estado) não produz alarme falso nem emudece janela
  // viva: ela só ocupa espaço até ser varrida.
  //
  // Comparação em JS, e não subconsulta correlacionada, porque o `NOT EXISTS` do CQN
  // exigiria alias correlacionado que o compilador não resolve, e SQL nativo
  // fora da lib de fila viola a decisão 2 da ADR-0016.
  const chaveTexto = (k) => [
    k.matrix_ID, k.rule_ID, new Date(k.windowStart).toISOString(), k.groupHash,
  ].join('|');
  let nOrfaos = 0;
  if (n > 0) {
  // A ORDEM destas duas leituras é o que fecha a corrida, e ela é o inverso
  // da intuição: o LIVRO primeiro, os estados DEPOIS. Uma chave só vira
  // candidata a órfã se estava no livro na primeira leitura E continuava sem
  // estado na segunda — e como o produto cria o estado ANTES da contribuição,
  // uma chave revivida no intervalo aparece em `vivas` e é poupada. Lendo os
  // estados primeiro, um revive que commitasse entre as duas leituras seria
  // julgado por uma foto obsoleta e teria o livro apagado: contagem viva
  // destruída, com o contador materializado ainda exibindo o total cheio —
  // falso negativo silencioso, o pior modo de falha deste motor.
  const doLivro = await db.run(
    SELECT.distinct.from(AGGREGATE_CONTRIBUTIONS)
      .columns('matrix_ID', 'rule_ID', 'windowStart', 'groupHash')
  );
  const vivas = new Set((await db.run(
    SELECT.from(AGGREGATE_STATES).columns('matrix_ID', 'rule_ID', 'windowStart', 'groupHash')
  )).map(chaveTexto));
  for (const chave of doLivro) {
    if (vivas.has(chaveTexto(chave))) continue;
    // Re-qualificação no statement, como nas fases 1 e 2: entre a leitura dos
    // estados e este DELETE ainda cabe um revive, e a contribuição dele é
    // mais nova que o início do fecho. Sem esta cláusula, a autocura de
    // órfãos levaria junto a contagem que acabou de nascer.
    const r = await db.run(DELETE.from(AGGREGATE_CONTRIBUTIONS).where({
      matrix_ID: chave.matrix_ID, rule_ID: chave.rule_ID,
      windowStart: chave.windowStart, groupHash: chave.groupHash,
      recordedAt: { '<': inicioDoFecho },
    }));
    nOrfaos += linhasAfetadas(r);
  }
  }
  if (n || nOrfaos) {
    logger.info?.(`[classifier] source=${sourceId} estados de agregação expurgados=${n} (sem atividade desde ${cutoffInatividade})`
      + (nOrfaos ? `, contribuições do livro removidas=${nOrfaos}` : ''));
  }
  return { n, nOrfaos };
}

/**
 * Classifica os eventos pendentes de uma fonte.
 *
 * @param {object} db conexão no contexto do tenant
 * @param {object} opts { cds, sourceId, batch, now, logger }
 * @returns {Promise<{scanned:number, matched:number, suppressed:number, matrices:number, rules:number, skippedByType:number}>}
 */
async function classifyPending(db, {
  cds, sourceId, tenant, batch = DEFAULT_BATCH, now = Date.now(), logger = LOG,
  // Tipo do conector DESTA fonte, quando o chamador já o resolveu — é o caminho
  // do scan, que tem o tipo em escopo desde a resolução da destination
  // (ADR-0023), sem SELECT. Ausente, `loadEligibleMatrices` cai na coluna
  // `Sources.connectorType`; ausentes as duas, o tipo é desconhecido e tudo é
  // avaliado (na dúvida, avalia).
  connectorType = null,
} = {}) {
  const { SELECT, INSERT, UPDATE, UPSERT, DELETE } = cds.ql;
  const stats = { scanned: 0, matched: 0, suppressed: 0, matrices: 0, rules: 0, skippedByType: 0 };

  // Exclusão mútua por fonte (ADR-0036 r.3) — OTIMIZAÇÃO: quem não adquire
  // PULA a fonte (não espera, não falha), porque o detentor cobre os mesmos
  // pendentes. Sem lease adquirível, classifica-se assim mesmo: a exatidão da
  // contagem é do livro, nunca do lease.
  const lease = await adquirirLease(cds, tenant, sourceId, logger);
  if (!lease.ok) {
    stats.skippedByLease = true;
    logger.info?.(`[classifier] source=${sourceId} pulada — ${lease.motivo}`);
    return stats;
  }
  try {

    // `stats` vai como parâmetro para receber `skippedByType` de dentro: somar
    // `m.skippedByType` sobre o retorno perderia as matrizes que o filtro zerou,
    // que são exatamente as que o número precisa nomear.
    const matrices = await loadEligibleMatrices(db, cds, sourceId, logger, connectorType, stats);
    stats.matrices = matrices.length;
    for (const m of matrices) {
      stats.rules += m.entries.length;
    }

    // SEM MATRIZ ELEGÍVEL, NÃO SE CLASSIFICA — o evento espera quem o avalie.
    //
    // Decisão do operador em 2026-08-11 (DT-CTX-ATIVACAO-CLASSIFICACAO-01,
    // caminho "b" dos três oferecidos). O que acontecia antes: o assistente cria
    // a fonte no passo 1 e isso dispara a varredura NA HORA; a matriz só é
    // ativada no passo 5. Fechando a varredura nesse intervalo, o classificador
    // rodava sem ninguém para avaliar, marcava `classifiedAt` em todos os eventos
    // e eles saíam PARA SEMPRE do predicado de pendentes — o resumo do wizard
    // dizia "N eventos analisados, 0 achados" com tudo certo, e a primeira
    // impressão do produto era "não detecta nada".
    //
    // O adiamento vale SÓ para "não existe matriz ativa e publicada no tenant" —
    // não para "existem, mas nenhuma cobre esta fonte". A diferença decide se o
    // evento tem prospecto de avaliador:
    //
    //   • nenhuma matriz ativa  → estado TRANSITÓRIO do onboarding. Ativar é o
    //     passo seguinte do assistente, e adiar preserva os eventos para ele.
    //   • fora de escopo / snapshot sem regra aplicável → CONFIGURAÇÃO deliberada.
    //     Existe ecossistema de avaliação e esta fonte foi excluída dele; adiar
    //     acumularia pendentes para sempre, sem nada que os viesse resolver. Aqui
    //     marcar continua certo, e é o que TC-M10b e TC-F5-1c guardam.
    //
    // O custo aceito do adiamento: eventos acumulam enquanto o cliente não ativa
    // nada, e a primeira ativação avalia o acumulado inteiro — que é o desejado
    // (nada se perde). O volume de NOTIFICAÇÃO não acompanha o de achados: o
    // cooldown por (regra, matriz, fonte) transforma a repetição em `SUPPRESSED`
    // e a entrega é por digest. O que a retenção apagar antes da ativação, apagou.
    if (!matrices.length && !(await hasAnyActiveMatrix(db, cds))) {
      stats.deferred = true;
      logger.info?.(
        `[classifier] source=${sourceId} nenhuma matriz ativa no tenant — classificação ADIADA `
        + `(eventos seguem pendentes até a primeira ativação)`
      );
      // O fecho por inatividade roda MESMO no ramo deferido (A68). Retornar
      // antes dele deixava `AggregateStates` e `AggregateContributions` sem
      // apagador justamente no caso que o critério do fecho diz alcançar —
      // matriz desativada —, e a entidade é ISENTA de retenção: ninguém mais
      // passaria por ali. A classificação continua adiada; só a limpeza roda.
      const cutoffInatividade = new Date(now - MAX_WINDOW_MINUTES * 60_000 - AGGREGATE_PURGE_SLACK_MS).toISOString();
      await fecharAgregadosInativos(db, cds, {
        sourceId, cutoffInatividade, cds_now: new Date(now).toISOString(), logger,
      });
      return stats;
    }

    const cds_now = new Date(now).toISOString();

    // Cooldown vivo em memória durante a execução: dois eventos da mesma regra no
    // MESMO lote precisam respeitar a janela que o primeiro acabou de armar. Uma
    // leitura só, da fonte inteira — a fonte é fixa nesta execução.
    //
    // A chave carrega a MATRIZ: a mesma regra em duas matrizes tem duas janelas
    // independentes, porque tem dois públicos. Sem isso, a matriz que classificasse
    // primeiro suprimiria o achado da outra (defeito medido em 2026-08-08).
    //
    // DUAS tabelas, um livro só: a legada (sem atributos) e a por atributos
    // (master E2). Quem decide de qual a entrada se serve é a política efetiva,
    // no laço adiante — aqui só se carrega o que existe.
    const ledger = new SuppressionLedger();
    for (const row of await db.run(
      SELECT.from(COOLDOWNS).columns('rule_ID', 'matrix_ID', 'suppressUntil').where({ source_ID: sourceId })
    )) {
      ledger.load(
        ledgerKey(row.matrix_ID, row.rule_ID),
        row.suppressUntil ? new Date(row.suppressUntil).getTime() : 0
      );
    }
    // Por atributos, SÓ as vigentes: vencida é indistinguível de ausente para
    // este leitor, e é isso que deixa a varredura de retenção apagá-las sem
    // coordenação nenhuma com a classificação (PLAN E2 §3.2).
    for (const row of await db.run(
      SELECT.from(SUPPRESSIONS).columns('rule_ID', 'matrix_ID', 'attributeHash', 'suppressUntil')
        .where({ source_ID: sourceId, suppressUntil: { '>': cds_now } })
    )) {
      ledger.load(
        ledgerKey(row.matrix_ID, row.rule_ID, row.attributeHash),
        new Date(row.suppressUntil).getTime()
      );
    }

    // ── Contagem de agregação: exactly-once por evento (ADR-0036) ─────────────
    //
    // NÃO existe cache de contador aqui, e a ausência é a decisão. O total que
    // decide o limiar é a CONTAGEM DO LIVRO (`AggregateContributions`), lido do
    // banco a cada apresentação enquanto a janela não disparou — nunca o contador
    // materializado em `AggregateStates`, que é leitura de conveniência.
    //
    // Três invariantes que sustentam isso, cada um com mutação que o prova:
    //
    //  • ARBITRAGEM POR ESCRITA — contar é inserir a linha `(matriz, regra,
    //    evento)`; a PK decide quem conta. Violação significa "este evento já
    //    contou", e o efeito não se repete. É a mesma arbitragem do disparo único
    //    e do dedupe de `Findings`, agora valendo por evento: o SELECT de
    //    pendentes não reserva nada, e duas execuções concorrentes na mesma fonte
    //    (são quatro os chamadores possíveis) apresentam o MESMO evento sem que
    //    isso infle o total.
    //
    //  • SERIALIZAÇÃO PELO ESTADO — o `UPDATE count += 1` na linha do grupo é
    //    obrigatório como ESCRITA, ainda que o valor seja display: o row-lock
    //    ordena as transações concorrentes do grupo, e sem ele duas delas leriam
    //    o livro sem enxergar a contribuição não-confirmada da outra — uma rajada
    //    repartida entre execuções poderia não disparar nunca.
    //
    //  • DECISÃO POR TRAVESSIA — o livro só cresce, de um em um, então
    //    `total >= alvo` prova que o valor exato FOI atingido. Igualdade estrita
    //    emudeceria a janela sempre que um evento se intercalasse entre um
    //    disparo interrompido e a sua retomada.
    //
    // Contribuição jamais se desfaz: ela registra um fato verdadeiro (o evento
    // contou). A única reversão do desenho é a marca de disparo cujo achado não
    // nasceu, desfeita no `catch` do evento — e a retomada reavalia o limiar na
    // apresentação seguinte, inclusive quando ela é uma duplicata.

    // Expurgo por INATIVIDADE (`lastEventAt`), nunca por idade da janela: a
    // janela é do EVENTO e o corte seria do relógio do processo, então replay de
    // arquivo e backlog de onboarding (eventos legitimamente antigos) teriam o
    // estado apagado no mesmo fecho que o criou — contador zerado a cada
    // execução e `fired` perdido, fazendo a mesma janela alarmar de novo.
    const cutoffInatividade = new Date(now - MAX_WINDOW_MINUTES * 60_000 - AGGREGATE_PURGE_SLACK_MS).toISOString();

    for (;;) {
      const pending = await db.run(
        SELECT.from(EVENTS).columns('ID', 'normalized', 'occurredAt')
          .where({ source_ID: sourceId, classifiedAt: null })
          .limit(batch)
      );
      if (!pending.length) break;

      for (const event of pending) {
        stats.scanned++;
        let normalized;
        try {
          normalized = JSON.parse(event.normalized);
        } catch {
          // Evento ilegível não trava o estágio nem volta amanhã: marca e segue.
          await db.run(UPDATE(EVENTS).set({ classifiedAt: cds_now }).where({ ID: event.ID, classifiedAt: null }));
          continue;
        }

        // Disparos marcados por ESTE evento e ainda sem achado correspondente —
        // a ÚNICA reversão do desenho (ADR-0036 r.2). A contagem nunca entra
        // aqui: contribuição registra um fato verdadeiro (o evento contou) e não
        // se desfaz; a retentativa reapresenta o evento, a unicidade do livro
        // impede a recontagem, e a decisão por travessia retoma o disparo.
        const disparosPendentes = [];
        try {
          for (const matrix of matrices) {
            // A travessia — quem casa e quando a vez acaba — é a MESMA que a
            // simulação de matriz usa (`matrices.matchesOf`). Duas cópias dela
            // divergiriam na primeira correção, e a simulação passaria a mentir
            // sobre o que o motor faria.
            for (const entry of matchesOf(matrix.entries, matrix.firstMatchWins, normalized)) {
              // Disparo já marcado no banco e ainda sem achado correspondente.
              let disparouAqui = false;

              // ── REGRA DE AGREGAÇÃO (ADR-0035) ──────────────────────────────
              // `test` só disse que o evento é MATERIAL. O que decide achado aqui
              // é o contador da janela cruzar o limiar — e quem arbitra o disparo
              // é o banco, nunca este processo.
              if (entry.predicate.kind === 'aggregate') {
                const agg = entry.predicate.aggregate;
                const windowMs = parseWindow(agg.window);
                // Os cinco ramos de exceção deste bloco saíam por `continue`
                // puro, e a regra SEGUINTE da matriz avaliava o mesmo evento —
                // contra o invariante que este arquivo declara ("material conta
                // como match para a ordem") e que os vizinhos cumprem (A67).
                // O evento foi consumido como material: o `when` casou. Que ele
                // não tenha CONTADO é outra história, e não devolve a vez.
                if (!windowMs) { if (matrix.firstMatchWins) break; continue; }   // já recusado na escrita; defesa em profundidade

                let windowStartIso;
                try {
                  windowStartIso = new Date(janelaDe(event.occurredAt, windowMs)).toISOString();
                } catch (e) {
                  logger.warn?.(`[classifier] evento ${event.ID} sem instante utilizável para agregação: ${e.message}`);
                  if (matrix.firstMatchWins) break;
                  continue;
                }
                const groupHash = chaveDoGrupo(normalized, agg.groupBy);
                const pk = {
                  matrix_ID: matrix.matrixId, rule_ID: entry.rule_ID,
                  windowStart: windowStartIso, groupHash,
                };

                // ── 1. Garantir a linha da janela/grupo ────────────────────────
                // INSERT-or-existe: a corrida entre duas execuções que veem a linha
                // ausente é resolvida pela UNIQUE (a perdedora só segue adiante).
                let linha = await db.run(
                  SELECT.one.from(AGGREGATE_STATES).columns('count', 'distinctJson', 'fired').where(pk)
                );
                if (!linha) {
                  try {
                    await db.run(INSERT.into(AGGREGATE_STATES).entries({
                      ...pk, count: 0, distinctJson: null, fired: false, lastEventAt: cds_now,
                    }));
                  } catch (e) {
                    if (!isUniqueViolation(e)) throw e;   // outra execução criou primeiro
                  }
                  linha = await db.run(
                    SELECT.one.from(AGGREGATE_STATES).columns('count', 'distinctJson', 'fired').where(pk)
                  );
                  // sumiu sob nós (expurgo concorrente): próximo evento reabre.
                  // Material consumido não devolve a vez (A67).
                  if (!linha) { if (matrix.firstMatchWins) break; continue; }
                }

                // ── 2. Contabilizar: o LIVRO arbitra (ADR-0036 r.1) ────────────
                // Contar é inserir a linha `(matriz, regra, evento)`. Quem insere
                // conta; violação de unicidade significa "este evento já contou"
                // e o efeito não se repete — mas a apresentação repetida SEGUE
                // para a decisão, porque pode ser a retomada de um disparo
                // interrompido antes de o achado nascer.
                let valorAtual;
                if (agg.metric === 'distinctCount') {
                  const bruto = normalized[agg.distinctField];
                  // Valor ausente não entra no conjunto, mas o evento foi
                  // consumido como material: a ordem encerra igual (A67).
                  if (bruto === undefined || bruto === null || bruto === '') { if (matrix.firstMatchWins) break; continue; }
                  const serializado = JSON.stringify(bruto);

                  // Merge por COMPARE-AND-SWAP, nunca reescrita do conjunto lido.
                  // Reescrever apagaria o que outra execução gravou entre a leitura
                  // e a escrita (lost update), e a releitura seguinte mediria o
                  // próprio estrago — o total do banco deixaria de ser árbitro
                  // justamente no caminho que a ADR-0035 r.5 protege. O UPDATE só
                  // vale se a linha ainda estiver como a enxergamos; perdida a
                  // corrida, relê e refaz sobre o valor novo. A métrica `count`
                  // não precisa disto porque o `+=` soma DENTRO do banco.
                  //
                  // O token do CAS é `count`, NÃO o próprio `distinctJson`: em
                  // HANA a coluna é NCLOB, e comparar NCLOB é erro de banco
                  // ("Cannot compare NCLOB and NCLOB" — medido no DEV em
                  // 2026-08-21, com a suíte SQLite verde). `count` é inteiro,
                  // comparável em qualquer dialeto, sobe UMA vez por valor novo
                  // aceito (para regra de distintos ele É o tamanho do conjunto)
                  // e todo escritor da linha o move — inclusive a compensação.
                  let vistoJson = linha.distinctJson ?? null;
                  let vistoCount = linha.count ?? 0;
                  let veredito = 'perdeu';
                  let tamanhoConjunto = 0;
                  for (let tentativa = 0; tentativa <= DISTINCT_CAS_RETRIES; tentativa++) {
                    let distintos;
                    try { distintos = new Set(vistoJson ? JSON.parse(vistoJson) : []); }
                    catch {
                      // Conteúdo ilegível reinicia (fail-soft) — mas NUNCA em
                      // silêncio (A75). Reiniciar o conjunto é perder o livro de
                      // distintos daquela janela: o contador volta do zero e o
                      // limiar é reavaliado sobre uma base que não é a que a
                      // regra descreve. Se acontece, alguém precisa saber.
                      distintos = new Set();
                      logger.warn?.(`[classifier] regra ${entry.rule_ID} grupo ${pk.groupHash}: conjunto de distintos ILEGÍVEL na janela ${pk.windowStart} — reiniciado (o contador recomeça do zero)`);
                    }
                    if (distintos.has(serializado)) { tamanhoConjunto = distintos.size; veredito = 'repetido'; break; }
                    if (distintos.size >= DISTINCT_HARD_CAP) { tamanhoConjunto = distintos.size; veredito = 'teto'; break; }
                    distintos.add(serializado);
                    const gravou = await db.run(UPDATE(AGGREGATE_STATES)
                      // `count` É o tamanho do conjunto para regra de distintos
                      // (invariante declarado acima). Gravar `vistoCount + 1`
                      // divergia justamente quando o conjunto tinha sido
                      // reiniciado: o token do CAS passava a descrever um
                      // conjunto que não existe, e o total que decide o limiar
                      // deixava de ser o do banco (A75).
                      .set({ distinctJson: JSON.stringify([...distintos]), count: distintos.size, lastEventAt: cds_now })
                      .where({ ...pk, count: vistoCount }));
                    if (linhasAfetadas(gravou) === 1) {
                      if (distintos.size === DISTINCT_WARN + 1) {
                        logger.warn?.(`[classifier] regra ${entry.rule_ID}: mais de ${DISTINCT_WARN} valores distintos no mesmo grupo — provável campo de alta cardinalidade em distinctField`);
                      }
                      tamanhoConjunto = distintos.size;
                      veredito = 'contou';
                      break;
                    }
                    const relida = await db.run(SELECT.one.from(AGGREGATE_STATES).columns('count', 'distinctJson').where(pk));
                    if (!relida) { veredito = 'sumiu'; break; }   // expurgo concorrente
                    vistoJson = relida.distinctJson ?? null;
                    vistoCount = relida.count ?? 0;
                  }
                  if (veredito === 'teto') {
                    logger.warn?.(`[classifier] regra ${entry.rule_ID}: conjunto de distintos no teto (${DISTINCT_HARD_CAP}) — valor descartado`);
                  } else if (veredito === 'perdeu') {
                    logger.warn?.(`[classifier] regra ${entry.rule_ID}: conjunto de distintos em corrida persistente (${DISTINCT_CAS_RETRIES} tentativas) — valor não contabilizado nesta passagem`);
                  }
                  // Teto, corrida persistente e expurgo concorrente não contam e
                  // não decidem. `repetido` SEGUE: o valor já está no conjunto,
                  // mas esta apresentação pode ser a retomada de um disparo
                  // interrompido — e o conjunto é idempotente por construção.
                  if (veredito !== 'contou' && veredito !== 'repetido') { if (matrix.firstMatchWins) break; continue; }

                  // Livro para regra de distintos: evidência de quais eventos
                  // compuseram o grupo e dedupe de reapresentação. O total que
                  // decide continua sendo o TAMANHO DO CONJUNTO lido de
                  // `AggregateStates.distinctJson` e atualizado por CAS; o
                  // livro registra eventos, não fornece o limiar (ADR-0036 r.2).
                  await registrarContribuicao(db, cds, pk, event.ID);
                  valorAtual = tamanhoConjunto;
                } else {
                  // Arbitragem por escrita: quem insere conta. Já-contado não
                  // repete o efeito, mas segue para a decisão (retomada).
                  const contou = await registrarContribuicao(db, cds, pk, event.ID);
                  if (contou) {
                    // PONTO DE SERIALIZAÇÃO (ADR-0036 r.2): o valor é display, a
                    // ESCRITA é obrigatória — o row-lock ordena as transações
                    // concorrentes do grupo, e sem ela cada uma leria o livro sem
                    // enxergar a contribuição não-confirmada da outra.
                    await db.run(UPDATE(AGGREGATE_STATES)
                      .set({ count: { '+=': 1 }, lastEventAt: cds_now }).where(pk));
                  }
                  // Janela já disparada não consulta o livro (ADR-0036: depois do
                  // disparo, custo zero). O árbitro final continua sendo o UPDATE
                  // condicional adiante, para o caso de outra execução ter
                  // disparado entre a leitura desta linha e agora.
                  if (linha.fired) {
                    if (matrix.firstMatchWins) break;
                    continue;
                  }
                  valorAtual = await contarLivro(db, cds, pk);
                }

                // ── 3. Decidir por TRAVESSIA sobre o total do livro ────────────
                // `eq` lê-se como "a contagem PASSOU pelo valor exato", não como
                // "está nele agora": o livro cresce de um em um e nunca encolhe,
                // então um evento intercalado entre um disparo interrompido e a
                // sua retomada não pode emudecer a janela (ADR-0036 r.2).
                if (!cruzouPorTravessia(valorAtual, agg.threshold)) {
                  if (matrix.firstMatchWins) break;   // material conta como match para a ordem
                  continue;
                }

                // ── 4. DISPARO ÚNICO: o vencedor é quem marca a linha ──────────
                const disparo = await db.run(
                  UPDATE(AGGREGATE_STATES).set({ fired: true }).where({ ...pk, fired: false })
                );
                if (linhasAfetadas(disparo) === 0) {
                  // Já disparado (por esta execução ou por outra): NÃO emite achado.
                  if (matrix.firstMatchWins) break;
                  continue;
                }
                stats.aggregateFires = (stats.aggregateFires ?? 0) + 1;
                // Marcar como disparado ANTES de o achado existir queimaria a janela
                // se a inserção falhasse: nenhuma execução futura conseguiria emitir
                // o achado (o `fired` já estaria lá, e o UPDATE condicional recusaria
                // toda tentativa seguinte). Por isso o achado entra sob COMPENSAÇÃO.
                disparosPendentes.push(pk);
                disparouAqui = true;
              }

              // Chave da política EFETIVA (master E2): com atributos, o hash da
              // combinação de valores entra na chave e dois atores distintos não
              // se silenciam; sem atributos, a chave legada de sempre. É o único
              // ponto do código que escolhe entre as duas tabelas, e a escolha
              // vem de `effectiveSuppressionKeyFields` — nunca de um teste ad hoc.
              const fields = effectiveSuppressionKeyFields(entry);
              const attributeHash = fields.length ? attributeHashOf(normalized, fields) : '';
              const ckey = ledgerKey(matrix.matrixId, entry.rule_ID, attributeHash);
              const suppressed = ledger.isSuppressed(ckey, now);
              const notifiable = effectiveNotify(entry);

              let inserted = true;
              try {
                await db.run(INSERT.into(FINDINGS).entries({
                  ID: cds.utils.uuid(),
                  event_ID: event.ID,
                  rule_ID: entry.rule_ID,
                  matrix_ID: matrix.matrixId,
                  versionNo: entry.versionNo,
                  criticality: effectiveCriticality(entry),
                  status: suppressed ? 'SUPPRESSED' : 'NEW',
                  detectedAt: cds_now,
                }));
                if (disparouAqui) disparosPendentes.pop();   // achado existe: disparo consumado
              } catch (e) {
                if (isUniqueViolation(e)) {
                  // Achado JÁ existe (execução anterior): nada a compensar — o
                  // disparo está consumado, não pendente.
                  inserted = false;
                  if (disparouAqui) disparosPendentes.pop();
                } else {
                  // Falha real: quem compensa é o `catch` do EVENTO — ele desfaz o
                  // disparo E a contagem, que é o par indivisível.
                  throw e;
                }
              }

              if (inserted) {
                if (suppressed) {
                  stats.suppressed++;
                } else {
                  stats.matched++;
                  // Só o achado NOTIFICÁVEL arma/renova a janela: supressão existe
                  // para não repetir AVISO, e regra que não avisa não tem o que
                  // silenciar. Achado já existente (dedup) também não re-arma —
                  // reprocessar não pode esticar a janela.
                  if (notifiable) {
                    const nextUntil = ledger.arm(ckey, now, effectiveCooldownMinutes(entry));
                    const suppressUntil = new Date(nextUntil).toISOString();
                    const chave = { rule_ID: entry.rule_ID, source_ID: sourceId, matrix_ID: matrix.matrixId };
                    // UPSERT por PK nas duas tabelas: é ele que fecha a corrida
                    // com a varredura de retenção (rearmada antes, o predicado do
                    // DELETE não a alcança; rearmada depois, o UPSERT insere de
                    // novo) e é o mesmo statement provado em produção na legada.
                    await db.run(attributeHash
                      ? UPSERT.into(SUPPRESSIONS).entries({ ...chave, attributeHash, suppressUntil })
                      : UPSERT.into(COOLDOWNS).entries({ ...chave, suppressUntil }));
                  }
                }
              }

              // `firstMatchWins` é POR MATRIZ (as outras seguem avaliando) e vale
              // sobre o MATCH, não sobre a inserção: reprocessar um evento já
              // classificado tem que parar no mesmo vínculo, senão a segunda
              // execução criaria um achado que a primeira nunca criou.
              if (matrix.firstMatchWins) break;
            }
          }

          // Marca DEPOIS dos achados: crash no meio deixa o evento pendente, e a
          // UNIQUE de `Findings` torna o reprocesso inofensivo.
          await db.run(UPDATE(EVENTS).set({ classifiedAt: cds_now }).where({ ID: event.ID, classifiedAt: null }));
        } catch (e) {
          // O evento continua PENDENTE (a marca acima não chegou a rodar) e será
          // reapresentado. Desfazer o DISPARO é obrigatório — marca sem achado
          // queimaria a janela para sempre, porque o UPDATE condicional recusaria
          // toda tentativa seguinte. A CONTAGEM não se desfaz: o evento contou de
          // fato, o livro impede que ele conte de novo, e a travessia garante que
          // a reapresentação ainda encontre o limiar cruzado.
          for (const pk of disparosPendentes) {
            try {
              await db.run(UPDATE(AGGREGATE_STATES).set({ fired: false }).where({ ...pk, fired: true }));
              stats.aggregateFires = Math.max(0, (stats.aggregateFires ?? 1) - 1);
            } catch (eComp) {
              logger.error?.(`[classifier] REVERSÃO FALHOU: janela permanece marcada como disparada sem achado — ${eComp.message}`);
            }
          }
          if (disparosPendentes.length) {
            logger.warn?.(`[classifier] evento ${event.ID}: ${disparosPendentes.length} disparo(s) desfeito(s) para nova tentativa — ${e.message}`);
          }
          throw e;
        }
      }

      // Lote fechado: renova a posse (ADR-0036 r.3). ANTES do `break`, e a
      // ordem importa — depois dele, a renovação só rodaria quando houvesse
      // outro lote, isto é, nunca no caso comum. Execução longa sem renovar
      // perde a fonte no meio e o trabalho volta a ser duplicado justamente no
      // volume alto. Perder a posse NÃO aborta nada: a exatidão é do livro, só
      // se para de renovar.
      if (lease.holder) {
        const manteve = await renovarLease(cds, tenant, sourceId, lease.holder, logger);
        if (!manteve) lease.holder = null;
      }

      if (pending.length < batch) break;
    }

    // Fecho do estado morto por inatividade — a função existe porque o ramo
    // deferido também precisa passar por aqui (A68).
    await fecharAgregadosInativos(db, cds, { sourceId, cutoffInatividade, cds_now, logger });

    if (stats.scanned) {
      logger.info?.(
        `[classifier] source=${sourceId} matrices=${stats.matrices} rules=${stats.rules} `
        + `classified=${stats.scanned} matched=${stats.matched} suppressed=${stats.suppressed}`
        + (stats.aggregateFires ? ` aggregateFires=${stats.aggregateFires}` : '')
      );
    }
    return stats;

  } finally {
    await liberarLease(cds, tenant, sourceId, lease.holder, logger);
  }
}

module.exports = { classifyPending, loadEligibleMatrices, hasAnyActiveMatrix,};
