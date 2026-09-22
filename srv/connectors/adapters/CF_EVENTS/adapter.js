'use strict';

// CF_EVENTS — audit events da Cloud Foundry API v3 da org do assinante, regime pull.
module.exports = Object.freeze({
  identity: 'CF_EVENTS',
  contract: 1,
  since: '2026-09-02',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
});
