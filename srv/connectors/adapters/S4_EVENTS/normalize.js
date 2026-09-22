'use strict';

// ── Porta PUSH: CloudEvent do S/4 (F4b) ─────────────────────────────
//
// O `ce.type` do S/4 business event tem forma canônica
// `sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1` — a operação é o
// penúltimo segmento. A derivação é DETERMINÍSTICA e o que não casa cai num
// fallback distinguível: ingestão "meio certa" com tipo inventado é o defeito
// que o vocabulário fechado existe para impedir (mesma regra do pull).


const { instanteOu422, stableStringify, sha256, lacoDeCampos, CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID } = require('../kit');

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

/** As categorias que ESTA origem possui — a fatia dela do vocabulário canônico. */
const categories = {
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
 *
 * O quanto a chave aparece é do `pick`, não do corpus nem da porta: aqui só
 * `eventType` e `category` saem em todo registro. `ceType` é condicional mesmo
 * com o webhook recusando CloudEvent sem tipo — o mapper aceita o registro sem
 * ele, e é o mapper que esta lista descreve.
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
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
    type: 'identifier',
    presence: 'conditional',
    pick: ({ data }) => (typeof data.key === 'string' ? data.key : undefined),
  },
];

function mapS4Event(ce) {
  const eventType = deriveS4EventType(ce?.type);
  const data = (ce && typeof ce.data === 'object' && ce.data) || {};

  // Mesmo laço do mapAuditlog (ADR-0034 r.1): chave produzida fora da lista do
  // mapper é estruturalmente impossível — inclusive nesta porta.
  const normalized = lacoDeCampos(S4_FIELDS, { ce, data, eventType });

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

module.exports = { map: mapS4Event, fields: S4_FIELDS, categories, deriveS4EventType, S4_FALLBACK };
