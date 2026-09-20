#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-GRD-1..12 — guard-rails de escrita (PLAN_CTX_GUARDRAILS_CUD), contra o
// SERVIÇO REAL (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// O que cada bloco protege:
//   G1  TC-GRD-1/2/3   violação de UNIQUE vira 409 tipado — SEM mascarar os 409
//                      específicos que já existem. O caso 2 é PROIBITIVO e é o
//                      mais importante da suíte: o hook do CAP recebe também os
//                      `req.reject` tipados (medido, pitfalls §6.11), então o
//                      discriminador numérico é a ÚNICA coisa entre este hook e
//                      a reescrita de todo erro de negócio do serviço.
//   G3  TC-GRD-4/5/6   propriedade inexistente ganha o `code` do produto. A
//                      DETECÇÃO é do CAP (medido na ETAPA 5): o que se prova
//                      aqui é o envelope — sem a conversão, o erro chega sem
//                      `code` e o cliente cai no ramo genérico.
//   G4  TC-GRD-7/8/8b/9  DELETE com dependentes histórico → 409 com contagem e
//                      NADA apagado; sem dependentes, limpa operacional e anula
//                      fila terminal — tudo na tx do request (8b prova o
//                      rollback, que é o que separa "limpeza" de "estrago").
//   G5  TC-GRD-10      a trilha de download sobrevive ao DELETE em nível de
//                      banco (deep-delete morto).
//   G6  TC-GRD-11      canal de notificação fora do enum → 400.
//   G2  TC-GRD-12      destinationName gravado com trim + constraint real.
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

/** Rejeição esperada: devolve o erro para inspeção. */
async function rejects(promise, what) {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error(`${what}: a operação foi ACEITA — o guard não barrou`);
}

