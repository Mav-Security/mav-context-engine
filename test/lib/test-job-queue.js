#!/usr/bin/env node
'use strict';

// TC-F3-1/2 — units da fila: normalizador de retorno de DML e backoff
// (contrato 0/42/FAIL; node puro, sem @sap/cds).
//
// Por que estes dois isolados: o normalizador é o que decide "venci o claim /
// mantenho a posse" — um shape mal lido vira job duplicado ou fila parada; o
// backoff é o que impede tempestade de retry. Ambos são funções puras, então
// merecem prova exaustiva barata antes da integração.

const assert = require('node:assert');
const { affectedRows, backoffSeconds, claim, SQL, TABLE } = require('../../srv/lib/job-queue.js');

let failures = 0;
let passed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

check('TC-F3-1: shapes REAIS dos adaptadores (contrato medido — ADR-0020)', () => {
  assert.strictEqual(affectedRows({ changes: 1 }), 1, '@cap-js/sqlite e @cap-js/hana');
  assert.strictEqual(affectedRows({ changes: 0 }), 0);
  assert.strictEqual(affectedRows({ changes: 7 }), 7);
  assert.strictEqual(affectedRows({ rowCount: 1 }), 1, 'defensivo (adaptador PG-like)');
  assert.strictEqual(affectedRows(1), 1, 'número cru');
  assert.strictEqual(affectedRows(0), 0);
});

check('TC-F3-1: shape desconhecido vira 0 (lado seguro), nunca NaN', () => {
  const captured = [];
  const logger = { warn: (...a) => captured.push(a.join(' ')) };
  for (const weird of [{}, { affected: 3 }, 'ok', true, { changes: 'muitas' }, { changes: NaN }]) {
    const r = affectedRows(weird, logger);
    assert.strictEqual(r, 0, `shape ${JSON.stringify(weird)} deveria virar 0, veio ${r}`);
    assert.ok(!Number.isNaN(r), 'NaN escapou — comparação com 1 daria sempre false em silêncio');
  }
  assert.ok(captured.length >= 4, 'shape desconhecido precisa avisar no log');
  // null/undefined são ausência de retorno, não shape estranho: 0 sem ruído.
  const quiet = [];
  affectedRows(undefined, { warn: (...a) => quiet.push(a) });
  affectedRows(null, { warn: (...a) => quiet.push(a) });
  assert.strictEqual(quiet.length, 0);
});

check('TC-F3-1: array (SELECT-like) conta linhas', () => {
  assert.strictEqual(affectedRows([]), 0);
  assert.strictEqual(affectedRows([{}, {}]), 2);
});

check('TC-F3-2: backoff cresce exponencialmente e satura no teto', () => {
  assert.strictEqual(backoffSeconds(0, 30, 3600), 30);
  assert.strictEqual(backoffSeconds(1, 30, 3600), 60);
  assert.strictEqual(backoffSeconds(2, 30, 3600), 120);
  assert.strictEqual(backoffSeconds(3, 30, 3600), 240);
  assert.strictEqual(backoffSeconds(10, 30, 3600), 3600, 'satura no teto');
  assert.strictEqual(backoffSeconds(100, 30, 3600), 3600, 'nunca estoura o teto');
  // Sempre finito e positivo — nada de Infinity virando scheduledAt inválido.
  for (const n of [0, 1, 5, 50, 1000]) {
    const v = backoffSeconds(n);
    assert.ok(Number.isFinite(v) && v > 0, `backoff(${n}) = ${v}`);
  }
});

check('TC-F3-2: entradas inválidas de attempts caem no piso, não quebram', () => {
  for (const bad of [undefined, null, -1, NaN, 'três']) {
    assert.strictEqual(backoffSeconds(bad, 30, 3600), 30, `attempts=${bad}`);
  }
  assert.strictEqual(backoffSeconds(1.9, 30, 3600), 60, 'fração é truncada');
});

// ── Invariantes estruturais do SQL (guardas grepáveis, lição L4/L8) ─────────

check('TC-F3-1b: TODA escrita de fecho/renovação carrega o predicado de posse', () => {
  const fencedStatements = ['renew', 'complete', 'failRetry', 'failTerminal', 'release', 'reapRequeue', 'reapFail'];
  for (const key of fencedStatements) {
    const sql = SQL[key];
    assert.ok(sql, `statement '${key}' ausente`);
    assert.match(sql, /lockedBy\s*=\s*\?/, `'${key}' sem fencing por dono`);
    assert.match(sql, /status\s*=\s*'RUNNING'/, `'${key}' sem guarda de estado RUNNING`);
  }
});

