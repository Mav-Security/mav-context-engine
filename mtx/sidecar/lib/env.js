'use strict';

/**
 * env.js — leitura ESTRITA de variável de ambiente no sidecar.
 *
 * O registro de parâmetros declara "Leitura estrita, sempre", e a razão está
 * escrita lá: `Number('12e5')` devolve 1200000 e `parseInt('120000abc')`
 * devolve 120000 — um typo no manifest vira intervalo silenciosamente errado,
 * e um sweep que roda a cada 12 segundos em vez de a cada 6 horas não falha:
 * ele só consome o banco.
 *
 * O `srv/` tem `readPositiveIntEnv` em `srv/lib/destinations.js`. O sidecar é
 * OUTRO pacote, com o próprio `package.json` e o próprio `node_modules`: ele
 * não importa do `srv/`, e por isso a mesma regra tem uma sede aqui. As duas
 * são curtas de propósito — o que não pode divergir é o CRITÉRIO: só dígitos
 * puros contam.
 */

/** Só dígitos puros e > 0; qualquer outra coisa cai no default. */
function positiveIntEnv(env, nome, padrao) {
  const cru = (env || {})[nome];
  if (typeof cru !== 'string') { return padrao; }
  const s = cru.trim();
  if (!/^\d+$/.test(s)) { return padrao; }
  const v = Number(s);
  return Number.isInteger(v) && v > 0 ? v : padrao;
}

/** Igual à de cima, mas `0` é valor válido — atraso inicial pode ser zero. */
function nonNegativeIntEnv(env, nome, padrao) {
  const cru = (env || {})[nome];
  if (typeof cru !== 'string') { return padrao; }
  const s = cru.trim();
  if (!/^\d+$/.test(s)) { return padrao; }
  const v = Number(s);
  return Number.isInteger(v) && v >= 0 ? v : padrao;
}

/** Inteiro dentro de uma faixa fechada; fora dela, o default. */
function intEnvEntre(env, nome, min, max, padrao) {
  const v = nonNegativeIntEnv(env, nome, null);
  return v !== null && v >= min && v <= max ? v : padrao;
}

module.exports = { positiveIntEnv, nonNegativeIntEnv, intEnvEntre };
