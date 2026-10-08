#!/usr/bin/env node
'use strict';

// Paridade entre o registry de política (srv/lib/ai/model-policy.js) e as fichas
// de capacidade de IA (docs/ai/FICHA_*.md, seção 2) — o limite 1 da guarda
// scripts/check-ai-capacidades.js (docs/ai/README.md §4): ela lê texto, e só um
// teste do projeto prova que o registry tem SÓ as operações das fichas.
//
//   TC-IAGP-1  as chaves do registry e as operações das fichas são o mesmo conjunto
//   TC-IAGP-2  o campo `capability` de cada operação é o ID da ficha que a lista
//   TC-IAGP-3  operação a mais no registry é acusada pelo nome (fixture)
//
// Comando: node test/lib/test-ia-registry-fichas.js
// Pré-condições de ambiente: nenhuma (só Node) — nunca SKIP.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR_FICHAS = path.join(ROOT, 'docs', 'ai');
const { _registry: REGISTRY } = require(path.join(ROOT, 'srv', 'lib', 'ai', 'model-policy.js'));

/** Operação → ID da ficha, lido da primeira tabela da seção 2 de cada ficha. */
function operacoesDasFichas(dir) {
  const mapa = new Map();
  for (const nome of fs.readdirSync(dir).filter((n) => /^FICHA_[A-Z0-9_]+\.md$/.test(n)).sort()) {
    const id = nome.slice('FICHA_'.length, -'.md'.length);
    const linhas = fs.readFileSync(path.join(dir, nome), 'utf8').replace(/\r\n/g, '\n').split('\n');
    const ini = linhas.findIndex((l) => /^## 2\.\s/.test(l));
    assert.ok(ini !== -1, `${nome}: sem a seção 2`);
    let coluna = -1;
    for (let i = ini + 1; i < linhas.length && !/^## /.test(linhas[i]); i++) {
      const l = linhas[i].trim();
      if (!l.startsWith('|')) continue;
      const celulas = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (coluna === -1) { coluna = celulas.findIndex((c) => /^opera/i.test(c)); continue; }
      if (celulas.every((c) => /^:?-+:?$/.test(c))) continue;
      const op = celulas[coluna].replace(/`/g, '');
      assert.ok(!mapa.has(op), `operação ${op} aparece em duas fichas: ${mapa.get(op)} e ${id}`);
      mapa.set(op, id);
    }
  }
  return mapa;
}

/** O que diverge entre um registry e o mapa das fichas. */
function divergencias(registry, mapa) {
  const doRegistry = Object.keys(registry).sort();
  return {
    semFicha: doRegistry.filter((op) => !mapa.has(op)),
    semRegistry: [...mapa.keys()].filter((op) => !Object.hasOwn(registry, op)).sort(),
    capacidadeErrada: doRegistry.filter((op) => mapa.has(op) && registry[op].capability !== mapa.get(op)),
  };
}

let passed = 0;
let failures = 0;
function caso(nome, fn) {
  try { fn(); passed += 1; console.log(`  ok  ${nome}`); }
  catch (e) { failures += 1; console.log(`  FAIL: ${nome} — ${e.message}`); }
}

const mapa = operacoesDasFichas(DIR_FICHAS);
const real = divergencias(REGISTRY, mapa);

caso('TC-IAGP-1: as chaves do registry e as operações das fichas são o mesmo conjunto', () => {
  assert.ok(mapa.size > 0, 'nenhuma operação lida das fichas — a varredura mediu o vazio');
  assert.deepStrictEqual(real.semFicha, [], `operação do registry sem ficha: ${real.semFicha.join(', ')}`);
  assert.deepStrictEqual(real.semRegistry, [], `operação de ficha sem registry: ${real.semRegistry.join(', ')}`);
});

caso('TC-IAGP-2: o campo capability de cada operação é o ID da ficha que a lista', () => {
  assert.deepStrictEqual(real.capacidadeErrada, [],
    `capability diverge da ficha: ${real.capacidadeErrada.map((op) => `${op} (${REGISTRY[op].capability} × ${mapa.get(op)})`).join(', ')}`);
});

caso('TC-IAGP-3: operação a mais no registry é acusada pelo nome', () => {
  const comExtra = { ...REGISTRY, 'copilot.extra': { capability: 'CONVERSA_DE_RECORTE' } };
  assert.deepStrictEqual(divergencias(comExtra, mapa).semFicha, ['copilot.extra']);
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
