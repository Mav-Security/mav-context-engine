'use strict';

/**
 * normalize.js — registry FECHADO de normalizadores `connectorType → mapper`
 * (mesmo padrão do registry de operadores do avaliador da F2) e o VOCABULÁRIO
 * CANÔNICO de `eventType` do produto.
 *
 * O vocabulário é o CONTRATO entre fontes e regras (PLAN_CTX_INGESTAO P5):
 * mappers traduzem o formato cru da fonte para ele; content packs casam o
 * vocabulário, nunca o formato cru. Fonte nova = mapper novo AQUI — nunca
 * regra reescrita.
 *
 * DERIVAÇÃO MEDIDA (probe ETAPA 0.4 do PROMPT, 387 registros reais, us10-001,
 * 2026-08-08) — o Audit Log entrega `category` + `message` (string JSON):
 *
 *   audit.configuration  → message.object.type nomeia o OBJETO configurado
 *                          (ex.: 'xsrolecollection2role', 'users', 'application',
 *                          '/v2/service_bindings', 'token keys') e
 *                          message.object.id.crudType traz a OPERAÇÃO
 *                          (CREATE|UPDATE|DELETE; espelhada em
 *                          attributes[name='operation'].new).
 *   audit.security-events→ message.data é JSON cujo campo `message` COMEÇA com
 *                          o nome do evento de segurança do emissor (padrão
 *                          XSUAA: 'IdentityProviderCreatedEvent (...)').
 *
 * eventType canônico = `<objeto>.<operação>` — ex.: `rolecollection.created`,
 * `user.updated`, `destination.updated`, `authentication.failed`. Fallbacks
 * SEMPRE determinísticos e distinguíveis: `configuration.changed`,
 * `security.event`, `audit.<categoria-sem-prefixo>` — nunca ingestão
 * "meio certa" com tipo inventado.
 */

const crypto = require('node:crypto');
const { ingestUnknownConnector, asError } = require('../lib/errors');

// ── Vocabulário canônico ────────────────────────────────────────────
// Registry FECHADO — mesmo padrão do registry de operadores do avaliador da
// F2 (srv/lib, entrada nova só com decisão de produto). Tabela exportada:
// teste (TC-F4-1) e doc de API consomem ESTA estrutura — fonte única.

/** Operação canônica a partir do crudType do registro de configuração. */
const CRUD_OPS = { CREATE: 'created', UPDATE: 'updated', DELETE: 'deleted' };

/**
 * `audit.configuration`: 1º padrão que casar com message.object.type define o
 * objeto canônico. Ordem importa (service_binding antes de service_instance é
 * irrelevante, mas rolecollection precisa vir antes de 'role' genérico se um
 * dia existir). Medidos na probe: xsrolecollection2role, xs_rolecollection2user,
 * xsrolecollections, users, application, /v2/service_instances,
 * /v1/service_bindings?async=true, token keys.
 */
const CONFIG_OBJECT_SLUGS = [
  { pattern: /rolecollection/i, slug: 'rolecollection' },
  { pattern: /^users$/i, slug: 'user' },
  { pattern: /destination/i, slug: 'destination' },
  { pattern: /service_?binding|service_?key/i, slug: 'service-binding' },
  { pattern: /service_?instance/i, slug: 'service-instance' },
  { pattern: /^application$/i, slug: 'application' },
  // 'token keys' = chaves de assinatura do emissor de token — domínio de trust.
  { pattern: /token keys|identity_?provider|identity_?zone|^idp/i, slug: 'trust' },
];

/**
 * `audit.security-events`: prefixo do nome do evento (data.message) → tipo
 * canônico. Nomes de falha de autenticação vêm do contrato de eventos do
 * XSUAA/UAA (não havia ocorrência na janela da probe — os 238 medidos eram
 * eventos de IdP/cliente do boot do subaccount); os padrões de IdP/cliente
 * FORAM medidos.
 */
