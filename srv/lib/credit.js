'use strict';

/**
 * credit.js — o crédito como limitador de capacidade (F8b, ADR-0021).
 *
 * O que este módulo garante, em uma frase: **o saldo é sempre a conta refeita
 * na hora — e a falta dele espaça a varredura, nunca para o produto.**
 *
 * ══ AS TRÊS DECISÕES QUE SUSTENTAM O DESENHO (PLAN §3.2–§3.4) ══
 *   • **Derivado, nunca materializado.** Não existe coluna de saldo nem job de
 *     reconciliação: saldo = concessões vigentes − Σ(counters × pesos), com
 *     atribuição FIFO por expiração calculada por função PURA. Zero estado
 *     duplicado ⇒ zero corrida.
 *   • **Degradação espaça, nunca para** (ADR-0011 §4). Saldo esgotado (ou teto
 *     mensal do cliente atingido) multiplica o intervalo da PRÓXIMA varredura
 *     por `CREDIT_DEGRADE_FACTOR`. Nada aqui desabilita fonte, recusa push,
 *     suprime digest ou toca retenção/arquivo — TC-CRD-9 é proibitivo.
 *   • **Fail-open na incerteza.** Plataforma indisponível ⇒ fator 1 e extrato
 *     com `balance: null` + WARN. Degradar cliente pagante por defeito de
 *     infra é o dano que a decisão proíbe (mesma linha da F8a).
 *
 * ══ RETROATIVIDADE (PLAN §3.4) ══
 * Peso novo em release recalcula o extrato inteiro — `WEIGHTS_VERSION` sai em
 * toda resposta e é o rastro de "o saldo mudou num deploy".
 *
 * Tier GRATUITO opera sob COTA, não sob crédito (ADR-0021 d.2a): o extrato
 * responde `mode: 'QUOTA'` e o watch pula o tenant.
 */

const { readPositiveIntEnv } = require('./destinations');
const { WEIGHTS_VERSION, WEIGHTS, weightOf, debitOf, groupOf } = require('./credit-weights');

const cds = require('@sap/cds');
const LOG = cds.log('credit');

const DEGRADE_FACTOR = () => readPositiveIntEnv('CREDIT_DEGRADE_FACTOR', 4);
const WARN_PCT = () => readPositiveIntEnv('CREDIT_WARN_PCT', 20);
const STATUS_TTL_TICKS = () => readPositiveIntEnv('CREDIT_STATUS_TTL_TICKS', 2);
const POLICY_INTERVAL_MS = () => readPositiveIntEnv('WORKER_POLICY_INTERVAL_MS', 600000);

/**
 * Cache de status POR TENANT, em memória do worker (instância única por
 * desenho — mesmo regime do purge-sweep). Recalculável a cada tick; entrada
 * vencida ou ausente vale fator 1. NUNCA persistido: é derivado do derivado.
 * @type {Map<string, {factor: number, status: string, expiresAt: number}>}
 */
const statusCache = new Map();

// Leitor resolvido preguiçosamente (molde de retention.js:218).
let _reader = null;
function platformReader() {
  if (!_reader) {
    const { createPlatformReader } = require('./platform-reader');
    _reader = createPlatformReader();
  }
  return _reader;
}

/** Só para teste: injeta reader e zera o cache. */
function _setPlatformReader(r) { _reader = r; statusCache.clear(); }
/** Só para teste: limpa o cache entre casos. */
function _clearCache() { statusCache.clear(); }

