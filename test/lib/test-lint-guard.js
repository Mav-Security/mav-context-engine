#!/usr/bin/env node
'use strict';

// TC-QE-3/4/6 — guard-do-guard do lint (PROMPT_CTX_QUALIDADE_ESTATICA).
//
// Prova por mutação que o portão `npm run lint` NÃO é vácuo: um `no-undef`
// plantado (a classe do bug do `iss`) e um `console.*` plantado em srv/ têm de
// derrubar o ESLint — e o MESMO console em scripts//test/ não pode acusar,
// senão o lint viraria ruído no canal de saída do contrato 0/42/FAIL.
// Fixtures via --stdin/--stdin-filename: caminho VIRTUAL com forward slashes;
// nada é gravado na árvore. Exit 1 do ESLint = lint; exit 2 = config quebrada
// — por isso toda asserção exige status != 0 E o NOME da regra no stdout.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const ROOT = path.resolve(__dirname, '../..');

// SKIP de AMBIENTE (nunca defeito): sem a devDependency instalada não há o que
// provar — contrato do runner (scripts/run-all-tests.js): exit 42 + linha SKIP.
//
// O bin NÃO é resolvível por subpath: o `exports` do eslint@10 publica só
// `.`, `./config`, `./package.json`, `./rules` e `./universal` — pedir
// 'eslint/bin/eslint.js' dá ERR_PACKAGE_PATH_NOT_EXPORTED mesmo com o pacote
// instalado (medido em 2026-08-14). Resolver assim daria SKIP FALSO no CI e o
// portão ficaria sem prova. O caminho do binário vem do manifesto do pacote.
let eslintBin;
try {
  const pkgPath = require.resolve('eslint/package.json', { paths: [ROOT] });
  const binRel = require(pkgPath).bin?.eslint ?? './bin/eslint.js';
  eslintBin = path.resolve(path.dirname(pkgPath), binRel);
  if (!fs.existsSync(eslintBin)) throw new Error(`binário ausente em ${eslintBin}`);
} catch {
  console.log('SKIP: eslint não instalado (npm install)');
  process.exit(42);
}

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}: ${e.message}`); }
}

function lintStdin(input, virtualFilename) {
  return spawnSync(process.execPath, [eslintBin, '--stdin', '--stdin-filename', virtualFilename, '--no-color'],
    { cwd: ROOT, input, encoding: 'utf8' });
}

(async () => {
  await check('TC-QE-3: no-undef plantado em srv/** derruba o lint (classe do bug do iss)', async () => {
    const r = lintStdin(`'use strict';\n(function () { return iss; })();\n`, 'srv/lib/__fixture__.js');
    assert.notStrictEqual(r.status, 0, `esperava exit != 0, veio ${r.status}\n${r.stdout}`);
    assert.ok(/no-undef/.test(r.stdout), `saída não nomeia no-undef:\n${r.stdout}\n${r.stderr}`);
  });

  // Método a método E metade a metade do glob — não só `console.log` em `srv/lib/`.
  // Duas regressões silenciosas que a fixture única não pegava (revisão adversarial
  // de 2026-08-14): (a) afrouxar para `['error', { allow: ['warn','error'] }]` — a
  // forma canônica de suavizar a regra — devolveria os 5 `console.warn` que esta
  // entrega removeu de destinations.js, com o portão exit 0; (b) estreitar o glob
  // para `srv/lib/**` (ou apagar `mtx/sidecar/**`) deixaria srv/service.js e o
  // sidecar inteiro de fora, com `no-console` caindo para o 'warn' GLOBAL do bloco
  // `defaults` do cds.recommended — meia-regra, portão verde. Por isso a asserção
  // exige a palavra `error` na saída, não apenas o nome da regra.
  await check('TC-QE-4a: TODO console.* é ERRO em srv/** E em mtx/sidecar/** (allowlist vazia)', async () => {
    for (const virtual of ['srv/lib/__fixture__.js', 'srv/__fixture__.js', 'mtx/sidecar/__fixture__.js']) {
      for (const m of ['log', 'warn', 'error', 'info', 'debug', 'trace']) {
        const r = lintStdin(`'use strict';\nconsole.${m}('x');\n`, virtual);
        assert.notStrictEqual(r.status, 0, `${virtual} console.${m}: esperava exit != 0, veio ${r.status}\n${r.stdout}`);
        assert.ok(/error\s+Unexpected console statement/.test(r.stdout),
          `${virtual} console.${m}: no-console não está em ERROR (caiu no 'warn' global do CAP?):\n${r.stdout}\n${r.stderr}`);
      }
    }
  });

  await check('TC-QE-4b: o MESMO console em scripts/ e test/ NÃO acusa (nem warning)', async () => {
    for (const virtual of ['scripts/__fixture__.js', 'test/lib/__fixture__.js']) {
      const r = lintStdin(`'use strict';\nconsole.log('x');\n`, virtual);
      assert.strictEqual(r.status, 0, `${virtual}: esperava exit 0, veio ${r.status}\n${r.stdout}`);
      assert.ok(!/no-console/.test(r.stdout), `${virtual}: no-console vazou (a camada off não pegou):\n${r.stdout}`);
    }
  });

  await check('TC-QE-6: a árvore atual passa limpa (npm run lint espelhado)', async () => {
    const r = spawnSync(process.execPath, [eslintBin, '.'], { cwd: ROOT, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, `eslint . saiu ${r.status}:\n${r.stdout}\n${r.stderr}`);
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.log(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
