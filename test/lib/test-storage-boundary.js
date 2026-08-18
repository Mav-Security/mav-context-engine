#!/usr/bin/env node
'use strict';

// TC-GC-5 — a fronteira do Object Store deixa de ser checklist e passa a ser
// teste.
//
// O bucket é ÚNICO do provider e fica FORA do container HDI (ADR-0008/0014):
// não existe isolamento FÍSICO entre tenants ali. O que separa o dado de um
// cliente do de outro é o prefixo por tenant que `keyFor` monta — e isso só
// vale enquanto **um único arquivo** falar com o SDK. Um segundo call site é
// um segundo lugar onde o prefixo pode ser esquecido, e o defeito não aparece
// em teste funcional nenhum: as operações continuam funcionando, lendo e
// apagando o objeto errado.
//
// A regra já estava escrita, como grep, dentro do comentário de
// `srv/lib/tenant-storage.js:10-12`. Comentário não roda. Isto roda.
//
// O comentário casa DE PROPÓSITO: um comentário que ensina a chamar o SDK fora
// da fronteira já é drift — a próxima pessoa copia o exemplo. Exceção legítima
// futura entra na allowlist nomeada, e o diff a mostra.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

/** Os 4 tokens do checklist da F6 (tenant-storage.js:10-12). */
const TOKENS = /@aws-sdk|S3Client|putObject|getSignedUrl/;

/** Único arquivo autorizado a falar com o SDK do bucket. */
const BOUNDARY = 'srv/lib/tenant-storage.js';

/** Exceções: caminho → justificativa. Nasce VAZIA (P5). */
const FILE_ALLOWLIST = Object.freeze({});

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

/**
 * @param {{path: string, content: string}[]} files corpus injetável
 * @returns {string[]} violações no formato `arquivo:linha: motivo`
 */
function scanBoundary(files) {
  return files
    .filter((f) => f.path !== BOUNDARY && !FILE_ALLOWLIST[f.path])
    .flatMap((f) => f.content.split(/\r?\n/)
      .map((linha, i) => (TOKENS.test(linha)
        ? `${f.path}:${i + 1}: fala com o SDK do bucket fora do ponto único (ADR-0008) — `
          + `roteie por srv/lib/tenant-storage.js, que monta a chave com o prefixo do tenant`
        : null))
      .filter(Boolean));
}

/** Lê `srv/**\/*.js` no formato do corpus, com caminho relativo em "/". */
function readSrv() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.isFile() && p.endsWith('.js')) {
        out.push({ path: path.relative(ROOT, p).split(path.sep).join('/'), content: fs.readFileSync(p, 'utf8') });
      }
    }
  })(path.join(ROOT, 'srv'));
  return out;
}

console.log('\n── TC-GC-5: fronteira única do SDK do Object Store (ADR-0008) ──');

const corpus = readSrv();
const violacoes = scanBoundary(corpus);
console.log(`     ${corpus.length} arquivos de srv/ varridos · fronteira: ${BOUNDARY}`);

check('nenhum arquivo de srv/ fala com o SDK do bucket fora da fronteira', () => {
  assert.deepStrictEqual(violacoes, [],
    `o isolamento por prefixo depende de um único call site:\n  - ${violacoes.join('\n  - ')}`);
});

check('anti-vacuidade: a fronteira existe E realmente usa o SDK', () => {
  // Sem isto, mover/renomear `tenant-storage.js` deixaria o teste verde
  // apontando para o nada — o pior desfecho possível para um guard.
  const b = corpus.find((f) => f.path === BOUNDARY);
  assert.ok(b, `${BOUNDARY} não existe — a fronteira mudou de lugar e este guard está órfão`);
  const hits = b.content.split(/\r?\n/).filter((l) => TOKENS.test(l)).length;
  assert.ok(hits >= 4, `a fronteira cita os tokens do SDK em ${hits} linhas — esperado ≥4; ela ainda fala com o bucket?`);
});

check('anti-vacuidade: o corpus varrido não veio vazio', () => {
  assert.ok(corpus.length >= 20, `só ${corpus.length} arquivos em srv/ — a varredura leu o nada`);
});

check('DISCRIMINADOR: uso do SDK fora da fronteira é acusado com arquivo:linha', () => {
  const sintetico = [
    { path: 'srv/lib/job-queue.js', content: "'use strict';\nconst { S3Client } = require('@aws-sdk/client-s3');\n" },
    { path: 'srv/worker/loop.js', content: 'const url = await getSignedUrl(cli, cmd);\n' },
    { path: BOUNDARY, content: "const { S3Client } = require('@aws-sdk/client-s3');\n" },
  ];
  const v = scanBoundary(sintetico);
  // Uma violação por LINHA, não por token: a linha do require casa `S3Client`
  // E `@aws-sdk` e ainda assim é um único ponto a corrigir.
  assert.strictEqual(v.length, 2, `esperava 1 violação por linha infratora (2 linhas ao todo), veio ${v.length}: ${v}`);
  assert.ok(v.some((x) => x.startsWith('srv/lib/job-queue.js:2:')), `não apontou arquivo:linha do require: ${v}`);
  assert.ok(v.some((x) => x.startsWith('srv/worker/loop.js:1:')), `não apontou o getSignedUrl: ${v}`);
  assert.ok(!v.some((x) => x.startsWith(BOUNDARY)), 'acusou a própria fronteira');
});

check('DISCRIMINADOR: comentário que ensina o padrão proibido TAMBÉM é acusado', () => {
  const v = scanBoundary([{ path: 'srv/lib/qualquer.js', content: '// exemplo: chame putObject direto aqui\n' }]);
  assert.strictEqual(v.length, 1, 'comentário com o token deveria casar — ele é o molde que a próxima pessoa copia');
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
