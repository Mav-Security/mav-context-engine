'use strict';

/**
 * readers.js — projeção `connectorType → leitor` da varredura pull, derivada
 * da composição dos adaptadores (`srv/connectors/registry.js`).
 *
 * Origem nova entra por um diretório em `srv/connectors/adapters/` e por
 * `npm run gen:adapters` — este arquivo e o executor SCAN não são editados.
 *
 * Contrato do leitor (a origem IMPLEMENTA o contrato, nunca o altera):
 *   async readWindow({ destination, windowFrom, windowTo, budget, maxPages?,
 *                      onPage?, timeoutMs?, logger }) → { records, pages, total, truncated }
 *   — orçamento consumido ANTES de cada página (L7); com onPage, streaming.
 *
 * A extensão deste contrato para leitor de ESTADO (transição+heartbeat) está
 * desenhada no ADR-0028, que segue Proposta: ela entra com o primeiro leitor de
 * estado, nunca antes. A sede da decisão e do gatilho é o ADR; aqui não há
 * símbolo comentado esperando consumidor.
 */

const { READERS } = require('./registry');

module.exports = { READERS };
