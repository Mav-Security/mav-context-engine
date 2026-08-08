// ══════════════════════════════════════════════════════════════════
// db/schema.cds — fonte ÚNICA do modelo de dados do TENANT.
//
// Este modelo é deployado pelo sidecar cds-mtxs em CADA container de
// assinatura. O modelo da PLATAFORMA (provider) vive em db-platform/ e
// NUNCA pode aparecer aqui (ADR-0014/0015; validação na F1).
//
// Minimalismo (AGENTS.md invariante 11): só entra ATIVO o que tem
// consumidor nesta frente. O cardápio completo do produto está no
// PLAN_CTX_MASTER §2.2 — cada entidade nasce na frente que lhe dá
// mecânica (Jobs→F3; Findings/Notifications/CooldownStates→F5;
// Extractions/Object*→F6; entidades de IA→IA-F*).
// ══════════════════════════════════════════════════════════════════
namespace mav.context;

using { cuid, managed } from '@sap/cds/common';

// ─────────────────────────── Types ────────────────────────────────
// ATENÇÃO (pitfalls.md): enum do CDS NÃO valida em runtime — a
// validação server-side vive em srv/service.js, lendo estes types do
// modelo compilado (fonte única, nunca lista duplicada à mão).

/**
 * Operadores do avaliador de regras — registry FECHADO v1 (PLAN P9).
 * `IN` e `EXISTS` do PLAN viraram `IN_LIST`/`IS_SET`: ambos são palavras
 * reservadas em CDS e exigiriam escape `![...]` em todo uso (finding F5).
 */
type RuleOperator : String(20) enum {
  EQ           = 'EQ';
  NE           = 'NE';
  CONTAINS     = 'CONTAINS';
  NOT_CONTAINS = 'NOT_CONTAINS';
  IN_LIST      = 'IN_LIST';
  IS_SET       = 'IS_SET';
}

/** Severidade atribuída pela regra ao que ela detecta. */
type Criticality : String(10) enum {
  LOW      = 'LOW';
  MEDIUM   = 'MEDIUM';
  HIGH     = 'HIGH';
  CRITICAL = 'CRITICAL';
}

/** Quem criou a regra — governa o que a IA pode tocar (ADR-0010). */
type RuleOrigin : String(10) enum {
  USER = 'USER';
  PACK = 'PACK';
  AI   = 'AI';
}

/**
 * Tipo de trabalho na fila única (ADR-0016). A **mecânica** é a mesma para
 * todos; o **executor** de cada kind chega com a frente dona:
 * SCAN/INGEST → F4, DIGEST → F5, EXPORT → F6.
 */
type JobKind : String(10) enum {
  SCAN   = 'SCAN';
  DIGEST = 'DIGEST';
  EXPORT = 'EXPORT';
  INGEST = 'INGEST';
}

/** Estados da máquina de execução de um job. */
type JobStatus : String(10) enum {
  QUEUED    = 'QUEUED';
  RUNNING   = 'RUNNING';
  COMPLETED = 'COMPLETED';
  FAILED    = 'FAILED';
  // PENDENTE-CONSUMIDOR(F6): cancelamento de exportação em curso — nenhum
  // caminho da fila escreve este estado hoje.
  // CANCELLED = 'CANCELLED';
}

/** Área funcional de um content pack. */
type PackArea : String(10) enum {
  SECURITY = 'SECURITY';
  BASIS    = 'BASIS';
  IDENTITY = 'IDENTITY';
  S4       = 'S4';
}

// ────────────────────────── Entidades ─────────────────────────────

/**
 * Fonte de dados conectada — **ponteiro para uma BTP Destination**
 * (ADR-0019). Endereço, credencial e tipo de conector vivem na
 * destination (Additional Properties `MAV.*`), administrada no cockpit
 * do BTP; o produto não tem tela nem CRUD de conexão e nunca custodia
 * credencial. Aqui ficam só o ponteiro e o estado de produto.
 */
entity Sources : cuid, managed {
  @assert.unique
  destinationName    : String(200) not null;
  scanEveryMinutes   : Integer not null default 60;  // guards: srv/service.js (piso 15 / teto 1440)
  scanOverlapMinutes : Integer not null default 5;   // guard: overlap <= intervalo
  enabled            : Boolean not null default true;

  // Estado de leitura por janela — escrito pelo executor SCAN no fecho da
  // varredura (srv/connectors/scan.js; guard anti-retrocesso no UPDATE).
  scanWatermarkTo     : Timestamp;
  scanLookbackMinutes : Integer not null default 1440;  // 1ª janela = últimas 24 h (PLAN §2)
  // Orçamento de páginas por fonte (lição L7 — dois leitores, um orçamento).
  // Decrementado por página lida; refill integral quando now >= apiBudgetRefillAt.
  apiBudgetTokens     : Integer not null default 120;   // páginas/hora (ordem operada no leitor de referência)
  apiBudgetRefillAt   : Timestamp;

  rules : Composition of many RuleSources on rules.source = $self;
}

