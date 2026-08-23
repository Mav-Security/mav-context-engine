#!/usr/bin/env node
'use strict';

// TC-PORT-1..14 — porte do corpus de Audit Log para content pack e afinidade
// por conector (cds.test, sqlite em memória; contrato 0/42/FAIL).
//
// O que cada bloco protege:
//   TC-PORT-1   a derivação: 32 regras (28 evento + 4 agregação), o conjunto
//               EXATO de `ruleKey` congelado na derivação de 2026-08-23.
//   TC-PORT-2   `assertValid` aceita regra com `definition` (árvore e agregação).
//   TC-PORT-3   `assertValid` RECUSA chave fora do vocabulário — na folha, no
//               `valueField` e no `groupBy`.
//   TC-PORT-4   `installContentPack` grava a ÁRVORE na regra E no snapshot v1.
//   TC-PORT-5   matriz gerenciada: 32 vínculos, `sortOrder` = ordem do arquivo,
//               agregação primeiro (a ordem editorial é decisão, não acidente),
//               `active: false`.
//   TC-PORT-6   regra de rajada portada DETECTA: 3 falhas na janela → 1 achado.
//   TC-PORT-7   paridade PACK×TABELA: todo `value` de igualdade casa o que os
//               mappers emitem para as chaves normalizadas.
//   TC-PORT-8   i18n: as 32 têm `name` e `description` em pt E en.
//   TC-PORT-9   idempotência: reinstalar devolve `skipped: true`, sem duplicar.
//   TC-PORT-10  retrocompat: o `btp-audit-baseline` continua com 6 regras.
//   TC-PORT-11  afinidade: a matriz do corpus NÃO avalia fonte de outro conector.
//   TC-PORT-12  afinidade, os dois casos NULL: matriz NULL avalia todas; fonte
//               NULL é avaliada por matriz com afinidade (na dúvida, avalia).
//   TC-PORT-13  `revertRule` recusa em regra PACK (revert = customização).
//   TC-PORT-14  `revertRule` de regra USER de ÁRVORE restaura `Rules.definition`.
//
// Mutações que a bateria discrimina (reverter após cada, conferindo por hash):
//   M-PORT-1  content-packs.js: `assertValid` volta a compilar a regra crua  → TC-PORT-2
//   M-PORT-2  service.js: install volta a descartar `definition`             → TC-PORT-4
//   M-PORT-3  content-packs.js: `assertValid` sem `knownKeys`                → TC-PORT-3
//   M-PORT-4  o pack: trocar uma chave traduzida pela do vocabulário de origem → TC-PORT-3
//   M-PORT-5  classifier.js: remover o filtro de afinidade                   → TC-PORT-11
//   M-PORT-6  service.js: remover a guarda de `origin PACK` do revertRule    → TC-PORT-13
//   M-PORT-7  service.js: revertRule volta a não gravar `definition`         → TC-PORT-14
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const packs = require('../../srv/lib/content-packs.js');
const ruleAttributes = require('../../srv/lib/rule-attributes.js');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const PACK_ID = 'btp-auditlog-corpus';

// Conjunto CONGELADO da derivação por script (cruzamento campo × tabela de
// tradução sobre o corpus de origem, 2026-08-23): 32 portáveis de 56. Regra
// acrescentada, removida ou renomeada quebra este caso — que é o ponto: a lista
// não existe em arquivo nenhum do outro lado, e sem âncora ela deriva em silêncio.
const RULE_KEYS_ESPERADAS = [
  'access-group-create', 'access-group-delete', 'access-group-role-add',
  'access-group-role-remove', 'access-group-update', 'access-principal-grant',
  'access-principal-grant-self', 'access-principal-revoke', 'access-principal-revoke-self',
  'auth-client-auth-failed-burst', 'auth-idp-create', 'auth-idp-delete', 'auth-idp-update',
  'conn-dest-create', 'conn-dest-delete', 'conn-dest-update',
  'cred-dest-cert-upload', 'cred-dest-secret-change', 'cred-oauth-client-create',
  'cred-oauth-client-delete', 'int-credential-change', 'int-iflow-deploy',
  'int-jdbc-datasource-change', 'int-keystore-backup', 'int-security-material-change',
  'mass-role-revoke', 'mass-subaccount-delete-prod', 'mass-user-delete',
  'plat-entitlement-change', 'plat-quota-change', 'plat-subaccount-create',
  'plat-subaccount-delete',
];
const AGREGACOES_ESPERADAS = [
  'auth-client-auth-failed-burst', 'mass-role-revoke',
  'mass-subaccount-delete-prod', 'mass-user-delete',
];

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

