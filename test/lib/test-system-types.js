#!/usr/bin/env node
'use strict';

// TC-F7-12 (ADR-0027) — o catálogo built-in de TIPOS DE SISTEMA não pode
// prometer o que o produto não entrega.
//
// O catálogo existe para o onboarding: ele diz ao cliente "seu IAS emite Audit
// Log e Change Log, e é assim que se cadastra cada um". Isso é útil enquanto
// for verdade. A mentira perigosa é uma entrada oferecida como clicável sem
// conector por trás: o cliente criaria a fonte, e a varredura falharia depois
// — culpando a configuração dele.
//
// Desde o catálogo v3.0.0 o arquivo diz QUEM OFERECE O QUÊ, e o texto de uma
// origem implementada vive no descritor do adaptador. O invariante estrutural
// tem três partes:
//   1. entrada implementada não carrega texto nem disponibilidade (duas sedes
//      para a mesma frase é como uma delas passa a mentir);
//   2. entrada sem descritor declara-se roadmap (`planned`), senão é promessa
//      sem conector;
//   3. `available` nunca é escrito — é derivado de haver descritor.
// O inverso (adaptador composto sem entrada no catálogo) continua legítimo —
// uma origem pode existir antes de o catálogo anunciá-la.
//
// Mutação que prova o caso (M0): escrever `"availability": "available"` numa
// entrada implementada do JSON → o bloco "consistência" tem de falhar, por
// duas sedes.

