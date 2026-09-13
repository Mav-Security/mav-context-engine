#!/usr/bin/env node
'use strict';

// PROBE CÉTICA — o contador em memória decide o cruzamento?
// Cenário REALISTA (sem stub de db, sem linha plantada):
//   1 matriz SEM MatrixSources (vale para TODAS as fontes) + regra aggregate
//   gte 3 agrupada por principalRef. Duas fontes, 2 eventos cada, MESMO
//   principalRef e MESMA janela de 10m. Duas execuções de classifyPending
//   concorrentes (é o que o worker faz: tick de job e tick de política são
//   timers independentes, sem exclusão mútua; e instances:N é declarado seguro).
// Correto: 4 eventos no mesmo (matriz, regra, janela, grupo) → cruza 3 → 1 achado.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '..');

(async () => {
  const cds = require('@sap/cds');
  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) { say(`SKIP boot: ${e.message}`); process.exit(42); }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Sources, Rules, RuleMatrices, MatrixRules } = srv.entities;
  const EVENTOS = 'mav.context.Events';
  const FINDINGS = 'mav.context.Findings';
  const ESTADOS = 'mav.context.AggregateStates';
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (a, d) => as((tx) => tx.send(a, d));
  const classifier = require('../srv/lib/classifier.js');
  const silencioso = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };
  const BASE = Date.parse('2026-08-21T10:01:00Z');
  let seq = 0;

  async function fonte(dest) {
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: dest, scanEveryMinutes: 60 })));
    return as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: dest })));
  }
  async function regraEMatriz(nome, definicao) {
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: `r-${nome}`, definition: JSON.stringify(definicao), criticality: 'HIGH', notify: false,
    })));
    const regra = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: `r-${nome}` })));
    await call('publishRule', { rule: regra.ID, note: nome });
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: `m-${nome}` })));
    const matriz = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: `m-${nome}` })));
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: matriz.ID, rule_ID: regra.ID, enabled: true })));
    await call('publishMatrix', { matrix: matriz.ID });
    await call('setMatrixActive', { matrix: matriz.ID, active: true });
    return { regra, matriz };
  }
  async function semear(fonteId, principal, minutos) {
    await db.run(INSERT.into(EVENTOS).entries(minutos.map((m) => {
      seq += 1;
      return {
        source_ID: fonteId, nativeEventId: `pz-${seq}`, payloadHash: `ph-${seq}`,
        occurredAt: new Date(BASE + m * 60_000).toISOString(),
        normalized: JSON.stringify({ eventType: 'authentication.failed', principalRef: principal }),
      };
    })));
  }
  const BURST = (op, value) => ({
    when: { field: 'eventType', op: 'eq', value: 'authentication.failed' },
    aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op, value } },
  });

  // ═══════════ A) CONTROLE SEQUENCIAL — 4 eventos, 2 fontes, gte 3 ═══════════
  {
    const { regra } = await regraEMatriz('seq', BURST('gte', 3));
    const fA = await fonte('pz-seq-a'); const fB = await fonte('pz-seq-b');
    await semear(fA.ID, 'vitima', [0, 1]);
    await semear(fB.ID, 'vitima', [2, 3]);
    await classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso });
    await classifier.classifyPending(db, { cds, sourceId: fB.ID, logger: silencioso });
    const est = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const ach = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`A) SEQUENCIAL  count=${est.map((e) => e.count)} fired=${est.map((e) => e.fired)} findings=${ach.length}  (esperado: count=4 fired=true findings=1)`);
  }

  // ═══════════ B) CONCORRENTE — mesmíssima carga, execuções sobrepostas ═══════
  {
    const { regra } = await regraEMatriz('conc', BURST('gte', 3));
    const fA = await fonte('pz-conc-a'); const fB = await fonte('pz-conc-b');
    await semear(fA.ID, 'vitima2', [0, 1]);
    await semear(fB.ID, 'vitima2', [2, 3]);
    await Promise.all([
      classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso }),
      classifier.classifyPending(db, { cds, sourceId: fB.ID, logger: silencioso }),
    ]);
    const est = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const ach = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`B) CONCORRENTE count=${est.map((e) => e.count)} fired=${est.map((e) => e.fired)} findings=${ach.length}  (esperado: count=4 fired=true findings=1)`);
    const evs = await db.run(SELECT.from(EVENTOS).where({ source_ID: fA.ID }));
    say(`   (controle: eventos da fonte A classificados=${evs.filter((e) => e.classifiedAt).length}/${evs.length})`);

    // O disparo perdido volta sozinho? Re-executar sem eventos novos.
    await classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso });
    await classifier.classifyPending(db, { cds, sourceId: fB.ID, logger: silencioso });
    let e2 = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    let a2 = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`B') re-execução SEM eventos novos: count=${e2.map((x) => x.count)} fired=${e2.map((x) => x.fired)} findings=${a2.length}  → o limiar cruzado no BANCO nunca é reavaliado`);

    // Só um 5º evento na mesma janela ressuscita o alarme (e o gatilho fica errado).
    await semear(fA.ID, 'vitima2', [5]);
    await classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso });
    e2 = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    a2 = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`B'') com +1 evento: count=${e2.map((x) => x.count)} fired=${e2.map((x) => x.fired)} findings=${a2.length}  → alarme só no 5º evento (limiar era 3)`);
  }

  // ═══════════ C) CONCORRENTE com op:'eq' 3 — perda permanente? ══════════════
  {
    const { regra } = await regraEMatriz('eq', BURST('eq', 3));
    const fA = await fonte('pz-eq-a'); const fB = await fonte('pz-eq-b');
    await semear(fA.ID, 'vitima3', [0, 1]);
    await semear(fB.ID, 'vitima3', [2, 3]);
    await Promise.all([
      classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso }),
      classifier.classifyPending(db, { cds, sourceId: fB.ID, logger: silencioso }),
    ]);
    let est = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    let ach = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`C) eq3 pós-corrida  count=${est.map((e) => e.count)} fired=${est.map((e) => e.fired)} findings=${ach.length}`);
    // mais eventos na MESMA janela, execuções sequenciais (recarga do estado real)
    await semear(fA.ID, 'vitima3', [4, 5, 6]);
    await classifier.classifyPending(db, { cds, sourceId: fA.ID, logger: silencioso });
    est = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    ach = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    say(`C) eq3 depois de +3 count=${est.map((e) => e.count)} fired=${est.map((e) => e.fired)} findings=${ach.length}  (eq 3 nunca mais casa)`);
  }

  process.exit(0);
})().catch((e) => { say(`FATAL: ${e.stack || e.message}`); process.exit(1); });
