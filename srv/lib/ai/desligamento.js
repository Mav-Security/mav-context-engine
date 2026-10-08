'use strict';

/**
 * desligamento.js — o ato de emergência de uma capacidade de IA (ai-capabilities §8.4):
 * desligar em um passo, por configuração, sem deploy.
 *
 * AI_DISABLED_CAPABILITIES: IDs de ficha separados por vírgula, ou `*` para todas.
 * Vazio ou ausente: nada desligado. ID que não é capacidade do registry DESLIGA
 * TODAS e é logado uma vez por processo: erro de digitação num ato de emergência
 * não pode deixar ligada a capacidade que se quis desligar.
 *
 * Conferido na entrada dos handlers que geram (`srv/ai-service.js`) — antes de
 * cache, de replay de turno e de qualquer leitura — e dentro de `orchestrate`,
 * logo depois da política e antes do teto, para todo call site futuro. A leitura
 * é a cada chamada, e é por isso que o reinício do app basta para aplicar o ato.
 */
const cds = require('@sap/cds');
const { capacidades } = require('./model-policy');
const { aiCapabilityDisabled, asError } = require('../errors');

const LOG = cds.log('ai');
const avisados = new Set();

/** As capacidades desligadas no ambiente — um conjunto de IDs de ficha. */
function desligadas(env = process.env) {
  const bruto = String(env.AI_DISABLED_CAPABILITIES || '').trim();
  if (!bruto) return new Set();
  const conhecidas = capacidades();
  const pedidas = bruto.split(',').map((s) => s.trim()).filter(Boolean);
  if (pedidas.includes('*')) return new Set(conhecidas);
  const desconhecidas = pedidas.filter((id) => !conhecidas.includes(id));
  if (desconhecidas.length) {
    const chave = desconhecidas.join(',');
    if (!avisados.has(chave)) {
      avisados.add(chave);
      LOG.error(`[ai] AI_DISABLED_CAPABILITIES cita capacidade desconhecida (${chave}) — TODAS desligadas até a correção; conhecidas: ${conhecidas.join(', ')}`);
    }
    return new Set(conhecidas);
  }
  return new Set(pedidas);
}

function capacidadeDesligada(capacidade, env) { return desligadas(env).has(capacidade); }

/** Lança `ai_capability_disabled` (503) quando a capacidade está desligada. */
function assertCapacidadeLigada(capacidade, env) {
  if (capacidadeDesligada(capacidade, env)) throw asError(aiCapabilityDisabled(capacidade));
}

// `desligadas` fica interna: quem consulta pergunta por UMA capacidade, e a
// bancada a prova por `capacidadeDesligada(…, env)`, que a usa (TC-IAGP-25).
module.exports = { capacidadeDesligada, assertCapacidadeLigada };
