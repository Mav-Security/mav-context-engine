#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTX-3/12 + TC-F2-3..10 + TC-B7 + TC-M1/M5/M6/M11/M12/M16/M17/M22 —
// integração do motor de regras contra o SERVIÇO REAL (cds.test, perfil
// test/sqlite; contrato 0/42/FAIL).
//
// Desde o ADR-0024 a REGRA é catálogo (inerte por si) e a MATRIZ é a unidade de
// ativação — os casos desta suíte que provavam "regra/pack avalia sozinho"
// foram reescritos para o modelo de matrizes ou removidos com a justificativa
// no lugar onde estavam.
//
// Discriminadores MEDIDOS (mutação aplicada no arquivo de produção, suíte
// rodada, arquivo revertido e conferido por sha1sum — ETAPA 6, 2026-08-08):
//   M-M1  pack-sync.js: publishMatrixVersion setando `active: true`
//         → TC-M1 'publishMatrix ATIVOU a matriz' (+ TC-M6/M11/B7 e a fixture)
//   M-X1  service.js: restoreBindings vira no-op
//         → TC-M5 'discardDraft não removeu o vínculo…' e TC-M6 'a v3 não carrega…'
//   M-X2  service.js: guard de composição MAV inerte em MatrixRules → TC-M16
//   M-X3  service.js: guard 403 da linha MANAGED inerte            → TC-M22
//   M-X4  pack-sync.js: unique da PK (matrix, version) sem virar 409 → TC-M17
//   M-X5  service.js: copyMatrix sem copiar os destinatários        → TC-M12
//   M-X6  service.js: campos de sistema (active/status/publishedVersion/trilha)
//         graváveis por PATCH                                       → TC-M1
//   M-X7  service.js: `origin`/`baselineProtected` fora de MATRIX_MANAGED_FIELDS
//         (um PATCH desliga o guard de composição inteiro)          → TC-M16
//   M-X8  service.js: restoreHeader inerte (cabeçalho não volta)    → TC-M5
//   M-X9  service.js: restoreBindings apagando TODOS os vínculos    → TC-M5b
//   M-X10 service.js: restoreBindings gravando `enabled: true` fixo → TC-M5 e TC-M6
//   M2    (guard de baseline de regra) → TC-F2-4 · M3 (piso de cadência) → TC-CTX-3
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const packsCatalog = require('../../srv/lib/content-packs.js');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Rejeição esperada: devolve o erro para inspeção de code/status. */
async function rejects(promise, expectedCode) {
  try {
    await promise;
  } catch (e) {
    const code = e.code ?? e.error?.code ?? e.reason?.code;
    assert.strictEqual(String(code), expectedCode, `esperava code '${expectedCode}', veio '${code}' (${e.message})`);
    return e;
  }
  throw new Error(`esperava rejeição '${expectedCode}', mas a chamada teve sucesso`);
}

