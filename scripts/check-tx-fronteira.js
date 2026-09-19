#!/usr/bin/env node
'use strict';

/**
 * check-tx-fronteira.js — a fronteira de transação que o comentário promete.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * O cabeçalho de `srv/ai-service.js` promete "TRANSAÇÕES CURTAS E DESANEXADAS —
 * sempre `cds.tx({ tenant })`, nunca a transação emprestada do request", e diz
 * que "o zero do grep que vigia a regra é a prova de que ninguém a reintroduziu
 * num caminho novo". O grep não existia. A regra fechava a
 * `DT-CTX-AI-TX-ABERTA-01`: segurar a transação do request durante os 2–8 s da
 * geração prende uma conexão do pool do tenant POR CONVERSA em voo, e com N
 * usuários conversando o `pool.max` esgota — o produto inteiro para por causa
 * da IA.
 *
 * Este arquivo É o grep que o comentário promete.
 *
 * ── O QUE É ERRO ────────────────────────────────────────────────────────────
 * `await SELECT|INSERT|UPDATE|DELETE` dentro de um handler do `/ai` sem nenhuma
 * `cds.tx(` entre ele e o topo do handler. `cds.db` não vale como fronteira: é
 * o mesmo pool sem transação própria.
 *
 * ── EXCEÇÃO DECLARADA ───────────────────────────────────────────────────────
 * `// tx-fronteira-ok -- <motivo>` na linha. É onde a leitura curta no
 * `before` é legítima: ela roda ANTES da geração e não segura conexão nenhuma
 * durante a chamada ao modelo.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');

const ALVO = 'srv/ai-service.js';

/**
 * Piso anti-vacuidade: o arquivo tem 9 handlers hoje (medido em 2026-09-13). O
 * piso é 6 — folga para uma remoção legítima, e ainda assim longe do zero, que
 * é o que a varredura devolve quando o arquivo muda de forma e ela mede o vácuo.
 */
const PISO_HANDLERS = 6;

