#!/usr/bin/env node
'use strict';

// TC-OCP-6/7/8 — cobertura dos registries do motor: nenhum valor de enum ativo
// fica sem implementação, e nenhuma implementação existe sem valor de enum.
//
// O que esta suíte protege, e por que ela é separada:
//
//   a) DECLARAR É LIGAR. Um valor ativo em `ChannelType`/`JobKind` é uma
//      promessa ao cliente: a matriz oferece o canal na tela, a fila aceita o
//      kind. Valor ativo sem implementação não quebra nada no boot — ele falha
//      no primeiro uso REAL, meses depois, com uma linha `FAILED` que ninguém
//      relaciona à entrega que descomentou o enum. A paridade bidirecional é o
//      único lugar onde essa divergência aparece no MESMO dia em que nasce.
//
//   b) A FONTE É O CSN COMPILADO, não uma lista redigitada. Valor comentado em
//      `db/schema.cds` não aparece no CSN — é assim que a invariante 11
//      (nada ativo sem consumidor) fica GREPÁVEL: descomentar o enum sem
//      registrar o canal derruba a suíte. Reescrever a lista à mão aqui mataria
//      exatamente essa propriedade.
//
//   c) ALLOWLIST NUNCA PASSA EM SILÊNCIO. `JobKind` tem um valor legitimamente
//      sem executor (INGEST, da porta push do Event Mesh). Uma allowlist muda
//      viraria o esconderijo permanente de todo kind órfão, então ela é ela
//      própria verificada: entrada para kind que JÁ tem executor ("vencida") e
//      entrada para kind que não existe no enum ("órfã") são violações — e a
//      regra é provada com entradas mutadas (TC-OCP-8), não prometida.
//
// Node puro: `cds.load('db')` para os enums (mesmo acesso do guard de boot,
// `srv/service.js:190-200`) e `registerAll()` REAL para os executores — um
// registry falsificado aqui provaria só a si mesmo.

