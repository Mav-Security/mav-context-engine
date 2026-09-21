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
const packs = require('./lib/content-packs');
const metering = require('./lib/metering');
const channel = require('./lib/metering/channel');

cds.on('bootstrap', (app) => mountEmWebhook(app));
// Catálogo conferido no BOOT: gêmea divergente ou `replacedBy` inexistente
// derrubam o processo nomeando pack/regra — conteúdo errado no repositório
// nunca chega a tenant (ADR-0022 r.1). Lazy, isso só apareceria na 1ª request.
cds.on('bootstrap', () => packs.catalog());

// FRONTEIRA de canal no OData (ADR-0040 r.6): cliente técnico (`system-user`)
// apura `channelCalls/API` por operação concluída; humano na tela não. O
// webhook push tem a sua própria fronteira dentro de `mountEmWebhook`.
cds.on('served', (services) => {
  for (const s of [services.MainService, services.AiAssistService]) if (s) channel.odata(s);
});
// O acumulador das fronteiras persiste a cada METER_FLUSH_MS, em transação
// própria por tenant (r.7) — nunca no caminho da requisição.
cds.on('listening', () => metering.start());

module.exports = cds.server;
