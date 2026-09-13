'use strict';

// ══════════════════════════════════════════════════════════════════
// mtx/sidecar/lib/platform.js — ponto ÚNICO de acesso às tabelas da
// PLATAFORMA (container do provider) a partir do sidecar.
//
// Por que SQL cru (exceção à regra CQN-first de cap-backend §L5): o
// modelo carregado pelo sidecar é o de TENANT (é ele que o sidecar
// deploya nos assinantes) — as entidades de db-platform/ NÃO existem
// no CSN daqui, logo não há CQN possível. Todo SQL é parametrizado
// (placeholders `?`), concentrado neste arquivo e em nenhum outro.
//
// Nomes de tabela/coluna: exatamente os do DDL gerado em
// gen/db-platform/src/gen/*.hdbtable (case preservado; "AT" é
// palavra reservada e vai sempre quotada). Aliases de SELECT sempre
// quotados para o mesmo case chegar em HANA e em sqlite (testes).
// ══════════════════════════════════════════════════════════════════

const crypto = require('node:crypto');

const T_TENANTS = 'mav_context_platform_Tenants';
const T_SETTINGS = 'mav_context_platform_TenantSettings';
const T_LOG = 'mav_context_platform_ProvisioningLog';

// Espelho de srv/lib/tenant-identifiers.js — o pacote do sidecar não
// enxerga srv/ após o build (gen/mtx/sidecar é auto-contido). A
// paridade entre as duas implementações é garantida por teste
// discriminador (test/lib/test-sidecar-lifecycle.js).
function derivePrefix(zid) {
  if (!zid || typeof zid !== 'string') throw new Error('zid obrigatório para derivar storagePrefix');
  return 't_' + crypto.createHash('sha256').update(zid, 'utf8').digest('hex').slice(0, 16);
}

// Espelho do default de PURGE_GRACE_DAYS do registry
// (srv/lib/tenant-settings-registry.js) — paridade idem.
const DEFAULT_PURGE_GRACE_DAYS = 30;

const AGENT = 'mtx-sidecar';

// Tiers conhecidos do produto — espelho de TIER_DEFAULTS
// (srv/lib/tenant-settings-registry.js), pelo mesmo motivo do
// DEFAULT_PURGE_GRACE_DAYS acima: o sidecar não enxerga srv/ após o build. A
// paridade é conferida por teste discriminador.
const TIERS = Object.freeze(['FREE', 'STANDARD']);
const TIER_PADRAO = 'FREE';

async function upsertOnSubscribe(db, { tenantId, subdomain, plan = TIER_PADRAO, now }) {
  const rows = await db.run(
    `SELECT COUNT(*) AS "n" FROM ${T_TENANTS} WHERE tenantId = ?`, [tenantId]);
  const exists = Number(rows?.[0]?.n) > 0;
  if (exists) {
    // Rede de segurança para o resíduo LEGADO (linhas purgadas antes de o
    // expurgo passar a limpar settings): reassinar um tenantId que estava
    // `PURGED` não pode ressuscitar override de outra assinatura.
    const purgado = await db.run(
      `SELECT COUNT(*) AS "n" FROM ${T_TENANTS} WHERE tenantId = ? AND status = 'PURGED'`, [tenantId]);
    if (Number(purgado?.[0]?.n) > 0) {
      await db.run(`DELETE FROM ${T_SETTINGS} WHERE tenant_tenantId = ?`, [tenantId]);
    }
    // Re-subscribe (inclusive dentro da grace): reativa e limpa o encerramento.
    await db.run(
      `UPDATE ${T_TENANTS}
          SET subdomain = ?, status = 'ONBOARDING', subscribedAt = ?,
              unsubscribedAt = NULL, modifiedAt = ?, modifiedBy = ?
        WHERE tenantId = ?`,
      [subdomain, now, now, AGENT, tenantId]);
  } else {
    // O plano deixou de ser literal (F8a): ele decide limites no caminho de
    // escrita, então precisa vir de quem sabe — o chamador, que o lê do
    // callback do registry quando ele viaja lá. Default explícito, nunca
    // embutido no SQL: plano desconhecido cai no gratuito e fica visível.
    const tier = TIERS.includes(plan) ? plan : TIER_PADRAO;
    await db.run(
      `INSERT INTO ${T_TENANTS}
         (createdAt, createdBy, modifiedAt, modifiedBy,
          tenantId, subdomain, plan, storagePrefix, status, subscribedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ONBOARDING', ?)`,
      [now, AGENT, now, AGENT, tenantId, subdomain, tier, derivePrefix(tenantId), now]);
  }
  return { existed: exists };
}

