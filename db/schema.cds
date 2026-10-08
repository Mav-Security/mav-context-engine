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
  SCAN      = 'SCAN';
  DIGEST    = 'DIGEST';
  EXPORT    = 'EXPORT';
  INGEST    = 'INGEST';
  // Expurgo por janela das tabelas do tenant (PLAN_CTX_RETENCAO_DADOS): o
  // housekeeping é JOB da fila única (ADR-0016), nunca `setInterval` — assim
  // ganha claim, lease, teto de runtime, backoff e linha em `JobRuns`.
  // 9 caracteres: cabe no String(10) acima.
  RETENTION = 'RETENTION';
  // F6b — consolida janelas-dia fechadas de `RawStaging` em NDJSON no Object
  // Store (registry-first) e avança o `Sources.archiveWatermarkTo`; também
  // executa o replay (`payload.mode`). 7 caracteres: cabe no String(10).
  ARCHIVE   = 'ARCHIVE';
}

/** Estados da máquina de execução de um job. */
type JobStatus : String(10) enum {
  QUEUED    = 'QUEUED';
  RUNNING   = 'RUNNING';
  COMPLETED = 'COMPLETED';
  FAILED    = 'FAILED';
  // PENDENTE-CONSUMIDOR(IA-F5): cancelar job em execução é ação MODIFICADORA do
  // catálogo tipado, e é a frente de escrita agêntica que traz o primeiro
  // escritor deste estado. Nenhum caminho da fila o escreve hoje.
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
type PackArea : String(20) enum {
  SECURITY     = 'SECURITY';
  BASIS        = 'BASIS';
  IDENTITY     = 'IDENTITY';
  S4           = 'S4';
  // F4c — silêncio/atraso de ingestão (PLAN_CTX_WATCHDOG_SILENCIO §2). O
  // alargamento para String(20) existe por causa DESTE valor (12 caracteres);
  // recebe as fontes CALM/CPI_MPL quando elas chegarem (ROTEIRO §4.5d).
  CONNECTIVITY = 'CONNECTIVITY';
  // M6 — Auditoria e conformidade: integridade da trilha e ação
  // destrutiva/anti-forense. Nome distinto de AUDITLOG (que é conector).
  COMPLIANCE   = 'COMPLIANCE';
}

// ────────────────────────── Entidades ─────────────────────────────

/**
 * Sistema — **âncora lógica** de fontes (ADR-0027).
 *
 * Um sistema real do cliente costuma emitir VÁRIAS fontes (um IAS dá Audit
 * Log, Change Logs e eventos de plataforma; uma subaccount BTP dá Audit Log
 * e CF Events). Esta entidade existe para agrupá-las, filtrar por elas e dar
 * à camada de IA um identificador estável — nada além disso:
 *
 *   • NÃO guarda credencial nem endereço (conexão é a destination do
 *     assinante — ADR-0023);
 *   • NÃO é unidade de ativação (essa é a matriz — ADR-0024);
 *   • é OPCIONAL e permanece opcional: fonte sem sistema é válida para
 *     sempre, e todo filtro por sistema simplesmente não a inclui.
 *
 * `type` referencia o catálogo built-in (`srv/catalog/system-types.v1.json`)
 * — que SUGERE, não limita. NENHUM caminho valida, normaliza ou apara o valor:
 * tipo fora do catálogo, vazio e só-espaços são todos aceitos e gravados como
 * vieram. A tela oferece o catálogo por conveniência; o contrato não o exige,
 * porque criar fonte e matriz sem cadastrar sistema é uso previsto do produto.
 * Guardado por TC-F7-16 em `test/integration/test-systems.js` — um guard novo
 * aqui deixa a suíte vermelha, de propósito.
 */
entity Systems : cuid, managed {
  // `not null` é do SQL: barra NULL, e string vazia satisfaz. É o pretendido —
  // ver o bloco acima. Não trocar por `@mandatory` nem por guard de serviço.
  type        : String(30) not null;   // BTP_SUBACCOUNT | BTP_GLOBAL_ACCOUNT | IAS | CPI | OTHER…
  // Rótulo do cliente ("IAS Produção"). Único no tenant, comparado sem caixa
  // nem espaços de borda — guard `system_name_taken` em srv/service.js (a
  // unicidade é POLÍTICA de service, não constraint; ver o comentário lá).
  name        : String(120) not null;
  description : String(500);
  sources     : Association to many Sources on sources.system = $self;
}

/**
 * Fonte de dados conectada — **ponteiro para uma BTP Destination**
 * (ADR-0023). Endereço, credencial e tipo de conector vivem na
 * destination (Additional Properties `MAV.*`) da subaccount DO
 * ASSINANTE, administrada no cockpit do cliente; o produto não tem tela
 * nem CRUD de conexão e nunca custodia credencial. Aqui ficam só o
 * ponteiro e o estado de produto.
 */
@assert.unique: { destination: [destinationName] }
entity Sources : cuid, managed {
  // Unicidade em DUAS camadas, por decisão do ADR-0030:
  //   1. guarda de service (`recusaDestinationRepetida`, srv/service.js) — dona
  //      do caminho comum, dá a mensagem específica `source_destination_taken`;
  //   2. a constraint ACIMA — árbitro do caso concorrente que a guarda não
  //      alcança (dois CREATEs simultâneos passavam os dois pré-checks e
  //      gravavam duplicata em silêncio). O perdedor recebe 409
  //      `entity_duplicate_key` pelo hook global de erro.
  // A anotação é a forma de ENTIDADE de propósito: a forma de ELEMENTO não gera
  // constraint no DDL — medido. Pré-requisito de dado: o service PERSISTE o
  // valor com trim (sem isso ' d1 ' e 'd1' seriam linhas distintas aqui e a
  // mesma destination para o produto).
  // NULL ⇔ fonte PUSH (F4b/ADR-0017): não há destination porque o produto não
  // conecta — o broker do assinante ENTREGA. A obrigatoriedade do regime PULL
  // não sumiu: mudou de camada, para o guard XOR de `srv/service.js`, que
  // recusa pull sem destination e push COM destination.
  destinationName    : String(200);
  // Tipo de conector VINCULADO à fonte. A fonte de verdade continua sendo a
  // destination no PULL (`MAV.connectorType` — ADR-0023): esta coluna nasce
  // NULL e é PINADA pelo executor SCAN na 1ª varredura, como vínculo — não
  // como cadastro. Serve à guarda R4: o tipo que escreveu o watermark é o
  // único que pode continuar escrevendo (srv/connectors/scan.js).
  // No PUSH ela é gravada no CREATE, pela allowlist `PUSH_TYPES`
  // (srv/connectors/push.js). Em nenhum dos dois regimes o cliente a escreve
  // em fonte pull — o guard XOR do service recusa.
  connectorType      : String(30);
  // Segredo do webhook em repouso, no formato `salt$sha256(salt+segredo)`. O
  // segredo em claro NUNCA é persistido, logado ou devolvido num READ: ele
  // aparece UMA vez, na resposta da action que o gera/rotaciona.
  pushCredentialHash : String(128);
  scanEveryMinutes   : Integer not null default 60;  // guards: srv/service.js (piso 10 / teto 1440); o piso do DIGEST é outro (15). Sem efeito no regime push (o broker entrega)
  scanOverlapMinutes : Integer not null default 5;   // guard: overlap <= intervalo
  enabled            : Boolean not null default true;

  // Estado de leitura por janela — escrito pelo executor SCAN no fecho da
  // varredura (srv/connectors/scan.js; guard anti-retrocesso no UPDATE).
  scanWatermarkTo     : Timestamp;
  // F6b — fim da última janela-dia CONTÍGUA com arquivo CONFIRMADO no Object
  // Store (espelho do watermark acima, para o ARQUIVO). Escrito só pelo
  // executor ARCHIVE (guard anti-retrocesso); é a régua do invariante
  // archive-before-purge: o expurgo de `Events` não passa dele.
  archiveWatermarkTo  : Timestamp;
  scanLookbackMinutes : Integer not null default 1440;  // 1ª janela = últimas 24 h (PLAN §2)
  // Orçamento de páginas por fonte (lição L7 — dois leitores, um orçamento).
  // Decrementado por página lida; refill integral quando now >= apiBudgetRefillAt.
  apiBudgetTokens     : Integer not null default 120;   // páginas/hora (ordem operada no leitor de referência)
  apiBudgetRefillAt   : Timestamp;

  // Quem aponta para esta fonte agora é a MATRIZ (ADR-0024): o escopo deixou
  // de ser regra↔fonte e passou a ser matriz↔fonte.
  matrices : Association to many MatrixSources on matrices.source = $self;

  // Âncora lógica OPCIONAL (ADR-0027). NULL é estado legítimo e permanente:
  // toda fonte anterior ao ADR nasceu sem sistema e continua funcionando.
  // Filtro por sistema é join daqui — nada é desnormalizado em Events/Findings.
  system   : Association to Systems;
}

/**
 * Regra — **definição de monitoramento**, não unidade de ativação (ADR-0024).
 * Uma regra só é avaliada quando vinculada a uma **matriz publicada e ativa**:
 * criar, editar ou copiar regra NÃO liga detecção nenhuma. Publicar a REGRA
 * (`RuleVersions`) congela o conteúdo dela; publicar a MATRIZ é o que leva esse
 * conteúdo para o motor.
 */
entity Rules : cuid, managed {
  name               : String(100) not null;
  description        : String(1000);
  // ── A condição, em UM de dois modos (ADR-0033; guard de modo no service) ──
  // MODO V1 — condição única nas 3 colunas abaixo (nullable desde a árvore:
  // regra em modo árvore as deixa NULL; linha v1 continua preenchendo as 3).
  field              : String(100);            // caminho plano no evento normalizado
  operator           : RuleOperator;
  value              : String(1000);           // IN_LIST: JSON array; IS_SET: ignorado
  // MODO ÁRVORE — dialeto do Sentinel por cópia adaptada (ADR-0033 r.1):
  // `{"when": <nó>}` com all/any/not e folha {field, op, value|valueField},
  // `op` minúsculo. AUTORITATIVA quando presente; compilada na escrita, na
  // publicação e na instalação de pack — árvore malformada nunca persiste.
  definition         : LargeString;
  criticality        : Criticality not null default 'MEDIUM';
  // AFINIDADE DE CONECTOR — de que tipo de fonte esta regra trata (a condição é
  // escrita sobre o vocabulário de UM conector, ADR-0034). NULL = qualquer fonte.
  // É CONTEÚDO (imutável em regra de pack; o sync converge) e viaja na versão
  // publicada e no snapshot da matriz. O classificador compila a entrada só
  // quando o tipo dela e o da fonte são compatíveis — pula SOMENTE com os dois
  // conhecidos e diferentes; na dúvida, avalia. A afinidade da MATRIZ
  // (`RuleMatrices.connectorType`) continua existindo como escopo grosso
  // opcional; os dois filtros compõem por E.
  connectorType      : String(30);
  cooldownMinutes    : Integer not null default 60;    // definição; supressão é F5
  // CHAVE DE SUPRESSÃO POR ATRIBUTOS (master E2). JSON array de chaves do
  // catálogo (`listRuleAttributes`), até 10 — ex.: ["actorId"]. Com ela, a
  // janela de cooldown é POR COMBINAÇÃO DE VALORES desses atributos (dois
  // atores distintos não se silenciam); sem ela (NULL ou []), a janela é por
  // regra/fonte/matriz, como sempre foi (`CooldownStates`). É CONTEÚDO: viaja
  // na versão publicada e no snapshot da matriz, imutável em regra de pack —
  // mudar a chave exige republicar, como qualquer edição de condição.
  suppressionKeyFields : String(1000);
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

  versions : Composition of many RuleVersions on versions.rule = $self;
  matrices : Association to many MatrixRules on matrices.rule = $self;
}

// ────────────────────── Matrizes (ADR-0024) ───────────────────────
// Espelho do modelo provado do Sentinel (`RuleMatrices`/`MatrixRules`/
// `MatrixVersions`/vínculo com destination), sem a hierarquia organizacional:
// aqui o container HDI é a fronteira (ADR-0014), então não há discriminador.

/**
 * **Matriz de regras — a unidade de ativação do produto.**
 *
 * Duas dimensões INDEPENDENTES, e é essa separação que a auditoria exige:
 *  - `status` draft|published + `publishedVersion` → o CONTEÚDO que vale
 *    (snapshot congelado em `MatrixVersions`);
 *  - `active` → se esse conteúdo é avaliado agora.
 * Publicar NUNCA ativa. Matriz sem `publishedVersion` é **dormente**: não
 * avalia nada, nem em draft. Matriz em draft que já teve publicação continua
 * avaliando a última versão publicada (o rascunho não vaza para o motor).
 */
@assert.unique: { name: [name] }
entity RuleMatrices : cuid, managed {
  name              : String(200) not null;
  description       : String(2000);

  // Kill-switch operacional do cliente, com trilha própria. Nasce FALSE em
  // TODA matriz — inclusive a gerenciada do pack: ativar é sempre ato
  // deliberado de quem opera (ADR-0024 decisão 4).
  active            : Boolean not null default false;
  activeChangedBy   : String(255);
  activeChangedAt   : Timestamp;

  // true = para no primeiro vínculo (por `sortOrder`) que casar com o evento.
  firstMatchWins    : Boolean not null default false;

  // Ciclo editorial (draft → publish), igual ao da referência.
  status            : String(20) not null default 'draft';   // 'draft' | 'published'
  publishedVersion  : Integer;                                // null = dormente
  draftVersion      : Integer;                                // publishedVersion + 1 enquanto há rascunho
  publishedBy       : String(255);
  publishedAt       : Timestamp;

  // Procedência: MAV = gerenciada por content pack (composição é do sync);
  // USER = do cliente (cópia ou criada do zero).
  origin            : String(10) not null default 'USER';     // 'MAV' | 'USER'
  baselineProtected : Boolean not null default false;         // protege CONTEÚDO/composição, nunca o `active`

  // Afinidade da matriz com um TIPO DE CONECTOR (1 matriz baseline por tipo de
  // conector). Regra é sempre específica de um conector — a mesma folha que
  // casa um evento de Audit Log nunca casa um changelog de IAS —, então avaliar
  // uma matriz contra fonte de OUTRO conector é custo puro por evento.
  //
  // NULL = avalia TODAS as fontes (comportamento anterior, preservado em toda
  // matriz existente). A matriz gerenciada de um pack herda o `connectorType`
  // declarado no pack; matriz do cliente pode editá-lo.
  //
  // O classificador pula a matriz somente quando OS DOIS lados são conhecidos e
  // diferem: fonte sem `MAV.connectorType` na destination tem esta coluna NULL
  // (caso real — ver `Sources.connectorType`) e continua sendo avaliada. Na
  // dúvida, avalia-se: falso negativo por filtro é pior que avaliação a mais, e
  // o `when` da regra é quem decide.
  connectorType     : String(30);

  // Canal de saída DESTA matriz (ADR-0024 decisão 7). Os modos avançados
  // (SMTP do tenant, ANS) chegam na F5b — o enum já é o ponto único.
  notificationChannel : ChannelType not null default 'SMTP_CENTRAL';

  // Cadência de digest DESTA matriz, em minutos (ADR-0026). NULL herda o
  // default do produto (DIGEST_EVERY_MINUTES) — a matriz urgente pode avisar
  // de hora em hora enquanto as demais seguem no resumo diário, sem que uma
  // interfira no relógio da outra. Faixa [15, 1440] validada no service.
  digestEveryMinutes  : Integer;

  bindings : Composition of many MatrixRules              on bindings.matrix = $self;
  versions : Composition of many MatrixVersions           on versions.matrix = $self;
  scopes   : Composition of many MatrixSources            on scopes.matrix   = $self;
  targets  : Composition of many MatrixNotificationTargets on targets.matrix = $self;
}

/**
 * Vínculo N:N matriz↔regra, com os **overrides por matriz**: a mesma regra
 * pode valer como HIGH numa matriz e MEDIUM noutra, sem duplicar a definição.
 *
 * `enabled` aqui é liveness (lido AO VIVO pelo motor, sem republicar);
 * `sortOrder` decide a ordem de avaliação e quem vence com `firstMatchWins`.
 */
entity MatrixRules {
  key matrix                  : Association to RuleMatrices;
  key rule                    : Association to Rules;
      enabled                 : Boolean not null default true;
      sortOrder               : Integer not null default 0;
      criticalityOverride     : Criticality;
      notifyOverride          : Boolean;
      cooldownMinutesOverride : Integer;
      // Override da chave de supressão por vínculo (mesmo regime dos demais):
      // NULL herda a chave da regra; '[]' EXPLÍCITO desliga os atributos neste
      // vínculo (chave legada) — lista vazia é valor, não ausência.
      suppressionKeyFieldsOverride : String(1000);
}

/**
 * Snapshot IMUTÁVEL de uma publicação da matriz — o que o motor lê.
 *
 * Guardar o conteúdo aqui (e não seguir os ponteiros vivos) é o que faz
 * "editar uma regra" não mudar a detecção até alguém republicar a matriz.
 * `snapshotHash` permite conferir integridade e comparar versões sem diff
 * de texto.
 */
entity MatrixVersions : managed {
  key matrix        : Association to RuleMatrices;
  key version       : Integer;
      name          : String(200);
      description   : String(2000);
      firstMatchWins : Boolean not null default false;
      snapshotRules : LargeString not null;   // JSON: vínculos + conteúdo publicado de cada regra
      snapshotHash  : String(64) not null;    // SHA-256 do snapshotRules
      publishedBy   : String(255) not null;
      publishedAt   : Timestamp not null;
      comment       : String(1000);
}

/**
 * Escopo da matriz por fonte. **Sem nenhuma linha = a matriz vale para TODAS
 * as fontes** — divergência deliberada da referência (que exigia vínculo
 * explícito), para a baseline funcionar sem configuração no onboarding.
 */
entity MatrixSources {
  key matrix          : Association to RuleMatrices;
  key source          : Association to Sources;
      active          : Boolean not null default true;
      processingOrder : Integer not null default 0;
}

/**
 * Destinatários DESTA matriz (ADR-0024 decisão 7 — divergência da referência,
 * onde a lista era por unidade organizacional). Cada matriz avisa quem lhe
 * interessa: a matriz de acessos vai para o time de segurança, a de compras
 * para o time de compras.
 *
 * Endereço é validado no service (L9/L10) — nunca confiar no cliente.
 */
@assert.unique: { addressInMatrix: [matrix, address] }
entity MatrixNotificationTargets : cuid, managed {
  matrix  : Association to RuleMatrices not null;
  address : String(255) not null;
  enabled : Boolean not null default true;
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

      // A ativação NÃO mora mais aqui (ADR-0024): quem liga/desliga é a
      // `RuleMatrices.active` da matriz gerenciada que este pack instala. O
      // pack voltou a ser só o registro de instalação/sync do CONTEÚDO.
      matrix            : Association to RuleMatrices;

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
 * Payload CRU aguardando arquivamento — vida curta POR DESENHO (F6b, master
 * §4.6a): a linha nasce na MESMA passada do INSERT de `Events` (as duas portas
 * de ingestão) e morre no fecho do job ARCHIVE que a arquivou.
 *
 * NÃO é histórico: é fila de material. Por isso está em `RETENTION_EXEMPT` —
 * quem a apaga é o fecho do ARCHIVE, nunca um TTL cego: linha velha demais SEM
 * arquivo é ALERTA de fail-closed (`ARCHIVE_MAX_STAGING_AGE_HOURS`), porque
 * descartá-la seria perder o RAW que `Events` não guarda.
 */
entity RawStaging {
  key event      : Association to Events;              // 1:1 — a identidade é a do evento
      source     : Association to Sources not null;    // varredura por (fonte × janela) sem join
      occurredAt : Timestamp not null;                 // cópia deliberada: define a JANELA do arquivo
      raw        : LargeString not null;               // JSON cru da origem (registro da API / CloudEvent)
      capturedAt : Timestamp not null;
}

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
  matrix            : Association to RuleMatrices;   // DIGEST é por matriz (ADR-0026); NULL = job legado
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
  // Matriz que produziu o achado (ADR-0024). A MESMA regra vinculada a duas
  // matrizes ativas gera DOIS achados do mesmo evento — é assim que o relatório
  // por matriz fecha. Nullable só por causa do histórico anterior ao modelo.
  matrix      : Association to RuleMatrices;
  versionNo   : Integer not null;
  criticality : Criticality not null;
  status      : FindingStatus not null default 'NEW';
  detectedAt  : Timestamp not null;
  notification: Association to Notifications;   // preenchida quando entra num digest

  // Snapshot de atributos avaliados NÃO existe por decisão (IA-F1): o Context
  // Builder da camada de IA reconstitui o contexto de `Events.normalized` +
  // `RuleVersions.definition`, ambos imutáveis e persistidos — duplicar seria
  // dado redundante e um segundo lugar para divergir.
}

// Re-classificação é idempotente: o mesmo evento nunca gera dois achados da
// mesma regra NA MESMA MATRIZ (o estágio pode reprocessar sem medo). Via duas
// matrizes distintas são dois achados — deliberado (ADR-0024): cada matriz tem
// seu público e seu relatório.
annotate Findings with @assert.unique.eventRuleMatrix: [ event, rule, matrix ];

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
  // Matriz cujos achados este digest entregou (ADR-0024): o envio é POR MATRIZ,
  // para a lista DELA. Nullable só pelo histórico anterior ao modelo.
  matrix       : Association to RuleMatrices;
  recipients   : String(1000) not null;   // snapshot dos destinatários no envio
  findingCount : Integer not null default 0;
  deliveryId   : String(255);             // id REAL do canal — nunca UUID interno
  reason       : String(500);             // motivo tipado do ACCEPTED_NO_ID/FAILED
  sentAt       : Timestamp;
  // Âncora temporal do expurgo (PLAN_CTX_RETENCAO_DADOS): `sentAt` é NULO em
  // PENDING e também no FAILED gravado por srv/lib/notify/digest.js (o ramo que
  // registra falha de canal não escreve sentAt). Sem esta coluna, notificação
  // que nunca saiu viveria para sempre. Só `createdAt` — o aspecto `managed`
  // completo traria createdBy/modifiedAt sem consumidor (invariante 11).
  createdAt    : Timestamp @cds.on.insert: $now;

  findings : Composition of many Findings on findings.notification = $self;
}

