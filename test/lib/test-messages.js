#!/usr/bin/env node
'use strict';

// TC-I18N-3/4/5 — bundles de mensagem: paridade tripla, laziness e fallback.
//
// O que esta suíte protege, e por que cada caso existe:
//
//   a) DUAS FONTES DO MESMO TEXTO SÓ SOBREVIVEM SE ALGUÉM AS COMPARAR. O pt
//      vive no mapa embutido de `errors.js` (fallback, carregável sem CAP) E
//      nos bundles (a camada que traduz). Nada no runtime percebe se elas
//      divergirem: a mensagem continua saindo, só que a errada. TC-I18N-3
//      compara byte a byte e cobra o mesmo conjunto de chaves nos três
//      arquivos — é a única coisa que impede o drift silencioso (R1).
//
//   b) CHAVE SEM CONSUMIDOR É TÃO VERMELHA QUANTO CONSUMIDOR SEM CHAVE
//      (invariante 11 / P6). Um fragmento `detail_*` que ninguém chama é peso
//      morto que finge cobertura; um `msg('detail_x')` sem entrada no bundle
//      publica a chave crua na tela do cliente. Os dois eixos são varridos
//      sobre o código real de `srv/`.
//
//   c) O BUNDLE NÃO PODE CUSTAR O BOOT DO CAP. `errors.js` é carregado por
//      teste unitário e pelo worker sem servidor; se o `require` tocasse
//      disco/CAP, todo importador herdaria a dependência — a lição paga na
//      referência do Sentinel. TC-I18N-4 conta leituras de disco no require.
//
//   d) FALHA DE BUNDLE É CONTIDA, NUNCA EXCEÇÃO. Sem os arquivos, os CÓDIGOS
//      voltam ao pt embutido (o cliente vê mensagem certa em outro idioma) e
//      os FRAGMENTOS saem como chave crua (falha visível — eles não estão no
//      mapa de propósito, §3.1 do PLAN). Nenhum dos dois pode derrubar o
//      request.
//
// Node puro: sem banco, sem CAP, sem npm install — é justamente o que se prova.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const I18N = path.join(ROOT, '_i18n');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

/** Recarrega errors/messages do zero (os caches são de módulo). */
function recarrega() {
  for (const m of ['../../srv/lib/errors.js', '../../srv/lib/messages.js', '../../srv/lib/i18n-content.js']) {
    delete require.cache[require.resolve(m)];
  }
  return {
    errors: require('../../srv/lib/errors.js'),
    messages: require('../../srv/lib/messages.js'),
  };
}

/**
 * Remove comentários antes de varrer call sites.
 *
 * Sem isto, uma MENÇÃO em JSDoc (`msg('detail_x')` num exemplo de uso) conta
 * como consumidor e a chave órfã passa — o eixo anti-órfã viraria decorativo,
 * que é exatamente o defeito "declarar é ligar" que ele existe para pegar.
 * Medido na primeira execução desta suíte: o exemplo no JSDoc de `msg` em
 * `errors.js` mascarou `detail_window_from_missing`.
 */
