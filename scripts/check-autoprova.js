#!/usr/bin/env node
'use strict';

/**
 * check-autoprova.js — guarda sem self-test e sem piso reprova (PLAN §4.3.2).
 *
 * ── O QUE ELA DECIDE ────────────────────────────────────────────────────────
 * Todo artefato que **decide por outro código** — `scripts/*.js` que lintam,
 * geram ou medem — declara `selfTest()` e um **piso de itens verificados**.
 *
 * ── POR QUE ISTO É UMA GUARDA, E NÃO UMA RECOMENDAÇÃO ───────────────────────
 * A revisão mediu as duas metades do defeito:
 *
 *   • `check-deps` saía `OK` com **zero** referências verificadas (`MP22`).
 *     Guarda sem piso aprova o vácuo — e o vácuo é o que acontece quando
 *     alguém move um diretório ou troca uma extensão. O `OK` que sai daí é
 *     pior que erro nenhum: ele é lido como prova.
 *   • Seis scripts deste repositório não tinham `selfTest()` (A26). Um lint
 *     que nunca provou que morde é uma promessa com prompt de comando.
 *
 * ── A CONVENÇÃO QUE ELA PRENDE ──────────────────────────────────────────────
 * A declaração é provada pelo **símbolo**: `function selfTest(` ou
 * `selfTestDoEsqueleto`/`criarGuarda` (que o traz embutido). Menção da palavra
 * em comentário NÃO conta — é a mutação que o self-test desta guarda mede.
 *
 * ── QUEM ESTÁ FORA, E POR QUÊ ───────────────────────────────────────────────
 * `probe-*.js` são sondas de runtime contra ambiente vivo (DEV/droplet): elas
 * não decidem por outro código, elas observam um sistema que já existe. E
 * `init-project.js` é ferramenta de instanciação do template, sem corpus.
 * As duas isenções vivem AQUI, nomeadas — nunca por omissão.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');

/** Scripts que NÃO decidem por outro código — isenção declarada, não omissão. */
const ISENTOS = new Set([
  'init-project.js',      // instancia o template; não tem corpus a medir
  'run-all-tests.js',     // é o runner; quem o prova é `check-harness.js`
]);

/** Sondas de runtime: observam ambiente vivo, não decidem por código. */
const PREFIXO_SONDA = 'probe-';

/**
 * O artefato declara self-test pelo SÍMBOLO?
 *
 * `mascarar` tira strings e comentários antes de olhar: a palavra `selfTest`
 * numa frase de documentação é exatamente o falso positivo que faria esta
 * guarda aprovar um script sem autoprova.
 */
