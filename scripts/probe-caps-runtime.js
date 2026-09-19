#!/usr/bin/env node
'use strict';
/**
 * Prova, contra o SERVICE DEPLOYADO, que a forma do valor por operador (E3a)
 * chega servida ao tenant — e que ela coincide com o que a compilação exige.
 *
 * ── POR QUE UMA SONDA PRÓPRIA, E NÃO UM ELO NA DE POLÍTICAS ────────────────
 * A sonda da E2 (`probe-politicas-runtime.js`) monta oito elos sobre fixtures
 * que ela cria e apaga (regra, matriz, fonte, eventos). Este elo é READ-ONLY e
 * não depende de nenhuma delas: pendurá-lo lá o faria falhar junto com qualquer
 * fixture, e mexer numa sonda que pertence à entrega anterior é editar o
 * registro de uma medição já publicada. Aqui não se cria nem se apaga nada — não
 * há `cleanup` porque não há o que limpar.
 *
 * ── O QUE ELA PROVA, E O QUE NÃO PROVA ─────────────────────────────────────
 * Prova que o SERVIÇO DEPLOYADO devolve as três listas, que um `Viewer` as lê
 * (é ele quem vai consumi-las na tela) e que a declaração bate com o veredito do
 * compilador **no código deployado** — não no da máquina de quem builda.
 *
 * NÃO prova que o `.cds` declara os campos: medido em 2026-09-17, o CAP não poda
 * a resposta pelo tipo de retorno, então uma chave não declarada atravessa
 * igual. Quem guarda essa travessia é `node scripts/gen-openapi.js --check`, na
 * cadeia `npm run lint:docs`.
 *
 * Roda DENTRO do droplet (`cf ssh mav-ctx-srv`), com o modelo linkado antes do
 * connect — sem isso o CAP cai no adapter errado e a sonda mede o vácuo.
 */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const APP = process.env.APP_HOME || '/home/vcap/app';
process.chdir(APP);
process.env.NODE_ENV = 'production';

const cds = require(path.join(APP, 'node_modules/@sap/cds'));
const express = require(path.join(APP, 'node_modules/express'));
const say = (message) => fs.writeSync(1, message + '\n');

