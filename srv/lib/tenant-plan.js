'use strict';

/**
 * tenant-plan.js — o tier do assinante no caminho de ESCRITA (F8a).
 *
 * O que este módulo garante, em uma frase: **o plano da assinatura decide os
 * limites de escrita sem nunca bloquear o cliente por defeito de infra**.
 *
 * ══ ONDE O PLANO VIVE (e por que não vive em outro lugar) ══
 * A fonte de verdade é uma só: `Tenants.plan`, no container do PROVIDER
 * (`db-platform/schema.cds`). Espelhar o tier dentro do container do assinante
 * está proibido — zero dado de plataforma no tenant (P7 do PLAN_CTX_SAAS_MTXS)
 * — e pendurá-lo no token exigiria relogin a cada upgrade. Logo: o `srv` lê o
 * provider pelo MESMO leitor que a retenção usa (`platform-reader.js`), sem
 * segundo caminho de acesso.
 *
 * ══ AS DUAS DECISÕES QUE NÃO SÃO ÓBVIAS ══
 *   • **Cache com TTL absoluto, por tenant.** Não há canal entre o sidecar (que
 *     escreve o plano) e o `srv` (que o lê), e inventar um seria mecanismo novo
 *     sem consumidor. A consequência é declarada: um upgrade leva até
 *     `TENANT_PLAN_TTL_SECONDS` para valer, e duas instâncias de `srv` podem
 *     divergir nesse intervalo. Nenhum dos dois desfechos é destrutivo.
 *   • **Fail-open.** Falha ao ler o provider ⇒ a escrita PASSA, com WARN. É o
 *     oposto do lado seguro da retenção, e de propósito: retenção APAGA (o
 *     default é a janela padrão, nunca "sem retenção"); quota RECUSA (o default
 *     é permitir e registrar). O critério é o mesmo dos dois lados — o modo de
 *     falha não pode destruir nem bloquear trabalho legítimo. O excedente
 *     eventual continua medido em `ConsumptionCounters`.
 *
 * O que este módulo NÃO faz: preço. Peso por operação, conversão em crédito,
 * saldo e teto são da F8b (ADR-0021) — aqui só se lê um tier e se devolvem
 * limites físicos.
 */

const { readPositiveIntEnv } = require('./destinations');
const { TIER_DEFAULTS, defaultsForTier, clampSetting } = require('./tenant-settings-registry');

const cds = require('@sap/cds');
const LOG = cds.log('tenant-plan');

// NÃO existe "tier de fallback" aqui, e a ausência é deliberada: o fallback
// desta camada é a AUSÊNCIA de limite comercial (ver `limitsFor`), não o tier
// mais restritivo. Uma constante `TIER_PADRAO = 'FREE'` convidaria justamente o
// erro que esta frente já cometeu uma vez.
const TTL_MS = () => readPositiveIntEnv('TENANT_PLAN_TTL_SECONDS', 60) * 1000;

/**
 * Cache POR TENANT. A chave é o `tenantId` e nunca uma constante: cache global
 * faria o tier de um cliente decidir o do outro — vazamento silencioso entre
 * assinantes, que é a pior classe de defeito deste produto.
 * @type {Map<string, {plan: string, expiresAt: number}>}
 */
const cache = new Map();

// Leitor resolvido preguiçosamente (mesma disciplina de `retention.js:218`): o
// módulo é carregado no boot do serviço, antes de o binding estar montado.
let _reader = null;
function platformReader() {
  if (!_reader) {
    const { createPlatformReader } = require('./platform-reader');
    _reader = createPlatformReader();
  }
  return _reader;
}

/** Só para teste: injeta um reader e zera o cache (nunca toca a plataforma real). */
function _setPlatformReader(r) { _reader = r; cache.clear(); }

/** Só para teste: esvazia o cache entre casos. */
function _clearCache() { cache.clear(); }

/**
 * Tier do assinante, com cache curto e fail-open.
 *
 * @param {string} tenantId
 * @param {{logger?: object, now?: number}} [ctx]
 * @returns {Promise<string|null>} tier conhecido, ou null sem tenant, sem
 * linha/binding de plataforma ou com plano fora do catálogo; `limitsFor`
 * decide o fallback desses casos.
 */
