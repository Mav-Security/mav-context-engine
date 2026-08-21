'use strict';

/**
 * credit-weights.js — a tabela de pesos por operação (F8b, ADR-0021 d.1).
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
 * ══ O MAPA É FECHADO ══
 * Métrica emitida sem peso (ou peso sem métrica) reprova em TC-CRD-10 — com
 * UMA exceção nominal: `aiTokens` (grupo AI) tem peso desde já e emissor só na
 * IA-F0 (ADR-0011 §4: contadores de IA separados; a linha sai zerada no
 * extrato até lá). Peso é DADO, não código: linha nova aqui não é feature.
 */

const WEIGHTS_VERSION = '1.0.0';

/**
 * Mapa FECHADO métrica → peso. `per` é o denominador físico: o contador guarda
 * unidades cruas e o débito é `unidades / per × weight`, SEM arredondar aqui —
 * quem arredonda é o TOTAL do período, uma vez (Diretiva 11 do PROMPT):
 * arredondar por métrica acumula erro sistemático a favor de alguém.
 */
const WEIGHTS = Object.freeze({
  scanRuns:       Object.freeze({ weight: 1, per: 1,       group: 'PLATFORM' }),
  ingestedEvents: Object.freeze({ weight: 1, per: 100,     group: 'PLATFORM' }),
  exportRuns:     Object.freeze({ weight: 5, per: 1,       group: 'PLATFORM' }),
  storageBytes:   Object.freeze({ weight: 1, per: 2 ** 30, group: 'PLATFORM' }),  // por GB gravado
  auditRecords:   Object.freeze({ weight: 1, per: 1000,    group: 'PLATFORM' }),
  aiTokens:       Object.freeze({ weight: 1, per: 1000,    group: 'AI' }),        // emissor: IA-F0
});

/**
 * Débito PROPORCIONAL de uma métrica (sem arredondar — ver acima).
 * Métrica fora do mapa devolve 0 com aviso do chamador: um contador
 * desconhecido não pode inventar preço.
 */
function debitOf(metric, units) {
  const spec = WEIGHTS[metric];
  if (!spec) return null;
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return (n / spec.per) * spec.weight;
}

/** Grupo da métrica ('PLATFORM' | 'AI'), ou null para desconhecida. */
function groupOf(metric) {
  return WEIGHTS[metric]?.group ?? null;
}

module.exports = { WEIGHTS_VERSION, WEIGHTS, debitOf, groupOf };
