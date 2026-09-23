'use strict';

/**
 * registry.js — a instância única da composição dos adaptadores de eventos.
 *
 * Lê o índice GERADO (`adapters/index.json`), carrega o descritor de cada
 * diretório que ele lista, compõe e expõe os registros que `readers.js`,
 * `normalize.js`, `check.js`, `push.js` e `index.js` projetam.
 *
 * Fora de `srv/connectors/`, só `srv/lib/system-types.js` importa este módulo
 * — o catálogo de tipos deriva a oferta do que a composição carregou, e a
 * fachada `index.js` não serve para isso porque requer `pack-sync`, que requer
 * `content-packs`, que requer o próprio `system-types`: o ciclo entregaria um
 * módulo pela metade. Todos os demais consumidores continuam falando com as
 * fachadas, e é isso que mantém a entrega sem quebra.
 *
 * POR QUE PELO ÍNDICE, E NÃO VARRENDO O DIRETÓRIO: a ordem da composição é a
 * ordem do catálogo de atributos que a API publica, e varredura dá a ordem do
 * filesystem. O índice materializa a ordem por `since` — a data em que cada
 * origem entrou no produto — e o `--check` do build recusa índice defasado
 * ANTES do deploy, que é o único momento em que isso ainda é barato.
 *
 * O contrato do descritor e o caminho de uma origem nova estão em
 * `docs/architecture/adaptadores-de-eventos.md`.
 */

const path = require('node:path');
const cds = require('@sap/cds');
const { compose } = require('./adapters/compose');

const LOG = cds.log('adapters');
const RAIZ = path.join(__dirname, 'adapters');

// Artefato gerado por `npm run gen:adapters`; `--check` roda no build e no
// lint, então ele não deveria faltar aqui. Se faltar, o `require` cru daria um
// `MODULE_NOT_FOUND` que não diz o que fazer — e quem lê essa linha está com o
// serviço fora do ar.
let indice;
try {
  indice = require('./adapters/index.json');
} catch (e) {
  const err = new Error(
    'srv/connectors/adapters/index.json ausente ou ilegível — sem ele nenhum adaptador é carregado. '
    + 'Rode npm run gen:adapters e refaça o build (o artefato é gerado, nunca editado à mão).'
  );
  err.code = 'ADAPTER_COMPOSITION_INVALID';
  err.cause = e;
  throw err;
}

// A forma do índice antes de confiar nela: um `adapters` ausente daria
// `TypeError: Cannot read properties of undefined` sem `code` e sem dizer o
// que fazer — e um arquivo meio editado à mão é justamente o caso que ele
// promete não deixar passar.
if (!indice || !Array.isArray(indice.adapters)) {
  const err = new Error(
    'srv/connectors/adapters/index.json sem a lista `adapters` — o arquivo é gerado e não deve ser editado à mão. '
    + 'Rode npm run gen:adapters e refaça o build.'
  );
  err.code = 'ADAPTER_COMPOSITION_INVALID';
  throw err;
}

const entradas = indice.adapters.map((e) => {
  const descriptor = require(path.join(RAIZ, e.dir, 'adapter.js'));
  if (!descriptor || descriptor.identity !== e.identity) {
    // Índice defasado que escapou do build: falha no boot, com o diretório
    // nomeado — nunca uma composição pela metade em silêncio.
    const err = new Error(
      `adapters/index.json aponta '${e.identity}' para ${e.dir}/, cujo descritor declara `
      + `'${descriptor && descriptor.identity}' — rode npm run gen:adapters`
    );
    err.code = 'ADAPTER_COMPOSITION_INVALID';
    throw err;
  }
  return { descriptor, dir: e.dir };
});

const REGISTRY = compose(entradas);

LOG.info(`[adapters] composição: ${REGISTRY.identities.join(', ')} (contrato ${indice.contract})`);

module.exports = REGISTRY;
