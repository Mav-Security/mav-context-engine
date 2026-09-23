'use strict';

/**
 * adapters-ensaio-filho.js — colhe, DE DENTRO de uma cópia do produto, as
 * evidências de que uma origem nova é reconhecida sem editar consumidor nenhum.
 *
 * ── POR QUE UM PROCESSO FILHO ───────────────────────────────────────────────
 * Os consumidores são módulos com estado de carga: o registry compõe uma vez,
 * `rule-attributes` memoiza a união, `redactor` memoiza as chaves pessoais.
 * Requerer a cópia no MESMO processo que já carregou o produto misturaria os
 * dois grafos e a evidência não valeria nada. O filho nasce limpo, carrega só
 * a cópia, imprime JSON e morre.
 *
 * `NODE_PATH` aponta para o `node_modules` do repositório: a cópia vive fora
 * da árvore e não tem como resolver `@sap/cds` sozinha.
 *
 * O que ele NÃO faz: julgar. Ele mede e devolve; quem afirma é a suíte.
 */

const path = require('node:path');

/**
 * As nove evidências, na ordem em que a entrega as promete.
 * @param {string} raizDaCopia diretório que contém a cópia de `srv/`
 */
function colher(raizDaCopia) {
  const srv = path.join(raizDaCopia, 'srv');
  const req = (rel) => require(path.join(srv, rel));
  const ID = 'SYNTHETIC_BENCH';
  const cru = { at: '2099-01-01T00:00:00Z', id: 'bench-1', who: 'quem@bancada', field: 'valor-da-bancada', email: 'pessoa@exemplo.test' };

  // (1) a composição enxerga a origem nova, e ela entra por último
  const registry = req('connectors/registry.js');
  const connectors = req('connectors/index.js');
  const e1 = {
    identities: [...registry.identities],
    implementados: [...connectors.IMPLEMENTED_CONNECTOR_TYPES],
  };

  // (2) o normalizador do produto despacha para o mapper novo
  const normalize = req('connectors/normalize.js');
  const linha = normalize.normalize(ID, cru);
  const chaves = Object.keys(JSON.parse(linha.normalized)).sort();
  const declaradas = registry.FIELD_LISTS[ID].map((f) => f.key).sort();
  const e2 = {
    eventType: linha.eventType,
    chaves,
    soDeclaradas: chaves.every((k) => declaradas.includes(k)),
    hashEstavel: linha.payloadHash === normalize.normalize(ID, cru).payloadHash,
  };

  // (3) o catálogo de atributos publica as chaves novas
  const ruleAttributes = req('lib/rule-attributes.js');
  const catalogo = ruleAttributes.listAttributes('en');
  const porChave = Object.fromEntries(catalogo.map((a) => [a.key, a]));
  const e3 = {
    temSynthField: !!porChave.synthField,
    synthEmailPessoal: !!(porChave.synthEmail && porChave.synthEmail.personalData),
    eventTypeUmaVez: catalogo.filter((a) => a.key === 'eventType').length,
    total: catalogo.length,
    // Os metadados que a E4b publica: a natureza do valor e quem o produz. A
    // chave nova tem de chegar com os dois, e a compartilhada tem de ganhar um
    // produtor a mais sem duplicar a entrada.
    synthFieldType: porChave.synthField && porChave.synthField.type,
    synthFieldProducers: porChave.synthField && porChave.synthField.producers,
    eventTypeProdutores: porChave.eventType.producers.length,
  };

  // (4) a redação de dado pessoal conhece a chave nova
  const redactor = req('lib/ai/redactor.js');
  const pessoais = redactor.chavesPessoais();
  const redigido = redactor.redact({ event: { attributes: { synthEmail: 'pessoa@exemplo.test' } } }, { tenant: 't-ensaio' });
  const e4 = {
    declarada: pessoais.has('synthEmail'),
    mascarou: JSON.stringify(redigido).indexOf('pessoa@exemplo.test') === -1,
  };

  // (5) o planejador de análise aceita filtrar pela chave nova
  //     (`atributosDoCatalogo` devolve um Set, não um array)
  const planner = req('lib/ai/analysis-planner.js');
  const e5 = { noCatalogo: planner.atributosDoCatalogo().has('synthField') };

  // (6) o validador de conteúdo aceita um pack que casa a chave nova
  const packs = req('lib/content-packs.js');
  const pack = require(path.join(raizDaCopia, 'pack-sintetico.json'));
  let e6;
  try { packs.assertValid(pack); e6 = { aceito: true, erro: null }; }
  catch (err) { e6 = { aceito: false, erro: err.code || err.message }; }

  // (7) o catálogo de TIPOS DE SISTEMA é a sede da OFERTA: a suíte acrescentou
  //     `{ "connectorType": "<id>" }` ao catálogo DA CÓPIA — dado, não código —
  //     e a origem nova passa a ser ofertada com a disponibilidade e o texto
  //     vindos do descritor dela, sem que nada em `srv/` mude.
  const systemTypes = req('lib/system-types.js');
  const e7 = {
    conhecido: systemTypes.knownConnectorTypes().includes(ID),
    disponivel: systemTypes.isAvailable(ID),
    semViolacao: systemTypes.assertCatalogConsistent(connectors.IMPLEMENTED_CONNECTOR_TYPES).length === 0,
    entrada: (systemTypes.listTypes('en').find((t) => t.type === 'OTHER') || { sources: [] }).sources[0] || null,
  };

  // (8) a verificação de destination atravessa as três camadas com a prova nova
  const check = req('connectors/check.js');
  const probe = req('connectors/adapters/SYNTHETIC_BENCH/probe.js');
  const e8 = { antes: probe.chamadas };

  // (9) o executor de varredura despacha pelo leitor novo; a porta push não o tem
  const scan = req('connectors/scan.js');
  const push = req('connectors/push.js');
  const e9 = {
    temLeitor: typeof scan.defaultDeps.readers[ID] === 'object' && typeof scan.defaultDeps.readers[ID].readWindow === 'function',
    naPortaPush: push.PUSH_TYPES[ID] !== undefined,
  };

  return check.checkSourceDestination('destino-da-bancada', {
    subdomain: 'sub-ensaio',
    deps: { resolve: async () => ({ connectorType: ID, destination: {} }) },
  }).then((r) => ({
    e1, e2, e3, e4, e5, e6, e7,
    e8: { ...e8, ok: r.ok, stage: r.stage, connectorType: r.connectorType, code: r.code, depois: probe.chamadas },
    e9,
  }));
}

/**
 * Cercas da saída.
 *
 * O stdout do filho NÃO é só dele: `@sap/cds` escreve ali (a composição loga
 * no boot, e com `DEBUG` no ambiente escreve bem mais). Sem cerca, o pai lia o
 * primeiro `{` que aparecesse e quebrava o `JSON.parse` — um caso vermelho por
 * variável de ambiente, não por defeito do produto.
 */
const ABRE = '<<<ENSAIO-JSON';
const FECHA = 'ENSAIO-JSON>>>';

module.exports = { colher, ABRE, FECHA };

if (require.main === module) {
  colher(process.argv[2])
    .then((r) => { process.stdout.write(`\n${ABRE}${JSON.stringify(r)}${FECHA}\n`); })
    .catch((e) => { process.stderr.write(`FALHA NO FILHO: ${e.stack || e.message}`); process.exit(1); });
}
