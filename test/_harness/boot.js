'use strict';

/**
 * boot.js — o que separa "ambiente ausente" de "defeito", no boot sob `cds.test`.
 *
 * POR QUE ESTE MÓDULO EXISTE
 * --------------------------
 * O contrato de saída de uma suíte ([standards/testing.md §2](../../docs/standards/testing.md))
 * reserva o código 42 para **pré-condição de ambiente ausente** e diz, com todas
 * as letras, que ele nunca vale para defeito. O `catch` do boot, porém, era o
 * mesmo para os dois casos: qualquer falha virava
 *
 *     say('SKIP: MainService não bootável localmente via cds.test — …');
 *     process.exit(42);
 *
 * e um SKIP não derruba a bateria. Medido em 2026-09-12 com a mutação M-A-1/MP23
 * (`throw` na 1ª instrução do `cds.service.impl`): a suíte saía **42**, o runner
 * a listava como ambiente ausente e o defeito passava. O cão de guarda sem
 * `.unref()` resolveu a promessa pendente; esta discriminação resolve a outra
 * metade — sem ela, a mutação sobrevive por outro caminho.
 *
 * A REGRA
 * -------
 * Falta o driver do banco em memória (`@cap-js/sqlite`, devDependency que o
 * `npm ci` instala) ⇒ ambiente ausente ⇒ SKIP 42.
 * Qualquer outra falha de boot ⇒ defeito ⇒ FAIL 1, com o erro no log.
 */

/** O driver do banco em memória do `cds.test` (devDependency; `npm ci` o instala). */
function semSqlite() {
  try { require.resolve('@cap-js/sqlite'); return false; } catch { return true; }
}

/**
 * Decide o destino de uma falha de boot e **encerra o processo**.
 * Nunca devolve: ou sai 42 (ambiente), ou sai 1 (defeito).
 *
 * @param {Error}    erro   o que o boot lançou
 * @param {Function} say    emissor da suíte (`say` ou `console.log`)
 * @param {string}   oQue   o que se tentou subir, para a mensagem ("MainService")
 */
function falhaDeBoot(erro, say, oQue = 'o serviço') {
  if (semSqlite()) {
    say(`SKIP: @cap-js/sqlite ausente — o boot do cds.test não conclui sem o driver (rode npm ci): ${erro.message}`);
    process.exit(42);
  }
  say(`FAIL  boot de ${oQue} recusado sob cds.test — ${erro.stack || erro.message}`);
  say(`\n1 caso(s) falharam.\n`);
  process.exit(1);
}

module.exports = { semSqlite, falhaDeBoot };
