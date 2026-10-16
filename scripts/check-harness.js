#!/usr/bin/env node
'use strict';

/**
 * check-harness.js — a bancada prova que chegou ao fim.
 *
 * PROBLEMA QUE ESTA GUARDA RESOLVE
 * --------------------------------
 * Código de saída 0 não distingue "passou" de "não rodou". Duas formas de vácuo
 * foram MEDIDAS neste repositório (achados A3 e A38 da revisão de 2026-09-11):
 *
 *   1. Boot que lança sob `cds.test` sai 0 com `tests 0`, sem SKIP e sem o erro
 *      no log. A mutação M-A-1/MP23 (`throw` na 1ª instrução do `cds.service.impl`)
 *      foi plantada em quatro suítes e as quatro saíram 0 em ~0,23 s.
 *   2. Promessa que nunca assenta sai 0 em silêncio: a MP24 plantou uma rejeição
 *      em `test-ai-fundacao` e a suíte saiu 0 sem imprimir nada.
 *
 * A causa da (2) é o cão de guarda `.unref()`: um timer sem referência não impede
 * o processo de sair. A causa da (1) é o veredito decidido só pelo exit code.
 *
 * O QUE ESTA GUARDA DECIDE (duas regras)
 * --------------------------------------
 *   (a) FECHO — toda suíte `test/**\/test-*.js` contém a linha de fecho com o
 *       total executado, ou delega ao harness de avaliação,
 *       `test/evals/support/eval-harness.js`, que contém o fecho. O runner exige
 *       a linha em runtime; esta guarda exige o mecanismo no fonte, antes de a
 *       bateria rodar.
 *   (b) CÃO DE GUARDA — suíte que chama `cds.test(` não usa `.unref()` no timer
 *       de boot e limpa o timer com `clearTimeout` no caminho de sucesso. Sem o
 *       `clearTimeout`, o timer sem `unref` seguraria o processo por 90 s.
 *
 * O que NÃO é violação: menção a `unref()` ou ao fecho dentro de comentário ou
 * de string — a guarda mede o código sem comentários (PROMPT_GUIDE §6.7).
 *
 * CONTRATO (molde: mav-context-engine-shell/tools/check-view-integrity.js)
 * -----------------------------------------------------------------------
 *   node scripts/check-harness.js [<raiz>]   # raiz por parâmetro: toda mutação
 *                                            # roda em cópia, nunca na árvore medida
 *   exit 0 = limpo · exit 1 = violação ou corpus insuficiente
 *
 * `coletar()` faz I/O; `verificar()` é puro e é o que o `selfTest()` exercita.
 */

const fs = require('node:fs');
const path = require('node:path');
const { FECHO_RE, semComentarios, codigoNu, delegaAoHarnessDeAvaliacao } = require('./lib/contrato-suite.js');

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const PISO_SUITES = 40;   // anti-vacuidade: corpus menor que isto é árvore quebrada, não "OK"

// O harness de avaliação, quando existe: a suíte que delega o fecho a ele herda o
// dele, e a guarda confere que ele o tem.
const HARNESS_DE_AVALIACAO = path.join('test', 'evals', 'support', 'eval-harness.js');
function lerHarness(raiz) {
  const abs = path.join(raiz, HARNESS_DE_AVALIACAO);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
}

// ── coletar: I/O ─────────────────────────────────────────────────────────────
function coletar(raiz) {
  const dir = path.join(raiz, 'test');
  const itens = [];
  if (!fs.existsSync(dir)) return itens;
  const andar = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const abs = path.join(d, e.name);
      if (e.isDirectory()) andar(abs);
      else if (e.isFile() && /^test-.*\.js$/.test(e.name)) {
        itens.push({ rel: path.relative(raiz, abs).split(path.sep).join('/'), src: fs.readFileSync(abs, 'utf8') });
      }
    }
  };
  andar(dir);
  return itens;
}

// ── verificar: puro ──────────────────────────────────────────────────────────
/** Nº da 1ª linha (1-indexed) cujo texto casa `re`, ou 1. */
function linhaDe(src, re) {
  const linhas = src.split('\n');
  for (let i = 0; i < linhas.length; i++) if (re.test(linhas[i])) return i + 1;
  return 1;
}