/**
 * Muda o tier da assinatura — o **upgrade sem reprovisionar** (F8a).
 *
 * Só toca o container do provider: nenhum deploy, nenhum re-subscribe, nada no
 * container do assinante. O `srv` passa a enxergar o plano novo no fim do TTL
 * do cache (`TENANT_PLAN_TTL_SECONDS`).
 *
 * **Idempotente por desenho**: escreve (e registra trilha) só quando o valor
 * MUDA — assinatura reprocessada pelo registry, que reentrega o mesmo evento,
 * não pode encher o `ProvisioningLog` de mudanças que não aconteceram.
 *
 * **Plano desconhecido é RECUSADO, não normalizado**: normalizar em silêncio
 * esconderia um tier criado no cockpit e não acompanhado pelo código — o
 * cliente pagaria por um plano que o produto trata como outro.
 *
 * @returns {Promise<{changed: boolean, from: string|null, to: string}>}
 */
async function setPlan(db, tenantId, plan, now) {
  if (!tenantId) throw new Error('setPlan: tenantId obrigatório');
  if (!TIERS.includes(plan)) {
    throw new Error(`setPlan: plano '${plan}' fora do catálogo de tiers (${TIERS.join(', ')})`);
  }
  const rows = await db.run(
    `SELECT plan AS "plan" FROM ${T_TENANTS} WHERE tenantId = ?`, [tenantId]);
  const atual = rows?.[0]?.plan ?? null;
  if (atual === null) return { changed: false, from: null, to: plan };   // tenant inexistente: nada a mudar
  if (atual === plan) return { changed: false, from: atual, to: plan };

  await db.run(
    `UPDATE ${T_TENANTS} SET plan = ?, modifiedAt = ?, modifiedBy = ? WHERE tenantId = ?`,
    [plan, now, AGENT, tenantId]);
  await log(db, tenantId, 'plan-changed', 'OK', JSON.stringify({ from: atual, to: plan }), now);
  return { changed: true, from: atual, to: plan };
}

async function markActive(db, tenantId, now) {
  await db.run(
    `UPDATE ${T_TENANTS} SET status = 'ACTIVE', modifiedAt = ?, modifiedBy = ?
      WHERE tenantId = ? AND status <> 'PURGED'`,
    [now, AGENT, tenantId]);
}

async function markUnsubscribed(db, tenantId, now) {
  await db.run(
    `UPDATE ${T_TENANTS}
        SET status = 'INACTIVE', unsubscribedAt = ?, modifiedAt = ?, modifiedBy = ?
      WHERE tenantId = ? AND status <> 'PURGED'`,
    [now, now, AGENT, tenantId]);
}

/**
 * Marca o tenant como purgado E apaga os overrides dele
 * (DT-CTX-PURGE-SETTINGS-01).
 *
 * O expurgo deletava o container e a linha de `Tenants` virava `PURGED`,
 * mas `TenantSettings` ficava intacta: reassinar o MESMO `tenantId` depois
 * herdava os overrides antigos em silêncio — medido no DEV, um
 * `PURGE_GRACE_DAYS = 0` sobreviveu ao expurgo, e a reassinatura nasceria
 * sem carência nenhuma de unsubscribe.
 *
 * A ordem importa: o DELETE vem ANTES do UPDATE, na MESMA passagem. Apagar
 * depois deixaria a janela em que a linha já é `PURGED` mas o override
 * ainda decide a carência; e apagar sem marcar `PURGED` perderia o estado
 * do ciclo. Ambos falham para o mesmo lado: um tenant preso em decisão
 * antiga.
 */
