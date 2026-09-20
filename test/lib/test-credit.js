#!/usr/bin/env node
'use strict';

// TC-CRD-1..8, 10, 11 — o crédito fora do serviço: FIFO por expiração, crédito
// perdido, arredondamento no total, projeção, teto, FREE=QUOTA, TTL do fator,
// fail-open e o sincronismo peso×métrica. (contrato 0/42/FAIL; node puro.)
//
// + TC-ADM-7/7b/8 (ADMIN_CONSUMO §5.1): a regra ÚNICA de status
// (`deriveStatus`), o extrato devolvendo status/degradeFactor e a PARIDADE por
// referência entre `statement()` e `watch()` — TC-ADM-8 lê o SOURCE e reprova
// reimplementação inline (mutação M3), com autoprova de discriminação.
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
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 100 }],   // débito 100 no mês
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
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 60 }],   // débito 60 > teto 50
    });
    assert.strictEqual(r.status, 'EXHAUSTED', `teto atingido deveria esgotar — veio ${r.status} (saldo ${r.balance})`);
    assert.ok(credit.degradeFactorFor('t-cap', NOW) > 1, 'o fator não subiu com o teto estourado');
  });

  await check('TC-CRD-6: tenant FREE opera sob COTA — extrato transparente, watch pula, fator 1', async () => {
    credit._clearCache();
    credit._setPlatformReader({ readCreditGrants: async () => { throw new Error('não deveria ser chamado para FREE'); }, listTenantSettings: async () => [] });
    const deps = {
      limitsFor: async () => ({ plan: 'FREE', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 5 }],
    };
    const s = await credit.statement(deps, { tenant: 't-free', logger: silent, now: NOW });
    assert.strictEqual(s.mode, 'QUOTA');
    assert.strictEqual(s.balance, null);
    assert.ok(s.lines.length >= 5, 'as linhas físicas continuam no extrato (transparência)');
    const r = await credit.watch(null, { tenant: 't-free', logger: silent, now: NOW }, deps);
    assert.ok(String(r.skipped || '').includes('cota'), `watch deveria pular FREE — veio ${JSON.stringify(r)}`);
    assert.strictEqual(credit.degradeFactorFor('t-free', NOW), 1);
  });

  await check('TC-AJ-CRD-1: plano DESCONHECIDO não sai do extrato como QUOTA (A45)', async () => {
    // `!conhecido || plan === 'FREE'` junta duas coisas diferentes: "opera sob
    // cota por desenho" e "não sei qual é o plano deste tenant". O contrato de
    // `docs/api/06_Credito_e_Consumo.md` manda o segundo sair como extrato
    // INDISPONÍVEL, como o ramo irmão já faz para concessões indisponíveis —
    // dizer QUOTA é afirmar um regime comercial que ninguém verificou.
    credit._clearCache();
    credit._setPlatformReader({ readCreditGrants: async () => null, listTenantSettings: async () => [] });
    const deps = {
      // Plataforma fora e tenant sem linha: é o estado que `limitsFor` declara.
      limitsFor: async () => ({ plan: null, conhecido: false }),
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 5 }],
    };
    const s = await credit.statement(deps, { tenant: 't-desconhecido', logger: silent, now: NOW });
    assert.notStrictEqual(s.mode, 'QUOTA',
      'plano desconhecido saiu como QUOTA — o extrato afirma um regime comercial que ninguém verificou');
    assert.strictEqual(s.balance, null, 'sem plano conhecido não há saldo a afirmar');
    assert.ok(s.lines.length >= 5, 'as linhas físicas continuam no extrato (transparência)');

    // Par de controle: FREE conhecido CONTINUA em QUOTA — a correção não pode
    // levar junto o caso que está certo.
    credit._clearCache();
    const s2 = await credit.statement(
      { ...deps, limitsFor: async () => ({ plan: 'FREE', conhecido: true }) },
      { tenant: 't-free-2', logger: silent, now: NOW }
    );
    assert.strictEqual(s2.mode, 'QUOTA', 'FREE conhecido deixou de operar sob cota');
  });

  await check('TC-CRD-7 [M5]: o fator EXPIRA — recarga volta a valer sem reiniciar nada', async () => {
    credit._clearCache();
    credit._setPlatformReader({
      readCreditGrants: async () => [],   // sem concessão: saldo 0 ⇒ EXHAUSTED
      listTenantSettings: async () => [],
    });
    const deps = {
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 1 }],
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
      readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 5 }],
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

  await check('TC-CRD-10 [v2]: paridade ESTRUTURAL registry × tarifa nos dois sentidos, toda métrica emitida tem peso, toda linha do extrato traz weight/per da tarifa — com autoprova', async () => {
    // (a) O registry de executores/políticas é a FRONTEIRA (ADR-0040 r.1): kind
    //     registrado ≡ chave de `byDimension` de jobRuns e jobMillis; canal do
    //     registry ≡ chave de channelCalls. Política tem peso PADRÃO (0) por
    //     desenho (PLAN §3.4) — se um dia ganhar byDimension, a paridade vale.
    const executors = require(path.join(ROOT, 'srv/worker/executors.js'));
    const policies = require(path.join(ROOT, 'srv/worker/policies.js'));
    const { CHANNELS } = require(path.join(ROOT, 'srv/lib/metering/channel.js'));
    const { weightOf } = require(path.join(ROOT, 'srv/lib/credit-weights.js'));
    const sorted = (a) => [...a].sort();
    const paridade = () => {
      assert.deepStrictEqual(sorted(executors.registeredKinds()), sorted(Object.keys(WEIGHTS.jobRuns.byDimension)),
        'kinds registrados × byDimension de jobRuns');
      assert.deepStrictEqual(sorted(executors.registeredKinds()), sorted(Object.keys(WEIGHTS.jobMillis.byDimension)),
        'kinds registrados × byDimension de jobMillis');
      assert.deepStrictEqual(sorted(CHANNELS), sorted(Object.keys(WEIGHTS.channelCalls.byDimension)),
        'canais do registry × byDimension de channelCalls');
      for (const m of ['policyRuns', 'policyMillis']) {
        for (const dim of Object.keys(WEIGHTS[m].byDimension || {})) {
          assert.ok(policies.all().some(([n]) => n === dim), `tarifa nomeia a política '${dim}' que ninguém registra`);
        }
      }
    };
    executors._reset(); policies._reset();
    require(path.join(ROOT, 'srv/connectors/index.js')).registerAll();
    paridade();
    // Autoprova: kind fantasma registrado reprova nomeando-o.
    executors.register('FANTASMA', async () => {});
    assert.throws(paridade, /FANTASMA/, 'kind sem linha na tarifa passou na paridade');
    executors._reset(); policies._reset();
    require(path.join(ROOT, 'srv/connectors/index.js')).registerAll();

    // (b) Toda métrica EMITIDA em srv/ (`metric: '…'` de emit e as chaves de
    //     `usage: { … }` dos executores) tem peso; e toda métrica da tarifa
    //     tem emissor — o mapa é fechado nos dois sentidos, sem exceção.
    const fontes = [];
    const visitar = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules') visitar(abs); } else if (e.name.endsWith('.js')) fontes.push(fs.readFileSync(abs, 'utf8'));
      }
    };
    visitar(path.join(ROOT, 'srv'));
    const corpo = fontes.join('\n');
    const emitidas = new Set([...corpo.matchAll(/metric:\s*'([A-Za-z]+)'/g)].map((m) => m[1]));
    for (const m of corpo.matchAll(/usage:\s*\{([^}]*)\}/g)) {
      for (const k of m[1].matchAll(/([A-Za-z]+)\s*:/g)) emitidas.add(k[1]);
    }
    const pesadas = new Set(Object.keys(WEIGHTS));
    for (const m of emitidas) assert.ok(pesadas.has(m), `métrica '${m}' é emitida e NÃO tem peso — o débito a ignoraria em silêncio`);
    const semEmissor = [...pesadas].filter((m) => !emitidas.has(m));
    assert.deepStrictEqual(semEmissor, [], `pesos sem emissor: ${JSON.stringify(semEmissor)}`);
    assert.strictEqual(WEIGHTS.aiTokens.group, 'AI');
    assert.ok(/^\d+\.\d+\.\d+$/.test(WEIGHTS_VERSION), 'WEIGHTS_VERSION precisa ser semver');

    // (d) Toda linha de `lines`/`included` traz weight/per numéricos IGUAIS aos
    //     de weightOf — a "Regra" da tela é a mesma que o débito usa.
    credit._clearCache();
    credit._setPlatformReader({ readCreditGrants: async () => [], listTenantSettings: async () => [] });
    const s = await credit.statement({
      limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
      readCounters: async () => [
        { period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 2 },
        { period: '2026-08', metric: 'jobRuns', dimension: 'RETENTION', value: 1 },
        { period: '2026-08', metric: 'recordDays', dimension: 'mav.context.Events', value: 10 },
      ],
    }, { tenant: 't1', logger: silent, now: NOW });
    assert.ok(s.lines.length > 0 && s.included.length > 0, 'o caso precisa de linha cobrada E incluída para discriminar');
    for (const l of s.lines.concat(s.included)) {
      const w = weightOf(l.metric, l.dimension);
      assert.ok(Number.isFinite(l.weight) && Number.isFinite(l.per), `linha ${l.metric}/${l.dimension} sem weight/per numéricos`);
      assert.strictEqual(l.weight, w.weight, `weight de ${l.metric}/${l.dimension} ≠ tarifa`);
      assert.strictEqual(l.per, w.per, `per de ${l.metric}/${l.dimension} ≠ tarifa`);
    }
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

  // ── ADMIN_CONSUMO: regra única de status (deriveStatus) ────────────────────

  await check('TC-ADM-7: deriveStatus — OK, WARN abaixo de warnPct, EXHAUSTED por saldo E por teto, nulo honesto', async () => {
    // warnPct/degradeFactor EXPLÍCITOS: o caso não pode depender do env da máquina.
    const d = (args) => credit.deriveStatus({ warnPct: 20, degradeFactor: 7, ...args });
    // OK: folga de sobra, sem teto adicional.
    assert.deepStrictEqual(d({ balance: 100, monthDebit: 10, cap: 0 }), { status: 'OK', factor: 1 });
    // WARN: balance/(balance+monthDebit) < warnPct/100  →  10/100 = 0.10 < 0.20.
    assert.deepStrictEqual(d({ balance: 10, monthDebit: 90, cap: 0 }), { status: 'WARN', factor: 1 });
    // Fronteira: exatamente warnPct (20/100 = 0.20) NÃO é WARN (estrito <).
    assert.deepStrictEqual(d({ balance: 20, monthDebit: 80, cap: 0 }), { status: 'OK', factor: 1 });
    // EXHAUSTED por saldo (<= 0), com o fator INJETADO — prova que o parâmetro chega.
    assert.deepStrictEqual(d({ balance: 0, monthDebit: 0, cap: 0 }), { status: 'EXHAUSTED', factor: 7 });
    assert.deepStrictEqual(d({ balance: -5, monthDebit: 10, cap: 0 }), { status: 'EXHAUSTED', factor: 7 });
    // EXHAUSTED por teto do cliente mesmo com saldo positivo; fronteira debit == cap CONTA.
    assert.deepStrictEqual(d({ balance: 100, monthDebit: 40, cap: 40 }), { status: 'EXHAUSTED', factor: 7 });
    assert.deepStrictEqual(d({ balance: 100, monthDebit: 39, cap: 40 }), { status: 'OK', factor: 1 });
    // cap 0 = SEM teto adicional (zeroDisables): nunca esgota por teto.
    assert.deepStrictEqual(d({ balance: 1000, monthDebit: 999, cap: 0 }), { status: 'OK', factor: 1 });
    // balance desconhecido → status null, fator 1 (fail-open; a UI diz "indisponível").
    assert.deepStrictEqual(d({ balance: null, monthDebit: 10, cap: 40 }), { status: null, factor: 1 });
    assert.deepStrictEqual(d({ balance: undefined }), { status: null, factor: 1 });
  });

  await check('TC-ADM-7b: statement() devolve status/degradeFactor — EXHAUSTED com o fator do env; QUOTA e indisponível com null/null', async () => {
    const envAntes = process.env.CREDIT_DEGRADE_FACTOR;
    process.env.CREDIT_DEGRADE_FACTOR = '6';   // ≠ default 4: prova que o fator vem do env, não de constante
    try {
      // Deps dubladas como nos casos existentes: reader (grants + settings),
      // counters e limitsFor devolvendo plan STANDARD.
      const base = {
        limitsFor: async () => ({ plan: 'STANDARD', conhecido: true }),
        readCounters: async () => [{ period: '2026-08', metric: 'jobRuns', dimension: 'SCAN', value: 60 }],   // débito 60 no mês
        reader: {
          readCreditGrants: async () => [{ ID: 'G', credits: 10, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) }],
          listTenantSettings: async () => [],
        },
      };
      // Saldo 10 − 60 = −50 ⇒ EXHAUSTED; degradeFactor = env (6).
      const s1 = await credit.statement(base, { tenant: 't-adm7b', logger: silent, now: NOW });
      assert.strictEqual(s1.status, 'EXHAUSTED', `esperava EXHAUSTED — veio ${s1.status} (balance ${s1.balance})`);
      assert.strictEqual(s1.degradeFactor, 6, `degradeFactor deveria vir do env (6) — veio ${s1.degradeFactor}`);
      // Saldo folgado ⇒ OK e degradeFactor NULO (o fator só existe esgotado).
      const s2 = await credit.statement({
        ...base,
        reader: { ...base.reader, readCreditGrants: async () => [{ ID: 'G', credits: 10000, grantedAt: iso(2026, 8, 1), expiresAt: iso(2027, 8, 1) }] },
      }, { tenant: 't-adm7b', logger: silent, now: NOW });
      assert.strictEqual(s2.status, 'OK');
      assert.strictEqual(s2.degradeFactor, null, `fora de EXHAUSTED o fator é null — veio ${s2.degradeFactor}`);
      // FREE ⇒ mode QUOTA e null/null POR CONTRATO (ADMIN_CONSUMO §3.2).
      const s3 = await credit.statement({ ...base, limitsFor: async () => ({ plan: 'FREE', conhecido: true }) },
        { tenant: 't-adm7b', logger: silent, now: NOW });
      assert.strictEqual(s3.mode, 'QUOTA');
      assert.strictEqual(s3.status, null, `QUOTA nunca inventa status — veio ${s3.status}`);
      assert.strictEqual(s3.degradeFactor, null);
      // Plataforma indisponível (grants null) ⇒ balance null e null/null.
      const s4 = await credit.statement({ ...base, reader: { ...base.reader, readCreditGrants: async () => null } },
        { tenant: 't-adm7b', logger: silent, now: NOW });
      assert.strictEqual(s4.balance, null);
      assert.strictEqual(s4.status, null, `"não sei" nunca vira OK — veio ${s4.status}`);
      assert.strictEqual(s4.degradeFactor, null);
    } finally {
      if (envAntes === undefined) delete process.env.CREDIT_DEGRADE_FACTOR;
      else process.env.CREDIT_DEGRADE_FACTOR = envAntes;
    }
  });

  await check('TC-ADM-8 [M3]: paridade POR REFERÊNCIA — statement() e watch() chamam deriveStatus; cópia inline reprova', async () => {
    assert.strictEqual(typeof credit.deriveStatus, 'function', 'deriveStatus precisa ser export do módulo');

    const src = fs.readFileSync(path.join(ROOT, 'srv/lib/credit.js'), 'utf8');

    /** Fatia o source entre duas declarações de função (âncoras obrigatórias). */
    const fatia = (texto, de, ate) => {
      const i = texto.indexOf(de);
      assert.ok(i >= 0, `âncora '${de}' não encontrada em srv/lib/credit.js — o refactor mudou o shape, re-ancorar o caso`);
      const j = texto.indexOf(ate, i + de.length);
      assert.ok(j > i, `âncora '${ate}' não encontrada depois de '${de}'`);
      return texto.slice(i, j);
    };

    /** As asserções de paridade sobre UM source — reusadas na autoprova abaixo. */
    const assertParidade = (texto) => {
      const stmt = fatia(texto, 'async function statement', 'async function capOf');
      const wtch = fatia(texto, 'async function watch', 'function degradeFactorFor');
      // 1) os DOIS call sites invocam o símbolo `deriveStatus(` literalmente.
      assert.ok(/deriveStatus\(\{/.test(stmt), 'statement() não chama deriveStatus( — a paridade worker×extrato quebrou');
      assert.ok(/deriveStatus\(\{/.test(wtch), 'watch() não chama deriveStatus( — a paridade worker×extrato quebrou');
      // 2) NENHUM dos dois PRODUZ um status por conta própria. Comparar
      //    (`=== 'EXHAUSTED'`) é permitido; produzir (`? 'EXHAUSTED'`,
      //    `: 'EXHAUSTED'`, `status = 'EXHAUSTED'`) é reimplementação.
      const produz = /[?:]\s*['"](?:OK|WARN|EXHAUSTED)['"]|status\s*[:=]\s*['"](?:OK|WARN|EXHAUSTED)['"]/;
      assert.ok(!produz.test(stmt), `statement() PRODUZ status inline (${JSON.stringify((stmt.match(produz) || [])[0])}) — regra copiada, M3`);
      assert.ok(!produz.test(wtch), `watch() PRODUZ status inline (${JSON.stringify((wtch.match(produz) || [])[0])}) — regra copiada, M3`);
      // 3) o padrão GERADOR `? 'EXHAUSTED'` existe exatamente 1× no arquivo
      //    inteiro: dentro da própria deriveStatus. 2+ = a regra vazou.
      const geradores = (texto.match(/\?\s*['"]EXHAUSTED['"]/g) || []).length;
      assert.strictEqual(geradores, 1, `padrão gerador "? 'EXHAUSTED'" aparece ${geradores}× no arquivo — a regra existe fora de deriveStatus`);
    };

    assertParidade(src);

    // AUTOPROVA de discriminação (roda em toda execução): aplicar a mutação M3
    // — trocar a chamada por uma cópia inline da regra — TEM de reprovar nas
    // asserções acima. Se um dia a cópia passar, o caso falha AQUI.
    const mutStatement = src.replace(/const st = deriveStatus\(\{[^)]*\}\);/,
      "const st = { status: balance <= 0 ? 'EXHAUSTED' : 'OK', factor: 4 };");
    assert.notStrictEqual(mutStatement, src, 'fixture: a mutação M3 de statement() não casou com o source — re-ancorar');
    assert.throws(() => assertParidade(mutStatement), /statement\(\)/,
      'a cópia inline da regra em statement() PASSOU na paridade — TC-ADM-8 não discrimina M3');
    const mutWatch = src.replace(/const \{ status, factor \} = deriveStatus\(\{[^)]*\}\);/,
      "const { status, factor } = { status: s.balance <= 0 ? 'EXHAUSTED' : 'OK', factor: 4 };");
    assert.notStrictEqual(mutWatch, src, 'fixture: a mutação M3 de watch() não casou com o source — re-ancorar');
    assert.throws(() => assertParidade(mutWatch), /watch\(\)/,
      'a cópia inline da regra em watch() PASSOU na paridade — TC-ADM-8 não discrimina M3');
  });

  // Anti-vacuidade da suíte: caso removido/engolido tem de derrubar o exit code.
  const CASOS_ESPERADOS = 14;   // +1: TC-AJ-CRD-1 (A45)
  const executados = passed + failures;
  if (executados !== CASOS_ESPERADOS) {
    failures++;
    console.error(`FAIL  anti-vacuidade: ${executados} caso(s) executados, esperados ${CASOS_ESPERADOS}`);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error('ERRO FATAL:', e.stack || e.message); process.exit(1); });
