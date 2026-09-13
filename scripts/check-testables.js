#!/usr/bin/env node
'use strict';

/**
 * check-testables.js — uma declaração de `_testables` por serviço, e nenhuma
 * chave sem quem a exercite.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * `srv/service.js` afirma, em comentário, que "a fronteira é conferida por
 * grep" e que "a definição tem de ser a ÚNICA ocorrência". Não havia grep, e a
 * revisão encontrou dois blocos homônimos convivendo em `srv/ai-service.js`: o
 * segundo vencia em silêncio, e a suíte exercitava metade do que pensava.
 *
 * A segunda metade da regra fecha o outro lado: chave declarada em
 * `_testables` que nenhuma suíte cita é superfície de teste morta — a mesma
 * afirmação falsa que `check-exports-sem-consumidor` persegue no código de
 * produção, agora na fronteira que existe SÓ para o teste.
 *
 * ── O QUE É DECLARAÇÃO, E O QUE NÃO É ───────────────────────────────────────
 * Declaração é `_testables` recebendo um OBJETO (`= Object.freeze({…})` ou
 * `= {…}`). `module.exports._testables = _testables;` é reexportação do mesmo
 * objeto — uma sede só, e por isso não conta como segunda.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');

const PODA = new Set(['node_modules', 'gen', 'dist', '.git', 'temp']);

/** Piso anti-vacuidade: serviço nenhum medido é varredura quebrada. */
const PISO_SERVICOS = 2;

function listar(raiz, pasta) {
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
  walk(path.join(raiz, pasta));
  return out;
}

/** Declarações de `_testables` com objeto, e as chaves de cada uma. */
function declaracoesDe(mascarado, cru) {
  const out = [];
  const re = /_testables\s*=\s*(?:Object\.freeze\(\s*)?\{/g;
  let m;
  while ((m = re.exec(mascarado)) !== null) {
    const abre = mascarado.indexOf('{', m.index + m[0].length - 1);
    let nivel = 0;
    let fim = abre;
    for (; fim < mascarado.length; fim += 1) {
      if (mascarado[fim] === '{') { nivel += 1; }
      else if (mascarado[fim] === '}') { nivel -= 1; if (nivel === 0) { break; } }
    }
    // As chaves saem do texto CRU: o bloco é só nomes, sem string nem comentário
    // que precise mascarar, e o cru preserva o que o autor escreveu.
    const bloco = cru.slice(abre + 1, fim);
    const chaves = [];
    for (const linha of bloco.split('\n')) {
      const semComentario = linha.replace(/\/\/.*$/, '');
      for (const n of semComentario.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []) { chaves.push(n); }
    }
    out.push({ linha: mascarado.slice(0, m.index).split('\n').length, chaves: [...new Set(chaves)] });
  }
  return out;
}

function coletar(raiz) {
  const servicos = [];
  for (const rel of listar(raiz, 'srv')) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    if (cru.indexOf('_testables') === -1) { continue; }
    servicos.push({ rel, declaracoes: declaracoesDe(mascarar(cru), cru) });
  }
  const citadas = new Set();
  for (const rel of listar(raiz, 'test')) {
    const mascarado = mascarar(fs.readFileSync(path.join(raiz, rel), 'utf8'));
    for (const n of mascarado.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []) { citadas.add(n); }
  }
  return { servicos, citadas: [...citadas] };
}

function verificar(m) {
  const problemas = [];
  const citadas = new Set(m.citadas || []);
  for (const s of m.servicos || []) {
    const decls = s.declaracoes || [];
    if (decls.length > 1) {
      for (const d of decls.slice(1)) {
        problemas.push(problema(s.rel, d.linha,
          `segunda declaração de \`_testables\` no mesmo serviço (a primeira está em :${decls[0].linha})`,
          'funda as duas: com dois blocos homônimos o último vence em silêncio e a suíte exercita metade do que pensa'));
      }
    }
    for (const d of decls) {
      for (const chave of d.chaves) {
        if (!citadas.has(chave)) {
          problemas.push(problema(s.rel, d.linha,
            `\`${chave}\` está em \`_testables\` e nenhuma suíte o cita`,
            'exercite a chave ou tire-a da fronteira — superfície de teste sem teste afirma cobertura que não existe'));
        }
      }
    }
  }
  return problemas;
}

const UM = (declaracoes) => ({ servicos: [{ rel: 'srv/x.js', declaracoes }], citadas: ['a', 'b'] });

const guarda = criarGuarda({
  nome: 'check-testables',
  coletar,
  verificar,
  piso: (m) => ((m.servicos || []).length < PISO_SERVICOS
    ? `só ${(m.servicos || []).length} serviço(s) com \`_testables\`, piso ${PISO_SERVICOS}: a varredura de srv/ não achou a fronteira de teste`
    : null),
  sumario: (m) => `${m.servicos.length} serviço(s) com \`_testables\`, ` +
    `${m.servicos.reduce((n, s) => n + s.declaracoes.reduce((k, d) => k + d.chaves.length, 0), 0)} chave(s) declarada(s)`,
  ok: 'uma declaração por serviço, e toda chave exercitada por alguma suíte',
  casos: [
    {
      nome: 'dois blocos `_testables` no mesmo serviço são acusados',
      modelo: UM([{ linha: 10, chaves: ['a'] }, { linha: 99, chaves: ['b'] }]),
      espera: 'acusa',
    },
    {
      nome: 'chave que nenhuma suíte cita é acusada',
      modelo: UM([{ linha: 10, chaves: ['a', 'esquecida'] }]),
      espera: 'acusa',
    },
    {
      nome: 'controle: um bloco só, com todas as chaves exercitadas',
      modelo: UM([{ linha: 10, chaves: ['a', 'b'] }]),
      espera: 'limpo',
    },
  ],
});

module.exports = { verificar, declaracoesDe, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
