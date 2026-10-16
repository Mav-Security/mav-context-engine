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
  destinationTenantContextRequired, destinationListingTenantUnresolved, asError,
} = require('./errors');

const cds = require('@sap/cds');
const LOG = cds.log('destinations');

/**
 * Destination de sistema-fonte sem o contexto do assinante: a explicação, que
 * saiu da mensagem pública (DT-CTX-ERRO-5XX-HIGIENIZADO-01), fica no log — com o
 * nome da destination. Devolve o envelope; quem chama lança (`asError`) ou
 * recusa (`req.reject`). `logger` padrão é o `LOG` deste módulo; `console` como
 * default é reprovado por scripts/check-console-logger.js.
 */
function destinationSemContexto(name, logger = LOG) {
  logger.warn?.(`[destinations] destination '${name}' sem contexto do assinante — fontes vivem na subaccount do TENANT e nunca são resolvidas na do provider (ADR-0023)`);
  return destinationTenantContextRequired(name);
}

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

// ── Leitura ESTRITA de env booleana ─────────────────────────────────
// Mesma família da acima, e pelo mesmo motivo: `Boolean('false')` é `true`, e
// um interruptor que não desliga quando alguém escreve `false` no manifest é
// pior que não existir — ele promete uma válvula que não fecha.
//
// AUSENTE ou VAZIA vale o default (a env não declarada não é "desligado"); o
// desligamento é EXPLÍCITO e por vocabulário fechado. Qualquer outro valor
// ('true', '1', 'sim', lixo) mantém o default — para uma flag cujo default é
// `true`, errar para o lado de LIGADO é o comportamento conservador: a
// funcionalidade continua, e quem quis desligar confere o valor.
function readBoolEnv(name, defaultValue) {
  const raw = process.env[name];
  if (typeof raw !== 'string' || raw.trim() === '') return defaultValue;
  const s = raw.trim().toLowerCase();
  if (['false', '0', 'off', 'no'].includes(s)) return false;
  if (['true', '1', 'on', 'yes'].includes(s)) return true;
  return defaultValue;
}

// Timeout POR REQUISIÇÃO DE PÁGINA do conector (consumido pelos leitores em
// `srv/connectors/adapters/*/reader.js`):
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

// ── Terceira porta: LISTAGEM (F7 — picker do wizard) ────────────────
// O acessor de alto nível (`getAllDestinationsFromDestinationService`) NÃO
// aceita `selectionStrategy` e escolhe o token com `subscriberToken ||
// providerToken` (destination-accessor.js:105-106): a falha da troca do
// assinante vira só um `warn` (get-subscriber-token.js:41-44) e o `||` cai no
// token do PROVIDER — MEDIDO no DEV: `iss` de subdomain inexistente e JWT
// forjado NÃO lançam, devolvem as destinations da MAV.
//
// Pior (DT-CTX-DESTLIST-TOKEN-SPLIT-01): mesmo com a guarda `assertTenantToken`
// ANTES, guarda e acessor faziam DUAS aquisições de token independentes — a
// guarda podia ser satisfeita pelo cache de 5 min do SDK enquanto a listagem,
// com `useCache:false`, caía no degrau de provider (gatilho real: circuit
// breaker POR TENANT do SDK aberto só para o assinante, 30 s de janela).
//
// O fix é estrutural: a listagem NÃO adquire token nenhum. Ela recebe em
// `opts.token` o MESMO token que a guarda provou (zdn conferido) e chama o
// endpoint de listagem DIRETO com ele (`fetchDestinations`, export interna do
// SDK), que LANÇA em falha (destination-service.js:82-88) — não existe degrau
// de provider neste caminho. O `delete d.authTokens` do acessor de alto nível
// é preservado (a listagem crua traz credencial em claro).
const internal = require('@sap-cloud-sdk/connectivity/internal');

