'use strict';

const cds = require('@sap/cds');
const LOG = cds.log('sanitize');

/**
 * sanitize.js — higiene compartilhada do canal de e-mail (harvest §1.5-② do
 * `email-sanitize.js` da referência, adaptado: sem CSV de params, destinatários
 * vêm tipados de `MatrixNotificationTargets` — a lista é POR MATRIZ desde o
 * ADR-0024).
 *
 * Duas defesas que parecem detalhe e não são:
 *  - **CR/LF fora dos headers**: `\r\n` em assunto/remetente permite injetar
 *    header extra (Bcc silencioso). Toda string que vai para header passa aqui;
 *  - **escape de HTML**: nome de regra, ator e categoria vêm de dado de
 *    terceiro (o log auditado do cliente) — interpolar cru no corpo seria
 *    injeção de conteúdo no e-mail de todo destinatário.
 */

/** Teto de destinatários por envio — proteção contra lista acidental gigante. */
const MAX_RECIPIENTS = 50;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Remove CR/LF (injeção de header) e apara. */
function stripCrLf(value) {
  return String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Normaliza e valida destinatários (array de endereços ou de `{address}`).
 * Devolve só os válidos, sem duplicatas, respeitando o teto.
 */
function parseRecipients(raw, { logger = LOG } = {}) {
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  const seen = new Set();
  const valid = [];
  for (const item of list) {
    const address = stripCrLf(typeof item === 'string' ? item : item?.address);
    if (!address || !EMAIL_RE.test(address)) continue;
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(address);
  }
  if (valid.length > MAX_RECIPIENTS) {
    logger.warn?.(`[notify] ${valid.length} destinatários excedem o teto de ${MAX_RECIPIENTS} — truncando`);
    return valid.slice(0, MAX_RECIPIENTS);
  }
  return valid;
}

/** Escape de conteúdo dinâmico interpolado no HTML. */
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = { EMAIL_RE, stripCrLf, parseRecipients, escapeHtml };
