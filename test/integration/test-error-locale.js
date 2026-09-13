#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-I18N-1/2/6/7a/7b/8/9/10/11 + TC-AREA-18 — o idioma da TELA chega ao
// backend, por request HTTP real (cds.test), e o banco continua monolíngue.
//
// O que esta suíte protege, e por que cada bloco existe:
//
//   a) `error.code` É CONTRATO, `message` NÃO É. Cliente roteia lógica pelo
//      code; traduzir não pode movê-lo nem mudar o status. TC-I18N-1 dispara a
//      MESMA violação em dois idiomas e compara os três campos — é o único
//      caso que prova simultaneamente que a tradução funcionou e que o
//      contrato público não se mexeu.
//
//   b) ALLOWLIST, NUNCA O DEFAULT DO FRAMEWORK. Um locale que o produto não
//      fala (`ja-JP`) tem de cair no português do produto — não no inglês do
//      CAP nem na chave crua. TC-I18N-2 é o guard dessa decisão (P8).
//
//   c) O BANCO GUARDA O CANÔNICO, E SÓ ELE ([ADR-0032]). Canônico é INGLÊS:
//      idioma universal do produto. O swap é de LEITURA — se algum dia ele
//      vazar para a escrita, o texto gravado passa a variar por tenant e por
//      idioma de quem gravou, e unicidade/sync/log perdem o chão. TC-I18N-7a
//      lê pelo OData e pelo `cds.db` no mesmo caso, de propósito.
//
//   d) `$select` É O CAMINHO REAL DA UI, E ESCONDE O DISCRIMINADOR. A projeção
//      `name,description` não traz `origin`/`ruleKey`; sem o `before` que os
//      acrescenta, o swap morre em silêncio e o cliente vê pt achando que a
//      tradução falhou. TC-I18N-7b cobra os dois lados: traduziu E não vazou
//      coluna nenhuma de volta.
//
//   e) RENOMEAÇÃO DO CLIENTE É DO CLIENTE. TC-I18N-8 é o caso que a mutação
//      M-I18N-4 (swap incondicional) derruba: traduzir por cima do texto que o
//      cliente escolheu seria sobrescrever conteúdo dele na tela.
//
//   f) A IDENTIDADE DO TEXTO É (pack, ruleKey). A mesma `ruleKey` existe em
//      mais de um pack; TC-AREA-18 serve duas linhas com a mesma chave, de
//      packs diferentes, e exige o texto do pack de cada uma — com e sem
//      `$select`. É o caso que a mutação M-AREA-11 (índice por chave nua) derruba.
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

