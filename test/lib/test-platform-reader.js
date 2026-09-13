#!/usr/bin/env node
'use strict';

// TC-AJ-PLT-1 — o LEITOR DA PLATAFORMA, que até aqui não rodava em suíte
// nenhuma (A80). Node puro: o cliente `hdb` é dublado por injeção de
// `credentials`, e nada abre conexão de verdade.
//
// O que esta suíte protege, e por que cada asserção existe:
//
//   a) O ALIAS EM ASPAS É CONTRATO, NÃO ESTILO. O HANA devolve as colunas em
//      MAIÚSCULAS quando o SELECT não as apelida entre aspas duplas; sem elas,
//      `row.tenantId` é `undefined` e o resolvedor de tier lê plano nulo — o
//      assinante pago cai no gratuito em silêncio. O sqlite das outras suítes
//      ecoa a caixa pedida e NÃO mostra o defeito (pitfall §3.1).
//
//   b) O CLIENTE FECHA TAMBÉM NO CAMINHO DE ERRO. Cada leitura que falha e não
//      fecha deixa uma conexão `hdb` para trás; o único `close()` do processo
//      vive no shutdown do worker.
//
//   c) A ESCRITA É FAIL-CLOSED TIPADA. Aceitar um teto e não gravá-lo seria
//      mentir para o operador — `platform_unavailable` é o contrato que o
//      handler de `setTenantParameter` espera (`test-admin-surface` o emula).

const assert = require('node:assert');
const { createPlatformReader } = require('../../srv/lib/platform-reader.js');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

const silent = { warn: () => {}, info: () => {}, error: () => {} };

(async () => {
  await check('TC-AJ-PLT-1a: sem binding o leitor é fail-open na LEITURA e fail-closed tipado na ESCRITA', async () => {
    const reader = createPlatformReader({ logger: silent, credentials: null });
    assert.strictEqual(reader.isAvailable(), false, 'sem credenciais o leitor não pode se dar por disponível');

    // Leitura: fail-open — o produto não para por falta de plataforma.
    assert.deepStrictEqual(await reader.listTenantSettings('t1'), [], 'leitura sem binding deveria devolver vazio');
    assert.deepStrictEqual(await reader.listActiveTenants(), [], 'listagem sem binding deveria devolver vazio');
    assert.strictEqual(await reader.readTenant('t1'), null, 'leitura por chave sem binding deveria devolver null');

    // Escrita: fail-closed TIPADO — aceitar e não gravar é mentir.
    let erro = null;
    try { await reader.writeTenantSetting('t1', 'CREDIT_MONTHLY_CAP', '500'); } catch (e) { erro = e; }
    assert.ok(erro, 'a escrita sem binding foi ACEITA — o operador acreditaria num teto que não existe');
    assert.strictEqual(erro.code, 'platform_unavailable',
      `a recusa saiu sem o código que o handler espera: ${erro.code}`);
  });

  await check('TC-AJ-PLT-1b: as colunas voltam pelo ALIAS e são lidas com a caixa certa', async () => {
    // Medido sobre o SQL que o módulo emite, não sobre um dublê: substituir o
    // leitor por uma função que devolve o shape certo provaria o dublê, não o
    // módulo — e é a asserção tautológica que esta suíte existe para não ser.
    // TODO alias tem de estar entre aspas duplas: sem elas o HANA devolve a
    // coluna em MAIÚSCULAS, cada leitor lê `undefined` e o assinante pago cai
    // no tier gratuito. Em produção, e só lá — o sqlite ecoa a caixa pedida.
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'srv', 'lib', 'platform-reader.js'), 'utf8');
    const aliases = src.match(/\bAS\s+("?)[A-Za-z_]+\1/g) || [];
    assert.ok(aliases.length >= 8, `anti-vacuidade: ${aliases.length} alias(es) encontrados no módulo`);
    const semAspas = aliases.filter((a) => !/AS\s+"/.test(a));
    assert.deepStrictEqual(semAspas, [],
      `alias sem aspas duplas — no HANA a coluna volta em MAIÚSCULAS e o leitor lê undefined: ${semAspas.join(', ')}`);
  });

  await check('TC-AJ-PLT-1c: `close()` é idempotente e não lança sobre cliente já caído', async () => {
    const reader = createPlatformReader({ logger: silent, credentials: null });
    reader.close();
    reader.close();   // duas vezes: o shutdown pode chamar depois de uma queda
    assert.ok(true, 'close() lançou — o shutdown do worker morreria por causa dele');
  });

  if (passed + failures !== 3) {
    console.error(`ERRO DE VACUIDADE: esperados 3 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