/**
 * Cooldown por (regra, fonte, matriz) — a supressão SEM atributos: a chave
 * legada, usada por toda regra cuja política efetiva não escolhe atributos
 * (master E2; a irmã por atributos é `SuppressionStates`, abaixo).
 * Arma no primeiro match notificável; enquanto `suppressUntil` for futuro, os
 * matches seguintes viram `Findings SUPPRESSED` (visíveis, sem notificar).
 */
entity CooldownStates {
  key rule          : Association to Rules;
  key source        : Association to Sources;
  // A MATRIZ entra na chave (ADR-0024 / decisão do operador em 2026-08-09):
  // cada matriz tem seu público, então a janela é de cada uma. Sem a matriz
  // aqui, a primeira que detectasse silenciaria o achado equivalente nas
  // outras — e o time da segunda matriz nunca seria avisado de um evento que
  // lhe diz respeito. Repetir o aviso quando a mesma regra vive em duas
  // matrizes é o comportamento CORRETO: são dois públicos distintos.
  key matrix        : Association to RuleMatrices;
      suppressUntil : Timestamp not null;
}

/**
 * Supressão por ATRIBUTOS (master E2) — a janela de cooldown de UMA combinação
 * de valores dos atributos escolhidos, por regra, fonte e matriz. Irmã de
 * `CooldownStates`, que continua sendo a chave sem atributos: a regra decide
 * qual das duas usa pela política efetiva (`matrices.effectiveSuppressionKeyFields`).
 *
 * `attributeHash` é SHA-256 dos valores canonizados (`suppression.attributeHashOf`,
 * a MESMA canonização do `groupBy` da agregação) — a tabela nunca guarda o valor
 * (dado pessoal do catálogo não pode virar coluna de estado).
 *
 * Ciclo de vida: nasce/renova por UPSERT no classificador quando um achado
 * NOTIFICÁVEL passa; vale enquanto `suppressUntil` for futuro; vencida é
 * indistinguível de ausente para o único leitor (o classificador só carrega
 * `suppressUntil > agora`) e sai pela varredura de retenção (`RETENTION_OWNED`,
 * `unit: 'expiry'`) — nunca pela agregação nem por TTL cego. Mudar a chave da
 * regra muda o hash: a linha antiga não é mais consultada, vence e sai.
 */