const packs = require('../../srv/lib/content-packs.js');
const { translationViolations } = require('../../srv/lib/i18n-content.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

/** Sinais que só o português usa — o detector de "não traduziu". */
const PT_ONLY = /[ãõçáéíóúâêôàÃÕÇÁÉÍÓÚÂÊÔÀ]/;

(async () => {
  const cds = require('@sap/cds');

  // Usuário com os papéis do serviço — o teste é sobre locale, não sobre authz.
  cds.env.requires = cds.env.requires || {};
  cds.env.requires.auth = {
    kind: 'mocked',
    users: { probe: { password: 'probe', roles: ['Viewer', 'Admin', 'TenantAdmin'] } },
  };

  let test;
  let CAO_BOOT;
  try {
    test = cds.test(ROOT);
    await Promise.race([
      test,
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const auth = { username: 'probe', password: 'probe' };
  const cfg = (locale) => ({ auth, headers: locale ? { 'accept-language': locale } : {} });
  const GET = (url, locale) => test.get(url, cfg(locale));
  const POST = (url, data, locale) => test.post(url, data, cfg(locale));

  // Aquecimento: o 1º request pode sair antes do listen concluir.
  for (let i = 0; i < 8; i++) {
    try { await GET('/main/Rules?$top=1'); break; } catch { await new Promise((r) => setTimeout(r, 300)); }
  }

  const db = await cds.connect.to('db');
  const { SELECT, UPDATE, DELETE } = cds.ql;
  const R = 'mav.context.Rules';
  const M = 'mav.context.RuleMatrices';

  /** Dispara a MESMA violação e devolve `{status, code, message}`. */
  async function violacao(locale) {
    try {
      await POST('/main/Sources', {}, locale);   // destinationName ausente → field_required
      throw new Error('a violação não foi recusada — o caso perdeu o sentido');
    } catch (e) {
      const body = e.response?.data?.error;
      if (!body) throw new Error(`resposta sem envelope de erro: ${e.message}`, { cause: e });
      return { status: e.response.status, code: body.code, message: body.message };
    }
  }

  // ══ TC-I18N-1/2: a mensagem muda de idioma, o contrato não ═══════════════
  await check('TC-I18N-1: mesma violação em pt-BR e en → code/status idênticos, message diferente', async () => {
    const pt = await violacao('pt-BR');
    const en = await violacao('en');

    assert.strictEqual(pt.code, 'field_required', `code inesperado em pt: ${pt.code}`);
    assert.strictEqual(en.code, pt.code, 'o code MUDOU com o idioma — clientes roteiam por ele (P5)');
    assert.strictEqual(en.status, pt.status, 'o status HTTP mudou com o idioma');
    assert.notStrictEqual(en.message, pt.message, 'a message não mudou — o bundle não foi resolvido');
    assert.match(pt.message, /obrigatório/, `pt não veio em português: ${pt.message}`);
    assert.match(en.message, /required/, `en não veio em inglês: ${en.message}`);
    assert.ok(!PT_ONLY.test(en.message), `sobrou acentuação portuguesa no inglês: ${en.message}`);
  });

  await check('TC-I18N-2: locale fora da allowlist (ja-JP) cai no INGLÊS do produto, nunca na chave crua', async () => {
    const ja = await violacao('ja-JP');
    const en = await violacao('en');
    const pt = await violacao('pt-BR');
    assert.strictEqual(ja.code, 'field_required');
    // Padrão é inglês ([ADR-0032]) — idioma universal. Cair em português seria
    // servir a língua que só a MAV usa a quem não a pediu.
    assert.strictEqual(ja.message, en.message,
      `ja-JP deveria cair no inglês do produto, veio: ${ja.message}`);
    assert.notStrictEqual(ja.message, pt.message, 'locale exótico não pode receber português');
    assert.ok(!/^field_required$/.test(ja.message), 'a mensagem virou a chave crua — o fallback quebrou');
  });

  await check('TC-I18N-2b: SEM header, o CAP resolve `en` — a §4 do contrato diz isso porque foi medido', async () => {
    const sem = await violacao(null);
    const en = await violacao('en');
    assert.strictEqual(sem.code, 'field_required');
    // Duas razões concordam: o CAP resolve `req.locale = 'en'` sem header, e
    // o idioma padrão do produto é inglês ([ADR-0032]). O caso trava as duas.
    assert.strictEqual(sem.message, en.message,
      `header ausente deveria cair no default do CAP (en); veio: ${sem.message}`);
  });

  // ══ TC-I18N-6: fragmentos com chave e sem literal ════════════════════════
  await check('TC-I18N-6: os 17 fragmentos existem nos 3 bundles e nenhum literal restou nos call sites', async () => {
    const I18N = path.join(ROOT, '_i18n');
    const chaves = (arq) => new Set(
      fs.readFileSync(path.join(I18N, arq), 'utf8').split(/\r?\n/)
        .map((l) => l.trim()).filter((l) => /^detail_[a-z0-9_]+=/.test(l))
        .map((l) => l.slice(0, l.indexOf('=')))
    );
    const base = chaves('messages.properties');
    assert.ok(base.size >= 17, `esperava ≥17 fragmentos, achei ${base.size}`);
    for (const arq of ['messages_pt.properties', 'messages_en.properties']) {
      assert.deepStrictEqual([...chaves(arq)].sort(), [...base].sort(), `${arq} divergiu nos fragmentos`);
    }

    // Proibitivo estrutural: nenhum builder de {detail} recebendo literal.
    const src = fs.readFileSync(path.join(ROOT, 'srv/service.js'), 'utf8')
      + fs.readFileSync(path.join(ROOT, 'srv/lib/notify/mail-channel.js'), 'utf8');
    const primeiroArg = /(extractionWindowInvalid|templateInvalid|ruleDefinitionInvalid)\((`|')/g;
    const segundoArg = /(matrixManagedComposition|notificationTargetInvalid|channelDestinationInvalid)\([^,]+, *(`|')/g;
    assert.deepStrictEqual(src.match(primeiroArg) || [], [], 'builder de detalhe voltou a receber literal (1º argumento)');
    assert.deepStrictEqual(src.match(segundoArg) || [], [], 'builder de detalhe voltou a receber literal (2º argumento)');
  });

  // ══ TC-I18N-7/8/9: texto de pack ═════════════════════════════════════════
  const PACK = 'btp-auditlog-identity';
  const catalogo = packs.byId(PACK);
  const primeira = catalogo.rules[0];

  await check('TC-I18N-7a: OData no idioma pedido; o BANCO guarda o canônico (en)', async () => {
    await POST('/main/installContentPack', { packId: PACK });

    const en = (await GET('/main/Rules?$top=50', 'en')).data.value;
    const daPack = en.filter((r) => r.origin === 'PACK');
    assert.ok(daPack.length >= 6, `esperava as regras do pack, vieram ${daPack.length}`);
    const alvo = daPack.find((r) => r.ruleKey === primeira.ruleKey);
    assert.strictEqual(alvo.name, primeira.name.en, `nome não veio em inglês: ${alvo.name}`);
    assert.ok(!PT_ONLY.test(alvo.description || ''), `descrição continuou em português: ${alvo.description}`);

    // A MESMA linha, lida direto do banco: tem de estar no CANÔNICO (en).
    const noBanco = await db.run(SELECT.one.from(R).columns('name', 'description').where({ ruleKey: primeira.ruleKey }));
    assert.strictEqual(noBanco.name, primeira.name.en,
      `o banco deixou de guardar o canônico ([ADR-0032]): ${noBanco.name}`);

    // Pedindo pt-BR, o OData TRADUZ o que está gravado em en — é este par
    // (banco en + resposta pt) que prova a resolução de idioma funcionando.
    const pt = (await GET('/main/Rules?$top=50', 'pt-BR')).data.value;
    assert.strictEqual(pt.find((r) => r.ruleKey === primeira.ruleKey).name, primeira.name.pt,
      'pedir pt-BR não traduziu a regra gerenciada');
  });

  await check('TC-I18N-7b: com $select=name,description o swap acontece E nenhuma coluna extra vaza', async () => {
    const r = await GET("/main/Rules?$select=name,description&$top=50", 'pt-BR');
    const linhas = r.data.value;
    assert.ok(linhas.length > 0, 'sem linhas para avaliar');

    // Sob `$select`, `origin`/`ruleKey` não vêm na projeção: sem o `before`
    // que os acrescenta, o swap morre em silêncio e a linha volta em inglês.
    const traduzida = linhas.find((l) => l.name === primeira.name.pt);
    assert.ok(traduzida, `nenhuma linha veio traduzida sob $select — o before não acrescentou o discriminador. Amostra: ${JSON.stringify(linhas.slice(0, 3))}`);

    // O contrato do $select: só o que foi pedido (o CAP inclui a chave).
    const extras = Object.keys(traduzida).filter((k) => !['name', 'description', 'ID'].includes(k));
    assert.deepStrictEqual(extras, [],
      `o after não removeu o que o before acrescentou — vazou: ${extras.join(', ')}`);
  });

  await check('TC-I18N-8: regra renomeada pelo cliente e regra USER servem o texto GRAVADO', async () => {
    const APELIDO = 'Meu nome para a regra';
    await db.run(UPDATE(R).set({ name: APELIDO }).where({ ruleKey: primeira.ruleKey }));
    const userId = cds.utils.uuid();
    await db.run(cds.ql.INSERT.into(R).entries({
      ID: userId, name: 'Regra do cliente', field: 'eventType', operator: 'EQ', value: 'x',
      criticality: 'LOW', enabled: true, notify: true, origin: 'USER', baselineProtected: false,
    }));

    const en = (await GET('/main/Rules?$top=60', 'en')).data.value;
    const renomeada = en.find((r) => r.ruleKey === primeira.ruleKey);
    assert.strictEqual(renomeada.name, APELIDO,
      'a tradução sobrescreveu o nome que o CLIENTE escolheu (swap incondicional — M-I18N-4)');
    assert.strictEqual(en.find((r) => r.ID === userId).name, 'Regra do cliente',
      'regra origin=USER foi tocada pelo swap — cópia é conteúdo do cliente');

    // MIGRAÇÃO SEM SCRIPT ([ADR-0032], decisão 4): tenant instalado sob o
    // ADR-0031 tem o texto gravado em PORTUGUÊS. Como `name` não é dimensão de
    // conteúdo, o sync nunca o converge — se a condição perguntasse "é o
    // canônico?", essas linhas ficariam presas em pt para sempre.
    await db.run(UPDATE(R).set({ name: primeira.name.pt }).where({ ruleKey: primeira.ruleKey }));
    const legado = (await GET('/main/Rules?$top=60', 'en')).data.value.find((r) => r.ruleKey === primeira.ruleKey);
    assert.strictEqual(legado.name, primeira.name.en,
      'linha gravada em pt (legado do ADR-0031) não foi reconhecida como intocada — a condição ficou presa a um idioma');

    // Restaura o canônico para não contaminar os casos seguintes.
    await db.run(UPDATE(R).set({ name: primeira.name.en }).where({ ruleKey: primeira.ruleKey }));
    await db.run(DELETE.from(R).where({ ID: userId }));
  });

  await check('TC-I18N-9: listContentPacks localizado; packId/version intactos', async () => {
    // `listContentPacks` é FUNCTION no CDS (:294) — GET, não POST.
    const en = (await GET('/main/listContentPacks()', 'en')).data.value;
    const pt = (await GET('/main/listContentPacks()', 'pt-BR')).data.value;
    const achaEn = en.find((p) => p.packId === PACK);
    const achaPt = pt.find((p) => p.packId === PACK);
    assert.strictEqual(achaEn.name, catalogo.name.en, `catálogo de packs não localizou: ${achaEn.name}`);
    assert.strictEqual(achaPt.name, catalogo.name.pt);
    assert.strictEqual(achaEn.packId, achaPt.packId, 'packId mudou com o idioma');
    assert.strictEqual(achaEn.version, achaPt.version, 'version mudou com o idioma');
  });

  await check('TC-I18N-9b: a matriz gerenciada do pack também é servida no idioma da tela', async () => {
    const en = (await GET('/main/RuleMatrices?$top=20', 'en')).data.value;
    const gerenciada = en.find((m) => m.origin === 'MAV');
    assert.ok(gerenciada, 'a matriz gerenciada do pack não foi encontrada');
    assert.strictEqual(gerenciada.name, catalogo.name.en,
      `matriz gerenciada não localizou (casa pelo TEXTO gravado, em qualquer idioma conhecido): ${gerenciada.name}`);
    const noBanco = await db.run(SELECT.one.from(M).columns('name').where({ origin: 'MAV' }));
    assert.strictEqual(noBanco.name, catalogo.name.en,
      'a matriz gerenciada deixou de ser gravada no canônico ([ADR-0032])');
  });

  await check('TC-AJ-SVC-5: $select=description SEM name também traduz a matriz (A62)', async () => {
    // O complemento do before READ acrescenta `origin`, `ruleKey` e
    // `pack_packId` — mas a identidade da MATRIZ no catálogo é o TEXTO do
    // `name`, e `name` não entra no complemento. Pedir só `description` devolve
    // o texto na língua do banco, e a tela lê isso como "a tradução não
    // funciona" num caso e funciona no outro, sem padrão aparente.
    const soDescricao = (await GET("/main/RuleMatrices?$select=description&$top=20", 'pt-BR')).data.value;
    assert.ok(soDescricao.length > 0, 'sem linhas para avaliar');
    const traduzida = soDescricao.find((m) => m.description === catalogo.description.pt);
    assert.ok(traduzida,
      `nenhuma matriz veio traduzida com $select=description sozinho — a identidade do catálogo (name) não entrou no complemento. Amostra: ${JSON.stringify(soDescricao.slice(0, 3))}`);

    // Contrato do $select preservado: só o que foi pedido (mais a chave).
    const extras = Object.keys(traduzida).filter((k) => !['description', 'ID'].includes(k));
    assert.deepStrictEqual(extras, [], `o after não removeu o que o before acrescentou — vazou: ${extras.join(', ')}`);

    // Par de controle: com `name` no $select, o que já funcionava continua.
    const comNome = (await GET("/main/RuleMatrices?$select=name,description&$top=20", 'pt-BR')).data.value;
    assert.ok(comNome.some((m) => m.description === catalogo.description.pt),
      'o caminho que já traduzia parou de traduzir');
  });

  // ══ TC-I18N-10/11: paridade e guardas do catálogo ════════════════════════
  await check('TC-I18N-10: NENHUM pack do catálogo tem violação de tradução', async () => {
    // Varre `packs.catalog()` inteiro, e não um `packId` escrito à mão: pack
    // novo nasceria sem cobertura de idioma nenhuma e ninguém perceberia — o
    // caso passaria verde medindo o pack antigo.
    const todos = packs.catalog();
    assert.ok(todos.length >= 2, `catálogo com ${todos.length} pack(s) — a varredura ficou cega`);
    const v = todos.flatMap((p) => [
      ...translationViolations(p.name, `${p.packId}.name`),
      ...translationViolations(p.description, `${p.packId}.description`),
      ...p.rules.flatMap((r) => [
        ...translationViolations(r.name, `${p.packId}.${r.ruleKey}.name`),
        ...translationViolations(r.description, `${p.packId}.${r.ruleKey}.description`),
      ]),
    ]);
    assert.deepStrictEqual(v, [], `campo sem tradução no catálogo real: ${JSON.stringify(v)}`);
  });

  await check('TC-I18N-11: dedup de nome do pack sobrevive à forma {pt,en} (não virou inerte)', async () => {
    const duplicado = {
      packId: 'x', name: { pt: 'P', en: 'P' }, area: 'SECURITY', version: '1.0.0',
      rules: [
        { name: { pt: 'Um', en: 'Same name' }, ruleKey: 'k1', field: 'eventType', operator: 'EQ', value: 'a', criticality: 'LOW' },
        { name: { pt: 'Outro', en: 'Same name' }, ruleKey: 'k2', field: 'eventType', operator: 'EQ', value: 'b', criticality: 'LOW' },
      ],
    };
    // A dedup é pelo texto CANÔNICO (en — o que vai para o banco e sustenta a
    // unicidade). Dois objetos {pt,en} distintos NUNCA colidem num `Set`: sem
    // passar pelo texto, a guarda vira inerte (M-I18N-5).
    assert.throws(() => packs.assertValid(duplicado),
      (e) => e.code === 'content_pack_invalid' && /Same name/.test(e.detail || e.message),
      'nome canônico duplicado passou — a guarda de dedup virou inerte (M-I18N-5)');

    // E o caso legítimo continua passando (a guarda não ficou paranoica).
    const ok = { ...duplicado, rules: [duplicado.rules[0], { ...duplicado.rules[1], name: { pt: 'Outro', en: 'Other name' } }] };
    assert.strictEqual(packs.assertValid(ok), true, 'pack válido foi recusado');
  });

  // ══ TC-AREA-18: texto por (pack, ruleKey) ════════════════════════════════
  // No fim da suíte de propósito: instalar a security acrescenta uma segunda
  // matriz `origin MAV`, e TC-I18N-9b conta com a da identity sozinha.
  await check('TC-AREA-18: a mesma ruleKey em dois packs — cada linha recebe o texto pt do SEU pack', async () => {
    // `trust-config-changed` existe na baseline descontinuada e na security. A
    // baseline ordena ANTES da security por packId: com índice por ruleKey nua a
    // security sobrescreveria a entrada, e a linha da baseline — cujo texto
    // gravado a security não conhece — voltaria em inglês (M-AREA-11).
    const KEY = 'trust-config-changed';
    const security = packs.byId('btp-auditlog-security');
    const baseline = packs.byId('btp-audit-baseline');
    const regraSecurity = security?.rules.find((r) => r.ruleKey === KEY);
    const regraBaseline = baseline?.rules.find((r) => r.ruleKey === KEY);
    assert.ok(regraSecurity && regraBaseline, `fixture: '${KEY}' tem de existir na security e na baseline`);
    assert.notStrictEqual(regraSecurity.name.pt, regraBaseline.name.pt,
      'fixture: com o mesmo nome pt nos dois packs o caso não discriminaria');

    await POST('/main/installContentPack', { packId: 'btp-auditlog-security' });
    // Tenant que instalou a baseline antes da descontinuação: o install dela
    // agora é 409, então a linha de instalação e a regra entram pelo banco.
    await db.run(cds.ql.INSERT.into('mav.context.ContentPacks').entries({
      packId: 'btp-audit-baseline', version: '2.0.0', area: 'SECURITY',
      name: baseline.name.en, installedAt: '2026-09-11T00:00:00.000Z',
    }));
    await db.run(cds.ql.INSERT.into(R).entries({
      ID: cds.utils.uuid(), origin: 'PACK', pack_packId: 'btp-audit-baseline', ruleKey: KEY,
      name: regraBaseline.name.en, description: regraBaseline.description.en,
      field: 'eventType', operator: 'CONTAINS', value: 'trust', criticality: 'CRITICAL',
    }));

    const filtro = '/main/Rules?$filter=' + encodeURIComponent(`ruleKey eq '${KEY}'`);
    const linhas = (await GET(filtro, 'pt-BR')).data.value;
    assert.strictEqual(linhas.length, 2, `esperava a linha da security e a da baseline, vieram ${linhas.length}`);
    assert.deepStrictEqual(
      Object.fromEntries(linhas.map((l) => [l.pack_packId, l.name])),
      { 'btp-auditlog-security': regraSecurity.name.pt, 'btp-audit-baseline': regraBaseline.name.pt },
      'alguma linha não recebeu o nome pt do próprio pack — o índice voltou a casar por ruleKey nua (M-AREA-11)');
    assert.deepStrictEqual(
      Object.fromEntries(linhas.map((l) => [l.pack_packId, l.description])),
      { 'btp-auditlog-security': regraSecurity.description.pt, 'btp-audit-baseline': regraBaseline.description.pt },
      'alguma linha não recebeu a descrição pt do próprio pack');

    // Sob `$select` a projeção não traz `pack_packId`: o `before` o acrescenta
    // para o swap achar o pack, e o `after` o remove da resposta.
    const sel = (await GET(`${filtro}&$select=name,description`, 'pt-BR')).data.value;
    assert.deepStrictEqual(sel.map((l) => l.name).sort(), [regraSecurity.name.pt, regraBaseline.name.pt].sort(),
      'sob $select=name,description alguma linha não recebeu o nome pt do próprio pack');
    const vazou = sel.filter((l) => Object.prototype.hasOwnProperty.call(l, 'pack_packId'));
    assert.strictEqual(vazou.length, 0, 'o after não removeu o pack_packId que o before acrescentou ao $select');
  });

  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); process.exit(1); });
