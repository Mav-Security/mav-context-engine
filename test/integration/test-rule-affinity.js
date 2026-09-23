#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-AFN-1..15 — afinidade de conector POR REGRA (cds.test, sqlite em memória;
// contrato 0/42/FAIL).
//
// A decisão que esta bateria protege: quem diz de que tipo de fonte uma regra
// trata é a REGRA (`Rules.connectorType`), não a matriz. A matriz é a ÁREA
// (acessos, segurança, conformidade…) e pode reunir, ao mesmo tempo, a variante
// de Audit Log e a variante de CF da mesma detecção. A afinidade da MATRIZ
// continua existindo como escopo grosso opcional, e os dois filtros compõem
// por E.
//
// O que cada bloco protege:
//   TC-AFN-1   escrita: aparado, validado contra o catálogo de tipos, e a
//              limpeza é por PATCH (a action descarta null, de propósito).
//   TC-AFN-4   o filtro por ENTRADA: duas regras com a MESMA condição, na MESMA
//              matriz, separadas SÓ pelo tipo. É o discriminador central.
//   TC-AFN-5   as duas outras origens do tipo da fonte: a coluna (push/pin) e o
//              desconhecido — que avalia tudo, nunca cala.
//   TC-AFN-6   composição por E com a afinidade da MATRIZ (retrocompat da M5).
//   TC-AFN-7   é CONTEÚDO, não interruptor: editar a regra não muda a detecção
//              enquanto regra e matriz não forem republicadas.
//   TC-AFN-8   guarda de vínculo: regra tipada em matriz de outro tipo é
//              recusada na escrita E na publicação (o rollback é o caso).
//   TC-AFN-9   conteúdo managed: regra de pack não aceita troca de tipo; a
//              cópia herda e é editável.
//   TC-AFN-10  pack: tipo por regra, default do cabeçalho, valor inventado e
//              divergência do cabeçalho recusados no catálogo.
//   TC-AFN-11  as regras do pack de acessos chegam à linha e ao snapshot v1 com
//              o tipo QUE O ARQUIVO DECLARA, pelo caminho do INSTALL — o pack
//              mistura origens (Audit Log e Cloud Foundry) e o cabeçalho não
//              tem tipo, então a conferência é por regra, nunca por literal.
//   TC-AFN-12  o erro tipado é o do contrato (code + status + placeholders).
//   TC-AFN-13  revertRule espelha o tipo na LINHA (senão o publish seguinte
//              desfaz a reversão em silêncio).
//   TC-AFN-14  o mesmo pelo caminho do SYNC, que é outro código e é o que roda
//              na frota já instalada.
//   TC-AFN-15  a matriz que o filtro zerou ainda conta em `skippedByType` — o
//              número existe justamente para nomear esse caso.
//
// Mutações que a bateria discrimina (reverter após cada, conferindo por hash):
//   M-AFN-1  rule-definition.js: emitir `connectorType` sempre (mesmo null) → TC-DSL-12 / TC-AFN-2
//   M-AFN-2  classifier.js: remover o `continue` do filtro por entrada        → TC-AFN-4
//   M-AFN-3  service.js: comentar o call site de assertConnectorCompatible    → TC-AFN-8
//   M-AFN-4  content-packs.js: contentOf(wanted) sem o default do cabeçalho   → TC-F5-4d (test-pack-sync.js)
//   M-AFN-5  classifier.js: ler Rules.connectorType vivo em vez do snapshot   → TC-AFN-7
//   M-AFN-6  service.js: revertRule sem espelhar connectorType na linha       → TC-AFN-13 / 13b
//   M-AFN-7  pack-sync.js: publish com SELECT explícito, sem connectorType    → TC-AFN-14
//   M-AFN-8  classifier.js: somar skippedByType sobre o retorno de
//            loadEligibleMatrices em vez de recebê-lo por `stats`             → TC-AFN-15
//   M-AFN-9  pack-sync.js: SELECT do sync sem `definition` (diff eterno)      → TC-F5-5b (test-pack-sync.js)
//   M-AFN-10 matrices.js: snapshot lê o tipo da LINHA VIVA                    → TC-AFN-3/3b (test-matrices.js)
//   M-AFN-11 service.js: desligar a guarda de afinidade no endereço DEEP      → TC-AFN-8c / 8d / 8e
//   M-AFN-12 service.js: RuleMatrices.connectorType sem trim nem catálogo     → TC-AFN-8f
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const packs = require('../../srv/lib/content-packs.js');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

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
  const { Sources, Rules, RuleVersions, RuleMatrices, MatrixRules } = srv.entities;
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const asDb = (fn) => db.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));

  const { classifyPending } = require('../../srv/lib/classifier.js');
  const silent = { info() {}, warn() {}, error() {}, debug() {} };
  const FINDINGS = 'mav.context.Findings';
  const EVENTS = 'mav.context.Events';

  // ══ Helpers ══════════════════════════════════════════════════════════════

  /**
   * Regra de ÁRVORE publicada. A condição é a MESMA em todas as regras destes
   * casos, de propósito: assim o único motivo possível para uma delas não
   * disparar é o filtro de conector — e a bateria não se engana com uma
   * condição que simplesmente não casava.
   */
  async function novaRegra(nome, connectorType) {
    const payload = {
      name: nome,
      definition: JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } }),
      criticality: 'MEDIUM',
      cooldownMinutes: 0,      // 0 = sem supressão entre casos
      notify: false,
    };
    if (connectorType) payload.connectorType = connectorType;
    const r = await call('UpsertSimpleRule', payload);
    await call('publishRule', { rule: r.ID });
    return r.ID;
  }

  /** Matriz publicada e ATIVA com os vínculos dados (ADR-0024: os dois atos). */
  async function novaMatriz(nome, ruleIds, { connectorType = null, ativar = true } = {}) {
    const entrada = { name: nome };
    if (connectorType) entrada.connectorType = connectorType;
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries(entrada)));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: nome })));
    for (const [i, ruleId] of ruleIds.entries()) {
      await as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: m.ID, rule_ID: ruleId, sortOrder: i })));
    }
    await call('publishMatrix', { matrix: m.ID });
    if (ativar) await call('setMatrixActive', { matrix: m.ID, active: true });
    return m.ID;
  }

  /** Fonte. `tipoNaColuna` emula o PUSH (ou o pin gravado pelo 1º scan do PULL). */
  async function novaFonte(destino, tipoNaColuna = null) {
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: destino, scanEveryMinutes: 15 })));
    const s = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: destino })));
    if (tipoNaColuna !== null) {
      await asDb((tx) => tx.run(UPDATE('mav.context.Sources').set({ connectorType: tipoNaColuna }).where({ ID: s.ID })));
    }
    return s.ID;
  }

  let seq = 0;
  async function semearEvento(sourceId) {
    seq += 1;
    await asDb((tx) => tx.run(INSERT.into(EVENTS).entries({
      source_ID: sourceId,
      nativeEventId: `evt-${seq}`,
      payloadHash: `h-${seq}`,
      occurredAt: '2026-09-09T10:00:00.000Z',
      eventType: 'user.created',
      normalized: JSON.stringify({ category: 'audit.configuration', eventType: 'user.created' }),
    })));
  }

  const limpar = () => asDb(async (tx) => {
    await tx.run(DELETE.from(FINDINGS));
    await tx.run(DELETE.from(EVENTS));
    await tx.run(DELETE.from('mav.context.CooldownStates'));
  });

  /** Nomes das regras que casaram, via o vínculo achado → regra. */
  async function regrasQueCasaram() {
    const achados = await asDb((tx) => tx.run(SELECT.from(FINDINGS).columns('rule_ID', 'matrix_ID')));
    if (!achados.length) return [];
    const ids = [...new Set(achados.map((f) => f.rule_ID))];
    const regras = await as((tx) => tx.run(SELECT.from(Rules).columns('ID', 'name').where({ ID: { in: ids } })));
    const nomePorId = Object.fromEntries(regras.map((r) => [r.ID, r.name]));
    return achados.map((f) => nomePorId[f.rule_ID]).sort();
  }

  // ══ TC-AFN-1 — escrita ═══════════════════════════════════════════════════

  await check('TC-AFN-1: escrita apara, valida contra o catálogo e recusa valor inventado', async () => {
    const base = {
      definition: JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } }),
      criticality: 'LOW', cooldownMinutes: 0, notify: false,
    };

    const ok = await call('UpsertSimpleRule', { ...base, name: 'AFN1 tipo válido', connectorType: 'AUDITLOG' });
    assert.strictEqual(ok.connectorType, 'AUDITLOG');

    // Aparado: espaço de borda deixaria de casar por IGUALDADE no filtro do
    // motor, no diff do sync e na guarda de vínculo — regra muda, sem erro.
    const aparada = await call('UpsertSimpleRule', { ...base, name: 'AFN1 com espaço', connectorType: '  CF_EVENTS  ' });
    assert.strictEqual(aparada.connectorType, 'CF_EVENTS',
      `persistido ${JSON.stringify(aparada.connectorType)} — o valor não foi aparado`);

    await rejects(
      call('UpsertSimpleRule', { ...base, name: 'AFN1 tipo inventado', connectorType: 'XPTO' }),
      'field_invalid_value',
    );

    // Sem o campo, a regra vale para qualquer fonte (retrocompat).
    const semTipo = await call('UpsertSimpleRule', { ...base, name: 'AFN1 sem tipo' });
    assert.strictEqual(semTipo.connectorType ?? null, null);
  });

  await check('TC-AFN-1b: a action NÃO limpa o campo; quem limpa é o PATCH', async () => {
    const r = await call('UpsertSimpleRule', {
      name: 'AFN1b limpeza', connectorType: 'AUDITLOG',
      definition: JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } }),
      criticality: 'LOW', cooldownMinutes: 0, notify: false,
    });

    // A action filtra `null` do payload — mandar null por ela é um caminho que
    // não existe, e prometer que existe seria pior que não ter.
    await call('UpsertSimpleRule', { ID: r.ID, connectorType: null });
    let atual = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID })));
    assert.strictEqual(atual.connectorType, 'AUDITLOG', 'a action limpou o campo — não é o contrato documentado');

    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: null }).where({ ID: r.ID })));
    atual = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID })));
    assert.strictEqual(atual.connectorType, null, 'o PATCH não limpou o campo');

    // E o PATCH também valida.
    await rejects(
      as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'NAO_EXISTE' }).where({ ID: r.ID }))),
      'field_invalid_value',
    );
  });

  // ══ TC-AFN-4/5/6 — o filtro ══════════════════════════════════════════════

  let rAudit; let rCf; let rSemTipo; let matrizArea;

  await check('TC-AFN-4: a MESMA matriz avalia só a entrada do conector da fonte', async () => {
    rAudit = await novaRegra('AFN área — variante Audit Log', 'AUDITLOG');
    rCf = await novaRegra('AFN área — variante CF', 'CF_EVENTS');
    rSemTipo = await novaRegra('AFN área — sem tipo', null);
    // UMA matriz, SEM afinidade própria: é a "área" do modelo novo.
    matrizArea = await novaMatriz('AFN — Gestão de acessos', [rAudit, rCf, rSemTipo]);

    await limpar();
    const fonteAudit = await novaFonte('afn-fonte-auditlog');
    await semearEvento(fonteAudit);
    const out = await classifyPending(db, { cds, sourceId: fonteAudit, connectorType: 'AUDITLOG', logger: silent });

    assert.deepStrictEqual(await regrasQueCasaram(), ['AFN área — sem tipo', 'AFN área — variante Audit Log'],
      'a fonte de Audit Log avaliou a entrada errada — o filtro por entrada não está ligado');
    assert.strictEqual(out.rules, 2, `rules=${out.rules} — esperadas 2 entradas compiladas (a de CF é descartada antes)`);
    assert.strictEqual(out.skippedByType, 1, `skippedByType=${out.skippedByType} — esperado 1`);
  });

  await check('TC-AFN-4b: a outra fonte, na MESMA matriz, avalia a outra entrada', async () => {
    await limpar();
    const fonteCf = await novaFonte('afn-fonte-cf');
    await semearEvento(fonteCf);
    const out = await classifyPending(db, { cds, sourceId: fonteCf, connectorType: 'CF_EVENTS', logger: silent });

    assert.deepStrictEqual(await regrasQueCasaram(), ['AFN área — sem tipo', 'AFN área — variante CF'],
      'a fonte CF avaliou a entrada errada');
    assert.strictEqual(out.skippedByType, 1, `skippedByType=${out.skippedByType} — esperado 1`);
  });

  await check('TC-AFN-5: tipo pela COLUNA quando o chamador não informa (push / pin do 1º scan)', async () => {
    await limpar();
    const fonte = await novaFonte('afn-fonte-coluna', 'CF_EVENTS');
    await semearEvento(fonte);
    // SEM o parâmetro: é o caminho do watchdog e do replay de arquivo.
    await classifyPending(db, { cds, sourceId: fonte, logger: silent });

    assert.deepStrictEqual(await regrasQueCasaram(), ['AFN área — sem tipo', 'AFN área — variante CF'],
      'o fallback pela coluna não está ligado — o filtro fica inerte para quem não passa o parâmetro');
  });

  await check('TC-AFN-5b: tipo DESCONHECIDO avalia tudo — na dúvida, avalia', async () => {
    await limpar();
    const fonte = await novaFonte('afn-fonte-sem-tipo');   // coluna NULL, sem parâmetro
    await semearEvento(fonte);
    const out = await classifyPending(db, { cds, sourceId: fonte, logger: silent });

    assert.deepStrictEqual(await regrasQueCasaram(),
      ['AFN área — sem tipo', 'AFN área — variante Audit Log', 'AFN área — variante CF'],
      'fonte de tipo desconhecido deixou de avaliar alguma entrada — falso negativo por filtro');
    assert.strictEqual(out.skippedByType, 0, 'nada pode ser pulado quando o tipo da fonte é desconhecido');
  });

  await check('TC-AFN-6: os dois níveis compõem por E (a afinidade da MATRIZ continua valendo)', async () => {
    await limpar();
    // Matriz tipada AUDITLOG com uma entrada sem tipo: numa fonte CF, a matriz
    // inteira é pulada antes de qualquer entrada (comportamento da M5).
    const soAudit = await novaRegra('AFN só-matriz — sem tipo', null);
    await novaMatriz('AFN — matriz tipada', [soAudit], { connectorType: 'AUDITLOG' });

    const fonteCf = await novaFonte('afn-fonte-cf-2');
    await semearEvento(fonteCf);
    await classifyPending(db, { cds, sourceId: fonteCf, connectorType: 'CF_EVENTS', logger: silent });

    const casaram = await regrasQueCasaram();
    assert.ok(!casaram.includes('AFN só-matriz — sem tipo'),
      'a matriz tipada avaliou uma fonte de outro conector — a afinidade da M5 regrediu');
  });

  // ══ TC-AFN-7 — conteúdo, não interruptor ═════════════════════════════════

  await check('TC-AFN-7: o filtro lê o SNAPSHOT — editar a regra não muda a detecção sem republicar', async () => {
    await limpar();
    // A regra publicada como AUDITLOG passa a dizer CF na LINHA, sem republicar.
    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'CF_EVENTS' }).where({ ID: rAudit })));

    const fonte = await novaFonte('afn-fonte-snapshot');
    await semearEvento(fonte);
    await classifyPending(db, { cds, sourceId: fonte, connectorType: 'AUDITLOG', logger: silent });

    assert.ok((await regrasQueCasaram()).includes('AFN área — variante Audit Log'),
      'a edição da LINHA mudou a detecção sem publicação — o filtro está lendo o vivo, não o snapshot');

    // Republicando regra E matriz, o snapshot passa a dizer CF e a entrada sai.
    await call('publishRule', { rule: rAudit });
    await call('publishMatrix', { matrix: matrizArea });
    await limpar();
    await semearEvento(fonte);
    await classifyPending(db, { cds, sourceId: fonte, connectorType: 'AUDITLOG', logger: silent });
    assert.ok(!(await regrasQueCasaram()).includes('AFN área — variante Audit Log'),
      'depois de republicar regra e matriz o snapshot ainda não carregava o tipo novo');

    // Restaura para não contaminar os casos seguintes.
    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'AUDITLOG' }).where({ ID: rAudit })));
    await call('publishRule', { rule: rAudit });
    await call('publishMatrix', { matrix: matrizArea });
  });

  await check('TC-AFN-7b: a versão publicada e o snapshot da matriz carregam o tipo', async () => {
    const regra = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: rAudit })));
    const v = await as((tx) => tx.run(SELECT.one.from(RuleVersions)
      .where({ rule_ID: rAudit, versionNo: regra.currentVersionNo })));
    assert.match(String(v.definition), /"connectorType":"AUDITLOG"/,
      'a versão publicada não carrega a afinidade — o motor leria o snapshot sem o tipo');

    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: matrizArea })));
    const mv = await asDb((tx) => tx.run(SELECT.one.from('mav.context.MatrixVersions')
      .where({ matrix_ID: matrizArea, version: m.publishedVersion })));
    assert.match(String(mv.snapshotRules), /"connectorType":"AUDITLOG"/);
    assert.match(String(mv.snapshotRules), /"connectorType":"CF_EVENTS"/);
  });

  await check('TC-AFN-7c: republicar só a MATRIZ não promove o rascunho da regra', async () => {
    // A perna que faltava no TC-AFN-7, e o defeito real que ela trava: com o
    // snapshot lendo a linha viva, bastava alguém republicar a MATRIZ — por um
    // `sortOrder` que mudou, por um rollback, pelo pack-sync — para um tipo
    // nunca publicado entrar no snapshot ao lado de uma `definition` congelada
    // que diz o contrário, e a regra calar na fonte em que detectava.
    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'CF_EVENTS' }).where({ ID: rAudit })));
    await call('publishMatrix', { matrix: matrizArea });   // SÓ a matriz

    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: matrizArea })));
    const mv = await asDb((tx) => tx.run(SELECT.one.from('mav.context.MatrixVersions')
      .where({ matrix_ID: matrizArea, version: m.publishedVersion })));
    const entrada = JSON.parse(String(mv.snapshotRules)).find((e) => e.rule_ID === rAudit);
    assert.strictEqual(entrada.connectorType, 'AUDITLOG',
      `snapshot gravou '${entrada.connectorType}' — leu a linha viva em vez da versão publicada`);

    await limpar();
    const fonte = await novaFonte('afn-fonte-so-matriz');
    await semearEvento(fonte);
    await classifyPending(db, { cds, sourceId: fonte, connectorType: 'AUDITLOG', logger: silent });
    assert.ok((await regrasQueCasaram()).includes('AFN área — variante Audit Log'),
      'a detecção mudou publicando só a matriz — o rascunho da regra passou a valer');

    // Restaura para não contaminar os casos seguintes.
    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'AUDITLOG' }).where({ ID: rAudit })));
    await call('publishMatrix', { matrix: matrizArea });
  });

  // ══ TC-AFN-8 — guarda de vínculo ═════════════════════════════════════════

  await check('TC-AFN-8: vincular regra tipada a matriz de OUTRO conector é recusado na escrita', async () => {
    const alvo = await novaRegra('AFN guarda — CF', 'CF_EVENTS');
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN guarda — matriz AUDITLOG', connectorType: 'AUDITLOG' })));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN guarda — matriz AUDITLOG' })));

    const e = await rejects(
      as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: m.ID, rule_ID: alvo, sortOrder: 0 }))),
      'rule_connector_mismatch',
    );
    assert.match(String(e.message), /CF_EVENTS/, 'a mensagem não nomeia o conector da regra');

    // Regra SEM tipo cabe em qualquer matriz — só a combinação impossível cai.
    const neutra = await novaRegra('AFN guarda — neutra', null);
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: m.ID, rule_ID: neutra, sortOrder: 1 })));
    const vinculos = await as((tx) => tx.run(SELECT.from(MatrixRules).where({ matrix_ID: m.ID })));
    assert.strictEqual(vinculos.length, 1, 'a regra sem tipo foi barrada — a guarda ficou paranoica');
  });

  await check('TC-AFN-8b: a PUBLICAÇÃO também é barrada (o caso é a matriz retipada)', async () => {
    // Vínculo legal hoje: matriz sem afinidade + regra CF.
    const rcf = await novaRegra('AFN publish — CF', 'CF_EVENTS');
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN publish — matriz' })));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN publish — matriz' })));
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: m.ID, rule_ID: rcf, sortOrder: 0 })));

    // A matriz ganha afinidade DEPOIS: o vínculo existente vira impossível, e
    // publicar congelaria no snapshot uma regra que o motor nunca avaliaria.
    await as((tx) => tx.run(UPDATE(RuleMatrices).set({ connectorType: 'AUDITLOG' }).where({ ID: m.ID })));
    await rejects(call('publishMatrix', { matrix: m.ID }), 'rule_connector_mismatch');
  });

  await check('TC-AFN-8c: o endereço DEEP (`bindings` no corpo da matriz) é barrado igual', async () => {
    // Guardar só a entidade filha deixava a via aberta: medido, o PATCH da
    // matriz com `bindings` gravava o vínculo impossível com 200 e a matriz
    // ficava travada em rascunho, porque só `publishMatrix` recusava — e a doc
    // de API promete recusa NA ESCRITA.
    const rcf = await novaRegra('AFN deep — CF', 'CF_EVENTS');
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN deep — matriz AUDITLOG', connectorType: 'AUDITLOG' })));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN deep — matriz AUDITLOG' })));

    await rejects(
      as((tx) => tx.run(UPDATE(RuleMatrices, m.ID).with({ bindings: [{ matrix_ID: m.ID, rule_ID: rcf, sortOrder: 0 }] }))),
      'rule_connector_mismatch',
    );
    // Recusado NA ESCRITA: nada pode ter sido gravado e desfeito depois.
    const vinculos = await as((tx) => tx.run(SELECT.from(MatrixRules).where({ matrix_ID: m.ID })));
    assert.strictEqual(vinculos.length, 0, `${vinculos.length} vínculo(s) gravados — a guarda rejeitou tarde demais`);
  });

  await check('TC-AFN-8d: o PATCH COMBINADO é conferido contra a afinidade NOVA, não a velha', async () => {
    // Os dois campos chegam na mesma escrita. Conferido contra o valor GRAVADO
    // (tipicamente null numa matriz que ainda não tinha afinidade), o payload
    // inteiro escaparia — e a matriz nasceria restrita a um conector com um
    // vínculo que ela mesma torna impossível.
    const rcf = await novaRegra('AFN combinado — CF', 'CF_EVENTS');
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN combinado — matriz' })));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN combinado — matriz' })));

    await rejects(
      as((tx) => tx.run(UPDATE(RuleMatrices, m.ID).with({
        connectorType: 'AUDITLOG',
        bindings: [{ matrix_ID: m.ID, rule_ID: rcf, sortOrder: 0 }],
      }))),
      'rule_connector_mismatch',
    );
    const depois = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: m.ID })));
    assert.strictEqual(depois.connectorType ?? null, null, 'a matriz ficou com a afinidade de uma escrita recusada');
  });

  await check('TC-AFN-8e: o CREATE com `bindings` no corpo também é barrado', async () => {
    // Aqui a matriz ainda NÃO tem linha: uma guarda que a busque no banco não
    // acha nada e libera a combinação impossível.
    const rcf = await novaRegra('AFN create-deep — CF', 'CF_EVENTS');
    await rejects(
      as((tx) => tx.run(INSERT.into(RuleMatrices).entries({
        name: 'AFN create-deep — matriz',
        connectorType: 'AUDITLOG',
        bindings: [{ rule_ID: rcf, sortOrder: 0 }],
      }))),
      'rule_connector_mismatch',
    );
    const criada = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN create-deep — matriz' })));
    assert.ok(!criada, 'a matriz foi criada apesar de a escrita ter sido recusada');
  });

  await check('TC-AFN-8f: a afinidade da MATRIZ é aparada e conferida contra o catálogo', async () => {
    // O lado que faltava. `Rules.connectorType` e `Sources.connectorType` já
    // aparavam; pela porta da matriz a MESMA coluna aceitava espaço de borda e
    // valor inventado, e os dois calam a matriz inteira sem um erro — a
    // comparação do filtro é por IGUALDADE.
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN trim — matriz', connectorType: '  AUDITLOG  ' })));
    const m = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'AFN trim — matriz' })));
    assert.strictEqual(m.connectorType, 'AUDITLOG', `persistido ${JSON.stringify(m.connectorType)} — não foi aparado`);

    await rejects(
      as((tx) => tx.run(UPDATE(RuleMatrices).set({ connectorType: 'XPTO' }).where({ ID: m.ID }))),
      'field_invalid_value',
    );
    await rejects(
      as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'AFN trim — inventada', connectorType: 'NAO_EXISTE' }))),
      'field_invalid_value',
    );

    // Vazio é ausência de escolha ("qualquer fonte"), não escolha de vazio.
    await as((tx) => tx.run(UPDATE(RuleMatrices).set({ connectorType: '   ' }).where({ ID: m.ID })));
    const limpa = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ ID: m.ID })));
    assert.strictEqual(limpa.connectorType, null, 'string vazia foi gravada em vez de virar NULL');
  });

  // ══ TC-AFN-9 — conteúdo managed ══════════════════════════════════════════

  await check('TC-AFN-9: em regra de pack o tipo é imutável; a cópia herda e é editável', async () => {
    await call('installContentPack', { packId: 'btp-auditlog-identity' });
    const doPack = await as((tx) => tx.run(SELECT.one.from(Rules)
      .where({ pack_packId: 'btp-auditlog-identity', ruleKey: 'access-group-create' })));
    assert.ok(doPack, 'o pack de acessos não instalou a regra de referência');
    assert.strictEqual(doPack.connectorType, 'AUDITLOG',
      `regra de pack com connectorType '${doPack.connectorType}' — o tipo declarado pela regra não foi gravado`);

    await rejects(
      as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'CF_EVENTS' }).where({ ID: doPack.ID }))),
      'rule_pack_content_immutable',
    );
    await rejects(
      call('UpsertSimpleRule', { ID: doPack.ID, connectorType: 'CF_EVENTS' }),
      'rule_pack_content_immutable',
    );

    const copia = await call('copyRule', { rule: doPack.ID });
    assert.strictEqual(copia.connectorType, 'AUDITLOG',
      'a cópia perdeu a afinidade — ela seria avaliada em fontes onde a condição nunca casa');
    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'CF_EVENTS' }).where({ ID: copia.ID })));
    const depois = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: copia.ID })));
    assert.strictEqual(depois.connectorType, 'CF_EVENTS', 'a cópia do cliente não aceitou a edição');
  });

  // ══ TC-AFN-10/11 — catálogo e sync ═══════════════════════════════════════

  await check('TC-AFN-10: o catálogo valida o tipo POR REGRA e a coerência com o cabeçalho', () => {
    const pack = (rules, connectorType) => ({
      packId: 'x', name: { pt: 'P', en: 'P' }, area: 'SECURITY', version: '1.0.0',
      ...(connectorType ? { connectorType } : {}), rules,
    });
    const regra = (extra) => ({ ruleKey: 'k', name: { pt: 'R', en: 'R' }, field: 'eventType', operator: 'EQ', value: 'user.created', ...extra });

    assert.strictEqual(packs.assertValid(pack([regra({ connectorType: 'CF_EVENTS' })])), true,
      'pack com tipo por regra foi recusado');

    assert.throws(
      () => packs.assertValid(pack([regra({ connectorType: 'INVENTADO' })])),
      (e) => e.code === 'content_pack_invalid' && /INVENTADO/.test(e.detail),
      'tipo fora do catálogo de system-types foi aceito',
    );

    assert.throws(
      () => packs.assertValid(pack([regra({ connectorType: 'CF_EVENTS' })], 'AUDITLOG')),
      (e) => e.code === 'content_pack_invalid' && /cabeçalho/.test(e.detail),
      'regra de um conector dentro de pack de OUTRO foi aceita — ela nunca seria avaliada na matriz gerenciada',
    );
  });

  await check('TC-AFN-11: as regras do pack de acessos ficam com o tipo QUE O ARQUIVO DECLARA e o snapshot v1 o carrega', async () => {
    // O pack de área é do DOMÍNIO e mistura origens (hoje Audit Log e Cloud
    // Foundry). Conferir contra o literal 'AUDITLOG' provaria menos e mentiria
    // mais: o que tem de chegar à linha é o tipo de CADA regra, e uma regra que
    // chegasse com o tipo da vizinha passaria por uma conferência contra um
    // literal só.
    const doArquivo = new Map(packs.byId('btp-auditlog-identity').rules.map((r) => [r.ruleKey, r.connectorType]));
    const regras = await as((tx) => tx.run(SELECT.from(Rules)
      .columns('ID', 'ruleKey', 'connectorType').where({ pack_packId: 'btp-auditlog-identity' })));
    assert.strictEqual(regras.length, doArquivo.size, `${regras.length} regras do pack de acessos, esperadas ${doArquivo.size}`);
    assert.ok(new Set(doArquivo.values()).size >= 2, 'fixture: o pack deixou de misturar origens — o caso mediria um literal');
    const semTipo = regras.filter((r) => r.connectorType !== doArquivo.get(r.ruleKey))
      .map((r) => `${r.ruleKey}=${r.connectorType}`);
    assert.deepStrictEqual(semTipo, [], `regras com afinidade diferente da declarada: ${semTipo.join(', ')}`);

    const tipoPorId = new Map(regras.map((r) => [r.ID, doArquivo.get(r.ruleKey)]));
    const vs = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('rule_ID', 'definition')
      .where({ rule_ID: { in: regras.map((r) => r.ID) } })));
    const semNoSnapshot = vs.filter((v) => !String(v.definition).includes(`"connectorType":"${tipoPorId.get(v.rule_ID)}"`));
    assert.strictEqual(semNoSnapshot.length, 0,
      `${semNoSnapshot.length} snapshots v1 sem o tipo — a linha e a versão dela nasceram discordando`);
  });

  await check('TC-AFN-14: o SYNC converge o tipo declarado e republica a versão COM o tipo', async () => {
    // O TC-AFN-11 prova o caminho do INSTALL. Este prova o do SYNC, que é
    // outro código (`pack-sync.publish`, que monta o snapshot da LINHA) e o
    // que roda na frota já instalada: sem ele, um tenant que instalou antes
    // ficaria para sempre com a coluna vazia e o filtro avaliaria aquelas
    // regras em toda fonte.
    const { syncInstalledPacks } = require('../../srv/lib/pack-sync.js');
    const PACK = 'btp-auditlog-identity';
    const doArquivo = new Map(packs.byId(PACK).rules.map((r) => [r.ruleKey, r.connectorType]));
    const esperadas = doArquivo.size;

    // Estado pré-frente: pack numa versão antiga e regras sem o tipo.
    await asDb((tx) => tx.run(UPDATE('mav.context.ContentPacks').set({ version: '0.9.0' }).where({ packId: PACK })));
    await asDb((tx) => tx.run(UPDATE('mav.context.Rules').set({ connectorType: null }).where({ pack_packId: PACK })));

    const antes = await as((tx) => tx.run(SELECT.from(Rules).columns('ID', 'currentVersionNo').where({ pack_packId: PACK })));
    const versaoAntes = Object.fromEntries(antes.map((r) => [r.ID, r.currentVersionNo]));

    const total = await asDb((tx) => syncInstalledPacks(tx, { cds, logger: silent }));
    assert.ok(total.updated >= esperadas, `o sync atualizou ${total.updated} regra(s) — esperadas ao menos ${esperadas}`);

    const depois = await as((tx) => tx.run(SELECT.from(Rules).columns('ID', 'ruleKey', 'connectorType', 'currentVersionNo').where({ pack_packId: PACK })));
    const semTipo = depois.filter((r) => r.connectorType !== doArquivo.get(r.ruleKey))
      .map((r) => `${r.ruleKey}=${r.connectorType}`);
    assert.deepStrictEqual(semTipo, [], `o sync não converteu para o tipo do arquivo: ${semTipo.join(', ')}`);

    // E a versão que ele republicou tem de carregar o tipo — senão a linha e a
    // versão dela nascem discordando (o defeito que o revert já pagou).
    const republicadas = depois.filter((r) => r.currentVersionNo > (versaoAntes[r.ID] ?? 0));
    assert.ok(republicadas.length >= esperadas, `${republicadas.length} regra(s) republicadas — esperadas ao menos ${esperadas}`);
    const vs = await as((tx) => tx.run(SELECT.from(RuleVersions).columns('rule_ID', 'versionNo', 'definition')
      .where({ rule_ID: { in: republicadas.map((r) => r.ID) } })));
    const novas = vs.filter((v) => republicadas.some((r) => r.ID === v.rule_ID && r.currentVersionNo === v.versionNo));
    const tipoPorId = new Map(depois.map((r) => [r.ID, doArquivo.get(r.ruleKey)]));
    const semNoSnapshot = novas.filter((v) => !String(v.definition).includes(`"connectorType":"${tipoPorId.get(v.rule_ID)}"`));
    assert.strictEqual(semNoSnapshot.length, 0,
      `${semNoSnapshot.length} versão(ões) republicadas pelo sync SEM o tipo do arquivo no snapshot`);

    // 2ª passada: nada mudou de fato — sync que republica a cada tick polui a trilha.
    const segunda = await asDb((tx) => syncInstalledPacks(tx, { cds, logger: silent }));
    assert.strictEqual(segunda.updated, 0,
      `a 2ª passada atualizou ${segunda.updated} regra(s) — o tipo não está sendo resolvido dos dois lados`);
  });

  // ══ TC-AFN-13 — revert espelha o tipo na linha ═══════════════════════════

  await check('TC-AFN-13: revertRule devolve o tipo à LINHA (senão o publish seguinte desfaz a reversão)', async () => {
    const base = {
      definition: JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } }),
      criticality: 'LOW', cooldownMinutes: 0, notify: false,
    };
    const r = await call('UpsertSimpleRule', { ...base, name: 'AFN revert', connectorType: 'AUDITLOG' });
    await call('publishRule', { rule: r.ID });                      // v1: AUDITLOG

    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'CF_EVENTS' }).where({ ID: r.ID })));
    await call('publishRule', { rule: r.ID });                      // v2: CF_EVENTS

    await call('revertRule', { rule: r.ID, toVersionNo: 1 });       // v3 = conteúdo da v1

    const linha = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID })));
    assert.strictEqual(linha.connectorType, 'AUDITLOG',
      `a linha ficou com '${linha.connectorType}' — o revert publicou a v1 e deixou a linha na v2: `
      + 'o próximo publishMatrix, que lê a LINHA, desfaria a reversão em silêncio');

    // E a versão nova publicada tem de dizer o mesmo que a linha.
    const v3 = await as((tx) => tx.run(SELECT.one.from(RuleVersions)
      .where({ rule_ID: r.ID, versionNo: linha.currentVersionNo })));
    assert.match(String(v3.definition), /"connectorType":"AUDITLOG"/,
      'a versão republicada pelo revert não carrega o tipo da versão revertida');
  });

  await check('TC-AFN-13b: reverter para versão SEM tipo limpa a coluna (não herda o atual)', async () => {
    const base = {
      definition: JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } }),
      criticality: 'LOW', cooldownMinutes: 0, notify: false,
    };
    const r = await call('UpsertSimpleRule', { ...base, name: 'AFN revert sem tipo' });
    await call('publishRule', { rule: r.ID });                      // v1: sem tipo

    await as((tx) => tx.run(UPDATE(Rules).set({ connectorType: 'AUDITLOG' }).where({ ID: r.ID })));
    await call('publishRule', { rule: r.ID });                      // v2: AUDITLOG
    await call('revertRule', { rule: r.ID, toVersionNo: 1 });

    const linha = await as((tx) => tx.run(SELECT.one.from(Rules).where({ ID: r.ID })));
    assert.strictEqual(linha.connectorType, null,
      `a linha manteve '${linha.connectorType}' — o revert herdou conteúdo que a versão revertida não tem`);
  });

  // ══ TC-AFN-12 — contrato de erro ═════════════════════════════════════════

  await check('TC-AFN-12: rule_connector_mismatch tem status 400 e nomeia os dois lados', async () => {
    const { ruleConnectorMismatch, MESSAGES } = require('../../srv/lib/errors.js');
    assert.ok(MESSAGES.rule_connector_mismatch, 'a chave não está no mapa de mensagens');
    const env = ruleConnectorMismatch('R', 'CF_EVENTS', 'M', 'AUDITLOG');
    assert.strictEqual(env.status, 400);
    assert.strictEqual(env.code, 'rule_connector_mismatch');
    for (const parte of ['R', 'CF_EVENTS', 'M', 'AUDITLOG']) {
      assert.match(env.message, new RegExp(parte), `a mensagem não interpola '${parte}'`);
    }
  });

  // ══ TC-AFN-15 — a contagem sobrevive à matriz que o filtro zerou ═════════

  await check('TC-AFN-15: matriz sem NENHUMA entrada sobrevivente ainda conta em skippedByType', async () => {
    // O caso que o número existe para nomear. Uma matriz cujas entradas são
    // TODAS de outro conector sai do retorno de `loadEligibleMatrices` (não tem
    // o que compilar) — e, se a contagem fosse somada sobre esse retorno, sairia
    // junto: o scan diria "0 entradas puladas" justo onde uma matriz inteira
    // deixou de ser avaliada. Medido por DELTA para não depender de quais outras
    // matrizes estão ativas neste ponto da bateria.
    await limpar();
    const fonte = await novaFonte('afn-fonte-zerada');
    await semearEvento(fonte);
    const antes = await classifyPending(db, { cds, sourceId: fonte, connectorType: 'AUDITLOG', logger: silent });

    const cf1 = await novaRegra('AFN zerada — CF 1', 'CF_EVENTS');
    const cf2 = await novaRegra('AFN zerada — CF 2', 'CF_EVENTS');
    const mZerada = await novaMatriz('AFN — só CF', [cf1, cf2]);

    await limpar();
    await semearEvento(fonte);
    const depois = await classifyPending(db, { cds, sourceId: fonte, connectorType: 'AUDITLOG', logger: silent });

    assert.strictEqual(depois.matrices, antes.matrices,
      'a matriz zerada pelo filtro entrou na contagem de matrizes avaliadas — ela não avaliou nada');
    assert.strictEqual(depois.skippedByType - antes.skippedByType, 2,
      `delta=${depois.skippedByType - antes.skippedByType} — as 2 entradas descartadas da matriz zerada sumiram da contagem`);

    await call('setMatrixActive', { matrix: mZerada, active: false });
  });

  say('');
  say(failures === 0
    ? `OK — ${passed} caso(s), nenhum falhou.`
    : `${passed} ok, ${failures} fail`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
