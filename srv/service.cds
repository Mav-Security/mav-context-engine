// ══════════════════════════════════════════════════════════════════
// srv/service.cds — serviço principal do produto (motor de regras).
// Projeta entidades de db/schema.cds (fonte única do modelo) e declara
// as actions. A implementação (guards, actions) vive em srv/service.js.
//
// Contrato de erro das rejeições: docs/api/00_Contrato_de_Erro.md
// (códigos snake_case montados por srv/lib/errors.js).
// ══════════════════════════════════════════════════════════════════
using { mav.context as db } from '../db/schema';

// AJUSTE (F7/IA-F4): ao expor a UI, restringir com @requires/@restrict por
// role (Viewer/Admin/TenantAdmin já existem no xs-security.json da F1).
@path: '/main'
service MainService {

  /**
   * Fonte conectada — ponteiro para uma BTP Destination (ADR-0023).
   * Conexão (URL/credencial/tipo) NÃO fica aqui: vive na destination
   * da subaccount DO ASSINANTE, com Additional Properties `MAV.*`.
   */
  entity Sources as projection on db.Sources;

  /**
   * Regra do cliente. Editar NÃO altera o comportamento do sistema —
   * a avaliação usa sempre a `RuleVersion` publicada (ADR-0015).
   */
  entity Rules as projection on db.Rules;

  /** Histórico imutável de publicações — leitura apenas (nunca UPDATE/DELETE). */
  @readonly
  entity RuleVersions as projection on db.RuleVersions;

  /** Eventos normalizados. Escrita é do pipeline de ingestão (F4). */
  @readonly
  entity Events as projection on db.Events;

  /** Content packs instalados neste tenant. Instalação é por action. */
  @readonly
  entity ContentPacks as projection on db.ContentPacks;

  /** Achados — escrita é do pipeline de classificação (F5). */
  @readonly
  entity Findings as projection on db.Findings;

  /** Registro de entregas do digest — escrita é do executor DIGEST. */
  @readonly
  entity Notifications as projection on db.Notifications;

  /** Destinatários tipados do digest (L9). Validação no service (L10). */
  entity NotificationTargets as projection on db.NotificationTargets;

  /** Kill-switch de notificação do cliente (singleton `DEFAULT`). */
  entity NotificationSettings as projection on db.NotificationSettings;

  /** Cria ou atualiza uma regra simples. NÃO publica — ver publishRule. */
  action UpsertSimpleRule(
    ID              : UUID,
    name            : String(100),
    description     : String(1000),
    field           : String(100),
    operator        : String(20),
    value           : String(1000),
    criticality     : String(10),
    cooldownMinutes : Integer,
    notify          : Boolean,
    enabled         : Boolean,
    sources         : many UUID
  ) returns Rules;

  /** Publica o estado atual da regra como versão nova e imutável. */
  action publishRule(rule : UUID, note : String(500)) returns PublishResult;

  /** Reverte republicando o snapshot de `toVersionNo` como versão nova. */
  action revertRule(rule : UUID, toVersionNo : Integer) returns PublishResult;

  /**
   * Simula uma definição contra eventos já ingeridos. NÃO persiste nada.
   * `rule` usa a última versão publicada; `definition` (JSON) tem precedência.
   */
  action dryRunRule(
    rule       : UUID,
    definition : String(4000),
    windowFrom : Timestamp,
    windowTo   : Timestamp,
    maxEvents  : Integer
  ) returns DryRunResult;

  /** Instala um content pack do catálogo. Idempotente por `packId`. */
  action installContentPack(packId : String(60)) returns InstallResult;

  /**
   * Copia as regras de um pack instalado como regras do CLIENTE
   * (`origin: USER`, editáveis, sem proteção) — a via de customização do
   * ADR-0022. As cópias não recebem updates do pack e nascem agrupadas num
   * pack novo `origin: USER` **INATIVO** (P4): copiar não é ativar.
   */
  action copyContentPack(packId : String(60)) returns CopyResult;

  /**
   * Liga/desliga um pack inteiro, com trilha (`enabledChangedBy/At`) — o ato
   * deliberado que a auditoria exige. Baseline protegida não desliga (403).
   */
  action setPackEnabled(packId : String(60), enabled : Boolean) returns ContentPacks;

  /** Copia UMA regra (de pack ou não) como regra do cliente. */
  action copyRule(rule : UUID) returns Rules;

  /** Catálogo de packs disponíveis + estado de instalação neste tenant. */
  function listContentPacks() returns many PackCatalogEntry;

  // ── Tipos de retorno (nomeados — nunca anônimos) ─────────────────
  type PublishResult {
    rule       : UUID;
    versionNo  : Integer;
    publishedAt: Timestamp;
  }

  type DryRunResult {
    evaluated : Integer;
    matched   : Integer;
    sample    : many DryRunSample;
  }

  type DryRunSample {
    event      : UUID;
    occurredAt : Timestamp;
    actorId    : String(255);
  }

  type InstallResult {
    packId       : String(60);
    rulesCreated : Integer;
    skipped      : Boolean;
  }

  type CopyResult {
    packId       : String(60);   // pack de ORIGEM
    rulesCopied  : Integer;
    newPackId    : String(60);   // pack do cliente criado pela cópia (inativo)
  }

  type PackCatalogEntry {
    packId            : String(60);
    name              : String(100);
    area              : String(10);
    version           : String(20);
    baselineProtected : Boolean;
    ruleCount         : Integer;
    installed         : Boolean;
  }
}
