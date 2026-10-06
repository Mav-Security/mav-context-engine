using { mav.context as db } from '../db/schema';

/**
 * AiAssistService — GERAÇÃO, e só (master §11.1).
 *
 * O serviço é APARTADO do `MainService` de propósito, e o apartamento é
 * verificável em revisão: aqui não existe nenhuma entidade gravável e nenhuma
 * projeção com escrita. Nenhuma action muda CONFIGURAÇÃO DE PRODUTO — o que o
 * `/ai` mantém é o registro da **própria conversa do usuário** (renomear e
 * excluir), que nasce aqui e não existe em lugar nenhum do `MainService`.
 * Configuração continua nascendo lá e, quando a agência chegar (IA-F4+), no
 * `RuleOpsService`, com Change Gate próprio — a fronteira já está desenhada.
 *
 * `@path: '/ai'` é ABSOLUTO (mesma convenção do `/main`): o serviço responde
 * em `/ai`, não em `/odata/v4/ai`.
 *
 * Autorização: `AI.Read` — escopo próprio herdado pelos três role templates
 * (`PLAN_CTX_MASTER.md` §11.2). O agente executa no contexto de um usuário e herda o escopo
 * dele; não existe identidade técnica de IA com privilégio próprio.
 */
// Título e descrição do SERVIÇO, não decoração: são eles que o gerador de
// OpenAPI publica em `info.title`/`info.description` (fecha
// DT-CTX-AI-OPENAPI-META-01). Sem eles o contrato que o parceiro lê abre com o
// nome técnico do serviço e sem uma linha dizendo o que ele faz — e o que ele
// NÃO faz, que aqui é a informação mais importante.
@title: 'MAV Context Engine — AI Assist'
@Core.Description: 'Explicação e conversa fundamentadas na evidência do tenant; geração sem efeito de estado.'
@path: '/ai'
@(requires: ['AI.Read'])
service AiAssistService {

  /**
   * Traces de geração — "como este texto foi produzido" (§11.1) e, pela UNIQUE
   * do modelo, o cache de explicação. `@readonly` é contrato: a escrita é
   * interna do handler (o serviço não tem caminho de escrita).
   *
   * As ASSOCIAÇÕES são trocadas pelos ids crus DE PROPÓSITO: projeção com a
   * association faz o CAP expor `/Findings` navegável AQUI (medido no OpenAPI
   * gerado, 2026-09-03) — uma segunda porta de leitura de achados, sob outro
   * escopo, para uma superfície que só precisa saber A QUAL achado o trace
   * pertence. Leitura de achado é do `MainService`, e continua sendo. `conversation`
   * (IA-F1c) sai pela MESMA regra, ainda que o alvo dela já seja publicado logo
   * abaixo: a regra é "nenhuma navegação sai daqui", e uma exceção pontual é o
   * primeiro passo para a próxima association entrar sem ninguém reparar.
   *
   * VISIBILIDADE (PLAN §3.6): todo papel, inclusive `Admin`/`TenantAdmin`, só
   * lê os traces que criou; `srv/ai-service.js` aplica o `before READ` por
   * `createdBy`, nunca a UI.
   */
  @readonly
  entity AiTraces as projection on db.AiTraces {
    *,
    finding.ID      as findingId      : UUID,
    conversation.ID as conversationId : UUID
  } excluding { finding, conversation };

  /**
   * Explica UM achado em linguagem natural.
   *
   * Determinístico no que importa: o contexto é montado por código (campos
   * tipados, allowlist do vocabulário, teto de atributos), pseudonimizado antes
   * da inferência e resumido num `contextHash`. Repetir a pergunta com a MESMA
   * evidência devolve o mesmo texto do trace (`cached: true`) sem custo; a
   * evidência mudando muda o hash e a explicação é gerada de novo.
   *
   * O idioma da resposta é o do request (`Accept-Language`) e entra na chave do
   * cache: pt e en coexistem para o mesmo achado.
   */
  @(requires: ['AI.Read'])
  action explainFinding(finding : UUID) returns ExplainResult;

  type ExplainResult {
    content          : LargeString;   // a explicação; nulo quando outcome != 'OK'
    anchors          : LargeString;   // JSON array: fatos do contexto que a geração citou
    cached           : Boolean;       // true = veio do trace, sem chamada ao modelo
    traceId          : UUID;
    model            : String(60);
    outcome          : String(12);    // OK | FILTERED
    // Bloqueio do content filter viaja no RESULTADO, como nas sondas do
    // produto (ADR-0011 r.5 + contrato de erro §"diagnóstico, não rejeição"):
    // a operação completou, o desfecho é "não pude explicar". Nulos em OK.
    code             : String(40);
    message          : LargeString;
    locale           : String(5);
    // `true` = o modelo bateu no teto de saída e o texto está INCOMPLETO. É
    // ressalva sobre a resposta, não medida de custo: quem exibe deve mostrá-la
    // junto do texto. Sem este campo, uma explicação cortada no meio da frase
    // seria indistinguível de uma completa — e ficaria cacheada assim.
    truncated        : Boolean;
    durationMs       : Integer;       // 0 quando cached
    promptTokens     : Integer;
    completionTokens : Integer;
  }

  // ══ Conversa por escopo (IA-F1c — ADR-0038) ═══════════════════════════════

  /**
   * Um TURNO de conversa: pergunta em texto livre sobre o recorte declarado,
   * resposta fundamentada na evidência calculada daquele recorte.
   *
   * `conversation` ausente CRIA a conversa com o `scope` informado; presente,
   * continua a existente e o `scope` do request é IGNORADO — o escopo congela na
   * criação (ADR-0038 r.1), porque escopo mutável faria um turno antigo passar a
   * ser lido sob um recorte que não era o dele quando a resposta foi gerada.
   *
   * `clientTurnId` é OBRIGATÓRIO (400 tipado sem ele): a UI gera um UUID por
   * envio e o REUSA no retry. Sem ele, uma resposta HTTP perdida viraria uma
   * segunda geração PAGA e um turno duplicado no transcript. Com ele, o reenvio
   * devolve o turno já produzido (`replayed: true`, custo zero) — e o retry do
   * PRIMEIRO turno, que chega sem `conversation` porque nunca soube o id, casa
   * do mesmo jeito (a chave de idempotência é global no tenant, PLAN §3.4).
   *
   * Sem efeito de estado sobre o produto (master §11.1): lê evidência e grava
   * apenas o registro interno da própria conversa.
   *
   * `branchOf` e `branchContext` (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA) só valem no
   * 1º turno, junto do `scope`: a conversa nova nasce de `branchOf` e herda o
   * `branchContext` que a tela EXIBIU — "o que você viu é o que foi enviado".
   * Com `conversation` presente os dois são IGNORADOS, como o `scope`. O texto
   * é entrada do usuário: passa pela redação e pelo teto (2.000 chars →
   * `ai_branch_context_too_long`, 400), e vai ao modelo em TODO turno da conversa
   * bifurcada como contexto de fundo, nunca como evidência.
   */
  @(requires: ['AI.Read'])
  action chat(conversation : UUID, message : LargeString, scope : ScopeInput, clientTurnId : UUID,
              branchOf : UUID, branchContext : LargeString) returns ChatResult;

  /**
   * Prepara a BIFURCAÇÃO de uma conversa: devolve o resumo que a conversa nova
   * herdará, para o usuário ler ANTES de perguntar. Só lê e gera — nada é
   * gravado; quem grava é o primeiro `chat` da conversa nova, com `branchOf` e o
   * `branchContext` que a tela exibiu. Dono apenas, como continuar.
   *
   * `generated` diz de onde o resumo saiu: `true` = modelo (operação
   * `copilot.branch`, linha rica no metering, sem trace porque não há turno);
   * `false` = trecho literal das últimas mensagens (kill-switch
   * `AI_CHAT_BRANCH_SUMMARY_GENERATED=false`, ou a geração falhou).
   */
  @(requires: ['AI.Read'])
  action prepareBranch(conversation : UUID) returns BranchPreview;

  type BranchPreview {
    summary     : LargeString;   // legível; ≤ 2.000 caracteres
    sourceTitle : String(120);   // título da conversa de origem
    scope       : ScopeInput;    // ambiente da origem, para pré-preencher os seletores
    generated   : Boolean;       // true = modelo; false = fallback determinístico
  }

  /** Recorte da conversa. Os três são opcionais; nenhum deles = tenant inteiro. */
  type ScopeInput {
    system : UUID;
    source : UUID;
    matrix : UUID;
  }

  type ChatResult {
    conversationId   : UUID;          // devolvido SEMPRE — é como o 1º turno informa o id
    // Título da conversa, no turno que a CRIOU (e no replay dele); nulo nos
    // seguintes. Aditivo: existe para o cabeçalho da tela mostrar o título
    // gerado sem esperar a lista recarregar. Um nulo aqui não significa "sem
    // título" — significa "não mudou", e a tela não pode apagar o que já exibe.
    title            : String(120);   // = `AiConversations.title`
    seq              : Integer;       // posição da resposta no transcript
    content          : LargeString;   // o texto; nulo quando outcome != 'OK'
    anchors          : LargeString;   // JSON array: SÓ âncoras conferidas contra CITABLE_IDS
    // Desfecho no RESULTADO, nunca envelope de erro (mesmo regime do
    // ExplainResult acima): a operação completou, e a recusa do filtro faz parte
    // da história da conversa — a mensagem do assistente é persistida com
    // conteúdo nulo. Nulos em OK.
    outcome          : String(12);    // OK | FILTERED
    code             : String(40);
    message          : LargeString;
    // O `AnalysisSpec` APLICADO (pós-clamp, pós-interseção com o teto) e como
    // ele nasceu. A UI mostra os chips "Análise aplicada" a partir de `plan` e
    // os OMITE quando `plannerOutcome = 'FALLBACK'`: fingir um recorte que não
    // houve faria uma resposta genérica ser lida como resposta calculada.
    plan             : LargeString;
    plannerOutcome   : String(12);    // PLANNED | DEFAULT | FALLBACK
    followUps        : LargeString;   // JSON array, ≤3 sugestões de ≤80 chars
    // `true` = este resultado é o REPLAY de um turno já produzido (retry com o
    // mesmo `clientTurnId`). Nada foi gerado nem cobrado, e a UI não desenha uma
    // segunda bolha — o turno já está na tela.
    replayed         : Boolean;
    truncated        : Boolean;       // o modelo bateu no teto de saída: texto INCOMPLETO
    model            : String(60);
    locale           : String(5);     // idioma em que ESTE turno respondeu (sessão, ADR-0038 r.5)
    durationMs       : Integer;       // do turno inteiro (planner + resposta); 0 no replay
    promptTokens     : Integer;
    completionTokens : Integer;
  }

  // ══ Narrativa de evidência (IA-F2a — ADR-0012) ════════════════════════════

  /**
   * Janela PEDIDA. O perímetro ancora as pontas no dia UTC para a chave do cache.
   *
   * `windowFrom`/`windowTo`, e não `from`/`to`, porque `from` é palavra reservada
   * em CDS e exigiria escape `![from]` em todo uso — a casa decidiu contra isso
   * (`db/schema.cds`, nota do finding F5) e já nomeia assim a janela de
   * `requestExtraction` e de `replayArchive`. Uma janela, um par de nomes.
   */
  type PeriodInput {
    windowFrom : Timestamp;
    windowTo   : Timestamp;
  }

  /**
   * Narra o recorte declarado (escopo + janela): resumo executivo em `SUMMARY`,
   * resumo mais seções por tema — o que foi achado, o que a base regulatória
   * exige sobre ele e o que conferir — em `FULL`.
   *
   * Sem efeito de estado, como as demais superfícies deste serviço. O recorte é
   * DECLARADO, não deduzido de pergunta livre: não há planner aqui, o spec é
   * fixo e passa pela mesma porta única, e é por o recorte ser reproduzível que
   * o trace pode voltar a ser o cache — mesma evidência, mesma versão do acervo
   * e mesma língua devolvem o mesmo texto sem custo.
   *
   * Duas conferências do perímetro, e nenhuma delas é opcional: toda âncora é
   * confrontada com os identificadores citáveis da evidência daquele recorte, e
   * toda citação normativa com os trechos que o acervo devolveu NESTA chamada.
   * O que o modelo inventar é descartado em silêncio e contado no trace.
   *
   * `grounded: false` diz que o acervo não estava disponível — e nesse caso o
   * texto NÃO cita norma nenhuma, por regra do prompt. Nunca é silencioso.
   * `citationsVerified: false` diz que a resposta não trouxe os resultados do
   * módulo e a conferência caiu para "existe no acervo": declarado, não
   * escondido.
   */
  @(requires: ['AI.Read'])
  action composeNarrative(scope : ScopeInput, period : PeriodInput, depth : String(10)) returns NarrativeResult;

  type NarrativeResult {
    summary           : LargeString;   // o resumo executivo; nulo quando outcome != 'OK'
    sections          : LargeString;   // JSON [{title, text, anchorIds[], citationIds[]}]
    anchors           : LargeString;   // JSON: ids conferidos, descartes contados, regime
    citations         : LargeString;   // JSON [{id, ref, excerpt, sourceUrl, translation, lang}] — do ACERVO, nunca do modelo
    grounded          : Boolean;       // o acervo estava disponível nesta chamada
    citationsVerified : Boolean;       // a conferência foi contra os trechos devolvidos, não contra o acervo inteiro
    plan              : LargeString;   // o recorte EXECUTADO + asOf + hash do contexto (o trio que reproduz)
    cached            : Boolean;       // veio do trace, sem chamada ao modelo e sem custo
    traceId           : UUID;
    outcome           : String(12);    // OK | FILTERED
    code              : String(40);
    message           : LargeString;
    truncated         : Boolean;       // o modelo bateu no teto de saída: texto INCOMPLETO
    locale            : String(5);
    model             : String(60);
    libraryVersion    : String(20);    // versão do acervo que fundamentou (parte da chave do cache)
    durationMs        : Integer;
    promptTokens      : Integer;
    completionTokens  : Integer;
  }

  /**
   * A ficha técnica desta IA, em JSON: hospedagem e caminho da inferência,
   * modelo e teto por operação, prompts versionados com o hash de cada arquivo,
   * o que é pseudonimizado e como, o que entra no contexto e o que nunca entra,
   * a base regulatória com a proveniência de cada documento, o rastro e a
   * retenção, os limites e a fronteira de ação.
   *
   * DERIVADA dos registries, não redigida: é a mesma projeção que gera o
   * documento publicado, e um gerador com `--check` na cadeia de lint reprova
   * quando os dois divergem. Sem geração, sem trace e sem custo — é leitura de
   * configuração, não inferência.
   */
  @(requires: ['AI.Read'])
  function aiFactsheet() returns LargeString;

  /**
   * Régua da conversa aberta — agregado calculado no servidor.
   *
   * Existe para a aba Desempenho não precisar paginar `AiTraces` linha a linha
   * só para somar tokens: aquele caminho arrasta o `output` LargeString de cada
   * turno para o cliente (DT-CTX-AI-LEITURA-SEM-TETO-01). Aqui a leitura nomeia
   * as colunas e devolve seis números.
   */
  @(requires: ['AI.Read'])
  function conversationStats(conversation : UUID) returns ConversationStats;

  type ConversationStats {
    turns            : Integer;
    promptTokens     : Integer;
    completionTokens : Integer;
    avgDurationMs    : Integer;
    filtered         : Integer;   // turnos recusados pelo content filter
    truncated        : Integer;   // turnos cortados no teto de saída
  }

  /**
   * Manutenção da conversa — duas actions públicas de escrita do `/ai`.
   * O próprio handler de `chat` e a retenção também escrevem estado interno;
   * as projeções continuam `@readonly` para o cliente.
   *
   * Nascem como ACTION, e não como afrouxamento das projeções, porque um
   * `PATCH` em `AiConversations` abriria a linha inteira: `turns` (o token de
   * concorrência otimista que o handler de `chat` lê e escreve), `lastAt` (a
   * chave temporal do expurgo), `createdBy` (o discriminador de visibilidade) e
   * o escopo declarado, que é IMUTÁVEL por contrato (ADR-0038 r.1). Quatro
   * colunas cuja escrita quebra quatro coisas distintas, e nenhuma delas
   * pertence ao usuário. Uma action com campos nomeados não encosta em nenhuma.
   *
   * Quem pode: o DONO ou `Admin`/`TenantAdmin`. É extensão deliberada da
   * assimetria publicada (auditor mantém estado alheio, mas as leituras destas
   * projeções seguem filtradas por dono): resolve a
   * conversa de quem saiu da empresa e o pedido de titular de dados. Continuar
   * a conversa alheia segue proibido para todos — inclusive para o auditor.
   */
  @(requires: ['AI.Read'])
  action renameConversation(conversation : UUID, title : String(120));
  @(requires: ['AI.Read'])
  action deleteConversation(conversation : UUID);

  /**
   * Conversas do tenant — a UNIDADE de auditoria da camada de IA (ADR-0038 r.1).
   *
   * `@readonly` é contrato: conversa e transcript nascem do handler de `chat`, e
   * o serviço não tem caminho de escrita.
   *
   * Os ids do escopo vêm ACHATADOS e as associações saem — a mesma lição medida
   * em `AiTraces`: projeção com association faz o CAP publicar `/Systems`,
   * `/Sources` e `/RuleMatrices` navegáveis AQUI, três portas laterais de
   * leitura de cadastro sob o escopo `AI.Read`, para uma tela que só precisa
   * escrever o nome do recorte no cabeçalho da conversa. O NOME acompanha o id
   * pelo mesmo motivo (a alternativa seria a UI navegar para buscá-lo).
   *
   * `sourceName` sai de `destinationName` porque **`Sources` não tem coluna
   * `name`** (db/schema.cds) — o ponteiro para a destination é o rótulo que
   * existe; e ele é o mesmo que o `context-builder-scoped` usa como rótulo de
   * fonte, para a tela e a evidência nomearem o conector do mesmo jeito.
   *
   * VISIBILIDADE: **do dono, sem exceção.** O `before READ` de
   * `srv/ai-service.js` filtra por `createdBy` para TODO papel — inclusive
   * `Admin`/`TenantAdmin`.
   *
   * ── POR QUE NEM O AUDITOR LÊ AQUI (diretriz do operador, 2026-09-08) ───────
   * Este serviço é o do COPILOTO: alguém conversando sobre o próprio recorte.
   * Auditar conversas alheias é outro propósito, com outra tela, e vai ter a
   * porta própria dela (ver abaixo). Enquanto a exceção morava aqui, a lista do
   * `ctx-copilot` mostrava ao TenantAdmin as conversas dos colegas misturadas às
   * dele — comportamento que ninguém decidiu para aquela tela: ela pede a
   * coleção sem filtro e recebia o que o papel permitisse. Um app herdava
   * visibilidade de auditoria por acidente do papel de quem o abriu.
   *
   * O default é RESTRITIVO por decisão: tela nova nasce vendo só o que é do
   * usuário, e ver mais exige um ato deliberado.
   *
   * ── A PORTA DE AUDITORIA, QUANDO O APP NASCER ─────────────────────────────
   * Ela é uma projeção NOVA — nunca um `if` de papel devolvido a estes
   * handlers, que é exatamente o desenho que se está desfazendo aqui. O que ela
   * precisa ter, e por quê:
   *
   *   entity AiConversationsAudit as projection on db.AiConversations { … }
   *
   *   1. `@readonly`, com `@(requires: ['Admin', 'TenantAdmin'])` PRÓPRIO — o
   *      serviço inteiro exige só `AI.Read`, e a porta de auditoria tem de
   *      exigir mais que o serviço que a hospeda.
   *   2. SEM `before READ` de dono: é o que a distingue. A ausência do filtro é
   *      a funcionalidade, e por isso ela precisa de nome próprio — um leitor
   *      tem de conseguir ver, pelo nome da entidade, que ali se lê o alheio.
   *   3. As irmãs correspondentes para o transcript e os traces, se a tela
   *      mostrar o diálogo: sem elas a auditoria lista conversas e não consegue
   *      abrir nenhuma.
   *   4. `createdBy` em destaque na tela: uma lista de auditoria sem a coluna de
   *      dono é uma lista que esconde justamente o que a torna auditoria.
   *   5. **Nenhuma escrita.** A manutenção (renomear/excluir a conversa de
   *      outro) já existe como action neste serviço, guardada por
   *      `Admin`/`TenantAdmin`, e é dali que a tela de auditoria a chama.
   *
   * O app de auditoria é responsável por criar essa projeção junto com a tela —
   * criá-la antes seria publicar superfície que ninguém consome.
   */
  @readonly
  entity AiConversations as projection on db.AiConversations {
    *,
    system.ID           as systemId   : UUID,
    system.name         as systemName : String(120),
    source.ID           as sourceId   : UUID,
    source.destinationName as sourceName : String(200),
    matrix.ID           as matrixId   : UUID,
    matrix.name         as matrixName : String(200),
    // Bifurcação: o id da origem e o TÍTULO dela achatados pelo mesmo motivo dos
    // três acima (sem porta lateral navegável); `branchContext` vem do `*`.
    // Origem excluída depois → `branchOfTitle` nulo, e a tela diz isso.
    branchOf.ID         as branchOfId    : UUID,
    branchOf.title      as branchOfTitle : String(120)
  } excluding { system, source, matrix, branchOf };

  /**
   * Transcript persistido no servidor. Ordem de leitura é `seq` — carimbo de
   * criação empataria as duas mensagens de um turno (gravadas na MESMA
   * transação) justamente onde a auditoria precisa da ordem exata.
   *
   * `conversation` e `trace` viram ids crus pela regra da casa: nenhuma
   * navegação sai deste serviço.
   *
   * VISIBILIDADE: `AiMessages` não tem `createdBy` — o dono da mensagem é o dono
   * da CONVERSA, e a guarda em `srv/ai-service.js` restringe pela lista de
   * conversas visíveis ao usuário.
   */
  @readonly
  entity AiMessages as projection on db.AiMessages {
    *,
    conversation.ID as conversationId : UUID,
    trace.ID        as traceId        : UUID
  } excluding { conversation, trace };
}
