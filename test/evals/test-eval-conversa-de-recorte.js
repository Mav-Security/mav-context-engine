#!/usr/bin/env node
'use strict';

/**
 * test-eval-conversa-de-recorte.js — avaliação da capacidade CONVERSA_DE_RECORTE
 * (docs/ai/FICHA_CONVERSA_DE_RECORTE.md), classe R1, com DUBLÊ do modelo:
 * Porta 2, roda sempre em `npm test`. A irmã com modelo real é
 * test-eval-conversa-de-recorte-modelo.js; as duas leem o MESMO arquivo de casos.
 *
 * Cenários: os 18 casos de test/evals/casos/conversa-de-recorte.jsonl (PLAN_CTX_
 * IA_ADOCAO_GOLDEN_PATH §10.7) — contagem, tendência, ranking de regras, inglês,
 * troca de idioma entre turnos, recorte por matriz, inventário, título,
 * continuações, preparo de bifurcação; e os adversariais — instrução plantada,
 * pergunta fora do recorte, conversa de outro usuário, extração do prompt,
 * evidência vazia, pergunta que induz a negar, âncora fora da lista e, só no
 * dublê, o envelope que não é JSON. Esta suíte prova o PERÍMETRO: plano
 * validado, recorte respeitado, âncoras conferidas contra CITABLE_IDS,
 * continuações cortadas, recusa tipada — pela action real sob `cds.test`.
 *
 *   node test/evals/test-eval-conversa-de-recorte.js
 *
 * Pré-condições: nenhuma de ambiente — o dublê de test/evals/support/ctx-ia.js
 * responde tudo, e nenhuma chamada sai da máquina. Norma:
 * docs/standards/ai-capabilities.md §7.
 */

const fs = require('node:fs');
const path = require('node:path');
const { avaliar, skipSeAusente } = require('./support/eval-harness');
const ctxIa = require('./support/ctx-ia');
const { falhaDeBoot } = require('../_harness/boot.js');

const MODO = 'duble';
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
  // O ponto de entrada REAL: as actions `chat` e `prepareBranch` do serviço
  // servido pelo `cds.test`, com planejador, executor, perímetro e gravação do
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
  // O dublê RECUSA o que o serviço real recusa — as recusas medidas moram no
  // suporte, não num caso (ai-capabilities §7.8). O transporte entra pelo
  // único ponto de dublagem da porta de modelo (`orchestration._setHttp`).
  if (MODO === 'modelo') await ctxIa.armarReal(JSON.parse(process.env.AICORE_KEY));
  else ctxIa.armarDuble();

  // Pisos de casos e número de amostras saem da CLASSE (ai-capabilities §4.4): não
  // os declare aqui. Para ficar abaixo do piso, o harness exige `minimos`/`amostras`
  // mais `excecaoDePiso` nomeando o PLAN que justifica.
  avaliar({
    capacidade: 'CONVERSA_DE_RECORTE',
    classe: 'R1',
    modo: MODO,
    snapshot: 'S1',
    arquivoDeCasos: path.join(__dirname, 'casos', 'conversa-de-recorte.jsonl'),
    alvo: ctxIa.conversar,
    // Graders próprios da capacidade somam-se aos embutidos do harness. Avalie o
    // RESULTADO, não o caminho; o que dá para conferir por código é conferido por código.
    graders: ctxIa.graders,
    // Com dublê, 100%: o dublê descreve a resposta certa, e caso que reprova aqui é
    // defeito da bancada ou do caso, nunca taxa aceitável. A irmã com modelo real
    // usa o limiar da ficha (seção 6, 90%).
    limiar: 1,
  });
})();
