'use strict';

/**
 * normalize.js — o despacho `connectorType → mapper` e as projeções do
 * VOCABULÁRIO CANÔNICO do produto.
 *
 * O vocabulário é o CONTRATO entre fontes e regras (PLAN_CTX_INGESTAO P5):
 * mappers traduzem o formato cru da fonte para ele; content packs casam o
 * vocabulário, nunca o formato cru. Regra não se reescreve por causa de fonte.
 *
 * A SEDE de cada mapper, de cada lista de campos e de cada fatia da tabela de
 * categorias é o diretório da origem, em `srv/connectors/adapters/<IDENTIDADE>/`;
 * este módulo projeta o que a composição (`./registry`) derivou. Origem nova
 * não o edita — nem ele, nem o catálogo de atributos, nem os executores.
 *
 * O que continua morando aqui é o único vocabulário que NÃO é de origem: o dos
 * eventos que o próprio produto sintetiza.
 */

const { ingestUnknownConnector, asError } = require('../lib/errors');
const { MAPPERS, FIELD_LISTS, CANONICAL_TABLE, producersOf } = require('./registry');
// Consumidores fora dos adaptadores: `watchdog.js` (hash do evento sintético)
// e a suíte de normalização.
const { stableStringify } = require('./adapters/kit');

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
  FIELD_LISTS,
  SYNTHETIC_EVENT_TYPES,
  stableStringify,
  // Consumidor: `srv/lib/rule-attributes.js`, que publica por entrada do
  // catálogo quem emite a chave e com que alcance.
  producersOf,
};
