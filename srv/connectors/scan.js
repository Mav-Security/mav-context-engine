'use strict';

/**
 * scan.js — executor do kind `SCAN` + a POLÍTICA do kind (scheduleNext no
 * fecho e recovery periódico). Vive AQUI — no "service" que enfileira — e
 * nunca na lib de fila nem no worker (ADR-0016 §4): fila e worker continuam
 * sem saber o que é SCAN.
 *
 * Fluxo do executor (PLAN_CTX_INGESTAO §4.4):
 *   Source → destination (contrato MAV.*, ponto único) → janela por watermark
 *   (P3) → leitura paginada sob orçamento (P4/L7) → normalize (vocabulário
 *   canônico) → INSERT `Events` com dedupe ESTRUTURAL (UNIQUE do banco;
 *   violação esperada = duplicata de overlap, conta e segue) → fecho grava
 *   watermark (guard anti-retrocesso) e agenda o próximo job.
 *
 * Invariantes que os testes provam por mutação (PROMPT ETAPA 6):
 *   M1  watermark NUNCA retrocede (guard no UPDATE);
 *   M2  página lida = página paga (consume ANTES da requisição);
 *   M3  scheduleNext/recovery não duplicam job vivo (predicado sem
 *       QUEUED/RUNNING da fonte).
 */

const cds = require('@sap/cds');
const queue = require('../lib/job-queue');
const { affectedRows } = require('../lib/job-queue');
const destinations = require('../lib/destinations');
const { READERS } = require('./readers');
const { normalize } = require('./normalize');
const classifier = require('../lib/classifier');
// F8a — metering de plataforma. Mesmo incrementador do exporter e do archive:
// contador é UM só, com uma implementação só (retry otimista lá dentro).
const { bumpCounter } = require('../lib/extract/exporter');
const {
  isUniqueViolation, sourceBudgetExhausted, asError, entityNotFoundById, connectorNotAvailable,
} = require('../lib/errors');
// Guarda R4 (ROTEIRO §4.5c): require próprio para manter a inserção PURA — a
// linha de destructuring acima não é reescrita (prova aditiva da F4d).
const { connectorTypeChanged } = require('../lib/errors');

const { SELECT, UPDATE, INSERT } = cds.ql;

const SOURCES = 'mav.context.Sources';
const EVENTS = 'mav.context.Events';
const RAW_STAGING = 'mav.context.RawStaging';
const JOBS = 'mav.context.Jobs';

/** Capacidade do refill (páginas/hora). A coluna `apiBudgetTokens` é o CONTADOR
 *  vivo; a capacidade de reposição é global por env — capacidade POR FONTE só
 *  quando houver consumidor (invariante 11; finding F4 do PROMPT). */
const BUDGET_CAPACITY = destinations.readPositiveIntEnv('SOURCE_BUDGET_PAGES_PER_HOUR', 120);
const REFILL_MS = 3600_000;

// Dependências injetáveis: o teste de integração troca leitor/resolvedor sem
// tocar rede (PROMPT ETAPA 6). Produção usa os defaults.
const defaultDeps = {
  // O ctx do job entra na assinatura porque a destination de FONTE vive na
  // subaccount do assinante (ADR-0023): sem `ctx.subdomain` a resolução falha
  // TIPADA em vez de cair na do provider.
  resolve: (name, type, ctx) => destinations.resolveSourceDestination(name, type, { subdomain: ctx?.subdomain }),
  readers: READERS,
  normalize,
  enqueue: (db, job) => queue.enqueue(db, job),
  classify: (db, opts) => classifier.classifyPending(db, opts),
  // F8b — fator de degradação por crédito (ADR-0011 §4: espaça, nunca para).
  // Lazy require: credit.js puxa credit-weights e o registry, e o scan é
  // carregado por suítes que não querem esse grafo inteiro no boot.
  degradeFactorFor: (tenant, nowMs) => require('../lib/credit').degradeFactorFor(tenant, nowMs),
};

/**
 * Orçamento em memória com persistência otimista por página.
 * `consume` lança `source_budget_exhausted` ao esgotar — o job falha com retry
 * SEM gravar watermark (a janela inteira re-executa após o refill; P4).
 */
