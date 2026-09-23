#!/usr/bin/env node
'use strict';

// TC-CAT-1..13 — o catálogo compartilhado de regras: o manifesto, a guarda de
// paridade e o recorte do Cloud Foundry.
//
// O que esta suíte protege, e que nenhuma outra protege:
//
//   a) A PARIDADE PACK × MANIFESTO. `content/rules-manifest.v1.json` afirma, de
//      cada regra viva, que ela É o que a referência publica (`equivalent`) ou
//      em que difere (`adapted`, com o diff escrito). Nenhuma comparação de
//      nomes alcança isso: as duas coisas são JSON em arquivos diferentes, e
//      editar um deles deixa o outro dizendo uma frase que virou falsa. TC-CAT-2
//      roda a guarda contra a árvore real; TC-CAT-3/4/11 rodam `verificar`
//      contra modelos com UMA coisa errada por vez.
//
//   b) AS FIXTURES SÃO MEDIDAS PELO MOTOR REAL. TC-CAT-1 não confere que a
//      fixture existe: ele normaliza cada registro pela origem dela e avalia
//      pela condição da REGRA VIVA. Uma fixture que "documenta" sem casar é
//      pior que fixture nenhuma — ela faz a suíte afirmar o que não mediu.
//
//   c) A CURADORIA SOBREVIVE À REIMPORTAÇÃO. TC-CAT-10 importa duas vezes numa
//      bancada de verdade e confere que o status escrito à mão continua lá, que
//      o bloco editado sai e o novo nasce sem classificação. Sem isso, a
//      próxima importação apaga meses de decisão sem dizer nada.
//
//   d) O DESDOBRAMENTO POR PAPEL SEPARA. TC-CAT-6 mede a disjunção nos dois
//      sentidos: a positiva de cada alvo TEM de avaliar `false` no outro. Duas
//      regras que disparam pelo mesmo evento são um achado em dobro no cliente.
//
//   e) O RECORTE NÃO DEPENDE DA REFERÊNCIA EM DISCO. TC-CAT-12 exige que nada
//      em `srv/`, `scripts/` e `test/` carregue código do checkout vizinho: a
//      referência é DADO, lido uma vez pela importação, e nunca dependência.
//
// Mutações que esta bateria discrimina (reverter após cada, conferindo por sha):
//   M-CAT-1  check-rules-manifest.js: o bloco I5 removido            → TC-CAT-4
//   M-CAT-2  CF_EVENTS/normalize.js: contaTecnicaCf sem `tipo!==user`→ TC-CAT-5 e TC-CAT-1
//   M-CAT-3  content-packs.js: a recusa de `criticality` removida    → TC-CAT-7
//   M-CAT-4  rule-evaluator.js: `conhecidasV1 = null` no ramo v1     → TC-CAT-8
//   M-CAT-5  manifesto (cópia): um papel do `split` sem alvo         → TC-CAT-6 e TC-CAT-2
//   M-CAT-6  identity.v1.json: folha de access-group-create trocada  → TC-CAT-2 (I4)
//   M-CAT-7  gen-rules-manifest.js: `--check` ignora `raw`           → TC-CAT-9
//   M-CAT-8  gen-rules-manifest.js: importar regrava `status`        → TC-CAT-10
//   M-CAT-9  check-rules-manifest.js: I1 aceita `unreviewed`         → TC-CAT-3
//   M-CAT-10 check-rules-manifest.js: cooldown por Math.round        → TC-CAT-11
//   M-CAT-11 CF_EVENTS/normalize.js: isSystemUser no MEIO da lista   → TC-CAT-5 e TC-ADP-2
//   M-CAT-12 security.v1.json: suppressionKeyFields sem traduzir     → TC-CAT-2 (I6)
//
// Node puro: o manifesto, os packs e as funções puras bastam. `normalize` e o
// registry de campos carregam pela fachada, que é o caminho do produto.

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '../..');
const guarda = require('../../scripts/check-rules-manifest.js');
const gerador = require('../../scripts/gen-rules-manifest.js');
const packs = require('../../srv/lib/content-packs.js');
const { compile } = require('../../srv/lib/rule-evaluator.js');
const { catalogFields } = require('../../srv/lib/rule-attributes.js');
const { normalize, FIELD_LISTS } = require('../../srv/connectors/normalize.js');
const { contaTecnica } = require('../../srv/connectors/adapters/kit.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const MANIFESTO = path.join(ROOT, 'content/rules-manifest.v1.json');
const REFERENCIA = path.join(ROOT, 'test/fixtures/auditlog-payloads-referencia.json');
const AREAS = ['btp-auditlog-identity', 'btp-auditlog-security', 'btp-auditlog-compliance', 'btp-auditlog-platform'];
const VIVOS = [...AREAS, 'connectivity-baseline'];
const knownKeys = catalogFields().map((f) => f.key);
const manifesto = JSON.parse(fs.readFileSync(MANIFESTO, 'utf8'));
const sha12 = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 12);

