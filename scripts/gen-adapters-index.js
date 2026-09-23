#!/usr/bin/env node
'use strict';

/**
 * gen-adapters-index.js — o índice dos adaptadores de eventos é GERADO, e o
 * build recusa índice defasado ou pacote incompleto.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * O runtime carrega os adaptadores pelo índice. Sem conferência, três coisas
 * passam em silêncio e só aparecem em produção:
 *
 *   1. diretório de adaptador acrescentado e índice não regravado — a origem
 *      nova simplesmente não existe para o produto, e o cliente vê
 *      `connector_not_available` numa fonte que ele acabou de cadastrar;
 *   2. artefato alterado sem regravar — o hash do índice deixa de descrever o
 *      que está no disco, e a próxima pessoa não tem como saber qual dos dois
 *      está velho;
 *   3. **artefato que não foi empacotado** — este é o caro: `cds build` copia
 *      `srv/` para `gen/srv/`, o deploy sobe o pacote, e um diretório que
 *      ficou de fora só se manifesta no boot do tenant. É a razão de o
 *      `--packaged` existir e de ele rodar DEPOIS do `cds build`.
 *
 * ── AS DUAS CONFERÊNCIAS, E POR QUE SÃO DIFERENTES ──────────────────────────
 * `--check` roda sobre a FONTE: regenera o índice a partir dos descritores
 * (portanto carrega e compõe — descritor inválido reprova aqui) e compara.
 * `--packaged` roda sobre o PACOTE e **não carrega módulo nenhum**: compara o
 * índice empacotado com o da fonte e confere, arquivo a arquivo, o hash do que
 * foi copiado. Um pacote internamente coerente mas diferente da fonte é
 * exatamente o defeito que só a comparação dos DOIS índices pega.
 *
 * Determinismo: chaves em ordem fixa, adaptadores por `(since, identity)`,
 * arquivos em ordem alfabética, sem timestamp. Duas execuções seguidas
 * produzem bytes iguais — é o que permite ao `--check` comparar texto.
 *
 * Uso:
 *   node scripts/gen-adapters-index.js [raiz]              # grava
 *   node scripts/gen-adapters-index.js [raiz] --check      # fonte ≡ índice
 *   node scripts/gen-adapters-index.js [raiz] --packaged   # gen/srv ≡ índice
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { compose, CONTRACT_VERSION } = require('../srv/connectors/adapters/compose');

const RAIZ_PADRAO = path.resolve(__dirname, '..');
const REL_ADAPTERS = path.join('srv', 'connectors', 'adapters');
const REL_PACOTE = path.join('gen', 'srv', 'srv', 'connectors', 'adapters');
const NOME_INDICE = 'index.json';
const EXTENSOES = ['.js', '.json'];

/** Piso anti-vacuidade: zero adaptadores descobertos é varredura quebrada. */
const PISO_ADAPTADORES = 1;

/**
 * Hash do CONTEÚDO do artefato, indiferente ao fim de linha.
 *
 * O repositório está com `core.autocrlf = true` e sem `.gitattributes`: um
 * checkout no Windows converte LF em CRLF, e um hash sobre os bytes crus
 * mudaria em TODO arquivo de adaptador. O `--check` reprovaria um clone limpo
 * — e `npm run build` com ele —, acusando "hash divergente" de código que
 * ninguém tocou. O que o índice descreve é o artefato, não o terminador de
 * linha com que ele chegou ao disco.
 */
const sha256Conteudo = (abs) => crypto.createHash('sha256')
  .update(fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n'))
  .digest('hex');

/** Diretórios que contêm um `adapter.js`, em ordem alfabética. */
function descobrir(dirAdapters) {
  let entradas;
  try { entradas = fs.readdirSync(dirAdapters, { withFileTypes: true }); } catch (_e) { return []; }
  return entradas
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dirAdapters, e.name, 'adapter.js')))
    .map((e) => e.name)
    .sort();
}

/**
 * Artefatos de um diretório, RECURSIVO, em caminho relativo com `/`.
 *
 * Recursivo e sem filtro de extensão porque o índice existe para provar que o
 * PACOTE tem o que a fonte tem: um `helpers/paging.js` que o descritor
 * carrega, ou um `.json` de dados ao lado dele, some no `cds build` com a
 * mesma facilidade que o `adapter.js` — e um índice que só olha o primeiro
 * nível daria "pacote OK" para um pacote que não boota.
 */