const tenant = process.env.PROBE_TENANT;
let server;
let db;
if (!tenant) {
  say('FALHA — defina PROBE_TENANT com o tenant assinado');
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
  // O droplet roda do BUILD: não há `.cds` lá, há o CSN compilado em
  // `srv/csn.json`. Linkar ANTES do connect é obrigatório.
  const modelo = path.join(APP, 'srv/csn.json');
  cds.model = cds.linked(cds.compile.for.nodejs(JSON.parse(fs.readFileSync(modelo, 'utf8'))));
  db = await cds.connect.to('db');
  assert.equal(db.kind, 'hana', 'o probe exige o adapter HANA vinculado');

  const app = express();
  await cds.serve('MainService').from(cds.model).with(path.join(APP, 'srv/service.js')).in(app);
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cred = (u, p) => 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

  const request = async (method, url, body, expected = 200, opts = {}) => {
    const response = await fetch(base + url, {
      method,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 60000),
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

  const resultado = {};

  try {
    // ── Elo caps-1 — as três listas chegam servidas, e com os valores certos ──
    const caps = await request('GET', '/main/ruleDslCapabilities()');
    assert.deepEqual(caps.noValueOperators, ['IS_SET', 'exists'],
      `noValueOperators veio ${JSON.stringify(caps.noValueOperators)}`);
    assert.deepEqual(caps.listValueOperators, ['IN_LIST', 'in', 'notIn'],
      `listValueOperators veio ${JSON.stringify(caps.listValueOperators)}`);
    assert.deepEqual(caps.numericOperators, ['gt', 'gte', 'lt', 'lte'],
      `numericOperators veio ${JSON.stringify(caps.numericOperators)}`);
    // O que já existia continua existindo — entrega aditiva.
    assert.equal(caps.treeOperators.length, 15);
    assert.equal(caps.v1Operators.length, 6);
    resultado.caps1 = {
      noValue: caps.noValueOperators.join(','),
      list: caps.listValueOperators.join(','),
      numeric: caps.numericOperators.join(','),
      tree: caps.treeOperators.length,
    };
    say(`  ok   elo caps-1 — servido: noValue=[${resultado.caps1.noValue}] list=[${resultado.caps1.list}] numeric=[${resultado.caps1.numeric}]`);

    // ── Elo caps-2 — Viewer lê: é ele quem consome isto na tela ───────────────
    const comoViewer = await request('GET', '/main/ruleDslCapabilities()', undefined, 200,
      { auth: cred('leitor', 'leitor') });
    assert.deepEqual(comoViewer.noValueOperators, caps.noValueOperators);
    assert.deepEqual(comoViewer.listValueOperators, caps.listValueOperators);
    assert.deepEqual(comoViewer.numericOperators, caps.numericOperators);
    resultado.caps2 = 'Viewer lê as três listas';
    say('  ok   elo caps-2 — Viewer lê as três listas (é o papel que abre a tela de autoria)');

    // ── Elo caps-3 — a declaração bate com o COMPILADOR DEPLOYADO ─────────────
    // O valor da sonda está aqui: não basta a lista chegar, ela tem de ser
    // verdadeira no código que está rodando. `describeRuleDefinition` compila a
    // definição pela mesma porta das escritas, então é ele quem responde.
    const descreve = (definition, esperaValida) => request('POST', '/main/describeRuleDefinition', { definition })
      .then((r) => {
        assert.equal(r.valid, esperaValida,
          `${definition} → valid=${r.valid} (esperado ${esperaValida}); errorDetail=${r.errorDetail}`);
        return r;
      });

    // Sem valor: os declarados aceitam, um não-declarado recusa.
    await descreve('{"when":{"field":"eventType","op":"exists"}}', true);
    await descreve('{"when":{"field":"eventType","op":"contains"}}', false);
    // Lista: o declarado exige array e recusa texto.
    await descreve('{"when":{"field":"eventType","op":"in","value":["a","b"]}}', true);
    await descreve('{"when":{"field":"eventType","op":"in","value":"a"}}', false);
    resultado.caps3 = 'declaração × compilador deployado: coincidem';
    say('  ok   elo caps-3 — a declaração coincide com o compilador DEPLOYADO (exists/contains, in com array/texto)');

    // ── Elo caps-4 — o resumo de IN_LIST v1 sobre ARRAY (o que a tela manda) ──
    // A coluna guarda string de JSON e a publicação converte para array; as duas
    // formas são válidas e produzem TEXTOS diferentes. Quem descreve pelas
    // colunas vivas tem de mandar array — senão a mesma regra ganha duas
    // condições. Este elo congela as duas saídas contra o servidor real.
    const comArray = await descreve(
      '{"field":"eventType","operator":"IN_LIST","value":["destination.created","destination.updated"]}', true);
    const comString = await descreve(
      '{"field":"eventType","operator":"IN_LIST","value":"[\\"destination.created\\",\\"destination.updated\\"]"}', true);
    assert.notEqual(comArray.summary, comString.summary,
      'as duas formas produziram o MESMO resumo — o elo perdeu o objeto de estudo');
    assert.ok(!comArray.summary.includes('\\"') && !comArray.summary.includes('["'),
      `o resumo do array saiu escapado: ${comArray.summary}`);
    resultado.caps4 = { array: comArray.summary, string: comString.summary };
    say(`  ok   elo caps-4 — IN_LIST v1: array → "${comArray.summary}" | string → "${comString.summary}"`);

    say(`CAPS_HANA_RESULT=${JSON.stringify({ database: db.kind, tenant, ...resultado })}`);
    say('OK — forma do valor por operador servida, lida por Viewer e coincidente com o compilador deployado.');
  } finally {
    // Nada a limpar: a sonda é read-only de ponta a ponta.
    say('  (sonda read-only — nada a limpar)');
  }

  await new Promise((resolve) => server.close(resolve));
  await db.disconnect();
  process.exit(0);
})().catch(async (error) => {
  say('FALHA — ' + (error.stack || error.message));
  try { if (server) server.close(); } catch { /* servidor já caído */ }
  if (db) await db.disconnect().catch(() => {});
  process.exit(1);
});
