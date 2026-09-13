#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-F7-1/2/3/9 — papel→operação no MainService (F7), contra o SERVIÇO REAL.
//
// ESTE ARQUIVO EXISTE POR CAUSA DE UM ACHADO DA ETAPA 0 (finding F7): a suíte
// inteira do repo usa `cds.User.Privileged`, que curto-circuita os três pontos
// de rejeição do CAP (`req/user.js:60-66`; `auth/service.js:12`). Ou seja: a
// autorização podia entrar em produção com 22 suítes verdes e ZERO prova de
// que ela barra alguém. Aqui — e só aqui — os usuários são NÃO-PRIVILEGIADOS.
//
// O que cada bloco protege:
//   TC-F7-1  Viewer lê tudo e não muta nada (o papel default de quem só olha);
//   TC-F7-2  Admin opera conteúdo e evidência;
//   TC-F7-3  settings da assinatura são exclusivos de TenantAdmin — Admin NÃO
//            herda (é a única fronteira do produto que separa "opera" de
//            "configura a assinatura");
//   TC-F7-9  `JobRuns` é leitura pura e não vaza os internos da fila.
//
// Nota de método: `@requires` no serviço vale também para chamadas LOCAIS
// (`auth/index.js:63`), então `srv.tx({user})` exercita o caminho real — não é
// preciso subir HTTP para provar 403.
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Espera rejeição por FALTA DE PERMISSÃO (403/401), não por regra de negócio. */
async function rejectsForbidden(promise, what) {
  try {
    await promise;
  } catch (e) {
    const status = e.code === 403 || e.code === 401 ? e.code : (e.status ?? e.statusCode ?? e.code);
    assert.ok(
      String(status) === '403' || String(status) === '401',
      `${what}: esperava 403/401, veio status='${status}' code='${e.code}' msg='${e.message}'`
    );
    return e;
  }
  throw new Error(`${what}: a operação foi ACEITA — a autorização não barrou`);
}