function arquivosDe(dirAbs, prefixo = '') {
  return fs.readdirSync(dirAbs, { withFileTypes: true })
    .flatMap((e) => {
      const rel = prefixo ? `${prefixo}/${e.name}` : e.name;
      if (e.isDirectory()) return arquivosDe(path.join(dirAbs, e.name), rel);
      return e.isFile() ? [rel] : [];
    })
    .sort();
}

/** Tira do cache do `require` tudo que vive sob um diretório — o disco é a verdade. */
function limparCache(dirAbs) {
  for (const id of Object.keys(require.cache)) {
    if (id.startsWith(dirAbs)) delete require.cache[id];
  }
}

/**
 * O índice, a partir dos descritores em disco. Compõe antes de gravar:
 * descritor inválido não vira índice.
 *
 * @throws AdapterCompositionError quando a composição recusa
 */
function gerarIndice(dirAdapters) {
  const dirs = descobrir(dirAdapters);
  const entradas = dirs.map((dir) => {
    const abs = path.join(dirAdapters, dir);
    limparCache(abs);
    return { dir, abs, descriptor: require(path.join(abs, 'adapter.js')) };
  });

  // A composição é a validação: identidade, regime, campos, categorias e as
  // regras entre descritores. O compositor é SEMPRE o do produto, mesmo quando
  // o diretório medido é uma cópia temporária — o contrato de adaptador não é
  // do diretório varrido, e uma cópia fora da árvore não resolveria os
  // `require` relativos dele.
  compose(entradas.map(({ descriptor, dir }) => ({ descriptor, dir })));

  const adapters = entradas
    .map(({ dir, abs, descriptor }) => ({
      dir,
      identity: descriptor.identity,
      regime: descriptor.regime,
      since: descriptor.since,
      files: Object.fromEntries(arquivosDe(abs).map((nome) => [nome, sha256Conteudo(path.join(abs, nome))])),
    }))
    .sort((a, b) => (a.since === b.since ? a.identity.localeCompare(b.identity, 'en') : a.since.localeCompare(b.since, 'en')));

  // O que a composição CARREGA além dos adaptadores: o compositor e o kit.
  // Sem eles no índice, o pacote podia perder `kit.js` — que os três mappers
  // e as duas provas importam — e o `--packaged` ainda diria "OK".
  const comuns = Object.fromEntries(
    fs.readdirSync(dirAdapters, { withFileTypes: true })
      .filter((e) => e.isFile() && EXTENSOES.includes(path.extname(e.name)) && e.name !== NOME_INDICE)
      .map((e) => e.name)
      .sort()
      .map((nome) => [nome, sha256Conteudo(path.join(dirAdapters, nome))])
  );

  return { contract: CONTRACT_VERSION, comuns, adapters };
}

/** Forma canônica em disco — é ela que o `--check` compara. */
const serializar = (indice) => `${JSON.stringify(indice, null, 2)}\n`;

/** Lê o índice gravado; devolve `null` quando não existe ou não é JSON. */
function lerIndice(arquivo) {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (_e) { return null; }
}

/**
 * Fonte ≡ índice. Devolve a lista de problemas; vazia = em dia.
 * @returns {string[]}
 */
