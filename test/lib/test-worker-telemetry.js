#!/usr/bin/env node
'use strict';

// TC-OBS-7 — sensor de backlog de classificação: cooldown do warn (PLAN E3).
//
// O que esta suíte protege:
//
//   a) UM WARN POR JANELA, NÃO UM POR TICK. O tick de telemetria roda a cada 5
//      min; sem cooldown, um backlog que dure um dia produz ~288 warns iguais e
//      afoga o log — o sinal vira ruído e ninguém olha mais. O cooldown é a
//      diferença entre "alarme" e "spam", e é a única parte do E3 que pode
//      falhar silenciosamente (o log continua saindo, só que demais).
//
//   b) O ESTADO É POR TENANT. Um tenant em backlog não pode consumir a janela
//      de cooldown do vizinho — o mapa é chaveado por tenantId e o caso prova
//      isso com dois tenants no mesmo instante.
//
//   c) RECUPERAR LIMPA O ESTADO. Backlog que volta ao normal e estoura de novo
//      é evento novo: precisa warnar na hora, mesmo dentro da janela do warn
//      anterior. Sem isso, uma oscilação real ficaria muda por uma hora.
//
//   d) IDADE `null` NUNCA WARNA. É o valor que o gate de matriz ativa injeta
//      (§3.3): tenant sem matriz ativa tem backlog por desenho — pausa de
//      onboarding, não atraso. Este caso é o contrato do gate visto do lado do
//      sensor; o outro lado (o call site que decide passar `null`) é TC-OBS-6b.
//
// Node puro: sem banco e sem BTP — `logger` e `now` entram por injeção, que é o
// que torna o cooldown testável sem esperar uma hora de relógio real.

const assert = require('node:assert');
const { makeBacklogSensor } = require('../../srv/worker/telemetry.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

/** Relógio controlado: o cooldown é medido em horas — esperar não é opção. */
function clock(startMs) {
  let t = startMs;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

/** Logger que só guarda os warns estruturados do sensor. */
function recorder() {
  const warns = [];
  return {
    warns,
    logger: {
      warn: (msg, fields) => warns.push({ msg, fields }),
      info: () => {},
      error: () => {},
    },
  };
}

(async () => {
  await it('TC-OBS-7a: backlog persistente warna UMA vez por janela de cooldown', async () => {
    const c = clock(1_000_000);
    const rec = recorder();
    const sensor = makeBacklogSensor({ warnSeconds: 60, cooldownSeconds: 3600, logger: rec.logger, now: c.now });

    assert.strictEqual(sensor.observe('t1', 120), true, 'o primeiro estouro tem de warnar');
    assert.strictEqual(sensor.observe('t1', 120), false, 'segundo tick na mesma janela não pode warnar');
    c.advance(1800 * 1000);   // meia hora — ainda dentro do cooldown
    assert.strictEqual(sensor.observe('t1', 120), false, 'dentro da janela continua calado');

    assert.strictEqual(rec.warns.length, 1, `esperava 1 warn, veio ${rec.warns.length}`);
    assert.strictEqual(rec.warns[0].msg, '[worker] unclassified_backlog',
      'o token do warn é contrato de alerta por log — mudar quebra quem filtra');
    assert.deepStrictEqual(rec.warns[0].fields, { tenant: 't1', ageSeconds: 120, warnSeconds: 60 });

    c.advance(1801 * 1000);   // passou a janela inteira
    assert.strictEqual(sensor.observe('t1', 120), true, 'vencido o cooldown, o backlog que PERSISTE warna de novo');
    assert.strictEqual(rec.warns.length, 2);
  });

  await it('TC-OBS-7b: o cooldown é POR TENANT — um não cala o outro', async () => {
    const c = clock(2_000_000);
    const rec = recorder();
    const sensor = makeBacklogSensor({ warnSeconds: 60, cooldownSeconds: 3600, logger: rec.logger, now: c.now });

    assert.strictEqual(sensor.observe('t1', 120), true);
    assert.strictEqual(sensor.observe('t2', 300), true, 'o tenant vizinho tem janela própria');
    assert.strictEqual(sensor.observe('t1', 120), false, 't1 segue na janela dele');

    assert.deepStrictEqual(rec.warns.map((w) => w.fields.tenant), ['t1', 't2']);
  });

  await it('TC-OBS-7c: recuperar limpa o estado — o estouro seguinte warna na hora', async () => {
    const c = clock(3_000_000);
    const rec = recorder();
    const sensor = makeBacklogSensor({ warnSeconds: 60, cooldownSeconds: 3600, logger: rec.logger, now: c.now });

    assert.strictEqual(sensor.observe('t1', 120), true);
    c.advance(60 * 1000);
    assert.strictEqual(sensor.observe('t1', 10), false, 'abaixo do limiar não warna');
    c.advance(60 * 1000);
    // Ainda MUITO dentro do cooldown do primeiro warn: só passa porque a
    // recuperação apagou o estado. Sem isso, oscilação real ficaria muda.
    assert.strictEqual(sensor.observe('t1', 120), true, 'estouro NOVO após recuperar tem de warnar imediatamente');
    assert.strictEqual(rec.warns.length, 2);
  });

  await it('TC-OBS-7d: idade `null` (pausa do gate de matriz ativa) NUNCA warna e limpa o estado', async () => {
    const c = clock(4_000_000);
    const rec = recorder();
    const sensor = makeBacklogSensor({ warnSeconds: 60, cooldownSeconds: 3600, logger: rec.logger, now: c.now });

    // `null` é o que o call site passa quando o tenant não tem matriz ativa:
    // backlog por desenho (classificação ADIADA), não atraso a alarmar.
    assert.strictEqual(sensor.observe('t1', null), false, 'pausa não é falha — nunca warna');
    assert.strictEqual(sensor.observe('t1', undefined), false, 'ausência de métrica também não warna');
    assert.strictEqual(rec.warns.length, 0);

    // E limpou o estado: ativando a matriz, o primeiro tick com idade real warna.
    assert.strictEqual(sensor.observe('t1', 120), true);
    assert.strictEqual(rec.warns.length, 1);
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
