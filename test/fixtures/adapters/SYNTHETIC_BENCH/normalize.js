'use strict';

/**
 * Normalização da bancada — o vocabulário mínimo de uma origem nova.
 *
 * Duas chaves COMPARTILHADAS reusadas do kit (`eventType`, `category`,
 * `actorId`): quem escreve adaptador não redige metadado de chave que já
 * existe, e a composição recusaria a divergência. Duas chaves PRÓPRIAS, que
 * são o que o ensaio procura nos consumidores: `synthField` (atributo comum)
 * e `synthEmail` (dado pessoal declarado).
 */

const {
  instanteOu422, stableStringify, sha256, lacoDeCampos,
  CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID,
} = require('../kit');

const categories = {
  'synthetic.bench': {
    derive: 'origem da bancada — tipo fixo',
    types: ['synthetic.created'],
    fallback: 'synthetic.event',
  },
};

const fields = [
  { ...CAMPO_EVENT_TYPE, pick: ({ eventType }) => eventType },
  { ...CAMPO_CATEGORY, pick: () => 'synthetic.bench' },
  { ...CAMPO_ACTOR_ID, pick: ({ raw }) => raw.who },
  {
    key: 'synthField',
    label: { pt: 'Campo da bancada', en: 'Bench field' },
    description: { pt: 'Atributo que só a origem sintética produz.', en: 'Attribute only the synthetic source produces.' },
    example: 'valor-da-bancada',
    type: 'text',
    // Sempre: o `pick` tem valor de reserva, então não há registro em que a
    // chave falte. É o que torna a evidência do ensaio discriminante.
    presence: 'always',
    pick: ({ raw }) => String(raw.field ?? 'sem-valor'),
  },
  {
    key: 'synthEmail',
    label: { pt: 'E-mail da bancada', en: 'Bench e-mail' },
    description: { pt: 'Dado pessoal declarado pela origem sintética.', en: 'Personal data declared by the synthetic source.' },
    example: 'pessoa@exemplo.test',
    personalData: true,
    type: 'text',
    presence: 'conditional',
    pick: ({ raw }) => raw.email,
  },
];

function map(raw) {
  const eventType = raw && raw.id ? 'synthetic.created' : categories['synthetic.bench'].fallback;
  const normalized = lacoDeCampos(fields, { raw, eventType });
  return {
    eventType,
    actorId: normalized.actorId ?? null,
    occurredAt: instanteOu422(raw && raw.at, 'SYNTHETIC_BENCH'),
    nativeEventId: String((raw && raw.id) ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}

module.exports = { map, fields, categories };
