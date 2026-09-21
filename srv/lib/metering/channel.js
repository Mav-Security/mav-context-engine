'use strict';

/**
 * channel.js — a fronteira de CANAL da apuração (ADR-0040 r.6).
 *
 * Requisição vinda de cliente técnico ou de agente é apurada com a identidade
 * do canal; interação humana pela interface do produto NÃO gera débito por
 * chamada — esse custo vive na assinatura. A distinção é a ORIGEM, não o
 * verbo: humano na tela faz um número de leituras limitado pelo próprio
 * humano; agente em laço repete a mesma leitura centenas de vezes.
 *
 * `CHANNELS` é registry FECHADO: adaptador novo (MCP, A2A — IA-F7/IA-F8) entra
 * aqui E ganha linha em `WEIGHTS.channelCalls.byDimension` — TC-CRD-10 reprova
 * até as duas existirem. `UI` não é canal.
 *
 * Como a origem é reconhecida (medido em 2026-09-19, ETAPA 0.4 do
 * PROMPT_CTX_MEDICAO_TRANSVERSAL): token client-credentials real passa pela
 * fábrica de usuário do CAP (`@sap/cds/lib/srv/middlewares/auth/jwt-auth.js:
 * 70-73`) e sai com `user.id = 'system'` e o pseudo-papel `system-user` — é
 * ele que separa o cliente técnico do humano, independente de xsuaa/ias.
 *
 * Só chamada CONCLUÍDA apura: 2xx na rota fora do OData, `succeeded` no OData.
 * A recusa (401/403/4xx) é custo do fornecedor (r.1).
 */

const cds = require('@sap/cds');
const metering = require('./index');

const LOG = cds.log('metering');
const CHANNELS = Object.freeze(['PUSH', 'API']);

/**
 * Middleware express para rota fora do OData (webhook push; adaptadores MCP/
 * A2A quando existirem): emite `channelCalls/<canal>` no `finish` da resposta
 * com status 2xx. A identidade do tenant vem de `res.locals.tenant`, que o
 * handler da rota grava ao resolvê-lo — identidade, não contagem.
 */
function express(channel, { logger = LOG } = {}) {
  if (!CHANNELS.includes(channel)) throw new Error(`channel.express: canal '${channel}' fora do registry`);
  return (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      const tenant = res.locals && res.locals.tenant;
      if (!tenant) {
        logger.warn?.(`[metering] canal ${channel} respondeu ${res.statusCode} sem tenant — não apurado`);
        return;
      }
      metering.emit({ tenant, metric: 'channelCalls', dimension: channel, units: 1 });
    });
    next();
  };
}

/**
 * Handler `before('*')` para serviços OData: cliente técnico = pseudo-papel
 * `system-user`. `$batch` conta uma chamada por sub-requisição — "chamada" é
 * operação, não envelope. Só o `succeeded` emite: a operação que falhou não é
 * cobrada.
 */
function odata(srv) {
  srv.before('*', (req) => {
    if (!req.user || typeof req.user.is !== 'function' || !req.user.is('system-user')) return;
    if (!req.tenant) return;
    req.on('succeeded', () => metering.emit({ tenant: req.tenant, metric: 'channelCalls', dimension: 'API', units: 1 }));
  });
}

module.exports = { CHANNELS, express, odata };
