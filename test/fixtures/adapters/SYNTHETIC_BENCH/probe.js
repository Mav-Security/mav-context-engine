'use strict';

/**
 * Prova de credencial da bancada: não fala com ninguém e REGISTRA que foi
 * chamada. É o contador que permite ao ensaio afirmar que a camada 3 da
 * verificação de destination chegou até o adaptador novo — e não que ela
 * apenas não reprovou.
 */
async function probe() {
  module.exports.chamadas += 1;
}

module.exports = probe;
module.exports.chamadas = 0;
