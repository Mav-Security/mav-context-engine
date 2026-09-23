'use strict';

/**
 * Contrato da porta PUSH do adaptador S4_EVENTS. A composição o projeta em
 * `PUSH_TYPES`; o webhook e o executor INGEST não são editados por porta nova.
 */
module.exports = Object.freeze({
  /**
   * MEDIR: `ce.source` do S/4 é a URN do sistema emissor. Até a medição do
   * emissor real, exige-se apenas que exista e seja uma URN plausível — o
   * aperto do padrão é decisão de dado, não de código, e inventar um regex
   * estreito agora recusaria eventos legítimos em silêncio.
   */
  sourcePattern: /^[A-Za-z0-9._:/-]{1,255}$/,
  /** Teto de itens num lote (o broker pode entregar em lote no modo batch). */
  maxBatch: 100,
});
