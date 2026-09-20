#!/usr/bin/env node
'use strict';

// TC-GTM-7/8/9/10/12/14 — o tier do assinante fora do serviço: cache, TTL,
// idempotência do `setPlan`, metering e paridade dos registries.
// (contrato 0/42/FAIL; node puro, sem CAP para os casos que não precisam dele.)
//
// Os casos de COTA e PISO vivem em test/integration/test-cud-guardrails.js —
// eles precisam do serviço real, e provar limite contra um stub de handler não
// provaria nada. Aqui ficam as peças que decidem SOZINHAS: quantas vezes o
// provider é lido, quando o valor velho morre, e o que acontece com um plano
// que ninguém conhece.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const tenantPlan = require(path.join(ROOT, 'srv/lib/tenant-plan.js'));
const platform = require(path.join(ROOT, 'mtx/sidecar/lib/platform.js'));
const { TIER_DEFAULTS } = require(path.join(ROOT, 'srv/lib/tenant-settings-registry.js'));

let failures = 0;
let passed = 0;
const silent = { warn: () => {}, info: () => {} };

async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

/** Leitor instrumentado: conta as idas ao provider por tenant. */
function leitorContado(mapa) {
  const chamadas = [];
  return {
    chamadas,
    reader: {
      async readTenant(tenantId) {
        chamadas.push(tenantId);
        return mapa[tenantId] ?? null;
      },
    },
  };
}

/** `db` de mentira para o `setPlan` do sidecar — SQL cru, sem CAP. */
function dbFake(linhas) {
  const log = [];
  return {
    log,
    db: {
      async run(sql, params = []) {
        log.push({ sql: sql.replace(/\s+/g, ' ').trim().slice(0, 60), params });
        if (/^SELECT plan/i.test(sql.trim())) {
          const t = linhas[params[0]];
          return t ? [{ plan: t.plan }] : [];
        }
        if (/^UPDATE/i.test(sql.trim())) {
          const [plan, , , tenantId] = params;
          if (linhas[tenantId]) linhas[tenantId].plan = plan;
          return { changes: 1 };
        }
        if (/^SELECT COUNT/i.test(sql.trim())) return [{ n: 0 }];
        return { changes: 1 };
      },
    },
  };
}

