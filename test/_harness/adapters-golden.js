'use strict';

/**
 * adapters-golden.js — a régua da equivalência da entrega E4a.
 *
 * ── POR QUE ESTE MÓDULO EXISTE ──────────────────────────────────────────────
 * A entrega move leitores, mappers e vocabulários de três módulos centrais para
 * um diretório por origem. "Mover sem mudar" é fácil de afirmar e difícil de
 * provar: um `pick` trocado de lugar, uma chave que passa a sair `null` em vez
 * de ausente, um `payloadHash` que muda porque a ordem do objeto mudou — nada
 * disso quebra teste nenhum, e tudo isso muda o que fica gravado em `Events`.
 *
 * O golden é a saída do normalizador ANTES da realocação, gravada uma única
 * vez. Depois ele só é LIDO. Regravá-lo depois de mover o código seria comparar
 * a entrega consigo mesma — a forma mais silenciosa de auto-aprovação.
 *
 * ── O CORPUS ────────────────────────────────────────────────────────────────
 * Do AUDITLOG, os 55 payloads REAIS de `auditlog-payloads-referencia.json`
 * entram direto (é a janela medida em produção); os extras de
 * `corpus/AUDITLOG.json` cobrem o que aquela janela não tem — as quatro
 * categorias do catálogo, o curinga, os dois fallbacks e a recusa por instante.
 * CF e S/4 não têm corpus real equivalente: o corpus é o das suítes.
 *
 * Uso:
 *   node test/_harness/adapters-golden.js --gravar
 *   node test/_harness/adapters-golden.js --conferir [--via adaptadores]
 */

const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..', '..');
const CORPUS = path.join(RAIZ, 'test/fixtures/adapters/corpus');
const GOLDEN = path.join(RAIZ, 'test/fixtures/adapters/golden');
const REFERENCIA = path.join(RAIZ, 'test/fixtures/auditlog-payloads-referencia.json');

/** As identidades que esta entrega realoca, na ordem da composição. */
const IDS = Object.freeze(['AUDITLOG', 'S4_EVENTS', 'CF_EVENTS']);

/**
 * Cópia recursiva da árvore — explícita, e não `fs.cpSync`.
 *
 * `fs.cpSync` com a ORIGEM dentro da pasta sincronizada em nuvem deste
 * checkout **aborta o processo**: exit 127, stderr vazio, sem passar pelo
 * `catch` nem pelo `finally` (armadilha 7.7 de `docs/standards/pitfalls.md`,
 * medida em 2026-09-22). Quem escrevesse o teste não veria uma falha — veria a
 * suíte sumir no meio, sem o fecho.
 */
function copiarArvore(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const e of fs.readdirSync(de, { withFileTypes: true })) {
    const origem = path.join(de, e.name);
    const destino = path.join(para, e.name);
    if (e.isDirectory()) copiarArvore(origem, destino);
    else if (e.isFile()) fs.writeFileSync(destino, fs.readFileSync(origem));
  }
}

/**
 * Corpus de um adaptador: `[{ origem, raw }]`.
 *
 * O AUDITLOG começa pelos payloads reais da referência — o caso `audit-source-silent`
 * não tem `raw` (é evento sintético do produto, não de origem) e fica de fora.
 */
function carregarCorpus(id) {
  const extras = JSON.parse(fs.readFileSync(path.join(CORPUS, `${id}.json`), 'utf8')).registros;
  if (id !== 'AUDITLOG') return extras;
  const { casos } = JSON.parse(fs.readFileSync(REFERENCIA, 'utf8'));
  const reais = casos
    .filter((c) => c.raw)
    .map((c) => ({ origem: `auditlog-payloads-referencia.json#${c.ruleKey}`, raw: c.raw }));
  return [...reais, ...extras];
}

/**
 * Saída de UM registro: `{ saida }` ou `{ erro: '<code>' }`.
 *
 * Só a recusa TIPADA vira `erro` — defeito de programação (erro sem `code`)
 * relança, senão o golden gravaria "falhou" para um `TypeError` e a comparação
 * passaria verde com o normalizador quebrado.
 */
function saidaDe(mapFn, raw) {
  try {
    return { saida: mapFn(raw) };
  } catch (e) {
    if (!e || !e.code) throw e;
    return { erro: e.code };
  }
}

/** Golden de um adaptador, na ordem do corpus. */
function gerarGolden(id, mapFn) {
  return carregarCorpus(id).map((r, i) => ({ i, origem: r.origem, ...saidaDe(mapFn, r.raw) }));
}

/**
 * Compara a saída de `mapFn` com o golden gravado.
 * @returns {{total: number, divergencias: Array<{i, origem, esperado, obtido}>}}
 */
