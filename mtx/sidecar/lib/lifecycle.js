'use strict';

// ══════════════════════════════════════════════════════════════════
// mtx/sidecar/lib/lifecycle.js — hooks de ciclo de vida SaaS + purge-sweep.
//
// Vive no SIDECAR (finding F1 do PROMPT): SaasProvisioningService e
// DeploymentService são in-process AQUI, não no srv. Separado de
// server.js para ser testável com stubs (mutações M1/M2).
//
// Contrato mtxs conferido no source instalado (ETAPA 0 + abstract-
// provisioning-service.js): o DELETE default deleta o container via
// DeploymentService e envia o callback assíncrono ao saas-registry
// por `_sendCallback` — ao suprimir o default, ESTE módulo passa a
// dever o callback (senão o unsubscribe pende no cockpit até o
// timeout de 300 s do registry).
// ══════════════════════════════════════════════════════════════════

const platform = require('./platform');
const aiRg = require('./ai-rg');

const cds = require('@sap/cds');
const LOG = cds.log('sidecar-lifecycle');

const { positiveIntEnv, nonNegativeIntEnv, intEnvEntre } = require('./env');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Grace efetiva: override por tenant (settings) > env do sidecar > default do registry. */
function graceDaysFor(override, env = process.env) {
  if (override != null && override !== '') {
    const n = Number(override);
    if (Number.isInteger(n) && n >= 0 && n <= 365) return n;
  }
  return intEnvEntre(env, 'PURGE_GRACE_DAYS_DEFAULT', 0, 365, platform.DEFAULT_PURGE_GRACE_DAYS);
}

function isPurgeDue(unsubscribedAt, graceDays, nowMs) {
  if (!unsubscribedAt) return false;
  const t = typeof unsubscribedAt === 'number' ? unsubscribedAt : Date.parse(unsubscribedAt);
  if (Number.isNaN(t)) return false;
  return nowMs - t >= graceDays * MS_PER_DAY;
}

/** zid nos payloads do saas-registry (subscribedTenantId) ou na rota /tenant/{id}. */
function tenantOf(req) {
  return req?.data?.subscribedTenantId
    ?? (Array.isArray(req?.params) ? (req.params[0]?.subscribedTenantId ?? req.params[0]) : null)
    ?? req?.data?.tenant ?? null;
}

/**
 * Plano da assinatura no payload do callback — ou `null` quando ele não viaja.
 *
 * **Medido, não suposto** (F8a): a lista abaixo são os campos que o SaaS
 * Provisioning usa nas variantes documentadas do callback; o passo
 * `subscription-payload-keys` do hook registra as chaves REAIS de cada entrega,
 * e é ele que confirma qual delas esta landscape usa. Nenhum campo é inventado:
 * chave desconhecida ⇒ `null` ⇒ o plano continua vindo do caminho do operador,
 * e o produto não passa a acreditar num tier que ninguém lhe disse.
 *
 * Valor fora do catálogo de tiers também vira `null` — normalizar em silêncio
 * faria um plano novo do cockpit ser tratado como gratuito sem rastro.
 */
function planoDoCallback(data) {
  if (!data) return null;
  const bruto = data.subscriptionAppPlan ?? data.planName ?? data.plan ?? data.subscriptionPlan ?? null;
  if (!bruto || typeof bruto !== 'string') return null;
  const nome = bruto.trim().toUpperCase();
  return platform.TIERS.includes(nome) ? nome : null;
}