(async () => {
  const cds = require('@sap/cds');

  // A maior parte da suíte entra pelo serviço CAP diretamente para manter a
  // prova rápida. Os casos de fechamento da DT de afinidade também atravessam
  // HTTP real; o usuário mocked tem exatamente os papéis exigidos pela API.
  cds.env.requires = cds.env.requires || {};
  cds.env.requires.auth = {
    kind: 'mocked',
    users: { probe: { password: 'probe', roles: ['Viewer', 'Admin', 'TenantAdmin'] } },
  };

  let test;
  let CAO_BOOT;
  try {
    test = cds.test(ROOT);
    await Promise.race([
      test,
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const {
    Sources, Rules, RuleVersions, Events, ContentPacks,
    RuleMatrices, MatrixRules, MatrixSources, MatrixVersions, MatrixNotificationTargets,
    NotificationTemplates, NotificationSettings,
  } = srv.entities;
  // Ingestão de eventos é da F4 (pipeline) — na API `Events` é @readonly. A
  // fixture escreve pela camada de banco, como o worker fará.
  const dbEvents = 'mav.context.Events';
  const dbMatrixVersions = 'mav.context.MatrixVersions';
  const FINDINGS = 'mav.context.Findings';

  // ATENÇÃO: transação do SERVIÇO, não `cds.tx` — `cds.tx().run(query)` executa
  // direto no banco e passaria POR CIMA dos handlers (guards e actions), dando
  // falso verde em todo caso de rejeição.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));
  const httpConfig = { auth: { username: 'probe', password: 'probe' }, headers: { 'accept-language': 'pt-BR' } };
  const httpGet = (url) => test.get(url, httpConfig);
  const httpPost = (url, data) => test.post(url, data, httpConfig);
  const httpPatch = (url, data) => test.patch(url, data, httpConfig);

  // ── Fixture ───────────────────────────────────────────────────────────────
  let sourceId;
  await check('TC-CTX-3: cadência — piso, teto e overlap rejeitados com code estável', async () => {
    // Piso da FONTE: 5 min < 10 (o piso do DIGEST é outro — 15, testado adiante)
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-floor', scanEveryMinutes: 5,
    }))), 'cadence_below_floor');

    // Teto: 1500 min > 1440
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-ceiling', scanEveryMinutes: 1500,
    }))), 'cadence_above_ceiling');

    // Overlap > intervalo
    await rejects(as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-overlap', scanEveryMinutes: 30, scanOverlapMinutes: 45,
    }))), 'overlap_exceeds_interval');

    // Válido: 15 min (fronteira exata do piso) com overlap 5
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'btp-audit-dev', scanEveryMinutes: 15, scanOverlapMinutes: 5,
    })));
    const created = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'btp-audit-dev' })));
    assert.ok(created, 'fonte válida não foi criada');
    sourceId = created.ID;

    // Nenhuma fonte inválida entrou.
    const all = await as((tx) => tx.run(SELECT.from(Sources)));
    assert.strictEqual(all.length, 1, `esperava 1 fonte, há ${all.length}`);
  });

  await check('TC-F2-6: enum inválido é recusado server-side (L10 — CAP não valida)', async () => {
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'r-bad', field: 'eventType', operator: 'LIKE',
    }))), 'field_invalid_value');
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'r-bad2', field: 'eventType', operator: 'EQ', criticality: 'URGENTE',
    }))), 'field_invalid_value');
    const rows = await as((tx) => tx.run(SELECT.from(Rules).where({ name: 'r-bad' })));
    assert.strictEqual(rows.length, 0, 'regra com enum inválido foi persistida');
  });

  // ── Ciclo da REGRA: catálogo e versionamento ──────────────────────────────
  // Publicar regra congela CONTEÚDO; não liga detecção nenhuma (isso é da
  // matriz — TC-M1). O que estes casos provam é o versionamento imutável.
  let ruleId;
  await check('TC-CTX-12 (a): Upsert cria a regra sem publicar', async () => {
    const rule = await call('UpsertSimpleRule', {
      name: 'Falha de login', field: 'eventType', operator: 'EQ',
      value: 'authentication.failed', criticality: 'MEDIUM',
    });
    assert.ok(rule?.ID, 'UpsertSimpleRule não devolveu a regra');
    ruleId = rule.ID;
    assert.strictEqual(rule.currentVersionNo, null, 'regra nasceu publicada — não deveria');
    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).where({ rule_ID: ruleId })));
    assert.strictEqual(versions.length, 0, 'upsert publicou versão');
  });

  await check('TC-CTX-12 (b): publish congela snapshot v1 e aponta currentVersionNo', async () => {
    const r = await call('publishRule', { rule: ruleId, note: 'inicial' });
    assert.strictEqual(r.versionNo, 1);
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(v1, 'versão 1 não persistida');
    const def = JSON.parse(v1.definition);
    assert.strictEqual(def.operator, 'EQ');
    assert.strictEqual(def.value, 'authentication.failed');
    // `sources` sai SEMPRE vazio desde o ADR-0024: escopo por fonte deixou de
    // ser da regra e passou a ser da matriz (`MatrixSources`). O campo continua
    // no JSON porque `[]` já significava "todas as fontes" — mudar o shape
    // invalidaria os snapshots publicados antes desta onda.
    assert.deepStrictEqual(def.sources, [], 'snapshot de regra voltou a carregar fonte (RuleSources ressuscitou?)');
    const rule = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: ruleId })));
    assert.strictEqual(rule.currentVersionNo, 1);
  });

  await check('TC-CTX-12 (c): dryRun avalia o snapshot publicado sobre eventos reais', async () => {
    const events = [
      { eventType: 'authentication.failed', actor: 'alice' },
      { eventType: 'authentication.failed', actor: 'bob' },
      { eventType: 'user.created', actor: 'carol' },
      { eventType: 'destination.updated', actor: 'dave' },
    ];
    await db.run(INSERT.into(dbEvents).entries(events.map((e, i) => ({
      source_ID: sourceId,
      nativeEventId: `evt-${i}`,
      payloadHash: `h${i}`,
      occurredAt: new Date(Date.now() - (i + 1) * 60000).toISOString(),
      actorId: e.actor,
      normalized: JSON.stringify(e),
    }))));

    const r = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(r.evaluated, 4, `avaliou ${r.evaluated} eventos`);
    assert.strictEqual(r.matched, 2, `esperava 2 matches, veio ${r.matched}`);
    assert.strictEqual(r.sample.length, 2);
    assert.ok(r.sample[0].event && r.sample[0].actorId, 'amostra sem identificação do evento');
  });

  await check('TC-CTX-12 (d): editar regra NÃO muda a avaliação até publicar', async () => {
    await call('UpsertSimpleRule', { ID: ruleId, operator: 'CONTAINS', value: 'destination' });
    const stillV1 = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(stillV1.matched, 2, 'edição sem publish mudou o comportamento (P3 violado)');

    const r2 = await call('publishRule', { rule: ruleId, note: 'v2 destinations' });
    assert.strictEqual(r2.versionNo, 2);
    const afterV2 = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(afterV2.matched, 1, 'v2 deveria casar só o destination.updated');
  });

  await check('TC-CTX-12 (e): revert republica o snapshot antigo como v3 (nunca UPDATE)', async () => {
    const r3 = await call('revertRule', { rule: ruleId, toVersionNo: 1 });
    assert.strictEqual(r3.versionNo, 3, 'revert deveria criar versão nova, não regravar');

    const after = await call('dryRunRule', { rule: ruleId });
    assert.strictEqual(after.matched, 2, 'pós-revert o comportamento deveria voltar ao da v1');

    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('versionNo', 'note').where({ rule_ID: ruleId }).orderBy('versionNo')));
    assert.deepStrictEqual(versions.map((v) => v.versionNo), [1, 2, 3], 'sequência de versões com buraco');
    assert.match(String(versions[2].note), /revert-to-1/);
    // v1 permanece byte a byte como publicada.
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.strictEqual(JSON.parse(v1.definition).value, 'authentication.failed', 'v1 foi alterada — imutabilidade quebrada');
  });

  await check('TC-AFN-16: dry-run lista fontes com execução e respeita fonte + afinidade', async () => {
    const systemId = cds.utils.uuid();
    const sourceCf = cds.utils.uuid();
    const sourceSemHistorico = cds.utils.uuid();
    const jobAudit = cds.utils.uuid();
    const jobCf = cds.utils.uuid();
    const eventAudit = cds.utils.uuid();
    const eventCf = cds.utils.uuid();
    const now = new Date().toISOString();
    const definition = JSON.stringify({
      field: 'eventType', operator: 'EQ', value: 'dryrun.affinity',
      criticality: 'LOW', cooldownMinutes: 0, notify: false,
      connectorType: 'AUDITLOG', sources: [],
    });

    try {
      await db.run(INSERT.into('mav.context.Systems').entries({
        ID: systemId, type: 'BTP_SUBACCOUNT', name: 'Sistema do dry-run',
      }));
      await db.run(UPDATE('mav.context.Sources').set({
        system_ID: systemId, connectorType: 'AUDITLOG',
      }).where({ ID: sourceId }));
      await db.run(INSERT.into('mav.context.Sources').entries([
        { ID: sourceCf, system_ID: systemId, destinationName: 'dryrun-cf', connectorType: 'CF_EVENTS', scanEveryMinutes: 60 },
        { ID: sourceSemHistorico, system_ID: systemId, destinationName: 'dryrun-sem-historico', connectorType: 'AUDITLOG', scanEveryMinutes: 60 },
      ]));
      await db.run(INSERT.into('mav.context.Jobs').entries([
        { ID: jobAudit, kind: 'SCAN', status: 'COMPLETED', source_ID: sourceId, scheduledAt: now, attempts: 1 },
        { ID: jobCf, kind: 'SCAN', status: 'FAILED', source_ID: sourceCf, scheduledAt: now, attempts: 1 },
      ]));
      await db.run(INSERT.into(dbEvents).entries([
        { ID: eventAudit, source_ID: sourceId, nativeEventId: 'dryrun-afn-audit', payloadHash: 'dryrun-afn-audit', occurredAt: now, normalized: JSON.stringify({ eventType: 'dryrun.affinity' }) },
        { ID: eventCf, source_ID: sourceCf, nativeEventId: 'dryrun-afn-cf', payloadHash: 'dryrun-afn-cf', occurredAt: now, normalized: JSON.stringify({ eventType: 'dryrun.affinity' }) },
      ]));

      const options = await call('listDryRunSources', {});
      const ids = options.map((o) => o.source);
      assert.ok(ids.includes(sourceId), 'fonte AUDITLOG com execução não apareceu no seletor');
      assert.ok(ids.includes(sourceCf), 'fonte CF com execução falha não apareceu — FAILED também é histórico');
      assert.ok(!ids.includes(sourceSemHistorico), 'fonte sem tentativa apareceu no seletor');
      assert.ok(options.find((o) => o.source === sourceId).label.includes('Sistema do dry-run'),
        'o rótulo não identifica o sistema escolhido');

      const automatico = await call('dryRunRule', { definition, maxEvents: 5000 });
      assert.strictEqual(automatico.matched, 1,
        'sem fonte explícita, a amostra não filtrou o conector incompatível');

      const audit = await call('dryRunRule', { definition, source: sourceId, maxEvents: 5000 });
      assert.strictEqual(audit.matched, 1, 'a fonte AUDITLOG escolhida não encontrou seu evento');

      const cfIncompativel = await call('dryRunRule', { definition, source: sourceCf, maxEvents: 5000 });
      assert.deepStrictEqual(
        { evaluated: cfIncompativel.evaluated, matched: cfIncompativel.matched, truncated: cfIncompativel.truncated },
        { evaluated: 0, matched: 0, truncated: false },
        'fonte CF incompatível não foi descartada como o motor descartaria a regra AUDITLOG',
      );

      // Mesma jornada pelo contrato público: lista carregada na hora e busca
      // restrita ao sistema/fonte + janela escolhidos pelo operador.
      const httpOptions = (await httpGet('/main/listDryRunSources()')).data.value;
      assert.ok(httpOptions.some((o) => o.source === sourceId),
        'HTTP não devolveu a fonte com histórico que o serviço devolveu');
      const httpResult = (await httpPost('/main/dryRunRule', {
        definition,
        source: sourceId,
        windowFrom: new Date(Date.parse(now) - 1000).toISOString(),
        windowTo: new Date(Date.parse(now) + 1000).toISOString(),
        maxEvents: 5000,
      })).data;
      assert.deepStrictEqual(
        { evaluated: httpResult.evaluated, matched: httpResult.matched, truncated: httpResult.truncated },
        { evaluated: 1, matched: 1, truncated: false },
        'HTTP não respeitou a fonte e a janela escolhidas',
      );
    } finally {
      await db.run(DELETE.from('mav.context.Events').where({ ID: { in: [eventAudit, eventCf] } }));
      await db.run(DELETE.from('mav.context.Jobs').where({ ID: { in: [jobAudit, jobCf] } }));
      await db.run(DELETE.from('mav.context.Sources').where({ ID: { in: [sourceCf, sourceSemHistorico] } }));
      await db.run(UPDATE('mav.context.Sources').set({ system_ID: null, connectorType: null }).where({ ID: sourceId }));
      await db.run(DELETE.from('mav.context.Systems').where({ ID: systemId }));
    }
  });

  await check('TC-F2-7: RuleVersions é imutável pela API (@readonly)', async () => {
    let updateBlocked = false;
    try {
      await as((tx) => tx.run(UPDATE(RuleVersions).set({ note: 'hack' }).where({ rule_ID: ruleId, versionNo: 1 })));
    } catch { updateBlocked = true; }
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(updateBlocked || v1.note !== 'hack', 'UPDATE em RuleVersions passou pela API');

    let deleteBlocked = false;
    try {
      await as((tx) => tx.run(DELETE.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    } catch { deleteBlocked = true; }
    const still = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: 1 })));
    assert.ok(deleteBlocked || still, 'DELETE em RuleVersions passou pela API');
  });

  await check('TC-F2-3: publicações concorrentes — uma vence, a outra recebe 409', async () => {
    const results = await Promise.allSettled([
      call('publishRule', { rule: ruleId, note: 'corrida-a' }),
      call('publishRule', { rule: ruleId, note: 'corrida-b' }),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const err = results.filter((r) => r.status === 'rejected');
    // Serialização do sqlite pode deixar as duas passarem em sequência: o que
    // NÃO pode acontecer é versão duplicada ou buraco na sequência.
    const versions = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo')));
    const nums = versions.map((v) => v.versionNo);
    assert.deepStrictEqual(nums, [...new Set(nums)], 'versão duplicada gravada');
    assert.deepStrictEqual(nums, Array.from({ length: nums.length }, (_, i) => i + 1), `sequência com buraco: ${nums}`);
    if (err.length) {
      const code = err[0].reason?.code ?? err[0].reason?.error?.code;
      assert.strictEqual(String(code), 'rule_version_conflict', `conflito reportado como '${code}'`);
    }
    say(`      (corrida: ${ok.length} publicação(ões) aceita(s), ${err.length} com 409; versões=${nums})`);
  });

  await check('TC-F2-3b: o erro REAL do driver na PK de RuleVersions é classificado como conflito', async () => {
    // A corrida acima pode serializar (sqlite) e não exercitar o 409. O elo
    // frágil — o shape do erro do driver, medido na probe da ETAPA 0.4 — é
    // provado aqui contra a tabela REAL: se o driver mudar o shape, este caso
    // falha e o mapeamento 409 vira defeito visível (nunca silencioso).
    const { isUniqueViolation } = require('../../srv/lib/errors.js');
    const existing = await as((tx) => tx.run(SELECT.one.from(RuleVersions).where({ rule_ID: ruleId }).orderBy('versionNo')));
    assert.ok(existing, 'sem versão para provocar o conflito');

    let real = null;
    try {
      await db.run(INSERT.into('mav.context.RuleVersions').entries({
        rule_ID: ruleId, versionNo: existing.versionNo,
        definition: '{}', publishedAt: new Date().toISOString(), publishedBy: 'probe', origin: 'USER',
      }));
    } catch (e) { real = e; }

    assert.ok(real, 'banco aceitou versão duplicada — a PK natural não está protegendo');
    assert.strictEqual(isUniqueViolation(real), true,
      `erro real não reconhecido como conflito: ${JSON.stringify({ code: real.code, errcode: real.errcode })}`);
  });

  await check('TC-F2-5: dryRun não persiste nada', async () => {
    const before = await as(async (tx) => ({
      versions: (await tx.run(SELECT.from(RuleVersions))).length,
      events: (await tx.run(SELECT.from(Events))).length,
      rules: (await tx.run(SELECT.from(Rules))).length,
    }));
    await call('dryRunRule', { definition: JSON.stringify({ field: 'eventType', operator: 'IS_SET' }), maxEvents: 10 });
    const after = await as(async (tx) => ({
      versions: (await tx.run(SELECT.from(RuleVersions))).length,
      events: (await tx.run(SELECT.from(Events))).length,
      rules: (await tx.run(SELECT.from(Rules))).length,
    }));
    assert.deepStrictEqual(after, before, 'dryRun alterou o estado persistido');
  });

  await check('TC-F2-5b: dryRun recusa definição inválida e regra não publicada', async () => {
    await rejects(call('dryRunRule', { definition: '{"field":"x","operator":"REGEX","value":".*"}' }), 'rule_definition_invalid');
    await rejects(call('dryRunRule', { definition: 'não é json' }), 'rule_definition_invalid');
    // O campo é uma chave REAL do vocabulário: o que este caso mede é a recusa
    // por FALTA DE PUBLICAÇÃO, e um campo inventado seria recusado antes disso
    // — a regra nem chegaria a existir para o `dryRun` julgar.
    const virgin = await call('UpsertSimpleRule', { name: 'sem publicação', field: 'actorId', operator: 'IS_SET' });
    await rejects(call('dryRunRule', { rule: virgin.ID }), 'rule_not_published');
  });

  // ── Content packs ────────────────────────────────────────────────────────
  await check('TC-F2-4: pack instala, é idempotente e a baseline fica protegida', async () => {
    const first = await call('installContentPack', { packId: 'btp-auditlog-compliance' });
    assert.strictEqual(first.skipped, false);
    const esperadas = packsCatalog.byId('btp-auditlog-compliance').rules.length;
    assert.strictEqual(first.rulesCreated, esperadas, `esperava ${esperadas} regras, vieram ${first.rulesCreated}`);
    // O pack VIRA matriz (ADR-0024): o chamador recebe o ponteiro do que ativar.
    assert.ok(first.matrixId, 'installContentPack não devolveu a matriz gerenciada');

    const packRules = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(packRules.length, esperadas);
    assert.ok(packRules.every((r) => r.baselineProtected === true), 'baselineProtected não herdada do pack');
    assert.ok(packRules.every((r) => r.currentVersionNo === 1), 'regra de pack sem versão publicada');

    // O VALOR da chave é o mecanismo inteiro da rename-safety (P5) em tenant
    // recém-instalado: comparado contra o catálogo REAL, não só verificado como
    // truthy. Gravar a chave errada aqui reabriria a DT-CTX-PACK-RULEKEY-01 em
    // silêncio — o sync trataria o rename seguinte como remove+create.
    const catalogo = packsCatalog.byId('btp-auditlog-compliance');
    assert.deepStrictEqual(
      new Map(packRules.map((r) => [r.name, r.ruleKey])),
      // O catálogo é bilíngue e o banco guarda o canônico en ([ADR-0032]):
      // indexar pelo objeto cru compararia identidade de objeto, nunca texto.
      new Map(catalogo.rules.map((r) => [packsCatalog.canonicalText(r.name), r.ruleKey])),
      'ruleKey gravado na instalação diverge do catálogo'
    );

    // Idempotência: segunda instalação não duplica nada — e devolve a MESMA
    // matriz, porque o chamador precisa do mesmo ponteiro nas duas passadas.
    const second = await call('installContentPack', { packId: 'btp-auditlog-compliance' });
    assert.deepStrictEqual({ created: second.rulesCreated, skipped: second.skipped }, { created: 0, skipped: true });
    assert.strictEqual(second.matrixId, first.matrixId, 'reinstalação apontou para outra matriz');
    const afterSecond = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(afterSecond.length, esperadas, 'segunda instalação duplicou regras');

    // GUARDA (M2): baseline não pode ser removida nem desativada.
    const target = packRules[0];
    await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: target.ID }))), 'rule_baseline_protected');
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: target.ID }))), 'rule_baseline_protected');
    // A action passou a recusar CONTEÚDO gerenciado antes de olhar baseline —
    // a mesma ordem do PATCH (DT-CTX-UPSERT-PACK-GUARD-01). Antes do fix ela
    // simplesmente REESCREVIA o valor quando a regra não era protegida; aqui a
    // regra é PACK e protegida, então os dois motivos valem e o que responde é
    // o primeiro, igual no caminho vizinho.
    await rejects(call('UpsertSimpleRule', { ID: target.ID, value: 'outra-coisa' }), 'rule_pack_content_immutable');
    let httpGuard;
    try {
      await httpPatch(`/main/Rules(${target.ID})`, { connectorType: 'CF_EVENTS' });
    } catch (e) {
      httpGuard = { status: e.response?.status, code: e.response?.data?.error?.code };
    }
    assert.deepStrictEqual(httpGuard, { status: 403, code: 'rule_pack_content_immutable' },
      'PATCH HTTP da afinidade managed não devolveu o contrato 403 esperado');
    // E o motivo de BASELINE continua vivo pela action, no que é dela:
    await rejects(call('UpsertSimpleRule', { ID: target.ID, enabled: false }), 'rule_baseline_protected');

    const still = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: target.ID })));
    assert.ok(still && still.enabled === true, 'regra de baseline foi removida/desativada');
  });

  await check('TC-F2-4b: catálogo reflete instalação; pack inexistente → 404', async () => {
    const list = await call('listContentPacks', {});
    // Por packId, nunca por posição/contagem: o catálogo cresce (a F4c trouxe o
    // `connectivity-baseline`) e amarrar o caso ao tamanho fazia o pack novo
    // derrubar um teste que não é sobre ele.
    assert.ok(list.length >= 2, `catálogo com ${list.length} pack(s) — o de conectividade sumiu?`);
    const compliance = list.find((p) => p.packId === 'btp-auditlog-compliance');
    assert.ok(compliance, 'btp-auditlog-compliance ausente do catálogo');
    assert.strictEqual(compliance.installed, true);
    assert.strictEqual(compliance.ruleCount, packsCatalog.byId('btp-auditlog-compliance').rules.length);
    assert.ok(!list.some((p) => ['btp-audit-baseline', 'btp-auditlog-corpus'].includes(p.packId)), 'pack descontinuado servido pelo catálogo');
    // Pack opt-in (F4c): está no catálogo e NÃO nasce instalado — o cliente
    // decide se quer ser avisado de silêncio de fonte.
    const conectividade = list.find((p) => p.packId === 'connectivity-baseline');
    assert.ok(conectividade, 'connectivity-baseline ausente do catálogo');
    assert.strictEqual(conectividade.installed, false, 'pack opt-in nasceu instalado');
    await rejects(call('installContentPack', { packId: 'não-existe' }), 'content_pack_not_found');
  });

  // ── Matrizes: a unidade de ativação (ADR-0024) ────────────────────────────
  //
  // TC-B1/B2/B4/B4b (ativação POR PACK) foram REMOVIDOS junto com
  // `copyContentPack`, `setPackEnabled` e `ContentPacks.enabled/origin/trilha`:
  // o que eles provavam vive agora em TC-M1 (trilha da ativação), TC-M11
  // (desativar a baseline é PERMITIDO — não existe mais 403 aqui) e TC-M12
  // (cópia inerte, agora por construção do modelo e não por um flag).

  const classifier = require('../../srv/lib/classifier.js');
  const silent = { info: () => {}, warn: () => {}, error: () => {} };

  let evtSeq = 0;
  /** Evento novo (sempre pendente) para exercitar o classificador. */
  async function seedEvent(eventType) {
    const tag = `m-evt-${++evtSeq}`;
    await db.run(INSERT.into(dbEvents).entries({
      source_ID: sourceId, nativeEventId: tag, payloadHash: `h-${tag}`,
      occurredAt: new Date().toISOString(), actorId: 'ator@teste',
      normalized: JSON.stringify({ eventType, actorId: 'ator@teste' }),
    }));
    return tag;
  }
  const classify = () => classifier.classifyPending(db, { cds, sourceId, logger: silent });
  /** Achados DESTA matriz — a contagem é o que prova detecção (status é do cooldown). */
  const findingsOf = (matrixId) => db.run(
    SELECT.from(FINDINGS).columns('ID', 'rule_ID', 'versionNo', 'criticality', 'status').where({ matrix_ID: matrixId })
  );

  /** Cria a matriz pela API com ID conhecido — o INSERT não devolve o gerado. */
  async function newMatrix(name, hostilePayload = {}) {
    const ID = cds.utils.uuid();
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ ID, name, ...hostilePayload })));
    return ID;
  }
  const bind = (matrixId, ruleId, extra = {}) =>
    as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: matrixId, rule_ID: ruleId, ...extra })));
  const matrixRow = (id) => as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: id })));
  const bindingsOf = (id) => as((tx) => tx.run(SELECT.from(MatrixRules).where({ matrix_ID: id }).orderBy('sortOrder')));
  const versionsOf = (id) => as((tx) => tx.run(
    SELECT.from(MatrixVersions).columns('version', 'snapshotHash', 'snapshotRules').where({ matrix_ID: id }).orderBy('version')
  ));

  let ruleAuth;
  let ruleDest;
  await check('fixture: regra publicada é CATÁLOGO — sem matriz, 0 avaliações (ADR-0024)', async () => {
    // `cooldownMinutes: 0` de propósito: a supressão por (regra, fonte) é
    // provada em TC-M8 (suíte do classifier); aqui ela só embaralharia as
    // contagens de achado de um caso para o outro.
    const a = await call('UpsertSimpleRule', {
      name: 'M — falha de autenticação', field: 'eventType', operator: 'EQ',
      value: 'authentication.failed', criticality: 'MEDIUM', cooldownMinutes: 0,
    });
    const b = await call('UpsertSimpleRule', {
      name: 'M — destination alterada', field: 'eventType', operator: 'EQ',
      value: 'destination.updated', criticality: 'HIGH', cooldownMinutes: 0,
    });
    ruleAuth = a.ID;
    ruleDest = b.ID;
    assert.strictEqual((await call('publishRule', { rule: ruleAuth, note: 'v1' })).versionNo, 1);
    assert.strictEqual((await call('publishRule', { rule: ruleDest, note: 'v1' })).versionNo, 1);

    // Duas regras publicadas + a baseline inteira instalada e NENHUMA matriz
    // ativa: a varredura tem de sair vazia. É a dormência por construção.
    await seedEvent('authentication.failed');
    await seedEvent('destination.updated');
    const stats = await classify();
    const all = await db.run(SELECT.from(FINDINGS).columns('ID'));
    assert.strictEqual(all.length, 0,
      `regra publicada avaliou sem matriz ativa — ${all.length} achado(s), stats=${JSON.stringify(stats)}`);
    assert.strictEqual(stats.matrices, 0, `${stats.matrices} matriz(es) elegível(is) sem ninguém ter ativado nada`);
  });

  let m1;
  await check('TC-M1: matriz nasce draft/inativa/sem versão; publishMatrix NÃO ativa; setMatrixActive grava a trilha', async () => {
    // Payload HOSTIL: o cliente tentando nascer ativo, publicado e gerenciado.
    m1 = await newMatrix('M1 — ciclo de vida', {
      active: true, status: 'published', publishedVersion: 7, draftVersion: 7,
      origin: 'MAV', baselineProtected: true, publishedBy: 'forjado', activeChangedBy: 'forjado',
    });
    const born = await matrixRow(m1);
    assert.deepStrictEqual({
      status: born.status, active: born.active,
      publishedVersion: born.publishedVersion ?? null, draftVersion: born.draftVersion ?? null,
      origin: born.origin, baselineProtected: born.baselineProtected,
      publishedBy: born.publishedBy ?? null, activeChangedBy: born.activeChangedBy ?? null,
    }, {
      status: 'draft', active: false, publishedVersion: null, draftVersion: null,
      origin: 'USER', baselineProtected: false, publishedBy: null, activeChangedBy: null,
    }, 'a matriz não nasceu inerte (ADR-0024 decisão 4)');

    await bind(m1, ruleAuth, { sortOrder: 0 });

    const pub = await call('publishMatrix', { matrix: m1, comment: 'v1' });
    assert.strictEqual(pub.version, 1);
    assert.strictEqual(String(pub.snapshotHash).length, 64, 'snapshotHash não é sha256 hex');

    const afterPublish = await matrixRow(m1);
    // GUARDA (M-M1): publicar congela conteúdo; ligar vigilância é outro ato.
    assert.strictEqual(afterPublish.active, false, 'publishMatrix ATIVOU a matriz (mutação M-M1)');
    assert.strictEqual(afterPublish.activeChangedBy ?? null, null, 'publish escreveu trilha de ATIVAÇÃO');
    assert.strictEqual(afterPublish.status, 'published');
    assert.strictEqual(afterPublish.publishedVersion, 1);
    assert.strictEqual(afterPublish.draftVersion ?? null, null);
    assert.ok(afterPublish.publishedBy, 'publicação sem autor na trilha');
    assert.ok(Number.isFinite(Date.parse(afterPublish.publishedAt)), `publishedAt ilegível: ${afterPublish.publishedAt}`);

    const [v1] = await versionsOf(m1);
    assert.strictEqual(v1.snapshotHash, pub.snapshotHash, 'o hash devolvido não é o da versão gravada');
    assert.deepStrictEqual(JSON.parse(v1.snapshotRules).map((e) => e.rule_ID), [ruleAuth], 'snapshot da v1 com conteúdo errado');

    // Publicada e INATIVA = dormente: o conteúdo existe e não vigia.
    await seedEvent('authentication.failed');
    await classify();
    assert.strictEqual((await findingsOf(m1)).length, 0, 'matriz publicada porém INATIVA detectou');

    // A máquina de estados e a trilha NÃO são graváveis por PATCH: aceitá-las
    // ligaria vigilância sem dizer quem ligou, deixaria o cliente assinar a
    // publicação e apontaria `publishedVersion` para uma versão revogada sem
    // rollback. O servidor FORÇA o valor (mesma política do CREATE acima).
    await as((tx) => tx.run(UPDATE(RuleMatrices).set({
      active: true, activeChangedBy: 'auditoria-forjada', activeChangedAt: '2020-01-01T00:00:00.000Z',
      status: 'draft', publishedVersion: 99, draftVersion: 99, publishedBy: 'forjado-pelo-cliente',
    }).where({ ID: m1 })));
    const forjada = await matrixRow(m1);
    assert.deepStrictEqual({
      active: forjada.active, activeChangedBy: forjada.activeChangedBy ?? null,
      activeChangedAt: forjada.activeChangedAt ?? null, status: forjada.status,
      publishedVersion: forjada.publishedVersion, draftVersion: forjada.draftVersion ?? null,
    }, {
      active: false, activeChangedBy: null, activeChangedAt: null,
      status: 'published', publishedVersion: 1, draftVersion: null,
    }, 'PATCH direto moveu a máquina de estados/trilha da matriz');
    assert.notStrictEqual(forjada.publishedBy, 'forjado-pelo-cliente',
      'o cliente assinou a trilha de publicação pelo cabeçalho');
    await seedEvent('authentication.failed');
    await classify();
    assert.strictEqual((await findingsOf(m1)).length, 0,
      'PATCH {active:true} ligou a vigilância sem passar pela action (e sem trilha)');

    const on = await call('setMatrixActive', { matrix: m1, active: true });
    assert.strictEqual(on.active, true, 'setMatrixActive(true) não ligou a matriz');
    assert.ok(on.activeChangedBy, 'ativação sem autor na trilha — a auditoria não sabe quem ligou');
    assert.ok(Number.isFinite(Date.parse(on.activeChangedAt)), `activeChangedAt ilegível: ${on.activeChangedAt}`);

    await seedEvent('authentication.failed');

    // Quantos eventos estão REPRESADOS neste ponto? Enquanto nenhuma matriz
    // esteve ativa, o classificador não consumiu nada — os eventos ficaram
    // pendentes esperando avaliador (DT-CTX-ATIVACAO-CLASSIFICACAO-01,
    // caminho "b"). Ativar avalia o acumulado inteiro, e é esse o número.
    //
    // Medido em vez de cravado: o acumulado depende de quantos eventos os casos
    // anteriores deste arquivo semearam, e um literal aqui quebraria a cada caso
    // novo — dando a impressão de regressão onde só houve fixture a mais.
    // Só os que a regra desta matriz casa: o acumulado tem eventos de outros
    // tipos, semeados por casos vizinhos, e eles não viram achado.
    const represados = (await db.run(
      SELECT.from(dbEvents).columns('normalized').where({ source_ID: sourceId, classifiedAt: null })
    )).filter((e) => {
      try { return JSON.parse(e.normalized)?.eventType === 'authentication.failed'; }
      catch { return false; }
    }).length;
    assert.ok(represados > 0, 'pré-condição: sem matriz ativa, os eventos tinham de estar pendentes');

    const stats = await classify();
    const found = await findingsOf(m1);
    assert.strictEqual(found.length, represados,
      `ativar deveria avaliar os ${represados} eventos represados, vieram ${found.length} achados`);
    assert.strictEqual(found[0].rule_ID, ruleAuth);
    assert.strictEqual(found[0].versionNo, 1, 'o achado não pinou a versão de regra do snapshot');
    assert.strictEqual(found[0].criticality, 'MEDIUM', 'criticidade do achado não veio do snapshot');
    say(`      (M1: 0 achado(s) dormente → ${found.length} após ativar; stats=${JSON.stringify(stats)})`);
  });

  await check('TC-M5: editar vínculo abre rascunho; o motor segue na vN; discardDraft RESTAURA os vínculos da vN', async () => {
    const m5 = await newMatrix('M5 — rascunho e descarte');
    await bind(m5, ruleAuth, { sortOrder: 0 });
    assert.strictEqual((await call('publishMatrix', { matrix: m5, comment: 'v1 — só a regra de login' })).version, 1);
    await call('setMatrixActive', { matrix: m5, active: true });

    // Rascunho por DUAS vias: regra nova no conjunto e override mexido no
    // vínculo que já existia.
    await bind(m5, ruleDest, { sortOrder: 1 });
    await as((tx) => tx.run(UPDATE(MatrixRules).set({ criticalityOverride: 'CRITICAL' })
      .where({ matrix_ID: m5, rule_ID: ruleAuth })));

    const drafted = await matrixRow(m5);
    assert.strictEqual(drafted.status, 'draft', 'mexer na composição não abriu rascunho');
    assert.strictEqual(drafted.draftVersion, 2, 'draftVersion não aponta a próxima publicação');
    assert.strictEqual(drafted.publishedVersion, 1, 'o rascunho mexeu na versão publicada');

    // O motor continua na v1: o evento do RASCUNHO (destination.updated) não
    // gera nada, e o da v1 (authentication.failed) continua gerando — com a
    // criticidade da v1, não com o override do rascunho.
    const antes = (await findingsOf(m5)).length;
    await seedEvent('destination.updated');
    await seedEvent('authentication.failed');
    await classify();
    const depois = await findingsOf(m5);
    assert.strictEqual(depois.filter((f) => f.rule_ID === ruleDest).length, 0, 'vínculo de RASCUNHO chegou ao motor');
    assert.strictEqual(depois.length, antes + 1, `esperava ${antes + 1} achado(s) da v1, vieram ${depois.length}`);
    assert.ok(depois.every((f) => f.criticality === 'MEDIUM'), 'override do RASCUNHO vazou para o achado');

    // O cliente DESLIGA o vínculo que já existia na v1 e mexe no cabeçalho: são
    // as duas dimensões que o descarte trata de forma OPOSTA — `enabled` é
    // liveness (tem de sobreviver) e o cabeçalho é conteúdo (tem de voltar).
    await as((tx) => tx.run(UPDATE(MatrixRules).set({ enabled: false })
      .where({ matrix_ID: m5, rule_ID: ruleAuth })));
    await as((tx) => tx.run(UPDATE(RuleMatrices)
      .set({ description: 'texto que só existe no rascunho', firstMatchWins: true }).where({ ID: m5 })));

    // Descarte: a matriz volta a ser exatamente a v1.
    const back = await call('discardDraft', { matrix: m5 });
    assert.strictEqual(back.status, 'published');
    assert.strictEqual(back.draftVersion ?? null, null);
    assert.strictEqual(back.publishedVersion, 1);
    assert.strictEqual(back.active, true, 'descartar rascunho mexeu na ATIVAÇÃO (liveness não é conteúdo)');
    // CABEÇALHO: `MatrixVersions` guarda name/description/firstMatchWins
    // justamente para isto. Sem restaurá-los a matriz volta a 'published'
    // declarando a v1 com o valor do rascunho — e a publicação SEGUINTE
    // congelaria a mudança que o operador acabou de jogar fora.
    assert.strictEqual(back.firstMatchWins, false, 'discardDraft não restaurou o firstMatchWins da v1');
    assert.strictEqual(back.description ?? null, null, 'discardDraft não restaurou a description da v1');
    assert.strictEqual(back.name, 'M5 — rascunho e descarte', 'discardDraft trocou o nome da matriz');

    const restored = await bindingsOf(m5);
    assert.deepStrictEqual(restored.map((b) => b.rule_ID), [ruleAuth], 'discardDraft não removeu o vínculo criado no rascunho');
    assert.strictEqual(restored[0].criticalityOverride ?? null, null, 'discardDraft não restaurou o override da v1');
    assert.strictEqual(restored[0].enabled, false,
      'discardDraft RELIGOU um vínculo que o cliente havia desligado — vigilância voltando sozinha');
    assert.strictEqual((await versionsOf(m5)).length, 1, 'descartar rascunho publicou versão');
  });

  await check('TC-AJ-SHM-4: liveness NÃO abre rascunho — `MatrixRules.enabled` e `MatrixSources.active` (B5/S4)', async () => {
    // Os flags de liveness ficam FORA do snapshot de propósito (`matrices.js`:
    // "desligar uma regra não pode exigir republicação da matriz"), e a tela
    // promete isso em letras: "Vale na hora, sem precisar publicar". Flipar
    // para rascunho ao mexer neles desmentia as duas coisas — a matriz passava
    // a exigir uma publicação que não muda snapshot nenhum, e a tarja de
    // "alterações não publicadas" acendia para quem não alterou conteúdo.
    const m = await newMatrix('S4 — liveness não é conteúdo');
    await bind(m, ruleAuth, { sortOrder: 1 });
    await as((tx) => tx.run(INSERT.into(MatrixSources).entries({
      matrix_ID: m, source_ID: sourceId, processingOrder: 1,
    })));
    assert.strictEqual((await call('publishMatrix', { matrix: m, comment: 'v1' })).version, 1);
    assert.strictEqual((await matrixRow(m)).status, 'published', 'pré-condição: a matriz tinha de estar publicada');

    await as((tx) => tx.run(UPDATE(MatrixRules).set({ enabled: false }).where({ matrix_ID: m, rule_ID: ruleAuth })));
    let row = await matrixRow(m);
    assert.strictEqual(row.status, 'published',
      'desligar o vínculo abriu rascunho: `enabled` é liveness, não viaja no snapshot, e a tela promete "vale na hora"');
    assert.strictEqual(row.draftVersion ?? null, null, 'desligar o vínculo marcou uma próxima publicação');

    await as((tx) => tx.run(UPDATE(MatrixSources).set({ active: false }).where({ matrix_ID: m, source_ID: sourceId })));
    row = await matrixRow(m);
    assert.strictEqual(row.status, 'published',
      'pausar a fonte no escopo abriu rascunho: `MatrixSources.active` é liveness pela mesma razão');

    // O gêmeo LEGÍTIMO: campo que VIAJA no snapshot continua abrindo rascunho.
    await as((tx) => tx.run(UPDATE(MatrixRules).set({ sortOrder: 7 }).where({ matrix_ID: m, rule_ID: ruleAuth })));
    row = await matrixRow(m);
    assert.strictEqual(row.status, 'draft',
      'mexer no `sortOrder` NÃO abriu rascunho — ele viaja no snapshot e a guarda barrou o caminho legítimo');
    assert.strictEqual(row.draftVersion, 2, 'o rascunho legítimo não apontou a próxima publicação');

    // E a composição continua sendo composição: remover vínculo abre rascunho.
    await call('publishMatrix', { matrix: m, comment: 'v2' });
    await as((tx) => tx.run(DELETE.from(MatrixRules).where({ matrix_ID: m, rule_ID: ruleAuth })));
    assert.strictEqual((await matrixRow(m)).status, 'draft',
      'remover vínculo deixou de abrir rascunho — o filtro por campo vazou para CREATE/DELETE');
  });

  await check('TC-M5b: discardDraft preserva o vínculo de regra SEM publicação (ele nunca esteve no snapshot)', async () => {
    const m5b = await newMatrix('M5b — vínculo fora do snapshot');
    const semVersao = await call('UpsertSimpleRule', {
      name: 'M — regra ainda não publicada', field: 'eventType', operator: 'EQ', value: 'never.published',
    });
    await bind(m5b, ruleAuth, { sortOrder: 0 });
    await bind(m5b, semVersao.ID, { sortOrder: 1, criticalityOverride: 'CRITICAL' });
    assert.strictEqual((await call('publishMatrix', { matrix: m5b, comment: 'v1' })).version, 1);

    const [v1] = await versionsOf(m5b);
    assert.strictEqual(JSON.parse(v1.snapshotRules).length, 1,
      'regra sem publicação não pode entrar no snapshot (é o que torna o vínculo dela invisível ao descarte)');

    // Rascunho por outra via; o descarte não pode cobrar de quem estava fora do
    // congelamento: apagar esse vínculo destruiria configuração (sortOrder,
    // override) que NINGUÉM descartou, e publicar a regra depois não a traria.
    await as((tx) => tx.run(UPDATE(MatrixRules).set({ sortOrder: 9 }).where({ matrix_ID: m5b, rule_ID: ruleAuth })));
    await call('discardDraft', { matrix: m5b });

    const restored = await bindingsOf(m5b);
    const orfao = restored.find((b) => b.rule_ID === semVersao.ID);
    assert.ok(orfao, 'o descarte apagou o vínculo de uma regra não publicada');
    assert.strictEqual(orfao.criticalityOverride, 'CRITICAL', 'o vínculo preservado perdeu o override do cliente');
    assert.strictEqual(restored.find((b) => b.rule_ID === ruleAuth).sortOrder, 0,
      'o vínculo que ESTAVA no snapshot não voltou ao sortOrder da v1');
  });

  await check('TC-M6: rollback(v1) com a v2 vigente publica v3 com o conteúdo da v1 (histórico 1,2,3 denso)', async () => {
    const m6 = await newMatrix('M6 — rollback');
    await bind(m6, ruleAuth, { sortOrder: 0 });
    const v1 = await call('publishMatrix', { matrix: m6, comment: 'v1' });
    await bind(m6, ruleDest, { sortOrder: 1 });
    const v2 = await call('publishMatrix', { matrix: m6, comment: 'v2 — com a segunda regra' });
    assert.deepStrictEqual([v1.version, v2.version], [1, 2]);
    assert.notStrictEqual(v2.snapshotHash, v1.snapshotHash, 'a v2 saiu com o mesmo snapshot da v1');

    // O cliente desliga o vínculo antes de voltar: `rollbackMatrix` percorre o
    // MESMO restoreBindings do descarte, e liveness não é conteúdo aqui também.
    await as((tx) => tx.run(UPDATE(MatrixRules).set({ enabled: false })
      .where({ matrix_ID: m6, rule_ID: ruleAuth })));

    const v3 = await call('rollbackMatrix', { matrix: m6, toVersion: 1 });
    assert.strictEqual(v3.version, 3, 'rollback regravou versão em vez de publicar uma nova');
    assert.strictEqual(v3.snapshotHash, v1.snapshotHash, 'a v3 não carrega o conteúdo da v1');

    const versions = await versionsOf(m6);
    assert.deepStrictEqual(versions.map((v) => v.version), [1, 2, 3], 'histórico com buraco (ou versão sobrescrita)');
    assert.strictEqual(versions[0].snapshotHash, v1.snapshotHash, 'a v1 foi reescrita pelo rollback');
    assert.strictEqual(versions[1].snapshotHash, v2.snapshotHash, 'a v2 foi reescrita pelo rollback');

    const after = await matrixRow(m6);
    assert.strictEqual(after.publishedVersion, 3);
    assert.strictEqual(after.status, 'published');
    assert.strictEqual(after.active, false, 'rollback ATIVOU a matriz');
    const voltaram = await bindingsOf(m6);
    assert.deepStrictEqual(voltaram.map((b) => b.rule_ID), [ruleAuth],
      'os vínculos não voltaram ao conteúdo da v1');
    assert.strictEqual(voltaram[0].enabled, false,
      'rollbackMatrix RELIGOU um vínculo que o cliente havia desligado — vigilância voltando sozinha');

    await rejects(call('rollbackMatrix', { matrix: m6, toVersion: 99 }), 'matrix_version_not_found');
  });

  await check('TC-M17: publicações concorrentes da matriz — uma vence, a outra recebe 409 matrix_version_conflict', async () => {
    const m17 = await newMatrix('M17 — corrida de publicação');
    await bind(m17, ruleAuth, { sortOrder: 0 });
    await call('publishMatrix', { matrix: m17, comment: 'v1' });

    const results = await Promise.allSettled([
      call('publishMatrix', { matrix: m17, comment: 'corrida-a' }),
      call('publishMatrix', { matrix: m17, comment: 'corrida-b' }),
    ]);
    const err = results.filter((r) => r.status === 'rejected');
    const nums = (await versionsOf(m17)).map((v) => v.version);
    assert.deepStrictEqual(nums, [...new Set(nums)], 'versão de matriz duplicada gravada');
    assert.deepStrictEqual(nums, Array.from({ length: nums.length }, (_, i) => i + 1), `sequência com buraco: ${nums}`);
    if (err.length) {
      const code = err[0].reason?.code ?? err[0].reason?.error?.code;
      assert.strictEqual(String(code), 'matrix_version_conflict', `conflito reportado como '${code}'`);
    }

    // O sqlite pode serializar a corrida acima e não exercitar o 409. O elo
    // frágil — erro REAL da PK (matrix, version) virando 409 tipado — é provado
    // aqui contra a tabela real, com a versão seguinte já ocupada por "quem
    // venceu": é exatamente o estado que o perdedor encontra.
    const antes = await matrixRow(m17);
    await db.run(INSERT.into(dbMatrixVersions).entries({
      matrix_ID: m17, version: antes.publishedVersion + 1,
      snapshotRules: '[]', snapshotHash: 'f'.repeat(64),
      publishedBy: 'probe-corrida', publishedAt: new Date().toISOString(),
    }));
    await rejects(call('publishMatrix', { matrix: m17, comment: 'perdedor' }), 'matrix_version_conflict');
    const depois = await matrixRow(m17);
    assert.strictEqual(depois.publishedVersion, antes.publishedVersion,
      'a publicação perdedora avançou o ponteiro da matriz mesmo tendo falhado');
    say(`      (corrida: ${results.length - err.length} aceita(s), ${err.length} com 409; versões=${nums})`);
  });

  let mavMatrix;
  await check('TC-M11: desativar a matriz MAV/baseline é PERMITIDO (200 + trilha) e a detecção dela cala', async () => {
    const pack = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: 'btp-auditlog-compliance' })));
    mavMatrix = pack.matrix_ID;
    assert.ok(mavMatrix, 'o pack instalado não ficou ligado a matriz nenhuma');

    const m = await matrixRow(mavMatrix);
    assert.deepStrictEqual({
      origin: m.origin, baselineProtected: m.baselineProtected,
      active: m.active, status: m.status, publishedVersion: m.publishedVersion,
    }, { origin: 'MAV', baselineProtected: true, active: false, status: 'published', publishedVersion: 1 },
      'a matriz gerenciada não nasceu MAV/protegida/INATIVA publicada na v1');
    assert.strictEqual((await bindingsOf(mavMatrix)).length, packsCatalog.byId('btp-auditlog-compliance').rules.length,
      'a matriz do pack não vinculou todas as regras do catálogo');

    const on = await call('setMatrixActive', { matrix: mavMatrix, active: true });
    assert.strictEqual(on.active, true, 'a baseline não pôde ser ATIVADA');
    // `source.silent` casa `audit-source-silent` do pack (cooldown 0).
    await seedEvent('source.silent');
    await classify();
    const detectados = (await findingsOf(mavMatrix)).length;
    assert.ok(detectados > 0, 'baseline ativa não detectou nada');

    // NÃO existe 403 aqui (P3): o erro `matrix_baseline_protected` nem existe no
    // contrato — o que a baseline protege é CONTEÚDO/composição (TC-M16), nunca
    // a decisão de quem opera sobre o que vigia.
    assert.strictEqual(require('../../srv/lib/errors.js').MESSAGES.matrix_baseline_protected, undefined,
      'voltou a existir erro de baseline no estado operacional (P3)');

    const off = await call('setMatrixActive', { matrix: mavMatrix, active: false });
    assert.strictEqual(off.active, false, 'a baseline não pôde ser DESATIVADA — 403 indevido (P3)');
    // A trilha vale nos DOIS sentidos: quem calou a vigilância é a pergunta que
    // a auditoria faz primeiro.
    assert.ok(off.activeChangedBy, 'desligar sem autor na trilha');
    assert.ok(Number.isFinite(Date.parse(off.activeChangedAt)), 'desligar sem data legível na trilha');

    await seedEvent('source.silent');
    await classify();
    assert.strictEqual((await findingsOf(mavMatrix)).length, detectados,
      'a matriz desativada continuou detectando');
  });

  await check('TC-M12: copyMatrix nasce INERTE com vínculos/fontes/destinatários; copyRule nasce solta e inerte', async () => {
    // Escopo por fonte e lista de destinatários são estado OPERACIONAL: valem
    // na matriz gerenciada e precisam viajar na cópia.
    await as((tx) => tx.run(INSERT.into(MatrixSources).entries({
      matrix_ID: mavMatrix, source_ID: sourceId, processingOrder: 3,
    })));
    await as((tx) => tx.run(INSERT.into(MatrixNotificationTargets).entries({
      ID: cds.utils.uuid(), matrix_ID: mavMatrix, address: 'seguranca@cliente.exemplo',
    })));

    const copia = await call('copyMatrix', { matrix: mavMatrix });
    assert.deepStrictEqual({
      origin: copia.origin, baselineProtected: copia.baselineProtected, status: copia.status,
      active: copia.active, publishedVersion: copia.publishedVersion ?? null, draftVersion: copia.draftVersion ?? null,
    }, { origin: 'USER', baselineProtected: false, status: 'draft', active: false, publishedVersion: null, draftVersion: null },
      'a cópia não nasceu inerte (draft, inativa, sem versão) nem se soltou da gestão MAV');
    assert.ok(String(copia.name).startsWith('Cópia — '), `nome da cópia inesperado: ${copia.name}`);
    assert.strictEqual((await versionsOf(copia.ID)).length, 0, 'a cópia nasceu com histórico de publicação');

    assert.deepStrictEqual(
      (await bindingsOf(copia.ID)).map((b) => b.rule_ID).sort(),
      (await bindingsOf(mavMatrix)).map((b) => b.rule_ID).sort(),
      'os vínculos não foram copiados'
    );
    const copyScopes = await as((tx) => tx.run(SELECT.from(MatrixSources).where({ matrix_ID: copia.ID })));
    assert.deepStrictEqual(copyScopes.map((s) => s.source_ID), [sourceId], 'o escopo por fonte não foi copiado');
    assert.strictEqual(copyScopes[0].processingOrder, 3, 'o escopo copiado perdeu a ordem de processamento');
    const copyTargets = await as((tx) => tx.run(SELECT.from(MatrixNotificationTargets).where({ matrix_ID: copia.ID })));
    assert.deepStrictEqual(copyTargets.map((t) => t.address), ['seguranca@cliente.exemplo'],
      'a cópia saiu sem a lista de destinatários — sairia muda no primeiro digest');

    // Cópia de matriz não avalia: nunca publicou e nunca foi ativada.
    await seedEvent('authentication.failed');
    await classify();
    assert.strictEqual((await findingsOf(copia.ID)).length, 0, 'a cópia da matriz detectou sem publicação nem ativação');

    // copyRule: catálogo puro — sem vínculo com matriz nenhuma, sem avaliação.
    // É o cenário exato do operador ("copiar uma regra não gera conteúdo").
    const copiaRegra = await call('copyRule', { rule: ruleAuth });
    assert.strictEqual(copiaRegra.origin, 'USER');
    assert.strictEqual(copiaRegra.baselineProtected, false, 'a cópia herdou a proteção de baseline');
    assert.strictEqual(copiaRegra.currentVersionNo, 1, 'a cópia da regra saiu sem versão publicada');
    assert.strictEqual(
      (await as((tx) => tx.run(SELECT.from(MatrixRules).where({ rule_ID: copiaRegra.ID })))).length, 0,
      'copyRule vinculou a cópia a alguma matriz'
    );
    await seedEvent('authentication.failed');
    await classify();
    assert.strictEqual(
      (await db.run(SELECT.from(FINDINGS).columns('ID').where({ rule_ID: copiaRegra.ID }))).length, 0,
      'a regra copiada avaliou sozinha (ADR-0024)'
    );
  });

  await check('TC-M16: composição da matriz MAV é da MAV (403); o estado operacional continua do cliente (200)', async () => {
    const antes = (await bindingsOf(mavMatrix)).map((b) => b.rule_ID).sort();
    assert.ok(antes.length, 'sem vínculos para exercitar o guard');

    // COMPOSIÇÃO: quais regras a matriz contém, e a matriz inteira.
    await rejects(bind(mavMatrix, ruleAuth, { sortOrder: 99 }), 'matrix_managed_composition');
    await rejects(as((tx) => tx.run(DELETE.from(MatrixRules).where({ matrix_ID: mavMatrix, rule_ID: antes[0] }))),
      'matrix_managed_composition');
    await rejects(as((tx) => tx.run(DELETE.from(RuleMatrices).where({ ID: mavMatrix }))), 'matrix_managed_composition');
    await rejects(as((tx) => tx.run(UPDATE(RuleMatrices).set({ name: 'renomeada pelo cliente' }).where({ ID: mavMatrix }))),
      'matrix_managed_composition');

    // `origin` é o DISCRIMINADOR deste guard: gravável, um PATCH de um campo
    // desligaria as quatro rejeições acima de uma vez — e o pack continuaria
    // republicando a matriz, transformando regra do cliente em conteúdo "da MAV"
    // na auditoria.
    await rejects(as((tx) => tx.run(UPDATE(RuleMatrices)
      .set({ origin: 'USER', baselineProtected: false }).where({ ID: mavMatrix }))), 'matrix_managed_composition');
    const aindaGerenciada = await matrixRow(mavMatrix);
    assert.deepStrictEqual(
      { origin: aindaGerenciada.origin, baselineProtected: aindaGerenciada.baselineProtected },
      { origin: 'MAV', baselineProtected: true },
      'a procedência da matriz gerenciada foi reescrita pelo cabeçalho'
    );
    // E o guard continua de pé DEPOIS da tentativa (é o par que prova o bypass).
    await rejects(as((tx) => tx.run(DELETE.from(RuleMatrices).where({ ID: mavMatrix }))), 'matrix_managed_composition');
    await rejects(bind(mavMatrix, ruleDest, { sortOrder: 98 }), 'matrix_managed_composition');

    assert.deepStrictEqual((await bindingsOf(mavMatrix)).map((b) => b.rule_ID).sort(), antes,
      'a composição gerenciada mudou apesar das rejeições');
    assert.ok(await matrixRow(mavMatrix), 'a matriz gerenciada foi removida apesar da rejeição');

    // ESTADO OPERACIONAL: passa, inclusive na baseline (ADR-0024 decisão 4).
    const alvo = antes[0];
    await as((tx) => tx.run(UPDATE(MatrixRules)
      .set({ enabled: false, criticalityOverride: 'CRITICAL', cooldownMinutesOverride: 5 })
      .where({ matrix_ID: mavMatrix, rule_ID: alvo })));
    const vinculo = await as((tx) => tx.run(SELECT.one.from(MatrixRules).where({ matrix_ID: mavMatrix, rule_ID: alvo })));
    assert.deepStrictEqual(
      { enabled: vinculo.enabled, crit: vinculo.criticalityOverride, cooldown: vinculo.cooldownMinutesOverride },
      { enabled: false, crit: 'CRITICAL', cooldown: 5 },
      'o cliente não conseguiu ajustar o próprio vínculo na matriz gerenciada'
    );

    const targetId = cds.utils.uuid();
    await as((tx) => tx.run(INSERT.into(MatrixNotificationTargets)
      .entries({ ID: targetId, matrix_ID: mavMatrix, address: 'basis@cliente.exemplo' })));
    await as((tx) => tx.run(UPDATE(MatrixNotificationTargets).set({ enabled: false }).where({ ID: targetId })));
    await as((tx) => tx.run(DELETE.from(MatrixNotificationTargets).where({ ID: targetId })));
    assert.ok(!(await as((tx) => tx.run(SELECT.one.from(MatrixNotificationTargets).where({ ID: targetId })))),
      'o cliente não conseguiu remover um destinatário da matriz gerenciada');

    // Endereço continua validado no SERVICE (L9/L10), mesmo na baseline.
    await rejects(as((tx) => tx.run(INSERT.into(MatrixNotificationTargets)
      .entries({ ID: cds.utils.uuid(), matrix_ID: mavMatrix, address: 'não-é-email' }))), 'notification_target_invalid');

    // Devolve o vínculo ao estado que o pack entregou — o resto da suíte conta com ele.
    await as((tx) => tx.run(UPDATE(MatrixRules)
      .set({ enabled: true, criticalityOverride: null, cooldownMinutesOverride: null })
      .where({ matrix_ID: mavMatrix, rule_ID: alvo })));
  });

  await check('TC-M22: linha MANAGED é imutável (403); template sem token → 422; modo inválido → 400', async () => {
    const packSync = require('../../srv/lib/pack-sync.js');
    // A linha MANAGED é semeada pela MESMA passada que roda em produção
    // (política pack-sync), nunca por INSERT de fixture.
    await packSync.syncManagedTemplate(db, cds, { now: Date.now(), logger: silent });
    const managed = await as((tx) => tx.run(SELECT.one.from(NotificationTemplates).where({ id: 'MANAGED' })));
    assert.ok(managed?.html?.includes('{{findingsRows}}'), 'o template oficial não foi semeado');

    await rejects(as((tx) => tx.run(UPDATE(NotificationTemplates)
      .set({ html: '<p>{{findingsRows}}</p>' }).where({ id: 'MANAGED' }))), 'template_managed_immutable');
    await rejects(as((tx) => tx.run(DELETE.from(NotificationTemplates).where({ id: 'MANAGED' }))),
      'template_managed_immutable');
    const still = await as((tx) => tx.run(SELECT.one.from(NotificationTemplates).where({ id: 'MANAGED' })));
    assert.strictEqual(still.html, managed.html, 'o template oficial foi alterado apesar da rejeição');
    assert.strictEqual(still.version, managed.version, 'a versão do template oficial mudou apesar da rejeição');

    await rejects(call('uploadNotificationTemplate', { html: '<html><body>sem o token</body></html>' }), 'template_invalid');
    await rejects(call('uploadNotificationTemplate', { html: '   ' }), 'template_invalid');
    assert.ok(!(await as((tx) => tx.run(SELECT.one.from(NotificationTemplates).where({ id: 'CUSTOM' })))),
      'template inválido foi gravado assim mesmo');

    const custom = await call('uploadNotificationTemplate', { html: '<html><body>{{findingsRows}}</body></html>' });
    assert.strictEqual(custom.id, 'CUSTOM');
    assert.strictEqual(custom.version ?? null, null,
      'a linha CUSTOM ganhou versão de arquivo — o sync passaria a confundi-la com a MANAGED');

    // `BANANA` cabe no `String(10)` do parâmetro DE PROPÓSITO: valor mais longo
    // é barrado antes do handler pelo ASSERT_DATA_TYPE do runtime, e o caso
    // deixaria de provar o guard de DOMÍNIO (que é o que este TC existe para ver).
    await rejects(call('setTemplateMode', { mode: 'BANANA' }), 'field_invalid_value');
    await rejects(call('setTemplateMode', { mode: '' }), 'field_required');
    // A action não é o único caminho de escrita: o PATCH direto também é recusado,
    // senão o digest escolheria template por fallback silencioso.
    await rejects(as((tx) => tx.run(UPDATE(NotificationSettings)
      .set({ templateMode: 'QUALQUER' }).where({ id: 'DEFAULT' }))), 'field_invalid_value');

    const settings = await call('setTemplateMode', { mode: 'CUSTOM' });
    assert.strictEqual(settings.templateMode, 'CUSTOM', 'setTemplateMode não gravou o modo escolhido');
  });

  await check('TC-M28: digestEveryMinutes valida a faixa [15,1440]; NULL herda o default (ADR-0026)', async () => {
    const mx = await newMatrix('M28 — cadência');

    // Fora da faixa: os MESMOS erros tipados da cadência de varredura.
    await rejects(as((tx) => tx.run(UPDATE(RuleMatrices).set({ digestEveryMinutes: 10 }).where({ ID: mx }))),
      'cadence_below_floor');
    await rejects(as((tx) => tx.run(UPDATE(RuleMatrices).set({ digestEveryMinutes: 2000 }).where({ ID: mx }))),
      'cadence_above_ceiling');
    // CREATE também é caminho de escrita — o guard não pode viver só no UPDATE.
    await rejects(as((tx) => tx.run(INSERT.into(RuleMatrices).entries({
      ID: cds.utils.uuid(), name: 'M28 — inválida no CREATE', digestEveryMinutes: 5,
    }))), 'cadence_below_floor');

    // Dentro da faixa e NULL (herda o default do produto) são legais.
    await as((tx) => tx.run(UPDATE(RuleMatrices).set({ digestEveryMinutes: 60 }).where({ ID: mx })));
    assert.strictEqual((await matrixRow(mx)).digestEveryMinutes, 60);
    await as((tx) => tx.run(UPDATE(RuleMatrices).set({ digestEveryMinutes: null }).where({ ID: mx })));
    assert.strictEqual((await matrixRow(mx)).digestEveryMinutes ?? null, null);

    // A herança em si (campo → cadência efetiva) é função pura do digest.
    const { effectiveEveryMinutes, everyMinutes } = require('../../srv/lib/notify/digest.js');
    assert.strictEqual(effectiveEveryMinutes({ digestEveryMinutes: 60 }), 60);
    assert.strictEqual(effectiveEveryMinutes({ digestEveryMinutes: null }), everyMinutes(),
      'NULL precisa herdar o default do produto');
    assert.strictEqual(effectiveEveryMinutes({ digestEveryMinutes: 5 }), 15,
      'valor gravado antes do guard existir não fura o piso do produto');
  });

  await check('TC-B7: syncInstalledPacks (produção) migra a chave da frota e casa por ruleKey', async () => {
    // O único consumidor de produção do syncPlan não era executado por teste
    // nenhum: `plan.toKey`, o `ruleKey` das regras criadas e a preservação do
    // `enabled` viviam sem rede. Este caso roda a função com o ctx EXATO da
    // política (`srv/worker/loop.js:190`), a partir do estado real da frota:
    // pack numa versão anterior à do catálogo e regras sem chave.
    //
    // Os trechos de `ContentPacks.enabled/origin` e do pack USER saíram com o
    // ADR-0024: ativação virou da MATRIZ (TC-M11) e `copyContentPack` morreu.
    const packSync = require('../../srv/lib/pack-sync.js');
    const CP = 'mav.context.ContentPacks';
    const R = 'mav.context.Rules';
    const RV = 'mav.context.RuleVersions';
    const catalogo = packsCatalog.byId('btp-auditlog-compliance');

    await db.run(UPDATE(CP).set({ version: '0.9.0' }).where({ packId: 'btp-auditlog-compliance' }));
    await db.run(UPDATE(R).set({ ruleKey: null }).where({ pack_packId: 'btp-auditlog-compliance' }));
    const versoesAntes = (await db.run(SELECT.from(RV))).length;

    // `now` em epoch ms: é o que policyTick entrega às três políticas.
    const t1 = await packSync.syncInstalledPacks(db, { cds, logger: silent, now: Date.now() });

    const migradas = await db.run(SELECT.from(R).columns('name', 'ruleKey').where({ pack_packId: 'btp-auditlog-compliance' }));
    assert.deepStrictEqual(
      new Map(migradas.map((r) => [r.name, r.ruleKey])),
      new Map(catalogo.rules.map((r) => [packsCatalog.canonicalText(r.name), r.ruleKey])),
      'o sync não gravou o ruleKey do catálogo — a migração da frota (plan.toKey) está inerte'
    );
    assert.strictEqual((await db.run(SELECT.from(RV))).length, versoesAntes,
      'gravar a chave publicou versão — chave é identidade, não conteúdo avaliável');
    assert.deepStrictEqual(
      { updated: t1.updated, created: t1.created, deactivated: t1.deactivated },
      { updated: 0, created: 0, deactivated: 0 },
      `conteúdo idêntico ao catálogo gerou trabalho: ${JSON.stringify(t1)}`
    );

    const pack = await db.run(SELECT.one.from(CP).where({ packId: 'btp-auditlog-compliance' }));
    assert.strictEqual(pack.version, catalogo.version, 'o sync não avançou a versão instalada');
    // `now` chega em epoch ms e vai DIRETO para colunas Timestamp: sem
    // normalização o sqlite guarda o epoch cru e a trilha vira ilegível.
    assert.ok(Number.isFinite(Date.parse(pack.lastSyncAt)), `lastSyncAt não é um Timestamp legível: ${pack.lastSyncAt}`);
    // Pack que JÁ tem matriz não ganha outra (idempotência da migração), e o
    // sync não mexe na ativação — que é decisão do cliente (ADR-0022/0024).
    assert.strictEqual(pack.matrix_ID, mavMatrix, 'o sync trocou a matriz gerenciada do pack');
    assert.strictEqual(t1.matrices, 0, 'o sync criou uma segunda matriz para um pack que já tinha a dele');
    assert.strictEqual((await matrixRow(mavMatrix)).active, false, 'o sync religou a matriz que o cliente desativou');

    // 2ª passada com a regra RENOMEADA e DESLIGADA no tenant — o cenário da
    // DT-CTX-PACK-RULEKEY-01 percorrido pelo caminho de produção, não pela
    // função pura: casa por chave, não recria, não religa.
    const alvo = migradas[0];
    await db.run(UPDATE(R).set({ name: 'rótulo trocado pelo cliente', enabled: false })
      .where({ pack_packId: 'btp-auditlog-compliance', ruleKey: alvo.ruleKey }));
    await db.run(UPDATE(CP).set({ version: '0.9.0' }).where({ packId: 'btp-auditlog-compliance' }));

    const t2 = await packSync.syncInstalledPacks(db, { cds, logger: silent, now: Date.now() });
    const depois = await db.run(SELECT.from(R).columns('ruleKey', 'enabled').where({ pack_packId: 'btp-auditlog-compliance' }));
    assert.strictEqual(depois.length, catalogo.rules.length,
      `a regra renomeada virou regra nova (${depois.length} regras) — casamento por nome regrediu`);
    assert.strictEqual(t2.created, 0, 'a 2ª passada criou regra — a chave não foi usada no casamento');
    assert.strictEqual(depois.find((r) => r.ruleKey === alvo.ruleKey)?.enabled, false,
      'o sync religou a regra que o cliente havia desligado');
  });

  await check('TC-F2-9: idempotência de Events é estrutural (UNIQUE composto)', async () => {
    const dup = {
      source_ID: sourceId, nativeEventId: 'evt-0', payloadHash: 'h0',
      occurredAt: new Date().toISOString(), normalized: '{}',
    };
    let blocked = false;
    try { await db.run(INSERT.into(dbEvents).entries(dup)); } catch { blocked = true; }
    const rows = await as((tx) => tx.run(SELECT.from(Events).where({ nativeEventId: 'evt-0' })));
    assert.ok(blocked, 'INSERT duplicado não foi bloqueado pelo UNIQUE composto');
    assert.strictEqual(rows.length, 1, `evento duplicado entrou (${rows.length} linhas)`);
  });

  await check('TC-F2-10: auditoria identifica o TITULAR ao ler dado pessoal', async () => {
    // O plugin @cap-js/audit-logging avisa e DESCARTA o titular quando não
    // alcança uma entidade DataSubject ("Skipping data-subject enrichment").
    // Trilha sem titular não responde à pergunta que a auditoria existe para
    // responder — este caso falha se a semântica de db/data-privacy.cds
    // regredir para 'Other' sem associação (ADR-0018).
    const captured = [];
    const realWarn = console.warn;
    const realLog = console.log;
    console.warn = (...a) => captured.push(a.join(' '));
    console.log = (...a) => { const s = a.join(' '); if (/DataSubject/i.test(s)) captured.push(s); };
    try {
      await as((tx) => tx.run(SELECT.from(Events).columns('ID', 'actorId')));
    } finally {
      console.warn = realWarn;
      console.log = realLog;
    }
    const skipped = captured.filter((w) => /Skipping data-subject enrichment/i.test(w));
    assert.strictEqual(skipped.length, 0,
      `plugin descartou o titular: ${skipped[0]?.slice(0, 160)}`);
  });

  say(`\n${passed} passed, ${failures} failed`);
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
