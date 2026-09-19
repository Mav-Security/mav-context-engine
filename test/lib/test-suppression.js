#!/usr/bin/env node
'use strict';

// TC-POL (master E2) — units PURAS da política de supressão: `srv/lib/suppression.js`,
// mais os dois contratos que a entrega não pode quebrar (`buildDefinition`) e a
// paridade entre a projeção da política e o tipo OData que o cliente lê.
//
// Três invariantes justificam os blocos abaixo:
//   1. a chave NUNCA carrega valor — o que sai é o hex do SHA-256, pela MESMA
//      canonização do `groupBy` da agregação (campo ausente = string vazia, e o
//      grupo "sem valor" é distinto de qualquer valor presente);
//   2. `[]` é VALOR, não ausência — `null` herda, `'[]'` desliga os atributos;
//      quem confundir os dois faz dois atores se silenciarem (TC-POL-3/4/12);
//   3. regra SEM chave publica a MESMA string de sempre — definição byte a byte
//      igual à de antes da E2 (TC-POL-7, com as constantes medidas na ETAPA 0.4
//      do PROMPT contra o código pré-E2).
//
// Discriminadores das mutações (cada um derruba UM caso):
//   M-POL-12 (`buildDefinition` sem as duas linhas da chave) → TC-POL-7
//
// `assertKeyFields` é a sede ESTRITA (portas de escrita) e `parseKeyFields` a
// TOLERANTE (snapshot/coluna já gravados): ilegível no banco não derruba a
// varredura, ilegível na escrita é 400 nomeando o campo.

const assert = require('node:assert');
const path = require('node:path');
const {
  MAX_SUPPRESSION_KEY_FIELDS, SuppressionKeyError,
  parseKeyFields, assertKeyFields, attributeHashOf, ledgerKey, SuppressionLedger,
} = require('../../srv/lib/suppression.js');
const { chaveDoGrupo } = require('../../srv/lib/aggregate-matcher.js');
const { buildDefinition } = require('../../srv/lib/rule-definition.js');
const { effectivePolicy } = require('../../srv/lib/matrices.js');

