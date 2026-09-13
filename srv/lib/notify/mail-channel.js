'use strict';

/**
 * mail-channel.js — canal central de e-mail (ADR-0006 §1): Mail Destination do
 * PROVIDER, remetente fixo, zero configuração para o tenant.
 *
 * ══ O guard que dá nome a este arquivo (lição L1) ══
 *
 * `sendMail` **resolve normalmente quando o servidor SMTP RECUSA a mensagem**.
 * Medido contra a destination real em 2026-08-08 (probe da F5/ETAPA 0.4): de 4
 * envios, 3 foram recusados (`550`/`554`) e nenhum lançou exceção. Marcar
 * `SENT` por "não lançou" produziria 3 entregas fantasma em 4.
 *
 * O veredito exige TRÊS sinais — nenhum deles basta sozinho:
 *   SENT           ⟺ messageId presente E nada em `rejected` E `response` 2xx
 *   FAILED         ⟺ `response` 4xx/5xx OU `rejected` não-vazio
 *   ACCEPTED_NO_ID ⟺ sem sinal de falha e sem messageId (a L1 pura)
 *
 * Shapes medidos:
 *   sucesso  → { accepted, rejected: [], ehlo, envelope, messageId, response: '250 2.0.0 Ok: queued as …' }
 *   recusa A → { response: '550 5.7.1 Sending from domain … is not allowed' }            (rejected AUSENTE)
 *   recusa B → { response: '554 5.7.1 Demo domains …', rejected: ['dest@ex.com'] }
 * A recusa A é a razão de `rejected` sozinho não servir de guard.
 *
 * Nota de versão: o `@sap-cloud-sdk/mail-client` está na major 3 (não
 * acompanhou a 4 do resto do SDK) — por isso o envio passa `{destinationName}`
 * e deixa o próprio mail-client resolver com o connectivity dele, em vez de
 * receber um objeto de destination resolvido pela nossa v4.
 */

const { sendMail } = require('@sap-cloud-sdk/mail-client');
const destinations = require('../destinations');
const { channelDestinationInvalid, asError, msg } = require('../errors');
const { stripCrLf, parseRecipients } = require('./sanitize');

const cds = require('@sap/cds');
const LOG = cds.log('mail-channel');

/** Nome da Mail Destination do provider (knob de operação). */
const MAIL_DESTINATION = process.env.NOTIFY_MAIL_DESTINATION || 'SMTP_MAIL';

/**
 * Remetente fixo do provider (ADR-0006 §1 — sem `from` customizável).
 * OBRIGATÓRIO: a destination não carrega `mail.smtp.from`, e sem remetente o
 * servidor recusa com `550 … Sending from domain  is not allowed` (medido).
 */
const MAIL_FROM = process.env.NOTIFY_MAIL_FROM || 'no-reply@mavhub.com';

/** Teto por envio — socket pendurado não pode segurar o job (mesma disciplina da F4). */
const SEND_TIMEOUT_MS = destinations.readPositiveIntEnv('NOTIFY_MAIL_TIMEOUT_MS', 30000);

/** Primeiro item do retorno (o mail-client devolve um array por mensagem). */
function firstResult(res) {
  return Array.isArray(res) ? res[0] : res;
}

/**
 * Traduz o retorno do canal em veredito de entrega.
 * PURA e exportada: os testes cobrem os 4 shapes REAIS medidos na probe.
 *
 * @param {any} raw retorno do `sendMail`
 * @returns {{outcome: 'SENT'|'ACCEPTED_NO_ID'|'FAILED', deliveryId: string|null, reason: string|null}}
 */