function registerHooks({ provisioning, deployment, db, cds, logger = LOG, callbackDelayMs = 5000 }) {
  // Falha de anotação NUNCA derruba a assinatura (a plataforma ANOTA o ciclo
  // de vida, não o controla — PLAN §2). Exceção: o override do DELETE, onde
  // perder o registro significaria vazar o container para sempre.
  const annotate = async (fn, label) => {
    try { await fn(); }
    catch (e) { logger.warn(`[lifecycle] anotação '${label}' falhou:`, e.message); }
  };

  // Subscribe (UPDATE tenant): anota ONBOARDING no ato do pedido.
  provisioning.after('UPDATE', 'tenant', async (_, req) => {
    const tenant = tenantOf(req);
    if (!tenant || tenant === 't0') return;
    const subdomain = req.data?.subscribedSubdomain ?? '';
    const now = new Date().toISOString();
    // A CRIAÇÃO DA LINHA NÃO É ANOTAÇÃO (A12). Todo o resto deste bloco é: a
    // plataforma anota o ciclo de vida e perder um registro é aceitável. A
    // linha em `Tenants`, não — sem ela o tenant fica ACTIVE para o cockpit e
    // INEXISTENTE para o produto: nenhum job é agendado, a porta push responde
    // 404 e `markUnsubscribed` atualiza zero linhas sem lançar. O assinante
    // paga por um serviço que nunca roda, e nada acusa.
    const plan = planoDoCallback(req.data);
    await platform.upsertOnSubscribe(db, { tenantId: tenant, subdomain, plan: plan ?? undefined, now });

    await annotate(async () => {
      // F8a — o plano da assinatura decide limites no caminho de escrita, então
      // precisa vir do callback quando ele o traz. O nome do campo NÃO é
      // suposto: `planoDoCallback` lê os candidatos conhecidos e o passo abaixo
      // registra as CHAVES REAIS do payload, que é o que fecha a medição no DEV
      // (a lição da DT-CTX-EM-CONTRACT-01: contrato de plataforma se mede).
      if (plan) {
        // Assinatura já existente que mudou de plano: upgrade sem reprovisionar.
        await platform.setPlan(db, tenant, plan, now);
      }
      await platform.log(db, tenant, 'subscription-received', 'OK',
        JSON.stringify({ subdomain, eventType: req.data?.eventType ?? null, plan: plan ?? null }), now);
      await platform.log(db, tenant, 'subscription-payload-keys', 'OK',
        JSON.stringify(Object.keys(req.data || {})).slice(0, 1000), now);
      // Fluxo SÍNCRONO (e re-subscribe na grace): o deploy do container roda
      // DENTRO do on-handler, antes deste after — o markActive do deployment
      // achou a tabela vazia. A verdade é o DeploymentService: container já
      // presente ⇒ ACTIVE agora; ausente (assíncrono) ⇒ o after('subscribe')
      // promove quando o job deployar.
      const user = cds ? new cds.User.Privileged() : undefined;
      const tenants = await deployment.tx({ user }, (tx) => tx.getTenants());
      if (Array.isArray(tenants) && tenants.includes(tenant)) {
        await platform.markActive(db, tenant, now);
        await platform.log(db, tenant, 'container-deployed', 'OK',
          'container já presente no ato do subscribe (fluxo síncrono ou grace)', now);
      }
    }, 'subscription-received');
    // IA-F0 (ADR-0011 r.3): RG por tenant no AI Core, best-effort no ato da
    // assinatura — annotate próprio: falha loga e NUNCA derruba a assinatura.
    // A GARANTIA é o ensureResourceGroup da 1ª chamada de IA (srv/lib/ai/).
    await annotate(() => aiRg.ensure(tenant, logger), 'ai-resource-group');
  });

  // Container do tenant efetivamente deployado → ACTIVE.
  deployment.after('subscribe', async (_, req) => {
    const tenant = req.data?.tenant;
    if (!tenant || tenant === 't0') return;
    const now = new Date().toISOString();
    await annotate(async () => {
      await platform.markActive(db, tenant, now);
      await platform.log(db, tenant, 'container-deployed', 'OK', null, now);
    }, 'container-deployed');
  });

  // ── GUARDA CRÍTICA (mutação M1) ───────────────────────────────────
  // Override do unsubscribe: prepend coloca este handler ANTES do
  // default do mtxs e, como on-handler que NÃO chama next(), o default
  // (deleção imediata do container) nunca roda. O container só morre
  // no purge-sweep, após a grace (ADR-0016).
  const graceHold = async (req) => {
    const tenant = tenantOf(req);
    if (!tenant) return void logger.warn('[lifecycle] DELETE tenant sem zid — ignorado');
    if (tenant === 't0') return; // t0 é infra do mtxs, sem grace de produto
    const now = new Date().toISOString();
    // Sem o registro, o container vazaria para sempre: qualquer falha aqui
    // PROPAGA — a resposta não-2xx do DELETE já sinaliza a falha ao registry,
    // que re-tenta o unsubscribe (não enviar callback FAILED: mesma corrida do F17).
    await platform.markUnsubscribed(db, tenant, now);
    const pkg = await platform.closurePackage(db, tenant);
    await platform.log(db, tenant, 'unsubscribe-grace-hold', 'OK', JSON.stringify(pkg), now);
    logger.info(`[lifecycle] tenant ${tenant} INACTIVE — container retido pela grace`);
    // Callback ao registry SÓ DEPOIS da resposta do DELETE (finding F17): o
    // saas-manager registra a operação assíncrona ao receber o 2xx — callback
    // inline chega cedo demais e é rejeitado com 500. O timer herda o
    // AsyncLocalStorage, então _sendCallback ainda enxerga cds.context.http.
    const t = setTimeout(async () => {
      try { await provisioning._sendCallback('SUCCEEDED', 'Tenant deletion accepted (grace hold)'); }
      catch (e) { logger.warn('[lifecycle] callback do unsubscribe falhou (registry pode re-tentar):', e.message); }
    }, callbackDelayMs);
    t.unref?.();
  };
  graceHold.__mavGraceHold = true; // marcador para o teste de ordem na cadeia real
  provisioning.prepend((srv) => srv.on('DELETE', 'tenant', graceHold));
}

