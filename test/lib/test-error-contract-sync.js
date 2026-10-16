#!/usr/bin/env node
'use strict';

// TC-GC-3 — o §6 do contrato de erro e o `MESSAGES` de `srv/lib/errors.js` são
// duas metades da MESMA verdade, e nada garantia que continuassem iguais.
//
// O drift acontece nas DUAS direções, e as duas doem:
//
//   código sem doc  → o cliente recebe um `error.code` que não está em lugar
//                     nenhum do contrato. Como o contrato é o que ele lê para
//                     decidir por qual code rotear (§1.1), a chave existe para
//                     o produto e não existe para quem integra.
//   doc sem código  → o contrato promete uma condição que ninguém emite. O
//                     cliente escreve o tratamento, testa, não dispara nunca, e
//                     descobre tarde que o galho estava morto.
//
// Há um terceiro caso, que é o motivo de a §6.3 existir: chave DELIBERADAMENTE
// reservada — nome congelado antes do emissor, para a primeira validação que
// precisar da condição não inventar outro nome. Reservar é legítimo; o que não
// pode é a reserva virar estacionamento eterno. Por isso a §6.3 é ALLOWLIST
// EXCLUSIVA: no dia em que a chave ganha emissor, ela TEM de mudar de tabela, e
// é este teste que força o movimento.
//
// Quarto eixo, o mais silencioso: chave em `MESSAGES` com entrada no doc mas
// SEM call site. Ninguém emite, ninguém percebe — o par código+doc está
// coerente e a condição não existe. Daí a varredura de call sites.
//
// ESCOPO: código e status das fábricas exportadas; os desfechos FILTERED
// viajam no resultado bem-sucedido (200). Os fragmentos `detail_*` dos bundles NÃO
// entram — não são code, não estão em `MESSAGES` (contrato §5.1), e quem os
// guarda é `test/lib/test-messages.js` (paridade MESSAGES ↔ bundles). Este
// arquivo guarda MESSAGES ↔ doc §6. Complementares, sem sobreposição.
//
// Node puro: `errors.js` é carregável com require direto, sem CAP e sem
// npm install (contrato do módulo) — por isso esta suíte nunca SKIPa.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const errors = require('../../srv/lib/errors.js');
const { MESSAGES } = errors;

const ROOT = path.resolve(__dirname, '../..');
const DOC = path.join(ROOT, 'docs/api/00_Contrato_de_Erro.md');
const SRV = path.join(ROOT, 'srv');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ═══ Parsing do doc ══════════════════════════════════════════════════════════

/** Recorte da região do §6 — de `## 6.` até `## 7.`, exclusivo. */
function docRegion(doc, from = /^## 6\./m, to = /^## 7\./m) {
  const ini = doc.search(from);
  const fim = doc.search(to);
  if (ini < 0 || fim < 0 || fim <= ini) {
    throw new Error('não achei a região do §6 no contrato — os headings mudaram de forma');
  }
  return doc.slice(ini, fim);
}

/**
 * Códigos de uma região: SÓ a 1ª coluna de linha de tabela (`| \`code\` |`).
 *
 * A âncora de início de linha + primeira coluna é o que separa "documentado"
 * de "mencionado": `source_destination_taken` aparecia em PROSA dentro da
 * coluna "Quando" de `entity_duplicate_key` muito antes de ter família própria
 * (medido em 2026-08-17). Um parser que buscasse ocorrência solta teria
 * nascido com falso-verde — e um guard que nasce verde por engano nunca é
 * revisado.
 */
function tableCodes(region) {
  const out = new Set();
  for (const linha of region.split(/\r?\n/)) {
    const m = /^\|\s*`([a-z][a-z0-9_]*)`\s*\|/.exec(linha);
    if (m) out.add(m[1]);
  }
  return out;
}