const codeOf = (e) => String(e?.code ?? e?.error?.code ?? e?.reason?.code);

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
  const { Systems, Sources, Rules, RuleMatrices } = srv.entities;
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const uuid = () => cds.utils.uuid();

  // Interruptor do TC-GRD-8b: registrado UMA vez (depois do guard, logo roda
  // depois dele) e ligado só durante aquele caso. CAP não tem API para remover
  // handler — o flag é o desligamento.
  let explodeNoDelete = false;
  srv.before('DELETE', Sources, () => {
    if (explodeNoDelete) throw new Error('boom-8b (falha induzida DEPOIS do cleanup)');
  });

  say('\n── G1: violação de UNIQUE vira 409 tipado ──');

  await check('TC-GRD-1: CREATE duplicado em RuleMatrices → 409 entity_duplicate_key', async () => {
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'TC-GRD-1' })));
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'TC-GRD-1' }))),
      'CREATE duplicado'
    );
    assert.strictEqual(codeOf(e), 'entity_duplicate_key', `veio '${codeOf(e)}' (${e.message})`);
    assert.strictEqual(Number(e.status ?? e.statusCode), 409, `status ${e.status ?? e.statusCode}`);
    // Regra de segurança do §3.1: ou o rótulo LÓGICO, ou nada — nunca o nome
    // físico da tabela, que expõe o layout do banco a quem chamou a API.
    assert.ok(!/mav_context_/i.test(e.message), `nome físico vazou: ${e.message}`);
  });

  await check('TC-GRD-2 (PROIBITIVO): o hook NÃO mascara os 409 específicos', async () => {
    // Erro tipado do produto com code textual: o discriminador numérico tem de
    // devolver false e o hook tem de sair sem tocar em nada.
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-grd-2', scanEveryMinutes: 1 }))),
      'cadência abaixo do piso'
    );
    assert.strictEqual(codeOf(e), 'cadence_below_floor',
      `o hook global reescreveu um erro tipado: veio '${codeOf(e)}' (${e.message})`);
  });

  await check('TC-GRD-3: erro tipado não-unique atravessa o hook com o code original', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS' }))),   // name é obrigatório
      'CREATE sem campo obrigatório'
    );
    assert.notStrictEqual(codeOf(e), 'entity_duplicate_key', 'o hook converteu um erro que não é de unicidade');
    assert.notStrictEqual(codeOf(e), 'payload_property_unknown', 'o ramo G3 sequestrou um erro alheio');
  });

  say('\n── G3: propriedade desconhecida ganha o envelope do produto ──');

  await check('TC-GRD-4: campo inexistente na raiz → 400 payload_property_unknown', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS', name: 'TC-GRD-4', descrption: 'typo' }))),
      'CREATE com campo inexistente'
    );
    assert.strictEqual(codeOf(e), 'payload_property_unknown', `veio '${codeOf(e)}' (${e.message})`);
    assert.strictEqual(Number(e.status ?? e.statusCode), 400, `status ${e.status ?? e.statusCode}`);
    assert.ok(/descrption/.test(e.message), `a propriedade não foi nomeada: ${e.message}`);
  });

  await check('TC-GRD-5: lote com entrada inválida recusa; payload válido segue passando', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Systems).entries([
        { type: 'IAS', name: 'TC-GRD-5-ok' },
        { type: 'IAS', name: 'TC-GRD-5-bad', campoEstranho: 1 },
      ]))),
      'INSERT em lote com campo estranho'
    );
    assert.strictEqual(codeOf(e), 'payload_property_unknown', `veio '${codeOf(e)}'`);
    assert.ok(/campoEstranho/.test(e.message), `campo não nomeado: ${e.message}`);

    // Retrocompat: o caminho feliz não regride.
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS', name: 'TC-GRD-5-valido' })));
    const row = await db.run(SELECT.one.from('mav.context.Systems').where({ name: 'TC-GRD-5-valido' }));
    assert.ok(row, 'CREATE 100% válido deixou de funcionar');
  });

  await check('TC-GRD-6: campo inexistente DENTRO de Composition → 400 nomeando o campo', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'TC-GRD-6', bindings: [{ campoFalso: 1 }] }))),
      'CREATE com campo falso em bindings[]'
    );
    assert.strictEqual(codeOf(e), 'payload_property_unknown', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/campoFalso/.test(e.message), `campo não nomeado: ${e.message}`);
  });

  say('\n── G4: integridade referencial no DELETE ──');

  await check('TC-GRD-7: DELETE de pai com dependentes → 409 com contagem, e NADA some', async () => {
    const sysId = uuid();
    await db.run(INSERT.into('mav.context.Systems').entries({ ID: sysId, type: 'IAS', name: 'TC-GRD-7-sys' }));
    const src1 = uuid(); const src2 = uuid();
    await db.run(INSERT.into('mav.context.Sources').entries([
      { ID: src1, destinationName: 'tc-grd-7-a', system_ID: sysId },
      { ID: src2, destinationName: 'tc-grd-7-b', system_ID: sysId },
    ]));
    await db.run(INSERT.into('mav.context.Events').entries({
      ID: uuid(), source_ID: src1, nativeEventId: 'ev-7', payloadHash: 'h7',
      occurredAt: new Date().toISOString(), normalized: '{}',
    }));

    const eSys = await rejects(as((tx) => tx.run(DELETE.from(Systems).where({ ID: sysId }))), 'DELETE Systems');
    assert.strictEqual(codeOf(eSys), 'entity_has_children', `veio '${codeOf(eSys)}' (${eSys.message})`);
    assert.ok(/2 Sources/.test(eSys.message), `contagem ausente: ${eSys.message}`);

    const eSrc = await rejects(as((tx) => tx.run(DELETE.from(Sources).where({ ID: src1 }))), 'DELETE Sources');
    assert.strictEqual(codeOf(eSrc), 'entity_has_children', `veio '${codeOf(eSrc)}'`);
    assert.ok(/Events/.test(eSrc.message), `Events não citado: ${eSrc.message}`);

    // SQL bruto: o reject veio ANTES de qualquer escrita.
    const sys = await db.run(SELECT.one.from('mav.context.Systems').where({ ID: sysId }));
    const evs = await db.run(SELECT.one.from('mav.context.Events').columns('count(*) as c').where({ source_ID: src1 }));
    assert.ok(sys, 'o pai foi apagado apesar do 409');
    assert.strictEqual(Number(evs?.c ?? 0), 1, 'a filha sumiu apesar do 409');
  });

  await check('TC-GRD-7b (F6b): fonte SEM Events, mas com arquivo, não pode ser excluída', async () => {
    // O buraco que a F6b abre: arquivar é o que AUTORIZA o expurgo de `Events`,
    // e sem `Events` a fonte volta a ser excluível — levando junto a referência
    // do NDJSON de conformidade que ainda vive no bucket por até 3650 dias.
    const srcId = uuid();
    await db.run(INSERT.into('mav.context.Sources').entries({ ID: srcId, destinationName: 'tc-grd-7b' }));
    const regId = uuid();
    await db.run(INSERT.into('mav.context.ObjectRegistry').entries({
      ID: regId, source_ID: srcId, artifactType: 'ARCHIVE_NDJSON', part: 1,
      objectKey: 't_x/archive/src/2026-07-10.ndjson.gz', status: 'STORED',
      windowFrom: '2026-07-10T00:00:00Z', windowTo: '2026-07-11T00:00:00Z',
      recordCount: 3, expiresAt: '2027-07-10T00:00:00Z',
    }));
    const semEventos = await db.run(
      SELECT.one.from('mav.context.Events').columns('count(*) as c').where({ source_ID: srcId })
    );
    assert.strictEqual(Number(semEventos?.c ?? 0), 0, 'o cenário exige a fonte SEM Events');

    const e = await rejects(as((tx) => tx.run(DELETE.from(Sources).where({ ID: srcId }))), 'DELETE Sources');
    assert.strictEqual(codeOf(e), 'entity_has_children', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/ObjectRegistry/.test(e.message), `ObjectRegistry não citado: ${e.message}`);

    const reg = await db.run(SELECT.one.from('mav.context.ObjectRegistry').where({ ID: regId }));
    assert.ok(reg, 'o registro do arquivo sumiu apesar do 409');
    await db.run(DELETE.from('mav.context.ObjectRegistry').where({ ID: regId }));
    await db.run(DELETE.from('mav.context.Sources').where({ ID: srcId }));
  });

  await check('TC-GRD-8: sem bloqueadores, DELETE passa — LIMPA cooldown e ANULA job terminal', async () => {
    const srcId = uuid();
    await db.run(INSERT.into('mav.context.Sources').entries({ ID: srcId, destinationName: 'tc-grd-8' }));
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'TC-GRD-8-rule', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    const matrixId = uuid();
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: matrixId, name: 'TC-GRD-8-mx' }));
    await db.run(INSERT.into('mav.context.CooldownStates').entries({
      rule_ID: ruleId, source_ID: srcId, matrix_ID: matrixId, suppressUntil: new Date().toISOString(),
    }));
    const jobId = uuid();
    await db.run(INSERT.into('mav.context.Jobs').entries({
      ID: jobId, kind: 'SCAN', status: 'COMPLETED', source_ID: srcId,
      scheduledAt: new Date().toISOString(), attempts: 1, maxAttempts: 2,
    }));

    await as((tx) => tx.run(DELETE.from(Sources).where({ ID: srcId })));

    const cd = await db.run(SELECT.one.from('mav.context.CooldownStates').columns('count(*) as c').where({ source_ID: srcId }));
    assert.strictEqual(Number(cd?.c ?? 0), 0, 'CooldownStates (LIMPA) sobreviveu ao DELETE');
    const job = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: jobId }));
    assert.ok(job, 'o job terminal foi APAGADO — deveria ser apenas anulado');
    assert.strictEqual(job.source_ID ?? null, null, `job terminal não foi anulado: source_ID=${job.source_ID}`);
    const src = await db.run(SELECT.one.from('mav.context.Sources').where({ ID: srcId }));
    assert.ok(!src, 'o pai não foi apagado');
  });

  await check('TC-GRD-8b: DELETE que falha DEPOIS do cleanup faz rollback — nada limpo fora da tx', async () => {
    const srcId = uuid();
    await db.run(INSERT.into('mav.context.Sources').entries({ ID: srcId, destinationName: 'tc-grd-8b' }));
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'TC-GRD-8b-rule', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    const matrixId = uuid();
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: matrixId, name: 'TC-GRD-8b-mx' }));
    await db.run(INSERT.into('mav.context.CooldownStates').entries({
      rule_ID: ruleId, source_ID: srcId, matrix_ID: matrixId, suppressUntil: new Date().toISOString(),
    }));
    const jobId = uuid();
    await db.run(INSERT.into('mav.context.Jobs').entries({
      ID: jobId, kind: 'SCAN', status: 'COMPLETED', source_ID: srcId,
      scheduledAt: new Date().toISOString(), attempts: 1, maxAttempts: 2,
    }));

    explodeNoDelete = true;
    try {
      await rejects(as((tx) => tx.run(DELETE.from(Sources).where({ ID: srcId }))), 'DELETE com falha induzida');
    } finally {
      explodeNoDelete = false;
    }

    // O estado tem de estar como antes: a limpeza viveu na tx que foi desfeita.
    const cd = await db.run(SELECT.one.from('mav.context.CooldownStates').columns('count(*) as c').where({ source_ID: srcId }));
    assert.strictEqual(Number(cd?.c ?? 0), 1, 'o cooldown foi limpo fora da transação (não voltou no rollback)');
    const job = await db.run(SELECT.one.from('mav.context.Jobs').where({ ID: jobId }));
    assert.strictEqual(job?.source_ID, srcId, 'o job foi anulado fora da transação (não voltou no rollback)');
    const src = await db.run(SELECT.one.from('mav.context.Sources').where({ ID: srcId }));
    assert.ok(src, 'o pai sumiu apesar da falha');
  });

  await check('TC-GRD-9: Rules/RuleMatrices bloqueiam; guard de conteúdo managed continua ANTES', async () => {
    // Regra com vínculo em matriz → MatrixRules bloqueia.
    const ruleId = uuid(); const matrixId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'TC-GRD-9-rule', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: matrixId, name: 'TC-GRD-9-mx' }));
    await db.run(INSERT.into('mav.context.MatrixRules').entries({ matrix_ID: matrixId, rule_ID: ruleId }));

    const eRule = await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: ruleId }))), 'DELETE Rules');
    assert.strictEqual(codeOf(eRule), 'entity_has_children', `veio '${codeOf(eRule)}' (${eRule.message})`);

    // Matriz com Finding → bloqueia.
    const mx2 = uuid(); const evId = uuid(); const srcId = uuid();
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: mx2, name: 'TC-GRD-9-mx2' }));
    await db.run(INSERT.into('mav.context.Sources').entries({ ID: srcId, destinationName: 'tc-grd-9' }));
    await db.run(INSERT.into('mav.context.Events').entries({
      ID: evId, source_ID: srcId, nativeEventId: 'ev-9', payloadHash: 'h9',
      occurredAt: new Date().toISOString(), normalized: '{}',
    }));
    await db.run(INSERT.into('mav.context.Findings').entries({
      ID: uuid(), event_ID: evId, rule_ID: ruleId, matrix_ID: mx2,
      versionNo: 1, criticality: 'LOW', status: 'NEW', detectedAt: new Date().toISOString(),
    }));
    const eMx = await rejects(as((tx) => tx.run(DELETE.from(RuleMatrices).where({ ID: mx2 }))), 'DELETE RuleMatrices');
    assert.strictEqual(codeOf(eMx), 'entity_has_children', `veio '${codeOf(eMx)}' (${eMx.message})`);

    // ORDEM: matriz MANAGED é barrada pelo guard de conteúdo, não pelo G4 —
    // a mensagem específica tem de vir primeiro.
    const mxManaged = uuid();
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({
      ID: mxManaged, name: 'TC-GRD-9-managed', origin: 'MAV',
    }));
    const eManaged = await rejects(as((tx) => tx.run(DELETE.from(RuleMatrices).where({ ID: mxManaged }))), 'DELETE managed');
    assert.strictEqual(codeOf(eManaged), 'matrix_managed_composition',
      `a ordem dos guards inverteu: veio '${codeOf(eManaged)}'`);
  });

  say('\n── G5: a trilha de download sobrevive ao DELETE ──');

  await check('TC-GRD-10: DELETE db-level de Extraction/Registry PRESERVA registry e trilha', async () => {
    const extId = uuid(); const regId = uuid();
    await db.run(INSERT.into('mav.context.Extractions').entries({
      ID: extId, status: 'COMPLETED', requestedAt: new Date().toISOString(),
      windowFrom: new Date().toISOString(), windowTo: new Date().toISOString(),
    }));
    await db.run(INSERT.into('mav.context.ObjectRegistry').entries({
      ID: regId, extraction_ID: extId, artifactType: 'CORPUS_NDJSON', part: 1,
      objectKey: 'k/tc-grd-10', status: 'STORED', expiresAt: new Date().toISOString(),
    }));
    await db.run(INSERT.into('mav.context.ObjectAccessLog').entries({
      ID: uuid(), registry_ID: regId, emittedAt: new Date().toISOString(), emittedBy: 'tc-grd-10', ttlSeconds: 300,
    }));

    await db.run(DELETE.from('mav.context.ObjectRegistry').where({ ID: regId }));
    const trilha = await db.run(SELECT.one.from('mav.context.ObjectAccessLog').columns('count(*) as c').where({ registry_ID: regId }));
    assert.strictEqual(Number(trilha?.c ?? 0), 1, 'deep-delete vivo: a trilha morreu com o registry');

    await db.run(DELETE.from('mav.context.Extractions').where({ ID: extId }));
    const regs = await db.run(SELECT.one.from('mav.context.ObjectRegistry').columns('count(*) as c').where({ extraction_ID: extId }));
    assert.strictEqual(Number(regs?.c ?? 0), 0, 'o registry já havia sido apagado neste caso');
    const trilha2 = await db.run(SELECT.one.from('mav.context.ObjectAccessLog').columns('count(*) as c').where({ registry_ID: regId }));
    assert.strictEqual(Number(trilha2?.c ?? 0), 1, 'deep-delete em cascata dois níveis acima matou a trilha');
  });

  say('\n── G6 e G2 ──');

  await check('TC-GRD-11: notificationChannel fora do enum → 400 field_invalid_value', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'TC-GRD-11', notificationChannel: 'PIGEON' }))),
      'CREATE com canal inválido'
    );
    assert.strictEqual(codeOf(e), 'field_invalid_value', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/SMTP_CENTRAL/.test(e.message), `os aceitos não foram listados: ${e.message}`);

    // UPDATE também.
    const mxId = uuid();
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({ ID: mxId, name: 'TC-GRD-11-upd' }));
    const e2 = await rejects(
      as((tx) => tx.run(UPDATE(RuleMatrices).set({ notificationChannel: 'PIGEON' }).where({ ID: mxId }))),
      'UPDATE com canal inválido'
    );
    assert.strictEqual(codeOf(e2), 'field_invalid_value', `UPDATE: veio '${codeOf(e2)}'`);
  });

  await check('TC-GRD-12: destinationName é gravado com trim; duplicata recusada; constraint real no DDL', async () => {
    // (a) trim PERSISTIDO — não só comparado.
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: '  tc-grd-12  ' })));
    const row = await db.run(SELECT.one.from('mav.context.Sources').where({ destinationName: 'tc-grd-12' }));
    assert.ok(row, 'o valor foi gravado com espaços (trim não persistiu)');

    // (b) o pré-check de service continua dono do caminho comum.
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-grd-12' }))),
      '2º CREATE com a mesma destination'
    );
    assert.strictEqual(codeOf(e), 'source_destination_taken', `veio '${codeOf(e)}' (${e.message})`);

    // (c) a constraint existe DE VERDADE no DDL: o caminho que não passa pelo
    // pré-check (INSERT db-level) tem de bater no banco.
    const { isUniqueViolation } = require(path.join(ROOT, 'srv/lib/errors.js'));
    let erroDoDriver = null;
    try {
      await db.run(INSERT.into('mav.context.Sources').entries({ ID: uuid(), destinationName: 'tc-grd-12' }));
    } catch (err) { erroDoDriver = err; }
    assert.ok(erroDoDriver, 'INSERT db-level duplicado PASSOU — a constraint não chegou ao DDL');
    assert.ok(isUniqueViolation(erroDoDriver),
      `o erro do driver não foi classificado como unicidade: ${erroDoDriver.message}`);
  });

  say('\n── G7: trilha do kill-switch de notificação (DT-CTX-SETTINGS-CREATE-TRAIL-01) ──');

  await check('TC-GRD-13: trilha de NotificationSettings é carimbada no CREATE e não é forjável', async () => {
    const NS = 'mav.context.NotificationSettings';
    const { NotificationSettings } = srv.entities;
    const limpa = () => db.run(cds.ql.DELETE.from(NS));
    const linha = () => db.run(cds.ql.SELECT.one.from(NS).where({ id: 'DEFAULT' }));

    // (a) DESLIGAR NA PRIMEIRA VEZ é um CREATE — era exatamente o ato que
    // ficava sem autor nem data.
    await limpa();
    await as((tx) => tx.run(INSERT.into(NotificationSettings).entries({ digestEnabled: false })));
    const desligou = await linha();
    assert.strictEqual(desligou.disabledBy, 'privileged',
      `CREATE que desliga o digest não registrou autor: ${desligou.disabledBy}`);
    assert.ok(Number.isFinite(Date.parse(desligou.disabledAt)),
      `CREATE que desliga o digest não registrou data: ${desligou.disabledAt}`);

    // (b) trilha é campo de SISTEMA: forja no CREATE é descartada.
    await limpa();
    await as((tx) => tx.run(INSERT.into(NotificationSettings).entries({
      digestEnabled: true, disabledBy: 'forjado', disabledAt: '2020-01-01T00:00:00.000Z',
    })));
    const criado = await linha();
    assert.strictEqual(criado.disabledBy ?? null, null, 'autor forjado no CREATE foi gravado');
    assert.strictEqual(criado.disabledAt ?? null, null, 'data forjada no CREATE foi gravada');

    // (c) forja num PATCH que NÃO toca o interruptor também é descartada — sem
    // este ramo, a guarda do CREATE seria contornável por um UPDATE.
    await as((tx) => tx.run(UPDATE(NotificationSettings).set({
      disabledBy: 'forjado-no-patch', disabledAt: '2019-01-01T00:00:00.000Z',
    }).where({ id: 'DEFAULT' })));
    const depois = await linha();
    assert.strictEqual(depois.disabledBy ?? null, null, 'PATCH forjou o autor da trilha');
    assert.strictEqual(depois.disabledAt ?? null, null, 'PATCH forjou a data da trilha');

    // (d) controle: o caminho que já funcionava continua funcionando.
    await as((tx) => tx.run(UPDATE(NotificationSettings).set({ digestEnabled: false }).where({ id: 'DEFAULT' })));
    assert.strictEqual((await linha()).disabledBy, 'privileged', 'UPDATE deixou de carimbar (regressão)');
    await as((tx) => tx.run(UPDATE(NotificationSettings).set({ digestEnabled: true }).where({ id: 'DEFAULT' })));
    assert.strictEqual((await linha()).disabledBy ?? null, null, 'religar o digest não limpou a trilha');
    await limpa();
  });

  say('\n── G8: guards validam ENTRADA A ENTRADA em lote (DT-CTX-GUARD-BATCH-01) ──');

  await check('TC-GRD-14a: lote de fontes VÁLIDAS é aceito (o campo está nas entradas, não no array)', async () => {
    await as((tx) => tx.run(INSERT.into(Sources).entries(
      { destinationName: 'tc-grd-14-a1' },
      { destinationName: 'tc-grd-14-a2' },
    )));
    const gravadas = await db.run(cds.ql.SELECT.from('mav.context.Sources').where({ destinationName: { like: 'tc-grd-14-a%' } }));
    assert.strictEqual(gravadas.length, 2,
      `lote válido não gravou as 2 fontes (veio ${gravadas.length}) — o guard leu req.data.<campo> num array`);
  });

  await check('TC-GRD-14b: lote com entrada inválida recusa pelo motivo CERTO e não grava nada', async () => {
    const e = await rejects(
      as((tx) => tx.run(INSERT.into(Sources).entries(
        { destinationName: 'tc-grd-14-b1' },
        { destinationName: 'tc-grd-14-b2', scanEveryMinutes: 1 },
      ))),
      'lote com cadência abaixo do piso'
    );
    // O código certo é o da violação REAL. Antes do fix vinha
    // `field_required`, que é 'recusou por acaso' — e mandaria o cliente
    // procurar um campo ausente que ele mandou.
    assert.strictEqual(codeOf(e), 'cadence_below_floor', `veio '${codeOf(e)}' (${e.message})`);
    const gravadas = await db.run(cds.ql.SELECT.from('mav.context.Sources').where({ destinationName: { like: 'tc-grd-14-b%' } }));
    assert.strictEqual(gravadas.length, 0, `a recusa deixou ${gravadas.length} linha(s) do lote gravada(s)`);
  });

  await check('TC-GRD-14c: guard de destinatário NÃO fica inerte em lote (gravava endereço inválido)', async () => {
    const mxId = uuid();
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ ID: mxId, name: 'TC-GRD-14c' })));
    const e = await rejects(
      as((tx) => tx.run(INSERT.into('MainService.MatrixNotificationTargets').entries(
        { matrix_ID: mxId, address: 'ok@exemplo.com' },
        { matrix_ID: mxId, address: 'lixo-sem-arroba' },
      ))),
      'lote com endereço inválido'
    );
    assert.strictEqual(codeOf(e), 'notification_target_invalid', `veio '${codeOf(e)}' (${e.message})`);
    const alvos = await db.run(cds.ql.SELECT.from('mav.context.MatrixNotificationTargets').where({ matrix_ID: mxId }));
    assert.deepStrictEqual(alvos.map((a) => a.address), [],
      `o guard estava INERTE: gravou ${JSON.stringify(alvos.map((a) => a.address))}`);
  });

  // ══════════════════════════════════════════════════════════════════════════
  // F8a — limites por plano no caminho de escrita (TC-GTM-1..5, 11)
  //
  // O plano vem do container do PROVIDER, que não existe em teste local: o
  // stub do leitor é injetado em `tenant-plan` (mesma disciplina do
  // `_setPlatformReader` da retenção). Sem stub, o plano é DESCONHECIDO e
  // nenhum limite comercial se aplica — que é o fallback fail-open provado
  // pelos casos existentes desta suíte, todos criando 2+ fontes.
  // ══════════════════════════════════════════════════════════════════════════
  say('\n── F8a: cota e piso de cadência por plano ──');

  const tenantPlan = require(path.join(ROOT, 'srv/lib/tenant-plan.js'));
  const comPlano = (plan) => {
    tenantPlan._setPlatformReader({ readTenant: async () => (plan ? { plan } : null) });
  };
  const semPlano = () => tenantPlan._setPlatformReader({ readTenant: async () => null });
  // Requisição COM tenant: no harness local `req.tenant` é undefined, e sem
  // tenant não há assinatura — logo não há plano nem limite comercial (o mesmo
  // fail-open do provider indisponível). Os casos de cota precisam de um.
  const asT = (fn) => srv.tx({ tenant: 't-gtm', user: new cds.User.Privileged() }, fn);
  const limparFontes = async () => { await db.run(cds.ql.DELETE.from('mav.context.Sources')); };

  await check('TC-GTM-1: FREE no limite — 2ª fonte recusada com 409 tier_limit_exceeded, e NADA é gravado', async () => {
    await limparFontes();
    comPlano('FREE');
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-1-a' })));
    const e = await rejects(
      asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-1-b' }))),
      'CREATE além da cota'
    );
    assert.strictEqual(codeOf(e), 'tier_limit_exceeded', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/FREE/.test(e.message), `a mensagem não nomeia o plano: ${e.message}`);
    assert.ok(/1/.test(e.message), `a mensagem não nomeia o limite: ${e.message}`);
    const n = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('count(*) as c'));
    assert.strictEqual(Number(n?.c ?? 0), 1, 'a fonte recusada foi gravada');
  });

  await check('TC-GTM-2: STANDARD acomoda até 10 e recusa a 11ª', async () => {
    await limparFontes();
    comPlano('STANDARD');
    for (let i = 0; i < 10; i++) {
      await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: `tc-gtm-2-${i}` })));
    }
    const e = await rejects(
      asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-2-x' }))),
      'CREATE da 11ª'
    );
    assert.strictEqual(codeOf(e), 'tier_limit_exceeded', `veio '${codeOf(e)}'`);
    assert.ok(/STANDARD/.test(e.message), `a mensagem não nomeia o plano: ${e.message}`);
  });

  await check('TC-GTM-3 [M2]: lote NÃO fura a cota — recusa integral, nada gravado', async () => {
    await limparFontes();
    comPlano('FREE');
    const e = await rejects(
      asT((tx) => tx.run(INSERT.into(Sources).entries(
        { destinationName: 'tc-gtm-3-a' },
        { destinationName: 'tc-gtm-3-b' },
      ))),
      'lote de 2 com cota 1'
    );
    assert.strictEqual(codeOf(e), 'tier_limit_exceeded', `veio '${codeOf(e)}' (${e.message})`);
    const n = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('count(*) as c'));
    assert.strictEqual(Number(n?.c ?? 0), 0, 'o lote gravou apesar da recusa');
  });

  await check('TC-GTM-4: piso de cadência é o do PLANO — FREE recusa 30, STANDARD aceita', async () => {
    await limparFontes();
    comPlano('STANDARD');
    const src = cds.utils.uuid();
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ ID: src, destinationName: 'tc-gtm-4', scanEveryMinutes: 30 })));
    comPlano('FREE');
    const e = await rejects(
      asT((tx) => tx.run(UPDATE(Sources).set({ scanEveryMinutes: 30 }).where({ ID: src }))),
      'cadência 30 no FREE'
    );
    assert.strictEqual(codeOf(e), 'cadence_below_floor', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/60/.test(e.message), `o piso do tier não aparece na mensagem: ${e.message}`);
  });

  await check('TC-GTM-5 [M1]: sem plano, o piso ABSOLUTO do produto continua valendo', async () => {
    await limparFontes();
    // Plano desconhecido zera o piso DO TIER (fail-open: nada comercial se
    // aplica). O piso do PRODUTO não é comercial — é proteção de capacidade da
    // plataforma e da fonte do cliente — e por isso sobrevive. É este o cenário
    // que discrimina o `Math.max`: com um tier real (>= 10) a mutação é
    // invisível, porque os dois pisos coincidem.
    semPlano();
    const e = await rejects(
      asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-5', scanEveryMinutes: 5 }))),
      'cadência 5 sem plano'
    );
    assert.strictEqual(codeOf(e), 'cadence_below_floor', `veio '${codeOf(e)}' (${e.message})`);
    assert.ok(/10/.test(e.message), `o piso absoluto não aparece na mensagem: ${e.message}`);
    // E o valor no piso passa: a guarda é do produto, não uma recusa geral.
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-5-ok', scanEveryMinutes: 10 })));
  });

  // ── TC-GTM-14: o guard cobra o que o PEDIDO toca, não o que está gravado ───
  //
  // O guard revalida o ESTADO EFETIVO: no UPDATE parcial ele lê o valor gravado
  // do campo omitido. Isso é correto — e cobrá-lo de um pedido que NÃO mexe na
  // cadência CONGELA a fonte: numa fonte cuja cadência gravada esteja abaixo do
  // piso corrente, todo PATCH era recusado com `cadence_below_floor` falando de
  // um campo que o usuário não abriu, e o próprio conserto também é um PATCH.
  //
  // O estado é alcançável sem rebaixar plano nenhum: sem plano resolvido
  // (provider fora), o piso do tier é 0 e só o ABSOLUTO de 10 vale — a fonte
  // nasce legitimamente com 30. Quando o plano resolve FREE, o piso vira 60.
  await check('TC-GTM-14a: fonte abaixo do piso do tier NÃO congela — ligar/desligar passa', async () => {
    await limparFontes();
    semPlano();
    const src = cds.utils.uuid();
    // 30 é legítimo sem plano (piso absoluto 10) e ilegítimo no FREE (piso 60).
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ ID: src, destinationName: 'tc-gtm-14', scanEveryMinutes: 30 })));
    comPlano('FREE');
    // O pedido não fala de cadência: tem de passar.
    await asT((tx) => tx.run(UPDATE(Sources).set({ enabled: false }).where({ ID: src })));
    const depois = await asT((tx) => tx.run(SELECT.one.from(Sources).columns('ID', 'enabled', 'scanEveryMinutes').where({ ID: src })));
    assert.strictEqual(depois.enabled, false, 'o desligamento não foi gravado');
    assert.strictEqual(depois.scanEveryMinutes, 30, 'a cadência gravada não podia ser tocada por este pedido');
  });

  await check('TC-GTM-14b: desvincular do sistema também passa (PATCH que não fala de cadência)', async () => {
    const src = (await asT((tx) => tx.run(SELECT.one.from(Sources).columns('ID').where({ destinationName: 'tc-gtm-14' })))).ID;
    comPlano('FREE');
    await asT((tx) => tx.run(UPDATE(Sources).set({ system_ID: null }).where({ ID: src })));
    const depois = await asT((tx) => tx.run(SELECT.one.from(Sources).columns('ID', 'system_ID').where({ ID: src })));
    assert.strictEqual(depois.system_ID ?? null, null, 'o desvínculo não foi gravado');
  });

  await check('TC-GTM-14c (PROIBITIVO): quem MEXE na cadência continua sendo cobrado', async () => {
    const src = (await asT((tx) => tx.run(SELECT.one.from(Sources).columns('ID').where({ destinationName: 'tc-gtm-14' })))).ID;
    comPlano('FREE');
    const e = await rejects(
      asT((tx) => tx.run(UPDATE(Sources).set({ scanEveryMinutes: 30 }).where({ ID: src }))),
      'cadência 30 no FREE'
    );
    assert.strictEqual(codeOf(e), 'cadence_below_floor', `veio '${codeOf(e)}' (${e.message})`);
  });

  await check('TC-GTM-14d (PROIBITIVO): tocar SÓ o overlap ainda revalida contra a cadência GRAVADA', async () => {
    // O afrouxamento vale só para quem não fala do trio. Quem toca UM dos campos
    // continua respondendo pelo conjunto — senão o overlap escaparia da checagem
    // contra o intervalo efetivo, que é a razão de o guard ler o valor gravado.
    const src = (await asT((tx) => tx.run(SELECT.one.from(Sources).columns('ID').where({ destinationName: 'tc-gtm-14' })))).ID;
    comPlano('FREE');
    const e = await rejects(
      asT((tx) => tx.run(UPDATE(Sources).set({ scanOverlapMinutes: 5 }).where({ ID: src }))),
      'overlap com cadência gravada abaixo do piso'
    );
    assert.strictEqual(codeOf(e), 'cadence_below_floor', `veio '${codeOf(e)}' (${e.message})`);
  });

  await check('TC-GTM-11: upgrade vale sem reprovisionar — mesma requisição, outra resposta', async () => {
    await limparFontes();
    comPlano('FREE');
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-11-a' })));
    await rejects(
      asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-11-b' }))),
      'antes do upgrade'
    );
    comPlano('STANDARD');                       // = o UPDATE de Tenants.plan, sem tocar container
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-11-b' })));
    const n = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('count(*) as c'));
    assert.strictEqual(Number(n?.c ?? 0), 2, 'a 2ª fonte não entrou após o upgrade');
  });

  await check('TC-GTM-6 [M5]: provider fora ⇒ escrita PASSA (fail-open), nunca bloqueia cliente', async () => {
    await limparFontes();
    tenantPlan._setPlatformReader({ readTenant: async () => { throw new Error('provider fora'); } });
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-6-a' })));
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-6-b' })));
    const n = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('count(*) as c'));
    assert.strictEqual(Number(n?.c ?? 0), 2, 'indisponibilidade do provider bloqueou a escrita — fail-closed disfarçado');
  });

  await check('TC-GTM-13: tenant sem linha em Tenants não é tratado como gratuito (nem quebra)', async () => {
    await limparFontes();
    semPlano();
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-13-a' })));
    await asT((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'tc-gtm-13-b' })));
    const n = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('count(*) as c'));
    assert.strictEqual(Number(n?.c ?? 0), 2, 'plano desconhecido virou cota de gratuito');
  });

  await check('TC-GTM-10b [M6]: emissão de auditoria vira auditRecords — agregada, pós-flush, por tenant', async () => {
    // A cadeia INTEIRA no servidor real (cds.test boota o bootstrap completo,
    // então o `cds.once('served')` do produto JÁ registrou o observador):
    // emissão pelo MESMO canal que o plugin usa (o serviço `audit-log`
    // outboxed) → flush pós-commit → observador → gravação agregada em
    // transação própria. O defeito que este caso discrimina foi REPRODUZIDO
    // antes da correção: gravar num after('*') do MainService lia o tally
    // antes do flush da outbox e o contador ficava zero para sempre.
    const audit = await cds.connect.to('audit-log');
    const TEN = 't-aud';
    const contador = async () => Number((await db.tx({ tenant: TEN }, (tx) =>
      tx.run(cds.ql.SELECT.one.from('mav.context.ConsumptionCounters').columns('value').where({ metric: 'auditRecords', dimension: '' }))))?.value ?? 0);
    // ADR-0040 r.7: o observador DECLARA ao acumulador (depois do flush da
    // outbox); quem grava é o flush do módulo de apuração, em transação própria
    // por tenant — aqui invocado explicitamente, no db da suíte, em vez de
    // esperar o relógio de METER_FLUSH_MS.
    const metering = require(path.join(ROOT, 'srv/lib/metering/index.js'));
    const flush = async () => {
      await new Promise((r) => setTimeout(r, 300));   // o setImmediate do observador, depois do flush da outbox
      await metering.flush({ withTenant: (t, fn) => db.tx({ tenant: t }, (tx) => fn(tx)), logger: { warn() {} } });
    };

    const antes = await contador();
    // 3 emissões na MESMA requisição → UMA escrita de +3, não três de +1.
    await srv.tx({ tenant: TEN, user: new cds.User.Privileged() }, async (tx) => {
      for (let i = 0; i < 3; i++) await audit.log('SensitiveDataRead', { data_subjects: [], attributes: [] });
      await tx.run(cds.ql.SELECT.from(Systems).columns('ID').limit(1));
    });
    await flush();
    assert.strictEqual(await contador(), antes + 3, 'as 3 emissões da requisição não viraram +3 no contador');

    // Requisição seguinte com 1 emissão → +1 (o tally não vaza entre contextos).
    await srv.tx({ tenant: TEN, user: new cds.User.Privileged() }, async (tx) => {
      await audit.log('SensitiveDataRead', { data_subjects: [], attributes: [] });
      await tx.run(cds.ql.SELECT.from(Systems).columns('ID').limit(1));
    });
    await flush();
    assert.strictEqual(await contador(), antes + 4, 'a 2ª requisição não somou exatamente 1');

    // Emissão SEM tenant (job/boot) não é volume de cliente e não conta.
    await cds.tx({ user: new cds.User.Privileged() }, async () => {
      await audit.log('SensitiveDataRead', { data_subjects: [], attributes: [] });
    });
    await flush();
    assert.strictEqual(await contador(), antes + 4, 'emissão sem tenant entrou na fatura de alguém');
  });

  // Restaura o estado para não contaminar suítes que rodem depois no mesmo processo.
  await limparFontes();
  semPlano();

  // ══════════════════════════════════════════════════════════════════════════
  // F8b — crédito: o proibitivo (nunca para) e a action real (TC-CRD-9, 12)
  // ══════════════════════════════════════════════════════════════════════════
  say('\n── F8b: degradação por crédito — espaça, nunca para ──');

  const credit = require(path.join(ROOT, 'srv/lib/credit.js'));
  const scan = require(path.join(ROOT, 'srv/connectors/scan.js'));
  const ingest = require(path.join(ROOT, 'srv/connectors/ingest.js'));

  await check('TC-CRD-9 [M4] (PROIBITIVO): saldo esgotado ESPAÇA a varredura — e nada mais para', async () => {
    const TEN = 't-crd';
    await db.run(cds.ql.DELETE.from('mav.context.Sources'));
    semPlano();   // fonte criada sem limite comercial no caminho

    // Esgota o crédito de verdade: watch real com leitor stub (sem concessão).
    credit._clearCache();
    credit._setPlatformReader({ readCreditGrants: async () => [], listTenantSettings: async () => [] });
    const w = await credit.watch(null, { tenant: TEN, logger: { warn: () => {} } }, {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: new Date().toISOString().slice(0, 7), metric: 'scanRuns', value: 1 }],
    });
    assert.strictEqual(w.status, 'EXHAUSTED', `setup: esperava EXHAUSTED, veio ${JSON.stringify(w)}`);

    // (a) O SCAN real fecha, agenda ESPAÇADO — e a fonte segue enabled.
    const srcId = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into('mav.context.Sources').entries({
      // Fonte PULL (tem destination): a coluna `connectorType` nasce NULL — o
      // executor a PINA na 1ª varredura com o tipo que resolveu da destination
      // (guarda R4). Deixá-la preenchida com um tipo diferente do que o
      // `resolve` deste caso devolve seria exatamente a troca de tipo que a
      // guarda recusa, e o caso morreria antes de exercitar a degradação.
      ID: srcId, destinationName: 'tc-crd-9', enabled: true, scanEveryMinutes: 60,
    }));
    const jobId = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into('mav.context.Jobs').entries({
      ID: jobId, kind: 'SCAN', status: 'RUNNING', scheduledAt: new Date().toISOString(),
      attempts: 1, maxAttempts: 3, source_ID: srcId,
    }));
    const antesMs = Date.now();
    await scan.executor(
      { ID: jobId, source: srcId, owner: 'T' },
      { db, tenant: TEN, logger: { info: () => {}, warn: () => {} } },
      {
        resolve: async () => ({ connectorType: 'FAKE', destination: {} }),
        readers: { FAKE: { readWindow: async ({ onPage }) => { await onPage({ items: [] }); return { pages: 1, total: 0, truncated: false }; } } },
        normalize: () => { throw new Error('sem itens'); },
        classify: async () => ({ scanned: 0, matched: 0, suppressed: 0 }),
        enqueue: async (dbx, job) => db.run(cds.ql.INSERT.into('mav.context.Jobs').entries({
          ID: cds.utils.uuid(), kind: job.kind, status: 'QUEUED',
          scheduledAt: new Date(job.scheduledAt).toISOString(), attempts: 0, maxAttempts: 3, source_ID: job.source,
        })),
        // degradeFactorFor NÃO é substituído: o default aponta para o credit
        // real — é o caminho de produção inteiro que está sob teste.
      }
    );
    const fonte = await db.run(cds.ql.SELECT.one.from('mav.context.Sources').where({ ID: srcId }));
    assert.strictEqual(fonte.enabled, true, 'REGRESSÃO PROIBIDA: a degradação DESABILITOU a fonte');
    const prox = await db.run(cds.ql.SELECT.one.from('mav.context.Jobs')
      .where({ kind: 'SCAN', status: 'QUEUED', source_ID: srcId }));
    assert.ok(prox, 'a degradação SUPRIMIU a próxima varredura — espaçar nunca é parar');
    const dist = Date.parse(prox.scheduledAt) - antesMs;
    assert.ok(dist >= 4 * 60 * 60_000 * 0.95, `scheduledAt deveria estar ~4×60min à frente — veio ${Math.round(dist / 60000)}min`);

    // (b) A porta PUSH continua aceitando com o crédito esgotado.
    const evAntes = Number((await db.run(cds.ql.SELECT.one.from('mav.context.Events').columns('count(*) as c')))?.c ?? 0);
    const srcPush = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into('mav.context.Sources').entries({ ID: srcPush, connectorType: 'S4_EVENTS', enabled: true }));
    await ingest.executor(
      { ID: cds.utils.uuid(), source: srcPush, payload: JSON.stringify({ events: [{ specversion: '1.0', id: 'crd-9', source: '/s', type: 'sap.s4.beh.x.v1.X.Created.v1', time: new Date().toISOString() }] }) },
      { db, tenant: TEN, logger: { info: () => {}, warn: () => {} } },
      { classify: async () => ({}) }
    );
    const evDepois = Number((await db.run(cds.ql.SELECT.one.from('mav.context.Events').columns('count(*) as c')))?.c ?? 0);
    assert.strictEqual(evDepois, evAntes + 1, 'REGRESSÃO PROIBIDA: o push deixou de ingerir com saldo esgotado');

    // (c) O fator tem UM call site (o fecho do SCAN): notificação, retenção,
    // arquivo e ingestão nunca consultam crédito — coleta e trilha não param.
    const foraDoEscopo = ['srv/lib/notify', 'srv/lib/retention.js', 'srv/connectors/archive.js', 'srv/connectors/ingest.js', 'srv/lib/extract'];
    for (const alvo of foraDoEscopo) {
      const abs = path.join(ROOT, alvo);
      const arquivos = fs.statSync(abs).isDirectory() ? fs.readdirSync(abs).map((f) => path.join(abs, f)) : [abs];
      for (const f of arquivos.filter((x) => x.endsWith('.js'))) {
        assert.ok(!/degradeFactorFor|credit\b/.test(fs.readFileSync(f, 'utf8')),
          `${alvo} consulta crédito — só o scheduleNext do SCAN pode degradar`);
      }
    }

    // limpeza do caso
    credit._clearCache();
    await db.run(cds.ql.DELETE.from('mav.context.Jobs').where({ source_ID: { in: [srcId, srcPush] } }));
    await db.run(cds.ql.DELETE.from('mav.context.Events').where({ source_ID: srcPush }));
    await db.run(cds.ql.DELETE.from('mav.context.RawStaging').where({ source_ID: srcPush }));
    await db.run(cds.ql.DELETE.from('mav.context.Sources').where({ ID: { in: [srcId, srcPush] } }));
  });

  await check('TC-CRD-12: getCreditStatement REAL — saldo, decomposição e versão dos pesos', async () => {
    const TEN = 't-crd12';
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => [{ ID: 'G1', credits: 500, grantedAt: '2026-01-01T00:00:00Z', expiresAt: '2027-01-01T00:00:00Z' }],
      listTenantSettings: async () => [{ paramName: 'CREDIT_MONTHLY_CAP', paramValue: '400' }],
    });
    tenantPlan._setPlatformReader({ readTenant: async () => ({ plan: 'STANDARD' }) });
    await db.run(cds.ql.DELETE.from('mav.context.ConsumptionCounters'));

    // O período é do RELÓGIO, não literal: `monthDebit` é o débito do mês
    // corrente (`periodOf(now)` em srv/lib/credit.js) e o handler da action não
    // recebe relógio injetado. Um literal aqui passa no mês em que foi escrito
    // e apodrece na virada — foi o que aconteceu com '2026-08' em 2026-09-01
    // (DT-CTX-CREDIT-STATEMENT-01, fechada por esta correção).
    const mesCorrente = new Date().toISOString().slice(0, 7);
    // Mês ANTERIOR semeado de propósito: ele não pode entrar no `monthDebit`.
    // Sem esta linha o caso voltaria a passar sem provar o filtro de período —
    // que é exatamente o mecanismo que a rotação de mês quebrou.
    const mesAnterior = new Date(Date.UTC(
      new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 15
    )).toISOString().slice(0, 7);

    // Tarifa 2.0.0 (ADR-0040): a run é `jobRuns` com o kind como DIMENSÃO —
    // SCAN pesa 1, EXPORT pesa 5, os mesmos valores de `scanRuns`/`exportRuns`.
    await db.tx({ tenant: TEN }, (tx) => tx.run(cds.ql.INSERT.into('mav.context.ConsumptionCounters').entries([
      { period: mesCorrente, metric: 'jobRuns', dimension: 'SCAN', value: 10 },     // 10 créditos
      { period: mesCorrente, metric: 'ingestedEvents', dimension: '', value: 500 }, // 5
      { period: mesCorrente, metric: 'jobRuns', dimension: 'EXPORT', value: 2 },    // 10
      { period: mesAnterior, metric: 'jobRuns', dimension: 'SCAN', value: 40 },     // 40 créditos — NÃO entram no mês
    ])));

    const s = await srv.tx({ tenant: TEN, user: new cds.User.Privileged() }, (tx) => tx.send('getCreditStatement', {}));
    assert.strictEqual(s.mode, 'CREDIT');
    assert.ok(/^\d+\.\d+\.\d+$/.test(s.weightsVersion), 'weightsVersion ausente do extrato');
    assert.strictEqual(s.monthDebit, 25,
      `débito do MÊS CORRENTE deveria ser 25 (10+5+10), sem os 40 do mês anterior — veio ${s.monthDebit}`);
    assert.strictEqual(s.balance, 435, `saldo deveria ser 500−(25+40) — veio ${s.balance}`);
    assert.strictEqual(s.monthlyCap, 400, 'o teto do cliente não chegou ao extrato');
    const grupos = new Set((s.lines || []).map((l) => l.group));
    assert.ok(grupos.has('PLATFORM') && grupos.has('AI'), `decomposição incompleta: ${[...grupos]}`);
    // A decomposição é ACUMULADA (todos os períodos), ao contrário do
    // `monthDebit`: os 40 do mês anterior aparecem aqui e não lá.
    const scan = s.lines.find((l) => l.metric === 'jobRuns' && l.dimension === 'SCAN');
    assert.strictEqual(Number(scan.units), 50,
      `a decomposição acumula todos os períodos (10+40) — veio ${scan && scan.units}`);
    assert.strictEqual(Number(scan.weight), 1, 'a linha traz o peso EFETIVO da tarifa (weightOf jobRuns/SCAN = 1)');
    assert.strictEqual(Number(scan.per), 1, 'a linha traz o lote da tarifa');
    const ai = s.lines.find((l) => l.metric === 'aiTokens');
    assert.strictEqual(Number(ai.units), 0, 'a linha de IA sai zerada quando não há consumo de IA');
    assert.ok(Array.isArray(s.included), 'o extrato v2 devolve included[] (apurado com peso zero)');

    // limpeza
    credit._clearCache();
    await db.run(cds.ql.DELETE.from('mav.context.ConsumptionCounters'));
    semPlano();
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
