'use strict';

/**
 * connectors/index.js — ponto único de REGISTRO da frente de ingestão no
 * worker: executor `SCAN` + política `scan-recovery`. Chamado no boot
 * (`srv/worker/index.js`) — é o call site que tira o registry de executores
 * do estado vazio da F3.
 *
 * F4b registra aqui S4_PRIVATE/INGEST; F5/F6, DIGEST/EXPORT — sempre par
 * (executor no registry, política se houver), nunca lógica inline no worker.
 */

const executors = require('../worker/executors');
const policies = require('../worker/policies');
const scan = require('./scan');

function registerAll() {
  executors.register('SCAN', (job, ctx) => scan.executor(job, ctx));
  policies.register('scan-recovery', (db, ctx) => scan.recovery(db, ctx));
}

module.exports = { registerAll };