entity SuppressionStates {
  key rule          : Association to Rules;
  key source        : Association to Sources;
  key matrix        : Association to RuleMatrices;
  key attributeHash : String(64);
      suppressUntil : Timestamp not null;
}

/**
 * Estado parcial de agregação ([ADR-0035]) — a memória que uma regra de
 * limiar precisa ter ENTRE lotes de classificação.
 *
 * A chave É o escopo de contagem: (matriz, regra, início-da-janela, grupo).
 * A **matriz** entra pelo mesmo motivo do cooldown acima — a unidade de
 * avaliação e de achado do produto é a matriz (ADR-0024): a mesma regra em
 * duas matrizes conta e dispara separadamente, para dois públicos distintos.
 *
 * `windowStart` é `floor(occurredAt / janela) * janela` — função pura do
 * instante do EVENTO, nunca do relógio de quem classifica: o mesmo evento cai
 * na mesma janela em qualquer máquina, a qualquer hora que seja processado.
 *
 * `fired` é o árbitro do disparo único: a transição para `true` é um UPDATE
 * condicional (`WHERE fired = false`) e só quem afeta a linha emite o achado —
 * dois caminhos de classificação concorrentes nunca alarmam em dobro.
 *
 * NÃO é histórico: janela encerrada é estado morto, expurgado pelo próprio
 * estágio de classificação (por isso `RETENTION_EXEMPT` em srv/lib/retention.js).
 * Reclassificação deliberada de eventos passados reconstrói do zero.
 */