/**
 * Saldo com atribuição FIFO por EXPIRAÇÃO — função PURA (sem I/O, sem clock
 * interno: `nowMs` vem de fora).
 *
 * Regras (ADR-0021 d.6, PLAN §3.2):
 *   • concessões ordenadas por `expiresAt` (consome primeiro o que expira
 *     primeiro); a ordenação do SQL é re-feita aqui de propósito;
 *   • débitos mensais aplicados em ordem cronológica de período; um débito só
 *     consome concessão VIGENTE no fim daquele período (concedida antes do fim
 *     e não expirada antes do início);
 *   • concessão expirada em `nowMs` leva consigo o que sobrou (`expired`);
 *   • débito que nenhuma concessão cobriu acumula como `uncovered` (saldo
 *     negativo — o EXHAUSTED do watch);
 *   • concessão inválida (credits ≤ 0, sem expiresAt) é IGNORADA — o aviso é
 *     do chamador (TC-CRD-11): função pura não loga.
 *
 * @param {Array<{ID?:string,credits:number,grantedAt:string,expiresAt:string}>} grants
 * @param {Array<{period:string, debit:number}>} monthlyDebits  // period 'YYYY-MM'
 * @param {number} nowMs
 * @returns {{balance:number, expired:number, uncovered:number, byGrant:Array}}
 */
function computeBalance(grants, monthlyDebits, nowMs) {
  const validas = (grants || [])
    .filter((g) => g && Number(g.credits) > 0 && g.expiresAt)
    .map((g) => ({
      ID: g.ID ?? null,
      credits: Number(g.credits),
      grantedMs: Date.parse(g.grantedAt ?? 0) || 0,
      expiresMs: Date.parse(g.expiresAt),
      remaining: Number(g.credits),
    }))
    .sort((a, b) => a.expiresMs - b.expiresMs);

  const debitos = [...(monthlyDebits || [])]
    .filter((d) => d && d.debit > 0)
    .sort((a, b) => String(a.period).localeCompare(String(b.period)));

  let uncovered = 0;
  for (const d of debitos) {
    // Fronteiras do período 'YYYY-MM' em UTC.
    const [y, m] = String(d.period).split('-').map(Number);
    const iniMs = Date.UTC(y, m - 1, 1);
    const fimMs = Date.UTC(y, m, 1);
    let resto = d.debit;
    for (const g of validas) {
      if (resto <= 0) break;
      if (g.remaining <= 0) continue;
      // Vigente no período: concedida antes do fim, não expirada antes do início.
      if (g.grantedMs >= fimMs || g.expiresMs <= iniMs) continue;
      const usa = Math.min(g.remaining, resto);
      g.remaining -= usa;
      resto -= usa;
    }
    uncovered += resto;
  }

  let balance = 0;
  let expired = 0;
  for (const g of validas) {
    if (g.expiresMs <= nowMs) expired += g.remaining;   // crédito perdido (d.6)
    else balance += g.remaining;
  }
  balance -= uncovered;

  return {
    balance,
    expired,
    uncovered,
    byGrant: validas.map((g) => ({ ID: g.ID, remaining: g.remaining, expired: g.expiresMs <= nowMs })),
  };
}

/** 'YYYY-MM' de um instante UTC. */
const periodOf = (ms) => new Date(ms).toISOString().slice(0, 7);

/**
 * Débitos mensais a partir das linhas de `ConsumptionCounters` — arredondamento
 * NO TOTAL de cada período, uma vez (Diretiva 11: por métrica acumula erro).
 * Métrica fora do mapa de pesos é ignorada COM AVISO — contador desconhecido
 * não inventa preço (o sincronismo é guardado por TC-CRD-10).
 */
