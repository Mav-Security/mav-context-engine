#!/usr/bin/env node
'use strict';

// TC-F4-2 — units do resolvedor de destination (contrato MAV.* / ADR-0019).
// Node puro com lookup stubado via _setLookup: nenhum serviço BTP envolvido.
//
// O que se prova aqui: o contrato null do SDK vira erro TIPADO (nunca leitura
// às cegas), o MAV.connectorType é validado nas duas pontas (ausente / errado),
// o teto do lookup dispara com código próprio e o cache serve retries do mesmo
// job sem esconder destination trocada por mais de 60 s.

const assert = require('node:assert');
const dest = require('../../srv/lib/destinations.js');

let failures = 0;
function check(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => console.log(`  ok  ${name}`),
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

/**
 * Destination no shape REAL do SDK (medido em runtime, 2026-08-08): campos
 * conhecidos na raiz; Additional Properties SÓ em
 * `originalProperties.destinationConfiguration`. A fixture reproduz isso —
 * uma fixture "plana" deixaria passar o defeito F11 (leitura do nível errado).
 */
const okDestination = (type) => ({
  url: 'https://auditlog-management.example',
  authTokens: [{ value: 'redacted' }],
  name: 'dest-de-teste',
  originalProperties: {
    owner: { SubaccountId: 'x', InstanceId: null },
    authTokens: [{ value: 'redacted' }],
    destinationConfiguration: {
      Name: 'dest-de-teste', Type: 'HTTP', URL: 'https://auditlog-management.example',
      ProxyType: 'Internet', Authentication: 'OAuth2ClientCredentials',
      ...(type === undefined ? {} : { 'MAV.connectorType': type }),
    },
  },
});

(async () => {
  await check('resolve ok: devolve destination + connectorType + properties', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination('AUDITLOG'));
    const r = await dest.resolve('btp-audit-x', 'AUDITLOG');
    assert.strictEqual(r.connectorType, 'AUDITLOG');
    assert.strictEqual(r.properties['MAV.connectorType'], 'AUDITLOG');
    assert.ok(r.destination.url);
  });

  await check('null do SDK (contrato medido 0.5) → destination_not_found 404', async () => {
    dest._clearCache();
    dest._setLookup(async () => null);
    await assert.rejects(dest.resolve('nao-existe', 'AUDITLOG'), (e) => {
      assert.strictEqual(e.code, 'destination_not_found');
      assert.strictEqual(e.status, 404);
      return true;
    });
  });

  await check('sem MAV.connectorType → destination_missing_contract 422', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination(undefined));
    await assert.rejects(dest.resolve('sem-contrato', 'AUDITLOG'), (e) => {
      assert.strictEqual(e.code, 'destination_missing_contract');
      assert.strictEqual(e.status, 422);
      return true;
    });
  });

  await check('tipo divergente → destination_wrong_connector 422 (cita atual e exigido)', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination('S4_PRIVATE'));
    await assert.rejects(dest.resolve('fonte-s4', 'AUDITLOG'), (e) => {
      assert.strictEqual(e.code, 'destination_wrong_connector');
      assert.match(e.message, /S4_PRIVATE/);
      assert.match(e.message, /AUDITLOG/);
      return true;
    });
  });

  await check('lookup pendurado → CONNECTOR_DESTINATION_TIMEOUT (código próprio, não ECONNABORTED)', async () => {
    dest._clearCache();
    dest._setLookup(() => new Promise(() => {}));   // nunca resolve
    await assert.rejects(
      dest.getDestinationWithTimeout({ destinationName: 'pendurada' }, 50),
      (e) => {
        assert.strictEqual(e.code, 'CONNECTOR_DESTINATION_TIMEOUT');
        return true;
      }
    );
  });

  await check('cache 60s: 2ª resolução do MESMO nome não bate no lookup', async () => {
    dest._clearCache();
    let calls = 0;
    dest._setLookup(async () => { calls++; return okDestination('AUDITLOG'); });
    await dest.resolve('cacheada', 'AUDITLOG');
    await dest.resolve('cacheada', 'AUDITLOG');
    assert.strictEqual(calls, 1, `lookup chamado ${calls}x — cache não serviu o retry`);
  });

  await check('validação roda TAMBÉM no cache hit (destination cacheada de outro tipo não vaza)', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination('AUDITLOG'));
    await dest.resolve('dupla', 'AUDITLOG');
    await assert.rejects(dest.resolve('dupla', 'S4_PRIVATE'), (e) => {
      assert.strictEqual(e.code, 'destination_wrong_connector');
      return true;
    });
  });

  await check('F11: MAV.* é lido de originalProperties.destinationConfiguration (shape medido)', async () => {
    dest._clearCache();
    // Só o nível medido carrega a propriedade — se o código ler a raiz ou o
    // primeiro nível de originalProperties, não acha e recusa a fonte válida.
    const real = okDestination('AUDITLOG');
    assert.strictEqual(real['MAV.connectorType'], undefined, 'fixture inválida: MAV na raiz');
    assert.strictEqual(real.originalProperties['MAV.connectorType'], undefined, 'fixture inválida: MAV no 1º nível');
    assert.strictEqual(dest.additionalProperties(real)['MAV.connectorType'], 'AUDITLOG');
    dest._setLookup(async () => real);
    const r = await dest.resolve('dest-de-teste', 'AUDITLOG');
    assert.strictEqual(r.connectorType, 'AUDITLOG');
  });

  await check('leitura estrita de env: lixo cai no default', async () => {
    assert.strictEqual(dest.readPositiveIntEnv('__NOPE__', 7), 7);
    process.env.__CTX_T1__ = '120000abc';
    assert.strictEqual(dest.readPositiveIntEnv('__CTX_T1__', 7), 7, 'parseInt leniente não pode passar');
    process.env.__CTX_T1__ = '0';
    assert.strictEqual(dest.readPositiveIntEnv('__CTX_T1__', 7), 7, 'zero não é timeout válido');
    process.env.__CTX_T1__ = '4500';
    assert.strictEqual(dest.readPositiveIntEnv('__CTX_T1__', 7), 4500);
    delete process.env.__CTX_T1__;
  });

  dest._setLookup(null);
  process.exit(failures === 0 ? 0 : 1);
})();
