#!/usr/bin/env node
'use strict';

// TC-F1-6 — unit de deriveTenantIdentifiers (contrato 0/42/FAIL; node puro).

const assert = require('node:assert');
const { deriveTenantIdentifiers, assertStoragePrefix, PREFIX_RE } = require('../../srv/lib/tenant-identifiers.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

check('prefixo estável t_<16hex> para zid conhecido', () => {
  const { storagePrefix } = deriveTenantIdentifiers('85ff9c61-55c3-4ce7-9ba3-adc5fa77aff7');
  assert.match(storagePrefix, PREFIX_RE);
});

check('determinístico: mesma entrada ⇒ mesma saída', () => {
  const a = deriveTenantIdentifiers('tenant-x').storagePrefix;
  const b = deriveTenantIdentifiers('tenant-x').storagePrefix;
  assert.strictEqual(a, b);
});

check('entradas distintas ⇒ prefixos distintos', () => {
  const a = deriveTenantIdentifiers('tenant-x').storagePrefix;
  const b = deriveTenantIdentifiers('tenant-y').storagePrefix;
  assert.notStrictEqual(a, b);
});

check('zid vazio/não-string é recusado', () => {
  assert.throws(() => deriveTenantIdentifiers(''), /obrigatório/);
  assert.throws(() => deriveTenantIdentifiers(null), /obrigatório/);
});

check('assertStoragePrefix recusa formato inválido', () => {
  assert.throws(() => assertStoragePrefix('t_XYZ'), /inválido/);
  assert.throws(() => assertStoragePrefix('exports/t_0123456789abcdef'), /inválido/);
  assertStoragePrefix('t_0123456789abcdef');
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