function monthlyDebitsFrom(counterRows, logger = LOG) {
  const porPeriodo = new Map();
  for (const row of counterRows || []) {
    const bruto = debitOf(row.metric, row.value, row.dimension ?? '');
    if (bruto === null) {
      logger.warn?.(`[credit] métrica '${row.metric}' sem peso — ignorada no débito (sincronismo: TC-CRD-10)`);
      continue;
    }
    porPeriodo.set(row.period, (porPeriodo.get(row.period) || 0) + bruto);
  }
  return [...porPeriodo.entries()]
    .map(([period, debit]) => ({ period, debit: Math.round(debit) }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * O EXTRATO — decomposição plataforma × IA (ADR-0021 d.1), saldo, teto,
 * burn e projeção. `deps` injetável para teste: {reader, limitsFor, counters}.
 *
 * @returns {Promise<object>} CreditStatement (ver srv/service.cds)
 */
async function statement(deps, ctx) {
  const logger = ctx.logger || LOG;
  const nowMs = ctx.now ?? Date.now();
  const limitsFor = deps.limitsFor || require('./tenant-plan').limitsFor;

  const { plan, conhecido } = await limitsFor(ctx.tenant, { logger, now: nowMs });
  const counters = await deps.readCounters(ctx);   // [{period, metric, dimension?, value}]
  const { lines, included } = linesFrom(counters, logger);

  // FREE opera sob COTA (P8): extrato transparente, sem saldo nem degradação.
  // `status`/`degradeFactor` nulos por CONTRATO (ADMIN_CONSUMO §3.2): em QUOTA
  // não existe degradação por crédito, e a UI mostra o cartão de cota.
  // Plano DESCONHECIDO não é FREE (A45). "Opera sob cota por desenho" e "não
  // sei qual é o plano deste tenant" são estados diferentes, e juntá-los fazia
  // o extrato afirmar um regime comercial que ninguém verificou. Desconhecido
  // segue para o ramo de indisponível abaixo, como já acontece quando as
  // concessões não podem ser lidas — é o que `06_Credito_e_Consumo.md` descreve.
  if (conhecido && plan === 'FREE') {
    return { weightsVersion: WEIGHTS_VERSION, mode: 'QUOTA', plan: plan ?? null, balance: null, monthlyCap: 0, monthDebit: null, burn30d: null, projectionDays: null, lines, included, status: null, degradeFactor: null };
  }

  const grants = await platformOrDeps(deps).readCreditGrants(ctx.tenant);
  if (grants === null) {
    // "Não sei" ≠ "não tem": plataforma indisponível ⇒ extrato honesto, nada bloqueia.
    logger.warn?.(`[credit] concessões indisponíveis para ${ctx.tenant} — extrato sem saldo (fail-open)`);
    return { weightsVersion: WEIGHTS_VERSION, mode: 'CREDIT', plan, balance: null, monthlyCap: await capOf(deps, ctx, plan, logger), monthDebit: null, burn30d: null, projectionDays: null, lines, included, status: null, degradeFactor: null };
  }

  const debitosMensais = monthlyDebitsFrom(counters, logger);
  const { balance, expired, uncovered } = computeBalance(grants, debitosMensais, nowMs);

  const mesCorrente = periodOf(nowMs);
  const monthDebit = debitosMensais.find((d) => d.period === mesCorrente)?.debit ?? 0;
  // burn30d aproximado pelos períodos: débito do mês corrente + fração do
  // anterior proporcional aos dias que faltam para fechar 30 (JSDoc do PLAN).
  const diaDoMes = new Date(nowMs).getUTCDate();
  const mesAnterior = periodOf(Date.UTC(new Date(nowMs).getUTCFullYear(), new Date(nowMs).getUTCMonth() - 1, 15));
  const debitoAnterior = debitosMensais.find((d) => d.period === mesAnterior)?.debit ?? 0;
  const burn30d = Math.round(monthDebit + debitoAnterior * Math.max(0, (30 - diaDoMes)) / 30);
  const burnDiario = burn30d / 30;
  const projectionDays = balance > 0 && burnDiario > 0 ? Math.round(balance / burnDiario) : null;

  const monthlyCap = await capOf(deps, ctx, plan, logger);
  // MESMA regra do worker (deriveStatus — TC-ADM-8): a tela nunca pode
  // divergir do comportamento real da cadência.
  const st = deriveStatus({ balance, monthDebit, cap: monthlyCap });
  return {
    weightsVersion: WEIGHTS_VERSION, mode: 'CREDIT', plan,
    balance, expired, uncovered,
    monthlyCap,
    monthDebit, burn30d, projectionDays, lines, included,
    status: st.status,
    degradeFactor: st.status === 'EXHAUSTED' ? st.factor : null,
  };
}

/**
 * As linhas do extrato a partir dos contadores (ADR-0040 r.4): `lines` é o
 * COBRADO — uma linha por (métrica, dimensão) com peso > 0, sempre presentes
 * as dimensões que a tarifa nomeia (zeradas quando sem contador: a decomposição
 * é transparente) mais qualquer (métrica, dimensão) observada com peso > 0;
 * `included` é o APURADO com peso 0 (custo do fornecedor, incluído na
 * assinatura) — só o que foi observado, com `credits: 0`. Cada linha carrega
 * `weight`/`per` EFETIVOS (`weightOf`): é a "Regra" que a tela mostra, e ela
 * tem de ser a mesma que o débito usa. Métrica fora da tarifa fica de fora com
 * WARN — contador desconhecido não inventa preço.
 */
function linesFrom(counterRows, logger = LOG) {
  const unidades = new Map();   // `${metric}\u0000${dimension}` → units
  for (const row of counterRows || []) {
    const dim = String(row.dimension ?? '');
    const k = `${row.metric}\u0000${dim}`;
    unidades.set(k, (unidades.get(k) || 0) + Number(row.value || 0));
  }
  // As chaves que SEMPRE aparecem: métrica com peso padrão > 0 (dimensão '') e
  // toda dimensão nomeada com peso > 0.
  const chaves = new Set();
  for (const [metric, spec] of Object.entries(WEIGHTS)) {
    if (spec.weight > 0) chaves.add(`${metric}\u0000`);
    for (const [dim, w] of Object.entries(spec.byDimension || {})) if (w > 0) chaves.add(`${metric}\u0000${dim}`);
  }
  for (const k of unidades.keys()) chaves.add(k);

  const lines = [];
  const included = [];
  for (const k of chaves) {
    const [metric, dimension] = k.split('\u0000');
    const w = weightOf(metric, dimension);
    if (!w) {
      logger.warn?.(`[credit] métrica '${metric}' sem peso — fora do extrato (sincronismo: TC-CRD-10)`);
      continue;
    }
    const units = unidades.get(k) || 0;
    const linha = { metric, dimension, group: w.group, units, weight: w.weight, per: w.per };
    if (w.weight > 0) {
      lines.push({ ...linha, credits: Math.round((debitOf(metric, units, dimension) || 0) * 100) / 100 });
    } else if (unidades.has(k)) {
      included.push({ ...linha, credits: 0 });
    }
  }
  const ordem = (a, b) => (a.group !== b.group ? a.group.localeCompare(b.group) : a.metric.localeCompare(b.metric) || a.dimension.localeCompare(b.dimension));
  lines.sort(ordem);
  included.sort(ordem);
  return { lines, included };
}

/** Teto mensal do CLIENTE (knob validado pelo registry; 0 = sem teto adicional). */
async function capOf(deps, ctx, plan, logger) {
  const { clampSetting } = require('./tenant-settings-registry');
  let raw;
  try {
    const rows = await platformOrDeps(deps).listTenantSettings(ctx.tenant);
    raw = (rows || []).find((r) => r.paramName === 'CREDIT_MONTHLY_CAP')?.paramValue;
  } catch (e) {
    logger?.warn?.(`[credit] teto do tenant indisponível (${e.message}) — sem teto adicional`);
  }
  return clampSetting('CREDIT_MONTHLY_CAP', raw, plan, logger);
}

function platformOrDeps(deps) {
  return deps.reader || platformReader();
}

/**
 * REGRA ÚNICA de status de crédito (ADMIN_CONSUMO §3.2): a MESMA função roda
 * no worker (`watch`, cadência) e no extrato (`statement`, tela) — derivada na
 * leitura, NUNCA persistida (persistir derivação é estado duplicado). PURA em
 * relação às entradas; `warnPct`/`degradeFactor` só têm default de env para os
 * dois call sites não divergirem — teste TC-ADM-8 falha se um deles
 * reimplementar a regra em vez de referenciar ESTE export.
 *
 * @returns {{status: 'OK'|'WARN'|'EXHAUSTED'|null, factor: number}}
 *   `status: null` ⇔ balance desconhecido (plataforma indisponível) — a UI
 *   mostra "indisponível", nunca inventa OK (promessa da F8b).
 */
function deriveStatus({ balance, monthDebit, cap, warnPct = WARN_PCT(), degradeFactor = DEGRADE_FACTOR() }) {
  if (balance === null || balance === undefined) return { status: null, factor: 1 };
  const debito = monthDebit ?? 0;
  const concedidoVigente = balance + debito;   // aproximação p/ WARN%
  const exhausted = balance <= 0 || (cap > 0 && debito >= cap);
  const warn = !exhausted && concedidoVigente > 0 && balance / concedidoVigente < warnPct / 100;
  return {
    status: exhausted ? 'EXHAUSTED' : warn ? 'WARN' : 'OK',
    factor: exhausted ? degradeFactor : 1,
  };
}

/**
 * POLÍTICA `credit-watch` (worker, por tenant): calcula o status e publica o
 * fator no cache. Tudo que ela FAZ é log + cache; o efeito (espaçar) acontece
 * no scheduleNext. Erro de leitura ⇒ REMOVE do cache (fator 1, fail-open).
 */
async function watch(db, ctx, overrides = {}) {
  const logger = ctx.logger || LOG;
  const nowMs = ctx.now ?? Date.now();
  const tenant = ctx.tenant;
  if (!tenant) return { skipped: 'sem tenant' };

  try {
    const deps = {
      reader: overrides.reader,
      limitsFor: overrides.limitsFor,
      readCounters: overrides.readCounters || (async () => {
        const cds = require('@sap/cds');
        return db.run(cds.ql.SELECT.from('mav.context.ConsumptionCounters').columns('period', 'metric', 'dimension', 'value'));
      }),
    };
    const s = await statement(deps, { tenant, logger, now: nowMs });

    if (s.mode === 'QUOTA') { statusCache.delete(tenant); return { skipped: 'FREE opera sob cota' }; }
    if (s.balance === null) { statusCache.delete(tenant); return { skipped: 'plataforma indisponível — fator 1' }; }

    // Regra EXTRAÍDA para deriveStatus (ADMIN_CONSUMO §3.2) — o extrato usa a
    // MESMA função; reimplementar aqui quebra TC-ADM-8.
    const { status, factor } = deriveStatus({ balance: s.balance, monthDebit: s.monthDebit, cap: s.monthlyCap });
    statusCache.set(tenant, { factor, status, expiresAt: nowMs + STATUS_TTL_TICKS() * POLICY_INTERVAL_MS() });

    if (status !== 'OK') {
      logger.warn?.(`[credit] tenant=${tenant} status=${status} balance=${s.balance} monthDebit=${s.monthDebit} cap=${s.monthlyCap}${status === 'EXHAUSTED' ? ` — cadência degradada (fator ${factor}); coleta e notificação SEGUEM` : ''}`);
    }
    return { status, factor, balance: s.balance };
  } catch (e) {
    statusCache.delete(tenant);   // incerteza ⇒ fator 1 (Diretiva 10)
    logger.warn?.(`[credit] watch falhou para ${tenant} (${e.message}) — fator 1`);
    return { error: e.message };
  }
}

/**
 * Fator de degradação para o agendamento da PRÓXIMA varredura — consumidor:
 * `scheduleNext` (ponto único de cadência). Cache ausente/vencido ⇒ 1.
 */
function degradeFactorFor(tenant, nowMs = Date.now()) {
  const hit = statusCache.get(tenant);
  if (!hit || hit.expiresAt <= nowMs) return 1;
  return Math.max(1, hit.factor);
}

module.exports = {
  computeBalance, monthlyDebitsFrom, statement, watch, degradeFactorFor,
  deriveStatus,
  _setPlatformReader, _clearCache,
};
