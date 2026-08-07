// ══════════════════════════════════════════════════════════════════
// db-platform/schema.cds — modelo da PLATAFORMA (container do provider).
//
// Deliberadamente FORA de db/ (PLAN_CTX_SAAS_MTXS P7): o sidecar mtxs
// deploya o modelo de db/ em CADA container de tenant — nenhuma entidade
// daqui pode vazar para lá (ADR-0015: zero dado de plataforma no tenant).
// Deploy deste modelo: build task própria → container do provider
// (resource mav-context-engine-hdi).
// ══════════════════════════════════════════════════════════════════
namespace mav.context.platform;

using { managed } from '@sap/cds/common';

/**
 * Metadados de PRODUTO por assinatura. O ciclo de vida do container é do
 * cds-mtxs — esta tabela nunca o duplica, ela o ANOTA (PLAN §2).
 */
entity Tenants : managed {
  key tenantId       : String(36);        // zid da assinatura (subscribedTenantId)
      subdomain      : String(256) not null;
      plan           : String(20) not null default 'FREE';   // tier de produto
      storagePrefix  : String(20) not null;  // derivado por deriveTenantIdentifiers (consumo real: F6)
      @assert.range
      status         : String(12) enum { ONBOARDING; ACTIVE; INACTIVE; PURGED }
                       not null default 'ONBOARDING';
      subscribedAt   : Timestamp;
      unsubscribedAt : Timestamp;
}

/** Knobs por tenant — validados pelo registry fechado (tenant-settings-registry). */
entity TenantSettings : managed {
  key tenant    : Association to Tenants;
  key paramName : String(64);
      paramValue: String(255) not null;
}

/** Trilha idempotente dos hooks do produto (o provisionamento do container é logado pelo sidecar). */
entity ProvisioningLog {
  key ID     : UUID;
      tenant : String(36) not null;
      step   : String(64) not null;
      @assert.range
      status : String(8) enum { OK; FAILED } not null;
      detail : String(1000);
      at     : Timestamp not null;
}
