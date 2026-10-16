#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-RET-3..10/12/13 — comportamento do expurgo contra o MODELO REAL
// (cds.test, sqlite em memória; contrato 0/42/FAIL).
//
// O que cada bloco protege:
//   TC-RET-3       o caminho feliz: vencido sai, dentro da janela fica.
//   TC-RET-4       as GUARDAS (proibitivo): QUEUED/NEW/PENDING/classifiedAt
//                  NULL/evento com Finding sobrevivente NUNCA são apagados —
//                  é o caso que separa "housekeeping" de "perda de dado".
//   TC-RET-5       o gate F6b: Events nasce desligado (0) e só varre quando
//                  ligado explicitamente.
//   TC-RET-6       lotes e cursor: exaustão em múltiplas rodadas e avanço
//                  mesmo quando o lote inteiro é retido pelo anti-join.
//   TC-RET-7       resolveWindows: clamp, defaults por tier, tier desconhecido
//                  e o invariante Wn >= Wf.
//   TC-RET-8       idempotência da política (nunca 2 sweeps vivos).
//   TC-RET-10      ordem canônica: quando a notification vencida é apagada, o
//                  deep-delete da Composition já encontra vazio.
//   TC-RET-12      o campo novo `createdAt` prova seu valor: FAILED sem sentAt.
//   TC-RET-13      counters: cutoff lexicográfico e período corrente intocável.
//   TC-RET-14      bifurcação: expurgar a origem ANULA `branchOf` da bifurcada
//                  (aresta do mapa de integridade) e a deixa viva com o texto.
//   TC-POL-15/16   supressão por atributos (master E2): o vencido sai e o
//                  vigente fica, e a corrida contra o rearme do classificador
//                  termina igual nas DUAS ordens — porque o predicado viaja
//                  dentro do único DELETE (`bulk`), nunca num "seleciona depois
//                  apaga" que perderia a linha rearmada no meio.
//
// Discriminadores das mutações (cada um derruba UM caso):
//   M-POL-6 (spec de SuppressionStates sem `bulk`)          → TC-POL-16
//   M-POL-7 (corte `expiry` em agora − 30 dias)             → TC-POL-15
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

const DIA = 86_400_000;

