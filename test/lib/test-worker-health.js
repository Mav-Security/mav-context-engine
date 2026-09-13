#!/usr/bin/env node
'use strict';

// TC-OBS-3/4/5 — `GET /health` do worker: processo vivo × loop vivo (PLAN E2).
//
// O que esta suíte protege, e por que cada caso existe:
//
//   a) O CHECK PASSA A TER CONSEQUÊNCIA. Com `health-check-type: http` no
//      `mta.yaml`, 503 persistente faz o CF REINICIAR o worker. Isso cura o
//      modo de falha real (hang assíncrono, que o check `process` nunca vê) e,
//      pelo mesmo mecanismo, transforma qualquer erro de régua em crash-loop.
//      Os três casos abaixo são a régua inteira; se algum deixar de ser
//      discriminador, o risco não é "teste fraco" — é derrubar produção sozinho.
//
//   b) PAUSA NÃO É FALHA (P6). `WORKER_ENABLED=false` é kill-switch operacional
//      deliberado: precisa responder 200 mesmo com o loop parado HÁ HORAS.
//      Trocar essa ordem de precedência (stall antes de paused) faz o
//      kill-switch virar crash-loop — TC-OBS-5 existe exatamente para isso.
//
//   c) O PAYLOAD É PÚBLICO O SUFICIENTE PARA VAZAR (R5). `lastError` de job e
//      payloads carregam dado de tenant; o contrato é contagens/idades/config.
//      O caso do payload assere a AUSÊNCIA — asserção negativa porque o defeito
//      aqui é acrescentar, não remover.
//
// Node puro: sem banco e sem BTP — `getState` entra por injeção e a porta é
// efêmera (`port: 0`), então a suíte roda em paralelo com qualquer outra.

