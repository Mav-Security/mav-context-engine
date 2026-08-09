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
   * Regra do cliente — definição de catálogo, NÃO unidade de ativação
   * (ADR-0024). Editar não altera o comportamento do sistema, e criar ou
   * copiar regra não liga detecção nenhuma: só matriz publicada e ativa avalia.
   */
  entity Rules as projection on db.Rules;

  /** Histórico imutável de publicações — leitura apenas (nunca UPDATE/DELETE). */
  @readonly
  entity RuleVersions as projection on db.RuleVersions;

  // ── Matrizes: a unidade de ativação do produto (ADR-0024) ────────

  /**
   * Matriz de regras. O cabeçalho é CRUD do cliente, mas a máquina de estados
   * (draft → publicada → ativa) só se move pelas actions — é nelas que a
   * trilha (`publishedBy/At`, `activeChangedBy/At`) é escrita. Escrita direta
   * nesses campos (e em `origin`/`baselineProtected`) é DESCARTADA pelo
   * servidor, como no CREATE: o cliente não fabrica estado nem assina auditoria.
   */
  entity RuleMatrices as projection on db.RuleMatrices;

  /** Vínculo matriz↔regra, com os overrides desta matriz. */
  entity MatrixRules as projection on db.MatrixRules;

  /** Escopo por fonte. NENHUMA linha aqui = a matriz vale para TODAS as fontes. */
  entity MatrixSources as projection on db.MatrixSources;

  /** Destinatários do digest DESTA matriz (L9). Validação no service (L10). */
  entity MatrixNotificationTargets as projection on db.MatrixNotificationTargets;

  /** Snapshots publicados da matriz — leitura apenas (histórico imutável). */
  @readonly
  entity MatrixVersions as projection on db.MatrixVersions;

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

  /**
   * Templates do e-mail de digest (ADR-0025). Sem `@readonly` de PROPÓSITO: a
   * checagem genérica dessa anotação roda ANTES de qualquer handler do serviço
   * (405 seco), e engoliria o guard 403 da linha MANAGED — que é o erro tipado
   * que explica ao cliente por que ele não edita o template oficial. A escrita
   * legítima da linha CUSTOM é pela action de envio.
   */
  entity NotificationTemplates as projection on db.NotificationTemplates;

  /** Kill-switch de notificação do cliente (singleton `DEFAULT`). */
  entity NotificationSettings as projection on db.NotificationSettings;

  // ── Evidência: extração dual + Object Store (F6 — ADR-0008/0009) ──

  /**
   * Histórico de execuções de extração — uma linha por pedido, nada sobrescreve
   * nada (P10 do master). `@readonly` porque a extração NASCE pela action
   * `requestExtraction`: é lá que moram janela, quota e o 409 de fonte ocupada,
   * e um CREATE direto entraria na fila sem passar por nenhum deles.
   */
  @readonly
  entity Extractions as projection on db.Extractions;

  /**
   * Catálogo dos objetos no bucket. `@readonly` de propósito: `status` e
   * `expiresAt` são a máquina de estados do registry-first (ADR-0008/0009) —
   * quem os move é o executor, o janitor e o auto-`EXPIRED` do download.
   */
  @readonly
  entity ObjectRegistry as projection on db.ObjectRegistry;

  /** Trilha de emissão de URL assinada — APPEND-ONLY (só a action escreve). */
  @readonly
  entity ObjectAccessLog as projection on db.ObjectAccessLog;

  /** Consumo por período — escrita é do executor (P8). */
  @readonly
  entity ConsumptionCounters as projection on db.ConsumptionCounters;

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
    enabled         : Boolean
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

  /** Copia UMA regra (de pack ou não) como regra do cliente. */
  action copyRule(rule : UUID) returns Rules;

  // ── Ciclo de vida da matriz (ADR-0024) ──────────────────────────

  /** Congela a composição atual como versão nova. NUNCA ativa a matriz. */
  action publishMatrix(matrix : UUID, comment : String(1000)) returns PublishMatrixResult;

  /** Joga fora o rascunho: restaura os vínculos da versão publicada vigente. */
  action discardDraft(matrix : UUID) returns RuleMatrices;

  /** Restaura os vínculos de `toVersion` e publica como versão NOVA. */
  action rollbackMatrix(matrix : UUID, toVersion : Integer, comment : String(1000)) returns PublishMatrixResult;

  /** Liga/desliga a matriz, com trilha. Vale para qualquer matriz (ADR-0024 §4). */
  action setMatrixActive(matrix : UUID, active : Boolean) returns RuleMatrices;

  /** Duplica a matriz como matriz do cliente — nasce INERTE (draft, inativa). */
  action copyMatrix(matrix : UUID) returns RuleMatrices;

  /** Grava o template próprio do cliente (linha CUSTOM), validado (ADR-0025). */
  action uploadNotificationTemplate(html : LargeString) returns NotificationTemplates;

  /** Escolhe qual template vale no digest: `MANAGED` (oficial) ou `CUSTOM`. */
  action setTemplateMode(mode : String(10)) returns NotificationSettings;

  // ── Extração de evidência (ADR-0008/0009) ───────────────────────

  /**
   * Pede UMA execução de extração: valida, historia e enfileira o job `EXPORT`.
   * Janela `[windowFrom, windowTo)` é obrigatória; `source`, `matrix` e
   * `criticality` são filtros opcionais. Devolve a linha `QUEUED` — o artefato
   * só existe quando o executor termina (acompanhar por `Extractions.status`).
   */
  action requestExtraction(
    source      : UUID,
    matrix      : UUID,
    criticality : String(10),
    windowFrom  : Timestamp,
    windowTo    : Timestamp
  ) returns Extractions;

  /**
   * URL assinada de curta duração para baixar UM artefato desta extração.
   *
   * O download NUNCA passa pelo CAP e a chave NUNCA vem do cliente: o objeto é
   * resolvido no `ObjectRegistry` por (extração, tipo, parte) e cada emissão
   * vira linha em `ObjectAccessLog` (ADR-0008 decisão 3).
   */
  action getDownloadUrl(
    extraction   : UUID,
    artifactType : String(20),
    part         : Integer
  ) returns DownloadUrl;

  /** Catálogo de packs disponíveis + estado de instalação neste tenant. */
  function listContentPacks() returns many PackCatalogEntry;

  // ── Tipos de retorno (nomeados — nunca anônimos) ─────────────────
  type PublishResult {
    rule       : UUID;
    versionNo  : Integer;
    publishedAt: Timestamp;
  }

  type PublishMatrixResult {
    matrix       : UUID;
    version      : Integer;
    snapshotHash : String(64);
    publishedBy  : String(255);
    publishedAt  : Timestamp;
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
    matrixId     : UUID;         // matriz gerenciada do pack (nasce INATIVA)
  }

  /**
   * O que `getDownloadUrl` devolve. `url` é assinada e expira em `expiresIn`
   * segundos — não é endereço estável: guardar o link não substitui pedir outro
   * (e cada pedido novo é uma linha a mais na trilha, que é o ponto).
   */
  type DownloadUrl {
    url          : String(2000);
    expiresIn    : Integer;
    artifactType : String(20);
    part         : Integer;
    sizeBytes    : Integer64;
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