function makeBudget({ db, sourceId, tokens, logger }) {
  let remaining = Number(tokens);
  let consumed = 0;
  // Último valor que ESTE processo gravou (ou leu no início) — é o que o guard
  // otimista espera encontrar na linha. Rastreado explicitamente em vez de
  // derivado de `remaining + 1`: derivar assumiria consumo unitário e quebraria
  // em silêncio se algum chamador pagar mais de uma página por vez.
  let persisted = remaining;
  return {
    get remaining() { return remaining; },
    get consumed() { return consumed; },
    consume(n = 1) {
      if (remaining < n) throw asError(sourceBudgetExhausted(consumed));
      remaining -= n;
      consumed += n;
    },
    /** Persiste o contador com guard otimista (estilo claim da F3). 0 linhas =
     *  corrida com outro escritor — loga e segue: o contador EM MEMÓRIA continua
     *  impondo o teto desta execução (proteção não vira corrupção). */
    async persist() {
      if (remaining === persisted) return;
      const res = await db.run(
        UPDATE(SOURCES).set({ apiBudgetTokens: remaining })
          .where({ ID: sourceId, apiBudgetTokens: persisted })
      );
      if (affectedRows(res, logger) === 1) {
        persisted = remaining;
      } else {
        logger.warn?.(`[scan] guard de orçamento não casou (fonte ${sourceId}) — contador em memória segue valendo`);
      }
    },
  };
}

/** Refill integral quando vencido (guard temporal idempotente). Devolve os
 *  tokens vigentes após a operação. */
async function refillIfDue(db, source, nowMs, logger) {
  const due = !source.apiBudgetRefillAt || new Date(source.apiBudgetRefillAt).getTime() <= nowMs;
  if (!due) return Number(source.apiBudgetTokens ?? 0);
  const res = await db.run(
    UPDATE(SOURCES).set({
      apiBudgetTokens: BUDGET_CAPACITY,
      apiBudgetRefillAt: new Date(nowMs + REFILL_MS).toISOString(),
    }).where(
      source.apiBudgetRefillAt
        ? { ID: source.ID, apiBudgetRefillAt: source.apiBudgetRefillAt }
        : { ID: source.ID, apiBudgetRefillAt: null }
    )
  );
  if (affectedRows(res, logger) === 1) return BUDGET_CAPACITY;
  // Outro escritor refillou entre a leitura e o UPDATE — releitura resolve.
  const fresh = await db.run(SELECT.one.from(SOURCES).columns('apiBudgetTokens').where({ ID: source.ID }));
  return Number(fresh?.apiBudgetTokens ?? 0);
}

/** Janela por watermark (P3): 1ª execução = lookback; seguintes = watermark −
 *  overlap; nunca no futuro. */
function computeWindow(source, nowMs) {
  const overlapMs = Number(source.scanOverlapMinutes ?? 5) * 60_000;
  const lookbackMs = Number(source.scanLookbackMinutes ?? 1440) * 60_000;
  const fromMs = source.scanWatermarkTo
    ? new Date(source.scanWatermarkTo).getTime() - overlapMs
    : nowMs - lookbackMs;
  return {
    windowFrom: new Date(Math.min(fromMs, nowMs)).toISOString(),
    windowTo: new Date(nowMs).toISOString(),
  };
}

/**
 * Executor do kind SCAN — contrato do registry (`srv/worker/executors.js`):
 * `async (job, ctx)`; lançar sinaliza falha (a fila decide retry/terminal).
 */
