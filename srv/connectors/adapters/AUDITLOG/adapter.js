'use strict';

// AUDITLOG — SAP Audit Log Retrieval API da subaccount do assinante, regime pull.
// A composição em ../compose.js lê este objeto; nenhum consumidor o lê direto.
module.exports = Object.freeze({
  identity: 'AUDITLOG',
  contract: 1,
  since: '2026-08-08',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
});