const assert = require('node:assert');
const cds = require('@sap/cds');
const executors = require('../../srv/worker/executors.js');
const { registerAll } = require('../../srv/connectors/index.js');
const { CHANNELS } = require('../../srv/lib/notify/channels.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

/**
 * Allowlist de kinds PLANEJADOS sem executor. Cada entrada nomeia a FRENTE DONA
 * — sem dono declarado, a entrada é indistinguível de esquecimento. Removê-la é
 * parte da entrega que registra o executor (TC-OCP-8 caso b morde se não for).
 */
const PLANNED_KINDS_WITHOUT_EXECUTOR = Object.freeze({
  // VAZIA desde 2026-08-19: o `INGEST` era o último kind declarado sem dono, e
  // a F4b registrou o executor (`srv/connectors/ingest.js`, call site em
  // `srv/connectors/index.js`). Entrada nova aqui só com a frente dona nomeada
  // — e sai no mesmo commit que registra o executor, senão o TC-OCP-8 morde
  // com "allowlist vencida".
});

/**
 * Núcleo verificável do H4: as 4 divergências possíveis entre o enum, os
 * executores registrados e a allowlist. Função PURA — por isso pode ser provada
 * com entradas mutadas sem tocar no produto.
 */
function coverageViolations({ enumKinds, registered, allowlist }) {
  const v = [];
  for (const k of enumKinds) {
    if (!registered.includes(k) && !(k in allowlist)) {
      v.push(`kind '${k}' no enum sem executor e fora da allowlist — registre ou declare a frente dona`);
    }
  }
  for (const k of registered) {
    if (!enumKinds.includes(k)) v.push(`executor '${k}' registrado sem valor no enum JobKind`);
  }
  for (const k of Object.keys(allowlist)) {
    if (!enumKinds.includes(k)) v.push(`allowlist órfã: '${k}' não existe no enum`);
    if (registered.includes(k)) v.push(`allowlist vencida: '${k}' JÁ tem executor — remova a entrada`);
  }
  return v;
}

/** Valores ATIVOS de um `type ... enum` do CSN (comentados não chegam aqui). */
function enumValues(csn, typeFqn) {
  const def = csn.definitions[typeFqn];
  assert.ok(def && def.enum, `type '${typeFqn}' não encontrado (ou sem enum) no CSN — o modelo mudou de nome?`);
  return Object.entries(def.enum).map(([symbol, spec]) =>
    (spec && spec.val !== undefined) ? spec.val : symbol
  );
}

(async () => {
  const csn = await cds.load('db');

  await it('TC-OCP-6: ChannelType (ativos) ≡ CHANNELS — canal declarado é canal implementado', async () => {
    const declarados = enumValues(csn, 'mav.context.ChannelType').sort();
    const implementados = Object.keys(CHANNELS).sort();

    const semImpl = declarados.filter((c) => !implementados.includes(c));
    const semEnum = implementados.filter((c) => !declarados.includes(c));
    assert.deepStrictEqual(semImpl, [],
      `canal ATIVO no enum sem entrada em CHANNELS: ${semImpl.join(', ')} — a matriz já pode gravá-lo `
      + 'e a entrega falharia com notify_unknown_channel');
    assert.deepStrictEqual(semEnum, [],
      `canal implementado sem valor ATIVO no enum: ${semEnum.join(', ')} — código inalcançável `
      + '(ninguém consegue gravar esse channel)');

    // Bidirecional de uma vez só: se o par acima deixar passar algo, isto pega.
    assert.deepStrictEqual(implementados, declarados);
  });

  await it('TC-OCP-7: JobKind ≡ executores registrados (+ allowlist declarada) — 0 violações', async () => {
    executors._reset();
    registerAll();
    const violacoes = coverageViolations({
      enumKinds: enumValues(csn, 'mav.context.JobKind'),
      registered: executors.registeredKinds(),
      allowlist: PLANNED_KINDS_WITHOUT_EXECUTOR,
    });
    assert.deepStrictEqual(violacoes, [], `cobertura de JobKind rompida:\n  - ${violacoes.join('\n  - ')}`);
  });

  await it('TC-OCP-8: a allowlist é ela própria verificada (kind órfão, entrada vencida, entrada órfã)', async () => {
    // (a) kind novo no enum, sem executor e SEM entrada na allowlist: o caso
    //     que a allowlist existe para NÃO acobertar.
    const a = coverageViolations({
      enumKinds: ['SCAN', 'ARCHIVE'],
      registered: ['SCAN'],
      allowlist: {},
    });
    assert.strictEqual(a.length, 1, `esperava 1 violação, veio: ${JSON.stringify(a)}`);
    assert.match(a[0], /ARCHIVE/, 'a violação não nomeia o kind');
    assert.match(a[0], /registre ou declare a frente dona/, 'a violação não diz o que fazer');

    // (b) allowlist VENCIDA: o executor chegou e a entrada ficou. Sem isto, a
    //     allowlist só cresce e nunca se esvazia.
    const b = coverageViolations({
      enumKinds: ['SCAN', 'INGEST'],
      registered: ['SCAN', 'INGEST'],
      allowlist: { INGEST: 'F4b — …' },
    });
    assert.strictEqual(b.length, 1, `esperava 1 violação, veio: ${JSON.stringify(b)}`);
    assert.match(b[0], /allowlist vencida: 'INGEST'/);

    // (c) allowlist ÓRFÃ: entrada para kind que não existe (renomeado/removido
    //     do enum) — a entrada deixou de proteger qualquer coisa.
    const c = coverageViolations({
      enumKinds: ['SCAN'],
      registered: ['SCAN'],
      allowlist: { FANTASMA: 'ninguém' },
    });
    assert.strictEqual(c.length, 1, `esperava 1 violação, veio: ${JSON.stringify(c)}`);
    assert.match(c[0], /allowlist órfã: 'FANTASMA'/);

    // (d) executor registrado sem valor no enum: a fila aceitaria um kind que
    //     nenhum cliente consegue enfileirar pelo modelo.
    const d = coverageViolations({
      enumKinds: ['SCAN'],
      registered: ['SCAN', 'ZUMBI'],
      allowlist: {},
    });
    assert.strictEqual(d.length, 1, `esperava 1 violação, veio: ${JSON.stringify(d)}`);
    assert.match(d[0], /executor 'ZUMBI' registrado sem valor no enum/);

    // Estado vigente da allowlist do produto: a regra vale para TODA entrada,
    // não para uma chave escolhida a dedo. Amarrar a asserção a `INGEST` a
    // fazia morrer no dia em que a F4b registrasse o executor — que é
    // exatamente o dia em que ela mais precisava continuar viva.
    for (const [kind, dono] of Object.entries(PLANNED_KINDS_WITHOUT_EXECUTOR)) {
      assert.match(String(dono), /\bF\d/,
        `a entrada '${kind}' da allowlist precisa nomear a frente dona — senão é esquecimento disfarçado`);
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
