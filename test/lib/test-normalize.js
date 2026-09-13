#!/usr/bin/env node
'use strict';

// TC-F4-1 — units do Normalize: vocabulário canônico sobre registros REAIS.
// A fixture reproduz byte a byte a ESTRUTURA medida na probe da ETAPA 0.4
// (387 registros, us10-001, 2026-08-08), com identificadores mascarados.
// Também é aqui que o pack `btp-audit-baseline` é conferido contra a tabela
// canônica: eventType que nenhuma fonte emite é DEFEITO DO PACK (PLAN §4.3).

const assert = require('node:assert');
const {
  normalize, CANONICAL_TABLE, stableStringify,
} = require('../../srv/connectors/normalize.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── Fixture: shapes REAIS da probe (mascarados) ─────────────────────

/** audit.configuration — rolecollection2role, crudType CREATE (medido). */
const RAW_CONFIG_ROLECOLLECTION = {
  message_uuid: '95c6a515-b676-4e5c-b2d2-000000000001',
  time: '2026-08-07T14:01:05.864Z',
  tenant: 'tenant-uuid', org_id: 'org-uuid', space_id: '',
  app_or_service_id: 'xsuaa', als_service_id: 'auditlog', format_version: '2.2',
  user: 'client/hcp_onboarding', category: 'audit.configuration',
  message: JSON.stringify({
    uuid: '95c6a515-b676-4e5c-b2d2-000000000001',
    user: 'client/hcp_onboarding', time: '2026-08-07T14:01:05.864929Z', id: 'id-uuid',
    success: true,
    object: { type: 'xsrolecollection2role', id: { tableName: 'xsrolecollection2role', crudType: 'CREATE', rolecollection_name: 'Subaccount Administrator' } },
    attributes: [{ name: 'operation', old: '', new: 'CREATE' }],
    status: 'END', category: 'audit.configuration', tenant: 'tenant-uuid', customDetails: {},
  }),
};

/** audit.configuration — users, crudType UPDATE (medido). */
const RAW_CONFIG_USER = {
  ...RAW_CONFIG_ROLECOLLECTION,
  message_uuid: '95c6a515-b676-4e5c-b2d2-000000000002',
  user: 'sb-ut-clone_b6267',
  message: JSON.stringify({
    uuid: '95c6a515-b676-4e5c-b2d2-000000000002', user: 'sb-ut-clone_b6267',
    time: '2026-08-07T14:17:13.207Z', id: 'id2', success: true,
    object: { type: 'users', id: { tableName: 'users', crudType: 'UPDATE' } },
    attributes: [{ name: 'operation', old: '', new: 'UPDATE' }],
    status: 'END', category: 'audit.configuration', tenant: 'tenant-uuid', customDetails: {},
  }),
};

/** audit.security-events — IdentityProviderCreatedEvent (medido). */
const RAW_SECURITY_IDP = {
  message_uuid: '95c6a515-b676-4e5c-b2d2-000000000003',
  time: '2026-08-07T14:00:48.768Z',
  tenant: 'tenant-uuid', org_id: '', space_id: '',
  app_or_service_id: 'xsuaa', als_service_id: 'auditlog', format_version: '2.2',
  user: 'admin', category: 'audit.security-events',
  message: JSON.stringify({
    uuid: '95c6a515-b676-4e5c-b2d2-000000000003', user: 'admin',
    time: '2026-08-07T14:00:48.768670121Z', ip: '10.36.195.10',
    data: JSON.stringify({
      version: '1.0', user: 'admin', origin: 'admin', level: 'INFO',
      msgId: 'msg-uuid', msgNo: 1,
      message: "IdentityProviderCreatedEvent ('id=x; type=uaa'): principal=IdentityProvider{...}",
      correlationId: 'corr-uuid',
    }),
    attributes: [], id: 'id3', category: 'audit.security-events', tenant: 'tenant-uuid', customDetails: {},
  }),
};

/** Falha de autenticação — nome de evento do contrato XSUAA (sem ocorrência na
 *  janela da probe; padrão sintético sobre o MESMO shape medido). */
const RAW_SECURITY_AUTH_FAIL = {
  ...RAW_SECURITY_IDP,
  message_uuid: '95c6a515-b676-4e5c-b2d2-000000000004',
  message: JSON.stringify({
    uuid: '95c6a515-b676-4e5c-b2d2-000000000004', user: 'atacante@example',
    time: '2026-08-07T15:00:00.000Z', ip: '203.0.113.9',
    data: JSON.stringify({
      version: '1.0', user: 'atacante@example', origin: 'ldap', level: 'WARN',
      msgId: 'm', msgNo: 2,
      message: "UserAuthenticationFailureEvent ('user=atacante@example'): principal=...",
      correlationId: 'c',
    }),
    attributes: [], id: 'id4', category: 'audit.security-events', tenant: 'tenant-uuid', customDetails: {},
  }),
};

// ── Casos ───────────────────────────────────────────────────────────

check('TC-F4-1: configuration/rolecollection CREATE → rolecollection.created', () => {
  const e = normalize('AUDITLOG', RAW_CONFIG_ROLECOLLECTION);
  assert.strictEqual(e.eventType, 'rolecollection.created');
  assert.strictEqual(e.actorId, 'client/hcp_onboarding');
  assert.strictEqual(e.nativeEventId, RAW_CONFIG_ROLECOLLECTION.message_uuid);
  const n = JSON.parse(e.normalized);
  assert.strictEqual(n.objectType, 'xsrolecollection2role');
  assert.strictEqual(n.crudType, 'CREATE');
  assert.strictEqual(n.category, 'audit.configuration');
});

check('TC-F4-1: configuration/users UPDATE → user.updated', () => {
  const e = normalize('AUDITLOG', RAW_CONFIG_USER);
  assert.strictEqual(e.eventType, 'user.updated');
});

check('TC-F4-1: security-events IdentityProviderCreatedEvent → trust.created (MEDIDO)', () => {
  const e = normalize('AUDITLOG', RAW_SECURITY_IDP);
  assert.strictEqual(e.eventType, 'trust.created');
  const n = JSON.parse(e.normalized);
  assert.strictEqual(n.eventName, 'IdentityProviderCreatedEvent');
  assert.strictEqual(n.ip, '10.36.195.10');
});

check('TC-F4-1: UserAuthenticationFailureEvent → authentication.failed (pack baseline)', () => {
  const e = normalize('AUDITLOG', RAW_SECURITY_AUTH_FAIL);
  assert.strictEqual(e.eventType, 'authentication.failed');
});

check('TC-F4-1: fallbacks determinísticos, nunca tipo inventado', () => {
  const unknownConfig = { ...RAW_CONFIG_USER, message: JSON.stringify({ object: { type: 'coisa-nova' }, attributes: [] }) };
  assert.strictEqual(normalize('AUDITLOG', unknownConfig).eventType, 'configuration.changed');
  const unknownSec = { ...RAW_SECURITY_IDP, message: JSON.stringify({ data: JSON.stringify({ message: 'EventoDesconhecidoEvent (x)' }) }) };
  assert.strictEqual(normalize('AUDITLOG', unknownSec).eventType, 'security.event');
  const da = { ...RAW_CONFIG_USER, category: 'audit.data-access' };
  assert.strictEqual(normalize('AUDITLOG', da).eventType, 'data-access.read');
  const alien = { ...RAW_CONFIG_USER, category: 'audit.esquisita' };
  assert.strictEqual(normalize('AUDITLOG', alien).eventType, 'audit.esquisita');
});

check('TC-F4-1: message não-JSON não derruba — cai no fallback da categoria', () => {
  const broken = { ...RAW_CONFIG_USER, message: 'não sou json {' };
  assert.strictEqual(normalize('AUDITLOG', broken).eventType, 'configuration.changed');
});

check('TC-F4-1: payloadHash estável por CONTEÚDO (ordem de chave não muda o hash)', () => {
  const a = normalize('AUDITLOG', RAW_CONFIG_USER).payloadHash;
  const reordered = JSON.parse(JSON.stringify(RAW_CONFIG_USER));
  const b = normalize('AUDITLOG', Object.fromEntries(Object.entries(reordered).reverse())).payloadHash;
  assert.strictEqual(a, b, 'hash mudou com a ordem das chaves — dedupe estrutural quebraria');
  const changed = normalize('AUDITLOG', { ...RAW_CONFIG_USER, user: 'outro' }).payloadHash;
  assert.notStrictEqual(a, changed, 'conteúdo diferente TEM de mudar o hash');
});

check('TC-F4-1: connectorType sem mapper → ingest_unknown_connector (nunca meio certo)', () => {
  assert.throws(() => normalize('S4_PRIVATE', RAW_CONFIG_USER), (e) => e.code === 'ingest_unknown_connector');
  assert.throws(() => normalize(undefined, RAW_CONFIG_USER), (e) => e.code === 'ingest_unknown_connector');
});

check('TC-F4-1: stableStringify — recursivo, arrays preservam ordem', () => {
  assert.strictEqual(stableStringify({ b: 1, a: { d: 2, c: [3, { z: 1, y: 2 }] } }),
    '{"a":{"c":[3,{"y":2,"z":1}],"d":2},"b":1}');
});

// ── Conferência do pack contra o vocabulário (PLAN §4.3) ────────────

check('PACK×TABELA: toda regra do btp-audit-baseline casa tipo que o mapper emite', () => {
  const pack = require('../../srv/packs/btp-audit-baseline.v1.json');
  const emitted = [
    ...CANONICAL_TABLE['audit.configuration'].types,
    ...CANONICAL_TABLE['audit.security-events'].types,
    CANONICAL_TABLE['audit.configuration'].fallback,
    CANONICAL_TABLE['audit.security-events'].fallback,
  ];
  for (const rule of pack.rules) {
    assert.strictEqual(rule.field, 'eventType', `regra '${rule.name}' não casa eventType`);
    if (rule.operator === 'EQ') {
      assert.ok(emitted.includes(rule.value), `EQ '${rule.value}' (${rule.name}) não é emitido por nenhum mapper`);
    } else if (rule.operator === 'IN_LIST') {
      for (const v of rule.value) assert.ok(emitted.includes(v), `IN_LIST '${v}' (${rule.name}) não é emitido`);
    } else if (rule.operator === 'CONTAINS') {
      assert.ok(emitted.some((t) => t.includes(rule.value)), `CONTAINS '${rule.value}' (${rule.name}) não casa nenhum tipo emitido`);
    }
  }
});

// ══ ONDA 3.1 — o instante ausente, MEDIDO (A14) ══════════════════════════
//
// A correção que o A14 pede — recusar o evento sem instante na porta — NÃO foi
// aplicada, e este caso registra por quê, com número: dos 55 payloads de
// referência do audit log (`test/fixtures/auditlog-payloads-referencia.json`,
// recortados cerca a cerca do catálogo real), **16 não trazem `time`**. Recusar
// na porta descartaria 29% deles, e descarte de evento é irreversível. Falta
// medir se o Audit Log do BTP emite `time` sempre e o recorte do catálogo o
// perdeu, ou se a ausência é do próprio produto — é a pergunta da
// `DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01`.
//
// Até lá, o caso PROTEGE a convenção vigente: a época, nunca o relógio de agora.

check('TC-AJ-PSH-3: instante ausente vira época — jamais o relógio de agora', () => {
  const semInstante = { ...RAW_CONFIG_ROLECOLLECTION };
  delete semInstante.time;

  const saida = normalize('AUDITLOG', semInstante);
  assert.strictEqual(saida.occurredAt, new Date(0).toISOString(),
    'a convenção do instante desconhecido mudou sem a DT ter sido decidida');

  // O que a época custa, declarado aqui em vez de ficar só na prosa: dois
  // eventos sem instante, de conteúdos diferentes, caem no MESMO instante — e é
  // isso que faz o watchdog dar a fonte por muda e a agregação juntar tudo na
  // janela de 1970.
  const outro = { ...RAW_CONFIG_ROLECOLLECTION, message_uuid: 'outro-uuid' };
  delete outro.time;
  assert.strictEqual(normalize('AUDITLOG', outro).occurredAt, saida.occurredAt);
  assert.notStrictEqual(normalize('AUDITLOG', outro).payloadHash, saida.payloadHash,
    'o hash tem de distinguir os dois — é ele que a dedupe usa');
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
