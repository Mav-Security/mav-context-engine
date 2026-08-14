#!/usr/bin/env node
'use strict';

// TC-F1-5 — unit do registry fechado de TenantSettings (contrato 0/42/FAIL; node puro).

const assert = require('node:assert');
const { isKnownParam, validateSetting, defaultsForTier, clampSetting } = require('../../srv/lib/tenant-settings-registry.js');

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

// ── Knobs de retenção + clamp de LEITURA (PLAN_CTX_RETENCAO_DADOS) ──────────

check('knobs de retenção: faixas validadas na escrita', () => {
  assert.strictEqual(validateSetting('RETENTION_JOBS_DAYS', '7'), '7');
  assert.strictEqual(validateSetting('RETENTION_JOBS_DAYS', 365), '365');
  assert.throws(() => validateSetting('RETENTION_JOBS_DAYS', '6'), /faixa/);
  assert.throws(() => validateSetting('RETENTION_FINDINGS_DAYS', '29'), /faixa/);
  assert.throws(() => validateSetting('RETENTION_NOTIFICATIONS_DAYS', '731'), /faixa/);
  // EVENTS aceita 0 (desligado) por faixa — a semântica está no clamp.
  assert.strictEqual(validateSetting('RETENTION_EVENTS_DAYS', '0'), '0');
});

check('defaults por tier incluem os knobs de retenção', () => {
  const free = defaultsForTier('FREE');
  assert.strictEqual(free.RETENTION_JOBS_DAYS, '30');
  assert.strictEqual(free.RETENTION_FINDINGS_DAYS, '180');
  assert.strictEqual(free.RETENTION_EVENTS_DAYS, '0', 'EVENTS nasce DESLIGADO (gate F6b)');
  const std = defaultsForTier('STANDARD');
  assert.strictEqual(std.RETENTION_FINDINGS_DAYS, '365');
  assert.strictEqual(std.RETENTION_NOTIFICATIONS_DAYS, '365');
  assert.strictEqual(std.RETENTION_JOBS_DAYS, '30', 'sem override no tier → default do registry');
});

check('clampSetting: valor fora da faixa é CLAMPADO (não desliga a retenção)', () => {
  const warns = [];
  const logger = { warn: (m) => warns.push(String(m)) };
  // É este o caso que motiva o clamp: '999999' gravado por fora viraria
  // "retenção praticamente desligada" se a leitura confiasse no dado.
  assert.strictEqual(clampSetting('RETENTION_JOBS_DAYS', '999999', 'FREE', logger), 365);
  assert.strictEqual(clampSetting('RETENTION_JOBS_DAYS', '1', 'FREE', logger), 7);
  assert.strictEqual(warns.length, 2, 'clamp sem WARN é clamp invisível');
  assert.ok(/acima do teto/.test(warns[0]) && /abaixo do piso/.test(warns[1]));
});

check('clampSetting: ausente/não-numérico cai no default do TIER', () => {
  assert.strictEqual(clampSetting('RETENTION_FINDINGS_DAYS', undefined, 'FREE'), 180);
  assert.strictEqual(clampSetting('RETENTION_FINDINGS_DAYS', '', 'FREE'), 180);
  assert.strictEqual(clampSetting('RETENTION_FINDINGS_DAYS', 'abc', 'FREE'), 180);
  assert.strictEqual(clampSetting('RETENTION_FINDINGS_DAYS', undefined, 'STANDARD'), 365);
});

check('clampSetting: tier desconhecido vira FREE com WARN — NUNCA throw', () => {
  const warns = [];
  const logger = { warn: (m) => warns.push(String(m)) };
  // defaultsForTier LANÇA para tier desconhecido; a coluna PLAN da plataforma é
  // String(20) livre. Se o clamp não normalizasse, um plan='TRIAL' derrubaria a
  // política e desligaria a retenção em silêncio.
  assert.strictEqual(clampSetting('RETENTION_JOBS_DAYS', undefined, 'TRIAL', logger), 30);
  assert.ok(/tier desconhecido/.test(warns[0]), `WARN ausente: ${warns.join('|')}`);
});

check('clampSetting: 0 desliga só onde zeroDisables; piso de "ligado" é floorWhenOn', () => {
  assert.strictEqual(clampSetting('RETENTION_EVENTS_DAYS', '0', 'FREE'), 0, '0 = desligado (gate F6b)');
  assert.strictEqual(clampSetting('RETENTION_EVENTS_DAYS', '5', 'FREE'), 30, 'ligado abaixo do piso → floorWhenOn');
  assert.strictEqual(clampSetting('RETENTION_EVENTS_DAYS', '45', 'FREE'), 45);
  // Sem zeroDisables, 0 é só "abaixo do piso".
  assert.strictEqual(clampSetting('RETENTION_JOBS_DAYS', '0', 'FREE'), 7);
});

check('clampSetting: knob fora do registry é bug de call site → throw', () => {
  assert.throws(() => clampSetting('NOME_INVENTADO', '1', 'FREE'), /fora do registry/);
});

process.exit(failures === 0 ? 0 : 1);
