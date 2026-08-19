'use strict';

/**
 * server.js — bootstrap do CAP com a porta PUSH montada fora do OData.
 *
 * Existe por uma razão só: o webhook do Event Mesh precisa de `OPTIONS`
 * (handshake) e de um `POST` com corpo `application/cloudevents+json` numa rota
 * própria — nada disso cabe na semântica OData do `MainService` (`@path:
 * '/main'`). `cds.on('bootstrap')` é o ponto oficial do CAP para acrescentar
 * rota ao MESMO app express antes de o servidor subir; medido em smoke na
 * ETAPA 0.3 do PROMPT: a rota nova sobe e o `/main/$metadata` continua vivo.
 *
 * NADA de parsing global aqui: o `express.json` vive DENTRO da rota do webhook
 * (`connectors/push.js`), porque um parser global comeria o corpo do `$batch`
 * do OData.
 */

const cds = require('@sap/cds');
const { mountEmWebhook } = require('./connectors/push');

cds.on('bootstrap', (app) => mountEmWebhook(app));

module.exports = cds.server;
