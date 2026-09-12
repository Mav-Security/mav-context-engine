'use strict';

/**
 * index.js — processo do worker da fila única (app CF `mav-ctx-worker`).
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
const { createHealthServer } = require('./health');
const executors = require('./executors');
// F4: registra executor SCAN + política scan-recovery — o call site que tira
// o registry do estado vazio da F3.
require('../connectors').registerAll();

const LOG = cds.log('worker');

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

const CONFIG = {
  enabled: (process.env.WORKER_ENABLED ?? 'true') !== 'false',
  pollIntervalMs: num(process.env.WORKER_POLL_INTERVAL_MS, 5000),
  reaperIntervalMs: num(process.env.WORKER_REAPER_INTERVAL_MS, 60000),
  policyIntervalMs: num(process.env.WORKER_POLICY_INTERVAL_MS, 600000),  // políticas (F4: scan-recovery) — 10 min
  leaseSeconds: num(process.env.WORKER_LEASE_SECONDS, 60),
  backoffBaseSeconds: num(process.env.WORKER_BACKOFF_BASE_SECONDS, 30),
  telemetryIntervalMs: num(process.env.WORKER_TELEMETRY_INTERVAL_MS, 300000),               // E3 — 5 min
  backlogWarnSeconds: num(process.env.WORKER_BACKLOG_WARN_SECONDS, 1800),                   // E3 — 30 min
  backlogWarnCooldownSeconds: num(process.env.WORKER_BACKLOG_WARN_COOLDOWN_SECONDS, 3600),  // E3 — 1 h
};

async function main() {
  // ⚠️ CARREGAR O MODELO É OBRIGATÓRIO E VEM ANTES DO CONNECT.
  // `cds.connect.to('db')` **não** carrega o CSN: num processo próprio (este
  // worker não passa pelo bootstrap do `cds-serve`) `cds.model` fica vazio, e
  // TODO CQN degrada para SQL genérico sem aspas. No HANA isso devolve as
  // colunas em MAIÚSCULAS e Boolean como 1/0 — `source.enabled` vira
  // `undefined` e a varredura trata toda fonte como desabilitada, fechando o
  // job COMPLETED sem ler nada. O sqlite da suíte ecoa a caixa pedida e não
  // mostra o defeito (pitfall §3.1; finding F10 da F4, visto em runtime real).
  if (!cds.model) cds.model = await cds.load('*');
  await cds.connect.to('db');
  // Mesmo gate do srv: o worker é processo próprio e é ele quem roda o pack-sync.
  require('../lib/content-packs').catalog();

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
    // Contagem no log: modelo vazio aqui é a assinatura do defeito F10 —
    // aparece no boot em vez de virar varredura silenciosamente inerte.
    entidadesNoModelo: cds.model ? Object.keys(cds.model.definitions).length : 0,
  }));

  if (!CONFIG.enabled) {
    LOG.warn('[worker] WORKER_ENABLED=false — nenhum job será reivindicado (processo segue vivo para o health-check)');
  }

  let stopping = false;
  let pollTimer = null;
  let reaperTimer = null;
  let policyTimer = null;
  let telemetryTimer = null;

  /**
   * Estado publicado pelo `/health` (E2). Mora aqui, e não no loop, porque é
   * do PROCESSO: o loop é testável sem timers e sem servidor.
   *
   * O contador de ciclos migrou para cá (era variável local do `main`) — senão
   * o `/health` publicaria `cycle: 0` para sempre e o número perderia a
   * serventia de distinguir "ocioso" de "nunca rodou".
   */
  const state = {
    bootAt: Date.now(),
    lastTickAt: Date.now(),
    lastReapAt: null,
    lastTelemetry: null,
    cycle: 0,
  };

  const runTick = async () => {
    if (stopping || !CONFIG.enabled) return;
    try {
      const s = await loop.tick();
      state.cycle++;
      // Log a cada ciclo só quando houve trabalho; a cada 60 ciclos como
      // heartbeat — silêncio absoluto não distingue "ocioso" de "travado".
      if (s.claimed || state.cycle % 60 === 0) {
        LOG.info(`[worker] ciclo ${state.cycle}: ${s.tenants} tenant(s), ${s.claimed} claim(s), ${s.completed} ok, ${s.failed} falha(s), ${s.lost} posse(s) perdida(s), ${s.durationMs}ms`);
      }
    } catch (e) {
      LOG.warn('[worker] ciclo falhou:', e.message);
    } finally {
      // Em `finally` DE PROPÓSITO (§3.2): o carimbo mede o LOOP, não o sucesso
      // do trabalho. Tenant com banco quebrado derrubaria o health de todos se
      // o carimbo dependesse do caminho feliz — e a fila já trata falha por
      // tenant sem parar o ciclo.
      state.lastTickAt = Date.now();
    }
  };

  const runReaper = async () => {
    if (stopping || !CONFIG.enabled) return;
    try { await loop.reapTick(); }
    catch (e) { LOG.warn('[worker] reaper falhou:', e.message); }
    finally { state.lastReapAt = Date.now(); }
  };

  const runTelemetry = async () => {
    if (stopping || !CONFIG.enabled) return;
    try { state.lastTelemetry = await loop.telemetryTick(); }
    catch (e) { LOG.warn('[worker] tick de telemetria falhou:', e.message); }
  };

  const runPolicies = async () => {
    if (stopping || !CONFIG.enabled) return;
    try {
      const p = await loop.policyTick();
      if (p.failures) LOG.warn(`[worker] políticas: ${p.failures} falha(s) em ${p.tenants} tenant(s)`);
    } catch (e) { LOG.warn('[worker] tick de políticas falhou:', e.message); }
  };

  pollTimer = setInterval(runTick, CONFIG.pollIntervalMs);
  reaperTimer = setInterval(runReaper, CONFIG.reaperIntervalMs);
  policyTimer = setInterval(runPolicies, CONFIG.policyIntervalMs);
  telemetryTimer = setInterval(runTelemetry, CONFIG.telemetryIntervalMs);
  setTimeout(runTick, 1000).unref?.();   // primeiro ciclo logo após o boot
  setTimeout(runPolicies, 5000).unref?.();   // recovery logo após o boot (fonte órfã não espera 10 min)
  setTimeout(runTelemetry, 10000).unref?.();   // 1º snapshot ~10 s pós-boot (o /health nasce com dado)

  // Servidor de saúde: sobe DEPOIS dos timers para que o primeiro check já
  // encontre `lastTickAt` fresco — e o CF passa a reiniciar o worker quando o
  // loop pendura (`health-check-type: http` no mta). Sem rota externa.
  const health = await createHealthServer({
    port: process.env.PORT || 8080,
    logger: LOG,
    getState: () => ({
      enabled: CONFIG.enabled,
      pollIntervalMs: CONFIG.pollIntervalMs,
      owner: loop.owner,
      platformBinding: reader.isAvailable(),
      inFlight: loop.inFlight.size,
      ...state,
    }),
  });

  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    LOG.info(`[worker] ${signal} recebido — encerrando`);
    clearInterval(pollTimer);
    clearInterval(reaperTimer);
    clearInterval(policyTimer);
    clearInterval(telemetryTimer);
    try {
      const { released } = await loop.releaseInFlight();
      LOG.info(`[worker] ${released} job(s) devolvido(s) à fila sem consumir tentativa`);
    } catch (e) {
      LOG.error('[worker] falha ao devolver jobs no shutdown:', e.message);
    } finally {
      await health.close();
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
