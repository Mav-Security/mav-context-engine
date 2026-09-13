#!/usr/bin/env node
'use strict';

// TC-E (ETAPA 3 do PROMPT_CTX_EVIDENCIA) — units dos GERADORES de artefato:
// `srv/lib/extract/excel.js` (evidência XLSX) e `srv/lib/extract/ndjson.js`
// (corpus NDJSON.gz).
//
// A prova aqui é contra streams REAIS (arquivo temporário do SO e `Writable`
// lento), nunca contra um duplo — o defeito que estes módulos podem esconder é
// exatamente de stream: arquivo que só o gerador consegue reler, linha perdida
// no gzip, ou um `write()` que ignora `false` e vai enfileirando o export
// inteiro na memória do worker.
//
// Cenários:
//   X1  header exato — `XLSX_HEADERS` é contrato posicional do exporter
//   X2  N linhas → arquivo VÁLIDO relido pelo exceljs (contagem + conteúdo)
//   X3  headers customizados são respeitados
//   X4  zero linhas → arquivo válido só com o header
//   X5  null/undefined não viram texto; string acima do teto do Excel trunca
//   X6  addRow após commit é recusado (nunca corrompe em silêncio)
//   X7  10k linhas num destino LENTO fecham sem estourar, e o arquivo relê
//   X8  destino que falha faz o commit REJEITAR (nunca pendurar)
//   N1  round-trip: gunzip → linhas → JSON.parse devolve o que entrou, na ordem
//   N2  saída é gzip de verdade (magic 1f 8b), não NDJSON em claro
//   N3  10k linhas num destino LENTO: o writer AGUARDOU o dreno (drains > 0)
//   N4  `\n` dentro de um valor não quebra a linha
//   N5  valor não serializável é recusado (nunca escreve "undefined")
//   N6  commit é idempotente e addLine após commit é recusado
//   N7  destino que falha aborta o export com o erro real (nunca pendura)
//
// Execução:  node test/lib/test-extract.js

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { once } = require('node:events');
const { Writable } = require('node:stream');

// `exceljs` é dependência instalável: ausente ⇒ SKIP de ambiente (§2 do
// testing.md). Erro vindo dos NOSSOS módulos é defeito e cai no throw.
let ExcelJS, excel, ndjson;
try {
  ExcelJS = require('exceljs');
  excel = require('../../srv/lib/extract/excel.js');
  ndjson = require('../../srv/lib/extract/ndjson.js');
} catch (e) {
  if (e && e.code === 'MODULE_NOT_FOUND' && /exceljs/.test(e.message || '')) {
    console.log('SKIP: exceljs não está instalado — rode `npm install` para habilitar esta suíte.');
    process.exit(42);
  }
  throw e;
}

const { XLSX_HEADERS, SHEET_NAME, CELL_LIMIT, createXlsxWriter } = excel;
const { createNdjsonWriter } = ndjson;

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try { await fn(); passed++; console.log(`PASS: ${name}`); }
  catch (e) { failed++; console.error(`FAIL: ${name}\n      ${e.stack || e.message}`); }
}

// ── Apoio ────────────────────────────────────────────────────────────────────

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-ctx-extract-'));
let seq = 0;
const tmpFile = (ext) => path.join(TMP, `art-${++seq}.${ext}`);

/**
 * Destino LENTO: `highWaterMark` mínimo + callback adiado a cada chunk. É o que
 * força `write()` a devolver `false` e revela quem não espera o dreno.
 */
function slowSink() {
  const chunks = [];
  const sink = new Writable({
    highWaterMark: 16,
    write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); setImmediate(cb); },
  });
  sink.chunks = chunks;
  return sink;
}

/** Destino que falha na primeira escrita — emula upload recusado pelo bucket. */
function sinkQueQuebra() {
  return new Writable({ write(_chunk, _enc, cb) { cb(new Error('upload falhou')); } });
}