(async () => {
  const cds = require('@sap/cds');
  const retention = require(path.join(ROOT, 'srv/lib/retention.js'));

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
  const uuid = () => cds.utils.uuid();
  const iso = (ms) => new Date(ms).toISOString();
  const now = Date.now();
  const logger = { info: () => {}, warn: () => {} };

  const E = {
    events: 'mav.context.Events',
    findings: 'mav.context.Findings',
    notifications: 'mav.context.Notifications',
    jobs: 'mav.context.Jobs',
    counters: 'mav.context.ConsumptionCounters',
  };

  const count = async (entity, where) =>
    Number((await db.run(SELECT.one.from(entity).columns('count(*) as c').where(where)))?.c ?? 0);

  /** Janelas padrão de FREE, com Events LIGADO onde o caso precisar. */
  const janelas = (over = {}) => ({
    RETENTION_JOBS_DAYS: 30,
    RETENTION_FINDINGS_DAYS: 180,
    RETENTION_NOTIFICATIONS_DAYS: 180,
    RETENTION_EVENTS_DAYS: 0,
    ...over,
  });

  const rodar = (windows, extraCtx = {}) =>
    retention.executor(
      { ID: uuid(), payload: JSON.stringify(windows) },
      { db, logger, tenant: 't-test', plan: 'FREE', now, ...extraCtx }
    );

  // Fonte compartilhada (Events.source é not null).
  const srcId = uuid();
  await db.run(INSERT.into('mav.context.Sources').entries({ ID: srcId, destinationName: 'ret-test' }));

  await check('TC-AJ-RET-TERMINAL: expurgo lê estados novos da sede da fila (A140)', async () => {
    const queue = require('../../srv/lib/job-queue.js');
    const estado = 'SONDA_TERMINAL';
    const id = uuid();
    const velho = iso(now - 60 * DIA);
    await db.run(INSERT.into(E.jobs).entries({ ID: id, kind: 'RETENTION', status: estado,
      createdAt: velho, modifiedAt: velho, scheduledAt: velho }));
    queue.TERMINAL.push(estado);
    try {
      await rodar(janelas());
      assert.strictEqual(await count(E.jobs, { ID: id }), 0,
        'estado acrescentado na sede não chegou à varredura de retenção');
    } finally { queue.TERMINAL.splice(queue.TERMINAL.indexOf(estado), 1); }
  });

  say('\n── ONDA 3.1: trace órfão e leitor de env ──');

  await check('TC-AJ-RET-1: trace de IA NÃO sobrevive ao achado que ele explica (A63)', async () => {
    // As duas entradas usam o mesmo knob com chaves temporais diferentes
    // (`createdAt` no trace, `detectedAt` no achado), e o próprio comentário do
    // mapa admite que o trace é mais novo. Sem anti-join, o achado sai e o
    // trace fica apontando para um id que não existe mais.
    const velho = iso(now - 200 * DIA);
    const recente = iso(now - 1 * DIA);
    const evId = uuid();
    await db.run(INSERT.into(E.events).entries({
      ID: evId, source_ID: srcId, nativeEventId: 'ret-a63', payloadHash: 'h-a63',
      occurredAt: velho, classifiedAt: velho, normalized: '{}',
    }));
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ret-a63', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    const fId = uuid();
    await db.run(INSERT.into(E.findings).entries({
      ID: fId, event_ID: evId, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NOTIFIED', detectedAt: velho,
    }));
    // O trace explica o achado vencido, mas nasceu DENTRO da janela.
    const tId = uuid();
    await db.run(INSERT.into('mav.context.AiTraces').entries({
      ID: tId, finding_ID: fId, createdAt: recente,
      operation: 'finding.explain', promptId: 'explain-finding', promptVersion: 'v1',
      model: 'm-test', contextHash: 'c'.repeat(64), maskingProfile: 'catalog-v1',
      locale: 'en', outcome: 'OK', createdBy: 'ret-a63@test',
    }));

    await rodar(janelas());

    assert.strictEqual(await count(E.findings, { ID: fId }), 0, 'fixture: o achado vencido deveria ter saído');
    assert.strictEqual(await count('mav.context.AiTraces', { ID: tId }), 0,
      'o trace sobreviveu ao achado que ele explica — trilha apontando para achado inexistente');
  });

  await check('TC-AJ-RET-2: leitor de env recusa notação que não é inteiro (A116)', async () => {
    // `RETENTION_BATCH_SIZE` chega a `.limit(batch)`: aceitar '12e5' pede
    // 1.200.000 linhas num lote, e '1.5' entrega fração ao driver. O leitor
    // vive numa sede só porque hoje ele é DUAS cópias idênticas (aqui e em
    // `srv/worker/index.js`), que é como uma delas endurece e a outra não.
    let inteiroPositivo = null;
    try { ({ inteiroPositivo } = require(path.join(ROOT, 'srv/lib/env-num.js'))); } catch { /* nasce na correção */ }
    assert.strictEqual(typeof inteiroPositivo, 'function',
      'srv/lib/env-num.js não existe — o leitor de env segue duplicado e permissivo (A116)');

    for (const [valor, rotulo] of [['12e5', 'notação exponencial'], ['1.5', 'fração'], ['0x10', 'hexadecimal'], ['', 'vazio'], ['-3', 'negativo']]) {
      assert.strictEqual(inteiroPositivo(valor, 500), 500,
        `${rotulo} ('${valor}') não caiu no default declarado`);
    }
    assert.strictEqual(inteiroPositivo('750', 500), 750, 'inteiro legítimo foi recusado');
    assert.strictEqual(inteiroPositivo(undefined, 500), 500, 'ausente não caiu no default');
  });

  say('\n── TC-RET-3/4: caminho feliz e as guardas ──');

  await check('TC-RET-3: vencidos saem; dentro da janela ficam; contagens conferem', async () => {
    const velho = iso(now - 200 * DIA);
    const novo = iso(now - 1 * DIA);
    const jobVelho = uuid(); const jobNovo = uuid();
    await db.run(INSERT.into(E.jobs).entries([
      { ID: jobVelho, kind: 'SCAN', status: 'COMPLETED', scheduledAt: velho, modifiedAt: velho, attempts: 1, maxAttempts: 2 },
      { ID: jobNovo, kind: 'SCAN', status: 'COMPLETED', scheduledAt: novo, modifiedAt: novo, attempts: 1, maxAttempts: 2 },
    ]));
    const evId = uuid();
    await db.run(INSERT.into(E.events).entries({
      ID: evId, source_ID: srcId, nativeEventId: 'ret-3', payloadHash: 'h3',
      occurredAt: velho, classifiedAt: velho, normalized: '{}',
    }));
    const fVelho = uuid(); const fNovo = uuid();
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ret-3', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    await db.run(INSERT.into(E.findings).entries([
      { ID: fVelho, event_ID: evId, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NOTIFIED', detectedAt: velho },
      { ID: fNovo, event_ID: evId, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NOTIFIED', detectedAt: novo },
    ]));
    const nVelha = uuid();
    await db.run(INSERT.into(E.notifications).entries({
      ID: nVelha, status: 'SENT', recipients: 'a@b.c', findingCount: 0, sentAt: velho, createdAt: velho,
    }));

    const { removed } = await rodar(janelas());

    assert.strictEqual(await count(E.jobs, { ID: jobVelho }), 0, 'job vencido não saiu');
    assert.strictEqual(await count(E.jobs, { ID: jobNovo }), 1, 'job DENTRO da janela foi apagado');
    assert.strictEqual(await count(E.findings, { ID: fVelho }), 0, 'finding vencido não saiu');
    assert.strictEqual(await count(E.findings, { ID: fNovo }), 1, 'finding DENTRO da janela foi apagado');
    assert.strictEqual(await count(E.notifications, { ID: nVelha }), 0, 'notification vencida não saiu');
    assert.ok(removed[E.jobs] >= 1 && removed[E.findings] >= 1, `contagens do retorno não batem: ${JSON.stringify(removed)}`);
  });

  await check('TC-RET-4 (PROIBITIVO): não-terminais e referenciados NUNCA são expurgados', async () => {
    const velho = iso(now - 500 * DIA);
    const jobQueued = uuid(); const jobRunning = uuid();
    await db.run(INSERT.into(E.jobs).entries([
      { ID: jobQueued, kind: 'SCAN', status: 'QUEUED', scheduledAt: velho, modifiedAt: velho, attempts: 0, maxAttempts: 2 },
      { ID: jobRunning, kind: 'SCAN', status: 'RUNNING', scheduledAt: velho, modifiedAt: velho, attempts: 1, maxAttempts: 2 },
    ]));
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ret-4', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    const evClassificado = uuid(); const evNaoClassificado = uuid();
    await db.run(INSERT.into(E.events).entries([
      { ID: evClassificado, source_ID: srcId, nativeEventId: 'ret-4a', payloadHash: 'h4a', occurredAt: velho, classifiedAt: velho, normalized: '{}' },
      { ID: evNaoClassificado, source_ID: srcId, nativeEventId: 'ret-4b', payloadHash: 'h4b', occurredAt: velho, normalized: '{}' },
    ]));
    const fNew = uuid(); const fSobrevivente = uuid();
    await db.run(INSERT.into(E.findings).entries([
      { ID: fNew, event_ID: evClassificado, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NEW', detectedAt: velho },
      // Este é NOTIFIED e VENCIDO: seria expurgado — mas o caso injeta um
      // segundo finding NEW no MESMO evento para reter o evento no anti-join.
      { ID: fSobrevivente, event_ID: evClassificado, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NEW', detectedAt: velho },
    ]));
    const nPending = uuid();
    await db.run(INSERT.into(E.notifications).entries({
      ID: nPending, status: 'PENDING', recipients: 'a@b.c', findingCount: 0, createdAt: velho,
    }));

    // Events LIGADO — é o cenário mais agressivo possível.
    await rodar(janelas({ RETENTION_EVENTS_DAYS: 30 }));

    assert.strictEqual(await count(E.jobs, { ID: jobQueued }), 1, 'job QUEUED foi apagado');
    assert.strictEqual(await count(E.jobs, { ID: jobRunning }), 1, 'job RUNNING foi apagado');
    assert.strictEqual(await count(E.findings, { ID: fNew }), 1, 'finding NEW foi apagado');
    assert.strictEqual(await count(E.notifications, { ID: nPending }), 1, 'notification PENDING foi apagada');
    assert.strictEqual(await count(E.events, { ID: evNaoClassificado }), 1, 'evento não classificado foi apagado');
    assert.strictEqual(await count(E.events, { ID: evClassificado }), 1, 'evento com Finding sobrevivente foi apagado');
  });

  say('\n── TC-RET-5/6: gate do F6b, lotes e cursor ──');

  await check('TC-RET-5: Events só é varrido quando o knob está LIGADO', async () => {
    const velho = iso(now - 400 * DIA);
    const evId = uuid();
    await db.run(INSERT.into(E.events).entries({
      ID: evId, source_ID: srcId, nativeEventId: 'ret-5', payloadHash: 'h5',
      occurredAt: velho, classifiedAt: velho, normalized: '{}',
    }));

    await rodar(janelas());                       // EVENTS_DAYS = 0 (default)
    assert.strictEqual(await count(E.events, { ID: evId }), 1, 'expurgou Events com o gate DESLIGADO');

    // DOIS gates desde a F6b: o knob LIGADO ainda não basta — sem watermark de
    // arquivo a fonte não perde linha (archive-before-purge fail-closed).
    await rodar(janelas({ RETENTION_EVENTS_DAYS: 30 }));
    assert.strictEqual(await count(E.events, { ID: evId }), 1,
      'expurgou Events SEM arquivo confirmado — o archive-before-purge caiu');

    await db.run(UPDATE('mav.context.Sources').set({ archiveWatermarkTo: iso(now) }).where({ ID: srcId }));
    await rodar(janelas({ RETENTION_EVENTS_DAYS: 30 }));
    assert.strictEqual(await count(E.events, { ID: evId }), 0, 'não expurgou Events com knob ligado E janela coberta');
    await db.run(UPDATE('mav.context.Sources').set({ archiveWatermarkTo: null }).where({ ID: srcId }));
  });

  await check('TC-RET-6: lote 100% retido pelo anti-join avança (sem loop infinito)', async () => {
    const velho = now - 400 * DIA;
    const ruleId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ret-6', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    // 5 eventos vencidos, TODOS com finding NEW (retidos) + 1 sem finding.
    const retidos = [];
    for (let i = 0; i < 5; i++) {
      const ev = uuid();
      retidos.push(ev);
      await db.run(INSERT.into(E.events).entries({
        ID: ev, source_ID: srcId, nativeEventId: `ret-6-${i}`, payloadHash: `h6${i}`,
        occurredAt: iso(velho + i * 1000), classifiedAt: iso(velho), normalized: '{}',
      }));
      await db.run(INSERT.into(E.findings).entries({
        ID: uuid(), event_ID: ev, rule_ID: ruleId, versionNo: 1, criticality: 'LOW', status: 'NEW', detectedAt: iso(velho),
      }));
    }
    const livre = uuid();
    await db.run(INSERT.into(E.events).entries({
      ID: livre, source_ID: srcId, nativeEventId: 'ret-6-livre', payloadHash: 'h6l',
      occurredAt: iso(velho + 9000), classifiedAt: iso(velho), normalized: '{}',
    }));

    // Cobertura de arquivo (F6b): o caso é sobre CURSOR, não sobre o guard —
    // o watermark libera o corte para o anti-join ser o único retentor.
    await db.run(UPDATE('mav.context.Sources').set({ archiveWatermarkTo: iso(now) }).where({ ID: srcId }));
    // BATCH=2 força várias rodadas com lotes inteiramente retidos.
    process.env.RETENTION_BATCH_SIZE = '2';
    const antes = Date.now();
    await rodar(janelas({ RETENTION_EVENTS_DAYS: 30 }));
    const durou = Date.now() - antes;
    delete process.env.RETENTION_BATCH_SIZE;
    await db.run(UPDATE('mav.context.Sources').set({ archiveWatermarkTo: null }).where({ ID: srcId }));

    for (const ev of retidos) {
      assert.strictEqual(await count(E.events, { ID: ev }), 1, 'evento retido pelo anti-join foi apagado');
    }
    assert.strictEqual(await count(E.events, { ID: livre }), 0, 'evento livre não foi expurgado — o cursor não alcançou o fim');
    assert.ok(durou < 20000, `o laço demorou ${durou}ms — suspeita de giro em vazio`);
  });

  await check('TC-RET-14: expurgar a ORIGEM de uma bifurcação anula o ponteiro da bifurcada e a deixa viva', async () => {
    const CONV = 'mav.context.AiConversations';
    const origem = uuid();
    const bifurcada = uuid();
    const velho = iso(now - 400 * DIA);
    await db.run(INSERT.into(CONV).entries([
      { ID: origem, title: 'origem vencida', turns: 0, lastAt: velho, createdBy: 'ana@mav.com.br', createdAt: velho },
      // A bifurcada é mais nova por construção — e é ela que ficaria com o
      // ponteiro pendurado se o expurgo apagasse a origem sem anular.
      { ID: bifurcada, title: 'bifurcada viva', turns: 0, lastAt: iso(now), createdBy: 'ana@mav.com.br', createdAt: iso(now),
        branchOf_ID: origem, branchContext: 'Resumo herdado da origem.' },
    ]));

    await rodar(janelas());

    assert.strictEqual(await count(CONV, { ID: origem }), 0, 'anti-vacuidade: a origem vencida tinha de ser expurgada');
    const viva = await db.run(SELECT.one.from(CONV).columns('ID', 'branchOf_ID', 'branchContext').where({ ID: bifurcada }));
    assert.ok(viva, 'a bifurcada foi expurgada junto com a origem — LIMPA onde o mapa diz ANULA');
    assert.strictEqual(viva.branchOf_ID ?? null, null, 'o ponteiro para a origem expurgada ficou pendurado');
    assert.strictEqual(viva.branchContext, 'Resumo herdado da origem.', 'o texto herdado é coluna da bifurcada e tem de ficar');
    await db.run(DELETE.from(CONV).where({ ID: bifurcada }));
  });

  await check('TC-RET-15: a conversa vencida leva junto as linhas de falha e de bifurcação que a citam, mesmo mais novas', async () => {
    // A linha `FAILED` de uma continuação e a do preparo de bifurcação levam a
    // conversa e nenhuma mensagem, e não tocam `lastAt`: nascem depois do último
    // turno e vencem depois da conversa. Sem levá-las junto, ficavam apontando
    // para uma conversa expurgada até a própria janela.
    const CONV = 'mav.context.AiConversations';
    const TRACES = 'mav.context.AiTraces';
    const vencida = uuid();
    const viva = uuid();
    const velho = iso(now - 200 * DIA);
    const recente = iso(now - 1 * DIA);
    await db.run(INSERT.into(CONV).entries([
      { ID: vencida, title: 'conversa vencida', turns: 1, lastAt: velho, createdBy: 'ana@mav.com.br', createdAt: velho },
      { ID: viva, title: 'conversa viva', turns: 1, lastAt: recente, createdBy: 'ana@mav.com.br', createdAt: recente },
    ]));
    const linha = (conversa, operation, outcome) => {
      const ID = uuid();
      return {
        ID, conversation_ID: conversa, operation, promptId: 'p-ret', promptVersion: 'v1', model: 'm-test@v',
        contextHash: 'd'.repeat(64), cacheKey: ID, maskingProfile: 'catalog-v1', locale: 'en', outcome,
        createdBy: 'ana@mav.com.br', createdAt: recente,
      };
    };
    const falha = linha(vencida, 'copilot.chat', 'FAILED');
    const ramo = linha(vencida, 'copilot.branch', 'OK');
    const daViva = linha(viva, 'copilot.branch', 'OK');
    await db.run(INSERT.into(TRACES).entries([falha, ramo, daViva]));

    await rodar(janelas());

    assert.strictEqual(await count(CONV, { ID: vencida }), 0, 'anti-vacuidade: a conversa vencida tinha de ser expurgada');
    assert.strictEqual(await count(TRACES, { conversation_ID: vencida }), 0,
      'linhas de falha e de bifurcação sobreviveram à conversa que citam — trace apontando para conversa inexistente');
    assert.strictEqual(await count(TRACES, { ID: daViva.ID }), 1, 'a cascata alcançou a linha de uma conversa viva');
    await db.run(DELETE.from(TRACES).where({ ID: daViva.ID }));
    await db.run(DELETE.from(CONV).where({ ID: viva }));
  });

  say('\n── TC-RET-7/8: janelas e política ──');

  await check('TC-RET-7: resolveWindows aplica clamp, defaults do tier e Wn >= Wf', async () => {
    const warns = [];
    const lg = { warn: (m) => warns.push(String(m)) };

    const w1 = retention.resolveWindows('FREE', [{ paramName: 'RETENTION_JOBS_DAYS', paramValue: '999999' }], lg);
    assert.strictEqual(w1.RETENTION_JOBS_DAYS, 365, 'override absurdo não foi clampado');

    const w2 = retention.resolveWindows('FREE', [{ paramName: 'RETENTION_JOBS_DAYS', paramValue: 'abc' }], lg);
    assert.strictEqual(w2.RETENTION_JOBS_DAYS, 30, 'valor não-numérico não caiu no default');

    const w3 = retention.resolveWindows('TRIAL', [], lg);   // tier desconhecido
    assert.strictEqual(w3.RETENTION_JOBS_DAYS, 30, 'tier desconhecido não caiu em FREE');
    assert.ok(warns.some((w) => /tier desconhecido/.test(w)), 'faltou WARN de tier desconhecido');

    const w4 = retention.resolveWindows('FREE', [{ paramName: 'RETENTION_NOTIFICATIONS_DAYS', paramValue: '30' }], lg);
    assert.strictEqual(w4.RETENTION_NOTIFICATIONS_DAYS, w4.RETENTION_FINDINGS_DAYS,
      'Wn < Wf não foi corrigido — o deep-delete alcançaria findings vivos');
    assert.ok(warns.some((w) => /ajustado para/.test(w)), 'faltou WARN do ajuste Wn>=Wf');

    const w5 = retention.resolveWindows('STANDARD', [], lg);
    assert.strictEqual(w5.RETENTION_FINDINGS_DAYS, 365, 'tier STANDARD não aplicou seu default');
  });

  await check('TC-RET-8: a política não enfileira 2º sweep com um já vivo', async () => {
    // Reader stub: sem plataforma no teste.
    retention._setPlatformReader({ listTenantSettings: async () => [] });
    const antes = await count(E.jobs, { kind: 'RETENTION' });

    const r1 = await retention.schedule(db, { tenant: 't-test', plan: 'FREE', logger, now });
    assert.ok(r1.enqueued, `1º sweep deveria enfileirar: ${JSON.stringify(r1)}`);
    const depois1 = await count(E.jobs, { kind: 'RETENTION' });
    assert.strictEqual(depois1, antes + 1, 'não enfileirou o 1º');

    const r2 = await retention.schedule(db, { tenant: 't-test', plan: 'FREE', logger, now });
    assert.ok(r2.skipped, `2º sweep deveria ter sido pulado: ${JSON.stringify(r2)}`);
    assert.strictEqual(await count(E.jobs, { kind: 'RETENTION' }), depois1, 'enfileirou um 2º sweep com um já vivo');
  });

  say('\n── TC-RET-10/12/13: ordem, campo novo e counters ──');

  await check('TC-RET-10: ordem canônica faz o deep-delete da Composition achar vazio', async () => {
    const velho = iso(now - 400 * DIA);
    const ruleId = uuid(); const evId = uuid(); const nId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ret-10', eventType: 'x', field: 'f', operator: 'EQUALS', value: 'v', criticality: 'LOW',
    }));
    await db.run(INSERT.into(E.events).entries({
      ID: evId, source_ID: srcId, nativeEventId: 'ret-10', payloadHash: 'h10', occurredAt: velho, classifiedAt: velho, normalized: '{}',
    }));
    await db.run(INSERT.into(E.notifications).entries({
      ID: nId, status: 'SENT', recipients: 'a@b.c', findingCount: 1, sentAt: velho, createdAt: velho,
    }));
    const fId = uuid();
    await db.run(INSERT.into(E.findings).entries({
      ID: fId, event_ID: evId, rule_ID: ruleId, versionNo: 1, criticality: 'LOW',
      status: 'NOTIFIED', detectedAt: velho, notification_ID: nId,
    }));

    const { removed } = await rodar(janelas());

    assert.strictEqual(await count(E.findings, { ID: fId }), 0, 'finding vencido ficou');
    assert.strictEqual(await count(E.notifications, { ID: nId }), 0, 'notification vencida ficou');
    // O finding saiu pela REGRA de Findings (que roda primeiro), não pelo
    // deep-delete — é isso que a ordem canônica garante.
    assert.ok(removed[E.findings] >= 1, 'o finding não foi contado pela regra de Findings');
  });

  await check('TC-RET-12: FAILED sem sentAt é expurgado pelo fallback createdAt (prova o campo novo)', async () => {
    const velho = iso(now - 400 * DIA);
    const novo = iso(now - 1 * DIA);
    const fora = uuid(); const dentro = uuid();
    // Cenário REAL: digest.js grava FAILED de falha de canal SEM sentAt.
    await db.run(INSERT.into(E.notifications).entries([
      { ID: fora, status: 'FAILED', recipients: 'a@b.c', findingCount: 0, reason: 'canal caiu', createdAt: velho },
      { ID: dentro, status: 'FAILED', recipients: 'a@b.c', findingCount: 0, reason: 'canal caiu', createdAt: novo },
    ]));

    await rodar(janelas());

    assert.strictEqual(await count(E.notifications, { ID: fora }), 0,
      'FAILED sem sentAt e fora da janela NÃO foi expurgado — o fallback createdAt não funcionou');
    assert.strictEqual(await count(E.notifications, { ID: dentro }), 1,
      'FAILED sem sentAt mas DENTRO da janela foi expurgado');
  });

  await check('TC-RET-9: linha pré-mudança (sem sentAt E sem createdAt) fica, sem crash', async () => {
    const antiga = uuid();
    await db.run(INSERT.into(E.notifications).entries({
      ID: antiga, status: 'FAILED', recipients: 'a@b.c', findingCount: 0,
    }));
    await db.run(UPDATE(E.notifications).set({ createdAt: null }).where({ ID: antiga }));

    await rodar(janelas());
    assert.strictEqual(await count(E.notifications, { ID: antiga }), 1,
      'linha sem âncora temporal foi expurgada — resíduo declarado, mas nunca por acidente');
  });

  await check('TC-RET-13: counters com cutoff lexicográfico; período CORRENTE intocável', async () => {
    const corrente = retention.periodOf(now);
    const antigo = '2023-01';
    const dentro = retention.periodOf(now, -3);
    await db.run(INSERT.into(E.counters).entries([
      { period: antigo, metric: 'exportRuns', value: 1 },
      { period: dentro, metric: 'exportRuns', value: 2 },
      { period: corrente, metric: 'exportRuns', value: 3 },
    ]));

    await rodar(janelas());

    assert.strictEqual(await count(E.counters, { period: antigo }), 0, 'período antigo não foi expurgado');
    assert.strictEqual(await count(E.counters, { period: dentro }), 1, 'período dentro da janela foi expurgado');
    assert.strictEqual(await count(E.counters, { period: corrente }), 1, 'período CORRENTE foi expurgado (insumo de billing)');

    // Guarda absoluta do período corrente. O valor adulterado tem de produzir
    // um corte NO FUTURO para a guarda ter o que impedir: com `-3`, o cutoff
    // vira 3 meses à frente e, sem a guarda, o mês em curso entraria no lote.
    // (Com `0` o cutoff é o próprio mês corrente, que o `<` estrito já exclui —
    // por isso este caso usa negativo: é o único que discrimina.)
    process.env.RETENTION_COUNTERS_MONTHS = '-3';
    await rodar(janelas());
    delete process.env.RETENTION_COUNTERS_MONTHS;
    assert.strictEqual(await count(E.counters, { period: corrente }), 1,
      'com cutoff no FUTURO o período corrente sumiu — a guarda absoluta não existe');
  });

  // ══════════════════════════════════════════════════════════════════════
  // Supressão por atributos (master E2)
  // ══════════════════════════════════════════════════════════════════════

  const E_SUP = 'mav.context.SuppressionStates';

  /** Escopo mínimo que as três associações da PK exigem. */
  async function escopoDeSupressao() {
    const ruleId = uuid();
    const matrixId = uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: `regra-sup-${ruleId.slice(0, 6)}`, field: 'eventType', operator: 'EQ', value: 'x',
    }));
    await db.run(INSERT.into('mav.context.RuleMatrices').entries({
      ID: matrixId, name: `matriz-sup-${matrixId.slice(0, 6)}`,
    }));
    return { ruleId, matrixId };
  }

  const semearSupressao = (escopo, quantas, untilMs) => db.run(INSERT.into(E_SUP).entries(
    Array.from({ length: quantas }, (_, i) => ({
      rule_ID: escopo.ruleId, source_ID: srcId, matrix_ID: escopo.matrixId,
      attributeHash: `${untilMs}-${i}`.padEnd(64, '0'),
      suppressUntil: iso(untilMs),
    })),
  ));

  await check('TC-POL-15 (TC-MRA-17): o vencido sai, o vigente fica, e a segunda passada não remove nada', async () => {
    const escopo = await escopoDeSupressao();
    await semearSupressao(escopo, 5, now - 60_000);          // vencidas há 1 min
    await semearSupressao(escopo, 3, now + 3_600_000);       // vigentes por 1 h
    assert.strictEqual(await count(E_SUP, { rule_ID: escopo.ruleId }), 8, 'pré-condição: 8 linhas semeadas');

    const r1 = await rodar(janelas());
    assert.strictEqual(await count(E_SUP, { rule_ID: escopo.ruleId }), 3,
      'a passada não removeu exatamente as 5 vencidas — corte errado apaga janela viva ou deixa resíduo');
    assert.strictEqual(r1.removed?.[E_SUP], 5,
      `o executor reportou ${r1.removed?.[E_SUP]} remoção(ões) para ${E_SUP}, esperava 5`);

    // Repetir sem eventos novos NÃO pode aumentar nem diminuir o estado: é a
    // propriedade que separa "varredura" de "TTL cego" (master TC-MRA-17).
    const r2 = await rodar(janelas());
    assert.strictEqual(await count(E_SUP, { rule_ID: escopo.ruleId }), 3, 'a segunda passada mexeu nas linhas vigentes');
    assert.ok(!r2.removed?.[E_SUP], `a segunda passada removeu ${r2.removed?.[E_SUP]} linha(s) — deveria ser zero`);

    // E a tabela legada continua fora da varredura.
    assert.ok(!r1.removed?.['mav.context.CooldownStates'],
      'a varredura alcançou CooldownStates — a isenção da chave legada foi perdida');
  });

  await check('TC-POL-16 (TC-MRA-18): rearme × varredura termina igual nas duas ordens, com UM delete predicado', async () => {
    const { UPSERT } = cds.ql;
    const escopo = await escopoDeSupressao();
    const hash = 'rearme'.padEnd(64, '0');
    const chave = { rule_ID: escopo.ruleId, source_ID: srcId, matrix_ID: escopo.matrixId, attributeHash: hash };
    const futuro = iso(now + 3_600_000);

    // Espia os DELETEs sobre a entidade: é a prova de que o predicado viaja no
    // statement, e não num "seleciona IDs depois apaga" — que perderia a linha
    // rearmada entre as duas idas ao banco.
    // O `from` do CQN varia de shape (string, `{ref:['x']}`, `{ref:[{id:'x'}]}`)
    // conforme quem montou a query; serializar e procurar o nome é o que
    // sobrevive às três formas — o que importa aqui é QUANTOS deletes atingem a
    // entidade e o que eles levam no `where`, não a gramática do builder.
    const deletes = [];
    const original = db.run.bind(db);
    db.run = (q, ...rest) => {
      if (q?.DELETE && JSON.stringify(q.DELETE.from ?? '').includes('SuppressionStates')) {
        deletes.push(q.DELETE.where);
      }
      return original(q, ...rest);
    };

    try {
      // ── Ordem A: rearme ANTES da varredura ──────────────────────────────
      await db.run(INSERT.into(E_SUP).entries({ ...chave, suppressUntil: iso(now - 60_000) }));
      await db.run(UPSERT.into(E_SUP).entries({ ...chave, suppressUntil: futuro }));
      deletes.length = 0;
      await rodar(janelas());
      let linhas = await db.run(SELECT.from(E_SUP).where({ rule_ID: escopo.ruleId }));
      assert.strictEqual(linhas.length, 1, 'ordem A: a linha rearmada foi apagada pela varredura');
      assert.strictEqual(new Date(linhas[0].suppressUntil).getTime(), new Date(futuro).getTime(),
        'ordem A: a linha sobreviveu com o vencimento ANTIGO — o UPSERT não renovou');
      assert.strictEqual(deletes.length, 1,
        `ordem A: esperava 1 DELETE sobre ${E_SUP}, vieram ${deletes.length}`);
      assert.ok(JSON.stringify(deletes[0]).includes('suppressUntil'),
        'ordem A: o DELETE não levou `suppressUntil` no predicado — sem ele, a varredura apaga o que acabou de ser armado');
      assert.ok(JSON.stringify(deletes[0]).includes('<'),
        'ordem A: o predicado do DELETE não compara com `<` — o corte por vencimento não existe');

      // ── Ordem B: varredura ANTES do rearme ──────────────────────────────
      await db.run(DELETE.from(E_SUP).where({ rule_ID: escopo.ruleId }));
      await db.run(INSERT.into(E_SUP).entries({ ...chave, suppressUntil: iso(now - 60_000) }));
      deletes.length = 0;
      await rodar(janelas());
      assert.strictEqual(await count(E_SUP, { rule_ID: escopo.ruleId }), 0, 'ordem B: a linha vencida não saiu');
      await db.run(UPSERT.into(E_SUP).entries({ ...chave, suppressUntil: futuro }));
      linhas = await db.run(SELECT.from(E_SUP).where({ rule_ID: escopo.ruleId }));
      assert.strictEqual(linhas.length, 1, 'ordem B: o rearme depois da varredura não recriou a linha');
      assert.strictEqual(new Date(linhas[0].suppressUntil).getTime(), new Date(futuro).getTime(),
        'ordem B: a linha recriada não tem o vencimento do rearme');
      assert.strictEqual(deletes.length, 1,
        `ordem B: esperava 1 DELETE sobre ${E_SUP}, vieram ${deletes.length}`);
    } finally {
      db.run = original;
    }
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
