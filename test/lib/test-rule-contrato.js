#!/usr/bin/env node
'use strict';

// TC-CTD-1..9 (parte unit) — o CONTRATO SERVIDO do motor (PLAN E1):
// independência do núcleo, capacidades projetadas das constantes, diagnóstico
// por nó composto sobre a MESMA folha do avaliador e a descrição servida
// (validade com caminho do nó, resumo pt/en, campos referenciados).
// Contrato 0/42/FAIL; node puro, sem @sap/cds.
//
// Cenários:
//   TC-CTD-1 (TC-MRA-01) identificação de origem não muda veredito nem nós
//   TC-CTD-2 (TC-MRA-02) dependências transitivas do núcleo: só aggregate-matcher
//   TC-CTD-3            describe() nomeia o caminho do nó em erro
//   TC-CTD-4 (TC-MRA-04) ausência legítima em ramo opcional e `not exists`
//   TC-CTD-7            dslCapabilities() = as constantes do módulo, e a FORMA
//                       DO VALOR servida (sem valor / lista / numérico) casa com
//                       o que a compilação exige, operador a operador (E3)
//   TC-CTD-8            resumo pt/en, fallback e campos referenciados
//   TC-CTD-9            explain().result === compile().test() em 72 pares
//
// Rodar isolada: `node test/lib/test-rule-contrato.js`
//
// Discriminadores (mutações — ETAPA 5 do PROMPT):
//   M-CTD-1 require do normalizador no topo do avaliador   → TC-CTD-2
//   M-CTD-2 dslCapabilities filtra um operador             → TC-CTD-7
//   M-CTD-3 explain com folha copiada em vez de evaluateLeaf → TC-CTD-9
//   M-CTD-5 referencedFields ignora valueField             → TC-CTD-8
//   M-E3A-1 noValueOperators sem 'exists' (E3a)            → TC-CTD-7

