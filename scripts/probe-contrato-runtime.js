#!/usr/bin/env node
'use strict';

/**
 * Prova HTTP do CONTRATO SERVIDO do motor (entrega E1) contra o HANA real do
 * tenant — os sete elos da cadeia de observação do PLAN §5.2.
 *
 * O caller injeta em OVERLAY_ROOT a árvore `srv/` da entrega, sem alterar o
 * droplet: o modelo físico continua sendo o HANA vinculado ao app, e a mudança
 * desta frente é só de contrato/handler, sem DDL. Molde:
 * `scripts/probe-dryrun-runtime.js`.
 *
 * Elos: 1 capacidades · 2 descrição pt/en · 3 recusa com caminho do nó ·
 * 4 definição > 4000 · 5 diagnóstico por nó sem valores · 6 revert recusado sem
 * criar versão (SQL bruto) · 7 catálogo com dado pessoal.
 */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const APP = process.env.APP_HOME || '/home/vcap/app';
const OVERLAY = process.env.OVERLAY_ROOT || '/tmp/ctx-contrato-runtime';
process.chdir(APP);
process.env.NODE_ENV = 'production';
process.env.CDS_ROOT = OVERLAY;

const cds = require(path.join(APP, 'node_modules/@sap/cds'));
const express = require(path.join(APP, 'node_modules/express'));
// A sede das métricas de agregação vem do OVERLAY — é justamente o código que a
// sonda está exercitando. Repetir a lista aqui criaria uma segunda verdade que
// o elo 1 compararia consigo mesma, e a divergência passaria em silêncio.
const { AGGREGATE_METRICS } = require(path.join(OVERLAY, 'srv/lib/aggregate-matcher'));
const say = (message) => fs.writeSync(1, message + '\n');
const tenant = process.env.PROBE_TENANT;
let server;
let db;

if (!tenant) {
  say('FALHA — informe PROBE_TENANT=<uuid do tenant assinado>');
  process.exit(1);
}

