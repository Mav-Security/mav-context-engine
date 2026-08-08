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

// ── Registry FECHADO ────────────────────────────────────────────────

const MAPPERS = { AUDITLOG: mapAuditlog };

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
  CONFIG_OBJECT_SLUGS,
  SECURITY_EVENT_MAP,
  stableStringify,
};
