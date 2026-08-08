'use strict';

/**
 * index.js — processo do worker da fila única (app CF `mav-context-engine-worker`).
 *
 * Roda do MESMO droplet do `srv` (`path: gen/srv` no mta, comando próprio):
 * importa `srv/lib/*` direto, sem duplicar lib nem exigir segundo build.
 *
 * Ciclo: a cada `WORKER_POLL_INTERVAL_MS`, percorre os tenants ACTIVE da
 * plataforma e reivindica 1 job por tenant; a cada `WORKER_REAPER_INTERVAL_MS`,
 * varre leases vencidas. No `SIGTERM`/`SIGINT`, devolve à fila o que estiver em
 * execução — sem consumir tentativa.
 *
 * Configuração efetiva é logada no boot: variável mentida em runbook é bug de
 * operação difícil de achar; logar o valor real elimina a classe inteira.
 */

const cds = require('@sap/cds');
const { createPlatformReader } = require('../lib/platform-reader');
const { createLoop } = require('./loop');
// O registry nasce vazio (executores chegam com F4/F5/F6) — importado para
// deixar explícito no boot qual o estado dele.
const executors = require('./executors');

const LOG = cds.log('worker');

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

const CONFIG = {
  enabled: (process.env.WORKER_ENABLED ?? 'true') !== 'false',
  pollIntervalMs: num(process.env.WORKER_POLL_INTERVAL_MS, 5000),
  reaperIntervalMs: num(process.env.WORKER_REAPER_INTERVAL_MS, 60000),
  leaseSeconds: num(process.env.WORKER_LEASE_SECONDS, 60),
  backoffBaseSeconds: num(process.env.WORKER_BACKOFF_BASE_SECONDS, 30),
};

async function main() {
  // O modelo precisa estar carregado para `cds.tx({ tenant })` resolver o
  // container do tenant via service-manager (binding -db).
  await cds.connect.to('db');

  const reader = createPlatformReader({ logger: LOG });

  const loop = createLoop({
    logger: LOG,
    config: CONFIG,
    listTenants: () => reader.listActiveTenants(),
    withTenant: (tenantId, fn) => cds.tx({ tenant: tenantId }, (tx) => fn(tx)),
  });

  LOG.info('[worker] configuração efetiva:', JSON.stringify({
    ...CONFIG,
    owner: loop.owner,
    platformBinding: reader.isAvailable() ? 'ok' : 'AUSENTE',
    executoresRegistrados: executors.registeredKinds(),
  }));

  if (!CONFIG.enabled) {
    LOG.warn('[worker] WORKER_ENABLED=false — nenhum job será reivindicado (processo segue vivo para o health-check)');
  }

  let stopping = false;
  let pollTimer = null;
  let reaperTimer = null;
  let cycle = 0;

  const runTick = async () => {
    if (stopping || !CONFIG.enabled) return;
    try {
      const s = await loop.tick();
      cycle++;
      // Log a cada ciclo só quando houve trabalho; a cada 60 ciclos como
      // heartbeat — silêncio absoluto não distingue "ocioso" de "travado".
      if (s.claimed || cycle % 60 === 0) {
        LOG.info(`[worker] ciclo ${cycle}: ${s.tenants} tenant(s), ${s.claimed} claim(s), ${s.completed} ok, ${s.failed} falha(s), ${s.lost} posse(s) perdida(s)`);
      }
    } catch (e) {
      LOG.warn('[worker] ciclo falhou:', e.message);
    }
  };

  const runReaper = async () => {
    if (stopping || !CONFIG.enabled) return;
    try { await loop.reapTick(); }
    catch (e) { LOG.warn('[worker] reaper falhou:', e.message); }
  };

  pollTimer = setInterval(runTick, CONFIG.pollIntervalMs);
  reaperTimer = setInterval(runReaper, CONFIG.reaperIntervalMs);
  setTimeout(runTick, 1000).unref?.();   // primeiro ciclo logo após o boot

  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    LOG.info(`[worker] ${signal} recebido — encerrando`);
    clearInterval(pollTimer);
    clearInterval(reaperTimer);
    try {
      const { released } = await loop.releaseInFlight();
      LOG.info(`[worker] ${released} job(s) devolvido(s) à fila sem consumir tentativa`);
    } catch (e) {
      LOG.error('[worker] falha ao devolver jobs no shutdown:', e.message);
    } finally {
      reader.close();
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Um job problemático não pode derrubar o worker: loga e segue — o reaper
  // recupera o que ficou pendurado.
  process.on('uncaughtException', (e) => LOG.error('[worker] uncaughtException:', e));
  process.on('unhandledRejection', (e) => LOG.error('[worker] unhandledRejection:', e));

  LOG.info('[worker] em operação');
}

if (require.main === module) {
  main().catch((e) => {
    LOG.error('[worker] falha no boot:', e);
    process.exit(1);
  });
}

module.exports = { CONFIG, main };
