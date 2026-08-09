'use strict';

/**
 * excel.js — gerador STREAMING do artefato de evidência (`EVIDENCE_XLSX`).
 *
 * Adaptação do harvest ③ (gerador de Excel do Sentinel, lido, nunca
 * importado): de lá vem o modo `stream.xlsx.WorkbookWriter` escrevendo direto
 * num stream. A diferença de desenho é que aqui o stream vem de FORA — o
 * exporter liga a saída ao `putStream` do Object Store —, então este módulo
 * nunca abre arquivo, nunca monta chave e nunca sabe de tenant.
 *
 * Quatro restrições explicam cada linha do que está abaixo:
 *
 *  1. **Nada de dataset em memória** (P5 do PLAN): cada `addRow` faz
 *     `row.commit()`, que serializa a linha no ZIP e a descarta.
 *     `useSharedStrings: false` pelo mesmo motivo — a tabela de strings
 *     compartilhadas guardaria TODA string única do export até o fecho.
 *  2. **Um writer = um arquivo.** Rotação/particionamento
 *     (`XLSX_MAX_ROWS_PER_FILE`) é decisão do exporter: só ele pode abrir um
 *     stream por parte, porque só ele registra a parte no `ObjectRegistry`
 *     ANTES do primeiro byte (registry-first — ADR-0008/P2).
 *  3. **`views` e `columns` só valem antes da primeira linha.** O
 *     `WorksheetWriter` serializa `<sheetViews>` já no construtor e `<cols>` no
 *     primeiro `_writeRow`; definir depois é ignorado em silêncio.
 *  4. **Timestamp viaja como texto ISO-8601.** Célula de data no Excel é um
 *     serial que a planilha reinterpreta no fuso de quem abre — a evidência
 *     precisa mostrar exatamente o instante que o corpus NDJSON carrega.
 */

const ExcelJS = require('exceljs');

// ── Contrato do artefato ─────────────────────────────────────────────────────

/**
 * Header fixo da evidência (PROMPT ETAPA 3). Ordem é contrato: o exporter
 * monta o array de valores por POSIÇÃO, não por nome.
 */
const XLSX_HEADERS = ['occurredAt', 'eventType', 'actor', 'criticality', 'rule', 'matrix', 'source'];

const SHEET_NAME = 'Evidence';

/** Teto do Excel por célula: acima disso o arquivo abre corrompido. */
const CELL_LIMIT = 32767;
const TRUNCATE_AT = 30000;
const TRUNCATE_MARK = '…[TRUNCADO]';

const COLUMN_WIDTHS = {
  occurredAt: 26, eventType: 30, actor: 28,
  criticality: 14, rule: 32, matrix: 32, source: 24,
};
const DEFAULT_WIDTH = 22;

const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' } };
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203764' } };

// ── Normalização de célula ───────────────────────────────────────────────────

/**
 * Converte um valor cru do banco no que a célula aceita sem corromper o arquivo.
 * `null`/`undefined` viram célula vazia — nunca o texto "null", que o auditor
 * leria como dado.
 */
function cellValue(value) {
  if (value === undefined || value === null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value === 'boolean') return String(value);

  let text;
  if (typeof value === 'object') {
    try { text = JSON.stringify(value); } catch { text = String(value); }
  } else {
    text = String(value);
  }
  return text.length > CELL_LIMIT ? text.slice(0, TRUNCATE_AT) + TRUNCATE_MARK : text;
}

// ── Writer ───────────────────────────────────────────────────────────────────

/**
 * Abre um workbook streaming sobre `outStream`.
 *
 * @param {import('node:stream').Writable} outStream destino (o exporter liga ao upload)
 * @param {{ headers?: string[], sheetName?: string }} [options]
 * @returns {{ addRow(values: any[]): void, commit(): Promise<void>, _stats(): { rows: number } }}
 */
function createXlsxWriter(outStream, options = {}) {
  if (!outStream || typeof outStream.write !== 'function') {
    throw new TypeError('createXlsxWriter: outStream precisa ser um stream gravável');
  }

  const headers = Array.isArray(options.headers) && options.headers.length
    ? options.headers.slice()
    : XLSX_HEADERS.slice();

  // Falha do destino tem de virar rejeição do `commit()`. Sem esta captura o
  // `wb.commit()` fica pendurado para sempre (o 'finish' nunca chega) e o
  // exporter marcaria a parte como gravada sem byte nenhum no bucket.
  const streamFailed = new Promise((_resolve, reject) => { outStream.once('error', reject); });
  streamFailed.catch(() => {});

  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: outStream,
    useStyles: true,
    useSharedStrings: false,
  });
  wb.creator = 'MAV Context Engine';
  wb.created = new Date();

  const ws = wb.addWorksheet(options.sheetName || SHEET_NAME, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws.columns = headers.map((h) => ({ header: h, key: h, width: COLUMN_WIDTHS[h] || DEFAULT_WIDTH }));

  // A atribuição de `columns` já escreveu o texto do header na linha 1; aqui só
  // a formatação, antes de qualquer commit de linha.
  const headerRow = ws.getRow(1);
  headerRow.eachCell((cell) => { cell.font = HEADER_FONT; cell.fill = HEADER_FILL; });

  let rows = 0;
  let commitPromise = null;

  return {
    addRow(values) {
      if (commitPromise) throw new Error('createXlsxWriter: addRow após commit');
      const source = Array.isArray(values) ? values : [];
      // Percorre os HEADERS (não o array recebido): linha curta não desalinha
      // colunas e linha longa não injeta coluna fantasma no meio da evidência.
      const row = ws.addRow(headers.map((_h, i) => cellValue(source[i])));
      row.commit();
      rows += 1;
    },

    /** Fecha sheet + workbook. Resolve quando o `outStream` termina de escrever. */
    commit() {
      // `wb.commit()` já faz o commit da sheet aguardando o evento 'zipped' —
      // fechar a sheet por fora aqui pularia essa espera.
      if (!commitPromise) commitPromise = Promise.race([wb.commit(), streamFailed]).then(() => undefined);
      return commitPromise;
    },

    /** Diagnóstico de teste (padrão dos hooks `_` do repo) — não é contrato de produção. */
    _stats() { return { rows }; },
  };
}

module.exports = {
  XLSX_HEADERS,
  SHEET_NAME,
  CELL_LIMIT,
  createXlsxWriter,
};
