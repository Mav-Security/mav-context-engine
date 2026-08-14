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
const {
  parseSnapshot,
  compareBindings,
  effectiveCriticality,
  effectiveNotify,
  effectiveCooldownMinutes,
} = require('./matrices');

const EVENTS = 'mav.context.Events';
const RULES = 'mav.context.Rules';
const RULE_MATRICES = 'mav.context.RuleMatrices';
const MATRIX_RULES = 'mav.context.MatrixRules';
const MATRIX_VERSIONS = 'mav.context.MatrixVersions';
const MATRIX_SOURCES = 'mav.context.MatrixSources';
const FINDINGS = 'mav.context.Findings';
const COOLDOWNS = 'mav.context.CooldownStates';

/** Lote por volta do laço — janela grande não vira uma query gigante. */
const DEFAULT_BATCH = 500;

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

async function loadEligibleMatrices(db, cds, sourceId, logger = console) {
  const { SELECT } = cds.ql;

  // `firstMatchWins` NÃO entra neste SELECT: ele é CONTEÚDO (viaja em
  // `MatrixVersions`, é congelado no publish e abre rascunho quando editado) e
  // não está na lista de liveness do ADR-0024 §3.1. Lido da linha viva, ligá-lo
  // em RASCUNHO calaria todas as regras menos a de menor `sortOrder`, sem
  // publicação nenhuma e sem mexer no `publishedVersion` que a auditoria ancora.
  const active = await db.run(
    SELECT.from(RULE_MATRICES)
      .columns('ID', 'name', 'publishedVersion')
      .where({ active: true })
  );
  // Dormência filtrada em JS, e não com `publishedVersion != null` no CQN: a
  // tabela é pequena (unidades de matrizes) e a semântica de `!=` com NULL varia
  // por dialeto — aqui ela é o critério de "não avalia nada", caro demais para
  // depender de tradução.
  const matrices = active.filter((m) => m.publishedVersion !== null && m.publishedVersion !== undefined);
  if (!matrices.length) return [];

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
  if (!inScope.length) return [];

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
  if (!loaded.length) return [];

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

      const predicate = compilePinned(compiled, entry.definition, logger, `matriz ${matrix.name ?? matrix.ID} / regra ${entry.ruleKey ?? entry.rule_ID}`);
      if (!predicate) continue;
      entries.push({ ...entry, predicate });
    }
    if (!entries.length) continue;
    out.push({
      matrixId: matrix.ID,
      name: matrix.name,
      // Do SNAPSHOT, nunca da linha viva — ver o SELECT das matrizes acima.
      firstMatchWins: version.firstMatchWins === true,
      version: matrix.publishedVersion,
      entries,
    });
  }
  return out;
}

/**
 * Classifica os eventos pendentes de uma fonte.
 *
 * @param {object} db conexão no contexto do tenant
 * @param {object} opts { cds, sourceId, batch, now, logger }
 * @returns {Promise<{scanned:number, matched:number, suppressed:number, matrices:number, rules:number}>}
 */
async function classifyPending(db, { cds, sourceId, batch = DEFAULT_BATCH, now = Date.now(), logger = console } = {}) {
  const { SELECT, INSERT, UPDATE, UPSERT } = cds.ql;
  const stats = { scanned: 0, matched: 0, suppressed: 0, matrices: 0, rules: 0 };

  const matrices = await loadEligibleMatrices(db, cds, sourceId, logger);
  stats.matrices = matrices.length;
  for (const m of matrices) stats.rules += m.entries.length;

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
    return stats;
  }

  // Cooldown vivo em memória durante a execução: dois eventos da mesma regra no
  // MESMO lote precisam respeitar a janela que o primeiro acabou de armar. Uma
  // leitura só, da fonte inteira — a fonte é fixa nesta execução.
  //
  // A chave carrega a MATRIZ: a mesma regra em duas matrizes tem duas janelas
  // independentes, porque tem dois públicos. Sem isso, a matriz que classificasse
  // primeiro suprimiria o achado da outra (defeito medido em 2026-08-08).
  const cooldownKey = (ruleId, matrixId) => `${matrixId}#${ruleId}`;
  const cooldownUntil = new Map();
  for (const row of await db.run(
    SELECT.from(COOLDOWNS).columns('rule_ID', 'matrix_ID', 'suppressUntil').where({ source_ID: sourceId })
  )) {
    cooldownUntil.set(
      cooldownKey(row.rule_ID, row.matrix_ID),
      row.suppressUntil ? new Date(row.suppressUntil).getTime() : 0
    );
  }
  const cds_now = new Date(now).toISOString();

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

      for (const matrix of matrices) {
        for (const entry of matrix.entries) {
          if (!entry.predicate.test(normalized)) continue;

          const ckey = cooldownKey(entry.rule_ID, matrix.matrixId);
          const until = cooldownUntil.get(ckey) ?? 0;
          const suppressed = until > now;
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
          } catch (e) {
            if (!isUniqueViolation(e)) throw e;
            inserted = false;   // já classificado por execução anterior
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
                const nextUntil = now + effectiveCooldownMinutes(entry) * 60_000;
                cooldownUntil.set(ckey, nextUntil);
                await db.run(UPSERT.into(COOLDOWNS).entries({
                  rule_ID: entry.rule_ID,
                  source_ID: sourceId,
                  matrix_ID: matrix.matrixId,
                  suppressUntil: new Date(nextUntil).toISOString(),
                }));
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
    }

    if (pending.length < batch) break;
  }

  if (stats.scanned) {
    logger.info?.(
      `[classifier] source=${sourceId} matrices=${stats.matrices} rules=${stats.rules} `
      + `classified=${stats.scanned} matched=${stats.matched} suppressed=${stats.suppressed}`
    );
  }
  return stats;
}

module.exports = { classifyPending, loadEligibleMatrices, hasAnyActiveMatrix, DEFAULT_BATCH };
