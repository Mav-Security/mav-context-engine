#!/usr/bin/env node
'use strict';

// TC-ADP-1..13 — a composição dos adaptadores de eventos (entrega E4a).
//
// O que esta suíte protege, e que nenhuma outra protege:
//
//   a) EQUIVALÊNCIA. Os mappers mudaram de arquivo. TC-ADP-2 compara a saída
//      de cada um com o GOLDEN gravado antes da realocação — 85 registros,
//      incluindo as três recusas tipadas — e TC-ADP-3 faz o mesmo com o
//      catálogo que a API publica. Suíte verde sem isso não diria nada: os
//      casos antigos passam com um `payloadHash` diferente.
//
//   b) A COMPOSIÇÃO RECUSA. Identidade duplicada, regime contraditório, campo
//      sem `pick`, categoria com dois donos, chave compartilhada descrita de
//      dois jeitos — TC-ADP-4/5 exigem que TODAS as violações saiam de UMA
//      chamada, porque quem está consertando um descritor quer a lista, não a
//      primeira linha errada.
//
//   c) O ÍNDICE É A VERDADE. TC-ADP-6/12/13: diretório sem entrada, artefato
//      alterado sem regravar, pacote diferente da fonte e índice apontando
//      para o descritor errado. Os três primeiros falham o build; o último
//      falha o BOOT, que é o último lugar onde ainda dá para ver.
//
//   d) AS FACHADAS NÃO COPIAM. TC-ADP-9 compara por REFERÊNCIA: uma fachada
//      que devolvesse `{ ...READERS }` continuaria verde em todo teste de
//      nome e quebraria a injeção de dublê do `scan.js`.
//
// Mutações que a bateria discrimina (reverter após cada):
//   M-ADP-1   remover a checagem de identidade duplicada em compose.js  → TC-ADP-4
//   M-ADP-2   compose.js lança na PRIMEIRA violação                     → TC-ADP-5
//   M-ADP-3   compararIndice ignora o hash dos artefatos                → TC-ADP-6
//   M-ADP-5   readers.js devolve cópia em vez da projeção               → TC-ADP-9
//   M-ADP-6   índice ordenado por diretório, não por data de entrada    → TC-ADP-3
//   M-ADP-10  a conferência do pacote lê o índice da FONTE              → TC-ADP-12
//   M-ADP-11  registry.js não confere identidade × entrada do índice    → TC-ADP-13
//   M-ADP-12  lacoDeCampos deixa `undefined` entrar no normalized       → TC-ADP-2
//
// Node puro: sem banco, sem CAP, sem rede. As cópias temporárias usam
// adaptadores SINTÉTICOS (sem `require` externo) de propósito — copiar os
// reais para fora da árvore quebraria a resolução de `@sap/cds` e de
// `../../../lib`, e o que estes casos medem é a lógica do índice, não o
// produto. Quem exercita o produto inteiro numa cópia é o ensaio da
// `test-adapters-ensaio.js`.

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const golden = require('../_harness/adapters-golden.js');
const gerador = require('../../scripts/gen-adapters-index.js');
const { compose, AdapterCompositionError } = require('../../srv/connectors/adapters/compose.js');

const registry = require('../../srv/connectors/registry.js');
const readers = require('../../srv/connectors/readers.js');
const normalize = require('../../srv/connectors/normalize.js');
const check = require('../../srv/connectors/check.js');
const push = require('../../srv/connectors/push.js');
const connectors = require('../../srv/connectors/index.js');
const scan = require('../../srv/connectors/scan.js');
const ruleAttributes = require('../../srv/lib/rule-attributes.js');
const systemTypes = require('../../srv/lib/system-types.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const sha16 = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

/** Descritor mínimo que a composição aceita. `over` muda UMA propriedade por vez. */
function descritor(identity, over = {}) {
  const base = {
    identity,
    contract: 1,
    since: '2026-01-01',
    regime: 'pull',
    reader: { readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }) },
    probe: async () => {},
    push: null,
    normalize: {
      map: (raw) => ({ eventType: 'x', normalized: JSON.stringify(raw) }),
      fields: [{ key: `k${identity.toLowerCase()}`, label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, example: 'x', pick: () => 'v' }],
      categories: { [`${identity.toLowerCase()}.cat`]: { derive: 'd', types: [], fallback: 'f' } },
    },
  };
  return { ...base, ...over, normalize: { ...base.normalize, ...(over.normalize || {}) } };
}

