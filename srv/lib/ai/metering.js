'use strict';

/**
 * metering.js — medição de consumo de IA por tenant (ADR-0011 r.4: token
 * medido desde a PRIMEIRA entrega, em contador próprio, separado do consumo
 * de plataforma) + gate de teto.
 *
 * Duas escritas síncronas no FECHO de cada chamada, antes de `orchestrate`
 * devolver a resposta. Essa escolha custa latência e conexão; falha de medição
 * gera WARN e não derruba o turno:
 *   a) linha RICA em `AiConsumptionCounters` (period, operation, model) —
 *      upsert com retry otimista, molde EXATO do `bumpCounter` da F8a
 *      (`srv/lib/extract/exporter.js`): SELECT → INSERT com catch de UNIQUE →
 *      UPDATE condicional arbitrado por `affectedRows === 1`;
 *   b) espelho mensal `aiTokens` em `ConsumptionCounters` via o PRÓPRIO
 *      `bumpCounter` — é o que liga a fundação ao extrato da F8b sem mudar
 *      uma linha de `credit.js` (o peso `1/1000` está armado em
 *      `credit-weights.js` desde a F8b, com o comentário "emissor: IA-F0").
 *
 * Gate de teto (`checkBudget`): knob `AI_MONTHLY_TOKEN_CAP` do registry
 * fechado, lido pelo MESMO molde do `capOf` de `credit.js` (listTenantSettings
 * do provider + `clampSetting`); plataforma indisponível ⇒ warn + default do
 * registry (0 = sem teto) — leitura é fail-safe como nos readers; a RECUSA só
 * acontece com teto configurado e medido.
 *
 * Sem SQL cru (lição L5): tudo por cds.ql; a soma do mês é feita em JS sobre
 * as linhas do período — a cardinalidade é (operações × modelos), dezenas no
 * pior caso, e um SUM de dialeto não paga a própria complexidade aqui.
 */

const { isUniqueViolation } = require('../errors');
const { affectedRows } = require('../job-queue');
// A apuração da PLATAFORMA (ADR-0040): o espelho `aiTokens` é quantidade
// declarada, emitida em memória — o flush do módulo é quem grava o contador.
const plataforma = require('../metering');
const { clampSetting } = require('../tenant-settings-registry');

const cds = require('@sap/cds');
const LOG = cds.log('metering');

const AI_COUNTERS = 'mav.context.AiConsumptionCounters';
const KNOB = 'AI_MONTHLY_TOKEN_CAP';
const ATTEMPTS = 5;

/** 'YYYY-MM' UTC — mesma derivação de período da F8a (relógio, nunca literal). */
function currentPeriod(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 7);
}

// Leitor de plataforma resolvido preguiçosamente (molde de credit.js:47-52) —
// injetável para a suíte.
let _reader = null;
function platformReader() {
  if (!_reader) {
    const { createPlatformReader } = require('../platform-reader');
    _reader = createPlatformReader({ logger: LOG });
  }
  return _reader;
}
/** Hook de teste: substitui o leitor de plataforma. null = volta ao real. */
function _setPlatformReader(r) { _reader = r; }

/**
 * Registra o consumo de UMA chamada: linha rica + espelho mensal.
 * Falha aqui é problema de quem chama decidir (o cliente de orchestration a
 * engole com warn — a resposta nunca é derrubada por contador).
 */
