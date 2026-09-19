#!/usr/bin/env node
'use strict';

// N6/N7: sede única, consumidores reais e vereditos de recuperação de JSON.
// Execução: node test/lib/test-norma-helpers.js [raiz isolada para mutações].
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
let passed = 0, failed = 0;
function caso(nome, fn) {
  try { fn(); passed++; console.log('PASS: ' + nome); }
  catch (e) { failed++; console.error('FAIL: ' + nome + ': ' + e.message); }
}
try { require.resolve('@sap/cds'); }
catch { console.log('SKIP: instalar dependências com npm install para carregar os serviços CAP'); process.exit(42); }

const { readPositiveIntEnv } = require(path.join(ROOT, 'srv/lib/destinations.js'));
const { positiveIntEnv } = require(path.join(ROOT, 'srv/service.js'))._testables;
const { parseRespostaChat } = require(path.join(ROOT, 'srv/ai-service.js'))._testables;
const { extrairJson } = require(path.join(ROOT, 'srv/lib/ai/json-response.js'));

// Probe no módulo real: mantém os imports relativos e observa o knob privado
// usado pelo executor, sem ampliar a superfície de produção.
const arquivo = path.join(ROOT, 'srv/lib/extract/exporter.js');
const exporter = new Module(arquivo, module);
exporter.filename = arquivo;
exporter.paths = Module._nodeModulePaths(path.dirname(arquivo));
exporter._compile(fs.readFileSync(arquivo, 'utf8') + '\nmodule.exports.__onda6 = { positiveIntEnv, pageSize };', arquivo);

function arquivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? arquivos(p) : e.name.endsWith('.js') ? [p] : [];
  });
}
caso('TC-N6-UNICA', () => {
  const definicoes = arquivos(path.join(ROOT, 'srv')).flatMap(p =>
    [...fs.readFileSync(p, 'utf8').matchAll(/function\s+(?:readPositiveIntEnv|positiveIntEnv)\s*\(/g)].map(() => p));
  assert.deepEqual(definicoes, [path.join(ROOT, 'srv/lib/destinations.js')], 'leitor numérico deve ter uma definição');
  assert.equal(positiveIntEnv, readPositiveIntEnv, 'service precisa importar a sede');
  assert.equal(exporter.exports.__onda6.positiveIntEnv, readPositiveIntEnv, 'exporter precisa importar a sede');
});

const chave = 'EXPORT_PAGE_SIZE', anterior = process.env[chave];
try {
  for (const [nome, valor, esperado] of [
    ['EXPONENCIAL', '12e5', 2000], ['FRACAO-CONSUMIDOR', '1.5', 2000],
    ['HEX', '0x10', 2000], ['VAZIO', '', 2000], ['AUSENTE', undefined, 2000],
    ['VALIDO', ' 42 ', 42], ['ZERO', '0', 2000], ['NEGATIVO', '-5', 2000]
  ]) {
    caso('TC-N6-' + nome, () => {
      if (valor === undefined) delete process.env[chave]; else process.env[chave] = valor;
      assert.equal(readPositiveIntEnv(chave, 2000), esperado, 'sede');
      assert.equal(positiveIntEnv(chave, 2000), esperado, 'service');
      assert.equal(exporter.exports.__onda6.pageSize(), esperado, 'knob consumido pelo exporter');
    });
  }
} finally {
  if (anterior === undefined) delete process.env[chave]; else process.env[chave] = anterior;
}

for (const [nome, bruto, objeto, answer, degraded] of [
  ['VAZIO', '', null, '', true],
  ['PROSA', 'texto bruto', null, 'texto bruto', true],
  ['OBJETO', '{"answer":"x"}', { answer: 'x' }, 'x', false],
  ['CERCA-TEXTO', 'pre {"answer":"x"} pos', { answer: 'x' }, 'x', false],
  ['CERCA', '```json\n{"answer":"x"}\n```', { answer: 'x' }, 'x', false],
  ['CERCA-SEGUIDA-TEXTO', '```json\n{"answer":"x"}\n``` trailing', null, '```json\n{"answer":"x"}\n``` trailing', true],
  ['ANSWER-NUMERICO', '{"answer":123}', { answer: 123 }, '{"answer":123}', true],
  ['SEM-ANSWER', '{"a":1}', { a: 1 }, '{"a":1}', true],
  ['ARRAY', '[]', null, '[]', true]
]) {
  caso('TC-N7-' + nome, () => {
    assert.deepEqual(extrairJson(bruto), objeto, 'extração compartilhada');
    assert.deepEqual(parseRespostaChat(bruto), { answer, anchorIds: [], followUps: [], degraded }, 'chat preserva sua camada de contrato');
  });
}
caso('TC-N7-CONSUMIDORES', () => {
  const definicoes = arquivos(path.join(ROOT, 'srv')).flatMap(p =>
    [...fs.readFileSync(p, 'utf8').matchAll(/function\s+extrairJson\s*\(/g)].map(() => p));
  assert.deepEqual(definicoes, [path.join(ROOT, 'srv/lib/ai/json-response.js')]);
  const planner = fs.readFileSync(path.join(ROOT, 'srv/lib/ai/analysis-planner.js'), 'utf8');
  assert.match(planner, /require\('\.\/json-response'\)/);
  assert.ok(planner.includes('extrairJson(r && r.content)'), 'planner deve consumir a extração da resposta');
});
console.log(failed === 0 ? `OK — ${passed} caso(s), nenhum falhou.` : `${failed} caso(s) falharam.`);
console.log(`Resultado: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
