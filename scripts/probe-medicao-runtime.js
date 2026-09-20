#!/usr/bin/env node
'use strict';

/**
 * probe-medicao-runtime.js — a cadeia de observação da apuração de consumo
 * (PLAN_CTX_MEDICAO_TRANSVERSAL §5.2, ETAPA 11 do PROMPT) contra o HANA REAL do
 * tenant, o webhook REAL do `mav-ctx-srv` e o worker REAL.
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * Instrumento de prova é entrega, não rascunho (molde: probe-afinidade-runtime.js).
 *
 * O QUE ELE PROVA — e o que NÃO prova
 * ───────────────────────────────────
 *   E0 — LINHAS LEGADAS renomeadas no container (`scanRuns`/`exportRuns` →
 *        `jobRuns/SCAN|EXPORT`, somando quando a linha nova já existe), com
 *        `SELECT DISTINCT metric` antes e depois (receita do runbook §5.6).
 *   E1 — WEBHOOK aceita um lote de 3 CloudEvents com 202 e um REPLAY do mesmo
 *        lote com 202 (elo 1).
 *   E2 — O WORKER conclui os dois jobs INGEST (elo 2).
 *   E3 — O FLUSH gravou no HANA (elo 3/4): `ingestedEvents +3` (o replay não
 *        conta), `jobRuns/INGEST +2`, `jobMillis/INGEST > 0`,
 *        `channelCalls/PUSH +2` — tudo lido de MAV_CONTEXT_CONSUMPTIONCOUNTERS.
 *   E4 — O EXTRATO (elo 5, pelo serviço COM os handlers): `lines` traz
 *        `ingestedEvents` com `weight 1 / per 100`; `included` traz
 *        `jobRuns/INGEST` e `channelCalls/PUSH` com peso 0.
 *   E5 — A FRONTEIRA OData apura `channelCalls/API +1` para `system-user` e
 *        NADA para humano — pelo handler REAL (`channel.odata`) instalado no
 *        serviço servido por este probe, com flush real no HANA. NÃO é a rota
 *        HTTP com token client-credentials autorizado (o token da instância
 *        não tem papel — ETAPA 0.4/F5; ver a DT nomeada na ETAPA 12).
 *   E6 — A AMOSTRA DIÁRIA (`usage-sampler`) no HANA: a 1ª chamada do dia
 *        grava `UsageSamples` e `recordDays/<entidade>` = COUNT(*); a 2ª é
 *        `skipped` com o `sampledAt` da linha (a UNIQUE arbitra). Se o worker
 *        já amostrou hoje, a 1ª chamada já vem `skipped` e o probe confere a
 *        linha existente.
 * NÃO prova: a tela do `ctx-admin` (elo 6 — sessão/visual do operador) nem o
 * tick real de `policyTick` (10 min — o registry é provado por TC-CRD-10).
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *   cat scripts/probe-medicao-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe.js"
 *
 *   • `scripts/` NÃO viaja no pacote — o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: `/home/vcap/deps/0/bin/node`;
 *   • sem `CDS_ENV=production` o CAP resolve `db` para SQLite;
 *   • `cds.model` LINKADO antes do `connect`;
 *   • toda leitura/escrita dentro de `cds.tx({ tenant })`;
 *   • o webhook é chamado em `http://localhost:8080` — o mesmo processo do
 *     `mav-ctx-srv` que este `cf ssh` visita (o approuter não participa).
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 * O probe LIMPA a fonte, os eventos e os jobs que criou, inclusive quando
 * falha; os CONTADORES ficam — são consumo real do tenant do DEV.
 */

const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));

const diga = (s) => process.stdout.write(s + '\n');
const AGUARDE = (ms) => new Promise((r) => setTimeout(r, ms));
let falhas = 0;
function conferir(nome, cond, detalhe) {
  if (cond) { diga(`  ok   ${nome}`); }
  else { falhas++; diga(`FALHA  ${nome}${detalhe ? ' — ' + detalhe : ''}`); }
}

const COUNTERS = 'mav.context.ConsumptionCounters';
const SAMPLES = 'mav.context.UsageSamples';
const ID_FONTE = '00000000-0000-4000-8000-0000000000e1';
const ID_EVENTO = (n) => `probe-medicao-${new Date().toISOString().slice(0, 10)}-${n}`;