entity AggregateStates {
  key matrix       : Association to RuleMatrices;
  key rule         : Association to Rules;
  key windowStart  : Timestamp;
  key groupHash    : String(64);
      count        : Integer not null default 0;
      // Só `metric: distinctCount` usa: JSON array dos valores já vistos no
      // grupo. LargeString porque a cardinalidade é do conteúdo da regra, não
      // do modelo — o teto duro do matcher é que protege a linha.
      // NUNCA use esta coluna em predicado: LargeString é NCLOB no HANA e
      // comparar NCLOB é erro de banco (pitfalls §3.1b). Quem precisa de
      // compare-and-swap sobre ela usa `count` como token.
      distinctJson : LargeString;
      fired        : Boolean not null default false;
      // ATENÇÃO ao nome: guarda o instante de PROCESSAMENTO da última
      // contabilização, não o instante do evento. É o sinal de INATIVIDADE que
      // o expurgo do estágio usa — a idade da janela não serve, porque evento
      // atrasado (replay, backlog) cria janela antiga que está viva agora.
      lastEventAt  : Timestamp;
}

/**
 * O LIVRO exactly-once da contagem de agregação (ADR-0036).
 *
 * Uma linha por CONTRIBUIÇÃO de um evento a uma janela/grupo. A PK natural
 * `(matrix, rule, event)` é o ÁRBITRO: quem insere conta, e violação de
 * unicidade significa "este evento já contou" — a mesma arbitragem por escrita
 * do disparo único e do dedupe de `Findings`, agora valendo por evento.
 *
 * A decisão do limiar DERIVA deste livro (contagem das linhas do grupo, com
 * semântica de travessia), nunca do contador materializado em
 * `AggregateStates` — aquele é leitura de conveniência e ponto de serialização.
 *
 * Ciclo de vida preso ao estado (ADR-0035 r.6): morre na mesma passada do fecho
 * que apaga a linha do grupo. Livro que sobreviva ao seu estado responderia
 * "já contou" para uma contagem que recomeçou — e emudeceria a janela.
 */
entity AggregateContributions {
  key matrix      : Association to RuleMatrices;
  key rule        : Association to Rules;
  key event       : Association to Events;
      // Correlação com a linha de estado: serve à contagem do grupo e à purga
      // conjunta. Tipos comparáveis por decisão — nunca LOB (pitfalls §3.1b).
      windowStart : Timestamp   not null;
      groupHash   : String(64)  not null;
      // Instante de PROCESSAMENTO da contribuição (não o do evento). Duas
      // funções: é parte da evidência (ADR-0036 r.4 — "quando este evento entrou
      // na contagem") e separa ERAS da mesma chave no expurgo. Sem ele, um
      // evento tardio que reviva uma janela já expurgada ressuscitaria o livro
      // antigo junto com o estado, e a contagem continuaria de onde parou em vez
      // de recomeçar do zero.
      recordedAt  : Timestamp   not null;
}

