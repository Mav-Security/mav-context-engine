'use strict';

/**
 * credit-weights.js — a tarifa: a tabela de pesos por (métrica, dimensão)
 * (F8b, ADR-0021 d.1; ADR-0040 r.4/r.5).
 *
 * "Versionada e auditável" AQUI significa: a versão é o release do produto, a
 * trilha é o git, e `WEIGHTS_VERSION` sai em todo extrato — quem calibra um
 * peso (ato de pricing, D14) passa por revisão e pelos testes de sincronismo.
 * A alternativa (entidade editável no banco) foi rejeitada no PLAN §3.1: preço
 * que muda por UPDATE sem release é o oposto de auditável.
 *
 * ══ RETROATIVIDADE DECLARADA (PLAN §3.4) ══
 * O débito é DERIVADO: peso novo recalcula o extrato inteiro, e o saldo de um
 * tenant pode mudar num deploy que altere pesos. É deliberado — congelar
 * débito por período exigiria materializá-lo, e saldo materializado é a classe
 * de estado duplicado que este repo evita. `WEIGHTS_VERSION` é o rastro.
 *
 * ══ APURADO NÃO É COBRADO — A TARIFA DECIDE (ADR-0040 r.4) ══
 * Toda classe apurada tem entrada aqui; PESO ZERO é entrada válida e significa
 * "custo do fornecedor, incluído na assinatura" — a linha aparece no extrato
 * em `included`, nunca no débito. É assim que o custo de servir fica visível
 * mesmo para o que não se cobra.
 *
 * ══ DIMENSÃO: PESO PADRÃO POR MÉTRICA, SOBRESCRITA POR CLASSE (r.5) ══
 * A classe do trabalho (kind do job, nome da política, canal, entidade) é
 * DIMENSÃO da contagem, nunca métrica nova. `byDimension` sobrescreve o peso
 * padrão; dimensão desconhecida de métrica conhecida cai no padrão da métrica
 * — nunca inventa preço, nunca ignora em silêncio. Padrão 0 em `jobRuns`:
 * kind novo é APURADO e NÃO COBRADO até a tarifa o nomear — e TC-CRD-10
 * obriga a nomear (paridade registry × tarifa nos dois sentidos).
 *
 * ══ O MAPA É FECHADO ══
 * Métrica emitida sem peso (ou peso sem métrica), kind/política/canal
 * registrado sem linha em `byDimension` (ou linha sem classe registrada)
 * reprovam em TC-CRD-10. Peso é DADO, não código: linha nova aqui não é
 * feature — e os valores de partida são redondos, calibráveis por release.
 */

const WEIGHTS_VERSION = '2.0.0';

/**
 * Mapa FECHADO métrica → { weight, per, group, byDimension? }. `per` é o
 * denominador físico: o contador guarda unidades cruas e o débito é
 * `unidades / per × weight`, SEM arredondar aqui — quem arredonda é o TOTAL do
 * período, uma vez (Diretiva 11 do PROMPT da F8b): arredondar por métrica
 * acumula erro sistemático a favor de alguém.
 */
const WEIGHTS = Object.freeze({
  // ── fronteira de job (ADR-0040 r.1) — dimensão = kind; padrão 0: kind novo é
  //    apurado e não cobrado até ganhar linha aqui (TC-CRD-10 obriga a linha).
  //    SCAN/EXPORT mantêm o débito por execução da v1 (`scanRuns`/`exportRuns`);
  //    INGEST cobra pelos eventos, DIGEST pelas mensagens; RETENTION/ARCHIVE
  //    são decisão do produto — custo do fornecedor. ──
  jobRuns:      Object.freeze({ weight: 0, per: 1,      group: 'PLATFORM', byDimension: Object.freeze({ SCAN: 1, EXPORT: 5, INGEST: 0, DIGEST: 0, RETENTION: 0, ARCHIVE: 0 }) }),
  // 1 crédito por minuto de execução CONCLUÍDA — a unidade de processamento;
  // housekeeping (RETENTION/ARCHIVE) incluído na assinatura.
  jobMillis:    Object.freeze({ weight: 1, per: 60000,  group: 'PLATFORM', byDimension: Object.freeze({ SCAN: 1, EXPORT: 1, INGEST: 1, DIGEST: 1, RETENTION: 0, ARCHIVE: 0 }) }),
  // ── fronteira de política — custo do fornecedor, visível no custo de servir ──
  policyRuns:   Object.freeze({ weight: 0, per: 1,      group: 'PLATFORM' }),
  policyMillis: Object.freeze({ weight: 0, per: 60000,  group: 'PLATFORM' }),
  // ── fronteira de canal (r.6) — dimensão = canal do registry CHANNELS;
  //    PUSH já cobra pelos eventos aceitos, API (cliente técnico) por chamada ──
  channelCalls: Object.freeze({ weight: 1, per: 100,    group: 'PLATFORM', byDimension: Object.freeze({ PUSH: 0, API: 1 }) }),
  // ── quantidade declarada ao fecho (r.2) — v1 inalteradas + mensagens ──
  ingestedEvents:    Object.freeze({ weight: 1, per: 100,     group: 'PLATFORM' }),
  storageBytes:      Object.freeze({ weight: 1, per: 2 ** 30, group: 'PLATFORM' }),  // por GB gravado
  auditRecords:      Object.freeze({ weight: 1, per: 1000,    group: 'PLATFORM' }),
  notificationsSent: Object.freeze({ weight: 1, per: 100,     group: 'PLATFORM' }),  // recurso de terceiro (relay SMTP)
  aiTokens:          Object.freeze({ weight: 1, per: 1000,    group: 'AI' }),        // espelho da IA-F0
  // ── ocupação (r.3) — dimensão = entidade de RETENTION_OWNED ──
  recordDays:   Object.freeze({ weight: 1, per: 1_000_000, group: 'PLATFORM' }),    // 100 k registros × 30 dias = 3 cr/mês
});

/**
 * Peso EFETIVO de (métrica, dimensão): `byDimension[dimension]` quando existe,
 * senão o padrão da métrica. `null` para métrica desconhecida.
 * @returns {{weight: number, per: number, group: string}|null}
 */
function weightOf(metric, dimension = '') {
  const spec = WEIGHTS[metric];
  if (!spec) return null;
  const dim = String(dimension ?? '');
  const w = spec.byDimension && Object.prototype.hasOwnProperty.call(spec.byDimension, dim) ? spec.byDimension[dim] : spec.weight;
  return { weight: w, per: spec.per, group: spec.group };
}

/**
 * Débito PROPORCIONAL de uma métrica (sem arredondar — ver acima).
 * Métrica fora do mapa devolve null com aviso do chamador: um contador
 * desconhecido não pode inventar preço. Sem `dimension` vale o padrão (`''`).
 */
function debitOf(metric, units, dimension = '') {
  const w = weightOf(metric, dimension);
  if (!w) return null;
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return (n / w.per) * w.weight;
}

/** Grupo da métrica ('PLATFORM' | 'AI'), ou null para desconhecida. */
function groupOf(metric) {
  return WEIGHTS[metric]?.group ?? null;
}

module.exports = { WEIGHTS_VERSION, WEIGHTS, weightOf, debitOf, groupOf };
