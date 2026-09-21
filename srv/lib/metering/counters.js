'use strict';

/**
 * counters.js — a primitiva de contador da plataforma (ADR-0040): UPSERT em
 * `ConsumptionCounters` por (period, metric, dimension), com guard otimista.
 *
 * Veio de `srv/lib/extract/exporter.js` (F6), onde nasceu como contador do
 * export e virou dono, por acidente, do contador de TODA a plataforma — quatro
 * módulos sem relação com extração o importavam de lá. Aqui ela tem UM
 * chamador: o `flush` de `./index.js`. Nenhum executor, política ou handler a
 * chama (TC-MET-10 é proibitivo).
 *
 * Mecânica inalterada: SELECT → INSERT com catch de UNIQUE → UPDATE condicional
 * por `value` (sem `value` na condição, duas execuções simultâneas leriam o
 * mesmo valor e uma sobrescreveria a outra). Esgotar as tentativas registra
 * warn e devolve `false`: quem chama devolve as unidades ao acumulador — perda
 * de contagem é sempre a favor do cliente (r.7), duplicação nunca.
 */

const { affectedRows } = require('../job-queue');
const { isUniqueViolation } = require('../errors');

const COUNTERS = 'mav.context.ConsumptionCounters';

/**
 * Soma `delta` ao contador `(period, metric, dimension)`.
 *
 * @param {object} db transação do TENANT (o flush a abre — `cds.tx({ tenant })`)
 * @param {object} cds o módulo `@sap/cds` (para `cds.ql`)
 * @param {object} args `{ period, metric, dimension = '', delta, logger, attempts = 5 }`
 * @returns {Promise<boolean>} `true` somou; `false` esgotou as tentativas (concorrência)
 */
async function bumpCounter(db, cds, { period, metric, dimension = '', delta, logger, attempts = 5 }) {
  if (!delta) return true;
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const key = { period, metric, dimension: String(dimension ?? '') };
  for (let i = 0; i < attempts; i++) {
    const row = await db.run(SELECT.one.from(COUNTERS).columns('value').where(key));
    if (!row) {
      try {
        await db.run(INSERT.into(COUNTERS).entries({ ...key, value: delta }));
        return true;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        continue;   // outra transação criou a linha entre o SELECT e o INSERT
      }
    }
    // `Number` antes do guard: Integer64 pode chegar como string/BigInt do
    // adaptador, e comparar texto com coluna numérica não é portável.
    const current = Number(row.value ?? 0);
    const res = await db.run(UPDATE(COUNTERS).set({ value: current + delta }).where({ ...key, value: current }));
    if (affectedRows(res, logger) === 1) return true;
  }
  logger?.warn?.(`[metering] contador '${metric}/${key.dimension}' de ${period} não pôde ser somado (+${delta}) — concorrência`);
  return false;
}

module.exports = { bumpCounter };
