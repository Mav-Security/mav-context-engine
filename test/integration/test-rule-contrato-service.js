#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-CTD-5/10/11/12/13/14/15 — o CONTRATO SERVIDO contra o SERVIÇO REAL
// (cds.test, perfil test/sqlite; contrato 0/42/FAIL). O unit
// `test/lib/test-rule-contrato.js` prova o resto.
//
// O que só ESTA suíte prova:
//   TC-CTD-5  (TC-MRA-05) `dryRunRule` aceita definição > 4000 caracteres — o
//             limite anterior valia inclusive em chamada programática
//             (`ASSERT_DATA_TYPE`, medido na ETAPA 0.4)
//   TC-CTD-10 as SEIS portas de definição recusam a mesma chave inválida com o
//             MESMO code e o MESMO caminho de nó — a sede única em ação
//   TC-CTD-11 `revertRule` recusa snapshot com chave fora do vocabulário e NÃO
//             cria versão (a porta que não validava)
//   TC-CTD-12 `describeRuleDefinition` responde no idioma do request
//   TC-CTD-13 `listRuleAttributes` publica `personalData`; capacidades servidas
//   TC-CTD-14 `explain` devolve nós sem valor, e só quando pedido
//   TC-CTD-15 Viewer descreve e lê capacidades; simular continua sendo de Admin
//
// Discriminadores (mutações — ETAPA 5.2 do PROMPT):
//   M-CTD-4 explain acrescenta value ao nó          → TC-CTD-14
//   M-CTD-6 revertRule sem validarDefinicao         → TC-CTD-11
//   M-CTD-7 dryRunRule.definition volta a String(4000) → TC-CTD-5
//   M-CTD-8 listAttributes sem personalData         → TC-CTD-13
//   M-CTD-9 before CREATE/UPDATE Rules sem knownKeys → TC-CTD-10
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Rejeição esperada: devolve o erro para inspeção de code/mensagem. */
async function rejects(promise, expectedCode) {
  try {
    await promise;
  } catch (e) {
    const code = e.code ?? e.error?.code ?? e.reason?.code;
    assert.strictEqual(String(code), expectedCode, `esperava code '${expectedCode}', veio '${code}' (${e.message})`);
    return e;
  }
  throw new Error(`esperava rejeição '${expectedCode}', mas a chamada teve sucesso`);
}