/**
 * Exclusão mútua POR FONTE do estágio de classificação (ADR-0036 r.3).
 *
 * É OTIMIZAÇÃO, nunca correção: a exatidão da contagem vem do livro acima.
 * Lease detido por outra execução pula esta fonte (`skippedByLease`); só a
 * falha do mecanismo segue sem lease, mais lenta e sem perder exatidão.
 *
 * `holder` é o fencing: renovação e liberação valem apenas para quem detém.
 * `leaseUntil` no passado = adquirível por outra execução (crash não tranca a
 * fonte). Auto-gerida: não entra em retenção nem em expurgo de estágio.
 */
entity ClassifyLeases {
  key source     : Association to Sources;
      holder     : String(36) not null;
      leaseUntil : Timestamp  not null;
}

/**
 * Template do e-mail de digest (ADR-0025) — duas linhas por tenant:
 *
 *  - `MANAGED`: versão oficial da MAV, em inglês, **sincronizada
 *    automaticamente** do arquivo versionado no produto (`srv/templates/`).
 *    Imutável para o cliente (guard 403) — é conteúdo managed, como as regras
 *    de pack. Está SEMPRE disponível: é o fallback quando o custom falta ou
 *    quebra.
 *  - `CUSTOM`: versão própria do cliente, enviada por action. O sync nunca a
 *    toca.
 *
 * Qual das duas vale é `NotificationSettings.templateMode`.
 */
entity NotificationTemplates : managed {
  key id         : String(10);            // 'MANAGED' | 'CUSTOM'
      html       : LargeString not null;  // tokens do ADR-0025 §1 (3 níveis)
      version    : String(20);            // preenchida só na MANAGED (versão do arquivo)
      lastSyncAt : Timestamp;             // idem — quando o sync a alinhou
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
      // Qual template o renderer usa (ADR-0025). CUSTOM ausente ou inválido
      // cai para MANAGED com warn — o e-mail nunca deixa de sair por template.
      templateMode  : String(10) not null default 'MANAGED';   // 'MANAGED' | 'CUSTOM'
}

// ══════════════════════════════════════════════════════════════════
// Evidência: extração dual + Object Store (F6 — ADR-0008/0009)
// ══════════════════════════════════════════════════════════════════

/** Tipo de artefato materializado por execução (ADR-0009 decisão 1). */
type ArtifactType : String(20) enum {
  EVIDENCE_XLSX  = 'EVIDENCE_XLSX';    // planilha classificada — o auditor abre
  CORPUS_NDJSON  = 'CORPUS_NDJSON';    // bruto gzipado — insumo do pilar Analyze
  // F6b — arquivamento CONTÍNUO por janela de ingestão (não é extração sob
  // demanda): NDJSON gzipado com o RAW + normalized de cada evento da janela.
  // É a cópia durável que torna o expurgo de `Events` seguro
  // (archive-before-purge) e o corpus de ML do pilar Analyze.
  ARCHIVE_NDJSON = 'ARCHIVE_NDJSON';
}

/**
 * Configuração de ARQUIVAMENTO do tenant (singleton — F6b, master §4.6c).
 *
 * `mode = 'PROVIDER'` (default, zero-config): objetos no bucket do provider
 * sob o prefixo do tenant (ADR-0008). `mode = 'TENANT_DESTINATION'`: objetos
 * no Object Store do PRÓPRIO cliente, resolvido pela Destination
 * `MAV.connectorType=ARCHIVE` da subaccount do assinante — credencial criada,
 * rotacionada e revogada pelo CLIENTE, nunca custodiada pelo produto (uso
 * transitório por job). Linha ausente = PROVIDER (default implícito, mesmo
 * regime do NotificationSettings acima).
 */
entity ArchiveSettings {
  key id              : String(10) default 'DEFAULT';   // singleton — guard no service
      mode            : String(20) not null default 'PROVIDER';  // 'PROVIDER' | 'TENANT_DESTINATION'
      destinationName : String(200);                    // exigida quando TENANT_DESTINATION
      changedBy       : String(255);
      changedAt       : Timestamp;
}

/** Estados de uma execução de extração. */
type ExtractionStatus : String(10) enum {
  QUEUED    = 'QUEUED';
  RUNNING   = 'RUNNING';
  COMPLETED = 'COMPLETED';
  FAILED    = 'FAILED';
}

/** Ciclo de vida do objeto no bucket (registry-first — lição L2). */
type ObjectStatus : String(10) enum {
  PENDING = 'PENDING';   // catalogado ANTES do primeiro byte
  STORED  = 'STORED';    // upload confirmado (tamanho/hash gravados)
  EXPIRED = 'EXPIRED';   // retenção vencida; o janitor já apagou os bytes
}

/**
 * UMA execução de extração — histórico REAL (P10 do master): cada pedido é uma
 * linha com chave própria e **nada sobrescreve nada**. A regra "uma exportação
 * ativa por fonte" é validação de action (409), nunca constraint: política de
 * negócio não vira chave primária.
 */
entity Extractions : cuid, managed {
  // Filtros do pedido — o que define o conteúdo do artefato.
  source      : Association to Sources;        // opcional: todas as fontes
  matrix      : Association to RuleMatrices;   // opcional: só o que ESTA matriz detectou
  criticality : Criticality;                   // opcional: piso de criticidade
  windowFrom  : Timestamp not null;
  windowTo    : Timestamp not null;

  status      : ExtractionStatus not null default 'QUEUED';
  requestedBy : String(255);

  // Contagens declaradas no fecho — é o que a auditoria confere contra a planilha.
  eventCount        : Integer not null default 0;
  findingCount      : Integer not null default 0;
  xlsxParts         : Integer not null default 0;
  // Preenchido quando o dataset estoura o teto absoluto: a planilha é OMITIDA
  // com motivo (o NDJSON bruto sempre existe — ADR-0009 decisão 5).
  xlsxOmittedReason : String(500);
  error             : String(1000);

  // ASSOCIATION, não Composition (DT-CTX-TRILHA-COMPOSITION-01): a navegação é
  // idêntica, mas o deep-delete do CAP morre. Como Composition, qualquer DELETE
  // futuro nesta extração levaria junto o catálogo de objetos — e, dois níveis
  // abaixo, a trilha de download, que é a ÚNICA resposta para "quem baixou a
  // evidência" (o download não passa pelo CAP: é URL assinada). Preservação
  // provada por TC-GRD-10.
  objects : Association to many ObjectRegistry on objects.extraction = $self;
}

/**
 * Catálogo do que existe no bucket — escrito **antes** do primeiro byte.
 *
 * A ordem é o invariante (lição L2, paga na referência): registrar depois do
 * upload deixa bytes órfãos que ninguém sabe apagar. Aqui, falha de registro
 * ABORTA o job sem tocar o bucket, e registro `PENDING` de job morto é o que o
 * sweep do janitor usa para achar o órfão.
 *
 * `objectKey` guarda a chave COMPLETA (já com o prefixo do tenant) — é a única
 * fonte de verdade para assinar URL: chave vinda de input do cliente jamais é
 * usada (ADR-0008 decisão 3).
 */