(async () => {
  await check('TC-GTM-7 [M3]: cache é POR TENANT — um plano nunca decide o do outro', async () => {
    const { chamadas, reader } = leitorContado({ 'A': { plan: 'STANDARD' }, 'B': { plan: 'FREE' } });
    tenantPlan._setPlatformReader(reader);

    const a1 = await tenantPlan.limitsFor('A', { logger: silent });
    const a2 = await tenantPlan.limitsFor('A', { logger: silent });
    const b1 = await tenantPlan.limitsFor('B', { logger: silent });

    assert.strictEqual(a1.plan, 'STANDARD');
    assert.strictEqual(a2.plan, 'STANDARD', 'a 2ª leitura de A mudou de plano');
    assert.strictEqual(b1.plan, 'FREE', 'B herdou o plano de A — cache sem chave de tenant');
    assert.strictEqual(b1.maxSources, 1, `B recebeu o limite de A (${b1.maxSources})`);
    assert.deepStrictEqual(chamadas, ['A', 'B'], `idas ao provider: ${JSON.stringify(chamadas)} (a 2ª de A deveria vir do cache)`);
  });

  await check('TC-GTM-8: o cache EXPIRA — upgrade passa a valer sem reiniciar nada', async () => {
    const mapa = { 'C': { plan: 'FREE' } };
    const { chamadas, reader } = leitorContado(mapa);
    tenantPlan._setPlatformReader(reader);

    const t0 = 1_000_000;
    assert.strictEqual((await tenantPlan.limitsFor('C', { logger: silent, now: t0 })).plan, 'FREE');
    mapa.C.plan = 'STANDARD';                       // upgrade no provider
    assert.strictEqual((await tenantPlan.limitsFor('C', { logger: silent, now: t0 + 30_000 })).plan, 'FREE',
      'o cache não segurou nada — leitura por requisição');
    const depois = await tenantPlan.limitsFor('C', { logger: silent, now: t0 + 61_000 });
    assert.strictEqual(depois.plan, 'STANDARD', 'o cache não expirou: limite velho para sempre');
    assert.strictEqual(depois.maxSources, 10);
    assert.deepStrictEqual(chamadas, ['C', 'C'], `idas: ${JSON.stringify(chamadas)}`);
  });

  await check('TC-GTM-13: plano DESCONHECIDO ≠ plano gratuito (fail-open, PLAN §3.3)', async () => {
    // Três origens de "não sei": sem linha, sem tenant, e erro de leitura. As
    // três precisam terminar SEM cota — cair no gratuito bloquearia um cliente
    // pagante por defeito de infraestrutura do provider.
    tenantPlan._setPlatformReader({ readTenant: async () => null });
    const semLinha = await tenantPlan.limitsFor('D', { logger: silent });
    const semTenant = await tenantPlan.limitsFor(undefined, { logger: silent });
    tenantPlan._setPlatformReader({ readTenant: async () => { throw new Error('provider fora'); } });
    const comErro = await tenantPlan.limitsFor('E', { logger: silent });

    for (const [nome, r] of [['sem linha', semLinha], ['sem tenant', semTenant], ['erro', comErro]]) {
      assert.strictEqual(r.conhecido, false, `${nome}: deu como conhecido`);
      assert.strictEqual(r.maxSources, null, `${nome}: aplicou cota (${r.maxSources}) — fail-closed disfarçado`);
      assert.strictEqual(r.minScanMinutes, 0, `${nome}: aplicou piso de tier (${r.minScanMinutes})`);
    }
  });

  await check('TC-GTM-13b: tier fora do catálogo AVISA e não limita (nunca normaliza em silêncio)', async () => {
    const avisos = [];
    tenantPlan._setPlatformReader({ readTenant: async () => ({ plan: 'ENTERPRISE' }) });
    const r = await tenantPlan.limitsFor('F', { logger: { warn: (m) => avisos.push(String(m)) } });
    assert.strictEqual(r.plan, 'ENTERPRISE', 'o plano gravado foi trocado por outro');
    assert.strictEqual(r.maxSources, null, 'tier desconhecido virou cota de gratuito');
    assert.ok(avisos.some((a) => /ENTERPRISE/.test(a)), `nenhum aviso nomeou o tier: ${JSON.stringify(avisos)}`);
  });

  await check('TC-GTM-12: setPlan é idempotente e recusa plano fora do catálogo', async () => {
    const linhas = { 'T1': { plan: 'FREE' } };
    const { db, log } = dbFake(linhas);
    const agora = '2026-08-19T00:00:00.000Z';

    const r1 = await platform.setPlan(db, 'T1', 'STANDARD', agora);
    assert.deepStrictEqual([r1.changed, r1.from, r1.to], [true, 'FREE', 'STANDARD']);
    assert.strictEqual(linhas.T1.plan, 'STANDARD', 'o UPDATE não aconteceu');

    const escritasAntes = log.filter((l) => /^UPDATE/i.test(l.sql)).length;
    const r2 = await platform.setPlan(db, 'T1', 'STANDARD', agora);
    assert.strictEqual(r2.changed, false, 'reprocessar a mesma assinatura registrou mudança que não houve');
    const escritasDepois = log.filter((l) => /^UPDATE/i.test(l.sql)).length;
    assert.strictEqual(escritasDepois, escritasAntes, 'gravou de novo o mesmo valor');

    await assert.rejects(
      () => platform.setPlan(db, 'T1', 'ENTERPRISE', agora),
      /fora do catálogo/,
      'plano desconhecido foi aceito — normalizar em silêncio esconde tier novo do cockpit'
    );

    const r3 = await platform.setPlan(db, 'INEXISTENTE', 'FREE', agora);
    assert.strictEqual(r3.changed, false, 'tenant inexistente virou mudança de plano');
  });

  await check('TC-GTM-12b: o catálogo de tiers do sidecar é o MESMO do registry do srv', async () => {
    // Os dois vivem em processos diferentes e o sidecar não enxerga srv/ após o
    // build — a paridade não pode depender de disciplina humana.
    assert.deepStrictEqual(
      [...platform.TIERS].sort(),
      Object.keys(TIER_DEFAULTS).sort(),
      'o espelho de tiers do sidecar divergiu do registry'
    );
  });

  await check('TC-GTM-9 [M4]: a varredura DECLARA eventos NOVOS (`inserted`), nunca o total lido — e não soma contador', async () => {
    // Discriminador textual sobre o fecho do executor (ADR-0040 r.2): `inserted`
    // é o que o executor declara; `total` inclui as duplicatas do overlap, que o
    // produto escolhe reler e não pode cobrar. A run é da FRONTEIRA do worker.
    const scan = fs.readFileSync(path.join(ROOT, 'srv/connectors/scan.js'), 'utf8').replace(/\s+/g, ' ');
    assert.ok(/return \{ usage: \{ ingestedEvents: inserted \} \}/.test(scan), 'o SCAN não declara `usage.ingestedEvents = inserted`');
    assert.ok(!/ingestedEvents: total/.test(scan), 'o SCAN está declarando o total lido');
    assert.ok(!/bumpCounter\s*\(/.test(scan), 'o SCAN soma contador — a apuração é da fronteira (TC-MET-10)');
    const loop = fs.readFileSync(path.join(ROOT, 'srv/worker/loop.js'), 'utf8').replace(/\s+/g, ' ');
    assert.ok(/metric: 'jobRuns', dimension: job\.kind, units: 1/.test(loop), 'a fronteira não apura 1 run por job concluído');
  });

  await check('TC-GTM-14: as métricas documentadas no schema são exatamente as chaves da tarifa', async () => {
    // O comentário de `ConsumptionCounters` em db/schema.cds é a lista VIGENTE
    // (ADR-0040 r.5: classe é dimensão, métrica é linha); a tarifa é o mapa
    // fechado. As duas listas têm de ser a mesma — nos dois sentidos.
    const { WEIGHTS } = require(path.join(ROOT, 'srv/lib/credit-weights.js'));
    const schema = fs.readFileSync(path.join(ROOT, 'db/schema.cds'), 'utf8');
    const bloco = schema.slice(schema.lastIndexOf('/**', schema.indexOf('entity ConsumptionCounters')), schema.indexOf('entity ConsumptionCounters'));
    const documentadas = new Set([...bloco.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]).filter((n) => /^[a-z]/.test(n)));
    assert.ok(documentadas.size >= 5, `só ${documentadas.size} métricas documentadas: ${[...documentadas]}`);
    assert.deepStrictEqual([...documentadas].sort(), Object.keys(WEIGHTS).sort(),
      `documentadas ${JSON.stringify([...documentadas].sort())} × tarifa ${JSON.stringify(Object.keys(WEIGHTS).sort())}`);
  });

  await check('TC-GTM-10: o repasse do AUDIT_TRAIL respeita a temporalidade da outbox', async () => {
    // Discriminador textual sobre o observador. O contrato MEDIDO (finding F6):
    // o audit-log é outboxed e as emissões só atravessam handlers no flush,
    // DEPOIS do commit — um `after('*')` do MainService lê o tally sempre em
    // zero. Logo: a gravação vive no PRÓPRIO observador, agregada por contexto
    // via setImmediate (as emissões de uma requisição flusham juntas), com
    // transação PRÓPRIA por tenant (a da requisição já commitou).
    const svc = fs.readFileSync(path.join(ROOT, 'srv/service.js'), 'utf8');
    assert.ok(/connect\.to\('audit-log'\)/.test(svc), 'nenhum observador do audit-log registrado');
    // O observador é o ÚLTIMO `connect.to('audit-log')` antes do seu log de
    // registro (há outro, no handler de emissão, antes dele no arquivo).
    const fimObs = svc.indexOf('observador do audit-log registrado');
    const obs = svc.slice(svc.lastIndexOf("cds.connect.to('audit-log')", fimObs));
    assert.ok(/_auditTally = \(ctx\._auditTally \|\| 0\) \+ 1/.test(obs), 'o tally não acumula no observador');
    assert.ok(/setImmediate/.test(obs), 'sem flush agregado — gravaria uma vez POR REGISTRO');
    assert.ok(/_auditFlushAgendado/.test(obs), 'sem guarda de agendamento — N registros = N escritas');
    // ADR-0040 r.7: o observador DECLARA (`metering.emit`, em memória) e quem
    // persiste é o flush do módulo, em transação própria — nenhuma `cds.tx` e
    // nenhum contador dentro do observador.
    const fim = obs.indexOf('observador do audit-log registrado');
    const trecho = obs.slice(0, fim > 0 ? fim : 2500);
    assert.ok(/metering\.emit\(\{ tenant, metric: 'auditRecords', units: n \}\)/.test(trecho), 'o observador não declara auditRecords ao acumulador');
    assert.ok(!/cds\.tx\(/.test(trecho), 'o observador abriu transação — a persistência é do flush de srv/lib/metering');
    assert.ok(!/bumpCounter/.test(trecho), 'o observador soma contador — só srv/lib/metering escreve');
    // A regressão exata do finding F6: gravar auditRecords num after('*') do
    // MainService é o desenho que NUNCA conta (roda antes do flush da outbox).
    const idxAfter = svc.indexOf("this.after('*'");
    if (idxAfter >= 0) {
      assert.ok(!/auditRecords/.test(svc.slice(idxAfter, idxAfter + 800)),
        'auditRecords voltou para um after("*") — lê o tally antes do flush da outbox e conta zero para sempre');
    }
  });

  console.log(failures === 0
    ? `\nOK — ${passed} caso(s), nenhum falhou.\n`
    : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error('ERRO FATAL:', e.stack || e.message); process.exit(1); });
