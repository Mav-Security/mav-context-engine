#!/usr/bin/env node
'use strict';

// TC-ADP-1..17 — a composição dos adaptadores de eventos (entregas E4a e E4b).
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
//      primeira linha errada. E TC-ADP-15 exige que TODA regra do contrato
//      derrube a composição nomeando-se: regra sem caso é regra que a próxima
//      refatoração apaga sem que nada reclame.
//
//   c) O ÍNDICE É A VERDADE. TC-ADP-6/12/13/16: diretório sem entrada, artefato
//      alterado sem regravar, pacote diferente da fonte, índice apontando para
//      o descritor errado e o gerador lendo do cache de módulos. Os primeiros
//      falham o build; o do índice defasado falha o BOOT, que é o último lugar
//      onde ainda dá para ver — e TC-ADP-17 exige que o boot DIGA o que compôs.
//
//   d) AS FACHADAS NÃO COPIAM. TC-ADP-9 compara por REFERÊNCIA: uma fachada
//      que devolvesse `{ ...READERS }` continuaria verde em todo teste de
//      nome e quebraria a injeção de dublê do `scan.js`.
//
//   e) O METADADO NÃO MENTE. TC-ADP-11 confere a natureza, o alcance e a
//      condição por categoria de cada campo contra o MESMO golden, e TC-ADP-10
//      confere que a oferta do catálogo de tipos deriva do descritor — as duas
//      afirmações que a E4b publica e que nenhuma comparação de nomes alcança.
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
//   M-ADP-16  natureza do valor fora do metadado compartilhado          → TC-ADP-5
//   M-ADP-17  a regra das duas sedes do catálogo removida               → TC-ADP-10
//   M-ADP-18  natureza declarada que o mapper não emite                 → TC-ADP-11
//   M-ADP-19  condição por categoria apontando para a categoria errada  → TC-ADP-11
//   M-ADP-20  quem produz a chave truncado ao primeiro                  → TC-ADP-11
//   M-ADP-21  a regra do alcance fora do vocabulário removida           → TC-ADP-5/15
//   M-ADP-22  a receita aceita identidade alheia                        → TC-ADP-15
//   M-ADP-23  o catálogo servido deixa de publicar quem produz          → TC-ADP-11
//   M-ADP-24  alcance "sempre" declarado num campo que falta            → TC-ADP-11
//   M-ADP-25  o catálogo prefere o texto do arquivo ao do descritor     → TC-ADP-10/3
//   M-ADP-26  o gerador deixa de limpar o cache de módulos              → TC-ADP-16
//   M-ADP-27  o boot deixa de anunciar a composição                     → TC-ADP-17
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
      fields: [{ key: `k${identity.toLowerCase()}`, label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, example: 'x', type: 'text', presence: 'always', pick: () => 'v' }],
      categories: { [`${identity.toLowerCase()}.cat`]: { derive: 'd', types: [], fallback: 'f' } },
    },
    onboarding: {
      name: { pt: 'a', en: 'a' },
      captures: { pt: 'b', en: 'b' },
      guide: 'https://exemplo.test/bancada',
      destinationRecipe: { Type: 'HTTP', URL: { pt: 'u', en: 'u' }, 'MAV.connectorType': identity, _hint: { pt: 'h', en: 'h' } },
    },
  };
  return {
    ...base,
    ...over,
    normalize: { ...base.normalize, ...(over.normalize || {}) },
    onboarding: over.onboarding === null ? null : { ...base.onboarding, ...(over.onboarding || {}) },
  };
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
    fields: [{ key: 'k${identity.toLowerCase()}', label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, example: 'x', type: 'text', presence: 'always', pick: () => 'v' }],
    categories: { '${identity.toLowerCase()}.cat': { derive: 'd', types: [], fallback: 'f' } },
  },
  onboarding: {
    name: { pt: 'a', en: 'a' },
    captures: { pt: 'b', en: 'b' },
    guide: 'https://exemplo.test/${identity.toLowerCase()}',
    destinationRecipe: { Type: 'HTTP', URL: { pt: 'u', en: 'u' }, 'MAV.connectorType': '${identity}', _hint: { pt: 'h', en: 'h' } },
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
    // A régua é comparada por identidade (a fixture do AUDITLOG virou arquivo
    // GERADO e cresce), então o tamanho dela também é congelado: sem isto, um
    // golden que encolhesse passaria verde medindo menos do que mediu.
    const REGUA = { AUDITLOG: 69, S4_EVENTS: 8, CF_EVENTS: 13 };
    for (const id of golden.IDS) {
      const r = golden.compararComGolden(id, normalize.MAPPERS[id]);
      assert.ok(r.total >= pisos[id], `corpus de ${id} fraco: ${r.total} registro(s), piso ${pisos[id]}`);
      assert.deepStrictEqual(r.divergencias, [], `${id} divergiu do golden em ${r.divergencias.length} registro(s)`);
      assert.strictEqual(r.medidos, REGUA[id],
        `${id}: a régua mediu ${r.medidos} registro(s) — o golden tem ${REGUA[id]} e é gravado uma vez só`);
    }
    // O golden NÃO é só caminho feliz: as recusas tipadas estão nele.
    const comErro = golden.IDS.map((id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden', `${id}.json`), 'utf8')).filter((x) => x.erro).length);
    assert.deepStrictEqual(comErro, [1, 1, 1], 'o golden perdeu as recusas por instante ausente');
  });

  // ── TC-ADP-3 — o catálogo servido não mudou (TC-MRA-15) ──────────────────
  await it('TC-ADP-3: as seis chaves de antes do catálogo continuam byte a byte as de antes (TC-MRA-15)', async () => {
    const gravado = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden/catalogo.json'), 'utf8'));
    // O golden é da E4a e nunca é regravado; a E4b acrescentou duas chaves NO
    // FIM de cada entrada. A comparação projeta o vivo ao que o golden guarda —
    // que as chaves novas estão certas é o que TC-ADP-11 confere.
    assert.deepStrictEqual(golden.projetar(ruleAttributes.listAttributes('en')), gravado.listAttributes.en);
    assert.deepStrictEqual(golden.projetar(ruleAttributes.listAttributes('pt')), gravado.listAttributes.pt);
    assert.deepStrictEqual(systemTypes.listTypes('en'), gravado.listTypes.en);
    assert.deepStrictEqual(systemTypes.listTypes('pt'), gravado.listTypes.pt);
    assert.deepStrictEqual(ruleAttributes.eventTypeValues(), gravado.eventTypeValues);
    assert.deepStrictEqual(ruleAttributes.categoryValues(), gravado.categoryValues);
    // As chaves novas existem em TODAS as entradas — sem isto, a projeção
    // acima passaria verde com o catálogo tendo perdido os metadados.
    const en = ruleAttributes.listAttributes('en');
    assert.ok(en.every((a) => a.type && Array.isArray(a.producers) && a.producers.length >= 1),
      'entrada do catálogo sem a natureza do valor ou sem quem a produz');
    // A impressão digital medida antes de mover uma linha (ETAPA 0.4).
    assert.strictEqual(sha16(golden.projetar(en)), 'd59aa09b5a257f81',
      'o catálogo de atributos mudou — provável reordenação da composição');
    assert.strictEqual(en.length, 40);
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
  await it('TC-ADP-5: doze contratos contraditórios saem numa só chamada (TC-MRA-14)', async () => {
    const semProbe = descritor('SEMPROBE'); delete semProbe.probe;
    const pullComPush = descritor('PULLPUSH', { push: { sourcePattern: /^x$/, maxBatch: 1 } });
    const pushComReader = descritor('PUSHREADER', { regime: 'push', push: { sourcePattern: /^x$/, maxBatch: 1 } });
    const campoSemPick = descritor('SEMPICK');
    campoSemPick.normalize = { ...campoSemPick.normalize, fields: [{ key: 'x', label: { pt: 'a', en: 'a' }, description: { pt: 'b', en: 'b' }, type: 'text', presence: 'always' }] };
    const contratoNovo = descritor('CONTRATO', { contract: 2 });
    const dataInvalida = descritor('DATA', { since: 'ontem' });
    // Metadado de campo fora do vocabulário — um por descritor.
    const presencaInvalida = descritor('PRESENCA');
    presencaInvalida.normalize = { ...presencaInvalida.normalize, fields: [{ ...presencaInvalida.normalize.fields[0], presence: 'sometimes' }] };
    const tipoInvalido = descritor('TIPO');
    tipoInvalido.normalize = { ...tipoInvalido.normalize, fields: [{ ...tipoInvalido.normalize.fields[0], type: 'string' }] };
    // Regime que CONECTA sem a receita que o cliente cadastra.
    const semReceita = descritor('SEMRECEITA', { onboarding: { destinationRecipe: null } });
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
    // A MESMA chave com naturezas diferentes: o catálogo publica uma só, e a
    // outra seria uma leitura que nunca chega a ninguém.
    const tipoA = descritor('TIPOA');
    const tipoB = descritor('TIPOB');
    tipoB.normalize = {
      ...tipoB.normalize,
      fields: [{ ...tipoA.normalize.fields[0], type: 'identifier' }],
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
        { descriptor: presencaInvalida, dir: 'PRESENCA' },
        { descriptor: tipoInvalido, dir: 'TIPO' },
        { descriptor: semReceita, dir: 'SEMRECEITA' },
        { descriptor: donoA, dir: 'DONOA' },
        { descriptor: donoB, dir: 'DONOB' },
        { descriptor: chaveA, dir: 'CHAVEA' },
        { descriptor: chaveB, dir: 'CHAVEB' },
        { descriptor: tipoA, dir: 'TIPOA' },
        { descriptor: tipoB, dir: 'TIPOB' },
      ]);
    } catch (e) { erro = e; }
    assert.ok(erro, 'a composição aceitou quinze descritores contraditórios');
    assert.ok(erro.violations.length >= 12, `esperava ≥ 12 violações numa chamada, vieram ${erro.violations.length}`);
    const nomeia = (t) => assert.ok(erro.violations.some((v) => v.includes(t)), `nenhuma violação menciona ${t}: ${JSON.stringify(erro.violations)}`);
    nomeia('SEMPROBE/adapter.js: regime pull sem probe');
    nomeia('PULLPUSH/adapter.js: regime pull com contrato');
    nomeia('PUSHREADER/adapter.js: regime push com reader');
    nomeia('pick ausente');
    nomeia('contract 2');
    nomeia('since "ontem"');
    nomeia('categoria');
    nomeia("diverge em 'personalData'");
    nomeia('presence "sometimes"');
    nomeia('type "string"');
    nomeia('regime pull exige a receita');
    nomeia("diverge em 'type'");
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

  // ── TC-ADP-10 — a oferta sai do descritor, e o arquivo só diz quem oferece ─
  await it('TC-ADP-10: o catálogo v3 deriva disponibilidade e texto do descritor, e acusa as três formas de mentir', async () => {
    const onboardingDe = (id) => descritor(id).onboarding;
    const tipoCom = (fontes) => ({ types: [{ type: 'UM', name: { pt: 't', en: 't' }, description: { pt: 'd', en: 'd' }, sources: fontes }] });
    try {
      // (1) o catálogo REAL com a composição REAL continua byte a byte o de
      //     antes. Repetido aqui de propósito: é o que M-ADP-25 mata.
      const gravado = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden/catalogo.json'), 'utf8'));
      assert.deepStrictEqual(systemTypes.listTypes('en'), gravado.listTypes.en, 'o catálogo real mudou com a sede trocada');

      // (2) entrada reduzida + descritor ⇒ disponível, com o texto do descritor
      systemTypes._setCatalog(tipoCom([{ connectorType: 'ALFA' }]));
      systemTypes._setOnboarding({ ALFA: onboardingDe('ALFA') });
      const [umTipo] = systemTypes.listTypes('en');
      assert.strictEqual(umTipo.sources[0].availability, 'available', 'entrada com descritor não saiu disponível');
      assert.strictEqual(umTipo.sources[0].name, 'a', 'o nome não veio do descritor');
      assert.strictEqual(JSON.parse(umTipo.sources[0].destinationRecipe)['MAV.connectorType'], 'ALFA');
      assert.strictEqual(systemTypes.isAvailable('ALFA'), true);
      assert.deepStrictEqual(systemTypes.availableConnectorTypes(), ['ALFA']);

      // (3) entrada de roadmap, sem descritor: intacta, com o texto do arquivo
      systemTypes._setCatalog(tipoCom([{
        connectorType: 'BETA', availability: 'planned',
        name: { pt: 'nome do arquivo', en: 'name from file' }, captures: { pt: 'c', en: 'c' }, guide: 'https://x',
      }]));
      systemTypes._setOnboarding({});
      const [soRoadmap] = systemTypes.listTypes('en');
      assert.strictEqual(soRoadmap.sources[0].availability, 'planned');
      assert.strictEqual(soRoadmap.sources[0].name, 'name from file', 'o roadmap perdeu o texto do arquivo');
      assert.strictEqual(soRoadmap.sources[0].destinationRecipe, null);
      assert.strictEqual(systemTypes.isAvailable('BETA'), false);

      // (4) duas sedes: entrada implementada que carrega texto, e que carrega
      //     disponibilidade escrita. A primeira regra pega as duas.
      systemTypes._setOnboarding({ ALFA: onboardingDe('ALFA') });
      systemTypes._setCatalog(tipoCom([{ connectorType: 'ALFA', name: { pt: 'x', en: 'x' } }]));
      const comTexto = systemTypes.assertCatalogConsistent(['ALFA']);
      assert.strictEqual(comTexto.length, 1, `esperava UMA violação, vieram ${comTexto.length}`);
      assert.match(comTexto[0], /duas sedes/);
      systemTypes._setCatalog(tipoCom([{ connectorType: 'ALFA', availability: 'available' }]));
      const comDisponibilidade = systemTypes.assertCatalogConsistent(['ALFA']);
      assert.strictEqual(comDisponibilidade.length, 1);
      assert.match(comDisponibilidade[0], /duas sedes/, 'disponibilidade escrita numa entrada implementada tinha de ser duas sedes');

      // (5) sem descritor: silêncio é promessa; valor escrito fora do roadmap é
      //     o valor derivado usurpado
      systemTypes._setOnboarding({});
      systemTypes._setCatalog(tipoCom([{ connectorType: 'GAMA' }]));
      const semNada = systemTypes.assertCatalogConsistent([]);
      assert.strictEqual(semNada.length, 1);
      assert.match(semNada[0], /promessa sem conector/);
      systemTypes._setCatalog(tipoCom([{ connectorType: 'GAMA', availability: 'available' }]));
      const escreveuDerivado = systemTypes.assertCatalogConsistent([]);
      assert.strictEqual(escreveuDerivado.length, 1);
      assert.match(escreveuDerivado[0], /fora de \{planned\}/);

      // (6) o catálogo REAL com registry vazio: as cinco entradas implementadas
      //     viram promessa. Sem isto o item (5) poderia passar por vacuidade.
      systemTypes._setCatalog(null);
      systemTypes._setOnboarding(null);
      const semRegistry = systemTypes.assertCatalogConsistent([]);
      assert.strictEqual(semRegistry.length, 5, `esperava 5 promessas sem conector, vieram ${semRegistry.length}`);
      assert.ok(semRegistry.every((v) => v.includes('promessa sem conector')));

      // (7) a conferência de tradução PULA quem tem descritor (é V6 quem cobra)
      //     e continua cobrando o roadmap
      systemTypes._setCatalog(tipoCom([
        { connectorType: 'ALFA' },
        { connectorType: 'BETA', availability: 'planned', name: { pt: 'só português' }, captures: { pt: 'c', en: 'c' } },
      ]));
      systemTypes._setOnboarding({ ALFA: { ...onboardingDe('ALFA'), captures: { pt: 'sem inglês' } } });
      const traducao = systemTypes.assertCatalogTranslated();
      assert.ok(traducao.some((v) => v.includes('BETA')), 'o roadmap monolíngue deixou de ser acusado');
      assert.ok(!traducao.some((v) => v.includes('ALFA')), 'a entrada com descritor foi cobrada aqui, e quem a cobra é a composição');
    } finally {
      systemTypes._setCatalog(null);
      systemTypes._setOnboarding(null);
    }
  });

  // ── TC-ADP-11 — o metadado publicado confere com o que o mapper emitiu ────
  await it('TC-ADP-11: type, presence e when conferem contra o golden, e producers espelha o que foi declarado', async () => {
    // O conferidor de tipo, e a prova de que ele discrimina ANTES de julgar o
    // golden: sem isto, um conferidor que dissesse "sim" para tudo deixaria a
    // primeira metade do caso verde com qualquer tipo declarado.
    const confere = (tipo, v) => {
      if (typeof v !== 'string') return false;
      if (tipo === 'boolean') return v === 'true' || v === 'false';
      if (tipo === 'json') { try { const o = JSON.parse(v); return !!o && typeof o === 'object'; } catch { return false; } }
      if (tipo === 'timestamp') return !Number.isNaN(new Date(v).getTime());
      if (tipo === 'number') return v.trim() !== '' && Number.isFinite(Number(v));
      return true;   // text e identifier: qualquer texto
    };
    for (const [tipo, passa, recusa] of [
      ['boolean', 'true', 'yes'],
      ['json', '{"a":1}', 'x'],
      ['timestamp', '2026-09-22T00:00:00Z', 'ontem'],
      ['number', '42', 'n'],
      ['text', 'qualquer coisa', 1],
      ['identifier', 'ABC', null],
    ]) {
      assert.ok(confere(tipo, passa), `o conferidor recusou um ${tipo} válido`);
      assert.ok(!confere(tipo, recusa), `o conferidor aceitou um ${tipo} inválido`);
    }
    assert.ok(!confere('number', ''), 'texto vazio não é número');

    const pisos = { AUDITLOG: 60, S4_EVENTS: 6, CF_EVENTS: 6 };
    for (const id of golden.IDS) {
      const bruto = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/adapters/golden', `${id}.json`), 'utf8'));
      const saidas = bruto.filter((x) => x.saida).map((x) => JSON.parse(x.saida.normalized));
      assert.ok(saidas.length >= pisos[id], `golden de ${id} fraco: ${saidas.length} saída(s), piso ${pisos[id]}`);

      for (const f of registry.FIELD_LISTS[id]) {
        const presentes = saidas.filter((s) => Object.prototype.hasOwnProperty.call(s, f.key));
        // tipo: todo valor emitido confere com a natureza declarada
        for (const s of presentes) {
          assert.ok(confere(f.type, s[f.key]),
            `${id}.${f.key} declarou '${f.type}' e o mapper emitiu ${JSON.stringify(s[f.key])}`);
        }
        // sempre: nenhum registro sem a chave
        if (f.presence === 'always') {
          assert.strictEqual(presentes.length, saidas.length,
            `${id}.${f.key} diz que sai em todo registro, e falta em ${saidas.length - presentes.length}`);
        }
        // categoria: ausente nas demais, e presente em ao menos uma de cada
        // declarada. Dentro da categoria a presença segue condicional ao
        // conteúdo do registro — por isso não se exige 100% ali.
        if (f.when) {
          const declaradas = new Set(f.when.category);
          const forasteiras = presentes.filter((s) => !declaradas.has(s.category));
          assert.strictEqual(forasteiras.length, 0,
            `${id}.${f.key} saiu em ${forasteiras.length} registro(s) de categoria que ele não declara`);
          for (const cat of declaradas) {
            assert.ok(presentes.some((s) => s.category === cat),
              `${id}.${f.key} declara '${cat}' e não aparece em nenhum registro dela — a declaração não foi exercitada`);
          }
        }
      }

      // cobertura do corpus: categoria declarada sem registro é metadado que
      // ninguém conferiu (PLAN R7). O curinga não tem registro próprio.
      for (const cat of Object.keys(registry.adapters[id].normalize.categories)) {
        if (cat === '*') continue;
        assert.ok(saidas.some((s) => s.category === cat),
          `${id} declara a categoria '${cat}' e o golden não tem nenhum registro dela`);
      }
    }

    // producers: o que o catálogo publica é o que os descritores declararam
    const en = ruleAttributes.listAttributes('en');
    assert.strictEqual(en.length, 40);
    assert.strictEqual(en.filter((a) => a.type).length, 40, 'entrada sem a natureza do valor');
    const por = (k) => en.find((a) => a.key === k);
    for (const k of ['eventType', 'category', 'actorId']) {
      assert.deepStrictEqual(por(k).producers.map((p) => p.connectorType), ['AUDITLOG', 'S4_EVENTS', 'CF_EVENTS'],
        `'${k}' é compartilhada e devia listar as três origens, na ordem da composição`);
    }
    assert.strictEqual(en.filter((a) => a.producers.length === 1).length, 36, 'as chaves exclusivas deviam ter um produtor');
    // A conta técnica é a quarta chave com mais de um produtor, e a única com
    // exatamente dois: o Cloud Foundry passou a derivá-la na E5, com a mesma
    // natureza e o mesmo alcance do Audit Log. Se um dos dois a perder, esta
    // asserção cai antes de o catálogo publicar um produtor a menos.
    assert.deepStrictEqual(por('isSystemUser').producers.map((p) => `${p.connectorType}:${p.presence}`),
      ['AUDITLOG:always', 'CF_EVENTS:always'], 'a conta técnica é derivada pelas duas origens que têm ator');
    assert.deepStrictEqual(por('eventType').producers.map((p) => p.presence), ['always', 'always', 'always']);
    assert.deepStrictEqual(por('eventType').producers[0].categories, []);
    assert.deepStrictEqual(por('objectType').producers[0].categories, ['audit.configuration']);
    assert.deepStrictEqual(por('secData').producers[0].categories, ['audit.security-events']);
    // O alcance publicado é o DECLARADO por cada origem, campo a campo. Sem
    // esta volta, `producersOf` podia carimbar o mesmo valor em todos e as
    // asserções acima — todas sobre chaves 'always' — continuariam verdes.
    for (const a of en) {
      const declarado = a.producers.map((p) => `${p.connectorType}:${p.presence}`).sort();
      const real = registry.identities
        .filter((id) => registry.FIELD_LISTS[id].some((f) => f.key === a.key))
        .map((id) => `${id}:${registry.FIELD_LISTS[id].find((f) => f.key === a.key).presence}`)
        .sort();
      assert.deepStrictEqual(declarado, real, `o alcance publicado de '${a.key}' não é o que as origens declaram`);
    }
    const condicionais = en.filter((a) => a.producers.some((p) => p.presence === 'conditional'));
    assert.ok(condicionais.length >= 30,
      `só ${condicionais.length} chave(s) condicional(is) no catálogo — a volta acima não estaria exercitando os dois valores`);
  });

  // ── TC-ADP-15 — toda recusa de um descritor tem caso ──────────────────────
  await it('TC-ADP-15: cada regra do contrato de um descritor derruba a composição, nomeando-se', async () => {
    const semA = (d, k) => { const c = { ...d }; delete c[k]; return c; };
    const comCampo = (id, over) => {
      const d = descritor(id);
      d.normalize = { ...d.normalize, fields: [{ ...d.normalize.fields[0], ...over }] };
      return d;
    };
    const semCampo = (id, k) => {
      const d = descritor(id);
      const f = { ...d.normalize.fields[0] };
      delete f[k];
      d.normalize = { ...d.normalize, fields: [f] };
      return d;
    };
    const comReceita = (id, over) => descritor(id, { onboarding: { destinationRecipe: { ...descritor(id).onboarding.destinationRecipe, ...over } } });
    const push = (id, over) => descritor(id, { regime: 'push', reader: null, probe: null, push: { sourcePattern: /^x$/, maxBatch: 1 }, onboarding: { destinationRecipe: null }, ...over });

    const REGRAS = [
      ['descritor não é objeto', () => null, 'descritor não é um objeto'],
      ['identity fora do padrão', () => descritor('UM', { identity: 'minusculo' }), 'fora do padrão'],
      ['identity diferente do diretório', () => descritor('OUTRO'), "diferente do diretório 'UM'"],
      ['contract desconhecido', () => descritor('UM', { contract: 2 }), 'contract 2'],
      ['since não é data', () => descritor('UM', { since: 'ontem' }), 'não é data ISO'],
      ['pull sem reader', () => descritor('UM', { reader: null }), 'regime pull sem reader.readWindow'],
      ['pull sem probe', () => semA(descritor('UM'), 'probe'), 'regime pull sem probe'],
      ['pull com push', () => descritor('UM', { push: { sourcePattern: /^x$/, maxBatch: 1 } }), 'regime pull com contrato de porta'],
      ['push sem sourcePattern', () => push('UM', { push: { maxBatch: 1 } }), 'regime push sem push.sourcePattern'],
      ['push sem maxBatch', () => push('UM', { push: { sourcePattern: /^x$/ } }), 'regime push sem push.maxBatch'],
      ['push com reader', () => push('UM', { reader: { readWindow: async () => ({}) } }), 'regime push com reader'],
      ['push com probe', () => push('UM', { probe: async () => {} }), 'regime push com probe'],
      ['regime desconhecido', () => descritor('UM', { regime: 'misto' }), 'fora de {pull, push}'],
      ['normalize.map ausente', () => descritor('UM', { normalize: { map: null } }), 'normalize.map ausente'],
      ['normalize.fields vazio', () => descritor('UM', { normalize: { fields: [] } }), 'normalize.fields ausente ou vazio'],
      ['campo sem key', () => semCampo('UM', 'key'), 'key ausente'],
      ['key com ponto', () => comCampo('UM', { key: 'a.b' }), 'key com ponto'],
      ['campo sem pick', () => semCampo('UM', 'pick'), 'pick ausente'],
      ['label sem inglês', () => comCampo('UM', { label: { pt: 'só pt' } }), '.label'],
      ['description sem inglês', () => comCampo('UM', { description: { pt: 'só pt' } }), '.description'],
      ['type fora do vocabulário', () => comCampo('UM', { type: 'string' }), 'type "string" fora de'],
      ['presence fora do vocabulário', () => comCampo('UM', { presence: 'sometimes' }), 'presence "sometimes" fora de'],
      ['boolean sem os dois valores', () => comCampo('UM', { type: 'boolean' }), 'type boolean exige values'],
      ['when vazio', () => comCampo('UM', { when: { category: [] } }), 'when.category ausente ou vazio'],
      ['when com presença sempre', () => comCampo('UM', { presence: 'always', when: { category: ['um.cat'] } }), 'presence always com when'],
      ['when de categoria alheia', () => comCampo('UM', { presence: 'conditional', when: { category: ['de.outro'] } }), "não é categoria deste adaptador"],
      ['categories ausente', () => descritor('UM', { normalize: { categories: null } }), 'normalize.categories ausente'],
      ['categoria sem fallback', () => descritor('UM', { normalize: { categories: { 'um.cat': { derive: 'd', types: [] } } } }), 'sem types[] ou sem fallback'],
      ['onboarding ausente', () => descritor('UM', { onboarding: null }), 'onboarding ausente'],
      ['onboarding.name sem inglês', () => descritor('UM', { onboarding: { name: { pt: 'só pt' } } }), 'onboarding.name'],
      ['onboarding.captures sem inglês', () => descritor('UM', { onboarding: { captures: { pt: 'só pt' } } }), 'onboarding.captures'],
      ['guide que não é https', () => descritor('UM', { onboarding: { guide: 'ftp://x' } }), 'onboarding.guide'],
      ['setup sem inglês', () => descritor('UM', { onboarding: { setup: { pt: 'só pt' } } }), 'onboarding.setup'],
      ['push com receita', () => push('UM', { onboarding: { destinationRecipe: { Type: 'HTTP' } } }), 'regime push não conecta'],
      ['pull sem receita', () => descritor('UM', { onboarding: { destinationRecipe: null } }), 'regime pull exige a receita'],
      ['receita com identidade alheia', () => comReceita('UM', { 'MAV.connectorType': 'OUTRA' }), "['MAV.connectorType']"],
      ['receita sem URL', () => descritor('UM', { onboarding: { destinationRecipe: { 'MAV.connectorType': 'UM', _hint: { pt: 'h', en: 'h' } } } }), 'destinationRecipe.URL: ausente'],
      ['receita sem dica', () => descritor('UM', { onboarding: { destinationRecipe: { 'MAV.connectorType': 'UM', URL: { pt: 'u', en: 'u' } } } }), 'destinationRecipe._hint: ausente'],
      ['instrução da receita sem inglês', () => comReceita('UM', { _hint: { pt: 'só pt' } }), 'destinationRecipe._hint'],
    ];

    // O piso liga a lista ao código: o compositor tem N recusas de um
    // descritor, e uma lista bem menor mediria só a parte fácil.
    const recusasNoCodigo = (fs.readFileSync(path.join(ROOT, 'srv/connectors/adapters/compose.js'), 'utf8').match(/^\s*v\.push\(/gm) || []).length;
    assert.ok(REGRAS.length >= 25, `lista fraca: ${REGRAS.length} regra(s)`);
    assert.ok(REGRAS.length >= recusasNoCodigo - 2,
      `o compositor tem ${recusasNoCodigo} recusas de descritor e a lista cobre ${REGRAS.length} — alguma regra nasceu sem caso`);

    for (const [nome, montar, trecho] of REGRAS) {
      let erro = null;
      try { compose([{ descriptor: montar(), dir: 'UM' }]); } catch (e) { erro = e; }
      assert.ok(erro, `a composição ACEITOU: ${nome}`);
      assert.ok(erro.violations.some((v) => v.includes(trecho)),
        `'${nome}' derrubou a composição sem se nomear — esperava '${trecho}', vieram: ${JSON.stringify(erro.violations)}`);
    }
  });

  // ── TC-ADP-16 — o gerador enxerga a mudança no MESMO processo ─────────────
  await it('TC-ADP-16: dois índices gerados no mesmo processo refletem a mudança do descritor', async () => {
    const { base, dirAdapters } = arvoreSintetica(2);
    try {
      const antes = gerador.gerarIndice(dirAdapters);
      const alfaAntes = antes.adapters.find((a) => a.identity === 'ALFA');
      assert.strictEqual(alfaAntes.since, '2026-01-01');

      // O MESMO diretório, com o descritor regravado — e sem processo novo.
      plantar(dirAdapters, 'ALFA', '2030-12-31');
      const depois = gerador.gerarIndice(dirAdapters);
      const alfaDepois = depois.adapters.find((a) => a.identity === 'ALFA');

      // Sem limpar o cache de módulos, o segundo `require` devolveria o
      // descritor velho: o índice sairia com a data antiga e o hash novo,
      // afirmando uma ordem de composição que o código não tem mais.
      assert.strictEqual(alfaDepois.since, '2030-12-31',
        'o índice repetiu a data do descritor anterior — o gerador leu do cache');
      assert.notStrictEqual(alfaDepois.files['adapter.js'], alfaAntes.files['adapter.js'],
        'o hash do artefato reescrito não mudou');
      // E a ordem acompanha: com a data no futuro, ALFA deixa de ser o primeiro.
      assert.strictEqual(depois.adapters[depois.adapters.length - 1].identity, 'ALFA',
        'a ordem da composição não acompanhou a data nova');
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  // ── TC-ADP-17 — o boot diz o que compôs ───────────────────────────────────
  await it('TC-ADP-17: a composição se anuncia no boot, nomeando as origens e o contrato', async () => {
    // Processo filho: no processo da suíte o registry já está carregado, e o
    // que se mede aqui é o que o `cf logs` mostra quando o serviço sobe.
    const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(ROOT, 'srv/connectors/registry.js'))})`], {
      cwd: ROOT,
      env: { ...process.env, NODE_PATH: path.join(ROOT, 'node_modules') },
      encoding: 'utf8',
    });
    assert.strictEqual(r.status, 0, `o boot falhou: ${String(r.stderr).slice(0, 300)}`);
    const saida = `${r.stdout}${r.stderr}`;
    assert.match(saida, /\[adapters\] composição: AUDITLOG, S4_EVENTS, CF_EVENTS \(contrato 1\)/,
      `o boot não anunciou a composição: ${saida.slice(0, 300)}`);
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
