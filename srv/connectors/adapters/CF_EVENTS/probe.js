'use strict';

const { janelaDeProva, orcamentoDeUmaChamada } = require('../kit');
const cfEventsClient = require('./reader');

/**
 * CF_EVENTS — uma página, janela de minutos, orçamento de 1.
 *
 * Fecha sobre o PRÓPRIO leitor e IGNORA o `readWindow` injetado: aquele
 * parâmetro é a costura do tempo em que havia um leitor só — o `defaultDeps`
 * de `srv/connectors/check.js` ainda o aponta para o leitor da outra origem,
 * com isenção declarada. Custo de mantê-la: nenhum — probe nova não a edita.
 *
 * ZERO REGISTRO É SUCESSO, como no AUDITLOG: o que prova a credencial é a
 * API ter respondido. E há uma consequência honesta, específica do CF: a
 * falha de PERMISSÃO dele é silenciosa — sem o papel `Org Auditor` na org, a
 * API responde **200 com zero eventos** em vez de 403 (MEDIDO em 2026-09-01:
 * o mesmo intervalo devolvia 0 para a credencial da fonte e 696 para um
 * token com o papel). Esta camada não tem como distinguir isso de uma org
 * quieta; quem alarma é o watchdog de silêncio, e quem previne é o `_hint`
 * da receita no catálogo.
 */
module.exports = async ({ destination, timeoutMs, now, logger }) => {
  const { windowFrom, windowTo } = janelaDeProva(now);
  try {
    await cfEventsClient.readWindow({
      destination,
      windowFrom,
      windowTo,
      budget: orcamentoDeUmaChamada(),
      maxPages: 1,
      timeoutMs,
      logger,
    });
  } catch (e) {
    // Teto de páginas atingido COM página pendente significa que a origem
    // respondeu 200 e ainda havia página: a credencial FUNCIONA.
    if (e && e.code === 'CONNECTOR_MAX_PAGES') return;
    throw e;
  }
};
