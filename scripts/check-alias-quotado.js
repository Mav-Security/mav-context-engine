#!/usr/bin/env node
'use strict';

/**
 * check-alias-quotado.js — alias de coluna em SQL cru sem aspas reprova.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * O HANA normaliza identificador não quotado para MAIÚSCULAS. `SELECT COUNT(*)
 * AS n` devolve a coluna `N`, e o consumidor que lê `row.n` recebe `undefined`
 * — sem erro, sem log, sem falha de suíte: em SQLite o mesmo SQL devolve `n`,
 * então o defeito só aparece em produção. Foi a lição L5, e a causa-raiz dos
 * 88.885 registros presos no Sentinel.
 *
 * ── POR QUE UMA GUARDA, SE JÁ HAVIA UM CASO DE TESTE ────────────────────────
 * `TC-CTX-11/L5` conferia só `srv/`, com dois arquivos autorizados, e PULAVA
 * colunas de agregação (`count(`) — exatamente onde o alias mais aparece. O
 * SQL do sidecar (`mtx/sidecar/`) ficava fora da varredura inteira.
 *
 * ── CORPUS E REGRA ──────────────────────────────────────────────────────────
 * Todo literal de `srv/` e `mtx/` que contenha um verbo SQL. Dentro dele, todo
 * `AS <alias>` tem de vir entre aspas duplas. Nada é pulado por ser agregação.
 *
 * ── EXCEÇÃO DECLARADA ───────────────────────────────────────────────────────
 * `// alias-quotado-ok -- <motivo>` na linha ou no comentário colado acima.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, semComentarios } = require('./lib/guarda');

const PASTAS = ['srv', 'mtx'];
const PODA = new Set(['node_modules', 'gen', 'dist', '.git', 'temp']);
const VERBOS = /\b(SELECT|INSERT|UPDATE|DELETE|UPSERT|MERGE)\b/i;

/** Piso anti-vacuidade: SQL cru nenhum é varredura quebrada, não repositório limpo. */
const PISO_LITERAIS = 5;

function listar(raiz) {
  const out = [];
  const walk = (dir) => {
    let entradas;
    try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch (_e) { return; }
    for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (PODA.has(e.name)) { continue; }
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { walk(abs); continue; }
      if (e.name.endsWith('.js')) { out.push(path.relative(raiz, abs).split(path.sep).join('/')); }
    }
  };
  for (const p of PASTAS) { walk(path.join(raiz, p)); }
  return out;
}

/**
 * Literais de string/template do arquivo, com a posição.
 *
 * Lê o código com `semComentarios`: comentário e literal de regex somem, a
 * string fica inteira. A string É o objeto de estudo aqui — e ler o CRU
 * dessincronizava a varredura no primeiro apóstrofo de prosa dentro de
 * comentário, fazendo a guarda acusar texto em português como alias.
 */
function literaisDe(cru) {
  const out = [];
  let i = 0;
  while (i < cru.length) {
    const c = cru[i];
    if (c === '/' && cru[i + 1] === '/') { while (i < cru.length && cru[i] !== '\n') { i += 1; } continue; }
    if (c === '/' && cru[i + 1] === '*') {
      i += 2;
      while (i < cru.length && !(cru[i] === '*' && cru[i + 1] === '/')) { i += 1; }
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const aspas = c;
      const inicio = i;
      i += 1;
      while (i < cru.length && cru[i] !== aspas) { i += (cru[i] === '\\' ? 2 : 1); }
      out.push({ texto: cru.slice(inicio + 1, i), indice: inicio + 1 });
      i += 1;
      continue;
    }
    i += 1;
  }
  return out;
}

/** `AS <alias>` sem aspas dentro de um literal de SQL. */
function aliasesNusDe(literal) {
  if (!VERBOS.test(literal.texto)) { return []; }
  const out = [];
  const re = /\bAS\s+(?!")([A-Za-z_][A-Za-z0-9_]*)/gi;
  let m;
  while ((m = re.exec(literal.texto)) !== null) {
    out.push({ alias: m[1], indice: literal.indice + m.index });
  }
  return out;
}

/** A isenção, com motivo, na linha ou no comentário colado acima. */
function temIsencao(linhas, linha) {
  const marca = /alias-quotado-ok\s*--\s*\S/;
  if (marca.test(linhas[linha - 1] || '')) { return true; }
  for (let i = linha - 2; i >= 0; i -= 1) {
    const texto = linhas[i] || '';
    if (!/^\s*(\/\/|\*|\/\*)/.test(texto)) { return false; }
    if (marca.test(texto)) { return true; }
  }
  return false;
}

function coletar(raiz) {
  let literais = 0;
  const itens = [];
  for (const rel of listar(raiz)) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const linhas = cru.split('\n');
    for (const lit of literaisDe(semComentarios(cru))) {
      if (!VERBOS.test(lit.texto)) { continue; }
      literais += 1;
      for (const nu of aliasesNusDe(lit)) {
        const linha = cru.slice(0, nu.indice).split('\n').length;
        itens.push({ rel, linha, alias: nu.alias, isento: temIsencao(linhas, linha) });
      }
    }
  }
  return { literais, itens };
}

function verificar(m) {
  const problemas = [];
  for (const item of m.itens || []) {
    if (item.isento) { continue; }
    problemas.push(problema(item.rel, item.linha,
      `alias \`AS ${item.alias}\` sem aspas em SQL cru`,
      `escreva \`AS "${item.alias}"\` — o HANA devolve a coluna em MAIÚSCULAS, o consumidor lê \`undefined\` e o SQLite da suíte não reproduz`));
  }
  return problemas;
}

const guarda = criarGuarda({
  nome: 'check-alias-quotado',
  coletar,
  verificar,
  piso: (m) => ((m.literais || 0) < PISO_LITERAIS
    ? `só ${m.literais || 0} literal(is) de SQL cru no corpus, piso ${PISO_LITERAIS}: a varredura perdeu o alvo`
    : null),
  sumario: (m) => `${m.literais} literal(is) de SQL cru em srv/ e mtx/, ${m.itens.length} alias sem aspas`,
  ok: 'todo alias de SQL cru vem quotado',
  casos: [
    {
      nome: 'alias de agregação sem aspas é acusado (o que o teste antigo pulava)',
      modelo: { literais: 9, itens: aliasesNusDe({ texto: 'SELECT COUNT(*) AS n FROM t', indice: 0 }).map((item) => ({ ...item, rel: 'srv/x.js', linha: 3, isento: false })) },
      espera: 'acusa',
    },
    {
      nome: 'controle: nenhum alias nu',
      modelo: { literais: 9, itens: aliasesNusDe({ texto: 'SELECT COUNT(*) AS "n" FROM t', indice: 0 }) },
      espera: 'limpo',
    },
    {
      nome: 'controle: isenção declarada COM motivo',
      modelo: { literais: 9, itens: [{ rel: 'srv/x.js', linha: 3, alias: 'n', isento: true }] },
      espera: 'limpo',
    },
  ],
});

module.exports = { verificar, literaisDe, aliasesNusDe, temIsencao, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