const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}
async function checkAsync(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// Constantes medidas contra o código PRÉ-E2 (ETAPA 0.4 do PROMPT). Não são "o
// que o código devolve hoje": são o que ele devolvia ANTES da entrega, e é isso
// que as torna prova de retrocompatibilidade em vez de tautologia.
const DEF_PRE_E2 = '{"field":"eventType","operator":"EQ","value":"a","criticality":"HIGH","cooldownMinutes":30,"notify":true,"sources":[]}';
const DEF_ARVORE_PRE_E2 = '{"when":{"field":"eventType","op":"eq","value":"a"},"criticality":"HIGH","cooldownMinutes":30,"notify":true,"sources":[]}';

// ══════════════════════════════════════════════════════════════════════
// A chave e o hash
// ══════════════════════════════════════════════════════════════════════

check('TC-POL-1: o hash é a canonização do groupBy, e nunca carrega o valor', () => {
  const ev = { actorId: 'ana@mav', eventType: 'user.created' };   // `target` AUSENTE
  const h = attributeHashOf(ev, ['actorId', 'target']);

  assert.strictEqual(h.length, 64, `esperava 64 hex, veio ${h.length}`);
  assert.match(h, /^[0-9a-f]{64}$/, 'o hash não é hex minúsculo');
  assert.strictEqual(h, chaveDoGrupo(ev, ['actorId', 'target']),
    'o hash divergiu da canonização do groupBy — são DUAS sedes onde deveria haver uma');

  // O valor não aparece no hash.
  assert.ok(!h.includes('ana'), 'o valor do atributo vazou para o hash');

  // Ausente e null canonizam igual (semântica da origem); valor presente é distinto.
  assert.strictEqual(h, attributeHashOf({ actorId: 'ana@mav', target: null }, ['actorId', 'target']),
    'ausente e null deveriam canonizar igual');
  assert.notStrictEqual(h, attributeHashOf({ actorId: 'ana@mav', target: 'x' }, ['actorId', 'target']),
    'valor presente colidiu com o ausente');

  // A ORDEM dos campos faz parte da chave.
  assert.notStrictEqual(attributeHashOf({ a: '1', b: '2' }, ['a', 'b']),
    attributeHashOf({ a: '1', b: '2' }, ['b', 'a']),
    'trocar a ordem dos campos não mudou o hash — a chave não é a combinação que se pensa');

  // Atores distintos ⇒ chaves distintas. É o coração da entrega.
  assert.notStrictEqual(attributeHashOf({ actorId: 'ana@mav' }, ['actorId']),
    attributeHashOf({ actorId: 'bob@mav' }, ['actorId']),
    'dois atores colidiram na mesma chave');
});

check('TC-POL-2 (TC-MRA-08): o livro suprime dentro da janela e `0` minutos nunca suprime', () => {
  const l = new SuppressionLedger();
  const k = ledgerKey('m1', 'r1', 'h1');

  assert.strictEqual(l.isSuppressed(k, 0), false, 'livro vazio não pode suprimir');
  const until = l.arm(k, 1_000, 60);
  assert.strictEqual(until, 1_000 + 3_600_000, 'a janela não é `agora + minutos × 60000`');
  assert.strictEqual(l.isSuppressed(k, 1_001), true, 'dentro da janela deveria suprimir');
  assert.strictEqual(l.isSuppressed(k, until), false, 'o instante do fim já está FORA da janela (`>` estrito)');
  assert.strictEqual(l.isSuppressed(k, until + 1), false, 'depois da janela não pode suprimir');

  // `0` é VALOR, não ausência: janela nula, nunca suprime. O `??` do arm trata
  // só `null`/`undefined`, e é isso que preserva o zero explícito.
  const k0 = ledgerKey('m1', 'r1', 'h0');
  l.arm(k0, 5_000, 0);
  assert.strictEqual(l.isSuppressed(k0, 5_000), false, 'cooldown 0 suprimiu — `0` foi lido como ausência');

  // Carga do banco: o livro do classificador nasce do que já está gravado.
  const k2 = ledgerKey('m2', 'r1', 'h1');
  l.load(k2, 9_000);
  assert.strictEqual(l.isSuppressed(k2, 8_999), true);
  assert.strictEqual(l.isSuppressed(k2, 9_000), false);

  // Chave legada e chave por atributos NÃO se misturam no mesmo livro.
  assert.strictEqual(ledgerKey('m1', 'r1'), 'm1#r1');
  assert.strictEqual(ledgerKey('m1', 'r1', ''), 'm1#r1', 'hash vazio tem de cair na chave legada');
  assert.strictEqual(ledgerKey('m1', 'r1', 'h1'), 'm1#r1#h1');
  assert.notStrictEqual(ledgerKey('m1', 'r1'), ledgerKey('m1', 'r1', 'h1'));
  // A MATRIZ faz parte da chave: a mesma regra em duas matrizes tem duas janelas.
  assert.notStrictEqual(ledgerKey('m1', 'r1', 'h1'), ledgerKey('m2', 'r1', 'h1'));
});

check('TC-POL-3: leitura tolerante × estrita da chave', () => {
  // TOLERANTE — o que já está gravado nunca derruba quem lê.
  assert.strictEqual(parseKeyFields(null), null);
  assert.strictEqual(parseKeyFields(undefined), null);
  assert.strictEqual(parseKeyFields(''), null);
  assert.deepStrictEqual(parseKeyFields('[]'), [], "'[]' é VALOR: lista vazia, não ausência");
  assert.deepStrictEqual(parseKeyFields('["actorId"]'), ['actorId']);
  assert.deepStrictEqual(parseKeyFields(['actorId']), ['actorId'], 'array já parseado passa direto');
  assert.strictEqual(parseKeyFields('{'), null, 'JSON quebrado tem de virar null, não exceção');
  assert.strictEqual(parseKeyFields('{"a":1}'), null, 'objeto não é lista de chaves');
  assert.strictEqual(parseKeyFields('[1,2]'), null, 'lista de não-strings é ilegível');
  assert.strictEqual(parseKeyFields('["a",""]'), null, 'string vazia não é chave');

  // ESTRITA — a porta de escrita recusa nomeando o problema.
  const VOC = ['actorId', 'eventType', 'target'];
  assert.strictEqual(assertKeyFields(null, VOC), null);
  assert.strictEqual(assertKeyFields('', VOC), null);
  assert.deepStrictEqual(assertKeyFields('[]', VOC), [], "'[]' explícito é aceito e continua vazio");
  assert.deepStrictEqual(assertKeyFields('["actorId"]', VOC), ['actorId']);
  assert.deepStrictEqual(assertKeyFields(['actorId', 'target'], VOC), ['actorId', 'target'], 'array cru também é aceito');

  // A razão é de DOMÍNIO, não chave de bundle: o módulo é puro e quem traduz é
  // o service (`FRAGMENTO_DA_CHAVE`), com `msg('detail_suppression_key_*')`.
  const recusa = (raw, razao, param) => {
    assert.throws(() => assertKeyFields(raw, VOC), (e) => {
      assert.ok(e instanceof SuppressionKeyError, `esperava SuppressionKeyError, veio ${e.constructor.name}`);
      assert.strictEqual(e.code, 'rule_suppression_key_invalid');
      assert.strictEqual(e.reason, razao, `razão esperada '${razao}', veio '${e.reason}'`);
      if (param !== undefined) {
        const visto = e.params.field ?? e.params.max;
        assert.strictEqual(visto, param, `parâmetro esperado '${param}', veio '${visto}'`);
      }
      return true;
    }, `'${String(raw).slice(0, 40)}' deveria ser recusada`);
  };
  // A ordem das recusas é FORMA → duplicata → vocabulário, e as fixturas abaixo
  // usam chaves do próprio `VOC` justamente para isolar cada uma: com uma chave
  // fora do vocabulário, toda recusa sairia como `unknown` e os outros dois
  // fragmentos nunca seriam exercitados.
  recusa('{', 'not_array');
  recusa('{"a":1}', 'not_array');
  recusa('[1]', 'not_array');
  recusa('["actorId",""]', 'not_array');
  recusa('["actorId","actorId"]', 'duplicate', 'actorId');
  recusa('["actorId","naoExiste"]', 'unknown', 'naoExiste');

  // Teto de 10 chaves — e o comprimento de cada uma cabe em String(1000).
  const dez = Array.from({ length: MAX_SUPPRESSION_KEY_FIELDS }, (_, i) => `c${String(i).padStart(59, '0')}`);
  assert.strictEqual(dez.length, 10);
  assert.ok(dez.every((k) => k.length === 60), 'a fixture precisa de chaves de 60 caracteres');
  assert.deepStrictEqual(assertKeyFields(JSON.stringify(dez), []), dez,
    '10 chaves de 60 caracteres deveriam passar (vocabulário vazio não filtra)');
  assert.ok(JSON.stringify(dez).length <= 1000,
    `10 chaves de 60 não cabem em String(1000): ${JSON.stringify(dez).length} caracteres`);
  recusa(JSON.stringify([...dez, 'maisUma']), 'too_many', 10);

  // Chave mais longa que o teto do campo é recusada como forma inválida.
  recusa(JSON.stringify([`x${'y'.repeat(60)}`]), 'not_array');

  // Vocabulário ausente NÃO filtra (é o regime do `compile` sem knownKeys).
  assert.deepStrictEqual(assertKeyFields('["qualquerCoisa"]'), ['qualquerCoisa']);
});

// ══════════════════════════════════════════════════════════════════════
// Retrocompatibilidade da definição e paridade do contrato servido
// ══════════════════════════════════════════════════════════════════════

check('TC-POL-7 (TC-MRA-06): regra SEM chave publica a definição pré-E2 byte a byte', () => {
  const v1 = { field: 'eventType', operator: 'EQ', value: 'a', criticality: 'HIGH', cooldownMinutes: 30, notify: true };
  assert.strictEqual(JSON.stringify(buildDefinition(v1)), DEF_PRE_E2,
    'a definição v1 mudou de bytes — todo snapshot já publicado deixaria de bater o hash');

  const arvore = { definition: '{"when":{"field":"eventType","op":"eq","value":"a"}}', criticality: 'HIGH', cooldownMinutes: 30, notify: true };
  assert.strictEqual(JSON.stringify(buildDefinition(arvore)), DEF_ARVORE_PRE_E2,
    'a definição em modo árvore mudou de bytes');

  // `null`, vazio, `'[]'` e lista ilegível são todos "sem chave" na PUBLICAÇÃO:
  // quem liga e desliga atributos por vínculo é o override, não a versão.
  for (const vazio of [null, undefined, '', '[]', '[1]', '{']) {
    assert.strictEqual(JSON.stringify(buildDefinition({ ...v1, suppressionKeyFields: vazio })), DEF_PRE_E2,
      `suppressionKeyFields=${JSON.stringify(vazio)} não podia mudar a definição publicada`);
  }

  // COM chave, a propriedade entra como ARRAY, nos dois modos, e na posição
  // combinada (depois de `notify`/`connectorType`, antes de `sources`).
  const comChave = buildDefinition({ ...v1, suppressionKeyFields: '["actorId"]' });
  assert.deepStrictEqual(comChave.suppressionKeyFields, ['actorId'],
    'a chave não viajou na definição v1 — a regra publicada perderia a política');
  assert.deepStrictEqual(Object.keys(comChave),
    ['field', 'operator', 'value', 'criticality', 'cooldownMinutes', 'notify', 'suppressionKeyFields', 'sources'],
    'a ORDEM das chaves do snapshot v1 mudou — o hash de toda republicação mudaria junto');

  const comChaveArvore = buildDefinition({ ...arvore, suppressionKeyFields: '["actorId","target"]' });
  assert.deepStrictEqual(comChaveArvore.suppressionKeyFields, ['actorId', 'target'],
    'a chave não viajou na definição em modo árvore');

  // Array já normalizado também viaja (o install do pack entrega assim).
  assert.deepStrictEqual(buildDefinition({ ...v1, suppressionKeyFields: ['actorId'] }).suppressionKeyFields, ['actorId']);
});

(async () => {
  await checkAsync('TC-POL-9: o tipo OData `EffectivePolicy` e a projeção da política são a MESMA lista', async () => {
    // Duas metades da mesma verdade: a projeção que as simulações devolvem e o
    // tipo que o cliente lê. Campo novo num lado sem o outro é drift silencioso
    // — o cliente recebe uma chave que o contrato não promete, ou espera uma que
    // ninguém preenche. É a mesma classe de guarda do `test-error-contract-sync`.
    const cds = require('@sap/cds');
    const model = await cds.load(path.join(ROOT, 'srv'));
    const tipo = model.definitions['MainService.EffectivePolicy'];
    assert.ok(tipo, 'o tipo MainService.EffectivePolicy não existe no CSN');

    const doTipo = Object.keys(tipo.elements).sort();
    const daProjecao = Object.keys(effectivePolicy({})).sort();
    assert.deepStrictEqual(doTipo, daProjecao,
      `o tipo OData e a projeção divergiram:\n  tipo:     ${doTipo.join(', ')}\n  projeção: ${daProjecao.join(', ')}`);

    // Anti-vacuidade: são os quatro pares valor/origem, e não uma lista vazia
    // comparada com outra vazia.
    assert.strictEqual(doTipo.length, 8, `esperava 8 elementos (4 valores + 4 origens), veio ${doTipo.length}`);
    for (const campo of ['criticality', 'notify', 'cooldownMinutes', 'suppressionKeyFields']) {
      assert.ok(doTipo.includes(campo), `falta o valor '${campo}'`);
      assert.ok(doTipo.includes(`${campo}Source`), `falta a origem '${campo}Source'`);
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.log(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