const SECURITY_EVENT_MAP = [
  { pattern: /AuthenticationFailure|AuthenticationFailedEvent|UserNotFoundEvent/i, eventType: 'authentication.failed' },
  { pattern: /AuthenticationSuccess/i, eventType: 'authentication.succeeded' },
  { pattern: /PasswordChange/i, eventType: 'authentication.password-changed' },
  { pattern: /IdentityProvider(\w*?)(Created)Event/i, eventType: 'trust.created' },
  { pattern: /IdentityProvider(\w*?)(Modified|Updated)Event/i, eventType: 'trust.updated' },
  { pattern: /IdentityProvider(\w*?)(Deleted)Event/i, eventType: 'trust.deleted' },
  { pattern: /IdentityZone(\w*)Event/i, eventType: 'trust.updated' },
  { pattern: /Client(Create|Created)/i, eventType: 'client.created' },
  { pattern: /Client(Update|Updated)/i, eventType: 'client.updated' },
  { pattern: /Client(Delete|Deleted)/i, eventType: 'client.deleted' },
  { pattern: /Token(Issued|Granted)/i, eventType: 'token.issued' },
  { pattern: /TokenRevoked/i, eventType: 'token.revoked' },
];

/** Estrutura exportada para doc/teste — descreve o vocabulário por categoria. */
const CANONICAL_TABLE = {
  'audit.configuration': {
    derive: 'object.type → slug (CONFIG_OBJECT_SLUGS) + object.id.crudType → operação (CRUD_OPS)',
    types: [
      'rolecollection.created', 'rolecollection.updated', 'rolecollection.deleted',
      'user.created', 'user.updated', 'user.deleted',
      'destination.created', 'destination.updated', 'destination.deleted',
      'service-binding.created', 'service-binding.updated', 'service-binding.deleted',
      'service-instance.created', 'service-instance.updated', 'service-instance.deleted',
      'application.created', 'application.updated', 'application.deleted',
      'trust.created', 'trust.updated', 'trust.deleted',
    ],
    fallback: 'configuration.changed',
  },
  'audit.security-events': {
    derive: 'prefixo do nome do evento em message.data.message (SECURITY_EVENT_MAP)',
    types: [
      'authentication.failed', 'authentication.succeeded', 'authentication.password-changed',
      'trust.created', 'trust.updated', 'trust.deleted',
      'client.created', 'client.updated', 'client.deleted',
      'token.issued', 'token.revoked',
    ],
    fallback: 'security.event',
  },
  'audit.data-access': { derive: 'sem operação fina na v1', types: [], fallback: 'data-access.read' },
  'audit.data-modification': { derive: 'sem operação fina na v1', types: [], fallback: 'data-modification.changed' },
  '*': { derive: 'categoria desconhecida', types: [], fallback: 'audit.<categoria-sem-prefixo>' },
  // Porta PUSH (F4b): o tipo vem do `ce.type` do emissor, então a lista de
  // tipos é ABERTA por natureza — `businesspartner.created`,
  // `salesorder.updated`, um por objeto de negócio que o cliente habilitar. Só
  // o fallback é enumerável aqui; regra de pack que queira casar um tipo de
  // negócio específico o declara na regra, como faria com qualquer valor.
  'push.cloudevent': {
    derive: 'ce.type `sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1` → `<entidade>.<operação>` (S4_OPS)',
    types: [],
    fallback: 's4.event',
  },
};

// ── Helpers ─────────────────────────────────────────────────────────

/** JSON.stringify com chaves ordenadas (recursivo) — hash ESTÁVEL por conteúdo. */
function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** Parse tolerante: string JSON → objeto; falha → null (nunca lança). */
function tryParse(s) {
  if (typeof s !== 'string') return (s && typeof s === 'object') ? s : null;
  try { return JSON.parse(s); } catch { return null; }
}

// ── Mapper AUDITLOG ─────────────────────────────────────────────────