/** Idem, mas só dentro da subseção `### 6.3` (as reservadas). */
function reservedCodes(region) {
  const i = region.search(/^### 6\.3/m);
  if (i < 0) throw new Error('§6.3 (famílias reservadas) não existe no contrato');
  return tableCodes(region.slice(i));
}

// ═══ Varredura de call sites ═════════════════════════════════════════════════

function jsFiles(dir) {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.isFile() && p.endsWith('.js')) out.push(p);
    }
  })(dir);
  return out;
}

const camel = (snake) => snake.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

/**
 * Onde cada chave é EMITIDA: builder camelCase invocado (`sourceDestinationTaken(`)
 * ou o literal da chave, sempre FORA de `srv/lib/errors.js` — o próprio módulo
 * de erros não conta como emissor (é onde a chave nasce, não onde é usada).
 *
 * Comentários são removidos antes da varredura: chave citada em JSDoc não é
 * call site, e contá-la faria o eixo passar por prosa (a armadilha que já
 * mordeu na entrega de i18n).
 *
 * @returns {Map<string, string[]>} chave → ['arquivo:linha', …]
 */
function scanCallSites(files, keys) {
  const mapa = new Map(keys.map((k) => [k, []]));
  const patterns = new Map(keys.map((k) => [k, new RegExp(`\\b${camel(k)}\\s*\\(|['"\`]${k}['"\`]`)]));
  for (const abs of files) {
    if (abs.endsWith(`${path.sep}errors.js`)) continue;
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    const linhas = semComentarios(fs.readFileSync(abs, 'utf8')).split(/\r?\n/);
    linhas.forEach((linha, i) => {
      for (const k of keys) if (patterns.get(k).test(linha)) mapa.get(k).push(`${rel}:${i + 1}`);
    });
  }
  return mapa;
}

/** Remove comentários de bloco e de linha preservando a contagem de linhas. */
function semComentarios(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/.*$/gm, (m, p) => p + ' '.repeat(Math.max(0, m.length - p.length)));
}

// ═══ Execução ════════════════════════════════════════════════════════════════

console.log('\n── TC-GC-3: paridade bidirecional MESSAGES ↔ §6 do contrato ──');

const doc = fs.readFileSync(DOC, 'utf8');
const linhasDoc = doc.split(/\r?\n/).length;
const regiao = docRegion(doc);
const reservadas = reservedCodes(regiao);
const todas = tableCodes(regiao);
const documentadas = new Set([...todas].filter((k) => !reservadas.has(k)));
const implementadas = new Set(Object.keys(MESSAGES));
const callSites = scanCallSites(jsFiles(SRV), [...implementadas]);

function tableStatuses(region) {
  const out = new Map();
  let colunaStatus = -1;
  for (const linha of region.split(/\r?\n/)) {
    const colunas = linha.split('|');
    if (/^\s*Chave/.test(colunas[1] || '')) {
      colunaStatus = colunas.findIndex(c => /^\s*Status\b/.test(c));
      continue;
    }
    const chave = /^\s*`([a-z][a-z0-9_]*)`\s*$/.exec(colunas[1] || '');
    const status = /^\s*(\d{3})(?:\s*\([^)]*\))?\s*$/.exec(colunas[colunaStatus] || '');
    if (chave && status) {
      if (!out.has(chave[1])) out.set(chave[1], new Set());
      out.get(chave[1]).add(Number(status[1]));
    }
  }
  return out;
}

console.log(`     ${implementadas.size} implementadas · ${documentadas.size} documentadas · `
  + `${reservadas.size} reservadas (§6.3) · doc com ${linhasDoc} linhas`);

// ── Anti-vazio primeiro ──────────────────────────────────────────────────────

check('anti-vacuidade: os três corpora têm tamanho plausível', () => {
  assert.ok(implementadas.size >= 30, `${implementadas.size} chaves em MESSAGES — piso 30`);
  assert.ok(documentadas.size >= 30, `${documentadas.size} documentadas — piso 30; o parser do doc quebrou?`);
  assert.ok(reservadas.size >= 10, `${reservadas.size} reservadas — piso 10; a §6.3 esvaziou sem ninguém notar?`);
  assert.ok(linhasDoc >= 250, `contrato com ${linhasDoc} linhas — piso 250`);
});