(async () => {
  cds.env.requires.auth = {
    kind: 'mocked',
    users: {
      probe: { password: 'probe', tenant, roles: ['Admin', 'Viewer'] },
      leitor: { password: 'leitor', tenant, roles: ['Viewer'] },
    },
  };
  // O modelo é LINKADO antes do connect: sem isto as colunas voltam em
  // MAIÚSCULAS e a sonda mede o vácuo.
  cds.model = cds.linked(cds.compile.for.nodejs(await cds.load(path.join(OVERLAY, 'srv/service.cds'))));
  db = await cds.connect.to('db');
  assert.equal(db.kind, 'hana', 'o probe exige o adapter HANA vinculado');

  const app = express();
  await cds.serve('MainService').from(cds.model)
    .with(path.join(OVERLAY, 'srv/service.js')).in(app);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cred = (u, p) => 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

  const request = async (method, url, body, expected = 200, opts = {}) => {
    const response = await fetch(base + url, {
      method,
      signal: AbortSignal.timeout(60000),
      headers: {
        authorization: opts.auth || cred('probe', 'probe'),
        'content-type': 'application/json',
        'accept-language': opts.locale || 'pt-BR',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, expected, `${method} ${url}: ${text.slice(0, 700)}`);
    return text ? JSON.parse(text) : null;
  };

  const { SELECT, INSERT, DELETE } = cds.ql;
  const asT = (fn) => cds.tx({ tenant }, fn);

  const idRule = '00000000-0000-4000-8000-0000000000e1';
  const ARVORE = {
    when: {
      all: [
        { field: 'eventType', op: 'contains', value: 'rolecollection' },
        { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
      ],
    },
  };
  const CHAVE_FORA = 'naoExisteNoVocabulario';

  const cleanup = async () => asT(async (tx) => {
    await tx.run(DELETE.from('mav.context.RuleVersions').where({ rule_ID: idRule }));
    await tx.run(DELETE.from('mav.context.Rules').where({ ID: idRule }));
  });

  const resultado = {};

  try {
    await cleanup();

    // ── Elo 1 — capacidades servidas ──────────────────────────────────────
    const caps = await request('GET', '/main/ruleDslCapabilities()');
    assert.equal(caps.treeOperators.length, 15, 'esperava 15 operadores de árvore');
    assert.equal(caps.valueFieldOperators.length, 6);
    assert.equal(caps.maxNodes, 100);
    assert.equal(caps.maxDepth, 8);
    assert.deepEqual(caps.aggregateMetrics, [...AGGREGATE_METRICS]);
    resultado.elo1 = { treeOperators: caps.treeOperators.length, maxNodes: caps.maxNodes, maxDepth: caps.maxDepth };
    say(`  ok   elo 1 — ruleDslCapabilities: ${caps.treeOperators.length} operadores, maxNodes ${caps.maxNodes}, maxDepth ${caps.maxDepth}`);

    // ── Elo 2 — descrição servida, no idioma do request ───────────────────
    const pt = await request('POST', '/main/describeRuleDefinition', { definition: JSON.stringify(ARVORE) }, 200, { locale: 'pt-BR' });
    assert.equal(pt.valid, true);
    assert.ok(pt.summary.startsWith('TODAS('), `resumo pt inesperado: ${pt.summary}`);
    assert.deepEqual(pt.referencedFields, ['eventType', 'actorId']);
    const en = await request('POST', '/main/describeRuleDefinition', { definition: JSON.stringify(ARVORE) }, 200, { locale: 'en' });
    assert.ok(en.summary.startsWith('ALL('), `resumo en inesperado: ${en.summary}`);
    resultado.elo2 = { pt: pt.summary, en: en.summary, referencedFields: pt.referencedFields };
    say(`  ok   elo 2 — descrição pt: ${pt.summary}`);
    say(`  ok   elo 2 — descrição en: ${en.summary}`);

    // ── Elo 3 — recusa estruturada, com o caminho do nó ───────────────────
    const ruim = await request('POST', '/main/describeRuleDefinition', { definition: '{"when":{"any":[]}}' });
    assert.equal(ruim.valid, false);
    assert.equal(ruim.errorPath, 'when.any');
    assert.equal(ruim.summary, '');
    resultado.elo3 = { valid: ruim.valid, errorPath: ruim.errorPath, errorDetail: ruim.errorDetail };
    say(`  ok   elo 3 — recusa nomeando o nó: errorPath=${ruim.errorPath} detail="${ruim.errorDetail}"`);

    // ── Elo 4 — definição maior que o teto anterior (String(4000)) ────────
    const valores = Array.from({ length: 620 }, (_, i) => `v${String(i).padStart(4, '0')}`);
    const longa = JSON.stringify({ when: { field: 'eventType', op: 'in', value: valores } });
    assert.ok(longa.length > 4000, 'o elo é vácuo se a definição não passa de 4000');
    const dryLonga = await request('POST', '/main/dryRunRule', { definition: longa, maxEvents: 10 });
    assert.ok(Number.isInteger(dryLonga.evaluated));
    resultado.elo4 = { comprimento: longa.length, evaluated: dryLonga.evaluated };
    say(`  ok   elo 4 — dryRunRule aceitou definição de ${longa.length} caracteres (evaluated=${dryLonga.evaluated})`);

    // ── Elo 5 — diagnóstico por nó, sem valores do evento ─────────────────
    // Amostra real do tenant: sem evento que case, o elo fica vácuo e é dito.
    const comExplain = await request('POST', '/main/dryRunRule', {
      definition: JSON.stringify({ when: { field: 'eventType', op: 'exists' } }),
      maxEvents: 5, explain: true,
    });
    const semExplain = await request('POST', '/main/dryRunRule', {
      definition: JSON.stringify({ when: { field: 'eventType', op: 'exists' } }),
      maxEvents: 5,
    });
    assert.deepEqual(semExplain.explanations, [], 'explanations veio preenchido sem explain:true');
    if (comExplain.explanations.length === 0) {
      say(`  !!   elo 5 — o tenant não devolveu amostra (matched=${comExplain.matched}); o diagnóstico não pôde ser observado`);
      resultado.elo5 = { observado: false, matched: comExplain.matched };
    } else {
      const nos = comExplain.explanations[0].nodes;
      assert.equal(nos.length, 1, `esperava 1 nó na árvore de 1 folha, veio ${nos.length}`);
      for (const n of nos) {
        assert.ok(!('value' in n), `nó vazou 'value': ${JSON.stringify(n)}`);
        assert.ok(!('actual' in n), `nó vazou 'actual': ${JSON.stringify(n)}`);
        assert.equal(typeof n.result, 'boolean');
        assert.equal(typeof n.present, 'boolean');
      }
      assert.equal(nos[nos.length - 1].path, 'when');
      assert.equal(semExplain.matched, comExplain.matched, 'pedir diagnóstico mudou o veredito');
      resultado.elo5 = { observado: true, eventos: comExplain.explanations.length, no: nos[0], semExplain: semExplain.explanations.length };
      say(`  ok   elo 5 — diagnóstico por nó em ${comExplain.explanations.length} evento(s); 1º nó: ${JSON.stringify(nos[0])}`);
      say('  ok   elo 5 — nenhum nó carrega valor do evento; sem explain, explanations=[]');
    }

    // ── Elo 6 — revert recusado NÃO cria versão (SQL bruto) ───────────────
    await asT(async (tx) => {
      await tx.run(INSERT.into('mav.context.Rules').entries({
        ID: idRule, name: 'PROBE contrato revert', field: 'eventType', operator: 'EQ', value: 'probe.contrato',
        criticality: 'LOW', cooldownMinutes: 0, notify: false, enabled: true, origin: 'USER',
      }));
    });
    await request('POST', '/main/publishRule', { rule: idRule, note: 'probe v1' });
    await asT(async (tx) => {
      await tx.run(INSERT.into('mav.context.RuleVersions').entries({
        rule_ID: idRule, versionNo: 2, origin: 'USER', note: 'semeada com chave fora do vocabulário',
        definition: JSON.stringify({
          when: { all: [{ field: CHAVE_FORA, op: 'eq', value: 'x' }] },
          criticality: 'LOW', cooldownMinutes: 0, notify: false, sources: [],
        }),
        publishedBy: 'probe', publishedAt: new Date().toISOString(),
      }));
    });

    const antes = await asT((tx) => tx.run(
      `SELECT MAX(VERSIONNO) AS MAIOR, COUNT(*) AS TOTAL FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID = '${idRule}'`
    ));
    const maiorAntes = Number(antes[0].MAIOR ?? antes[0].maior);
    const totalAntes = Number(antes[0].TOTAL ?? antes[0].total);

    const recusa = await request('POST', '/main/revertRule', { rule: idRule, toVersionNo: 2 }, 400);
    assert.equal(recusa.error?.code, 'rule_definition_invalid', `código inesperado: ${JSON.stringify(recusa).slice(0, 200)}`);
    assert.ok(String(recusa.error.message).includes('when.all[0]'), `a recusa não nomeou o nó: ${recusa.error.message}`);

    const depois = await asT((tx) => tx.run(
      `SELECT MAX(VERSIONNO) AS MAIOR, COUNT(*) AS TOTAL FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID = '${idRule}'`
    ));
    const maiorDepois = Number(depois[0].MAIOR ?? depois[0].maior);
    const totalDepois = Number(depois[0].TOTAL ?? depois[0].total);
    assert.equal(maiorDepois, maiorAntes, 'a maior versão mudou apesar da recusa');
    assert.equal(totalDepois, totalAntes, 'o revert recusado criou linha em RuleVersions');
    resultado.elo6 = { erro: recusa.error.code, mensagem: recusa.error.message, maiorAntes, maiorDepois, totalAntes, totalDepois };
    say(`  ok   elo 6 — revert recusado (${recusa.error.code}); SQL bruto: maior versão ${maiorAntes} → ${maiorDepois}, total ${totalAntes} → ${totalDepois}`);

    // ── Elo 7 — catálogo com dado pessoal declarado ───────────────────────
    const attrs = await request('GET', '/main/listRuleAttributes()');
    const lista = attrs.value;
    const actorId = lista.find((a) => a.key === 'actorId');
    const eventType = lista.find((a) => a.key === 'eventType');
    assert.equal(actorId.personalData, true, 'actorId deveria vir marcado como dado pessoal');
    assert.equal(eventType.personalData, false);
    const pessoais = lista.filter((a) => a.personalData).map((a) => a.key);
    resultado.elo7 = { total: lista.length, pessoais: pessoais.length, exemplo: pessoais.slice(0, 4) };
    say(`  ok   elo 7 — catálogo com ${lista.length} atributos, ${pessoais.length} marcados como dado pessoal`);

    // Papéis: Viewer descreve e lê capacidades; simular continua sendo de Admin.
    const leitor = cred('leitor', 'leitor');
    await request('GET', '/main/ruleDslCapabilities()', undefined, 200, { auth: leitor });
    await request('POST', '/main/describeRuleDefinition', { definition: JSON.stringify(ARVORE) }, 200, { auth: leitor });
    await request('POST', '/main/dryRunRule', { definition: JSON.stringify(ARVORE) }, 403, { auth: leitor });
    say('  ok   papéis — Viewer descreve e lê capacidades; dryRunRule devolve 403 para Viewer');

    say(`CONTRATO_HANA_RESULT=${JSON.stringify({ database: db.kind, tenant, ...resultado })}`);
    say('OK — contrato servido, diagnóstico e recusa de revert observados por HTTP no HANA real.');
  } finally {
    await cleanup();
    say('  (limpeza concluída)');
  }

  await new Promise((resolve) => server.close(resolve));
  await db.disconnect();
  process.exit(0);
})().catch(async (error) => {
  say('FALHA — ' + (error.stack || error.message));
  if (server) server.close();
  if (db) await db.disconnect().catch(() => {});
  process.exit(1);
});
