'use strict';

/**
 * ingest.js — executor do kind `INGEST`: onde a porta PUSH converge no MESMO
 * pipeline do pull (ADR-0017 decisão 2).
 *
 * O webhook (`push.js`) já validou origem, credencial e a forma do CloudEvent;
 * daqui em diante o caminho é literalmente o do `SCAN`, com as MESMAS peças:
 * `MAPPERS` para o modelo comum, INSERT com dedupe ESTRUTURAL pela UNIQUE de
 * `Events` e `classifyPending` no fecho.
 *
 * O que este executor NÃO tem, de propósito (e por quê):
 *   • **watermark** — push não tem janela: o broker entrega, e reprocessar uma
 *     "janela" não faz sentido quando não fomos nós que escolhemos o recorte;
 *   • **scheduleNext** — não há próximo ciclo a agendar; o próximo job nasce
 *     da próxima entrega;
 *   • **orçamento de páginas** — o custo aqui é por ITEM já recebido, não por
 *     requisição que nós fazemos. O teto é o de itens por job (`PUSH_MAX_EVENTS_PER_JOB`),
 *     e ele protege a memória do worker, não a API de terceiro.
 *
 * Dedupe do REPLAY: o broker reentrega em qualquer falha nossa, e é isso que
 * queremos (perder evento é pior). A UNIQUE `(source, nativeEventId,
 * payloadHash)` absorve — `nativeEventId` é o `ce.id` da ORIGEM, então a
 * reentrega colide com a primeira inserção em vez de duplicar.
 */

const cds = require('@sap/cds');
const destinations = require('../lib/destinations');
const { normalize } = require('./normalize');
const classifier = require('../lib/classifier');
const { isUniqueViolation, asError, entityNotFoundById } = require('../lib/errors');

const LOG = cds.log('ingest');

const { SELECT, INSERT } = cds.ql;

const SOURCES = 'mav.context.Sources';
const EVENTS = 'mav.context.Events';
const RAW_STAGING = 'mav.context.RawStaging';

/** Teto de itens processados por job — protege a memória do worker. */
const MAX_EVENTS_PER_JOB = destinations.readPositiveIntEnv('PUSH_MAX_EVENTS_PER_JOB', 500);

// Dependências injetáveis: a suíte troca normalize/classify sem tocar banco.
const defaultDeps = {
  normalize,
  classify: (db, opts) => classifier.classifyPending(db, opts),
};

/**
 * Executor do kind INGEST — contrato do registry (`srv/worker/executors.js`):
 * `async (job, ctx)`; lançar sinaliza falha (a fila decide retry/terminal).
 */
async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, logger = LOG } = ctx;
  const nowMs = Date.now();

  const source = await db.run(SELECT.one.from(SOURCES).columns('ID', 'enabled', 'connectorType').where({ ID: job.source }));
  if (!source) throw asError(entityNotFoundById('Source', job.source));
  if (!source.enabled) {
    // Fonte desligada ENTRE a aceitação e o processamento: o job morre no-op,
    // como no SCAN. O evento já aceito não é perdido em silêncio — ele
    // simplesmente não entra, e o webhook já recusa entregas novas com 409.
    logger.info?.(`[ingest] fonte ${source.ID} desabilitada — no-op`);
    return;
  }

  let payload;
  try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }
  const events = Array.isArray(payload.events) ? payload.events : [];
  if (!events.length) {
    logger.warn?.(`[ingest] job ${job.ID} sem eventos no payload — no-op`);
    return;
  }
  if (events.length > MAX_EVENTS_PER_JOB) {
    // Não truncar em silêncio: o job falha e a fila decide o retry. Truncar
    // entregaria "sucesso" tendo descartado evento — a mentira que o produto
    // inteiro existe para não contar.
    throw new Error(`[ingest] lote de ${events.length} eventos acima do teto ${MAX_EVENTS_PER_JOB} (PUSH_MAX_EVENTS_PER_JOB)`);
  }

  let inserted = 0;
  let deduped = 0;
  for (const ce of events) {
    const evt = deps.normalize(source.connectorType, ce);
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
      // F6b — o CloudEvent inteiro É o RAW da porta push; mesma disciplina do
      // SCAN: mesma passada, falha propaga, duplicata não regrava.
      await db.run(INSERT.into(RAW_STAGING).entries({
        event_ID: eventId,
        source_ID: source.ID,
        occurredAt: evt.occurredAt,
        raw: JSON.stringify(ce),
        capturedAt: new Date(nowMs).toISOString(),
      }));
    } catch (e) {
      if (isUniqueViolation(e)) { deduped++; continue; }   // replay do broker — esperado
      throw e;
    }
  }

  // Classificação (F5) — o MESMO estágio idempotente do pull, sobre
  // `classifiedAt IS NULL`. Falha aqui derruba o job (retry da fila) e os
  // eventos já inseridos são reclassificados sem duplicar (UNIQUE de Findings).
  const classified = await deps.classify(db, { cds, sourceId: source.ID, tenant: ctx.tenant, now: nowMs, logger });

  logger.info?.(
    `[ingest] source=${source.ID} connector=${source.connectorType} received=${events.length} ` +
    `inserted=${inserted} deduped=${deduped} ` +
    `classified=${classified?.scanned ?? 0} matched=${classified?.matched ?? 0} suppressed=${classified?.suppressed ?? 0}`
  );

  // MEDIÇÃO (ADR-0040 r.2) — o MESMO número que o SCAN declara: evento NOVO
  // (replay do broker deduplicado não conta). Rodou em produção desde a F4b sem
  // somar nada — a omissão que a apuração por fronteira existe para tornar
  // impossível: a fronteira grava isto só se o job concluir.
  return { usage: { ingestedEvents: inserted } };
}

module.exports = { executor,};