/** Toda regra viva dos packs vivos, por `<packId>/<ruleKey>`. */
const regrasVivas = new Map();
for (const id of VIVOS) {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, `srv/packs/${id}.v1.json`), 'utf8'));
  for (const r of p.rules) if (!r.twinOf) regrasVivas.set(`${id}/${r.ruleKey}`, { packId: id, pack: p, rule: r });
}
const regraDaEntrada = (e) => (e.ctx ? regrasVivas.get(`${e.ctx.pack}/${e.ctx.ruleKey}`) : null);

/**
 * Os 56 casos que a referência de fixtures tinha ANTES de virar arquivo gerado
 * (sha do arquivo: `5789f878de02fd93`), como multiconjunto de hashes de
 * `(ruleKey, casa, raw, normalized)`.
 *
 * São hashes, e não os registros inteiros, porque o que se afirma é IDENTIDADE:
 * copiar 56 payloads para cá criaria uma segunda cópia do corpus, que
 * envelheceria em silêncio ao lado da primeira. O hash não envelhece — ou o
 * caso está no arquivo gerado, byte a byte, ou não está.
 */
const CASOS_ANTES = [
  '0189d88dbe2e', '0312b484537f', '0514ed48c244', '0dc3562134b0', '105c675d6f18', '19663439db87',
  '1a9af4d97ea8', '1beb242bf19d', '21bf7f901653', '24a407965b94', '370aea96d506', '395526d209b0',
  '3bda53e389ee', '444a36c60a89', '4bbe53e4634a', '54e3d85f8108', '5641f94fd636', '62e765e0f377',
  '689b66fce3de', '6b60c2dd3458', '6e0a720f44a5', '73044ac6c4c7', '799f7fc59c67', '7aa515827b01',
  '8608cc907bb3', '86e8695d5342', '886170d91689', '915c3ffc6a1d', '91684d0de4eb', '9c957eeafc72',
  '9db620c6dc67', '9f5d4f101ed7', '9f95deb65418', 'a745bf90daea', 'a833cdfbc722', 'a8871cb8b4bd',
  'af826f1044d5', 'b848270fefbb', 'b8db3282a50e', 'b8ec36300d58', 'bb5ddbc214f3', 'be0c6a084752',
  'bed200e5fdfd', 'c7c010659bd1', 'c9179cbdb769', 'cf078d3f59ef', 'd39950726051', 'd72e4ef04fda',
  'd81caa8da39f', 'e29842b85e3a', 'e7338dfb02ad', 'ed8746e6e3e7', 'f88e4d7481e9', 'fb40f495a48a',
  'fb955550b083', 'ff41b51e533b',
];

/** Cópia recursiva explícita (`fs.cpSync` aborta nesta árvore — pitfalls §7.7). */
function copiarArvore(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const e of fs.readdirSync(de, { withFileTypes: true })) {
    const o = path.join(de, e.name);
    const d = path.join(para, e.name);
    if (e.isDirectory()) copiarArvore(o, d);
    else if (e.isFile()) fs.writeFileSync(d, fs.readFileSync(o));
  }
}

