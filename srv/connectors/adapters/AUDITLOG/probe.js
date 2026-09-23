'use strict';

const { janelaDeProva, orcamentoDeUmaChamada } = require('../kit');

/**
 * AUDITLOG — uma página, janela de minutos, orçamento de 1.
 *
 * ZERO REGISTRO É SUCESSO: o que prova a credencial é a API ter respondido,
 * não ter havido evento nos últimos cinco minutos. Tratar lista vazia como
 * falha reprovaria toda subaccount silenciosa — que é a maioria.
 */
module.exports = async ({ destination, timeoutMs, now, logger, readWindow }) => {
  const { windowFrom, windowTo } = janelaDeProva(now);
  try {
    await readWindow({
      destination,
      windowFrom,
      windowTo,
      budget: orcamentoDeUmaChamada(),
      maxPages: 1,
      timeoutMs,
      logger,
    });
  } catch (e) {
    // Teto de páginas atingido COM handle pendente significa que a origem
    // respondeu 200 e ainda havia página: a credencial FUNCIONA. Para a
    // varredura isso é truncamento (e erro); para a prova é o desfecho
    // ideal. Confundir os dois reprovaria justamente o tenant movimentado.
    if (e && e.code === 'CONNECTOR_MAX_PAGES') return;
    throw e;
  }
};
