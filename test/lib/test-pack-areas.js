#!/usr/bin/env node
'use strict';

// TC-AREA-1..17, 7b, 19 e 20 — content packs de Audit Log por ÁREA (cds.test, sqlite em
// memória; contrato 0/42/FAIL). O TC-AREA-18 (texto por pack) vive no fim de
// test/integration/test-error-locale.js.
//
// O que cada bloco protege:
//   TC-AREA-1   o catálogo: as 4 áreas pelo NOME, nenhuma com connectorType no
//               cabeçalho, área e proteção por pack (P8), ruleKey CONGELADO por
//               pack e por ORIGEM (20/21/8/11, das quais 15 do recorte do Cloud
//               Foundry), a ordem editorial das agregações; assertValid em TODO
//               pack; conteúdo × versão congelado (conteúdo mudado sem bump
//               nunca chega ao tenant).
//   TC-AREA-2   bijeção corpus → áreas: re-alojada byte-idêntica (P6); a casa de
//               cada regra da baseline (P4); a severe é o burst com limiar 100.
//   TC-AREA-3   gêmeas: teto, casa em outro pack, paridade (chave, condição nos
//               dois modos, conector), casa viva, gêmea de gêmea; catálogo
//               reprovado lança nas DUAS chamadas (não memoiza).
//   TC-AREA-4   assertValid de `deprecated` e `twinOf`, também pelo catálogo;
//               `replacedBy` inexistente ou descontinuado recusado pelo catálogo.
//   TC-AREA-5   lista sem descontinuado (instalado ou não); 409 no install.
//   TC-AREA-6   sem sobreposição acidental: o que casa cada positivo ⊆ casa ∪
//               co-disparos declarados.
//   TC-AREA-7   retirada pelo sync: regras desligadas, vínculos fora, versão
//               vazia; `active`, escopo e destinatários intocados; a 2ª passada
//               não entra no pack nem regrava ContentPacks.
//   TC-AREA-7b  descontinuado instalado SEM matriz: o sync não cria nenhuma, nem
//               na 2ª passada.
//   TC-AREA-8   portão de payload: toda regra tem positivo (registro do catálogo,
//               cópia adaptada nomeada ou evento sintético) e o veredito de cada
//               caso bate, positivos e negativos.
//   TC-AREA-9   PACK×TABELA e vocabulário das 4 áreas.
//   TC-AREA-10  i18n e `source` em toda regra.
//   TC-AREA-11  install das 4: matriz MAV sem afinidade, inativa, v1, o conector
//               que o arquivo declara em cada linha de Rules e no snapshot,
//               ordem do arquivo; reinstalar é idempotente.
//   TC-AREA-12  gêmea = 2 públicos: 2 achados da autoatribuição + o co-disparo.
//   TC-AREA-13  limiar novo: 100 falhas disparam as duas rajadas; 10, só uma.
//   TC-AREA-14  proteção da COMPLIANCE sem tirar do cliente o vínculo.
//   TC-AREA-15  afinidade por ENTRADA numa matriz sem afinidade própria: a
//               SECURITY tem regra das duas origens e cada fonte compila só as
//               suas, nos dois sentidos.
//   TC-AREA-16  erro tipado `content_pack_deprecated` em código, bundles e contrato.
//   TC-AREA-17  sync por bump de área: regra nova e gêmea, tipo por regra.
//   TC-AREA-19  catálogo reprovado derruba o boot do srv e do worker (processos
//               reais), nomeando pack e regra.
//   TC-AREA-20  o silêncio segue a calibração por criticidade em todo pack vivo,
//               e todo desvio é DECLARADO por chave, com motivo — o padrão vale
//               sem declaração; o que se proíbe é o desvio silencioso.
//
// Mutações que a bateria discrimina (reverter após cada, conferindo por hash):
//   M-AREA-1  identity: trocar 1 literal de access-group-create       → TC-AREA-2
//   M-AREA-2  compliance: mudar 1 nó da gêmea plat-subaccount-delete   → TC-AREA-1 (sai 1 com o boot recusado)
//   M-AREA-3  content-packs.js: sem a validação de replacedBy          → TC-AREA-4
//   M-AREA-4  service.js: install sem a recusa de `deprecated`         → TC-AREA-5
//   M-AREA-5  content-packs.js: syncPlan sem o curto-circuito          → TC-AREA-7
//   M-AREA-6  pack-sync.js: ramo do descontinuado grava active=false   → TC-AREA-7
//   M-AREA-7  platform: literal de plat-quota-decrease sem as barras    → TC-AREA-8
//   M-AREA-8  service.js: gêmea sem linha própria de Rules             → TC-AREA-11 / TC-AREA-12
//   M-AREA-9  security: connectorType no cabeçalho                     → TC-AREA-11 / TC-AREA-15
//   M-AREA-10 content-packs.js: memoizar antes de conferir             → TC-AREA-3
//   M-AREA-12 content-packs.js: toDeactivate só das habilitadas        → TC-AREA-7
//   (M-AREA-11 é discriminada pelo TC-AREA-18, em test-error-locale.js.)
//   Revisão adversarial (ETAPA 10):
//   content-packs.js: catalog() sem assertValid por pack                → TC-AREA-4
//   content-packs.js: paridade só por definition, ou só por .when      → TC-AREA-3
//   content-packs.js: sem gêmea de gêmea / ruleKey / casa descontinuada → TC-AREA-3
//   content-packs.js: sem a recusa de replacedBy descontinuado         → TC-AREA-4
//   pack-sync.js: descontinuado volta ao diff a cada passada           → TC-AREA-7 / TC-AREA-7b
//   pack-sync.js: descontinuado apaga escopo e destinatários           → TC-AREA-7
//   server.js ou worker/index.js sem a checagem de catálogo no boot    → TC-AREA-19
//   packs: folha onBehalfOf=@targetUserId, isSystemUser, objectEntity ou o
//          literal `users` de user-deleted                             → TC-AREA-8
//   security: severe sem a folha principalRef                          → TC-AREA-2
//   packs: conteúdo mudado sem bump de versão                          → TC-AREA-1
//   Recorte do Cloud Foundry (ETAPA 5 do catálogo compartilhado):
//   packs: regra CF declarando connectorType AUDITLOG                  → TC-AREA-1 / TC-AREA-11 / TC-AREA-15
//   packs: regra CF de agregação devolvida ao fim do arquivo           → TC-AREA-1
//   packs: regra CF sem connectorType                                  → TC-AREA-1 (e o boot, pelo TC-AREA-19)
//   packs: silêncio fora da calibração sem desvio declarado            → TC-AREA-20
//   test: desvio declarado para regra que não existe                   → TC-AREA-20
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');
const crypto = require('node:crypto');
const packs = require('../../srv/lib/content-packs.js');
const ruleAttributes = require('../../srv/lib/rule-attributes.js');
const { normalize, SYNTHETIC_EVENT_TYPES } = require('../../srv/connectors/normalize.js');
const { compile } = require('../../srv/lib/rule-evaluator.js');
const { casos } = require('../fixtures/auditlog-payloads-referencia.json');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

// ══ Conteúdo congelado ═════════════════════════════════════════════════════

/** Pack de área → `PackArea` (P3). A contagem de áreas é SEMPRE por estes nomes. */
const AREAS = {
  'btp-auditlog-identity': 'IDENTITY',
  'btp-auditlog-security': 'SECURITY',
  'btp-auditlog-compliance': 'COMPLIANCE',
  'btp-auditlog-platform': 'BASIS',
};
const AREA_IDS = Object.keys(AREAS);
const COMPLIANCE = 'btp-auditlog-compliance';
const DESCONTINUADOS = ['btp-audit-baseline', 'btp-auditlog-corpus'];

// Conjunto CONGELADO de ruleKey por área, na ordem do arquivo (PLAN §4.1, com os
// 6 portões fechados). Regra acrescentada, removida ou renomeada quebra o caso —
// que é o ponto: a contagem final é registrada na nota de fecho.
const RULE_KEYS = {
  'btp-auditlog-identity': [
    'mass-role-revoke', 'mass-user-delete', 'access-principal-grant-self', 'access-principal-revoke-self',
    'access-group-delete', 'access-group-role-add', 'access-group-role-remove', 'access-principal-grant',
    'access-group-create', 'access-principal-revoke', 'user-created', 'user-deleted', 'access-group-update',
  ],
  'btp-auditlog-security': [
    'auth-client-auth-failed-burst-severe', 'auth-client-auth-failed-burst', 'auth-idp-delete', 'auth-idp-create',
    'auth-idp-update', 'trust-config-changed', 'cred-oauth-client-delete', 'cred-dest-secret-change',
    'cred-dest-cert-upload', 'int-keystore-backup', 'cred-oauth-client-create', 'conn-dest-create',
    'conn-dest-update', 'conn-dest-delete', 'int-security-material-change', 'int-credential-change',
    'int-jdbc-datasource-change',
  ],
  'btp-auditlog-compliance': [
    'mass-subaccount-delete-prod', 'access-principal-grant-self', 'access-principal-revoke-self',
    'plat-subaccount-delete', 'audit-source-silent', 'int-keystore-backup', 'audit-service-metering-empty',
  ],
  'btp-auditlog-platform': [
    'mass-subaccount-delete-prod', 'plat-subaccount-delete', 'plat-subaccount-create', 'plat-quota-decrease',
    'plat-entitlement-change', 'plat-quota-change', 'int-iflow-deploy', 'plat-subaccount-update',
  ],
};

/**
 * Conjunto CONGELADO de ruleKey por área que NÃO é do Audit Log — hoje, o
 * recorte do Cloud Foundry portado do catálogo compartilhado.
 *
 * A área é do DOMÍNIO, nunca do conector (P1): um pack de área recebe regra de
 * qualquer origem que produza as chaves que a condição endereça. O que não pode
 * é uma regra mudar de conector em silêncio, e é isso que o congelamento
 * guarda — `RULE_KEYS` ∪ `RULE_KEYS_CF` é o conjunto inteiro do pack, e toda
 * chave de `RULE_KEYS_CF` tem de declarar `CF_EVENTS`.
 */
const RULE_KEYS_CF = {
  'btp-auditlog-identity': [
    'mass-role-revoke-cf', 'access-principal-grant-cf-developer-supporter',
    'access-principal-grant-cf-space-manager', 'access-principal-grant-self-cf',
    'access-principal-revoke-cf-developer-supporter', 'access-principal-revoke-cf-space-manager',
    'access-principal-revoke-self-cf',
  ],
  'btp-auditlog-security': [
    'conn-proxy-route-change-cf', 'cred-svckey-create-cf', 'cred-svckey-delete-cf', 'dev-deploy-sensitive-cf',
  ],
  'btp-auditlog-compliance': ['audit-svc-deactivated-cf'],
  'btp-auditlog-platform': ['mass-cf-cleanup', 'plat-env-create-cf', 'plat-env-delete-cf'],
};

/** Toda chave de área, das duas origens. */
const chavesDoPack = (packId) => [...RULE_KEYS[packId], ...RULE_KEYS_CF[packId]];

/** As 5 gêmeas declaradas (PLAN §4.1.3): ruleKey → casa. */
const GEMEAS = {
  'mass-subaccount-delete-prod': 'btp-auditlog-platform/mass-subaccount-delete-prod',
  'access-principal-grant-self': 'btp-auditlog-identity/access-principal-grant-self',
  'access-principal-revoke-self': 'btp-auditlog-identity/access-principal-revoke-self',
  'plat-subaccount-delete': 'btp-auditlog-platform/plat-subaccount-delete',
  'int-keystore-backup': 'btp-auditlog-security/int-keystore-backup',
};

/**
 * Casas que não vêm do corpus (PLAN §3.6, menos os portões fechados), mais as do
 * recorte do Cloud Foundry — que nascem do catálogo compartilhado e nunca
 * passaram pelo corpus descontinuado, que é só de Audit Log.
 */
const NOVAS = [
  'user-created', 'user-deleted', 'auth-client-auth-failed-burst-severe', 'trust-config-changed',
  'audit-source-silent', 'audit-service-metering-empty', 'plat-quota-decrease', 'plat-subaccount-update',
  ...AREA_IDS.flatMap((packId) => RULE_KEYS_CF[packId]),
];

/** Linhas de portão que a sonda fechou no DEV (F10): a regra não existe em área nenhuma. */
const PORTOES_FECHADOS = [
  'service-binding-created', 'service-binding-deleted', 'plat-saas-subscription-created',
  'plat-saas-unsubscribed', 'personal-data-read-burst', 'personal-data-modified',
];

/** Casa de cada regra da baseline descontinuada (P4), lista literal. */
const CASA_DA_BASELINE = {
  'auth-failed': [['btp-auditlog-security', 'auth-client-auth-failed-burst']],
  'destination-changed': [
    ['btp-auditlog-security', 'conn-dest-create'], ['btp-auditlog-security', 'conn-dest-update'],
    ['btp-auditlog-security', 'conn-dest-delete'],
  ],
  'role-collection-changed': [
    ['btp-auditlog-identity', 'access-group-delete'], ['btp-auditlog-identity', 'access-group-role-add'],
    ['btp-auditlog-identity', 'access-group-role-remove'], ['btp-auditlog-identity', 'access-principal-grant'],
    ['btp-auditlog-identity', 'access-group-create'], ['btp-auditlog-identity', 'access-principal-revoke'],
    ['btp-auditlog-identity', 'access-group-update'],
  ],
  'trust-config-changed': [['btp-auditlog-security', 'trust-config-changed']],
  'user-created': [['btp-auditlog-identity', 'user-created']],
  // A casa declarada em P4 é `service-binding-created`, linha de portão que a
  // sonda fechou (F10): a regra não existe, e o TC-AREA-1 prova a ausência.
  'service-binding-emitted': [],
};