/** Uma árvore de adaptadores sintéticos em disco, com o índice já gravado. */
function arvoreSintetica(qtd = 2) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-adapters-indice-'));
  const dirAdapters = path.join(base, 'adapters');
  fs.mkdirSync(dirAdapters, { recursive: true });
  const nomes = ['ALFA', 'BETA', 'GAMA'].slice(0, qtd);
  for (const [i, nome] of nomes.entries()) plantar(dirAdapters, nome, `2026-0${i + 1}-01`);
  fs.writeFileSync(path.join(dirAdapters, 'index.json'), gerador.serializar(gerador.gerarIndice(dirAdapters)), 'utf8');
  return { base, dirAdapters, arquivoIndice: path.join(dirAdapters, 'index.json') };
}

function plantar(dirAdapters, identity, since) {
  const dir = path.join(dirAdapters, identity);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'adapter.js'), `'use strict';
module.exports = Object.freeze({
  identity: '${identity}', contract: 1, since: '${since}', regime: 'pull',
  reader: { readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }) },
  probe: async () => {}, push: null,
  normalize: {
    map: (raw) => ({ eventType: 'x', normalized: JSON.stringify(raw) }),
    fields: [{ key: 'k${identity.toLowerCase()}', label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, example: 'x', pick: () => 'v' }],
    categories: { '${identity.toLowerCase()}.cat': { derive: 'd', types: [], fallback: 'f' } },
  },
});
`, 'utf8');
  return dir;
}