async function executor(job, ctx, overrides) {
  // Merge com os defaults: chamador (teste) que substitui só o leitor não fica
  // sem `classify`/`enqueue`. Substituição parcial é o uso normal — exigir o
  // objeto inteiro transformaria cada dependência nova numa quebra de contrato.
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, logger = console } = ctx;
  const nowMs = Date.now();

  const source = await db.run(SELECT.one.from(SOURCES).where({ ID: job.source }));
  if (!source) throw asError(entityNotFoundById('Source', job.source));
  if (!source.enabled) {
    logger.info?.(`[scan] fonte ${source.ID} desabilitada — no-op`);
    return;
  }

  // O tipo vem da DESTINATION (`MAV.connectorType` — ADR-0023), não de um
  // literal aqui: por isso o `expectedType` vai nulo. A guarda passa a ser
  // pertencer ao registry — fonte nova só precisa de entrada em `readers.js`,
  // sem editar este executor (OCP).
  const { connectorType, destination } = await deps.resolve(source.destinationName, null, ctx);
  const reader = deps.readers[connectorType];
  if (!reader) throw asError(connectorNotAvailable(connectorType));

  // GUARDA R4 (ROTEIRO §4.5c — pré-condição registrada do 2º leitor): o tipo
  // que escreveu o watermark é o único que pode continuar escrevendo. Trocar
  // `MAV.connectorType` na destination sob fonte em uso aplicaria o cursor de
  // uma API à outra e pularia eventos sem avisar. Com UM leitor a troca já
  // caía em `connector_not_available`; com dois, ela despacharia outro leitor
  // em silêncio — por isso a guarda entra junto do 2º leitor, não antes.
  // Recusa ANTES de qualquer página: nada é lido nem gravado.
  if (source.connectorType && source.connectorType !== connectorType) {
    throw asError(connectorTypeChanged(source.ID, source.connectorType, connectorType));
  }
  // A ESCRITA do pin não mora aqui: ela vai junto do watermark, no fecho —
  // ver o bloco de fecho. Pinar antes de ler daria vínculo a uma varredura que
  // ainda pode falhar sem gravar nada, e encheria a coluna no exato momento em
  // que o TC-PORT-15 precisa dela vazia para provar que a classificação recebe
  // o tipo da DESTINATION, não da coluna.

  const { windowFrom, windowTo } = computeWindow(source, nowMs);
  // Janela na LINHA do job (telemetria/reprocesso) — escrita com fencing: a
  // linha é nossa só enquanto lockedBy/status disserem isso (disciplina F3).
  await db.run(
    UPDATE(JOBS).set({ windowFrom, windowTo })
      .where({ ID: job.ID, lockedBy: job.owner, status: 'RUNNING' })
  );

  const tokens = await refillIfDue(db, source, nowMs, logger);
  const budget = makeBudget({ db, sourceId: source.ID, tokens, logger });

  // STREAMING por página: cada página paga é normalizada e persistida ANTES
  // da próxima requisição — orçamento estourado no meio deixa o que já entrou
  // (a UNIQUE absorve na re-execução — P4) e janela grande não estoura heap.
  let inserted = 0;
  let deduped = 0;
  const { pages, total } = await reader.readWindow({
    destination,
    windowFrom,
    windowTo,
    budget: {
      consume: (n) => budget.consume(n),
    },
    onPage: async ({ items }) => {
      for (const raw of items) {
        const evt = deps.normalize(connectorType, raw);
        const eventId = cds.utils.uuid();
        try {
          await db.run(INSERT.into(EVENTS).entries({
            ID: eventId,
            source_ID: source.ID,
            nativeEventId: evt.nativeEventId,
            payloadHash: evt.payloadHash,
            occurredAt: evt.occurredAt,
            actorId: evt.actorId,
            normalized: evt.normalized,
          }));
          inserted++;
          // F6b — captura do RAW na MESMA passada (master §4.6a): `Events` só
          // guarda o normalizado, e o cru não é reconstituível depois. Falha
          // aqui PROPAGA (o job re-executa): capturar "quase sempre" quebraria
          // o archive-before-purge em silêncio. Duplicata (`deduped`) não grava
          // staging — o RAW daquela linha entrou quando ela nasceu.
          await db.run(INSERT.into(RAW_STAGING).entries({
            event_ID: eventId,
            source_ID: source.ID,
            occurredAt: evt.occurredAt,
            raw: JSON.stringify(raw),
            capturedAt: new Date(nowMs).toISOString(),
          }));
        } catch (e) {
          if (isUniqueViolation(e)) { deduped++; continue; }   // duplicata de overlap — esperada (L3)
          throw e;
        }
      }
      await budget.persist();
    },
    logger,
  });

  // CLASSIFICAÇÃO (F5) — estágio idempotente sobre `classifiedAt IS NULL`,
  // ANTES do watermark: a janela só "fecha" com a classificação em dia. Falha
  // aqui derruba o job (retry da fila) sem avançar o watermark, e os eventos
  // já inseridos são reclassificados sem duplicar (UNIQUE de Findings).
  // `connectorType` viaja para a classificação porque AQUI ele já está
  // resolvido da destination (ADR-0023), alguns passos acima: passá-lo evita o
  // SELECT que o classificador faria, e é a via mais direta no caminho quente.
  // Ele NÃO é a única via — a coluna `Sources.connectorType` responde por quem
  // não passa o parâmetro (watchdog, replay), porque o pin logo abaixo a grava
  // no fecho da primeira varredura bem-sucedida.
  const classified = await deps.classify(db, { cds, sourceId: source.ID, tenant: ctx.tenant, now: nowMs, logger, connectorType });

  // Fecho: watermark avança, NUNCA retrocede (guard — mutação M1). Escrito
  // ANTES do scheduleNext: cadeia quebrada aqui é exatamente o que o recovery
  // repara em <= 10 min.
  await db.run(
    UPDATE(SOURCES).set({ scanWatermarkTo: windowTo })
      .where`ID = ${source.ID} and ( scanWatermarkTo < ${windowTo} or scanWatermarkTo is null )`
  );

  // GUARDA R4 — a ESCRITA do pin, ao lado do watermark que ela protege: "o
  // tipo que escreveu o watermark é o único que pode continuar escrevendo".
  // Só depois de uma varredura que de fato gravou: varredura que falhou no
  // meio (orçamento, HTTP) não vincula a fonte a nada. O predicado
  // `connectorType: null` torna o UPDATE idempotente e à prova de corrida —
  // dois workers na mesma fonte, um só grava, e a comparação lá em cima é
  // quem recusa a divergência antes de qualquer leitura.
  if (!source.connectorType) {
    await db.run(UPDATE(SOURCES).set({ connectorType }).where({ ID: source.ID, connectorType: null }));
  }

  // F8b — degradação por crédito SÓ neste call site (o do fecho): recovery e
  // primeira-varredura agendam imediato e ficam intactos. Fator 1 sem
  // informação (cache vazio, tenant FREE, plataforma fora) — fail-open.
  const fatorCredito = deps.degradeFactorFor?.(ctx.tenant, nowMs) ?? 1;
  if (fatorCredito > 1) {
    logger.warn?.(`[scan] cadência degradada por crédito (fator ${fatorCredito}) — fonte ${source.ID}; coleta e notificação seguem`);
  }
  await scheduleNext(db, source, nowMs, deps, logger, job.ID, fatorCredito);

  // MEDIÇÃO (F8a) — quantidade física, nunca preço: peso e conversão em crédito
  // são da F8b (ADR-0021). `inserted`, e não `total`: duplicata deduplicada não
  // é evento ingerido, e cobrá-la seria cobrar pelo overlap que o próprio
  // produto escolhe fazer. Depois do fecho e fora do caminho crítico: falha de
  // contador não pode derrubar uma varredura que já gravou tudo.
  const periodo = new Date(nowMs).toISOString().slice(0, 7);
  try {
    await bumpCounter(db, cds, { period: periodo, metric: 'scanRuns', delta: 1, logger });
    if (inserted > 0) {
      await bumpCounter(db, cds, { period: periodo, metric: 'ingestedEvents', delta: inserted, logger });
    }
  } catch (e) {
    logger.warn?.(`[scan] contadores de consumo não atualizados (${e.message}) — a varredura foi concluída`);
  }

  logger.info?.(
    `[scan] source=${source.ID} connector=${connectorType} window=[${windowFrom} → ${windowTo}] pages=${pages} ` +
    `records=${total} inserted=${inserted} deduped=${deduped} budget=${budget.remaining} ` +
    `classified=${classified.scanned} matched=${classified.matched} suppressed=${classified.suppressed} ` +
    `skippedByType=${classified.skippedByType ?? 0}`
  );
}

