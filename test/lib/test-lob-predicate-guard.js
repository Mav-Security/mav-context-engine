#!/usr/bin/env node
'use strict';

// TC-GRD-15 — nenhuma coluna `LargeString` aparece em PREDICADO de CQN.
//
// POR QUE ESTE TESTE EXISTE: `LargeString` vira NCLOB no HANA, e NCLOB **não é
// comparável** em predicado — `WHERE lob = ?` estoura com "Cannot compare NCLOB
// and NCLOB". O sqlite da suíte compara texto sem reclamar, então nenhum teste
// de comportamento acusa: o defeito só aparece com o primeiro dado real em
// produção. Pior, `IS NULL` continua válido, então a PRIMEIRA escrita de uma
// linha funciona e só a segunda quebra (medido no DEV em 2026-08-21, no
// compare-and-swap do conjunto de distintos de `AggregateStates`).
//
// A fonte da verdade é o MODELO: toda coluna `LargeString` do CSN é proibida em
// `.where(...)`. Quem precisar de compare-and-swap sobre conteúdo de LOB usa um
// token comparável da mesma linha (contador/versão) — ver pitfalls §3.1b.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

let cds;
try {
  cds = require('@sap/cds');
} catch {
  // SKIP é de AMBIENTE, nunca de defeito (contrato 0/42/FAIL).
  console.log('SKIP: @sap/cds não instalado (npm install)');
  process.exit(42);
}

let passed = 0;
let failures = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}: ${e.message}`); }
}

/** Todos os arquivos .js de srv/ (o código que fala com o banco). */
function fontes(dir, acc = []) {
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entrada.name);
    if (entrada.isDirectory()) fontes(p, acc);
    else if (entrada.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}

/** Texto do argumento de cada `.where(` — leitura por parênteses balanceados. */
function argumentosDeWhere(codigo) {
  const args = [];
  const marca = '.where(';
  let i = codigo.indexOf(marca);
  while (i !== -1) {
    let profundidade = 1;
    let j = i + marca.length;
    while (j < codigo.length && profundidade > 0) {
      if (codigo[j] === '(') profundidade++;
      else if (codigo[j] === ')') profundidade--;
      j++;
    }
    args.push({ texto: codigo.slice(i + marca.length, j - 1), pos: i });
    i = codigo.indexOf(marca, j);
  }
  return args;
}

const linhaDe = (codigo, pos) => codigo.slice(0, pos).split('\n').length;

(async () => {
const csn = await cds.load(path.join(ROOT, 'db'));
check('TC-GRD-15: nenhuma coluna LargeString é usada em predicado (.where) — NCLOB não se compara no HANA', () => {

  const colunasLob = new Set();
  for (const entidade of Object.values(csn.definitions)) {
    if (entidade.kind !== 'entity' || !entidade.elements) continue;
    for (const [nome, elemento] of Object.entries(entidade.elements)) {
      if (elemento.type === 'cds.LargeString' || elemento.type === 'cds.LargeBinary') colunasLob.add(nome);
    }
  }
  if (!colunasLob.size) throw new Error('nenhuma coluna LargeString encontrada no CSN — o guard mediria o vácuo');

  const violacoes = [];
  for (const arquivo of fontes(path.join(ROOT, 'srv'))) {
    const codigo = fs.readFileSync(arquivo, 'utf8');
    for (const { texto, pos } of argumentosDeWhere(codigo)) {
      for (const coluna of colunasLob) {
        // A coluna como CHAVE do objeto de predicado (`coluna:`) ou como campo
        // citado (`'coluna'`). `columns('coluna')` e `.set({coluna: …})` não
        // entram aqui: só o que está dentro do `.where(`.
        const comoChave = new RegExp(`(^|[{,\\s])${coluna}\\s*:`).test(texto);
        const citada = new RegExp(`['"\`]${coluna}['"\`]`).test(texto);
        if (comoChave || citada) {
          violacoes.push(`${path.relative(ROOT, arquivo)}:${linhaDe(codigo, pos)} usa '${coluna}' (LargeString) em .where(...)`);
        }
      }
    }
  }

  if (violacoes.length) {
    throw new Error(
      `${violacoes.length} predicado(s) sobre coluna LargeString — NCLOB não é comparável no HANA (pitfalls §3.1b):\n`
      + violacoes.map((v) => `    • ${v}`).join('\n')
      + '\n    Use um token comparável da mesma linha (contador/versão) para compare-and-swap.'
    );
  }
});

check('TC-GRD-15b: o guard reconhece a forma proibida (não é vácuo)', () => {
  // Mutação embutida: o detector precisa acusar o padrão que ele existe para
  // proibir. Sem isto, um erro no scanner passaria como "nenhuma violação".
  const amostra = "await db.run(UPDATE(T).set({ x: 1 }).where({ ...pk, distinctJson: visto }));";
  const [arg] = argumentosDeWhere(amostra);
  if (!arg) throw new Error('o scanner não achou o .where( da amostra');
  if (!/(^|[{,\s])distinctJson\s*:/.test(arg.texto)) {
    throw new Error('o detector NÃO reconheceria a forma proibida — guard inerte');
  }
});

console.log(failures ? `\n${failures} caso(s) falharam.` : `\nOK — ${passed} caso(s), nenhum falhou.`);
process.exit(failures ? 1 : 0);
})();
