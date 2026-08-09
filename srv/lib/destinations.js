'use strict';

/**
 * destinations.js — runtime do ADR-0023: resolução de BTP Destination com
 * contrato `MAV.*`. PONTO ÚNICO do produto — nenhum outro arquivo resolve
 * destination (checklist F4; quem precisar, importa daqui).
 *
 * ══ DUAS entradas nomeadas, nunca uma genérica (ADR-0023 / PLAN §3.1) ══
 *   `resolveSourceDestination(name, type, { subdomain })` — FONTE do cliente:
 *      vive na subaccount DO ASSINANTE. Contexto de subscriber é OBRIGATÓRIO
 *      (throw ANTES de qualquer lookup), a busca é `alwaysSubscriber` e o
 *      acessor é o TENANT-AWARE do SDK, não o agregador (ver `lookupSource`):
 *      nenhum degrau provider-scoped participa do caminho de fonte — o
 *      vazamento cross-tenant que o ADR-0023 proíbe não tem por onde entrar.
 *   `resolveChannelDestination(name)` — CANAL CENTRAL (ADR-0006): destination
 *      do PROVIDER, `alwaysProvider`, sem contrato `MAV.*`. É o ÚNICO caminho
 *      sem contexto de tenant, e é explícito no nome.
 * A distinção é estrutural (dois símbolos grepáveis), não convenção de chamada.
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
 *   3. cache curto (60 s) por (TENANT, nome) — chave `${subdomain}::${name}`
 *      para fonte e `@provider::${name}` para canal. Cache por nome puro
 *      entregaria ao tenant B a destination do tenant A homônima (mesma classe
 *      de defeito do ADR-0019, na camada seguinte — P2). O scan roda a cada
 *      >=15 min: o cache serve aos retries do MESMO job, não a economizar
 *      lookups entre jobs.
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

// Estratégias de seleção: destruturadas porque são CONSTANTES do SDK (não o
// alvo do _setLookup) e porque o teste as compara por IDENTIDADE — nome de
// função não prova nada aqui.
const { alwaysSubscriber, alwaysProvider } = require('@sap-cloud-sdk/connectivity');

const {
  destinationNotFound, destinationMissingContract, destinationWrongConnector,
  destinationTenantContextRequired, asError,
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

/** Hook de teste: substitui o lookup real das DUAS portas. null = volta ao SDK. */
let lookupOverride = null;
function _setLookup(fn) { lookupOverride = typeof fn === 'function' ? fn : null; }

// ── DUAS portas de lookup, não uma ──────────────────────────────────
// `getDestination` é AGREGADOR: consulta três fontes provider-scoped ANTES da
// tenant-aware (destination-accessor.js:71-76) — a env `destinations` (casa só
// por nome), o registro em memória de `registerDestination` e os service
// bindings do PRÓPRIO app. Nenhuma das três olha `iss` ou `selectionStrategy`:
// `alwaysSubscriber` governa apenas o 4º degrau. Para FONTE isso é caminho de
// vazamento medido — com a env `destinations` populada, dois tenants distintos
// recebem a MESMA destination do provider, sem que `iss` sequer seja montado.
// Daí o caminho de fonte entrar DIRETO no acessor tenant-aware (export público,
// mesmo contrato null, mesmo tratamento de authToken/proxy).
// Para o CANAL os três degraus são inócuos (a destination É do provider) e o
// agregador continua sendo o certo — é ele que aceita binding/env em dev.
function lookupChannel(opts) {
  return lookupOverride ? lookupOverride(opts) : connectivity.getDestination(opts);
}
function lookupSource(opts) {
  return lookupOverride ? lookupOverride(opts) : connectivity.getDestinationFromDestinationService(opts);
}

/**
 * getDestination com teto de tempo. Rejeita com `code:
 * 'CONNECTOR_DESTINATION_TIMEOUT'` (código próprio: o lookup não passa pelo
 * axios, então não existe ECONNABORTED aqui). O lookup original segue em
 * background já com handler anexado — não gera unhandledRejection.
 *
 * @param {{destinationName: string, iss?: string, selectionStrategy?: Function}} destOptions
 * @param {number} [timeoutMs]
 * @param {Function} [doLookup] porta de lookup — `lookupSource` (tenant-aware)
 *        ou `lookupChannel` (agregador). O default é o do CANAL: quem resolve
 *        fonte passa a porta explicitamente, para que a escolha seja visível no
 *        call site e não herdada por descuido.
 * @returns {Promise<object|null>}
 */