const assert = require('node:assert');
const http = require('node:http');
const { createHealthServer, stallMs } = require('../../srv/worker/health.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const silent = { info: () => {}, warn: () => {}, error: () => {} };

/** GET simples devolvendo `{status, body}` — sem dependência externa. */
function get(port, path = '/health', method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method }, (res) => {
      let d = '';
      res.on('data', (c) => { d += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', reject);
    req.end();
  });
}

/** Estado no shape que o `index.js` publica via `getState()`. */
function stateOf(over = {}) {
  return {
    enabled: true,
    pollIntervalMs: 5000,
    owner: 'local:0:123:abcd',
    platformBinding: true,
    inFlight: 0,
    bootAt: Date.now() - 60000,
    lastTickAt: Date.now(),
    lastBeatAt: Date.now(),
    lastReapAt: null,
    lastTelemetry: null,
    cycle: 7,
    ...over,
  };
}

/** Sobe o server, roda `fn(port)` e garante o fecho mesmo em falha. */
async function withServer(state, fn) {
  const h = await createHealthServer({ port: 0, getState: () => state, logger: silent });
  try { return await fn(h.port, h); } finally { await h.close(); }
}

(async () => {
  await it('TC-OBS-3: loop tickando → 200 ok; rota/método desconhecidos → 404', async () => {
    await withServer(stateOf(), async (port) => {
      const r = await get(port);
      assert.strictEqual(r.status, 200);
      const b = JSON.parse(r.body);
      assert.strictEqual(b.status, 'ok');
      assert.strictEqual(typeof b.lastTickAgeMs, 'number', 'a idade do último tick é o dado que prova o loop');
      assert.strictEqual(b.cycle, 7, 'o contador de ciclos vem do state — 0 fixo denunciaria contador não migrado');
      assert.strictEqual(b.platformBinding, 'ok');

      assert.strictEqual((await get(port, '/outra')).status, 404, 'rota desconhecida não pode responder saúde');
      assert.strictEqual((await get(port, '/health', 'POST')).status, 404, 'health é somente GET');
    });
  });

  await it('TC-OBS-4: loop parado além da régua → 503 stalled', async () => {
    // `stallMs` é FUNÇÃO da cadência (não constante): com poll de 5 s a régua é
    // o piso de 120 s; 1 ms além dela é o limiar exato.
    assert.strictEqual(stallMs(5000), 120000, 'piso da régua mudou — R1 depende dele');
    assert.strictEqual(stallMs(30000), 300000, 'com poll grande, a régua é 10× a cadência');

    await withServer(stateOf({ lastTickAt: Date.now() - stallMs(5000) - 1 }), async (port) => {
      const r = await get(port);
      assert.strictEqual(r.status, 503, 'loop pendurado TEM de devolver 503 — é o que faz o CF reiniciar');
      assert.strictEqual(JSON.parse(r.body).status, 'stalled');
    });

    // Exatamente NA régua ainda é saudável (limite inclusivo, R1).
    await withServer(stateOf({ lastTickAt: Date.now() - stallMs(5000) + 500 }), async (port) => {
      assert.strictEqual(JSON.parse((await get(port)).body).status, 'ok');
    });
  });

  await it('TC-AJ-WRK-1: job longo em voo → 200, e o batimento é quem prova a vida (A2)', async () => {
    // O tick de um job de 300 s só fecha no fim: se a régua olhar apenas o
    // fecho do tick, o CF reinicia um worker que está TRABALHANDO. O batimento
    // (`lastBeatAt`) é carimbado por timer próprio e não espera o tick.
    const emVoo = stateOf({
      lastTickAt: Date.now() - stallMs(5000) - 1,   // o ciclo não fecha há mais que a régua
      lastBeatAt: Date.now(),                        // mas o processo está vivo
      inFlight: 1,                                   // …porque há job em execução
    });
    await withServer(emVoo, async (port) => {
      const r = await get(port);
      assert.strictEqual(r.status, 200, 'job longo em voo NÃO pode virar restart do CF');
      const b = JSON.parse(r.body);
      assert.strictEqual(b.status, 'ok');
      assert.strictEqual(typeof b.lastBeatAgeMs, 'number', 'a idade do batimento é o dado que prova o processo vivo');
    });

    // Contraprova na mesma linha: sem job em voo, o ciclo parado continua 503.
    // Sem ela, a correção viraria "nunca mais 503" — que é pior que o defeito.
    await withServer(stateOf({
      lastTickAt: Date.now() - stallMs(5000) - 1,
      lastBeatAt: Date.now(),
      inFlight: 0,
    }), async (port) => {
      assert.strictEqual((await get(port)).status, 503, 'laço parado SEM job em voo tem de continuar 503');
    });

    // E o batimento parado derruba o check mesmo com o resto fresco: é o hang
    // do event loop, o modo de falha que o check `process` do CF nunca vê.
    await withServer(stateOf({
      lastTickAt: Date.now(),
      lastBeatAt: Date.now() - stallMs(5000) - 1,
      inFlight: 1,
    }), async (port) => {
      assert.strictEqual((await get(port)).status, 503, 'batimento parado é processo pendurado — 503');
    });
  });

  await it('TC-OBS-5: kill-switch (P6) → 200 paused, mesmo com o loop parado há horas', async () => {
    await withServer(stateOf({ enabled: false, lastTickAt: Date.now() - 6 * 3600 * 1000 }), async (port) => {
      const r = await get(port);
      assert.strictEqual(r.status, 200, 'pausa deliberada não pode virar restart do CF');
      assert.strictEqual(JSON.parse(r.body).status, 'paused');
    });
  });

  await it('TC-OBS-5b: payload não carrega conteúdo sensível (R5)', async () => {
    // O state real do worker é montado no index.js; se alguém acrescentar
    // `lastError`/payload ao getState, o endpoint passa a publicá-lo. A
    // asserção é sobre o CORPO, então pega o vazamento venha de onde vier.
    const state = stateOf({ lastError: 'segredo do tenant', payload: '{"credencial":"x"}' });
    await withServer(state, async (port) => {
      const body = (await get(port)).body;
      assert.ok(!body.includes('lastError'), 'lastError vazou no /health');
      assert.ok(!body.includes('segredo do tenant'), 'conteúdo de erro de tenant vazou no /health');
      assert.ok(!body.includes('credencial'), 'payload de job vazou no /health');
      const keys = Object.keys(JSON.parse(body)).sort();
      assert.deepStrictEqual(keys, [
        'cycle', 'enabled', 'inFlight', 'lastBeatAgeMs', 'lastReapAt', 'lastTickAgeMs',
        'owner', 'platformBinding', 'status', 'telemetry', 'uptimeSeconds',
      ], 'o conjunto de campos do /health é contrato — campo novo entra por decisão, não por acidente');
    });
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