const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const {
  compile, evaluateWhen, explain, dslCapabilities,
  OPERATOR_NAMES, WHEN_OPS, VALUE_FIELD_SUPPORTED_OPS, MAX_WHEN_DEPTH, MAX_WHEN_NODES,
} = require('../../srv/lib/rule-evaluator.js');
const { describe } = require('../../srv/lib/rule-describe.js');
const {
  MAX_WINDOW_MINUTES, THRESHOLD_OPS, AGGREGATE_METRICS,
} = require('../../srv/lib/aggregate-matcher.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── TC-CTD-1 — o núcleo não olha quem produziu o evento ─────────────────────

check('TC-CTD-1 (TC-MRA-01): mesma definição e mesmos valores lidos → mesmo veredito e mesmos nós, mude a origem que mudar', () => {
  const def = { when: { all: [
    { field: 'eventType', op: 'contains', value: 'rolecollection' },
    { field: 'loggedBy', op: 'eq', valueField: 'targetUserId' },
  ] } };
  // Os dois eventos são IGUAIS nas chaves que a regra lê e DIFERENTES em tudo
  // que identifica a origem — é essa a propriedade da ADR-0039 r.1.
  const deAuditlog = {
    eventType: 'rolecollection.update', loggedBy: 'ana', targetUserId: 'ana',
    category: 'audit.security-events', cfEventType: undefined, tenant: 't-1',
  };
  const deCfEvents = {
    eventType: 'rolecollection.update', loggedBy: 'ana', targetUserId: 'ana',
    category: 'cf.audit', cfEventType: 'audit.role.assign', orgGuid: 'o-9',
  };
  const p = compile(def);
  assert.strictEqual(p.test(deAuditlog), true);
  assert.strictEqual(p.test(deCfEvents), true, 'origem diferente mudou o veredito');

  const a = explain(def, deAuditlog);
  const b = explain(def, deCfEvents);
  assert.deepStrictEqual(
    a.nodes.map((n) => [n.path, n.result, n.present]),
    b.nodes.map((n) => [n.path, n.result, n.present]),
    'o diagnóstico divergiu entre produtores com os mesmos valores lidos'
  );

  // E o contrário: mudar uma chave LIDA muda o veredito (senão o caso é vácuo).
  assert.strictEqual(p.test({ ...deCfEvents, targetUserId: 'bob' }), false);
});

// ── TC-CTD-2 — dependências transitivas ─────────────────────────────────────

check('TC-CTD-2 (TC-MRA-02): carregar o avaliador traz SÓ aggregate-matcher — nem CAP, nem conectores, nem rede', () => {
  const alvo = path.join(ROOT, 'srv/lib/rule-evaluator.js');
  // Limpa do cache tudo que é do produto, para medir o carregamento do zero.
  for (const k of Object.keys(require.cache)) {
    if (k.includes(`${path.sep}srv${path.sep}`)) delete require.cache[k];
  }
  const antes = new Set(Object.keys(require.cache));
  require(alvo);
  const novos = Object.keys(require.cache)
    .filter((k) => !antes.has(k))
    .map((k) => path.relative(ROOT, k).split(path.sep).join('/'))
    .sort();

  assert.deepStrictEqual(novos, ['srv/lib/aggregate-matcher.js', 'srv/lib/rule-evaluator.js'],
    `o núcleo carregou módulos além do esperado: ${novos.join(', ')}`);

  // Nenhum dos proibidos, dito por nome — a lista é o que a ADR-0039 r.1 barra.
  for (const proibido of ['@sap/cds', 'connectors', 'node_modules', 'service.js', 'rule-attributes']) {
    assert.ok(!novos.some((n) => n.includes(proibido)),
      `o núcleo passou a depender de '${proibido}'`);
  }
});

// ── TC-CTD-3 — a recusa nomeia o nó ─────────────────────────────────────────

check('TC-CTD-3 (TC-MRA-03): describe() devolve valid=false com o CAMINHO do nó, não só texto', () => {
  const casos = [
    ['{"when":{"any":[]}}', 'when.any'],
    [{ when: { all: [{ field: 'a', op: 'contains', valueField: 'b' }] } }, 'when.all[0]'],
    [{ when: { all: [{ any: [{ field: 'a', op: 'exists' }], field: 'x' }] } }, 'when.all[0]'],
  ];
  for (const [def, caminho] of casos) {
    const r = describe(def);
    assert.strictEqual(r.valid, false, `deveria ser inválida: ${JSON.stringify(def).slice(0, 60)}`);
    assert.strictEqual(r.errorPath, caminho, `errorPath errado para ${JSON.stringify(def).slice(0, 60)}`);
    assert.ok(r.errorDetail.startsWith(caminho), `errorDetail não começa pelo caminho: ${r.errorDetail}`);
    assert.strictEqual(r.summary, '', 'definição inválida não tem resumo');
    assert.deepStrictEqual(r.referencedFields, []);
  }

  // Profundidade: 9 níveis de `not` estouram MAX_WHEN_DEPTH (8).
  //
  // A asserção é sobre o CAMINHO e sobre o teto interpolado, nunca sobre a
  // palavra: desde que o `detail` passou a ser traduzido no idioma do pedido,
  // casar em "profundidade" media o bundle pt e ficava vermelho em inglês —
  // que é o padrão do produto (ADR-0032).
  let fundo = { field: 'eventType', op: 'exists' };
  for (let i = 0; i < 9; i += 1) fundo = { not: fundo };
  const r = describe({ when: fundo });
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.errorPath, 'when.not.not.not.not.not.not.not.not',
    `a recusa por profundidade tem de nomear o nó: ${r.errorPath}`);
  assert.ok(r.errorDetail.startsWith(r.errorPath), `errorDetail não começa pelo caminho: ${r.errorDetail}`);
  assert.ok(r.errorDetail.includes('8'), `a recusa não diz o teto que aplicou: ${r.errorDetail}`);

  // A MESMA recusa, nos dois idiomas: o texto muda, o caminho e o teto não.
  const rPt = describe({ when: fundo }, { locale: 'pt' });
  assert.strictEqual(rPt.errorPath, r.errorPath, 'o caminho do nó mudou com o idioma');
  assert.notStrictEqual(rPt.errorDetail, r.errorDetail,
    'a recusa saiu idêntica em pt e en — o detalhe não está passando pelo bundle');

  // JSON malformado é recusa, não exceção — e também passa pelo bundle.
  const j = describe('{"when":');
  assert.strictEqual(j.valid, false);
  assert.strictEqual(j.errorDetail, 'malformed JSON in the definition parameter');
  assert.strictEqual(describe('{"when":', { locale: 'pt' }).errorDetail,
    'JSON malformado no parâmetro definition');
});

// ── TC-CTD-4 — ausência legítima não é definição inválida ───────────────────