entity ObjectRegistry : cuid, managed {
  // DOIS produtores desde a F6b (adendo no ADR-0009 — o ledger continua ÚNICO
  // de propósito: o janitor é a sede da exclusão por expiração e varre UM
  // registro; a sonda avançada de arquivo apaga apenas seu próprio objeto):
  //   • EXTRAÇÃO (F6): `extraction` preenchida, campos de janela nulos;
  //   • ARQUIVO  (F6b): `extraction` NULA, `source`+`windowFrom/To`+
  //     `recordCount` preenchidos. Idempotência do arquivo =
  //     (source, artifactType, windowFrom, part), garantida por 1-job-por-
  //     janela no schedule (PLAN_CTX_ARQUIVO_RETENCAO §3.3).
  extraction   : Association to Extractions;
  source       : Association to Sources;
  windowFrom   : Timestamp;
  windowTo     : Timestamp;
  recordCount  : Integer;                         // contagem do manifest (linhas do NDJSON)
  artifactType : ArtifactType not null;
  part         : Integer not null default 1;      // XLSX particionado > 1; ARQUIVO: retardatários
  objectKey    : String(500) not null;
  sizeBytes    : Integer64;
  sha256       : String(64);
  status       : ObjectStatus not null default 'PENDING';
  // Obrigatório em TODO objeto (ADR-0009 decisão 2): sem data de morte, o
  // bucket cresce para sempre e o dado sensível fica exposto além do necessário.
  expiresAt    : Timestamp not null;

  // ASSOCIATION, não Composition — mesmo motivo do `objects` acima
  // (DT-CTX-TRILHA-COMPOSITION-01). Era aqui que o deep-delete apagava a trilha
  // append-only junto com o registro do objeto, medido por probe no sqlite real
  // em 2026-08-09: {reg:1, acc:1} → {reg:0, acc:0}. TC-GRD-10 prova o contrário.
  accesses : Association to many ObjectAccessLog on accesses.registry = $self;
}

/**
 * Trilha de emissão de URL assinada — APPEND-ONLY (nenhum handler de UPDATE ou
 * DELETE existe no serviço). Como o download não passa pelo CAP, esta é a única
 * resposta para "quem baixou a evidência, e quando".
 */
entity ObjectAccessLog : cuid {
  registry   : Association to ObjectRegistry not null;
  emittedAt  : Timestamp not null;
  emittedBy  : String(255);
  ttlSeconds : Integer not null;
}

/**
 * Consumo por período e classe (ADR-0040 r.5): a classe do trabalho é DIMENSÃO
 * da métrica, nunca métrica nova — kind do job (`SCAN`…), nome da política
 * (`credit-watch`…), identidade do canal (`PUSH`, `API`), entidade amostrada
 * (`mav.context.Events`…). `''` para métrica sem dimensão. Quantidade FÍSICA,
 * sempre: peso e conversão em crédito são da tarifa (`credit-weights.js`,
 * ADR-0021). Lido pelo extrato e pelo watch de crédito em `srv/lib/credit.js`.
 * O teto diário de extrações conta linhas de `Extractions` em `srv/service.js`,
 * não estas linhas mensais.
 *
 * ÚNICO escritor: `srv/lib/metering/` — as fronteiras (job, política, canal)
 * apuram, e o flush grava em transação própria (TC-MET-10 é proibitivo).
 * Métrica é LINHA, não coluna: acrescentar uma não migra nada. Vigentes:
 *   'jobRuns' / 'jobMillis'       (fronteira de job — dimensão = kind)
 *   'policyRuns' / 'policyMillis' (fronteira de política — dimensão = nome)
 *   'channelCalls'                (fronteira de canal — dimensão = canal)
 *   'ingestedEvents'              eventos NOVOS declarados por SCAN/INGEST
 *   'storageBytes'                bytes gravados no Object Store (EXPORT/ARCHIVE)
 *   'auditRecords'                registros emitidos ao Audit Log (repasse — P15)
 *   'notificationsSent'           mensagens entregues pelo DIGEST
 *   'aiTokens'                    espelho mensal de AiConsumptionCounters (abaixo)
 *   'recordDays'                  ocupação amostrada — dimensão = entidade retida
 * `dimension` entrou na chave com linhas existentes: o HDI recria a tabela e
 * copia os dados (shadow table migration — medido em 2026-09-19, ETAPA 0.3).
 */
entity ConsumptionCounters {
  key period    : String(7);       // 'YYYY-MM' (UTC)
  key metric    : String(30);
  key dimension : String(40) not null default '';   // '' = sem dimensão
      value     : Integer64 not null default 0;
}

/**
 * Árbitro da amostra diária de ocupação (ADR-0040 r.3): a UNIQUE da chave é o
 * que torna a amostra única por dia — o segundo tick do mesmo dia colide no
 * INSERT e não soma. Sem coluna de estado, sem "último dia amostrado" em
 * memória: um restart do worker não produz dupla contagem. Escritor:
 * `srv/lib/metering/occupancy.js` (política `usage-sampler`).
 */
entity UsageSamples {
  key day       : String(10);      // 'YYYY-MM-DD' (UTC)
      sampledAt : Timestamp not null;
}

/**
 * Consumo de IA por tenant — a linha RICA (ADR-0011 r.4: contador próprio,
 * separado do consumo de plataforma). O espelho mensal para o CRÉDITO é a
 * linha `aiTokens` em ConsumptionCounters (peso já armado na F8b em
 * `credit-weights.js`) — o extrato não muda. Chave composta = unicidade de
 * agregação, mesmo molde da entidade acima; upsert com retry otimista
 * (`srv/lib/ai/metering.js`).
 */
entity AiConsumptionCounters {
  key period          : String(7);    // 'YYYY-MM' (UTC, como na F8a)
  key operation       : String(40);   // chave do registry de política (ex.: 'finding.explain')
  key model           : String(60);   // identidade `modelo@versão` da chamada (ai-capabilities §2.4.2)
      // Gravado desde a IA-F0 e ainda sem leitor: o extrato não separa os dois
      // grupos. A dívida, com gatilho, é a DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01.
      operationGroup  : String(12) not null;  // GENERATION | INTERACTIVE (ADR-0011 r.4)
      calls           : Integer64 not null default 0;
      promptTokens    : Integer64 not null default 0;
      completionTokens: Integer64 not null default 0;
      totalTokens     : Integer64 not null default 0;
}

/**
 * Trace de geração de IA (master §11.1 — "como este texto foi produzido") e,
 * pela UNIQUE abaixo, o CACHE de explicação do ADR-0011 r.6.
 *
 * O TRACE É O CACHE, e isso não é economia de tabela: invalidação vira
 * ESTRUTURA. `contextHash` resume a evidência que virou prompt — evidência
 * mudou ⇒ hash muda ⇒ miss natural, sem TTL, sem flag, sem job de limpeza.
 * `promptVersion` entra na chave pelo mesmo motivo: prompt novo é `v2`, e o
 * cache do `v1` simplesmente deixa de ser consultado (nunca é "invalidado").
 * `locale` entra porque a explicação em pt e em en são respostas diferentes
 * para a mesma evidência. `cacheKey` diz QUEM disputa essa chave: a explicação
 * e a narrativa gravam nele o hash da evidência com a identidade do modelo
 * (regime de cache), e o turno, o preparo de bifurcação e toda linha de falha
 * gravam a identidade da própria linha (fora do cache) — o porquê está no
 * campo, mais abaixo.
 *
 * `finding` é Association para o app navegar; o produto NÃO gera constraint
 * de integridade (`cds.env.features.assert_integrity === false`, medido em
 * 2026-09-03), então o expurgo não trava — e este mapa declara `AiTraces`
 * ANTES de `Findings` (a ordem de declaração é a ordem de expurgo) para que o
 * acessório saia primeiro. Trace órfão eventual é histórico inofensivo; o
 * efeito prático de perder um trace é um cache miss, nunca um dado errado.
 */