function verdictOf(raw) {
  const r = firstResult(raw) || {};
  const response = String(r.response || '');
  const rejected = Array.isArray(r.rejected) ? r.rejected : [];
  const messageId = typeof r.messageId === 'string' && r.messageId.trim() ? r.messageId.trim() : null;

  if (/^[45]\d\d/.test(response)) {
    return { outcome: 'FAILED', deliveryId: null, reason: `SMTP recusou: ${response.slice(0, 300)}` };
  }
  if (rejected.length) {
    return { outcome: 'FAILED', deliveryId: null, reason: `destinatário(s) recusado(s): ${rejected.join(', ').slice(0, 300)}` };
  }
  if (!messageId) {
    // Aceito sem prova: NÃO é sucesso (L1). Estado próprio, motivo tipado.
    return {
      outcome: 'ACCEPTED_NO_ID',
      deliveryId: null,
      reason: `canal aceitou sem identificador de entrega${response ? ` (${response.slice(0, 200)})` : ''}`,
    };
  }
  if (response && !/^2\d\d/.test(response)) {
    return { outcome: 'FAILED', deliveryId: null, reason: `resposta inesperada do SMTP: ${response.slice(0, 300)}` };
  }
  return { outcome: 'SENT', deliveryId: messageId, reason: null };
}

/**
 * Valida que a destination serve como canal de e-mail. `type` vem na RAIZ do
 * objeto do SDK (em destination MAIL as propriedades `mail.*` também ficam no
 * nível raiz de `originalProperties`, diferente das HTTP — medido na F5).
 */
async function assertMailDestination(name) {
  let destination;
  try {
    // Ponto de entrada NOMEADO do canal (ADR-0023): `alwaysProvider` explícito —
    // o canal central é do provider e não pode ser desviado por contexto de
    // subscriber acidental.
    // ESCOPO da garantia: esta é a CHECAGEM. O envio (`sendMail({destinationName}
    // …)`, abaixo) resolve a destination uma SEGUNDA vez, pelo connectivity do
    // mail-client v3 — fora deste ponto e sem `alwaysProvider`. Ler o ADR-0023
    // como garantia end-to-end do canal é erro: são dois lookups.
    destination = await destinations.resolveChannelDestination(name);
  } catch (e) {
    // A ausência continua falando a língua do canal: `destination_not_found` é
    // o vocabulário de FONTE e mudá-lo aqui quebraria o contrato de erro da F5.
    if (e?.code === 'destination_not_found') {
      throw asError(channelDestinationInvalid(name, msg('detail_channel_destination_missing')));
    }
    throw e;
  }
  const type = String(destination.type || destination.Type || '').toUpperCase();
  if (type !== 'MAIL') {
    throw asError(channelDestinationInvalid(name, msg('detail_channel_type_not_mail', { type: type || '?' })));
  }
  return destination;
}

/**
 * Envia o digest pelo canal central.
 *
 * @param {object} mail { subject, html, text, recipients }
 * @param {object} [opts] { destinationName, from, logger }
 * @returns {Promise<{outcome, deliveryId, reason, recipients, raw}>}
 * @throws erro tipado quando a destination não serve (config, não entrega)
 */
async function send({ subject, html, text, recipients }, { destinationName = MAIL_DESTINATION, from = MAIL_FROM, logger = LOG } = {}) {
  const to = parseRecipients(recipients, { logger });
  if (!to.length) throw asError(channelDestinationInvalid(destinationName, msg('detail_channel_no_valid_recipient')));

  await assertMailDestination(destinationName);

  const raw = await sendMail(
    { destinationName },
    [{
      from,
      to: to.join(', '),
      subject: stripCrLf(subject),
      text,
      html,
    }],
    { sdkOptions: { timeout: SEND_TIMEOUT_MS } }
  );

  const verdict = verdictOf(raw);
  logger.info?.(
    `[mail-channel] destino=${to.length} veredito=${verdict.outcome}`
    + (verdict.deliveryId ? ` id=${verdict.deliveryId}` : '')
    + (verdict.reason ? ` motivo="${verdict.reason}"` : '')
  );
  return { ...verdict, recipients: to, raw };
}

module.exports = {
  send, verdictOf, assertMailDestination,
};