async function markPurged(db, tenantId, now) {
  await db.run(`DELETE FROM ${T_SETTINGS} WHERE tenant_tenantId = ?`, [tenantId]);
  await db.run(
    `UPDATE ${T_TENANTS} SET status = 'PURGED', modifiedAt = ?, modifiedBy = ?
      WHERE tenantId = ?`,
    [now, AGENT, tenantId]);
}

/** Pacote de encerramento (PROMPT 3.2): linha de Tenants + settings, para o log. */
async function closurePackage(db, tenantId) {
  const tenants = await db.run(
    `SELECT tenantId AS "tenantId", subdomain AS "subdomain", plan AS "plan",
            storagePrefix AS "storagePrefix", status AS "status",
            subscribedAt AS "subscribedAt", unsubscribedAt AS "unsubscribedAt"
       FROM ${T_TENANTS} WHERE tenantId = ?`, [tenantId]);
  const settings = await db.run(
    `SELECT paramName AS "paramName", paramValue AS "paramValue"
       FROM ${T_SETTINGS} WHERE tenant_tenantId = ?`, [tenantId]);
  return { tenant: tenants?.[0] ?? null, settings: settings ?? [] };
}

/** INACTIVE + override de PURGE_GRACE_DAYS (se houver) — due-ness é decidida em lifecycle.js. */
async function listInactive(db) {
  const rows = await db.run(
    `SELECT t.tenantId AS "tenantId", t.unsubscribedAt AS "unsubscribedAt",
            s.paramValue AS "graceOverride"
       FROM ${T_TENANTS} t
       LEFT JOIN ${T_SETTINGS} s
         ON s.tenant_tenantId = t.tenantId AND s.paramName = 'PURGE_GRACE_DAYS'
      WHERE t.status = 'INACTIVE'`);
  return rows ?? [];
}

/**
 * Trilha idempotente por passo (PROMPT 3.1): um passo OK já registrado para o
 * tenant não é reinserido em retries; FAILED sempre entra (cada tentativa conta).
 */
/**
 * Passos cuja linha CARREGA VALOR — para eles a dedupe por (tenant, passo, OK)
 * é errada (A73). "O container foi criado" é idempotente e uma linha basta;
 * "o plano mudou de FREE para STANDARD" é um FATO datado, e da segunda mudança
 * em diante a dedupe apagava a história comercial do assinante da trilha que
 * existe justamente para guardá-la. Lista explícita: passo novo entra aqui por
 * decisão, não por acidente.
 */
const PASSOS_COM_VALOR = new Set(['plan-changed', 'subscription-payload-keys']);

async function log(db, tenantId, step, status, detail, now) {
  if (status === 'OK' && !PASSOS_COM_VALOR.has(step)) {
    const rows = await db.run(
      `SELECT COUNT(*) AS "n" FROM ${T_LOG}
        WHERE tenant = ? AND step = ? AND status = 'OK'`, [tenantId, step]);
    if (Number(rows?.[0]?.n) > 0) return { inserted: false };
  }
  await db.run(
    `INSERT INTO ${T_LOG} (ID, tenant, step, status, detail, "AT")
     VALUES (?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), tenantId, step, status,
     detail == null ? null : String(detail).slice(0, 1000), now]);
  return { inserted: true };
}

module.exports = {
  derivePrefix, DEFAULT_PURGE_GRACE_DAYS, TIERS,
  upsertOnSubscribe, setPlan, markActive, markUnsubscribed, markPurged,
  closurePackage, listInactive, log,
};
