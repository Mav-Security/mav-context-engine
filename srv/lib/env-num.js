'use strict';

/**
 * env-num.js — leitura ESTRITA de parâmetro numérico de ambiente.
 *
 * Existe porque a mesma função vivia copiada em `srv/lib/retention.js` e em
 * `srv/worker/index.js`, e duas cópias é como uma endurece e a outra não.
 *
 * O leitor anterior usava `Number(v) > 0`, que aceita muito mais do que um
 * parâmetro de operação deveria: `'12e5'` vira 1.200.000, `'1.5'` vira fração e
 * `'0x10'` vira 16. `RETENTION_BATCH_SIZE` chega a `.limit(batch)`, então um
 * desses valores digitados num runbook pede 1,2 milhão de linhas num lote ou
 * entrega fração ao driver — e o operador não vê erro nenhum, porque o valor
 * "foi aceito". O contrato declarado em `docs/api/ENVIRONMENT_PARAMS.md` é
 * inteiro positivo, e é isso que esta função aplica.
 *
 * Valor ausente, vazio, não-inteiro ou não-positivo cai no default DECLARADO
 * pelo chamador — nunca num valor inventado aqui.
 */

/** @param {unknown} v valor cru do ambiente @param {number} d default declarado */
function inteiroPositivo(v, d) {
  if (v === undefined || v === null) return d;
  const s = String(v).trim();
  // Só dígitos: recusa sinal, ponto, expoente e prefixo de base.
  if (!/^\d+$/.test(s)) return d;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : d;
}

module.exports = { inteiroPositivo };