// ── Os quatro eixos ──────────────────────────────────────────────────────────

check('todo código implementado está documentado numa tabela do §6', () => {
  const orfas = [...implementadas].filter((k) => !documentadas.has(k)).sort();
  assert.deepStrictEqual(orfas, [],
    'chaves em MESSAGES sem linha de tabela no §6 — o cliente receberia um code que o contrato não explica:\n  - '
    + orfas.join('\n  - '));
});

check('toda chave documentada (fora da §6.3) tem implementação', () => {
  const fantasmas = [...documentadas].filter((k) => !implementadas.has(k)).sort();
  assert.deepStrictEqual(fantasmas, [],
    'o contrato promete condições que ninguém emite — mova para a §6.3 ou implemente:\n  - ' + fantasmas.join('\n  - '));
});

check('§6.3 é EXCLUSIVA: nenhuma reservada ganhou emissor sem mudar de tabela', () => {
  const promovidas = [...reservadas].filter((k) => implementadas.has(k)).sort();
  assert.deepStrictEqual(promovidas, [],
    'reservada com emissor — tire da §6.3 e documente quem emite e quando:\n  - ' + promovidas.join('\n  - '));
});

check('todo código implementado tem ao menos 1 call site em srv/ (fora de errors.js)', () => {
  const inertes = [...implementadas].filter((k) => callSites.get(k).length === 0).sort();
  assert.deepStrictEqual(inertes, [],
    'chave definida e documentada que NINGUÉM emite — o par código+doc está coerente e a condição não existe:\n  - '
    + inertes.join('\n  - '));
});

// ── DISCRIMINADORES ──────────────────────────────────────────────────────────

check('TC-GC-3: CODE e STATUS de cada fábrica exportada casam com §6', () => {
  const statuses = tableStatuses(regiao);
  let conferidas = 0;
  for (const chave of implementadas) {
    const fabrica = errors[camel(chave)];
    if (typeof fabrica !== 'function') continue;
    const erro = fabrica('sonda', 'sonda', 'sonda', 'sonda');
    assert.strictEqual(erro.code, chave, `${camel(chave)} emite outro code`);
    assert.ok(statuses.get(chave)?.has(erro.status), `${chave}: ${erro.status} diverge do contrato`);
    conferidas++;
  }
  assert.ok(conferidas >= 50, `${conferidas} fábricas — piso 50`);
  assert.deepStrictEqual([...implementadas].filter(k => typeof errors[camel(k)] !== 'function').sort(),
    ['ai_chat_content_filtered', 'ai_content_filtered', 'ai_narrative_content_filtered', 'ai_narrative_unreadable'],
    'chave sem fábrica e sem desfecho conferido');
  const { respostaDe } = require('../../srv/ai-service.js')._testables;
  const resultados = [respostaDe({ outcome: 'FILTERED', finding_ID: 'sonda' }, { cached: false })];
  assert.deepStrictEqual([...statuses.get('ai_chat_content_filtered')], [200]);
  for (const resultado of resultados) {
    assert.deepStrictEqual([...statuses.get(resultado.code)], [200], `${resultado.code}: desfecho deve ser 200`);
    assert.strictEqual(resultado.outcome, 'FILTERED');
    assert.ok(!Object.hasOwn(resultado, 'status'), 'resultado normal não é envelope de rejeição');
  }
  // A narrativa: os dois desfechos sem texto, pelo `resultadoDe` dela. A chave é
  // conferida LITERAL — é o que dá asserção à troca da chave do filtro (F1).
  const { resultadoDe } = require('../../srv/lib/ai/narrative.js')._testables;
  for (const [outcome, chave] of [['FILTERED', 'ai_narrative_content_filtered'], ['UNREADABLE', 'ai_narrative_unreadable']]) {
    const resultado = resultadoDe({ outcome, locale: 'en', output: null, anchors: '{}' }, { cached: false });
    assert.strictEqual(resultado.code, chave, `narrativa ${outcome}: code '${resultado.code}', esperado '${chave}'`);
    assert.deepStrictEqual([...statuses.get(resultado.code)], [200], `${resultado.code}: desfecho deve ser 200`);
    assert.strictEqual(resultado.outcome, outcome);
    assert.ok(!Object.hasOwn(resultado, 'status'), 'resultado normal não é envelope de rejeição');
  }
});