/**
 * Job SCAN vivo (QUEUED|RUNNING) da fonte? — predicado anti-duplicação (M3).
 * `excludeJobId` tira da conta o job EM EXECUÇÃO: o fecho roda antes do
 * `complete()` da fila, então a própria linha ainda está RUNNING — sem a
 * exclusão o scheduleNext NUNCA agendaria (defeito pego por TC-F4-4).
 */
async function hasLiveScanJob(db, sourceId, excludeJobId) {
  const where = { kind: 'SCAN', source_ID: sourceId, status: { in: ['QUEUED', 'RUNNING'] } };
  if (excludeJobId) where.ID = { '!=': excludeJobId };
  const row = await db.run(SELECT.one.from(JOBS).columns('ID').where(where));
  return Boolean(row);
}

/**
 * POLÍTICA — fecho agenda o próximo SCAN da fonte em `now + scanEveryMinutes`.
 * Linha NOVA, nunca regrava terminal; não insere se já há OUTRO job vivo.
 */
async function scheduleNext(db, source, nowMs, overrides, logger = console, currentJobId = undefined, fator = 1) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  if (await hasLiveScanJob(db, source.ID, currentJobId)) return { scheduled: 0 };
  // `fator` ≥ 1 (F8b): saldo esgotado ESPAÇA a próxima varredura — nunca a
  // suprime. `Math.max` blinda contra fator < 1 vindo de env adulterada:
  // crédito jamais ACELERA cadência por cima do que o cliente configurou.
  const scheduledAt = nowMs + Number(source.scanEveryMinutes ?? 60) * 60_000 * Math.max(1, Number(fator) || 1);
  await deps.enqueue(db, { kind: 'SCAN', source: source.ID, scheduledAt });
  logger.info?.(`[scan] próximo SCAN da fonte ${source.ID} agendado para ${new Date(scheduledAt).toISOString()}`);
  return { scheduled: 1 };
}

