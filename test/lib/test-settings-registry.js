#!/usr/bin/env node
'use strict';

// TC-F1-5 — unit do registry fechado de TenantSettings (contrato 0/42/FAIL; node puro).

const assert = require('node:assert');
const { isKnownParam, validateSetting, defaultsForTier } = require('../../srv/lib/tenant-settings-registry.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

check('knob fora do registry é recusado', () => {
  assert.strictEqual(isKnownParam('NOME_INVENTADO'), false);
  assert.throws(() => validateSetting('NOME_INVENTADO', '1'), /fora do registry/);
});

check('PURGE_GRACE_DAYS: faixa validada', () => {
  assert.strictEqual(validateSetting('PURGE_GRACE_DAYS', '0'), '0');
  assert.strictEqual(validateSetting('PURGE_GRACE_DAYS', 30), '30');
  assert.throws(() => validateSetting('PURGE_GRACE_DAYS', '-1'), /faixa/);
  assert.throws(() => validateSetting('PURGE_GRACE_DAYS', '9999'), /faixa/);
  assert.throws(() => validateSetting('PURGE_GRACE_DAYS', 'abc'), /faixa/);
});

check('defaults do tier FREE cobrem todos os knobs do registry', () => {
  const d = defaultsForTier('FREE');
  assert.strictEqual(d.PURGE_GRACE_DAYS, '30');
  assert.strictEqual(d.MAX_SOURCES, '1');
  assert.strictEqual(d.MIN_SCAN_MINUTES, '60');
});

check('tier STANDARD sobrepõe onde declarado', () => {
  const d = defaultsForTier('STANDARD');
  assert.strictEqual(d.MAX_SOURCES, '10');
  assert.strictEqual(d.MIN_SCAN_MINUTES, '15');
  assert.strictEqual(d.PURGE_GRACE_DAYS, '30');
});

check('tier desconhecido é recusado', () => {
  assert.throws(() => defaultsForTier('GOLD'), /desconhecido/);
});

process.exit(failures === 0 ? 0 : 1);
