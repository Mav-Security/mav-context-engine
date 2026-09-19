'use strict';

/**
 * platform-reader.js — leitura e **escrita governada** do container da
 * PLATAFORMA (provider) a partir do `srv`/worker. Consumidores: o worker
 * precisa saber **quais tenants existem** para percorrer as filas (a fila é
 * por tenant — ADR-0014), e a action `setTenantParameter` (ADMIN_CONSUMO)
 * grava o override de knob do próprio tenant por aqui.
 *
 * LEITURA é fail-open/safe (WARN + default do tier — janela padrão nunca é
 * "sem retenção"); a ESCRITA (`writeTenantSetting`) é **fail-closed** com erro
 * tipado `platform_unavailable`: aceitar um teto e não gravá-lo seria mentir
 * para o cliente — divergência DELIBERADA em relação aos readers (PLAN
 * ADMIN_CONSUMO §4.1).
 *
 * Por que SQL cru aqui (segundo e último ponto único autorizado — PLAN P3/L5):
 * o modelo da plataforma (`db-platform/`) **não está no CSN do srv** — ele é
 * deployado no container do provider por um deployer próprio. Sem entidade no
 * modelo, CQL é impossível; o acesso é por driver, exatamente como o
 * `mtx/sidecar/lib/platform.js` da F1.
 *
 * Por que driver `hdb` e não `cds.connect.to` (finding F14 da F1): em perfil
 * multitenant o `@cap-js/hana` resolve o pool pelo **tenant do contexto** e
 * ignora as credenciais estáticas do binding — conexão a um container FIXO
 * precisa do driver direto. Mesma mecânica de `platform-conn.js` (lazy, SET
 * SCHEMA, 1 retry), replicada aqui porque o pacote do sidecar é auto-contido
 * após o build e não é importável pelo srv.
 */

const { promisify } = require('node:util');

const cds = require('@sap/cds');
const LOG = cds.log('platform-reader');

const T_TENANTS = 'MAV_CONTEXT_PLATFORM_TENANTS';
const T_TENANT_SETTINGS = 'MAV_CONTEXT_PLATFORM_TENANTSETTINGS';
const T_CREDIT_GRANTS = 'MAV_CONTEXT_PLATFORM_CREDITGRANTS';

/** Cria o cliente lazy contra o container do provider. */
function createPlatformDb(credentials, logger = LOG) {
  const hdb = require('hdb');
  let client = null;

  async function connect() {
    const c = hdb.createClient({
      host: credentials.host, port: Number(credentials.port),
      user: credentials.user, password: credentials.password, useTLS: true,
    });
    await promisify(c.connect.bind(c))();
    await promisify(c.exec.bind(c))(`SET SCHEMA "${credentials.schema}"`);
    c.on('error', (e) => { logger.warn('[platform-reader] conexão caiu:', e.message); client = null; });
    return c;
  }

  return {
    async run(sql, params = []) {
      for (let attempt = 1; ; attempt++) {
        try {
          if (!client) client = await connect();
          if (params.length) {
            const stmt = await promisify(client.prepare.bind(client))(sql);
            try { return await promisify(stmt.exec.bind(stmt))(params); }
            finally { stmt.drop(() => {}); }
          }
          return await promisify(client.exec.bind(client))(sql);
        } catch (e) {
          client = null;
          if (attempt >= 2) throw e;
          logger.warn('[platform-reader] retry após erro:', e.message);
        }
      }
    },
    close() { try { client?.disconnect(); client?.end(); } catch { /* já caiu */ } client = null; },
  };
}

/**
 * Leitor de tenants da plataforma.
 *
 * @param {{credentials?: object, logger?: object}} [opts]
 *   `credentials` default: `cds.env.requires['platform-db'].credentials`
 *   (binding `mav-ctx-hdi`).
 */
