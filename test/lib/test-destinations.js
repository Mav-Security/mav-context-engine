#!/usr/bin/env node
'use strict';

// TC-F4-2 + TC-CTX-27/27b/27c/28 + TC-A1/A2 — units do resolvedor de destination
// (contrato MAV.* / isolamento de tenant do ADR-0023). Node puro com lookup
// stubado via _setLookup: nenhum serviço BTP envolvido.
//
// O que se prova aqui: o contrato null do SDK vira erro TIPADO (nunca leitura
// às cegas), o MAV.connectorType é validado nas duas pontas (ausente / errado),
// o teto do lookup dispara com código próprio, o cache serve retries do mesmo
// job SEM cruzar tenants — e, sobretudo, que o caminho de FONTE não tem forma
// de alcançar a subaccount do provider (subscriber obrigatório + estratégia de
// seleção `alwaysSubscriber` + acessor tenant-aware, este último provado pelo
// ÚNICO caso sem `_setLookup`: TC-CTX-27c).

const assert = require('node:assert');
// Identidade, não nome: as estratégias são comparadas com `===` contra as do
// PRÓPRIO pacote. Um `selectionStrategy` caseiro chamado "alwaysSubscriber"
// passaria numa comparação por nome de função e vazaria para o provider.
const { alwaysSubscriber, alwaysProvider } = require('@sap-cloud-sdk/connectivity');
const { muteLoggers, unmuteLoggers } = require('@sap-cloud-sdk/util');
const dest = require('../../srv/lib/destinations.js');
// O canal só entra aqui pelo contrato de ERRO (TC-A2): quem resolve a Mail
// Destination é o mesmo ponto único, e a tradução para o vocabulário da F5 não
// tinha nenhum teste.
const mailChannel = require('../../srv/lib/notify/mail-channel.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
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

/** Spy no lookup: conta chamadas e guarda as OPÇÕES entregues ao SDK — é sobre
 *  elas que TC-CTX-27/27b/A1 discriminam (iss e selectionStrategy). */
function spyLookup(impl = async () => okDestination('AUDITLOG')) {
  const calls = [];
  dest._setLookup(async (opts) => { calls.push(opts); return impl(opts); });
  return calls;
}

(async () => {
  await check('resolveSourceDestination ok: devolve destination + connectorType + properties', async () => {
    dest._clearCache();
    dest._setUaaDomain('auth.x');
    dest._setLookup(async () => okDestination('AUDITLOG'));
    const r = await dest.resolveSourceDestination('btp-audit-x', 'AUDITLOG', { subdomain: 'acme' });
    assert.strictEqual(r.connectorType, 'AUDITLOG');
    assert.strictEqual(r.properties['MAV.connectorType'], 'AUDITLOG');
    assert.ok(r.destination.url);
  });

  await check('null do SDK (contrato medido 0.5) → destination_not_found 404', async () => {
    dest._clearCache();
    dest._setLookup(async () => null);
    await assert.rejects(dest.resolveSourceDestination('nao-existe', 'AUDITLOG', { subdomain: 'acme' }), (e) => {
      assert.strictEqual(e.code, 'destination_not_found');
      assert.strictEqual(e.status, 404);
      return true;
    });
  });

  await check('sem MAV.connectorType → destination_missing_contract 422', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination(undefined));
    await assert.rejects(dest.resolveSourceDestination('sem-contrato', 'AUDITLOG', { subdomain: 'acme' }), (e) => {
      assert.strictEqual(e.code, 'destination_missing_contract');
      assert.strictEqual(e.status, 422);
      return true;
    });
  });

  await check('tipo divergente → destination_wrong_connector 422 (cita atual e exigido)', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination('S4_PRIVATE'));
    await assert.rejects(dest.resolveSourceDestination('fonte-s4', 'AUDITLOG', { subdomain: 'acme' }), (e) => {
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

  await check('cache 60s: 2ª resolução do MESMO tenant+nome não bate no lookup', async () => {
    dest._clearCache();
    const calls = spyLookup();
    await dest.resolveSourceDestination('cacheada', 'AUDITLOG', { subdomain: 'acme' });
    await dest.resolveSourceDestination('cacheada', 'AUDITLOG', { subdomain: 'acme' });
    assert.strictEqual(calls.length, 1, `lookup chamado ${calls.length}x — cache não serviu o retry`);
  });

  await check('validação roda TAMBÉM no cache hit (destination cacheada de outro tipo não vaza)', async () => {
    dest._clearCache();
    dest._setLookup(async () => okDestination('AUDITLOG'));
    await dest.resolveSourceDestination('dupla', 'AUDITLOG', { subdomain: 'acme' });
    await assert.rejects(dest.resolveSourceDestination('dupla', 'S4_PRIVATE', { subdomain: 'acme' }), (e) => {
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
    const r = await dest.resolveSourceDestination('dest-de-teste', 'AUDITLOG', { subdomain: 'acme' });
    assert.strictEqual(r.connectorType, 'AUDITLOG');
  });

  // ── TC-CTX-27 (proibitivo): fonte NUNCA cai para o provider ──────────────
  await check('TC-CTX-27: sem subdomain → destination_tenant_context_required ANTES de qualquer lookup', async () => {
    dest._clearCache();
    dest._setUaaDomain('auth.x');
    const calls = spyLookup();

    for (const ctx of [{}, { subdomain: undefined }, { subdomain: '' }, undefined]) {
      await assert.rejects(
        dest.resolveSourceDestination('X', 'AUDITLOG', ctx),
        (e) => {
          assert.strictEqual(e.code, 'destination_tenant_context_required');
          assert.strictEqual(e.status, 500);
          return true;
        },
        `ctx ${JSON.stringify(ctx)} deveria ser recusado`
      );
    }
    // O CORAÇÃO do caso: a guarda vem ANTES do lookup. Tentar resolver já seria
    // a chance de o SDK cair na subaccount do provider (ADR-0023).
    assert.strictEqual(calls.length, 0, `lookup foi chamado ${calls.length}x sem contexto de assinante`);

    // Com contexto, o issuer é montado a partir do subdomínio + uaadomain.
    await dest.resolveSourceDestination('X', 'AUDITLOG', { subdomain: 'acme' });
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].iss, 'https://acme.auth.x');
    assert.strictEqual(calls[0].destinationName, 'X');
  });

  // ── TC-CTX-27b (proibitivo, finding F1): iss sozinho NÃO isola ───────────
  await check('TC-CTX-27b: fonte usa alwaysSubscriber e canal usa alwaysProvider (identidade do pacote)', async () => {
    dest._clearCache();
    dest._setUaaDomain('auth.x');
    const calls = spyLookup();

    await dest.resolveSourceDestination('X', 'AUDITLOG', { subdomain: 'acme' });
    // Sem isto, o default `subscriberFirst` faz findDestination(subscriber) ||
    // findDestination(provider) — e a destination homônima do PROVIDER seria
    // devolvida em silêncio quando o cliente não tivesse criado a dele.
    assert.strictEqual(calls[0].selectionStrategy, alwaysSubscriber,
      'fonte sem selectionStrategy=alwaysSubscriber cai no provider (F1)');
    assert.notStrictEqual(calls[0].selectionStrategy, alwaysProvider);

    await dest.resolveChannelDestination('SMTP_MAIL');
    assert.strictEqual(calls[1].selectionStrategy, alwaysProvider,
      'canal central precisa ser explicitamente do provider (ADR-0006)');
  });

  // ── TC-CTX-28 (proibitivo): cache não vaza entre tenants ────────────────
  await check('TC-CTX-28: 2 tenants com destination homônima recebem objetos DISTINTOS', async () => {
    dest._clearCache();
    dest._setUaaDomain('auth.x');
    // Marcador por issuer: se o cache devolver a entrada do outro tenant, o
    // marcador denuncia (é a assinatura do vazamento cross-tenant).
    const calls = spyLookup(async (opts) => ({ ...okDestination('AUDITLOG'), issUsado: opts.iss }));

    const acme = await dest.resolveSourceDestination('BTP_AUDIT', 'AUDITLOG', { subdomain: 'acme' });
    const globex = await dest.resolveSourceDestination('BTP_AUDIT', 'AUDITLOG', { subdomain: 'globex' });

    assert.strictEqual(acme.destination.issUsado, 'https://acme.auth.x');
    assert.strictEqual(globex.destination.issUsado, 'https://globex.auth.x',
      'o 2º tenant recebeu a destination cacheada do 1º — cache sem tenant na chave');
    assert.notStrictEqual(acme.destination, globex.destination, 'os dois tenants compartilharam o MESMO objeto');
    assert.strictEqual(calls.length, 2, 'o 2º tenant deveria ter provocado lookup próprio');

    // E o cache continua servindo o retry do MESMO tenant dentro do TTL.
    const acme2 = await dest.resolveSourceDestination('BTP_AUDIT', 'AUDITLOG', { subdomain: 'acme' });
    assert.strictEqual(acme2.destination, acme.destination, 'cache deixou de servir o retry do mesmo tenant');
    assert.strictEqual(calls.length, 2);
  });

  // ── TC-A1: canal central segue no provider ──────────────────────────────
  await check('TC-A1: resolveChannelDestination — sem iss, sem MAV.*, chave de cache própria', async () => {
    dest._clearCache();
    dest._setUaaDomain('auth.x');
    // Destination de canal REAL não tem Additional Property MAV.*: exigi-la aqui
    // quebraria o canal central.
    const calls = spyLookup(async () => ({ type: 'MAIL', name: 'SMTP_MAIL' }));

    const d = await dest.resolveChannelDestination('SMTP_MAIL');
    assert.strictEqual(d.type, 'MAIL', 'o canal devolve a destination crua, não o envelope de fonte');
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].iss, undefined, 'canal não pode carregar contexto de assinante');
    assert.strictEqual(calls[0].destinationName, 'SMTP_MAIL');

    // 2ª chamada vem do cache `@provider::SMTP_MAIL`…
    const d2 = await dest.resolveChannelDestination('SMTP_MAIL');
    assert.strictEqual(d2, d);
    assert.strictEqual(calls.length, 1);

    // …e essa entrada NÃO é visível ao caminho de fonte (namespaces separados):
    // um nome homônimo de fonte provoca lookup próprio, com iss.
    await assert.rejects(
      dest.resolveSourceDestination('SMTP_MAIL', 'AUDITLOG', { subdomain: 'acme' }),
      (e) => e.code === 'destination_missing_contract'
    );
    assert.strictEqual(calls.length, 2, 'a fonte reusou a entrada de cache do canal');
    assert.strictEqual(calls[1].iss, 'https://acme.auth.x');
  });

  // ── TC-CTX-27c (proibitivo): o agregador do SDK não serve à FONTE ────────
  // Único caso SEM `_setLookup`: os demais substituem o lookup inteiro e por
  // isso são cegos aos três degraus provider-scoped que `getDestination`
  // consulta ANTES do acessor tenant-aware (env `destinations`, registro em
  // memória, service bindings do próprio app). Com o agregador, a env abaixo
  // devolvia a MESMA destination do provider para acme e globex — sem montar
  // `iss` e sem avaliar `selectionStrategy`.
  await check('TC-CTX-27c: env `destinations` do PROVIDER não pode servir de fonte (sem stub de lookup)', async () => {
    dest._clearCache();
    dest._setLookup(null);
    dest._setUaaDomain('authentication.us10.hana.ondemand.com');
    const savedEnv = process.env.destinations;
    process.env.destinations = JSON.stringify([{
      name: 'BTP_AUDIT', url: 'https://audit-do-PROVIDER.example', 'MAV.connectorType': 'AUDITLOG',
    }]);
    muteLoggers();   // o acessor real loga WARN de binding ausente — ruído, não sinal
    try {
      for (const subdomain of ['acme', 'globex']) {
        await assert.rejects(
          dest.resolveSourceDestination('BTP_AUDIT', 'AUDITLOG', { subdomain }),
          (e) => {
            // Sem binding de destination o acessor tenant-aware falha ALTO. O que
            // NÃO pode acontecer é resolver: resolver significa ter lido a env do
            // provider como se fosse a subaccount do assinante.
            assert.ok(!/audit-do-PROVIDER/.test(String(e.message)),
              'a destination do provider vazou pela env — caminho de fonte no agregador (getDestination)');
            return true;
          },
          `'${subdomain}' resolveu a destination da env do PROVIDER — vazamento cross-tenant (ADR-0023)`
        );
      }
    } finally {
      unmuteLoggers();
      if (savedEnv === undefined) delete process.env.destinations; else process.env.destinations = savedEnv;
      dest._clearCache();
      dest._setUaaDomain('auth.x');
    }
  });

  // ── TC-A2: o canal traduz a ausência para o vocabulário da F5 ────────────
  await check('TC-A2: assertMailDestination reemite destination_not_found como channel_destination_invalid 422', async () => {
    dest._clearCache();
    dest._setLookup(async () => null);
    try {
      await assert.rejects(mailChannel.assertMailDestination('SMTP_MAIL'), (e) => {
        assert.strictEqual(e.code, 'channel_destination_invalid',
          'a Mail Destination ausente passou a falar `destination_not_found` (404) — contrato da F5 quebrado');
        assert.strictEqual(e.status, 422);
        return true;
      });

      // Type errado continua sendo o MESMO código tipado, citando o esperado.
      dest._clearCache();
      dest._setLookup(async () => ({ type: 'HTTP', name: 'SMTP_MAIL' }));
      await assert.rejects(mailChannel.assertMailDestination('SMTP_MAIL'), (e) => {
        assert.strictEqual(e.code, 'channel_destination_invalid');
        assert.match(e.message, /MAIL/);
        return true;
      });
    } finally {
      dest._setLookup(null);
      dest._clearCache();
    }
  });

  await check('uaaDomain: lê o binding XSUAA do VCAP_SERVICES e memoiza (ramo de produção)', async () => {
    // O ÚNICO ramo que roda em runtime era coberto só pelo hook _setUaaDomain:
    // um label errado (`vcap.uaa` em vez de `vcap.xsuaa`) passava verde e
    // derrubaria a ingestão de TODOS os tenants com um erro que mente sobre a
    // causa (diz "falta contexto de tenant" quando o defeito é o binding).
    dest._setUaaDomain(null);
    const saved = process.env.VCAP_SERVICES;
    try {
      process.env.VCAP_SERVICES = JSON.stringify({
        xsuaa: [{ credentials: { uaadomain: 'authentication.us10.hana.ondemand.com' } }],
      });
      assert.strictEqual(dest.uaaDomain(), 'authentication.us10.hana.ondemand.com');

      // 2ª parte: memoização — trocar o env não pode mudar o retorno (o binding
      // não muda em runtime, e reparsear o VCAP a cada fonte seria desperdício).
      process.env.VCAP_SERVICES = JSON.stringify({
        xsuaa: [{ credentials: { uaadomain: 'outro.dominio.invalido' } }],
      });
      assert.strictEqual(dest.uaaDomain(), 'authentication.us10.hana.ondemand.com',
        'uaadomain não foi memoizado — o VCAP é reparseado a cada resolução');
    } finally {
      if (saved === undefined) delete process.env.VCAP_SERVICES; else process.env.VCAP_SERVICES = saved;
      dest._setUaaDomain('auth.x');   // reseta também o memoizado
    }
  });

  await check('uaaDomain: sem binding XSUAA e sem override → falha tipada (nunca iss inventado)', async () => {
    dest._setUaaDomain(null);
    const saved = process.env.VCAP_SERVICES;
    delete process.env.VCAP_SERVICES;
    try {
      assert.throws(() => dest.uaaDomain(), (e) => {
        assert.strictEqual(e.code, 'destination_tenant_context_required');
        return true;
      });
    } finally {
      if (saved === undefined) delete process.env.VCAP_SERVICES; else process.env.VCAP_SERVICES = saved;
      dest._setUaaDomain('auth.x');
    }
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
  dest._setUaaDomain(null);
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})();
