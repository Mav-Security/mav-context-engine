'use strict';

/**
 * readers.js — registry FECHADO `connectorType → leitor` da varredura pull.
 * Cumpre a promessa registrada em connectors/index.js desde a F4 e entrega o
 * item 1 da F4c reescopada (ROTEIRO §4.5c): fonte nova = entrada aqui + mapper
 * no normalize + probe no check — o executor SCAN não é mais editado.
 *
 * Contrato do leitor (o MESMO do auditlog.js — fonte nova IMPLEMENTA o
 * contrato, nunca o altera):
 *   async readWindow({ destination, windowFrom, windowTo, budget, maxPages?,
 *                      onPage?, timeoutMs?, logger }) → { records, pages, total, truncated }
 *   — orçamento consumido ANTES de cada página (L7); com onPage, streaming.
 *
 * A extensão deste contrato para leitor de ESTADO (transição+heartbeat) está
 * desenhada no ADR-0028, que segue Proposta: ela entra com o primeiro leitor de
 * estado, nunca antes. A sede da decisão e do gatilho é o ADR; aqui não há
 * símbolo comentado esperando consumidor.
 */

const auditlogClient = require('./auditlog');
const cfEventsClient = require('./cf-events');

const READERS = Object.freeze({
  AUDITLOG: Object.freeze({ readWindow: (opts) => auditlogClient.readWindow(opts) }),
  CF_EVENTS: Object.freeze({ readWindow: (opts) => cfEventsClient.readWindow(opts) }),
});

module.exports = { READERS };