function compararIndice(dirAdapters, arquivoIndice) {
  const gravado = lerIndice(arquivoIndice);
  if (!gravado) return [`${NOME_INDICE}: ausente ou ilegível — rode npm run gen:adapters`];

  let atual;
  try {
    atual = gerarIndice(dirAdapters);
  } catch (e) {
    return (e.violations || [e.message]).map((v) => `descritor inválido: ${v}`);
  }

  const problemas = [];
  if (gravado.contract !== atual.contract) {
    problemas.push(`contract ${gravado.contract} no índice, ${atual.contract} no produto`);
  }
  // Os artefatos comuns (compositor, kit) — quem some aqui derruba os três
  // adaptadores de uma vez.
  for (const [nome, hash] of Object.entries(atual.comuns)) {
    if (!(nome in (gravado.comuns || {}))) problemas.push(`${nome}: arquivo comum novo, sem entrada no índice`);
    else if (gravado.comuns[nome] !== hash) problemas.push(`${nome}: hash divergente`);
  }
  for (const nome of Object.keys(gravado.comuns || {})) {
    if (!(nome in atual.comuns)) problemas.push(`${nome}: no índice, ausente do disco`);
  }
  // Diretório sem descritor: `descobrir` o ignora, e sem isto ele sumiria da
  // conferência inteira — o typo em `adapter.js` viraria uma origem invisível.
  for (const e of fs.readdirSync(dirAdapters, { withFileTypes: true })) {
    if (e.isDirectory() && !fs.existsSync(path.join(dirAdapters, e.name, 'adapter.js'))) {
      problemas.push(`${e.name}/: diretório sem adapter.js — não é adaptador nenhum, e o produto não o carrega`);
    }
  }
  const noIndice = new Map((gravado.adapters || []).map((a) => [a.dir, a]));
  const noDisco = new Map(atual.adapters.map((a) => [a.dir, a]));

  for (const [dir, a] of noDisco) {
    const g = noIndice.get(dir);
    if (!g) { problemas.push(`${dir}/: sem entrada no índice`); continue; }
    for (const campo of ['identity', 'regime', 'since']) {
      if (g[campo] !== a[campo]) problemas.push(`${dir}/: ${campo} '${g[campo]}' no índice, '${a[campo]}' no descritor`);
    }
    for (const [nome, hash] of Object.entries(a.files)) {
      if (!(nome in (g.files || {}))) problemas.push(`${dir}/${nome}: arquivo novo, sem entrada no índice`);
      else if (g.files[nome] !== hash) problemas.push(`${dir}/${nome}: hash divergente`);
    }
    for (const nome of Object.keys(g.files || {})) {
      if (!(nome in a.files)) problemas.push(`${dir}/${nome}: no índice, ausente do disco`);
    }
  }
  for (const dir of noIndice.keys()) {
    if (!noDisco.has(dir)) problemas.push(`${dir}/: no índice, mas o diretório não existe`);
  }

  const ordemIndice = (gravado.adapters || []).map((a) => a.dir).join(',');
  const ordemDisco = atual.adapters.map((a) => a.dir).join(',');
  if (!problemas.length && ordemIndice !== ordemDisco) {
    problemas.push(`ordem divergente: índice [${ordemIndice}], composição [${ordemDisco}]`);
  }
  return problemas;
}

/**
 * Pacote ≡ índice — SEM carregar módulo nenhum.
 *
 * Duas conferências: o índice empacotado é byte a byte o da fonte (um pacote
 * coerente com ele mesmo e diferente da fonte é artefato velho no deploy), e
 * todo arquivo que ele lista existe no pacote com o hash declarado.
 *
 * @returns {string[]}
 */
function compararPacote(dirPacote, arquivoIndiceFonte) {
  const problemas = [];
  const arquivoIndicePacote = path.join(dirPacote, NOME_INDICE);
  if (!fs.existsSync(dirPacote)) return [`${dirPacote}: o build não copiou o diretório dos adaptadores`];

  const fonte = lerIndice(arquivoIndiceFonte);
  const pacote = lerIndice(arquivoIndicePacote);
  if (!fonte) return [`${arquivoIndiceFonte}: ausente ou ilegível`];
  if (!pacote) return [`${NOME_INDICE}: ausente ou ilegível no pacote`];
  if (serializar(pacote) !== serializar(fonte)) {
    problemas.push('o índice empacotado difere do índice da fonte — o pacote é de outra versão');
  }

  for (const [nome, hash] of Object.entries(fonte.comuns || {})) {
    const abs = path.join(dirPacote, nome);
    if (!fs.existsSync(abs)) { problemas.push(`${nome}: não foi empacotado`); continue; }
    if (sha256Conteudo(abs) !== hash) problemas.push(`${nome}: hash divergente no pacote`);
  }

  // Itera o índice da FONTE: o que o pacote precisa ter é o que a fonte
  // declara. Depois da igualdade acima as duas listas são a mesma — e é por
  // isso que a igualdade não é redundante: sem ela, um pacote coerente consigo
  // mesmo e de outra versão passaria, com o produto compondo menos adaptadores
  // do que o repositório diz ter.
  for (const a of fonte.adapters || []) {
    const dirAbs = path.join(dirPacote, a.dir);
    if (!fs.existsSync(dirAbs)) { problemas.push(`${a.dir}/: no índice do pacote, ausente do pacote`); continue; }
    for (const [nome, hash] of Object.entries(a.files || {})) {
      const abs = path.join(dirAbs, nome);
      if (!fs.existsSync(abs)) { problemas.push(`${a.dir}/${nome}: não foi empacotado`); continue; }
      if (sha256Conteudo(abs) !== hash) problemas.push(`${a.dir}/${nome}: hash divergente no pacote`);
    }
  }
  return problemas;
}