function declaraSelfTest(codigoMascarado) {
  return /function\s+selfTest\s*\(/.test(codigoMascarado)
    || /selfTest\s*[:=]\s*(function|\()/.test(codigoMascarado)
    || /criarGuarda\s*\(/.test(codigoMascarado)
    || /selfTestDoEsqueleto/.test(codigoMascarado);
}

/**
 * O self-test declarado é CHAMADO?
 *
 * Declarar não é provar. `gen-openapi.js` tinha um `selfTest()` completo e
 * nunca o invocava — o eslint marcava "defined but never used", esta guarda
 * dizia OK, e o gerador rodava sem se provar. Uma autoprova inerte é pior que
 * nenhuma: ela aparece no arquivo e cala a pergunta.
 */
function chamaSelfTest(codigoMascarado) {
  if (/criarGuarda\s*\(/.test(codigoMascarado)) { return true; }   // `executar()` roda o self-test
  // O lookbehind separa CHAMADA de DECLARAÇÃO: `function selfTest() {` casa
  // com qualquer regex ingênua de chamada, e foi assim que a primeira versão
  // desta linha aprovou justamente o `gen-openapi.js` que nunca invocava a sua.
  return /(?<!function\s+)(?<![.\w$])selfTest\s*\(/.test(codigoMascarado)
    || /(?<!function\s+)selfTestDoEsqueleto\s*\(\s*\)/.test(codigoMascarado);
}

/**
 * O artefato tem piso — isto é, COMPARA a contagem com um mínimo e sai ≠ 0?
 *
 * Imprimir a contagem não é piso: `check-deps` imprimia "0 referência(s)" e
 * saía 0. O que conta é a comparação seguida de saída.
 */
function declaraPiso(codigoMascarado) {
  if (/criarGuarda\s*\(/.test(codigoMascarado)) { return true; }       // o esqueleto exige piso
  // O piso é um MÍNIMO NOMEADO comparado com o que foi coletado. Exigir
  // também um `process.exit(1)` literal ao lado seria olhar o mecanismo de
  // saída, e há mais de um (o `medir-risco` sai por `process.exit(selfTest())`,
  // o esqueleto por `executar()`): o que distingue guarda com piso de guarda
  // sem piso é existir o mínimo e ele ser COMPARADO.
  const temNome = /\bPISO\w*\b|\bpiso\w*\b/.test(codigoMascarado);
  const temComparacao = /[<>]=?\s*\w*PISO|\bPISO\w*\s*[<>]=?|\.length\s*[<>]=?|\.size\s*[<>]=?/.test(codigoMascarado);
  return temNome && temComparacao;
}

function analisarFonte(arquivo, src) {
  const mascarado = mascarar(src);
  return { arquivo, temSelfTest: declaraSelfTest(mascarado), chamaSelfTest: chamaSelfTest(mascarado),
    temPiso: declaraPiso(mascarado) };
}

function coletar(raiz) {
  const dir = path.join(raiz, 'scripts');
  const arquivos = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
    : [];
  const itens = [];
  for (const nome of arquivos) {
    if (ISENTOS.has(nome) || nome.startsWith(PREFIXO_SONDA)) { continue; }
    const rel = path.posix.join('scripts', nome);
    const src = fs.readFileSync(path.join(dir, nome), 'utf8');
    itens.push(analisarFonte(rel, src));
  }
  return { itens };
}

function verificar(m) {
  const problemas = [];
  for (const it of m.itens) {
    if (!it.temSelfTest) {
      problemas.push(problema(it.arquivo, null,
        'decide por outro código e não declara `selfTest()`',
        'acrescente um self-test com caso positivo (a mutação que ele morde) e controle negativo, rodado no `main()`'));
    }
    if (it.temSelfTest && !it.chamaSelfTest) {
      problemas.push(problema(it.arquivo, null,
        'declara `selfTest()` e nunca o chama — a autoprova está inerte',
        'invoque-o no `main()`, antes da varredura: guarda que não se prova não julga ninguém'));
    }
    if (!it.temPiso) {
      problemas.push(problema(it.arquivo, null,
        'não compara a contagem verificada com um piso',
        'saia ≠ 0 quando o corpus vier vazio — `OK` com zero itens é lido como prova'));
    }
  }
  return problemas;
}

const fonteFixture = (src) => ({ itens: [analisarFonte('scripts/x.js', src)] });
const FIXTURE_LIMPO = fonteFixture('function selfTest() {} selfTest(); const PISO=1; if (itens.length < PISO) process.exit(1);');
const FIXTURE_SEM_SELF = fonteFixture('// selfTest\nconst doc="selfTest"; const PISO=1; if (itens.length < PISO) process.exit(1);');
const FIXTURE_SEM_PISO = fonteFixture('function selfTest() {} selfTest(); console.log(itens.length);');
const FIXTURE_SELF_INERTE = fonteFixture('function selfTest() {} const PISO=1; if (itens.length < PISO) process.exit(1);');

const guarda = criarGuarda({
  nome: 'check-autoprova',
  coletar,
  verificar,
  piso: (m) => (m.itens.length ? null
    : 'nenhum script varrido — a guarda mediria o vácuo; confira o caminho de scripts/'),
  sumario: (m) => `${m.itens.length} script(s) que decidem por outro código`,
  ok: 'todo script que julga outro código tem self-test e piso',
  casos: [
    { nome: 'controle: self-test com argumento é invocado', espera: 'limpo',
      modelo: fonteFixture('function selfTest(quieto=false) {} selfTest(true); const PISO=1; if(itens.length<PISO) process.exit(1);') },
    { nome: 'self-test com argumento só declarado é inerte', espera: 'acusa', trecho: 'nunca o chama',
      modelo: fonteFixture('function selfTest(quieto=false) {} const PISO=1; if(itens.length<PISO) process.exit(1);') },
    { nome: 'script com self-test e piso', modelo: FIXTURE_LIMPO, espera: 'limpo' },
    { nome: 'script SEM self-test', modelo: FIXTURE_SEM_SELF, espera: 'acusa', trecho: 'não declara' },
    { nome: 'script que imprime contagem SEM piso', modelo: FIXTURE_SEM_PISO, espera: 'acusa' },
    { nome: 'script com self-test DECLARADO e nunca chamado', modelo: FIXTURE_SELF_INERTE, espera: 'acusa' },
  ],
});

module.exports = { coletar, verificar, declaraSelfTest, chamaSelfTest, declaraPiso };

if (require.main === module) { guarda.executar(); }
