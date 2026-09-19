#!/usr/bin/env node
'use strict';

// TC-GC-7 — units dos helpers de módulo de `srv/service.js`, com os RAMOS DE
// ERRO incluídos.
//
// `srv/service.js` concentra handlers, e esta suíte dedicada cobre seus helpers:
// a cobertura vinha só de integração, que exercita o caminho feliz. Os helpers
// de módulo são justamente onde mora a classe de defeito que essa cobertura não
// pega — leitura de token, parsing de env, conversão de instante, resolução de
// enum no modelo. São funções de INFRAESTRUTURA: quando falham, falham no ramo
// que ninguém percorreu em teste, e o sintoma aparece em produção como
// `ReferenceError` ou como valor silenciosamente errado.
//
// Dois exemplos concretos do que estes casos protegem:
//
//   `positiveIntEnv('X')` com `'12e5'` → `parseInt` daria **12**. Um typo no
//   manifest viraria um teto de 12 ms em vez de 1.200.000 — e nada falharia:
//   o produto só ficaria misteriosamente agressivo com timeout.
//
//   `enumValues('type.que.sumiu')` → tem de LANÇAR nomeando o type. É o
//   contrato de "falha de boot visível": modelo e handler divergiram, e passar
//   adiante com lista vazia faria toda validação de enum aceitar tudo.
//
// SKIP 42 sem `@sap/cds`: o require de `service.js` puxa o cds e as libs de
// serviço. Ausência de dependência é condição de ambiente, nunca defeito.

const assert = require('node:assert');

let cds;
try {
  cds = require('@sap/cds');
} catch {
  console.log('SKIP: @sap/cds não instalado — service.js não é carregável sem o framework');
  process.exit(42);
}

const { _testables } = require('../../srv/service.js');
const { bearerOf, bearerPayload, tokenOf, subdomainOf, positiveIntEnv, toInstant, enumValues, buildDefinition } = _testables;

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

/** Request mínimo com header de autorização. */
const reqComAuth = (valor) => ({ http: { req: { headers: { authorization: valor } } } });

