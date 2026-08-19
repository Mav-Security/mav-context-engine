#!/usr/bin/env node
'use strict';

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

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
