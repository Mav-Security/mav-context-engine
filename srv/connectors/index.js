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

const cds = require('@sap/cds');
const executors = require('../worker/executors');
const policies = require('../worker/policies');
const scan = require('./scan');
const packSync = require('../lib/pack-sync');
const digest = require('../lib/notify/digest');

function registerAll() {
  executors.register('SCAN', (job, ctx) => scan.executor(job, ctx));
  executors.register('DIGEST', (job, ctx) => digest.executor(job, ctx));
  policies.register('scan-recovery', (db, ctx) => scan.recovery(db, ctx));
  // F5 — ciclo de vida do conteúdo managed (ADR-0022): traz o tenant para a
  // versão do catálogo built-in a cada tick, preservando o que é do cliente.
  policies.register('pack-sync', (db, ctx) => packSync.syncInstalledPacks(db, { ...ctx, cds }));
  // F5 — decide QUANDO há resumo a enviar (kill-switch do cliente é a 1ª condição).
  policies.register('digest-schedule', (db, ctx) => digest.schedule(db, ctx));
}

module.exports = { registerAll };