entity AiTraces : cuid {
  // ANULÁVEL desde a conversa (ADR-0038): o turno de chat explica um RECORTE
  // (sistema/conector/matriz), não um achado único — manter o `not null` obrigaria
  // a inventar um achado "dono" para cada turno, e essa mentira apareceria na
  // auditoria como vínculo que ninguém escolheu. `explainFinding` continua sempre
  // preenchendo; quem lê o trace distingue as duas superfícies por este campo.
  // NULO AQUI NÃO ISENTA DA UNIQUE DE CACHE (fim deste bloco). No HANA o nulo
  // PARTICIPA da chave: dois traces de chat com a mesma tupla derrubam o INSERT
  // com `code 301 ... unique constraint violated: Table(MAV_CONTEXT_AITRACES),
  // Index(MAV_CONTEXT_AITRACES_CACHE) ... value=';11,chat-scoped;2,v1;64,7d0ef26055…'`
  // — o `;` inicial é este nulo ocupando a posição de `finding` (medido no
  // container do DEV). Quem trata nulo como distinto é o SQLite — medir a chave
  // só nele dá verde no dialeto de teste e 409 em produção, mesma família de
  // "HANA não compara NCLOB".
  // Quem isenta a conversa da chave é `cacheKey`, não este nulo — e a conversa
  // PRECISA ficar fora, porque diálogo não cacheia (a janela de histórico muda a
  // cada turno, o que faria o cache virar mecanismo morto). A corrida de turno é
  // arbitrada por `AiMessages.ordem`, nunca por esta chave.
  finding          : Association to Findings;
  // Turno de qual conversa produziu este trace (ADR-0038). NULL no
  // `explainFinding`, que não tem conversa. As duas superfícies dividem a mesma
  // tabela porque a pergunta que o trace responde é a mesma nas duas ("como este
  // texto foi produzido, com que evidência e a que custo") — e é o que permite
  // somar custo POR CONVERSA sem uma segunda tabela de contabilidade.
  conversation     : Association to AiConversations;
  operation        : String(40)  not null;   // chave do registry de política ('finding.explain')
  promptId         : String(60)  not null;   // 'explain-finding'
  promptVersion    : String(10)  not null;   // 'v1' — id+versão IMUTÁVEIS
  model            : String(60)  not null;   // identidade `modelo@versão` da geração (ai-capabilities §2.4.2)
  contextHash      : String(64)  not null;   // SHA-256 do contexto canônico (pré-redação)
  // REGIME DE CACHE desta linha — o campo que decide se ela DISPUTA a chave única
  // ou não. A explicação grava aqui o hash da evidência com a identidade
  // `modelo@versão` (`chaveDeCache` em `srv/ai-service.js`), e a narrativa o hash
  // do recorte, que leva o modelo (`srv/lib/ai/narrative.js`): mesma evidência e
  // mesmo modelo ⇒ mesmo valor ⇒ dois pedidos simultâneos colidem e o perdedor
  // relê a resposta do vencedor (o árbitro de concorrência que a ADR-0030 atribui
  // ao banco, e que nenhum pré-check de service alcança); troca de modelo é chave
  // nova. O turno, o preparo de bifurcação e toda linha `FAILED` gravam o ID da
  // PRÓPRIA linha: único por construção, então nenhuma delas disputa a chave com
  // ninguém. Sem esta coluna, a vista `inventory` — determinística porque não tem
  // `period` — faria o 2º turno da mesma pergunta chegar à UNIQUE com a tupla do
  // 1º, reverter a transação inteira do turno e devolver 409 sobre uma geração JÁ
  // PAGA.
  //
  // ANULÁVEL, e `contextHash` PERMANECE na chave ao lado deste campo, por
  // MIGRAÇÃO — não por gosto. O índice novo precisa ser um REFINAMENTO do que já
  // vigora em cada container HDI: acrescentar coluna a uma chave única só a
  // enfraquece (toda linha que satisfaz [finding, promptId, promptVersion,
  // contextHash, locale] satisfaz também a chave com `cacheKey` junto), então o
  // índice do upgrade sobe em QUALQUER assinante sem inspecionar o dado de
  // ninguém. Trocar `contextHash` POR `cacheKey` daria uma chave incomparável
  // com a atual: as linhas já gravadas ficam com `cacheKey` nulo e os traces de
  // chat antigos — todos com `finding` nulo — colidiriam entre si NA CRIAÇÃO DO
  // ÍNDICE, quebrando o deploy do assinante no upgrade. Nulo aqui é só o que
  // sobrou nas linhas anteriores à coluna; toda escrita grava o campo
  // (`srv/ai-service.js` e `srv/lib/ai/narrative.js`), e é por serem os dois os
  // únicos escritores que a coluna não precisa de `not null` com default —
  // default constante seria chave COMPARTILHADA, isto é, o defeito de volta com
  // outro nome.
  cacheKey         : String(64);
  maskingProfile   : String(20)  not null;   // 'catalog-v1' — como o Redactor tratou o contexto
  locale           : String(5)   not null;   // idioma da geração
  outcome          : String(12)  not null;   // OK | FILTERED | FAILED — FAILED com cacheKey = ID, nunca ocupa o cache
  output           : LargeString;            // nulo quando FILTERED/FAILED
  anchors          : LargeString;            // JSON: âncoras citadas pela geração
  // `AnalysisSpec` APLICADO (JSON), nunca o pedido pelo modelo: o que a auditoria
  // precisa ver é o recorte que DE FATO virou consulta — depois do clamp dos
  // tetos e da interseção com o escopo da conversa. Guardar o plano cru faria a
  // trilha afirmar uma análise que não aconteceu. NULL no `explainFinding`.
  plan             : LargeString;
  // PLANNED | DEFAULT (pergunta sem recorte analítico) | FALLBACK (plano inválido,
  // degradado para o retrato padrão do escopo). Sem esta coluna a degradação do
  // planner seria INVISÍVEL: a resposta sai igualmente fluente e ninguém saberia
  // que nenhum recorte foi aplicado — é por ela que a UI omite os chips "Análise
  // aplicada" no FALLBACK, em vez de fingir um recorte que não houve.
  plannerOutcome   : String(12);
  // As GERAÇÕES que esta linha pagou, uma por chamada ao modelo (ai-capabilities
  // §2.7.1): a linha é da SUPERFÍCIE (ADR-0038 r.4) e a lista diz como cada parte
  // foi produzida. JSON array; nulo nas linhas gravadas antes da coluna.
  generations      : LargeString;
  promptTokens     : Integer;
  completionTokens : Integer;
  durationMs       : Integer;                // latência da geração — insumo da decisão de morada do copiloto
  truncated        : Boolean default false;  // resposta cortada no teto de saída (finish_reason = 'length')
  createdBy        : String(255) not null;   // usuário do turno (escopo herdado, §11.2)
  createdAt        : Timestamp   not null;
}
annotate AiTraces with @assert.unique.cache: [ finding, promptId, promptVersion, contextHash, cacheKey, locale ];

