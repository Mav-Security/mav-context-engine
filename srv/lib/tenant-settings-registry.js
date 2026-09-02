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
  // Janelas de retenção em DIAS (PLAN_CTX_RETENCAO_DADOS §2.1) — consumidas
  // pelo executor RETENTION, sempre através de `clampSetting`.
  RETENTION_JOBS_DAYS:          { type: 'int', min: 7,  max: 365, default: 30 },
  RETENTION_FINDINGS_DAYS:      { type: 'int', min: 30, max: 730, default: 180 },
  RETENTION_NOTIFICATIONS_DAYS: { type: 'int', min: 30, max: 730, default: 180 },
  // 0 = DESLIGADO, e é o default de propósito (gate F6b — archive-before-purge):
  // `Events.normalized` é hoje a ÚNICA cópia do dado ingerido; expurgar antes de
  // existir arquivamento destruiria corpus e conformidade. Quando ligado (>0), o
  // piso efetivo é `floorWhenOn` — muito acima do lookback do scan, para não
  // reabrir a janela de idempotência.
  RETENTION_EVENTS_DAYS:        { type: 'int', min: 0, max: 730, default: 0, zeroDisables: true, floorWhenOn: 30 },
  // F6b — retenção do ARQUIVO (expiresAt dos objetos ARCHIVE_NDJSON no bucket
  // do provider). Item de PRICING (master §4.6d): o default é o tier pago;
  // FREE cai para 90 via TIER_DEFAULTS. Nunca zeroDisables: arquivo sem prazo
  // de morte violaria o ADR-0009 (todo objeto tem expiresAt).
  ARCHIVE_RETENTION_DAYS:       { type: 'int', min: 30, max: 3650, default: 365 },

  // ── F8b: teto mensal de crédito (ADR-0021 d.5, D6a) ──────────────────────
  // ESCOLHA DO CLIENTE, não do tier — por isso NÃO entra em TIER_DEFAULTS: o
  // teto é o instrumento de alçada do comprador (base + teto é o valor que ele
  // leva à aprovação), e o produto não decide isso por ele. `0` = sem teto
  // adicional (no pré-pago o saldo já é o teto natural). Unidade: créditos/mês.
  // `clientWritable` (ADMIN_CONSUMO §3.3): a action `setTenantParameter` do
  // MainService aceita SÓ chaves com esta flag — decisão de PRODUTO por chave
  // (v1: apenas esta; retenções/arquivo/cotas são do operador ou do tier).
  CREDIT_MONTHLY_CAP:           { type: 'int', min: 0, max: 1000000, default: 0, zeroDisables: true, clientWritable: true },

  // ── IA-F0: teto mensal de TOKENS de IA por tenant (ADR-0011 r.4) ─────────
  // 0 = sem teto, e é o default deliberado: o teto de custo real já é o
  // CRÉDITO (aiTokens tem peso desde a F8b) — este knob é a alçada ADICIONAL
  // do cliente sobre o grupo de IA. Estourou → `ai_budget_exhausted` (429)
  // ANTES de qualquer chamada; detecção/coleta/notificação nunca são afetadas.
  // `clientWritable` pela MESMA razão do CREDIT_MONTHLY_CAP (alçada é do
  // cliente) — e por coerência medida na revisão adversarial de 2026-09-02: a
  // mensagem do 429 manda o cliente ajustar ESTA chave; recusá-la com 403 na
  // única superfície de escrita seria um beco sem saída.
  AI_MONTHLY_TOKEN_CAP:         { type: 'int', min: 0, max: 100000000, default: 0, zeroDisables: true, clientWritable: true },
});

/** Tiers de produto → overrides de default por knob. */
const TIER_DEFAULTS = Object.freeze({
  FREE:     { ARCHIVE_RETENTION_DAYS: 90 },
  STANDARD: {
    MAX_SOURCES: 10, MIN_SCAN_MINUTES: 15,
    RETENTION_FINDINGS_DAYS: 365, RETENTION_NOTIFICATIONS_DAYS: 365,
  },
});

function isKnownParam(name) {
  return Object.prototype.hasOwnProperty.call(REGISTRY, name);
}

/** A chave pode ser escrita pelo PRÓPRIO cliente via `setTenantParameter`? */
function isClientWritable(name) {
  return !!(REGISTRY[name] && REGISTRY[name].clientWritable);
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

/**
 * Clamp de LEITURA — o espelho de `validateSetting`, para o valor que já ESTÁ
 * no banco tendo chegado por qualquer caminho (hook antigo, SQL manual, bug).
 *
 * Por que existe (lição paga na referência de harvest): validar só na escrita
 * deixa um `'999999'` gravado por fora **desligar a retenção de fato** — e em
 * silêncio, que é o pior desfecho para um mecanismo de conformidade.
 *
 * NUNCA lança por causa de DADO: esta função roda dentro do worker, e derrubar
 * a política de retenção por um valor estranho seria trocar "janela errada" por
 * "nenhuma janela". Lança apenas para knob fora do registry — isso é bug do
 * call site, não dado do cliente.
 *
 * @param {string} name  knob do REGISTRY
 * @param {any} raw      valor cru de TenantSettings (string) ou undefined
 * @param {string} [tier] plan do tenant; fora de TIER_DEFAULTS → 'FREE' com WARN
 * @param {{warn?: Function}} [logger]
 * @returns {number} valor efetivo, já dentro da faixa
 */
function clampSetting(name, raw, tier = 'FREE', logger) {
  const spec = REGISTRY[name];
  if (!spec) throw new Error(`clampSetting: knob '${name}' fora do registry fechado`);

  // `defaultsForTier` LANÇA para tier desconhecido e a coluna PLAN da
  // plataforma é String(20) livre: um `plan='TRIAL'` derrubaria a política e
  // desligaria a retenção sem ninguém ver. Normalizar antes de chamar.
  let effectiveTier = tier;
  if (!Object.prototype.hasOwnProperty.call(TIER_DEFAULTS, effectiveTier)) {
    logger?.warn?.(`[settings] tier desconhecido '${tier}' — usando defaults de FREE`);
    effectiveTier = 'FREE';
  }
  const fallback = Number(defaultsForTier(effectiveTier)[name]);

  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '' || !Number.isFinite(n)) return fallback;

  // 0 é valor LEGÍTIMO só onde ele significa "desligado" (RETENTION_EVENTS_DAYS).
  if (spec.zeroDisables && n === 0) return 0;

  // Com zeroDisables, o piso de "ligado" pode ser maior que o min do registry
  // (o min existe para permitir o próprio 0).
  const floor = spec.zeroDisables ? Math.max(spec.min, spec.floorWhenOn ?? spec.min) : spec.min;
  if (n < floor) {
    logger?.warn?.(`[settings] ${name}=${raw} abaixo do piso — clamp para ${floor}`);
    return floor;
  }
  if (n > spec.max) {
    logger?.warn?.(`[settings] ${name}=${raw} acima do teto — clamp para ${spec.max}`);
    return spec.max;
  }
  return Math.trunc(n);
}

module.exports = { REGISTRY, TIER_DEFAULTS, isKnownParam, isClientWritable, validateSetting, defaultsForTier, clampSetting };