let listOverride = null;
/** Hook de teste da listagem. null = volta ao caminho real (token OBRIGATÓRIO). */
function _setListLookup(fn) { listOverride = typeof fn === 'function' ? fn : null; }
async function lookupAll(opts) {
  if (listOverride) return listOverride(opts);
  // Invariante interna (não é contrato de API): listagem sem o token PROVADO é
  // erro de programação — o único call site é listSourceCandidates, que amarra.
  if (!opts?.token) {
    const err = new Error('lookupAll sem token provado — a listagem só roda com o token que assertTenantToken devolveu (DT-CTX-DESTLIST-TOKEN-SPLIT-01)');
    err.code = 'DESTLIST_TOKEN_UNBOUND';
    throw err;
  }
  const uri = internal.getDestinationServiceCredentials().uri;
  const [instance, subaccount] = await Promise.all([
    internal.fetchDestinations(uri, opts.token, 'instance', { useCache: false }),
    internal.fetchDestinations(uri, opts.token, 'subaccount', { useCache: false }),
  ]);
  return [...instance, ...subaccount].map((d) => { delete d.authTokens; return d; });
}

let tokenOverride = null;
/** Hook de teste do token de serviço. null = volta ao SDK. */
function _setServiceToken(fn) { tokenOverride = typeof fn === 'function' ? fn : null; }
function serviceTokenFor(opts) {
  return tokenOverride ? tokenOverride(opts) : connectivity.serviceToken('destination', opts);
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
  if (!subdomain) throw asError(destinationSemContexto(name));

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
    LOG.warn(`[destinations] lookup de fonte '${name}' falhou com iss=${iss}: ${e.message}`);
    throw e;
  }
  if (!destination) {
    LOG.warn(`[destinations] destination de fonte '${name}' ausente na subaccount do assinante (iss=${iss})`);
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

/**
 * Prova que o contexto do assinante resolve ANTES de listar (F7).
 *
 * O `serviceToken` LANÇA quando o tenant não resolve (medido: JWT forjado →
 * "Could not fetch client credentials token for service of type destination"),
 * enquanto a listagem, no mesmo caso, devolve silenciosamente as destinations
 * do provider. Esta função é o que transforma um vazamento silencioso numa
 * recusa tipada — é a razão de ela existir, e por isso é chamada SEMPRE antes
 * de `lookupAll`, nunca depois.
 *
 * @throws {Error} `destination_listing_tenant_unresolved` (403)
 */
/** Claims de um JWT, sem verificar assinatura (só para LER o tenant do token). */
function claimsOf(jwt) {
  const parts = String(jwt || '').split('.');
  if (parts.length < 2) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch { return null; }
}

async function assertTenantToken(opts, subdomain) {
  let token;
  try {
    token = await serviceTokenFor(opts);
  } catch (e) {
    LOG.warn(`[destinations] token do assinante falhou (${subdomain}): ${e.message} — listagem RECUSADA`);
    throw asError(destinationListingTenantUnresolved());
  }
  if (!token) {
    // `subdomain`, não o issuer: é o identificador EM ESCOPO (o `iss` daqui era
    // const de resolveSourceDestination — ReferenceError reproduzido no
    // health-check de 2026-08-10). Remontar o issuer chamaria uaaDomain(), que
    // pode LANÇAR sem binding XSUAA e mascararia a recusa tipada.
    LOG.warn(`[destinations] token do assinante vazio (subdomain=${subdomain}) — listagem RECUSADA`);
    throw asError(destinationListingTenantUnresolved());
  }

  // ── O CHECK QUE DE FATO SEGURA (medido em runtime, 2026-08-10) ──────
  // Não basta "o token veio": para um subdomínio INEXISTENTE o serviço
  // devolve, sem erro nenhum, um token do PROVIDER — e a listagem feita
  // com ele traz as destinations da MAV. Medido no DEV: `iss` de
  // 'subdomain-que-nao-existe-zzz9' devolveu `mav-ctx-auditlog-mgmt`.
  // A prova real é comparar o tenant DENTRO do token com o que se pediu.
  const claims = claimsOf(token);
  const zdn = claims?.ext_attr?.zdn;
  if (!zdn || String(zdn).toLowerCase() !== String(subdomain).toLowerCase()) {
    LOG.warn(
      `[destinations] token emitido para outro tenant (pedido='${subdomain}', token='${zdn ?? 'sem zdn'}') — listagem RECUSADA`
    );
    throw asError(destinationListingTenantUnresolved());
  }

  // O token PROVADO é devolvido para a listagem usar EXATAMENTE ele — guarda e
  // operação deixam de ser duas aquisições independentes (o par cache-de-5-min
  // × troca nova era o furo da DT-CTX-DESTLIST-TOKEN-SPLIT-01).
  return token;
}

/**
 * Candidatas a fonte na subaccount DO ASSINANTE (ADR-0023 + ADR-0027).
 *
 * Devolve APENAS `{name, connectorType, available}` — projeção explícita, nunca
 * spread do objeto do SDK: a listagem traz `clientSecret` e `tokenServiceUrl`
 * em claro (12 chaves de topo, medido), e repassá-los seria vazar credencial do
 * cliente pela API do produto.
 *
 * `available` diz se o produto JÁ tem conector para aquele tipo (catálogo do
 * ADR-0027): o wizard mostra as indisponíveis como roadmap, sem deixar criar —
 * é informação útil ("seu S/4 emite isso") sem virar promessa falsa.
 *
 * Onde as Additional Properties ficam: na LISTAGEM elas vêm em
 * `originalProperties` na RAIZ (item cru sem wrapper `destinationConfiguration`
 * — medido), diferente do `getDestination`. `additionalProperties` já cobre os
 * dois shapes, mas a diferença é a razão de este comentário existir.
 *
 * @param {{subdomain: string, isAvailable?: (t: string) => boolean}} ctx
 * @returns {Promise<Array<{name: string, connectorType: string, available: boolean}>>}
 */
async function listSourceCandidates({ subdomain, jwt, isAvailable } = {}) {
  if (!subdomain) throw asError(destinationSemContexto('(listagem)'));

  // ── `jwt` é OBRIGATÓRIO, e o motivo é medido (DEV, 2026-08-10) ──────
  // `serviceToken('destination', { iss })` IGNORA o `iss` e devolve token do
  // PROVIDER mesmo para um subdomínio legítimo — logo o caminho por `iss` não
  // consegue nem listar nem provar tenant, e aceitá-lo seria manter uma porta
  // que só falha (ou, pior, vaza). Com `jwt`, o token volta no `zid`/`zdn` do
  // assinante. O token da requisição é a única credencial que (a) o Destination
  // Service honra e (b) é inforjável aqui, porque a autenticação do CAP já o
  // validou antes de o handler existir.
  //
  // Consequência de desenho: esta função só serve ao CAMINHO DE REQUEST (o
  // picker do wizard). Não há listagem de destinations em job de background —
  // e não deveria haver: lá o produto resolve destination POR NOME, que é o
  // caminho unitário e já protegido (`resolveSourceDestination`).
  if (!jwt) throw asError(destinationSemContexto('(listagem sem token de requisição)'));
  const opts = { jwt };

  // A guarda compara o tenant DENTRO do token emitido com o pedido: se o
  // serviço cair no provider (o fallback silencioso do finding F1), o `zdn`
  // diverge e a listagem é recusada em vez de mostrar conexões da MAV. O token
  // que ELA provou é o token que a listagem usa — uma aquisição, não duas
  // (DT-CTX-DESTLIST-TOKEN-SPLIT-01: com aquisições independentes, a guarda
  // podia passar pelo cache enquanto a listagem caía no degrau de provider).
  const token = await assertTenantToken(opts, subdomain);

  const all = (await lookupAll({ ...opts, useCache: false, token })) || [];
  const out = [];
  const vistos = new Set();
  for (const d of all) {
    const props = additionalProperties(d);
    const connectorType = props['MAV.connectorType'];
    if (!connectorType) continue;                 // sem contrato MAV.* não é fonte
    const name = d?.name || props.Name;
    if (!name || vistos.has(name)) continue;      // o SDK concatena instance+subaccount sem dedupe
    vistos.add(name);
    out.push({
      name,
      connectorType,
      available: typeof isAvailable === 'function' ? Boolean(isAvailable(connectorType)) : true,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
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
  listSourceCandidates,
  destinationSemContexto,
  additionalProperties,
  getDestinationWithTimeout,
  readPositiveIntEnv,
  readBoolEnv,
  uaaDomain,
  CONNECTOR_HTTP_TIMEOUT_MS,
  CONNECTOR_DESTINATION_TIMEOUT_MS,
  _setLookup,
  _setListLookup,
  _setServiceToken,
  _clearCache,
  _setUaaDomain,
};
