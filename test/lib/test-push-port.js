#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-S4P-1..10 — porta PUSH (F4b) contra o MODELO REAL (cds.test, sqlite em
// memória) e contra o webhook REAL montado num express de verdade.
// Contrato 0/42/FAIL.
//
// O que cada bloco protege:
//   TC-S4P-1   caminho feliz: CloudEvent → 202 → job INGEST → Events → Finding.
//   TC-S4P-2   REPLAY do broker: 202 de novo e ZERO linha nova (a UNIQUE).
//   TC-S4P-3   origem inválida (segredo errado / fonte inexistente / disabled)
//              → recusa tipada e NENHUM job criado.
//   TC-S4P-4   malformado e lote acima do teto → 422/413, nenhum job.
//   TC-S4P-5   handshake do webhook (eco da origem).
//   TC-S4P-6   derivação canônica do `ce.type` + fallback distinguível.
//   TC-S4P-7   XOR de regime nas três formas (pull com tipo, push com
//              destination, tipo fora do registry).
//   TC-S4P-8   segredo: hash fora da projeção, claro só na action, rotação
//              invalida o anterior, comparação em tempo constante.
//   TC-S4P-9   registries: IMPLEMENTED = READERS ∪ PUSH_TYPES, PROBES em
//              paridade, e o pipeline do pull INTOCADO por esta entrega.
//   TC-S4P-10  TC-CTX-23: nenhuma requisição de saída no caminho push.
//
// Mutações que a bateria discrimina (reverter após cada):
//   M1 `===` no lugar do timingSafeEqual                → TC-S4P-8
//   M2 remover o isUniqueViolation do executor           → TC-S4P-2
//   M3 comentar o register('INGEST')                     → TC-S4P-1
//   M4 fallback do ce.type virar tipo inventado          → TC-S4P-6
//   M5 aceitar connectorType fora de PUSH_TYPES          → TC-S4P-7
//   M6 devolver pushCredentialHash na projeção           → TC-S4P-8
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert');
const express = require('express');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const push = require('../../srv/connectors/push.js');
// `ingest.js` NÃO é importado aqui de propósito: o despacho do job é pelo
// REGISTRY do worker (ver `rodarJob`), que é o caminho da produção.
const { MAPPERS } = require('../../srv/connectors/normalize.js');
const { deriveS4EventType, S4_FALLBACK } = require('../../srv/connectors/adapters/S4_EVENTS/normalize.js');
const { READERS } = require('../../srv/connectors/readers.js');
const check = require('../../srv/connectors/check.js');
const { publishMatrixVersion } = require('../../srv/lib/pack-sync.js');

let failures = 0;
let passed = 0;
async function it(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}
const silent = { info: () => {}, warn: () => {}, error: () => {} };

