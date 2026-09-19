#!/usr/bin/env node
'use strict';

/**
 * check-console-logger.js — `console` como VALOR de logger reprova.
 *
 * ── O BURACO QUE ESTA GUARDA FECHA ──────────────────────────────────────────
 * A norma é `cds.log('<módulo>')` ([cap-backend §2.4](../docs/standards/cap-backend.md)),
 * e o `no-console` do ESLint parece cobri-la. Não cobre: aquela regra só olha
 * ACESSO MEMBRO (`console.log(...)`) — é o que ela inspeciona em
 * `node_modules/eslint/lib/rules/no-console.js`. A forma que este repositório
 * usa não é acesso membro; é `console` passado como VALOR:
 *
 *     const { db, logger = console } = ctx;        // default de parâmetro
 *     createPlatformReader({ logger: console });   // valor de propriedade
 *     createPlatformDb(creds, console);            // argumento
 *
 * Nas três, o lint fica verde e o log foge do transporte do CAP: sem nível, sem
 * área, sem o formato que o runbook procura no `cf logs`.
 *
 * ── CORPUS ──────────────────────────────────────────────────────────────────
 * `srv/` e `mtx/sidecar/`, exatamente os dois diretórios que a §2.4 nomeia.
 * `scripts/` e `test/` ficam FORA porque lá o `console` é o canal de saída do
 * contrato 0/42/FAIL — a própria norma declara a exclusão.
 *
 * ── EXCEÇÃO DECLARADA ───────────────────────────────────────────────────────
 * `// logger-console-ok -- <motivo>` na mesma linha. Sem motivo escrito não
 * vale: isenção sem razão é allowlist preventiva, e a §2.4 proíbe.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');

const PASTAS = ['srv', 'mtx/sidecar'];
const PODA = new Set(['node_modules', 'gen', 'dist', '.git', 'temp']);

/** Piso anti-vacuidade: menos que isto é corpus movido, não repositório limpo. */
const PISO_ARQUIVOS = 40;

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
 * Usos de `console` como VALOR, com a forma nomeada.
 *
 * A distinção é uma só e é objetiva: `console` seguido de `.` é acesso membro
 * (assunto do ESLint); `console` em qualquer outra posição é valor.
 *
 * @param {string} mascarado código já sem string/comentário/regex
 * @returns {Array<{linha: number, forma: string}>}
 */
function usosComoValor(mascarado) {
  const out = [];
  const re = /(^|[^.\w$])console(?![A-Za-z0-9_$])/g;
  let m;
  while ((m = re.exec(mascarado)) !== null) {
    const depois = mascarado.slice(m.index + m[0].length);
    if (/^\s*\./.test(depois)) { continue; }
    const inicio = mascarado.lastIndexOf('\n', m.index) + 1;
    // O que vem ANTES da palavra — não do casamento, que já a inclui.
    const antes = mascarado.slice(inicio, m.index + m[0].length - 'console'.length);
    let forma = 'valor';
    if (/[:]\s*$/.test(antes)) { forma = 'valor de propriedade'; }
    else if (/=\s*$/.test(antes)) { forma = 'atribuição ou default de parâmetro'; }
    else if (/[(,]\s*$/.test(antes)) { forma = 'argumento'; }
    out.push({ linha: mascarado.slice(0, m.index).split('\n').length, forma });
  }
  return out;
}

/** A isenção da linha, com o motivo escrito. */
function isentaComMotivo(linhaCrua) {
  const m = String(linhaCrua).match(/logger-console-ok\s*--\s*(\S.*)$/);
  return !!(m && m[1].trim());
}

function coletar(raiz) {
  const arquivos = listar(raiz);
  const itens = [];
  for (const rel of arquivos) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const linhas = cru.split('\n');
    for (const uso of usosComoValor(mascarar(cru))) {
      itens.push({ rel, linha: uso.linha, forma: uso.forma, isento: isentaComMotivo(linhas[uso.linha - 1]) });
    }
  }
  return { arquivos, itens };
}

function verificar(m) {
  const problemas = [];
  for (const item of m.itens || []) {
    if (item.isento) { continue; }
    problemas.push(problema(item.rel, item.linha,
      `\`console\` usado como ${item.forma} — o \`no-console\` do ESLint só vê acesso membro e passa por aqui`,
      "troque por `cds.log('<módulo>')` declarado no topo do arquivo (cap-backend §2.4), ou declare `// logger-console-ok -- <motivo>` na linha"));
  }
  return problemas;
}

const LINHA = (forma) => ({ rel: 'srv/x.js', linha: 1, forma, isento: false });
const fonteFixture = (src) => ({ arquivos: [], itens: usosComoValor(mascarar(src)).map((uso) => ({ ...LINHA(uso.forma), linha: uso.linha })) });

const guarda = criarGuarda({
  nome: 'check-console-logger',
  coletar,
  verificar,
  piso: (m) => ((m.arquivos || []).length < PISO_ARQUIVOS
    ? `só ${(m.arquivos || []).length} arquivo(s) em srv/ e mtx/sidecar/, piso ${PISO_ARQUIVOS}: o corpus sumiu`
    : null),
  sumario: (m) => `${m.arquivos.length} arquivo(s) de runtime, ${m.itens.length} uso(s) de \`console\` como valor`,
  ok: '`console` não é usado como logger em nenhum módulo de runtime',
  casos: [
    { nome: 'default de parâmetro (`logger = console`)', modelo: fonteFixture('const logger = console;'), espera: 'acusa' },
    { nome: 'valor de propriedade (`{ logger: console }`)', modelo: fonteFixture('const opts = { logger: console };'), espera: 'acusa' },
    { nome: 'argumento (`f(creds, console)`)', modelo: fonteFixture('f(creds, console);'), espera: 'acusa' },
    { nome: 'controle: nenhum uso como valor', modelo: fonteFixture('const logger = cds.log("x"); console.log("console"); // console'), espera: 'limpo' },
    { nome: 'controle: isenção COM motivo escrito não é acusada', modelo: { arquivos: [], itens: [{ ...LINHA('argumento'), isento: true }] }, espera: 'limpo' },
  ],
});

module.exports = { verificar, usosComoValor, isentaComMotivo, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
