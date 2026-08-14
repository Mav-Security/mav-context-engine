'use strict';

/**
 * platform-reader.js — leitura do container da PLATAFORMA (provider) a partir
 * do `srv`/worker. Consumidor: o worker precisa saber **quais tenants existem**
 * para percorrer as filas (a fila é por tenant — ADR-0014).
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

const T_TENANTS = 'MAV_CONTEXT_PLATFORM_TENANTS';
const T_TENANT_SETTINGS = 'MAV_CONTEXT_PLATFORM_TENANTSETTINGS';

/** Cria o cliente lazy contra o container do provider. */
function createPlatformDb(credentials, logger = console) {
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
  const logger = opts.logger || console;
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

    close() { db?.close(); },
  };
}

module.exports = { createPlatformReader, createPlatformDb, T_TENANTS, T_TENANT_SETTINGS };