(async () => {
  const cds = require('@sap/cds');

  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Systems, Sources, Rules, RuleMatrices, NotificationSettings, JobRuns } = srv.entities;

  // Usuários REAIS do produto — nada de Privileged aqui (é o ponto do arquivo).
  const viewer = new cds.User({ id: 'u-viewer', roles: ['Viewer'] });
  const admin = new cds.User({ id: 'u-admin', roles: ['Viewer', 'Admin'] });
  const tenantAdmin = new cds.User({ id: 'u-tadmin', roles: ['Viewer', 'Admin', 'TenantAdmin'] });
  const asUser = (user, fn) => srv.tx({ user }, fn);

  say('\n── TC-F7-1/2/3/9: papel→operação (F7) ──');

  // Sanidade do próprio arquivo: se o usuário fosse privilegiado, tudo passaria
  // e os casos abaixo não provariam nada.
  await check('sanidade: os usuários do teste NÃO são privilegiados', async () => {
    for (const u of [viewer, admin, tenantAdmin]) {
      assert.notStrictEqual(u._is_privileged, true, `${u.id} está privilegiado — o teste seria vácuo`);
    }
  });

  // ── Fixture, criada por quem tem permissão ────────────────────────────────
  let matrixId;
  await check('fixture: Admin cria fonte e matriz', async () => {
    await asUser(admin, (tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'd-authz' })));
    await asUser(admin, (tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'Matriz AuthZ' })));
    const m = await asUser(admin, (tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'Matriz AuthZ' })));
    matrixId = m?.ID;
    assert.ok(matrixId, 'matriz da fixture não foi criada');
  });

  // ── TC-F7-1: Viewer lê, não muta ──────────────────────────────────────────

  await check('TC-F7-1a: Viewer LÊ as entidades do produto', async () => {
    const fontes = await asUser(viewer, (tx) => tx.run(SELECT.from(Sources)));
    assert.ok(Array.isArray(fontes) && fontes.length >= 1, 'Viewer não conseguiu ler Sources');
    await asUser(viewer, (tx) => tx.run(SELECT.from(RuleMatrices)));
    await asUser(viewer, (tx) => tx.run(SELECT.from(Rules)));
    await asUser(viewer, (tx) => tx.run(SELECT.from(Systems)));
  });

  await check('TC-F7-1b: Viewer NÃO cria fonte', () =>
    rejectsForbidden(
      asUser(viewer, (tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'd-proibida' }))),
      'INSERT Sources como Viewer'
    ));

  await check('TC-F7-1c: Viewer NÃO altera matriz', () =>
    rejectsForbidden(
      asUser(viewer, (tx) => tx.run(UPDATE(RuleMatrices).set({ name: 'renomeada' }).where({ ID: matrixId }))),
      'UPDATE RuleMatrices como Viewer'
    ));

  await check('TC-F7-1d: Viewer NÃO executa action de operação (setMatrixActive)', () =>
    rejectsForbidden(
      asUser(viewer, (tx) => tx.send('setMatrixActive', { matrix: matrixId, active: true })),
      'setMatrixActive como Viewer'
    ));

  await check('TC-F7-1e: Viewer NÃO pede extração nem URL de download', async () => {
    await rejectsForbidden(
      asUser(viewer, (tx) => tx.send('requestExtraction', {
        windowFrom: new Date(Date.now() - 3600e3).toISOString(), windowTo: new Date().toISOString(),
      })),
      'requestExtraction como Viewer'
    );
    await rejectsForbidden(
      asUser(viewer, (tx) => tx.send('getDownloadUrl', {
        extraction: '00000000-0000-0000-0000-000000000000', artifactType: 'EVIDENCE_XLSX', part: 1,
      })),
      'getDownloadUrl como Viewer'
    );
  });

  await check('TC-F7-1f: Viewer LÊ os catálogos (conteúdo do produto, não do tenant)', async () => {
    const tipos = await asUser(viewer, (tx) => tx.send('listSystemTypes', {}));
    assert.ok(Array.isArray(tipos) && tipos.length >= 4, 'Viewer não leu o catálogo de tipos');
    const packs = await asUser(viewer, (tx) => tx.send('listContentPacks', {}));
    assert.ok(Array.isArray(packs), 'Viewer não leu o catálogo de packs');
  });

  // ── TC-F7-2: Admin opera ──────────────────────────────────────────────────

  await check('TC-F7-2a: Admin cria e altera conteúdo', async () => {
    await asUser(admin, (tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS', name: 'IAS AuthZ' })));
    await asUser(admin, (tx) => tx.run(UPDATE(RuleMatrices).set({ description: 'ok' }).where({ ID: matrixId })));
    const m = await asUser(admin, (tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: matrixId })));
    assert.strictEqual(m.description, 'ok', 'UPDATE do Admin não persistiu');
  });

  await check('TC-F7-2b: Admin executa action de operação', async () => {
    // Sem versão publicada, setMatrixActive rejeita por REGRA DE NEGÓCIO — e é
    // exatamente isso que se quer ver: passou pela autorização e chegou no handler.
    try {
      await asUser(admin, (tx) => tx.send('setMatrixActive', { matrix: matrixId, active: true }));
    } catch (e) {
      const status = String(e.status ?? e.code);
      assert.ok(status !== '403' && status !== '401',
        `Admin foi barrado pela AUTORIZAÇÃO (${status}) — deveria chegar ao handler`);
    }
  });

  // ── TC-F7-3: settings da assinatura são de TenantAdmin ────────────────────

  await check('TC-F7-3a: Admin (sem TenantAdmin) NÃO muda o modo de template', () =>
    rejectsForbidden(
      asUser(admin, (tx) => tx.send('setTemplateMode', { mode: 'CUSTOM' })),
      'setTemplateMode como Admin'
    ));

  await check('TC-F7-3b: Admin (sem TenantAdmin) NÃO envia template próprio', () =>
    rejectsForbidden(
      asUser(admin, (tx) => tx.send('uploadNotificationTemplate', { html: '<html>x</html>' })),
      'uploadNotificationTemplate como Admin'
    ));

  await check('TC-F7-3c: Admin NÃO escreve NotificationSettings direto', () =>
    rejectsForbidden(
      asUser(admin, (tx) => tx.run(UPDATE(NotificationSettings).set({ digestEnabled: false }).where({ ID: 'DEFAULT' }))),
      'UPDATE NotificationSettings como Admin'
    ));

  await check('TC-F7-3d: TenantAdmin passa pela autorização em setTemplateMode', async () => {
    try {
      await asUser(tenantAdmin, (tx) => tx.send('setTemplateMode', { mode: 'MANAGED' }));
    } catch (e) {
      const status = String(e.status ?? e.code);
      assert.ok(status !== '403' && status !== '401',
        `TenantAdmin foi barrado pela AUTORIZAÇÃO (${status})`);
    }
  });

  // ── TC-F7-9: JobRuns é leitura pura e sem internos da fila ────────────────

  await check('TC-F7-9a: JobRuns LÊ com Viewer e traz o diagnóstico', async () => {
    await db.run(INSERT.into('mav.context.Jobs').entries({
      ID: cds.utils.uuid(), kind: 'SCAN', status: 'FAILED',
      scheduledAt: new Date().toISOString(), attempts: 3, maxAttempts: 3,
      lastError: 'destination_not_found', payload: '{"segredo":"x"}', lockedBy: 'worker-1',
    }));
    const runs = await asUser(viewer, (tx) => tx.run(SELECT.from(JobRuns)));
    assert.ok(runs.length >= 1, 'JobRuns vazio');
    const j = runs.find((r) => r.lastError === 'destination_not_found');
    assert.ok(j, 'o job com erro não apareceu em JobRuns');
    assert.strictEqual(j.kind, 'SCAN');
    assert.strictEqual(j.attempts, 3);
  });

  await check('TC-F7-9b: JobRuns NÃO expõe os internos da fila', async () => {
    const [j] = await asUser(viewer, (tx) => tx.run(SELECT.from(JobRuns)));
    for (const interno of ['payload', 'leaseUntil', 'lockedBy', 'runtimeCapSeconds']) {
      assert.ok(!(interno in j), `JobRuns vazou o interno '${interno}'`);
    }
    // E não está no modelo do serviço — não é só ausência na linha.
    const def = cds.model.definitions['MainService.JobRuns'];
    for (const interno of ['payload', 'leaseUntil', 'lockedBy', 'runtimeCapSeconds']) {
      assert.ok(!(interno in def.elements), `'${interno}' ainda existe no modelo de JobRuns`);
    }
  });

  await check('TC-F7-9c: JobRuns recusa mutação — até de TenantAdmin', async () => {
    const [j] = await asUser(viewer, (tx) => tx.run(SELECT.from(JobRuns)));
    for (const [nome, q] of [
      ['UPDATE', UPDATE(JobRuns).set({ status: 'COMPLETED' }).where({ ID: j.ID })],
      ['DELETE', DELETE.from(JobRuns).where({ ID: j.ID })],
      ['INSERT', INSERT.into(JobRuns).entries({ ID: cds.utils.uuid(), kind: 'SCAN', status: 'QUEUED', scheduledAt: new Date().toISOString() })],
    ]) {
      let aceitou = false;
      try { await asUser(tenantAdmin, (tx) => tx.run(q)); aceitou = true; } catch { /* esperado */ }
      assert.ok(!aceitou, `JobRuns aceitou ${nome} — deveria ser somente leitura`);
    }
  });

  // ── TC-F7-7: listSourceCandidates — o picker não pode vazar o provider ────
  //
  // O finding F1 da ETAPA 0 é a razão desta seção existir. MEDIDO no DEV:
  // `getAllDestinationsFromDestinationService` cai no token do PROVIDER em
  // silêncio quando o do subscriber falha — `iss` de subdomain inexistente e
  // JWT forjado devolvem `SMTP_MAIL`/`mav-ctx-auditlog-mgmt` sem lançar. Num
  // wizard, isso mostraria as conexões da MAV como se fossem do cliente.
  //
  // Aqui o SDK é substituído pelos hooks do módulo: o que se prova é a lógica
  // do produto (recusa, filtro, projeção), não o comportamento do SDK — esse
  // já foi medido contra o serviço real na ETAPA 0.
  {
    const destinations = require('../../srv/lib/destinations.js');

    // Shape REAL da listagem (medido): props no `originalProperties` da RAIZ —
    // diferente do getDestination, onde ficam em `.destinationConfiguration`.
    const destDoCliente = {
      name: 'Central_Audit_Log_Service',
      clientSecret: 'NAO-PODE-SAIR-DAQUI',
      tokenServiceUrl: 'https://…/oauth/token',
      originalProperties: {
        Name: 'Central_Audit_Log_Service',
        'MAV.connectorType': 'AUDITLOG',
      },
    };
    const destPlanejada = {
      name: 'S4_PRD',
      originalProperties: { Name: 'S4_PRD', 'MAV.connectorType': 'S4_PRIVATE' },
    };
    const destSemContrato = {
      name: 'SMTP_MAIL',
      originalProperties: { Name: 'SMTP_MAIL' },   // sem MAV.* → não é fonte
    };

    // Token de serviço no shape que a guarda inspeciona: o que importa é o
    // claim ext_attr.zdn — é ele que diz para QUAL tenant o token foi emitido.
    const tokenValido = (zdn) => 'x.' + Buffer.from(JSON.stringify({ ext_attr: { zdn } })).toString('base64url') + '.y';
    const restaurar = () => { destinations._setListLookup(null); destinations._setServiceToken(null); };
    destinations._setUaaDomain('authentication.us10.hana.ondemand.com');
    const systemTypes = require('../../srv/lib/system-types.js');
    const isAvailable = (t) => systemTypes.isAvailable(t);

    await check('TC-F7-7a: lista só o que tem contrato MAV.* e projeta sem credencial', async () => {
      destinations._setServiceToken(async () => tokenValido('customer-consumer-subaccount'));
      destinations._setListLookup(async () => [destDoCliente, destSemContrato, destPlanejada]);
      try {
        const out = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
        assert.strictEqual(out.length, 2, `esperava 2 candidatas, veio ${out.length}`);
        assert.ok(!out.some((c) => c.name === 'SMTP_MAIL'), 'destination sem MAV.* entrou como fonte');
        const serializado = JSON.stringify(out);
        for (const segredo of ['clientSecret', 'NAO-PODE-SAIR-DAQUI', 'tokenServiceUrl']) {
          assert.ok(!serializado.includes(segredo), `a projeção vazou '${segredo}'`);
        }
        assert.deepStrictEqual(Object.keys(out[0]).sort(), ['available', 'connectorType', 'name']);
      } finally { restaurar(); }
    });

    await check('TC-F7-7b: marca `available` pelo catálogo (ADR-0027)', async () => {
      destinations._setServiceToken(async () => tokenValido('customer-consumer-subaccount'));
      destinations._setListLookup(async () => [destDoCliente, destPlanejada]);
      try {
        const out = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
        const auditlog = out.find((c) => c.connectorType === 'AUDITLOG');
        const s4 = out.find((c) => c.connectorType === 'S4_PRIVATE');
        assert.strictEqual(auditlog.available, true, 'AUDITLOG deveria estar disponível');
        assert.strictEqual(s4.available, false, 'S4_PRIVATE ainda não tem conector — não pode vir clicável');
      } finally { restaurar(); }
    });

    await check('TC-F7-7c: token do assinante não resolve → RECUSA (não devolve o provider)', async () => {
      // Reproduz o finding F1: o SDK devolveria as destinations do provider.
      destinations._setServiceToken(async () => {
        throw new Error('Could not fetch client credentials token for service of type "destination".');
      });
      let listagemChamada = false;
      destinations._setListLookup(async () => { listagemChamada = true; return [destSemContrato]; });
      try {
        await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'subdomain-inexistente', isAvailable });
        assert.fail('a listagem foi ACEITA sem contexto de assinante — o provider vazaria');
      } catch (e) {
        const code = e.code ?? e.error?.code;
        assert.strictEqual(String(code), 'destination_listing_tenant_unresolved',
          `esperava recusa tipada, veio '${code}' (${e.message})`);
        assert.strictEqual(listagemChamada, false,
          'a listagem foi chamada mesmo sem token válido — a guarda tem de vir ANTES');
      } finally { restaurar(); }
    });

    await check('TC-F7-7c2: token VÁLIDO mas de OUTRO tenant → RECUSA (vazamento medido em runtime)', async () => {
      // Este é o caso que a guarda original NÃO pegava, e só o DEV revelou
      // (2026-08-10): para um subdomínio inexistente o serviço devolve, sem
      // erro nenhum, um token do PROVIDER — e a listagem feita com ele traz
      // `mav-ctx-auditlog-mgmt`, destination da MAV. "O token veio" não prova
      // nada; o que prova é o tenant DENTRO do token.
      const tokenDoProvider = 'x.' + Buffer.from(JSON.stringify({
        zid: 'bb8e6a70-14b6-41ce-acb9-e3808073b6a0',
        ext_attr: { zdn: 'mav-context-engine-dev' },   // ← subdomínio do PROVIDER
      })).toString('base64url') + '.y';
      destinations._setServiceToken(async () => tokenDoProvider);
      let listagemChamada = false;
      destinations._setListLookup(async () => {
        listagemChamada = true;
        return [{ name: 'mav-ctx-auditlog-mgmt', originalProperties: { 'MAV.connectorType': 'AUDITLOG' } }];
      });
      try {
        const r = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'subdomain-que-nao-existe-zzz9', isAvailable });
        assert.fail(`aceitou e devolveu ${JSON.stringify(r.map((x) => x.name))} — destinations do provider vazariam para o cliente`);
      } catch (e) {
        assert.strictEqual(String(e.code ?? e.error?.code), 'destination_listing_tenant_unresolved',
          `esperava recusa tipada, veio '${e.code}' (${e.message})`);
        assert.strictEqual(listagemChamada, false, 'listou antes de conferir o tenant do token');
      } finally { restaurar(); }
    });

    await check('TC-F7-7c3: token do tenant CERTO passa (a guarda não é bloqueio geral)', async () => {
      const tokenDoCliente = 'x.' + Buffer.from(JSON.stringify({
        zid: '90ea880a-45db-4c36-a2c9-59634e2e9715',
        ext_attr: { zdn: 'customer-consumer-subaccount' },
      })).toString('base64url') + '.y';
      destinations._setServiceToken(async () => tokenDoCliente);
      destinations._setListLookup(async () => [destDoCliente]);
      try {
        const out = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
        assert.strictEqual(out.length, 1, 'a guarda barrou o tenant correto');
      } finally { restaurar(); }
    });

    await check('TC-F7-7c4: token do assinante VAZIO → recusa tipada, nunca ReferenceError (fix A1)', async () => {
      // Health-check 2026-08-10: serviceToken pode resolver com valor FALSY sem
      // lançar. Antes do fix, o log do ramo referenciava `iss` (const de OUTRA
      // função) e a recusa de segurança virava ReferenceError/500 opaco.
      for (const vazio of ['', null, undefined]) {
        destinations._setServiceToken(async () => vazio);
        let listagemChamada = false;
        destinations._setListLookup(async () => { listagemChamada = true; return []; });
        try {
          await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
          assert.fail(`a listagem foi ACEITA com token ${JSON.stringify(vazio)}`);
        } catch (e) {
          assert.ok(!/iss is not defined/.test(e.message), `ReferenceError vazou: ${e.message}`);
          const code = e.code ?? e.error?.code;
          assert.strictEqual(String(code), 'destination_listing_tenant_unresolved',
            `token ${JSON.stringify(vazio)}: esperava recusa tipada, veio '${code}' (${e.message})`);
          assert.strictEqual(listagemChamada, false, 'a listagem rodou mesmo com token vazio');
        } finally { restaurar(); }
      }
    });

    await check('TC-F7-7d: sem subdomínio, nem tenta resolver (mesma guarda do ADR-0023)', async () => {
      let chamou = false;
      destinations._setServiceToken(async () => { chamou = true; return 'x'; });
      try {
        await destinations.listSourceCandidates({ isAvailable });
        assert.fail('aceitou listar sem subdomínio');
      } catch (e) {
        assert.strictEqual(String(e.code ?? e.error?.code), 'destination_tenant_context_required');
        assert.strictEqual(chamou, false, 'tentou obter token sem contexto — deveria recusar antes');
      } finally { restaurar(); }
    });

    await check('TC-F7-7g: a listagem usa EXATAMENTE o token que a guarda provou (DT-CTX-DESTLIST-TOKEN-SPLIT-01)', async () => {
      // O defeito era estrutural: guarda e listagem faziam DUAS aquisições de
      // token independentes — a guarda passava pelo cache de 5 min enquanto a
      // listagem, com troca nova, caía no degrau de provider do SDK. O par
      // "guarda OK + listagem no provider" era INEXPRIMÍVEL com os hooks,
      // porque nada ligava o token provado ao lookupAll. Este teste é o que o
      // fix torna possível: o hook da listagem ASSERTA o vínculo.
      const tokenProvado = tokenValido('customer-consumer-subaccount');
      destinations._setServiceToken(async () => tokenProvado);
      let tokenRecebido = null;
      destinations._setListLookup(async (opts) => {
        tokenRecebido = opts?.token;
        if (!opts?.token) throw new Error('lookupAll chamado SEM token — o vínculo guarda→listagem não existe');
        return [destDoCliente];
      });
      try {
        const out = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
        assert.strictEqual(out.length, 1);
        assert.strictEqual(tokenRecebido, tokenProvado,
          'a listagem recebeu um token DIFERENTE do que a guarda provou — duas aquisições de novo');
      } finally { restaurar(); }
    });

    await check('TC-F7-7e: nomes duplicados (instance + subaccount) não viram linhas repetidas', async () => {
      destinations._setServiceToken(async () => tokenValido('customer-consumer-subaccount'));
      // O SDK concatena os dois níveis sem dedupe (destination-accessor.js:117).
      destinations._setListLookup(async () => [destDoCliente, { ...destDoCliente }]);
      try {
        const out = await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
        assert.strictEqual(out.length, 1, 'nome duplicado apareceu duas vezes no picker');
      } finally { restaurar(); }
    });

    await check('TC-F7-7f: a function exige Admin (Viewer não lista conexões)', () =>
      rejectsForbidden(
        asUser(viewer, (tx) => tx.send('listSourceCandidates', {})),
        'listSourceCandidates como Viewer'
      ));

    // A verificação faz uma chamada REAL ao sistema do cliente com a
    // credencial dele: o papel que a autoriza é o mesmo que autoriza listar
    // as conexões, nunca o de quem só acompanha.
    // ── TC-TOK: myScopes — a fonte dos papéis da UI nas DUAS superfícies ────
    //
    // A UI não pode derivar papel do $metadata (`@requires` não aparece lá) e
    // não pode confiar no `user-api` do approuter: no Work Zone ele devolve os
    // escopos da sessão do LAUNCHPAD, e um Admin de verdade aparecia sem papel
    // nenhum (medido em 2026-09-01). Quem responde tem de ser o token que ESTE
    // serviço validou — é a mesma autorização que barra a chamada seguinte.
    await check('TC-TOK-a: myScopes devolve só os papéis do usuário (Viewer)', async () => {
      const papeis = await asUser(viewer, (tx) => tx.send('myScopes'));
      assert.deepStrictEqual(papeis, ['Viewer'],
        `Viewer recebeu ${JSON.stringify(papeis)} — a lista tem de espelhar o token, não a constante`);
    });

    await check('TC-TOK-b: acumula na ordem de PAPEIS_DO_PRODUTO, sem inventar papel', async () => {
      assert.deepStrictEqual(await asUser(admin, (tx) => tx.send('myScopes')), ['Viewer', 'Admin']);
      assert.deepStrictEqual(await asUser(tenantAdmin, (tx) => tx.send('myScopes')),
        ['Viewer', 'Admin', 'TenantAdmin']);
    });

    await check('TC-TOK-c: quem não tem Viewer não chega ao handler (403 do serviço)', () =>
      rejectsForbidden(
        asUser(new cds.User({ id: 'u-sem-papel', roles: [] }), (tx) => tx.send('myScopes')),
        'myScopes sem nenhum papel'
      ));

    await check('TC-F7-13q: checkSourceDestination exige Admin (Viewer não sonda conexão)', () =>
      rejectsForbidden(
        asUser(viewer, (tx) => tx.send('checkSourceDestination', { destinationName: 'Central_Audit_Log_Service' })),
        'checkSourceDestination como Viewer'
      ));

    await check('TC-F7-13r: Admin passa pela autorização e chega ao handler', async () => {
      // Sem contexto de assinante no ambiente de teste, o handler recusa com
      // `destination_tenant_context_required` — e é exatamente isso que se
      // quer ver: passou pela autorização e a guarda do ADR-0023 é a que fala.
      try {
        await asUser(admin, (tx) => tx.send('checkSourceDestination', { destinationName: 'x' }));
      } catch (e) {
        const status = String(e.status ?? e.code);
        assert.ok(status !== '403' && status !== '401',
          `Admin foi barrado pela AUTORIZAÇÃO (${status}) — deveria chegar ao handler`);
      }
    });
  }

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
