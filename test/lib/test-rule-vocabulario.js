#!/usr/bin/env node
'use strict';

// TC-VOC-1..10 — unit do VOCABULÁRIO de avaliação (ADR-0034): derivação no
// mapper, regime de lista por porta de ingestão, catálogo = união, e a
// declaração de dado pessoal espelhada no modelo. Contrato 0/42/FAIL; node puro.
//
// O que esta suíte protege, e que nenhuma outra protege:
//   • RETROCOMPAT (TC-VOC-6): as chaves antigas mantêm valor E ordem — o
//     prefixo do JSON persistido é congelado contra as strings medidas antes
//     da entrega (append-only é contrato, não estilo).
//   • PARIDADE mapper × catálogo POR PORTA (TC-VOC-7): o invariante do M1
//     valia só para o AUDITLOG; aqui vale para todo mapper.
//   • DRIFT de dado pessoal (TC-VOC-8): chave marcada como pessoal no catálogo
//     sem anotação no modelo é falha de suíte, não descoberta de auditoria.
//
// Discriminadores (mutações medidas — ETAPA 5 do PROMPT_CTX_MOTOR_VOCABULARIO):
//   M-VOC-1 chave derivada no mapper FORA da lista        → TC-VOC-7
//   M-VOC-2 heurística de conta técnica sem o padrão UUID → TC-VOC-3
//   M-VOC-3 ordem trocada em 2 entradas antigas da lista  → TC-VOC-6
//   M-VOC-4 objectType materializado vazio no ramo de trust → TC-VOC-4
//   M-VOC-5 metadado divergente entre portas na mesma chave → TC-VOC-7
// (M-VOC-4 e M-VOC-5 nasceram da revisão adversarial da entrega: os dois
//  defeitos passavam pelos guards originais.)

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const {
  MAPPERS, FIELD_LISTS, CANONICAL_TABLE,
} = require('../../srv/connectors/normalize.js');
const { listAttributes, catalogFields } = require('../../srv/lib/rule-attributes.js');
const { evaluateWhen } = require('../../srv/lib/rule-evaluator.js');
const { translationViolations, SUPPORTED_LOCALES } = require('../../srv/lib/i18n-content.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── Fixtures canônicas (as mesmas que capturaram o baseline na ETAPA 0) ─────
const rawConfig = (over = {}) => ({
  category: 'audit.configuration',
  user: 'joao@mav',
  tenant: 't1', org_id: 'o1', space_id: 's1', app_or_service_id: 'xsuaa',
  time: '2026-08-20T00:00:00Z', message_uuid: 'u1',
  message: JSON.stringify({
    object: {
      type: 'xs_rolecollection2user',
      id: { crudType: 'CREATE', loggedBy: 'admin@mav', operationType: 'GRANT', entity: 'RoleCollection', onBehalfOf: 'chefe@mav', user_id: 'alvo@mav', type: 'ROLE' },
    },
    status: 'OK',
    attributes: [{ name: 'role', new: 'Admin' }],
    success: true,
  }),
  ...over,
});

const rawSec = (over = {}) => ({
  category: 'audit.security-events', user: 'sb-x', tenant: 't1',
  time: '2026-08-20T00:00:00Z', message_uuid: 'u2',
  message: JSON.stringify({
    ip: '203.0.113.9',
    data: JSON.stringify({ level: 'warning', origin: 'accounts.sap.com', message: 'PrincipalAuthenticationFailure (principal=sb-clone-1, other)' }),
  }),
  ...over,
});

const ceS4 = {
  type: 'sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1',
  id: 'ce-1', source: '/default/sap.s4/1', subject: 'BP-42',
  time: '2026-08-20T00:00:00Z', data: { actor: 'joao', key: 'BP-42' },
};

const norm = (linha) => JSON.parse(linha.normalized);

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-1 — happy: registro de configuração completo produz as chaves novas
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-1: config completa → detalhe do objeto derivado no normalized', () => {
  const n = norm(MAPPERS.AUDITLOG(rawConfig()));
  assert.strictEqual(n.isSystemUser, 'false', 'ator humano deveria ser isSystemUser=false');
  assert.strictEqual(n.loggedBy, 'admin@mav');
  assert.strictEqual(n.operationType, 'GRANT');
  assert.strictEqual(n.objectEntity, 'RoleCollection');
  assert.strictEqual(n.onBehalfOf, 'chefe@mav');
  assert.strictEqual(n.targetUserId, 'alvo@mav', 'targetUserId vem de object.id.user_id');
  assert.strictEqual(n.objectIdType, 'ROLE');
  assert.strictEqual(n.objectStatus, 'OK');
  assert.strictEqual(n.attributes, '[{"name":"role","new":"Admin"}]', 'lista vira string JSON');
  // O eventType canônico continua o mesmo de antes da expansão.
  assert.strictEqual(n.eventType, 'rolecollection.created');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-2 — security-events: nível, origem, principal e o bloco cru
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-2: security-event → secLevel/secOrigin/principalRef/secData', () => {
  const n = norm(MAPPERS.AUDITLOG(rawSec()));
  assert.strictEqual(n.secLevel, 'WARNING', 'nível sai em CAIXA ALTA');
  assert.strictEqual(n.secOrigin, 'accounts.sap.com');
  assert.strictEqual(n.principalRef, 'sb-clone-1', 'principal=<id> extraído do texto do evento');
  assert.strictEqual(typeof n.secData, 'string');
  assert.ok(n.secData.includes('PrincipalAuthenticationFailure'), 'secData é o bloco cru');
  // O que já existia continua: nome do evento e IP.
  assert.strictEqual(n.eventName, 'PrincipalAuthenticationFailure');
  assert.strictEqual(n.ip, '203.0.113.9');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-3 (guard) — heurística de conta técnica, 1:1 com a fonte copiada
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-3: isSystemUser classifica caso a caso como a origem (M-VOC-2)', () => {
  const classifica = (user) => norm(MAPPERS.AUDITLOG(rawConfig({ user }))).isSystemUser;
  // Sistema: vazio, sb-, client/, idz-admin-, UUID puro e cada literal.
  for (const tecnico of ['', '   ', 'sb-mav!b1', 'client/xyz', 'idz-admin-9',
    '90ea880a-45db-4c36-a2c9-59634e2e9715',
    'UNKNOWN_USER', 'technicalUser', 'n/a', 'CLOUD_FOUNDRY_SYNC', 'admin', 'SAP']) {
    assert.strictEqual(classifica(tecnico), 'true', `'${tecnico}' deveria ser conta técnica`);
  }
  // Humano: e-mail e id de pessoa.
  for (const humano of ['joao@mav.com', 'P000123', 'vinicius.asada@mavhub.com', 'sbrubles']) {
    assert.strictEqual(classifica(humano), 'false', `'${humano}' NÃO é conta técnica`);
  }
  // Ator ausente conta como sistema (semântica da origem).
  assert.strictEqual(norm(MAPPERS.AUDITLOG(rawConfig({ user: undefined }))).isSystemUser, 'true');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-4 — normalização de forma + ausência que OMITE
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-4: objectTypeNorm normaliza; objectType ausente ⇒ chave omitida', () => {
  assert.strictEqual(norm(MAPPERS.AUDITLOG(rawConfig())).objectTypeNorm, 'xsrolecollection2user');
  const semObjeto = norm(MAPPERS.AUDITLOG({
    category: 'audit.configuration', user: 'x@y', time: '2026-08-20T00:00:00Z', message_uuid: 'u9',
    message: JSON.stringify({ identityProvider: 'idp-1' }),
  }));
  assert.ok(!('objectTypeNorm' in semObjeto), 'sem object.type a chave normalizada não pode existir');
  assert.ok(!('loggedBy' in semObjeto), 'sem object.id o detalhe não pode existir');
  // O ramo de trust por `identityProvider` classifica o evento SEM ter
  // `object.type` — e chave vazia não é chave ausente: `neq` responde `true`
  // para `''` e `false` para ausente, então materializar vazio aqui faria o
  // mesmo registro casar ou não conforme o ramo tomado pela derivação.
  assert.strictEqual(semObjeto.eventType, 'trust.changed', 'a fixture tem de cair no ramo de trust');
  assert.ok(!('objectType' in semObjeto),
    `objectType materializado como ${JSON.stringify(semObjeto.objectType)} — ausência tem de OMITIR a chave`);
  assert.strictEqual(evaluateWhen({ field: 'objectType', op: 'neq', value: 'users' }, semObjeto), false,
    'com a chave ausente, `neq` não pode casar (regra transversal do motor)');
  // Fallback de categoria também deriva o que dá: identidade sempre existe.
  assert.strictEqual(semObjeto.isSystemUser, 'false');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-5 — estrutura como string é filtrável pelos operadores textuais
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-5: attributes/secData como string JSON casam contains/regex (ADR-0034 r.2)', () => {
  const cfg = norm(MAPPERS.AUDITLOG(rawConfig()));
  assert.strictEqual(evaluateWhen({ field: 'attributes', op: 'contains', value: '"new":"Admin"' }, cfg), true);
  assert.strictEqual(evaluateWhen({ field: 'attributes', op: 'contains', value: '"new":"Viewer"' }, cfg), false);
  const sec = norm(MAPPERS.AUDITLOG(rawSec()));
  assert.strictEqual(evaluateWhen({ field: 'secData', op: 'regex', value: 'principal=sb-' }, sec), true);
  // E o limite declarado: são as DUAS únicas chaves desse tipo no vocabulário.
  const comoString = ['attributes', 'secData'];
  for (const k of comoString) assert.ok(catalogFields().some((f) => f.key === k), `${k} sumiu do catálogo`);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-6 (RETROCOMPAT) — valores E ordem das chaves antigas, byte a byte
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-6: prefixo do JSON antigo intacto nos dois mappers (M-VOC-3)', () => {
  // Strings medidas ANTES da expansão (ETAPA 0 do PROMPT). As chaves novas só
  // podem entrar DEPOIS destas — append-only é o contrato (P3).
  const PREFIXO_CONFIG = '{"eventType":"rolecollection.created","category":"audit.configuration","actorId":"joao@mav","tenant":"t1","orgId":"o1","spaceId":"s1","appOrServiceId":"xsuaa","objectType":"xs_rolecollection2user","crudType":"CREATE","success":"true"';
  const PREFIXO_SEC = '{"eventType":"authentication.failed","category":"audit.security-events","actorId":"sb-x","tenant":"t1","eventName":"PrincipalAuthenticationFailure","ip":"203.0.113.9"';
  const S4_COMPLETO = '{"eventType":"businesspartner.created","category":"push.cloudevent","ceType":"sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1","ceSource":"/default/sap.s4/1","ceSubject":"BP-42","actorId":"joao","objectKey":"BP-42"}';

  const config = MAPPERS.AUDITLOG(rawConfig()).normalized;
  const sec = MAPPERS.AUDITLOG(rawSec()).normalized;
  assert.ok(config.startsWith(PREFIXO_CONFIG),
    `ordem/valor das chaves antigas mudou (config):\n  atual: ${config.slice(0, PREFIXO_CONFIG.length + 20)}`);
  assert.ok(sec.startsWith(PREFIXO_SEC),
    `ordem/valor das chaves antigas mudou (security):\n  atual: ${sec.slice(0, PREFIXO_SEC.length + 20)}`);
  assert.strictEqual(MAPPERS.S4_EVENTS(ceS4).normalized, S4_COMPLETO,
    'o JSON da porta push tem de ser byte a byte o de antes da lista');

  // E as 12 chaves antigas continuam sendo as 12 PRIMEIRAS entradas da lista.
  const ANTIGAS = ['eventType', 'category', 'actorId', 'tenant', 'orgId', 'spaceId',
    'appOrServiceId', 'objectType', 'crudType', 'eventName', 'ip', 'success'];
  assert.deepStrictEqual(FIELD_LISTS.AUDITLOG.slice(0, 12).map((f) => f.key), ANTIGAS,
    'entrada nova foi inserida no meio da lista — append-only quebrado');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-7 (paridade por porta) — catálogo ⊇ o que CADA mapper produz
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-7: catálogo cobre todo mapper, sem ponto, sem metadado divergente (M-VOC-1)', () => {
  const catalogo = catalogFields();
  const chaves = new Set(catalogo.map((f) => f.key));

  const produzidas = new Set();
  const fixtures = [
    () => MAPPERS.AUDITLOG(rawConfig()),
    () => MAPPERS.AUDITLOG(rawSec()),
    () => MAPPERS.AUDITLOG(rawConfig({ user: 'sb-x' })),
    () => MAPPERS.S4_EVENTS(ceS4),
    // Tipo fora do padrão, para exercitar as chaves do fallback. O `time` é
    // obrigatório desde que a porta passou a recusar evento sem instante
    // (`ingest_event_time_missing`): sem ele o mapper lança, e esta fixture
    // mede conjunto de chaves, não a recusa (que é de TC-VOC-9).
    () => MAPPERS.S4_EVENTS({ type: 'x.y.z', id: 'i', time: '2026-08-20T00:00:00Z', data: {} }),
  ];
  for (const f of fixtures) for (const k of Object.keys(norm(f()))) produzidas.add(k);
  assert.ok(produzidas.size >= 24, `fixtures fracas: só ${produzidas.size} chaves exercitadas`);
  for (const k of produzidas) {
    assert.ok(chaves.has(k), `chave '${k}' produzida por um mapper está FORA do catálogo (M-VOC-1)`);
  }
  for (const k of chaves) assert.ok(!k.includes('.'), `chave '${k}' com ponto — o dialeto lê chaves planas`);

  // Chave compartilhada entre portas: uma entrada só, sem metadado divergente.
  const porChave = new Map();
  // A união DERIVA do registry FIELD_LISTS (F4d): porta de ingestão nova
  // entra lá e esta suíte não muda — a paridade FIELD_LISTS x MAPPERS é
  // cobrada em test-cf-events.js (TC-CFE-15).
  for (const f of Object.values(FIELD_LISTS).flat()) {
    if (!porChave.has(f.key)) { porChave.set(f.key, f); continue; }
    const primeira = porChave.get(f.key);
    // TODO metadado publicável, não só o rótulo: o catálogo deduplica ficando
    // com a PRIMEIRA ocorrência, então divergência aqui significa (a) texto que
    // nunca chega à API — metadado morto — e (b) porta de entrada para a mesma
    // chave passar a significar coisas diferentes em portas diferentes.
    for (const campo of ['label', 'description', 'example', 'type']) {
      assert.strictEqual(JSON.stringify(f[campo]), JSON.stringify(primeira[campo]),
        `chave '${f.key}' diverge em '${campo}' entre portas — mesma chave, mesmo significado (use a definição compartilhada)`);
    }
    assert.strictEqual(Boolean(f.personalData), Boolean(primeira.personalData),
      `chave '${f.key}' diverge na marcação de dado pessoal entre portas`);
    assert.strictEqual(JSON.stringify(f.values ?? null), JSON.stringify(primeira.values ?? null),
      `chave '${f.key}' diverge no domínio de valores entre portas`);
  }
  assert.strictEqual(catalogo.length, porChave.size, 'a união do catálogo não deduplica por chave');

  // i18n: toda entrada legível nos dois idiomas do produto.
  const violacoes = [];
  for (const f of catalogo) {
    violacoes.push(...translationViolations(f.label, `${f.key}.label`, { translatable: true, required: true }));
    violacoes.push(...translationViolations(f.description, `${f.key}.description`, { translatable: true, required: true }));
  }
  assert.deepStrictEqual(violacoes, [], `catálogo com texto faltando: ${violacoes.join(' | ')}`);
  assert.deepStrictEqual([...SUPPORTED_LOCALES], ['en', 'pt']);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-8 (guard) — dado pessoal declarado no catálogo ⇒ anotado no modelo
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-8: chave pessoal no catálogo exige anotação de dado pessoal no modelo', () => {
  const pessoais = catalogFields().filter((f) => f.personalData).map((f) => f.key);
  assert.ok(pessoais.length >= 6, `esperava várias chaves pessoais, veio ${pessoais.length}`);
  assert.ok(pessoais.includes('targetUserId') && pessoais.includes('principalRef'),
    'as chaves de identidade de pessoa têm de estar marcadas');

  const cds = fs.readFileSync(path.join(__dirname, '../../db/data-privacy.cds'), 'utf8');
  // As chaves pessoais vivem DENTRO do blob `normalized` (não são colunas), e é
  // ele que precisa carregar a marcação — senão a trilha do plugin não sabe que
  // aquele campo pode conter titular.
  const anotacaoDoBlob = /normalized\s+@PersonalData:\s*\{[^}]*IsPotentiallyPersonal[^}]*\}/;
  assert.match(cds, anotacaoDoBlob,
    'há chave marcada como dado pessoal no catálogo, mas `Events.normalized` não está anotado em db/data-privacy.cds');
  // `actorId` é coluna própria e continua anotado como identificador do titular.
  assert.match(cds, /actorId\s+@PersonalData:\s*\{[^}]*DataSubjectID/);
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-9 — a porta push segue o regime de lista
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-9: mapS4Event produz ⊆ S4_FIELDS e mantém o contrato de ausência', () => {
  const chavesS4 = new Set(FIELD_LISTS.S4_EVENTS.map((f) => f.key));
  const completo = norm(MAPPERS.S4_EVENTS(ceS4));
  for (const k of Object.keys(completo)) assert.ok(chavesS4.has(k), `'${k}' fora de S4_FIELDS`);

  // CloudEvent mínimo: sem subject/actor/key as chaves somem (nunca viram '').
  // O `time` fica, porque a ausência DELE não é omissão de chave — é recusa,
  // afirmada logo abaixo.
  const minimo = MAPPERS.S4_EVENTS({ type: 'sap.s4.beh.salesorder.v1.SalesOrder.Changed.v1', id: 'ce-2', time: '2026-08-20T00:00:00Z' });
  const n = norm(minimo);
  assert.deepStrictEqual(Object.keys(n), ['eventType', 'category', 'ceType'],
    'ausência tem de OMITIR a chave, não materializar vazio');
  assert.strictEqual(n.eventType, 'salesorder.updated');
  assert.strictEqual(minimo.occurredAt, '2026-08-20T00:00:00.000Z');
  // E o contrato do instante, que é o oposto da omissão: sem `ce.time` o mapper
  // RECUSA (`ingest_event_time_missing`, 422) em vez de carimbar a época — a
  // mesma regra que a porta push aplica síncrona.
  assert.throws(
    () => MAPPERS.S4_EVENTS({ type: 'sap.s4.beh.salesorder.v1.SalesOrder.Changed.v1', id: 'ce-3' }),
    (e) => e.code === 'ingest_event_time_missing' && e.status === 422,
    'CloudEvent sem instante deixou de ser recusado'
  );
  assert.strictEqual(CANONICAL_TABLE['push.cloudevent'].fallback, 's4.event');
});