/** Handlers do serviço: `this.on/before/after(...)`. */
function handlersDe(mascarado) {
  const out = [];
  const re = /\bthis\.(on|before|after)\s*\(/g;
  let m;
  while ((m = re.exec(mascarado)) !== null) { out.push({ tipo: m[1], indice: m.index }); }
  return out;
}

/**
 * A consulta está sob uma `cds.tx(` do mesmo aninhamento?
 *
 * Anda para trás contando chaves: cada `{` sem par é um escopo que envolve a
 * consulta. Se o texto imediatamente antes desse `{` abre uma `cds.tx(`, a
 * fronteira existe.
 */
function sobTransacao(mascarado, indice) {
  let profundidade = 0;
  let parenteses = 0;
  for (let i = indice; i >= 0; i -= 1) {
    const c = mascarado[i];
    if (c === ')') { parenteses += 1; }
    if (c === '(') {
      if (parenteses > 0) { parenteses -= 1; }
      else if (/cds\.tx\s*$/.test(mascarado.slice(Math.max(0, i - 30), i))) { return true; }
    }
    if (c === '}') { profundidade += 1; continue; }
    if (c !== '{') { continue; }
    if (profundidade > 0) { profundidade -= 1; continue; }
    const antes = mascarado.slice(Math.max(0, i - 200), i);
    if (/cds\.tx\s*\([^)]*$|cds\.tx\s*\(.*\)\s*[^)]*$/.test(antes) && /cds\.tx\s*\(/.test(antes)) { return true; }
  }
  return false;
}

/** Helper que recebe o db da transação: todos os seus chamadores precisam estar sob cds.tx. */
function helpersTransacionados(codigo) {
  const out = [];
  const declaracoes = /async\s+function\s+([\w$]+)\s*\(\s*([\w$]+)[^\n]*\)\s*\{|const\s+([\w$]+)\s*=\s*async\s*\(\s*([\w$]+)[^\n]*\)\s*=>\s*\{/g;
  for (const m of codigo.matchAll(declaracoes)) {
    const nome = m[1] || m[3], parametro = m[2] || m[4];
    const inicio = m.index + m[0].lastIndexOf('{');
    let fim = inicio + 1, nivel = 1;
    for (; fim < codigo.length && nivel; fim++) {
      if (codigo[fim] === '{') nivel++;
      if (codigo[fim] === '}') nivel--;
    }
    const chamadas = [...codigo.matchAll(new RegExp('\\b' + nome + '\\s*\\(', 'g'))]
      .filter(c => c.index < m.index || c.index >= inicio);
    if (chamadas.length && chamadas.every(c => {
      const argumento = /^\s*([\w$]+)/.exec(codigo.slice(c.index + c[0].length));
      const antes = codigo.slice(0, c.index);
      const tx = antes.lastIndexOf('cds.tx');
      const callback = /,\s*(?:async\s*)?\(?\s*([\w$]+)\s*\)?\s*=>/.exec(antes.slice(tx));
      return parametro && sobTransacao(codigo, c.index) && argumento && callback && argumento[1] === callback[1];
    })) {
      out.push({ inicio, fim });
    }
  }
  return out;
}

/**
 * A isenção, com motivo, na linha OU no comentário colado acima dela.
 *
 * A forma "comentário acima" é a que o repositório já usa para o
 * `eslint-disable-next-line ... -- <motivo>` (cap-backend §2.4): exigir tudo
 * numa linha só espremeria o motivo, e motivo espremido vira motivo ausente.
 */
function temIsencao(linhas, linha) {
  const marca = /tx-fronteira-ok\s*--\s*\S/;
  if (marca.test(linhas[linha - 1] || '')) { return true; }
  for (let i = linha - 2; i >= 0; i -= 1) {
    const texto = linhas[i] || '';
    if (!/^\s*(\/\/|\*|\/\*)/.test(texto)) { return false; }
    if (marca.test(texto)) { return true; }
  }
  return false;
}

function analisarFonte(cru) {
  const mascarado = mascarar(cru);
  const linhas = cru.split('\n');
  const consultas = [];
  const helpers = helpersTransacionados(mascarado);
  const re = /await\s+(?:[\w$]+\.run\s*\(\s*)?(SELECT|INSERT|UPDATE|DELETE)\b/g;
  let m;
  while ((m = re.exec(mascarado)) !== null) {
    const linha = mascarado.slice(0, m.index).split('\n').length;
    const isenta = temIsencao(linhas, linha);
    consultas.push({
      rel: ALVO,
      linha,
      verbo: m[1],
      emTransacao: sobTransacao(mascarado, m.index) || helpers.some(h => m.index > h.inicio && m.index < h.fim),
      isenta,
    });
  }
  return { handlers: handlersDe(mascarado), consultas };
}

function coletar(raiz) {
  const abs = path.join(raiz, ALVO);
  if (!fs.existsSync(abs)) { return { handlers: [], consultas: [] }; }
  const cru = fs.readFileSync(abs, 'utf8');
  return analisarFonte(cru);
}

function verificar(m) {
  const problemas = [];
  for (const c of m.consultas || []) {
    if (c.emTransacao || c.isenta) { continue; }
    problemas.push(problema(c.rel, c.linha,
      `\`await ${c.verbo}\` fora de \`cds.tx({ tenant })\` num handler do /ai`,
      'embrulhe em `cds.tx({ tenant }, (tx) => …)` — a transação do request fica presa durante a geração e esgota o pool do tenant — ou declare `// tx-fronteira-ok -- <motivo>` na linha'));
  }
  return problemas;
}

const guarda = criarGuarda({
  nome: 'check-tx-fronteira',
  coletar,
  verificar,
  piso: (m) => ((m.handlers || []).length < PISO_HANDLERS
    ? `só ${(m.handlers || []).length} handler(s) lidos de ${ALVO}, piso ${PISO_HANDLERS}: o arquivo mudou de forma e a varredura mede o vácuo`
    : null),
  sumario: (m) => `${m.handlers.length} handler(s) do /ai, ${m.consultas.length} consulta(s) com await`,
  ok: 'toda consulta do /ai tem fronteira de transação própria ou isenção declarada',
  casos: [
    { nome: 'helper que recebe db alheio ao callback é acusado', espera: 'acusa',
      modelo: analisarFonte('async function ler(db) { await db.run(SELECT.from(E)); }\ncds.tx({tenant}, tx => ler(db));') },
    { nome: 'helper chamado também fora da transação é acusado', espera: 'acusa',
      modelo: analisarFonte('async function ler(db) { await db.run(SELECT.from(E)); }\ncds.tx({tenant}, db => ler(db));\nler(db);') },
    { nome: 'controle: helper recebe db somente de cds.tx', espera: 'limpo',
      modelo: analisarFonte('async function ler(db) { await db.run(SELECT.from(E)); }\ncds.tx({tenant}, db => ler(db));') },
    {
      nome: 'consulta solta num handler é acusada',
      modelo: analisarFonte('this.before("READ", E, async function () { const db = cds.db; await db.run(SELECT.from(E)); });'),
      espera: 'acusa',
    },
    {
      nome: 'escrita solta também é acusada (não só leitura)',
      modelo: { handlers: [], consultas: [{ rel: ALVO, linha: 20, verbo: 'INSERT', emTransacao: false, isenta: false }] },
      espera: 'acusa',
    },
    {
      nome: 'controle: consulta DENTRO de cds.tx passa',
      modelo: { handlers: [], consultas: [{ rel: ALVO, linha: 30, verbo: 'SELECT', emTransacao: true, isenta: false }] },
      espera: 'limpo',
    },
    {
      nome: 'controle: isenção declarada COM motivo passa',
      modelo: { handlers: [], consultas: [{ rel: ALVO, linha: 40, verbo: 'SELECT', emTransacao: false, isenta: true }] },
      espera: 'limpo',
    },
  ],
});

module.exports = { verificar, sobTransacao, handlersDe, temIsencao, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