async function record(db, cds, { tenant, operation, group, model, usage, logger = LOG, nowMs = Date.now() }) {
  const period = currentPeriod(nowMs);
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const key = { period, operation, model };
  const delta = {
    calls: 1,
    promptTokens: Number(usage.promptTokens) || 0,
    completionTokens: Number(usage.completionTokens) || 0,
    totalTokens: Number(usage.totalTokens) || 0,
  };

  let done = false;
  for (let i = 0; i < ATTEMPTS && !done; i++) {
    const row = await db.run(SELECT.one.from(AI_COUNTERS)
      .columns('calls', 'promptTokens', 'completionTokens', 'totalTokens').where(key));
    if (!row) {
      try {
        await db.run(INSERT.into(AI_COUNTERS).entries({
          ...key, operationGroup: group, ...delta,
        }));
        done = true;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        continue;   // outra transação criou a linha entre o SELECT e o INSERT
      }
    } else {
      // `Number` antes da soma: Integer64 pode chegar como string/BigInt do
      // adaptador (mesma nota do bumpCounter da F8a). O ÁRBITRO da corrida é
      // `calls` — estritamente monotônico (+1 em TODA escrita), então o WHERE
      // condicional discrimina qualquer escrita concorrente mesmo com delta de
      // tokens 0 (achado da revisão adversarial: guardar só totalTokens
      // degenerava em lost update quando o total não mudava).
      const atualCalls = Number(row.calls ?? 0);
      const res = await db.run(UPDATE(AI_COUNTERS).set({
        calls: atualCalls + 1,
        promptTokens: Number(row.promptTokens ?? 0) + delta.promptTokens,
        completionTokens: Number(row.completionTokens ?? 0) + delta.completionTokens,
        totalTokens: Number(row.totalTokens ?? 0) + delta.totalTokens,
      }).where({ ...key, calls: atualCalls }));
      done = affectedRows(res, logger) === 1;
    }
  }
  if (!done) {
    logger.warn?.(`[ai] linha rica de ${period}/${operation}/${model} não pôde ser somada — concorrência`);
  }

  // Espelho mensal — o emissor que o extrato da F8b espera. Sem tenant não é
  // volume de cliente e o `emit` descarta (a linha rica acima já foi gravada
  // na transação do chamador, que é por tenant).
  if (!plataforma.emit({ tenant, metric: 'aiTokens', units: delta.totalTokens, nowMs })) {
    if (delta.totalTokens > 0) logger.warn?.(`[ai] espelho aiTokens de ${period} não emitido — sem tenant no ctx`);
  }
  return done;
}

/** Total de tokens do período (JS-sum sobre as linhas — ver cabeçalho). */
async function usedThisMonth(db, cds, { period = currentPeriod() } = {}) {
  const { SELECT } = cds.ql;
  const rows = await db.run(SELECT.from(AI_COUNTERS).columns('totalTokens').where({ period }));
  return (rows || []).reduce((s, r) => s + (Number(r.totalTokens) || 0), 0);
}

/**
 * Gate de teto — roda ANTES de qualquer chamada (a ordem é vigiada por
 * mutação: gate depois do HTTP é defeito, não estilo).
 * @returns {Promise<{exhausted: boolean, cap: number, used: number}>}
 */
async function checkBudget(db, cds, { tenant, plan, logger = LOG } = {}) {
  let raw;
  try {
    const rows = await platformReader().listTenantSettings(tenant);
    raw = (rows || []).find((r) => r.paramName === KNOB)?.paramValue;
  } catch (e) {
    logger.warn?.(`[ai] teto do tenant indisponível (${e.message}) — usando default do registry`);
  }
  // O TIER é o do tenant, não o literal (A55). O cabeçalho deste arquivo invoca
  // `capOf` (`srv/lib/credit.js`) como molde, e lá o plano real é passado.
  // Clampar pelo FREE dá ao assinante de plano pago a faixa do gratuito no dia
  // em que um tier definir este knob — e o erro seria silencioso, porque hoje
  // nenhum tier o define e os dois caminhos dão o mesmo número.
  // O chamador que já resolveu o plano o passa; quem não passou, resolve aqui
  // pela MESMA fonte das guardas (`limitsFor`), com fallback honesto: plano que
  // não resolve cai no default do registry, nunca num tier inventado.
  let tier = plan;
  if (!tier) {
    try { ({ plan: tier } = await require('../tenant-plan').limitsFor(tenant, { logger })); }
    catch (e) { logger.warn?.(`[ai] plano do tenant indisponível (${e.message}) — teto pelo default do registry`); }
  }
  const cap = clampSetting(KNOB, raw, tier, logger);
  if (!cap) return { exhausted: false, cap: 0, used: 0 };   // 0 = sem teto (zeroDisables)
  const used = await usedThisMonth(db, cds, {});
  return { exhausted: used >= cap, cap, used };
}

module.exports = {
  record,
  checkBudget,
  AI_COUNTERS,
  _setPlatformReader,
};