/** Uma varredura: INACTIVE com grace vencida → deleção via mtxs → PURGED. */
async function purgeSweep({ deployment, db, cds, nowMs = Date.now(), logger = LOG }) {
  const inactive = await platform.listInactive(db);
  const due = inactive.filter((r) => isPurgeDue(r.unsubscribedAt, graceDaysFor(r.graceOverride), nowMs));
  let purged = 0;
  for (const r of due) {
    const now = new Date(nowMs).toISOString();
    try {
      // ── CALL SITE DA DELEÇÃO (mutação M2) ─────────────────────────
      // Direto no DeploymentService — caminho que NÃO passa pelo nosso
      // override (que está no SaasProvisioningService).
      const user = cds ? new cds.User.Privileged() : undefined;
      await deployment.tx({ user }, (tx) => tx.unsubscribe(r.tenantId));
      await platform.markPurged(db, r.tenantId, now);
      await platform.log(db, r.tenantId, 'container-purged', 'OK', null, now);
      // IA-F0: o RG do tenant sai com o pacote de encerramento (best-effort —
      // ai-rg.remove nunca lança; órfão fica para o runbook §6).
      await aiRg.remove(r.tenantId, logger);
      purged++;
    } catch (e) {
      if (e?.statusCode === 404 || e?.status === 404) {
        // Container já não existe: só falta a plataforma reconhecer.
        await platform.markPurged(db, r.tenantId, now);
        await platform.log(db, r.tenantId, 'container-purged', 'OK', 'container já ausente (404)', now);
        await aiRg.remove(r.tenantId, logger);   // IA-F0: idem ao caminho normal
        purged++;
      } else {
        logger.warn(`[lifecycle] purge de ${r.tenantId} falhou (retry na próxima varredura):`, e.message);
        try { await platform.log(db, r.tenantId, 'container-purged', 'FAILED', e.message, now); }
        catch { /* log é anotação — nunca derruba a varredura */ }
      }
    }
  }
  if (inactive.length) logger.info(`[lifecycle] purge-sweep: ${inactive.length} INACTIVE, ${due.length} vencidas, ${purged} purgadas`);
  return { inactive: inactive.length, due: due.length, purged };
}

/** Boot + a cada PURGE_SWEEP_INTERVAL_MS (migração para fila única de jobs = DT registrada). */
function startSweepTimer({ deployment, db, cds, logger = LOG, env = process.env }) {
  if ((env.PURGE_SWEEP_ENABLED ?? 'true') === 'false') {
    logger.info('[lifecycle] purge-sweep desligado por PURGE_SWEEP_ENABLED=false');
    return null;
  }
  const intervalMs = positiveIntEnv(env, 'PURGE_SWEEP_INTERVAL_MS', 6 * 60 * 60 * 1000);
  const initialDelayMs = nonNegativeIntEnv(env, 'PURGE_SWEEP_INITIAL_DELAY_MS', 90 * 1000);
  const run = () => purgeSweep({ deployment, db, cds, logger })
    .catch((e) => logger.warn('[lifecycle] purge-sweep abortou:', e.message));
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  const kickoff = setTimeout(run, initialDelayMs);
  kickoff.unref?.();
  logger.info(`[lifecycle] purge-sweep agendado: boot+${initialDelayMs}ms, depois a cada ${intervalMs}ms`);
  return timer;
}

module.exports = { registerHooks, purgeSweep, startSweepTimer, graceDaysFor, isPurgeDue,};