/**
 * Co-disparos por construção (PLAN §5.1, TC-AREA-6): a regra de limiar compartilha
 * o `when` da unitária, ou a específica é subconjunto da genérica. A gêmea conta
 * pela chave, então cada grupo já inclui as gêmeas dos dois lados.
 */
const GRUPOS_DE_CO_DISPARO = [
  ['access-principal-grant', 'access-principal-grant-self'],
  ['access-principal-revoke', 'access-principal-revoke-self', 'mass-role-revoke'],
  ['mass-user-delete', 'user-deleted'],
  ['plat-subaccount-delete', 'mass-subaccount-delete-prod'],
  ['plat-quota-change', 'plat-quota-decrease'],
  ['conn-dest-update', 'cred-dest-secret-change'],
  ['conn-dest-create', 'cred-dest-cert-upload'],
  ['int-keystore-backup', 'int-security-material-change'],
  ['auth-client-auth-failed-burst', 'auth-client-auth-failed-burst-severe'],
  // Recorte do Cloud Foundry, a mesma construção do lado do Audit Log. Cada
  // grupo é uma CLIQUE: as duas variantes por papel ficam em grupos separados
  // porque são disjuntas por construção (eventos diferentes), e juntá-las num
  // grupo só apagaria a prova do desdobramento.
  ['access-principal-grant-cf-space-manager', 'access-principal-grant-self-cf'],
  ['access-principal-grant-cf-developer-supporter', 'access-principal-grant-self-cf'],
  ['access-principal-revoke-cf-space-manager', 'access-principal-revoke-self-cf', 'mass-role-revoke-cf'],
  ['access-principal-revoke-cf-developer-supporter', 'access-principal-revoke-self-cf', 'mass-role-revoke-cf'],
  // A limpeza em massa agrega exatamente três tipos de evento, e cada um deles
  // é a unitária de uma regra: instância de serviço, chave de serviço e rota.
  ['plat-env-delete-cf', 'audit-svc-deactivated-cf', 'mass-cf-cleanup'],
  ['cred-svckey-delete-cf', 'mass-cf-cleanup'],
  ['conn-proxy-route-change-cf', 'mass-cf-cleanup'],
];

/**
 * Conteúdo × versão CONGELADOS. O pack-sync pula o pack cuja versão instalada é a
 * do catálogo (srv/lib/pack-sync.js), então mudar condição, criticidade, tipo,
 * gêmea ou o conjunto de regras SEM bump nunca chega ao tenant — e a casa nova do
 * arquivo conviveria, no banco, com a gêmea antiga. Mudou o conteúdo: suba a
 * versão do pack (e a do pack da gêmea, se a casa mudou) e registre aqui o hash da
 * versão nova, que a falha imprime.
 */
const CONTEUDO_POR_VERSAO = {
  'btp-auditlog-identity@1.0.0': 'b4d94c5d8bcd3448b01939a5938d8223f143b68af83c7b423fab6f6aa06fc711',
  'btp-auditlog-security@1.0.0': '1e2c88d2c75510c79159caa634835dcc17fd6665a45c99ce44ab8883fa88be37',
  'btp-auditlog-compliance@1.0.0': 'd9acccabe30347d4737e2e7f88f5902f8078bc977b4eff2f6c397cac46f95cad',
  'btp-auditlog-platform@1.0.0': 'c5f7e803b5004107676261ae68650269e590c5560081255f14722a20cc20b8aa',
  // 1.1.0 — o recorte do Cloud Foundry (15 regras do catálogo compartilhado).
  'btp-auditlog-identity@1.1.0': 'b3ac083eea334dac7c5c2155c784335f4e9537ff2b1d4f516ca685ffda5dc6fc',
  'btp-auditlog-security@1.1.0': '0a91da50ee272efed40c358b609b07a015c95e8880bdf7377455d88273385d30',
  'btp-auditlog-compliance@1.1.0': '1c28770ab987e3d083cb8fb0a7f40eac6c8105d05d905ebead3759fb972b4781',
  'btp-auditlog-platform@1.1.0': '5710f354e1e2295080181889038a7bdd4d9a83976f6fd57d84986bc7a2e5a9f6',
};

/**
 * O tempo de silêncio: a calibração por criticidade é o PADRÃO, não requisito.
 *
 * Uma regra pode ter o seu, desde que o desvio esteja declarado abaixo, por
 * chave e com o motivo (decisão do operador em 2026-09-23). O que se proíbe é
 * o desvio SILENCIOSO — foi assim que sete regras do recorte do Cloud Foundry
 * nasceram fora da calibração sem ninguém decidir: a calibração era uma frase
 * na doc de API, nenhuma linha de código a lia, e o número era digitado à mão.
 * O silêncio não é dimensão de sync (`CONTENT_FIELDS` não o lista), então este
 * caso guarda o valor de INSTALAÇÃO; o tenant ajusta o seu por vínculo.
 */
const CALIBRACAO_DO_SILENCIO = Object.freeze({ CRITICAL: 15, HIGH: 30, MEDIUM: 60, LOW: 60 });

/** Os desvios declarados: `<packId>/<ruleKey>` → os minutos e o porquê. */
const SILENCIO_DECLARADO = Object.freeze({
  'btp-auditlog-compliance/audit-source-silent': {
    minutos: 0,
    motivo: 'regra de síntese: o vigia de ingestão já emite no máximo um evento sintético por fonte e por faixa '
      + 'da grade, e a UNIQUE absorve a repetição (srv/connectors/watchdog.js, invariante M4); um silêncio na '
      + 'regra só esconderia um silêncio NOVO que começasse dentro da janela',
  },
  'connectivity-baseline/source-silent': {
    minutos: 0,
    motivo: 'a mesma regra de síntese, na baseline de conectividade — o mesmo motivo de audit-source-silent',
  },
});

/** O que o sync entrega, por ruleKey: CONTENT_FIELDS efetivos + twinOf. Texto não entra — não é dimensão de sync. */
function hashDoConteudo(pack) {
  const linhas = [...pack.rules]
    .sort((a, b) => (a.ruleKey < b.ruleKey ? -1 : a.ruleKey > b.ruleKey ? 1 : 0))
    .map((r) => ({ ruleKey: r.ruleKey, twinOf: r.twinOf ?? null, ...packs.contentOf(r, pack) }));
  return crypto.createHash('sha256').update(JSON.stringify(linhas)).digest('hex');
}

// ══ Harness ════════════════════════════════════════════════════════════════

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

// ══ Saída ══════════════════════════════════════════════════════════════════
//
// Fora do mocha, o `cds.test` registra o boot como hook do `node:test`. Medido em
// 2026-09-11 com o catálogo reprovado no `cds.on('bootstrap')`: a promessa do boot
// não rejeita nem resolve, o laço de eventos esvazia e o processo sai 0 sem passar
// pelo `catch` do boot. Sem esta guarda, a falha que os casos puros já registraram
// sairia verde — e a bateria que existe para acusar catálogo errado se calaria
// justamente quando o catálogo está errado.
//
// SKIP (42) é exclusivo de AMBIENTE (docs/standards/testing.md §2 regra 1): a
// única pré-condição de ambiente deste boot é o driver sqlite. Boot que não
// conclui com o driver presente — exceção de bootstrap ou de service — é
// defeito do produto e sai FAIL.

const temporarios = [];
let fase = 'puros';           // 'puros' → 'boot' → 'integracao'
let saidaDecidida = false;

function sair(code) {
  saidaDecidida = true;
  process.exit(code);
}

// O detector do driver vive em `test/_harness/boot.js`: uma sede só, lida também
// pelas 24 suítes que discriminam ambiente de defeito no catch do boot.
const { semSqlite } = require('../_harness/boot.js');

process.on('exit', () => {
  for (const dir of temporarios) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* diretório temporário do SO */ }
  }
  if (saidaDecidida) return;
  if (fase === 'integracao') {
    failures++;
    say('FAIL  a bateria terminou sem sumário: um caso depois do boot não concluiu');
    process.exitCode = 1;
  } else if (failures) {
    say(`FAIL  o boot do cds.test não concluiu, com ${failures} falha(s) já registrada(s) nos casos puros`);
    process.exitCode = 1;
  } else if (semSqlite()) {
    say('SKIP: @cap-js/sqlite ausente — o boot do cds.test não conclui sem o driver (rode npm ci)');
    process.exitCode = 42;
  } else {
    failures++;
    say('FAIL  o boot do cds.test não concluiu, com o ambiente completo e nenhuma falha nos casos puros — exceção de bootstrap ou de service (defeito, não ambiente)');
    process.exitCode = 1;
  }
  say(`${passed} passed, ${failures} failed`);
});

// ══ Catálogos temporários (costura `_setPacksDir`) ══════════════════════════
//
// `catalog()` que carrega com sucesso MEMOIZA: cada catálogo temporário ganha o
// seu próprio diretório, e toda troca é desfeita com `_setPacksDir(null)` num
// `finally`.

/** Arquivos JSON do catálogo real, lidos do disco (clone mutável), por packId. */
function arquivosDoCatalogo() {
  const out = new Map();
  for (const arquivo of fs.readdirSync(packs.PACKS_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const pack = JSON.parse(fs.readFileSync(path.join(packs.PACKS_DIR, arquivo), 'utf8'));
    out.set(pack.packId, { arquivo, pack });
  }
  return out;
}

function packReal(packId) {
  const item = arquivosDoCatalogo().get(packId);
  assert.ok(item, `fixture: '${packId}' não está em ${packs.PACKS_DIR}`);
  return item.pack;
}

function novoDiretorio() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-area-'));
  temporarios.push(dir);
  return dir;
}

/** Cópia de TODOS os arquivos do catálogo real, com edição opcional por packId. */
function copiaDoCatalogo(edicoes = {}) {
  const dir = novoDiretorio();
  const aplicadas = [];
  for (const [packId, { arquivo, pack }] of arquivosDoCatalogo()) {
    if (edicoes[packId]) {
      edicoes[packId](pack);
      aplicadas.push(packId);
    }
    fs.writeFileSync(path.join(dir, arquivo), JSON.stringify(pack, null, 2));
  }
  assert.deepStrictEqual(aplicadas.sort(), Object.keys(edicoes).sort(),
    'fixture: edição apontada para pack que não está no catálogo');
  return dir;
}

/** Catálogo só com os packs dados. */
function catalogoCom(lista) {
  const dir = novoDiretorio();
  for (const pack of lista) fs.writeFileSync(path.join(dir, `${pack.packId}.v1.json`), JSON.stringify(pack, null, 2));
  return dir;
}

/** `catalog()` sobre `dir` recusa com `content_pack_invalid` — e recusa DE NOVO. */
function recusaDuasVezes(dir, padrao, rotulo) {
  packs._setPacksDir(dir);
  try {
    for (const vez of [1, 2]) {
      assert.throws(
        () => packs.catalog(),
        (e) => {
          assert.strictEqual(e.code, 'content_pack_invalid', `${rotulo}: a ${vez}ª chamada lançou '${e.code}' (${e.message})`);
          assert.match(String(e.detail), padrao, `${rotulo}: a ${vez}ª chamada não nomeou o que se esperava`);
          return true;
        },
        vez === 1
          ? `${rotulo}: catalog() carregou o catálogo reprovado`
          : `${rotulo}: a 2ª chamada de catalog() passou — o catálogo reprovado foi memoizado`,
      );
    }
  } finally {
    packs._setPacksDir(null);
  }
}

function regraDe(pack, ruleKey) {
  const regra = pack.rules.find((r) => r.ruleKey === ruleKey);
  assert.ok(regra, `fixture: '${pack.packId}' sem a regra '${ruleKey}'`);
  return regra;
}

/** Folhas (`{field, op, …}`) de uma árvore `when`, por referência. */
function folhas(no, out = []) {
  if (!no || typeof no !== 'object') return out;
  for (const filho of no.all ?? []) folhas(filho, out);
  for (const filho of no.any ?? []) folhas(filho, out);
  if (no.not) folhas(no.not, out);
  if (typeof no.field === 'string') out.push(no);
  return out;
}

/** Muda 1 nó: acrescenta um sufixo ao primeiro `value` textual da árvore. */
function mudarUmaFolha(definition) {
  const alvo = folhas(definition?.when).find((f) => typeof f.value === 'string');
  assert.ok(alvo, 'fixture: a regra não tem folha com value textual');
  alvo.value = `${alvo.value}-tc-area`;
}

const regrasDasAreas = () => AREA_IDS.flatMap((packId) => packs.byId(packId).rules.map((rule) => ({ packId, rule })));
const vocab = ruleAttributes.catalogFields().map((f) => f.key);

