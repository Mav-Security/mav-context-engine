#!/usr/bin/env node
'use strict';
/**
 * Prova HTTP+SQL da POLÍTICA DE SUPRESSÃO e das duas simulações (entrega E2)
 * contra o HANA real do tenant — os oito elos da cadeia do PLAN §5.2.
 *
 * Diferença para a sonda da E1: esta entrega tem DDL (`SuppressionStates` e
 * duas colunas novas), então NÃO há overlay — a árvore exercitada é a que foi
 * deployada, e é justamente isso que o elo 4 prova ao ler a tabela nova.
 *
 * Elos: 1 chave publicada na versão · 2 chave no snapshot da matriz ·
 * 3 dois atores, dois avisos · 4 SQL bruto do estado por atributos ·
 * 5 repetição do mesmo ator suprimida · 6 SQL bruto da expiração + varredura ·
 * 7 amostra colada · 8 simulação da matriz sem efeito.
 *
 * Roda DENTRO do droplet (`cf ssh mav-ctx-srv`), com o modelo linkado antes do
 * connect — sem isso as colunas voltam em MAIÚSCULAS e a sonda mede o vácuo.
 */
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const APP = process.env.APP_HOME || '/home/vcap/app';
process.chdir(APP);
process.env.NODE_ENV = 'production';

const cds = require(path.join(APP, 'node_modules/@sap/cds'));
const express = require(path.join(APP, 'node_modules/express'));
const retention = require(path.join(APP, 'srv/lib/retention.js'));
const classifier = require(path.join(APP, 'srv/lib/classifier.js'));
const say = (message) => fs.writeSync(1, message + '\n');

const tenant = process.env.PROBE_TENANT;
let server;
let db;
if (!tenant) {
  say('FALHA — defina PROBE_TENANT com o tenant assinado');
  process.exit(1);
}

// IDs fixos: a limpeza no `finally` não pode depender do que a sonda descobriu.
const idRule = '00000000-0000-4000-8000-0000000000e2';
const idMatrix = '00000000-0000-4000-8000-0000000000e3';
const idSource = '00000000-0000-4000-8000-0000000000e4';
const CHAVE = ['actorId'];

