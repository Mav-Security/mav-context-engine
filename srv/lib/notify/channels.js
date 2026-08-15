'use strict';

/**
 * channels.js — registry FECHADO `ChannelType → { render, send }` do notify.
 * Canal novo = 1 entrada aqui + módulo próprio + valor descomentado no enum
 * (`db/schema.cds`, type `ChannelType`) — NA MESMA entrega (anti-órfãs
 * TC-OCP-6); o pipeline do digest não é editado.
 *
 * Contrato:
 *   render({ findings, totalPending, matrixName, periodFrom, periodTo,
 *            template, logger }) → payload no shape que o send DESTE canal consome
 *   send(payload + { recipients }, { logger })
 *     → { outcome: 'SENT'|'ACCEPTED_NO_ID'|'FAILED', deliveryId, reason }
 *   (veredito agnóstico já provado — `mail-channel.js` `verdictOf`)
 *
 * INVARIANTE 11: nasce com SÓ SMTP_CENTRAL. ANS/TENANT_SMTP entram AQUI na
 * F5b, junto com o descomentar do enum.
 */

const { renderDigest } = require('./renderer');
const mailChannel = require('./mail-channel');

const CHANNELS = Object.freeze({
  SMTP_CENTRAL: Object.freeze({
    render: (input) => renderDigest(input),
    send: (payload, opts) => mailChannel.send(payload, opts),
  }),
});

module.exports = { CHANNELS };