const assert = require('node:assert');
const fs = require('node:fs');
const st = require('../../srv/lib/system-types.js');
const { IMPLEMENTED_CONNECTOR_TYPES } = require('../../srv/connectors/index.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

console.log('\n── TC-F7-12: catálogo de tipos de sistema (ADR-0027) ──');

// ── Consistência: o invariante que justifica o arquivo ───────────────────────

check('catálogo × registry: nenhuma entrada `available` sem conector implementado', () => {
  const violations = st.assertCatalogConsistent(IMPLEMENTED_CONNECTOR_TYPES);
  assert.deepStrictEqual(
    violations, [],
    `catálogo promete o que o produto não entrega:\n  - ${violations.join('\n  - ')}`
  );
});

check('o registry não está vazio (senão o teste acima passaria por vacuidade)', () => {
  assert.ok(IMPLEMENTED_CONNECTOR_TYPES.length >= 1, 'nenhum conector implementado registrado');
  assert.ok(IMPLEMENTED_CONNECTOR_TYPES.includes('AUDITLOG'), 'AUDITLOG deveria estar implementado');
});

check('o catálogo realmente exercita o invariante (há pelo menos 1 `available`)', () => {
  // Sem isto, um catálogo 100% `planned` passaria na consistência sem provar nada.
  assert.ok(st.availableConnectorTypes().length >= 1, 'nenhuma entrada available no catálogo');
});

check('detecta a violação quando ela existe (o teste discrimina)', () => {
  // Prova de que `assertCatalogConsistent` não devolve [] por construção: com
  // um registry VAZIO, toda entrada de origem implementada deixa de ter
  // descritor e, como o arquivo não escreve disponibilidade nenhuma, vira
  // promessa sem conector.
  const violations = st.assertCatalogConsistent([]);
  assert.ok(violations.length >= 1, 'com registry vazio deveria acusar violação');
  assert.match(violations[0], /promessa sem conector/);
});

// ── Vocabulário fechado de `availability` ────────────────────────────────────

check('todo `availability` está em {available, planned}', () => {
  const violations = st.assertCatalogConsistent(IMPLEMENTED_CONNECTOR_TYPES)
    .filter((v) => v.includes('fora de'));
  assert.deepStrictEqual(violations, []);
});

// ── Shape que o serviço projeta ──────────────────────────────────────────────

check('listTypes devolve o shape do SystemTypeEntry', () => {
  const types = st.listTypes();
  assert.ok(types.length >= 4, `esperava ≥4 tipos, veio ${types.length}`);
  for (const t of types) {
    assert.ok(typeof t.type === 'string' && t.type.length > 0, 'type vazio');
    assert.ok(typeof t.name === 'string' && t.name.length > 0, `name vazio em ${t.type}`);
    assert.ok(Array.isArray(t.sources), `sources não é array em ${t.type}`);
    for (const s of t.sources) {
      assert.ok(typeof s.connectorType === 'string', `connectorType inválido em ${t.type}`);
      assert.ok(['available', 'planned'].includes(s.availability), `availability inválida em ${t.type}/${s.connectorType}`);
      // A receita viaja serializada (o CDS não tem tipo aberto).
      if (s.destinationRecipe !== null) {
        assert.doesNotThrow(() => JSON.parse(s.destinationRecipe), `receita não é JSON em ${t.type}/${s.connectorType}`);
      }
    }
  }
});

check('toda fonte `available` tem guia e a receita do SEU regime (o que torna o catálogo útil)', () => {
  // A exigência é por REGIME (ADR-0017), não uniforme: fonte PULL se conecta e
  // por isso precisa da receita de destination; fonte PUSH não tem destination
  // nenhuma a criar — quem entrega é o broker do assinante —, e cobrar uma
  // receita dela obrigaria o catálogo a inventar um cadastro que não existe.
  const { PUSH_TYPES } = require('../../srv/connectors/push.js');
  for (const t of st.listTypes()) {
    for (const s of t.sources) {
      if (s.availability !== 'available') continue;
      assert.ok(s.guide, `${t.type}/${s.connectorType}: fonte available sem link de guia`);
      if (PUSH_TYPES[s.connectorType]) {
        assert.strictEqual(s.destinationRecipe, null,
          `${t.type}/${s.connectorType}: fonte PUSH com receita de destination — ela não conecta a lugar nenhum`);
        continue;
      }
      assert.ok(s.destinationRecipe, `${t.type}/${s.connectorType}: fonte available sem receita de destination`);
      const recipe = JSON.parse(s.destinationRecipe);
      assert.strictEqual(recipe['MAV.connectorType'], s.connectorType,
        `${t.type}/${s.connectorType}: receita com MAV.connectorType divergente`);
    }
  }
});

check('isAvailable discrimina available de planned', () => {
  assert.strictEqual(st.isAvailable('AUDITLOG'), true);
  assert.strictEqual(st.isAvailable('CF_EVENTS'), true,
    'CF_EVENTS foi entregue pela F4d — entrada available com leitor no registry');
  assert.strictEqual(st.isAvailable('S4_PRIVATE'), false, 'S4_PRIVATE saiu do portfólio (ADR-0029)');
  assert.strictEqual(st.isAvailable('INEXISTENTE'), false);
});

// ── ADR-0029 §5: o que o catálogo NÃO pode listar ────────────────────────────
//
// O arquivo violou esta regra até 2026-08-10 (listava `S4_PRIVATE` "via Cloud
// Connector" como `planned`). Uma frase de ADR não impede a reincidência; esta
// asserção impede — a proibição é do TÚNEL, e reintroduzi-lo como roadmap já
// seria prometer ao cliente uma conexão que o produto recusa por compliance.

check('nenhuma fonte de túnel no catálogo (S4_PRIVATE/CLOUD_CONNECTOR — ADR-0029 §5)', () => {
  const proibidos = ['S4_PRIVATE', 'CLOUD_CONNECTOR', 'SCC_MONITOR'];
  const tipos = st.listTypes();
  const citados = new Set([
    ...st.knownConnectorTypes(),
    ...tipos.map((t) => t.type),
  ]);
  const violacoes = proibidos.filter((p) => citados.has(p));
  assert.deepStrictEqual(violacoes, [], `catálogo cita conector/tipo proibido: ${violacoes}`);
  // O texto livre também conta: um "via Cloud Connector" no rótulo prometeria
  // a mesma conexão sem usar o nome do conector.
  const bruto = fs.readFileSync(st.CATALOG_PATH, 'utf8');
  const texto = JSON.parse(bruto).types.map((t) => JSON.stringify(t)).join(' ');
  assert.ok(!/Cloud Connector/i.test(texto), 'entrada do catálogo menciona Cloud Connector');
});

check('OTHER existe — o catálogo sugere, não limita (ADR-0027)', () => {
  const other = st.listTypes().find((t) => t.type === 'OTHER');
  assert.ok(other, 'tipo OTHER ausente: cliente com sistema fora do catálogo ficaria sem saída');
  assert.deepStrictEqual(other.sources, [], 'OTHER não deve prometer fonte nenhuma');
});

// ── O arquivo é conteúdo do produto, não do tenant ───────────────────────────

check('o catálogo vem de arquivo versionado no repo (ADR-0022/0027)', () => {
  assert.ok(fs.existsSync(st.CATALOG_PATH), `catálogo ausente em ${st.CATALOG_PATH}`);
  const raw = JSON.parse(fs.readFileSync(st.CATALOG_PATH, 'utf8'));
  assert.ok(raw.catalogVersion, 'catálogo sem catalogVersion');
});

// ── TC-F7-15: o catálogo é servido no idioma da tela ─────────────────────────
//
// Defeito medido em 2026-08-10: operador com a UI em INGLÊS lendo, no meio do
// assistente de onboarding, "Autenticação, emissão de token, mudanças de role
// collection…". O catálogo é conteúdo do SERVIDOR — a UI traduz o que está nos
// bundles dela e não tem como traduzir o que chega pronto.
//
// O invariante é irmão do TC-F7-12 e existe pela mesma razão: o catálogo
// CRESCE com o produto. Fonte nova entra sempre, e quem escreve conteúdo
// escreve em português; sem esta asserção a entrada nasce monolíngue e o
// defeito só reaparece na tela de um cliente.
//
// Mutação que prova o caso (M1): apagar a chave `"en"` de qualquer `captures`
// do JSON → o bloco de paridade tem de falhar NOMEANDO o campo.
// Mutação (M2): trocar `pickText(...)` por `t.name` em `listTypes` → o caso
// "o texto MUDA com o idioma" tem de falhar.

check('TC-F7-15a: paridade de idiomas — nenhum texto do catálogo é monolíngue', () => {
  const violations = st.assertCatalogTranslated();
  assert.deepStrictEqual(
    violations, [],
    `catálogo com texto sem tradução:\n  - ${violations.join('\n  - ')}`
  );
});

check('TC-F7-15b: o teste discrimina (catálogo mutilado é acusado)', () => {
  // Sem isto, `assertCatalogTranslated` poderia devolver [] por construção.
  const { translationViolations } = require('../../srv/lib/i18n-content.js');
  assert.strictEqual(translationViolations({ pt: 'a' }, 'x.captures', { translatable: true }).length, 1);
  assert.strictEqual(translationViolations('a', 'x.captures', { translatable: true }).length, 1);
});

check('TC-F7-15c: o texto MUDA com o idioma pedido', () => {
  const pt = st.listTypes('pt');
  const en = st.listTypes('en');
  const capturasPt = pt.flatMap((t) => t.sources.map((s) => s.captures)).filter(Boolean);
  const capturasEn = en.flatMap((t) => t.sources.map((s) => s.captures)).filter(Boolean);
  assert.ok(capturasPt.length >= 1, 'catálogo sem nenhuma captura — o caso não prova nada');
  assert.strictEqual(capturasEn.length, capturasPt.length, 'o inglês perdeu capturas pelo caminho');
  assert.notDeepStrictEqual(capturasPt, capturasEn, 'o catálogo devolveu o MESMO texto para pt e en');
});

check('TC-F7-15d: variante regional resolve (Accept-Language: pt-BR)', () => {
  assert.deepStrictEqual(st.listTypes('pt-BR'), st.listTypes('pt'));
  assert.deepStrictEqual(st.listTypes('en-US'), st.listTypes('en'));
});

check('TC-F7-15e: locale não suportado cai no padrão — nunca em chave crua', () => {
  const ja = st.listTypes('ja-JP');
  assert.deepStrictEqual(ja, st.listTypes('en'), 'locale exótico deveria cair no inglês (padrão do produto — ADR-0032)');
  for (const t of ja) {
    assert.ok(t.name && !/^[a-z_]+\./.test(t.name), `name virou chave crua em ${t.type}: ${t.name}`);
    for (const s of t.sources) {
      assert.ok(s.name && !/^[a-z_]+\./.test(s.name), `source name virou chave crua em ${t.type}`);
    }
  }
});

check('TC-F7-15f: sem locale, o catálogo continua respondendo (retrocompat do chamador)', () => {
  // Sem locale, o padrão é INGLÊS ([ADR-0032]).
  assert.deepStrictEqual(st.listTypes(), st.listTypes('en'));
  assert.deepStrictEqual(st.listTypes(undefined), st.listTypes('en'));
});

check('TC-F7-15g: a receita traduz a INSTRUÇÃO e preserva o LITERAL', () => {
  // O erro que este caso impede: traduzir `MAV.connectorType` ou `Type`
  // quebraria o cadastro que o cliente copia para a destination.
  const pick = (types) => {
    const src = types.flatMap((t) => t.sources).find((s) => s.destinationRecipe);
    return JSON.parse(src.destinationRecipe);
  };
  const pt = pick(st.listTypes('pt'));
  const en = pick(st.listTypes('en'));
  assert.strictEqual(en['MAV.connectorType'], pt['MAV.connectorType'], 'literal MAV.connectorType foi traduzido');
  assert.strictEqual(en.Type, pt.Type, 'literal Type foi traduzido');
  assert.notStrictEqual(en.URL, pt.URL, 'a instrução de URL NÃO foi traduzida');
  assert.notStrictEqual(en._hint, pt._hint, 'a dica de cadastro NÃO foi traduzida');
  assert.ok(typeof en._hint === 'string' && en._hint.length > 0, 'a dica sumiu no inglês');
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
