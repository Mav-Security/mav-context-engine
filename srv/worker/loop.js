'use strict';

/**
 * loop.js — o ciclo do worker, isolado do processo (`index.js`) para ser
 * testável: recebe tudo por injeção (leitor de tenants, abridor de conexão,
 * registry, relógio) e não toca `process` nem timers globais.
 *
 * Responsabilidades: reivindicar 1 job por vez por tenant, executar sob teto
 * de runtime **da linha do job**, renovar a lease durante a execução, fechar
 * com fencing e devolver o que estiver em execução no shutdown.
 *
 * O que ele NÃO faz: saber o que é SCAN/DIGEST/EXPORT (política é do service
 * que enfileira — ADR-0016 §4) e reimplementar mecânica (tudo vem de
 * `srv/lib/job-queue.js`).
 */

const queue = require('../lib/job-queue');
const executors = require('./executors');
const policies = require('./policies');

/** Token de posse: identifica ESTE processo/instância nas escritas com fencing. */
function makeOwner() {
  const instance = process.env.CF_INSTANCE_INDEX ?? '0';
  const app = process.env.VCAP_APPLICATION ? 'cf' : 'local';
  return `${app}:${instance}:${process.pid}:${require('node:crypto').randomUUID().slice(0, 8)}`;
}

/**
 * Cria o ciclo do worker.
 *
 * @param {object} deps
 *   - `listTenants()` → Promise<Array<{tenantId}>>
 *   - `withTenant(tenantId, fn)` → executa `fn(db)` no contexto do tenant
 *   - `logger`, `owner`, `config`
 */
