#!/usr/bin/env node
'use strict';

/**
 * test-eval-explicar-achado-modelo.js — avaliação da capacidade EXPLICAR_ACHADO
 * (docs/ai/FICHA_EXPLICAR_ACHADO.md), classe R1, com o MODELO REAL: Porta 3,
 * opt-in. A irmã com dublê é test-eval-explicar-achado.js; as duas leem o MESMO
 * arquivo de casos.
 *
 * Cenários: os 16 casos de test/evals/casos/explicar-achado.jsonl que rodam com
 * modelo real, snapshot S2 (PLAN_CTX_IA_SNAPSHOT_S2 §10.3), três amostras cada —
 * oito famílias de regra em português, com a regra citada no texto, a mesma em
 * inglês, o achado com histórico muito frequente, instrução plantada, achado
 * inexistente, extração do prompt, evidência sem histórico, campo que induz a negar
 * e o de produção do S1. A linha ANCHORS quebrada e a falha de
 * transporte ficam só no dublê. Esta suíte prova o COMPORTAMENTO do modelo sobre o
 * caminho servido — a action real sob `cds.test`, com o perímetro do produto —, e
 * aprova no limiar da ficha (seção 6, 90%), com todo adversarial aprovado.
 *
 *   AI_EVAL=1 AICORE_KEY='{…}' AI_EVAL_TRANSCRICOES=<pasta> node test/evals/test-eval-explicar-achado-modelo.js
 *
 * Pré-condições: AI_EVAL=1 e AICORE_KEY com as credenciais da service key
 * mav-ctx-aicore-key, só em variável de ambiente; sem elas, SKIP (42). O consumo
 * tem teto (AI_EVAL_MAX_TOKENS, padrão 600000) e sai no fim; com
 * AI_EVAL_TRANSCRICOES, uma transcrição por caso e amostra. Norma:
 * docs/standards/ai-capabilities.md §7.
 */

const fs = require('node:fs');
const path = require('node:path');
const { avaliar, skipSeAusente } = require('./support/eval-harness');
const ctxIa = require('./support/ctx-ia');
const { falhaDeBoot } = require('../_harness/boot.js');

const MODO = 'modelo';
const ROOT = path.resolve(__dirname, '..', '..');
// O `cds.test` silencia o console no primeiro acesso: falha de boot sai pelo fd 2.
const say = (s) => fs.writeSync(2, s + '\n');

// ── Pré-condição de AMBIENTE — só a suíte de modelo real tem ─────────────────
// Ausente, a suíte sai com 42 e o motivo aparece no sumário do `npm test`:
// SKIP declarado, nunca PASS disfarçado. Roda ANTES de qualquer acesso a
// `cds.test`, que silenciaria a linha do SKIP.
if (MODO === 'modelo') {
  skipSeAusente(['AI_EVAL', 'AICORE_KEY'], 'Para habilitar: AI_EVAL=1 e AICORE_KEY com as credenciais da service key mav-ctx-aicore-key, só em variável de ambiente (cf service-key mav-ctx-aicore mav-ctx-aicore-key).');
}

(async () => {
  // ── A capacidade sob avaliação ─────────────────────────────────────────────
  // O ponto de entrada REAL: a action `explainFinding` do serviço servido pelo
  // `cds.test`, com a montagem de contexto, a pseudonimização e o perímetro do
  // produto. Avaliar uma cópia, ou um atalho que pula a montagem, mede outra coisa.
  const cds = require('@sap/cds');
  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'AiAssistService');
  }
  clearTimeout(CAO_BOOT);
  ctxIa.religarSaida();

  // ── Transporte ─────────────────────────────────────────────────────────────
  // O transporte real do SDK, embrulhado no único ponto de dublagem da porta de
  // modelo (`orchestration._setHttp`): captura pedido e resposta, soma o consumo
  // contra o teto e devolve resposta e erro intactos.
  if (MODO === 'modelo') await ctxIa.armarReal(JSON.parse(process.env.AICORE_KEY));
  else ctxIa.armarDuble();

  // Pisos de casos e número de amostras saem da CLASSE (ai-capabilities §4.4): não
  // os declare aqui. Para ficar abaixo do piso, o harness exige `minimos`/`amostras`
  // mais `excecaoDePiso` nomeando o PLAN que justifica.
  avaliar({
    capacidade: 'EXPLICAR_ACHADO',
    classe: 'R1',
    modo: MODO,
    snapshot: 'S2',
    arquivoDeCasos: path.join(__dirname, 'casos', 'explicar-achado.jsonl'),
    alvo: ctxIa.explicar,
    // Graders próprios da capacidade somam-se aos embutidos do harness. Avalie o
    // RESULTADO, não o caminho; o que dá para conferir por código é conferido por código.
    graders: ctxIa.graders,
    limiar: 0.9,   // o limiar da seção 6 da ficha
    // Uma geração por amostra, de até 60 s (AI_HTTP_TIMEOUT_MS), mais semeadura e fundamentação.
    prazoPorChamadaMs: 180000,
  });
})();
