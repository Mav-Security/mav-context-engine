#!/usr/bin/env node
'use strict';

// TC-F1-5 + TC-ADM-3a/4a — unit do registry fechado de TenantSettings
// (contrato 0/42/FAIL; node puro). Os casos TC-ADM cobrem a dimensão
// `clientWritable` (ADMIN_CONSUMO §3.3) e a faixa do teto de crédito.

const assert = require('node:assert');
const { REGISTRY, isKnownParam, isClientWritable, validateSetting, defaultsForTier, clampSetting } = require('../../srv/lib/tenant-settings-registry.js');

let failures = 0;
let executados = 0;
function check(name, fn) {
  executados++;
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

// ── ADMIN_CONSUMO: allowlist `clientWritable` + faixa do teto (PLAN §3.3/§5.1) ──

check('TC-ADM-3a: allowlist clientWritable = SÓ os dois tetos do cliente — iteração do registry INTEIRO', () => {
  // A allowlist é a LISTA FECHADA dos knobs que são ALÇADA DO CLIENTE:
  // CREDIT_MONTHLY_CAP (ADMIN_CONSUMO §3.3) e AI_MONTHLY_TOKEN_CAP (coerência
  // A×B da revisão adversarial de 2026-09-02 — o 429 de teto manda ajustar a
  // chave, então a superfície de escrita TEM de aceitá-la). Retenções/arquivo/
  // cotas continuam do operador/tier.
  const ALLOWLIST = ['AI_MONTHLY_TOKEN_CAP', 'CREDIT_MONTHLY_CAP'];
  const chaves = Object.keys(REGISTRY);
  // Anti-vacuidade: se o registry encolher, a iteração abaixo deixa de provar
  // "nenhuma outra chave é writable" — o caso tem de acusar, não passar vazio.
  assert.ok(chaves.length >= 10, `registry com só ${chaves.length} chaves (< 10) — iteração sem massa não discrimina`);
  const writables = chaves.filter((k) => isClientWritable(k)).sort();
  assert.deepStrictEqual(writables, ALLOWLIST,
    `allowlist são os dois tetos do cliente — veio ${JSON.stringify(writables)}`);
  for (const k of chaves) {
    assert.strictEqual(isClientWritable(k), ALLOWLIST.includes(k),
      `isClientWritable('${k}') diverge da spec do registry`);
  }
  // Fora do registry nunca é writable (e nunca lança — helper de guarda).
  assert.strictEqual(isClientWritable('NOME_INVENTADO'), false);
  assert.strictEqual(isClientWritable(undefined), false);
});

check('TC-ADM-4a: CREDIT_MONTHLY_CAP — faixa 0..1000000 validada na escrita (a base do 400 da action)', () => {
  assert.strictEqual(validateSetting('CREDIT_MONTHLY_CAP', '0'), '0', '0 = sem teto adicional (zeroDisables)');
  assert.strictEqual(validateSetting('CREDIT_MONTHLY_CAP', '500'), '500');
  assert.strictEqual(validateSetting('CREDIT_MONTHLY_CAP', 1000000), '1000000', 'fronteira superior é INCLUSIVA');
  assert.throws(() => validateSetting('CREDIT_MONTHLY_CAP', '-1'), /faixa \[0\.\.1000000\]/);
  assert.throws(() => validateSetting('CREDIT_MONTHLY_CAP', '1000001'), /faixa \[0\.\.1000000\]/);
  assert.throws(() => validateSetting('CREDIT_MONTHLY_CAP', '12.5'), /faixa/, 'fração não é int');
  assert.throws(() => validateSetting('CREDIT_MONTHLY_CAP', 'abc'), /faixa/);
  // A 10ª chave (AI_MONTHLY_TOKEN_CAP, IA-F0) tem faixa própria e NÃO é writable.
  assert.strictEqual(validateSetting('AI_MONTHLY_TOKEN_CAP', '0'), '0');
  assert.throws(() => validateSetting('AI_MONTHLY_TOKEN_CAP', '100000001'), /faixa/);
});

// Anti-vacuidade da suíte: caso removido/engolido tem de derrubar o exit code.
const CASOS_ESPERADOS = 14;
if (executados !== CASOS_ESPERADOS) {
  failures++;
  console.error(`FAIL  anti-vacuidade: ${executados} caso(s) executados, esperados ${CASOS_ESPERADOS}`);
}
console.log(failures === 0 ? `\nOK — ${executados} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