/**
 * Regra simples do cliente. Editar uma `Rule` NÃO muda o comportamento
 * do sistema: a avaliação usa SEMPRE uma `RuleVersion` publicada
 * (ADR-0015). Publicar é o ato que passa a valer.
 */
entity Rules : cuid, managed {
  name               : String(100) not null;
  description        : String(1000);
  field              : String(100) not null;   // caminho plano no evento normalizado
  operator           : RuleOperator not null;
  value              : String(1000);           // IN_LIST: JSON array; IS_SET: ignorado
  criticality        : Criticality not null default 'MEDIUM';
  cooldownMinutes    : Integer not null default 60;    // definição; supressão é F5
  notify             : Boolean not null default true;  // definição; entrega é F5
  enabled            : Boolean not null default true;
  origin             : RuleOrigin not null default 'USER';
  baselineProtected  : Boolean not null default false; // herdada do pack — guard no service
  pack               : Association to ContentPacks;
  currentVersionNo   : Integer;                        // aponta a última versão publicada

  sources  : Composition of many RuleSources on sources.rule = $self;
  versions : Composition of many RuleVersions on versions.rule = $self;
}

/** Vínculo N:N regra↔fonte. Vazio = a regra vale para todas as fontes. */
entity RuleSources {
  key rule   : Association to Rules;
  key source : Association to Sources;
}

/**
 * Histórico IMUTÁVEL de publicações. `definition` é o snapshot completo
 * e autossuficiente que o avaliador consome — a regra pode mudar ou
 * sumir sem afetar o que já foi avaliado.
 *
 * Imutabilidade: nenhum handler de UPDATE/DELETE existe no serviço; a
 * garantia estrutural por trigger HDI é entrega da IA-F4 (TC-CTX-24c).
 * Reversão = publicar versão nova com o snapshot antigo (nunca UPDATE).
 */
entity RuleVersions : managed {
  key rule        : Association to Rules;
  key versionNo   : Integer;
      definition  : LargeString not null;   // JSON: field/operator/value/criticality/cooldownMinutes/notify/sources[]
      publishedAt : Timestamp not null;
      publishedBy : String(255) not null;
      origin      : RuleOrigin not null default 'USER';
      note        : String(500);
}

/**
 * Content pack INSTALADO neste tenant. O catálogo de packs disponíveis
 * são os arquivos versionados em `srv/packs/*.json` — nunca CSV em
 * db/data (que semearia todos os containers no deploy).
 */
entity ContentPacks {
  key packId            : String(60);
      name              : String(100) not null;
      area              : PackArea not null;
      version           : String(20) not null;
      baselineProtected : Boolean not null default false;
      installedAt       : Timestamp not null;
      installedBy       : String(255);
      rulesCreated      : Integer not null default 0;
}

/**
 * Evento normalizado — modelo comum de pull (F4) e push (Event Mesh).
 * `normalized` é o JSON plano que o avaliador lê; campos discretos só
 * nascem quando um consumidor precisar indexá-los (minimalismo).
 */
entity Events : cuid {
  source        : Association to Sources not null;
  nativeEventId : String(255) not null;
  payloadHash   : String(64) not null;
  occurredAt    : Timestamp not null;
  actorId       : String(255);   // dado pessoal — anotado em db/data-privacy.cds (ADR-0018)
  normalized    : LargeString not null;
}

// Idempotência da ingestão (lição L3/TC-CTX-5): o mesmo evento da mesma
// fonte nunca entra duas vezes, independentemente de overlap de janela.
annotate Events with @assert.unique.idempotency: [ source, nativeEventId, payloadHash ];

/**
 * FILA ÚNICA de orquestração (ADR-0016) — uma tabela e uma mecânica para
 * todos os kinds. A mecânica (claim atômico, lease com fencing, teto na
 * linha, reaper, backoff, devolução no SIGTERM) vive só em
 * `srv/lib/job-queue.js`; a POLÍTICA de cada kind vive no service que
 * enfileira, nunca aqui e nunca na lib.
 *
 * Contrato de `attempts`: conta **execuções iniciadas** — incrementa só no
 * claim; o reaper não toca; a devolução no shutdown decrementa (devolver
 * não é consumir tentativa).
 */
entity Jobs : cuid, managed {
  kind              : JobKind not null;
  status            : JobStatus not null default 'QUEUED';
  source            : Association to Sources;        // opcional: nem todo kind tem fonte
  payload           : LargeString;                   // parâmetros do executor (JSON) — opaco para a fila
  scheduledAt       : Timestamp not null;            // não roda antes disso (o backoff escreve aqui)
  leaseUntil        : Timestamp;                     // posse expira aqui; o reaper age depois disso
  lockedBy          : String(64);                    // dono atual — token de fencing
  attempts          : Integer not null default 0;
  maxAttempts       : Integer not null default 3;
  runtimeCapSeconds : Integer not null default 300;  // teto NA LINHA do job (lição L4)
  lastError         : String(1000);

  // Janela de trabalho do job — gravada pelo executor SCAN ao calcular a
  // janela (telemetria e reprocesso por período; srv/connectors/scan.js).
  windowFrom        : Timestamp;
  windowTo          : Timestamp;
}
