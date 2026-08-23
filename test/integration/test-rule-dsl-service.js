#!/usr/bin/env node
'use strict';

// TC-DSL-15 (+ guard de modo em LINHA do TC-DSL-13) — escrita OData do modo
// árvore (ADR-0033) contra o SERVIÇO REAL (cds.test, perfil test/sqlite;
// contrato 0/42/FAIL).
//
// O que só ESTA suíte prova (o unit test-rule-dsl.js prova o resto):
//   • o `before ['CREATE','UPDATE'] Rules` do service intercepta a escrita —
//     árvore malformada vira rejeição 400 `rule_definition_invalid` NOMEANDO o
//     nó, antes de qualquer linha persistir;
//   • o guard de modo (exatamente um por linha) vale no estado EFETIVO — CREATE
//     e UPDATE que misturam discretas com `definition` são recusados;
//   • `UpsertSimpleRule` aceita `definition` (name basta no modo árvore);
//   • `publishRule` congela a árvore: `RuleVersions.definition` com `when` e
//     SEM as chaves planas;
//   • `dryRunRule` avalia árvore inline (matched coerente) e recusa a inválida.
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

/** Rejeição esperada: devolve o erro para inspeção de code/mensagem. */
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
  const { Sources, Rules, RuleVersions } = srv.entities;
  const dbEvents = 'mav.context.Events';

  // Transação do SERVIÇO (não cds.tx direto): é ela que atravessa os handlers.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  const ARVORE = { when: { all: [
    { field: 'eventType', op: 'contains', value: 'rolecollection' },
    { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
  ] } };

  // ── TC-DSL-15: escrita OData ──────────────────────────────────────────────
  await check('TC-DSL-15: CREATE com {"when":{"any":[]}} → 400 rule_definition_invalid nomeando when.any', async () => {
    const e = await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'dsl-invalida', definition: '{"when":{"any":[]}}',
    }))), 'rule_definition_invalid');
    assert.ok(String(e.message).includes('when.any'), `mensagem não nomeia o nó: ${e.message}`);
    const sobrou = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'dsl-invalida' })));
    assert.ok(!sobrou, 'a linha inválida NÃO pode ter persistido');
  });

  let arvoreId;
  await check('TC-DSL-15: CREATE com árvore válida (sem field/operator) → criada; discretas nulas', async () => {
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'dsl-arvore', definition: JSON.stringify(ARVORE), criticality: 'HIGH',
    })));
    const row = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'dsl-arvore' })));
    assert.ok(row, 'regra árvore não foi criada');
    assert.ok(row.definition && JSON.parse(row.definition).when, 'definition persistida com when');
    assert.ok(row.field == null && row.operator == null, 'discretas ficam nulas no modo árvore');
    arvoreId = row.ID;
  });

  await check('TC-DSL-15: CREATE sem árvore continua exigindo field/operator (contrato v1 intacto)', async () => {
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'dsl-sem-modo',
    }))), 'field_required');
  });

  // ── Guard de modo em LINHA (TC-DSL-13, lado serviço) ─────────────────────
  await check('TC-DSL-13: CREATE com discretas E definition → 400 (um modo por linha)', async () => {
    await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'dsl-dois-modos', field: 'eventType', operator: 'EQ', value: 'x',
      definition: JSON.stringify(ARVORE),
    }))), 'rule_definition_invalid');
  });

  let simplesId;
  await check('TC-DSL-13: UPDATE que põe definition SEM limpar as discretas → 400; limpando → aceito', async () => {
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'dsl-migra', field: 'eventType', operator: 'EQ', value: 'user.created',
    })));
    const row = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'dsl-migra' })));
    simplesId = row.ID;
    // Estado efetivo misto (discretas herdadas + árvore nova) → recusa
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({
      definition: JSON.stringify(ARVORE),
    }).where({ ID: simplesId }))), 'rule_definition_invalid');
    // Migração legítima: limpa as discretas na MESMA escrita
    await as((tx) => tx.run(UPDATE(Rules).set({
      field: null, operator: null, value: null, definition: JSON.stringify(ARVORE),
    }).where({ ID: simplesId })));
    const depois = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: simplesId })));
    assert.ok(depois.field == null && JSON.parse(depois.definition).when, 'migração v1→árvore aplicada');
  });

  // ── UpsertSimpleRule com definition ──────────────────────────────────────
  await check('TC-DSL-15: UpsertSimpleRule cria regra árvore só com name+definition', async () => {
    const saved = await call('UpsertSimpleRule', {
      name: 'dsl-upsert-arvore',
      definition: JSON.stringify({ when: { field: 'eventType', op: 'eq', value: 'trust.updated' } }),
    });
    assert.ok(saved && saved.ID, 'upsert não devolveu a regra');
    assert.ok(JSON.parse(saved.definition).when, 'definition ausente no retorno');
    // Árvore inválida no upsert cai na MESMA recusa nomeada
    const e = await rejects(call('UpsertSimpleRule', {
      name: 'dsl-upsert-invalida', definition: '{"when":{"all":[]}}',
    }), 'rule_definition_invalid');
    assert.ok(String(e.message).includes('when.all'), `mensagem não nomeia o nó: ${e.message}`);
  });

  // ── publishRule congela a árvore ─────────────────────────────────────────
  await check('TC-DSL-15: publishRule → RuleVersions.definition com when e SEM chaves planas', async () => {
    await call('publishRule', { rule: arvoreId, note: 'tc-dsl-15' });
    const versao = await as((tx) => tx.run(
      SELECT.one.from(RuleVersions).where({ rule_ID: arvoreId }).orderBy('versionNo desc')
    ));
    assert.ok(versao, 'versão não publicada');
    const snapshot = JSON.parse(versao.definition);
    assert.deepStrictEqual(snapshot.when, ARVORE.when, 'when do snapshot difere da regra');
    assert.ok(!('field' in snapshot) && !('operator' in snapshot),
      'snapshot árvore NÃO pode emitir field/operator (ADR-0033 r.2)');
  });

  // ── dryRunRule com árvore inline ─────────────────────────────────────────
  await check('TC-DSL-15: dryRunRule avalia árvore inline (matched coerente) e recusa a inválida', async () => {
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'dsl-fonte', scanEveryMinutes: 15,
    })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'dsl-fonte' })));
    const eventos = [
      { eventType: 'rolecollection.created', actorId: 'humano@mav' },   // casa
      { eventType: 'rolecollection.updated', actorId: 'sb-tecnico' },   // not barra
      { eventType: 'user.created', actorId: 'humano@mav' },             // contains barra
    ];
    await db.run(INSERT.into(dbEvents).entries(eventos.map((e, i) => ({
      source_ID: fonte.ID,
      nativeEventId: `dsl-evt-${i}`,
      payloadHash: `dsl-h${i}`,
      occurredAt: new Date(Date.now() - (i + 1) * 60000).toISOString(),
      actorId: e.actorId,
      normalized: JSON.stringify(e),
    }))));

    const r = await call('dryRunRule', { definition: JSON.stringify(ARVORE) });
    assert.strictEqual(r.matched, 1, `esperava 1 match, veio ${r.matched}`);
    assert.ok(r.evaluated >= 3, `avaliou só ${r.evaluated} eventos`);

    const e = await rejects(call('dryRunRule', { definition: '{"when":{"any":[]}}' }), 'rule_definition_invalid');
    assert.ok(String(e.message).includes('when.any'), `dryRun não nomeia o nó: ${e.message}`);
  });

  say(`\n${passed} ok, ${failures} fail`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { say(`FAIL (fatal): ${e.stack || e.message}`); process.exit(1); });
