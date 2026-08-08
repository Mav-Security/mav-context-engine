'use strict';

/**
 * policies.js — registry `nome → política periódica` do worker (espelho de
 * `executors.js`). Uma POLÍTICA é trabalho recorrente POR TENANT que não é
 * job (não passa pela fila): hoje, o `scan-recovery` da F4 (reinsere cadeia
 * de SCAN quebrada). DIGEST/EXPORT registram as suas quando chegarem (F5/F6).
 *
 * A mecânica (timer + percorrer tenants + cds.tx) é do worker (`loop.policyTick`);
 * o CONTEÚDO de cada política vive no módulo dono (`srv/connectors/scan.js`) —
 * mesma separação política×mecânica do ADR-0016 §4.
 *
 * Contrato da política:
 *   async (db, ctx) => any      // ctx = { tenant, logger, now }
 *   Falha de uma política é logada e NÃO derruba o tick das demais.
 */

const registry = new Map();

/** Registra uma política. Último registro do mesmo nome vence (erro de boot). */
function register(name, fn) {
  if (typeof name !== 'string' || !name) throw new Error('register: nome inválido');
  if (typeof fn !== 'function') throw new Error(`register(${name}): política precisa ser função`);
  registry.set(name, fn);
}

/** @returns {Array<[string, Function]>} pares nome→fn na ordem de registro. */
function all() {
  return [...registry.entries()];
}

/** Limpa o registry — uso exclusivo de teste. */
function _reset() {
  registry.clear();
}

module.exports = { register, all, _reset };
