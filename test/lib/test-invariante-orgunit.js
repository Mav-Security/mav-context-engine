/**
 * Invariante 8 do AGENTS.md, executável: nenhum vestígio de OrgUnit no modelo
 * ou nos serviços.
 *
 * O modelo é de matrizes, sem hierarquia organizacional (ADR-0024) — o
 * container HDI é a fronteira de tenant (ADR-0014). A regra existia só em
 * prosa ("`grep -rniE orgunit db/ srv/` deve permanecer em 0"), e prosa não
 * segura reincidência: um campo `orgUnitId` herdado do produto anterior
 * entraria com a suíte verde. Esta suíte faz o grep pelo agente, em todo
 * `npm test` e no CI, e nomeia arquivo:linha do que encontrar.
 *
 * Contrato de saída (scripts/run-all-tests.js): 0 = PASS, 1 = FAIL. Não há
 * pré-condição a faltar (só lê arquivos), então nunca SKIP.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['db', 'srv'];
const EXT = new Set(['.cds', '.js', '.json', '.csv']);
const PADRAO = /orgunit/i;

const achados = [];

function varrer(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { varrer(p); continue; }
    if (!EXT.has(path.extname(e.name))) continue;
    fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((linha, i) => {
      if (PADRAO.test(linha)) {
        achados.push(`${path.relative(ROOT, p).replace(/\\/g, '/')}:${i + 1}  ${linha.trim().slice(0, 90)}`);
      }
    });
  }
}

for (const d of DIRS) {
  const abs = path.join(ROOT, d);
  if (fs.existsSync(abs)) varrer(abs);
}

console.log('\n── test-invariante-orgunit ──');
// Esta suíte é um scanner: o "caso" é um diretório varrido. O piso existe para
// que uma varredura que não alcançou nada não passe por invariante mantida.
const varridos = DIRS.filter((d) => fs.existsSync(path.join(ROOT, d)));
if (varridos.length !== DIRS.length) {
  console.log(`  FAIL  varredura incompleta: ${varridos.length} de ${DIRS.length} diretório(s) existem — ${DIRS.filter((d) => !varridos.includes(d)).join(', ')} não foram varridos`);
  console.log(`\n1 caso(s) falharam.\n`);
  process.exit(1);
}
if (achados.length) {
  console.log(`  FAIL  ${achados.length} ocorrência(s) de "orgunit" em ${DIRS.join('/')} — o modelo é de matrizes, sem hierarquia (AGENTS.md invariante 8, ADR-0024):`);
  for (const a of achados) console.log('        ' + a);
  console.log(`\n1 caso(s) falharam.\n`);
  process.exit(1);
}
console.log(`    ok  nenhuma ocorrência de "orgunit" em ${DIRS.join(', ')}`);
console.log('  OK — invariante 8 mantido.');
console.log(`\nOK — ${varridos.length} caso(s), nenhum falhou.\n`);