check('TC-CTD-4 (TC-MRA-04): ramo opcional e `not exists` com campo ausente — sem falso diagnóstico, veredito preservado', () => {
  const def = { when: { any: [
    { field: 'secLevel', op: 'exists' },
    { not: { field: 'objectStatus', op: 'exists' } },
  ] } };
  const semNenhum = { eventType: 'x' };

  // A definição é VÁLIDA: ausência nos dados não a torna inválida (ADR-0039 r.3).
  assert.strictEqual(describe(def).valid, true, 'ausência nos dados não pode invalidar a definição');

  const p = compile(def);
  assert.strictEqual(p.test(semNenhum), true, '`not exists` sobre campo ausente deve casar');

  const ex = explain(def, semNenhum);
  assert.strictEqual(ex.result, true);
  const folhaSec = ex.nodes.find((n) => n.field === 'secLevel');
  const folhaObj = ex.nodes.find((n) => n.field === 'objectStatus');
  assert.strictEqual(folhaSec.present, false);
  assert.strictEqual(folhaSec.result, false, 'exists sobre ausente é falso');
  assert.strictEqual(folhaObj.present, false);
  assert.strictEqual(folhaObj.result, false, 'a FOLHA exists é falsa…');
  const negacao = ex.nodes.find((n) => n.nodeType === 'not');
  assert.strictEqual(negacao.result, true, '…e o `not` que a envolve é verdadeiro');

  // Com o campo presente, o ramo opcional inverte — o caso não é vácuo.
  assert.strictEqual(p.test({ objectStatus: 'OK' }), false);
});

// ── TC-CTD-7 — capacidades = constantes ─────────────────────────────────────

check('TC-CTD-7: dslCapabilities() projeta as constantes do módulo, campo a campo', () => {
  const c = dslCapabilities();
  assert.deepStrictEqual(c.treeOperators, [...WHEN_OPS]);
  assert.deepStrictEqual(c.valueFieldOperators, [...VALUE_FIELD_SUPPORTED_OPS]);
  assert.deepStrictEqual(c.v1Operators, [...OPERATOR_NAMES]);
  assert.strictEqual(c.maxDepth, MAX_WHEN_DEPTH);
  assert.strictEqual(c.maxNodes, MAX_WHEN_NODES);
  assert.deepStrictEqual(c.aggregateMetrics, [...AGGREGATE_METRICS]);
  assert.deepStrictEqual(c.thresholdOperators, [...THRESHOLD_OPS]);
  assert.strictEqual(c.maxWindowMinutes, MAX_WINDOW_MINUTES);

  // Os dois tetos não são exportados pelo módulo (são internos) — o valor é
  // conferido contra o que a mensagem de recusa informa, que é a mesma fonte.
  const longo = 'a'.repeat(c.maxFieldNameLength + 1);
  assert.throws(() => compile({ when: { field: longo, op: 'exists' } }),
    (e) => e.detail.includes(String(c.maxFieldNameLength)), 'maxFieldNameLength não bate com a recusa');
  const regexLonga = 'b'.repeat(c.maxRegexLength + 1);
  assert.throws(() => compile({ when: { field: 'eventType', op: 'regex', value: regexLonga } }),
    (e) => e.detail.includes(String(c.maxRegexLength)), 'maxRegexLength não bate com a recusa');

  // Contagens travadas: operador novo sem atualizar a projeção é acusado aqui.
  assert.strictEqual(c.treeOperators.length, 15);
  assert.strictEqual(c.valueFieldOperators.length, 6);
  assert.strictEqual(c.v1Operators.length, 6);
  assert.strictEqual(c.regexIgnoreCasePrefix, '(?i)');
  assert.deepStrictEqual(c.windowUnits, ['m', 'h']);

  // ── E3: a FORMA DO VALOR é servida, e coincide com o que a compilação exige.
  // As três listas não valem por serem iguais a um literal — valem porque o
  // laço abaixo pergunta ao COMPILADOR, operador a operador, se a declaração é
  // verdadeira. Uma lista que mentisse passaria no deepStrictEqual e cairia no
  // laço, que é exatamente o que separa projeção de cópia.
  assert.deepStrictEqual(c.noValueOperators, ['IS_SET', 'exists']);
  assert.deepStrictEqual(c.listValueOperators, ['IN_LIST', 'in', 'notIn']);
  assert.deepStrictEqual(c.numericOperators, ['gt', 'gte', 'lt', 'lte']);

  for (const op of c.treeOperators) {
    const semValor = () => compile({ when: { field: 'eventType', op } });
    if (c.noValueOperators.includes(op)) {
      assert.doesNotThrow(semValor, `'${op}' está em noValueOperators e a compilação exigiu value`);
    } else {
      assert.throws(semValor, `'${op}' NÃO está em noValueOperators e a compilação aceitou folha sem value`);
    }
  }
  for (const op of c.listValueOperators.filter((o) => c.treeOperators.includes(o))) {
    assert.throws(() => compile({ when: { field: 'eventType', op, value: 'x' } }),
      `'${op}' está em listValueOperators e a compilação aceitou value de texto`);
    assert.doesNotThrow(() => compile({ when: { field: 'eventType', op, value: ['x'] } }),
      `'${op}' recusou array`);
  }
  // O lado v1 das duas listas — o dialeto é outro, a pergunta é a mesma.
  assert.throws(() => compile({ field: 'eventType', operator: 'IN_LIST', value: 'x' }),
    "'IN_LIST' está em listValueOperators e a compilação aceitou value de texto");
  assert.doesNotThrow(() => compile({ field: 'eventType', operator: 'IS_SET' }),
    "'IS_SET' está em noValueOperators e a compilação exigiu value");

  // Numérico é o único que não se prova por recusa: prova-se pelo VEREDITO.
  // '10' > '9' só é verdade em número — como texto, '1' < '9' e o teste inverte.
  for (const op of c.numericOperators) {
    const p = compile({ when: { field: 'n', op, value: '9' } });
    assert.strictEqual(p.test({ n: '10' }), op === 'gt' || op === 'gte',
      `'${op}' está em numericOperators e comparou como texto`);
  }
});

