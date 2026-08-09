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

/** Ciclo de vida de um achado (F5). `SUPPRESSED` = casou mas o cooldown da
 *  origem estava ativo — supressão é dado VISÍVEL, nunca silêncio (P3). */
type FindingStatus : String(12) enum {
  NEW        = 'NEW';
  SUPPRESSED = 'SUPPRESSED';
  NOTIFIED   = 'NOTIFIED';
}

/**
 * Resultado de uma entrega (F5). `ACCEPTED_NO_ID` existe por causa da lição L1:
 * canal que aceita sem devolver identificador NÃO é `SENT` — é um estado
 * próprio, com motivo tipado. Medido na F5: o SMTP pode até RECUSAR a
 * mensagem sem o cliente lançar exceção, então `SENT` exige três sinais
 * (id real + nada rejeitado + resposta 2xx).
 */
type NotificationStatus : String(16) enum {
  PENDING        = 'PENDING';
  SENT           = 'SENT';
  ACCEPTED_NO_ID = 'ACCEPTED_NO_ID';
  FAILED         = 'FAILED';
}

/** Canal de saída — registry FECHADO (ADR-0006). */
type ChannelType : String(16) enum {
  SMTP_CENTRAL = 'SMTP_CENTRAL';
  // PENDENTE-CONSUMIDOR(F5b): modos avançados do ADR-0006 §2 — nenhum
  // publisher os resolve hoje; entram com a frente de canais avançados.
  // ANS          = 'ANS';
  // TENANT_SMTP  = 'TENANT_SMTP';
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
 * (ADR-0023). Endereço, credencial e tipo de conector vivem na
 * destination (Additional Properties `MAV.*`) da subaccount DO
 * ASSINANTE, administrada no cockpit do cliente; o produto não tem tela
 * nem CRUD de conexão e nunca custodia credencial. Aqui ficam só o
 * ponteiro e o estado de produto.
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
  // Identidade ESTÁVEL da regra dentro do pack (P5): `name` é rótulo livre e
  // renomeável, e casar o sync por ele resetaria o estado do cliente a cada
  // rename. Nullable: regra avulsa do cliente não tem chave de catálogo.
  ruleKey            : String(60);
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

      // Ativação do pack inteiro — dimensão SEPARADA da existência do conteúdo
      // (P3/P4, herança do `RuleMatrices.active` do Sentinel): publicar/copiar
      // NÃO ativa. Instalar do catálogo é o opt-in explícito (nasce `true`);
      // cópia do cliente nasce `false` e só passa a valer por `setPackEnabled`,
      // com quem/quando registrados — é isso que a auditoria precisa enxergar.
      enabled           : Boolean not null default true;
      enabledChangedBy  : String(255);
      enabledChangedAt  : Timestamp;
      // MAV = conteúdo managed do catálogo (alcançado pelo pack-sync);
      // USER = pack do cliente criado por cópia (o sync NUNCA o toca).
      origin            : String(10) not null default 'MAV';

      // Trilha LOCAL do ciclo de vida do pack neste tenant (ADR-0022 regra 5):
      // tenants com datas de onboarding diferentes têm histórias diferentes —
      // isso é auditável, não drift.
      lastSyncAt        : Timestamp;
      lastSyncOutcome   : String(500);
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

  // Marca do estágio de classificação (F5). NULL = pendente — é o predicado
  // que torna o estágio idempotente e crash-safe: evento inserido e não
  // classificado é pego na execução seguinte, sem depender de re-inserção
  // (que a UNIQUE acima impediria).
  classifiedAt  : Timestamp;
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

// ══════════════════════════════════════════════════════════════════
// F5 — Classificação e notificação
// ══════════════════════════════════════════════════════════════════

/**
 * Match de uma regra publicada sobre um evento normalizado.
 *
 * `rule` + `versionNo` apontam a `RuleVersion` EXATA que avaliou — o snapshot
 * é imutável, então o achado continua explicável mesmo que a regra mude ou
 * suma depois. `criticality` é cópia do snapshot: o digest ordena por ela sem
 * precisar de join com a versão.
 */
entity Findings : cuid {
  event       : Association to Events not null;
  rule        : Association to Rules not null;
  versionNo   : Integer not null;
  criticality : Criticality not null;
  status      : FindingStatus not null default 'NEW';
  detectedAt  : Timestamp not null;
  notification: Association to Notifications;   // preenchida quando entra num digest

  // PENDENTE-CONSUMIDOR(IA-F*): snapshot dos atributos avaliados como rótulo
  // de treino. Não nasce ativo porque é RECONSTITUÍVEL — `Events.normalized` e
  // `RuleVersions.definition` são imutáveis e persistidos; duplicar agora seria
  // dado sem consumidor (invariante 11).
  // evaluatedAttributes : LargeString;
}

// Re-classificação é idempotente: o mesmo evento nunca gera dois achados da
// mesma regra (o estágio pode reprocessar sem medo).
annotate Findings with @assert.unique.eventRule: [ event, rule ];

/**
 * REGISTRO de entrega de um digest — não é fila (a fila é o job `DIGEST`;
 * mecânica única do ADR-0016). Uma linha por envio tentado.
 *
 * `deliveryId` recebe EXCLUSIVAMENTE identificador real do canal (lição L1):
 * identificador interno aqui seria mentira de auditoria.
 */
entity Notifications : cuid {
  status       : NotificationStatus not null default 'PENDING';
  channel      : ChannelType not null default 'SMTP_CENTRAL';
  recipients   : String(1000) not null;   // snapshot dos destinatários no envio
  findingCount : Integer not null default 0;
  deliveryId   : String(255);             // id REAL do canal — nunca UUID interno
  reason       : String(500);             // motivo tipado do ACCEPTED_NO_ID/FAILED
  sentAt       : Timestamp;

  findings : Composition of many Findings on findings.notification = $self;
}

/**
 * Cooldown por (regra, fonte) — a ÚNICA supressão automática do produto (P3).
 * Arma no primeiro match notificável; enquanto `suppressUntil` for futuro, os
 * matches seguintes viram `Findings SUPPRESSED` (visíveis, sem notificar).
 */
entity CooldownStates {
  key rule          : Association to Rules;
  key source        : Association to Sources;
      suppressUntil : Timestamp not null;
}

/**
 * Destinatários TIPADOS do digest (lição L9 — nunca lista em texto solto).
 * Validação de formato vive no service (L10), não só na UI.
 */
entity NotificationTargets : cuid, managed {
  address : String(255) not null;
  channel : ChannelType not null default 'SMTP_CENTRAL';
  enabled : Boolean not null default true;
}

/**
 * Kill-switch de notificação DO CLIENTE (singleton por tenant).
 *
 * Existe porque `Rules.notify` não alcança o caso: regra de baseline é
 * protegida (ADR-0022), então sem este switch um tenant com baseline instalada
 * não teria como parar os e-mails. Desligado: a política `digest-schedule` não
 * enfileira nada — e a DETECÇÃO CONTINUA (os `Findings` seguem sendo gravados).
 *
 * Linha ausente = habilitado (default implícito — sem seed obrigatório).
 */
entity NotificationSettings {
  key id            : String(10) default 'DEFAULT';   // singleton — guard no service
      digestEnabled : Boolean not null default true;
      disabledBy    : String(255);
      disabledAt    : Timestamp;
}