(async () => {
  // O corpus é a entrada da normalização, e a porta agora RECUSA registro sem
  // instante (`ingest_event_time_missing`): um recorte sem `time` deixaria de
  // ser fixture e viraria reprovação de suíte, longe daqui.
  await check('TC-INS-3: todo recorte com registro cru traz o instante — a recusa da porta não pode reprovar o corpus', () => {
    // O campo do instante é de cada origem — o Audit Log carimba `time`, o Cloud
    // Foundry `created_at` —, e quem decide é o mapper. Conferir pelo mapper, e
    // não por um nome de campo fixo, é o que impede este caso de virar uma
    // asserção sobre o Audit Log disfarçada de asserção sobre o corpus.
    const instanteDe = (c) => {
      try { return normalize(c.connectorType ?? 'AUDITLOG', c.raw).occurredAt; } catch { return null; }
    };
    const semInstante = casos.filter((c) => c.raw && !instanteDe(c)).map((c) => c.ruleKey);
    assert.deepStrictEqual(semInstante, [], `recortes sem instante: ${semInstante.join(', ')}`);
    assert.strictEqual(casos.filter((c) => !c.raw).length, 1, 'só o sintético do vigia vem sem registro cru');
  });

  // ══ Casos puros — antes do boot ══════════════════════════════════════════

  await check('TC-AREA-1: catálogo — as 4 áreas pelo nome, sem tipo no cabeçalho, ruleKey e conector congelados por regra (20/21/8/11), agregação abrindo o arquivo', () => {
    // Conferido no carregamento: gêmea divergente ou `replacedBy` inexistente
    // lançam AQUI, nomeando pack/regra — antes de o boot também recusar.
    const catalogo = packs.catalog();
    for (const p of catalogo) {
      try { packs.assertValid(p); }
      catch (e) { throw new Error(`pack '${p.packId}' reprovado em assertValid: ${e.detail || e.message}`, { cause: e }); }
    }

    // Pelo NOME ou sem `deprecated` — "todo btp-auditlog-*" casaria o corpus (F25).
    const areasVivas = catalogo.filter((p) => p.packId.startsWith('btp-auditlog-') && !p.deprecated).map((p) => p.packId).sort();
    assert.deepStrictEqual(areasVivas, [...AREA_IDS].sort(), `áreas vivas no catálogo: ${areasVivas.join(', ')}`);

    for (const [packId, area] of Object.entries(AREAS)) {
      const p = packs.byId(packId);
      assert.ok(p, `pack '${packId}' não está no catálogo`);
      assert.strictEqual(p.area, area, `'${packId}' com área '${p.area}'`);
      assert.ok(!Object.prototype.hasOwnProperty.call(p, 'connectorType'),
        `'${packId}' declara connectorType no cabeçalho — a matriz gerenciada nasceria tipada e fecharia a área para outros conectores (P1)`);
      // A área é do domínio, nunca do conector (P1): o pack recebe regra de
      // qualquer origem. O que fica congelado é QUAL regra é de QUAL origem —
      // regra que muda de conector em silêncio deixa de ser avaliada pela fonte
      // que a alimentava e vira alarme mudo.
      const porTipo = (tipo) => p.rules.filter((r) => r.connectorType === tipo).map((r) => r.ruleKey).sort();
      assert.deepStrictEqual(porTipo('AUDITLOG'), [...RULE_KEYS[packId]].sort(),
        `as regras AUDITLOG de '${packId}' divergiram do congelado`);
      assert.deepStrictEqual(porTipo('CF_EVENTS'), [...RULE_KEYS_CF[packId]].sort(),
        `as regras CF_EVENTS de '${packId}' divergiram do congelado`);
      const semTipo = p.rules.filter((r) => !['AUDITLOG', 'CF_EVENTS'].includes(r.connectorType)).map((r) => r.ruleKey);
      assert.deepStrictEqual(semTipo, [],
        `regras de '${packId}' sem conector declarado ou de origem não congelada: ${semTipo.join(', ')}`);
      assert.strictEqual(p.rules.length, chavesDoPack(packId).length, `'${packId}' com ${p.rules.length} regras`);
      assert.deepStrictEqual(p.rules.map((r) => r.ruleKey).sort(), chavesDoPack(packId).sort(),
        `o conjunto de ruleKey de '${packId}' divergiu do congelado`);

      // Ordem EDITORIAL: as regras de agregação abrem o arquivo, das DUAS
      // origens. A ordem do arquivo vira o `sortOrder` do vínculo
      // (content-packs.js:477) e, com `firstMatchWins`, decide quem vence — a de
      // limiar tem de vencer a unitária que ela agrega, no Audit Log e no CF.
      const chavesEmOrdem = p.rules.map((r) => r.ruleKey);
      const agregacoes = p.rules.filter((r) => r.definition?.aggregate).map((r) => r.ruleKey);
      assert.ok(agregacoes.length >= 1, `'${packId}' sem regra de agregação — o caso mediria vácuo`);
      assert.deepStrictEqual(chavesEmOrdem.slice(0, agregacoes.length).sort(), [...agregacoes].sort(),
        `'${packId}': as regras de agregação deixaram de abrir o arquivo — com firstMatchWins a unitária venceria a de limiar`);
      assert.strictEqual(p.baselineProtected === true, packId === COMPLIANCE,
        `'${packId}' com baselineProtected=${p.baselineProtected} — só a COMPLIANCE é protegida (P8)`);
    }

    const todas = regrasDasAreas();
    const portoes = PORTOES_FECHADOS.filter((k) => todas.some(({ rule }) => rule.ruleKey === k));
    assert.deepStrictEqual(portoes, [], `regra de portão fechado dentro de uma área (P5, F10): ${portoes.join(', ')}`);
    // 45 do Audit Log (40 chaves + as 5 gêmeas) e 15 do recorte do CF, sem gêmea.
    assert.strictEqual(todas.length, 60, `${todas.length} regras nas 4 áreas`);
    assert.strictEqual(new Set(todas.map(({ rule }) => rule.ruleKey)).size, 55, 'ruleKey distintos nas 4 áreas ≠ 55');

    for (const packId of AREA_IDS) {
      const p = packs.byId(packId);
      const chave = `${packId}@${p.version}`;
      const atual = hashDoConteudo(p);
      assert.ok(CONTEUDO_POR_VERSAO[chave],
        `'${chave}' sem hash de conteúdo congelado — versão nova: registre '${chave}': '${atual}' em CONTEUDO_POR_VERSAO`);
      assert.strictEqual(atual, CONTEUDO_POR_VERSAO[chave],
        `'${chave}': conteúdo mudou sem bump de versão — o pack-sync pula a versão igual e o tenant nunca recebe a mudança (hash atual ${atual})`);
    }
  });

  await check('TC-AREA-2: bijeção corpus → áreas (re-alojada byte-idêntica) e casa de cada regra da baseline', () => {
    const corpus = packs.byId('btp-auditlog-corpus');
    assert.ok(corpus, 'o corpus saiu do catálogo — o arquivo é a fixture histórica e o índice das matrizes instaladas');
    assert.strictEqual(corpus.rules.length, 32, `corpus com ${corpus.rules.length} regras`);

    const casas = regrasDasAreas().filter(({ rule }) => rule.twinOf === undefined);
    const CAMPOS = ['definition', 'criticality', 'cooldownMinutes', 'notify', 'name', 'description'];
    const divergentes = [];
    for (const r of corpus.rules) {
      const onde = casas.filter(({ rule }) => rule.ruleKey === r.ruleKey);
      assert.strictEqual(onde.length, 1,
        `'${r.ruleKey}' do corpus tem ${onde.length} casa(s) nas áreas: ${onde.map((x) => x.packId).join(', ') || 'nenhuma'}`);
      for (const campo of CAMPOS) {
        if (JSON.stringify(r[campo]) !== JSON.stringify(onde[0].rule[campo])) {
          divergentes.push(`${onde[0].packId}/${r.ruleKey}.${campo}`);
        }
      }
    }
    assert.deepStrictEqual(divergentes, [], `re-alojada diverge do corpus (P6): ${divergentes.join(', ')}`);

    // A severe é NOVA (fora do corpus) e a §5.3 do PROMPT a define como a
    // definition do burst com limiar 100: nenhum payload a amarra ao burst (o
    // mesmo registro casa com ou sem a folha principalRef), então o amarrar é aqui.
    const security = packs.byId('btp-auditlog-security');
    const burst = regraDe(security, 'auth-client-auth-failed-burst');
    const severe = regraDe(security, 'auth-client-auth-failed-burst-severe');
    const severeEsperada = structuredClone(burst.definition);
    severeEsperada.aggregate.threshold.value = 100;
    assert.deepStrictEqual(severe.definition, severeEsperada,
      'btp-auditlog-security/auth-client-auth-failed-burst-severe: definition ≠ a do burst com threshold.value 100');

    const doCorpus = new Set(corpus.rules.map((r) => r.ruleKey));
    const novas = [...new Set(casas.map(({ rule }) => rule.ruleKey).filter((k) => !doCorpus.has(k)))].sort();
    assert.deepStrictEqual(novas, [...NOVAS].sort(), `casas fora do corpus: ${novas.join(', ')}`);

    const baseline = packs.byId('btp-audit-baseline');
    assert.ok(baseline, 'a baseline saiu do catálogo');
    assert.deepStrictEqual(baseline.rules.map((r) => r.ruleKey).sort(), Object.keys(CASA_DA_BASELINE).sort(),
      'a baseline tem regra sem casa declarada em P4');
    for (const [chave, destinos] of Object.entries(CASA_DA_BASELINE)) {
      for (const [packId, ruleKey] of destinos) {
        const casa = packs.byId(packId)?.rules.find((r) => r.ruleKey === ruleKey);
        assert.ok(casa, `a casa de '${chave}' declarada em P4 não existe: ${packId}/${ruleKey}`);
        assert.strictEqual(casa.twinOf, undefined, `a casa de '${chave}' é uma gêmea: ${packId}/${ruleKey}`);
      }
    }
  });

  await check('TC-AREA-3: gêmeas — teto, casa em outro pack, paridade (chave, condição nos dois modos, conector), casa viva, gêmea de gêmea; catálogo reprovado lança nas DUAS chamadas', () => {
    const gemeas = [];
    for (const p of packs.catalog()) {
      for (const r of p.rules) if (r.twinOf !== undefined) gemeas.push({ p, r });
    }
    assert.ok(gemeas.length <= 5, `${gemeas.length} gêmeas — o teto é 5 (§3.4)`);
    const fora = gemeas.filter(({ p }) => p.packId !== COMPLIANCE).map(({ p, r }) => `${p.packId}/${r.ruleKey}`);
    assert.deepStrictEqual(fora, [], `gêmea fora da COMPLIANCE: ${fora.join(', ')}`);
    // A lista literal pega a gêmea que perde `twinOf` e vira cópia solta: sem a
    // declaração, catalog() deixa de conferir a paridade.
    assert.deepStrictEqual(Object.fromEntries(gemeas.map(({ r }) => [r.ruleKey, r.twinOf])), GEMEAS,
      'as gêmeas declaradas divergiram da §4.1.3');
    for (const { p, r } of gemeas) {
      const rotulo = `${p.packId}/${r.ruleKey}`;
      const [homeId, homeKey] = r.twinOf.split('/');
      assert.notStrictEqual(homeId, p.packId, `${rotulo}: casa no próprio pack`);
      const homePack = packs.byId(homeId);
      const home = homePack?.rules.find((h) => h.ruleKey === homeKey);
      assert.ok(home, `${rotulo}: casa '${r.twinOf}' inexistente`);
      assert.strictEqual(home.twinOf, undefined, `${rotulo}: a casa também é gêmea`);
      assert.strictEqual(r.ruleKey, homeKey, `${rotulo}: ruleKey difere da casa`);
      // Mesma régua do catálogo: a string que normalizeValue grava no banco (a
      // ordem das chaves conta — a gêmea copia a regra-casa).
      for (const campo of ['field', 'operator', 'value', 'definition']) {
        assert.strictEqual(packs.normalizeValue(r[campo]), packs.normalizeValue(home[campo]), `${rotulo}: ${campo} diverge da casa`);
      }
      assert.strictEqual(packs.effectiveConnectorType(r, p), packs.effectiveConnectorType(home, homePack),
        `${rotulo}: connectorType efetivo diverge da casa`);
      assert.strictEqual(packs.effectiveConnectorType(r, p), 'AUDITLOG', `${rotulo}: tipo efetivo não é AUDITLOG`);
      assert.ok(['CRITICAL', 'HIGH'].includes(r.criticality), `${rotulo}: gêmea com criticidade ${r.criticality} (§3.4: CRITICAL/HIGH)`);
    }

    // Anti-vácuo: a cópia SEM edição carrega — a recusa abaixo vem da edição.
    packs._setPacksDir(copiaDoCatalogo());
    try {
      assert.strictEqual(packs.catalog().length, arquivosDoCatalogo().size, 'a cópia sem edição não carregou inteira');
    } finally {
      packs._setPacksDir(null);
    }

    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => mudarUmaFolha(regraDe(p, 'plat-subaccount-delete').definition) }),
      /^btp-auditlog-compliance\/plat-subaccount-delete: definition diverge/, 'gêmea com 1 nó divergente');
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'int-keystore-backup').twinOf = 'btp-auditlog-security/nao-existe'; } }),
      /^btp-auditlog-compliance\/int-keystore-backup: twinOf 'btp-auditlog-security\/nao-existe' não existe/, 'twinOf inexistente');
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'access-principal-grant-self').connectorType = 'CF_EVENTS'; } }),
      /^btp-auditlog-compliance\/access-principal-grant-self: connectorType diverge/, 'gêmea com tipo divergente');
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'mass-subaccount-delete-prod').definition.aggregate.threshold.value += 1; } }),
      /^btp-auditlog-compliance\/mass-subaccount-delete-prod: definition diverge/, 'gêmea com aggregate divergente');

    // Modo v1 (field/operator/value): a paridade compara a condição discreta —
    // duas `definition` ausentes são iguais e não provariam nada.
    const regraV1 = (extra = {}) => ({
      ruleKey: 'tc3-v1', source: 'test/lib/test-pack-areas.js TC-AREA-3', connectorType: 'AUDITLOG',
      name: { pt: 'TC-AREA-3 — gêmea v1', en: 'TC-AREA-3 — v1 twin' },
      description: { pt: 'Regra v1 do catálogo temporário.', en: 'Temporary catalog v1 rule.' },
      field: 'eventType', operator: 'EQ', value: 'tc3.casa', criticality: 'LOW', cooldownMinutes: 60, ...extra,
    });
    const casaV1 = (p) => { p.rules.push(regraV1()); };
    // Anti-vácuo: o par v1 com a MESMA condição carrega — a recusa abaixo vem do value.
    packs._setPacksDir(copiaDoCatalogo({
      'btp-auditlog-identity': casaV1,
      [COMPLIANCE]: (p) => { p.rules.push(regraV1({ twinOf: 'btp-auditlog-identity/tc3-v1' })); },
    }));
    try {
      assert.ok(packs.byId(COMPLIANCE).rules.some((r) => r.ruleKey === 'tc3-v1'), 'fixture: a gêmea v1 com a mesma condição não carregou');
    } finally {
      packs._setPacksDir(null);
    }
    recusaDuasVezes(
      copiaDoCatalogo({
        'btp-auditlog-identity': casaV1,
        [COMPLIANCE]: (p) => { p.rules.push(regraV1({ twinOf: 'btp-auditlog-identity/tc3-v1', value: 'tc3.gemea' })); },
      }),
      /^btp-auditlog-compliance\/tc3-v1: value diverge da casa 'btp-auditlog-identity\/tc3-v1'/, 'gêmea v1 com value divergente');

    recusaDuasVezes(
      copiaDoCatalogo({
        'btp-auditlog-identity': (p) => {
          const gemea = structuredClone(regraDe(packReal(COMPLIANCE), 'int-keystore-backup'));
          p.rules.push({ ...gemea, twinOf: 'btp-auditlog-compliance/int-keystore-backup' });
        },
      }),
      /^btp-auditlog-identity\/int-keystore-backup: gêmea de gêmea/, 'gêmea de gêmea');
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'int-keystore-backup').ruleKey = 'int-keystore-backup-tc'; } }),
      /^btp-auditlog-compliance\/int-keystore-backup-tc: ruleKey difere da casa 'btp-auditlog-security\/int-keystore-backup'/,
      'gêmea com ruleKey diferente da casa');
    // A casa no corpus descontinuado tem a mesma definition e o mesmo tipo efetivo
    // (TC-AREA-2): só a descontinuação da casa diverge.
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'int-keystore-backup').twinOf = 'btp-auditlog-corpus/int-keystore-backup'; } }),
      /^btp-auditlog-compliance\/int-keystore-backup: casa 'btp-auditlog-corpus\/int-keystore-backup' em pack descontinuado/,
      'gêmea viva com casa descontinuada');
  });

  await check('TC-AREA-4: assertValid — deprecated sem replacedBy/auto-referência e twinOf fora da forma recusados, também pelo catálogo; replacedBy inexistente ou descontinuado recusado pelo catálogo', () => {
    const regra = (extra = {}) => ({
      ruleKey: 'k', name: { pt: 'R', en: 'R' }, field: 'eventType', operator: 'EQ', value: 'user.created', ...extra,
    });
    const pack = (extra = {}, rules = [regra()]) => ({
      packId: 'tc-area-4', name: { pt: 'P', en: 'P' }, area: 'SECURITY', version: '1.0.0', rules, ...extra,
    });
    const recusa = (candidato, padrao, rotulo) => assert.throws(
      () => packs.assertValid(candidato),
      (e) => {
        assert.strictEqual(e.code, 'content_pack_invalid', `${rotulo}: code '${e.code}' (${e.message})`);
        assert.match(String(e.detail), padrao, `${rotulo}: detail sem ${padrao}`);
        return true;
      },
      `${rotulo}: aceito`,
    );

    recusa(pack({ deprecated: {} }), /'deprecated\.replacedBy' obrigatório/, 'deprecated sem replacedBy');
    recusa(pack({ deprecated: { replacedBy: [] } }), /'deprecated\.replacedBy' obrigatório/, 'replacedBy vazio');
    recusa(pack({ deprecated: { replacedBy: [''] } }), /'deprecated\.replacedBy' obrigatório/, 'replacedBy com id vazio');
    recusa(pack({ deprecated: { replacedBy: ['tc-area-4'] } }), /próprio pack/, 'replacedBy auto-referente');
    assert.strictEqual(packs.assertValid(pack({ deprecated: { replacedBy: ['btp-auditlog-identity'] } })), true,
      'deprecated válido com rules preenchidas foi recusado');

    recusa(pack({}, [regra({ twinOf: 'tc-area-4/k' })]), /gêmea no próprio pack/, 'twinOf no próprio pack');
    for (const forma of ['sem-barra', 'a/b/c', '/k']) {
      recusa(pack({}, [regra({ twinOf: forma })]), /'twinOf' deve ter a forma/, `twinOf '${forma}'`);
    }
    assert.strictEqual(packs.assertValid(pack({}, [regra({ twinOf: 'outro-pack/k' })])), true,
      'twinOf bem formado para outro pack foi recusado — a paridade é do catálogo, não do assertValid');

    for (const packId of DESCONTINUADOS) {
      const p = packs.byId(packId);
      assert.ok(p, `'${packId}' saiu do catálogo`);
      assert.strictEqual(p.version, '2.0.0', `'${packId}' na versão ${p.version} — sem o bump o sync não entra no diff`);
      assert.deepStrictEqual(p.deprecated?.replacedBy, AREA_IDS, `replacedBy de '${packId}'`);
      assert.ok(p.rules.length > 0, `'${packId}' perdeu as regras (fixture histórica)`);
      assert.strictEqual(packs.assertValid(p), true, `'${packId}' descontinuado reprovado em assertValid`);
    }

    recusaDuasVezes(
      copiaDoCatalogo({ 'btp-audit-baseline': (p) => { p.deprecated.replacedBy.push('btp-auditlog-inexistente'); } }),
      /^btp-audit-baseline: replacedBy 'btp-auditlog-inexistente'/, 'replacedBy inexistente');
    recusaDuasVezes(
      copiaDoCatalogo({ 'btp-audit-baseline': (p) => { p.deprecated.replacedBy.push('btp-auditlog-corpus'); } }),
      /^btp-audit-baseline: replacedBy 'btp-auditlog-corpus' é descontinuado/, 'replacedBy apontando outro descontinuado');

    // A forma que só o install e o sync conferiam também derruba o catálogo — e o
    // boot —, nomeando o pack.
    recusaDuasVezes(
      copiaDoCatalogo({ [COMPLIANCE]: (p) => { regraDe(p, 'int-keystore-backup').twinOf = 'btp-auditlog-security/int-keystore-backup/extra'; } }),
      /^btp-auditlog-compliance: regra '[^']+': 'twinOf' deve ter a forma/, 'twinOf com 3 segmentos no catálogo');
    recusaDuasVezes(
      copiaDoCatalogo({ 'btp-audit-baseline': (p) => { p.deprecated.replacedBy.push('btp-audit-baseline'); } }),
      /^btp-audit-baseline: 'deprecated\.replacedBy' aponta para o próprio pack/, 'replacedBy auto-referente no catálogo');
  });

  await check('TC-AREA-6: sem sobreposição acidental — o que casa cada positivo ⊆ casa ∪ co-disparos declarados', () => {
    const regras = regrasDasAreas();
    const chaves = new Set(regras.map(({ rule }) => rule.ruleKey));
    const coDisparos = new Map();
    for (const grupo of GRUPOS_DE_CO_DISPARO) {
      for (const k of grupo) {
        assert.ok(chaves.has(k), `co-disparo declarado para '${k}', que não está em área nenhuma — a lista apodreceu`);
        if (!coDisparos.has(k)) coDisparos.set(k, new Set());
        for (const outra of grupo) if (outra !== k) coDisparos.get(k).add(outra);
      }
    }

    // A afinidade por regra (ADR-0024) já impede que uma regra de uma origem
    // veja evento de outra, então a sobreposição só é acidente DENTRO da origem.
    // Comparar entre origens acusaria colisão que o motor nunca produz.
    const compiladas = regras.map(({ rule }) => ({
      ruleKey: rule.ruleKey,
      connectorType: rule.connectorType,
      predicado: compile(rule.definition, { knownKeys: vocab }),
    }));
    const positivos = casos.filter((c) => c.casa === true);
    assert.ok(positivos.length >= 42, `só ${positivos.length} positivos na fixture`);

    const mudas = [];
    const acidentes = [];
    for (const caso of positivos) {
      const tipo = caso.connectorType ?? 'AUDITLOG';
      const evento = caso.normalized ?? JSON.parse(normalize(tipo, caso.raw).normalized);
      // Gêmea conta pela chave, sem duplicar.
      const casam = new Set(compiladas.filter((c) => c.connectorType === tipo && c.predicado.test(evento)).map((c) => c.ruleKey));
      const permitidas = new Set([caso.ruleKey, ...(coDisparos.get(caso.ruleKey) ?? [])]);
      if (!casam.has(caso.ruleKey)) mudas.push(`'${caso.ruleKey}' (${caso.origem})`);
      for (const k of casam) {
        if (!permitidas.has(k)) acidentes.push(`o positivo de '${caso.ruleKey}' (${caso.origem}) casou '${k}'`);
      }
    }
    assert.deepStrictEqual(mudas, [], `a casa não casou o próprio positivo: ${mudas.join('; ')}`);
    assert.deepStrictEqual(acidentes, [], `sobreposição fora da lista de co-disparos: ${acidentes.join('; ')}`);
  });

  await check('TC-AREA-8: portão de payload — toda regra das 4 áreas tem positivo (registro do catálogo, cópia adaptada nomeada ou evento sintético) e o veredito de cada caso bate', () => {
    // 117 = os 56 casos do Audit Log de sempre (o arquivo passou a ser GERADO de
    // content/rules-manifest.v1.json e o multiconjunto antigo continua inteiro
    // dentro dele) + 61 que o manifesto trouxe, dos quais 32 são do recorte CF.
    assert.ok(casos.length >= 117, `só ${casos.length} casos na fixture — ela encolheu`);
    const porChave = new Map();
    for (const item of regrasDasAreas()) {
      if (!porChave.has(item.rule.ruleKey)) porChave.set(item.rule.ruleKey, []);
      porChave.get(item.rule.ruleKey).push(item);
    }
    assert.strictEqual(porChave.size, 55, `${porChave.size} ruleKey distintos nas áreas`);

    const invalidos = [];
    const orfas = [];
    const semRaw = [];
    const mudas = [];
    const barulhentas = [];
    const comPositivo = new Set();
    for (const [i, caso] of casos.entries()) {
      const rotulo = `#${i + 1} '${caso.ruleKey}' (${caso.origem})`;
      if (typeof caso.casa !== 'boolean') { invalidos.push(rotulo); continue; }
      const regras = porChave.get(caso.ruleKey);
      if (!regras) { orfas.push(rotulo); continue; }
      let evento;
      if (caso.raw !== undefined && caso.raw !== null) {
        evento = JSON.parse(normalize(caso.connectorType ?? 'AUDITLOG', caso.raw).normalized);
      } else if (caso.normalized && SYNTHETIC_EVENT_TYPES.includes(caso.normalized.eventType)) {
        evento = caso.normalized;
      } else {
        semRaw.push(rotulo);
        continue;
      }
      // Toda regra com a chave — a gêmea inclusive — responde pelo mesmo veredito.
      for (const { packId, rule } of regras) {
        const casou = compile(rule.definition, { knownKeys: vocab }).test(evento);
        if (caso.casa && !casou) mudas.push(`${packId} ${rotulo}`);
        if (!caso.casa && casou) barulhentas.push(`${packId} ${rotulo}`);
      }
      if (caso.casa) comPositivo.add(caso.ruleKey);
    }
    assert.deepStrictEqual(invalidos, [], `caso sem veredito booleano em 'casa': ${invalidos.join('; ')}`);
    assert.deepStrictEqual(orfas, [], `a fixture cita regra que nenhuma área tem: ${orfas.join('; ')}`);
    assert.deepStrictEqual(semRaw, [],
      `caso sem 'raw' cujo evento não está em SYNTHETIC_EVENT_TYPES: ${semRaw.join('; ')}`);
    assert.deepStrictEqual(mudas, [], `regra MUDA contra o payload do conector: ${mudas.join('; ')}`);
    assert.deepStrictEqual(barulhentas, [], `regra casou um exemplo que a fixture marca como NÃO-caso: ${barulhentas.join('; ')}`);
    const semPositivo = [...porChave.keys()].filter((k) => !comPositivo.has(k)).sort();
    assert.deepStrictEqual(semPositivo, [], `regra sem caso casa:true na fixture (P5): ${semPositivo.join(', ')}`);

    // `attributes` é JSON.stringify do array: quando `new` é JSON aninhado, o
    // literal do pack carrega as aspas ESCAPADAS (Diretiva 10).
    const literalEscapado = (packId, ruleKey) => folhas(regraDe(packs.byId(packId), ruleKey).definition.when)
      .find((f) => f.field === 'attributes' && f.op === 'contains' && String(f.value).includes('\\"'))?.value;
    assert.strictEqual(literalEscapado('btp-auditlog-platform', 'plat-quota-decrease'), '\\"totalAssignedAmount\\":\\"-',
      'o literal de plat-quota-decrease perdeu o escape');
    assert.strictEqual(literalEscapado('btp-auditlog-security', 'cred-dest-cert-upload'),
      '\\"Authentication\\":\\"ClientCertificateAuthentication\\"', 'o literal de cred-dest-cert-upload perdeu o escape');
  });

  await check('TC-AREA-9: PACK×TABELA e vocabulário — category/eventType emitidos; toda chave da árvore no vocabulário', () => {
    const dominio = { category: ruleAttributes.categoryValues(), eventType: ruleAttributes.eventTypeValues() };
    const vocabulario = new Set(vocab);
    const erros = [];
    let conferidas = 0;
    for (const { packId, rule } of regrasDasAreas()) {
      const rotulo = `${packId}/${rule.ruleKey}`;
      const def = rule.definition;
      assert.ok(def?.when, `${rotulo} sem árvore em 'definition'`);
      for (const f of folhas(def.when)) {
        if (!vocabulario.has(f.field)) erros.push(`${rotulo}: folha '${f.field}' fora do vocabulário`);
        if (f.valueField !== undefined && !vocabulario.has(f.valueField)) erros.push(`${rotulo}: valueField '${f.valueField}' fora do vocabulário`);
        const emitidos = dominio[f.field];
        if (!emitidos || !['eq', 'in', 'startsWith'].includes(f.op)) continue;
        conferidas++;
        for (const v of (Array.isArray(f.value) ? f.value : [f.value])) {
          const ok = f.op === 'startsWith' ? emitidos.some((e) => e.startsWith(v)) : emitidos.includes(v);
          if (!ok) erros.push(`${rotulo}: ${f.field} ${f.op} '${v}' não é emitido por mapper nem sintético`);
        }
      }
      const agg = def.aggregate;
      for (const k of [...(agg?.groupBy ?? []), ...(agg?.distinctField ? [agg.distinctField] : [])]) {
        if (!vocabulario.has(k)) erros.push(`${rotulo}: agregação por '${k}', fora do vocabulário`);
      }
    }
    assert.ok(conferidas >= 40, `só ${conferidas} folha(s) de category/eventType — a varredura ficou cega`);
    assert.deepStrictEqual(erros, [], erros.join('; '));
  });

  await check('TC-AREA-10: i18n — name/description em pt e en nas regras e nos 4 cabeçalhos; catalog em toda regra (objeto ou null com source)', () => {
    const faltas = [];
    const bilingue = (obj, rotulo) => {
      for (const campo of ['name', 'description']) {
        for (const lang of ['pt', 'en']) {
          const v = obj?.[campo]?.[lang];
          if (typeof v !== 'string' || !v.trim()) faltas.push(`${rotulo}.${campo}.${lang}`);
        }
      }
    };
    for (const packId of AREA_IDS) {
      const p = packs.byId(packId);
      bilingue(p, packId);
      for (const r of p.rules) {
        bilingue(r, `${packId}/${r.ruleKey}`);
        // A proveniência é ESTRUTURADA e tem uma sede só. Três formas de errar:
        // não declarar nada (a regra fica sem origem); declarar `null` sem
        // dizer de onde ela veio; e declarar as duas, que é a divergência de
        // amanhã. A resolução do apontamento — se a entrada existe no manifesto
        // — é da guarda do lint, que tem o manifesto; aqui é só a forma.
        const rotulo = `${packId}/${r.ruleKey}`;
        if (r.catalog === undefined) { faltas.push(`${rotulo}.catalog`); continue; }
        if (r.catalog === null) {
          if (typeof r.source !== 'string' || !r.source.trim()) faltas.push(`${rotulo}.source (catalog null exige a origem em texto)`);
          continue;
        }
        for (const k of ['id', 'connector', 'variant']) {
          if (typeof r.catalog[k] !== 'string' || !r.catalog[k].trim()) faltas.push(`${rotulo}.catalog.${k}`);
        }
        if (r.source !== undefined) faltas.push(`${rotulo}: catalog e source na mesma regra — proveniência em duas sedes`);
      }
    }
    assert.deepStrictEqual(faltas, [], `texto ou proveniência ausente: ${faltas.join(', ')}`);
  });

  await check('TC-AREA-20: o silêncio segue a calibração por criticidade — o padrão —, e todo desvio é declarado por chave, com motivo', () => {
    const vivos = packs.catalog().filter((p) => !p.deprecated);
    assert.ok(vivos.length >= 5, `só ${vivos.length} pack(s) vivo(s) — o caso mediria vácuo`);
    const foraDoPadrao = [];
    const declaradosSemRegra = new Set(Object.keys(SILENCIO_DECLARADO));
    let conferidas = 0;
    for (const p of vivos) {
      for (const r of p.rules) {
        const chave = `${p.packId}/${r.ruleKey}`;
        const padrao = CALIBRACAO_DO_SILENCIO[r.criticality];
        assert.ok(padrao !== undefined, `${chave}: criticidade '${r.criticality}' sem calibração`);
        conferidas += 1;
        const desvio = SILENCIO_DECLARADO[chave];
        if (desvio) {
          declaradosSemRegra.delete(chave);
          assert.strictEqual(r.cooldownMinutes, desvio.minutos, `${chave}: o desvio declara ${desvio.minutos} min e o pack traz ${r.cooldownMinutes}`);
          assert.ok(typeof desvio.motivo === 'string' && desvio.motivo.length > 40, `${chave}: desvio sem motivo escrito`);
          continue;
        }
        if (r.cooldownMinutes !== padrao) foraDoPadrao.push(`${chave} (${r.criticality}: ${r.cooldownMinutes} min, padrão ${padrao})`);
      }
    }
    assert.deepStrictEqual(foraDoPadrao, [], `silêncio fora da calibração sem desvio declarado: ${foraDoPadrao.join('; ')}`);
    // Desvio declarado para regra que não existe é declaração morta: acusa.
    assert.deepStrictEqual([...declaradosSemRegra], [], `desvio declarado sem regra: ${[...declaradosSemRegra].join(', ')}`);
    assert.ok(conferidas >= 50, `só ${conferidas} regra(s) conferidas`);
  });

  await check('TC-AREA-16: content_pack_deprecated em errors.js (409), nos 3 bundles e no §6 do contrato', () => {
    const errors = require('../../srv/lib/errors.js');
    assert.ok(errors.MESSAGES.content_pack_deprecated, 'a chave não está no MESSAGES');
    const env = errors.contentPackDeprecated('pack-x', ['area-a', 'area-b']);
    assert.strictEqual(env.status, 409, `status ${env.status}`);
    assert.strictEqual(env.code, 'content_pack_deprecated');
    assert.match(env.message, /pack-x/, 'a mensagem não interpola o packId');
    assert.match(env.message, /area-a, area-b/, 'a mensagem não interpola o replacedBy');

    const bundles = fs.readdirSync(path.join(ROOT, '_i18n')).filter((f) => /^messages.*\.properties$/.test(f)).sort();
    assert.strictEqual(bundles.length, 3, `bundles: ${bundles.join(', ')}`);
    for (const f of bundles) {
      const linha = fs.readFileSync(path.join(ROOT, '_i18n', f), 'utf8').split(/\r?\n/)
        .find((l) => l.startsWith('content_pack_deprecated='));
      assert.ok(linha, `${f} sem content_pack_deprecated`);
      assert.match(linha, /\{packId\}/, `${f}: sem {packId}`);
      assert.match(linha, /\{replacedBy\}/, `${f}: sem {replacedBy}`);
    }

    const doc = fs.readFileSync(path.join(ROOT, 'docs/api/00_Contrato_de_Erro.md'), 'utf8');
    const ini = doc.search(/^## 6\./m);
    const fim = doc.search(/^## 7\./m);
    assert.ok(ini >= 0 && fim > ini, 'não achei o §6 do contrato');
    const regiao = doc.slice(ini, fim);
    const i63 = regiao.search(/^### 6\.3/m);
    const ativas = i63 >= 0 ? regiao.slice(0, i63) : regiao;
    const linha = ativas.split(/\r?\n/).find((l) => /^\|\s*`content_pack_deprecated`\s*\|/.test(l));
    assert.ok(linha, 'content_pack_deprecated sem linha de tabela no §6 (fora das reservadas)');
    assert.match(linha, /\|\s*409\s*\|/, 'a linha do contrato não diz 409');
    assert.match(linha, /\{replacedBy\}/, 'a linha do contrato não cita {replacedBy}');

    const service = fs.readFileSync(path.join(ROOT, 'srv/service.js'), 'utf8');
    assert.match(service, /req\.reject\(contentPackDeprecated\(/, 'o install não emite content_pack_deprecated');
  });

  await check('TC-AREA-19: catálogo reprovado derruba o boot do srv e do worker (processos reais), nomeando pack e regra', async () => {
    const { spawn } = require('node:child_process');
    const dir = copiaDoCatalogo({ [COMPLIANCE]: (p) => mudarUmaFolha(regraDe(p, 'plat-subaccount-delete').definition) });
    const apoio = novoDiretorio();
    // A costura de teste ANTES do boot: o processo lê o catálogo reprovado e o
    // repositório não muda.
    const preload = path.join(apoio, 'catalogo-do-teste.js');
    fs.writeFileSync(preload,
      `require(${JSON.stringify(path.join(ROOT, 'srv', 'lib', 'content-packs.js'))})._setPacksDir(process.env.TC_AREA_19_PACKS);\n`);
    const esperado = /content pack inválido: btp-auditlog-compliance\/plat-subaccount-delete: definition diverge da casa/;
    const PRAZO_MS = 30000;
    const processos = [
      ['srv', path.join(ROOT, 'node_modules', '@sap', 'cds', 'bin', 'serve.js')],
      ['worker', path.join(ROOT, 'srv', 'worker', 'index.js')],
    ];
    for (const [rotulo, entrada] of processos) {
      assert.ok(fs.existsSync(entrada), `fixture: ${entrada} não existe`);
      // Saída em ARQUIVO: escrita síncrona também no Windows — a linha que o worker
      // loga antes do process.exit(1) não se perde num pipe.
      const log = path.join(apoio, `${rotulo}.log`);
      const fd = fs.openSync(log, 'w');
      const env = { ...process.env, TC_AREA_19_PACKS: dir, PORT: '0', WORKER_ENABLED: 'false' };
      delete env.NODE_ENV;   // o perfil do processo local (sqlite em memória), não o do cds.test
      const t0 = Date.now();
      const filho = spawn(process.execPath, ['-r', preload, entrada], { cwd: ROOT, env, stdio: ['ignore', fd, fd] });
      const fim = await new Promise((resolve) => {
        let vivo = false;
        const prazo = setTimeout(() => { vivo = true; filho.kill(); }, PRAZO_MS);
        filho.on('exit', (code, signal) => { clearTimeout(prazo); resolve({ vivo, code, signal, ms: Date.now() - t0 }); });
      });
      fs.closeSync(fd);
      const saida = fs.readFileSync(log, 'utf8');
      assert.ok(!fim.vivo,
        `${rotulo}: continuou de pé ${PRAZO_MS} ms com o catálogo reprovado — o boot não confere o catálogo:\n${saida.slice(-600)}`);
      assert.strictEqual(fim.code, 1, `${rotulo}: saiu com ${fim.code}/${fim.signal} em ${fim.ms} ms, esperado 1:\n${saida.slice(-600)}`);
      assert.match(saida, esperado, `${rotulo}: saiu sem nomear o pack e a regra do catálogo reprovado:\n${saida.slice(-600)}`);
    }
  });

  // ══ Boot ═════════════════════════════════════════════════════════════════

  fase = 'boot';
  const cds = require('@sap/cds');
  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    // Boot recusado não esconde falha: com o catálogo errado, os casos puros já
    // registraram o motivo. SKIP só quando falta o driver sqlite (ambiente); com o
    // ambiente completo, boot recusado ou lento demais é defeito.
    if (!failures && semSqlite()) {
      say(`SKIP: @cap-js/sqlite ausente — o boot do cds.test não conclui sem o driver (rode npm ci): ${e.message}`);
      say(`${passed} passed, ${failures} failed`);
      sair(42);
    }
    failures++;
    say(`FAIL  boot do cds.test recusado — ${e.message}`);
    say(`${passed} passed, ${failures} failed`);
    sair(1);
  } finally {
    clearTimeout(CAO_BOOT);
  }
  fase = 'integracao';

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const { Sources, Rules, MatrixRules } = srv.entities;
  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const asDb = (fn) => db.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));
  const noDb = (query) => asDb((tx) => tx.run(query));
  const quantos = async (entity, where) => (await noDb(where ? SELECT.from(entity).where(where) : SELECT.from(entity))).length;

  const { classifyPending } = require('../../srv/lib/classifier.js');
  const { syncInstalledPacks } = require('../../srv/lib/pack-sync.js');
  const silent = { info() {}, warn() {}, error() {}, debug() {} };
  const sync = () => asDb((tx) => syncInstalledPacks(tx, { cds, logger: silent }));

  const E = {
    rules: 'mav.context.Rules',
    packs: 'mav.context.ContentPacks',
    matrices: 'mav.context.RuleMatrices',
    bindings: 'mav.context.MatrixRules',
    versions: 'mav.context.MatrixVersions',
    events: 'mav.context.Events',
    findings: 'mav.context.Findings',
    cooldowns: 'mav.context.CooldownStates',
    scopes: 'mav.context.MatrixSources',
    targets: 'mav.context.MatrixNotificationTargets',
  };

  /** Fonte PULL: coluna NULL, o tipo chega ao classificador por parâmetro (como o scan faz). */
  async function seedSource(destino) {
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: destino, scanEveryMinutes: 15 })));
    const s = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: destino })));
    return s.ID;
  }

  /** N falhas de autenticação do MESMO principal, no mesmo instante. */
  async function seedRajada(sourceId, n, principal, instante) {
    const linhas = [];
    for (let i = 0; i < n; i++) {
      linhas.push({
        source_ID: sourceId,
        nativeEventId: `${principal}-${i}-${instante}`,
        payloadHash: `h-${principal}-${i}-${instante}`,
        occurredAt: instante,
        normalized: JSON.stringify({
          category: 'audit.security-events',
          eventName: 'PrincipalAuthenticationFailure',
          principalRef: principal,
          eventType: 'authentication.failed',
        }),
      });
    }
    await noDb(INSERT.into(E.events).entries(linhas));
  }

  let seq = 0;
  /** 1 evento pendente qualquer (molde do TC-AFN-4). */
  async function semearEvento(sourceId) {
    seq += 1;
    await noDb(INSERT.into(E.events).entries({
      source_ID: sourceId,
      nativeEventId: `tc-area-evt-${seq}`,
      payloadHash: `tc-area-h-${seq}`,
      occurredAt: '2026-09-11T10:00:00.000Z',
      normalized: JSON.stringify({ category: 'audit.configuration', eventType: 'user.created' }),
    }));
  }

  /** O positivo da fixture, pelo normalizador do produto — o evento é o registro real. */
  async function semearDaFixture(sourceId, ruleKey) {
    const caso = casos.find((c) => c.ruleKey === ruleKey && c.casa === true && c.raw);
    assert.ok(caso, `fixture: nenhum positivo com registro cru para '${ruleKey}'`);
    const ev = normalize('AUDITLOG', caso.raw);
    await noDb(INSERT.into(E.events).entries({
      source_ID: sourceId,
      nativeEventId: ev.nativeEventId,
      payloadHash: ev.payloadHash,
      occurredAt: ev.occurredAt || '2026-09-11T10:00:00.000Z',
      actorId: ev.actorId ?? null,
      normalized: ev.normalized,
    }));
  }

  const limparAchados = () => asDb(async (tx) => {
    await tx.run(DELETE.from(E.findings));
    await tx.run(DELETE.from(E.events));
    await tx.run(DELETE.from('mav.context.AggregateStates'));
    await tx.run(DELETE.from('mav.context.AggregateContributions'));
    await tx.run(DELETE.from(E.cooldowns));
  });

  /** Achados com a regra (ruleKey, pack) que os produziu. */
  async function achadosComChave() {
    const achados = await noDb(SELECT.from(E.findings).columns('ID', 'rule_ID', 'matrix_ID', 'status'));
    if (!achados.length) return [];
    const regras = await noDb(SELECT.from(E.rules).columns('ID', 'ruleKey', 'pack_packId')
      .where({ ID: { in: [...new Set(achados.map((a) => a.rule_ID))] } }));
    const porId = new Map(regras.map((g) => [g.ID, g]));
    return achados.map((a) => ({ ...a, ruleKey: porId.get(a.rule_ID)?.ruleKey, packId: porId.get(a.rule_ID)?.pack_packId }));
  }

  // ══ Catálogo servido e instalação ════════════════════════════════════════

  await check('TC-AREA-5: listContentPacks sem descontinuado (instalado ou não); install do descontinuado → 409 content_pack_deprecated', async () => {
    const tipo = cds.model.definitions['MainService.PackCatalogEntry'];
    assert.ok(tipo?.elements, 'PackCatalogEntry não está no modelo — a comparação de campos mediria vácuo');
    const CAMPOS = Object.keys(tipo.elements).sort();
    assert.strictEqual(CAMPOS.length, 7, `PackCatalogEntry com ${CAMPOS.length} campo(s)`);

    const contagens = async () => ({
      rules: await quantos(E.rules), packs: await quantos(E.packs), matrizes: await quantos(E.matrices),
    });
    const antes = await contagens();
    for (const packId of DESCONTINUADOS) {
      const e = await rejects(call('installContentPack', { packId }), 'content_pack_deprecated');
      assert.strictEqual(e.status, 409, `status ${e.status} no install de '${packId}'`);
      for (const id of AREA_IDS) {
        assert.ok(String(e.message).includes(id), `o 409 de '${packId}' não nomeia o substituto '${id}': ${e.message}`);
      }
    }
    assert.deepStrictEqual(await contagens(), antes, 'o install recusado deixou linhas no banco');

    // "Instalado ou não": o descontinuado que o tenant já tem também some da lista.
    await noDb(INSERT.into(E.packs).entries({
      packId: 'btp-audit-baseline', name: 'BTP Audit — security baseline', area: 'SECURITY', version: '1.0.2',
      baselineProtected: true, installedAt: '2026-09-11T09:00:00.000Z', installedBy: 'tc-area-5', rulesCreated: 0,
    }));
    try {
      const lista = await call('listContentPacks', {});
      assert.deepStrictEqual(lista.map((p) => p.packId).sort(), [...AREA_IDS, 'connectivity-baseline'].sort(),
        `lista servida: ${lista.map((p) => p.packId).join(', ')}`);
      for (const p of lista) {
        assert.deepStrictEqual(Object.keys(p).sort(), CAMPOS, `entrada '${p.packId}' com campos ${Object.keys(p).sort().join(', ')}`);
        const doCatalogo = packs.byId(p.packId);
        assert.strictEqual(p.area, doCatalogo.area, `'${p.packId}': area`);
        assert.strictEqual(p.version, doCatalogo.version, `'${p.packId}': version`);
        assert.strictEqual(p.ruleCount, doCatalogo.rules.length, `'${p.packId}': ruleCount`);
        assert.strictEqual(p.baselineProtected, doCatalogo.baselineProtected === true, `'${p.packId}': baselineProtected`);
        assert.strictEqual(p.installed, false, `'${p.packId}' marcado instalado sem linha em ContentPacks`);
      }
    } finally {
      await noDb(DELETE.from(E.packs).where({ packId: 'btp-audit-baseline' }));
    }
  });

  const matrizDe = {};

  await check('TC-AREA-11: install das 4 — matriz MAV sem afinidade, inativa, v1, tipo por regra e vínculos na ordem do arquivo; reinstalar é idempotente', async () => {
    for (const packId of AREA_IDS) {
      const pack = packs.byId(packId);
      const protegido = pack.baselineProtected === true;
      const r = await call('installContentPack', { packId });
      assert.strictEqual(r.skipped, false, `'${packId}' pulado na 1ª instalação`);
      assert.strictEqual(r.rulesCreated, pack.rules.length, `'${packId}' instalou ${r.rulesCreated} regras`);
      assert.ok(r.matrixId, `'${packId}' sem matriz gerenciada`);
      matrizDe[packId] = r.matrixId;

      const m = await noDb(SELECT.one.from(E.matrices).where({ ID: r.matrixId }));
      assert.strictEqual(m.origin, 'MAV', `'${packId}': origin '${m.origin}'`);
      assert.strictEqual(m.connectorType, null,
        `'${packId}': matriz com connectorType '${m.connectorType}' — a área não tem afinidade própria (P1)`);
      assert.strictEqual(m.active, false, `'${packId}': a matriz nasceu ATIVA (P9)`);
      assert.strictEqual(m.publishedVersion, 1, `'${packId}': publishedVersion ${m.publishedVersion}`);
      assert.strictEqual(m.baselineProtected, protegido, `'${packId}': matriz com baselineProtected=${m.baselineProtected}`);

      const cp = await noDb(SELECT.one.from(E.packs).where({ packId }));
      assert.strictEqual(cp.matrix_ID, r.matrixId, `'${packId}': ContentPacks não aponta para a matriz devolvida`);
      assert.strictEqual(cp.baselineProtected, protegido, `'${packId}': ContentPacks.baselineProtected`);

      const regras = await noDb(SELECT.from(E.rules).columns('ID', 'ruleKey', 'connectorType', 'baselineProtected').where({ pack_packId: packId }));
      assert.strictEqual(regras.length, pack.rules.length, `'${packId}': ${regras.length} regras no banco`);
      // O tipo viaja POR REGRA (ADR-0024): o install tem de gravar em cada linha
      // de Rules o conector que o arquivo declara — o do pack não existe (P1) e
      // um tipo trocado na gravação cala a regra na fonte que a alimentava.
      const tipoNoArquivo = new Map(pack.rules.map((x) => [x.ruleKey, x.connectorType]));
      const tipoErrado = regras.filter((g) => g.connectorType !== tipoNoArquivo.get(g.ruleKey))
        .map((g) => `${g.ruleKey}=${g.connectorType}`);
      assert.deepStrictEqual(tipoErrado, [], `'${packId}': regras com conector diferente do arquivo: ${tipoErrado.join(', ')}`);
      assert.deepStrictEqual(regras.filter((g) => g.connectorType === 'AUDITLOG').map((g) => g.ruleKey).sort(),
        [...RULE_KEYS[packId]].sort(), `'${packId}': as regras AUDITLOG no banco divergiram do congelado`);
      assert.deepStrictEqual(regras.filter((g) => g.connectorType === 'CF_EVENTS').map((g) => g.ruleKey).sort(),
        [...RULE_KEYS_CF[packId]].sort(), `'${packId}': as regras CF_EVENTS no banco divergiram do congelado`);
      const protecao = regras.filter((g) => g.baselineProtected !== protegido).map((g) => g.ruleKey);
      assert.deepStrictEqual(protecao, [], `'${packId}': regras com proteção diferente do pack (P8): ${protecao.join(', ')}`);

      // A matriz da área não tem afinidade própria, então TODA regra do pack
      // ganha vínculo — é a afinidade por entrada que filtra na hora de avaliar.
      const vinculos = await noDb(SELECT.from(E.bindings).where({ matrix_ID: r.matrixId }));
      assert.strictEqual(vinculos.length, pack.rules.length, `'${packId}': ${vinculos.length} vínculos`);
      const chavePorId = new Map(regras.map((g) => [g.ID, g.ruleKey]));
      const naOrdem = [...vinculos].sort((a, b) => a.sortOrder - b.sortOrder).map((b) => chavePorId.get(b.rule_ID));
      assert.deepStrictEqual(naOrdem, pack.rules.map((x) => x.ruleKey), `'${packId}': sortOrder fora da ordem do arquivo`);
      const nAgg = pack.rules.filter((x) => x.definition?.aggregate).length;
      assert.ok(nAgg >= 1 && pack.rules.slice(0, nAgg).every((x) => x.definition?.aggregate),
        `'${packId}': as regras de agregação não abrem o arquivo`);

      const v1 = await noDb(SELECT.one.from(E.versions).columns('snapshotRules').where({ matrix_ID: r.matrixId, version: 1 }));
      const snapshot = JSON.parse(String(v1?.snapshotRules ?? '[]'));
      assert.strictEqual(snapshot.length, pack.rules.length, `'${packId}': snapshot v1 com ${snapshot.length} entradas`);
      const entradasSemTipo = snapshot.filter((x) => x.connectorType !== tipoNoArquivo.get(x.ruleKey)).map((x) => x.ruleKey);
      assert.deepStrictEqual(entradasSemTipo, [],
        `'${packId}': entradas do snapshot sem o tipo do arquivo: ${entradasSemTipo.join(', ')}`);
    }

    for (const packId of AREA_IDS) {
      const r = await call('installContentPack', { packId });
      assert.strictEqual(r.skipped, true, `'${packId}': a reinstalação NÃO foi pulada`);
      assert.strictEqual(r.rulesCreated, 0, `'${packId}': a reinstalação criou ${r.rulesCreated} regras`);
      assert.strictEqual(r.matrixId, matrizDe[packId], `'${packId}': a reinstalação devolveu outra matriz`);
    }
    assert.strictEqual(await quantos(E.rules), 60, 'regras duplicadas pela reinstalação');
  });

  // ══ Detecção ═════════════════════════════════════════════════════════════

  await check('TC-AREA-12: gêmea = 2 públicos — autoatribuição com IDENTITY e COMPLIANCE ativas gera 2 achados, mais o co-disparo', async () => {
    const ident = matrizDe['btp-auditlog-identity'];
    const compl = matrizDe[COMPLIANCE];
    assert.ok(ident && compl, 'fixture: o TC-AREA-11 não instalou IDENTITY e COMPLIANCE');
    await limparAchados();
    // Ativar ANTES de semear (P9): semear antes mede vácuo.
    await call('setMatrixActive', { matrix: ident, active: true });
    await call('setMatrixActive', { matrix: compl, active: true });
    try {
      const src = await seedSource('tc-area-12-auditlog');
      await semearDaFixture(src, 'access-principal-grant-self');
      await classifyPending(db, { cds, sourceId: src, connectorType: 'AUDITLOG', logger: silent });

      const achados = await achadosComChave();
      const resumo = achados.map((a) => `${a.packId}/${a.ruleKey}`).sort().join(', ');
      const autoatribuicao = achados.filter((a) => a.ruleKey === 'access-principal-grant-self');
      assert.strictEqual(autoatribuicao.length, 2, `${autoatribuicao.length} achado(s) de autoatribuição — ${resumo}`);
      assert.deepStrictEqual(new Set(autoatribuicao.map((a) => a.matrix_ID)), new Set([ident, compl]),
        'os 2 achados não são das duas matrizes');
      assert.notStrictEqual(autoatribuicao[0].rule_ID, autoatribuicao[1].rule_ID,
        'os 2 achados apontam para a MESMA regra — a gêmea não tem linha própria de Rules');
      assert.deepStrictEqual(new Set(autoatribuicao.map((a) => a.packId)), new Set(['btp-auditlog-identity', COMPLIANCE]),
        'as regras dos 2 achados não são a casa e a gêmea');
      for (const a of autoatribuicao) assert.strictEqual(a.status, 'NEW', `achado de autoatribuição com status '${a.status}'`);

      const concessao = achados.filter((a) => a.ruleKey === 'access-principal-grant');
      assert.strictEqual(concessao.length, 1, `${concessao.length} achado(s) do co-disparo access-principal-grant — ${resumo}`);
      assert.strictEqual(concessao[0].matrix_ID, ident, 'o co-disparo não saiu na matriz de acessos');
      assert.strictEqual(achados.length, 3, `achados: ${resumo}`);

      assert.strictEqual(await quantos(E.cooldowns), 3, 'CooldownStates ≠ 3 — cada (regra, fonte, matriz) arma a sua janela');
    } finally {
      await call('setMatrixActive', { matrix: ident, active: false });
      await call('setMatrixActive', { matrix: compl, active: false });
      await limparAchados();
    }
  });

  await check('TC-AREA-13: limiar novo — 100 falhas do mesmo cliente disparam burst e severe; 10, só o burst', async () => {
    const sec = matrizDe['btp-auditlog-security'];
    assert.ok(sec, 'fixture: o TC-AREA-11 não instalou a SECURITY');
    const contagemPorChave = async () => {
      const out = {};
      for (const a of await achadosComChave()) out[a.ruleKey] = (out[a.ruleKey] ?? 0) + 1;
      return out;
    };
    await limparAchados();
    await call('setMatrixActive', { matrix: sec, active: true });
    try {
      const src = await seedSource('tc-area-13-auditlog');
      await seedRajada(src, 100, 'sb-tc-area-13', '2026-09-11T10:00:00.000Z');
      await classifyPending(db, { cds, sourceId: src, connectorType: 'AUDITLOG', logger: silent });
      assert.deepStrictEqual(await contagemPorChave(),
        { 'auth-client-auth-failed-burst': 1, 'auth-client-auth-failed-burst-severe': 1 },
        '100 falhas na janela deveriam dar 1 achado de cada rajada');

      await limparAchados();
      await seedRajada(src, 10, 'sb-tc-area-13', '2026-09-11T11:00:00.000Z');
      await classifyPending(db, { cds, sourceId: src, connectorType: 'AUDITLOG', logger: silent });
      assert.deepStrictEqual(await contagemPorChave(), { 'auth-client-auth-failed-burst': 1 },
        '10 falhas na janela deveriam dar só o achado do limiar 10');
    } finally {
      await call('setMatrixActive', { matrix: sec, active: false });
      await limparAchados();
    }
  });

  await check('TC-AREA-14: COMPLIANCE protegida — DELETE e desligar a regra recusados; desligar o vínculo continua do cliente', async () => {
    const compl = matrizDe[COMPLIANCE];
    assert.ok(compl, 'fixture: o TC-AREA-11 não instalou a COMPLIANCE');
    const regra = await as((tx) => tx.run(SELECT.one.from(Rules).where({ pack_packId: COMPLIANCE, ruleKey: 'audit-service-metering-empty' })));
    assert.ok(regra, 'fixture: regra da COMPLIANCE não encontrada');
    assert.strictEqual(regra.baselineProtected, true, 'fixture: a regra da COMPLIANCE nasceu desprotegida (P8)');

    await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: regra.ID }))), 'rule_baseline_protected');
    await rejects(as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: regra.ID }))), 'rule_baseline_protected');
    const viva = await noDb(SELECT.one.from(E.rules).columns('ID', 'enabled').where({ ID: regra.ID }));
    assert.ok(viva && viva.enabled === true, 'a regra protegida foi removida ou desligada apesar da recusa');

    // A gêmea é protegida mesmo com a casa desprotegida: são linhas distintas (P8).
    const gemea = await as((tx) => tx.run(SELECT.one.from(Rules).where({ pack_packId: COMPLIANCE, ruleKey: 'access-principal-grant-self' })));
    const casa = await as((tx) => tx.run(SELECT.one.from(Rules).where({ pack_packId: 'btp-auditlog-identity', ruleKey: 'access-principal-grant-self' })));
    assert.ok(gemea && casa, 'fixture: gêmea ou casa não instalada');
    assert.strictEqual(gemea.baselineProtected, true, 'a gêmea da COMPLIANCE nasceu desprotegida');
    assert.strictEqual(casa.baselineProtected, false, 'a casa da IDENTITY nasceu protegida');
    await rejects(as((tx) => tx.run(DELETE.from(Rules).where({ ID: gemea.ID }))), 'rule_baseline_protected');

    try {
      await as((tx) => tx.run(UPDATE(MatrixRules).set({ enabled: false }).where({ matrix_ID: compl, rule_ID: regra.ID })));
      const vinculo = await noDb(SELECT.one.from(E.bindings).where({ matrix_ID: compl, rule_ID: regra.ID }));
      assert.strictEqual(vinculo?.enabled, false, 'o cliente perdeu o kill-switch do vínculo na matriz protegida');
    } finally {
      await as((tx) => tx.run(UPDATE(MatrixRules).set({ enabled: true }).where({ matrix_ID: compl, rule_ID: regra.ID })));
    }
  });

  await check('TC-AREA-15: afinidade por entrada — a SECURITY mistura as duas origens e cada fonte compila só as suas; connectivity-baseline intacto', async () => {
    const sec = matrizDe['btp-auditlog-security'];
    assert.ok(sec, 'fixture: o TC-AREA-11 não instalou a SECURITY');
    // A área é do domínio e o pack tem regra das DUAS origens: é isso que faz o
    // filtro por entrada ser medido nos dois sentidos, e não só "compila 0".
    const nAuditlog = RULE_KEYS['btp-auditlog-security'].length;
    const nCf = RULE_KEYS_CF['btp-auditlog-security'].length;
    assert.ok(nAuditlog > 0 && nCf > 0, 'fixture: a SECURITY deixou de ter regra das duas origens — o caso mediria vácuo');
    let conectividade = null;
    await limparAchados();
    await call('setMatrixActive', { matrix: sec, active: true });
    try {
      const fonteCf = await seedSource('tc-area-15-cf');
      await semearEvento(fonteCf);
      const cf = await classifyPending(db, { cds, sourceId: fonteCf, connectorType: 'CF_EVENTS', logger: silent });
      assert.strictEqual(cf.rules, nCf,
        `CF_EVENTS: rules=${cf.rules} — esperado ${nCf}; entrada AUDITLOG compilada para fonte de outro conector`);
      assert.strictEqual(cf.skippedByType, nAuditlog,
        `CF_EVENTS: skippedByType=${cf.skippedByType} — esperado ${nAuditlog} (a matriz de área é elegível e as entradas saem por tipo)`);

      const fonteAudit = await seedSource('tc-area-15-auditlog');
      await semearEvento(fonteAudit);
      const au = await classifyPending(db, { cds, sourceId: fonteAudit, connectorType: 'AUDITLOG', logger: silent });
      assert.strictEqual(au.rules, nAuditlog, `AUDITLOG: rules=${au.rules} — esperado ${nAuditlog}`);
      assert.strictEqual(au.skippedByType, nCf,
        `AUDITLOG: skippedByType=${au.skippedByType} — esperado ${nCf}; entrada CF_EVENTS compilada para fonte de Audit Log`);

      const c = await call('installContentPack', { packId: 'connectivity-baseline' });
      conectividade = c.matrixId;
      assert.ok(conectividade, 'connectivity-baseline sem matriz gerenciada');
      const mConn = await noDb(SELECT.one.from(E.matrices).columns('connectorType').where({ ID: conectividade }));
      assert.strictEqual(mConn.connectorType, null, 'a matriz do connectivity-baseline ganhou afinidade');
      const regrasConn = await noDb(SELECT.from(E.rules).columns('connectorType').where({ pack_packId: 'connectivity-baseline' }));
      assert.strictEqual(regrasConn.length, 1, `connectivity-baseline com ${regrasConn.length} regras`);
      assert.strictEqual(regrasConn[0].connectorType, null, 'a regra do connectivity-baseline ganhou tipo');
      await call('setMatrixActive', { matrix: conectividade, active: true });

      await semearEvento(fonteCf);
      const cf2 = await classifyPending(db, { cds, sourceId: fonteCf, connectorType: 'CF_EVENTS', logger: silent });
      assert.strictEqual(cf2.rules, nCf + 1,
        `CF_EVENTS com connectivity-baseline: rules=${cf2.rules} — esperado ${nCf + 1}; a regra sem tipo vale em toda fonte`);
      assert.strictEqual(cf2.skippedByType, cf.skippedByType, `CF_EVENTS com connectivity-baseline: skippedByType=${cf2.skippedByType}`);
    } finally {
      await call('setMatrixActive', { matrix: sec, active: false });
      if (conectividade) await call('setMatrixActive', { matrix: conectividade, active: false });
      await limparAchados();
    }
  });

  // ══ Sync ═════════════════════════════════════════════════════════════════

  await check('TC-AREA-7: descontinuado instalado — o sync desliga as 38, tira todos os vínculos, publica versão vazia e não toca active, escopo nem destinatários; a 2ª passada não entra no pack', async () => {
    const versaoViva = { 'btp-audit-baseline': '1.0.2', 'btp-auditlog-corpus': '1.0.1' };
    const dir = catalogoCom(DESCONTINUADOS.map((packId) => {
      const p = packReal(packId);
      assert.ok(p.deprecated, `fixture: '${packId}' deveria estar descontinuado no catálogo real`);
      delete p.deprecated;
      p.version = versaoViva[packId];
      return p;
    }));

    // "Antes" pelo caminho real: os dois packs vivos, instalados e ATIVOS.
    const matriz = {};
    packs._setPacksDir(dir);
    try {
      for (const packId of DESCONTINUADOS) {
        const r = await call('installContentPack', { packId });
        assert.strictEqual(r.skipped, false, `fixture: '${packId}' pulado na instalação`);
        assert.ok(r.matrixId, `fixture: '${packId}' sem matriz`);
        matriz[packId] = r.matrixId;
        await call('setMatrixActive', { matrix: r.matrixId, active: true });
      }
    } finally {
      packs._setPacksDir(null);
    }

    const ids = Object.values(matriz);
    try {
      const desligada = await as((tx) => tx.run(SELECT.one.from(Rules).where({ pack_packId: 'btp-auditlog-corpus', ruleKey: 'access-group-create' })));
      assert.ok(desligada, 'fixture: regra do corpus não instalada');
      await as((tx) => tx.run(UPDATE(Rules).set({ enabled: false }).where({ ID: desligada.ID })));

      const regrasAntes = await noDb(SELECT.from(E.rules).columns('ID', 'enabled').where({ pack_packId: { in: DESCONTINUADOS } }));
      assert.strictEqual(regrasAntes.length, 38, `fixture: ${regrasAntes.length} regras dos dois packs`);
      assert.strictEqual(regrasAntes.filter((g) => g.enabled === false).length, 1, 'fixture: a regra desligada pelo cliente não ficou desligada');
      assert.strictEqual(await quantos(E.bindings, { matrix_ID: matriz['btp-auditlog-corpus'], rule_ID: desligada.ID }), 1,
        'fixture: sem o vínculo da regra desligada, o caso não mediria a saída dele');
      const matrizesAntes = await noDb(SELECT.from(E.matrices).columns('ID', 'active', 'publishedVersion').where({ ID: { in: ids } }));
      assert.ok(matrizesAntes.length === 2 && matrizesAntes.every((m) => m.active === true), 'fixture: as duas matrizes deveriam estar ativas');
      const versoesAntes = await quantos(E.versions, { matrix_ID: { in: ids } });

      // Escopo e destinatários são do cliente (ADR-0022): a matriz esvaziada fica
      // visível COM eles até o cliente desativá-la (runbook §3 passo 5).
      const fonteDoEscopo = await seedSource('tc-area-7-escopo');
      for (const id of ids) {
        await noDb(INSERT.into(E.scopes).entries({ matrix_ID: id, source_ID: fonteDoEscopo }));
        await noDb(INSERT.into(E.targets).entries({ matrix_ID: id, address: `tc-area-7-${String(id).slice(0, 8)}@example.com` }));
      }
      const porMatriz = (a, b) => String(a.matrix_ID).localeCompare(String(b.matrix_ID));
      const escopoEDestinatarios = async () => ({
        escopos: (await noDb(SELECT.from(E.scopes).columns('matrix_ID', 'source_ID', 'active').where({ matrix_ID: { in: ids } }))).sort(porMatriz),
        destinatarios: (await noDb(SELECT.from(E.targets).columns('ID', 'matrix_ID', 'address', 'enabled').where({ matrix_ID: { in: ids } }))).sort(porMatriz),
      });
      const escopoAntes = await escopoEDestinatarios();
      assert.ok(escopoAntes.escopos.length === 2 && escopoAntes.destinatarios.length === 2,
        'fixture: escopo e destinatário não semeados nas duas matrizes — o caso mediria vácuo');
      const registrosDeInstalacao = async () => (await noDb(SELECT.from(E.packs)
        .columns('packId', 'version', 'lastSyncAt', 'lastSyncOutcome', 'matrix_ID').where({ packId: { in: DESCONTINUADOS } })))
        .sort((a, b) => a.packId.localeCompare(b.packId));

      const total = await sync();
      assert.strictEqual(total.deactivated, 38, `1ª passada desativou ${total.deactivated}`);
      assert.strictEqual(total.republished, 2, `1ª passada republicou ${total.republished} matriz(es)`);
      assert.strictEqual(total.matrices, 0, `1ª passada criou ${total.matrices} matriz(es)`);

      const regras = await noDb(SELECT.from(E.rules).columns('ruleKey', 'enabled', 'pack_packId').where({ pack_packId: { in: DESCONTINUADOS } }));
      assert.strictEqual(regras.length, 38, `${regras.length} regras depois do sync — o sync apagou regra`);
      const ligadas = regras.filter((g) => g.enabled !== false).map((g) => `${g.pack_packId}/${g.ruleKey}`);
      assert.deepStrictEqual(ligadas, [], `regras do descontinuado ainda ligadas: ${ligadas.join(', ')}`);

      for (const packId of DESCONTINUADOS) {
        const id = matriz[packId];
        const vinculos = await noDb(SELECT.from(E.bindings).columns('rule_ID').where({ matrix_ID: id }));
        assert.strictEqual(vinculos.length, 0,
          `'${packId}': ${vinculos.length} vínculo(s) sobreviveram${vinculos.some((b) => b.rule_ID === desligada.ID) ? ' — inclusive o da regra já desligada' : ''}`);
        const m = await noDb(SELECT.one.from(E.matrices).columns('active', 'publishedVersion').where({ ID: id }));
        const mAntes = matrizesAntes.find((x) => x.ID === id);
        assert.strictEqual(m.active, mAntes.active, `'${packId}': o sync escreveu RuleMatrices.active (ADR-0022)`);
        assert.strictEqual(m.publishedVersion, mAntes.publishedVersion + 1, `'${packId}': publishedVersion ${m.publishedVersion}`);
        const v = await noDb(SELECT.one.from(E.versions).columns('snapshotRules').where({ matrix_ID: id, version: m.publishedVersion }));
        assert.strictEqual(String(v?.snapshotRules), '[]', `'${packId}': a versão nova não está vazia`);
        const cp = await noDb(SELECT.one.from(E.packs).columns('version', 'lastSyncOutcome').where({ packId }));
        assert.strictEqual(cp.version, '2.0.0', `'${packId}': ContentPacks.version ${cp.version}`);
        assert.ok(String(cp.lastSyncOutcome ?? '').startsWith('descontinuado →'),
          `'${packId}': lastSyncOutcome sem o prefixo: ${cp.lastSyncOutcome}`);
      }

      assert.deepStrictEqual(await escopoEDestinatarios(), escopoAntes,
        'a 1ª passada tocou o escopo ou os destinatários da matriz esvaziada — são do cliente');
      const instalacaoDepois = await registrosDeInstalacao();

      // 2ª passada: versão instalada = catálogo, o pack não entra no diff. As
      // contagens abaixo sozinhas não pegariam a re-entrada (não há vínculo a
      // remover, nada é republicado): packs, deactivated e ContentPacks pegam.
      const segunda = await sync();
      assert.strictEqual(segunda.packs, 0, `2ª passada entrou em ${segunda.packs} pack(s) — o descontinuado voltou ao diff`);
      assert.strictEqual(segunda.deactivated, 0, `2ª passada desativou ${segunda.deactivated} regra(s)`);
      assert.strictEqual(segunda.republished, 0, `2ª passada republicou ${segunda.republished}`);
      assert.strictEqual(segunda.matrices, 0, `2ª passada criou ${segunda.matrices} matriz(es)`);
      assert.strictEqual(await quantos(E.versions, { matrix_ID: { in: ids } }), versoesAntes + 2,
        'a 2ª passada mudou a contagem de MatrixVersions');
      assert.deepStrictEqual(await registrosDeInstalacao(), instalacaoDepois,
        'a 2ª passada regravou ContentPacks (version, lastSyncAt, lastSyncOutcome)');
      assert.deepStrictEqual(await escopoEDestinatarios(), escopoAntes, 'a 2ª passada tocou o escopo ou os destinatários');
      const depois = await noDb(SELECT.from(E.matrices).columns('active').where({ ID: { in: ids } }));
      assert.ok(depois.every((m) => m.active === true), 'a 2ª passada escreveu RuleMatrices.active');
    } finally {
      for (const id of ids) await call('setMatrixActive', { matrix: id, active: false });
      await noDb(DELETE.from(E.scopes).where({ matrix_ID: { in: ids } }));
      await noDb(DELETE.from(E.targets).where({ matrix_ID: { in: ids } }));
    }
  });

  await check('TC-AREA-7b: descontinuado instalado SEM matriz — o sync desliga as regras e não cria matriz, nem na 2ª passada', async () => {
    const tc7b = (version, extra = {}) => ({
      packId: 'tc7b',
      name: { pt: 'TC-AREA-7b — pack sintético', en: 'TC-AREA-7b — synthetic pack' },
      description: { pt: 'Pack sintético do TC-AREA-7b.', en: 'TC-AREA-7b synthetic pack.' },
      area: 'CONNECTIVITY',
      version,
      baselineProtected: false,
      ...extra,
      rules: [{
        ruleKey: 'tc7b-regra',
        source: 'test/lib/test-pack-areas.js TC-AREA-7b',
        name: { pt: 'TC-AREA-7b — regra', en: 'TC-AREA-7b — rule' },
        description: { pt: 'Regra v1 do pack sintético.', en: 'Synthetic pack v1 rule.' },
        field: 'eventType', operator: 'EQ', value: 'tc7b.evento', criticality: 'LOW', cooldownMinutes: 60,
      }],
    });
    const conectividade = packReal('connectivity-baseline');

    let instalado;
    packs._setPacksDir(catalogoCom([tc7b('1.0.0'), conectividade]));
    try {
      instalado = await call('installContentPack', { packId: 'tc7b' });
    } finally {
      packs._setPacksDir(null);
    }
    assert.strictEqual(instalado.skipped, false, 'fixture: tc7b pulado na instalação');
    const mId = instalado.matrixId;
    assert.ok(mId, 'fixture: tc7b sem matriz');

    // Pré-ADR-0024: o registro de instalação sem matriz.
    await noDb(UPDATE(E.packs).set({ matrix_ID: null }).where({ packId: 'tc7b' }));
    await noDb(DELETE.from(E.bindings).where({ matrix_ID: mId }));
    await noDb(DELETE.from(E.versions).where({ matrix_ID: mId }));
    await noDb(DELETE.from(E.matrices).where({ ID: mId }));
    assert.strictEqual(await quantos(E.matrices, { ID: mId }), 0, 'fixture: a matriz do tc7b não foi apagada');
    const matrizesAntes = await quantos(E.matrices);

    let total;
    let segunda;
    let registroDepois;
    const registroDoTc7b = () => noDb(SELECT.one.from(E.packs).columns('version', 'matrix_ID', 'lastSyncAt', 'lastSyncOutcome').where({ packId: 'tc7b' }));
    packs._setPacksDir(catalogoCom([tc7b('2.0.0', { deprecated: { replacedBy: ['connectivity-baseline'] } }), conectividade]));
    try {
      total = await sync();
      registroDepois = await registroDoTc7b();
      // 2ª passada no MESMO catálogo: versão igual à instalada, nada a fazer.
      segunda = await sync();
    } finally {
      packs._setPacksDir(null);
    }

    assert.strictEqual(total.deactivated, 1, `desativou ${total.deactivated}`);
    assert.strictEqual(total.matrices, 0, `criou ${total.matrices} matriz(es) — ressuscitou o conteúdo aposentado`);
    assert.strictEqual(total.republished, 0, `republicou ${total.republished}`);
    const regras = await noDb(SELECT.from(E.rules).columns('ruleKey', 'enabled').where({ pack_packId: 'tc7b' }));
    assert.strictEqual(regras.length, 1, `${regras.length} regras do tc7b`);
    assert.strictEqual(regras[0].enabled, false, 'a regra do descontinuado continua ligada');
    assert.strictEqual(await quantos(E.matrices), matrizesAntes, 'o sync criou RuleMatrices para o descontinuado');
    const cp = await noDb(SELECT.one.from(E.packs).columns('version', 'matrix_ID', 'lastSyncOutcome').where({ packId: 'tc7b' }));
    assert.strictEqual(cp.version, '2.0.0', `ContentPacks.version ${cp.version}`);
    assert.strictEqual(cp.matrix_ID ?? null, null, 'o registro de instalação ganhou matriz');
    assert.ok(String(cp.lastSyncOutcome ?? '').startsWith('descontinuado → connectivity-baseline'),
      `lastSyncOutcome: ${cp.lastSyncOutcome}`);

    assert.strictEqual(segunda.packs, 0, `2ª passada entrou em ${segunda.packs} pack(s) — o descontinuado voltou ao diff`);
    assert.strictEqual(segunda.matrices, 0, `2ª passada criou ${segunda.matrices} matriz(es)`);
    assert.strictEqual(segunda.deactivated, 0, `2ª passada desativou ${segunda.deactivated} regra(s)`);
    assert.deepStrictEqual(await registroDoTc7b(), registroDepois, 'a 2ª passada regravou o registro de instalação do tc7b');
    assert.strictEqual(await quantos(E.matrices), matrizesAntes, 'a 2ª passada criou RuleMatrices para o descontinuado');
  });

  await check('TC-AREA-17: bump de área — regra nova e gêmea entram pelo sync com tipo por regra, na posição editorial', async () => {
    const IDENT = 'btp-auditlog-identity';
    const alvos = [IDENT, COMPLIANCE];
    for (const packId of alvos) assert.ok(matrizDe[packId], `fixture: o TC-AREA-11 não instalou '${packId}'`);
    const nova = (extra = {}) => ({
      ruleKey: 'tc17-nova',
      source: 'test/lib/test-pack-areas.js TC-AREA-17',
      name: { pt: 'TC-AREA-17 — regra nova', en: 'TC-AREA-17 — new rule' },
      description: { pt: 'Regra acrescentada pelo bump 1.0.1.', en: 'Rule added by the 1.0.1 bump.' },
      connectorType: 'AUDITLOG',
      definition: { when: { all: [{ field: 'eventType', op: 'eq', value: 'tc17' }] } },
      criticality: 'LOW',
      cooldownMinutes: 60,
      ...extra,
    });
    const dir = copiaDoCatalogo({
      [IDENT]: (p) => { p.version = '1.0.1'; p.rules.push(nova()); },
      // Mesma definition e mesmo tipo: senão assertCatalogConsistent recusa o catálogo.
      [COMPLIANCE]: (p) => { p.version = '1.0.1'; p.rules.push(nova({ twinOf: `${IDENT}/tc17-nova` })); },
    });

    const versaoAntes = {};
    for (const packId of alvos) {
      versaoAntes[packId] = (await noDb(SELECT.one.from(E.matrices).columns('publishedVersion').where({ ID: matrizDe[packId] }))).publishedVersion;
    }

    packs._setPacksDir(dir);
    try {
      assert.ok(!Object.prototype.hasOwnProperty.call(packs.byId(IDENT), 'connectorType'),
        'fixture: o cabeçalho da identity tem tipo — o caso mediria o default, não a regra');

      const total = await sync();
      assert.strictEqual(total.created, 2, `1ª passada criou ${total.created} regra(s)`);
      assert.strictEqual(total.updated, 0, `1ª passada atualizou ${total.updated} regra(s) — diff sem mudança real`);
      assert.strictEqual(total.republished, 2, `1ª passada republicou ${total.republished} matriz(es)`);

      for (const packId of alvos) {
        const linhas = await noDb(SELECT.from(E.rules).where({ pack_packId: packId, ruleKey: 'tc17-nova' }));
        assert.strictEqual(linhas.length, 1, `'${packId}': ${linhas.length} linha(s) de tc17-nova`);
        const [g] = linhas;
        assert.strictEqual(g.connectorType, 'AUDITLOG', `'${packId}': regra nova com connectorType '${g.connectorType}'`);
        assert.strictEqual(g.origin, 'PACK', `'${packId}': origin '${g.origin}'`);
        assert.strictEqual(g.baselineProtected, packs.byId(packId).baselineProtected === true, `'${packId}': baselineProtected`);
        assert.strictEqual(g.currentVersionNo, 1, `'${packId}': regra nova sem versão publicada`);

        const posicao = packs.catalogOrder(packs.byId(packId)).get('tc17-nova');
        const vinculo = await noDb(SELECT.one.from(E.bindings).where({ matrix_ID: matrizDe[packId], rule_ID: g.ID }));
        assert.ok(vinculo, `'${packId}': a regra nova não entrou na matriz`);
        assert.strictEqual(vinculo.sortOrder, posicao, `'${packId}': sortOrder ${vinculo.sortOrder}, posição editorial ${posicao}`);

        const m = await noDb(SELECT.one.from(E.matrices).columns('publishedVersion').where({ ID: matrizDe[packId] }));
        assert.strictEqual(m.publishedVersion, versaoAntes[packId] + 1, `'${packId}': matriz não republicada`);
        const v = await noDb(SELECT.one.from(E.versions).columns('snapshotRules').where({ matrix_ID: matrizDe[packId], version: m.publishedVersion }));
        const entrada = JSON.parse(String(v?.snapshotRules ?? '[]')).find((x) => x.rule_ID === g.ID);
        assert.ok(entrada, `'${packId}': a versão republicada não traz a regra nova`);
        assert.strictEqual(entrada.connectorType, 'AUDITLOG', `'${packId}': a entrada republicada não carrega o tipo`);

        const cp = await noDb(SELECT.one.from(E.packs).columns('version').where({ packId }));
        assert.strictEqual(cp.version, '1.0.1', `'${packId}': ContentPacks.version ${cp.version}`);
      }
      assert.strictEqual(await quantos(E.rules, { ruleKey: 'tc17-nova' }), 2, 'tc17-nova fora dos dois packs');

      const segunda = await sync();
      assert.strictEqual(segunda.created, 0, `2ª passada criou ${segunda.created}`);
      assert.strictEqual(segunda.updated, 0, `2ª passada atualizou ${segunda.updated}`);
      assert.strictEqual(segunda.republished, 0, `2ª passada republicou ${segunda.republished}`);
    } finally {
      packs._setPacksDir(null);
    }
  });

  say('');
  say(failures === 0 ? `OK — ${passed} caso(s), nenhum falhou.` : `${failures} caso(s) falharam.`);
  say(`${passed} passed, ${failures} failed`);
  sair(failures === 0 ? 0 : 1);
})().catch((e) => { say(`FAIL  erro não tratado: ${e.stack}`); sair(1); });
