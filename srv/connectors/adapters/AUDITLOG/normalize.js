'use strict';

/**
 * Normalização do adaptador AUDITLOG — SAP Audit Log Retrieval API.
 *
 * DERIVAÇÃO MEDIDA (probe ETAPA 0.4 do PROMPT_CTX_INGESTAO, 387 registros
 * reais, us10-001, 2026-08-08) — o Audit Log entrega `category` + `message`
 * (string JSON):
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

const {
  instanteOu422, stableStringify, sha256, tryParse, lacoDeCampos,
  CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID,
} = require('../kit');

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

/** As categorias que ESTA origem possui — a fatia dela do vocabulário canônico. */
const categories = {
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

// ── Derivação de identidade e forma (ADR-0034 regra 2) ──────────────
//
// CÓPIA ADAPTADA de `sentinel/srv/lib/audit-rules.js:25-45` (comportamento
// validado em produção no produto de referência) — cópia, NUNCA import
// cross-repo. O que muda na adaptação: só o que é do MCE (nomes de chave e o
// regime de ausência); a classificação em si é idêntica, caso a caso.
//
// Os overrides POR CONECTOR da origem (`provisioned_user_operations-*@uaa.*`
// do CF, DN técnico do IAS) NÃO entram: são de conectores que este produto não
// tem. Cada conector novo traz os seus junto com o seu mapper (ADR-0034 r.2).

/** Contas técnicas nomeadas — lista literal congelada 1:1 com a fonte. */
const SYSTEM_USER_LITERALS = Object.freeze([
  'UNKNOWN_USER', 'technicalUser', 'n/a', 'CLOUD_FOUNDRY_SYNC', 'admin', 'SAP',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Conta de sistema/técnica (não-humana)?
 *
 * Ator VAZIO conta como sistema: registro sem executor identificado é rotina de
 * plataforma, não ação de pessoa — tratá-lo como humano faria toda regra de
 * acesso alarmar em cima de ruído. É a semântica da origem, preservada.
 */
function isSystemUser(user) {
  if (!user || String(user).trim() === '') return true;
  const u = String(user).trim();
  if (u.startsWith('sb-')) return true;
  if (u.startsWith('client/')) return true;
  if (SYSTEM_USER_LITERALS.includes(u)) return true;
  if (u.startsWith('idz-admin-')) return true;
  if (UUID_RE.test(u)) return true;
  return false;
}

/**
 * Normaliza `object.type`: minúsculas sem underscore. A plataforma mistura
 * convenções para o MESMO objeto (`xs_rolecollection` × `xsrolecollection`), e
 * sem a forma normalizada a regra precisaria enumerar as grafias.
 */
function normalizeObjType(objType) {
  return String(objType).toLowerCase().replace(/_/g, '');
}

// ── Mapper AUDITLOG ─────────────────────────────────────────────────

/**
 * Detalhe do objeto configurado, do identificador composto do registro cru.
 * Ausência devolve `undefined` — a chave é OMITIDA no normalized (nunca `''`).
 */
function detalheDoObjeto(msg) {
  const id = msg?.object?.id;
  const txt = (v) => (v === undefined || v === null || v === '' ? undefined : String(v));
  return {
    loggedBy: txt(id?.loggedBy),
    operationType: txt(id?.operationType),
    objectEntity: txt(id?.entity),
    onBehalfOf: txt(id?.onBehalfOf),
    targetUserId: txt(id?.user_id),
    objectIdType: txt(id?.type),
    objectStatus: txt(msg?.status),
    // Estrutura composta entra como string JSON (ADR-0034 r.2) — filtrável por
    // `contains`/`regex`, nunca por navegação. Uma das DUAS únicas do produto.
    attributes: Array.isArray(msg?.attributes) ? JSON.stringify(msg.attributes) : undefined,
  };
}

function deriveConfiguration(msg) {
  const objectType = typeof msg?.object?.type === 'string' ? msg.object.type : '';
  const crud = String(msg?.object?.id?.crudType
    ?? (msg?.attributes || []).find((a) => a?.name === 'operation')?.new
    ?? '').toUpperCase();
  const op = CRUD_OPS[crud];
  const hit = CONFIG_OBJECT_SLUGS.find((e) => e.pattern.test(objectType));
  // identityProvider no corpo marca operação de trust mesmo sem object.type próprio.
  const slug = hit ? hit.slug : (msg?.identityProvider ? 'trust' : null);
  // Detalhe do objeto e forma normalizada acompanham TODOS os ramos: eles não
  // dependem da classificação do eventType, e omiti-los no ramo de fallback
  // faria a mesma chave existir ou sumir conforme o tipo casasse ou não.
  const detalhe = detalheDoObjeto(msg);
  const objectTypeNorm = objectType ? normalizeObjType(objectType) : undefined;
  // `objectType || undefined` em TODOS os ramos: o registro de trust reconhecido
  // por `identityProvider` não traz `object.type`, e devolvê-lo como `''` faria
  // a chave existir vazia no normalized — quebrando "campo ausente é chave
  // ausente" só nesse ramo. O efeito não é cosmético: `neq` responde `true`
  // para chave vazia e `false` para chave ausente, então o mesmo registro
  // casaria ou não conforme o ramo que a derivação tomou.
  const tipo = objectType || undefined;
  if (slug && op) return { eventType: `${slug}.${op}`, objectType: tipo, crudType: crud, objectTypeNorm, ...detalhe };
  if (slug) return { eventType: `${slug}.changed`, objectType: tipo, crudType: crud || undefined, objectTypeNorm, ...detalhe };
  return {
    eventType: categories['audit.configuration'].fallback,
    objectType: tipo,
    crudType: crud || undefined,
    objectTypeNorm,
    ...detalhe,
  };
}

function deriveSecurityEvent(msg) {
  const data = tryParse(msg?.data);
  const eventName = typeof data?.message === 'string' ? data.message.split(/[\s(]/, 1)[0] : '';
  const hit = SECURITY_EVENT_MAP.find((e) => e.pattern.test(eventName));
  // `principal=<id>` no texto do evento — o executor que o emissor só reporta
  // dentro da mensagem (cópia adaptada de record-preprocess.js:226-229 da
  // referência). Sem ele, regra de rajada de autenticação não tem por que
  // agrupar.
  const texto = typeof data?.message === 'string' ? data.message : '';
  const principal = texto.match(/principal=([^,\s]+)/);
  const nivel = typeof data?.level === 'string' && data.level ? data.level.toUpperCase() : undefined;
  return {
    eventType: hit ? hit.eventType : categories['audit.security-events'].fallback,
    eventName: eventName || undefined,
    ip: msg?.ip,
    secLevel: nivel,
    secOrigin: typeof data?.origin === 'string' && data.origin ? data.origin : undefined,
    principalRef: principal ? principal[1] : undefined,
    // A segunda (e última) estrutura-como-string do produto: o bloco `data` cru
    // do evento de segurança, filtrável por `contains`/`regex`.
    secData: typeof msg?.data === 'string' && msg.data ? msg.data : undefined,
  };
}

/**
 * VOCABULÁRIO de chaves avaliáveis do `normalized` (ADR-0033) — registry
 * FECHADO como o resto do arquivo, e a FONTE ÚNICA do catálogo que
 * `srv/lib/rule-attributes.js` publica em `listRuleAttributes`.
 *
 * O próprio `mapAuditlog` monta `normalized` ITERANDO esta lista: chave
 * produzida pelo mapper sem entrada no catálogo é estruturalmente impossível
 * (TC-DSL-14 guarda; M-DSL-4 prova a mutação). A ORDEM das entradas é a ordem
 * das chaves no JSON persistido em `Events.normalized` — não reordenar.
 *
 * Cada entrada: `key` (sem ponto — o avaliador lê `ev[field]` plano),
 * `label`/`description` `{pt,en}` (conteúdo do produto, regime do
 * i18n-content), `example` literal e `pick(ctx)` — devolve `undefined` para
 * OMITIR a chave ("campo ausente NUNCA casa"); `null` é valor e permanece.
 * `values` estático só quando o domínio é fechado AQUI (crudType, success);
 * eventType/category derivam do CANONICAL_TABLE no rule-attributes.
 *
 * O quanto a chave aparece é propriedade do `pick`, não do corpus: só é
 * "sempre" quem não tem ramo que devolva `undefined`. E a condição por
 * categoria só é declarada onde a derivação acontece DENTRO do ramo de uma —
 * campo lido do registro cru não a declara, ainda que os dados de hoje o
 * mostrem concentrado numa categoria.
 */
const NORMALIZED_FIELDS = [
  { ...CAMPO_EVENT_TYPE, pick: ({ derived }) => derived.eventType },
  { ...CAMPO_CATEGORY, pick: ({ category }) => category },
  { ...CAMPO_ACTOR_ID, pick: ({ raw }) => raw?.user },
  {
    key: 'tenant',
    label: { pt: 'Tenant', en: 'Tenant' },
    description: {
      pt: 'Identificador do tenant (zona) onde o evento ocorreu.',
      en: 'Identifier of the tenant (zone) where the event happened.',
    },
    example: '90ea880a-45db-4c36-a2c9-59634e2e9715',
    type: 'identifier',
    presence: 'conditional',
    pick: ({ raw }) => raw?.tenant,
  },
  {
    key: 'orgId',
    label: { pt: 'Organização (CF)', en: 'Org (CF)' },
    description: {
      pt: 'Organização Cloud Foundry associada ao registro.',
      en: 'Cloud Foundry organization associated with the record.',
    },
    example: 'a1b2c3d4-0000-4000-8000-000000000001',
    type: 'identifier',
    presence: 'conditional',
    pick: ({ raw }) => raw?.org_id,
  },
  {
    key: 'spaceId',
    label: { pt: 'Espaço (CF)', en: 'Space (CF)' },
    description: {
      pt: 'Espaço Cloud Foundry associado ao registro.',
      en: 'Cloud Foundry space associated with the record.',
    },
    example: 'a1b2c3d4-0000-4000-8000-000000000002',
    type: 'identifier',
    presence: 'conditional',
    pick: ({ raw }) => raw?.space_id,
  },
  {
    key: 'appOrServiceId',
    label: { pt: 'App/serviço emissor', en: 'Emitting app/service' },
    description: {
      pt: 'Aplicação ou serviço que emitiu o registro de auditoria.',
      en: 'Application or service that emitted the audit record.',
    },
    example: 'xsuaa',
    type: 'identifier',
    presence: 'conditional',
    pick: ({ raw }) => raw?.app_or_service_id,
  },
  {
    key: 'objectType',
    label: { pt: 'Tipo do objeto', en: 'Object type' },
    description: {
      pt: 'Tipo do objeto configurado, como a fonte o nomeia.',
      en: 'Type of the configured object, as named by the source.',
    },
    example: 'xsrolecollection2role',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.objectType,
  },
  {
    key: 'crudType',
    label: { pt: 'Operação (CRUD)', en: 'Operation (CRUD)' },
    description: {
      pt: 'Operação crua de configuração reportada pela fonte.',
      en: 'Raw configuration operation reported by the source.',
    },
    example: 'CREATE',
    values: ['CREATE', 'UPDATE', 'DELETE'],
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.crudType,
  },
  {
    key: 'eventName',
    label: { pt: 'Nome do evento', en: 'Event name' },
    description: {
      pt: 'Nome do evento de segurança como o emissor o reporta.',
      en: 'Security event name as reported by the emitter.',
    },
    example: 'IdentityProviderCreatedEvent',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.eventName,
  },
  {
    key: 'ip',
    label: { pt: 'IP de origem', en: 'Source IP' },
    description: {
      pt: 'Endereço IP de origem reportado no evento de segurança.',
      en: 'Source IP address reported in the security event.',
    },
    example: '203.0.113.10',
    personalData: true,
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.ip,
  },
  {
    key: 'success',
    label: { pt: 'Sucesso', en: 'Success' },
    description: {
      pt: 'Resultado booleano da operação, quando a fonte o reporta.',
      en: 'Boolean outcome of the operation, when the source reports it.',
    },
    example: 'true',
    values: ['true', 'false'],
    type: 'boolean',
    presence: 'conditional',
    pick: ({ msg }) => (typeof msg?.success === 'boolean' ? String(msg.success) : undefined),
  },
  // ── ADR-0034: chaves DERIVADAS na ingestão (append-only a partir daqui) ──
  // Entrada nova SEMPRE no fim: a ordem desta lista é a ordem das chaves no
  // JSON persistido, e reordenar mudaria o shape de todo evento novo.
  {
    key: 'isSystemUser',
    label: { pt: 'Conta técnica', en: 'Technical account' },
    description: {
      pt: 'Indica se quem executou é conta de sistema/técnica, e não uma pessoa.',
      en: 'Whether the actor is a system/technical account rather than a person.',
    },
    example: 'false',
    values: ['true', 'false'],
    type: 'boolean',
    presence: 'always',
    pick: ({ raw }) => String(isSystemUser(raw?.user)),
  },
  {
    key: 'objectTypeNorm',
    label: { pt: 'Tipo do objeto (normalizado)', en: 'Object type (normalized)' },
    description: {
      pt: 'Tipo do objeto em minúsculas e sem underscore — a mesma coisa escrita de um jeito só.',
      en: 'Object type in lowercase without underscores — one spelling for the same thing.',
    },
    example: 'xsrolecollection2user',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.objectTypeNorm,
  },
  {
    key: 'loggedBy',
    label: { pt: 'Registrado por', en: 'Logged by' },
    description: {
      pt: 'Identidade que a fonte registra como autora da mudança de configuração.',
      en: 'Identity the source records as the author of the configuration change.',
    },
    example: 'admin@empresa.com',
    personalData: true,
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.loggedBy,
  },
  {
    key: 'operationType',
    label: { pt: 'Tipo de operação', en: 'Operation type' },
    description: {
      pt: 'Operação específica sobre o objeto, como a fonte a nomeia.',
      en: 'Specific operation on the object, as named by the source.',
    },
    example: 'GRANT',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.operationType,
  },
  {
    key: 'objectEntity',
    label: { pt: 'Entidade do objeto', en: 'Object entity' },
    description: {
      pt: 'Entidade a que o objeto configurado pertence.',
      en: 'Entity the configured object belongs to.',
    },
    example: 'RoleCollection',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.objectEntity,
  },
  {
    key: 'onBehalfOf',
    label: { pt: 'Em nome de', en: 'On behalf of' },
    description: {
      pt: 'Identidade em nome de quem a ação foi executada, quando há delegação.',
      en: 'Identity on whose behalf the action was performed, when delegated.',
    },
    example: 'gestor@empresa.com',
    personalData: true,
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.onBehalfOf,
  },
  {
    key: 'targetUserId',
    label: { pt: 'Usuário alvo', en: 'Target user' },
    description: {
      pt: 'Identidade que RECEBEU a ação — quem foi afetado, não quem agiu.',
      en: 'Identity that RECEIVED the action — who was affected, not who acted.',
    },
    example: 'usuario@empresa.com',
    personalData: true,
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.targetUserId,
  },
  {
    key: 'objectIdType',
    label: { pt: 'Tipo do identificador', en: 'Identifier type' },
    description: {
      pt: 'Natureza do identificador do objeto, quando a fonte a distingue.',
      en: 'Nature of the object identifier, when the source distinguishes it.',
    },
    example: 'ROLE',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.objectIdType,
  },
  {
    key: 'objectStatus',
    label: { pt: 'Situação do objeto', en: 'Object status' },
    description: {
      pt: 'Situação reportada para o objeto no registro de configuração.',
      en: 'Status reported for the object in the configuration record.',
    },
    example: 'OK',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.objectStatus,
  },
  {
    key: 'attributes',
    label: { pt: 'Atributos alterados', en: 'Changed attributes' },
    description: {
      pt: 'Lista de atributos alterados, como texto JSON — filtre com "contém" ou expressão regular.',
      en: 'List of changed attributes, as JSON text — filter it with "contains" or a regular expression.',
    },
    example: '[{"name":"role","new":"Admin"}]',
    personalData: true,
    type: 'json',
    presence: 'conditional',
    when: { category: ['audit.configuration'] },
    pick: ({ derived }) => derived.attributes,
  },
  {
    key: 'secLevel',
    label: { pt: 'Nível do evento de segurança', en: 'Security event level' },
    description: {
      pt: 'Severidade que o emissor atribuiu ao evento de segurança.',
      en: 'Severity the emitter assigned to the security event.',
    },
    example: 'WARNING',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.secLevel,
  },
  {
    key: 'secOrigin',
    label: { pt: 'Origem do evento de segurança', en: 'Security event origin' },
    description: {
      pt: 'Serviço de identidade que originou o evento de segurança.',
      en: 'Identity service that originated the security event.',
    },
    example: 'accounts.sap.com',
    type: 'identifier',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.secOrigin,
  },
  {
    key: 'principalRef',
    label: { pt: 'Principal do evento', en: 'Event principal' },
    description: {
      pt: 'Identidade citada no texto do evento de segurança — quem tentou autenticar.',
      en: 'Identity named in the security event text — who attempted to authenticate.',
    },
    example: 'sb-cliente!b123',
    personalData: true,
    type: 'text',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.principalRef,
  },
  {
    key: 'secData',
    label: { pt: 'Detalhe do evento de segurança', en: 'Security event detail' },
    description: {
      pt: 'Bloco de detalhe do evento de segurança, como texto — filtre com "contém" ou expressão regular.',
      en: 'Security event detail block, as text — filter it with "contains" or a regular expression.',
    },
    example: '{"level":"WARNING","message":"…"}',
    personalData: true,
    type: 'json',
    presence: 'conditional',
    when: { category: ['audit.security-events'] },
    pick: ({ derived }) => derived.secData,
  },
];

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
  else if (category === 'audit.data-access') derived = { eventType: categories['audit.data-access'].fallback };
  else if (category === 'audit.data-modification') derived = { eventType: categories['audit.data-modification'].fallback };
  else derived = { eventType: `audit.${category.replace(/^audit\./, '') || 'unknown'}` };

  // Achatado para o avaliador ITERANDO o vocabulário (ADR-0033): campo ausente
  // NUNCA casa — `pick` devolve undefined e a chave não entra; null permanece.
  const normalized = lacoDeCampos(NORMALIZED_FIELDS, { raw, msg, derived, category });

  return {
    eventType: derived.eventType,
    actorId: raw?.user ?? null,
    occurredAt: instanteOu422(raw?.time, 'AUDITLOG'),
    nativeEventId: String(raw?.message_uuid ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}

module.exports = { map: mapAuditlog, fields: NORMALIZED_FIELDS, categories };