(async () => {
  const cds = require('@sap/cds');

  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Sources, Rules, RuleVersions } = srv.entities;
  const dbEvents = 'mav.context.Events';

  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));
  // Usuários REAIS do produto — `Privileged` passaria por cima das guardas.
  const viewer = new cds.User({ id: 'u-viewer-ctd', roles: ['Viewer'] });
  const admin = new cds.User({ id: 'u-admin-ctd', roles: ['Viewer', 'Admin'] });
  const asUser = (user, fn) => srv.tx({ user }, fn);

  // Chave que NÃO existe no vocabulário — o gate da ADR-0034 recusa.
  const CHAVE_INVALIDA = 'naoExisteNoVocabulario';
  const ARVORE_INVALIDA = { when: { all: [{ field: CHAVE_INVALIDA, op: 'eq', value: 'x' }] } };
  const CAMINHO_ESPERADO = 'when.all[0]';

  // ── TC-CTD-5: definição maior que o limite anterior ───────────────────────

  await check('TC-CTD-5 (TC-MRA-05): dryRunRule aceita definição de ~5.000 caracteres (o limite de String(4000) valia até em chamada programática)', async () => {
    const valores = Array.from({ length: 620 }, (_, i) => `v${String(i).padStart(4, '0')}`);
    const definition = JSON.stringify({ when: { field: 'eventType', op: 'in', value: valores } });
    assert.ok(definition.length > 4000, `o caso é vácuo se a definição não passa de 4000 (veio ${definition.length})`);

    const r = await call('dryRunRule', { definition, maxEvents: 5 });
    assert.ok(Number.isInteger(r.evaluated), 'a simulação não respondeu com contagem');

    // O contrato compilado também tem de dizer que não há teto de comprimento.
    const acao = cds.model.definitions['MainService.dryRunRule'];
    const p = acao.params.definition;
    assert.ok(!p.length, `o parâmetro voltou a ter teto de comprimento: ${p.length}`);
  });

  // ── TC-CTD-10: a sede única, exercitada pelas seis portas ─────────────────

  await check('TC-CTD-10: as SEIS portas de definição recusam a mesma chave inválida com o mesmo code e o mesmo nó', async () => {
    const recusas = [];
    const registra = (porta, e) => recusas.push([porta, String(e.message)]);

    // 1) CREATE da entidade
    registra('CREATE', await rejects(as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'ctd-create', definition: JSON.stringify(ARVORE_INVALIDA),
    }))), 'rule_definition_invalid'));

    // Linha válida, para as portas que precisam de uma regra existente.
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'ctd-base', field: 'eventType', operator: 'EQ', value: 'x',
    })));
    const base = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'ctd-base' })));

    // 2) PATCH da entidade
    registra('UPDATE', await rejects(as((tx) => tx.run(
      UPDATE(Rules).set({ field: null, operator: null, value: null, definition: JSON.stringify(ARVORE_INVALIDA) }).where({ ID: base.ID })
    )), 'rule_definition_invalid'));

    // 3) UpsertSimpleRule
    registra('UpsertSimpleRule', await rejects(
      call('UpsertSimpleRule', { name: 'ctd-upsert', definition: JSON.stringify(ARVORE_INVALIDA) }),
      'rule_definition_invalid'
    ));

    // A árvore inválida entra por ESCRITA DIRETA no banco (contornando o
    // `before`), porque é o único jeito de exercitar publish/copy/revert sobre
    // uma linha que o serviço nunca teria aceitado.
    const ruleId = cds.utils.uuid();
    await db.run(INSERT.into('mav.context.Rules').entries({
      ID: ruleId, name: 'ctd-suja', definition: JSON.stringify(ARVORE_INVALIDA),
      criticality: 'MEDIUM', cooldownMinutes: 60, notify: true, enabled: true, origin: 'USER',
    }));

    // 4) publishRule
    registra('publishRule', await rejects(call('publishRule', { rule: ruleId }), 'rule_definition_invalid'));
    // 5) copyRule
    registra('copyRule', await rejects(call('copyRule', { rule: ruleId }), 'rule_definition_invalid'));
    // 6) dryRunRule
    registra('dryRunRule', await rejects(
      call('dryRunRule', { definition: JSON.stringify(ARVORE_INVALIDA) }), 'rule_definition_invalid'
    ));

    assert.strictEqual(recusas.length, 6, 'faltou exercitar alguma porta');
    for (const [porta, mensagem] of recusas) {
      assert.ok(mensagem.includes(CAMINHO_ESPERADO),
        `a porta '${porta}' não nomeou o nó: ${mensagem}`);
      assert.ok(mensagem.includes(CHAVE_INVALIDA),
        `a porta '${porta}' não nomeou a chave: ${mensagem}`);
    }
  });

  // ── TC-CTD-11: revertRule valida antes de republicar ──────────────────────

  await check('TC-CTD-11: revertRule recusa snapshot com chave fora do vocabulário e NÃO cria versão', async () => {
    // Regra válida, publicada uma vez.
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'ctd-revert', field: 'eventType', operator: 'EQ', value: 'x',
    })));
    const rule = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'ctd-revert' })));
    await call('publishRule', { rule: rule.ID, note: 'v1' });

    // v2 gravada DIRETO no banco com uma chave que saiu do vocabulário — é o
    // estado que o revert republicaria sem perguntar.
    await db.run(INSERT.into('mav.context.RuleVersions').entries({
      rule_ID: rule.ID, versionNo: 2, origin: 'USER', note: 'semeada',
      definition: JSON.stringify({ ...ARVORE_INVALIDA, criticality: 'HIGH', cooldownMinutes: 60, notify: true, sources: [] }),
      publishedBy: 'fixture', publishedAt: new Date().toISOString(),
    }));

    const antes = await db.run(SELECT.from('mav.context.RuleVersions').where({ rule_ID: rule.ID }));
    const maiorAntes = Math.max(...antes.map((v) => v.versionNo));

    const e = await rejects(call('revertRule', { rule: rule.ID, toVersionNo: 2 }), 'rule_definition_invalid');
    assert.ok(String(e.message).includes(CAMINHO_ESPERADO), `a recusa não nomeou o nó: ${e.message}`);

    const depois = await db.run(SELECT.from('mav.context.RuleVersions').where({ rule_ID: rule.ID }));
    assert.strictEqual(depois.length, antes.length, 'o revert recusado criou linha em RuleVersions');
    assert.strictEqual(Math.max(...depois.map((v) => v.versionNo)), maiorAntes,
      'a maior versão mudou apesar da recusa');

    // Controle: reverter para a v1, que é válida, CONTINUA funcionando.
    const ok = await call('revertRule', { rule: rule.ID, toVersionNo: 1 });
    assert.ok(ok.versionNo > maiorAntes, 'o revert legítimo deixou de funcionar');
  });

  // ── TC-CTD-12: descrição servida, no idioma do request ────────────────────

  await check('TC-CTD-12: describeRuleDefinition responde em pt e en, nomeia o nó em erro e exige a definição', async () => {
    const arvore = JSON.stringify({ when: { all: [
      { field: 'eventType', op: 'contains', value: 'rolecollection' },
      { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
    ] } });

    const pt = await srv.tx({ user: admin, locale: 'pt' }, (tx) => tx.send('describeRuleDefinition', { definition: arvore }));
    assert.strictEqual(pt.valid, true);
    assert.strictEqual(pt.mode, 'tree');
    assert.ok(pt.summary.startsWith('TODAS('), `resumo pt inesperado: ${pt.summary}`);
    assert.deepStrictEqual(pt.referencedFields, ['eventType', 'actorId']);

    const en = await srv.tx({ user: admin, locale: 'en' }, (tx) => tx.send('describeRuleDefinition', { definition: arvore }));
    assert.ok(en.summary.startsWith('ALL('), `resumo en inesperado: ${en.summary}`);

    const ruim = await srv.tx({ user: admin, locale: 'pt' }, (tx) => tx.send('describeRuleDefinition', { definition: '{"when":{"any":[]}}' }));
    assert.strictEqual(ruim.valid, false);
    assert.strictEqual(ruim.errorPath, 'when.any');
    assert.strictEqual(ruim.summary, '');

    // O vocabulário do servidor é o mesmo do salvar: chave inexistente é inválida
    // aqui também, senão a tela mostraria verde e o salvar devolveria 400.
    const foraDoVocabulario = await srv.tx({ user: admin }, (tx) => tx.send('describeRuleDefinition', { definition: JSON.stringify(ARVORE_INVALIDA) }));
    assert.strictEqual(foraDoVocabulario.valid, false);
    assert.strictEqual(foraDoVocabulario.errorPath, CAMINHO_ESPERADO);

    await rejects(call('describeRuleDefinition', { definition: '   ' }), 'field_required');
  });

  // ── TC-CTD-13: catálogo com dado pessoal e capacidades servidas ───────────

  await check('TC-CTD-13: listRuleAttributes publica personalData e ruleDslCapabilities projeta as constantes', async () => {
    const attrs = await call('listRuleAttributes', {});
    const actorId = attrs.find((a) => a.key === 'actorId');
    const eventType = attrs.find((a) => a.key === 'eventType');
    assert.strictEqual(actorId.personalData, true, 'actorId deveria estar declarado como dado pessoal');
    assert.strictEqual(eventType.personalData, false, 'eventType não é dado pessoal');
    assert.ok(attrs.every((a) => typeof a.personalData === 'boolean'), 'personalData não-booleano na API');

    const caps = await call('ruleDslCapabilities', {});
    const doModulo = require(path.join(ROOT, 'srv/lib/rule-evaluator.js')).dslCapabilities();
    assert.deepStrictEqual(caps.treeOperators, doModulo.treeOperators);
    assert.deepStrictEqual(caps.valueFieldOperators, doModulo.valueFieldOperators);
    assert.deepStrictEqual(caps.aggregateMetrics, doModulo.aggregateMetrics);
    assert.strictEqual(caps.maxNodes, doModulo.maxNodes);
    assert.strictEqual(caps.maxDepth, doModulo.maxDepth);
    assert.strictEqual(caps.treeOperators.length, 15);
    // E3: a forma do valor chega preenchida pelo DESPACHO do serviço — um
    // handler que a removesse cai aqui.
    //
    // O que estas três linhas NÃO provam, e é preciso dizer: que o CDS declara
    // os campos. Medido em 2026-09-17 no @sap/cds desta árvore, nem o `send`
    // local nem o HTTP podam chave não declarada no tipo de retorno — apagar as
    // três linhas de `RuleDslCapabilities` deixa este caso VERDE. Quem guarda a
    // travessia é `node scripts/gen-openapi.js --check` (em `npm run lint:docs`),
    // que compara o contrato publicado com o CDS. Quem guarda o CONTEÚDO das
    // listas é TC-CTD-7, pelo veredito do compilador.
    assert.deepStrictEqual(caps.noValueOperators, doModulo.noValueOperators);
    assert.deepStrictEqual(caps.listValueOperators, doModulo.listValueOperators);
    assert.deepStrictEqual(caps.numericOperators, doModulo.numericOperators);
  });

  // ── TC-CTD-14: diagnóstico por nó, só quando pedido, sem valores ──────────

  await check('TC-CTD-14: explain devolve nós com presença e resultado, sem valor do evento, e só quando pedido', async () => {
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'ctd-fonte', scanEveryMinutes: 15 })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'ctd-fonte' })));
    const eventos = [
      { eventType: 'rolecollection.created', actorId: 'humano@mav' },   // casa
      { eventType: 'rolecollection.updated', actorId: 'sb-tecnico' },   // o `not` barra
      { eventType: 'user.created', actorId: 'humano@mav' },             // `contains` barra
    ];
    await db.run(INSERT.into(dbEvents).entries(eventos.map((e, i) => ({
      source_ID: fonte.ID,
      nativeEventId: `ctd-evt-${i}`,
      payloadHash: `ctd-h${i}`,
      occurredAt: new Date(Date.now() - (i + 1) * 60000).toISOString(),
      actorId: e.actorId,
      normalized: JSON.stringify(e),
    }))));

    const arvore = JSON.stringify({ when: { all: [
      { field: 'eventType', op: 'contains', value: 'rolecollection' },
      { not: { field: 'actorId', op: 'startsWith', value: 'sb-' } },
    ] } });

    const com = await call('dryRunRule', { definition: arvore, source: fonte.ID, explain: true });
    assert.strictEqual(com.matched, 1, `esperava 1 match, veio ${com.matched}`);
    assert.strictEqual(com.explanations.length, com.sample.length,
      'um diagnóstico por evento da amostra');
    assert.ok(com.explanations.length >= 1, 'a amostra veio vazia — o caso seria vácuo');

    for (const ex of com.explanations) {
      assert.ok(ex.event, 'o diagnóstico não identifica o evento');
      assert.strictEqual(typeof ex.result, 'boolean');
      assert.ok(ex.nodes.length >= 3, `esperava ao menos 3 nós, veio ${ex.nodes.length}`);
      for (const n of ex.nodes) {
        assert.ok(n.path, 'nó sem caminho');
        assert.ok(['all', 'any', 'not', 'leaf'].includes(n.nodeType), `nodeType inválido: ${n.nodeType}`);
        assert.strictEqual(typeof n.result, 'boolean');
        // O contrato NÃO tem campo de valor — nem no CDS, nem na resposta.
        assert.ok(!('value' in n), `nó vazou 'value': ${JSON.stringify(n)}`);
        assert.ok(!('actual' in n), `nó vazou 'actual': ${JSON.stringify(n)}`);
      }
      const folhas = ex.nodes.filter((n) => n.nodeType === 'leaf');
      assert.ok(folhas.every((f) => typeof f.present === 'boolean'), 'folha sem `present`');
      assert.strictEqual(ex.nodes[ex.nodes.length - 1].path, 'when', 'a raiz não é o último nó');
      assert.strictEqual(ex.nodes[ex.nodes.length - 1].result, ex.result);
    }

    // Sem pedir: mesma resposta de sempre.
    const sem = await call('dryRunRule', { definition: arvore, source: fonte.ID });
    assert.deepStrictEqual(sem.explanations, [], 'explanations veio preenchido sem explain:true');
    assert.strictEqual(sem.matched, com.matched, 'pedir diagnóstico mudou o veredito');

    // Regra simples não tem nós: responde vazio em vez de estourar.
    const v1 = await call('dryRunRule', {
      definition: JSON.stringify({ field: 'eventType', operator: 'CONTAINS', value: 'rolecollection' }),
      source: fonte.ID, explain: true,
    });
    assert.deepStrictEqual(v1.explanations, [], 'modo v1 deveria responder sem diagnóstico');
    assert.ok(v1.matched >= 1, 'o controle do modo v1 não casou nada');
  });

  // ── TC-CTD-15: papéis ─────────────────────────────────────────────────────

  await check('TC-CTD-15: Viewer descreve e lê capacidades; simular continua sendo de Admin', async () => {
    const arvore = JSON.stringify({ when: { field: 'eventType', op: 'exists' } });

    const d = await asUser(viewer, (tx) => tx.send('describeRuleDefinition', { definition: arvore }));
    assert.strictEqual(d.valid, true, 'Viewer não conseguiu descrever uma definição');
    const c = await asUser(viewer, (tx) => tx.send('ruleDslCapabilities', {}));
    assert.strictEqual(c.treeOperators.length, 15, 'Viewer não conseguiu ler as capacidades');

    // Simular lê eventos do tenant: continua exigindo Admin.
    await assert.rejects(
      asUser(viewer, (tx) => tx.send('dryRunRule', { definition: arvore })),
      (e) => String(e.code ?? e.error?.code) === '403' || /forbidden|not allowed/i.test(e.message),
      'Viewer não deveria simular'
    );
    const r = await asUser(admin, (tx) => tx.send('dryRunRule', { definition: arvore, maxEvents: 5 }));
    assert.ok(Number.isInteger(r.evaluated), 'Admin não conseguiu simular');
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures > 0 ? 1 : 0);
})().catch((e) => { say(`FAIL (fatal): ${e.stack || e.message}`); process.exit(1); });