// ═══════════════════════════════════════════════════════════════════════════
// TC-VOC-10 — a superfície publicada pela API: projeção, idioma e domínios
// ═══════════════════════════════════════════════════════════════════════════
check('TC-VOC-10: listAttributes projeta 40 entradas, bilíngues, com shape deliberado', () => {
  const pt = listAttributes('pt-BR');
  const en = listAttributes('en');
  assert.strictEqual(pt.length, 40, `esperava 40 atributos, veio ${pt.length}`);
  assert.strictEqual(en.length, 40);
  for (const a of pt) {
    // O shape publicado é DELIBERADO e travado aqui: campo novo na projeção
    // aparece neste diff, nunca por acidente. `personalData` entrou na E1
    // (PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO §3.6) porque ganhou consumidor —
    // a autoria marca o atributo e o diagnóstico decide com ele o que mostrar.
    // `type` e `producers` entraram na E4b pela mesma razão: a autoria escolhe
    // o operador pela natureza do valor e filtra o picker por origem, e sem
    // eles a tela voltaria a manter lista própria. `pick` continua FORA: é a
    // função de extração, não metadado.
    assert.deepStrictEqual(Object.keys(a).sort(),
      ['description', 'example', 'key', 'label', 'personalData', 'producers', 'type', 'values'],
      `a projeção de '${a.key}' mudou de shape`);
    // As duas chaves novas nunca saem vazias: natureza declarada e ao menos um
    // produtor, que é quem a emite.
    assert.ok(typeof a.type === 'string' && a.type, `'${a.key}' publicou sem a natureza do valor`);
    assert.ok(Array.isArray(a.producers) && a.producers.length >= 1, `'${a.key}' publicou sem quem o produz`);
    assert.ok(a.label && a.description, `'${a.key}' sem texto em pt`);
    // Booleano SEMPRE — o registry só carrega a flag quando é verdadeira, e um
    // `undefined` faria a tela confundir "não declarado" com "não é pessoal".
    assert.strictEqual(typeof a.personalData, 'boolean',
      `'${a.key}' publicou personalData não-booleano`);
  }
  // A projeção diz a mesma coisa que a entrada crua: 13 chaves pessoais.
  const pessoaisNaApi = pt.filter((a) => a.personalData).map((a) => a.key).sort();
  const pessoaisNoRegistry = catalogFields().filter((f) => f.personalData === true).map((f) => f.key).sort();
  assert.deepStrictEqual(pessoaisNaApi, pessoaisNoRegistry,
    'a flag publicada divergiu da declarada no registry');
  assert.ok(pessoaisNaApi.includes('actorId') && !pessoaisNaApi.includes('eventType'));
  const ptEvento = pt.find((a) => a.key === 'isSystemUser');
  const enEvento = en.find((a) => a.key === 'isSystemUser');
  assert.notStrictEqual(ptEvento.label, enEvento.label, 'o rótulo deveria mudar com o idioma');
  assert.deepStrictEqual(ptEvento.values, ['true', 'false']);
  // Domínio derivado continua vindo da tabela canônica (não regrediu no M1).
  const eventType = pt.find((a) => a.key === 'eventType');
  assert.ok(eventType.values.includes('rolecollection.created') && eventType.values.includes('s4.event'));
});

console.log(failures ? `\n${failures} caso(s) falharam` : '\nOK — nenhum caso falhou.');
process.exit(failures ? 1 : 0);
