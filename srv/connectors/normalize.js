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
const { ingestUnknownConnector, ingestEventTimeMissing, asError } = require('../lib/errors');

/**
 * Instante obrigatório. Sem ele o evento caía em 1970 e nenhum consumidor
 * declarava o efeito: o vigia dava a fonte por muda, a agregação juntava tudo
 * na janela da época e o arquivo o mandava para onde ninguém busca. Carimbar
 * o relógio de agora está proibido (o mesmo evento reentregue mudaria de
 * payloadHash e a dedupe morreria); medido no DEV em 2026-09-21 (~3,8 mil
 * eventos, ZERO na época), o produtor SEMPRE manda o instante — recusar não
 * descarta dado real.
 *
 * Instante ILEGÍVEL muda de natureza, não de destino: antes ele já derrubava a
 * ingestão, mas como `RangeError: Invalid time value` cru saindo do
 * `.toISOString()` — defeito de programação para quem lesse o log. Agora sai
 * tipado, com o conector nomeado e 422, que é o que o remetente consegue
 * agir. O que a recusa ELIMINA é a época silenciosa do instante AUSENTE.
 *
 * LIMITE CONHECIDO: `new Date(<número>)` é válido, então epoch em SEGUNDOS
 * (1718000000) passa e vira 1970-01-20 — legível, implausível. Nenhum dos três
 * produtores manda número (Audit Log e CF mandam ISO, CloudEvents manda RFC
 * 3339), e exigir plausibilidade é regra nova: `DT-CTX-INSTANTE-IMPLAUSIVEL-01`.
 */
