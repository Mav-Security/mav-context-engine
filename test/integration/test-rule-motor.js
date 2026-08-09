#!/usr/bin/env node
'use strict';

// TC-CTX-3/12 + TC-F2-3..7 + TC-B1/B2/B4 — integração do motor de regras contra
// o SERVIÇO REAL (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// Discriminadores das mutações:
//   M2 (comentar o guard de baseline)  → 'TC-F2-4: baseline protegida…' FALHA
//   M3 (comentar o piso de cadência)   → 'TC-CTX-3: cadência…'          FALHA
//   M-B1 (cópia nascer enabled: true)  → 'TC-B1: …'                     FALHA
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
async function check(name, fn) {
  try { await fn(); say(`  ok  ${name}`); }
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

  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
    ]);
  } catch (e) {
    say(`SKIP: MainService não bootável localmente via cds.test — ${e.message}`);
    process.exit(42);
  }

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Sources, Rules, RuleVersions, Events, ContentPacks } = srv.entities;
  // Ingestão de eventos é da F4 (pipeline) — na API `Events` é @readonly. A
  // fixture escreve pela camada de banco, como o worker fará.
  const dbEvents = 'mav.context.Events';

  // ATENÇÃO: transação do SERVIÇO, não `cds.tx` — `cds.tx().run(query)` executa
  // direto no banco e passaria POR CIMA dos handlers (guards e actions), dando
  // falso verde em todo caso de rejeição.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  // ── Fixture ───────────────────────────────────────────────────────────────
  let sourceId;
  await check('TC-CTX-3: cadência — piso, teto e overlap rejeitados com code estável', async () => {
    // Piso: 5 min < 15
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

  // ── Ciclo regra → versão → avaliação → reversão ───────────────────────────
  let ruleId;
  await check('TC-CTX-12 (a): Upsert cria a regra sem publicar', async () => {
    const rule = await call('UpsertSimpleRule', {
      name: 'Falha de login', field: 'eventType', operator: 'EQ',
      value: 'authentication.failed', criticality: 'MEDIUM', sources: [sourceId],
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
    assert.deepStrictEqual(def.sources, [sourceId], 'snapshot não carregou as fontes vinculadas');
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
    const virgin = await call('UpsertSimpleRule', { name: 'sem publicação', field: 'a', operator: 'IS_SET' });
    await rejects(call('dryRunRule', { rule: virgin.ID }), 'rule_not_published');
  });

  // ── Content packs ────────────────────────────────────────────────────────
  await check('TC-F2-4: pack instala, é idempotente e a baseline fica protegida', async () => {
    const first = await call('installContentPack', { packId: 'btp-audit-baseline' });
    assert.strictEqual(first.skipped, false);
    assert.strictEqual(first.rulesCreated, 6, `esperava 6 regras, vieram ${first.rulesCreated}`);

    const packRules = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(packRules.length, 6);
    assert.ok(packRules.every((r) => r.baselineProtected === true), 'baselineProtected não herdada do pack');
    assert.ok(packRules.every((r) => r.currentVersionNo === 1), 'regra de pack sem versão publicada');

    // O VALOR da chave é o mecanismo inteiro da rename-safety (P5) em tenant
    // recém-instalado: comparado contra o catálogo REAL, não só verificado como
    // truthy. Gravar a chave errada aqui reabriria a DT-CTX-PACK-RULEKEY-01 em
    // silêncio — o sync trataria o rename seguinte como remove+create.
    const catalogo = packsCatalog.byId('btp-audit-baseline');
    assert.deepStrictEqual(
      new Map(packRules.map((r) => [r.name, r.ruleKey])),
      new Map(catalogo.rules.map((r) => [r.name, r.ruleKey])),
      'ruleKey gravado na instalação diverge do catálogo'
    );

    // Idempotência: segunda instalação não duplica nada.
    const second = await call('installContentPack', { packId: 'btp-audit-baseline' });
    assert.deepStrictEqual({ created: second.rulesCreated, skipped: second.skipped }, { created: 0, skipped: true });
    const afterSecond = await as((tx) => tx.run(SELECT.from(Rules).where({ origin: 'PACK' })));
    assert.strictEqual(afterSecond.length, 6, 'segunda instalação duplicou regras');

    // GUARDA (M2): baseline não pode ser removida nem desativada.
    const target = packRules[0];
    await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: target.ID }))), 'rule_baseline_protected');
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: target.ID }))), 'rule_baseline_protected');
    await rejects(call('UpsertSimpleRule', { ID: target.ID, value: 'outra-coisa' }), 'rule_baseline_protected');

    const still = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: target.ID })));
    assert.ok(still && still.enabled === true, 'regra de baseline foi removida/desativada');
  });

  await check('TC-F2-4b: catálogo reflete instalação; pack inexistente → 404', async () => {
    const list = await call('listContentPacks', {});
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].packId, 'btp-audit-baseline');
    assert.strictEqual(list[0].installed, true);
    assert.strictEqual(list[0].ruleCount, 6);
    await rejects(call('installContentPack', { packId: 'não-existe' }), 'content_pack_not_found');
  });

  // ── Ciclo de ativação de packs (P3/P4 — herança do Sentinel) ─────────────
  const classifier = require('../../srv/lib/classifier.js');
  const silent = { info: () => {}, warn: () => {}, error: () => {} };
  const FINDINGS = 'mav.context.Findings';

  /** Evento novo (sempre pendente) para exercitar o classificador. */
  async function seedEvent(tag, eventType) {
    await db.run(INSERT.into(dbEvents).entries({
      source_ID: sourceId, nativeEventId: tag, payloadHash: `h-${tag}`,
      occurredAt: new Date().toISOString(), actorId: 'ator@teste',
      normalized: JSON.stringify({ eventType, actorId: 'ator@teste' }),
    }));
  }

  let userPackId;
  let copiaIds = new Set();
  await check('TC-B1: copyContentPack cria pack USER INATIVO e as cópias NÃO avaliam', async () => {
    const res = await call('copyContentPack', { packId: 'btp-audit-baseline' });
    assert.strictEqual(res.rulesCopied, 6, `esperava 6 cópias, vieram ${res.rulesCopied}`);
    assert.ok(res.newPackId, 'CopyResult sem newPackId — a cópia não virou pack do cliente');
    userPackId = res.newPackId;

    const novo = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: userPackId })));
    assert.ok(novo, 'o pack do cliente não foi criado');
    assert.strictEqual(novo.origin, 'USER', `origin do pack copiado é '${novo.origin}'`);
    assert.strictEqual(novo.enabled, false,
      'a cópia nasceu ATIVA — publicar/copiar NÃO ativa (P4; mutação M-B1)');
    assert.strictEqual(novo.baselineProtected, false, 'cópia não pode herdar a proteção');

    const copias = await as((tx) => tx.run(SELECT.from(Rules).where({ pack_packId: userPackId })));
    assert.strictEqual(copias.length, 6, 'as cópias não foram agrupadas no pack do cliente');
    assert.ok(copias.every((r) => r.origin === 'USER' && r.baselineProtected === false));
    assert.deepStrictEqual(
      new Set(copias.map((r) => r.ruleKey)),
      new Set(packsCatalog.byId('btp-audit-baseline').rules.map((r) => r.ruleKey)),
      'a cópia não herdou as chaves do pack de origem (ou herdou chave trocada)'
    );
    assert.ok(copias.every((r) => r.currentVersionNo === 1), 'cópia sem versão publicada');
    copiaIds = new Set(copias.map((r) => r.ID));

    // Conteúdo publicado + inerte: o evento casa com a cópia e nada nasce dela.
    await seedEvent('tc-b1', 'authentication.failed');
    await classifier.classifyPending(db, { cds, sourceId, logger: silent });
    const daCopia = (await db.run(SELECT.from(FINDINGS).columns('rule_ID')))
      .filter((f) => copiaIds.has(f.rule_ID));
    assert.strictEqual(daCopia.length, 0,
      `pack inativo gerou ${daCopia.length} achado(s) — o gate do classifier não vale para a cópia`);
  });

  await check('TC-B2: setPackEnabled(true) grava a trilha e as cópias passam a avaliar', async () => {
    const antes = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: userPackId })));
    assert.ok(!antes.enabledChangedBy, 'trilha preenchida antes de qualquer ato de ativação');

    const row = await call('setPackEnabled', { packId: userPackId, enabled: true });
    assert.strictEqual(row.enabled, true, 'setPackEnabled não ligou o pack');
    assert.ok(row.enabledChangedBy, 'ativação sem autor na trilha — a auditoria não sabe quem ligou');
    assert.ok(row.enabledChangedAt, 'ativação sem data na trilha');

    await seedEvent('tc-b2', 'authentication.failed');
    await classifier.classifyPending(db, { cds, sourceId, logger: silent });
    const daCopia = (await db.run(SELECT.from(FINDINGS).columns('rule_ID')))
      .filter((f) => copiaIds.has(f.rule_ID));
    assert.ok(daCopia.length > 0, 'pack ativado e as cópias continuaram inertes');
  });

  await check('TC-B4: setPackEnabled(baseline, false) → 403 pack_baseline_protected, enabled intacto', async () => {
    await rejects(call('setPackEnabled', { packId: 'btp-audit-baseline', enabled: false }), 'pack_baseline_protected');
    const pack = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: 'btp-audit-baseline' })));
    assert.strictEqual(pack.enabled, true, 'a baseline foi desativada apesar da rejeição');
    assert.ok(!pack.enabledChangedBy, 'rejeição gravou trilha — o UPDATE não deveria ter acontecido');

    // Desligar um pack NÃO protegido continua permitido (é o controle do cliente).
    const off = await call('setPackEnabled', { packId: userPackId, enabled: false });
    assert.strictEqual(off.enabled, false, 'pack do cliente não pôde ser desligado');
    // A trilha vale nos DOIS sentidos: quem calou a vigilância é a pergunta que
    // a auditoria faz primeiro.
    assert.ok(off.enabledChangedBy, 'desligar sem autor na trilha');
    assert.ok(off.enabledChangedAt, 'desligar sem data na trilha');

    await rejects(call('setPackEnabled', { packId: 'não-existe', enabled: true }), 'content_pack_not_found');
    await rejects(call('setPackEnabled', { packId: userPackId }), 'field_required');
  });

  await check('TC-B4b (proibitivo): `enabled` do pack só muda por setPackEnabled — a trilha não é burlável', async () => {
    // Sem isto, a trilha `enabledChangedBy/At` seria decorativa: bastaria um
    // PATCH na entidade para ligar o pack sem deixar rastro de quem ligou. A
    // defesa é o @readonly da projeção (service.cds:39) — exercitada aqui, como
    // TC-F2-7 faz por RuleVersions.
    let blocked = false;
    try {
      await as((tx) => tx.run(UPDATE(ContentPacks).set({ enabled: true, enabledChangedBy: 'ninguém' }).where({ packId: userPackId })));
    } catch { blocked = true; }
    const depois = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: userPackId })));
    assert.ok(blocked || depois.enabled === false,
      'PATCH direto ligou o pack — ativação sem ato deliberado nem trilha (P4)');
    assert.notStrictEqual(depois.enabledChangedBy, 'ninguém', 'a trilha foi reescrita por fora da action');
  });

  await check('TC-B7: syncInstalledPacks (produção) migra a chave da frota, casa por ruleKey e não alcança pack USER', async () => {
    // O único consumidor de produção do syncPlan não era executado por teste
    // nenhum: `plan.toKey`, o `ruleKey` das regras criadas, o skip do pack USER
    // e a preservação do `enabled` viviam sem rede. Este caso roda a função com
    // o ctx EXATO da política (`srv/worker/loop.js:190`), a partir do estado
    // real da frota: pack em 1.0.1 e regras sem chave.
    const packSync = require('../../srv/lib/pack-sync.js');
    const CP = 'mav.context.ContentPacks';
    const R = 'mav.context.Rules';
    const RV = 'mav.context.RuleVersions';
    const catalogo = packsCatalog.byId('btp-audit-baseline');
    const snap = (rows) => rows.map((r) => ({ ID: r.ID, name: r.name, ruleKey: r.ruleKey, enabled: r.enabled }));

    await db.run(UPDATE(CP).set({ version: '1.0.1' }).where({ packId: 'btp-audit-baseline' }));
    await db.run(UPDATE(R).set({ ruleKey: null }).where({ pack_packId: 'btp-audit-baseline' }));

    const userAntes = snap(await db.run(SELECT.from(R).where({ pack_packId: userPackId }).orderBy('ID')));
    const versoesAntes = (await db.run(SELECT.from(RV))).length;

    // `now` em epoch ms: é o que policyTick entrega às três políticas.
    const t1 = await packSync.syncInstalledPacks(db, { cds, logger: silent, now: Date.now() });

    const migradas = await db.run(SELECT.from(R).columns('name', 'ruleKey').where({ pack_packId: 'btp-audit-baseline' }));
    assert.deepStrictEqual(
      new Map(migradas.map((r) => [r.name, r.ruleKey])),
      new Map(catalogo.rules.map((r) => [r.name, r.ruleKey])),
      'o sync não gravou o ruleKey do catálogo — a migração da frota (plan.toKey) está inerte'
    );
    assert.strictEqual((await db.run(SELECT.from(RV))).length, versoesAntes,
      'gravar a chave publicou versão — chave é identidade, não conteúdo avaliável');
    assert.deepStrictEqual(
      { updated: t1.updated, created: t1.created, deactivated: t1.deactivated },
      { updated: 0, created: 0, deactivated: 0 },
      `conteúdo idêntico ao catálogo gerou trabalho: ${JSON.stringify(t1)}`
    );

    const pack = await db.run(SELECT.one.from(CP).where({ packId: 'btp-audit-baseline' }));
    assert.strictEqual(pack.version, catalogo.version, 'o sync não avançou a versão instalada');
    // `now` chega em epoch ms e vai DIRETO para colunas Timestamp: sem
    // normalização o sqlite guarda o epoch cru e a trilha vira ilegível.
    assert.ok(Number.isFinite(Date.parse(pack.lastSyncAt)), `lastSyncAt não é um Timestamp legível: ${pack.lastSyncAt}`);
    assert.strictEqual(pack.enabled, true, 'o sync mexeu na ativação do pack — é decisão do cliente (P3/P4)');
    assert.ok(!pack.enabledChangedBy, 'o sync forjou trilha de ativação');

    // Pack do cliente intocado — comportamento, não guarda específica: medido
    // por mutação, o `origin === 'USER'` do pack-sync é REDUNDANTE (packId
    // `user-<uuid8>` nunca existe no catálogo, então `byId` já o descarta na
    // linha seguinte). É o comportamento que este caso protege.
    assert.ok(t1.skipped >= 1, 'nenhum pack foi pulado — o pack USER deveria ter sido');
    assert.deepStrictEqual(
      snap(await db.run(SELECT.from(R).where({ pack_packId: userPackId }).orderBy('ID'))),
      userAntes,
      'o sync escreveu nas regras do pack do cliente'
    );
    const userPack = await db.run(SELECT.one.from(CP).where({ packId: userPackId }));
    assert.strictEqual(userPack.enabled, false, 'o sync religou o pack que o cliente desligou');
    assert.ok(!userPack.lastSyncAt, 'o sync marcou sincronização em pack do cliente');

    // 2ª passada com a regra RENOMEADA e DESLIGADA no tenant — o cenário da
    // DT-CTX-PACK-RULEKEY-01 percorrido pelo caminho de produção, não pela
    // função pura: casa por chave, não recria, não religa.
    const alvo = migradas[0];
    await db.run(UPDATE(R).set({ name: 'rótulo trocado pelo cliente', enabled: false })
      .where({ pack_packId: 'btp-audit-baseline', ruleKey: alvo.ruleKey }));
    await db.run(UPDATE(CP).set({ version: '1.0.1' }).where({ packId: 'btp-audit-baseline' }));

    const t2 = await packSync.syncInstalledPacks(db, { cds, logger: silent, now: Date.now() });
    const depois = await db.run(SELECT.from(R).columns('ruleKey', 'enabled').where({ pack_packId: 'btp-audit-baseline' }));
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

  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
