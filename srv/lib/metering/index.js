'use strict';

/**
 * metering — o ÚNICO escritor de `ConsumptionCounters` (ADR-0040).
 *
 * `emit` é síncrono e sem I/O: acumula em memória por
 * (period, tenant, metric, dimension). `flush` persiste por tenant em
 * `cds.tx({tenant})` PRÓPRIA (r.7) — nunca dentro da transação do trabalho
 * apurado. Falha no flush devolve as unidades ao acumulador com WARN; crash
 * perde no máximo METER_FLUSH_MS de contagem, sempre a favor do cliente.
 *
 * Quem chama `emit`: as três fronteiras (`srv/worker/loop.js` — job e
 * política; `./channel.js` — canal) e os emissores de quantidade declarada
 * (observador do audit-log em `srv/service.js`, espelho `aiTokens` em
 * `srv/lib/ai/metering.js`). Nenhum executor, política ou handler escreve
 * contador — TC-MET-10 é proibitivo.
 *
 * A chave do acumulador inclui o `period` no instante do emit: contagem de
 * 23:59:59 flushada às 00:00:03 cai no mês certo.
 */

const cds = require('@sap/cds');
const { readPositiveIntEnv } = require('../destinations');
const { bumpCounter } = require('./counters');

const LOG = cds.log('metering');

/** Janela máxima de contagem perdida em crash (ms) — registro em ENVIRONMENT_PARAMS.md. */
const FLUSH_MS = readPositiveIntEnv('METER_FLUSH_MS', 5000);
const SEP = ' ';
const pending = new Map();          // `${period}${SEP}${tenant}${SEP}${metric}${SEP}${dimension}` → units
let timer = null;
let flushing = null;                // promise do flush em curso (start/stop não sobrepõem)

const periodOf = (ms) => new Date(ms).toISOString().slice(0, 7);

/**
 * Acumula `units` para (tenant, metric, dimension) no período de `nowMs`.
 * Sem tenant não é volume de cliente (boot, probe de plataforma): descartado.
 *
 * @returns {boolean} `true` acumulou; `false` descartou (sem tenant/métrica, units ≤ 0)
 */
function emit({ tenant, metric, dimension = '', units, nowMs = Date.now() }) {
  if (!tenant || typeof metric !== 'string' || !metric) return false;
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return false;
  const key = [periodOf(nowMs), tenant, metric, String(dimension ?? '')].join(SEP);
  pending.set(key, (pending.get(key) || 0) + n);
  return true;
}

/**
 * Persiste o acumulador: uma transação por tenant. Linha que não pôde ser
 * somada (concorrência esgotada) ou tenant cuja transação falhou voltam ao
 * acumulador para o próximo flush — nunca somam duas vezes.
 *
 * @param {object} [opts] `withTenant(tenant, fn)` injetável (teste); `logger`
 */
async function flush({ withTenant = (t, fn) => cds.tx({ tenant: t }, (tx) => fn(tx)), logger = LOG } = {}) {
  if (flushing) return flushing;
  flushing = (async () => {
    const lote = [...pending.entries()];
    pending.clear();
    const porTenant = new Map();
    for (const [key, units] of lote) {
      const [period, tenant, metric, dimension] = key.split(SEP);
      if (!porTenant.has(tenant)) porTenant.set(tenant, []);
      porTenant.get(tenant).push({ key, period, metric, dimension, units });
    }
    for (const [tenant, linhas] of porTenant) {
      try {
        await withTenant(tenant, async (tx) => {
          for (const l of linhas) {
            const ok = await bumpCounter(tx, cds, { period: l.period, metric: l.metric, dimension: l.dimension, delta: l.units, logger });
            if (!ok) pending.set(l.key, (pending.get(l.key) || 0) + l.units);   // concorrência esgotada: tenta no próximo flush
          }
        });
      } catch (e) {
        for (const l of linhas) pending.set(l.key, (pending.get(l.key) || 0) + l.units);
        logger.warn?.(`[metering] flush do tenant ${tenant} falhou (${e.message}) — ${linhas.length} linha(s) voltam ao acumulador`);
      }
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

/** Liga o flush periódico (boot do `srv` e do worker). Idempotente. */
function start({ intervalMs = FLUSH_MS, logger = LOG } = {}) {
  if (timer) return;
  timer = setInterval(() => { flush({ logger }).catch((e) => logger.warn?.(`[metering] flush periódico: ${e.message}`)); }, intervalMs);
  timer.unref?.();
}

/** Shutdown: para o relógio e faz o flush final (SIGTERM do worker). */
async function stop(opts) {
  if (timer) { clearInterval(timer); timer = null; }
  await flush(opts);
}

/** Só para teste: esvazia o acumulador. */
function _reset() { pending.clear(); }
/** Só para teste: foto do acumulador. */
function _pending() { return new Map(pending); }

module.exports = { emit, flush, start, stop, _reset, _pending };