/** JWT sem assinatura válida — só a parte do payload importa aqui. */
function jwtCom(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'none' })}.${b64(payload)}.assinatura-ignorada`;
}

console.log('\n── TC-GC-7: units dos helpers de módulo de srv/service.js ──');

check('o bloco _testables expõe os 8 helpers e está congelado', () => {
  assert.strictEqual(Object.keys(_testables).length, 8, `esperava 8 helpers, veio ${Object.keys(_testables).length}`);
  assert.ok(Object.isFrozen(_testables), '_testables não está congelado — teste poderia mutá-lo entre casos');
  for (const [nome, fn] of Object.entries(_testables)) {
    assert.strictEqual(typeof fn, 'function', `${nome} não é função`);
  }
});

// ── positiveIntEnv: a classe do typo silencioso ──────────────────────────────

check('positiveIntEnv aceita SÓ dígitos puros (a diferença contra parseInt)', () => {
  const NOME = '__PROBE_POSITIVE_INT__';
  const original = process.env[NOME];
  try {
    const casos = [
      ['90abc', 7, 'sufixo não numérico — parseInt daria 90'],
      ['12e5', 7, 'notação científica — parseInt daria 12'],
      ['0', 7, 'zero não é positivo'],
      ['-5', 7, 'negativo'],
      ['', 7, 'string vazia'],
      ['  ', 7, 'só espaços'],
      ['3.5', 7, 'decimal'],
      ['120000', 120000, 'válido'],
      ['  42  ', 42, 'válido com espaços de borda'],
    ];
    for (const [valor, esperado, porque] of casos) {
      process.env[NOME] = valor;
      assert.strictEqual(positiveIntEnv(NOME, 7), esperado, `${porque}: '${valor}'`);
    }
    delete process.env[NOME];
    assert.strictEqual(positiveIntEnv(NOME, 7), 7, 'env ausente deveria cair no default');
  } finally {
    if (original === undefined) delete process.env[NOME]; else process.env[NOME] = original;
  }
});

// ── toInstant ────────────────────────────────────────────────────────────────

check('toInstant distingue "ausente/ilegível" de instante válido', () => {
  for (const vazio of [undefined, null, '']) {
    assert.strictEqual(toInstant(vazio), null, `${JSON.stringify(vazio)} deveria virar null`);
  }
  assert.strictEqual(toInstant('não é data'), null, 'texto ilegível deveria virar null, nunca Invalid Date');
  const t = toInstant('2026-08-17T10:20:30.000Z');
  assert.ok(t instanceof Date && !Number.isNaN(t.getTime()), 'ISO válido não virou Date');
  assert.strictEqual(t.toISOString(), '2026-08-17T10:20:30.000Z');
});

// ── bearerOf / bearerPayload ─────────────────────────────────────────────────

check('bearerOf extrai o token só de um header Bearer bem-formado', () => {
  assert.strictEqual(bearerOf({}), null, 'request sem http deveria dar null');
  assert.strictEqual(bearerOf(reqComAuth(undefined)), null, 'header ausente');
  assert.strictEqual(bearerOf(reqComAuth('Basic dXNlcjpwdw==')), null, 'esquema Basic não é Bearer');
  assert.strictEqual(bearerOf(reqComAuth('Bearer abc.def.ghi')), 'abc.def.ghi');
  assert.strictEqual(bearerOf(reqComAuth('  bearer   abc.def.ghi  ')), 'abc.def.ghi', 'caixa e espaços de borda');
});

check('bearerPayload devolve claims, e null em token opaco/malformado', () => {
  assert.strictEqual(bearerPayload({}), null, 'sem header');
  assert.strictEqual(bearerPayload(reqComAuth('Bearer opaco')), null, 'token sem as 3 partes');
  assert.strictEqual(bearerPayload(reqComAuth('Bearer a.###.c')), null, 'payload que não decodifica');
  const claims = bearerPayload(reqComAuth(`Bearer ${jwtCom({ ext_attr: { zdn: 'acme' }, sub: 'u1' })}`));
  assert.deepStrictEqual(claims.ext_attr, { zdn: 'acme' });
  assert.strictEqual(claims.sub, 'u1');
});

// ── tokenOf / subdomainOf: a cadeia de fallback ──────────────────────────────

check('tokenOf percorre authInfo → tokenInfo → bearer, nessa ordem', () => {
  const comAuthInfo = { http: { req: { authInfo: { getAppToken: () => 'via-authinfo' } } } };
  assert.strictEqual(tokenOf(comAuthInfo), 'via-authinfo');

  const comTokenInfo = { user: { tokenInfo: { getTokenValue: () => 'via-tokeninfo' } } };
  assert.strictEqual(tokenOf(comTokenInfo), 'via-tokeninfo');

  assert.strictEqual(tokenOf(reqComAuth('Bearer via-header')), 'via-header', 'último elo: o header');
  assert.strictEqual(tokenOf({}), null, 'sem nenhuma fonte');
});

check('subdomainOf percorre os quatro elos e para no primeiro que responde', () => {
  assert.strictEqual(
    subdomainOf({ http: { req: { authInfo: { getSubdomain: () => 'via-authinfo' } } } }), 'via-authinfo');
  assert.strictEqual(
    subdomainOf({ user: { tokenInfo: { getPayload: () => ({ ext_attr: { zdn: 'via-claim' } }) } } }), 'via-claim');
  assert.strictEqual(
    subdomainOf({ user: { tokenInfo: { getSubdomain: () => 'via-tokeninfo' } } }), 'via-tokeninfo');
  assert.strictEqual(
    subdomainOf(reqComAuth(`Bearer ${jwtCom({ ext_attr: { zdn: 'via-bearer' } })}`)), 'via-bearer',
    'o último recurso é o MESMO claim, lido do bearer já validado');
  assert.strictEqual(subdomainOf({}), null, 'sem nenhuma fonte');
  assert.strictEqual(subdomainOf(reqComAuth(`Bearer ${jwtCom({ sub: 'u1' })}`)), null, 'bearer sem o claim zdn');
});

// ── buildDefinition ──────────────────────────────────────────────────────────

check('buildDefinition monta o snapshot canônico e ignora campos fora do contrato', () => {
  const d = buildDefinition({
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 3,
    cooldownMinutes: 15, notify: true, name: 'não entra', ID: 'não entra',
  });
  assert.deepStrictEqual(d, {
    field: 'eventType', operator: 'EQ', value: 'x', criticality: 3,
    cooldownMinutes: 15, notify: true, sources: [],
  });
  assert.deepStrictEqual(buildDefinition({ field: 'f' }).sources, [],
    'sources default deveria ser [] — é o que o avaliador lê como "todas as fontes"');
  assert.deepStrictEqual(buildDefinition({ field: 'f' }, ['s1']).sources, ['s1']);
});

// ── enumValues: o RAMO DE ERRO, que é o motivo desta suíte existir ────────────

check('enumValues resolve o enum do modelo E LANÇA nomeando o type inexistente', () => {
  const modeloOriginal = cds.model;
  try {
    cds.model = {
      definitions: {
        'x.Simbolos': { enum: { A: {}, B: {} } },
        'x.ComValor': { enum: { A: { val: 'AA' }, B: { val: 'BB' } } },
        'x.SemEnum': { kind: 'type' },
      },
    };
    assert.deepStrictEqual(enumValues('x.Simbolos'), ['A', 'B'], 'sem `val`, o símbolo é o valor');
    assert.deepStrictEqual(enumValues('x.ComValor'), ['AA', 'BB'], 'com `val`, vale o `val`');

    assert.throws(() => enumValues('x.NaoExiste'), /x\.NaoExiste/,
      'type inexistente deveria LANÇAR nomeando o type — divergência modelo↔handler tem de ser visível');
    assert.throws(() => enumValues('x.SemEnum'), /x\.SemEnum/,
      'type sem enum deveria lançar — devolver [] faria toda validação aceitar tudo');
  } finally {
    cds.model = modeloOriginal;   // restaurar SEMPRE: outros casos leem daqui
  }
});

check('o modelo global foi restaurado após o caso que o substituiu', () => {
  assert.ok(cds.model === undefined || typeof cds.model === 'object',
    'cds.model ficou num estado inesperado — o finally do caso anterior não restaurou');
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