function createPlatformReader(opts = {}) {
  const logger = opts.logger || LOG;
  let credentials = opts.credentials;

  if (!credentials) {
    try {
      const cds = require('@sap/cds');
      credentials = cds.env?.requires?.['platform-db']?.credentials;
    } catch { /* fora de um app CAP */ }
  }

  const available = !!(credentials && credentials.host);
  const db = available ? createPlatformDb(credentials, logger) : null;

  return {
    /** Há binding utilizável? (dev/test local: não) */
    isAvailable: () => available,

    /**
     * UMA linha de `Tenants`, por chave — consumidor: a resolução de tier no
     * caminho de escrita (`tenant-plan.js`, F8a).
     *
     * Duas diferenças deliberadas em relação ao `listActiveTenants` abaixo, e
     * as duas importam:
     *   • **sem filtro de status** — tenant em grace (`INACTIVE`) que ainda
     *     alcance o serviço não pode perder o tier que paga e cair no gratuito
     *     em silêncio;
     *   • **por chave** — o guard roda por requisição de escrita, e varrer a
     *     frota inteira para achar uma linha custa O(frota) a cada `CREATE`.
     *
     * Sem binding devolve `null` **com WARN** (o chamador decide o fallback —
     * aqui ele é fail-open, PLAN §3.3).
     *
     * @param {string} tenantId
     * @returns {Promise<{tenantId: string, subdomain: string, plan: string, status: string}|null>}
     */
    async readTenant(tenantId) {
      if (!available) {
        logger.warn("[platform-reader] sem binding 'platform-db' — plano do tenant desconhecido (sem limite comercial aplicado)");
        return null;
      }
      if (!tenantId) return null;
      // Aliases QUOTADOS: sem eles o HANA devolve as colunas em MAIÚSCULAS e
      // `row.plan` seria `undefined` sem erro nenhum (pitfall da caixa).
      const rows = await db.run(
        `SELECT TENANTID AS "tenantId", SUBDOMAIN AS "subdomain", PLAN AS "plan", STATUS AS "status"
           FROM ${T_TENANTS} WHERE TENANTID = ?`,
        [tenantId]
      );
      return rows?.[0] ?? null;
    },

    /**
     * Concessões de crédito de UM tenant (F8b) — consumidores: o extrato
     * (`credit.statement`) e a política `credit-watch`.
     *
     * ORDENADO por `expiresAt`: o FIFO do saldo nasce aqui, e a função pura
     * (`computeBalance`) re-ordena defensivamente — confiar em ordenação de
     * SQL que ninguém testa seria acoplamento invisível.
     *
     * Sem binding devolve `null` com WARN (≠ `[]`, que significa "tenant sem
     * concessão"): o chamador precisa distinguir "não sei" de "não tem" — o
     * fail-open do crédito (fator 1, `balance: null`) depende disso.
     *
     * @param {string} tenantId
     * @returns {Promise<Array<{ID:string,kind:string,credits:number,grantedAt:string,expiresAt:string}>|null>}
     */
    async readCreditGrants(tenantId) {
      if (!available) {
        logger.warn("[platform-reader] sem binding 'platform-db' — concessões de crédito não lidas (extrato indisponível, fator 1)");
        return null;
      }
      if (!tenantId) return null;
      // Aliases QUOTADOS (contrato (b) da Diretiva 7 do PROMPT): sem eles o
      // HANA dobra para MAIÚSCULAS e `row.credits` é undefined sem erro.
      const rows = await db.run(
        `SELECT ID AS "ID", KIND AS "kind", CREDITS AS "credits",
                GRANTEDAT AS "grantedAt", EXPIRESAT AS "expiresAt"
           FROM ${T_CREDIT_GRANTS} WHERE TENANT_TENANTID = ? ORDER BY EXPIRESAT`,
        [tenantId]
      );
      return rows || [];
    },

    /**
     * Tenants que o produto considera ativos.
     *
     * Sem binding, devolve `[]` **com WARN** — nunca em silêncio: uma lista
     * vazia silenciosa faria o worker parecer saudável enquanto não processa
     * nada (risco R4 do PLAN). O chamador loga a contagem a cada ciclo.
     *
     * @returns {Promise<Array<{tenantId: string, subdomain: string, plan: string}>>}
     */
    async listActiveTenants() {
      if (!available) {
        logger.warn("[platform-reader] sem binding 'platform-db' — nenhum tenant a percorrer (esperado em dev/test local)");
        return [];
      }
      const rows = await db.run(
        `SELECT TENANTID AS "tenantId", SUBDOMAIN AS "subdomain", PLAN AS "plan"
           FROM ${T_TENANTS} WHERE STATUS = 'ACTIVE' ORDER BY TENANTID`
      );
      return rows || [];
    },

    /**
     * Overrides de `TenantSettings` de UM tenant (consumidor: a política de
     * retenção, que resolve as janelas antes de enfileirar o sweep).
     *
     * Sem binding devolve `[]` **com WARN**, e isso é fail-SAFE de propósito:
     * o clamp downstream cai nos defaults do tier, ou seja, janelas PADRÃO —
     * nunca "sem retenção". Silenciar aqui faria a retenção parecer aplicada
     * com os valores do cliente quando na verdade nem foram lidos.
     *
     * @param {string} tenantId
     * @returns {Promise<Array<{paramName: string, paramValue: string}>>}
     */
    async listTenantSettings(tenantId) {
      if (!available) {
        logger.warn("[platform-reader] sem binding 'platform-db' — overrides de TenantSettings não lidos (defaults do tier valem)");
        return [];
      }
      if (!tenantId) return [];
      // Aliases QUOTADOS: sem eles o HANA devolve as colunas em MAIÚSCULAS e o
      // consumidor leria `undefined` sem erro nenhum (pitfall da caixa).
      const rows = await db.run(
        `SELECT PARAMNAME AS "paramName", PARAMVALUE AS "paramValue"
           FROM ${T_TENANT_SETTINGS} WHERE TENANT_TENANTID = ?`,
        [tenantId]
      );
      return rows || [];
    },

    /**
     * ESCREVE um override de `TenantSettings` do tenant (UPSERT pela PK
     * composta `TENANT_TENANTID, PARAMNAME` — mesma coluna do DELETE do
     * sidecar, `mtx/sidecar/lib/platform.js`). Único caminho de escrita de
     * knob do produto; quem valida chave/faixa/allowlist é o HANDLER contra o
     * registry fechado — aqui só a mecânica (L5: SQL cru no ponto único).
     *
     * FAIL-CLOSED sem binding (cabeçalho): escrita não tem fallback.
     * Contrato do `UPSERT … WITH PRIMARY KEY` medido pela probe
     * `scripts/probe-admin-upsert.js` (ETAPA 8 do PROMPT); fallback decidido
     * se o dialeto recusar: UPDATE-então-INSERT neste mesmo ponto.
     */
    async writeTenantSetting(tenantId, name, value) {
      if (!available) {
        const e = new Error('platform database binding is not available — the setting was NOT written');
        e.code = 'platform_unavailable';
        e.status = 503;
        throw e;
      }
      if (!tenantId || !name) throw new Error('writeTenantSetting: tenantId e name obrigatórios');
      try {
        await db.run(
          `UPSERT ${T_TENANT_SETTINGS} (TENANT_TENANTID, PARAMNAME, PARAMVALUE)
           VALUES (?, ?, ?) WITH PRIMARY KEY`,
          [tenantId, name, String(value)]
        );
      } catch (err) {
        // Achado da revisão adversarial: fail-closed COM CÓDIGO também para
        // conexão viva que falha (HANA pausada, rede) — sem isto o handler
        // devolvia 500 cru em vez do 503 tipado que o contrato promete.
        const e = new Error(`platform database write failed (${err.message}) — the setting was NOT written`);
        e.code = 'platform_unavailable';
        e.status = 503;
        throw e;
      }
    },

    close() { db?.close(); },
  };
}

module.exports = { createPlatformReader, createPlatformDb, T_TENANT_SETTINGS,};