/**
 * Um MODELO mínimo para `verificar`, montado à mão.
 *
 * A guarda separa `coletar` (I/O) de `verificar` (puro) justamente para isto:
 * cada caso muda UMA coisa e mede o veredito, sem precisar de uma árvore em
 * disco. O modelo é o da própria guarda, relido do self-test dela para não
 * existirem duas descrições do mesmo shape.
 */
const DEF = { when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } };
function modelo(mutar) {
  const entradas = [{
    key: 'X/AUDITLOG/base', connector: 'AUDITLOG', status: 'equivalent', reasonClass: null, reason: '',
    origin: { doc: 'F/X/AUDITLOG.md' }, definition: DEF, requires: ['eventType'],
    metadata: { critLevelId: 'P2', notify: true, dedupKeyFields: [] },
    adaptation: null, ctx: { pack: 'p', ruleKey: 'r' },
    fixtures: [
      { kind: 'positive', origin: 'doc real', raw: { a: 1 }, expect: true },
      { kind: 'negative', origin: 'cópia adaptada', raw: { a: 2 }, expect: false },
    ],
  }];
  const regras = [{
    arquivo: 'srv/packs/p.v1.json', linha: 1, packId: 'p', area: 'IDENTITY', ruleKey: 'r',
    twinOf: undefined, catalog: { id: 'X', connector: 'AUDITLOG', variant: 'base' },
    connectorType: 'AUDITLOG', criticality: 'MEDIUM', cooldownMinutes: 30, notify: true,
    suppressionKeyFields: undefined, definition: DEF,
  }];
  const m = {
    manifestoPresente: true,
    arquivoManifesto: 'content/rules-manifest.v1.json',
    reference: { docs: { 'F/X/AUDITLOG.md': 'h' } },
    areaByClass: {},
    entradas,
    linhaDaChave: new Map([['X/AUDITLOG/base', 1]]),
    regras,
    regraPorCtx: new Map([['p/r', regras[0]]]),
    produtores: { AUDITLOG: ['eventType'], CF_EVENTS: ['cfEventType', 'isSystemUser'], S4_EVENTS: ['eventType'] },
    disjuncao: [],
  };
  if (mutar) mutar(m);
  return m;
}

