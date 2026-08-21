#!/usr/bin/env node
'use strict';

// TC-CRD-1..8, 10, 11 — o crédito fora do serviço: FIFO por expiração, crédito
// perdido, arredondamento no total, projeção, teto, FREE=QUOTA, TTL do fator,
// fail-open e o sincronismo peso×métrica. (contrato 0/42/FAIL; node puro.)
//
// Os casos 9 (nunca-para, proibitivo) e 12 (action real) vivem na suíte de
// integração — exigem o servidor bootado, e provar "nada parou" contra stub
// não provaria nada.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const credit = require(path.join(ROOT, 'srv/lib/credit.js'));
const { WEIGHTS, WEIGHTS_VERSION } = require(path.join(ROOT, 'srv/lib/credit-weights.js'));

let failures = 0;
let passed = 0;
const silent = { warn: () => {}, info: () => {} };
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

const NOW = Date.UTC(2026, 7, 19);   // 2026-08-19
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString();

(async () => {
  await check('TC-CRD-1 [M1]: FIFO por EXPIRAÇÃO — consome primeiro o que expira primeiro', async () => {
    // A ordem por CONCESSÃO e a por EXPIRAÇÃO precisam DIVERGIR, senão o caso
    // não discrimina o FIFO (lição da 1ª rodada de mutação): B foi concedida
    // ANTES mas expira muito depois; A chegou depois e expira primeiro.
    const grants = [
      { ID: 'B', credits: 100, grantedAt: iso(2026, 5, 1), expiresAt: iso(2027, 6, 1) },
      { ID: 'A', credits: 50, grantedAt: iso(2026, 7, 1), expiresAt: iso(2026, 9, 1) },   // concedida DEPOIS, expira ANTES
    ];
    const r = credit.computeBalance(grants, [{ period: '2026-07', debit: 30 }, { period: '2026-08', debit: 40 }], NOW);
    const a = r.byGrant.find((g) => g.ID === 'A');
    const b = r.byGrant.find((g) => g.ID === 'B');
    assert.strictEqual(a.remaining, 0, `A (expira antes) deveria zerar primeiro — sobrou ${a.remaining}`);
    assert.strictEqual(b.remaining, 80, `B deveria ceder só 20 — sobrou ${b.remaining}`);
    assert.strictEqual(r.balance, 80);
  });

  await check('TC-CRD-2 [M2]: concessão expirada leva o resíduo — crédito perdido, fora do saldo', async () => {
    const grants = [
      { ID: 'V', credits: 100, grantedAt: iso(2026, 1, 1), expiresAt: iso(2026, 7, 1) },  // já venceu em NOW
      { ID: 'N', credits: 40, grantedAt: iso(2026, 6, 1), expiresAt: iso(2027, 6, 1) },
    ];
    const r = credit.computeBalance(grants, [{ period: '2026-02', debit: 30 }], NOW);
    assert.strictEqual(r.expired, 70, `resíduo da vencida deveria ser 70 — veio ${r.expired}`);
    assert.strictEqual(r.balance, 40, `o saldo só pode ter a vigente — veio ${r.balance}`);
    // E débito de período POSTERIOR à expiração nunca consome a vencida:
    const r2 = credit.computeBalance(grants, [{ period: '2026-08', debit: 30 }], NOW);
    assert.strictEqual(r2.byGrant.find((g) => g.ID === 'V').remaining, 100, 'débito de agosto consumiu grant vencida em julho');
    assert.strictEqual(r2.balance, 10, 'o débito deveria cair inteiro na vigente');
  });

  await check('TC-CRD-3 [M3]: arredondamento acontece NO TOTAL do período, uma vez', async () => {
    // 3 métricas com frações que individualmente arredondariam para cima:
    // ingestedEvents 149 → 1.49; auditRecords 1490 → 1.49; storageBytes 1.49 GB.
    const gb = 2 ** 30;
    const rows = [
      { period: '2026-08', metric: 'ingestedEvents', value: 149 },
      { period: '2026-08', metric: 'auditRecords', value: 1490 },
      { period: '2026-08', metric: 'storageBytes', value: Math.round(1.49 * gb) },
    ];
    const debitos = credit.monthlyDebitsFrom(rows, silent);
    // Total 4.47 → 4. Por métrica (1+1+1=3 se floor; 2+2+2=6 se ceil; 1.49→1 round cada = 3): só o TOTAL dá 4.
    assert.deepStrictEqual(debitos, [{ period: '2026-08', debit: 4 }],
      `esperado débito 4 (round da soma 4.47) — veio ${JSON.stringify(debitos)}`);
  });

  await check('TC-CRD-4: projeção = saldo / burn diário; nula sem burn', async () => {
    credit._setPlatformReader({
      readCreditGrants: async () => [{ ID: 'G', credits: 300, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) }],
      listTenantSettings: async () => [],
    });
    const deps = {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'scanRuns', value: 100 }],   // débito 100 no mês
    };
    const s = await credit.statement(deps, { tenant: 't1', logger: silent, now: NOW });
    assert.strictEqual(s.mode, 'CREDIT');
    assert.strictEqual(s.balance, 200);
    assert.ok(s.projectionDays > 0, `projeção deveria existir — veio ${s.projectionDays}`);
    // Sem consumo nenhum: projeção nula, nunca Infinity/NaN.
    const s2 = await credit.statement({ ...deps, readCounters: async () => [] }, { tenant: 't1', logger: silent, now: NOW });
    assert.strictEqual(s2.projectionDays, null, `sem burn a projeção é null — veio ${s2.projectionDays}`);
  });

  await check('TC-CRD-5 [M6]: teto mensal do cliente derruba para EXHAUSTED mesmo com saldo positivo', async () => {
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => [{ ID: 'G', credits: 10000, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) }],
      listTenantSettings: async () => [{ paramName: 'CREDIT_MONTHLY_CAP', paramValue: '50' }],
    });
    const r = await credit.watch(null, { tenant: 't-cap', logger: silent, now: NOW }, {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'scanRuns', value: 60 }],   // débito 60 > teto 50
    });
    assert.strictEqual(r.status, 'EXHAUSTED', `teto atingido deveria esgotar — veio ${r.status} (saldo ${r.balance})`);
    assert.ok(credit.degradeFactorFor('t-cap', NOW) > 1, 'o fator não subiu com o teto estourado');
  });

  await check('TC-CRD-6: tenant FREE opera sob COTA — extrato transparente, watch pula, fator 1', async () => {
    credit._clearCache();
    credit._setPlatformReader({ readCreditGrants: async () => { throw new Error('não deveria ser chamado para FREE'); }, listTenantSettings: async () => [] });
    const deps = {
      limitsFor: async () => ({ plan: 'FREE', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'scanRuns', value: 5 }],
    };
    const s = await credit.statement(deps, { tenant: 't-free', logger: silent, now: NOW });
    assert.strictEqual(s.mode, 'QUOTA');
    assert.strictEqual(s.balance, null);
    assert.ok(s.lines.length >= 5, 'as linhas físicas continuam no extrato (transparência)');
    const r = await credit.watch(null, { tenant: 't-free', logger: silent, now: NOW }, deps);
    assert.ok(String(r.skipped || '').includes('cota'), `watch deveria pular FREE — veio ${JSON.stringify(r)}`);
    assert.strictEqual(credit.degradeFactorFor('t-free', NOW), 1);
  });

  await check('TC-CRD-7 [M5]: o fator EXPIRA — recarga volta a valer sem reiniciar nada', async () => {
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => [],   // sem concessão: saldo 0 ⇒ EXHAUSTED
      listTenantSettings: async () => [],
    });
    const deps = {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'scanRuns', value: 1 }],
    };
    const r = await credit.watch(null, { tenant: 't-ttl', logger: silent, now: NOW }, deps);
    assert.strictEqual(r.status, 'EXHAUSTED');
    assert.ok(credit.degradeFactorFor('t-ttl', NOW) > 1, 'fator deveria estar ativo');
    // Depois do TTL (2 ticks × 600 s), sem watch novo: fator volta a 1 sozinho.
    const depois = NOW + 2 * 600000 + 1000;
    assert.strictEqual(credit.degradeFactorFor('t-ttl', depois), 1, 'o fator não expirou — degradação eterna');
  });

  await check('TC-CRD-8: fail-open — plataforma fora ⇒ extrato balance:null, watch remove do cache', async () => {
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => null,   // "não sei" (sem binding)
      listTenantSettings: async () => [],
    });
    const deps = {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'scanRuns', value: 5 }],
    };
    const s = await credit.statement(deps, { tenant: 't-off', logger: silent, now: NOW });
    assert.strictEqual(s.balance, null, '"não sei" virou número');
    const r = await credit.watch(null, { tenant: 't-off', logger: silent, now: NOW }, deps);
    assert.ok(r.skipped, `watch deveria pular sem informação — veio ${JSON.stringify(r)}`);
    assert.strictEqual(credit.degradeFactorFor('t-off', NOW), 1, 'degradou por defeito de infra — fail-closed disfarçado');
    // E erro DURO de leitura também limpa o cache:
    credit._setPlatformReader({ readCreditGrants: async () => { throw new Error('provider fora'); }, listTenantSettings: async () => [] });
    const r2 = await credit.watch(null, { tenant: 't-off', logger: silent, now: NOW }, deps);
    assert.ok(r2.error || r2.skipped, 'erro deveria ser reportado');
    assert.strictEqual(credit.degradeFactorFor('t-off', NOW), 1);
  });

  await check('TC-CRD-10: peso×métrica síncronos — emitida sem peso (e vice-versa) reprova; exceção nominal: AI', async () => {
    const emissores = ['srv/lib/extract/exporter.js', 'srv/connectors/archive.js', 'srv/connectors/scan.js', 'srv/service.js']
      .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    const emitidas = new Set([...emissores.matchAll(/metric:\s*'([A-Za-z]+)'/g)].map((m) => m[1]));
    const pesadas = new Set(Object.keys(WEIGHTS));
    for (const m of emitidas) {
      assert.ok(pesadas.has(m), `métrica '${m}' é emitida e NÃO tem peso — o débito a ignoraria em silêncio`);
    }
    const semEmissor = [...pesadas].filter((m) => !emitidas.has(m));
    assert.deepStrictEqual(semEmissor, ['aiTokens'],
      `pesos sem emissor além da exceção declarada (aiTokens/IA-F0): ${JSON.stringify(semEmissor)}`);
    assert.strictEqual(WEIGHTS.aiTokens.group, 'AI');
    assert.ok(/^\d+\.\d+\.\d+$/.test(WEIGHTS_VERSION), 'WEIGHTS_VERSION precisa ser semver');
  });

  await check('TC-CRD-11: concessão inválida é ignorada — nunca vira crédito nem NaN', async () => {
    const grants = [
      { ID: 'ok', credits: 10, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) },
      { ID: 'zero', credits: 0, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) },
      { ID: 'neg', credits: -50, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) },
      { ID: 'semExp', credits: 30, grantedAt: iso(2026, 8, 1), expiresAt: null },
    ];
    const r = credit.computeBalance(grants, [], NOW);
    assert.strictEqual(r.balance, 10, `só a válida conta — veio ${r.balance}`);
    assert.ok(Number.isFinite(r.balance), 'NaN escapou');
    assert.strictEqual(r.byGrant.length, 1, 'inválidas apareceram no byGrant');
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error('ERRO FATAL:', e.stack || e.message); process.exit(1); });