check('TC-F3-1b: claim exige QUEUED e janela; só ele incrementa attempts', () => {
  assert.match(SQL.claim, /status\s*=\s*'QUEUED'/, 'claim sem guarda de estado');
  assert.match(SQL.claim, /scheduledAt\s*<=\s*\?/, 'claim ignoraria agendamento futuro');
  assert.match(SQL.claim, /attempts\s*=\s*attempts\s*\+\s*1/, 'claim não conta a tentativa');

  const increments = Object.entries(SQL).filter(([, s]) => /attempts\s*=\s*attempts\s*\+\s*1/.test(s));
  assert.deepStrictEqual(increments.map(([k]) => k), ['claim'], 'attempts incrementado fora do claim');

  const decrements = Object.entries(SQL).filter(([, s]) => /attempts\s*=\s*attempts\s*-\s*1/.test(s));
  assert.deepStrictEqual(decrements.map(([k]) => k), ['release'], 'attempts decrementado fora do shutdown');

  // O reaper NÃO conta tentativa (contrato: attempts = execuções iniciadas).
  assert.ok(!/attempts\s*=/.test(SQL.reapRequeue), 'reaper alterando attempts');
  assert.ok(!/attempts\s*=/.test(SQL.reapFail), 'reaper alterando attempts');
});

check('TC-F3-1c: todo SELECT usa alias QUOTADO em cada coluna projetada', () => {
  // Discriminador do finding F1 (visto em runtime real): identificador não
  // quotado é dobrado para MAIÚSCULAS no resultado do HANA (`row.kind` →
  // undefined), enquanto o sqlite ecoa a caixa pedida. Sem este caso, a
  // divergência só aparece em produção — que foi exatamente o que aconteceu.
  const selects = Object.entries(SQL).filter(([, s]) => /^\s*SELECT/i.test(s));
  assert.ok(selects.length >= 3, 'esperava ao menos 3 SELECTs na lib');

  for (const [key, sql] of selects) {
    const projection = sql.slice(sql.search(/SELECT/i) + 6, sql.search(/\sFROM\s/i));
    const columns = projection.split(',').map((c) => c.trim()).filter(Boolean);
    for (const col of columns) {
      assert.match(
        col, /\sAS\s+"[A-Za-z_][A-Za-z0-9_]*"$/,
        `'${key}': coluna sem alias quotado → ${col} (o HANA devolveria em MAIÚSCULAS)`
      );
    }
  }
});

check('TC-F3-1b: todo SQL é parametrizado e aponta a tabela da fila', () => {
  for (const [key, sql] of Object.entries(SQL)) {
    assert.ok(sql.includes(TABLE), `'${key}' não referencia ${TABLE}`);
    // Nenhum literal de string interpolável além dos estados/erros fixos:
    const suspicious = sql.match(/'\$\{|\+\s*\w+\s*\+/);
    assert.strictEqual(suspicious, null, `'${key}' parece concatenar valor no SQL`);
  }
});

// ── Contrato do driver: payload NCLOB volta Buffer no SQL nativo ────────────
// Defeito REAL medido no DEV em 2026-08-19 (F6b): a retenção lia janela 0 e
// anunciava "janela desligada" porque o Buffer era tratado como payload já
// parseado. Um teste que só checasse `JSON.parse` não pegaria — `JSON.parse`
// aceita Buffer por coerção; o que quebra é quem discrimina por `typeof`.
async function checkAsync(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

(async () => {
  await checkAsync('TC-F3-3: claim normaliza payload Buffer (NCLOB do HANA) para string', async () => {
    const cru = JSON.stringify({ RETENTION_EVENTS_DAYS: 30 });
    const dbFake = {
      async run(sql) {
        if (sql === SQL.candidates) {
          return [{
            ID: 'j1', kind: 'RETENTION', attempts: 0, maxAttempts: 2, runtimeCapSeconds: 300,
            payload: Buffer.from(cru, 'utf8'),          // <- como o hdb devolve NCLOB
            source_ID: null, matrix_ID: null,
          }];
        }
        return { changes: 1 };                           // claim vence
      },
    };
    const job = await claim(dbFake, { owner: 'w1', now: Date.now() });
    assert.ok(job, 'claim não devolveu job');
    assert.strictEqual(typeof job.payload, 'string', `payload chegou como ${job.payload?.constructor?.name}`);
    assert.strictEqual(JSON.parse(job.payload).RETENTION_EVENTS_DAYS, 30);
    // O consumidor que discrimina por typeof precisa enxergar as chaves.
    const comoRetencaoLe = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload;
    assert.strictEqual(comoRetencaoLe.RETENTION_EVENTS_DAYS, 30, 'knob invisível — janela cairia para o default 0');
  });

  await checkAsync('TC-F3-3b: payload string e payload ausente atravessam intactos', async () => {
    const mk = (p) => ({
      async run(sql) {
        if (sql === SQL.candidates) {
          return [{ ID: 'j1', kind: 'SCAN', attempts: 0, maxAttempts: 2, runtimeCapSeconds: 300, payload: p, source_ID: 's1', matrix_ID: null }];
        }
        return { changes: 1 };
      },
    });
    const comString = await claim(mk('{"a":1}'), { owner: 'w', now: Date.now() });
    assert.strictEqual(comString.payload, '{"a":1}');
    const semPayload = await claim(mk(null), { owner: 'w', now: Date.now() });
    assert.strictEqual(semPayload.payload, null, 'null virou a string "null"');
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})();