/**
 * Conversa do copiloto — a UNIDADE de auditoria da camada de IA (ADR-0038 r.1).
 *
 * O ESCOPO É O TETO, e é declarado na criação: `system`/`source`/`matrix` dizem
 * o que a IA pode enxergar naquele diálogo, e não mudam mais. Os três são
 * anuláveis e a combinação vazia é legítima — nenhum recorte = tenant inteiro.
 * Trocar de recorte não edita a conversa; abre outra (um clique). Escopo mutável
 * quebraria a unidade de auditoria: um turno antigo passaria a ser lido sob um
 * recorte que não era o dele quando a resposta foi gerada.
 *
 * `turns` NÃO é telemetria: é o token de concorrência otimista do turno. A fase
 * final do handler re-lê este número e recusa (`ai_conversation_busy`) quando
 * outro turno concluiu no meio do caminho — sem ele, dois envios simultâneos da
 * mesma conversa disputariam a mesma posição de sequência.
 *
 * `title` é gerado por IA no primeiro turno quando `AI_CHAT_TITLE_GENERATED`
 * está ligado; o default do leitor em `srv/ai-service.js` é `true`. Sem geração,
 * o fallback é a primeira mensagem truncada.
 *
 * `createdBy`/`createdAt` explícitos (não `managed`) porque o dono é regra de
 * VISIBILIDADE — todo papel, inclusive Admin/TenantAdmin, só lê e continua as
 * próprias conversas nestas projeções (`srv/ai-service.js` filtra `createdBy`).
 * `modifiedBy`/`modifiedAt` do managed não teriam
 * consumidor: quem responde "última atividade" é `lastAt`, escrito pelo turno.
 *
 * Escopo apagado depois (Source/Matrix removidos) deixa a associação nula e a
 * conversa CONTINUA legível — auditoria de um diálogo antigo não pode depender
 * de um cadastro que o cliente tinha o direito de excluir.
 */
entity AiConversations : cuid {
  title      : String(120) not null;   // IA no 1º turno se AI_CHAT_TITLE_GENERATED; senão fallback truncado
  // Escopo declarado na criação — IMUTÁVEL (ADR-0038 r.1); anuláveis de propósito.
  system     : Association to Systems;
  source     : Association to Sources;
  matrix     : Association to RuleMatrices;
  turns      : Integer   not null default 0;  // turnos CONCLUÍDOS — token de concorrência do turno
  lastAt     : Timestamp not null;            // última atividade — ordenação da lista de conversas
  createdBy  : String(255) not null;          // dono: quem lê e quem continua
  createdAt  : Timestamp not null;
  // ── BIFURCAÇÃO (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA) — anuláveis: conversa
  // comum tem as duas NULL, e nasce byte a byte como antes.
  //
  // `branchOf` é REGISTRO ("de onde este contexto veio"). Excluir a origem ANULA
  // o ponteiro e não toca na bifurcada (aresta no mapa de integridade,
  // `srv/lib/referential-integrity.js` — o mesmo modo das três de escopo): o
  // que ela herdou fica em `branchContext`, e a tela diz "(conversa de origem
  // excluída)" quando o texto existe e o ponteiro não.
  //
  // `branchContext` é o resumo herdado, LEGÍVEL (nomes reais), como
  // `AiMessages.content`: é o que o usuário viu e aprovou ao enviar. Vai ao
  // modelo pseudonimizado a cada turno, com o dicionário do turno. NUNCA em
  // predicado: é NCLOB, e HANA não o compara (pitfalls §3).
  branchOf      : Association to AiConversations;
  branchContext : LargeString;
}

/**
 * Mensagem de uma conversa — o transcript persistido NO SERVIDOR (ADR-0038).
 *
 * `seq` é a ordem dentro da conversa e existe porque quem audita lê por
 * `ORDER BY seq`: ordenar por carimbo de criação empataria as duas mensagens de
 * um turno (usuário e assistente são gravados na MESMA transação) e o diálogo
 * ficaria ambíguo justamente no momento em que a auditoria precisa dele exato.
 *
 * `content` é anulável só no assistant recusado pelo filtro de conteúdo
 * (`AiTraces.outcome = FILTERED`): a recusa faz parte da história da conversa e
 * sumiria se a linha não fosse gravada — o desfecho vive no trace, não num texto
 * de desculpa inventado aqui.
 *
 * `trace` só existe na linha do assistant (1:1 com a geração): é por ele que
 * custo, modelo, plano aplicado e âncoras do turno se ligam à conversa.
 */
entity AiMessages : cuid {
  conversation : Association to AiConversations not null;
  seq          : Integer   not null;   // 1,2,3… user/assistant alternados
  role         : String(10) not null;  // 'user' | 'assistant'
  content      : LargeString;          // nulo no assistant FILTERED (a recusa é história, não vazio)
  trace        : Association to AiTraces;   // só no assistant — 1:1 com a geração
  // Chave de idempotência do turno: UUID gerado pela UI a cada envio e REUSADO no
  // retry. Só a linha `user` a carrega; no assistant fica NULL de propósito (ver
  // a UNIQUE `turno` abaixo).
  clientTurnId : UUID;
  createdAt    : Timestamp not null;
}

// Árbitro da CORRIDA de turno (dois turnos DIFERENTES ao mesmo tempo): impede
// que duas mensagens ocupem a mesma posição da mesma conversa. O token `turns`
// da conversa é a guarda do caminho comum; esta chave é o árbitro da janela
// residual entre o re-check e o INSERT — o perdedor vira `ai_conversation_busy`
// (409) e NADA fica meio-gravado (a fase de persistência é uma tx atômica).
annotate AiMessages with @assert.unique.ordem: [ conversation, seq ];

// Árbitro do RETRY (o MESMO turno de novo, porque a resposta HTTP se perdeu) —
// GLOBAL de propósito, sem `conversation` na chave. O caso que decide o desenho é
// o retry do PRIMEIRO turno: ele chega SEM `conversationId`, porque a resposta que
// o informaria foi exatamente a que se perdeu. Uma chave [conversation,
// clientTurnId] não teria como casar nesse reenvio, e o retry criaria uma conversa
// DUPLICADA mais uma segunda geração PAGA. Global, ele casa: o perdedor da
// persistência relê o turno do vencedor e devolve o mesmo resultado. NULL é
// distinto, então as linhas `assistant` (clientTurnId nulo) não disputam esta
// chave — medido no SQLite da suíte: duas linhas com `clientTurnId` NULL
// coexistem e as duas UNIQUEs continuam barrando o retry e o seq repetidos.
// As duas chaves são árbitro de BANCO, não guarda de runtime: `@assert.unique`
// vira constraint no DDL (medido nos dois dialetos gerados) e o CAP não instala
// pré-checagem nenhuma — é o que as torna eficazes contra requests concorrentes,
// que passariam por qualquer verificação feita antes do INSERT.
annotate AiMessages with @assert.unique.turno: [ clientTurnId ];