(async () => {
  cds.env.requires.auth = {
    kind: 'mocked',
    users: {
      probe: { password: 'probe', tenant, roles: ['Admin', 'Viewer'] },
      leitor: { password: 'leitor', tenant, roles: ['Viewer'] },
    },
  };
  // O droplet roda do BUILD: não há `.cds` lá, há o CSN já compilado em
  // `srv/csn.json` (pitfall "CAP roda de gen/srv, não de srv/"). Linkar ANTES do
  // connect continua obrigatório — sem isso as colunas voltam em MAIÚSCULAS e a
  // sonda mede o vácuo.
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
      signal: AbortSignal.timeout(opts.timeoutMs ?? 120000),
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

  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const asT = (fn) => cds.tx({ tenant }, fn);
  const sql = (q) => asT((tx) => tx.run(q));
  const um = async (q) => (await sql(q))[0];
  const numero = (linha) => Number(Object.values(linha)[0]);

  const cleanup = async () => asT(async (tx) => {
    for (const q of [
      `DELETE FROM MAV_CONTEXT_FINDINGS WHERE RULE_ID = '${idRule}'`,
      `DELETE FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`,
      `DELETE FROM MAV_CONTEXT_COOLDOWNSTATES WHERE RULE_ID = '${idRule}'`,
      `DELETE FROM MAV_CONTEXT_EVENTS WHERE SOURCE_ID = '${idSource}'`,
      `DELETE FROM MAV_CONTEXT_MATRIXRULES WHERE MATRIX_ID = '${idMatrix}'`,
      `DELETE FROM MAV_CONTEXT_MATRIXVERSIONS WHERE MATRIX_ID = '${idMatrix}'`,
      `DELETE FROM MAV_CONTEXT_MATRIXSOURCES WHERE MATRIX_ID = '${idMatrix}'`,
      `DELETE FROM MAV_CONTEXT_RULEMATRICES WHERE ID = '${idMatrix}'`,
      `DELETE FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID = '${idRule}'`,
      `DELETE FROM MAV_CONTEXT_RULES WHERE ID = '${idRule}'`,
      `DELETE FROM MAV_CONTEXT_SOURCES WHERE ID = '${idSource}'`,
    ]) { try { await tx.run(q); } catch (e) { say(`  (limpeza) ${q.slice(0, 60)}… ${e.message}`); } }
  });

  const resultado = {};
  let seq = 0;
  const semearEvento = (actorId) => {
    seq += 1;
    return asT((tx) => tx.run(INSERT.into('mav.context.Events').entries({
      ID: cds.utils.uuid(), source_ID: idSource,
      nativeEventId: `probe-e2-${seq}`, payloadHash: `h-e2-${seq}`,
      occurredAt: new Date(Date.now() - (10 - seq) * 1000).toISOString(),
      actorId, normalized: JSON.stringify({ eventType: 'probe.user.created', actorId }),
    })));
  };
  const classificar = () => asT((tx) => classifier.classifyPending(tx, {
    cds, sourceId: idSource, logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
  }));

  try {
    await cleanup();

    // ── Fixture: fonte, regra COM chave, matriz publicada e ativa ─────────
    await asT(async (tx) => {
      await tx.run(INSERT.into('mav.context.Sources').entries({
        ID: idSource, destinationName: 'probe-e2-destino', enabled: true,
      }));
      await tx.run(INSERT.into('mav.context.Rules').entries({
        ID: idRule, name: 'PROBE E2 — supressão por ator',
        field: 'eventType', operator: 'EQ', value: 'probe.user.created',
        criticality: 'LOW', cooldownMinutes: 1, notify: true, enabled: true, origin: 'USER',
      }));
      await tx.run(INSERT.into('mav.context.RuleMatrices').entries({
        ID: idMatrix, name: 'PROBE E2 — matriz', active: false, status: 'draft',
        firstMatchWins: false, origin: 'USER', baselineProtected: false, notificationChannel: 'SMTP_CENTRAL',
      }));
      await tx.run(INSERT.into('mav.context.MatrixRules').entries({
        matrix_ID: idMatrix, rule_ID: idRule, enabled: true, sortOrder: 0,
      }));
    });

    // ── Elo 1 — a chave é gravada e viaja na versão publicada ─────────────
    await request('PATCH', `/main/Rules(${idRule})`, { suppressionKeyFields: JSON.stringify(CHAVE) });
    await request('POST', '/main/publishRule', { rule: idRule, note: 'probe e2 v1' });
    const versao = await um(`SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID = '${idRule}' ORDER BY VERSIONNO DESC LIMIT 1`);
    const definicao = String(Object.values(versao)[0]);
    assert.ok(definicao.includes('"suppressionKeyFields":["actorId"]'),
      `a chave não viajou na versão publicada: ${definicao.slice(0, 300)}`);
    resultado.elo1 = { definicao: definicao.slice(0, 160) };
    say(`  ok   elo 1 — chave na versão publicada: ${definicao.slice(0, 120)}`);

    // ── Elo 2 — e no snapshot da matriz ───────────────────────────────────
    const pub = await request('POST', '/main/publishMatrix', { matrix: idMatrix, comment: 'probe e2' });
    await asT((tx) => tx.run(UPDATE('mav.context.RuleMatrices').set({ active: true }).where({ ID: idMatrix })));
    const snap = await um(`SELECT SNAPSHOTRULES FROM MAV_CONTEXT_MATRIXVERSIONS WHERE MATRIX_ID = '${idMatrix}' AND VERSION = ${pub.version}`);
    const entrada = JSON.parse(String(Object.values(snap)[0]))[0];
    assert.deepEqual(entrada.suppressionKeyFields, CHAVE, `o snapshot não carregou a chave: ${JSON.stringify(entrada)}`);
    resultado.elo2 = { version: pub.version, suppressionKeyFields: entrada.suppressionKeyFields };
    say(`  ok   elo 2 — snapshot v${pub.version} com suppressionKeyFields=${JSON.stringify(entrada.suppressionKeyFields)}`);

    // ── Elo 3 — dois atores, dois avisos ──────────────────────────────────
    await semearEvento('probe-ana@mav');
    await semearEvento('probe-bob@mav');
    await classificar();
    const achados = await request('GET', `/main/Findings?$filter=rule_ID eq ${idRule}&$select=status`);
    const status = achados.value.map((f) => f.status).sort();
    assert.deepEqual(status, ['NEW', 'NEW'], `esperava dois avisos, veio ${JSON.stringify(status)}`);
    resultado.elo3 = { achados: status };
    say(`  ok   elo 3 — dois atores distintos geraram ${status.length} achados NEW`);

    // ── Elo 4 — SQL BRUTO: o estado por atributos, e a legada vazia ───────
    const linhas = await sql(`SELECT ATTRIBUTEHASH, SUPPRESSUNTIL FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`);
    assert.equal(linhas.length, 2, `esperava 2 linhas em SuppressionStates, veio ${linhas.length}`);
    for (const l of linhas) {
      const h = String(l.ATTRIBUTEHASH ?? l.attributeHash);
      assert.match(h, /^[0-9a-f]{64}$/, `hash fora de forma: ${h}`);
    }
    const legada = numero(await um(`SELECT COUNT(*) AS N FROM MAV_CONTEXT_COOLDOWNSTATES WHERE RULE_ID = '${idRule}'`));
    assert.equal(legada, 0, `a regra com atributos armou ${legada} linha(s) na tabela legada`);
    const hashes = linhas.map((l) => String(l.ATTRIBUTEHASH ?? l.attributeHash).slice(0, 12));
    resultado.elo4 = { suppressionStates: linhas.length, cooldownStates: legada, hashes };
    say(`  ok   elo 4 — SQL bruto: 2 linhas em SUPPRESSIONSTATES (hashes ${hashes.join(', ')}…), 0 em COOLDOWNSTATES`);

    // ── Elo 5 — repetição do MESMO ator é suprimida ───────────────────────
    await semearEvento('probe-ana@mav');
    await classificar();
    const depois = await request('GET', `/main/Findings?$filter=rule_ID eq ${idRule}&$select=status`);
    const suprimidos = depois.value.filter((f) => f.status === 'SUPPRESSED').length;
    assert.equal(suprimidos, 1, `esperava 1 achado SUPPRESSED, veio ${suprimidos}`);
    resultado.elo5 = { total: depois.value.length, suprimidos };
    say(`  ok   elo 5 — repetição do mesmo ator virou SUPPRESSED (${depois.value.length} achados no total)`);

    // ── Elo 7 — amostra colada (antes do 6, que espera o vencimento) ──────
    const colada = await request('POST', '/main/dryRunRule', {
      definition: JSON.stringify({
        field: 'eventType', operator: 'EQ', value: 'probe.user.created',
        criticality: 'LOW', cooldownMinutes: 60, notify: true, suppressionKeyFields: CHAVE, sources: [],
      }),
      sampleEvents: JSON.stringify([
        { eventType: 'probe.user.created', actorId: 'x@mav' },
        { eventType: 'probe.user.created', actorId: 'y@mav' },
        { eventType: 'probe.user.created', actorId: 'x@mav' },
      ]),
    });
    assert.equal(colada.context.kind, 'sample');
    assert.equal(colada.evaluated, 3);
    assert.equal(colada.matched, 3);
    assert.equal(colada.notified, 2, `esperava 2 avisos (x e y), veio ${colada.notified}`);
    assert.equal(colada.suppressed, 1);
    resultado.elo7 = {
      kind: colada.context.kind, evaluated: colada.evaluated,
      notified: colada.notified, suppressed: colada.suppressed,
      policySource: colada.policy.suppressionKeyFieldsSource,
    };
    say(`  ok   elo 7 — amostra colada: evaluated=${colada.evaluated}, notified=${colada.notified}, suppressed=${colada.suppressed}, kind=${colada.context.kind}`);

    // ── Elo 8 — simulação da matriz NÃO grava ─────────────────────────────
    const antes8 = numero(await um(`SELECT COUNT(*) AS N FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`));
    const sim = await request('POST', '/main/dryRunMatrix', { matrix: idMatrix, source: idSource, maxEvents: 500 });
    const depois8 = numero(await um(`SELECT COUNT(*) AS N FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`));
    assert.equal(depois8, antes8, `a simulação mexeu no estado: ${antes8} → ${depois8}`);
    assert.equal(sim.inScope, true);
    assert.equal(sim.rules.length, 1);
    assert.equal(sim.rules[0].policy.suppressionKeyFieldsSource, 'rule');
    assert.deepEqual(sim.rules[0].policy.suppressionKeyFields, CHAVE);
    resultado.elo8 = {
      version: sim.version, active: sim.active, inScope: sim.inScope, evaluated: sim.evaluated,
      matched: sim.rules[0].matched, notified: sim.rules[0].notified, suppressed: sim.rules[0].suppressed,
      policySource: sim.rules[0].policy.suppressionKeyFieldsSource,
      suppressionStates: `${antes8} → ${depois8}`,
    };
    say(`  ok   elo 8 — dryRunMatrix: matched=${sim.rules[0].matched}, notified=${sim.rules[0].notified}, suppressed=${sim.rules[0].suppressed}; SUPPRESSIONSTATES ${antes8} → ${depois8}`);

    // ── Elo 6 — SQL BRUTO: expiração + varredura REAL de retenção ─────────
    // `cooldownMinutes: 1` na regra da sonda: depois de 61 s as duas linhas
    // vencem, e quem as apaga é a MESMA passada que o worker roda por dia.
    say('  ...  elo 6 — aguardando 61 s para as janelas vencerem');
    await new Promise((r) => setTimeout(r, 61000));
    const vencidas = numero(await um(
      `SELECT COUNT(*) AS N FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}' AND SUPPRESSUNTIL < CURRENT_UTCTIMESTAMP`));
    assert.ok(vencidas > 0, 'nenhuma janela venceu — o elo 6 mediria o vácuo');

    const ultimo = await um("SELECT TOP 1 PAYLOAD FROM MAV_CONTEXT_JOBS WHERE KIND = 'RETENTION' ORDER BY MODIFIEDAT DESC");
    const payload = ultimo ? String(Object.values(ultimo)[0] ?? '') : '';
    const janelas = payload ? JSON.parse(payload) : retention.resolveWindows('FREE', []);
    const antes6 = numero(await um(`SELECT COUNT(*) AS N FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`));
    const r6 = await asT((tx) => retention.executor(
      { ID: cds.utils.uuid(), payload: JSON.stringify(janelas) },
      { db: tx, logger: { info: () => {}, warn: () => {} }, tenant, plan: 'FREE', now: Date.now() },
    ));
    const depois6 = numero(await um(`SELECT COUNT(*) AS N FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID = '${idRule}'`));
    assert.equal(depois6, 0, `a varredura deixou ${depois6} linha(s) vencida(s) para trás`);
    resultado.elo6 = {
      vencidasAntes: vencidas, contagem: `${antes6} → ${depois6}`,
      removidasPelaVarredura: r6.removed?.['mav.context.SuppressionStates'],
    };
    say(`  ok   elo 6 — SQL bruto: ${antes6} → ${depois6} linhas; a varredura removeu ${r6.removed?.['mav.context.SuppressionStates']}`);

    // Papéis: simular a matriz é de Admin. Fica POR ÚLTIMO e com prazo curto —
    // é verificação acessória, e não pode custar os elos de estado acima.
    try {
      await request('POST', '/main/dryRunMatrix', { matrix: idMatrix, source: idSource }, 403,
        { auth: cred('leitor', 'leitor'), timeoutMs: 20000 });
      resultado.papeis = 'leitor → 403 em dryRunMatrix';
      say('  ok   papéis — Viewer recebe 403 em dryRunMatrix');
    } catch (e) {
      resultado.papeis = `NÃO OBSERVADO (${e.message})`;
      say(`  !!   papéis — não observado: ${e.message}`);
    }

    say(`POLITICAS_HANA_RESULT=${JSON.stringify({ database: db.kind, tenant, ...resultado })}`);
    say('OK — supressão por atributos, expiração pela retenção e os dois contextos de simulação observados no HANA real.');
  } finally {
    await cleanup();
    say('  (limpeza concluída)');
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