/** Escreve um XLSX em arquivo real e devolve o caminho (fd já fechado). */
async function writeXlsxFile(rows, options) {
  const file = tmpFile('xlsx');
  const out = fs.createWriteStream(file);
  const closed = once(out, 'close'); // 'finish' não garante o fd fechado no Windows
  const w = createXlsxWriter(out, options);
  for (const r of rows) w.addRow(r);
  await w.commit();
  await closed;
  return { file, writer: w };
}

/** Relê o XLSX pelo exceljs — se o arquivo estiver corrompido, isto lança. */
async function readXlsx(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.worksheets[0];
  return { wb, ws };
}

/** Valores da linha sem o buraco do índice 0 (o array do exceljs é 1-based). */
const rowValues = (ws, n) => Array.from({ length: ws.columnCount }, (_, i) => ws.getRow(n).getCell(i + 1).value);

const gunzipLines = (buf) => zlib.gunzipSync(buf).toString('utf8').split('\n');

// ── Fixture ──────────────────────────────────────────────────────────────────

const makeRow = (i) => [
  `2026-08-0${(i % 9) + 1}T10:00:0${i % 10}Z`,
  `evt.tipo.${i % 7}`,
  `user${i}@mav.com.br`,
  ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'][i % 4],
  `Regra ${i % 13}`,
  `Matriz ${i % 3}`,
  `Fonte ${i % 2}`,
];

const makeEvent = (i) => ({
  eventId: `ev-${i}`,
  occurredAt: `2026-08-09T12:00:${String(i % 60).padStart(2, '0')}Z`,
  sourceId: `src-${i % 3}`,
  normalized: { eventType: `evt.tipo.${i % 7}`, actorId: `user${i}`, payload: { seq: i, ok: i % 2 === 0 } },
});

// ── Suíte ────────────────────────────────────────────────────────────────────