function verificar(itens, { harnessFecha = false } = {}) {
  const violacoes = [];
  for (const { rel, src } of itens) {
    // Duas leituras, porque as duas regras procuram coisas de naturezas diferentes:
    // a linha de fecho VIVE numa string (preservar strings); `.unref()` é uma
    // CHAMADA, e dentro de string é texto (esvaziar strings).
    const comTexto = semComentarios(src);
    const codigo = codigoNu(src);

    // (a) fecho — próprio, ou delegado ao harness de avaliação que o imprime.
    if (!FECHO_RE.test(comTexto) && !(delegaAoHarnessDeAvaliacao(src) && harnessFecha)) {
      violacoes.push({
        rel,
        linha: src.split('\n').length,
        regra: 'fecho',
        oQue: 'a suíte não imprime a linha de fecho com o total executado',
        oQueFazer: 'acrescente antes do process.exit: console.log(failures === 0 ? `\\nOK — ${passed} caso(s), nenhum falhou.\\n` : `\\n${failures} caso(s) falharam.\\n`)',
      });
    }

    // (b) cão de guarda — só onde há boot assíncrono de serviço.
    // O `.unref()` proibido é o do timer de BOOT (o que corre contra `cds.test`
    // no mesmo `Promise.race`). Um `.unref()` dentro de um caso é legítimo e
    // deliberado — ali o timer não deve mesmo segurar o processo: é o que
    // `test-worker-lifecycle.js:225` e `test-worker-observability.js:348` fazem.
    if (/\bcds\.test\s*\(/.test(codigo)) {
      const linhas = codigo.split('\n');
      const iBoot = linhas.findIndex((l, i) => /\.unref\s*\(\s*\)/.test(l)
        && linhas.slice(Math.max(0, i - 6), i).some((a) => /\bcds\.test\s*\(/.test(a)));
      if (iBoot >= 0) {
        violacoes.push({
          rel,
          linha: iBoot + 1,
          regra: 'cão de guarda',
          oQue: 'o timer de boot usa .unref() — um timer sem referência deixa o processo sair 0 com promessa pendente',
          oQueFazer: 'guarde o timer (let CAO_BOOT = setTimeout(...)) e limpe com clearTimeout(CAO_BOOT) depois do try/catch do boot',
        });
      } else if (!/clearTimeout\s*\(/.test(codigo)) {
        violacoes.push({
          rel,
          linha: linhaDe(src, /\bcds\.test\s*\(/),
          regra: 'cão de guarda',
          oQue: 'boot sob cds.test sem clearTimeout — o timer sem unref seguraria o processo por todo o prazo',
          oQueFazer: 'limpe o timer no caminho de sucesso: clearTimeout(CAO_BOOT) depois do try/catch do boot',
        });
      }
    }
  }
  return violacoes;
}

// ── selfTest: a guarda prova que morde, antes de julgar a árvore ─────────────
function selfTest() {
  const FECHO = 'console.log(`\\nOK — ${passed} caso(s), nenhum falhou.\\n`);';
  const corpus = [
    // positivo 1: limpa — fecha e limpa o timer
    { rel: 'fixture/test-limpa.js', src: `const cds = require('@sap/cds');\nlet CAO_BOOT;\ntry { await cds.test(ROOT); } catch (e) { process.exit(42); }\nclearTimeout(CAO_BOOT);\n${FECHO}\n` },
    // positivo 2: sem fecho
    { rel: 'fixture/test-sem-fecho.js', src: `let CAO_BOOT;\nawait cds.test(ROOT);\nclearTimeout(CAO_BOOT);\nprocess.exit(0);\n` },
    // positivo 3: com unref
    { rel: 'fixture/test-unref.js', src: `await cds.test(ROOT);\nsetTimeout(() => rej(), 90000).unref();\nclearTimeout(CAO_BOOT);\n${FECHO}\n` },
    { rel: 'fixture/test-sem-limpeza.js', src: `await cds.test(ROOT);\nsetTimeout(() => rej(), 90000);\n${FECHO}\n` },
    // controle negativo: menciona unref e o fecho SÓ em comentário/string — não é violação
    { rel: 'fixture/test-comentario.js', src: `// histórico: antes usávamos setTimeout(...).unref() aqui\nconst aviso = "não use .unref() no cão de guarda";\nlet CAO_BOOT;\nawait cds.test(ROOT);\nclearTimeout(CAO_BOOT);\n${FECHO}\n` },
    // controle negativo: suíte de lib, sem cds.test — a regra (b) não se aplica
    { rel: 'fixture/test-lib-pura.js', src: `const assert = require('node:assert');\n${FECHO}\n` },
    // controle negativo: `.unref()` DENTRO de um caso, longe do boot — legítimo e
    // deliberado (molde test-worker-lifecycle.js:225), não pode ser acusado
    {
      rel: 'fixture/test-unref-de-caso.js',
      src: `let CAO_BOOT;\nawait cds.test(ROOT);\nclearTimeout(CAO_BOOT);\n${'// caso\n'.repeat(8)}await new Promise((r) => setTimeout(r, 5000).unref());\n${FECHO}\n`,
    },
    // controle negativo: o fecho do template, `Resultado: N passed, M failed`, é fecho
    { rel: 'fixture/test-fecho-template.js', src: 'console.log(`\\nResultado: ${passed} passed, ${failed} failed`);\n' },
    // controle negativo: suíte de avaliação que delega o fecho ao harness que o imprime
    { rel: 'fixture/test-eval-delega.js', src: "const { avaliar } = require('./support/eval-harness');\navaliar({ capacidade: 'X' });\n" },
    // positivos: a delegação exige os DOIS lados — o harness requerido e o `avaliar` DELE chamado
    { rel: 'fixture/test-eval-so-require.js', src: "const { avaliar } = require('./support/eval-harness');\nconsole.log('não chama');\n" },
    { rel: 'fixture/test-eval-so-avaliar.js', src: "function avaliar() {}\navaliar({ capacidade: 'X' });\n" },
    { rel: 'fixture/test-eval-avaliar-local.js', src: "const { graders } = require('./support/eval-harness');\nconst avaliar = (s) => graders.contem(s, {});\navaliar('y');\n" },
  ];

  const v = verificar(corpus, { harnessFecha: true });
  const por = (rel) => v.filter((x) => x.rel === rel).map((x) => x.regra).sort().join(',');
  const esperado = {
    'fixture/test-limpa.js': '',
    'fixture/test-sem-fecho.js': 'fecho',
    'fixture/test-unref.js': 'cão de guarda',
    'fixture/test-sem-limpeza.js': 'cão de guarda',
    'fixture/test-comentario.js': '',
    'fixture/test-lib-pura.js': '',
    'fixture/test-unref-de-caso.js': '',
    'fixture/test-fecho-template.js': '',
    'fixture/test-eval-delega.js': '',
    'fixture/test-eval-so-require.js': 'fecho',
    'fixture/test-eval-so-avaliar.js': 'fecho',
    'fixture/test-eval-avaliar-local.js': 'fecho',
  };
  const erros = [];
  for (const [rel, esp] of Object.entries(esperado)) {
    const obtido = por(rel);
    if (obtido !== esp) erros.push(`  ${rel}: esperado [${esp || 'limpo'}], obtido [${obtido || 'limpo'}]`);
  }
  // positivo: a mesma delegação, com um harness que NÃO imprime o fecho
  const delegaSemFecho = verificar(corpus.filter((x) => x.rel === 'fixture/test-eval-delega.js'), { harnessFecha: false });
  if (!delegaSemFecho.some((x) => x.regra === 'fecho')) {
    erros.push('  fixture/test-eval-delega.js: a delegação a um harness sem fecho tem de ser acusada');
  }
  if (!v.some((x) => x.rel === 'fixture/test-unref.js' && x.oQue.includes('usa .unref()'))) {
    erros.push('  fixture/test-unref.js: a recusa deve nomear .unref()');
  }
  if (!v.some((x) => x.rel === 'fixture/test-sem-limpeza.js' && x.oQue.includes('sem clearTimeout'))) {
    erros.push('  fixture/test-sem-limpeza.js: a recusa deve nomear clearTimeout');
  }
  if (erros.length) {
    console.error('[check-harness] self-test FALHOU — a guarda não discrimina:');
    for (const e of erros) console.error(e);
    return false;
  }
  const violacoes = Object.values(esperado).filter(Boolean).length + 1;   // + a delegação sem fecho
  const controles = Object.values(esperado).filter((x) => !x).length;
  console.log(`[check-harness] self-test OK — ${corpus.length + 1} fixtures, ${violacoes} violações detectadas e ${controles} controles limpos`);
  return true;
}

// ── main ─────────────────────────────────────────────────────────────────────
function main() {
  if (!selfTest()) return 1;

  const itens = coletar(ROOT);
  if (itens.length < PISO_SUITES) {
    console.error(`[check-harness] corpus vazio ou incompleto: ${itens.length} suíte(s) em ${path.join(ROOT, 'test')}, piso ${PISO_SUITES}.`);
    console.error('  Guarda que não encontra o que julgar não é guarda — confira a raiz passada em argv[2].');
    return 1;
  }

  const harness = lerHarness(ROOT);
  const harnessFecha = harness !== null && FECHO_RE.test(semComentarios(harness));
  const violacoes = verificar(itens, { harnessFecha });
  if (violacoes.length === 0) {
    console.log(`[check-harness] OK — ${itens.length} suíte(s): todas fecham, e todo boot cds.test tem cão de guarda que segura o processo.`);
    return 0;
  }

  console.error(`[check-harness] ${violacoes.length} violação(ões) em ${itens.length} suíte(s):`);
  for (const v of violacoes) console.error(`  ${v.rel}:${v.linha}: ${v.oQue} — ${v.oQueFazer}`);
  return 1;
}

process.exit(main());