async function getDestinationWithTimeout(destOptions, timeoutMs = CONNECTOR_DESTINATION_TIMEOUT_MS, doLookup = lookupChannel) {
  let timer;
  try {
    return await Promise.race([
      doLookup(destOptions),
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

// ── Cache curto por (TENANT, nome) ──────────────────────────────────
const CACHE_TTL_MS = 60000;
const cache = new Map();   // `${subdomain}::${name}` | `@provider::${name}` → { at, value }
function _clearCache() { cache.clear(); }

// uaadomain do binding XSUAA (VCAP_SERVICES.xsuaa[0].credentials.uaadomain):
// é o sufixo do issuer por subaccount — iss = https://<subdomain>.<uaadomain>.
// Memoizado; hook _setUaaDomain para a suíte (local não tem binding).
let uaaDomainOverride = null;
let uaaDomainCached = null;
function _setUaaDomain(v) { uaaDomainOverride = v || null; uaaDomainCached = null; }
function uaaDomain() {
  if (uaaDomainOverride) return uaaDomainOverride;
  if (uaaDomainCached) return uaaDomainCached;
  const vcap = JSON.parse(process.env.VCAP_SERVICES || '{}');
  const cred = (vcap.xsuaa || [])[0]?.credentials;
  if (!cred?.uaadomain) {
    const err = new Error('binding XSUAA sem uaadomain — resolução tenant-aware impossível (ADR-0023)');
    err.code = 'destination_tenant_context_required';
    throw err;
  }
  uaaDomainCached = cred.uaadomain;
  return uaaDomainCached;
}

/**
 * Resolve a destination de uma FONTE na subaccount DO ASSINANTE e valida o
 * contrato MAV.* (ADR-0023).
 *
 * `selectionStrategy: alwaysSubscriber` é OBRIGATÓRIO, não estilo: o default do
 * SDK é `subscriberFirst` = `findDestination(subscriber) || findDestination(
 * provider)` (destination-selection-strategies.js:36-40) e, se a obtenção do
 * token de subscriber falhar, o SDK só faz `logger.warn` e passa a buscar SÓ no
 * provider (get-subscriber-token.js:41-45) — a destination homônima do provider
 * seria lida em silêncio. Com `alwaysSubscriber` a ausência vira
 * `destination_not_found`: falha ALTA e tipada.
 *
 * E a estratégia só vale a partir do acessor tenant-aware — por isso o lookup
 * daqui é `lookupSource`, nunca o agregador `getDestination` (ver o bloco DUAS
 * PORTAS acima: env/registro/service binding são consultados antes dele e
 * ignoram `iss`).
 *
 * @param {string} name          destinationName da Source
 * @param {string} expectedType  connectorType que o chamador exige (ex.: 'AUDITLOG')
 * @param {{subdomain?: string}} ctx  subdomínio do assinante (do platform-reader)
 * @returns {Promise<{destination: object, connectorType: string, properties: object}>}
 * @throws Error tipada: destination_tenant_context_required |
 *         destination_not_found | destination_missing_contract |
 *         destination_wrong_connector | CONNECTOR_DESTINATION_TIMEOUT
 */
async function resolveSourceDestination(name, expectedType, { subdomain } = {}) {
  if (!name) throw asError(destinationNotFound(String(name)));
  // Guarda ANTES do lookup: sem contexto NÃO se tenta resolver — tentar já
  // seria a chance de cair no provider (ADR-0023).
  if (!subdomain) throw asError(destinationTenantContextRequired(name));

  const key = `${subdomain}::${name}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return validate(hit.value, name, expectedType);

  const iss = `https://${subdomain}.${uaaDomain()}`;
  let destination;
  try {
    destination = await getDestinationWithTimeout({
      destinationName: name,
      iss,
      selectionStrategy: alwaysSubscriber,
    }, CONNECTOR_DESTINATION_TIMEOUT_MS, lookupSource);
  } catch (e) {
    // `iss` mal formado falha como "não existe" (R1) — o issuer usado é a
    // primeira coisa a conferir no diagnóstico. Não carrega segredo.
    console.warn(`[destinations] lookup de fonte '${name}' falhou com iss=${iss}: ${e.message}`);
    throw e;
  }
  if (!destination) {
    console.warn(`[destinations] destination de fonte '${name}' ausente na subaccount do assinante (iss=${iss})`);
    throw asError(destinationNotFound(name));   // contrato null medido (topo)
  }

  cache.set(key, { at: Date.now(), value: destination });
  return validate(destination, name, expectedType);
}

/**
 * Resolve a destination do CANAL CENTRAL (ADR-0006) — sempre do PROVIDER.
 *
 * `alwaysProvider` deixa o canal imune a contexto de subscriber acidental
 * (um request de tenant em curso não pode desviar o canal), e não há contrato
 * `MAV.*` aqui: o canal é Type MAIL e quem valida o tipo é o `mail-channel`.
 *
 * @param {string} name
 * @returns {Promise<object>} a destination crua do SDK
 * @throws Error tipada: destination_not_found | CONNECTOR_DESTINATION_TIMEOUT
 */
async function resolveChannelDestination(name) {
  if (!name) throw asError(destinationNotFound(String(name)));

  const key = `@provider::${name}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const destination = await getDestinationWithTimeout({
    destinationName: name,
    selectionStrategy: alwaysProvider,
  }, CONNECTOR_DESTINATION_TIMEOUT_MS, lookupChannel);
  if (!destination) throw asError(destinationNotFound(name));

  cache.set(key, { at: Date.now(), value: destination });
  return destination;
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
  resolveSourceDestination,
  resolveChannelDestination,
  additionalProperties,
  getDestinationWithTimeout,
  readPositiveIntEnv,
  uaaDomain,
  CONNECTOR_HTTP_TIMEOUT_MS,
  CONNECTOR_DESTINATION_TIMEOUT_MS,
  _setLookup,
  _clearCache,
  _setUaaDomain,
};
