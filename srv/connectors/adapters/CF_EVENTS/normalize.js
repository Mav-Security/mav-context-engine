'use strict';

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


const {
  instanteOu422, stableStringify, sha256, lacoDeCampos,
  CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID, CAMPO_IS_SYSTEM_USER, contaTecnica,
} = require('../kit');

/** Fallback determinístico da porta CF — nunca um tipo inventado. */
const CF_FALLBACK = 'cf.event';

/** `type` do CF → canônico `cf.<tipo sem prefixo audit.>`, ou o fallback. */
function deriveCfEventType(cfType) {
  const s = String(cfType ?? '').trim();
  if (!s) return CF_FALLBACK;
  return `cf.${s.replace(/^audit\./, '')}`;
}

/** As categorias que ESTA origem possui — a fatia dela do vocabulário canônico. */
const categories = {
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
 *
 * O quanto a chave aparece é do `pick`, não do corpus: `spaceGuid` sai em
 * todos os registros medidos e ainda assim é condicional, porque o Cloud
 * Foundry emite evento de organização sem espaço nenhum. Nenhuma chave desta
 * porta depende de categoria — a origem tem uma só.
 *
 * A última entrada da lista é a mais nova, e continua assim: a ordem daqui é a
 * ordem das chaves no JSON persistido, e acrescentar no meio mudaria o shape de
 * todo evento novo desta porta.
 */

/**
 * Quem agiu é rotina técnica? Três passos, nesta ordem, os mesmos do produto de
 * referência:
 *
 *   1. a classificação do produto sobre o nome do ator (credencial de serviço,
 *      nome de cliente, identificador puro, ator vazio);
 *   2. ator que a plataforma NÃO declara como pessoa (`process`, `system`,
 *      `app`) — a classificação do passo 1 não reconhece nomes de processo
 *      como `web` ou `worker`, e é este passo que os cobre;
 *   3. a conta de plataforma que o Cloud Foundry emite COMO pessoa, com o
 *      prefixo de operações provisionadas no domínio de autorização.
 *
 * Os passos 2 e 3 são desta origem: nenhuma outra porta tem `actor.type` nem
 * essa convenção de nome. Por isso vivem aqui e não no kit.
 */
function contaTecnicaCf(raw) {
  const nome = raw?.actor?.name ?? '';
  if (contaTecnica(nome)) return true;
  const tipo = raw?.actor?.type ? String(raw.actor.type) : '';
  if (tipo && tipo !== 'user') return true;
  return /^provisioned_user_operations-.*@uaa\./i.test(nome);
}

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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'text',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'text',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'json',
    presence: 'conditional',
    pick: ({ raw }) => (raw?.data && typeof raw.data === 'object' ? JSON.stringify(raw.data) : undefined),
  },
  // A chave DERIVADA desta porta, no fim da lista (append-only). É `always`
  // porque o `pick` não tem ramo ausente: a coerção de um booleano é sempre
  // texto, e a pergunta tem resposta para todo registro — inclusive o que não
  // traz ator, que é rotina de plataforma.
  { ...CAMPO_IS_SYSTEM_USER, presence: 'always', pick: ({ raw }) => String(contaTecnicaCf(raw)) },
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
  const normalized = lacoDeCampos(CF_FIELDS, { raw, eventType });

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

module.exports = { map: mapCfEvent, fields: CF_FIELDS, categories, deriveCfEventType, CF_FALLBACK };