function deriveConfiguration(msg) {
  const objectType = typeof msg?.object?.type === 'string' ? msg.object.type : '';
  const crud = String(msg?.object?.id?.crudType
    ?? (msg?.attributes || []).find((a) => a?.name === 'operation')?.new
    ?? '').toUpperCase();
  const op = CRUD_OPS[crud];
  const hit = CONFIG_OBJECT_SLUGS.find((e) => e.pattern.test(objectType));
  // identityProvider no corpo marca operação de trust mesmo sem object.type próprio.
  const slug = hit ? hit.slug : (msg?.identityProvider ? 'trust' : null);
  if (slug && op) return { eventType: `${slug}.${op}`, objectType, crudType: crud };
  if (slug) return { eventType: `${slug}.changed`, objectType, crudType: crud || undefined };
  return { eventType: CANONICAL_TABLE['audit.configuration'].fallback, objectType: objectType || undefined, crudType: crud || undefined };
}

function deriveSecurityEvent(msg) {
  const data = tryParse(msg?.data);
  const eventName = typeof data?.message === 'string' ? data.message.split(/[\s(]/, 1)[0] : '';
  const hit = SECURITY_EVENT_MAP.find((e) => e.pattern.test(eventName));
  return {
    eventType: hit ? hit.eventType : CANONICAL_TABLE['audit.security-events'].fallback,
    eventName: eventName || undefined,
    ip: msg?.ip,
  };
}

/**
 * Mapper AUDITLOG: registro cru do Retrieval API → linha pronta para `Events`.
 * Shape do cru (probe 0.4): { message_uuid, time, tenant, org_id, space_id,
 * app_or_service_id, als_service_id, user, category, format_version, message }.
 */
function mapAuditlog(raw) {
  const category = String(raw?.category ?? '');
  const msg = tryParse(raw?.message) ?? {};

  let derived;
  if (category === 'audit.configuration') derived = deriveConfiguration(msg);
  else if (category === 'audit.security-events') derived = deriveSecurityEvent(msg);
  else if (category === 'audit.data-access') derived = { eventType: CANONICAL_TABLE['audit.data-access'].fallback };
  else if (category === 'audit.data-modification') derived = { eventType: CANONICAL_TABLE['audit.data-modification'].fallback };
  else derived = { eventType: `audit.${category.replace(/^audit\./, '') || 'unknown'}` };

  // Achatado para o avaliador (campo ausente NUNCA casa — só entra o que existe).
  const normalized = {
    eventType: derived.eventType,
    category,
    actorId: raw?.user,
    tenant: raw?.tenant,
    orgId: raw?.org_id,
    spaceId: raw?.space_id,
    appOrServiceId: raw?.app_or_service_id,
    objectType: derived.objectType,
    crudType: derived.crudType,
    eventName: derived.eventName,
    ip: derived.ip,
    success: typeof msg?.success === 'boolean' ? String(msg.success) : undefined,
  };
  for (const k of Object.keys(normalized)) normalized[k] === undefined && delete normalized[k];

  return {
    eventType: derived.eventType,
    actorId: raw?.user ?? null,
    occurredAt: raw?.time ? new Date(raw.time).toISOString() : new Date(0).toISOString(),
    nativeEventId: String(raw?.message_uuid ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}

// ── Porta PUSH: CloudEvent do S/4 (F4b) ─────────────────────────────
//
// O `ce.type` do S/4 business event tem forma canônica
// `sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1` — a operação é o
// penúltimo segmento. A derivação é DETERMINÍSTICA e o que não casa cai num
// fallback distinguível: ingestão "meio certa" com tipo inventado é o defeito
// que o vocabulário fechado existe para impedir (mesma regra do pull).

/** Operação canônica a partir do sufixo do `ce.type` do S/4. */
const S4_OPS = { Created: 'created', Changed: 'updated', Updated: 'updated', Deleted: 'deleted' };

/** Fallback determinístico da porta push — nunca um tipo inventado. */
const S4_FALLBACK = 's4.event';

/** `ce.type` do S/4 → `<entidade>.<operação>` canônico, ou o fallback. */
function deriveS4EventType(ceType) {
  const partes = String(ceType ?? '').split('.');
  if (partes.length < 3) return S4_FALLBACK;
  const op = S4_OPS[partes[partes.length - 2]];
  // A entidade é o 4º segmento do prefixo `sap.s4.beh.<entidade>` — é ele que
  // nomeia o objeto de negócio; o `<Entidade>` da cauda é o mesmo nome em
  // CamelCase e não acrescenta informação.
  const entidade = partes[0] === 'sap' && partes[3] ? partes[3] : null;
  if (!op || !entidade) return S4_FALLBACK;
  return `${entidade.toLowerCase()}.${op}`;
}

/**
 * Mapper S4_EVENTS: CloudEvent 1.0 (structured) → linha pronta para `Events`.
 * A identidade vem da ORIGEM (`ce.id`), como no pull vem do `message_uuid`:
 * é ela que faz o replay do broker cair na UNIQUE em vez de duplicar.
 */
function mapS4Event(ce) {
  const eventType = deriveS4EventType(ce?.type);
  const data = (ce && typeof ce.data === 'object' && ce.data) || {};
  const normalized = {
    eventType,
    category: 'push.cloudevent',
    ceType: ce?.type ? String(ce.type) : undefined,
    ceSource: ce?.source ? String(ce.source) : undefined,
    ceSubject: ce?.subject ? String(ce.subject) : undefined,
    actorId: typeof data.actor === 'string' ? data.actor : undefined,
    objectKey: typeof data.key === 'string' ? data.key : undefined,
  };
  for (const k of Object.keys(normalized)) normalized[k] === undefined && delete normalized[k];

  return {
    eventType,
    actorId: normalized.actorId ?? null,
    // `ce.time` é opcional na spec; sem ele o instante do fato é desconhecido e
    // vale a mesma convenção do pull (época), nunca o relógio de agora — que
    // faria o mesmo evento reentregue ter payload diferente.
    occurredAt: ce?.time ? new Date(ce.time).toISOString() : new Date(0).toISOString(),
    nativeEventId: String(ce?.id ?? ''),
    payloadHash: sha256(stableStringify(ce)),
    normalized: JSON.stringify(normalized),
  };
}

/**
 * Tipos SINTÉTICOS — produzidos pelo PRÓPRIO produto, nunca por mapper de
 * fonte. Registry FECHADO como o resto do vocabulário: entrada nova só com
 * decisão de produto. Eles são `eventType` de primeira classe (regra de pack
 * casa por igualdade, como em qualquer outro), mas nascem sem registro cru —
 * por isso vivem fora do `CANONICAL_TABLE`, que é indexado por categoria da
 * fonte.
 *
 *   source.silent → produtor: srv/connectors/watchdog.js
 *                   (PLAN_CTX_WATCHDOG_SILENCIO §3.4); consumidor: regra
 *                   `source-silent` do pack `connectivity-baseline`.
 */
const SYNTHETIC_EVENT_TYPES = Object.freeze(['source.silent']);

// ── Registry FECHADO ────────────────────────────────────────────────

const MAPPERS = { AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event };

/**
 * Normaliza um registro cru do conector para o shape de `Events`.
 * @param {string} connectorType
 * @param {object} rawRecord
 * @returns {{eventType,actorId,occurredAt,nativeEventId,payloadHash,normalized}}
 * @throws ingest_unknown_connector para tipo sem mapper
 */
function normalize(connectorType, rawRecord) {
  const mapper = MAPPERS[connectorType];
  if (!mapper) throw asError(ingestUnknownConnector(String(connectorType)));
  return mapper(rawRecord);
}

module.exports = {
  normalize,
  MAPPERS,
  CANONICAL_TABLE,
  SYNTHETIC_EVENT_TYPES,
  deriveS4EventType,
  S4_FALLBACK,
  CONFIG_OBJECT_SLUGS,
  SECURITY_EVENT_MAP,
  stableStringify,
};