function instanteOu422(valor, connectorType) {
  if (!valor) throw asError(ingestEventTimeMissing(connectorType));
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw asError(ingestEventTimeMissing(connectorType));
  return d.toISOString();
}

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
  // Porta PULL do Cloud Foundry (F4d): o tipo vem do `type` do audit event, e
  // o CF tem dezenas deles e acrescenta mais a cada versão — lista ABERTA,
  // como a do push. O fallback é o que garante que nada entre sem tipo
  // canônico; a lista abaixo alimenta o domínio publicado pelo construtor de
  // regras (sugestão, não restrição — regra que queira outro tipo o declara).
  //
  // Os tipos são MEDIDOS, não supostos: saíram de uma janela real de 24 h da
  // org do DEV em 2026-09-02 (450 eventos, 28 tipos distintos), colhidos pelo
  // próprio mapper. Os quatro marcados abaixo não apareceram naquela janela e
  // entram por serem o que um cliente mais procura numa regra de CF.
  'cf.audit': {
    derive: '`type` do audit event → `cf.<tipo sem o prefixo audit.>`',
    types: [
      // ciclo de vida de app (medidos)
      'cf.app.create', 'cf.app.update', 'cf.app.start', 'cf.app.stop',
      'cf.app.restage', 'cf.app.process.update', 'cf.app.process.ready',
      'cf.app.package.create', 'cf.app.package.upload',
      'cf.app.build.create', 'cf.app.build.staged',
      'cf.app.droplet.create', 'cf.app.droplet.mapped',
      'cf.app.revision.create', 'cf.app.task.create',
      // acesso e exposição de segredo (medidos) — o que a Audit Log API NÃO cobre
      'cf.app.ssh-authorized', 'cf.app.ssh-unauthorized',
      'cf.app.environment_variables.show', 'cf.app.environment.show',
      'cf.service_key.show', 'cf.service_binding.show',
      // serviços (medidos)
      'cf.service_binding.create', 'cf.service_binding.delete',
      'cf.service_key.create', 'cf.service_key.delete',
      'cf.service_instance.update', 'cf.service_instance.start_update',
      // papéis (medidos)
      'cf.user.organization_user_add', 'cf.user.organization_auditor_add',
      'cf.user.space_auditor_add',
      // não observados na janela, mas de alto valor para regra
      'cf.app.crash', 'cf.app.delete-request',
      'cf.service_instance.create', 'cf.service_instance.delete',
    ],
    fallback: 'cf.event',   // === CF_FALLBACK; a paridade é cobrada por TC-CFE-17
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
    eventType: CANONICAL_TABLE['audit.configuration'].fallback,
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
    eventType: hit ? hit.eventType : CANONICAL_TABLE['audit.security-events'].fallback,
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
 * CHAVES COMPARTILHADAS entre portas de ingestão — definidas UMA vez.
 *
 * `eventType`, `category` e `actorId` existem no vocabulário de toda porta.
 * Cada lista de mapper reusa estes metadados e fornece só o seu `pick`: com
 * duas descrições paralelas para a mesma chave, uma delas seria metadado morto
 * (o catálogo deduplica e publica a primeira) e nada impediria as duas de
 * divergirem em significado com o tempo. Por isso o texto aqui é **neutro de
 * porta**: descreve a chave, não a fonte que a preencheu.
 */
const CAMPO_EVENT_TYPE = {
  key: 'eventType',
  label: { pt: 'Tipo de evento', en: 'Event type' },
  description: {
    pt: 'Tipo canônico derivado pelo normalizador — o contrato entre fontes e regras.',
    en: 'Canonical type derived by the normalizer — the contract between sources and rules.',
  },
  example: 'rolecollection.created',
};

const CAMPO_CATEGORY = {
  key: 'category',
  label: { pt: 'Categoria da fonte', en: 'Source category' },
  description: {
    pt: 'Categoria do registro na fonte que o originou — por auditoria ou por porta de eventos.',
    en: 'Category of the record at the originating source — audit stream or event port.',
  },
  example: 'audit.configuration',
};

const CAMPO_ACTOR_ID = {
  key: 'actorId',
  label: { pt: 'Autor', en: 'Actor' },
  description: {
    pt: 'Identidade que executou a ação observada (usuário ou credencial técnica), quando a fonte a carrega.',
    en: 'Identity that performed the observed action (user or technical credential), when the source carries it.',
  },
  example: 'sb-mav-ctx!b1234',
  personalData: true,
};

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
  else if (category === 'audit.data-access') derived = { eventType: CANONICAL_TABLE['audit.data-access'].fallback };
  else if (category === 'audit.data-modification') derived = { eventType: CANONICAL_TABLE['audit.data-modification'].fallback };
  else derived = { eventType: `audit.${category.replace(/^audit\./, '') || 'unknown'}` };

  // Achatado para o avaliador ITERANDO o vocabulário (ADR-0033): campo ausente
  // NUNCA casa — `pick` devolve undefined e a chave não entra; null permanece.
  const normalized = {};
  const ctx = { raw, msg, derived, category };
  for (const f of NORMALIZED_FIELDS) {
    const v = f.pick(ctx);
    if (v !== undefined) normalized[f.key] = v;
  }

  return {
    eventType: derived.eventType,
    actorId: raw?.user ?? null,
    occurredAt: instanteOu422(raw?.time, 'AUDITLOG'),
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
/**
 * VOCABULÁRIO da porta PUSH — mesmo regime de lista do `NORMALIZED_FIELDS`
 * (ADR-0034 regra 1: a regra vale para TODA porta de ingestão, sem conector
 * privilegiado). A ORDEM é a do objeto literal que este mapper produzia antes
 * de iterar a lista: preservá-la mantém o JSON de `Events.normalized` byte a
 * byte igual para o mesmo CloudEvent.
 *
 * `eventType`, `category` e `actorId` também existem no vocabulário do
 * AUDITLOG: o catálogo (rule-attributes) deduplica por chave e mantém os
 * metadados da PRIMEIRA ocorrência — as entradas daqui descrevem a MESMA
 * coisa vista pela porta push, nunca um significado diferente.
 */
const S4_FIELDS = [
  { ...CAMPO_EVENT_TYPE, pick: ({ eventType }) => eventType },
  { ...CAMPO_CATEGORY, pick: () => 'push.cloudevent' },
  {
    key: 'ceType',
    label: { pt: 'Tipo do evento (origem)', en: 'Event type (source)' },
    description: {
      pt: 'Tipo do evento exatamente como o emissor o declara.',
      en: 'Event type exactly as declared by the emitter.',
    },
    example: 'sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1',
    pick: ({ ce }) => (ce?.type ? String(ce.type) : undefined),
  },
  {
    key: 'ceSource',
    label: { pt: 'Origem do evento', en: 'Event source' },
    description: {
      pt: 'Sistema emissor do evento de negócio.',
      en: 'System that emitted the business event.',
    },
    example: '/default/sap.s4.beh/123',
    pick: ({ ce }) => (ce?.source ? String(ce.source) : undefined),
  },
  {
    key: 'ceSubject',
    label: { pt: 'Assunto do evento', en: 'Event subject' },
    description: {
      pt: 'Assunto do evento — normalmente a instância de negócio afetada.',
      en: 'Event subject — usually the affected business instance.',
    },
    example: 'BP-42',
    pick: ({ ce }) => (ce?.subject ? String(ce.subject) : undefined),
  },
  { ...CAMPO_ACTOR_ID, pick: ({ data }) => (typeof data.actor === 'string' ? data.actor : undefined) },
  {
    key: 'objectKey',
    label: { pt: 'Chave do objeto', en: 'Object key' },
    description: {
      pt: 'Chave de negócio do objeto afetado pelo evento.',
      en: 'Business key of the object affected by the event.',
    },
    example: 'BP-42',
    pick: ({ data }) => (typeof data.key === 'string' ? data.key : undefined),
  },
];

function mapS4Event(ce) {
  const eventType = deriveS4EventType(ce?.type);
  const data = (ce && typeof ce.data === 'object' && ce.data) || {};

  // Mesmo laço do mapAuditlog (ADR-0034 r.1): chave produzida fora da lista do
  // mapper é estruturalmente impossível — inclusive nesta porta.
  const normalized = {};
  const ctx = { ce, data, eventType };
  for (const f of S4_FIELDS) {
    const v = f.pick(ctx);
    if (v !== undefined) normalized[f.key] = v;
  }

  return {
    eventType,
    actorId: normalized.actorId ?? null,
    // `ce.time` é opcional na spec do CloudEvents, mas obrigatório aqui: a porta
    // push o exige síncrona (push.js) e esta é a segunda linha, para o pull e
    // para qualquer reentrega que chegue ao executor.
    occurredAt: instanteOu422(ce?.time, 'S4_EVENTS'),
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

// ── Porta PULL: audit events do Cloud Foundry (F4d) ─────────────────
//
// O `type` do CF tem forma `audit.<objeto>.<ação>` (e alguns sem o prefixo,
// como `app.crash`). A derivação é DETERMINÍSTICA: `cf.` + tipo sem o prefixo
// `audit.`; o que não casa cai num fallback distinguível — nunca um tipo
// inventado (mesma regra do pull do AUDITLOG e da porta push).
//
// O bloco `data` do evento NÃO é achatado (o conector do Sentinel achatava em
// chaves dinâmicas `data.*`): sob a ADR-0034 uma chave fora da lista fechada é
// estruturalmente impossível, então o bloco inteiro vira `cfData` — texto
// filtrável por "contém"/regex, molde exato do `secData`.

/** Fallback determinístico da porta CF — nunca um tipo inventado. */
const CF_FALLBACK = 'cf.event';

/** `type` do CF → canônico `cf.<tipo sem prefixo audit.>`, ou o fallback. */
function deriveCfEventType(cfType) {
  const s = String(cfType ?? '').trim();
  if (!s) return CF_FALLBACK;
  return `cf.${s.replace(/^audit\./, '')}`;
}

/**
 * VOCABULÁRIO da porta CF — mesmo regime de lista do `NORMALIZED_FIELDS`
 * (ADR-0034 r.1: nenhum conector é privilegiado).
 *
 * Desenhado contra o estoque MEDIDO de regras `_CF_EVENTS` do corpus de
 * referência (13 regras; casam por `category`, `cfEventType`, `actor.guid`,
 * `target.guid` e `target.name`) e contra o shape REAL de um audit event v3
 * medido no DEV em 2026-09-01: chaves de topo `guid, created_at, updated_at,
 * type, actor{guid,type,name}, target{guid,type,name}, data{}, space{guid},
 * organization{guid}, links{}`. `updated_at` e `links` ficam de fora por não
 * carregarem sinal.
 *
 * `eventType`, `category` e `actorId` também existem no vocabulário das outras
 * portas: o catálogo (rule-attributes) deduplica por chave e mantém os
 * metadados da PRIMEIRA ocorrência — as entradas daqui descrevem a MESMA coisa
 * vista pela porta CF, nunca um significado diferente.
 */
const CF_FIELDS = [
  { ...CAMPO_EVENT_TYPE, pick: ({ eventType }) => eventType },
  { ...CAMPO_CATEGORY, pick: () => 'cf.audit' },
  {
    key: 'cfEventType',
    label: { pt: 'Tipo do evento CF', en: 'CF event type' },
    description: {
      pt: 'Tipo do audit event exatamente como o Cloud Foundry o declara.',
      en: 'Audit event type exactly as Cloud Foundry declares it.',
    },
    example: 'audit.app.update',
    pick: ({ raw }) => (raw?.type ? String(raw.type) : undefined),
  },
  { ...CAMPO_ACTOR_ID, pick: ({ raw }) => raw?.actor?.name || raw?.actor?.guid || undefined },
  {
    key: 'actorGuid',
    label: { pt: 'GUID do ator', en: 'Actor GUID' },
    description: {
      pt: 'Identificador estável de quem executou a ação.',
      en: 'Stable identifier of who performed the action.',
    },
    example: '5a4c25e7-4c9d-4b64-9f2b-3a1e8f0f2f11',
    // Dado pessoal: o GUID do ator É o identificador estável da PESSOA no CF
    // (`actor.type: 'user'`). Sem esta marca, ele viajava cru enquanto o
    // `actorId` ia pseudonimizado — e os dois no mesmo payload permitem
    // correlacionar o pseudônimo de volta ao usuário (achado da revisão
    // adversarial da IA-F1).
    personalData: true,
    pick: ({ raw }) => (raw?.actor?.guid ? String(raw.actor.guid) : undefined),
  },
  {
    key: 'actorType',
    label: { pt: 'Tipo do ator', en: 'Actor type' },
    description: {
      pt: 'Classe do ator — valor diferente de "user" indica ação de plataforma ou credencial de sistema.',
      en: 'Actor class — a value other than "user" indicates a platform action or system credential.',
    },
    example: 'user',
    pick: ({ raw }) => (raw?.actor?.type ? String(raw.actor.type) : undefined),
  },
  {
    key: 'actorName',
    label: { pt: 'Nome do ator', en: 'Actor name' },
    description: {
      pt: 'Nome ou e-mail de quem executou a ação.',
      en: 'Name or e-mail of who performed the action.',
    },
    example: 'admin@empresa.com',
    personalData: true,
    pick: ({ raw }) => (raw?.actor?.name ? String(raw.actor.name) : undefined),
  },
  {
    key: 'targetGuid',
    label: { pt: 'GUID do alvo', en: 'Target GUID' },
    description: {
      pt: 'Identificador do objeto afetado pela ação.',
      en: 'Identifier of the object affected by the action.',
    },
    example: '7f0d9b12-88a3-4d2c-9e51-0c6b1a2d3e4f',
    // Dado pessoal pela MESMA razão do `actorGuid`: em evento de usuário
    // (`target.type: 'user'`) este é o identificador estável do titular.
    personalData: true,
    pick: ({ raw }) => (raw?.target?.guid ? String(raw.target.guid) : undefined),
  },
  {
    key: 'targetType',
    label: { pt: 'Tipo do alvo', en: 'Target type' },
    description: {
      pt: 'Classe do objeto afetado (app, service_instance, route e demais objetos do Cloud Foundry).',
      en: 'Class of the affected object (app, service_instance, route and other Cloud Foundry objects).',
    },
    example: 'app',
    pick: ({ raw }) => (raw?.target?.type ? String(raw.target.type) : undefined),
  },
  {
    key: 'targetName',
    label: { pt: 'Nome do alvo', en: 'Target name' },
    description: {
      pt: 'Nome do objeto afetado pela ação.',
      en: 'Name of the object affected by the action.',
    },
    example: 'meu-app-produtivo',
    // Dado pessoal CONDICIONAL, marcado por precaução: o alvo costuma ser um
    // app (`meu-app-produtivo`), mas em evento de usuário é o nome/login da
    // pessoa. A marca custa um pseudônimo num nome de app; não marcar custa o
    // nome de uma pessoa saindo cru para o provedor de LLM.
    personalData: true,
    pick: ({ raw }) => (raw?.target?.name ? String(raw.target.name) : undefined),
  },
  {
    key: 'spaceGuid',
    label: { pt: 'GUID do space', en: 'Space GUID' },
    description: {
      pt: 'Space do Cloud Foundry onde o evento ocorreu.',
      en: 'Cloud Foundry space where the event happened.',
    },
    example: '2b8f1c44-6a1e-4f3d-8c22-9d0e7a5b6c1d',
    pick: ({ raw }) => (raw?.space?.guid ? String(raw.space.guid) : undefined),
  },
  {
    key: 'orgGuid',
    label: { pt: 'GUID da org', en: 'Org GUID' },
    description: {
      pt: 'Org do Cloud Foundry — coincide com o escopo configurado na conexão.',
      en: 'Cloud Foundry org — matches the scope configured on the connection.',
    },
    example: 'abc7a55d-7708-48b5-b1d1-4d8d9435cbce',
    pick: ({ raw }) => (raw?.organization?.guid ? String(raw.organization.guid) : undefined),
  },
  {
    key: 'cfData',
    label: { pt: 'Detalhe do evento CF', en: 'CF event detail' },
    description: {
      pt: 'Bloco de detalhe do evento, como texto — filtre com "contém" ou expressão regular.',
      en: 'Event detail block, as text — filter it with "contains" or a regular expression.',
    },
    example: '{"request":{"state":"STARTED"}}',
    personalData: true,
    pick: ({ raw }) => (raw?.data && typeof raw.data === 'object' ? JSON.stringify(raw.data) : undefined),
  },
];

/**
 * Mapper CF_EVENTS: audit event v3 do Cloud Foundry → linha pronta para
 * `Events`. A identidade vem da ORIGEM (`guid`), como no AUDITLOG vem do
 * `message_uuid`: é ela que faz a re-leitura da janela de overlap cair na
 * UNIQUE em vez de duplicar.
 */
function mapCfEvent(raw) {
  const eventType = deriveCfEventType(raw?.type);

  // Mesmo laço dos outros mappers (ADR-0034 r.1): chave produzida fora da
  // lista do mapper é estruturalmente impossível.
  const normalized = {};
  const ctx = { raw, eventType };
  for (const f of CF_FIELDS) {
    const v = f.pick(ctx);
    if (v !== undefined) normalized[f.key] = v;
  }

  return {
    eventType,
    actorId: normalized.actorId ?? null,
    // Sem `created_at` o registro não tem onde existir no tempo: a mesma recusa
    // tipada das outras portas, nunca a época e nunca o relógio de agora.
    occurredAt: instanteOu422(raw?.created_at, 'CF_EVENTS'),
    nativeEventId: String(raw?.guid ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}

// ── Registry FECHADO ────────────────────────────────────────────────

const MAPPERS = { AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event, CF_EVENTS: mapCfEvent };

/**
 * Registry FECHADO das listas de campos POR PORTA — espelho do `MAPPERS`.
 *
 * A união do catálogo de atributos (`srv/lib/rule-attributes.js`) e a suíte
 * DERIVAM daqui: porta de ingestão nova = entrada aqui, e NENHUMA edição lá.
 * Antes deste registry as duas replicavam a lista literalmente, e toda porta
 * nova reescrevia as mesmas linhas — custo recorrente fechado pela F4d
 * (PLAN_GUIDE §3.5.1).
 *
 * A ORDEM das entradas É a ordem do catálogo servido: chave compartilhada
 * entra UMA vez, com os metadados da PRIMEIRA ocorrência (TC-VOC-7). Mudar a
 * ordem muda o catálogo — não reordene sem medir.
 *
 * Paridade com o `MAPPERS` é estrutural na suíte (TC-CFE-15): porta com mapper
 * e sem vocabulário — ou o contrário — é acusada nominalmente.
 */
const FIELD_LISTS = Object.freeze({
  AUDITLOG: NORMALIZED_FIELDS,
  S4_EVENTS: S4_FIELDS,
  CF_EVENTS: CF_FIELDS,
});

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
  NORMALIZED_FIELDS,
  S4_FIELDS,
  CF_FIELDS,
  FIELD_LISTS,
  SYNTHETIC_EVENT_TYPES,
  deriveS4EventType,
  S4_FALLBACK,
  deriveCfEventType,
  CF_FALLBACK,
  stableStringify,
};
