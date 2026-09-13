#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-F7-10/11 (ADR-0027) — Sistema como âncora lógica OPCIONAL de fontes,
// contra o SERVIÇO REAL (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// O ADR-0027 fez uma promessa forte, e é ela que esta suíte guarda: o vínculo
// fonte↔sistema é OPCIONAL **e permanece opcional**. Toda fonte criada antes
// do ADR nasceu sem sistema; se qualquer caminho passar a exigi-lo — um guard
// distraído, um `not null` no schema, um filtro que dropa NULL — o produto
// quebra para os tenants existentes sem que nada mais acuse.
//
// Por isso os dois casos centrais são complementares:
//   TC-F7-10  fonte SEM sistema continua criável, legível e varrível;
//   TC-F7-11  o filtro por sistema traz o que pertence ao sistema e NADA além
//             — provado com uma fonte solta no meio, que não pode aparecer.
//
// A terceira asserção é de fronteira: `Systems` não guarda conexão (ADR-0023).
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

/** Rejeição esperada: devolve o erro para inspeção de code/status. */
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
  const { Systems, Sources } = srv.entities;
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);

  say('\n── TC-F7-10/11: Sistemas como âncora opcional (ADR-0027) ──');

  let sysIasId;
  let sysBtpId;

  await check('TC-F7-11a: cria dois sistemas do catálogo', async () => {
    const ias = await as((tx) => tx.run(INSERT.into(Systems).entries({
      type: 'IAS', name: 'IAS Produção', description: 'tenant de identidade do cliente',
    })));
    const btp = await as((tx) => tx.run(INSERT.into(Systems).entries({
      type: 'BTP_SUBACCOUNT', name: 'BTP — Subaccount PRD',
    })));
    sysIasId = ias.results?.[0]?.ID ?? ias[0]?.ID ?? ias.ID;
    sysBtpId = btp.results?.[0]?.ID ?? btp[0]?.ID ?? btp.ID;
    // O INSERT do CAP nem sempre devolve a linha: buscar por nome é o caminho estável.
    if (!sysIasId) sysIasId = (await as((tx) => tx.run(SELECT.one.from(Systems).where({ name: 'IAS Produção' })))).ID;
    if (!sysBtpId) sysBtpId = (await as((tx) => tx.run(SELECT.one.from(Systems).where({ name: 'BTP — Subaccount PRD' })))).ID;
    assert.ok(sysIasId && sysBtpId, 'sistemas não foram criados');
  });

  await check('TC-F7-10: fonte SEM sistema é criável e legível (retrocompat permanente)', async () => {
    await as((tx) => tx.run(INSERT.into(Sources).entries({
      destinationName: 'd-sem-sistema', scanEveryMinutes: 60, scanOverlapMinutes: 5,
    })));
    const solta = await as((tx) => tx.run(
      SELECT.one.from(Sources).columns('ID', 'destinationName', 'system_ID').where({ destinationName: 'd-sem-sistema' })
    ));
    assert.ok(solta, 'fonte sem sistema não foi criada');
    assert.strictEqual(solta.system_ID ?? null, null, 'fonte sem sistema deveria ter system NULL');
  });

  await check('TC-F7-11b: fontes vinculadas ao sistema', async () => {
    // Uma por vez, de propósito: o guard de `Sources` lê `req.data.destinationName`
    // e um INSERT em LOTE entrega `req.data` como array — a inserção múltipla é
    // recusada com `field_required` (defeito pré-existente, finding F12). O
    // caminho real do produto (UI e wizard) insere uma fonte por vez.
    for (const entry of [
      { destinationName: 'd-ias-auditlog', system_ID: sysIasId },
      { destinationName: 'd-ias-changelog', system_ID: sysIasId },
      { destinationName: 'd-btp-auditlog', system_ID: sysBtpId },
    ]) {
      await as((tx) => tx.run(INSERT.into(Sources).entries(entry)));
    }
    const doIas = await as((tx) => tx.run(
      SELECT.from(Sources).columns('destinationName').where({ system_ID: sysIasId })
    ));
    assert.strictEqual(doIas.length, 2, `esperava 2 fontes no IAS, veio ${doIas.length}`);
  });

  await check('TC-F7-11c: o filtro por sistema NÃO traz a fonte solta nem a de outro sistema', async () => {
    const nomes = (await as((tx) => tx.run(
      SELECT.from(Sources).columns('destinationName').where({ system_ID: sysIasId })
    ))).map((r) => r.destinationName).sort();
    assert.deepStrictEqual(nomes, ['d-ias-auditlog', 'd-ias-changelog']);
    assert.ok(!nomes.includes('d-sem-sistema'), 'fonte solta vazou para o filtro do sistema');
    assert.ok(!nomes.includes('d-btp-auditlog'), 'fonte de OUTRO sistema vazou para o filtro');
  });

  await check('TC-F7-11d: navegação sistema→fontes (composição de leitura)', async () => {
    const comFontes = await as((tx) => tx.run(
      SELECT.one.from(Systems).where({ ID: sysIasId }).columns((s) => {
        s.ID; s.name; s.sources((x) => { x.destinationName; });
      })
    ));
    assert.strictEqual(comFontes.sources.length, 2, 'expand sistema→fontes não trouxe as 2 fontes');
  });

  await check('TC-F7-11e: a fonte solta continua na listagem geral (não sumiu do produto)', async () => {
    const todas = (await as((tx) => tx.run(SELECT.from(Sources).columns('destinationName'))))
      .map((r) => r.destinationName);
    assert.ok(todas.includes('d-sem-sistema'), 'fonte sem sistema sumiu da listagem geral');
    assert.strictEqual(todas.length, 4, `esperava 4 fontes no total, veio ${todas.length}`);
  });

  // ── TC-F7-13: nome de sistema não se repete no tenant ─────────────────────
  //
  // Motivo real: a validação de runtime da F7 terminou com DOIS sistemas
  // "BTP do cliente (prova F7)" no seletor do assistente — indistinguíveis
  // para quem escolhe. Só a escrita pode recusar; a leitura já não desempata.
  //
  // Os dois primeiros casos são DISCRIMINADORES: se a guarda de `Systems` em
  // srv/service.js for removida, o INSERT/UPDATE passa e eles falham.

  const nomesNormalizados = async () => (await as((tx) => tx.run(SELECT.from(Systems).columns('name'))))
    .map((r) => String(r.name).trim().toLowerCase());

  await check('TC-F7-13a: CREATE com nome repetido (outra caixa, com espaços) é RECUSADO', async () => {
    const antes = (await nomesNormalizados()).filter((n) => n === 'ias produção').length;
    assert.strictEqual(antes, 1, 'pré-condição: deveria existir exatamente 1 "IAS Produção"');
    await rejects(
      as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS', name: '  ias PRODUÇÃO  ' }))),
      'system_name_taken'
    );
    const depois = (await nomesNormalizados()).filter((n) => n === 'ias produção').length;
    assert.strictEqual(depois, 1, 'a recusa não impediu a gravação — o duplicado entrou');
  });

  await check('TC-F7-13b: UPDATE que renomeia para o nome de OUTRO sistema é RECUSADO', async () => {
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'IAS', name: 'IAS Sandbox' })));
    const sandbox = await as((tx) => tx.run(SELECT.one.from(Systems).where({ name: 'IAS Sandbox' })));
    assert.ok(sandbox, 'pré-condição: "IAS Sandbox" deveria ter sido criado');
    await rejects(
      as((tx) => tx.run(UPDATE(Systems).set({ name: 'IAS PRODUÇÃO' }).where({ ID: sandbox.ID }))),
      'system_name_taken'
    );
    const relido = await as((tx) => tx.run(SELECT.one.from(Systems).where({ ID: sandbox.ID })));
    assert.strictEqual(relido.name, 'IAS Sandbox', 'a recusa não impediu o rename');
  });

  await check('TC-F7-13c: nome DIFERENTE continua passando (retrocompatibilidade)', async () => {
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'CPI', name: 'CPI Produção' })));
    const cpi = await as((tx) => tx.run(SELECT.one.from(Systems).where({ name: 'CPI Produção' })));
    assert.ok(cpi, 'sistema com nome inédito foi recusado — a guarda passou do ponto');
  });

  await check('TC-F7-13d: o sistema não colide CONSIGO MESMO (rename idempotente e edição de outro campo)', async () => {
    const cpi = await as((tx) => tx.run(SELECT.one.from(Systems).where({ name: 'CPI Produção' })));
    // Regravar o próprio nome (o que a UI faz ao salvar o formulário inteiro).
    await as((tx) => tx.run(UPDATE(Systems).set({ name: 'CPI Produção', description: 'tenant de integração' }).where({ ID: cpi.ID })));
    // E um UPDATE que nem toca no nome.
    await as((tx) => tx.run(UPDATE(Systems).set({ description: 'tenant de integração (PRD)' }).where({ ID: cpi.ID })));
    const relido = await as((tx) => tx.run(SELECT.one.from(Systems).where({ ID: cpi.ID })));
    assert.strictEqual(relido.name, 'CPI Produção', 'a própria linha foi tratada como colisão');
    assert.strictEqual(relido.description, 'tenant de integração (PRD)', 'UPDATE sem nome foi bloqueado');
  });

  await check('TC-F7-13e: colisão DENTRO do mesmo lote é recusada (o SELECT não a veria)', async () => {
    await rejects(
      as((tx) => tx.run(INSERT.into(Systems).entries(
        { type: 'OTHER', name: 'Sistema em lote' },
        { type: 'OTHER', name: 'SISTEMA EM LOTE' },
      ))),
      'system_name_taken'
    );
    const gravados = (await nomesNormalizados()).filter((n) => n === 'sistema em lote').length;
    assert.strictEqual(gravados, 0, 'o lote com colisão interna gravou linha');
  });

  // ── TC-F7-14: uma destination, uma fonte ──────────────────────────────────
  //
  // O `db/schema.cds` ANUNCIAVA isto com `@assert.unique` sobre o elemento, e
  // essa forma é inerte no CAP — o DDL nunca teve a constraint
  // (DT-CTX-SOURCE-UNIQUE-INERTE-01). Enquanto ninguém mediu, o modelo afirmava
  // uma proteção inexistente: duas fontes para a mesma destination fariam o
  // mesmo evento entrar duas vezes e o cliente receber o alerta em duplicidade.
  //
  // 14a/14b/14d são DISCRIMINADORES: sem a guarda de `Sources`, passam a gravar.

  const destinos = async () => (await as((tx) => tx.run(SELECT.from(Sources).columns('destinationName'))))
    .map((r) => String(r.destinationName).trim());

  await check('TC-F7-14a: CREATE apontando para destination já cadastrada é RECUSADO', async () => {
    const antes = (await destinos()).filter((d) => d === 'd-sem-sistema').length;
    assert.strictEqual(antes, 1, 'pré-condição: "d-sem-sistema" deveria existir uma vez');
    await rejects(
      as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: '  d-sem-sistema  ' }))),
      'source_destination_taken'
    );
    const depois = (await destinos()).filter((d) => d === 'd-sem-sistema').length;
    assert.strictEqual(depois, 1, 'a recusa não impediu a gravação — a fonte duplicada entrou');
  });

  await check('TC-F7-14b: UPDATE que reaponta para a destination de OUTRA fonte é RECUSADO', async () => {
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'd-reaponta' })));
    const alvo = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'd-reaponta' })));
    assert.ok(alvo, 'pré-condição: "d-reaponta" deveria ter sido criada');
    await rejects(
      as((tx) => tx.run(UPDATE(Sources).set({ destinationName: 'd-sem-sistema' }).where({ ID: alvo.ID }))),
      'source_destination_taken'
    );
    const relido = await as((tx) => tx.run(SELECT.one.from(Sources).where({ ID: alvo.ID })));
    assert.strictEqual(relido.destinationName, 'd-reaponta', 'a recusa não impediu o reaponte');
  });

  await check('TC-F7-14c: destination com CAIXA diferente é OUTRA destination (comparação exata)', async () => {
    // Diferente de `Systems.name`: `destinationName` é o identificador com que o
    // SDK procura na subaccount do assinante, não rótulo humano. Recusar "D-Sem-Sistema"
    // por suposição bloquearia uma destination que o cliente pode legitimamente ter.
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: 'D-SEM-SISTEMA' })));
    const criada = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: 'D-SEM-SISTEMA' })));
    assert.ok(criada, 'a guarda passou do ponto: recusou uma destination de nome distinto');
  });

  await check('TC-F7-14d: colisão DENTRO do mesmo lote é recusada (o SELECT não a veria)', async () => {
    await rejects(
      as((tx) => tx.run(INSERT.into(Sources).entries(
        { destinationName: 'd-lote' },
        { destinationName: 'd-lote' },
      ))),
      'source_destination_taken'
    );
    const gravadas = (await destinos()).filter((d) => d === 'd-lote').length;
    assert.strictEqual(gravadas, 0, 'o lote com colisão interna gravou linha');
  });

  // ── TC-F7-15: o catálogo sai no idioma do REQUEST, pelo serviço real ──────
  //
  // A parte unitária (test/lib/test-system-types.js) prova que o leitor sabe
  // localizar. O que só o serviço prova é que o locale do request CHEGA até
  // ele: entre os dois há um handler, e foi ele que ficou anos chamando
  // `listTypes()` sem argumento — o defeito que o operador viu na tela.
  //
  // Mutação que prova o caso (M3): trocar o handler de `listSystemTypes` de
  // volta para `() => systemTypes.listTypes()` → TC-F7-15h tem de falhar.

  const catalogoEm = (locale) => srv.tx(
    { user: new cds.User.Privileged(), locale },
    (tx) => tx.send('listSystemTypes')
  );
  const capturasDe = (types) => (types || []).flatMap((t) => (t.sources || []).map((s) => s.captures)).filter(Boolean);

  await check('TC-F7-15h: o locale do request atravessa o handler até o catálogo', async () => {
    const pt = await catalogoEm('pt');
    const en = await catalogoEm('en');
    assert.ok(capturasDe(pt).length >= 1, 'catálogo sem capturas — o caso não provaria nada');
    assert.notDeepStrictEqual(
      capturasDe(en), capturasDe(pt),
      'o serviço devolveu o MESMO texto para pt e en — o handler não passa o req.locale'
    );
    assert.match(capturasDe(en).join(' '), /Authentication|lifecycle/, 'o inglês não parece inglês');
  });

  await check('TC-F7-15i: locale não suportado pelo serviço cai no padrão do projeto', async () => {
    const ja = await catalogoEm('ja-JP');
    const en = await catalogoEm('en');
    assert.deepStrictEqual(capturasDe(ja), capturasDe(en), 'locale exótico deveria cair no inglês (padrão do produto — ADR-0032)');
    // E o português continua servindo quando é PEDIDO — é assim que a
    // resolução de idioma é exercitada de ponta a ponta (ADR-0032, decisão 5).
    const pt = await catalogoEm('pt-BR');
    assert.notDeepStrictEqual(capturasDe(pt), capturasDe(en), 'pedir pt-BR deveria mudar o texto do catálogo');
  });

  await check('TC-F7-15j: chamada sem locale continua respondendo (worker, teste, script)', async () => {
    const semLocale = await catalogoEm(undefined);
    assert.ok(semLocale.length >= 4, `catálogo vazio sem locale (veio ${semLocale.length})`);
    assert.ok(semLocale.every((t) => typeof t.name === 'string' && t.name.length > 0), 'tipo sem nome');
  });

  // ── TC-F7-16: "nenhum campo é obrigatório" é decisão, não descuido ─────────
  //
  // O ADR-0027 decide `Systems` como entidade de **zero campo obrigatório**, e
  // rejeita explicitamente o sistema como pai obrigatório citando a diretriz do
  // operador. A regra 2.3 completa: o catálogo **sugere, não limita**.
  //
  // Isto já foi proposto como "defeito" uma vez (DT-CTX-SYSTEMS-TYPE-SEM-VALIDACAO-01,
  // descartada por decisão do operador em 2026-08-30): um guard validando `type`
  // contra o catálogo parece higiene e é reversão silenciosa de decisão aceita.
  // Estes casos existem para que a próxima tentativa fique VERMELHA em vez de
  // passar por revisão como melhoria — prosa não impede regressão, teste impede.
  say('\n── TC-F7-16: zero campo obrigatório em Systems (ADR-0027 §1 e §2.3) ──');

  await check('TC-F7-16a: `type` VAZIO é aceito — a tela oferece o catálogo, o contrato não exige', async () => {
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: '', name: 'Sistema sem tipo' })));
    const s = await as((tx) => tx.run(SELECT.one.from(Systems).columns('ID', 'type').where({ name: 'Sistema sem tipo' })));
    assert.ok(s, 'sistema com type vazio deveria ter sido criado');
    assert.strictEqual(s.type, '', 'o valor deveria ser gravado como veio, sem normalização');
  });

  await check('TC-F7-16b: `type` só com ESPAÇOS é aceito e gravado como veio', async () => {
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: '   ', name: 'Sistema tipo em branco' })));
    const s = await as((tx) => tx.run(SELECT.one.from(Systems).columns('ID', 'type').where({ name: 'Sistema tipo em branco' })));
    assert.ok(s, 'sistema com type em branco deveria ter sido criado');
    assert.strictEqual(s.type, '   ', 'nenhum caminho pode aparar nem substituir o valor');
  });

  await check('TC-F7-16c: tipo FORA do catálogo é aceito — o catálogo sugere, não limita', async () => {
    await as((tx) => tx.run(INSERT.into(Systems).entries({ type: 'MAINFRAME_DO_CLIENTE', name: 'Sistema de tipo próprio' })));
    const s = await as((tx) => tx.run(SELECT.one.from(Systems).columns('ID', 'type').where({ name: 'Sistema de tipo próprio' })));
    assert.ok(s, 'tipo fora do catálogo deveria ter sido criado');
    assert.strictEqual(s.type, 'MAINFRAME_DO_CLIENTE', 'o tipo NÃO pode ser normalizado para OTHER nem para nada');
  });

  await check('TC-F7-16d: UPDATE pode ESVAZIAR o tipo de um sistema que já tinha um', async () => {
    await as((tx) => tx.run(UPDATE(Systems).set({ type: '' }).where({ ID: sysBtpId })));
    const s = await as((tx) => tx.run(SELECT.one.from(Systems).columns('ID', 'type').where({ ID: sysBtpId })));
    assert.strictEqual(s.type, '', 'nenhum guard pode impedir o cliente de tirar o tipo depois');
    await as((tx) => tx.run(UPDATE(Systems).set({ type: 'BTP_SUBACCOUNT' }).where({ ID: sysBtpId })));
  });

  await check('fronteira ADR-0023: Systems não tem campo de conexão nem credencial', async () => {
    const def = cds.model.definitions['mav.context.Systems'];
    const campos = Object.keys(def.elements);
    const proibidos = campos.filter((c) => /url|password|secret|client|token|credential|destination/i.test(c));
    assert.deepStrictEqual(proibidos, [], `Systems ganhou campo de conexão: ${proibidos}`);
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
