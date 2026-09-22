'use strict';

// S4_EVENTS — eventos de negócio do S/4HANA entregues pelo SAP Event Mesh no
// webhook do produto, regime push: aqui não se conecta a lugar nenhum.
module.exports = Object.freeze({
  identity: 'S4_EVENTS',
  contract: 1,
  since: '2026-08-19',
  regime: 'push',
  reader: null,
  probe: null,
  push: require('./push'),
  normalize: require('./normalize'),
});
