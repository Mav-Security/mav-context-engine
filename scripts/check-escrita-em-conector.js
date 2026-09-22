#!/usr/bin/env node
'use strict';

/**
 * check-escrita-em-conector.js — escrita a partir de um conector só com
 * isenção declarada.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * O invariante 7 do `AGENTS.md` e o ADR-0010 r.2 dizem que o produto LÊ do
 * ambiente do cliente e não escreve nele. A conferência existente
 * (`TC-CTX-23a`) era uma regex por `method:` literal — e nenhuma escrita real
 * deste repositório usa `method:`: elas usam o SDK do Object Store
 * (`putStream`, `deleteObject`). O caso passava verde por não haver o que
 * procurar, que é a forma mais silenciosa de cobertura falsa.
 *
 * ── AS DUAS FORMAS ──────────────────────────────────────────────────────────
 *   1. verbo HTTP de escrita literal (`method: 'POST'`, `method: "DELETE"`);
 *   2. chamada de SDK que grava ou apaga (`putStream`, `putObject`,
 *      `deleteObject`, `deleteObjects`, `copyObject`, `upload`).
 *
 * ── EXCEÇÃO DECLARADA ───────────────────────────────────────────────────────
 * `// escrita-em-conector-ok -- <motivo>` na linha ou no comentário colado
 * acima. O motivo tem de dizer QUAL recurso é escrito e por que isso não é
 * escrita no ambiente do cliente — é a diferença entre o bucket de evidência
 * do próprio produto e o sistema auditado.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, semComentarios } = require('./lib/guarda');

const PASTA = 'srv/connectors';
const VERBOS = /\bmethod\s*:\s*['"](POST|PUT|PATCH|DELETE)['"]/g;
const SDK = /\b(putStream|putObject|deleteObject|deleteObjects|copyObject|upload)\s*\(/g;

/**
 * Piso anti-vacuidade.
 *
 * 20, e não 3: o corpus real tem 23 arquivos desde que cada origem ganhou
 * diretório próprio, e um piso de 3 passaria verde com a varredura voltando a
 * enxergar só o primeiro nível — a regressão que esta guarda acabou de
 * corrigir. Piso que não pega a última regressão conhecida é piso decorativo.
 */
const PISO_ARQUIVOS = 20;

/**
 * Todo `.js` sob `srv/connectors/`, RECURSIVO.
 *
 * Recursivo, e não "dois níveis": os LEITORES — o código que fala com o
 * sistema do cliente, e a única razão de esta guarda existir — mudaram de
 * lugar uma vez e podem mudar de novo. Uma varredura com profundidade fixa
 * deixa de ver o que foi posto um nível mais fundo, e cala exatamente sobre o
 * arquivo que mais importa.
 */
function listar(raiz, rel = PASTA) {
  let entradas;
  try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch (_e) { return []; }
  return entradas.flatMap((e) => {
    const filho = `${rel}/${e.name}`;
    if (e.isDirectory()) return listar(raiz, filho);
    return e.isFile() && e.name.endsWith('.js') ? [filho] : [];
  }).sort();
}

/** A isenção, com motivo, na linha ou no comentário colado acima. */
function temIsencao(linhas, linha) {
  const marca = /escrita-em-conector-ok\s*--\s*\S/;
  if (marca.test(linhas[linha - 1] || '')) { return true; }
  for (let i = linha - 2; i >= 0; i -= 1) {
    const texto = linhas[i] || '';
    if (!/^\s*(\/\/|\*|\/\*)/.test(texto)) { return false; }
    if (marca.test(texto)) { return true; }
  }
  return false;
}

/** Escritas encontradas no arquivo, com a forma. */
function escritasDe(codigo) {
  const out = [];
  for (const [re, forma] of [[VERBOS, 'verbo HTTP'], [SDK, 'chamada de SDK']]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(codigo)) !== null) {
      out.push({ forma, o_que: m[1], indice: m.index });
    }
  }
  return out.sort((a, b) => a.indice - b.indice);
}

function coletar(raiz) {
  const arquivos = listar(raiz);
  const itens = [];
  for (const rel of arquivos) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const linhas = cru.split('\n');
    for (const e of escritasDe(semComentarios(cru))) {
      const linha = cru.slice(0, e.indice).split('\n').length;
      itens.push({ rel, linha, forma: e.forma, o_que: e.o_que, isento: temIsencao(linhas, linha) });
    }
  }
  return { arquivos, itens };
}

function verificar(m) {
  const problemas = [];
  for (const item of m.itens || []) {
    if (item.isento) { continue; }
    problemas.push(problema(item.rel, item.linha,
      `escrita a partir de um conector (${item.forma}: \`${item.o_que}\`)`,
      'o produto LÊ do ambiente do cliente (ADR-0010 r.2, invariante 7); se este recurso não é do cliente, declare `// escrita-em-conector-ok -- <qual recurso e por quê>`'));
  }
  return problemas;
}

const ITEM = (extra) => ({ rel: 'srv/connectors/x.js', linha: 1, forma: 'verbo HTTP', o_que: 'POST', isento: false, ...extra });
const fonteFixture = (src) => ({ arquivos: [], itens: escritasDe(semComentarios(src)).map((e) => ITEM(e)) });

const guarda = criarGuarda({
  nome: 'check-escrita-em-conector',
  coletar,
  verificar,
  piso: (m) => ((m.arquivos || []).length < PISO_ARQUIVOS
    ? `só ${(m.arquivos || []).length} conector(es) lidos de ${PASTA}/, piso ${PISO_ARQUIVOS}: a varredura perdeu o alvo`
    : null),
  sumario: (m) => `${m.arquivos.length} conector(es), ${m.itens.length} escrita(s) encontrada(s)`,
  ok: 'nenhuma escrita de conector fora da isenção declarada',
  casos: [
    { nome: 'verbo HTTP de escrita literal é acusado', modelo: fonteFixture('fetch(url, { method: "POST" });'), espera: 'acusa' },
    {
      nome: 'chamada de SDK que grava é acusada (o que a regex de `method:` não via)',
      modelo: fonteFixture('store.putStream(key, stream);'),
      espera: 'acusa',
    },
    {
      nome: 'controle: a MESMA chamada de SDK com isenção declarada passa',
      modelo: { arquivos: [], itens: [ITEM({ forma: 'chamada de SDK', o_que: 'putStream', isento: true })] },
      espera: 'limpo',
    },
    { nome: 'controle: conector só de leitura', modelo: fonteFixture('fetch(url, { method: "GET" }); // store.putStream(k,s)'), espera: 'limpo' },
  ],
});

module.exports = { verificar, escritasDe, temIsencao, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
