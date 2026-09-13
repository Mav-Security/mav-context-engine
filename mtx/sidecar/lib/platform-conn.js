'use strict';

// ══════════════════════════════════════════════════════════════════
// mtx/sidecar/lib/platform-conn.js — conexão DEDICADA ao container do
// PROVIDER via driver `hdb` puro (finding F14).
//
// Por que NÃO usar cds.connect.to('platform-db') em produção: no perfil
// mtx-sidecar o @cap-js/hana é multitenant — o pool é resolvido pelo
// tenant do CONTEXTO da requisição (o subscribe chega como tenant
// 'sap-provisioning'; o sweep roda sem tenant) e nunca pelas
// credenciais estáticas do binding → "Pool failed connecting to …".
// Aqui: cliente único, SET SCHEMA no container (o schema default do
// usuário RT não é o do container), prepared statements com `?`,
// reconexão com 1 retry. Tráfego é baixíssimo (hooks + sweep 6/6h).
// ══════════════════════════════════════════════════════════════════

const { promisify } = require('node:util');

const cds = require('@sap/cds');
const LOG = cds.log('sidecar-platform-conn');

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
    c.on('error', (e) => { logger.warn('[platform-db] conexão caiu:', e.message); client = null; });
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
          logger.warn('[platform-db] retry após erro:', e.message);
        }
      }
    },
  };
}

module.exports = { createPlatformDb };