function semComentarios(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split(/\r?\n/).map((l) => l.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

/** Todos os .js de srv/ (o universo de call sites). */
function arquivosSrv(dir = path.join(ROOT, 'srv'), acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) arquivosSrv(p, acc);
    else if (e.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}

(async () => {
  const { errors, messages } = recarrega();
  const { MESSAGES, buildError, msg, interpolate } = errors;
  const { parseProperties } = messages;

  const bundles = {
    base: parseProperties(fs.readFileSync(path.join(I18N, 'messages.properties'), 'utf8')),
    pt: parseProperties(fs.readFileSync(path.join(I18N, 'messages_pt.properties'), 'utf8')),
    en: parseProperties(fs.readFileSync(path.join(I18N, 'messages_en.properties'), 'utf8')),
  };

  await it('TC-I18N-3a: os 3 bundles têm EXATAMENTE o mesmo conjunto de chaves', async () => {
    const base = Object.keys(bundles.base).sort();
    const pt = Object.keys(bundles.pt).sort();
    const en = Object.keys(bundles.en).sort();
    assert.ok(base.length > 0, '_i18n/messages.properties vazio ou ilegível');
    assert.deepStrictEqual(pt, base, `messages_pt divergiu do base: ${JSON.stringify(diff(base, pt))}`);
    assert.deepStrictEqual(en, base, `messages_en divergiu do base: ${JSON.stringify(diff(base, en))}`);
    function diff(a, b) {
      return { faltando: a.filter((k) => !b.includes(k)), sobrando: b.filter((k) => !a.includes(k)) };
    }
  });

  await it('TC-I18N-3b: TODA chave de MESSAGES está nos 3 bundles, com o EN byte a byte igual', async () => {
    const codigos = Object.keys(MESSAGES);
    assert.ok(codigos.length >= 40, `MESSAGES encolheu inesperadamente: ${codigos.length}`);
    const semBundle = codigos.filter((k) => bundles.base[k] === undefined || bundles.pt[k] === undefined || bundles.en[k] === undefined);
    assert.deepStrictEqual(semBundle, [], `código sem entrada nos 3 bundles: ${semBundle.join(', ')}`);

    // O mapa embutido é o INGLÊS ([ADR-0032]) — é ele que sai quando o bundle
    // não pode ser lido. O arquivo base carrega o mesmo idioma padrão, então
    // base e en têm de bater com o mapa byte a byte; qualquer divergência aqui
    // é drift silencioso entre duas cópias do mesmo texto.
    const driftBase = codigos.filter((k) => bundles.base[k] !== MESSAGES[k]);
    const driftEn = codigos.filter((k) => bundles.en[k] !== MESSAGES[k]);
    assert.deepStrictEqual(driftBase, [], `messages.properties divergiu do mapa em: ${driftBase.join(', ')}`);
    assert.deepStrictEqual(driftEn, [], `messages_en.properties divergiu do mapa em: ${driftEn.join(', ')}`);

    // O português é idioma de primeira classe e tem de ser DIFERENTE do padrão
    // — bundle pt igual ao en significaria tradução que nunca aconteceu.
    const iguaisAoIngles = codigos.filter((k) => bundles.pt[k] === bundles.en[k]);
    assert.deepStrictEqual(iguaisAoIngles, [],
      `bundle pt repetindo o inglês (tradução ausente): ${iguaisAoIngles.join(', ')}`);

    // Acento sobrevive ao encoding (R5) — se o utf8 quebrar, isto acusa.
    assert.ok(bundles.pt.field_required.includes('é obrigatório'),
      `acentuação corrompida no bundle pt: ${bundles.pt.field_required}`);
  });

  await it('TC-I18N-3c: placeholders idênticos entre pt e en em TODAS as chaves', async () => {
    const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    const divergentes = Object.keys(bundles.base)
      .filter((k) => ph(bundles.pt[k]) !== ph(bundles.en[k]))
      .map((k) => `${k}: pt=[${ph(bundles.pt[k])}] en=[${ph(bundles.en[k])}]`);
    assert.deepStrictEqual(divergentes, [], `placeholder perdido/inventado na tradução:\n  ${divergentes.join('\n  ')}`);
  });

  await it('TC-I18N-3d: anti-órfã — toda chave detail_* tem call site, e todo call site tem chave', async () => {
    const usadas = new Set();
    for (const f of arquivosSrv()) {
      const src = semComentarios(fs.readFileSync(f, 'utf8'));
      for (const m of src.matchAll(/\bmsg\(\s*'([a-z0-9_]+)'/g)) usadas.add(m[1]);
    }
    const fragmentosNoBundle = Object.keys(bundles.base).filter((k) => k.startsWith('detail_'));
    assert.ok(fragmentosNoBundle.length >= 17, `esperava ≥17 fragmentos, achei ${fragmentosNoBundle.length}`);

    const semConsumidor = fragmentosNoBundle.filter((k) => !usadas.has(k));
    assert.deepStrictEqual(semConsumidor, [],
      `fragmento no bundle SEM call site em srv/ (peso morto fingindo cobertura): ${semConsumidor.join(', ')}`);

    const semChave = [...usadas].filter((k) => bundles.base[k] === undefined);
    assert.deepStrictEqual(semChave, [],
      `msg('<chave>') sem entrada no bundle — publicaria a chave crua na tela: ${semChave.join(', ')}`);
  });

  await it('TC-I18N-4a: require de errors.js NÃO toca disco (lazy — P4)', async () => {
    const real = fs.readFileSync;
    let leiturasDeBundle = 0;
    fs.readFileSync = function (p, ...rest) {
      if (String(p).includes('_i18n')) leiturasDeBundle++;
      return real.call(this, p, ...rest);
    };
    try {
      const { errors: e2 } = recarrega();
      assert.strictEqual(leiturasDeBundle, 0,
        `o require leu ${leiturasDeBundle} bundle(s) — todo importador passaria a herdar dependência de disco/boot`);
      // A PRIMEIRA mensagem é que resolve o bundle.
      e2.buildError('field_required', 400, { field: 'x' });
      assert.ok(leiturasDeBundle > 0, 'a primeira mensagem não leu o bundle — a camada i18n está inerte');
    } finally {
      fs.readFileSync = real;
      recarrega();
    }
  });

  await it('TC-I18N-4b: bundle ilegível → código volta ao INGLÊS embutido; fragmento vira chave crua', async () => {
    const { errors: e2, messages: m2 } = recarrega();
    const real = fs.readFileSync;
    m2._resetForTests();
    fs.readFileSync = function (p, ...rest) {
      if (String(p).includes('_i18n')) throw new Error('disco fora do ar');
      return real.call(this, p, ...rest);
    };
    try {
      // Mensagem-mãe: falha CONTIDA — sai o idioma padrão do mapa, sem exceção.
      const env = e2.buildError('extraction_window_invalid', 400, { detail: 'x' });
      assert.strictEqual(env.code, 'extraction_window_invalid');
      assert.strictEqual(env.status, 400);
      assert.strictEqual(env.message, 'Invalid extraction window: x');

      // Fragmento: falha VISÍVEL — chave crua, nunca texto corrompido (§3.1).
      assert.strictEqual(e2.msg('detail_window_from_missing'), 'detail_window_from_missing');
    } finally {
      fs.readFileSync = real;
      recarrega();
    }
  });

  await it('TC-I18N-5: sem locale, a saída é o mapa embutido byte a byte (idioma padrão)', async () => {
    const { errors: e2 } = recarrega();
    for (const [code, template] of Object.entries(e2.MESSAGES)) {
      const params = {};
      for (const m of String(template).matchAll(/\{(\w+)\}/g)) params[m[1]] = `«${m[1]}»`;
      const esperado = e2.interpolate(template, params);
      const obtido = e2.buildError(code, 400, params).message;
      assert.strictEqual(obtido, esperado, `regressão de texto embutido em '${code}'`);
    }
    // Placeholder sem param permanece literal (contrato §5).
    assert.strictEqual(e2.buildError('field_required', 400, {}).message, "The '{field}' field is required.");
    assert.strictEqual(e2.msg('detail_template_too_long', { length: 10 }), '10 characters — the cap is {max}');
    // E o português continua alcançável por override explícito.
    assert.strictEqual(e2.msg('field_required', { field: 'x' }, 'pt'), "O campo 'x' é obrigatório.");
  });

  void interpolate; void msg; void buildError;

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
