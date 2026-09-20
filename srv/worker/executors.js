'use strict';

/**
 * executors.js — registry `kind → executor` do worker.
 *
 * **NASCE VAZIO, POR DESENHO** (ADR-0016 §4 + minimalismo/invariante 11): a F3
 * entrega a MECÂNICA da fila; o trabalho de negócio de cada kind chega com a
 * frente dona, que registra seu executor aqui:
 *
 *   SCAN    → F4 (varredura de fonte por janela)
 *   INGEST  → F4 (porta push / Event Mesh)
 *   DIGEST  → F5 (resumo por lote + entrega)
 *   EXPORT  → F6 (extração de evidência)
 *
 * Job de kind sem executor **não fica preso nem some**: o worker o falha com
 * `no_executor_for_kind`, ele sofre backoff e termina `FAILED` ao esgotar as
 * tentativas (PLAN P7). É comportamento permanente e defensivo — e é o que
 * permite provar a mecânica em runtime real antes do primeiro executor existir.
 *
 * Contrato do executor:
 *   async (job, ctx) => void | { usage?: Record<string, number> }
 *     job = { ID, kind, payload, source, attempts, maxAttempts, runtimeCapSeconds }
 *     ctx = { tenant, db, logger, signal }   // `signal` aborta no teto/lease
 *   Lançar sinaliza falha. `usage` é a quantidade FÍSICA produzida, por métrica
 *   da tarifa (`ingestedEvents`, `storageBytes`, `notificationsSent`…): a
 *   fronteira do worker (`loop.js#runJob`) a grava só se o job CONCLUIR — o
 *   executor nunca soma contador (ADR-0040 r.2; TC-MET-10 é proibitivo).
 */

const registry = new Map();

/**
 * Registra o executor de um kind. Idempotente por kind (o último vence) —
 * registrar duas vezes o mesmo kind é erro de boot, não de runtime.
 * @param {string} kind
 * @param {Function} executor
 */
function register(kind, executor) {
  if (typeof kind !== 'string' || !kind) throw new Error('register: kind inválido');
  if (typeof executor !== 'function') throw new Error(`register(${kind}): executor precisa ser função`);
  registry.set(kind, executor);
}

/** @returns {Function|undefined} */
function get(kind) {
  return registry.get(kind);
}

/** Kinds com executor registrado (o worker só reivindica estes… ver nota abaixo). */
function registeredKinds() {
  return [...registry.keys()];
}

/**
 * Limpa o registry — **uso exclusivo de teste**. Em produção o registry é
 * preenchido no boot e nunca esvaziado.
 */
function _reset() {
  registry.clear();
}

module.exports = { register, get, registeredKinds, _reset };
