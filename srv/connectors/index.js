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
const exporter = require('../lib/extract/exporter');
const janitor = require('../lib/extract/janitor');

function registerAll() {
  executors.register('SCAN', (job, ctx) => scan.executor(job, ctx));
  executors.register('DIGEST', (job, ctx) => digest.executor(job, ctx));
  // F6 — materializa a evidência dual da extração (ADR-0008/0009). O payload
  // carrega o ID da `Extractions`; a fila continua genérica.
  executors.register('EXPORT', (job, ctx) => exporter.executor(job, ctx));
  policies.register('scan-recovery', (db, ctx) => scan.recovery(db, ctx));
  // F5 — ciclo de vida do conteúdo managed (ADR-0022): traz o tenant para a
  // versão do catálogo built-in a cada tick, preservando o que é do cliente.
  policies.register('pack-sync', (db, ctx) => packSync.syncInstalledPacks(db, { ...ctx, cds }));
  // F5 — decide QUANDO há resumo a enviar (kill-switch do cliente é a 1ª condição).
  policies.register('digest-schedule', (db, ctx) => digest.schedule(db, ctx));
  // F6 — ÚNICO apagador do Object Store (P7): expira retenção vencida e
  // reconcilia vestígio de job morto. Todo delete do produto passa por aqui.
  policies.register('storage-janitor', (db, ctx) => janitor.sweep(db, ctx));
}

module.exports = { registerAll };
