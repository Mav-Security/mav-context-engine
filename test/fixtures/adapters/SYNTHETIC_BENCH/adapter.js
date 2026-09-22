'use strict';

/**
 * SYNTHETIC_BENCH — a origem que só existe na bancada.
 *
 * É o ensaio de conformidade da ADR-0039 r.5 em forma de código: uma origem
 * nova tem de entrar com os SEUS artefatos e mais nada. Este diretório é
 * copiado para dentro de uma cópia de `srv/`, o índice é regerado lá, e os
 * consumidores REAIS do produto são executados contra ela — sem que um byte
 * de `srv/` mude.
 *
 * `since` no futuro de propósito: a ordem da composição é por data de
 * entrada, então a origem da bancada entra SEMPRE por último e não desloca o
 * catálogo servido das três reais.
 */
module.exports = Object.freeze({
  identity: 'SYNTHETIC_BENCH',
  contract: 1,
  since: '2099-01-01',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
  // A oferta continua sendo dado do catálogo de tipos; o que vive aqui é o
  // texto que o assistente mostraria DESTA origem, como em qualquer outra.
  onboarding: {
    name: { pt: 'Bancada sintética', en: 'Synthetic bench' },
    captures: { pt: 'Eventos da bancada de conformidade.', en: 'Conformance bench events.' },
    guide: 'https://example.test/bancada',
    destinationRecipe: {
      Type: 'HTTP',
      Authentication: 'NoAuthentication',
      URL: { pt: 'URL da bancada', en: 'Bench URL' },
      'MAV.connectorType': 'SYNTHETIC_BENCH',
      _hint: { pt: 'Não existe — é a bancada.', en: 'It does not exist — it is the bench.' },
    },
  },
});