(async () => {
  // ── TC-ADP-1 — a composição reproduz os registries de hoje ────────────────
  await it('TC-ADP-1: a composição dos três descritores reproduz os registries de hoje', async () => {
    assert.deepStrictEqual(registry.identities, ['AUDITLOG', 'S4_EVENTS', 'CF_EVENTS'],
      'a ordem da composição é a data de entrada de cada origem no produto — mudá-la muda o catálogo servido');
    assert.deepStrictEqual(Object.keys(registry.READERS), ['AUDITLOG', 'CF_EVENTS']);
    assert.deepStrictEqual(Object.keys(registry.PUSH_TYPES), ['S4_EVENTS']);
    for (const reg of ['PROBES', 'MAPPERS', 'FIELD_LISTS']) {
      assert.deepStrictEqual(Object.keys(registry[reg]), ['AUDITLOG', 'S4_EVENTS', 'CF_EVENTS'], `${reg} não cobre as três origens`);
    }
    assert.deepStrictEqual(Object.keys(registry.CANONICAL_TABLE), [
      'audit.configuration', 'audit.security-events', 'audit.data-access',
      'audit.data-modification', '*', 'push.cloudevent', 'cf.audit',
    ], 'a tabela composta mudou de ordem ou de conteúdo');
    // Pull e push se excluem por origem (ADR-0017).
    assert.deepStrictEqual(Object.keys(registry.READERS).filter((t) => t in registry.PUSH_TYPES), []);

    // A prova do regime que RECEBE é do compositor, não do descritor — que a
    // declara `null` por exigência do contrato. Sem esta asserção, trocar
    // `provaDePortaQueRecebe` por `d.probe` deixa `PROBES.S4_EVENTS` nulo, a
    // camada 2 da verificação recusa toda fonte push como tipo indisponível, e
    // as quatro paridades de nome continuam verdes (a chave existe, o valor é
    // que não presta).
    for (const id of Object.keys(registry.PUSH_TYPES)) {
      assert.strictEqual(typeof registry.PROBES[id], 'function', `a prova do regime push de ${id} não é função`);
      await registry.PROBES[id]({});   // no-op: não fala com ninguém
    }
    for (const id of Object.keys(registry.READERS)) {
      assert.strictEqual(typeof registry.PROBES[id], 'function', `a prova de ${id} não é função`);
      assert.strictEqual(registry.PROBES[id], registry.adapters[id].probe, `a prova de ${id} não é a do descritor`);
    }
  });

  // ── TC-ADP-2 — golden byte a byte (TC-MRA-15) ────────────────────────────
  await it('TC-ADP-2: a saída dos três mappers é byte a byte a de antes da realocação (TC-MRA-15)', async () => {
    const pisos = { AUDITLOG: 60, S4_EVENTS: 7, CF_EVENTS: 7 };
    for (const id of golden.IDS) {
      const r = golden.compararComGolden(id, normalize.MAPPERS[id]);
      assert.ok(r.total >= pisos[id], `corpus de ${id} fraco: ${r.total} registro(s), piso ${pisos[id]}`);
      assert.deepStrictEqual(r.divergencias, [], `${id} divergiu do golden em ${r.divergencias.length} registro(s)`);
    }
    // O golden NÃO é só caminho feliz: as recusas tipadas estão nele.
    const comErro = golden.IDS.map((id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden', `${id}.json`), 'utf8')).filter((x) => x.erro).length);
    assert.deepStrictEqual(comErro, [1, 1, 1], 'o golden perdeu as recusas por instante ausente');
  });

  // ── TC-ADP-3 — o catálogo servido não mudou (TC-MRA-15) ──────────────────
  await it('TC-ADP-3: o catálogo servido é byte a byte o de antes (TC-MRA-15)', async () => {
    const gravado = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden/catalogo.json'), 'utf8'));
    assert.deepStrictEqual(ruleAttributes.listAttributes('en'), gravado.listAttributes.en);
    assert.deepStrictEqual(ruleAttributes.listAttributes('pt'), gravado.listAttributes.pt);
    assert.deepStrictEqual(systemTypes.listTypes('en'), gravado.listTypes.en);
    assert.deepStrictEqual(systemTypes.listTypes('pt'), gravado.listTypes.pt);
    assert.deepStrictEqual(ruleAttributes.eventTypeValues(), gravado.eventTypeValues);
    assert.deepStrictEqual(ruleAttributes.categoryValues(), gravado.categoryValues);
    // A impressão digital medida antes de mover uma linha (ETAPA 0.4).
    assert.strictEqual(sha16(ruleAttributes.listAttributes('en')), 'd59aa09b5a257f81',
      'o catálogo de atributos mudou — provável reordenação da composição');
    assert.strictEqual(ruleAttributes.listAttributes('en').length, 40);
  });

  // ── TC-ADP-4 — identidade duplicada (TC-MRA-14) ──────────────────────────
  await it('TC-ADP-4: identidade duplicada é recusada nomeando os dois diretórios (TC-MRA-14)', async () => {
    let erro = null;
    try {
      compose([{ descriptor: descritor('DUP'), dir: 'DUP' }, { descriptor: descritor('DUP'), dir: 'DUP2' }]);
    } catch (e) { erro = e; }
    assert.ok(erro, 'a composição aceitou duas origens com a mesma identidade');
    assert.ok(erro instanceof AdapterCompositionError, 'a recusa não é a tipada');
    assert.strictEqual(erro.code, 'ADAPTER_COMPOSITION_INVALID');
    const daDuplicata = erro.violations.filter((v) => v.includes("identidade 'DUP'"));
    assert.strictEqual(daDuplicata.length, 1, `esperava UMA violação de identidade duplicada, veio ${daDuplicata.length}`);
    assert.ok(daDuplicata[0].includes('DUP/') && daDuplicata[0].includes('DUP2/'), `a violação não nomeia os dois diretórios: ${daDuplicata[0]}`);
  });

  // ── TC-ADP-5 — contrato contraditório, todas as violações de uma vez ──────
  await it('TC-ADP-5: oito contratos contraditórios saem numa só chamada (TC-MRA-14)', async () => {
    const semProbe = descritor('SEMPROBE'); delete semProbe.probe;
    const pullComPush = descritor('PULLPUSH', { push: { sourcePattern: /^x$/, maxBatch: 1 } });
    const pushComReader = descritor('PUSHREADER', { regime: 'push', push: { sourcePattern: /^x$/, maxBatch: 1 } });
    const campoSemPick = descritor('SEMPICK');
    campoSemPick.normalize = { ...campoSemPick.normalize, fields: [{ key: 'x', label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' } }] };
    const contratoNovo = descritor('CONTRATO', { contract: 2 });
    const dataInvalida = descritor('DATA', { since: 'ontem' });
    // Categoria com dois donos e chave compartilhada divergente exigem DOIS.
    const donoA = descritor('DONOA');
    const donoB = descritor('DONOB');
    donoB.normalize = { ...donoB.normalize, categories: donoA.normalize.categories };
    const chaveA = descritor('CHAVEA');
    const chaveB = descritor('CHAVEB');
    chaveB.normalize = {
      ...chaveB.normalize,
      fields: [{ ...chaveA.normalize.fields[0], personalData: true }],
    };

    let erro = null;
    try {
      compose([
        { descriptor: semProbe, dir: 'SEMPROBE' },
        { descriptor: pullComPush, dir: 'PULLPUSH' },
        { descriptor: pushComReader, dir: 'PUSHREADER' },
        { descriptor: campoSemPick, dir: 'SEMPICK' },
        { descriptor: contratoNovo, dir: 'CONTRATO' },
        { descriptor: dataInvalida, dir: 'DATA' },
        { descriptor: donoA, dir: 'DONOA' },
        { descriptor: donoB, dir: 'DONOB' },
        { descriptor: chaveA, dir: 'CHAVEA' },
        { descriptor: chaveB, dir: 'CHAVEB' },
      ]);
    } catch (e) { erro = e; }
    assert.ok(erro, 'a composição aceitou dez descritores contraditórios');
    assert.ok(erro.violations.length >= 8, `esperava ≥ 8 violações numa chamada, vieram ${erro.violations.length}`);
    const nomeia = (t) => assert.ok(erro.violations.some((v) => v.includes(t)), `nenhuma violação menciona ${t}: ${JSON.stringify(erro.violations)}`);
    nomeia('SEMPROBE/adapter.js: regime pull sem probe');
    nomeia('PULLPUSH/adapter.js: regime pull com contrato');
    nomeia('PUSHREADER/adapter.js: regime push com reader');
    nomeia('pick ausente');
    nomeia('contract 2');
    nomeia('since "ontem"');
    nomeia('categoria');
    nomeia("diverge em 'personalData'");
  });

  // ── TC-ADP-6 — índice defasado falha o --check (TC-MRA-14) ───────────────
  await it('TC-ADP-6: diretório sem entrada, entrada sem diretório e hash divergente são acusados (TC-MRA-14)', async () => {
    const { base, dirAdapters, arquivoIndice } = arvoreSintetica(2);
    try {
      assert.deepStrictEqual(gerador.compararIndice(dirAdapters, arquivoIndice), [], 'a árvore recém-gerada já saiu defasada');

      // (a) diretório novo sem regravar
      plantar(dirAdapters, 'GAMA', '2026-03-01');
      const a = gerador.compararIndice(dirAdapters, arquivoIndice);
      assert.ok(a.some((p) => p.startsWith('GAMA/')), `o diretório novo não foi acusado: ${JSON.stringify(a)}`);
      fs.rmSync(path.join(dirAdapters, 'GAMA'), { recursive: true, force: true });

      // (b) entrada no índice sem diretório no disco
      const semDir = JSON.parse(fs.readFileSync(arquivoIndice, 'utf8'));
      semDir.adapters.push({ dir: 'FANTASMA', identity: 'FANTASMA', regime: 'pull', since: '2026-09-09', files: {} });
      const arquivoFantasma = path.join(base, 'indice-fantasma.json');
      fs.writeFileSync(arquivoFantasma, gerador.serializar(semDir), 'utf8');
      const b = gerador.compararIndice(dirAdapters, arquivoFantasma);
      assert.ok(b.some((p) => p.includes('FANTASMA') && p.includes('não existe')), `a entrada órfã não foi acusada: ${JSON.stringify(b)}`);

      // (c) artefato alterado sem regravar — o hash é o que pega
      const alvo = path.join(dirAdapters, 'ALFA', 'adapter.js');
      const original = fs.readFileSync(alvo, 'utf8');
      fs.writeFileSync(alvo, `${original}\n// byte a mais\n`, 'utf8');
      const c = gerador.compararIndice(dirAdapters, arquivoIndice);
      assert.ok(c.some((p) => p.includes('hash divergente')), `o artefato alterado não foi acusado: ${JSON.stringify(c)}`);
      fs.writeFileSync(alvo, original, 'utf8');

      // (d) ordem divergente com tudo mais igual: a ordem É o catálogo servido
      const reordenado = JSON.parse(fs.readFileSync(arquivoIndice, 'utf8'));
      reordenado.adapters.reverse();
      const arquivoReordenado = path.join(base, 'indice-reordenado.json');
      fs.writeFileSync(arquivoReordenado, gerador.serializar(reordenado), 'utf8');
      const d = gerador.compararIndice(dirAdapters, arquivoReordenado);
      assert.ok(d.some((p) => p.includes('ordem divergente')), `a ordem trocada não foi acusada: ${JSON.stringify(d)}`);

      // (e) artefato comum (o kit, o compositor) alterado sem regravar
      const comum = path.join(dirAdapters, 'kit.js');
      fs.writeFileSync(comum, '// artefato comum da bancada\n', 'utf8');
      const e = gerador.compararIndice(dirAdapters, arquivoIndice);
      assert.ok(e.some((p) => p.startsWith('kit.js:')), `o artefato comum não foi conferido: ${JSON.stringify(e)}`);
      fs.rmSync(comum, { force: true });

      // (f) diretório sem descritor não pode sumir da conferência
      fs.mkdirSync(path.join(dirAdapters, 'TYPO'), { recursive: true });
      fs.writeFileSync(path.join(dirAdapters, 'TYPO', 'adapters.js'), 'module.exports = {};\n', 'utf8');
      const f = gerador.compararIndice(dirAdapters, arquivoIndice);
      assert.ok(f.some((p) => p.startsWith('TYPO/')), `o diretório sem adapter.js passou em silêncio: ${JSON.stringify(f)}`);
      fs.rmSync(path.join(dirAdapters, 'TYPO'), { recursive: true, force: true });

      // e a regravação fecha tudo
      fs.writeFileSync(arquivoIndice, gerador.serializar(gerador.gerarIndice(dirAdapters)), 'utf8');
      assert.deepStrictEqual(gerador.compararIndice(dirAdapters, arquivoIndice), []);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  // ── TC-ADP-9 — as fachadas projetam, não copiam ──────────────────────────
  await it('TC-ADP-9: as fachadas expõem a MESMA referência da composição, nunca uma cópia', async () => {
    assert.strictEqual(readers.READERS, registry.READERS, 'readers.js devolveu cópia — a injeção de dublê do scan pararia de ver a projeção');
    assert.strictEqual(normalize.MAPPERS, registry.MAPPERS);
    assert.strictEqual(normalize.FIELD_LISTS, registry.FIELD_LISTS);
    assert.strictEqual(normalize.CANONICAL_TABLE, registry.CANONICAL_TABLE);
    assert.strictEqual(check.PROBES, registry.PROBES);
    assert.strictEqual(push.PUSH_TYPES, registry.PUSH_TYPES);
    assert.strictEqual(scan.defaultDeps.readers, registry.READERS, 'o executor SCAN despacha por um registry diferente do composto');
    assert.deepStrictEqual([...connectors.IMPLEMENTED_CONNECTOR_TYPES], [...registry.identities]);
  });

  // ── TC-ADP-12 — o pacote é conferido pelo artefato (R8) ──────────────────
  await it('TC-ADP-12: pacote incompleto e pacote de outra versão são acusados (R8)', async () => {
    const { base, dirAdapters, arquivoIndice } = arvoreSintetica(2);
    const pacote = path.join(base, 'pacote');
    try {
      fs.cpSync(dirAdapters, pacote, { recursive: true });
      assert.deepStrictEqual(gerador.compararPacote(pacote, arquivoIndice), [], 'a cópia fiel foi acusada');

      // (a) artefato que não foi empacotado
      const alvo = path.join(pacote, 'BETA', 'adapter.js');
      const guardado = fs.readFileSync(alvo, 'utf8');
      fs.rmSync(alvo, { force: true });
      const a = gerador.compararPacote(pacote, arquivoIndice);
      assert.ok(a.some((p) => p.includes('não foi empacotado')), `o artefato ausente não foi acusado: ${JSON.stringify(a)}`);
      fs.writeFileSync(alvo, guardado, 'utf8');

      // (b) pacote COERENTE consigo mesmo, porém de outra versão: só a
      //     comparação dos DOIS índices pega. É o que M-ADP-10 mata.
      plantar(pacote, 'GAMA', '2026-03-01');
      fs.writeFileSync(path.join(pacote, 'index.json'), gerador.serializar(gerador.gerarIndice(pacote)), 'utf8');
      const b = gerador.compararPacote(pacote, arquivoIndice);
      assert.ok(b.some((p) => p.includes('difere do índice da fonte')), `o pacote de outra versão passou: ${JSON.stringify(b)}`);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  // ── TC-ADP-13 — o boot recusa índice que aponta para outro descritor ─────
  await it('TC-ADP-13: o boot recusa índice cuja entrada aponta descritor de outra identidade', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-adapters-boot-'));
    try {
      golden.copiarArvore(path.join(ROOT, 'srv'), path.join(base, 'srv'));
      const arquivoIndice = path.join(base, 'srv/connectors/adapters/index.json');
      const indice = JSON.parse(fs.readFileSync(arquivoIndice, 'utf8'));
      indice.adapters[0].identity = 'OUTRO_NOME';
      fs.writeFileSync(arquivoIndice, gerador.serializar(indice), 'utf8');

      const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(base, 'srv/connectors/registry.js'))})`], {
        cwd: ROOT,
        env: { ...process.env, NODE_PATH: path.join(ROOT, 'node_modules') },
        encoding: 'utf8',
      });
      assert.notStrictEqual(r.status, 0, 'o boot aceitou um índice que aponta para o descritor errado');
      // A mensagem tem de nomear a ENTRADA trocada — não basta cair com o
      // mesmo `code`, que qualquer índice ilegível também produziria.
      assert.match(`${r.stderr}${r.stdout}`, /OUTRO_NOME/,
        `a falha de boot não nomeia a entrada divergente: ${String(r.stderr).slice(0, 300)}`);
      assert.match(`${r.stderr}${r.stdout}`, /gen:adapters/, 'a falha de boot não diz o que fazer');

      // Controle negativo: a MESMA cópia, com o índice intacto, boota limpa.
      const indiceBom = JSON.parse(fs.readFileSync(arquivoIndice, 'utf8'));
      indiceBom.adapters[0].identity = registry.identities[0];
      fs.writeFileSync(arquivoIndice, gerador.serializar(indiceBom), 'utf8');
      const ok = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(base, 'srv/connectors/registry.js'))})`], {
        cwd: ROOT,
        env: { ...process.env, NODE_PATH: path.join(ROOT, 'node_modules') },
        encoding: 'utf8',
      });
      assert.strictEqual(ok.status, 0, `a cópia com índice íntegro não bootou: ${String(ok.stderr).slice(0, 300)}`);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
