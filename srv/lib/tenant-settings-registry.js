'use strict';

/**
 * Registry FECHADO dos knobs por tenant (TenantSettings) — padrão do produto:
 * knob fora do registry é recusado (nada de configuração textual solta —
 * lição L9). Consumidores: hooks de provisionamento (defaults por tier) e
 * as frentes seguintes (F2+: limites de cadência/fontes; F6: retenções).
 */

const REGISTRY = Object.freeze({
  // Ciclo de vida (F1)
  PURGE_GRACE_DAYS:   { type: 'int', min: 0, max: 365, default: 30 },
  // Limites do tier FREE (consumidos a partir da F2; modelados desde já — P7 do master)
  MAX_SOURCES:        { type: 'int', min: 1, max: 100, default: 1 },
  MIN_SCAN_MINUTES:   { type: 'int', min: 15, max: 1440, default: 60 },
});

/** Tiers de produto → overrides de default por knob. */
const TIER_DEFAULTS = Object.freeze({
  FREE:     {},
  STANDARD: { MAX_SOURCES: 10, MIN_SCAN_MINUTES: 15 },
});

function isKnownParam(name) {
  return Object.prototype.hasOwnProperty.call(REGISTRY, name);
}

/** Valida (nome, valor) contra o registry; retorna o valor normalizado (string). */
function validateSetting(name, value) {
  if (!isKnownParam(name)) {
    throw new Error(`TenantSettings: param '${name}' fora do registry fechado`);
  }
  const spec = REGISTRY[name];
  if (spec.type === 'int') {
    const n = Number(value);
    if (!Number.isInteger(n) || n < spec.min || n > spec.max) {
      throw new Error(`TenantSettings: '${name}'=${value} fora da faixa [${spec.min}..${spec.max}]`);
    }
    return String(n);
  }
  return String(value);
}

/** Defaults efetivos de um tier (registry defaults + overrides do tier). */
function defaultsForTier(tier) {
  const overrides = TIER_DEFAULTS[tier];
  if (!overrides) throw new Error(`Tier desconhecido: '${tier}'`);
  const out = {};
  for (const [name, spec] of Object.entries(REGISTRY)) {
    out[name] = String(overrides[name] ?? spec.default);
  }
  return out;
}

module.exports = { REGISTRY, TIER_DEFAULTS, isKnownParam, validateSetting, defaultsForTier };
