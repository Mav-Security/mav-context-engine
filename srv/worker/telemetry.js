'use strict';

/**
 * telemetry.js — leitura agregada da fila e do backlog de classificação (PLAN E3).
 *
 * Só CQL (P3): SQL cru continua restrito a `job-queue.js`/`platform-reader.js`.
 * Só LEITURA (P5): observabilidade nunca escreve — a única saída é `stdout`.
 *
 * A métrica de backlog reusa o predicado do classificador (`classifiedAt IS NULL`)
 * e é PREPARAÇÃO da F4c (watchdog): nenhum finding sintético nasce aqui (P4).
 *
 * **Gate de matriz ativa (§3.3 do PLAN).** Tenant sem matriz ativa e publicada
 * tem backlog por DESENHO — o classificador adia de propósito e chama esse
 * estado de transitório do onboarding (`srv/lib/classifier.js`, bloco de
 * `classifyPending`). Warnar ali seria alarme perpétuo em todo assinante novo:
 * medido no DEV em 2026-08-14, 427 eventos pendentes desde 11/08 porque
 * nenhuma matriz está ativa. Por isso o snapshot carrega `hasActiveMatrix` e
 * quem despacha (`loop.telemetryTick`) passa idade `null` quando é pausa —
 * mesmo raciocínio do `paused` do `/health`: pausa deliberada não é falha.
 */

const cds = require('@sap/cds');
const { hasAnyActiveMatrix } = require('../lib/classifier');

const LOG = cds.log('telemetry');

const JOBS = 'mav.context.Jobs';
const EVENTS = 'mav.context.Events';

/**
 * Snapshot por tenant: jobs por kind+status, idade (s) do evento mais antigo
 * não classificado e se existe matriz ativa+publicada (gate do warn).
 *
 * @returns {Promise<{jobs: Array, oldestUnclassifiedAgeSeconds: number|null, hasActiveMatrix: boolean}>}
 */
async function collect(db, { now = Date.now() } = {}) {
  const { SELECT } = cds.ql;
  const jobs = await db.run(
    SELECT.from(JOBS).columns('kind', 'status', 'count(ID) as total').groupBy('kind', 'status')
  ) || [];
  const row = await db.run(
    SELECT.one.from(EVENTS).columns('min(occurredAt) as oldest').where({ classifiedAt: null })
  );
  // Leitura defensiva de caixa (lição F10/pitfall §3.1): alias quotado pelo CQL
  // com modelo carregado, mas o custo da guarda é zero e o do defeito foi um dia.
  const oldest = row?.oldest ?? row?.OLDEST ?? null;
  const oldestUnclassifiedAgeSeconds =
    oldest ? Math.max(0, Math.round((now - Date.parse(oldest)) / 1000)) : null;
  const hasActiveMatrix = await hasAnyActiveMatrix(db, cds);
  return { jobs, oldestUnclassifiedAgeSeconds, hasActiveMatrix };
}

/**
 * Sensor de backlog com cooldown de warn (molde conceitual: `usage-recorder` do
 * Sentinel — lá persistido por período; aqui em memória, `instances: 1` — §3.3).
 *
 * `observe` devolve `true` **apenas quando warnou** — é o contrato do TC-OBS-7.
 * Idade `null` (backlog vazio OU pausa por ausência de matriz ativa) e idade
 * abaixo do limiar limpam o estado: recuperar e estourar de novo warna na hora.
 */
function makeBacklogSensor({ warnSeconds = 1800, cooldownSeconds = 3600, logger = LOG, now = Date.now } = {}) {
  const lastWarnAt = new Map();   // tenantId → epoch ms do último warn
  return {
    observe(tenantId, ageSeconds) {
      if (ageSeconds == null || ageSeconds < warnSeconds) { lastWarnAt.delete(tenantId); return false; }
      const t = now();
      // `has` e não `?? 0`: com a sentinela numérica, "nunca warnou" vira
      // "warnou no epoch 0" e o PRIMEIRO warn é engolido sempre que o relógio
      // marcar menos que a janela de cooldown — silencioso em produção
      // (`Date.now()` é enorme) e reprodutível com relógio injetado (TC-OBS-7a).
      if (lastWarnAt.has(tenantId) && t - lastWarnAt.get(tenantId) < cooldownSeconds * 1000) return false;
      lastWarnAt.set(tenantId, t);
      logger.warn('[worker] unclassified_backlog', { tenant: tenantId, ageSeconds, warnSeconds });
      return true;
    },
  };
}

module.exports = { collect, makeBacklogSensor };
