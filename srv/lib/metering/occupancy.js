'use strict';

/**
 * occupancy.js — ocupação por amostra diária (ADR-0040 r.3): registros × dias
 * por entidade retida, política `usage-sampler` do worker.
 *
 * Dado retido custa todo dia em que está retido; uma contagem feita só na
 * escrita cobra o primeiro dia e esquece os demais. A amostra conta, uma vez
 * por dia UTC, quantas linhas cada entidade de `RETENTION_OWNED` tem — o MESMO
 * mapa que governa o expurgo: entidade que entra no expurgo entra na amostra,
 * sem lista paralela (os contadores e a própria `UsageSamples` também entram;
 * cardinalidade de dezenas, custo nulo, e a regra não abre exceção).
 *
 * A UNIQUE de `UsageSamples.day` ARBITRA: o INSERT que perde devolve
 * `skipped`, nunca soma. Sem coluna de estado, sem "último dia amostrado" em
 * memória — um restart do worker não produz dupla contagem, e um tenant sem
 * tick no dia (worker parado) perde a amostra a favor do cliente.
 */

const { isUniqueViolation } = require('../errors');
const metering = require('./index');

const SAMPLES = 'mav.context.UsageSamples';

/**
 * Um tick da política para UM tenant (roda dentro do `withTenant` do worker).
 *
 * @param {object} db transação do tenant
 * @param {object} ctx `{ tenant, logger, now }` — o ctx que `policyTick` entrega
 * @param {object} [deps] `cds` e `owned` injetáveis (teste)
 * @returns {Promise<{skipped: string}|{day: string, amostra: Record<string, number>}>}
 */
async function sample(db, { tenant, logger, now = Date.now() }, { cds = require('@sap/cds'), owned = require('../retention').RETENTION_OWNED } = {}) {
  const { INSERT, SELECT } = cds.ql;
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    await db.run(INSERT.into(SAMPLES).entries({ day, sampledAt: new Date(now).toISOString() }));
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // O INSERT perdeu: o dia já foi amostrado. `sampledAt` é o leitor de
    // diagnóstico da linha — diz QUANDO, para o operador distinguir "já rodou
    // hoje" de "rodou às 00:00:03 e o worker reiniciou".
    const existente = await db.run(SELECT.one.from(SAMPLES).columns('sampledAt').where({ day }));
    return { skipped: `amostra de ${day} já existe`, sampledAt: existente?.sampledAt ?? existente?.SAMPLEDAT ?? null };
  }
  const amostra = {};
  for (const entity of Object.keys(owned)) {
    const row = await db.run(SELECT.one.from(entity).columns('count(*) as total'));
    // Leitura defensiva de caixa: o HANA devolve o alias em MAIÚSCULAS quando
    // ele não vem entre aspas (pitfalls §3.1).
    const total = Number(row?.total ?? row?.TOTAL ?? 0);
    amostra[entity] = total;
    metering.emit({ tenant, metric: 'recordDays', dimension: entity, units: total, nowMs: now });
  }
  logger?.info?.(`[metering] amostra de ocupação ${day}: ${Object.keys(amostra).length} entidade(s)`);
  return { day, amostra };
}

module.exports = { sample };
