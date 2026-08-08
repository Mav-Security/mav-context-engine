'use strict';

/**
 * destinations.js — runtime do ADR-0019: resolução de BTP Destination com
 * contrato `MAV.*`. PONTO ÚNICO do produto — nenhum outro arquivo resolve
 * destination (checklist F4; quem precisar, importa daqui).
 *
 * A resolução usa `@sap-cloud-sdk/connectivity` (getDestination): binding do
 * serviço, token OAuth, cache de token e refresh são do SDK — o produto nunca
 * guarda credencial (nem em memória além do ciclo da chamada). Por cima, este
 * módulo aplica:
 *   1. teto de tempo no lookup (um getDestination pendurado travaria o job
 *      ANTES do primeiro fetch — cicatriz de produção do leitor de referência);
 *   2. validação do contrato MAV.* (`MAV.connectorType` presente e igual ao
 *      esperado pelo chamador) — destination errada falha TIPADA, nunca leitura
 *      às cegas;
 *   3. cache curto (60 s) por nome — o scan roda a cada >=15 min; o cache serve
 *      aos retries dentro do MESMO job, não a economizar lookups entre jobs.
 *
 * CONTRATO MEDIDO (ADR-0020 norma 3 — ETAPA 0.5 do PROMPT_CTX_INGESTAO):
 *   getDestination(...) devolve **null** quando a destination não existe — não
 *   lança. Fonte: node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/
 *   destination/destination-from-service.js:53-55 (v4.8.0).
 */

// Módulo guardado, não a função destruturada: `getDestination` é resolvida no
// momento da chamada, permitindo que o teste substitua a export (mesma razão do
// hook _setLookup abaixo — duas vias porque ESM/CJS interop no Windows torna a
// substituição de export não confiável entre versões de Node).
const connectivity = require('@sap-cloud-sdk/connectivity');

const {
  destinationNotFound, destinationMissingContract, destinationWrongConnector, asError,
} = require('./errors');

// ── Leitura ESTRITA de env numérica ─────────────────────────────────
// parseInt('120000abc') === 120000 e parseInt('12e5') === 12: um typo no
// manifest viraria timeout silenciosamente errado. Só dígitos puros e > 0.
function readPositiveIntEnv(name, defaultValue) {
  const raw = process.env[name];
  if (typeof raw !== 'string') return defaultValue;
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return defaultValue;
  const v = Number(s);
  return Number.isInteger(v) && v > 0 ? v : defaultValue;
}

// Timeout POR REQUISIÇÃO DE PÁGINA do conector (consumido por auditlog.js):
// executeHttpRequest NÃO tem timeout por default — socket pendurado = job
// RUNNING eterno. Ao estourar, o axios rejeita com code 'ECONNABORTED'
// (não 'ETIMEDOUT') — quem faz match por code precisa saber disso.
const CONNECTOR_HTTP_TIMEOUT_MS = readPositiveIntEnv('CONNECTOR_HTTP_TIMEOUT_MS', 120000);

// Teto do lookup de destination: nunca maior que o teto de página.
const CONNECTOR_DESTINATION_TIMEOUT_MS = readPositiveIntEnv(
  'CONNECTOR_DESTINATION_TIMEOUT_MS',
  Math.min(30000, CONNECTOR_HTTP_TIMEOUT_MS)
);

/** Hook de teste: substitui o lookup real. null = volta ao SDK. */
let lookupOverride = null;
function _setLookup(fn) { lookupOverride = typeof fn === 'function' ? fn : null; }

function lookup(opts) {
  return lookupOverride ? lookupOverride(opts) : connectivity.getDestination(opts);
}

/**
 * getDestination com teto de tempo. Rejeita com `code:
 * 'CONNECTOR_DESTINATION_TIMEOUT'` (código próprio: o lookup não passa pelo
 * axios, então não existe ECONNABORTED aqui). O lookup original segue em
 * background já com handler anexado — não gera unhandledRejection.
 *
 * @param {{destinationName: string}} destOptions
 * @param {number} [timeoutMs]
 * @returns {Promise<object|null>}
 */
async function getDestinationWithTimeout(destOptions, timeoutMs = CONNECTOR_DESTINATION_TIMEOUT_MS) {
  let timer;
  try {
    return await Promise.race([
      lookup(destOptions),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error(
            `getDestination('${destOptions?.destinationName}') excedeu ${timeoutMs}ms (CONNECTOR_DESTINATION_TIMEOUT_MS)`
          );
          err.code = 'CONNECTOR_DESTINATION_TIMEOUT';
          reject(err);
        }, timeoutMs);
        // Sem unref(): com unref o processo poderia encerrar antes do deadline
        // quando o lookup pendurado não segura o event loop; o clearTimeout do
        // finally garante que o timer nunca sobrevive ao race.
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// ── Cache curto por nome ────────────────────────────────────────────
const CACHE_TTL_MS = 60000;
const cache = new Map();   // name → { at, value }
function _clearCache() { cache.clear(); }

/**
 * Resolve a destination de uma fonte e valida o contrato MAV.* (ADR-0019).
 *
 * @param {string} name          destinationName da Source
 * @param {string} expectedType  connectorType que o chamador exige (ex.: 'AUDITLOG')
 * @returns {Promise<{destination: object, connectorType: string, properties: object}>}
 * @throws Error tipada: destination_not_found | destination_missing_contract |
 *         destination_wrong_connector | CONNECTOR_DESTINATION_TIMEOUT
 */
async function resolve(name, expectedType) {
  if (!name) throw asError(destinationNotFound(String(name)));

  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return validate(hit.value, name, expectedType);

  const destination = await getDestinationWithTimeout({ destinationName: name });
  if (!destination) throw asError(destinationNotFound(name));   // contrato null medido (topo)

  cache.set(name, { at: Date.now(), value: destination });
  return validate(destination, name, expectedType);
}

/**
 * Additional Properties (`MAV.*`) do payload da destination.
 *
 * CONTRATO MEDIDO (@sap-cloud-sdk/connectivity 4.8.0, us10-001, 2026-08-08):
 * o objeto devolvido por `getDestination` mapeia só os campos CONHECIDOS
 * (url/authentication/clientId/…); as Additional Properties ficam no payload
 * cru, em `originalProperties.destinationConfiguration` — junto de Name/Type/
 * URL/ProxyType. Elas **não** aparecem na raiz nem no primeiro nível de
 * `originalProperties` (que tem apenas owner/destinationConfiguration/
 * authTokens). Ler do lugar errado devolve `undefined` e a fonte é recusada
 * com `destination_missing_contract` mesmo com a propriedade configurada —
 * finding F11 da F4, visto em runtime real.
 *
 * As duas alternativas continuam aceitas por defesa (custo zero, e cobre
 * variação de versão do SDK), sempre com a medida primeiro.
 */
function additionalProperties(destination) {
  return destination?.originalProperties?.destinationConfiguration
    || destination?.originalProperties
    || destination
    || {};
}

function validate(destination, name, expectedType) {
  const props = additionalProperties(destination);
  const connectorType = props['MAV.connectorType'];
  if (!connectorType) throw asError(destinationMissingContract(name));
  if (expectedType && connectorType !== expectedType) {
    throw asError(destinationWrongConnector(name, connectorType, expectedType));
  }
  return { destination, connectorType, properties: props };
}

module.exports = {
  resolve,
  additionalProperties,
  getDestinationWithTimeout,
  readPositiveIntEnv,
  CONNECTOR_HTTP_TIMEOUT_MS,
  CONNECTOR_DESTINATION_TIMEOUT_MS,
  _setLookup,
  _clearCache,
};
