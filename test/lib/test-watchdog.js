#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-WDG-1..12 — watchdog de silêncio de fonte contra o MODELO REAL
// (cds.test, sqlite em memória; contrato 0/42/FAIL).
//
// O que cada bloco protege:
//   TC-WDG-1    caminho feliz: fonte muda vira 1 evento sintético + 1 finding.
//   TC-WDG-2    idempotência: N sweeps na MESMA janela continuam 1 evento.
//   TC-WDG-2b   idempotência sob ESTADO MUTANTE: o watermark avança dentro da
//               janela (é o cenário principal — origem muda, scans verdes) e
//               ainda assim continua 1 evento. Só passa se o `payloadHash`
//               cobrir a IDENTIDADE, não o diagnóstico: a UNIQUE é
//               (source, nativeEventId, payloadHash), então campo volátil no
//               hash faria a 2ª inserção da mesma janela PASSAR.
//   TC-WDG-3    janela seguinte alarma de novo (a janela é o rate-limit).
//   TC-WDG-4    fonte ativa não alarma.
//   TC-WDG-5    grace: fonte recém-criada não deve nada; fonte VELHA que nunca
//               ingeriu alarma (destination quebrada desde o dia 1).
//   TC-WDG-6    anti-autoalimentação: o sintético da janela anterior NÃO conta
//               como atividade — sem isso a fonte muda alarma uma vez e cala.
//   TC-WDG-7    fonte `disabled` fora do escopo (silêncio escolhido não é incidente).
//   TC-WDG-8    cadeia quebrada: o watchdog classifica ELE MESMO — sem nenhum
//               SCAN existe finding, e o evento não fica `classifiedAt` NULL.
//   TC-WDG-9    pisos DESACOPLADOS contra os guards reais do service: fonte
//               aceita 10 e recusa 9; digest aceita 15 e recusa 14.
//   TC-WDG-10   registries síncronos: toda regra de TODO pack casa vocabulário
//               emitido (mapper ou sintético) e a área do pack existe no CSN.
//   TC-WDG-11   erro numa fonte não derruba a varredura das demais.
//   TC-WDG-12   a política está REGISTRADA (guarda sem call site é gap aberto).
//
// Mutações que a bateria discrimina (reverter após cada):
//   M1  remover o `not like` do predicado de atividade      → TC-WDG-6
//   M2  comentar o policies.register('silence-watchdog')    → TC-WDG-12
//   M3  validateDigestCadence voltar a SCAN_FLOOR_MINUTES   → TC-WDG-9
//   M4  windowFor ancorar em `now - winMs` (sem grade fixa) → TC-WDG-2
//   M5  remover a chamada classifyPending do sweep          → TC-WDG-8
//   M6  hashear o payload de diagnóstico (com watermark)    → TC-WDG-2b
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const watchdog = require('../../srv/connectors/watchdog.js');
const { publishMatrixVersion } = require('../../srv/lib/pack-sync.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

const MIN = 60_000;

(async () => {
  const cds = require('@sap/cds');
  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'modelo');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

  const S = 'mav.context.Sources', R = 'mav.context.Rules', RV = 'mav.context.RuleVersions';
  const E = 'mav.context.Events', F = 'mav.context.Findings', C = 'mav.context.CooldownStates';
  const CP = 'mav.context.ContentPacks';
  const RM = 'mav.context.RuleMatrices', MR = 'mav.context.MatrixRules';
  const MV = 'mav.context.MatrixVersions', MS = 'mav.context.MatrixSources';
  const MT = 'mav.context.MatrixNotificationTargets';

  // Transação do SERVIÇO (guards e actions); `cds.tx` passaria por cima deles.
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

  async function clear() {
    for (const e of [F, C, E, RV, MV, MR, MS, MT, R, CP, RM, S]) await db.run(DELETE.from(e));
  }

  // Parâmetros fixos nos testes: a bateria não depende do default de env.
  const PARAMS = { cycles: 3, minWindowMinutes: 30 };
  const sweep = (ctx = {}, over = {}) =>
    watchdog.sweep(db, { logger: silent, ...ctx }, { ...PARAMS, ...over });

  /**
   * Fonte com `createdAt` CONTROLADO: `managed` preenche o campo com o relógio
   * do banco, então o teste o reescreve — sem isso toda fonte cairia na grace.
   */
  async function seedSource({ enabled = true, everyMinutes = 60, createdMsAgo = 30 * 24 * 3600_000, watermark = null, push = false } = {}) {
    const ID = cds.utils.uuid();
    // `push: true` = fonte SEM destination (XOR de regime): quem entrega é o
    // broker, não há varredura, e por isso a degradação por crédito não a
    // espaça — o vigia tem de tratá-la com fator 1.
    await db.run(INSERT.into(S).entries({
      ID, destinationName: push ? null : `d-${ID.slice(0, 8)}`, enabled, scanEveryMinutes: everyMinutes,
      scanWatermarkTo: watermark, ...(push ? { connectorType: 'S4_EVENTS' } : {}),
    }));
    // Ancorado em T0 (o "agora" dos sweeps), NUNCA em `Date.now()`: a grace é
    // medida contra o relógio INJETADO, e ancorar no relógio real faria o caso
    // passar ou falhar conforme a hora em que a suíte roda.
    await db.run(UPDATE(S).set({ createdAt: new Date(T0 - createdMsAgo).toISOString() }).where({ ID }));
    return ID;
  }

  async function seedRuleAndMatrix(value = 'source.silent') {
    const ruleId = cds.utils.uuid();
    const def = { field: 'eventType', operator: 'EQ', value, criticality: 'HIGH', cooldownMinutes: 0, notify: true, sources: [] };
    await db.run(INSERT.into(R).entries({
      ID: ruleId, name: `regra-${ruleId.slice(0, 6)}`, ...def,
      origin: 'USER', currentVersionNo: 1, enabled: true,
    }));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ruleId, versionNo: 1, definition: JSON.stringify(def),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    const matrixId = cds.utils.uuid();
    await db.run(INSERT.into(RM).entries({
      ID: matrixId, name: `matriz-${matrixId.slice(0, 8)}`, active: false, status: 'draft',
      firstMatchWins: false, origin: 'USER', baselineProtected: false, notificationChannel: 'SMTP_CENTRAL',
    }));
    await db.run(INSERT.into(MR).entries({ matrix_ID: matrixId, rule_ID: ruleId, enabled: true, sortOrder: 0 }));
    await publishMatrixVersion(db, cds, matrixId, { publishedBy: 'teste', comment: null, now: new Date().toISOString() });
    await db.run(UPDATE(RM).set({ active: true, activeChangedBy: 'teste', activeChangedAt: new Date().toISOString() }).where({ ID: matrixId }));
    return { ruleId, matrixId };
  }

  /** Evento REAL (não-sintético) da fonte, com `occurredAt` controlado. */
  async function seedRealEvent(sourceId, occurredMs, tag = 'r') {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `${tag}-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(occurredMs).toISOString(),
      normalized: JSON.stringify({ eventType: 'user.created' }),
    }));
    return ID;
  }

  const synths = (sourceId) => db.run(
    SELECT.from(E).columns('ID', 'nativeEventId', 'occurredAt', 'classifiedAt', 'normalized')
      .where`source_ID = ${sourceId} and nativeEventId like ${`${watchdog.SYNTH_PREFIX}%`}`
  );
  const findingsOf = (ruleId) => db.run(SELECT.from(F).columns('ID', 'status').where({ rule_ID: ruleId }));

  // Instante fixo alinhado à grade de 180 min (3 ciclos × 60) para os cálculos
  // do teste serem conferíveis a olho.
  const WIN_MS = 180 * MIN;
  const T0 = Math.floor(Date.UTC(2026, 7, 19, 13, 37, 0) / WIN_MS) * WIN_MS + 5 * MIN;   // 5 min dentro da janela

  // ══════════════════════════════════════════════════════════════════════
  await check('TC-WDG-1: fonte silenciosa → 1 evento sintético + 1 finding', async () => {
    await clear();
    const { ruleId } = await seedRuleAndMatrix();
    const src = await seedSource();

    const out = await sweep({ now: T0, tenant: 't1' });
    assert.strictEqual(out.silent, 1, `silent=${out.silent}`);
    const ev = await synths(src);
    assert.strictEqual(ev.length, 1, `${ev.length} sintético(s)`);
    const p = JSON.parse(ev[0].normalized);
    assert.strictEqual(p.eventType, 'source.silent', `eventType='${p.eventType}'`);
    assert.strictEqual(p.objectType, 'source');
    // occurredAt = instante da DETECÇÃO, nunca o fim do slot (que está no
    // FUTURO — o slot só fecha depois; evento datado à frente do relógio
    // desordena retenção, extração e leitura humana).
    assert.strictEqual(ev[0].occurredAt, new Date(T0).toISOString(), 'occurredAt != instante da detecção');
    assert.ok(new Date(ev[0].occurredAt).getTime() <= T0, 'occurredAt no futuro');
    // O payload diz o que foi MEDIDO (janela deslizante) e em qual slot o
    // alarme mora (identidade) — são coisas diferentes.
    assert.strictEqual(p.detectedAt, new Date(T0).toISOString());
    assert.strictEqual(p.silenceSince, new Date(T0 - WIN_MS).toISOString(), 'silenceSince != now − winMs');
    assert.ok(p.slotStart < p.detectedAt, 'slotStart deveria ser <= detecção');
    assert.ok(ev[0].classifiedAt, 'evento sintético ficou sem classificar');
    const f = await findingsOf(ruleId);
    assert.strictEqual(f.length, 1, `${f.length} finding(s)`);
    assert.strictEqual(f[0].status, 'NEW', `status='${f[0].status}'`);
  });

  // ── A cadência EFETIVA: a que o scheduleNext praticou, não a configurada ──
  //
  // Grade dos dois casos: fonte de 120 min com `cycles: 3` dá janela de 360 min
  // com fator 1 e de 1440 min com fator 4. Um evento real de 7 h atrás cai FORA
  // da primeira e DENTRO da segunda — é o par que separa "muda" de "espaçada
  // por crédito" com um número só de diferença.
  await check('TC-INS-4: fator de degradação 4 alarga a janela de silêncio — a varredura espaçada por crédito NÃO é silêncio', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 120 });
    await seedRealEvent(src, T0 - 7 * 60 * MIN);

    const chamadas = [];
    const out = await sweep({ now: T0, tenant: 't1' }, {
      degradeFactorFor: (tenant, nowMs) => { chamadas.push([tenant, nowMs]); return 4; },
    });

    // O vigia LÊ a sede do fator — e lê com o tenant e o relógio INJETADOS, não
    // com `Date.now()`: sem isso o caso passaria por acidente em qualquer hora.
    assert.deepStrictEqual(chamadas, [['t1', T0]], 'o vigia não pediu o fator com o tenant e o relógio do ciclo');
    assert.strictEqual(out.silent, 0, `silent=${out.silent} — a janela efetiva é 1440 min e o evento tem 7 h`);
    assert.strictEqual((await synths(src)).length, 0, 'sintético criado sob fator 4');
  });

  await check('TC-INS-5: fator 1 é o de sempre — o MESMO cenário alarma', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 120 });
    await seedRealEvent(src, T0 - 7 * 60 * MIN);

    const out = await sweep({ now: T0, tenant: 't1' }, { degradeFactorFor: () => 1 });
    assert.strictEqual(out.silent, 1, `silent=${out.silent} — janela de 360 min, evento há 7 h`);
    assert.strictEqual((await synths(src)).length, 1, 'o alarme legítimo sumiu junto com o falso');
  });

  await check('TC-INS-12: o fator muda entre dois ticks e o MESMO silêncio continua sendo UM alarme — a grade de identidade não se move [M4]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 120 });   // muda desde sempre

    // Tick 1 com fator 1: alarma, como sempre alarmou.
    const a = await sweep({ now: T0, tenant: 't1' }, { degradeFactorFor: () => 1 });
    assert.strictEqual(a.silent, 1, `1º tick: silent=${a.silent}`);
    const depoisDoPrimeiro = await synths(src);
    assert.strictEqual(depoisDoPrimeiro.length, 1, '1º tick não produziu o sintético');

    // Tick 2, dez minutos depois: o `credit-watch` publicou 4. NADA mudou na
    // fonte — o silêncio é o mesmo, contínuo. Se o fator entrasse na GRADE, o
    // `nativeEventId` mudaria e a UNIQUE não teria como absorver: dois alarmes
    // para um silêncio só, e o cliente recebe a mesma notícia duas vezes.
    const b = await sweep({ now: T0 + 10 * MIN, tenant: 't1' }, { degradeFactorFor: () => 4 });
    const depoisDoSegundo = await synths(src);
    assert.strictEqual(depoisDoSegundo.length, 1,
      `${depoisDoSegundo.length} sintéticos para o mesmo silêncio — a grade de identidade se moveu com o fator`);
    assert.strictEqual(depoisDoSegundo[0].nativeEventId, depoisDoPrimeiro[0].nativeEventId,
      'o nativeEventId mudou entre os dois ticks — a identidade deixou de ser por fonte × slot');
    assert.strictEqual(b.silent, 0, `2º tick: silent=${b.silent} — o alarme do slot já existia`);
  });

  await check('TC-INS-13: fonte PUSH não é alargada pelo fator — quem entrega é o broker, e a degradação não espaça entrega', async () => {
    await clear();
    await seedRuleAndMatrix();
    // Sem destination: regime push. Último evento real há 7 h, cadência 120 min.
    const src = await seedSource({ everyMinutes: 120, push: true });
    await seedRealEvent(src, T0 - 7 * 60 * MIN);

    // Fator 4 em vigor no tenant. Se ele valesse para a fonte push, a janela
    // viraria 1440 min e o webhook quebrado ficaria 4× mais tempo invisível.
    const out = await sweep({ now: T0, tenant: 't1' }, { degradeFactorFor: () => 4 });
    assert.strictEqual(out.silent, 1,
      `silent=${out.silent} — a fonte push tem de ser medida na janela de sempre (360 min), não em 1440`);
    assert.strictEqual((await synths(src)).length, 1, 'o alarme da fonte push sumiu sob fator 4');
  });

  await check('TC-WDG-2: idempotência — 3 sweeps na mesma janela continuam 1/1 [M4]', async () => {
    await clear();
    const { ruleId } = await seedRuleAndMatrix();
    const src = await seedSource();

    await sweep({ now: T0 });
    const s2 = await sweep({ now: T0 + 7 * MIN });
    const s3 = await sweep({ now: T0 + 61 * MIN });
    assert.strictEqual(s2.silent + s3.silent, 0, 'sintetizou de novo na mesma janela');
    assert.strictEqual(s2.deduped + s3.deduped, 2, `deduped=${s2.deduped + s3.deduped}`);
    assert.strictEqual((await synths(src)).length, 1, 'mais de 1 sintético na janela');
    assert.strictEqual((await findingsOf(ruleId)).length, 1, 'mais de 1 finding na janela');
  });

  await check('TC-WDG-2b: idempotência com WATERMARK AVANÇANDO na mesma janela [M6]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ watermark: new Date(T0 - 90 * MIN).toISOString() });

    await sweep({ now: T0 });
    // Cenário PRINCIPAL: origem muda, scan verde, watermark avança — e o
    // watchdog roda de novo na MESMA janela.
    await db.run(UPDATE(S).set({ scanWatermarkTo: new Date(T0 + 10 * MIN).toISOString() }).where({ ID: src }));
    const s2 = await sweep({ now: T0 + 20 * MIN });
    await db.run(UPDATE(S).set({ scanWatermarkTo: new Date(T0 + 70 * MIN).toISOString() }).where({ ID: src }));
    const s3 = await sweep({ now: T0 + 80 * MIN });

    assert.strictEqual(s2.silent + s3.silent, 0, 'watermark mutante gerou sintético novo na mesma janela');
    assert.strictEqual((await synths(src)).length, 1, `${(await synths(src)).length} sintéticos na mesma janela`);
  });

  await check('TC-WDG-2c: PATCH na cadência dentro do MESMO slot não duplica [M6]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 60 });

    await sweep({ now: T0 });
    // O cliente reage ao alarme baixando a cadência. As grades ANINHAM (toda
    // fronteira de 180 min também é de 60 min), então o slot — e portanto o
    // `nativeEventId` — continua o MESMO: só a UNIQUE separa 1 de 2, e ela só
    // separa se o hash não carregar a cadência.
    await db.run(UPDATE(S).set({ scanEveryMinutes: 20 }).where({ ID: src }));
    const out = await sweep({ now: T0 + 15 * MIN });

    const ev = await synths(src);
    assert.strictEqual(out.silent, 0, 'PATCH de cadência gerou sintético novo no mesmo slot');
    assert.strictEqual(ev.length, 1, `${ev.length} sintéticos com o mesmo slot`);
    assert.strictEqual(new Set(ev.map((e) => e.nativeEventId)).size, ev.length, 'ids repetidos — a UNIQUE não barrou');
  });

  await check('TC-WDG-4b: fonte SAUDÁVEL não alarma logo após a virada da grade [M7]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 60 });
    // Grade de 180 min; a fonte ingeriu 5 min ANTES da virada — cadência 60,
    // perfeitamente saudável. O 1º tick de política depois da virada cai
    // minutos dentro do slot novo.
    const gridStart = Math.floor(T0 / WIN_MS) * WIN_MS;
    await seedRealEvent(src, gridStart - 5 * MIN, 'vivo');

    const out = await sweep({ now: gridStart + 4 * MIN });
    assert.strictEqual(out.silent, 0,
      'alarmou fonte viva na virada da grade — a medição voltou a ser o slot em vez da janela deslizante');
    assert.strictEqual((await synths(src)).length, 0);
  });

  await check('TC-WDG-3: janela seguinte alarma de novo', async () => {
    await clear();
    const { ruleId } = await seedRuleAndMatrix();
    const src = await seedSource();

    await sweep({ now: T0 });
    const out = await sweep({ now: T0 + WIN_MS });          // janela +1 da grade
    assert.strictEqual(out.silent, 1, `silent=${out.silent} na janela seguinte`);
    assert.strictEqual((await synths(src)).length, 2, 'não nasceu o 2º sintético');
    assert.strictEqual((await findingsOf(ruleId)).length, 2, 'não nasceu o 2º finding');
  });

  await check('TC-WDG-4: fonte com atividade real na janela não alarma', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource();
    await seedRealEvent(src, T0 - 2 * MIN);                 // dentro da janela corrente

    const out = await sweep({ now: T0 });
    assert.strictEqual(out.silent, 0, `alarmou fonte ativa (silent=${out.silent})`);
    assert.strictEqual((await synths(src)).length, 0);
  });

  await check('TC-WDG-5: grace da fonte nova; fonte velha nunca-varrida alarma', async () => {
    await clear();
    await seedRuleAndMatrix();
    const nova = await seedSource({ createdMsAgo: 10 * MIN });     // dentro da janela de 180 min
    const velha = await seedSource({ createdMsAgo: 5 * 24 * 3600_000 });

    const out = await sweep({ now: T0 });
    assert.strictEqual(out.skippedNew, 1, `skippedNew=${out.skippedNew}`);
    assert.strictEqual((await synths(nova)).length, 0, 'alarmou fonte dentro da grace');
    assert.strictEqual((await synths(velha)).length, 1, 'não alarmou fonte velha sem ingestão nenhuma');
  });

  await check('TC-WDG-6: anti-autoalimentação — sintético não conta como atividade [M1]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource();

    await sweep({ now: T0 });                                // janela N   → 1 sintético
    const out = await sweep({ now: T0 + WIN_MS });            // janela N+1 → só o sintético anterior existe
    assert.strictEqual(out.silent, 1, 'o próprio sintético foi contado como atividade (autoalimentação)');
    assert.strictEqual((await synths(src)).length, 2);
  });

  await check('TC-WDG-7: fonte desabilitada fica fora', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ enabled: false });

    const out = await sweep({ now: T0 });
    assert.strictEqual(out.evaluated, 0, `avaliou fonte disabled (evaluated=${out.evaluated})`);
    assert.strictEqual((await synths(src)).length, 0);
  });

  await check('TC-WDG-8: cadeia quebrada — o watchdog classifica ele mesmo [M5]', async () => {
    await clear();
    const { ruleId } = await seedRuleAndMatrix();
    // Fonte que NUNCA varreu: sem watermark, sem job, nenhum SCAN para classificar.
    const src = await seedSource({ watermark: null });
    assert.strictEqual((await db.run(SELECT.from('mav.context.Jobs'))).length, 0, 'fixture não deveria ter job');

    await sweep({ now: T0 });
    const ev = await synths(src);
    assert.strictEqual(ev.length, 1);
    assert.ok(ev[0].classifiedAt, 'sintético órfão: classifiedAt NULL sem nenhum SCAN para reparar');
    assert.strictEqual((await findingsOf(ruleId)).length, 1, 'sem finding — o watchdog não classificou');
  });

  await check('TC-WDG-9: pisos desacoplados nos guards reais — fonte 10/9, digest 15/14 [M3]', async () => {
    await clear();
    const Sources = 'MainService.Sources';
    const Matrices = 'MainService.RuleMatrices';
    const code = (e) => e?.code || e?.messageTarget || String(e?.message || '');

    // FONTE: 10 aceito (piso novo), 9 recusado.
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'wdg-src-10', scanEveryMinutes: 10 })));
    let err = null;
    try {
      await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'wdg-src-9', scanEveryMinutes: 9 })));
    } catch (e) { err = e; }
    assert.ok(err, 'fonte com cadência 9 foi ACEITA (piso da fonte não é 10)');
    assert.match(code(err), /cadence_below_floor/, `code inesperado: ${code(err)}`);

    // DIGEST: 15 aceito, 14 recusado — é isto que cai se as constantes voltarem
    // a ser uma só (com piso 10 compartilhado, 14 passaria).
    await as((tx) => tx.run(INSERT.into(Matrices).entries({
      ID: cds.utils.uuid(), name: 'wdg-mx-15', digestEveryMinutes: 15, notificationChannel: 'SMTP_CENTRAL',
    })));
    let err2 = null;
    try {
      await as((tx) => tx.run(INSERT.into(Matrices).entries({
        ID: cds.utils.uuid(), name: 'wdg-mx-14', digestEveryMinutes: 14, notificationChannel: 'SMTP_CENTRAL',
      })));
    } catch (e) { err2 = e; }
    assert.ok(err2, 'digest com cadência 14 foi ACEITO — os pisos voltaram a ser a mesma constante');
    assert.match(code(err2), /cadence_below_floor/, `code inesperado: ${code(err2)}`);
  });

  await check('TC-WDG-10: TODO pack casa o vocabulário emitido e a área existe no CSN', async () => {
    const packs = require('../../srv/lib/content-packs.js');
    const { compile } = require('../../srv/lib/rule-evaluator.js');
    const { CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../../srv/connectors/normalize.js');
    // Generalização deliberada: o guard equivalente do test-normalize.js olha
    // SÓ o btp-audit-baseline, então o 2º pack do produto nasceria sem
    // cobertura nenhuma. Aqui a varredura é do catálogo inteiro.
    const emitted = new Set([
      ...Object.values(CANONICAL_TABLE).flatMap((c) => [...(c.types || []), c.fallback]).filter(Boolean),
      ...SYNTHETIC_EVENT_TYPES,
    ]);
    const areas = new Set(cds.model.definitions['mav.context.PackArea'].enum
      ? Object.keys(cds.model.definitions['mav.context.PackArea'].enum)
      : []);
    assert.ok(areas.has('CONNECTIVITY'), `PackArea sem CONNECTIVITY: [${[...areas]}]`);

    // Vocabulário avaliável — o que uma regra de ÁRVORE pode endereçar. As
    // regras discretas continuam medidas contra o que os mappers EMITEM; são
    // duas perguntas diferentes e as duas valem.
    const vocab = new Set(require('../../srv/lib/rule-attributes.js').catalogFields().map((f) => f.key));

    /** Toda chave endereçada pela árvore: folhas do `when` + agrupamento. */
    const chavesDaArvore = (def) => {
      const out = [];
      (function anda(no) {
        if (!no || typeof no !== 'object') return;
        if (Array.isArray(no.all)) no.all.forEach(anda);
        if (Array.isArray(no.any)) no.any.forEach(anda);
        if (no.not) anda(no.not);
        if (typeof no.field === 'string') out.push(no.field);
        if (typeof no.valueField === 'string') out.push(no.valueField);
      })(def.when);
      if (def.aggregate) {
        out.push(...(def.aggregate.groupBy || []));
        if (def.aggregate.distinctField) out.push(def.aggregate.distinctField);
      }
      return out;
    };

    const catalogo = packs.catalog();
    assert.ok(catalogo.length >= 2, `catálogo com ${catalogo.length} pack(s) — o novo não foi descoberto`);
    for (const pack of catalogo) {
      assert.ok(areas.has(pack.area), `pack '${pack.packId}' com área '${pack.area}' fora do enum`);
      for (const rule of pack.rules) {
        if (rule.definition) {
          // Modo ÁRVORE (ADR-0033): compila de verdade — é a mesma compilação
          // que a avaliação usará — e confere que TODA chave endereçada existe
          // no vocabulário. Chave fora dele produz regra que nunca casa nada:
          // um alarme instalado e mudo, que nenhuma suíte de comportamento pega
          // porque não há evento que a dispare.
          assert.doesNotThrow(
            () => compile(rule.definition, { knownKeys: [...vocab] }),
            `regra '${rule.ruleKey}' (${pack.packId}) não compila`,
          );
          for (const chave of chavesDaArvore(rule.definition)) {
            assert.ok(vocab.has(chave), `regra '${rule.ruleKey}' (${pack.packId}) endereça '${chave}', fora do vocabulário`);
          }
          continue;
        }
        assert.strictEqual(rule.field, 'eventType', `regra '${rule.ruleKey}' não casa eventType`);
        if (rule.operator === 'EQ') {
          assert.ok(emitted.has(rule.value), `EQ '${rule.value}' (${rule.ruleKey}) não é emitido por ninguém`);
        } else if (rule.operator === 'IN_LIST') {
          for (const v of rule.value) assert.ok(emitted.has(v), `IN_LIST '${v}' (${rule.ruleKey}) não é emitido`);
        } else if (rule.operator === 'CONTAINS') {
          assert.ok([...emitted].some((t) => t.includes(rule.value)), `CONTAINS '${rule.value}' (${rule.ruleKey}) não casa nada`);
        }
      }
    }
  });

  await check('TC-WDG-11: erro numa fonte não derruba as demais', async () => {
    await clear();
    await seedRuleAndMatrix();
    const a = await seedSource();
    const b = await seedSource();
    const alvo = [a, b].sort()[0];   // ordem do SELECT é indiferente: derruba a 1ª que aparecer

    let injetado = false;
    const out = await watchdog.sweep(db, { logger: silent, now: T0 }, {
      ...PARAMS,
      classify: async (d, opts) => {
        if (!injetado && opts.sourceId) { injetado = true; throw new Error('falha injetada'); }
        return { scanned: 0, matched: 0, suppressed: 0 };
      },
    });
    assert.strictEqual(out.failures, 1, `failures=${out.failures}`);
    assert.strictEqual(out.evaluated, 2, `evaluated=${out.evaluated} — a 2ª fonte não foi avaliada`);
    assert.ok(alvo, 'fixture inválida');
  });

  await check('TC-WDG-12: a política está REGISTRADA no worker [M2]', async () => {
    const policies = require('../../srv/worker/policies.js');
    const connectors = require('../../srv/connectors/index.js');
    policies._reset();
    connectors.registerAll();
    const nomes = policies.all().map(([n]) => n);
    assert.ok(nomes.includes('silence-watchdog'), `políticas registradas: [${nomes}] — sem call site a guarda é inerte`);

    // TC-INS-15 — a ORDEM, que é o que faz o fator existir quando o vigia
    // pergunta por ele. O cache de `credit.js` é em processo: todo restart do
    // worker o zera, e `degradeFactorFor` devolve 1 até alguém preenchê-lo.
    // Com o vigia antes do `credit-watch`, o 1º tick de cada deploy media a
    // janela pela cadência CONFIGURADA enquanto o `scheduleNext` já praticava a
    // degradada — e dava por muda uma fonte saudável. Medido no DEV em
    // 2026-09-21: `Central_Audit_Log_Service` (cad 15 min, fator 4) ganhou
    // sintético de silêncio depois de um restart.
    const iCredito = nomes.indexOf('credit-watch');
    const iVigia = nomes.indexOf('silence-watchdog');
    assert.ok(iCredito >= 0, `credit-watch não registrado: [${nomes}]`);
    assert.ok(iCredito < iVigia,
      `TC-INS-15: credit-watch (${iCredito}) tem de rodar ANTES do silence-watchdog (${iVigia}) — ` +
      'senão o vigia lê fator 1 no 1º tick depois de todo restart e alarma fonte saudável');
  });

  say('');
  say(failures === 0
    ? `OK — ${passed} caso(s), nenhum falhou.`
    : `FALHOU — ${failures} de ${passed + failures} caso(s).`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
