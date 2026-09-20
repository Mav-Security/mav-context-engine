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
const telemetry = require('./telemetry');

const cds = require('@sap/cds');
const LOG = cds.log('loop');

/** Token de posse: identifica ESTE processo/instância nas escritas com fencing. */
function makeOwner() {
  const instance = process.env.CF_INSTANCE_INDEX ?? '0';
  const app = process.env.VCAP_APPLICATION ? 'cf' : 'local';
  return `${app}:${instance}:${process.pid}:${require('node:crypto').randomUUID().slice(0, 8)}`;
}

/**
 * Marcador ESTÁVEL de falha terminal (PLAN E1) — job que esgotou `maxAttempts`
 * e NÃO volta para a fila.
 *
 * O token `job_terminal_failure` é contrato de OPERAÇÃO: é por ele que alerta
 * e `cf logs | grep` acham a classe inteira. Mudá-lo é breaking change para
 * quem monitora, mesmo sem nenhum teste quebrar.
 *
 * Existe separado do log humano porque, antes disto, retry e desistência
 * definitiva saíam com o MESMO texto — quem lia não conseguia distinguir "vai
 * tentar de novo" de "morreu aqui".
 */
function logTerminalFailure(logger, fields) {
  logger.warn('[worker] job_terminal_failure', fields);
}

/**
 * Cria o ciclo do worker.
 *
 * @param {object} deps
 *   - `listTenants()` → Promise<Array<{tenantId}>>
 *   - `withTenant(tenantId, fn)` → abre UMA transação no contexto do tenant,
 *     executa `fn(db)` e comita ao fim (rollback se `fn` lançar). O ciclo a
 *     chama uma vez por unidade de trabalho — claim, renovação de lease,
 *     execução e fecho —, nunca uma vez por job inteiro: é o commit de cada
 *     unidade que torna o estado da fila visível fora deste processo.
 *   - `logger`, `owner`, `config`
 */