// ── Self-test: a guarda prova que morde antes de julgar ──────────────────────

/** Um adaptador mínimo que a composição aceita, escrito em disco. */
function plantarAdaptador(dirAdapters, identity, since, regime) {
  const dir = path.join(dirAdapters, identity);
  fs.mkdirSync(dir, { recursive: true });
  const campo = `{ key: 'k${identity.toLowerCase()}', label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, example: 'x', type: 'text', presence: 'always', pick: () => 'v' }`;
  const corpo = regime === 'pull'
    ? "reader: { readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }) },\n  probe: async () => {},\n  push: null,"
    : "reader: null,\n  probe: null,\n  push: { sourcePattern: /^x$/, maxBatch: 1 },";
  const receita = regime === 'pull'
    ? `{ Type: 'HTTP', URL: { pt: 'u', en: 'u' }, 'MAV.connectorType': '${identity}', _hint: { pt: 'h', en: 'h' } }`
    : 'null';
  fs.writeFileSync(path.join(dir, 'adapter.js'), `'use strict';
module.exports = Object.freeze({
  identity: '${identity}',
  contract: 1,
  since: '${since}',
  regime: '${regime}',
  ${corpo}
  normalize: {
    map: (raw) => ({ eventType: 'x', normalized: JSON.stringify(raw) }),
    fields: [${campo}],
    categories: { '${identity.toLowerCase()}.cat': { derive: 'd', types: [], fallback: 'f' } },
  },
  onboarding: {
    name: { pt: 'a', en: 'a' },
    captures: { pt: 'b', en: 'b' },
    guide: 'https://exemplo.test/${identity.toLowerCase()}',
    destinationRecipe: ${receita},
  },
});
`, 'utf8');
  return dir;
}

function selfTest() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-adapters-selftest-'));
  const dirAdapters = path.join(base, 'adapters');
  fs.mkdirSync(dirAdapters, { recursive: true });

  const arquivoIndice = path.join(dirAdapters, NOME_INDICE);
  let falhas = 0;
  const acusa = (nome, problemas, esperado) => {
    const bateu = esperado ? problemas.length > 0 : problemas.length === 0;
    if (!bateu) {
      falhas += 1;
      process.stderr.write(`FAIL  self-test '${nome}': esperado ${esperado ? 'acusar' : 'limpo'}, veio ${problemas.length} problema(s) ${JSON.stringify(problemas.slice(0, 2))}\n`);
    }
  };

  try {
    plantarAdaptador(dirAdapters, 'ALFA', '2026-01-01', 'pull');
    plantarAdaptador(dirAdapters, 'BETA', '2026-02-02', 'push');
    fs.writeFileSync(arquivoIndice, serializar(gerarIndice(dirAdapters)), 'utf8');

    // (d) controle negativo: árvore íntegra passa
    acusa('árvore íntegra', compararIndice(dirAdapters, arquivoIndice), false);

    // (a) diretório novo sem regravar
    plantarAdaptador(dirAdapters, 'GAMA', '2026-03-03', 'pull');
    acusa('diretório novo sem regravar', compararIndice(dirAdapters, arquivoIndice), true);
    fs.rmSync(path.join(dirAdapters, 'GAMA'), { recursive: true, force: true });

    // (b) artefato alterado sem regravar
    const alvo = path.join(dirAdapters, 'ALFA', 'adapter.js');
    const original = fs.readFileSync(alvo, 'utf8');
    fs.writeFileSync(alvo, `${original}\n// byte a mais\n`, 'utf8');
    acusa('hash divergente', compararIndice(dirAdapters, arquivoIndice), true);
    fs.writeFileSync(alvo, original, 'utf8');
    acusa('reversão volta a passar', compararIndice(dirAdapters, arquivoIndice), false);

    // (c) identidade duplicada: a composição recusa antes de gerar
    const dup = plantarAdaptador(dirAdapters, 'DELTA', '2026-04-04', 'pull');
    fs.writeFileSync(path.join(dup, 'adapter.js'), fs.readFileSync(path.join(dirAdapters, 'ALFA', 'adapter.js'), 'utf8'), 'utf8');
    acusa('identidade duplicada', compararIndice(dirAdapters, arquivoIndice), true);
    fs.rmSync(dup, { recursive: true, force: true });

    // pacote: cópia fiel passa; artefato não empacotado é acusado
    const pacote = path.join(base, 'pacote');
    fs.cpSync(dirAdapters, pacote, { recursive: true });
    acusa('pacote fiel', compararPacote(pacote, arquivoIndice), false);
    fs.rmSync(path.join(pacote, 'BETA', 'adapter.js'), { force: true });
    acusa('artefato não empacotado', compararPacote(pacote, arquivoIndice), true);

    if (descobrir(dirAdapters).length < PISO_ADAPTADORES) {
      falhas += 1;
      process.stderr.write('FAIL  self-test: a varredura não achou adaptador nenhum — mediria o vácuo\n');
    }
  } catch (e) {
    falhas += 1;
    process.stderr.write(`FAIL  self-test: exceção inesperada — ${e.stack || e.message}\n`);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }

  if (falhas) {
    process.stderr.write(`[adapters] self-test FALHOU — ${falhas} caso(s); a guarda não julga ninguém sem se provar.\n`);
    return false;
  }
  console.log('[adapters] self-test OK — 4 mutação(ões) detectada(s), 2 controle(s) negativo(s) limpo(s)');
  return true;
}