// ── TC-CTD-8 — resumo e campos referenciados ────────────────────────────────

check('TC-CTD-8: resumo legível nos três modos, em pt e en, com fallback; campos na ordem de leitura', () => {
  const arvore = { when: { all: [
    { field: 'eventType', op: 'contains', value: 'rolecollection' },
    { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
    { field: 'loggedBy', op: 'eq', valueField: 'targetUserId' },
  ] } };

  const pt = describe(arvore, { locale: 'pt' });
  assert.strictEqual(pt.valid, true);
  assert.strictEqual(pt.mode, 'tree');
  assert.ok(pt.summary.startsWith('TODAS('), `resumo pt inesperado: ${pt.summary}`);
  assert.ok(pt.summary.includes('NÃO('), 'a negação some do resumo');
  assert.ok(pt.summary.includes('o atributo targetUserId'), 'comparação campo-a-campo some do resumo');

  const en = describe(arvore, { locale: 'en' });
  assert.ok(en.summary.startsWith('ALL('), `resumo en inesperado: ${en.summary}`);
  assert.ok(en.summary.includes('NOT('));

  // Locale fora da allowlist cai no padrão — sem mudar de idioma em silêncio.
  assert.strictEqual(describe(arvore, { locale: 'ja' }).summary, en.summary);

  // Ordem de leitura, sem repetição, com o OUTRO lado do valueField incluído.
  assert.deepStrictEqual(pt.referencedFields, ['eventType', 'actorId', 'loggedBy', 'targetUserId']);

  // Agregação: métrica, grupo, janela e limiar entram no resumo; groupBy e
  // distinctField entram nos campos referenciados.
  const agg = {
    when: { field: 'eventName', op: 'eq', value: 'PrincipalAuthenticationFailure' },
    aggregate: {
      window: '10m', groupBy: ['principalRef'], metric: 'distinctCount',
      distinctField: 'ip', threshold: { op: 'gte', value: 10 },
    },
  };
  const a = describe(agg, { locale: 'pt' });
  assert.strictEqual(a.mode, 'aggregate');
  assert.ok(a.summary.includes('10m') && a.summary.includes('principalRef'), `resumo de agregação incompleto: ${a.summary}`);
  assert.ok(a.summary.includes('valores distintos de ip'), 'a métrica distinta some do resumo');
  assert.deepStrictEqual(a.referencedFields, ['eventName', 'principalRef', 'ip']);

  // Modo v1 (congelado) também tem resumo.
  const v1 = describe({ field: 'eventType', operator: 'EQ', value: 'x' }, { locale: 'pt' });
  assert.strictEqual(v1.mode, 'v1');
  assert.strictEqual(v1.summary, "eventType é igual a 'x'");
  assert.deepStrictEqual(v1.referencedFields, ['eventType']);

  // TODO operador dos dois dialetos tem frase: um operador novo sem texto
  // apareceria cru no resumo, e ninguém veria até um cliente ler a tela.
  for (const op of WHEN_OPS) {
    const r = describe({ when: { field: 'eventType', op, value: op === 'in' || op === 'notIn' ? ['a'] : 'a' } }, { locale: 'pt' });
    assert.strictEqual(r.valid, true, `operador ${op} não compilou no caso de cobertura`);
    assert.ok(!r.summary.includes(` ${op} `), `operador '${op}' aparece CRU no resumo: ${r.summary}`);
  }
  for (const op of OPERATOR_NAMES) {
    const r = describe({ field: 'eventType', operator: op, value: op === 'IN_LIST' ? '["a"]' : 'a' }, { locale: 'pt' });
    assert.strictEqual(r.valid, true, `operador v1 ${op} não compilou`);
    assert.ok(!r.summary.includes(` ${op} `), `operador v1 '${op}' aparece CRU no resumo: ${r.summary}`);
  }
});

// ── TC-CTD-9 — paridade explain × avaliador ─────────────────────────────────

check('TC-CTD-9: explain().result === compile().test() em 72 pares (12 definições × 6 eventos)', () => {
  const defs = [
    { when: { field: 'eventType', op: 'eq', value: 'rolecollection.update' } },
    { when: { field: 'eventType', op: 'neq', value: 'rolecollection.update' } },
    { when: { field: 'eventType', op: 'in', value: ['rolecollection.update', 'user.delete'] } },
    { when: { field: 'eventType', op: 'notIn', value: ['user.delete'] } },
    { when: { all: [{ field: 'eventType', op: 'contains', value: 'role' }, { field: 'actorId', op: 'notContains', value: 'sb-' }] } },
    { when: { any: [{ field: 'eventType', op: 'startsWith', value: 'role' }, { field: 'eventType', op: 'endsWith', value: 'delete' }] } },
    { when: { field: 'eventType', op: 'regex', value: '(?i)^ROLE' } },
    { when: { not: { field: 'eventType', op: 'notRegex', value: '^role' } } },
    { when: { field: 'objectStatus', op: 'exists' } },
    { when: { all: [{ field: 'count', op: 'gte', value: '3' }, { field: 'count', op: 'lt', value: '10' }] } },
    { when: { any: [{ field: 'loggedBy', op: 'eq', valueField: 'targetUserId' }, { field: 'count', op: 'gt', valueField: 'limite' }] } },
    { when: { all: [{ any: [{ field: 'eventType', op: 'contains', value: 'role' }, { field: 'category', op: 'eq', value: 'cf.audit' }] }, { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } }, { field: 'count', op: 'lte', value: '5' }] } },
  ];
  const eventos = [
    { eventType: 'rolecollection.update', actorId: 'ana', loggedBy: 'ana', targetUserId: 'ana', count: '4', limite: '2', objectStatus: 'OK', category: 'audit.security-events' },
    { eventType: 'user.delete', actorId: 'sb-robo', loggedBy: 'ana', targetUserId: 'bob', count: '12', limite: '20', category: 'cf.audit' },
    { eventType: 'ROLECOLLECTION.UPDATE', actorId: 'bia', count: '3', limite: '3', category: 'cf.audit' },
    {},                                                        // tudo ausente
    { eventType: 'rolecollection.update' },                    // só a chave da condição
    { eventType: 'trust.update', actorId: 'sb-x', loggedBy: 'x', targetUserId: 'y', count: 'nao-numero', limite: '1', objectStatus: '', category: 'audit.configuration' },
  ];

  let pares = 0;
  for (const def of defs) {
    const p = compile(def);
    for (const ev of eventos) {
      const esperado = p.test(ev);
      const ex = explain(def, ev);
      assert.strictEqual(ex.result, esperado,
        `divergência: ${JSON.stringify(def).slice(0, 80)} × ${JSON.stringify(ev).slice(0, 60)}`);
      // O veredito do explain também tem de bater com o caminhante direto.
      assert.strictEqual(ex.result, evaluateWhen(def.when, ev),
        'explain divergiu de evaluateWhen');
      // A raiz é sempre o último nó (pós-ordem) e é o `when`.
      assert.strictEqual(ex.nodes[ex.nodes.length - 1].path, 'when');
      assert.strictEqual(ex.nodes[ex.nodes.length - 1].result, esperado);
      // Nenhum nó carrega valor do evento — nem por engano, nem por operador.
      for (const n of ex.nodes) {
        assert.ok(!('value' in n), `nó vazou 'value': ${JSON.stringify(n)}`);
        assert.ok(!('actual' in n), `nó vazou 'actual': ${JSON.stringify(n)}`);
      }
      pares += 1;
    }
  }
  assert.strictEqual(pares, 72, `esperava 72 pares, rodou ${pares}`);

  // Contagem de nós = nós da árvore (o percurso não pula ramo).
  const composta = defs[11];
  assert.strictEqual(explain(composta, eventos[0]).nodes.length, 7,
    'o percurso pulou ramo — o curto-circuito não pode valer no diagnóstico');

  // Regra v1 não tem nós: explain recusa em vez de inventar um.
  assert.throws(() => explain({ field: 'eventType', operator: 'EQ', value: 'x' }, {}),
    (e) => e.code === 'rule_definition_invalid');
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.` : `\n${failures} caso(s) falharam.`);
process.exit(failures > 0 ? 1 : 0);