function createLoop({
  listTenants, withTenant, logger = LOG, owner = makeOwner(), config = {},
  // FRONTEIRAS de apuração (ADR-0040 r.1): injetáveis para a suíte provar a
  // fronteira sem banco; o default é o módulo real e a tarifa real.
  metering = require('../lib/metering'),
  weights = require('../lib/credit-weights').WEIGHTS,
}) {
  const cfg = {
    leaseSeconds: Number(config.leaseSeconds) > 0 ? Number(config.leaseSeconds) : 60,
    backoffBaseSeconds: Number(config.backoffBaseSeconds) > 0 ? Number(config.backoffBaseSeconds) : 30,
    ...config,
  };

  /** Jobs em execução AGORA — usado pelo shutdown para devolvê-los. */
  const inFlight = new Map();   // ID → { tenantId, owner }

  /**
   * Sensor de backlog criado UMA vez por loop: o cooldown mora no estado dele
   * (mapa por tenant), então recriá-lo a cada tick zeraria a janela e o warn
   * voltaria a sair a cada 5 min — o defeito que o cooldown existe para evitar.
   */
  const backlogSensor = telemetry.makeBacklogSensor({
    warnSeconds: cfg.backlogWarnSeconds,
    cooldownSeconds: cfg.backlogWarnCooldownSeconds,
    logger,
  });

  /**
   * Executa um job já reivindicado, com renovação de lease e teto de runtime.
   * Fecha SEMPRE com fencing; `false` no fecho = posse perdida (o reaper já
   * requeueou e outro dono assumiu) → loga e **não** reporta sucesso.
   *
   * NÃO recebe `db`: abre uma transação por UNIDADE DE TRABALHO (renovação,
   * execução, fecho). Enquanto as três corriam na mesma root tx do claim,
   * (a) a renovação de lease não era visível ao reaper de outro processo, que
   * requeueava job vivo; (b) o fecho comitava junto com o que o executor já
   * tinha escrito, então uma falha depois de um efeito parcial persistia esse
   * efeito; e (c) nenhum observador via o claim enquanto o job corria.
   *
   * `subdomain` atravessa até o ctx do executor por exigência do ADR-0023: é o
   * que permite resolver a destination da fonte na subaccount DO ASSINANTE. O
   * worker continua sem saber o que é SCAN — só carrega a identidade do tenant.
   *
   * `plan` (tier) viaja pelo mesmo motivo, para a retenção: o executor
   * re-clampa as janelas do payload, e o clamp precisa do tier para saber quais
   * são os defaults quando um valor está ausente ou fora da faixa.
   */
  async function runJob(tenantId, job, subdomain, plan) {
    inFlight.set(job.ID, { tenantId, owner: job.owner });
    const controller = new AbortController();
    const startedAt = Date.now();
    let renewTimer = null;
    let capTimer = null;

    try {
      const executor = executors.get(job.kind);
      if (!executor) {
        // Comportamento permanente (P7): kind sem dono falha limpo e some da
        // fila ao esgotar tentativas — nunca fica preso em RUNNING.
        logger.warn(`[worker] sem executor para kind='${job.kind}' (job ${job.ID}) — falhando com retry`);
        const r = await withTenant(tenantId, (db) => queue.fail(db, {
          ID: job.ID, owner: job.owner, error: 'no_executor_for_kind', retry: true,
          attempts: job.attempts, maxAttempts: job.maxAttempts,
          backoffBaseSeconds: cfg.backoffBaseSeconds, logger,
        }));
        if (r === false) logger.warn(`[worker] posse perdida ao falhar ${job.ID} — ignorando`);
        if (r !== false && r.outcome === 'failed') {
          // `job.attempts` JÁ é a tentativa em curso: o claim incrementa e
          // devolve o valor novo (`job-queue.js:226`). Somar 1 aqui faria o log
          // divergir da linha do banco que o operador consulta ao lado.
          logTerminalFailure(logger, {
            ID: job.ID, kind: job.kind, attempts: job.attempts,
            error: 'no_executor_for_kind', durationMs: Date.now() - startedAt,
          });
        }
        return { outcome: r === false ? 'lost' : r.outcome };
      }

      // Renovação a 1/3 do lease: o reaper só alcança processo morto ou travado.
      // Em transação PRÓPRIA e curta — renovação presa na transação do executor
      // não é visível a outro processo, e o reaper de lá requeueia job vivo.
      const renewMs = Math.max(1000, Math.floor((cfg.leaseSeconds * 1000) / 3));
      renewTimer = setInterval(async () => {
        try {
          const alive = await withTenant(tenantId, (db) => queue.renewLease(db, { ID: job.ID, owner: job.owner, leaseSeconds: cfg.leaseSeconds, logger }));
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

      // Transação do EXECUTOR: o que ele escreve comita junto, e só isso. Uma
      // falha no meio desfaz o efeito parcial dele sem levar o fecho junto.
      const execStartedAt = Date.now();
      const resultado = await Promise.race([
        withTenant(tenantId, (db) => executor(job, { tenant: tenantId, subdomain, plan, db, logger, signal: controller.signal })),
        capped,
      ]);
      const execMs = Date.now() - execStartedAt;

      // Transação do FECHO, separada: é ela que o observador externo enxerga.
      const ok = await withTenant(tenantId, (db) => queue.complete(db, { ID: job.ID, owner: job.owner, logger }));
      if (!ok) {
        logger.warn(`[worker] job ${job.ID} concluído mas posse já era de outro dono — sucesso NÃO reportado`);
        return { outcome: 'lost' };
      }
      // FRONTEIRA (ADR-0040 r.1/r.2): só o `completed` apura — e apura DEPOIS do
      // fecho comitado, em memória, sem tocar o banco aqui. `usage` é a
      // quantidade que o executor DECLAROU (evento aceito, byte gravado,
      // mensagem entregue); chave fora da tarifa é WARN, nunca preço inventado.
      metering.emit({ tenant: tenantId, metric: 'jobRuns', dimension: job.kind, units: 1 });
      metering.emit({ tenant: tenantId, metric: 'jobMillis', dimension: job.kind, units: execMs });
      for (const [metric, units] of Object.entries((resultado && resultado.usage) || {})) {
        if (!weights[metric]) {
          logger.warn(`[metering] executor ${job.kind} declarou '${metric}' sem tarifa — ignorado`);
          continue;
        }
        metering.emit({ tenant: tenantId, metric, units });
      }
      logger.info(`[worker] job ${job.ID} (${job.kind}) concluído em ${execMs}ms`);
      return { outcome: 'completed' };
    } catch (e) {
      // Fecho de falha em transação própria: roda DEPOIS do rollback da
      // transação do executor, então `attempts+1` e `lastError` sobrevivem ao
      // que o executor tiver desfeito.
      const r = await withTenant(tenantId, (db) => queue.fail(db, {
        ID: job.ID, owner: job.owner, error: e, retry: true,
        attempts: job.attempts, maxAttempts: job.maxAttempts,
        backoffBaseSeconds: cfg.backoffBaseSeconds, logger,
      }));
      if (r === false) {
        logger.warn(`[worker] posse perdida ao registrar falha de ${job.ID}`);
        return { outcome: 'lost' };
      }
      const durationMs = Date.now() - startedAt;
      logger.warn(`[worker] job ${job.ID} falhou (${r.outcome}) em ${durationMs}ms: ${e.message}`);
      // Só o desfecho TERMINAL ganha marcador: `retry` volta para a fila e não
      // é notícia de operação — alertar nele afogaria o sinal que importa.
      if (r.outcome === 'failed') {
        logTerminalFailure(logger, {
          ID: job.ID, kind: job.kind, attempts: job.attempts, error: e.message, durationMs,
        });
      }
      return { outcome: r.outcome };
    } finally {
      if (renewTimer) clearInterval(renewTimer);
      if (capTimer) clearTimeout(capTimer);
      inFlight.delete(job.ID);
    }
  }

  /** Um ciclo completo: percorre os tenants ativos, reivindica e executa. */
  async function tick() {
    const startedAt = Date.now();
    const tenants = await listTenants();
    const summary = { tenants: tenants.length, claimed: 0, completed: 0, failed: 0, lost: 0, durationMs: 0 };
    if (!tenants.length) { summary.durationMs = Date.now() - startedAt; return summary; }

    for (const t of tenants) {
      const tenantId = t.tenantId ?? t;
      // O `listTenants` do worker é o platform-reader, que já projeta
      // `subdomain` — daqui ele viaja até o resolvedor de fonte (ADR-0023).
      const subdomain = t?.subdomain;
      try {
        // (1) O claim vive numa transação PRÓPRIA e comita antes de o executor
        //     começar: é o commit que torna `RUNNING`/`lockedBy`/`attempts+1`
        //     visível ao reaper de outro processo, ao /health e ao operador.
        const job = await withTenant(tenantId, (db) => queue.claim(db, { owner, leaseSeconds: cfg.leaseSeconds, logger }));
        if (!job) continue;
        summary.claimed++;
        // (2) Execução e fecho abrem as transações deles (ver `runJob`).
        const { outcome } = await runJob(tenantId, job, subdomain, t?.plan);
        if (outcome === 'completed') summary.completed++;
        else if (outcome === 'lost') summary.lost++;
        else summary.failed++;
      } catch (e) {
        logger.warn(`[worker] ciclo do tenant ${tenantId} falhou:`, e.message);
      }
    }
    summary.durationMs = Date.now() - startedAt;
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
          // Agregado, e não 1 linha por job: `reap()` devolve contagens e a lib
          // NÃO muda por causa de log (P5). O marcador é o mesmo do caminho de
          // execução — quem alerta filtra um token só.
          if (r.failed > 0) logTerminalFailure(logger, { tenant: tenantId, count: r.failed, source: 'reaper' });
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
        const inicio = Date.now();
        try {
          // Mesma identidade do ctx do executor: política que enfileira/resolve
          // fonte precisa do subdomínio do assinante (ADR-0023).
          await withTenant(tenantId, (db) => fn(db, { tenant: tenantId, subdomain: t?.subdomain, plan: t?.plan, logger, now: Date.now() }));
          // FRONTEIRA de política (ADR-0040 r.1): só o sucesso apura; a falha
          // fica no WARN abaixo. Peso zero na tarifa = custo do fornecedor,
          // visível no custo de servir, nunca no débito.
          metering.emit({ tenant: tenantId, metric: 'policyRuns', dimension: name, units: 1 });
          metering.emit({ tenant: tenantId, metric: 'policyMillis', dimension: name, units: Date.now() - inicio });
        } catch (e) {
          summary.failures++;
          logger.warn(`[worker] política '${name}' falhou no tenant ${tenantId}:`, e.message);
        }
      }
    }
    return summary;
  }

  /**
   * Um ciclo de TELEMETRIA por tenant ativo (PLAN E3): lê o agregado da fila e
   * a idade do backlog de classificação, publica 1 linha estruturada por tenant
   * e alimenta o sensor de warn. Mesma mecânica do reaper: falha de um tenant é
   * logada e não derruba os demais.
   *
   * SÓ LEITURA (P5) — a única escrita é `stdout`.
   *
   * O retorno alimenta o `/health` (`index.js` guarda em `state.lastTelemetry`).
   */
  async function telemetryTick() {
    const tenants = await listTenants();
    const out = { at: new Date().toISOString(), tenants: [] };
    for (const t of tenants) {
      const tenantId = t.tenantId ?? t;
      try {
        await withTenant(tenantId, async (db) => {
          const startedAt = Date.now();
          const snapshot = await telemetry.collect(db);
          const tickDurationMs = Date.now() - startedAt;
          // GATE (§3.3): sem matriz ativa e publicada, o classificador ADIA de
          // propósito — backlog ali é pausa de onboarding, não atraso. Passar
          // `null` mantém o sensor calado E limpa o estado dele, enquanto a
          // linha de telemetria continua publicando a idade CRUA (a F4c vai
          // querer o valor mesmo pausado).
          backlogSensor.observe(tenantId, snapshot.hasActiveMatrix ? snapshot.oldestUnclassifiedAgeSeconds : null);
          logger.info('[worker] telemetry', { tenant: tenantId, ...snapshot, tickDurationMs });
          out.tenants.push({ tenant: tenantId, ...snapshot, tickDurationMs });
        });
      } catch (e) {
        logger.warn(`[worker] telemetria do tenant ${tenantId} falhou:`, e.message);
      }
    }
    return out;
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

  return { owner, config: cfg, tick, reapTick, policyTick, telemetryTick, releaseInFlight, inFlight, runJob };
}

module.exports = { createLoop,};
