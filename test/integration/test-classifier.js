#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-M2/M3/M4/M7/M8/M9/M10 + os casos de F5 REESCRITOS para o modelo de
// MATRIZES (ADR-0024) — classificação contra o BANCO REAL da suíte (sqlite via
// cds.test). A unidade de avaliação deixou de ser a regra: aqui nada detecta
// sem uma matriz PUBLICADA e ATIVA, e é por isso que todo fixture passa por
// `readyMatrix` (P3: matriz nasce inativa — ativar é ato explícito do setup).
//
// Discriminadores das mutações (cada um derruba UM caso):
//   M-M2 (classifier compilar a `RuleVersions` viva em vez do snapshot) → TC-M3
//   M-M3 (remover o filtro `active` de loadEligibleMatrices)            → TC-M2
//   M-M5 (Finding sem `matrix_ID` — dedup degenera para (event, rule))  → TC-M9
//   M1   (remover a consulta de cooldown)                               → TC-CTX-6
//   M-M9 (ler `firstMatchWins` da linha VIVA em vez do snapshot)        → TC-M7b
//   M-M10 (`break` do firstMatchWins amarrado à INSERÇÃO, não ao MATCH) → TC-M7 (3º ato)
//
// TC-B3/TC-B3b REMOVIDOS: o gate `ContentPacks.enabled` deixou de existir
// (ADR-0024) — quem liga e desliga o conteúdo de um pack é `RuleMatrices.active`
// da matriz gerenciada, provado em TC-M2 e TC-M4.
//
// A janela de cooldown é `(rule, source, matrix)` desde 2026-08-09 (decisão do
// operador ao fechar a DT-CTX-COOLDOWN-MATRIZ-01): cada matriz tem seu público,
// então cada uma tem sua janela. TC-M24 prova; os casos de várias matrizes que
// usam `cooldownMinutes: 0` continuam assim porque o que eles querem provar é
// contagem/identidade de achado, não supressão.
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
// snapshot — e o snapshot é justamente o que este arquivo testa.
const { publishMatrixVersion } = require('../../srv/lib/pack-sync.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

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
  const E = 'mav.context.Events', F = 'mav.context.Findings', C = 'mav.context.CooldownStates';
  const CP = 'mav.context.ContentPacks';
  const RM = 'mav.context.RuleMatrices', MR = 'mav.context.MatrixRules';
  const MV = 'mav.context.MatrixVersions', MS = 'mav.context.MatrixSources';
  const MT = 'mav.context.MatrixNotificationTargets';

  async function clear() {
    // Ordem = das folhas para a raiz: `ContentPacks` aponta para a matriz e as
    // regras apontam para o pack, então a matriz só cai por último.
    for (const e of [F, C, E, RV, MV, MR, MS, MT, R, CP, RM, S]) await db.run(DELETE.from(e));
  }

  async function seedSource() {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, destinationName: `d-${ID.slice(0, 8)}`, enabled: true }));
    return ID;
  }

  /**
   * Regra de CATÁLOGO já publicada (v1). Publicada ≠ avaliada: sem vínculo a
   * uma matriz publicada e ativa ela é inerte — o cenário do ADR-0024.
   */
  async function seedRule({
    name, value = 'user.created', field = 'eventType', operator = 'EQ',
    criticality = 'HIGH', cooldownMinutes = 60, notify = true, enabled = true,
  } = {}) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID, name: name || `regra-${ID.slice(0, 6)}`, field, operator, value,
      criticality, cooldownMinutes, notify, enabled,
      origin: 'USER', currentVersionNo: 1,
    }));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ID, versionNo: 1,
      definition: JSON.stringify({ field, operator, value, criticality, cooldownMinutes, notify, sources: [] }),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    return ID;
  }

  /** Edita e PUBLICA a regra (v+1) — não toca em matriz nenhuma (TC-M3). */
  async function republishRule(ruleId, patch) {
    const rule = await db.run(SELECT.one.from(R).where({ ID: ruleId }));
    const next = { ...rule, ...patch };
    const versionNo = Number(rule.currentVersionNo ?? 0) + 1;
    await db.run(UPDATE(R).set({ ...patch, currentVersionNo: versionNo }).where({ ID: ruleId }));
    await db.run(INSERT.into(RV).entries({
      rule_ID: ruleId, versionNo,
      definition: JSON.stringify({
        field: next.field, operator: next.operator, value: next.value,
        criticality: next.criticality, cooldownMinutes: next.cooldownMinutes,
        notify: next.notify, sources: [],
      }),
      publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER',
    }));
    return versionNo;
  }

  /** Matriz nova: draft, INATIVA, sem versão (o default do produto — P3). */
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

  const scope = (matrix, source, opts = {}) =>
    db.run(INSERT.into(MS).entries({ matrix_ID: matrix, source_ID: source, active: true, processingOrder: 0, ...opts }));

  const publish = (matrix, comment = null) =>
    publishMatrixVersion(db, cds, matrix, { publishedBy: 'teste', comment, now: new Date().toISOString() });

  /** Ativação é sempre EXPLÍCITA (P3) — inclusive nas suítes. */
  const setActive = (matrix, active) =>
    db.run(UPDATE(RM).set({ active, activeChangedBy: 'teste', activeChangedAt: new Date().toISOString() })
      .where({ ID: matrix }));

  /**
   * Atalho do caminho feliz: vincula → publica v1 → ativa. Sem `MatrixSources`
   * (matriz sem escopo vale para todas as fontes — TC-M10); quem testa escopo
   * monta a matriz na mão.
   */
  async function readyMatrix(rules, { firstMatchWins = false, name } = {}) {
    const matrix = await seedMatrix({ name, firstMatchWins });
    for (const r of rules) {
      if (typeof r === 'string') { await bind(matrix, r); continue; }
      // `rule` sai do resto: deixá-lo no payload faria o CAP tratar o UUID como
      // a associação `rule` (objeto) e o INSERT quebra antes de chegar ao motor.
      const { rule, ...opts } = r;
      await bind(matrix, rule, opts);
    }
    await publish(matrix);
    await setActive(matrix, true);
    return matrix;
  }

  async function seedEvent(sourceId, eventType, i = 0) {
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: sourceId, nativeEventId: `n-${ID.slice(0, 8)}`, payloadHash: `h-${ID.slice(0, 8)}`,
      occurredAt: new Date(Date.UTC(2026, 7, 8, 12, 0, i)).toISOString(),
      actorId: 'ator@teste', normalized: JSON.stringify({ eventType, actorId: 'ator@teste' }),
    }));
    return ID;
  }

  const findings = () =>
    db.run(SELECT.from(F).columns('ID', 'status', 'versionNo', 'criticality', 'event_ID', 'rule_ID', 'matrix_ID'));
  const pending = async () => (await db.run(SELECT.from(E).columns('ID').where({ classifiedAt: null }))).length;
  const classify = (src) => classifier.classifyPending(db, { cds, sourceId: src, logger: silent });

  // ══════════════════════════════════════════════════════════════════════
  // Caminho básico (F5, reescrito para matrizes)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-F5-1: classifica pendentes, grava versionNo do snapshot e é idempotente', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created' });
    await readyMatrix([rule]);
    await seedEvent(src, 'user.created', 1);
    await seedEvent(src, 'user.created', 2);
    await seedEvent(src, 'nada.a.ver', 3);

    const r1 = await classify(src);
    assert.strictEqual(r1.scanned, 3, 'deveria varrer os 3 pendentes');
    assert.strictEqual(r1.matrices, 1, 'a matriz publicada e ativa deveria ser elegível');
    assert.strictEqual(await pending(), 0, 'todo evento varrido precisa ficar com classifiedAt');

    const f1 = await findings();
    assert.strictEqual(f1.length, 2, `esperava 2 achados, veio ${f1.length}`);
    assert.ok(f1.every((f) => f.versionNo === 1), 'achado sem o versionNo do snapshot avaliado');
    assert.ok(f1.every((f) => f.criticality === 'HIGH'), 'criticality deveria vir do snapshot');
    assert.ok(f1.every((f) => f.matrix_ID), 'achado sem matriz — o relatório por matriz não fecha');

    // Reexecução não acha nada pendente e não duplica.
    const r2 = await classify(src);
    assert.strictEqual(r2.scanned, 0);
    assert.strictEqual((await findings()).length, 2, 'reexecução duplicou achados');
  });

  await check('TC-F5-2: evento inserido e NÃO classificado é pego na execução seguinte', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created' });
    await readyMatrix([rule]);
    await seedEvent(src, 'user.created', 1);

    // Simula o crash: o evento existe, nada foi classificado.
    assert.strictEqual(await pending(), 1);

    await classify(src);
    assert.strictEqual(await pending(), 0, 'o órfão continuou pendente — o estágio não o alcançou');
    assert.strictEqual((await findings()).length, 1, 'o evento órfão não gerou achado');
  });

  await check('TC-F5-2b: reprocesso após crash PARCIAL não duplica (UNIQUE event+rule+matrix)', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created' });
    const matrix = await readyMatrix([rule]);
    const ev = await seedEvent(src, 'user.created', 1);

    // Achado gravado, mas o evento ficou sem marca (crash entre INSERT e UPDATE).
    await db.run(INSERT.into(F).entries({
      ID: cds.utils.uuid(), event_ID: ev, rule_ID: rule, matrix_ID: matrix, versionNo: 1,
      criticality: 'HIGH', status: 'NEW', detectedAt: new Date().toISOString(),
    }));
    assert.strictEqual(await pending(), 1);

    await classify(src);
    assert.strictEqual((await findings()).length, 1, 'a re-classificação duplicou o achado');
    assert.strictEqual(await pending(), 0);
  });

  await check('TC-F5-1c: regra sem publicação não entra no snapshot da matriz', async () => {
    await clear();
    const src = await seedSource();
    const rascunho = cds.utils.uuid();
    await db.run(INSERT.into(R).entries({
      ID: rascunho, name: 'rascunho', field: 'eventType', operator: 'EQ', value: 'user.created',
      criticality: 'LOW', enabled: true, origin: 'USER',   // sem currentVersionNo
    }));
    await readyMatrix([rascunho]);
    await seedEvent(src, 'user.created', 1);

    const r = await classify(src);
    assert.strictEqual(r.rules, 0, 'vínculo de regra não publicada não pode virar entrada avaliável');
    assert.strictEqual((await findings()).length, 0);
    assert.strictEqual(await pending(), 0, 'evento sem regra aplicável ainda assim precisa ser marcado');
  });

  await check('TC-F5-1d: evento com normalized ilegível é marcado e não trava o estágio', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created' });
    await readyMatrix([rule]);
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(E).entries({
      ID, source_ID: src, nativeEventId: 'x', payloadHash: 'y',
      occurredAt: new Date().toISOString(), normalized: '{quebrado',
    }));
    await seedEvent(src, 'user.created', 2);

    const r = await classify(src);
    assert.strictEqual(r.scanned, 2);
    assert.strictEqual(await pending(), 0, 'evento ilegível ficou pendente para sempre');
    assert.strictEqual((await findings()).length, 1, 'o evento bom deveria ter gerado achado');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M2 — dormência e desativação (proibitivo; mutação M-M3)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M2: matriz nunca publicada OU inativa não gera achado; publicar+ativar libera', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });

    // Dormente: ATIVA, porém sem nenhuma publicação — o conteúdo não existe.
    const dormente = await seedMatrix({ name: 'dormente (ativa, nunca publicada)' });
    await bind(dormente, rule);
    await setActive(dormente, true);

    // Publicada, porém INATIVA — o conteúdo existe e é deliberadamente inerte.
    const inativa = await seedMatrix({ name: 'publicada e inativa' });
    await bind(inativa, rule);
    await publish(inativa);

    await seedEvent(src, 'user.created', 1);
    const r1 = await classify(src);
    assert.strictEqual(r1.matrices, 0, 'nenhuma das duas matrizes pode ser elegível');
    assert.strictEqual((await findings()).length, 0,
      'matriz dormente ou inativa gerou achado (filtro `active` removido? — mutação M-M3)');

    // Controle POSITIVO: sem ele, um fixture que simplesmente não casa passaria.
    await publish(dormente);
    await setActive(inativa, true);
    await seedEvent(src, 'user.created', 2);
    const r2 = await classify(src);
    assert.strictEqual(r2.matrices, 2, 'as duas matrizes deveriam estar elegíveis agora');
    const f = await findings();
    // 2 eventos × 2 matrizes. O evento 1 entra na conta porque a passagem sem
    // matriz elegível NÃO o consumiu — ele ficou pendente esperando avaliador
    // (DT-CTX-ATIVACAO-CLASSIFICACAO-01, caminho "b"). Antes dessa decisão eram
    // 2 achados, e o evento 1 estava perdido para sempre.
    assert.strictEqual(f.length, 4, `esperava 2 eventos × 2 matrizes = 4 achados, veio ${f.length}`);
    assert.strictEqual(new Set(f.map((x) => x.matrix_ID)).size, 2, 'os achados deveriam ser de matrizes distintas');
    assert.strictEqual(new Set(f.map((x) => x.event_ID)).size, 2, 'os DOIS eventos deveriam ter sido avaliados');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M11 — sem avaliador, não se classifica (DT-CTX-ATIVACAO-CLASSIFICACAO-01)
  //
  // É o intervalo do assistente: a fonte nasce no passo 1 e dispara a varredura
  // NA HORA; a matriz só é ativada no passo 5. Se a varredura fechar no meio,
  // o classificador roda sem ninguém para avaliar.
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M11: sem matriz elegível o evento fica PENDENTE e é avaliado ao ativar', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    const matrix = await seedMatrix({ name: 'ativada depois do primeiro SCAN' });
    await bind(matrix, rule);

    // Nada publicado nem ativo ainda — exatamente o estado do passo 1.
    await seedEvent(src, 'user.created', 1);
    await seedEvent(src, 'user.created', 2);

    const r1 = await classify(src);
    assert.strictEqual(r1.matrices, 0, 'nenhuma matriz pode ser elegível neste ponto');
    assert.strictEqual(r1.deferred, true, 'a classificação deveria ter sido ADIADA');
    assert.strictEqual(r1.scanned, 0, 'sem avaliador, nada pode ser varrido');
    assert.strictEqual(await pending(), 2,
      'os eventos precisam continuar PENDENTES (mutação: remover o return antecipado do classifier)');
    assert.strictEqual((await findings()).length, 0, 'não pode haver achado sem matriz');

    // Passo 5 do assistente: publicar e ativar.
    await publish(matrix);
    await setActive(matrix, true);

    const r2 = await classify(src);
    assert.strictEqual(r2.scanned, 2, 'os dois eventos represados deveriam ser avaliados agora');
    assert.strictEqual(r2.deferred, undefined, 'com matriz elegível não há adiamento');
    assert.strictEqual(await pending(), 0, 'depois da avaliação nada fica pendente');
    assert.strictEqual((await findings()).length, 2,
      'o que estava represado tinha de virar achado — é o ponto inteiro da DT');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M3 — snapshot-only de conteúdo (proibitivo; mutação M-M2)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M3: publicar a REGRA não muda a avaliação até republicar a MATRIZ', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    const matrix = await readyMatrix([rule]);

    // A regra passa a casar OUTRO evento — e é publicada (v2). A matriz não.
    assert.strictEqual(await republishRule(rule, { value: 'user.updated' }), 2);

    const evCreated = await seedEvent(src, 'user.created', 1);
    const evUpdated = await seedEvent(src, 'user.updated', 2);
    await classify(src);

    let f = await findings();
    assert.strictEqual(f.length, 1,
      `esperava 1 achado (o do snapshot v1), veio ${f.length} — classifier lendo conteúdo vivo? (mutação M-M2)`);
    assert.strictEqual(f[0].event_ID, evCreated, 'o achado deveria ser do evento que a v1 do snapshot casa');
    assert.strictEqual(f[0].versionNo, 1, 'o achado precisa apontar a versão PINADA no snapshot');

    // Republicar a MATRIZ é o que leva a v2 ao motor.
    const { version } = await publish(matrix);
    assert.strictEqual(version, 2, 'a matriz deveria ir para a v2');
    await seedEvent(src, 'user.created', 3);
    const evUpdated2 = await seedEvent(src, 'user.updated', 4);
    await classify(src);

    f = await findings();
    assert.strictEqual(f.length, 2, `esperava 2 achados no total, veio ${f.length}`);
    const novo = f.find((x) => x.event_ID === evUpdated2);
    assert.ok(novo, 'depois de republicar a matriz, o evento user.updated deveria casar');
    assert.strictEqual(novo.versionNo, 2, 'o achado novo deveria apontar a v2 da regra, congelada na v2 da matriz');
    void evUpdated;
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M4 — liveness ao vivo (sem republicar)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M4: desligar regra, vínculo ou matriz vale JÁ — e religar devolve, sem republish', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    const matrix = await readyMatrix([rule]);
    let i = 0;
    const passada = async () => {
      await seedEvent(src, 'user.created', ++i);
      await classify(src);
      return (await findings()).length;
    };

    assert.strictEqual(await passada(), 1, 'linha de base: a matriz ativa detecta');

    await db.run(UPDATE(R).set({ enabled: false }).where({ ID: rule }));
    assert.strictEqual(await passada(), 1, 'Rules.enabled=false deveria calar a detecção na hora');
    await db.run(UPDATE(R).set({ enabled: true }).where({ ID: rule }));
    assert.strictEqual(await passada(), 2, 'religar a regra deveria devolver a detecção');

    await db.run(UPDATE(MR).set({ enabled: false }).where({ matrix_ID: matrix, rule_ID: rule }));
    assert.strictEqual(await passada(), 2, 'MatrixRules.enabled=false deveria calar a detecção na hora');
    await db.run(UPDATE(MR).set({ enabled: true }).where({ matrix_ID: matrix, rule_ID: rule }));
    assert.strictEqual(await passada(), 3, 'religar o vínculo deveria devolver a detecção');

    await setActive(matrix, false);
    assert.strictEqual(await passada(), 3, 'RuleMatrices.active=false deveria calar a detecção na hora');
    // Reativar rende DOIS achados, não um: o evento semeado com a matriz
    // desligada NÃO foi consumido — ficou pendente, porque sem matriz ativa não
    // se classifica (DT-CTX-ATIVACAO-CLASSIFICACAO-01, caminho "b").
    //
    // Consequência semântica, e ela é deliberada: desligar a matriz passou a
    // significar PAUSAR a avaliação, não PULAR os eventos do período. Nada se
    // perde; o volume de notificação continua contido pelo cooldown por
    // (regra, matriz, fonte) — aqui ele é 0 justamente para o caso poder contar.
    //
    // As duas linhas acima seguem valendo: com a matriz desligada, a detecção
    // não acontece NA HORA. É o que `active=false` promete ao cliente.
    await setActive(matrix, true);
    assert.strictEqual(await passada(), 5, 'reativar deveria avaliar o represado E o novo');

    // O ponto do caso: nada disso exigiu publicação nova.
    const row = await db.run(SELECT.one.from(RM).columns('publishedVersion', 'status').where({ ID: matrix }));
    assert.strictEqual(row.publishedVersion, 1, 'liveness não pode ter republicado a matriz');
    assert.strictEqual(row.status, 'published');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M7 — firstMatchWins é POR matriz
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M7: firstMatchWins para no menor sortOrder; a matriz vizinha (false) avalia todas', async () => {
    await clear();
    const src = await seedSource();
    const r1 = await seedRule({ name: 'r1', value: 'user.created', cooldownMinutes: 0 });
    const r2 = await seedRule({ name: 'r2', value: 'user.created', cooldownMinutes: 0 });

    // `sortOrder` invertido em relação à ordem de inserção: quem vence é o MENOR
    // sortOrder, não a primeira linha gravada.
    const primeira = await readyMatrix(
      [{ rule: r1, sortOrder: 10 }, { rule: r2, sortOrder: 1 }],
      { firstMatchWins: true, name: 'para no primeiro' }
    );
    const todas = await readyMatrix(
      [{ rule: r1, sortOrder: 10 }, { rule: r2, sortOrder: 1 }],
      { firstMatchWins: false, name: 'avalia todas' }
    );

    const ev = await seedEvent(src, 'user.created', 1);
    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 3, `esperava 1 achado da matriz FMW + 2 da outra, veio ${f.length}`);
    const daPrimeira = f.filter((x) => x.matrix_ID === primeira);
    assert.strictEqual(daPrimeira.length, 1, 'firstMatchWins deveria ter parado no 1º vínculo que casou');
    assert.strictEqual(daPrimeira[0].rule_ID, r2, 'o vencedor deveria ser a regra de MENOR sortOrder');
    const daOutra = f.filter((x) => x.matrix_ID === todas);
    assert.strictEqual(daOutra.length, 2, 'o flag é POR matriz — a vizinha deveria avaliar as duas regras');
    assert.deepStrictEqual(new Set(daOutra.map((x) => x.rule_ID)), new Set([r1, r2]));

    // 3º ato — REPROCESSO do mesmo evento (o crash entre o INSERT dos achados e
    // o UPDATE de `classifiedAt`, que TC-F5-2b/TC-M9 já simulam): o `break` vale
    // sobre o MATCH, nunca sobre a inserção. Amarrado à inserção, o INSERT
    // duplicado viola a UNIQUE, o laço NÃO para, e a 2ª passada cria um achado
    // que a 1ª nunca criou — alerta duplicado justamente na matriz que existe
    // para parar no primeiro.
    await db.run(UPDATE(E).set({ classifiedAt: null }).where({ ID: ev }));
    await classify(src);
    const depois = await findings();
    const fmwDepois = depois.filter((x) => x.matrix_ID === primeira);
    assert.strictEqual(fmwDepois.length, 1,
      'o reprocesso criou um achado que a 1ª passada não criou (o break saiu do MATCH e foi para a inserção?)');
    assert.strictEqual(fmwDepois[0].rule_ID, r2, 'o reprocesso trocou o vencedor da matriz firstMatchWins');
    assert.strictEqual(depois.length, 3, `o reprocesso duplicou achados: ${depois.length}`);
  });

  await check('TC-M7b: firstMatchWins vem do SNAPSHOT — ligá-lo no rascunho não cala regra nenhuma', async () => {
    await clear();
    const src = await seedSource();
    const r1 = await seedRule({ name: 'r1', value: 'user.created', cooldownMinutes: 0 });
    const r2 = await seedRule({ name: 'r2', value: 'user.created', cooldownMinutes: 0 });
    const matrix = await readyMatrix(
      [{ rule: r1, sortOrder: 0 }, { rule: r2, sortOrder: 1 }],
      { firstMatchWins: false, name: 'fmw pelo snapshot' }
    );

    await seedEvent(src, 'user.created', 1);
    await classify(src);
    assert.strictEqual((await findings()).length, 2, 'linha de base: a v1 (fmw=false) avalia as duas regras');

    // O estado EXATO que o PATCH do cabeçalho produz (service.js): valor vivo
    // trocado, matriz em RASCUNHO, `publishedVersion` intacta. `firstMatchWins`
    // é CONTEÚDO — viaja em `MatrixVersions` e não está na lista de liveness do
    // ADR-0024 §3.1. Lido da linha viva, o rascunho SILENCIA a segunda regra
    // sem publicação nenhuma e sem mudar o hash que a auditoria ancora.
    await db.run(UPDATE(RM).set({ firstMatchWins: true, status: 'draft', draftVersion: 2 }).where({ ID: matrix }));
    await seedEvent(src, 'user.created', 2);
    await classify(src);
    assert.strictEqual((await findings()).length, 4,
      'o rascunho de firstMatchWins vazou para o motor — 1 achado a menos, sem ninguém ter publicado');

    // Publicar é o que leva o flag ao motor — e aí ele vale.
    const { version } = await publish(matrix);
    assert.strictEqual(version, 2, 'a matriz deveria ir para a v2');
    await seedEvent(src, 'user.created', 3);
    await classify(src);
    assert.strictEqual((await findings()).length, 5,
      'publicada, a v2 (fmw=true) deveria parar no vínculo de menor sortOrder');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M24 — a janela de cooldown é POR MATRIZ
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M24: mesma regra em 2 matrizes → dois avisos, cada janela é da sua matriz', async () => {
    await clear();
    const src = await seedSource();
    // Janela LONGA de propósito: com a chave antiga `(rule, source)`, a matriz
    // que classificasse primeiro armaria a janela e o achado da segunda nasceria
    // SUPPRESSED na MESMA passada — o público dela nunca seria avisado de um
    // evento que lhe diz respeito.
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 60 });
    const acessos = await readyMatrix([rule], { name: 'Gestão de acessos' });
    const compras = await readyMatrix([rule], { name: 'Compras' });

    await seedEvent(src, 'user.created', 1);
    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 2, `esperava 1 achado por matriz, veio ${f.length}`);
    for (const m of [acessos, compras]) {
      const achado = f.find((x) => x.matrix_ID === m);
      assert.strictEqual(achado.status, 'NEW',
        'o achado nasceu SUPPRESSED — a janela de uma matriz calou a outra (chave sem a matriz?)');
    }

    // Cada matriz arma a SUA janela.
    const janelas = await db.run(SELECT.from(C).columns('rule_ID', 'source_ID', 'matrix_ID'));
    assert.strictEqual(janelas.length, 2, `esperava uma janela por matriz, veio ${janelas.length}`);
    assert.deepStrictEqual(new Set(janelas.map((j) => j.matrix_ID)), new Set([acessos, compras]),
      'as janelas deveriam ser das duas matrizes');

    // 2º ato — DENTRO da janela, cada matriz suprime a SI MESMA (o cooldown
    // continua existindo; o que mudou foi só o escopo dele).
    await seedEvent(src, 'user.created', 2);
    await classify(src);
    const depois = await findings();
    assert.strictEqual(depois.length, 4, `esperava 2 achados novos, veio ${depois.length - 2}`);
    assert.strictEqual(depois.filter((x) => x.status === 'SUPPRESSED').length, 2,
      'dentro da janela, os dois achados do 2º evento deveriam nascer SUPPRESSED');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M8 — overrides do vínculo
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M8a: criticalityOverride vale no Finding e é POR vínculo', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', criticality: 'HIGH', cooldownMinutes: 0 });
    const comOverride = await readyMatrix([{ rule, criticalityOverride: 'LOW' }], { name: 'com override' });
    const semOverride = await readyMatrix([rule], { name: 'sem override' });

    await seedEvent(src, 'user.created', 1);
    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 2, `esperava 1 achado por matriz, veio ${f.length}`);
    assert.strictEqual(f.find((x) => x.matrix_ID === comOverride).criticality, 'LOW',
      'o override do vínculo deveria vencer a criticidade da regra');
    assert.strictEqual(f.find((x) => x.matrix_ID === semOverride).criticality, 'HIGH',
      'sem override, a criticidade do snapshot da regra deveria valer');
  });

  await check('TC-M8b: cooldownMinutesOverride manda na janela de supressão', async () => {
    await clear();
    const src = await seedSource();
    // Regra SEM cooldown: sozinha, nunca suprimiria. Quem cria a janela é o
    // override do vínculo — se ele for ignorado, o 2º achado sai NEW.
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    await readyMatrix([{ rule, cooldownMinutesOverride: 60 }], { name: 'override de cooldown' });

    await seedEvent(src, 'user.created', 1);
    await classify(src);
    let f = await findings();
    assert.strictEqual(f.length, 1);
    assert.strictEqual(f[0].status, 'NEW', '1º achado deveria ser NEW e armar a janela do override');

    const cd = await db.run(SELECT.from(C).columns('rule_ID', 'source_ID', 'suppressUntil'));
    assert.strictEqual(cd.length, 1, 'a janela deveria ter sido armada');
    assert.ok(new Date(cd[0].suppressUntil).getTime() - Date.now() > 30 * 60_000,
      'a janela armada deveria ser a do override (60 min), não a da regra (0)');

    await seedEvent(src, 'user.created', 2);
    await classify(src);
    f = await findings();
    assert.strictEqual(f.length, 2, 'supressão é visível: o 2º achado precisa existir');
    assert.strictEqual(f.filter((x) => x.status === 'SUPPRESSED').length, 1,
      'o 2º achado deveria estar SUPPRESSED pela janela do override');

    // Contraprova: a MESMA regra, sem override, não suprime nada.
    await clear();
    const src2 = await seedSource();
    const semOverride = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    await readyMatrix([semOverride], { name: 'sem override de cooldown' });
    await seedEvent(src2, 'user.created', 1);
    await classify(src2);
    await seedEvent(src2, 'user.created', 2);
    await classify(src2);
    assert.strictEqual((await findings()).filter((x) => x.status === 'NEW').length, 2,
      'sem override, cooldown 0 não pode suprimir');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M9 — dedup É por matriz (mutação M-M5)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M9: a mesma regra em 2 matrizes ativas gera 2 achados do mesmo evento', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    const mA = await readyMatrix([rule], { name: 'matriz A' });
    const mB = await readyMatrix([rule], { name: 'matriz B' });

    const ev = await seedEvent(src, 'user.created', 1);
    await classify(src);

    const f = await findings();
    assert.strictEqual(f.length, 2, `esperava 2 achados (1 por matriz), veio ${f.length}`);
    assert.ok(f.every((x) => x.event_ID === ev && x.rule_ID === rule), 'os 2 achados são do mesmo evento e regra');
    assert.deepStrictEqual(new Set(f.map((x) => x.matrix_ID)), new Set([mA, mB]),
      'cada achado deveria carregar a SUA matriz (Finding sem matrix? — mutação M-M5)');

    // Reprocesso: a UNIQUE (event, rule, matrix) segura o dedup — sem a matriz
    // na chave, esta segunda passada duplicaria (ou colidiria) em vez de casar.
    await db.run(UPDATE(E).set({ classifiedAt: null }).where({ ID: ev }));
    await classify(src);
    assert.strictEqual((await findings()).length, 2, 'reprocessar duplicou achados — dedup fora da chave por matriz');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-M10 — escopo por fonte é da MATRIZ (herda o antigo TC-F5-1b)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-M10: sem MatrixSources vale para todas as fontes', async () => {
    await clear();
    const srcA = await seedSource();
    const srcB = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    await readyMatrix([rule], { name: 'sem escopo' });

    await seedEvent(srcA, 'user.created', 1);
    await seedEvent(srcB, 'user.created', 2);
    await classify(srcA);
    assert.strictEqual((await findings()).length, 1, 'a matriz sem escopo deveria avaliar a fonte A');
    await classify(srcB);
    assert.strictEqual((await findings()).length, 2, 'a matriz sem escopo deveria avaliar TAMBÉM a fonte B');
  });

  await check('TC-M10b: com vínculo, só a fonte vinculada e ativa é avaliada', async () => {
    await clear();
    const srcA = await seedSource();
    const srcB = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 0 });
    const matrix = await seedMatrix({ name: 'escopada na fonte B' });
    await bind(matrix, rule);
    await scope(matrix, srcB);
    await publish(matrix);
    await setActive(matrix, true);

    await seedEvent(srcA, 'user.created', 1);
    const rA = await classify(srcA);
    assert.strictEqual(rA.matrices, 0, 'matriz escopada em OUTRA fonte não pode ser elegível aqui');
    assert.strictEqual((await findings()).length, 0, 'a fonte A não está no escopo da matriz');
    assert.strictEqual(await pending(), 0, 'evento fora do escopo ainda assim precisa ser marcado');

    await seedEvent(srcB, 'user.created', 2);
    await classify(srcB);
    assert.strictEqual((await findings()).length, 1, 'a fonte vinculada deveria ser avaliada');

    // Vínculo desligado é liveness: vale já, sem republicar.
    await db.run(UPDATE(MS).set({ active: false }).where({ matrix_ID: matrix, source_ID: srcB }));
    await seedEvent(srcB, 'user.created', 3);
    await classify(srcB);
    assert.strictEqual((await findings()).length, 1, 'vínculo de fonte inativo deveria calar a matriz nessa fonte');
  });

  // ══════════════════════════════════════════════════════════════════════
  // TC-CTX-6 — cooldown na origem (mutação M1)
  // ══════════════════════════════════════════════════════════════════════

  await check('TC-CTX-6: 2º match dentro do cooldown vira SUPPRESSED (e não notifica)', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 60 });
    await readyMatrix([rule]);

    await seedEvent(src, 'user.created', 1);
    await classify(src);
    let f = await findings();
    assert.strictEqual(f.length, 1);
    assert.strictEqual(f[0].status, 'NEW', '1º match deveria ser NEW e armar o cooldown');

    const cd = await db.run(SELECT.from(C));
    assert.strictEqual(cd.length, 1, 'cooldown não foi armado');

    // 2º evento, mesma regra/fonte, DENTRO da janela.
    await seedEvent(src, 'user.created', 2);
    await classify(src);
    f = await findings();
    assert.strictEqual(f.length, 2, 'o 2º match precisa existir como achado (supressão é visível)');
    const suprimidos = f.filter((x) => x.status === 'SUPPRESSED');
    assert.strictEqual(suprimidos.length, 1,
      `esperava 1 SUPPRESSED, veio ${suprimidos.length} (guard de cooldown ausente? — mutação M1)`);
  });

  await check('TC-CTX-6b: cooldown VENCIDO volta a notificar', async () => {
    await clear();
    const src = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 60 });
    await readyMatrix([rule]);
    await seedEvent(src, 'user.created', 1);
    await classify(src);

    // Empurra a janela para o passado.
    await db.run(UPDATE(C).set({ suppressUntil: new Date(Date.now() - 60_000).toISOString() })
      .where({ rule_ID: rule, source_ID: src }));

    await seedEvent(src, 'user.created', 2);
    await classify(src);
    const novos = (await findings()).filter((f) => f.status === 'NEW');
    assert.strictEqual(novos.length, 2, 'cooldown vencido deveria permitir novo NEW');
  });

  await check('TC-CTX-6c: cooldown é por (regra, fonte) — outra fonte não é suprimida', async () => {
    await clear();
    const srcA = await seedSource();
    const srcB = await seedSource();
    const rule = await seedRule({ value: 'user.created', cooldownMinutes: 60 });
    await readyMatrix([rule]);

    await seedEvent(srcA, 'user.created', 1);
    await classify(srcA);
    await seedEvent(srcB, 'user.created', 2);
    await classify(srcB);

    const novos = (await findings()).filter((f) => f.status === 'NEW');
    assert.strictEqual(novos.length, 2, 'o cooldown de uma fonte suprimiu a outra');
  });

  await clear();
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
