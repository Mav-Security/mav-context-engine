#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-POL-10..14 (master E2) — a SUPRESSÃO POR ATRIBUTOS contra o banco real da
// suíte (cds.test, sqlite; contrato 0/42/FAIL). O unit `test/lib/test-suppression.js`
// prova a chave e o livro; aqui prova-se o que só o classificador mostra: em
// qual TABELA a janela é armada e o que acontece com o achado seguinte.
//
// O defeito que esta suíte existe para impedir: hoje a janela é por
// (regra, fonte, matriz), então dois atores DIFERENTES disparando a mesma regra
// na mesma hora produzem um aviso e um `SUPPRESSED` — e o segundo ator nunca é
// avisado. Com atributos na chave, cada combinação de valores tem a sua janela.
//
// O que cada caso prova:
//   TC-POL-10 (TC-MRA-07) dois atores ⇒ dois avisos; o repetido ⇒ SUPPRESSED.
//                         Duas linhas em SuppressionStates, ZERO na legada.
//   TC-POL-11 (TC-MRA-06) regra SEM chave continua exatamente como antes da E2:
//                         uma linha em CooldownStates e nenhuma na nova.
//   TC-POL-12 (TC-MRA-08) override `[]` no vínculo DESLIGA os atributos ali, e
//                         só ali — a outra matriz segue por atributos.
//   TC-POL-13             a mesma regra em duas matrizes tem duas janelas: cada
//                         matriz avisa o seu público (ADR-0024).
//   TC-POL-14             mudar a política (republicar com outra chave) muda o
//                         HASH: a linha antiga não é mais consultada e o
//                         primeiro achado sob a política nova AVISA.
//
// Discriminadores das mutações (cada um derruba UM caso):
//   M-POL-1 (attributeHash sempre '')                    → TC-POL-10
//   M-POL-2 (arme sempre em COOLDOWNS)                   → TC-POL-10
//   M-POL-3 (override [] lido como "herdar")             → TC-POL-12
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const classifier = require('../../srv/lib/classifier.js');
// Publicar matriz no fixture usa o MESMO ponto único da produção: um
// congelamento próprio aqui divergiria do real no primeiro campo novo do
// snapshot — e o snapshot é justamente o que decide a política avaliada.
const { publishMatrixVersion } = require('../../srv/lib/pack-sync.js');
const { buildDefinition } = require('../../srv/lib/rule-definition.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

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

  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', R = 'mav.context.Rules', RV = 'mav.context.RuleVersions';
  const E = 'mav.context.Events', F = 'mav.context.Findings';
  const C = 'mav.context.CooldownStates', SUP = 'mav.context.SuppressionStates';
  const RM = 'mav.context.RuleMatrices', MR = 'mav.context.MatrixRules';
  const MV = 'mav.context.MatrixVersions', MS = 'mav.context.MatrixSources';

  async function clear() {
    for (const e of [F, C, SUP, E, RV, MV, MR, MS, R, RM, S]) await db.run(DELETE.from(e));
  }

  async function seedSource() {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true }));
    return ID;
  }

  /**
   * Regra de catálogo já publicada (v1). A chave de supressão é CONTEÚDO: vai na
   * linha E na `definition` da versão, pelo mesmo `buildDefinition` da produção —
   * gravar só na linha faria o snapshot nascer sem política e o teste mediria o
   * caminho errado.
   */
  async function seedRule({
    name, value = 'user.created', field = 'eventType', operator = 'EQ',
    criticality = 'HIGH', cooldownMinutes = 60, notify = true, enabled = true,
    suppressionKeyFields = null,
  } = {}) {
    const ID = cds.utils.uuid();
    const linha = {
      ID, name: name || `regra-${ID.slice(0, 6)}`, field, operator, value,
      criticality, cooldownMinutes, notify, enabled,
      suppressionKeyFields, origin: 'USER', currentVersionNo: 1,
    };
    await db.run(INSERT.into(R).entries(linha));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ID, versionNo: 1,
      definition: JSON.stringify(buildDefinition(linha)),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    return ID;
  }

  /** Republica a regra (v+1) com a política nova — o caminho de "mudar de chave". */
  async function republishRule(ruleId, patch) {
    const rule = await db.run(SELECT.one.from(R).where({ ID: ruleId }));
    const next = { ...rule, ...patch };
    const versionNo = Number(rule.currentVersionNo ?? 0) + 1;
    await db.run(UPDATE(R).set({ ...patch, currentVersionNo: versionNo }).where({ ID: ruleId }));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ruleId, versionNo,
      definition: JSON.stringify(buildDefinition(next)),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    return versionNo;
  }

  async function seedMatrix({ name, firstMatchWins = false } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(RM).entries({
      ID, name: name || `matriz-${ID.slice(0, 8)}`,
      active: false, status: 'draft', firstMatchWins, origin: 'USER', baselineProtected: false,
      notificationChannel: 'SMTP_CENTRAL',
    }));
    return ID;
  }

  const bind = (matrix, rule, opts = {}) =>
    db.run(INSERT.into(MR).entries({ matrix_ID: matrix, rule_ID: rule, enabled: true, sortOrder: 0, ...opts }));

  const publish = (matrix, comment = null) =>
    publishMatrixVersion(db, cds, matrix, { publishedBy: 'teste', comment, now: new Date().toISOString() });

  const setActive = (matrix, active) =>
    db.run(UPDATE(RM).set({ active, activeChangedBy: 'teste', activeChangedAt: new Date().toISOString() })
      .where({ ID: matrix }));

  /** Atalho do caminho feliz: vincula → publica v1 → ativa. */
  async function readyMatrix(rules, { firstMatchWins = false, name } = {}) {
    const matrix = await seedMatrix({ name, firstMatchWins });
    for (const r of rules) {
      if (typeof r === 'string') { await bind(matrix, r); continue; }
      const { rule, ...opts } = r;
      await bind(matrix, rule, opts);
    }
    await publish(matrix);
    await setActive(matrix, true);
    return matrix;
  }

  let seq = 0;
  async function seedEvent(sourceId, { eventType = 'user.created', actorId = 'ana@mav', target = null } = {}) {
    const ID = cds.utils.uuid();
    seq += 1;
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `n-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(Date.UTC(2026, 8, 16, 12, 0, seq)).toISOString(),
      actorId,
      normalized: JSON.stringify({ eventType, actorId, ...(target ? { target } : {}) }),
    }));
    return ID;
  }

  const classify = (src) => classifier.classifyPending(db, { cds, sourceId: src, logger: silent });

  /**
   * CONTAGEM de status por conjunto de eventos — nunca a sequência.
   *
   * Duas razões, e as duas são de contrato, não de conveniência: os achados de
   * um lote nascem todos com o mesmo `detectedAt` (o `cds_now` da execução), e o
   * SELECT de pendentes de `classifyPending` não declara `orderBy`. O que o
   * produto garante é "dentro da janela, a primeira ocorrência de CADA CHAVE
   * avisa e as demais são suprimidas" — quem foi a primeira é indiferente e
   * afirmá-lo seria medir o acaso do plano de execução do banco.
   */
  async function contarStatus(eventos, filtro = {}) {
    const linhas = await db.run(SELECT.from(F).columns('status', 'rule_ID', 'matrix_ID', 'event_ID').where(filtro));
    const meus = linhas.filter((l) => eventos.includes(l.event_ID));
    const out = { NEW: 0, SUPPRESSED: 0, semAchado: eventos.length - meus.length };
    for (const l of meus) out[l.status] = (out[l.status] ?? 0) + 1;
    return out;
  }
  const findings = () => db.run(SELECT.from(F).columns('ID', 'status', 'rule_ID', 'matrix_ID', 'event_ID'));
  const supressoes = (ruleId) => db.run(SELECT.from(SUP).columns('rule_ID', 'matrix_ID', 'attributeHash', 'suppressUntil').where({ rule_ID: ruleId }));
  const cooldowns = (ruleId) => db.run(SELECT.from(C).columns('rule_ID', 'matrix_ID', 'suppressUntil').where({ rule_ID: ruleId }));

  // ══════════════════════════════════════════════════════════════════════
  // A entrega
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-POL-10 (TC-MRA-07): dois atores, dois avisos; o repetido é suprimido', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ suppressionKeyFields: '["actorId"]', cooldownMinutes: 60 });
    const matrix = await readyMatrix([rule]);

    // Dois eventos de cada ator. A prova é POR ATOR: cada um avisa uma vez e é
    // suprimido na repetição. Sem a chave por atributos, um dos atores seria
    // suprimido nas DUAS vezes e nunca chegaria ao seu público — é exatamente
    // esse o defeito que a entrega fecha.
    const daAna = [await seedEvent(src, { actorId: 'ana@mav' }), await seedEvent(src, { actorId: 'ana@mav' })];
    const doBob = [await seedEvent(src, { actorId: 'bob@mav' }), await seedEvent(src, { actorId: 'bob@mav' })];

    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 4, `esperava 4 achados, veio ${f.length}`);
    assert.deepStrictEqual(await contarStatus(daAna), { NEW: 1, SUPPRESSED: 1, semAchado: 0 },
      'a ana tinha de avisar uma vez e ser suprimida na repetição');
    assert.deepStrictEqual(await contarStatus(doBob), { NEW: 1, SUPPRESSED: 1, semAchado: 0 },
      'o bob tinha de avisar uma vez — com a janela por REGRA ele seria suprimido nas duas e nunca seria avisado');

    const sup = await supressoes(rule);
    assert.strictEqual(sup.length, 2, `esperava 2 linhas em SuppressionStates (uma por ator), veio ${sup.length}`);
    assert.strictEqual(new Set(sup.map((s) => s.attributeHash)).size, 2, 'os dois atores colidiram no mesmo hash');
    for (const s of sup) {
      assert.match(s.attributeHash, /^[0-9a-f]{64}$/, `hash fora de forma: ${s.attributeHash}`);
      assert.strictEqual(s.matrix_ID, matrix, 'a matriz precisa fazer parte da chave');
    }

    assert.strictEqual((await cooldowns(rule)).length, 0,
      'a regra COM atributos armou na tabela legada — as duas tabelas trocaram de papel');
  });

  await check('TC-POL-11 (TC-MRA-06): regra SEM chave se comporta exatamente como antes da E2', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ cooldownMinutes: 60 });          // sem suppressionKeyFields
    await readyMatrix([rule]);

    const eventos = [
      await seedEvent(src, { actorId: 'ana@mav' }),
      await seedEvent(src, { actorId: 'bob@mav' }),
      await seedEvent(src, { actorId: 'ana@mav' }),
    ];

    await classify(src);

    assert.deepStrictEqual(await contarStatus(eventos), { NEW: 1, SUPPRESSED: 2, semAchado: 0 },
      'sem chave, o primeiro match arma a janela da REGRA inteira — o resto é suprimido, como sempre foi');
    assert.strictEqual((await cooldowns(rule)).length, 1, 'esperava 1 linha na tabela legada');
    assert.strictEqual((await supressoes(rule)).length, 0,
      'regra sem atributos escreveu na tabela nova — o legado deixou de ser legado');
  });

  await check('TC-POL-12 (TC-MRA-08): override `[]` desliga os atributos SÓ naquele vínculo', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ suppressionKeyFields: '["actorId"]', cooldownMinutes: 60 });
    // Matriz A: o vínculo desliga os atributos. Matriz B: herda a chave da regra.
    const mA = await readyMatrix([{ rule, suppressionKeyFieldsOverride: '[]' }], { name: 'A — override vazio' });
    const mB = await readyMatrix([rule], { name: 'B — herda da regra' });

    const eventos = [
      await seedEvent(src, { actorId: 'ana@mav' }),
      await seedEvent(src, { actorId: 'bob@mav' }),
    ];

    await classify(src);

    assert.deepStrictEqual(await contarStatus(eventos, { matrix_ID: mA }), { NEW: 1, SUPPRESSED: 1, semAchado: 0 },
      'na matriz com override `[]` a janela é da REGRA: um dos dois atores tinha de ser suprimido');
    assert.deepStrictEqual(await contarStatus(eventos, { matrix_ID: mB }), { NEW: 2, SUPPRESSED: 0, semAchado: 0 },
      'na matriz que herda a chave os DOIS atores tinham de avisar');

    const sup = await supressoes(rule);
    assert.strictEqual(sup.length, 2, 'a matriz B devia ter armado uma linha por ator');
    assert.ok(sup.every((s) => s.matrix_ID === mB), 'a matriz A vazou para a tabela por atributos');
    const cd = await cooldowns(rule);
    assert.strictEqual(cd.length, 1, 'a matriz A devia ter armado UMA linha na tabela legada');
    assert.strictEqual(cd[0].matrix_ID, mA);
  });

  await check('TC-POL-13: a mesma regra em duas matrizes tem duas janelas por ator', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ suppressionKeyFields: '["actorId"]', cooldownMinutes: 60 });
    const m1 = await readyMatrix([rule], { name: 'RH' });
    const m2 = await readyMatrix([rule], { name: 'Compras' });

    const eventos = [
      await seedEvent(src, { actorId: 'ana@mav' }),
      await seedEvent(src, { actorId: 'ana@mav' }),
    ];

    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 4, 'um achado por (evento, regra, matriz): esperava 4');
    for (const m of [m1, m2]) {
      assert.deepStrictEqual(await contarStatus(eventos, { matrix_ID: m }), { NEW: 1, SUPPRESSED: 1, semAchado: 0 },
        'cada matriz devia avisar UMA vez e suprimir a repetição do mesmo ator — as janelas são independentes');
    }
    const sup = await supressoes(rule);
    assert.strictEqual(sup.length, 2, 'esperava uma linha por matriz (mesma chave de ator, públicos distintos)');
    assert.strictEqual(new Set(sup.map((s) => s.matrix_ID)).size, 2);
    assert.strictEqual(new Set(sup.map((s) => s.attributeHash)).size, 1,
      'o mesmo ator tinha de produzir o MESMO hash nas duas matrizes');
  });

  await check('TC-POL-14: mudar a chave da política muda o hash — o próximo achado AVISA', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ suppressionKeyFields: '["actorId"]', cooldownMinutes: 60 });
    const matrix = await readyMatrix([rule]);

    const ev1 = await seedEvent(src, { actorId: 'ana@mav', target: 'sistema-1' });
    await classify(src);
    const antes = await supressoes(rule);
    assert.strictEqual(antes.length, 1, 'pré-condição: a janela por ator foi armada');
    const hashAntigo = antes[0].attributeHash;

    // Política nova: a chave passa a ser `target`. Republica a REGRA e a MATRIZ —
    // sem republicar a matriz, o snapshot continuaria com a chave antiga.
    await republishRule(rule, { suppressionKeyFields: '["target"]' });
    await publish(matrix);

    // MESMO ator, DENTRO da janela antiga. Sob a política nova a chave é outra,
    // então nada suprime: a mudança de política vale a partir de agora.
    const ev2 = await seedEvent(src, { actorId: 'ana@mav', target: 'sistema-2' });
    await classify(src);

    // Aqui a ordem É determinística: são duas execuções de `classifyPending`
    // separadas, com a republicação da política entre elas.
    assert.deepStrictEqual(await contarStatus([ev1, ev2]), { NEW: 2, SUPPRESSED: 0, semAchado: 0 },
      'o achado sob a política NOVA foi suprimido pela janela da política antiga');

    const depois = await supressoes(rule);
    assert.strictEqual(depois.length, 2, 'esperava a linha antiga (intocada) e a nova');
    assert.ok(depois.some((s) => s.attributeHash === hashAntigo),
      'a linha da política antiga foi apagada pelo classificador — quem a remove é a retenção, no vencimento');
    assert.ok(depois.some((s) => s.attributeHash !== hashAntigo), 'a chave nova não armou janela nenhuma');
    assert.ok(depois.every((s) => s.matrix_ID === matrix));
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