async function rejects(promise, expectedCode) {
  try { await promise; }
  catch (e) {
    const code = e.code ?? e.error?.code ?? e.reason?.code;
    assert.strictEqual(String(code), expectedCode, `esperava code '${expectedCode}', veio '${code}' (${e.message})`);
    return e;
  }
  throw new Error(`esperava rejeição '${expectedCode}', mas a chamada teve sucesso`);
}

(async () => {
  const cds = require('@sap/cds');
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
    ]);
  } catch (e) {
    say(`SKIP: MainService não bootável localmente via cds.test — ${e.message}`);
    process.exit(42);
  }

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const {
    Sources, Rules, RuleVersions, RuleMatrices, MatrixRules, ContentPacks,
  } = srv.entities;
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const asDb = (fn) => db.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  const corpus = packs.byId(PACK_ID);
  const vocab = ruleAttributes.catalogFields().map((f) => f.key);

  // ══ Catálogo — sem tocar o banco ═════════════════════════════════════════

  await check('TC-PORT-1: 32 regras derivadas (28 evento + 4 agregação), conjunto congelado', () => {
    assert.ok(corpus, `pack '${PACK_ID}' não está no catálogo`);
    assert.strictEqual(corpus.rules.length, 32, `pack com ${corpus.rules.length} regras`);

    const chaves = corpus.rules.map((r) => r.ruleKey).sort();
    assert.deepStrictEqual(chaves, [...RULE_KEYS_ESPERADAS].sort(),
      'o conjunto de ruleKey divergiu da derivação congelada');

    const agg = corpus.rules.filter((r) => r.definition?.aggregate).map((r) => r.ruleKey).sort();
    assert.deepStrictEqual(agg, [...AGREGACOES_ESPERADAS].sort(),
      'as regras de agregação não são as 4 derivadas');
    assert.strictEqual(corpus.rules.length - agg.length, 28, 'as de evento não são 28');

    // Toda regra é de ÁRVORE: nenhuma do corpus é v1 discreta.
    for (const r of corpus.rules) {
      assert.ok(r.definition?.when, `regra '${r.ruleKey}' sem árvore em 'definition'`);
      assert.strictEqual(r.field, undefined, `regra '${r.ruleKey}' com 'field' discreto`);
    }

    // Proveniência (P6): cada regra cita o ruleId de origem.
    for (const r of corpus.rules) {
      assert.match(String(r.source ?? ''), /rules-baseline\.jsonl ruleId=/,
        `regra '${r.ruleKey}' sem citação da fonte de origem`);
    }
  });

  await check('TC-PORT-2: assertValid ACEITA árvore e agregação em `definition`', () => {
    assert.strictEqual(packs.assertValid(corpus), true, 'o pack real foi recusado');

    // Discriminador direto do M-PORT-1: uma regra de agregação sozinha. Se o
    // `assertValid` voltar a compilar a regra CRUA, a árvore fica invisível, a
    // regra cai no modo v1 e a recusa vem como "'field' é obrigatório".
    const soAgregacao = {
      packId: 'x', name: { pt: 'P', en: 'P' }, area: 'SECURITY', version: '1.0.0',
      rules: [{
        ruleKey: 'k', name: { pt: 'R', en: 'R' },
        definition: {
          when: { all: [{ field: 'category', op: 'eq', value: 'audit.security-events' }] },
          aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 10 } },
        },
      }],
    };
    assert.strictEqual(packs.assertValid(soAgregacao), true, 'regra de agregação em `definition` foi recusada');
  });

  await check('TC-PORT-3: assertValid RECUSA chave fora do vocabulário (folha, valueField e groupBy)', () => {
    const pack = (definition) => ({
      packId: 'x', name: { pt: 'P', en: 'P' }, area: 'SECURITY', version: '1.0.0',
      rules: [{ ruleKey: 'k', name: { pt: 'R', en: 'R' }, definition }],
    });
    const recusa = (definition, trecho, rotulo) => {
      assert.throws(
        () => packs.assertValid(pack(definition), { knownKeys: vocab }),
        (e) => e.code === 'content_pack_invalid' && new RegExp(trecho).test(e.detail || e.message),
        `${rotulo}: aceito (o gate de vocabulário ficou inerte)`,
      );
    };
    // Folha: o caso que o corpus portado torna provável — um `field` do
    // vocabulário de ORIGEM esquecido na tradução.
    recusa({ when: { all: [{ field: 'crudTypeResolved', op: 'eq', value: 'CREATE' }] } },
      'crudTypeResolved', 'folha com chave de origem');
    recusa({ when: { all: [{ field: 'onBehalfOf', op: 'eq', valueField: 'message.object.id.user_id' }] } },
      'valueField', 'valueField com chave de origem');
    recusa({
      when: { all: [{ field: 'category', op: 'eq', value: 'x' }] },
      aggregate: { window: '10m', groupBy: ['user'], metric: 'count', threshold: { op: 'gte', value: 3 } },
    }, 'groupBy', 'groupBy com chave de origem');

    // E o gate não ficou paranoico: as chaves traduzidas passam.
    assert.strictEqual(
      packs.assertValid(pack({ when: { all: [{ field: 'crudType', op: 'eq', value: 'CREATE' }] } }), { knownKeys: vocab }),
      true, 'chave legítima foi recusada — o gate virou paranoico');
  });

  await check('TC-PORT-8: as 32 têm name e description em pt E en', () => {
    for (const r of corpus.rules) {
      for (const campo of ['name', 'description']) {
        const v = r[campo];
        assert.ok(v && typeof v === 'object', `'${r.ruleKey}'.${campo} não é {pt,en}`);
        for (const lang of ['pt', 'en']) {
          assert.ok(v[lang] && String(v[lang]).trim(), `'${r.ruleKey}'.${campo}.${lang} vazio`);
        }
      }
    }
    for (const campo of ['name', 'description']) {
      for (const lang of ['pt', 'en']) {
        assert.ok(corpus[campo]?.[lang], `cabeçalho do pack sem ${campo}.${lang}`);
      }
    }
  });

  await check('TC-PORT-16: cada regra dispara contra o PAYLOAD REAL do seu conector', () => {
    // O teste que faltava, e o mais caro de descobrir tarde: traduzir o `field`
    // fielmente NÃO garante que a regra case. `attributes` e `secData` entram
    // como estrutura-em-string (ADR-0034 r.2), e a string é `JSON.stringify` do
    // array de `{name, old, new}` — quando `new` é texto simples as aspas ficam
    // simples, quando é JSON aninhado ficam ESCAPADAS. O motor de origem
    // achatava de outro jeito, então literal herdado erra nos DOIS sentidos, e
    // o resultado é uma regra instalada, publicada, avaliada a cada evento e
    // MUDA — o modo de falha que o Contexto da ADR-0022 nomeia.
    //
    // A prova é passar o payload REAL do conector pelo normalizador DESTE
    // produto e exigir o veredito esperado. Os payloads são cópia adaptada com
    // fonte citada (campo `origem`), nunca leitura cross-repo em runtime.
    const { casos } = require('../fixtures/auditlog-payloads-referencia.json');
    const { normalize } = require('../../srv/connectors/normalize.js');
    const { compile } = require('../../srv/lib/rule-evaluator.js');

    assert.ok(casos.length >= 29, `só ${casos.length} payloads de referência — a fixture encolheu`);
    const mudas = [];
    const barulhentas = [];
    for (const caso of casos) {
      const regra = corpus.rules.find((r) => r.ruleKey === caso.ruleKey);
      assert.ok(regra, `fixture cita '${caso.ruleKey}', que não está no pack`);
      const evento = JSON.parse(normalize('AUDITLOG', caso.raw).normalized);
      const casou = compile(regra.definition, { knownKeys: vocab }).test(evento);
      if (caso.casa && !casou) mudas.push(`${caso.ruleKey} (${caso.origem})`);
      if (!caso.casa && casou) barulhentas.push(`${caso.ruleKey} (${caso.origem})`);
    }
    assert.deepStrictEqual(mudas, [],
      `regra MUDA contra o payload real do próprio conector: ${mudas.join(', ')}`);
    // Os negativos são exemplos que o catálogo documenta como não-casos (ator de
    // sistema, subconta não-produtiva): casar neles seria alarme falso.
    assert.deepStrictEqual(barulhentas, [],
      `regra casou um exemplo que o catálogo marca como NÃO-caso: ${barulhentas.join(', ')}`);
  });

  await check('TC-PORT-7: paridade PACK×TABELA — os valores de igualdade casam o que a ingestão emite', () => {
    const { CANONICAL_TABLE } = require('../../srv/connectors/normalize.js');
    // `category` é a chave que a árvore usa para escolher a porta do conector:
    // valor que nenhum mapper emite = regra que nunca casa nada.
    const categorias = new Set(Object.keys(CANONICAL_TABLE));
    const folhas = [];
    const anda = (no) => {
      if (!no || typeof no !== 'object') return;
      if (Array.isArray(no.all)) no.all.forEach(anda);
      if (Array.isArray(no.any)) no.any.forEach(anda);
      if (no.not) anda(no.not);
      if (no.field) folhas.push(no);
    };
    corpus.rules.forEach((r) => anda(r.definition.when));

    const deCategoria = folhas.filter((f) => f.field === 'category' && f.op === 'eq');
    assert.ok(deCategoria.length >= 20, `só ${deCategoria.length} folhas de category — a varredura ficou cega`);
    for (const f of deCategoria) {
      assert.ok(categorias.has(f.value), `category '${f.value}' não é emitida por mapper nenhum`);
    }
    // Toda folha endereça o vocabulário (a mesma prova do TC-WDG-10, aqui
    // ancorada no pack novo).
    for (const f of folhas) {
      assert.ok(vocab.includes(f.field), `folha endereça '${f.field}', fora do vocabulário`);
      if (f.valueField) assert.ok(vocab.includes(f.valueField), `valueField '${f.valueField}' fora do vocabulário`);
    }
  });

  // ══ Instalação ═══════════════════════════════════════════════════════════

  let matrixId;
  await check('TC-PORT-4: install grava a ÁRVORE na regra e no snapshot v1', async () => {
    const r = await call('installContentPack', { packId: PACK_ID });
    assert.strictEqual(r.rulesCreated, 32, `instalou ${r.rulesCreated} regras`);
    matrixId = r.matrixId;

    const regras = await as((tx) => tx.run(SELECT.from(Rules).where({ pack_packId: PACK_ID })));
    assert.strictEqual(regras.length, 32, `${regras.length} regras no banco`);
    const semArvore = regras.filter((g) => !g.definition).map((g) => g.ruleKey);
    assert.deepStrictEqual(semArvore, [],
      `regras instaladas INERTES (definition NULL): ${semArvore.join(', ')} — o install voltou a descartar a árvore`);

    // O SNAPSHOT é o que a avaliação consome: árvore perdida aqui é alarme mudo
    // mesmo com a coluna da regra preenchida.
    const ids = regras.map((g) => g.ID);
    const vs = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('rule_ID', 'definition').where({ rule_ID: { in: ids } })));
    assert.strictEqual(vs.length, 32, `${vs.length} snapshots publicados`);
    const comWhen = vs.filter((v) => String(v.definition).includes('"when"'));
    assert.strictEqual(comWhen.length, 32, `só ${comWhen.length} snapshots com 'when'`);
    const comAgg = vs.filter((v) => String(v.definition).includes('"aggregate"'));
    assert.strictEqual(comAgg.length, 4,
      `${comAgg.length} snapshots com bloco 'aggregate' — esperados 4 (o limiar não viajou)`);
  });

  await check('TC-PORT-5: matriz gerenciada — 32 vínculos na ordem do arquivo, agregação primeiro, INATIVA', async () => {
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: matrixId })));
    assert.strictEqual(m.origin, 'MAV', `origin '${m.origin}'`);
    assert.strictEqual(m.active, false, 'a matriz gerenciada nasceu ATIVA (ADR-0024 d.4)');
    assert.strictEqual(m.connectorType, 'AUDITLOG', `connectorType '${m.connectorType}' — a afinidade do pack não foi herdada`);

    const bindings = await as((tx) => tx.run(SELECT.from(MatrixRules).where({ matrix_ID: matrixId })));
    assert.strictEqual(bindings.length, 32, `${bindings.length} vínculos`);

    const regras = await as((tx) => tx.run(SELECT.from(Rules).columns('ID', 'ruleKey').where({ pack_packId: PACK_ID })));
    const chavePorId = Object.fromEntries(regras.map((g) => [g.ID, g.ruleKey]));
    const naOrdem = [...bindings].sort((a, b) => a.sortOrder - b.sortOrder).map((b) => chavePorId[b.rule_ID]);
    const doArquivo = corpus.rules.map((r) => r.ruleKey);
    assert.deepStrictEqual(naOrdem, doArquivo,
      'o `sortOrder` deixou de seguir a ordem do arquivo — com firstMatchWins isso muda quem vence');

    // Ordem EDITORIAL (PLAN §3.3): as 4 de agregação abrem o arquivo. É decisão
    // de projeto, não acidente — e vira precedência quando firstMatchWins liga.
    assert.deepStrictEqual(doArquivo.slice(0, 4).sort(), [...AGREGACOES_ESPERADAS].sort(),
      'as 4 regras de agregação deixaram de abrir o arquivo');
  });

  await check('TC-PORT-9: reinstalar é idempotente (skipped, sem duplicar)', async () => {
    const r = await call('installContentPack', { packId: PACK_ID });
    assert.strictEqual(r.skipped, true, 'a reinstalação NÃO foi pulada');
    assert.strictEqual(r.rulesCreated, 0, `criou ${r.rulesCreated} regras na 2ª passada`);
    assert.strictEqual(r.matrixId, matrixId, 'a 2ª passada devolveu outra matriz');
    const regras = await as((tx) => tx.run(SELECT.from(Rules).where({ pack_packId: PACK_ID })));
    assert.strictEqual(regras.length, 32, `${regras.length} regras após reinstalar — duplicou`);
  });

  await check('TC-PORT-10: retrocompat — o btp-audit-baseline continua instalando com 6 regras', async () => {
    const r = await call('installContentPack', { packId: 'btp-audit-baseline' });
    assert.strictEqual(r.rulesCreated, 6, `baseline instalou ${r.rulesCreated} regras`);
    const regras = await as((tx) => tx.run(SELECT.from(Rules).where({ pack_packId: 'btp-audit-baseline' })));
    // Pack v1 discreto: `definition` NULL e as colunas preenchidas — o modo
    // antigo não foi contaminado pelo novo.
    for (const g of regras) {
      assert.strictEqual(g.definition, null, `regra '${g.ruleKey}' do baseline ganhou 'definition'`);
      assert.strictEqual(g.field, 'eventType', `regra '${g.ruleKey}' perdeu o modo v1`);
    }
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: r.matrixId })));
    assert.strictEqual(m.connectorType, null,
      'pack sem afinidade declarada gerou matriz com connectorType — NULL é "todas as fontes"');
    const packsRow = await as((tx) => tx.run(SELECT.from(ContentPacks)));
    assert.strictEqual(packsRow.length, 2, `${packsRow.length} packs instalados`);
  });

  // ══ revertRule (ETAPA 3b) ════════════════════════════════════════════════

  await check('TC-PORT-13: revertRule RECUSA em regra PACK (revert = customização)', async () => {
    const regra = await as((tx) => tx.run(SELECT.one.from(Rules).where({ pack_packId: PACK_ID, ruleKey: 'access-group-create' })));
    assert.ok(regra, 'fixture: regra do pack não encontrada');
    assert.strictEqual(regra.baselineProtected, false, 'fixture inválida: a regra está protegida, e aí a recusa viria da OUTRA guarda');

    const antes = await as((tx) => tx.run(SELECT.one.from(Rules).columns('definition').where({ ID: regra.ID })));
    await rejects(call('revertRule', { rule: regra.ID, toVersionNo: 1 }), 'rule_pack_content_immutable');
    const depois = await as((tx) => tx.run(SELECT.one.from(Rules).columns('definition').where({ ID: regra.ID })));
    assert.strictEqual(depois.definition, antes.definition, 'a recusa não impediu a escrita');
  });

  await check('TC-PORT-19: `connectorType` é persistido aparado — espaço de borda não desliga a fonte', async () => {
    // O guard de regime apara o valor só para CONSULTAR o registry, então um
    // payload com espaços passa na validação. Se ele for gravado verbatim, tudo
    // que compara por igualdade falha em SILÊNCIO: o filtro de afinidade pula a
    // matriz certa, a porta push recusa toda entrega e a ingestão recusa o lote
    // — com a fonte criada "com sucesso". Medido antes do fix: 1 matriz elegível
    // com o valor exato, 0 com o valor espaçado.
    // Fonte PUSH: o regime XOR proíbe `destinationName` quando há
    // `connectorType`, então a fonte espaçada nasce sem destination.
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      scanEveryMinutes: 15, connectorType: '  S4_EVENTS  ',
    })));
    const s = await as((tx) => tx.run(SELECT.one.from(Sources)
      .columns('connectorType').where({ connectorType: { like: '%S4_EVENTS%' } })));
    assert.ok(s, 'a fonte push com valor espaçado não foi criada — a fixture não chegou ao ponto medido');
    assert.strictEqual(s.connectorType, 'S4_EVENTS',
      `persistido ${JSON.stringify(s.connectorType)} — o valor com espaço deixa de casar por igualdade em todo consumidor`);
  });

  await check('TC-PORT-18: o discriminador da guarda não é gravável por quem ela restringe', async () => {
    // `origin` e `baselineProtected` decidem se a regra é conteúdo gerenciado.
    // Enquanto o PATCH os aceitava, a família inteira de guardas do ADR-0022 era
    // contornável por UMA linha de payload: medido antes do fix — `origin:'USER'`
    // ACEITO numa regra do pack e, a partir dali, PATCH de conteúdo e
    // `revertRule` passando, com `pack_packId` ainda apontando para o pack.
    const r = await as((tx) => tx.run(SELECT.one.from(Rules)
      .where({ pack_packId: PACK_ID, ruleKey: 'access-group-update' })));
    assert.strictEqual(r.origin, 'PACK', 'fixture: a regra precisa ser do pack');

    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ origin: 'USER' }).where({ ID: r.ID }))),
      'rule_pack_content_immutable');
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ baselineProtected: true }).where({ ID: r.ID }))),
      'rule_pack_content_immutable');

    const depois = await as((tx) => tx.run(SELECT.one.from(Rules).columns('origin', 'baselineProtected').where({ ID: r.ID })));
    assert.strictEqual(depois.origin, 'PACK', 'a procedência foi reescrita apesar da recusa');
    assert.strictEqual(depois.baselineProtected, false, 'a proteção foi reescrita apesar da recusa');

    // E o ESTADO operacional continua do cliente — a guarda não pode ter virado
    // um "somente leitura" que obriga a copiar o pack para silenciar uma regra.
    await as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: r.ID })));
    const silenciada = await as((tx) => tx.run(SELECT.one.from(Rules).columns('enabled').where({ ID: r.ID })));
    assert.strictEqual(silenciada.enabled, false, 'a guarda ficou larga demais: o cliente perdeu o kill-switch da regra');
    await as((tx) => tx.run(UPDATE(Rules).set({ enabled: true }).where({ ID: r.ID })));
  });

  await check('TC-PORT-17: copyRule leva a ÁRVORE junto — a via sancionada não pode nascer vazia', async () => {
    // Conteúdo de pack é imutável no tenant; quem precisa customizar, ou
    // restaurar uma versão anterior, COPIA e mexe na cópia. Se a cópia perde a
    // árvore, a única saída vira um beco: a regra copiada nasce com as duas
    // colunas de modo vazias — sem condição nenhuma — e ainda discordando do
    // próprio snapshot v1, que é montado da regra original. Era invisível
    // enquanto todo pack era v1 discreto; com o corpus (32 regras de árvore) o
    // defeito passa a ser o caso normal.
    const orig = await as((tx) => tx.run(SELECT.one.from(Rules)
      .where({ pack_packId: PACK_ID, ruleKey: 'mass-user-delete' })));
    assert.ok(orig?.definition, 'fixture: a regra de origem precisa estar em modo árvore');

    const r = await call('copyRule', { rule: orig.ID });
    const copia = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID ?? r })));

    assert.ok(copia.definition, 'a CÓPIA nasceu sem `definition` — regra sem condição nenhuma');
    assert.deepStrictEqual(JSON.parse(copia.definition), JSON.parse(orig.definition),
      'a árvore da cópia não é a da origem');
    assert.ok(JSON.parse(copia.definition).aggregate, 'o bloco `aggregate` não acompanhou a cópia');
    assert.strictEqual(copia.origin, 'USER', 'a cópia não é do cliente');
    assert.strictEqual(copia.baselineProtected, false, 'a cópia herdou proteção');

    // Linha e snapshot têm de concordar desde o nascimento.
    const v1 = await as((tx) => tx.run(SELECT.one.from(RuleVersions)
      .columns('definition').where({ rule_ID: copia.ID, versionNo: 1 })));
    assert.ok(String(v1.definition).includes('"when"'),
      'o snapshot v1 da cópia perdeu a árvore');
    assert.ok(String(v1.definition).includes('"aggregate"'),
      'o snapshot v1 da cópia perdeu o bloco de limiar');
  });

  await check('TC-PORT-14: revertRule de regra USER de ÁRVORE restaura Rules.definition', async () => {
    const V1 = { when: { all: [{ field: 'eventType', op: 'eq', value: 'porte-v1' }] } };
    const V2 = { when: { all: [{ field: 'eventType', op: 'eq', value: 'porte-v2' }] } };
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'porte-tree', definition: JSON.stringify(V1),
      criticality: 'HIGH', cooldownMinutes: 60, notify: true, enabled: true, origin: 'USER',
    })));
    const r = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'porte-tree' })));
    await call('publishRule', { rule: r.ID, note: 'v1' });
    await as((tx) => tx.run(UPDATE(Rules).set({ definition: JSON.stringify(V2) }).where({ ID: r.ID })));
    await call('publishRule', { rule: r.ID, note: 'v2' });

    await call('revertRule', { rule: r.ID, toVersionNo: 1 });
    const depois = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID })));
    // Sem gravar `definition` no espelhamento, a v3 publicada carrega a árvore
    // da v1 e a LINHA continua na v2 — e o publishMatrix seguinte, que monta o
    // snapshot lendo `Rules.definition`, desfaz a reversão sozinho.
    assert.ok(String(depois.definition).includes('porte-v1'),
      `a linha continua na v2 após o revert: ${depois.definition}`);

    // A DIREÇÃO QUE IMPORTA, e que as asserções de "modo oposto zerado" não
    // provam sozinhas: numa regra que SEMPRE foi árvore, `field`/`value` já
    // eram NULL, então exigi-los NULL passaria com e sem o fix — tautologia.
    // O caso real é a linha que MUDA de modo: v1 discreta → árvore → revert
    // para a v1. Aí o espelhamento tem de repor as discretas E limpar a árvore
    // no MESMO UPDATE, senão os dois modos coexistem (ADR-0033 r.2) — e
    // `set({campo: undefined})` grava NULL, não ignora (pitfalls §3.1c).
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'porte-modo', field: 'eventType', operator: 'EQ', value: 'discreta-v1',
      criticality: 'HIGH', cooldownMinutes: 60, notify: true, enabled: true, origin: 'USER',
    })));
    const m = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'porte-modo' })));
    await call('publishRule', { rule: m.ID, note: 'v1-discreta' });
    await as((tx) => tx.run(UPDATE(Rules)
      .set({ field: null, operator: null, value: null, definition: JSON.stringify(V2) })
      .where({ ID: m.ID })));
    await call('publishRule', { rule: m.ID, note: 'v2-arvore' });

    await call('revertRule', { rule: m.ID, toVersionNo: 1 });
    const volta = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: m.ID })));
    assert.strictEqual(volta.field, 'eventType', 'o revert para v1 discreta não repôs `field`');
    assert.strictEqual(volta.value, 'discreta-v1', 'o revert para v1 discreta não repôs `value`');
    assert.strictEqual(volta.definition, null,
      `os DOIS modos ficaram na linha: definition=${volta.definition} com field preenchido`);
  });

  // ══ Afinidade e detecção ═════════════════════════════════════════════════

  const { classifyPending } = require('../../srv/lib/classifier.js');
  const silent = { info() {}, warn() {}, error() {}, debug() {} };
  const FINDINGS = 'mav.context.Findings';
  const EVENTS = 'mav.context.Events';

  /**
   * Fonte de teste. `tipoNaColuna` grava `Sources.connectorType` — o que o
   * produto faz APENAS no regime PUSH (a coluna é push-only, ADR-0023). No PULL
   * ela fica NULL e o tipo chega ao classificador por PARÂMETRO, resolvido da
   * destination pelo scan: é assim que os casos de afinidade abaixo o passam.
   * Gravar a coluna numa fonte pull seria medir um estado que o produto nunca
   * produz — e o filtro pareceria funcionar sem estar ligado a nada.
   */
  async function seedSource(destino, tipoNaColuna = null) {
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: destino, scanEveryMinutes: 15,
    })));
    const s = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: destino })));
    if (tipoNaColuna !== null) {
      await asDb((tx) => tx.run(UPDATE('mav.context.Sources').set({ connectorType: tipoNaColuna }).where({ ID: s.ID })));
    }
    return s.ID;
  }

  /** Semeia N eventos de falha de autenticação do MESMO principal. */
  async function seedRajada(sourceId, n, principal, instante) {
    const linhas = [];
    for (let i = 0; i < n; i++) {
      linhas.push({
        source_ID: sourceId,
        nativeEventId: `${principal}-${i}-${instante}`,
        payloadHash: `h-${principal}-${i}-${instante}`,
        occurredAt: instante,
        eventType: 'authentication.failed',
        normalized: JSON.stringify({
          category: 'audit.security-events',
          eventName: 'PrincipalAuthenticationFailure',
          principalRef: principal,
          eventType: 'authentication.failed',
        }),
      });
    }
    await asDb((tx) => tx.run(INSERT.into(EVENTS).entries(linhas)));
  }

  const limparAchados = () => asDb(async (tx) => {
    await tx.run(DELETE.from(FINDINGS));
    await tx.run(DELETE.from(EVENTS));
    await tx.run(DELETE.from('mav.context.AggregateStates'));
    await tx.run(DELETE.from('mav.context.AggregateContributions'));
    await tx.run(DELETE.from('mav.context.CooldownStates'));
  });

  await check('TC-PORT-6: a regra de rajada portada DETECTA (3 na janela → 1 achado)', async () => {
    // A matriz precisa estar ATIVA e os eventos vêm DEPOIS (ADR-0024 d.4:
    // semear antes mede vácuo).
    await call('setMatrixActive', { matrix: matrixId, active: true });
    await limparAchados();

    // Fonte PULL: coluna NULL, tipo por parâmetro (como o scan faz).
    const src = await seedSource('fonte-auditlog');
    // Alvo: `auth-client-auth-failed-burst` — 10 ou mais falhas do MESMO
    // principal `sb-*` em 10 minutos. As outras 3 regras de
    // `audit.security-events` exigem `secData contains ...`, e campo ausente não
    // casa `contains`: a fixture dispara uma regra só, de propósito.
    await seedRajada(src, 12, 'sb-cliente-suspeito', '2026-08-23T10:00:00.000Z');

    const out = await classifyPending(db, { cds, sourceId: src, connectorType: 'AUDITLOG', logger: silent });
    assert.ok(out, 'classifyPending não devolveu resultado');

    const achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.strictEqual(achados.length, 1,
      `esperado 1 achado de rajada, veio ${achados.length} — a regra de agregação portada não disparou`);
    assert.ok(achados[0].event_ID, 'achado sem evento-gatilho');

    // A EVIDÊNCIA: o livro de contribuições lista os eventos que compuseram o
    // total (ADR-0036). Achado de agregação sem livro é número sem lastro.
    const livro = await asDb((tx) => tx.run(SELECT.from('mav.context.AggregateContributions')));
    assert.ok(livro.length >= 10, `livro com ${livro.length} contribuições — a evidência da rajada não foi registrada`);
  });

  await check('TC-PORT-11: a matriz do corpus NÃO avalia fonte de OUTRO conector (regime PULL)', async () => {
    await limparAchados();
    // Fonte PULL: `Sources.connectorType` é NULL — o tipo chega por parâmetro,
    // resolvido da destination pelo scan (o repasse que o TC-PORT-15 guarda).
    const outra = await seedSource('fonte-ias');
    await seedRajada(outra, 12, 'sb-cliente-suspeito', '2026-08-23T11:00:00.000Z');

    // ÂNCORA ANTI-VÁCUO: sem o tipo, esta MESMA fixture produz achado. Sem esta
    // asserção o caso passaria mesmo com o motor mudo por qualquer outro motivo.
    const semTipo = await classifyPending(db, { cds, sourceId: outra, logger: silent });
    const achadosSemFiltro = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.strictEqual(achadosSemFiltro.length, 1,
      `a fixture não dispara nem sem filtro (${achadosSemFiltro.length} achados) — o caso mediria vácuo`);
    assert.ok(semTipo.matrices >= 1, 'sem tipo, a matriz do corpus tinha de ser elegível');

    await limparAchados();
    const comTipo = await classifyPending(db, { cds, sourceId: outra, connectorType: 'IAS_CHANGELOG', logger: silent });
    const achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.strictEqual(achados.length, 0,
      `${achados.length} achado(s) numa fonte IAS_CHANGELOG — a matriz AUDITLOG foi avaliada fora do conector dela`);
    assert.strictEqual(comTipo.matrices, 0,
      `${comTipo.matrices} matriz(es) elegível(eis) — o filtro tem de excluir ANTES de avaliar, não depois`);
  });

  await check('TC-PORT-11b: no regime PUSH o filtro usa a COLUNA (o fallback não está morto)', async () => {
    await limparAchados();
    // Push: `Sources.connectorType` é preenchida pelo produto e o chamador não
    // informa nada. Sem o fallback, a afinidade sumiria neste regime.
    const push = await seedSource('fonte-push-ias', 'IAS_CHANGELOG');
    await seedRajada(push, 12, 'sb-cliente-suspeito', '2026-08-23T11:30:00.000Z');
    const stats = await classifyPending(db, { cds, sourceId: push, logger: silent });
    const achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.strictEqual(stats.matrices, 0,
      `${stats.matrices} matriz(es) elegível(eis) — a coluna de uma fonte push deixou de ser consultada`);
    assert.strictEqual(achados.length, 0, `${achados.length} achado(s) — o corpus avaliou fonte push de outro conector`);
  });

  await check('TC-PORT-12: os dois casos NULL — na dúvida, avalia', async () => {
    // (a) fonte com connectorType NULL: a matriz com afinidade AVALIA.
    await limparAchados();
    const semTipo = await seedSource('fonte-sem-tipo');
    await seedRajada(semTipo, 12, 'sb-cliente-suspeito', '2026-08-23T12:00:00.000Z');
    await classifyPending(db, { cds, sourceId: semTipo, logger: silent });
    let achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.strictEqual(achados.length, 1,
      `fonte sem connectorType não foi avaliada (${achados.length} achados) — o filtro calou na dúvida`);

    // (b) matriz com connectorType NULL avalia fonte de QUALQUER conector.
    await limparAchados();
    const baseline = await as((tx) => tx.run(SELECT.one.from(ContentPacks).where({ packId: 'btp-audit-baseline' })));
    await call('setMatrixActive', { matrix: baseline.matrix_ID, active: true });
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: baseline.matrix_ID })));
    assert.strictEqual(m.connectorType, null, 'fixture: a matriz do baseline deveria estar com connectorType NULL');

    const ias = await seedSource('fonte-ias-2');
    await asDb((tx) => tx.run(INSERT.into(EVENTS).entries({
      source_ID: ias, nativeEventId: 'ev-baseline-1', payloadHash: 'h-baseline-1',
      occurredAt: '2026-08-23T13:00:00.000Z', eventType: 'authentication.failed',
      normalized: JSON.stringify({ eventType: 'authentication.failed' }),
    })));
    // Tipo conhecido e DIFERENTE do da matriz do corpus: mesmo assim a matriz
    // do baseline (coluna NULL) tem de avaliar — é a retrocompatibilidade.
    await classifyPending(db, { cds, sourceId: ias, connectorType: 'IAS_CHANGELOG', logger: silent });
    achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS)));
    assert.ok(achados.length >= 1,
      'matriz com connectorType NULL deixou de avaliar uma fonte — a retrocompatibilidade quebrou');
  });

  say('');
  say(failures === 0
    ? `OK — ${passed} caso(s), nenhum falhou.`
    : `${passed} ok, ${failures} fail`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