check('DISCRIMINADOR: status lê a coluna correta e distingue 200 de 422', () => {
  const statuses = tableStatuses('| Chave | Uso | Status | Params |\n| `filtrado` | menciona 422 na explicação | 200 (no resultado) | — |');
  assert.deepStrictEqual([...statuses.get('filtrado')], [200]);
  assert.ok(!statuses.get('filtrado').has(422));
});

check('DISCRIMINADOR: tableCodes lê a 1ª COLUNA, nunca menção em prosa', () => {
  const sintetico = [
    '| Chave | Uso |',
    '|---|---|',
    '| `chave_de_verdade` | onde existe erro mais específico (`chave_so_citada`), ele vem antes |',
    'texto solto mencionando `outra_citada` fora de tabela',
  ].join('\n');
  const lidas = tableCodes(sintetico);
  assert.ok(lidas.has('chave_de_verdade'), 'não leu a chave da 1ª coluna');
  assert.ok(!lidas.has('chave_so_citada'), 'contou menção em prosa DENTRO da célula como documentada');
  assert.ok(!lidas.has('outra_citada'), 'contou texto fora de tabela como documentada');
});

check('DISCRIMINADOR: implementada sem doc é acusada nominalmente', () => {
  const impl = new Set(['field_required', 'chave_orfa']);
  const docs = new Set(['field_required']);
  const orfas = [...impl].filter((k) => !docs.has(k));
  assert.deepStrictEqual(orfas, ['chave_orfa'], 'o eixo código→doc não acusaria a órfã');
});

check('DISCRIMINADOR: documentada sem impl é acusada nominalmente', () => {
  const impl = new Set(['field_required']);
  const docs = new Set(['field_required', 'chave_fantasma']);
  const fantasmas = [...docs].filter((k) => !impl.has(k));
  assert.deepStrictEqual(fantasmas, ['chave_fantasma'], 'o eixo doc→código não acusaria o fantasma');
});

check('DISCRIMINADOR: reservada que ganhou emissor é acusada', () => {
  const regiaoSintetica = [
    '## 6. Famílias',
    '| Chave | Uso |', '|---|---|', '| `field_required` | x |',
    '### 6.3 Famílias reservadas',
    '| Chave | Uso |', '|---|---|', '| `entity_state_changed` | y |',
  ].join('\n');
  const res = reservedCodes(regiaoSintetica);
  const implSintetica = new Set(['field_required', 'entity_state_changed']);
  const promovidas = [...res].filter((k) => implSintetica.has(k));
  assert.deepStrictEqual(promovidas, ['entity_state_changed'], 'a exclusividade da §6.3 não morde');
});

check('DISCRIMINADOR: chave sem call site é acusada, e JSDoc não conta como emissor', () => {
  const tmp = path.join(ROOT, 'test', 'lib', '.tmp-callsite-probe');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    fs.writeFileSync(path.join(tmp, 'usa.js'), 'req.reject(fieldRequired("x"));\n', 'utf8');
    fs.writeFileSync(path.join(tmp, 'so-comenta.js'),
      '/** exemplo: chaveInerte() e a chave \'chave_inerte\' */\n// outra menção: chaveInerte()\nconst x = 1;\n', 'utf8');
    const m = scanCallSites(jsFiles(tmp), ['field_required', 'chave_inerte']);
    assert.ok(m.get('field_required').length >= 1, 'não achou o call site real');
    assert.strictEqual(m.get('chave_inerte').length, 0,
      `contou menção em COMENTÁRIO como call site: ${m.get('chave_inerte').join(', ')}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