// Consumidor: `test/lib/test-adapters.js` (TC-ADP-6 e TC-ADP-12 geram e
// comparam índices de árvores temporárias). `descobrir`, `arquivosDe`,
// `limparCache` e `lerIndice` continuam internos.
module.exports = { gerarIndice, serializar, compararIndice, compararPacote };

if (require.main === module) {
  if (!selfTest()) process.exit(1);

  const args = process.argv.slice(2);
  const raiz = path.resolve(args.find((a) => !a.startsWith('--')) || RAIZ_PADRAO);
  const dirAdapters = path.join(raiz, REL_ADAPTERS);
  const arquivoIndice = path.join(dirAdapters, NOME_INDICE);

  const dirs = descobrir(dirAdapters);
  if (dirs.length < PISO_ADAPTADORES) {
    console.error(`[adapters] FALHA — nenhum adaptador em ${REL_ADAPTERS}: a varredura mediria o vácuo`);
    process.exit(1);
  }

  if (args.includes('--packaged')) {
    const problemas = compararPacote(path.join(raiz, REL_PACOTE), arquivoIndice);
    if (problemas.length) {
      console.error(`[adapters] FALHA — ${problemas.length} problema(s) no pacote:`);
      for (const p of problemas) console.error(`  • ${p}`);
      console.error('\nDeployar assim sobe um serviço que compõe menos adaptadores do que a fonte declara.');
      process.exit(1);
    }
    console.log(`[adapters] pacote OK — gen/srv ≡ índice (${dirs.length} adaptador(es))`);
    process.exit(0);
  }

  if (args.includes('--check')) {
    const problemas = compararIndice(dirAdapters, arquivoIndice);
    if (problemas.length) {
      console.error(`[adapters] FALHA — ${problemas.length} problema(s):`);
      for (const p of problemas) console.error(`  • ${p}`);
      console.error('\nComo resolver: npm run gen:adapters');
      process.exit(1);
    }
    console.log(`[adapters] índice OK — ${dirs.length} adaptador(es)`);
    process.exit(0);
  }

  let indice;
  try {
    indice = gerarIndice(dirAdapters);
  } catch (e) {
    console.error(`[adapters] FALHA — a composição recusou os descritores:`);
    for (const v of e.violations || [e.message]) console.error(`  • ${v}`);
    process.exit(1);
  }
  fs.writeFileSync(arquivoIndice, serializar(indice), 'utf8');
  console.log(`[adapters] índice gravado — ${indice.adapters.length} adaptador(es): ${indice.adapters.map((a) => a.identity).join(', ')}`);
}