async function resolvePlan(tenantId, ctx = {}) {
  const logger = ctx.logger || LOG;
  const now = ctx.now ?? Date.now();
  if (!tenantId) return null;

  const emCache = cache.get(tenantId);
  if (emCache && emCache.expiresAt > now) return emCache.plan;

  // `null` = plano DESCONHECIDO, e é diferente de "gratuito" (ver `limitsFor`).
  let plan = null;
  try {
    const linha = await platformReader().readTenant(tenantId);
    if (linha?.plan) {
      plan = linha.plan;
    } else {
      // Tenant sem linha: assinatura anterior ao registro de plataforma,
      // ambiente sem binding (dev/teste) ou linha apagada. Nominal no log —
      // silêncio aqui esconderia a razão de os limites não estarem valendo.
      logger.warn?.(`[tenant-plan] tenant ${tenantId} sem linha em Tenants — plano DESCONHECIDO`);
    }
  } catch (e) {
    // FAIL-OPEN deliberado: quem recusa é o guard, e ele não recusa por defeito
    // de infraestrutura do provider — que o cliente não vê nem resolve.
    logger.warn?.(
      `[tenant-plan] plano indisponível para ${tenantId} (${e.message}) — plano DESCONHECIDO; ` +
      'a escrita NÃO é bloqueada e o consumo continua medido'
    );
  }

  cache.set(tenantId, { plan, expiresAt: now + TTL_MS() });
  return plan;
}

/**
 * Limites físicos do tier, já clampados pelo registry fechado.
 *
 * ══ PLANO DESCONHECIDO ⇒ NENHUM LIMITE COMERCIAL (não "o mais restritivo") ══
 * Este é o ponto onde o fail-open do PLAN §3.3 vira código, e é fácil errar:
 * cair no tier **gratuito** quando o provider está fora pareceria conservador,
 * mas **bloquearia** um cliente `STANDARD` na criação da 2ª fonte por causa de
 * uma indisponibilidade que ele não vê nem resolve — exatamente o dano que a
 * decisão proíbe. Logo: plano desconhecido devolve `maxSources: null` (sem
 * cota) e `minScanMinutes: 0` (só o piso ABSOLUTO do produto, que é invariante
 * de capacidade, não item de preço). O WARN de `resolvePlan` é o rastro, e o
 * consumo segue medido em `ConsumptionCounters` — o excedente é visível e
 * cobrável, que é o oposto de trabalho perdido.
 *
 * O clamp vive num lugar só e é chamado dos DOIS lados (aqui e na retenção):
 * valor fora da faixa vira o limite com WARN.
 *
 * @param {string} tenantId
 * @param {{logger?: object, now?: number}} [ctx]
 * @returns {Promise<{plan: string|null, conhecido: boolean, maxSources: number|null, minScanMinutes: number}>}
 */
async function limitsFor(tenantId, ctx = {}) {
  const plan = await resolvePlan(tenantId, ctx);
  const conhecido = !!plan && Object.prototype.hasOwnProperty.call(TIER_DEFAULTS, plan);

  if (!conhecido) {
    if (plan) {
      // Plano gravado que o produto não conhece: o cockpit criou um tier que o
      // código não acompanhou. Não normalizar em silêncio — avisar e não
      // limitar, pela mesma razão acima.
      (ctx.logger || LOG).warn?.(`[tenant-plan] plano '${plan}' fora do catálogo de tiers — nenhum limite comercial aplicado`);
    }
    return { plan, conhecido: false, maxSources: null, minScanMinutes: 0 };
  }

  // `defaultsForTier` devolve STRINGS (contrato do registry — o valor vira
  // `TenantSettings.paramValue`); `clampSetting` converte e valida.
  const d = defaultsForTier(plan);
  return {
    plan,
    conhecido: true,
    maxSources: clampSetting('MAX_SOURCES', d.MAX_SOURCES, plan, ctx.logger),
    minScanMinutes: clampSetting('MIN_SCAN_MINUTES', d.MIN_SCAN_MINUTES, plan, ctx.logger),
  };
}

module.exports = { limitsFor, _setPlatformReader, _clearCache };
