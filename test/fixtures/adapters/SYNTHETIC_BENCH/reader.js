'use strict';

/**
 * Leitor da bancada: devolve UM registro, sem rede e sem destination.
 *
 * O contrato é o mesmo de qualquer leitor do produto
 * (`{ records, pages, total, truncated }`) — é justamente isso que o ensaio
 * prova: o executor de varredura despacha para cá sem saber o que é.
 */
async function readWindow({ budget } = {}) {
  if (budget && typeof budget.consume === 'function') budget.consume(1);
  return {
    records: [{ at: '2099-01-01T00:00:00Z', id: 'bench-1', who: 'quem@bancada', field: 'valor-da-bancada', email: 'pessoa@exemplo.test' }],
    pages: 1,
    total: 1,
    truncated: false,
  };
}

module.exports = { readWindow };