/**
 * POLÍTICA — recovery (registrada no worker, tick de 10 min): fonte `enabled`
 * sem job SCAN vivo ganha job novo com `scheduledAt = now`. Alcança só cadeia
 * quebrada (crash entre watermark e INSERT, FAILED terminal, fonte recém-
 * habilitada) — o caminho comum é o scheduleNext (~0 s após o fecho).
 */
async function recovery(db, { logger = console, now = Date.now() } = {}, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  // SÓ fontes do regime PULL. Quem tem destination é quem o produto VAI LER;
  // fonte push (F4b) não tem uma — quem entrega é o broker do assinante — e
  // enfileirar SCAN para ela produz job que falha para sempre em retry com
  // `Destination 'null' does not exist`. Medido no DEV em 2026-08-19, no
  // primeiro tick depois da primeira fonte push existir.
  const sources = (await db.run(
    SELECT.from(SOURCES).columns('ID', 'destinationName')
      .where`enabled = ${true} and destinationName is not null`
  )) || [];
  let recovered = 0;
  for (const s of sources) {
    if (await hasLiveScanJob(db, s.ID)) continue;
    await deps.enqueue(db, { kind: 'SCAN', source: s.ID, scheduledAt: now });
    recovered++;
    logger.info?.(`[scan] recovery: fonte ${s.ID} sem job vivo — SCAN inserido`);
  }
  return { sources: sources.length, recovered };
}

// `hasLiveScanJob` é exportado para o hook de PRIMEIRO SCAN do service (F7):
// os três caminhos que criam job SCAN — scheduleNext (fecho), recovery (tick de
// 10 min) e o hook de criação de fonte — precisam compartilhar EXATAMENTE o
// mesmo predicado anti-duplicação. Reimplementá-lo no service faria os dois
// divergirem em silêncio, que é o defeito que este export existe para evitar.
module.exports = { executor, scheduleNext, recovery, hasLiveScanJob, computeWindow, makeBudget, refillIfDue, BUDGET_CAPACITY, defaultDeps };