(async () => {
  await check('TC-CAT-1: toda fixture de entrada com regra é avaliada pelo MOTOR e o veredito bate', () => {
    const comCtx = manifesto.entries.filter((e) => e.ctx);
    assert.ok(comCtx.length >= 49, `só ${comCtx.length} entradas viraram regra`);
    const divergentes = [];
    const semPositivo = [];
    const semNegativo = [];
    let avaliadas = 0;
    for (const e of comCtx) {
      const viva = regraDaEntrada(e);
      assert.ok(viva, `'${e.key}' aponta ${e.ctx.pack}/${e.ctx.ruleKey}, que não existe`);
      const pred = compile(viva.rule.definition, { knownKeys });
      let pos = 0;
      let neg = 0;
      for (const f of e.fixtures || []) {
        if (typeof f.expect !== 'boolean') continue;
        avaliadas += 1;
        if (f.expect) pos += 1; else neg += 1;
        let obtido;
        try { obtido = pred.test(JSON.parse(normalize(e.connector, f.raw).normalized)); }
        catch (ex) { obtido = `ERRO ${ex.code || ex.message}`; }
        if (obtido !== f.expect) {
          divergentes.push(`${e.key} · esperado ${f.expect}, obtido ${obtido} · ${String(f.origin).slice(0, 60)}`);
        }
      }
      if (!pos) semPositivo.push(e.key);
      if (!neg) semNegativo.push(e.key);
    }
    assert.deepStrictEqual(divergentes, [], `fixture que o motor contradiz: ${divergentes.join('; ')}`);
    assert.deepStrictEqual(semPositivo, [], `entrada com regra e sem positivo: ${semPositivo.join(', ')}`);
    assert.deepStrictEqual(semNegativo, [], `entrada com regra e sem negativo: ${semNegativo.join(', ')}`);
    assert.ok(avaliadas >= 100, `só ${avaliadas} fixture(s) avaliadas — o corpus encolheu`);
  });

  await check('TC-CAT-2: a guarda de paridade sai limpa na árvore real, e o self-test dela cobre os dois sinais', () => {
    const problemas = guarda.verificar(guarda.coletar(ROOT));
    assert.deepStrictEqual(problemas, [], `a guarda acusou ${problemas.length}: ${problemas.slice(0, 3).join(' | ')}`);
    // O self-test da guarda tem de ter as DUAS metades: sem controle negativo,
    // uma guarda que acusa tudo passaria verde em todos os casos positivos.
    const fonte = fs.readFileSync(path.join(ROOT, 'scripts/check-rules-manifest.js'), 'utf8');
    const acusa = (fonte.match(/espera: 'acusa'/g) || []).length;
    const limpo = (fonte.match(/espera: 'limpo'/g) || []).length;
    assert.ok(acusa >= 10, `só ${acusa} caso(s) 'acusa' no self-test da guarda`);
    assert.ok(limpo >= 3, `só ${limpo} controle(s) negativo(s) no self-test da guarda`);
  });

  await check('TC-CAT-3: entrada `unreviewed` é acusada nomeando a chave e o que fazer', () => {
    const problemas = guarda.verificar(modelo((m) => { m.entradas[0].status = 'unreviewed'; }));
    // `unreviewed` numa entrada que já aponta uma regra dispara TRÊS invariantes
    // ao mesmo tempo — e é assim que tem de ser: a guarda entrega a lista, e não
    // a primeira linha, porque quem vai consertar quer ver o estado inteiro.
    assert.ok(problemas.length >= 1, 'a entrada sem classificação passou');
    assert.ok(problemas.every((p) => p.includes('X/AUDITLOG/base')), `problema sem a chave: ${problemas.join(' | ')}`);
    assert.ok(problemas.some((p) => /classifique a entrada/.test(p)), `nenhum problema diz o que fazer: ${problemas.join(' | ')}`);
    assert.deepStrictEqual(guarda.verificar(modelo()), [], 'controle: o modelo íntegro acusou');
  });

  await check('TC-CAT-4: requisito que a origem não produz é acusado; com o produtor real, limpo', () => {
    const comCf = (produtores) => modelo((m) => {
      m.entradas[0].connector = 'CF_EVENTS';
      m.entradas[0].requires = ['cfEventType', 'isSystemUser'];
      m.regras[0].connectorType = 'CF_EVENTS';
      m.produtores = produtores;
    });
    const sem = guarda.verificar(comCf({ CF_EVENTS: ['cfEventType'] }));
    assert.strictEqual(sem.length, 1, `esperado 1 problema, vieram ${sem.length}`);
    assert.match(sem[0], /`CF_EVENTS` não produz: isSystemUser/, `mensagem inesperada: ${sem[0]}`);
    // Com o registry REAL a mesma entrada fica limpa — é o que prova que a
    // chave passou a ser derivada, e não que o caso foi afrouxado.
    const reais = Object.fromEntries(Object.entries(FIELD_LISTS).map(([k, v]) => [k, v.map((f) => f.key)]));
    assert.deepStrictEqual(guarda.verificar(comCf(reais)), [], 'com o produtor real a entrada ainda foi acusada');
  });

  await check('TC-CAT-5: a conta técnica do Cloud Foundry — 100% das saídas, última chave, e os três passos', () => {
    const corpus = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/corpus/CF_EVENTS.json'), 'utf8')).registros;
    assert.strictEqual(corpus.length, 13, `corpus do CF com ${corpus.length} registros`);
    let tecnicos = 0;
    let humanos = 0;
    let recusados = 0;
    for (const r of corpus) {
      let n;
      try { n = JSON.parse(normalize('CF_EVENTS', r.raw).normalized); }
      catch (_e) { recusados += 1; continue; }   // a recusa por instante ausente é do corpus, de propósito
      assert.ok(Object.prototype.hasOwnProperty.call(n, 'isSystemUser'), `'${r.origem}' saiu sem isSystemUser`);
      if (n.isSystemUser === 'true') tecnicos += 1; else humanos += 1;
    }
    assert.strictEqual(recusados, 1, `${recusados} registro(s) recusados — o corpus tem UM sem instante, de propósito`);
    assert.strictEqual(tecnicos, 5, `${tecnicos} atores técnicos no corpus`);
    assert.strictEqual(humanos, 7, `${humanos} atores humanos no corpus`);

    // A ORDEM importa: o campo entrou por último e o golden do CF foi regravado
    // UMA vez com o diff provado limitado a isso. Movê-lo de lugar muda o
    // `normalized` de todo registro e o golden acusa (TC-ADP-2).
    const ultima = FIELD_LISTS.CF_EVENTS[FIELD_LISTS.CF_EVENTS.length - 1].key;
    assert.strictEqual(ultima, 'isSystemUser', `a última chave de CF_FIELDS é '${ultima}'`);

    // Os três passos, um a um, pela função do kit (a do ator por NOME).
    assert.strictEqual(contaTecnica('sb-x'), true, 'prefixo de service broker não foi reconhecido');
    assert.strictEqual(contaTecnica(''), true, 'ator vazio não foi tratado como técnico');
    assert.strictEqual(contaTecnica('5a4c25e7-4c9d-4b64-9f2b-3a1e8f0f2f11'), true, 'UUID cru não foi reconhecido');
    assert.strictEqual(contaTecnica('ana@empresa.com'), false, 'pessoa foi classificada como conta técnica');
  });

  await check('TC-CAT-6: o desdobramento por papel cobre os 3 papéis e os alvos são DISJUNTOS', () => {
    const bases = manifesto.entries.filter((e) => e.adaptation && e.adaptation.kind === 'split');
    assert.strictEqual(bases.length, 2, `${bases.length} base(s) desdobrada(s) — esperadas 2`);
    const porChave = new Map(manifesto.entries.map((e) => [e.key, e]));
    let medicoes = 0;
    for (const base of bases) {
      const byRole = (((base.metadata || {}).doc || {}).severity || {}).byRole || {};
      assert.deepStrictEqual(Object.keys(base.adaptation.roles).sort(), Object.keys(byRole).sort(),
        `'${base.key}': os papéis do desdobramento não são os que a referência declara`);
      const alvos = [...new Set(Object.values(base.adaptation.roles))];
      for (const chave of alvos) {
        const alvo = porChave.get(chave);
        assert.ok(alvo && alvo.ctx, `'${chave}' não é alvo com regra`);
        const papeis = alvo.adaptation.roles || [alvo.adaptation.role];
        const esperada = [...new Set(papeis.map((p) => (byRole[p] || {}).critLevelId))];
        assert.strictEqual(esperada.length, 1, `'${chave}' junta papéis de severidades diferentes: ${esperada.join('/')}`);
        assert.strictEqual(alvo.metadata.critLevelId, esperada[0], `'${chave}' com criticidade ${alvo.metadata.critLevelId}`);
      }
      // A disjunção, nos DOIS sentidos.
      for (const chave of alvos) {
        const alvo = porChave.get(chave);
        for (const outraChave of alvos) {
          if (outraChave === chave) continue;
          const outra = regraDaEntrada(porChave.get(outraChave));
          const pred = compile(outra.rule.definition, { knownKeys });
          for (const f of alvo.fixtures.filter((x) => x.expect === true)) {
            medicoes += 1;
            const casou = pred.test(JSON.parse(normalize(alvo.connector, f.raw).normalized));
            assert.strictEqual(casou, false,
              `o positivo de '${chave}' também casou '${outraChave}' — o desdobramento não separa`);
          }
        }
      }
    }
    assert.ok(medicoes >= 4, `só ${medicoes} medição(ões) de disjunção`);
  });

  await check('TC-CAT-7: metadado inválido derruba o pack nomeando regra e campo; os packs reais passam', () => {
    const base = () => ({
      packId: 'x', name: 'x', area: 'SECURITY', version: '1',
      rules: [{
        ruleKey: 'k', name: { en: 'A', pt: 'A' }, description: { en: 'd', pt: 'd' },
        field: 'eventType', operator: 'IS_SET', criticality: 'HIGH', cooldownMinutes: 30, notify: true,
      }],
    });
    const recusa = (nome, mutar, esperado) => {
      const p = base();
      mutar(p.rules[0]);
      assert.throws(() => packs.assertValid(p),
        (e) => e.code === 'content_pack_invalid' && esperado.test(e.detail),
        `'${nome}' não foi recusado com a mensagem esperada`);
    };
    recusa('criticidade fora do enum', (r) => { r.criticality = 'URGENTE'; }, /'criticality' inválida/);
    recusa('silêncio em texto', (r) => { r.cooldownMinutes = '30'; }, /'cooldownMinutes' deve ser inteiro/);
    recusa('aviso não booleano', (r) => { r.notify = 'yes'; }, /'notify' deve ser booleano/);
    recusa('nome só num idioma', (r) => { r.name = { pt: 'Só português' }; }, /name: falta o texto em 'en'/);
    recusa('proveniência incompleta', (r) => { r.catalog = { id: 'X', connector: 'AUDITLOG' }; }, /'catalog.variant' obrigatório/);
    // Controle: o modelo íntegro e os packs REAIS do produto.
    assert.strictEqual(packs.assertValid(base()), true, 'o pack íntegro foi recusado');
    packs._resetCache();
    assert.doesNotThrow(() => packs.catalog(), 'o catálogo real foi recusado');
  });

  await check('TC-CAT-8: chave fora do vocabulário é recusada nos dois modos; sem vocabulário, o v1 compila', () => {
    for (const def of [{ field: 'inexistente', operator: 'IS_SET' }, { when: { all: [{ field: 'inexistente', op: 'isSet' }] } }]) {
      assert.throws(() => compile(def, { knownKeys }),
        (e) => e.code === 'rule_definition_invalid' && /não existe no vocabulário avaliável/.test(e.detail || e.message),
        `a definição ${JSON.stringify(def).slice(0, 40)} não foi recusada`);
    }
    // Sem `knownKeys` o ramo v1 continua compilando: é por aí que a
    // classificação lê o snapshot publicado, e ela NÃO muda com esta entrega.
    assert.doesNotThrow(() => compile({ field: 'inexistente', operator: 'IS_SET' }),
      'o v1 sem vocabulário passou a recusar — a classificação mudou de comportamento');
    assert.doesNotThrow(() => compile({ field: 'eventType', operator: 'IS_SET' }, { knownKeys }), 'chave real foi recusada');
  });

  await check('TC-CAT-9: o arquivo de fixtures é o derivado do manifesto, e os 56 casos de antes continuam nele', () => {
    // A ordem é a do DIRETÓRIO, como o gerador a lê: ela decide a ordem dos
    // casos no arquivo, e reproduzi-la por uma lista à mão aqui faria o caso
    // acusar uma diferença que é da suíte, não do derivado.
    const dir = path.join(ROOT, 'srv/packs');
    const packsDoCatalogo = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
      .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
      .filter((p) => !p.deprecated);
    const gerado = `${JSON.stringify(gerador.gerarReferencia(manifesto, packsDoCatalogo), null, 2)}\n`;
    const emDisco = fs.readFileSync(REFERENCIA, 'utf8').replace(/\r\n/g, '\n');
    assert.strictEqual(gerado, emDisco, 'o arquivo em disco não é o que o manifesto gera — rode `npm run gen:manifest`');

    const { casos } = JSON.parse(gerado);
    const presentes = new Set(casos.map((c) => sha12([c.ruleKey, c.casa, c.raw ?? null, c.normalized ?? null])));
    const perdidos = CASOS_ANTES.filter((h) => !presentes.has(h));
    assert.deepStrictEqual(perdidos, [], `${perdidos.length} dos 56 casos de antes sumiram do arquivo gerado`);
    assert.ok(casos.length >= 117, `só ${casos.length} casos no arquivo gerado`);
  });

  await check('TC-CAT-10: na bancada, importar 2× é idêntico, a curadoria sobrevive e o bloco editado sai', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-cat-10-'));
    try {
      const ref = path.join(tmp, 'referencia');
      copiarArvore(path.join(ROOT, 'test/fixtures/rules-manifest/referencia-minima'), ref);
      const repo = path.join(tmp, 'repo');
      fs.mkdirSync(path.join(repo, 'content'), { recursive: true });
      const arquivo = path.join(repo, 'content/rules-manifest.v1.json');
      const ler = () => JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      const gravar = (m) => fs.writeFileSync(arquivo, `${JSON.stringify(m, null, 2)}\n`, 'utf8');

      gravar(gerador.importar(repo, ref).manifesto);
      const bytes1 = fs.readFileSync(arquivo, 'utf8');
      gravar(gerador.importar(repo, ref).manifesto);
      assert.strictEqual(fs.readFileSync(arquivo, 'utf8'), bytes1, 'duas importações seguidas produziram bytes diferentes');

      const m = ler();
      const alvo = m.entries.find((e) => e.key === 'REGRA_DOIS/AUDITLOG/base');
      assert.ok(alvo, 'a bancada mudou: a entrada que este caso cura sumiu');
      alvo.status = 'adapted';
      alvo.reason = 'curadoria do caso TC-CAT-10';
      gravar(m);
      const depois = gerador.importar(repo, ref).manifesto.entries.find((e) => e.key === 'REGRA_DOIS/AUDITLOG/base');
      assert.strictEqual(depois.status, 'adapted', 'a reimportação apagou o status curado');
      assert.strictEqual(depois.reason, 'curadoria do caso TC-CAT-10', 'a reimportação apagou o motivo curado');
      gravar(gerador.importar(repo, ref).manifesto);

      // Bloco editado na referência: a entrada antiga sai, a nova nasce sem
      // classificação. O bloco escolhido é o que NÃO tem gêmeo no seed — um que
      // o seed também declare continua pela entrada do seed, e isso é correto.
      const doc = path.join(ref, 'docs/rule-classifier/rules-catalog/ACCESS/REGRA_UM/CF_EVENTS.md');
      const antes = fs.readFileSync(doc, 'utf8');
      const marca = '"value": "audit.user.space_auditor_add" },\n      { "field": "isSystemUser"';
      assert.ok(antes.includes(marca), 'a bancada mudou: a variante por papel não está na forma que este caso edita');
      fs.writeFileSync(doc, antes.replace(marca, marca.replace('space_auditor_add', 'space_auditor_add_v3')), 'utf8');
      const rel = gerador.importar(repo, ref);
      assert.strictEqual(rel.relatorio.removidas.length, 1, `${rel.relatorio.removidas.length} removida(s) — esperada 1`);
      assert.strictEqual(rel.relatorio.novas.length, 1, `${rel.relatorio.novas.length} nova(s) — esperada 1`);
      const nova = rel.manifesto.entries.find((e) => e.key === rel.relatorio.novas[0]);
      assert.strictEqual(nova.status, 'unreviewed', `a entrada nova nasceu '${nova.status}' — bloco novo nunca nasce classificado`);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  await check('TC-CAT-11: o silêncio herdado exige múltiplo de 60, e a chave de supressão é a traduzida', () => {
    const comCooldown = (sec) => modelo((m) => {
      m.entradas[0].metadata.dedupCooldownSec = sec;
      m.entradas[0].ctx.inherits = ['cooldownMinutes'];
      m.regras[0].cooldownMinutes = 30;
    });
    const noventa = guarda.verificar(comCooldown(90));
    assert.strictEqual(noventa.length, 1, `esperado 1 problema, vieram ${noventa.length}`);
    assert.match(noventa[0], /não múltiplo de 60/, `mensagem inesperada: ${noventa[0]}`);
    assert.deepStrictEqual(guarda.verificar(comCooldown(1800)), [], '1800s = 30min foi acusado');

    const comChave = (noPack) => modelo((m) => {
      m.entradas[0].metadata.dedupKeyFields = ['actor.guid'];
      m.regras[0].suppressionKeyFields = noPack;
    });
    assert.deepStrictEqual(guarda.verificar(comChave(['actorGuid'])), [], 'a chave traduzida foi acusada');
    const crua = guarda.verificar(comChave(['actor.guid']));
    assert.strictEqual(crua.length, 1, `a chave NÃO traduzida passou: ${crua.join(' | ')}`);
    assert.match(crua[0], /chave de supressão/, `mensagem inesperada: ${crua[0]}`);
  });

  await check('TC-CAT-12: nada do produto carrega código do checkout da referência', () => {
    const alvos = [];
    const anda = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (!['node_modules', 'gen', 'dist'].includes(e.name)) anda(p); }
        else if (e.name.endsWith('.js')) alvos.push(p);
      }
    };
    for (const d of ['srv', 'scripts', 'test']) anda(path.join(ROOT, d));
    const acusados = [];
    for (const f of alvos) {
      const texto = fs.readFileSync(f, 'utf8');
      // `require(` com o nome do checkout vizinho no MESMO argumento. A palavra
      // em prosa é legítima e aparece muito: o alvo é a dependência de código.
      for (const m of texto.matchAll(/require\s*\(\s*[^)]*sentinel[^)]*\)/gi)) {
        acusados.push(`${path.relative(ROOT, f).replace(/\\/g, '/')}: ${m[0].slice(0, 60)}`);
      }
    }
    assert.deepStrictEqual(acusados, [], `código do produto carregando a referência: ${acusados.join('; ')}`);
    assert.ok(alvos.length >= 150, `só ${alvos.length} arquivo(s) varridos — a varredura perdeu o alvo`);

    // E o que ESTA suíte carregou: nada fora da raiz, exceto dependências.
    const fora = Object.keys(require.cache)
      .filter((p) => !p.startsWith(ROOT) || p.includes(`${path.sep}node_modules${path.sep}`) === false && !p.startsWith(ROOT))
      .filter((p) => !p.includes(`${path.sep}node_modules${path.sep}`));
    assert.deepStrictEqual(fora, [], `módulo carregado de fora da raiz: ${fora.slice(0, 3).join('; ')}`);
  });

  await check('TC-CAT-13: um tenant na 1.0.0 recebe as regras CF pelo sync, sem tocar no que já tinha', () => {
    for (const packId of AREAS) {
      const atual = packs.byId(packId);
      const doCf = atual.rules.filter((r) => r.connectorType === 'CF_EVENTS');
      if (!doCf.length) continue;
      // As "instaladas" de um tenant que parou na 1.0.0: as mesmas regras, sem
      // as do Cloud Foundry, no shape que o `syncPlan` recebe do banco.
      const instaladas = atual.rules
        .filter((r) => r.connectorType !== 'CF_EVENTS')
        .map((r, i) => ({ ID: `id-${i}`, ruleKey: r.ruleKey, name: r.name, enabled: true, origin: 'PACK', ...packs.contentOf(r, atual) }));
      const plano = packs.syncPlan(atual, instaladas);
      assert.deepStrictEqual(plano.toCreate.map((r) => r.ruleKey).sort(), doCf.map((r) => r.ruleKey).sort(),
        `'${packId}': o sync não criaria exatamente as regras do Cloud Foundry`);
      assert.deepStrictEqual(plano.toUpdate, [], `'${packId}': o sync mexeria em ${plano.toUpdate.length} regra(s) que o tenant já tinha`);
      assert.deepStrictEqual(plano.toDeactivate, [], `'${packId}': o sync desligaria ${plano.toDeactivate.length} regra(s) do tenant`);
    }
    // A chave de supressão viaja como STRING JSON no conteúdo — é assim que a
    // coluna a guarda, e comparar array com string daria diff a cada sync.
    const sec = packs.byId('btp-auditlog-security');
    const deploy = sec.rules.find((r) => r.ruleKey === 'dev-deploy-sensitive-cf');
    assert.ok(deploy, 'a regra de publicação em ambiente sensível sumiu do pack');
    const conteudo = packs.contentOf(deploy, sec);
    assert.strictEqual(typeof conteudo.suppressionKeyFields, 'string',
      `suppressionKeyFields chegou como ${typeof conteudo.suppressionKeyFields} ao conteúdo`);
    assert.deepStrictEqual(JSON.parse(conteudo.suppressionKeyFields), ['actorGuid', 'targetGuid'],
      'a chave de supressão do Cloud Foundry não é a da referência traduzida');
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