const CE_VALIDO = (id = 'ce-1') => ({
  specversion: '1.0',
  id,
  source: '/sap/s4/T01',
  type: 'sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1',
  time: '2026-08-19T10:00:00Z',
  data: { key: 'BP-4711' },
});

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

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const S = 'mav.context.Sources', E = 'mav.context.Events', F = 'mav.context.Findings';
  const J = 'mav.context.Jobs', R = 'mav.context.Rules', RV = 'mav.context.RuleVersions';
  const RM = 'mav.context.RuleMatrices', MR = 'mav.context.MatrixRules', MV = 'mav.context.MatrixVersions';
  const C = 'mav.context.CooldownStates';

  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const codeOf = (e) => e?.code || e?.message || String(e);

  // ── Webhook REAL num express REAL ─────────────────────────────────────
  // Sem plataforma local o `listActiveTenants` devolveria [] — o subdomínio é
  // injetado, e TUDO o mais (parser, auth, validação, enfileiramento) é o
  // código de produção.
  const app = express();
  push.mountEmWebhook(app, {
    listTenants: async () => [{ tenantId: 't1', subdomain: 'sub' }],
    tx: (_tenant, fn) => fn(db),
    logger: silent,
  });
  const server = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  const base = `http://localhost:${server.address().port}`;

  const call = (method, p, { headers = {}, json } = {}) => new Promise((res) => {
    const body = json === undefined ? null : JSON.stringify(json);
    const u = new URL(base + p);
    const h = { ...headers };
    if (body) { h['content-type'] = 'application/cloudevents+json'; h['content-length'] = Buffer.byteLength(body); }
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method, headers: h }, (r) => {
      let b = ''; r.on('data', (c) => (b += c));
      r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch { /* corpo vazio */ } res({ status: r.statusCode, headers: r.headers, json: j, raw: b }); });
    });
    req.on('error', (e) => res({ status: 0, raw: e.message, headers: {} }));
    if (body) req.write(body);
    req.end();
  });

  async function clear() {
    for (const e of [F, C, E, J, RV, MV, MR, R, RM, S]) await db.run(DELETE.from(e));
  }

  /** Fonte PUSH com credencial emitida — devolve o id e o segredo em claro. */
  async function seedPushSource({ enabled = true, type = 'S4_EVENTS' } = {}) {
    const ID = cds.utils.uuid();
    const { secret, stored } = push.generatePushCredential();
    await db.run(INSERT.into(S).entries({ ID, connectorType: type, enabled, pushCredentialHash: stored }));
    return { ID, secret };
  }

  async function seedRuleAndMatrix(value = 'businesspartner.created') {
    const ruleId = cds.utils.uuid();
    const def = { field: 'eventType', operator: 'EQ', value, criticality: 'HIGH', cooldownMinutes: 0, notify: true, sources: [] };
    await db.run(INSERT.into(R).entries({ ID: ruleId, name: `r-${ruleId.slice(0, 6)}`, ...def, origin: 'USER', currentVersionNo: 1, enabled: true }));
    await db.run(INSERT.into(RV).entries({ rule_ID: ruleId, versionNo: 1, definition: JSON.stringify(def), publishedAt: new Date().toISOString(), publishedBy: 'teste', origin: 'USER' }));
    const matrixId = cds.utils.uuid();
    await db.run(INSERT.into(RM).entries({ ID: matrixId, name: `m-${matrixId.slice(0, 8)}`, active: false, status: 'draft', firstMatchWins: false, origin: 'USER', baselineProtected: false, notificationChannel: 'SMTP_CENTRAL' }));
    await db.run(INSERT.into(MR).entries({ matrix_ID: matrixId, rule_ID: ruleId, enabled: true, sortOrder: 0 }));
    await publishMatrixVersion(db, cds, matrixId, { publishedBy: 'teste', comment: null, now: new Date().toISOString() });
    await db.run(UPDATE(RM).set({ active: true, activeChangedBy: 'teste', activeChangedAt: new Date().toISOString() }).where({ ID: matrixId }));
    return { ruleId, matrixId };
  }

  // O job entregue ao executor vem do `claim` da fila, que projeta
  // `source_ID → source` (srv/lib/job-queue.js). Reproduzir esse mapeamento
  // aqui é o que faz o teste exercitar o MESMO contrato da produção — ler a
  // linha crua daria um `job.source` undefined que só o teste veria.
  const jobs = async () => (await db.run(
    SELECT.from(J).columns('ID', 'kind', 'status', 'payload', 'source_ID').where({ kind: 'INGEST' })
  )).map((j) => ({ ...j, source: j.source_ID ?? null }));
  const eventos = (src) => db.run(SELECT.from(E).columns('ID', 'nativeEventId', 'normalized', 'classifiedAt').where({ source_ID: src }));

  // O job é despachado pelo REGISTRY, como no worker — nunca por
  // `ingest.executor` direto. Chamar o módulo à mão provaria o mecanismo e não
  // a LIGAÇÃO: comentar o `register('INGEST')` deixaria a bateria verde com a
  // fila sem dono (medido: a mutação M3 não discriminava antes desta mudança).
  const executors = require('../../srv/worker/executors.js');
  const { registerAll } = require('../../srv/connectors/index.js');
  executors._reset();
  registerAll();
  const rodarJob = async (job) => {
    const exec = executors.get('INGEST');
    assert.strictEqual(typeof exec, 'function', "nenhum executor registrado para 'INGEST' — job ficaria QUEUED sem dono");
    return exec(job, { db, logger: silent });
  };

  // ══════════════════════════════════════════════════════════════════════
  await it('TC-S4P-1: CloudEvent válido → 202 → job INGEST → Events → Finding [M3]', async () => {
    await clear();
    const { ruleId } = await seedRuleAndMatrix();
    const { ID, secret } = await seedPushSource();

    const r = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Bearer ${secret}` }, json: CE_VALIDO() });
    assert.strictEqual(r.status, 202, `status ${r.status} ${r.raw}`);
    assert.strictEqual(r.json.accepted, 1);

    const js = await jobs();
    assert.strictEqual(js.length, 1, `${js.length} job(s) INGEST`);
    assert.strictEqual(js[0].status, 'QUEUED');

    await rodarJob(js[0]);
    const evs = await eventos(ID);
    assert.strictEqual(evs.length, 1, `${evs.length} evento(s)`);
    assert.strictEqual(evs[0].nativeEventId, 'ce-1', 'a identidade não veio do ce.id');
    assert.strictEqual(JSON.parse(evs[0].normalized).eventType, 'businesspartner.created');
    assert.ok(evs[0].classifiedAt, 'evento não classificado');
    const fs2 = await db.run(SELECT.from(F).columns('ID', 'status').where({ rule_ID: ruleId }));
    assert.strictEqual(fs2.length, 1, `${fs2.length} finding(s)`);
  });

  await it('TC-S4P-2: replay do broker → 202 e ZERO linha nova [M2]', async () => {
    await clear();
    await seedRuleAndMatrix();
    const { ID, secret } = await seedPushSource();
    const enviar = () => call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Bearer ${secret}` }, json: CE_VALIDO('ce-replay') });

    await enviar();
    const [j1] = await jobs();
    await rodarJob(j1);
    assert.strictEqual((await eventos(ID)).length, 1);

    const r2 = await enviar();                       // o broker reentrega
    assert.strictEqual(r2.status, 202, 'reentrega recusada — o broker ficaria em loop');
    const js = await jobs();
    await rodarJob(js[js.length - 1]);
    assert.strictEqual((await eventos(ID)).length, 1, 'o replay duplicou o evento');
  });

  await it('TC-S4P-3: origem inválida → recusa tipada e NENHUM job', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();

    const errado = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: 'Bearer segredo-errado' }, json: CE_VALIDO() });
    assert.strictEqual(errado.status, 401, `segredo errado devolveu ${errado.status}`);
    assert.ok(errado.json?.error?.code, 'recusa sem envelope tipado');

    const semHeader = await call('POST', `/ingest/em/sub/${ID}`, { json: CE_VALIDO() });
    assert.strictEqual(semHeader.status, 401, 'sem credencial devolveu ' + semHeader.status);

    const inexistente = await call('POST', `/ingest/em/sub/${cds.utils.uuid()}`, { headers: { authorization: `Bearer ${secret}` }, json: CE_VALIDO() });
    assert.strictEqual(inexistente.status, 404);

    await db.run(UPDATE(S).set({ enabled: false }).where({ ID }));
    const off = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Bearer ${secret}` }, json: CE_VALIDO() });
    assert.strictEqual(off.status, 409, `fonte desabilitada devolveu ${off.status}`);

    assert.strictEqual((await jobs()).length, 0, 'recusa criou job — o pipeline andaria sem origem provada');
  });

  await it('TC-S4P-4: CloudEvent malformado → 422; lote acima do teto → 413', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();
    const auth = { authorization: `Bearer ${secret}` };

    for (const [nome, ce] of [
      ['sem id', { specversion: '1.0', source: '/s', type: 't.x.y.Created.v1' }],
      ['sem type', { specversion: '1.0', id: 'a', source: '/s' }],
      ['specversion 0.3', { specversion: '0.3', id: 'a', source: '/s', type: 't' }],
      ['source fora do padrão', { specversion: '1.0', id: 'a', source: 'x'.repeat(300), type: 't' }],
    ]) {
      const r = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: ce });
      assert.strictEqual(r.status, 422, `'${nome}' devolveu ${r.status}`);
    }

    const lote = Array.from({ length: 101 }, (_, i) => CE_VALIDO(`b-${i}`));
    const r = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: lote });
    assert.strictEqual(r.status, 413, `lote de 101 devolveu ${r.status}`);

    assert.strictEqual((await jobs()).length, 0, 'payload inválido criou job');
  });

  await it('TC-INS-11: porta push recusa `time` ausente/ilegível SÍNCRONA (422, nenhum job) — e continua aceitando o válido', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();
    const auth = { authorization: `Bearer ${secret}` };

    const semTime = CE_VALIDO('sem-time');
    delete semTime.time;
    for (const [nome, ce] of [['sem time', semTime], ['time ilegível', { ...CE_VALIDO('ilegivel'), time: 'ontem' }]]) {
      const r = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: ce });
      assert.strictEqual(r.status, 422, `'${nome}' devolveu ${r.status}`);
      const corpo = r.json;   // `call` resolve { status, headers, json, raw }
      assert.strictEqual(corpo?.error?.code, 'ingest_event_time_missing', `'${nome}': código '${corpo?.error?.code}'`);
      assert.ok(String(corpo?.error?.message).includes("'S4_EVENTS'"), `'${nome}': a mensagem não nomeia o conector`);
    }
    // Síncrona é o ponto: enfileirar para o executor falhar depois seria um 202
    // mentindo ao broker, que daria o evento por aceito.
    assert.strictEqual((await jobs()).length, 0, 'CloudEvent sem instante criou job — a recusa não foi síncrona');

    // O outro sentido, sem o qual a guarda paranoica passaria: com instante, a
    // porta continua aceitando.
    const ok = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: CE_VALIDO('com-time') });
    assert.strictEqual(ok.status, 202, `CloudEvent válido devolveu ${ok.status}`);
    assert.strictEqual((await jobs()).length, 1, 'o válido não enfileirou');
  });

  await it('TC-S4P-5: handshake do webhook ecoa a origem', async () => {
    const r = await call('OPTIONS', '/ingest/em/sub/qualquer', { headers: { 'WebHook-Request-Origin': 'eventmesh.sap.com' } });
    assert.strictEqual(r.status, 200, `handshake devolveu ${r.status}`);
    assert.strictEqual(r.headers['webhook-allowed-origin'], 'eventmesh.sap.com', 'origem não ecoada — o broker não ativa a subscription');
  });

  await it('TC-S4P-6: derivação canônica do ce.type + fallback distinguível [M4]', async () => {
    assert.strictEqual(deriveS4EventType('sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1'), 'businesspartner.created');
    assert.strictEqual(deriveS4EventType('sap.s4.beh.salesorder.v1.SalesOrder.Changed.v1'), 'salesorder.updated');
    assert.strictEqual(deriveS4EventType('sap.s4.beh.purchaseorder.v1.PurchaseOrder.Deleted.v1'), 'purchaseorder.deleted');
    // Fora do padrão cai num tipo FIXO e reconhecível — nunca num tipo
    // fabricado a partir do texto cru, que casaria regra por acidente.
    for (const lixo of ['', 'lixo', 'sap.qualquer.coisa', 'a.b.c.d.Explodiu.v9']) {
      assert.strictEqual(deriveS4EventType(lixo), S4_FALLBACK, `'${lixo}' não caiu no fallback`);
    }
    const linha = MAPPERS.S4_EVENTS(CE_VALIDO('x'));
    assert.strictEqual(linha.nativeEventId, 'x');
    assert.strictEqual(linha.occurredAt, '2026-08-19T10:00:00.000Z');
    // Sem `ce.time` o evento não tem onde existir no tempo: o mapper RECUSA com
    // `ingest_event_time_missing` (422), em vez de carimbar a época. É a segunda
    // linha da mesma regra que a porta aplica síncrona (TC-INS-11) — e o motivo
    // está medido: ~3,8 mil eventos do DEV, zero na época (2026-09-21).
    assert.throws(
      () => MAPPERS.S4_EVENTS({ specversion: '1.0', id: 'y', source: '/s', type: 'sap.s4.beh.x.v1.X.Created.v1' }),
      (e) => e.code === 'ingest_event_time_missing' && e.status === 422,
      'CloudEvent sem instante deixou de ser recusado pelo mapper'
    );
    assert.strictEqual(MAPPERS.S4_EVENTS(CE_VALIDO('x')).payloadHash, linha.payloadHash, 'payloadHash instável');
  });

  await it('TC-S4P-7: XOR de regime — pull sem destination, push com destination, tipo fora do registry [M5]', async () => {
    await clear();
    const Sources = 'MainService.Sources';

    // (a) pull continua exigindo destination
    let e1 = null;
    try { await as((tx) => tx.run(INSERT.into(Sources).entries({ scanEveryMinutes: 60 }))); } catch (e) { e1 = e; }
    assert.ok(e1, 'pull sem destination foi aceito');
    assert.match(codeOf(e1), /field_required/, `code ${codeOf(e1)}`);

    // (b) push COM destination é contradição
    let e2 = null;
    try {
      await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'd-x', connectorType: 'S4_EVENTS' })));
    } catch (e) { e2 = e; }
    assert.ok(e2, 'fonte com destination E connectorType foi aceita — duas identidades de conector');
    assert.match(codeOf(e2), /field_invalid_value/, `code ${codeOf(e2)}`);

    // (c) tipo fora do registry
    let e3 = null;
    try { await as((tx) => tx.run(INSERT.into(Sources).entries({ connectorType: 'INVENTADO' }))); } catch (e) { e3 = e; }
    assert.ok(e3, 'connectorType fora do registry foi aceito');
    assert.match(codeOf(e3), /connector_not_available/, `code ${codeOf(e3)}`);

    // (d) push legítimo passa
    const ok = await as((tx) => tx.run(INSERT.into(Sources).entries({ ID: cds.utils.uuid(), connectorType: 'S4_EVENTS' })));
    assert.ok(ok, 'fonte push legítima foi recusada');
  });

  await it('TC-S4P-8: segredo — fora da projeção, claro só na action, rotação invalida, compare em tempo constante [M1][M6]', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();

    // (a) o hash não é legível pela API
    const [linha] = await as((tx) => tx.run(SELECT.from('MainService.Sources').where({ ID })));
    assert.ok(linha, 'fonte não encontrada na projeção');
    assert.strictEqual(linha.pushCredentialHash, undefined, 'o hash do segredo VAZOU na projeção');

    // (b) a action devolve o claro UMA vez e rotaciona
    const res = await as((tx) => tx.send('regeneratePushCredential', { source: ID }));
    assert.ok(res.secret && res.secret.length >= 32, 'action não devolveu segredo');
    assert.notStrictEqual(res.secret, secret, 'rotação devolveu o mesmo segredo');
    const antigo = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Bearer ${secret}` }, json: CE_VALIDO() });
    assert.strictEqual(antigo.status, 401, 'o segredo ANTIGO continuou valendo depois da rotação');
    const novo = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Bearer ${res.secret}` }, json: CE_VALIDO('ce-rot') });
    assert.strictEqual(novo.status, 202, 'o segredo NOVO não foi aceito');

    // (c) a comparação é sobre hash e em tempo constante — nunca `===` do claro
    const { secret: s2, stored } = push.generatePushCredential();
    assert.ok(push.credentialMatches(s2, stored));
    assert.ok(!push.credentialMatches(s2 + 'x', stored));
    assert.ok(!push.credentialMatches('', stored));
    assert.ok(!stored.includes(s2), 'o segredo em claro está dentro do valor persistido');
    const fonte = fs.readFileSync(path.join(ROOT, 'srv/connectors/push.js'), 'utf8');
    assert.match(fonte, /timingSafeEqual/, 'a comparação de segredo deixou de ser em tempo constante');

    // (d) Basic é aceito com o MESMO segredo (o cockpit do broker pode oferecer só ele)
    const basic = Buffer.from(`webhook:${res.secret}`).toString('base64');
    const viaBasic = await call('POST', `/ingest/em/sub/${ID}`, { headers: { authorization: `Basic ${basic}` }, json: CE_VALIDO('ce-basic') });
    assert.strictEqual(viaBasic.status, 202, 'Basic com o segredo correto foi recusado');
  });

  await it('TC-S4P-9: registries por regime e pipeline do pull INTOCADO', async () => {
    const { IMPLEMENTED_CONNECTOR_TYPES } = require('../../srv/connectors/index.js');
    const uniao = [...new Set([...Object.keys(READERS), ...Object.keys(push.PUSH_TYPES)])].sort();
    assert.deepStrictEqual([...IMPLEMENTED_CONNECTOR_TYPES].sort(), uniao, 'IMPLEMENTED não é a união dos regimes');
    assert.deepStrictEqual(Object.keys(check.PROBES).sort(), uniao, 'PROBES fora de paridade');
    assert.ok(Object.keys(MAPPERS).includes('S4_EVENTS'), 'mapper push ausente');
    // A promessa do PLAN (P6) era "fonte nova não toca o pipeline", e o
    // runtime a corrigiu: acrescentar um REGIME toca o agendador do outro
    // exatamente uma vez, para ele saber quais fontes são suas. `digest` e
    // `loop` continuam fora do caminho push — o que se prova aqui é que a
    // exceção é **essa** e não virou porta aberta.
    //
    // A medida é o ACOPLAMENTO, não o `git diff HEAD`. O diff da working tree
    // carrega toda entrega não commitada do repositório, então qualquer uma que
    // tocasse `loop.js` derrubava este caso mesmo sem relação nenhuma com a
    // porta push — foi o que aconteceu quando a fronteira de transação do
    // worker mudou (A4). "Quem edita o arquivo" não é mensurável; "quem depende
    // dele" é, e é o que a extensibilidade de fato promete.
    for (const arquivo of ['srv/connectors/push.js', 'srv/connectors/ingest.js']) {
      const src = fs.readFileSync(path.join(ROOT, arquivo), 'utf8');
      assert.ok(!/worker\/loop|notify\/digest/.test(src),
        `${arquivo} passou a depender do pipeline do pull ou do digest — a extensibilidade não se sustentou`);
    }
  });

  await it('TC-S4P-11: o agendador do PULL ignora fonte push [M7]', async () => {
    await clear();
    const scan = require('../../srv/connectors/scan.js');
    const { ID: push1 } = await seedPushSource();
    const pull1 = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID: pull1, destinationName: 'd-pull-1', enabled: true }));

    const enfileirados = [];
    const out = await scan.recovery(db, { logger: silent, now: Date.now() }, {
      enqueue: async (_db, job) => { enfileirados.push(job.source); return { ID: cds.utils.uuid() }; },
    });

    // Sem o filtro de regime, o recovery enfileira SCAN para a fonte push e o
    // job falha para sempre com `Destination 'null' does not exist` — medido
    // no DEV antes da correção.
    assert.ok(enfileirados.includes(pull1), 'o recovery deixou de alcançar a fonte PULL');
    assert.ok(!enfileirados.includes(push1), 'o recovery enfileirou SCAN para fonte PUSH (job em retry eterno)');
    assert.strictEqual(out.sources, 1, `o recovery avaliou ${out.sources} fonte(s) — deveria ver só a pull`);
  });

  await it('TC-AJ-PSH-1: o leitor da plataforma é UM por processo, não um por chamada (A8)', async () => {
    // `srv/service.js` enuncia a regra — "um cliente hdb por processo, nunca um
    // por requisição" — e é o próprio repositório que a descumpre em dois
    // pontos: o resolvedor de tenants da porta push e o `defaultDeps` do job
    // ARCHIVE constroem um leitor por CHAMADA. Cada construção é um cliente
    // `hdb` que ninguém fecha (o único `close()` vive no shutdown do worker).
    const caminhoReader = require.resolve('../../srv/lib/platform-reader.js');
    const caminhoArchive = require.resolve('../../srv/connectors/archive.js');
    const readerOriginal = require.cache[caminhoReader];
    const archiveOriginal = require.cache[caminhoArchive];

    let construidos = 0;
    const falso = {
      createPlatformReader: () => {
        construidos++;
        return {
          listTenantSettings: async () => [],
          listActiveTenants: async () => [],
          isAvailable: () => true,
          close() {},
        };
      },
    };

    try {
      require.cache[caminhoReader] = { id: caminhoReader, filename: caminhoReader, loaded: true, exports: falso };
      delete require.cache[caminhoArchive];
      const archiveFresco = require('../../srv/connectors/archive.js');

      construidos = 0;
      for (let i = 0; i < 3; i++) await archiveFresco.defaultDeps.listTenantSettings('t1');

      assert.strictEqual(construidos, 1,
        `${construidos} leitor(es) construído(s) para 3 jobs ARCHIVE — um cliente hdb por job, contra a regra do próprio repositório`);
    } finally {
      if (readerOriginal) require.cache[caminhoReader] = readerOriginal; else delete require.cache[caminhoReader];
      if (archiveOriginal) require.cache[caminhoArchive] = archiveOriginal; else delete require.cache[caminhoArchive];
    }
  });

  await it('TC-AJ-PSH-5: fonte push SEM credencial emitida → 401 tipado, nunca 500 (A82)', async () => {
    // As duas guardas (`credentialMatches` recusa não-string e o handler exige
    // `source.pushCredentialHash`) existem e estão certas — o que faltava era
    // quem as acusasse: a mutação que remove as duas sobrevivia à suíte inteira.
    await clear();
    const ID = cds.utils.uuid();
    await db.run(INSERT.into(S).entries({ ID, connectorType: 'S4_EVENTS', enabled: true, pushCredentialHash: null }));

    const r = await call('POST', `/ingest/em/sub/${ID}`, {
      headers: { authorization: 'Bearer qualquer-segredo' }, json: CE_VALIDO('ce-sem-hash'),
    });

    assert.strictEqual(r.status, 401, `esperava 401 tipado, veio ${r.status} ${r.raw}`);
    assert.ok(r.json?.error?.code || r.json?.code, 'a recusa saiu sem código tipado');
    assert.strictEqual((await jobs()).length, 0, 'fonte sem credencial enfileirou trabalho');

    // E sem credencial NENHUMA no cabeçalho, o desfecho é o mesmo.
    const semHeader = await call('POST', `/ingest/em/sub/${ID}`, { json: CE_VALIDO('ce-sem-header') });
    assert.strictEqual(semHeader.status, 401, `sem authorization veio ${semHeader.status} — 500 aqui é defeito exposto ao broker`);
  });

  await it('TC-AJ-PSH-2: commit que rejeita → 5xx e nenhum job sobrevivente, nunca 202 (A13+A20)', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();

    // Porta montada com transação REAL cujo commit rejeita depois do callback.
    // O dublê `tx: (_t, fn) => fn(db)` das demais suítes é autocommit: nele o
    // commit não tem como falhar, e por isso a bancada nunca acusou o 202
    // escrito de dentro da transação.
    const appFalho = express();
    push.mountEmWebhook(appFalho, {
      listTenants: async () => [{ tenantId: 't1', subdomain: 'sub' }],
      tx: (_tenant, fn) => cds.tx(async (tx) => {
        await fn(tx);   // o callback conclui — o que falha é o COMMIT, depois dele
        throw new Error('commit rejeitado pelo banco');
      }),
      logger: silent,
    });
    const srvFalho = await new Promise((res) => { const s = appFalho.listen(0, () => res(s)); });
    try {
      const porta = srvFalho.address().port;
      const r = await new Promise((res) => {
        const body = JSON.stringify(CE_VALIDO('ce-commit-falho'));
        const req = http.request({
          hostname: 'localhost', port: porta, path: `/ingest/em/sub/${ID}`, method: 'POST',
          headers: {
            authorization: `Bearer ${secret}`,
            'content-type': 'application/cloudevents+json',
            'content-length': Buffer.byteLength(body),
          },
        }, (resp) => { let b = ''; resp.on('data', (c) => (b += c)); resp.on('end', () => res({ status: resp.statusCode, raw: b })); });
        req.on('error', (e) => res({ status: 0, raw: e.message }));
        req.write(body); req.end();
      });

      assert.ok(r.status >= 500, `commit que falha tem de virar 5xx para o broker REENTREGAR — veio ${r.status} ${r.raw}`);
      assert.notStrictEqual(r.status, 202, 'o 202 saiu antes do commit: o broker dá o evento por entregue e nunca reentrega');
      assert.strictEqual((await jobs()).length, 0, 'job INGEST sobreviveu a uma transação que fez rollback');
    } finally {
      srvFalho.close();
    }
  });

  await it('TC-S4P-10: TC-CTX-23 — nenhuma requisição de saída no caminho push', async () => {
    for (const f of ['srv/connectors/push.js', 'srv/connectors/ingest.js']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      assert.ok(!/executeHttpRequest|axios|node-fetch|\bfetch\s*\(/.test(src), `${f} abre conexão de saída`);
      assert.ok(!/method:\s*['"](POST|PUT|PATCH|DELETE)/i.test(src), `${f} declara método de escrita HTTP`);
      assert.ok(!/getDestination/.test(src), `${f} resolve destination — o push não conecta em lugar nenhum`);
    }
  });

  server.close();
  say('');
  say(failures === 0 ? `OK — ${passed} caso(s), nenhum falhou.` : `FALHOU — ${failures} de ${passed + failures} caso(s).`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