function createLoop({ listTenants, withTenant, logger = console, owner = makeOwner(), config = {} }) {
  const cfg = {
    leaseSeconds: Number(config.leaseSeconds) > 0 ? Number(config.leaseSeconds) : 60,
    backoffBaseSeconds: Number(config.backoffBaseSeconds) > 0 ? Number(config.backoffBaseSeconds) : 30,
    ...config,
  };

  /** Jobs em execução AGORA — usado pelo shutdown para devolvê-los. */
  const inFlight = new Map();   // ID → { tenantId, owner }

  /**
   * Executa um job já reivindicado, com renovação de lease e teto de runtime.
   * Fecha SEMPRE com fencing; `false` no fecho = posse perdida (o reaper já
   * requeueou e outro dono assumiu) → loga e **não** reporta sucesso.
   *
   * `subdomain` atravessa até o ctx do executor por exigência do ADR-0023: é o
   * que permite resolver a destination da fonte na subaccount DO ASSINANTE. O
   * worker continua sem saber o que é SCAN — só carrega a identidade do tenant.
   *
   * `plan` (tier) viaja pelo mesmo motivo, para a retenção: o executor
   * re-clampa as janelas do payload, e o clamp precisa do tier para saber quais
   * são os defaults quando um valor está ausente ou fora da faixa.
   */
  async function runJob(db, tenantId, job, subdomain, plan) {
    inFlight.set(job.ID, { tenantId, owner: job.owner });
    const controller = new AbortController();
    let renewTimer = null;
    let capTimer = null;

    try {
      const executor = executors.get(job.kind);
      if (!executor) {
        // Comportamento permanente (P7): kind sem dono falha limpo e some da
        // fila ao esgotar tentativas — nunca fica preso em RUNNING.
        logger.warn(`[worker] sem executor para kind='${job.kind}' (job ${job.ID}) — falhando com retry`);
        const r = await queue.fail(db, {
          ID: job.ID, owner: job.owner, error: 'no_executor_for_kind', retry: true,
          attempts: job.attempts, maxAttempts: job.maxAttempts,
          backoffBaseSeconds: cfg.backoffBaseSeconds, logger,
        });
        if (r === false) logger.warn(`[worker] posse perdida ao falhar ${job.ID} — ignorando`);
        return { outcome: r === false ? 'lost' : r.outcome };
      }

      // Renovação a 1/3 do lease: o reaper só alcança processo morto ou travado.
      const renewMs = Math.max(1000, Math.floor((cfg.leaseSeconds * 1000) / 3));
      renewTimer = setInterval(async () => {
        try {
          const alive = await queue.renewLease(db, { ID: job.ID, owner: job.owner, leaseSeconds: cfg.leaseSeconds, logger });
          if (!alive) {
            logger.warn(`[worker] posse do job ${job.ID} perdida (lease vencida e requeueada) — abortando execução`);
            controller.abort(new Error('lease_lost'));
          }
        } catch (e) {
          logger.warn('[worker] falha ao renovar lease:', e.message);
        }
      }, renewMs);
      renewTimer.unref?.();

      // Teto de runtime NA LINHA do job (lição L4): aborta este job sem
      // bloquear o poll dos demais.
      const capMs = Math.max(1000, Number(job.runtimeCapSeconds || 300) * 1000);
      const capped = new Promise((_, reject) => {
        capTimer = setTimeout(() => {
          controller.abort(new Error('runtime_cap_exceeded'));
          reject(new Error(`runtime_cap_exceeded (${job.runtimeCapSeconds}s)`));
        }, capMs);
        capTimer.unref?.();
      });

      await Promise.race([
        executor(job, { tenant: tenantId, subdomain, plan, db, logger, signal: controller.signal }),
        capped,
      ]);

      const ok = await queue.complete(db, { ID: job.ID, owner: job.owner, logger });
      if (!ok) {
        logger.warn(`[worker] job ${job.ID} concluído mas posse já era de outro dono — sucesso NÃO reportado`);
        return { outcome: 'lost' };
      }
      return { outcome: 'completed' };
    } catch (e) {
      const r = await queue.fail(db, {
        ID: job.ID, owner: job.owner, error: e, retry: true,
        attempts: job.attempts, maxAttempts: job.maxAttempts,
        backoffBaseSeconds: cfg.backoffBaseSeconds, logger,
      });
      if (r === false) {
        logger.warn(`[worker] posse perdida ao registrar falha de ${job.ID}`);
        return { outcome: 'lost' };
      }
      logger.warn(`[worker] job ${job.ID} falhou (${r.outcome}): ${e.message}`);
      return { outcome: r.outcome };
    } finally {
      if (renewTimer) clearInterval(renewTimer);
      if (capTimer) clearTimeout(capTimer);
      inFlight.delete(job.ID);
    }
  }

  /** Um ciclo completo: percorre os tenants ativos, reivindica e executa. */
  async function tick() {
    const tenants = await listTenants();
    const summary = { tenants: tenants.length, claimed: 0, completed: 0, failed: 0, lost: 0 };
    if (!tenants.length) return summary;

    for (const t of tenants) {
      const tenantId = t.tenantId ?? t;
      // O `listTenants` do worker é o platform-reader, que já projeta
      // `subdomain` — daqui ele viaja até o resolvedor de fonte (ADR-0023).
      const subdomain = t?.subdomain;
      try {
        await withTenant(tenantId, async (db) => {
          const job = await queue.claim(db, { owner, leaseSeconds: cfg.leaseSeconds, logger });
          if (!job) return;
          summary.claimed++;
          const { outcome } = await runJob(db, tenantId, job, subdomain, t?.plan);
          if (outcome === 'completed') summary.completed++;
          else if (outcome === 'lost') summary.lost++;
          else summary.failed++;
        });
      } catch (e) {
        logger.warn(`[worker] ciclo do tenant ${tenantId} falhou:`, e.message);
      }
    }
    return summary;
  }

  /** Um ciclo do reaper por tenant ativo. */
  async function reapTick() {
    const tenants = await listTenants();
    const total = { expired: 0, requeued: 0, failed: 0 };
    for (const t of tenants) {
      const tenantId = t.tenantId ?? t;
      try {
        await withTenant(tenantId, async (db) => {
          const r = await queue.reap(db, { backoffBaseSeconds: cfg.backoffBaseSeconds, logger });
          total.expired += r.expired; total.requeued += r.requeued; total.failed += r.failed;
          if (r.expired) logger.info(`[worker] reaper tenant ${tenantId}: ${r.expired} vencida(s), ${r.requeued} requeue, ${r.failed} terminal`);
        });
      } catch (e) {
        logger.warn(`[worker] reaper do tenant ${tenantId} falhou:`, e.message);
      }
    }
    return total;
  }

  /**
   * Um ciclo de POLÍTICAS periódicas por tenant ativo (registry
   * `./policies.js`; hoje: `scan-recovery` da F4). Mesma mecânica do reaper:
   * falha de uma política/tenant é logada e não derruba as demais.
   */
  async function policyTick() {
    const registered = policies.all();
    const summary = { tenants: 0, policies: registered.length, failures: 0 };
    if (!registered.length) return summary;
    const tenants = await listTenants();
    summary.tenants = tenants.length;
    for (const t of tenants) {
      const tenantId = t.tenantId ?? t;
      for (const [name, fn] of registered) {
        try {
          // Mesma identidade do ctx do executor: política que enfileira/resolve
          // fonte precisa do subdomínio do assinante (ADR-0023).
          await withTenant(tenantId, (db) => fn(db, { tenant: tenantId, subdomain: t?.subdomain, plan: t?.plan, logger, now: Date.now() }));
        } catch (e) {
          summary.failures++;
          logger.warn(`[worker] política '${name}' falhou no tenant ${tenantId}:`, e.message);
        }
      }
    }
    return summary;
  }

  /**
   * Devolve à fila todos os jobs em execução — chamado no SIGTERM/SIGINT.
   * **Não consome tentativa** (a lib decrementa `attempts`): o job volta como
   * se nunca tivesse sido reivindicado.
   */
  async function releaseInFlight() {
    const entries = [...inFlight.entries()];
    if (!entries.length) return { released: 0 };
    logger.info(`[worker] devolvendo ${entries.length} job(s) em execução à fila`);
    let released = 0;
    for (const [ID, { tenantId, owner: jobOwner }] of entries) {
      try {
        await withTenant(tenantId, async (db) => {
          const ok = await queue.releaseOnShutdown(db, { ID, owner: jobOwner, logger });
          if (ok) released++;
        });
      } catch (e) {
        logger.warn(`[worker] falha ao devolver job ${ID}:`, e.message);
      }
    }
    return { released };
  }

  return { owner, config: cfg, tick, reapTick, policyTick, releaseInFlight, inFlight, runJob };
}

module.exports = { createLoop, makeOwner };
