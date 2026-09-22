// ══════════════════════════════════════════════════════════════════
// srv/service.cds — serviço principal do produto (motor de regras).
// Projeta entidades de db/schema.cds (fonte única do modelo) e declara
// as actions. A implementação (guards, actions) vive em srv/service.js.
//
// Contrato de erro das rejeições: docs/api/00_Contrato_de_Erro.md
// (códigos snake_case montados por srv/lib/errors.js).
// ══════════════════════════════════════════════════════════════════
using { mav.context as db } from '../db/schema';

// ══ Autorização (F7) ═══════════════════════════════════════════════
// Papel→operação é CONTRATO, não conveniência de UI: quem barra é o
// backend (lição L10). Três decisões medidas na ETAPA 0 governam a
// forma abaixo — e cada uma existe porque a alternativa falha calada:
//
//   1. `requires` em ARRAY, sempre. Com string, o runtime faz
//      `roles.includes('any')` por SUBSTRING (auth/service.js:4-8) —
//      um papel futuro chamado "Company" desligaria o check inteiro.
//   2. Nas actions/functions, `@requires` — nunca `@restrict`: em action
//      unbound o `grant` é descartado e reescrito para o nome da action
//      (auth/restrictions.js:80-88), e `to` omitido vira `any` (= livre).
//   3. Em entidade `@readonly`, só faz sentido `grant: 'READ'`: o 405 do
//      readonly dispara ANTES do 403 do restrict (auth/index.js:73 vs :79).
//
// `@requires` e `@restrict` NÃO aparecem no $metadata (medido): a UI não
// consegue derivá-los para esconder botão — ela lê os escopos do usuário
// pelo approuter. A autorização real vive só aqui.
@path: '/main'
@requires: ['Viewer']
service MainService {

  /**
   * Sistema — âncora lógica OPCIONAL de fontes (ADR-0027). Agrupa as várias
   * fontes que um mesmo sistema real emite. Não guarda conexão nem credencial.
   */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity Systems as projection on db.Systems;

  /**
   * Fonte conectada — em dois regimes que se excluem na linha (ADR-0017):
   *
   *  • PULL  — ponteiro para uma BTP Destination (ADR-0023). Conexão
   *            (URL/credencial/tipo) NÃO fica aqui: vive na destination da
   *            subaccount DO ASSINANTE, com Additional Properties `MAV.*`.
   *  • PUSH  — sem destination: o broker do assinante ENTREGA no webhook
   *            (F4b). O tipo vem na coluna `connectorType` porque não há
   *            destination de onde lê-lo.
   *
   * `pushCredentialHash` é EXCLUÍDO da projeção: o segredo do webhook não é
   * legível nem escrevível pela API — nasce e rotaciona só pela action
   * `regeneratePushCredential`, que o devolve em claro UMA vez.
   */
  /*
   * A busca livre da tela precisa alcançar o NOME DO SISTEMA.
   *
   * Sem `@cds.search` o CAP pesquisa só as Strings PRÓPRIAS da entidade —
   * e o "Sistema" que o usuário vê na lista de Fontes é `system.name`, que
   * mora em OUTRA tabela (a coluna daqui é a chave estrangeira `system_ID`,
   * renderizada como texto por `Common.Text`). Resultado: digitar o nome do
   * sistema no campo Procurar devolvia LISTA VAZIA.
   *
   * A lista é EXPLÍCITA e tem de continuar completa: anotar qualquer
   * elemento DESLIGA o conjunto default do CAP, então um `@cds.search` com
   * um campo só encolheria a busca que hoje funciona em vez de ampliá-la.
   */
  @cds.search: { destinationName, connectorType, system.name }
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity Sources as projection on db.Sources excluding { pushCredentialHash };

  /**
   * Regra do cliente — definição de catálogo, NÃO unidade de ativação
   * (ADR-0024). Editar não altera o comportamento do sistema, e criar ou
   * copiar regra não liga detecção nenhuma: só matriz publicada e ativa avalia.
   */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity Rules as projection on db.Rules;

  /** Histórico imutável de publicações — leitura apenas (nunca UPDATE/DELETE). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity RuleVersions as projection on db.RuleVersions;

  // ── Matrizes: a unidade de ativação do produto (ADR-0024) ────────

  /**
   * Matriz de regras. O cabeçalho é CRUD do cliente, mas a máquina de estados
   * (draft → publicada → ativa) só se move pelas actions — é nelas que a
   * trilha (`publishedBy/At`, `activeChangedBy/At`) é escrita. Escrita direta
   * nesses campos (e em `origin`/`baselineProtected`) é DESCARTADA pelo
   * servidor, como no CREATE: o cliente não fabrica estado nem assina auditoria.
   */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity RuleMatrices as projection on db.RuleMatrices;

  /** Vínculo matriz↔regra, com os overrides desta matriz. */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity MatrixRules as projection on db.MatrixRules;

  /** Escopo por fonte. NENHUMA linha aqui = a matriz vale para TODAS as fontes. */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity MatrixSources as projection on db.MatrixSources;

  /** Destinatários do digest DESTA matriz (L9). Validação no service (L10). */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }])
  entity MatrixNotificationTargets as projection on db.MatrixNotificationTargets;

  /** Snapshots publicados da matriz — leitura apenas (histórico imutável). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity MatrixVersions as projection on db.MatrixVersions;

  /** Eventos normalizados. Escrita é do pipeline de ingestão (F4). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity Events as projection on db.Events;

  /** Content packs instalados neste tenant. Instalação é por action. */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity ContentPacks as projection on db.ContentPacks;

  /** Achados — escrita é do pipeline de classificação (F5). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity Findings as projection on db.Findings {
    *,
    matrix.name as matrixName,
    rule.name as ruleName,
    event.actorId as actorId,
    event.source.destinationName as sourceName,
    case status
      when 'NEW'        then 'New'
      when 'NOTIFIED'   then 'Notified'
      when 'SUPPRESSED' then 'Suppressed'
    end as statusText : String(12),
    case criticality
      when 'CRITICAL' then 'Critical'
      when 'HIGH'     then 'High'
      when 'MEDIUM'   then 'Medium'
      when 'LOW'      then 'Low'
    end as criticalityText : String(10)
  };

  /** Registro de entregas do digest — escrita é do executor DIGEST. */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity Notifications as projection on db.Notifications;

  /**
   * Templates do e-mail de digest (ADR-0025). Sem `@readonly` de PROPÓSITO: a
   * checagem genérica dessa anotação roda ANTES de qualquer handler do serviço
   * (405 seco), e engoliria o guard 403 da linha MANAGED — que é o erro tipado
   * que explica ao cliente por que ele não edita o template oficial. A escrita
   * legítima da linha CUSTOM é pela action de envio.
   */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'TenantAdmin' }])
  entity NotificationTemplates as projection on db.NotificationTemplates;

  /** Kill-switch de notificação do cliente (singleton `DEFAULT`). */
  @(restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'TenantAdmin' }])
  entity NotificationSettings as projection on db.NotificationSettings;

  /**
   * Configuração de arquivamento (singleton `DEFAULT` — F6b). `@readonly`:
   * quem muda o modo é a action `setArchiveMode`, DEPOIS da sonda passar —
   * um PATCH direto apontaria o arquivo para um bucket nunca validado.
   */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity ArchiveSettings as projection on db.ArchiveSettings;

  // ── Evidência: extração dual + Object Store (F6 — ADR-0008/0009) ──

  /**
   * Histórico de execuções de extração — uma linha por pedido, nada sobrescreve
   * nada (P10 do master). `@readonly` porque a extração NASCE pela action
   * `requestExtraction`: é lá que moram janela, quota e o 409 de fonte ocupada,
   * e um CREATE direto entraria na fila sem passar por nenhum deles.
   */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity Extractions as projection on db.Extractions;

  /**
   * Catálogo dos objetos no bucket. `@readonly` de propósito: `status` e
   * `expiresAt` são a máquina de estados do registry-first (ADR-0008/0009) —
   * quem os move é o executor, o janitor e o auto-`EXPIRED` do download.
   */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity ObjectRegistry as projection on db.ObjectRegistry;

  /** Trilha de emissão de URL assinada — APPEND-ONLY (só a action escreve). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity ObjectAccessLog as projection on db.ObjectAccessLog;

  /** Consumo por período — escrita é do executor (P8). */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity ConsumptionCounters as projection on db.ConsumptionCounters;

  /**
   * Execuções da fila, para o cliente ver o que rodou (ADR-0027 §P9b da F7).
   *
   * Sem isto, uma credencial de destination expirada vira "zero achados" sem
   * pista nenhuma: o SCAN falha, o `lastError` fica só no banco e o usuário
   * conclui que o produto não detecta nada. `lastError` e a janela são o que
   * transforma silêncio em diagnóstico.
   *
   * `excluding` tira os INTERNOS DA FILA — `payload` (parâmetros opacos do
   * executor), `leaseUntil`/`lockedBy` (posse e fencing) e `runtimeCapSeconds`:
   * são a mecânica do claim (ADR-0016), não informação de produto, e expô-los
   * convidaria a UI a interpretá-los. `@readonly` porque retry é do
   * recovery/backoff — job não se muta pela API.
   */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity JobRuns as projection on db.Jobs excluding { payload, leaseUntil, lockedBy, runtimeCapSeconds };

  /**
   * Agregado da fila por kind+status (PLAN E1). É o contador que a UI do shell
   * (badge — item de PLAN futuro, ver R6) e o monitoramento leem sem varrer
   * JobRuns linha a linha.
   * Só leitura: quem move status é a mecânica da fila (ADR-0016).
   */
  @readonly
  @(restrict: [{ grant: 'READ', to: 'Viewer' }])
  entity JobStatusSummary as select from db.Jobs {
    key kind,
    key status,
    count(ID)       as total        : Integer,
    max(modifiedAt) as lastChangeAt : Timestamp
  } group by kind, status;

  /** Cria ou atualiza uma regra simples. NÃO publica — ver publishRule. */
  @(requires: ['Admin'])
  action UpsertSimpleRule(
    ID              : UUID,
    name            : String(100),
    description     : String(1000),
    field           : String(100),
    operator        : String(20),
    value           : String(1000),
    // Modo árvore (ADR-0033): `{"when": <nó>}` no dialeto — exclusivo com
    // field/operator/value (guard de modo no service).
    definition      : LargeString,
    criticality     : String(10),
    // Afinidade de conector (conteúdo). Vazio/ausente = não altera; limpar é
    // `PATCH Rules {connectorType: null}` — a action descarta null (service.js).
    connectorType   : String(30),
    cooldownMinutes : Integer,
    notify          : Boolean,
    enabled         : Boolean,
    // Chave de supressão por atributos (E2): JSON array de chaves do catálogo,
    // até 10. Ausente = não altera; `[]` limpa (volta à janela por regra/fonte/matriz).
    suppressionKeyFields : String(1000)
  ) returns Rules;

  /** Publica o estado atual da regra como versão nova e imutável. */
  @(requires: ['Admin'])
  action publishRule(rule : UUID, note : String(500)) returns PublishResult;

  /** Reverte republicando o snapshot de `toVersionNo` como versão nova. */
  @(requires: ['Admin'])
  action revertRule(rule : UUID, toVersionNo : Integer) returns PublishResult;

  /**
   * Fontes que já tiveram ao menos uma execução iniciada. Alimenta o seletor
   * do dry-run; a busca dos eventos continua sendo feita pela action, na hora.
   */
  @(requires: ['Admin'])
  function listDryRunSources() returns many DryRunSourceOption;

  /**
   * Simula uma definição contra eventos já ingeridos. NÃO persiste nada.
   * `rule` usa a última versão publicada; `definition` (JSON) tem precedência.
   * `source` restringe a amostra a uma fonte específica; ausente mantém a
   * compatibilidade da API e limita fontes pela afinidade da definição.
   */
  @(requires: ['Admin'])
  action dryRunRule(
    rule       : UUID,
    // MESMO tipo de `Rules.definition` e `RuleVersions.definition`: uma árvore
    // válida chega a 100 nós, com nomes de campo de 200 caracteres e padrões de
    // 500 — cabia no armazenamento e não cabia aqui, então a simulação recusava
    // regra que o produto aceita publicar. O limite anterior (`String(4000)`)
    // valia inclusive em chamada programática (`ASSERT_DATA_TYPE`, medido).
    definition : LargeString,
    source     : UUID,
    windowFrom : Timestamp,
    windowTo   : Timestamp,
    maxEvents  : Integer,
    // Diagnóstico por nó: com `true`, cada evento da amostra vem com a árvore
    // avaliada — caminho, presença e resultado por nó, NUNCA valores do evento.
    // Ausente ou `false` mantém a resposta de sempre (`explanations` vazio).
    explain    : Boolean,
    // Amostra COLADA (E2, RF-RUL-08): JSON array de até 100 eventos
    // normalizados (chaves planas do catálogo; `occurredAt` e `actorId`
    // opcionais). Presente, a simulação NÃO lê `Events` e ignora `source` e
    // janela — `context.kind` diz qual dos dois contextos respondeu.
    sampleEvents : LargeString
  ) returns DryRunResult;

  /**
   * Simula a matriz PUBLICADA contra eventos de UMA fonte, como o motor faria
   * nela: a mesma elegibilidade (escopo por fonte, afinidade, vínculo e regra
   * habilitados), a mesma ordem e `firstMatchWins`, a política efetiva de cada
   * vínculo e a supressão — tudo em estado EFÊMERO (nada em `SuppressionStates`,
   * `CooldownStates`, `AggregateStates` ou `Findings`).
   *
   * Matriz INATIVA simula: é o "antes de ativar", e é a pergunta que o operador
   * faz ao ligar uma matriz pela primeira vez. Sem publicação não há o que
   * simular (409 `matrix_not_published`); fonte fora do escopo da matriz
   * responde `inScope: false` com a lista de regras vazia, que é a resposta
   * honesta — o motor também não avaliaria nada ali.
   *
   * Duas divergências DECLARADAS em relação ao motor, ambas da mesma classe da
   * que a agregação já declara: a janela de supressão é armada no instante do
   * EVENTO (o motor arma no da classificação), e o limiar de agregação é
   * cruzado na hora (o motor decide por travessia do livro persistido).
   */
  @(requires: ['Admin'])
  action dryRunMatrix(
    matrix     : UUID,
    source     : UUID,
    windowFrom : Timestamp,
    windowTo   : Timestamp,
    maxEvents  : Integer,
    explain    : Boolean
  ) returns MatrixDryRunResult;

  /**
   * Capacidades da linguagem de regra, servidas do PRÓPRIO avaliador: os
   * operadores dos dois modos, quais aceitam comparação campo-a-campo, os
   * limites da árvore e o vocabulário da agregação.
   *
   * Existe para que nenhuma tela mantenha lista própria de operadores
   * (ADR-0039 r.2): a que mantém desgarra na primeira entrega que acrescenta um
   * e passa a oferecer ao autor uma linguagem que o motor não fala. Tipo plano
   * de propósito — listas e inteiros, sem aninhamento.
   */
  @(requires: ['Viewer'])
  function ruleDslCapabilities() returns RuleDslCapabilities;

  /**
   * Descreve uma definição sem persistir nada: se é válida (e, quando não,
   * QUAL nó recusou), o modo, um resumo legível no idioma do request e os
   * atributos que ela lê do evento.
   *
   * É `action` e não `function` porque `definition` é LargeString e viaja no
   * corpo; não tem efeito colateral. `Viewer` executa: quem lê a regra lê o
   * resumo dela.
   */
  @(requires: ['Viewer'])
  action describeRuleDefinition(definition : LargeString) returns RuleDefinitionDescription;

  /** Instala um content pack do catálogo. Idempotente por `packId`. */
  @(requires: ['Admin'])
  action installContentPack(packId : String(60)) returns InstallResult;

  /**
   * Gera (ou ROTACIONA) o segredo do webhook de uma fonte push — F4b.
   *
   * O claro volta UMA vez, aqui: o servidor guarda só `salt$hash` e nenhum
   * READ o devolve. Rodar de novo invalida o anterior na hora — a subscription
   * do broker precisa ser reconfigurada, e é por isso que a rotação é um ato
   * explícito e não um efeito colateral de outra operação.
   */
  @(requires: ['Admin'])
  action regeneratePushCredential(source : UUID) returns PushCredentialResult;

  // ── Arquivamento contínuo (F6b — master §4.6) ──────────────────────

  /**
   * Sonda do modo avançado: resolve a Destination `MAV.connectorType=ARCHIVE`
   * do assinante, monta cliente S3 EFÊMERO e grava+lê+apaga um objeto-sonda no
   * bucket DO CLIENTE. Diagnóstico em 3 camadas (destination → cliente →
   * sonda), no molde do `checkSourceDestination`. Nenhuma credencial persiste.
   *
   * `TenantAdmin` (era `Admin` até ADMIN_CONSUMO §3.5): modo de arquivamento é
   * configuração do TENANT inteiro (custódia de evidência) — o mesmo charter
   * do kill-switch de notificação; a assimetria antiga não tinha racional.
   */
  @(requires: ['TenantAdmin'])
  action checkArchiveDestination(destinationName : String(200)) returns ArchiveCheckResult;

  /** Muda o destino do arquivo — SÓ com a sonda verde na mesma chamada. `TenantAdmin` (§3.5, idem acima). */
  @(requires: ['TenantAdmin'])
  action setArchiveMode(mode : String(20), destinationName : String(200)) returns ArchiveSettings;

  /**
   * Replay/backfill: re-ingere as janelas arquivadas [windowFrom, windowTo)
   * da fonte a partir do NDJSON no Object Store — 1 job por objeto coberto;
   * o dedupe é a UNIQUE de `Events` (reentrada é no-op contado).
   * `TenantAdmin` (§3.5, idem acima).
   */
  @(requires: ['TenantAdmin'])
  action replayArchive(source : UUID, windowFrom : Timestamp, windowTo : Timestamp) returns ReplayResult;

  /**
   * Extrato de crédito (F8b — ADR-0021): saldo DERIVADO na leitura (concessões
   * vigentes − consumo × pesos versionados), decomposto plataforma × IA, com
   * teto do cliente, burn e projeção de esgotamento. Tenant FREE responde
   * `mode: 'QUOTA'` (a cota é o funil — d.2a); plataforma indisponível responde
   * `balance: null` (fail-open — a UI mostra "indisponível", nunca bloqueia).
   */
  @(requires: ['Viewer'])
  action getCreditStatement() returns CreditStatement;

  /**
   * Parâmetros do tenant (ADMIN_CONSUMO): valor efetivo, origem e faixa de
   * cada knob do registry fechado — para a tela explicar o EFEITO de cada um.
   * `source`: OVERRIDE (linha do tenant) > TIER (default do plano) > DEFAULT.
   */
  @(requires: ['TenantAdmin'])
  function listTenantParameters() returns many TenantParameter;

  /**
   * Escreve UM parâmetro do PRÓPRIO tenant (o tenant vem SEMPRE do contexto da
   * requisição — não existe parâmetro de tenant, ADR-0007/P4). Ordem de guarda
   * no handler: chave fora do registry → 400 `unknown_setting`; chave sem
   * `clientWritable` → 403 `setting_not_client_writable`; valor fora da faixa
   * → 400 `setting_out_of_range`; plataforma sem binding → 503
   * `platform_unavailable`. Escrita aceita emite evento de configuração no
   * canal de auditoria (P15).
   */
  @(requires: ['TenantAdmin'])
  action setTenantParameter(name : String(40), value : String(40)) returns TenantParameter;

  /** Copia UMA regra (de pack ou não) como regra do cliente. */
  @(requires: ['Admin'])
  action copyRule(rule : UUID) returns Rules;

  // ── Ciclo de vida da matriz (ADR-0024) ──────────────────────────

  /** Congela a composição atual como versão nova. NUNCA ativa a matriz. */
  @(requires: ['Admin'])
  action publishMatrix(matrix : UUID, comment : String(1000)) returns PublishMatrixResult;

  /** Joga fora o rascunho: restaura os vínculos da versão publicada vigente. */
  @(requires: ['Admin'])
  action discardDraft(matrix : UUID) returns RuleMatrices;

  /** Restaura os vínculos de `toVersion` e publica como versão NOVA. */
  @(requires: ['Admin'])
  action rollbackMatrix(matrix : UUID, toVersion : Integer, comment : String(1000)) returns PublishMatrixResult;

  /** Liga/desliga a matriz, com trilha. Vale para qualquer matriz (ADR-0024 §4). */
  @(requires: ['Admin'])
  action setMatrixActive(matrix : UUID, active : Boolean) returns RuleMatrices;

  /** Duplica a matriz como matriz do cliente — nasce INERTE (draft, inativa). */
  @(requires: ['Admin'])
  action copyMatrix(matrix : UUID) returns RuleMatrices;

  /** Grava o template próprio do cliente (linha CUSTOM), validado (ADR-0025). */
  @(requires: ['TenantAdmin'])
  action uploadNotificationTemplate(html : LargeString) returns NotificationTemplates;

  /** Escolhe qual template vale no digest: `MANAGED` (oficial) ou `CUSTOM`. */
  @(requires: ['TenantAdmin'])
  action setTemplateMode(mode : String(10)) returns NotificationSettings;

  // ── Extração de evidência (ADR-0008/0009) ───────────────────────

  /**
   * Pede UMA execução de extração: valida, historia e enfileira o job `EXPORT`.
   * Janela `[windowFrom, windowTo)` é obrigatória; `source`, `matrix` e
   * `criticality` são filtros opcionais. Devolve a linha `QUEUED` — o artefato
   * só existe quando o executor termina (acompanhar por `Extractions.status`).
   */
  @(requires: ['Admin'])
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
  @(requires: ['Admin'])
  action getDownloadUrl(
    extraction   : UUID,
    artifactType : String(20),
    part         : Integer
  ) returns DownloadUrl;

  /** Catálogo de packs disponíveis + estado de instalação neste tenant. */
  @(requires: ['Viewer'])
  function listContentPacks() returns many PackCatalogEntry;

  /**
   * Catálogo built-in de TIPOS DE SISTEMA (ADR-0027): o que cada tipo emite,
   * como cadastrar a destination e o que já está disponível. Conteúdo do
   * produto — não depende de dado do tenant e não expõe nada do cliente.
   *
   * O texto humano sai no idioma do request (`Accept-Language` → `req.locale`,
   * allowlist `{pt, en}` com fallback explícito para pt). É conteúdo do
   * servidor: a UI não o traduz pelos bundles dela.
   */
  @(requires: ['Viewer'])
  function listSystemTypes() returns many SystemTypeEntry;

  /**
   * Papéis do produto que o usuário corrente carrega NO TOKEN QUE ESTE SERVIÇO
   * RECEBEU — a fonte dos escopos da UI nas duas superfícies (ADR-0013 "um
   * artefato"; norma `ui5-frontend.md` §5.6).
   *
   * Por que não o `user-api/currentUser` do approuter: ele devolve os escopos
   * da SESSÃO daquela superfície. No approuter standalone a sessão já é do
   * `mav-ctx-auth` e isso coincide; no Work Zone a sessão é do launchpad e o
   * usuário aparece sem papel nenhum do produto (medido em 2026-09-01: 4
   * escopos no standalone, 3 sem nenhum do produto no Work Zone). A UI ficava
   * somente-leitura para um Admin de verdade.
   *
   * Quem responde aqui é o token que o CAP validou — a MESMA autorização que
   * barra a chamada seguinte. Isto é ORNAMENTO (esconder botão); quem barra
   * continua sendo o `@requires` de cada endpoint. Usuário sem papel nenhum não
   * chega até aqui: o serviço inteiro exige `Viewer` e o 403 cai no
   * fail-closed do `shared/user-scopes.js`.
   */
  @(requires: ['Viewer'])
  function myScopes() returns many String;

  /**
   * Catálogo de atributos avaliáveis pela DSL — GERADO do vocabulário canônico
   * do normalizador (ADR-0033/PLAN M1 §3.5), nunca mantido à mão: chave que o
   * mapper produz sem estar catalogada é estruturalmente impossível. Texto
   * humano no idioma do request, allowlist {pt, en}.
   */
  @(requires: ['Viewer'])
  function listRuleAttributes() returns many RuleAttribute;

  /**
   * Destinations da subaccount DO ASSINANTE que servem como fonte (ADR-0023):
   * as que têm `MAV.connectorType`. Alimenta o picker do wizard.
   *
   * Devolve só nome, tipo e disponibilidade — **nunca** credencial. `available`
   * diz se o produto já tem conector para o tipo (ADR-0027): o wizard mostra o
   * indisponível como roadmap, sem deixar criar.
   */
  @(requires: ['Admin'])
  function listSourceCandidates() returns many SourceCandidate;

  /**
   * Verifica UMA destination de fonte antes de a fonte existir (passo Fonte do
   * assistente). Três camadas, e o resultado diz em qual delas parou:
   * contrato `MAV.*` na subaccount do assinante → conector implementado →
   * **leitura mínima e real contra o sistema de origem**. É a terceira que dá
   * valor à ação: sem ela, a verificação só repetiria o que a listagem sabia.
   *
   * **Falha de verificação NÃO é erro HTTP**: devolve `ok: false` + `stage` +
   * diagnóstico, porque no assistente isso é estado de tela e lançar erro
   * abriria caixa de erro para um desfecho normal do fluxo. Continuam erro (e
   * seguem o [contrato](../docs/api/00_Contrato_de_Erro.md)) as condições que
   * não são desfecho da verificação: sem contexto de assinante, papel
   * insuficiente e destination inexistente.
   */
  @(requires: ['Admin'])
  action checkSourceDestination(destinationName : String(200)) returns SourceCheckResult;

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
    /**
     * A base de eventos bateu no teto de `maxEvents`? Quando `true`, a
     * simulação NÃO viu a base inteira e `matched` é um piso, não um total —
     * sem este sinal, `matched: 0` sobre base cortada é indistinguível de
     * "a regra não casa nada". Vale sobretudo para regra de agregação, em que
     * o grupo precisa estar inteiro na amostra para cruzar o limiar.
     */
    truncated : Boolean;
    sample    : many DryRunSample;
    /**
     * Diagnóstico por nó, um item por evento da amostra — só quando a chamada
     * pede `explain: true`. Vazio nas demais: o runtime normal não paga por um
     * recurso de autoria, e cliente antigo continua lendo a mesma resposta.
     */
    explanations : many DryRunExplanation;
    /**
     * Quantas correspondências SERIAM avisadas e quantas cairiam na janela de
     * supressão, sob a política simulada (E2). Contam TODAS as correspondências,
     * não só as da amostra: `matched` pode ser maior que `sample`, e o operador
     * precisa do número inteiro para decidir se a regra é ruidosa demais.
     */
    notified   : Integer;
    suppressed : Integer;
    /** A política que produziu os números acima, com a origem de cada campo. */
    policy     : EffectivePolicy;
    /** De onde veio a amostra: eventos da fonte ou lista colada no pedido. */
    context    : DryRunContext;
  }

  /** A árvore avaliada contra UM evento da amostra. */
  type DryRunExplanation {
    event  : UUID;
    /** Posição na amostra COLADA; nulo quando o evento veio de `Events`. */
    sampleIndex : Integer;
    result : Boolean;
    nodes  : many DryRunExplainedNode;
  }

  /**
   * Um nó da árvore avaliada. `present` diz se a chave existia no evento, e
   * `result` o que aquele nó devolveu — é a distinção entre "o dado não veio" e
   * "o dado veio e não casou", que é a pergunta de quem escreve a regra.
   *
   * NÃO existe campo de valor, de propósito: o catálogo declara quais chaves
   * são dado pessoal, e um diagnóstico que devolvesse o conteúdo do evento
   * transformaria a tela de autoria numa janela para o dado do tenant. Em nó de
   * composição, só `path`, `nodeType` e `result` vêm preenchidos.
   */
  type DryRunExplainedNode {
    path              : String(200);
    nodeType          : String(10);   // all | any | not | leaf
    field             : String(200);
    op                : String(20);
    present           : Boolean;
    valueField        : String(200);
    valueFieldPresent : Boolean;
    result            : Boolean;
  }

  /** Capacidades da linguagem, projetadas das constantes do avaliador. */
  type RuleDslCapabilities {
    v1Operators           : many String(20);
    treeOperators         : many String(20);
    valueFieldOperators   : many String(20);
    // Forma do VALOR por operador (E3), lida das constantes do avaliador.
    // Operador fora das três listas exige um valor de texto, salvo os de
    // `valueFieldOperators`, que aceitam outro atributo no lugar do valor. É o
    // que permite ao construtor esconder o campo, pedir lista ou pedir número
    // sem manter registry próprio — o contra-exemplo do ADR-0039 r.2.
    noValueOperators      : many String(20);
    listValueOperators    : many String(20);
    numericOperators      : many String(20);
    maxDepth              : Integer;
    maxNodes              : Integer;
    maxRegexLength        : Integer;
    maxFieldNameLength    : Integer;
    regexIgnoreCasePrefix : String(10);
    aggregateMetrics      : many String(20);
    thresholdOperators    : many String(10);
    windowUnits           : many String(2);
    maxWindowMinutes      : Integer;
  }

  /**
   * Descrição servida de uma definição. Em definição inválida, `errorPath` traz
   * o caminho do nó recusado (`when.all[1].any`) e `errorDetail` a mensagem
   * inteira — o cliente não precisa parsear texto para apontar o erro na tela.
   * `mode`: `tree`, `aggregate` ou `v1`.
   */
  type RuleDefinitionDescription {
    valid            : Boolean;
    mode             : String(10);
    errorPath        : String(200);
    errorDetail      : String(1000);
    summary          : String(2000);
    referencedFields : many String(60);
  }

  type DryRunSample {
    event      : UUID;
    /** Posição na amostra COLADA; nulo quando o evento veio de `Events`. */
    sampleIndex : Integer;
    occurredAt : Timestamp;
    actorId    : String(255);
  }

  /** Opção do dry-run: fonte com execução iniciada e seu sistema lógico. */
  type DryRunSourceOption {
    source        : UUID;
    sourceName    : String(200);
    system        : UUID;
    systemName    : String(120);
    connectorType : String(30);
    label         : String(350);
  }

  /**
   * Política efetiva de um vínculo, COM A ORIGEM de cada campo: `override`
   * (ajustado neste vínculo), `rule` (valor da regra) ou `default` (nem um nem
   * outro — o default do catálogo).
   *
   * A origem existe porque o valor sozinho não responde a pergunta que a tela
   * faz: "isto foi ajustado aqui?". Sem ela, `notify: true` de uma regra e
   * `notify: true` de um override são indistinguíveis, e o operador não sabe o
   * que acontece se limpar o ajuste. Lista vazia em `suppressionKeyFields` com
   * origem `override` é decisão explícita ("sem atributos neste vínculo").
   */
  type EffectivePolicy {
    criticality                : String(10);
    criticalitySource          : String(10);
    notify                     : Boolean;
    notifySource               : String(10);
    cooldownMinutes            : Integer;
    cooldownMinutesSource      : String(10);
    suppressionKeyFields       : many String(60);
    suppressionKeyFieldsSource : String(10);
  }

  /**
   * De onde veio a amostra simulada. `kind` é `source` (eventos já ingeridos da
   * fonte e janela pedidas) ou `sample` (lista colada no próprio pedido) — a
   * distinção importa porque no segundo caso `source`, `windowFrom` e
   * `windowTo` não foram usados, e ler `matched` como "casou na minha base"
   * seria falso.
   */
  type DryRunContext {
    kind        : String(10);
    source      : UUID;
    windowFrom  : Timestamp;
    windowTo    : Timestamp;
    /** Versão simulada quando `rule` foi informado; nulo com `definition` inline. */
    ruleVersion : Integer;
    /** Eventos colados; nulo no contexto `source`. */
    sampleSize  : Integer;
  }

  /**
   * Simulação da matriz publicada numa fonte. `inScope: false` diz que o motor
   * NÃO avaliaria esta matriz nesta fonte (escopo por fonte ou afinidade de
   * conector) — e nesse caso `rules` vem vazia, que é a resposta honesta.
   */
  type MatrixDryRunResult {
    matrix         : UUID;
    version        : Integer;
    active         : Boolean;
    firstMatchWins : Boolean;
    source         : UUID;
    inScope        : Boolean;
    evaluated      : Integer;
    truncated      : Boolean;
    /** Entradas puladas pela afinidade de conector nesta execução. */
    skippedEntries : Integer;
    rules          : many MatrixDryRunRule;
  }

  /** O que UMA regra da matriz faria com os eventos simulados. */
  type MatrixDryRunRule {
    rule         : UUID;
    ruleKey      : String(60);
    name         : String(100);
    versionNo    : Integer;
    sortOrder    : Integer;
    matched      : Integer;
    notified     : Integer;
    suppressed   : Integer;
    policy       : EffectivePolicy;
    sample       : many DryRunSample;
    explanations : many DryRunExplanation;
  }

  type InstallResult {
    packId       : String(60);
    rulesCreated : Integer;
    skipped      : Boolean;
    matrixId     : UUID;         // matriz gerenciada do pack (nasce INATIVA)
  }

  /** Diagnóstico da sonda de arquivo (F6b) — 3 camadas, sem credencial. */
  type ArchiveCheckResult {
    destinationName : String(200);
    ok              : Boolean;
    stage           : String(20);    // 'DESTINATION' | 'CLIENT' | 'PROBE'
    code            : String(60);
    message         : String(500);
    checkedAt       : Timestamp;
  }

  /** Resultado do replay (F6b): quantos objetos viraram jobs. */
  type ReplayResult {
    source     : UUID;
    windowFrom : Timestamp;
    windowTo   : Timestamp;
    objects    : Integer;    // objetos arquivados cobertos pela janela pedida
    jobs       : array of UUID;
  }

  /**
   * Uma linha do extrato de crédito: a métrica física, a classe (dimensão) e o
   * que ela custou. `weight`/`per` são o peso e o lote EFETIVOS da linha
   * (`weightOf(metric, dimension)`) — a "Regra" que a tela mostra, a mesma que o
   * débito usa; `weight = 0` é "incluído na assinatura" (ADR-0040 r.4).
   */
  type CreditLine {
    metric    : String(30);
    dimension : String(40);   // kind / política / canal / entidade; '' sem dimensão (ADR-0040 r.5)
    group     : String(10);   // 'PLATFORM' | 'AI' (decomposição da ADR-0021 d.1)
    units     : Integer64;    // unidades físicas acumuladas (a conta é conferível à mão)
    credits   : Decimal(12,2); // proporcional por linha; o débito oficial arredonda no TOTAL
    weight    : Decimal(9,4); // créditos cobrados por LOTE de unidades (credit-weights.js)
    per       : Integer64;    // tamanho do lote em unidades físicas (1 = por unidade; 2^30 = por GB)
  }

  /**
   * Retorno de `getCreditStatement`. `balance` NULO = plataforma indisponível
   * (fail-open) ou `mode: 'QUOTA'` (tier gratuito — sem saldo por desenho).
   * `weightsVersion` é o rastro da retroatividade declarada: peso muda por
   * release e recalcula o extrato inteiro.
   */
  type CreditStatement {
    weightsVersion : String(20);
    mode           : String(10);   // 'CREDIT' | 'QUOTA'
    plan           : String(20);
    balance        : Integer;
    expired        : Integer;      // créditos que expiraram sem uso (perdidos — d.6)
    uncovered      : Integer;      // débito que nenhuma concessão cobriu
    monthlyCap     : Integer;      // teto do CLIENTE (0 = sem teto adicional)
    monthDebit     : Integer;      // débito do mês corrente (arredondado no total)
    burn30d        : Integer;
    projectionDays : Integer;      // saldo / burn diário; nulo sem burn
    lines          : array of CreditLine;   // o COBRADO: peso > 0 (ADR-0040 r.4)
    included       : array of CreditLine;   // o APURADO com peso 0 — incluído na assinatura; credits = 0
    status         : String(10);   // 'OK'|'WARN'|'EXHAUSTED' — MESMA regra do worker (deriveStatus); nulo em QUOTA/indisponível
    degradeFactor  : Integer;      // fator aplicado à cadência quando EXHAUSTED; nulo fora disso
  }

  /**
   * Um knob do registry fechado como a tela o vê (ADMIN_CONSUMO): valor cru do
   * override (ou nulo), valor EFETIVO (clampado), origem e faixa. `clientWritable`
   * diz se `setTenantParameter` aceita a chave — a UI só mostra botão nelas
   * (o backend barra de qualquer forma — lição L10).
   */
  type TenantParameter {
    name           : String(40);
    value          : String(40);   // override cru do tenant; nulo sem linha
    effective      : Integer;      // clampSetting(name, value, plan)
    source         : String(10);   // 'DEFAULT' | 'TIER' | 'OVERRIDE'
    min            : Integer;
    max            : Integer;
    clientWritable : Boolean;
  }

  /**
   * Retorno de `regeneratePushCredential`. `secret` é a ÚNICA aparição do
   * segredo em claro em todo o produto — não é persistido, não é logado e não
   * volta em nenhum READ posterior.
   */
  type PushCredentialResult {
    source    : UUID;
    secret    : String(64);
    rotatedAt : Timestamp;
    endpoint  : String(500);     // caminho a colar na subscription do broker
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

  /**
   * Destination do assinante que serve como fonte. **Sem credencial**: a
   * listagem do SDK devolve `clientSecret` em claro, e este tipo é a projeção
   * explícita que impede isso de sair pela API do produto.
   */
  type SourceCandidate {
    name          : String(200);
    connectorType : String(30);
    available     : Boolean;   // false = conector ainda não existe (ADR-0027)
  }

  /**
   * Resultado da verificação de uma destination de fonte (`checkSourceDestination`).
   *
   * `stage` é o que transforma "não funcionou" em "o QUE exatamente não
   * funcionou" — vocabulário fechado, na ordem em que as camadas rodam:
   *   `DESTINATION` — a destination não cumpre o contrato `MAV.*`;
   *   `CONNECTOR`   — o produto ainda não lê aquele `connectorType`;
   *   `CREDENTIAL`  — a leitura real contra o sistema de origem falhou.
   * Quando `ok` é true, `stage` é `CREDENTIAL`: é a camada que a verificação
   * alcançou, e passar por ela é passar pelas três.
   *
   * `message` vem preenchida nos DOIS desfechos (a tela mostra a de falha como
   * veio — norma de UI, item 7 — e diz o sucesso com o texto do bundle dela,
   * no idioma do usuário). `code` é a chave estável para roteamento; vazio no
   * sucesso.
   */
  type SourceCheckResult {
    destinationName : String(200);   // eco do pedido: a tela descarta resposta de destination já trocada
    ok              : Boolean;
    stage           : String(20);
    connectorType   : String(30);    // null quando a camada DESTINATION falhou
    code            : String(60);
    message         : String(1000);
    checkedAt       : Timestamp;
  }

  /** Um tipo de sistema do catálogo built-in (ADR-0027). */
  type SystemTypeEntry {
    type        : String(30);
    name        : String(100);
    description : String(500);
    sources     : many SystemTypeSource;
  }

  /**
   * Quem produz o atributo e com que presença: `always` = em todo evento da
   * origem; `conditional` = depende do registro — `categories` diz de quais
   * categorias, quando a condição é a categoria, e vem vazio quando não é.
   */
  type RuleAttributeProducer {
    connectorType : String(30);
    presence      : String(12);
    categories    : many String(60);
  }

  /**
   * Atributo avaliável pela DSL (retorno de `listRuleAttributes`). `values`
   * traz o vocabulário canônico quando o domínio é fechado (ex.: `eventType`);
   * vazio quando o campo é texto livre.
   */
  type RuleAttribute {
    ![key]      : String(60);
    label       : String(100);
    description : String(500);
    example     : String(200);
    values      : many String(100);
    /**
     * O atributo carrega dado pessoal? É a DECLARAÇÃO do catálogo (ADR-0034),
     * nunca o dado: quem escolhe o atributo vê a marca, e o diagnóstico da
     * simulação decide com ela o que pode aparecer na tela.
     */
    personalData : Boolean;
    /**
     * Tipo semântico do valor: text | identifier | boolean | json | timestamp |
     * number — orienta operador e exemplo na autoria. Todo valor viaja como
     * texto; isto diz como lê-lo, e não muda a avaliação.
     */
    type         : String(20);
    producers    : many RuleAttributeProducer;
  }

  /**
   * Fonte que um tipo de sistema oferece. `availability`:
   * `available` = conector implementado, o wizard deixa criar a fonte;
   * `planned`   = roadmap informativo, NUNCA cria fonte.
   */
  type SystemTypeSource {
    connectorType     : String(30);
    availability      : String(10);
    name              : String(100);
    captures          : String(500);
    guide             : String(500);
    destinationRecipe : String(2000);   // JSON serializado — receita `MAV.*`
  }
}