function compararComGolden(id, mapFn) {
  const golden = JSON.parse(fs.readFileSync(path.join(GOLDEN, `${id}.json`), 'utf8'));
  const corpus = carregarCorpus(id);
  const divergencias = [];
  for (let i = 0; i < Math.max(golden.length, corpus.length); i += 1) {
    const esperado = golden[i] ? JSON.stringify({ erro: golden[i].erro, saida: golden[i].saida }) : '(ausente no golden)';
    const obtido = corpus[i] ? JSON.stringify(saidaDe(mapFn, corpus[i].raw)) : '(ausente no corpus)';
    // `saidaDe` devolve `{saida}` ou `{erro}`; o golden guarda os dois campos na
    // mesma ordem para a comparação ser textual e não depender de shape.
    const normalizado = obtido === '(ausente no corpus)' ? obtido : JSON.stringify({ erro: JSON.parse(obtido).erro, saida: JSON.parse(obtido).saida });
    if (esperado !== normalizado) {
      divergencias.push({ i, origem: (corpus[i] || golden[i] || {}).origem, esperado, obtido: normalizado });
    }
  }
  return { total: corpus.length, divergencias };
}

/**
 * As chaves que o golden do catálogo guarda — as de antes dos metadados.
 *
 * O golden foi gravado na E4a e NUNCA é regravado; a E4b acrescentou `type` e
 * `producers` NO FIM de cada entrada. Comparar o catálogo inteiro acusaria a
 * entrega por ter entregado, então a comparação projeta o vivo ao que o golden
 * tem. O que isto deixa de cobrir — que as chaves novas estão certas — é de
 * `TC-ADP-11`, que as confere contra o mesmo golden.
 */
const CHAVES_GRAVADAS = Object.freeze(['key', 'label', 'description', 'example', 'values', 'personalData']);

/** Projeta uma lista de atributos às chaves que o golden guarda, nessa ordem. */
const projetar = (lista) => lista.map((a) => Object.fromEntries(CHAVES_GRAVADAS.map((k) => [k, a[k]])));

/** O catálogo servido, na forma em que a API o publica. */
function catalogoVivo() {
  const ra = require(path.join(RAIZ, 'srv/lib/rule-attributes.js'));
  const st = require(path.join(RAIZ, 'srv/lib/system-types.js'));
  return {
    listAttributes: { en: projetar(ra.listAttributes('en')), pt: projetar(ra.listAttributes('pt')) },
    listTypes: { en: st.listTypes('en'), pt: st.listTypes('pt') },
    eventTypeValues: ra.eventTypeValues(),
    categoryValues: ra.categoryValues(),
  };
}

/** `mapFn` de cada adaptador: pela fachada (default) ou pelo módulo do adaptador. */
function mappers(via) {
  if (via === 'adaptadores') {
    const out = {};
    for (const id of IDS) out[id] = require(path.join(RAIZ, 'srv/connectors/adapters', id, 'normalize.js')).map;
    return out;
  }
  return require(path.join(RAIZ, 'srv/connectors/normalize.js')).MAPPERS;
}

// Só o que tem consumidor FORA daqui: as suítes comparam com o golden, varrem
// as três identidades, copiam a árvore e projetam o catálogo às chaves que o
// golden guarda (TC-ADP-3). O resto (`carregarCorpus`, `saidaDe`,
// `gerarGolden`, `catalogoVivo`, `mappers`) é usado pelo modo de linha de
// comando logo abaixo e continua interno — superfície declarada sem leitor é
// afirmação falsa (invariante 11).
module.exports = { IDS, copiarArvore, compararComGolden, projetar };

if (require.main === module) {
  const args = process.argv.slice(2);
  const via = args.includes('--via') ? args[args.indexOf('--via') + 1] : 'fachada';
  const M = mappers(via);
  const escrever = (nome, obj) => fs.writeFileSync(path.join(GOLDEN, nome), JSON.stringify(obj, null, 2) + '\n', 'utf8');

  if (args.includes('--gravar')) {
    fs.mkdirSync(GOLDEN, { recursive: true });
    const contagens = [];
    for (const id of IDS) {
      const g = gerarGolden(id, M[id]);
      escrever(`${id}.json`, g);
      contagens.push(`${id}=${g.length}`);
    }
    escrever('catalogo.json', catalogoVivo());
    console.log(`golden gravado — ${contagens.join(' ')}`);
    process.exit(0);
  }

  if (args.includes('--conferir')) {
    let total = 0;
    let falhas = 0;
    for (const id of IDS) {
      const r = compararComGolden(id, M[id]);
      total += r.total;
      for (const d of r.divergencias) {
        falhas += 1;
        console.error(`DIVERGE ${id}[${d.i}] ${d.origem}\n  esperado ${String(d.esperado).slice(0, 220)}\n  obtido   ${String(d.obtido).slice(0, 220)}`);
      }
    }
    const cat = JSON.parse(fs.readFileSync(path.join(GOLDEN, 'catalogo.json'), 'utf8'));
    if (JSON.stringify(catalogoVivo()) !== JSON.stringify(cat)) {
      falhas += 1;
      console.error('DIVERGE catálogo servido (listAttributes/listTypes/eventTypeValues/categoryValues)');
    }
    console.log(falhas === 0
      ? `OK — ${IDS.length} adaptador(es), ${total} registro(s), 0 divergência(s)`
      : `${falhas} divergência(s) em ${total} registro(s)`);
    process.exit(falhas === 0 ? 0 : 1);
  }

  console.log('uso: node test/_harness/adapters-golden.js --gravar | --conferir [--via adaptadores]');
  process.exit(1);
}
