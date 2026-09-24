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
 * Do AUDITLOG, os payloads REAIS de `auditlog-payloads-referencia.json` entram
 * direto (é a janela medida em produção); os extras de `corpus/AUDITLOG.json`
 * cobrem o que aquela janela não tem — as quatro categorias do catálogo, o
 * curinga, os dois fallbacks e a recusa por instante. CF e S/4 não têm corpus
 * real equivalente: o corpus é o das suítes.
 *
 * `auditlog-payloads-referencia.json` passou a ser GERADO do manifesto
 * (`content/rules-manifest.v1.json`), e um arquivo gerado CRESCE: hoje ele traz
 * também os registros do Cloud Foundry e as amostras que o manifesto herdou. Por
 * isso duas coisas mudaram aqui, e nenhuma delas toca o golden:
 *
 *   1. o corpus do AUDITLOG filtra por conector — registro de CF avaliado pelo
 *      mapper de Audit Log só produziria `ingest_event_time_missing`;
 *   2. a comparação deixou de ser por POSIÇÃO e passou a ser por IDENTIDADE (a
 *      origem, em multiconjunto). Posição num arquivo que cresce não é
 *      identidade: um registro acrescentado no meio deslocaria todos os outros e
 *      a régua acusaria o mapper por uma mudança de fixture.
 *
 * O que a régua prova continua o mesmo, e continua sem auto-aprovação: CADA
 * entrada gravada no golden tem de achar, na mesma origem, uma saída idêntica
 * ainda não consumida. Registro que sumiu da fixture vira órfão e reprova; saída
 * que mudou vira divergência e reprova. O golden segue gravado uma vez e só
 * lido — o que ele não mede é devolvido em `naoMedidos`, para o piso de
 * cobertura ser conferido por quem chama e o crescimento nunca ser silencioso.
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
 * não tem `raw` (é evento sintético do produto, não de origem) e fica de fora, e
 * os registros de OUTRA origem também: a referência é compartilhada desde que
 * virou arquivo gerado, e cada caso diz de qual conector é.
 */
function carregarCorpus(id) {
  const extras = JSON.parse(fs.readFileSync(path.join(CORPUS, `${id}.json`), 'utf8')).registros;
  if (id !== 'AUDITLOG') return extras;
  const { casos } = JSON.parse(fs.readFileSync(REFERENCIA, 'utf8'));
  const reais = casos
    .filter((c) => c.raw && (c.connectorType ?? 'AUDITLOG') === 'AUDITLOG')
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
 * Compara a saída de `mapFn` com o golden gravado, por IDENTIDADE.
 *
 * Cada entrada do golden procura, entre os registros da MESMA origem, uma saída
 * idêntica ainda não consumida. O consumo é o que impede uma duplicata de casar
 * duas entradas e mascarar a perda de um registro. Sobra no golden = registro
 * que sumiu da fixture ou cuja saída mudou; sobra no corpus = registro que a
 * régua não mede, devolvido em `naoMedidos` para quem chama conferir o piso.
 *
 * @returns {{total: number, medidos: number, naoMedidos: number,
 *            divergencias: Array<{i, origem, esperado, obtido}>}}
 */
function compararComGolden(id, mapFn) {
  const golden = JSON.parse(fs.readFileSync(path.join(GOLDEN, `${id}.json`), 'utf8'));
  const corpus = carregarCorpus(id);

  // `saidaDe` devolve `{saida}` ou `{erro}`; os dois campos entram na mesma
  // ordem para a comparação ser textual e não depender de shape.
  const texto = (o) => JSON.stringify({ erro: o.erro, saida: o.saida });
  const porOrigem = new Map();
  for (const r of corpus) {
    if (!porOrigem.has(r.origem)) porOrigem.set(r.origem, []);
    porOrigem.get(r.origem).push(texto(saidaDe(mapFn, r.raw)));
  }

  const divergencias = [];
  let medidos = 0;
  for (const g of golden) {
    const esperado = texto(g);
    const fila = porOrigem.get(g.origem) ?? [];
    const pos = fila.indexOf(esperado);
    if (pos >= 0) { fila.splice(pos, 1); medidos += 1; continue; }
    // Sem saída idêntica na origem: o que o mapper produz hoje para ela é o que
    // a mensagem precisa mostrar — "(origem ausente no corpus)" quando sumiu.
    divergencias.push({ i: g.i, origem: g.origem, esperado, obtido: fila.length ? fila[0] : '(origem ausente no corpus)' });
  }
  const naoMedidos = [...porOrigem.values()].reduce((n, f) => n + f.length, 0);
  return { total: corpus.length, medidos, naoMedidos, divergencias };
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
    const fora = [];
    for (const id of IDS) {
      const r = compararComGolden(id, M[id]);
      total += r.total;
      if (r.naoMedidos) fora.push(`${id}=${r.naoMedidos}`);
      for (const d of r.divergencias) {
        falhas += 1;
        console.error(`DIVERGE ${id}[${d.i}] ${d.origem}\n  esperado ${String(d.esperado).slice(0, 220)}\n  obtido   ${String(d.obtido).slice(0, 220)}`);
      }
    }
    // Crescimento da fixture nunca é silencioso: o que a régua não mede é dito.
    if (fora.length) console.log(`fora da régua (fixture cresceu depois do golden): ${fora.join(' ')}`);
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