async function main() {
  await check('X1: XLSX_HEADERS é exatamente o contrato posicional da ETAPA 3', () => {
    // O exporter monta o array de valores por POSIÇÃO — reordenar aqui
    // desalinharia a evidência inteira sem erro nenhum em runtime.
    assert.deepStrictEqual(XLSX_HEADERS, [
      'occurredAt', 'eventType', 'actor', 'criticality', 'rule', 'matrix', 'source',
    ]);
  });

  await check('X2: 250 linhas geram XLSX válido — o exceljs relê contagem, header e conteúdo', async () => {
    const rows = Array.from({ length: 250 }, (_, i) => makeRow(i));
    const { file, writer } = await writeXlsxFile(rows);

    assert.ok(fs.statSync(file).size > 0, 'arquivo vazio');
    assert.strictEqual(writer._stats().rows, 250);

    const { ws } = await readXlsx(file);
    assert.strictEqual(ws.name, SHEET_NAME, 'nome da aba é o que o auditor recebe');
    assert.strictEqual(ws.columnCount, XLSX_HEADERS.length);
    assert.deepStrictEqual(rowValues(ws, 1), XLSX_HEADERS, 'header relido diverge');
    assert.strictEqual(ws.rowCount, 251, '1 header + 250 dados');
    assert.deepStrictEqual(rowValues(ws, 2), rows[0]);
    assert.deepStrictEqual(rowValues(ws, 251), rows[249]);
  });

  await check('X3: headers customizados substituem o default e definem a largura da linha', async () => {
    const headers = ['a', 'b', 'c'];
    const { file } = await writeXlsxFile([['1', '2', '3'], ['4', '5', '6']], { headers });
    const { ws } = await readXlsx(file);
    assert.deepStrictEqual(rowValues(ws, 1), headers);
    assert.strictEqual(ws.columnCount, 3);
    assert.deepStrictEqual(rowValues(ws, 3), ['4', '5', '6']);
  });

  await check('X4: zero linhas ainda produz arquivo válido só com o header', async () => {
    // Janela sem eventos é resultado legítimo: a parte tem de existir e abrir.
    const { file } = await writeXlsxFile([]);
    const { ws } = await readXlsx(file);
    assert.deepStrictEqual(rowValues(ws, 1), XLSX_HEADERS);
    assert.strictEqual(ws.rowCount, 1);
  });

  await check('X5: null/undefined não viram texto e string acima do teto do Excel é truncada', async () => {
    const gigante = 'x'.repeat(CELL_LIMIT + 5000);
    const { file } = await writeXlsxFile([[null, undefined, gigante, 42, true, { a: 1 }, new Date('2026-08-09T00:00:00Z')]]);
    const { ws } = await readXlsx(file);
    const v = rowValues(ws, 2);

    for (const vazio of [v[0], v[1]]) {
      // Célula vazia relê como `null`; o defeito que isto pega é o TEXTO
      // 'null'/'undefined' — que o auditor leria como dado do evento.
      assert.ok(vazio === null || vazio === '', `célula vazia esperada, veio ${JSON.stringify(vazio)}`);
      assert.notStrictEqual(vazio, 'null');
      assert.notStrictEqual(vazio, 'undefined');
    }
    assert.ok(String(v[2]).length <= CELL_LIMIT, 'célula acima do teto do Excel corromperia o arquivo');
    assert.ok(String(v[2]).endsWith('[TRUNCADO]'), 'truncagem tem de ser visível');
    assert.strictEqual(v[3], 42, 'número permanece numérico');
    assert.strictEqual(v[4], 'true');
    assert.strictEqual(v[5], '{"a":1}');
    assert.strictEqual(v[6], '2026-08-09T00:00:00.000Z', 'timestamp é texto ISO, não serial de planilha');
  });

  await check('X6: addRow após commit é recusado', async () => {
    const out = fs.createWriteStream(tmpFile('xlsx'));
    const closed = once(out, 'close');
    const w = createXlsxWriter(out);
    w.addRow(makeRow(0));
    await w.commit();
    await closed;
    assert.throws(() => w.addRow(makeRow(1)), /addRow após commit/);
  });

  await check('X7: 10k linhas num destino LENTO fecham sem estourar e o arquivo relê íntegro', async () => {
    // hwm=16 + callback adiado: o pipeline inteiro anda em contrapressão.
    const sink = slowSink();
    const w = createXlsxWriter(sink);
    for (let i = 0; i < 10000; i++) w.addRow(makeRow(i));
    await w.commit();

    const file = tmpFile('xlsx');
    fs.writeFileSync(file, Buffer.concat(sink.chunks));
    const { ws } = await readXlsx(file);
    assert.strictEqual(ws.rowCount, 10001);
    assert.deepStrictEqual(rowValues(ws, 1), XLSX_HEADERS);
    assert.deepStrictEqual(rowValues(ws, 10001), makeRow(9999));
  });

  await check('X8: destino que falha faz o commit REJEITAR — nunca pendurar', async () => {
    // Se o commit resolvesse (ou pendurasse) com o upload quebrado, o exporter
    // marcaria a parte como STORED sem byte nenhum no bucket.
    const w = createXlsxWriter(sinkQueQuebra());
    for (let i = 0; i < 10; i++) w.addRow(makeRow(i));
    await assert.rejects(() => w.commit(), /upload falhou/);
  });

  await check('N1: round-trip do NDJSON — gunzip devolve exatamente o que entrou, na ordem', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    const eventos = Array.from({ length: 3 }, (_, i) => makeEvent(i));
    for (const ev of eventos) await w.addLine(ev);
    await w.commit();

    const linhas = gunzipLines(Buffer.concat(sink.chunks));
    assert.strictEqual(linhas.pop(), '', 'toda linha termina em \\n, inclusive a última');
    assert.strictEqual(linhas.length, eventos.length);
    assert.deepStrictEqual(linhas.map((l) => JSON.parse(l)), eventos);
    assert.strictEqual(w._stats().lines, 3);
  });

  await check('N2: a saída é gzip de verdade, não NDJSON em claro', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    await w.addLine({ eventId: 'ev-0' });
    await w.commit();

    const buf = Buffer.concat(sink.chunks);
    assert.strictEqual(buf[0], 0x1f);
    assert.strictEqual(buf[1], 0x8b);
    assert.ok(!buf.includes(Buffer.from('eventId')), 'texto em claro no artefato = gzip não aplicado');
  });

  await check('N3: 10k linhas num destino LENTO — o writer aguardou o dreno e nada se perdeu', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    for (let i = 0; i < 10000; i++) await w.addLine(makeEvent(i));
    await w.commit();

    // drains > 0 prova que `write()` devolveu false e o writer PAROU: sem isso
    // o export inteiro se enfileiraria na memória do worker (P5).
    assert.ok(w._stats().drains > 0, 'nenhum dreno aguardado — backpressure ignorada');
    assert.strictEqual(w._stats().lines, 10000);

    const linhas = gunzipLines(Buffer.concat(sink.chunks));
    linhas.pop();
    assert.strictEqual(linhas.length, 10000);
    assert.deepStrictEqual(JSON.parse(linhas[0]), makeEvent(0));
    assert.deepStrictEqual(JSON.parse(linhas[9999]), makeEvent(9999));
  });

  await check('N4: quebra de linha dentro de um valor não quebra a linha do NDJSON', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    const ev = { eventId: 'ev-x', normalized: { msg: 'linha1\nlinha2\r\nlinha3', acento: 'ação' } };
    await w.addLine(ev);
    await w.addLine({ eventId: 'ev-y' });
    await w.commit();

    const linhas = gunzipLines(Buffer.concat(sink.chunks));
    linhas.pop();
    assert.strictEqual(linhas.length, 2, '\\n embutido virou separador');
    assert.deepStrictEqual(JSON.parse(linhas[0]), ev);
  });

  await check('N5: valor não serializável é recusado antes de sujar o corpus', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    await assert.rejects(() => w.addLine(undefined), /serializável/);
    await w.commit();
    const linhas = gunzipLines(Buffer.concat(sink.chunks));
    assert.deepStrictEqual(linhas, [''], 'nada foi escrito');
  });

  await check('N6: commit é idempotente e addLine após commit é recusado', async () => {
    const sink = slowSink();
    const w = createNdjsonWriter(sink);
    await w.addLine({ eventId: 'ev-0' });
    await w.commit();
    await w.commit(); // 2ª chamada não pode dar 'write after end' nem pendurar
    await assert.rejects(() => w.addLine({ eventId: 'ev-1' }), /addLine após commit/);
    const linhas = gunzipLines(Buffer.concat(sink.chunks));
    linhas.pop();
    assert.strictEqual(linhas.length, 1);
  });

  await check('N7: destino que falha aborta o export — rejeita, nunca pendura', async () => {
    // Com o destino morto o 'drain' nunca chega: quem não corre a espera contra
    // o erro fica pendurado até o teto de runtime do job. A rejeição pode vir do
    // `addLine` (se a contrapressão chegou antes) ou do `commit` — as duas
    // portas carregam o erro real do upload; travar não é opção em nenhuma.
    const w = createNdjsonWriter(sinkQueQuebra());
    await assert.rejects(async () => {
      for (let i = 0; i < 5000; i++) await w.addLine(makeEvent(i));
      await w.commit();
    }, /upload falhou/);
  });

  console.log(`\nResultado: ${passed} passed, ${failed} failed`);
}

// `process.exit` é síncrono e mataria um `finally` de promise: a limpeza do
// diretório temporário roda ANTES de qualquer saída.
main()
  .catch((e) => { failed++; console.error(`FAIL: erro inesperado na suíte\n      ${e.stack || e.message}`); })
  .then(() => {
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* temp do SO */ }
    console.log(failed === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failed} caso(s) falharam.\n`);
    process.exit(failed > 0 ? 1 : 0);
  });
