'use strict';

/**
 * deriveTenantIdentifiers — função ÚNICA de derivação de localizadores do
 * tenant (lição L8/R15 do produto: derivação duplicada por módulo é proibida).
 *
 * Hoje deriva apenas o storagePrefix (consumidor real: F6/Object Store,
 * ADR-0008). Nomes de container HDI são do cds-mtxs e NÃO passam por aqui.
 *
 * Contrato: mesma entrada ⇒ mesma saída; prefixo estável 't_' + 16 hex.
 */

const crypto = require('crypto');

const PREFIX_RE = /^t_[0-9a-f]{16}$/;

function deriveTenantIdentifiers(zid) {
  if (typeof zid !== 'string' || zid.trim() === '') {
    throw new Error('deriveTenantIdentifiers: zid obrigatório (string não-vazia)');
  }
  const hash = crypto.createHash('sha256').update(zid.trim()).digest('hex');
  return { storagePrefix: 't_' + hash.slice(0, 16) };
}

/** Guarda de formato — usada por asserts e, na F6, pelo tenant-storage. */
function assertStoragePrefix(prefix) {
  if (!PREFIX_RE.test(prefix)) {
    throw new Error(`storagePrefix inválido: '${prefix}' (esperado t_<16 hex>)`);
  }
  return prefix;
}

module.exports = { deriveTenantIdentifiers, assertStoragePrefix, PREFIX_RE };