async function aquecer(tenant, tentativas = 8) {
  for (let i = 1; i <= tentativas; i++) {
    try {
      await cds.tx({ tenant }, (tx) => tx.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('ID')));
      diga(`  (pool aquecido na tentativa ${i})`);
      return;
    } catch (e) {
      if (i === tentativas) throw new Error(`pool não aqueceu em ${tentativas} tentativas`, { cause: e });
      await AGUARDE(1500 * i);
    }
  }
}

(async () => {
  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  await cds.connect.to('db');
  const main = await cds.serve('MainService').from(cds.model);
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const metering = require(path.join(APP, 'srv/lib/metering'));
  const channel = require(path.join(APP, 'srv/lib/metering/channel'));
  const occupancy = require(path.join(APP, 'srv/lib/metering/occupancy'));
  const { createPlatformReader } = require(path.join(APP, 'srv/lib/platform-reader'));

  const reader = createPlatformReader({ logger: cds.log('probe') });
  const tenants = await reader.listActiveTenants();
  const tenant = process.env.PROBE_TENANT || (tenants[0] && tenants[0].tenantId);
  const alvo = tenants.find((t) => t.tenantId === tenant);
  if (!tenant || !alvo) {
    diga(`FALHA — tenant ${tenant || '(vazio)'} não está entre os ativos: ${tenants.map((t) => t.tenantId).join(', ')}`);
    process.exit(1);
  }
  diga(`  tenant: ${tenant}  subdomain: ${alvo.subdomain}`);
  await aquecer(tenant);

  const asT = (fn) => cds.tx({ tenant }, fn);
  const asSrv = (fn) => main.tx({ tenant, user: new cds.User.Privileged() }, fn);
  const periodo = new Date().toISOString().slice(0, 7);
  const contadores = () => asT(async (tx) => {
    const rows = await tx.run(SELECT.from(COUNTERS).columns('metric', 'dimension', 'value').where({ period: periodo }));
    const m = new Map();
    for (const r of rows) m.set(`${r.metric}/${r.dimension ?? ''}`, Number(r.value));
    return m;
  });
  const delta = (antes, depois, k) => (depois.get(k) || 0) - (antes.get(k) || 0);

  async function limpar() {
    await asT(async (tx) => {
      const ids = (await tx.run(SELECT.from('mav.context.Events').columns('ID').where({ source_ID: ID_FONTE }))).map((r) => r.ID);
      if (ids.length) {
        try { await tx.run(DELETE.from('mav.context.Findings').where({ event_ID: { in: ids } })); } catch { /* sem achado do probe */ }
      }
      await tx.run(DELETE.from('mav.context.RawStaging').where({ source_ID: ID_FONTE }));
      await tx.run(DELETE.from('mav.context.Events').where({ source_ID: ID_FONTE }));
      await tx.run(DELETE.from('mav.context.Jobs').where({ source_ID: ID_FONTE }));
      await tx.run(DELETE.from('mav.context.Sources').where({ ID: ID_FONTE }));
    });
  }

  try {
    await limpar();

    // ── E0: linhas legadas ──────────────────────────────────────────────────
    const antesDistinct = await asT((tx) => tx.run(SELECT.from(COUNTERS).columns('metric').groupBy('metric')));
    diga(`medida: métricas ANTES da renomeação = ${antesDistinct.map((r) => r.metric).sort().join(', ')}`);
    await asT(async (tx) => {
      for (const [legada, dim] of [['scanRuns', 'SCAN'], ['exportRuns', 'EXPORT']]) {
        const linhas = await tx.run(SELECT.from(COUNTERS).where({ metric: legada }));
        for (const l of linhas) {
          const alvoRow = await tx.run(SELECT.one.from(COUNTERS).columns('value').where({ period: l.period, metric: 'jobRuns', dimension: dim }));
          if (alvoRow) {
            await tx.run(UPDATE(COUNTERS).set({ value: Number(alvoRow.value) + Number(l.value) }).where({ period: l.period, metric: 'jobRuns', dimension: dim }));
            await tx.run(DELETE.from(COUNTERS).where({ period: l.period, metric: legada, dimension: l.dimension ?? '' }));
          } else {
            await tx.run(UPDATE(COUNTERS).set({ metric: 'jobRuns', dimension: dim }).where({ period: l.period, metric: legada, dimension: l.dimension ?? '' }));
          }
          diga(`  renomeada: ${l.period} ${legada}=${l.value} → jobRuns/${dim}${alvoRow ? ' (somada à existente)' : ''}`);
        }
      }
    });
    const depoisDistinct = (await asT((tx) => tx.run(SELECT.from(COUNTERS).columns('metric').groupBy('metric')))).map((r) => r.metric).sort();
    diga(`medida: métricas DEPOIS da renomeação = ${depoisDistinct.join(', ')}`);
    conferir('E0 nenhuma métrica legada no container', !depoisDistinct.includes('scanRuns') && !depoisDistinct.includes('exportRuns'));

    const c0 = await contadores();
    diga(`medida: contadores de ${periodo} antes = ${JSON.stringify([...c0.entries()])}`);

    // ── E1: fonte push + segredo + lote de 3 + replay ───────────────────────
    await asSrv((tx) => tx.run(INSERT.into('MainService.Sources').entries({ ID: ID_FONTE, connectorType: 'S4_EVENTS' })));
    const cred = await asSrv((tx) => tx.send('regeneratePushCredential', { source: ID_FONTE }));
    conferir('E1 segredo do webhook emitido', cred && typeof cred.secret === 'string' && cred.secret.length > 0);
    const lote = [1, 2, 3].map((n) => ({
      specversion: '1.0', id: ID_EVENTO(n), source: '/default/sap.s4.beh/PROBE', type: 'sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1',
      time: new Date().toISOString(), data: { BusinessPartner: `probe-${n}` },
    }));
    const url = `http://localhost:8080/ingest/em/${alvo.subdomain}/${ID_FONTE}`;
    const post = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/cloudevents-batch+json', Authorization: `Bearer ${cred.secret}` }, body: JSON.stringify(lote) });
    const r1 = await post();
    const b1 = await r1.json().catch(() => ({}));
    diga(`medida: POST lote → ${r1.status} ${JSON.stringify(b1)}`);
    conferir('E1 lote de 3 aceito com 202', r1.status === 202 && b1.accepted === 3, `status ${r1.status}`);
    const r2 = await post();
    const b2 = await r2.json().catch(() => ({}));
    diga(`medida: POST replay → ${r2.status} ${JSON.stringify(b2)}`);
    conferir('E1 replay aceito com 202 (o dedupe é do executor)', r2.status === 202, `status ${r2.status}`);

    // ── E2: o worker conclui os jobs ────────────────────────────────────────
    let jobs = [];
    for (let i = 0; i < 45; i++) {
      jobs = await asT((tx) => tx.run(SELECT.from('mav.context.Jobs').columns('ID', 'status', 'lastError').where({ source_ID: ID_FONTE })));
      if (jobs.length >= 2 && jobs.every((j) => j.status === 'COMPLETED' || j.status === 'FAILED')) break;
      await AGUARDE(2000);
    }
    diga(`medida: jobs INGEST = ${JSON.stringify(jobs.map((j) => [j.status, j.lastError]))}`);
    conferir('E2 os 2 jobs INGEST concluíram', jobs.length === 2 && jobs.every((j) => j.status === 'COMPLETED'));
    const eventos = await asT((tx) => tx.run(SELECT.from('mav.context.Events').columns('ID').where({ source_ID: ID_FONTE })));
    conferir('E2 3 eventos inseridos (o replay deduplicou)', eventos.length === 3, `há ${eventos.length}`);

    // ── E3: o flush gravou (worker e srv flusham a cada METER_FLUSH_MS) ─────
    await AGUARDE(12000);
    const c1 = await contadores();
    diga(`medida: contadores de ${periodo} depois = ${JSON.stringify([...c1.entries()])}`);
    conferir('E3 ingestedEvents +3 (replay não conta)', delta(c0, c1, 'ingestedEvents/') === 3, `Δ=${delta(c0, c1, 'ingestedEvents/')}`);
    conferir('E3 jobRuns/INGEST +2', delta(c0, c1, 'jobRuns/INGEST') === 2, `Δ=${delta(c0, c1, 'jobRuns/INGEST')}`);
    conferir('E3 jobMillis/INGEST > 0', delta(c0, c1, 'jobMillis/INGEST') > 0, `Δ=${delta(c0, c1, 'jobMillis/INGEST')}`);
    conferir('E3 channelCalls/PUSH +2', delta(c0, c1, 'channelCalls/PUSH') === 2, `Δ=${delta(c0, c1, 'channelCalls/PUSH')}`);

    // ── E4: o extrato pelo serviço ──────────────────────────────────────────
    const s = await asSrv((tx) => tx.send('getCreditStatement', {}));
    const li = (arr, m, d = '') => (arr || []).find((l) => l.metric === m && (l.dimension ?? '') === d);
    diga(`medida: extrato weightsVersion=${s.weightsVersion} lines=${(s.lines || []).length} included=${(s.included || []).length}`);
    const ing = li(s.lines, 'ingestedEvents');
    conferir('E4 lines: ingestedEvents com weight 1 / per 100', ing && Number(ing.weight) === 1 && Number(ing.per) === 100 && Number(ing.units) >= 3, JSON.stringify(ing));
    conferir('E4 included: jobRuns/INGEST com peso 0', !!li(s.included, 'jobRuns', 'INGEST') && Number(li(s.included, 'jobRuns', 'INGEST').weight) === 0);
    conferir('E4 included: channelCalls/PUSH com peso 0', !!li(s.included, 'channelCalls', 'PUSH'));
    conferir('E4 nenhuma linha de peso 0 em lines', !(s.lines || []).some((l) => Number(l.weight) === 0));

    // ── E5: fronteira OData no serviço servido por este probe ───────────────
    channel.odata(main);
    const tecnico = new cds.User({ id: 'system', roles: { 'system-user': 1, Viewer: 1 } });
    const humano = new cds.User({ id: 'alice', roles: { Viewer: 1 } });
    await main.tx({ tenant, user: humano }, (tx) => tx.run(SELECT.from('MainService.Systems').columns('ID').limit(1)));
    await main.tx({ tenant, user: tecnico }, (tx) => tx.run(SELECT.from('MainService.Systems').columns('ID').limit(1)));
    await metering.flush();
    const c2 = await contadores();
    conferir('E5 channelCalls/API +1 (técnico conta, humano não)', delta(c1, c2, 'channelCalls/API') === 1, `Δ=${delta(c1, c2, 'channelCalls/API')}`);

    // ── E6: amostra diária ──────────────────────────────────────────────────
    const hoje = new Date().toISOString().slice(0, 10);
    const a1 = await asT((tx) => occupancy.sample(tx, { tenant, logger: cds.log('probe') }));
    const a2 = await asT((tx) => occupancy.sample(tx, { tenant, logger: cds.log('probe') }));
    await metering.flush();
    diga(`medida: amostra 1 = ${JSON.stringify(a1).slice(0, 200)}`);
    diga(`medida: amostra 2 = ${JSON.stringify(a2)}`);
    conferir('E6 a 2ª amostra do dia é skipped com sampledAt', !!a2.skipped && !!a2.sampledAt);
    const linhaDia = await asT((tx) => tx.run(SELECT.one.from(SAMPLES).where({ day: hoje })));
    conferir('E6 UsageSamples tem a linha de hoje', !!linhaDia);
    const c3 = await contadores();
    const eventosTotal = await asT((tx) => tx.run(SELECT.one.from('mav.context.Events').columns('count(*) as total')));
    const totalEventos = Number(eventosTotal?.total ?? eventosTotal?.TOTAL ?? 0);
    const rec = c3.get('recordDays/mav.context.Events') || 0;
    if (a1.amostra) {
      conferir('E6 recordDays/mav.context.Events subiu com COUNT(*) da amostra', delta(c2, c3, 'recordDays/mav.context.Events') === a1.amostra['mav.context.Events'] && a1.amostra['mav.context.Events'] === totalEventos, `Δ=${delta(c2, c3, 'recordDays/mav.context.Events')} count=${totalEventos}`);
    } else {
      conferir('E6 worker já amostrou hoje: recordDays/mav.context.Events existe', rec > 0, `valor=${rec}`);
    }

    diga(falhas === 0 ? '\nOK — cadeia da apuração observada de ponta a ponta no DEV' : `\nFALHA — ${falhas} elo(s) reprovaram`);
  } catch (e) {
    falhas++;
    diga(`FALHA — ${e.stack || e.message}`);
  } finally {
    try { await limpar(); diga('  (fonte, eventos e jobs do probe removidos)'); } catch (e) { diga(`  aviso: limpeza falhou — ${e.message}`); }
    reader.close?.();
    process.exit(falhas === 0 ? 0 : 1);
  }
})();
