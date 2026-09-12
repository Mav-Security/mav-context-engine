# PLAN — Copiloto: bifurcar a conversa com o contexto herdado à vista, e o ambiente na barra de envio

**TL;DR:** O link "Perguntar isto em outro ambiente" entregou a mecânica (conversa nova, pergunta no rascunho, ambiente destravado) e o operador a validou em tela em 2026-09-10, com um veredito: **a conversa nova nasce sem nenhum contexto da original**, e é isso que falta. Esta frente troca o gesto por **bifurcar a conversa**: a conversa nova herda um **resumo** do que já foi discutido, o resumo fica **visível** no topo da conversa nova antes de qualquer pergunta, o usuário pode trocar **Sistema** e **Fonte de dados** antes do primeiro turno, e o resumo viaja ao modelo em **todo** turno da conversa bifurcada. Junto, a tela reorganiza: os dois seletores de ambiente saem do cabeçalho e descem para a **barra de envio**, ao lado do botão, e o cabeçalho fica só com título, desempenho e ajuda. Resultado observável: bifurcar uma conversa de seis turnos sobre o ambiente inteiro, escolher um sistema e perguntar "e aqui?" produz uma resposta que sabe do que a conversa original falava; a conversa original não muda; o banco registra de qual conversa a nova nasceu e com que texto.
**Status:** Executado *(aprovado pelo operador em 2026-09-10: resumo gerado pelo modelo com fallback determinístico; resumo visível antes da primeira pergunta; botão Bifurcar na barra de envio junto dos seletores. Executado, deployado no DEV e validado em tela e no banco no mesmo dia; par arquivado — nota de fecho na §9.9)*
**Dependências:** [PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO](PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) (a parte (1), o link, é **substituída** por esta frente; a parte (2), o título gerado, vale também para a conversa bifurcada) · [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) (escopo **imutável por conversa** — a bifurcação é uma conversa NOVA, com escopo próprio; a r.1 não é reaberta) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (toda geração passa pelo orchestration com política própria por operação e linha rica no metering; pseudonimização dentro do perímetro).
**Escopo:** Schema (**2 colunas NOVAS** em `AiConversations` — DDL: `resources.tgz` obrigatório) | Service (`prepareBranch` NOVA; `chat` ganha `branchOf` e `branchContext`; prompt `chat-scoped` sobe a `v2`; prompt `chat-branch` NOVO; operação `copilot.branch` NOVA) | Testes | Docs de API + OpenAPI + coleção de requests + parâmetros de ambiente | **App UI5** `ctx-copilot` (§9) | Roteiro de tela e sonda de runtime atualizados.
**Arquivos afetados:**
- `db/schema.cds` — `AiConversations.branchOf : Association to AiConversations` e `branchContext : LargeString` (`:1056-1066`)
- `srv/ai-service.cds` — `action prepareBranch`, `type BranchPreview`, `chat(... branchOf, branchContext)`, projeção `AiConversations` com `branchOf_ID`, `branchOfTitle`, `branchContext` (`:99-140`, `:257`)
- `srv/ai-service.js` — `gerarResumoDeBifurcacao`, `resumoDeterministico`, handler `prepareBranch`, `chat` com validação de `branchOf`/`branchContext` e bloco herdado no prompt (`:945-969`, `:1059-1067`, `:1097-1101`)
- `srv/lib/ai/model-policy.js` — operação `copilot.branch` (`:130-135` é o molde)
- `srv/ai/prompts/chat-branch.v1.md` — **NOVO**; `srv/ai/prompts/chat-scoped.v2.md` — **NOVO** (v1 permanece, imutável)
- `srv/lib/errors.js`, `_i18n/messages*.properties`, `docs/api/00_Contrato_de_Erro.md` — `ai_branch_context_too_long` (400)
- `test/lib/test-ia-conversa.js`, `test/integration/test-ai-chat-surface.js` — casos TC-BRC-*
- `docs/api/07_IA_Copiloto.md`, `docs/api/openapi/ai-assist.v1.json` (gerado), `docs/api/requests/07_ia_copiloto.http`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/features/`
- `scripts/probe-copilot-titulo-runtime.js` — elo E9 (a conversa nova registra a origem e o texto herdado)
- `docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/roteiro-sessao-de-tela.md` — parte A reescrita para a bifurcação
- `mav-context-engine-shell/apps/ctx-copilot/webapp/` — `view/Copilot.view.xml`, `controller/Copilot.controller.js`, `service/Api.js`, `i18n/i18n*.properties`, `css/style.css`, `tools/test-verbos-runtime.js` (§9)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Bifurcar, não mudar o escopo.** A ação cria uma conversa NOVA que herda um resumo; a original não é tocada, e o escopo de cada conversa continua imutável (ADR-0038 r.1). Decisão do operador em 2026-09-10 | Nada muda no turno de continuação (`conversation` presente). O modelo de auditoria "qual escopo o turno viu" continua respondido pela conversa |
| P2 | **O contexto herdado é visível ao usuário** antes da primeira pergunta e depois, ao reabrir a conversa | O resumo é persistido na conversa (`branchContext`) e mostrado como o primeiro bloco do transcript; a origem (`branchOf`) é nomeada, com o título dela |
| P3 | **Sistema e Fonte de dados são editáveis na conversa bifurcada** até o primeiro turno, pré-preenchidos com o ambiente da origem | O congelamento continua o de hoje: `scopeFrozen` só depois do primeiro turno; a cascata sistema → fonte continua valendo |
| P4 | **Os seletores de ambiente vão para a barra de envio**, ao lado do botão Enviar, e o cabeçalho fica limpo (título, desempenho, ajuda). Rótulos: **Sistema** e **Fonte de dados** | O `DynamicPageHeader` (faixa + `scopeBar`) sai; o recorte congelado é dito pelos seletores desabilitados com dica, e pelo rótulo do ambiente no subtítulo |
| P5 | **O resumo viaja ao modelo em todo turno** da conversa bifurcada, como contexto de fundo, nunca como evidência | Bloco `INHERITED CONTEXT` no prompt de resposta, com a regra de que ele não é fonte de números; o `chat-scoped` sobe a `v2` |
| P6 | **A pseudonimização não recua.** O resumo é gerado a partir do transcript JÁ pseudonimizado, revertido dentro do perímetro para exibição, e re-pseudonimizado a cada turno com o dicionário do turno, como as mensagens | `branchContext` guarda o texto legível ao usuário (como `AiMessages.content`); o modelo nunca vê nome real |
| P7 | **Custo declarado.** A geração do resumo é uma operação própria (`copilot.branch`), com linha rica no metering, e o custo dela soma no trace do primeiro turno da conversa nova, como o título | Sem trace próprio (ADR-0038 r.4); `usoDaBifurcacao` somado em `promptTokens/completionTokens` |
| P8 | **Kill-switch e fallback.** `AI_CHAT_BRANCH_SUMMARY_GENERATED=false`, ou falha da geração, cai no resumo determinístico (últimos turnos, truncados) — a bifurcação nunca deixa de funcionar por causa do modelo | `BranchPreview.generated` diz qual dos dois saiu |
| P9 | **A pergunta anterior continua vindo no rascunho.** O que motivou a onda anterior (não redigitar) não se perde | `onBranchConversation` = preparo + `onNewConversation` + rascunho + foco no seletor de sistema |
| P10 | **O texto mostrado é o texto enviado.** O cliente devolve ao `chat` exatamente o `branchContext` que exibiu; o servidor o trata como entrada do usuário (redação, teto de tamanho) | Nenhum cache de preparo no servidor; `prepareBranch` é puro leitura + geração |

### 0.1 Correção de premissa herdada

O PLAN anterior previa uma **sonda de duas semanas** para decidir se a dor "perguntar isto ali" sobrava. A resposta veio no primeiro dia de tela: a dor não é redigitar, é **perder o fio** — "não existe nenhum contexto da conversa original" (operador, 2026-09-10, item A2 do roteiro). O gatilho registrado na ETAPA 12.2 daquele PROMPT já disparou; esta frente é a resposta, e a opção B daquele PLAN (escopo mutável) continua descartada pelos motivos de lá.

---

## 1. Contexto

### 1.1 Estado atual

**Tela (`mav-context-engine-shell/apps/ctx-copilot/webapp`):**
- O cabeçalho da conversa é um `f:DynamicPage` com `DynamicPageTitle` (título `chatTitle`, ações Desempenho e Ajuda) e um `DynamicPageHeader` que abriga a faixa `stripScopeFrozen` com o link `lnkAskElsewhere` e a `scopeBar` com os dois `ComboBox` de escopo (`view/Copilot.view.xml:246-395`). Rótulos: `scopeSystem=Grupo de fontes`, `scopeSource=Conector` (`i18n/i18n.properties:37-38`).
- A barra de envio é `chatComposer`: `TextArea` + `OverflowToolbar` com o contador e o botão Enviar (`view/Copilot.view.xml:618-671`).
- `onAskElsewhere` lê a última pergunta (`_ultimaPerguntaDoUsuario`, `controller/Copilot.controller.js:725-733`), chama `onNewConversation` (`:707-714`), põe a pergunta no rascunho e foca o seletor (`:750-761`). Nada da conversa original viaja.
- `onSend` manda `scope` só sem `conversation` (`:1046-1062`); `_applyTurn` congela o escopo após o turno (`:1119-1139`); abrir uma conversa existente congela também (`:927`).

**Serviço (`mav-context-engine`):**
- `action chat(conversation, message, scope, clientTurnId)` (`srv/ai-service.cds:114`); `AiConversations` tem `title`, `system/source/matrix`, `turns`, `lastAt`, `createdBy`, `createdAt` (`db/schema.cds:1056-1066`).
- O handler valida a conversa (dono), congela o escopo, redige a pergunta com o dicionário do turno (`srv/ai-service.js:945-983`), dispara o título em paralelo (`:1005-1007`), roda o planner, monta a conversa nova em memória (`:1059-1067`), lê a janela de histórico (`:1085-1089`) e renderiza `chat-scoped.v1` com `context` + `question` (`:1097-1101`). O histórico segue pseudonimizado como `history` para `orchestrate`.
- Operações no registry: `copilot.plan` (300), `copilot.chat` (700), `copilot.title` (40) — o dublê de teste reconhece a operação pelo teto (`srv/lib/ai/model-policy.js:90-135`).

### 1.2 Problema

1. A conversa nova nasce **vazia de contexto**: quem bifurca para perguntar "e no sistema X?" tem de reexplicar o que já discutiu. Medido em tela pelo operador em 2026-09-10.
2. O ambiente mora no cabeçalho, longe do gesto que ele qualifica (enviar), e os rótulos "Grupo de fontes"/"Conector" não são os nomes que o resto do produto usa (Sistema, Fonte de dados). O cabeçalho gasta duas faixas para dizer o que uma linha na barra de envio diz melhor.
3. Não há **registro** de que uma conversa nasceu de outra: a auditoria não sabe que a resposta de uma conversa foi influenciada por um resumo, nem qual.

### 1.3 Objetivo (verificável)

- `POST /odata/v4/ai/prepareBranch {conversation}` devolve `{ summary, sourceTitle, scope, generated }` com `summary` não vazio e sem nomes reais.
- `POST /odata/v4/ai/chat {message, scope, branchOf, branchContext, clientTurnId}` cria a conversa com `AiConversations.branchOf_ID = <origem>` e `branchContext = <texto exibido>`; a origem fica intacta (`turns`, `lastAt`).
- Em todo turno da conversa bifurcada, o prompt de resposta carrega o bloco herdado (medido no dublê: o `input` contém o resumo pseudonimizado).
- Na tela: bifurcar mostra o cartão "Contexto herdado da conversa «título»" com o resumo, os seletores na barra de envio destravados com o ambiente da origem, a pergunta no rascunho; reabrir a conversa bifurcada mostra o mesmo cartão. O cabeçalho não tem mais faixa nem seletores.

---

## 2. Modelo de dados

**Entidade `AiConversations` (EXISTENTE, `db/schema.cds:1056`) — duas colunas novas:**

```cds
entity AiConversations : cuid {
  title      : String(120) not null;
  system     : Association to Systems;
  source     : Association to Sources;
  matrix     : Association to RuleMatrices;
  turns      : Integer   not null default 0;
  lastAt     : Timestamp not null;
  createdBy  : String(255) not null;
  createdAt  : Timestamp not null;
  // NOVAS — bifurcação (este PLAN). Anuláveis: conversa comum tem as duas NULL.
  // `branchOf` é registro ("de onde este contexto veio"). Excluir a origem
  // ANULA o ponteiro e não toca na bifurcada — aresta `ANULA` no mapa de
  // integridade (`srv/lib/referential-integrity.js`), o mesmo modo das três de
  // escopo: o texto herdado fica em `branchContext`, e a tela diz "(conversa de
  // origem excluída)" quando o texto existe e o ponteiro não.
  branchOf      : Association to AiConversations;
  // O resumo herdado, LEGÍVEL (nomes reais), como `AiMessages.content`: é o que
  // o usuário viu e aprovou ao enviar. Pseudonimizado a cada turno, com o
  // dicionário do turno, antes de ir ao modelo.
  branchContext : LargeString;
}
```

| Campo | Tipo | Default | Descrição |
|---|---|---|---|
| `branchOf_ID` | UUID (assoc.) | NULL | Conversa de origem da bifurcação |
| `branchContext` | LargeString | NULL | Resumo herdado, texto legível; teto de 2.000 caracteres imposto no service |

**Nunca em predicado:** `branchContext` é `LargeString` — HANA não compara NCLOB (pitfall §3); o service só o grava e lê pela chave.

**Integridade e retenção:** a aresta `branchOf` entra no mapa de integridade (`srv/lib/referential-integrity.js`) como **ANULA**, e os dois caminhos que apagam conversa a executam — `apagarArvoreDaConversa` (action) e o housekeeper (`RETENTION_OWNED.AiConversations.nullify`): excluir ou expurgar a origem zera o ponteiro de quem apontava para ela, antes do DELETE, e não toca no resto da bifurcada.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AiConversations` | **Existente** | `db/schema.cds:1056` |
| `AiConversations.branchOf`, `.branchContext` | **NOVA (criada neste PLAN)** | `db/schema.cds` |
| `action chat` | **Existente** | `srv/ai-service.cds:114` |
| `action prepareBranch`, `type BranchPreview` | **NOVA (criada neste PLAN)** | `srv/ai-service.cds` |
| `copilot.branch` | **NOVA (criada neste PLAN)** | `srv/lib/ai/model-policy.js` |
| `chat-branch.v1.md`, `chat-scoped.v2.md` | **NOVA (criada neste PLAN)** | `srv/ai/prompts/` |
| `gerarTitulo` (molde) | **Existente** | `srv/ai-service.js:396` |
| `historicoParaPrompt` | **Existente** | `srv/ai-service.js:609` |
| `ai_branch_context_too_long` | **NOVA (criada neste PLAN)** | `srv/lib/errors.js` |

---

## 3. Arquitetura — decisões

### 3.1 O resumo herdado é gerado pelo modelo, com fallback determinístico

| Critério | **A — geração própria (`copilot.branch`), fallback determinístico** | B — só determinístico (últimos N turnos truncados) | C — sem resumo: reapresentar o transcript inteiro da origem |
|---|---|---|---|
| Qualidade do fio | **Alta** — o modelo condensa o que foi investigado, o que se achou e o que ficou aberto | Baixa — trechos cortados, sem síntese | Alta, mas… |
| Custo por turno da conversa nova | ~150 tokens de entrada em todo turno | ~600 tokens (3 turnos truncados) | milhares, em todo turno, para sempre |
| Custo único | 1 geração pequena por bifurcação (~200 tokens de saída) | 0 | 0 |
| Falha isolada | **Sim** — falhou, cai em B (P8) | n/a | n/a |
| Auditoria | Operação própria, linha rica; `generated` no preview diz qual saiu | — | — |

**C rejeitada:** paga em todo turno o que se poderia pagar uma vez, e estoura a janela em conversas longas. **B rejeitada como única:** um recorte cru não é "resumo", e o operador pediu resumo. **A escolhida**, com B como fallback. **Invariante:** `gerarResumoDeBifurcacao` nunca rejeita — resolve `null` em falha, e `null` cai em `resumoDeterministico`.

### 3.2 O resumo é produzido ANTES do envio, por `prepareBranch`, e o cliente o devolve

| Critério | **A — `prepareBranch` devolve o resumo; `chat` recebe `branchOf` + `branchContext`** | B — `chat` com `branchOf` gera o resumo no 1º turno e o devolve |
|---|---|---|
| O usuário vê o que será passado ANTES de perguntar | **Sim** (P2) | Não — só depois da primeira resposta |
| O que foi visto é o que foi enviado | **Sim, por construção** (P10) | Sim |
| Chamadas pagas | 1 no preparo (mesmo se o usuário desistir) | 1 no primeiro turno |
| Latência do 1º turno | **Nenhuma a mais** — o resumo já existe | + uma geração, ou paralelismo como o título |
| Cache de preparo no servidor | Nenhum | n/a |

**B rejeitada:** contraria a P2 na sua metade mais importante. **A escolhida.** O `branchContext` devolvido pelo cliente é **entrada do usuário**: passa pela redação com o dicionário do turno e por um teto de 2.000 caracteres (`ai_branch_context_too_long`, 400). O `branchOf` é validado como a conversa da continuação: existe e é do dono.

### 3.3 O bloco herdado entra no prompt de resposta como `chat-scoped.v2`

O `chat-scoped.v1` diz ao modelo que só o CONTEXT e o histórico existem. O resumo herdado é uma terceira coisa — contexto de fundo, de outra conversa, possivelmente de outro ambiente — e o modelo precisa saber o que ele é e o que ele não é (não é evidência; não é fonte de número). Isso é regra de prompt, e regra de prompt é versão nova: `v2` = `v1` + bloco `INHERITED CONTEXT` no `# user` (renderizado vazio quando não há bifurcação) + a linha de sistema que o explica. `promptVersion` dos traces de chat passa a `v2` a partir do deploy; o `v1` fica no registry, imutável, para quem lê traces antigos. **Alternativa rejeitada:** enfiar o resumo dentro do JSON de `context` sem mudar o prompt — pouparia a versão, mas deixaria o modelo sem a regra "isto não é evidência", que é exatamente a que impede uma resposta sobre o sistema B citar um achado do sistema A como se fosse dele.

### 3.4 Tabela de corrida

Não se aplica: `prepareBranch` só lê e gera; o primeiro turno da conversa nova grava a conversa uma vez, com `branchOf`/`branchContext` decididos. Nenhum caminho existente alcança as duas colunas novas.

### 3.5 Diagrama (ASCII)

```
[conversa A aberta, 6 turnos] ── Bifurcar ──▶ prepareBranch(A)
                                              │  transcript(A) pseudonimizado ─▶ copilot.branch ─▶ resumo
                                              │  (falha/flag) ─▶ resumoDeterministico
                                              ▼
                              tela: conversa nova em memória
                              ┌─────────────────────────────────────────┐
                              │ Contexto herdado da conversa «A» ▸ resumo│  ← cartão, antes de tudo
                              │ (rascunho = última pergunta de A)        │
                              │ Sistema [▾ da A ] Fonte [▾ da A ] Enviar│  ← destravados
                              └─────────────────────────────────────────┘
                                              │ trocar Sistema → X; Enviar
                                              ▼
                     chat({message, scope:{system:X}, branchOf:A, branchContext:resumo, clientTurnId})
                                              │ valida A (dono) · teto · redige resumo com o dicionário do turno
                                              │ prompt v2: CONTEXT(X) + INHERITED CONTEXT(resumo) + QUESTION
                                              ▼
                     AiConversations B { system:X, branchOf:A, branchContext:resumo, title gerado }
                     (A intacta) · trace de B soma o custo do resumo · todo turno de B reapresenta o bloco
```

---

## 4. Implementação

### 4.1 `db/schema.cds` — duas colunas (§2)

### 4.2 `srv/ai-service.cds`

```cds
// DEPOIS — ao lado de `chat`
/**
 * Prepara a BIFURCAÇÃO de uma conversa: devolve o resumo que a conversa nova
 * herdará, para o usuário ler ANTES de perguntar. Só lê e gera — nada é gravado;
 * quem grava é o primeiro `chat` da conversa nova, com `branchOf` e o
 * `branchContext` que a tela exibiu (P10). Dono apenas, como continuar.
 */
action prepareBranch(conversation : UUID) returns BranchPreview;

type BranchPreview {
  summary     : LargeString;   // legível; ≤ 2.000 chars
  sourceTitle : String(120);   // título da conversa de origem
  scope       : ScopeInput;    // ambiente da origem, para pré-preencher os seletores
  generated   : Boolean;       // true = modelo; false = fallback determinístico (P8)
}

// `chat`: dois parâmetros opcionais, válidos SÓ no 1º turno (sem `conversation`)
action chat(conversation : UUID, message : LargeString, scope : ScopeInput, clientTurnId : UUID,
            branchOf : UUID, branchContext : LargeString) returns ChatResult;

// projeção `AiConversations`: + branchOf_ID, branchOf.title as branchOfTitle, branchContext
```

### 4.3 `srv/ai-service.js`

- **Constantes:** `BRANCH_OPERATION = 'copilot.branch'`, `BRANCH_PROMPT_ID = 'chat-branch'`, `BRANCH_PROMPT_VERSION = 'v1'`, `BRANCH_CONTEXT_MAX_CHARS = 2000`, `BRANCH_SUMMARY_TURNS = readPositiveIntEnv('AI_CHAT_BRANCH_TURNS', 6)`, `resumoGerado = () => readBoolEnv('AI_CHAT_BRANCH_SUMMARY_GENERATED', true)`; `CHAT_PROMPT_VERSION = 'v2'`.
- **`resumoDeterministico(linhas, { titulo, escopoTexto })`** — últimos `BRANCH_SUMMARY_TURNS` turnos, cada mensagem truncada a 400 chars, cabeçalho "Conversa «título» (ambiente)", total capado em `BRANCH_CONTEXT_MAX_CHARS`.
- **`gerarResumoDeBifurcacao({ tenant, transcriptSeguro, escopoSeguro, dicionario, locale, usageOut, logger })`** — molde de `gerarTitulo` (`:396-430`): `promptRegistry.load('chat-branch','v1')`, `orchestrate({ operation: BRANCH_OPERATION })`, reverte pseudônimos com o dicionário, apara, capa; **nunca rejeita** (retorna `null`).
- **Handler `prepareBranch`:** tx curta: conversa existe e `createdBy === dono` (senão os erros tipados de `chat`); lê as últimas `BRANCH_SUMMARY_TURNS*2` mensagens; fora da tx: dicionário do preparo, `historicoParaPrompt` para pseudonimizar, `gerarResumoDeBifurcacao`; `null` → `resumoDeterministico`; devolve `{ summary, sourceTitle: conversa.title, scope: {system, source, matrix}, generated }`. O consumo da geração entra no metering pela operação; sem trace (não há turno) — **o custo do preparo aparece no extrato por operação**, e é o que a régua de custo por conversa NÃO vê; documentado em §07 (o trace do 1º turno soma o custo do resumo só quando ele é gerado no turno — aqui não é; ver 4.3 nota).
  - **Nota de custo:** como a geração acontece no preparo, e não no turno, ela **não** soma no trace (não existe turno). A linha rica `copilot.branch` no metering é a única sede desse custo — e é suficiente para o extrato mensal. A P7 é cumprida por essa linha; o "soma no trace" vale para o que acontece dentro do turno.
- **Handler `chat`:** `branchOf`/`branchContext` só aceitos sem `conversation` (com `conversation`, ignorados e logados, como o `scope`). Validação em tx curta: `branchOf` existe e é do dono. Teto: `branchContext.length > BRANCH_CONTEXT_MAX_CHARS` → `ai_branch_context_too_long`. Conversa nova em memória ganha `branchOf_ID`, `branchContext`. **Em todo turno** (nova ou continuação): se `conversa.branchContext`, `heranca = redigirTextoComDicionario(conversa.branchContext, tenant, dicionario).texto`, e o prompt `v2` recebe `inherited: heranca` (string vazia sem bifurcação). A tx2 grava as duas colunas na conversa nova.

### 4.4 `srv/lib/ai/model-policy.js`

```js
// DEPOIS — após 'copilot.title'
'copilot.branch': Object.freeze({
  model_name: 'gpt-4o-mini',
  model_params: Object.freeze({ max_tokens: 200 }),   // ÚNICO no registry: o dublê reconhece a operação pelo teto
  group: 'GENERATION',
  filtering: CONTENT_SAFETY_ESTRITO,
}),
```

### 4.5 Prompts

- `chat-branch.v1.md` — `# system`: resume uma conversa do copiloto para servir de contexto de fundo a uma conversa nova, possivelmente sobre outro ambiente; até 120 palavras; três coisas: o que se investigava, o que as respostas afirmaram, o que ficou aberto; pseudônimos são rótulos a copiar; idioma pelo `{locale}`; só o resumo, sem preâmbulo; `-` se não houver o que resumir. `# user`: `SCOPE:` `{scope}` · `TRANSCRIPT:` `{transcript}` · "Write the summary."
- `chat-scoped.v2.md` — cópia do v1 com: no `# system`, a regra "An INHERITED CONTEXT block, when present, is background from a previous conversation, possibly about another environment: use it to understand what the user is following up on; never cite it as evidence and never take numbers from it"; no `# user`, o bloco `INHERITED CONTEXT:` `{inherited}` entre `CONTEXT` e `QUESTION`, e a frase de que o bloco pode vir vazio.

### 4.6 `srv/lib/errors.js` + mensagens + contrato de erro

`ai_branch_context_too_long` (400): "O contexto herdado excede {max} caracteres ({length})." Factory `aiBranchContextTooLong(length, max)`.

### 4.7 Docs, OpenAPI, requests, parâmetros

`07_IA_Copiloto.md` §3 (+ `prepareBranch`, `branchOf`/`branchContext`, a regra do bloco herdado, o custo no metering sem trace), §9 (prompts: `chat-scoped` v2, `chat-branch` v1); `npm run gen:openapi`; `07_ia_copiloto.http` (+ preparo e 1º turno bifurcado); `ENVIRONMENT_PARAMS.md` (+ `AI_CHAT_BRANCH_SUMMARY_GENERATED`, `AI_CHAT_BRANCH_TURNS`).

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-ia-conversa.js`, dublê por teto; `test/integration/test-ai-chat-surface.js`)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-BRC-1 | preparo devolve resumo gerado | conversa A com 3 turnos do dono; dublê responde ao teto 200 | `prepareBranch(A)` | `summary` = texto do dublê revertido, `generated: true`, `sourceTitle` = título de A, `scope` = FKs de A |
| TC-BRC-2 | fallback determinístico | flag `false` OU dublê falha no teto 200 | `prepareBranch(A)` | `generated: false`, `summary` contém a última pergunta de A truncada |
| TC-BRC-3 | preparo só do dono | A de outro usuário | `prepareBranch(A)` | `ai_conversation_forbidden` (403) |
| TC-BRC-4 | 1º turno bifurcado grava origem e texto | `prepareBranch(A)` → `chat({scope:{system:X}, branchOf:A, branchContext})` | conversa B com `branchOf_ID=A`, `branchContext` igual ao enviado, `system_ID=X`; A com `turns` e `lastAt` iguais aos de antes |
| TC-BRC-5 | o bloco herdado viaja em TODO turno | B do TC-BRC-4; 2º turno | `chat({conversation:B, message})` | o `input` capturado pelo dublê contém o resumo **pseudonimizado** (nome real da pergunta de A não aparece) nos dois turnos |
| TC-BRC-6 | teto do contexto | `branchContext` de 2.001 chars | `chat(...)` | `ai_branch_context_too_long` (400), nada gravado |
| TC-BRC-7 | bifurcação em continuação é ignorada | B existente | `chat({conversation:B, branchOf:A, branchContext})` | 200; `branchOf`/`branchContext` de B inalterados |
| TC-BRC-8 | origem excluída não quebra a bifurcada | B bifurcada de A; `deleteConversation(A)` | ler `AiConversations(B)` | B viva; `branchOf_ID` **anulado** (aresta `ANULA` do mapa de integridade), `branchContext` intacto; `chat` em B continua funcionando com o bloco herdado. O expurgo por retenção faz o mesmo (TC-RET-14) |
| TC-BRC-9 | retrocompat | `chat` sem `branchOf` | idem hoje | `branchOf_ID` e `branchContext` NULL; prompt v2 com bloco herdado vazio; contagem de traces por turno inalterada |
| TC-BRC-10 | `promptVersion` | qualquer turno | trace | `promptVersion = 'v2'`; `explainFinding` inalterado |

### 5.2 Cadeia de observação — bifurcar leva o fio, e a origem fica intacta

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Conversa A aberta com turnos; botão **Bifurcar** habilitado; conversa nova sem turno: desabilitado | UI | `enabled` do botão / `hasTurns` |
| 2 | Clicar: cartão "Contexto herdado da conversa «A»" com o resumo; seletores destravados com o ambiente de A; rascunho = última pergunta | UI + Aba Rede: `POST /ai/prepareBranch` → `summary`, `generated` | `onBranchConversation` |
| 3 | Trocar o Sistema e enviar | Aba Rede: `POST /ai/chat` com `scope.system=<novo>`, `branchOf=A`, `branchContext=<o texto do cartão>`, **sem** `conversation`; resposta com `title` | `onSend` |
| 4 | **SQL bruto** — B nasceu de A com o texto exibido; A intacta | `SELECT ID, BRANCHOF_ID, LENGTH(BRANCHCONTEXT), SYSTEM_ID, TURNS FROM <schema>.MAV_CONTEXT_AICONVERSATIONS WHERE ID IN ('B','A')` → B com `BRANCHOF_ID='A'`, `LENGTH>0`, `SYSTEM_ID` novo; A com `TURNS` de antes | sonda E9 |
| 5 | **SQL bruto** — o custo do resumo está no extrato | `SELECT OPERATION, CALLS FROM …AICONSUMPTIONCOUNTERS WHERE OPERATION='copilot.branch'` → `CALLS` +1 por preparo | sonda E9 |
| 6 | A resposta de B **sabe** do que A falava (pergunta "e aqui?" responde no assunto de A) | UI | prompt v2 / `inherited` |
| 7 | Reabrir B: o cartão herdado aparece de novo, com o título de A | UI + `GET AiConversations(B)?$select=branchOfTitle,branchContext` | `onSelectConversation` |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | O modelo trata o resumo herdado como evidência e cita achado de A ao responder sobre B | resposta errada com convicção | Regra explícita no `v2` ("never cite it as evidence"); TC-BRC-5 mede a presença do bloco; a revisão adversarial da entrega mede a regra no dublê |
| R2 | Resumo com nome real vazando ao provedor | quebra da ADR-0011/0038 | O transcript vai pseudonimizado ao `copilot.branch` (mesma função das mensagens); TC-BRC-5 confere ausência do nome real no `input` |
| R3 | Coluna nova que não chega ao assinante | bifurcação grava e falha no HANA com a suíte verde | `resources.tgz` conferido no build (guarda existente) e sonda E9 contra o HANA |
| R4 | Cliente adultera `branchContext` | contexto forjado | É entrada do próprio usuário, na própria conversa; redação e teto aplicados; sem efeito sobre dado de terceiros |
| R5 | Custo do preparo sem trace escapa da régua por conversa | extrato por conversa subestima | Documentado (§4.3 nota); linha rica `copilot.branch` no metering; aba Desempenho não muda |
| R6 | A remoção do `DynamicPageHeader` derruba os casos da bancada que medem a faixa (`TC-OUT-*`, `CP4`) | suíte vermelha | Casos reescritos para a bifurcação e a barra de envio, na mesma entrega |
| R7 | Seletores na barra de envio em tela estreita | quebra de linha feia | `OverflowToolbar` com prioridade: seletores `Low` (vão ao overflow), Enviar `NeverOverflow` |

---

## 7. Checklist

- [ ] `grep -n "branchOf\|branchContext" db/schema.cds` → 2 colunas em `AiConversations`
- [ ] `grep -n "action prepareBranch\|type BranchPreview\|branchOf : UUID" srv/ai-service.cds` → 3
- [ ] `grep -n "'copilot.branch'" srv/lib/ai/model-policy.js` → 1; `max_tokens: 200` único no registry
- [ ] `ls srv/ai/prompts/chat-branch.v1.md srv/ai/prompts/chat-scoped.v2.md` → existem; `grep -c "INHERITED CONTEXT" srv/ai/prompts/chat-scoped.v2.md` → ≥ 2
- [ ] `grep -n "CHAT_PROMPT_VERSION = 'v2'\|gerarResumoDeBifurcacao\|resumoDeterministico\|BRANCH_CONTEXT_MAX_CHARS" srv/ai-service.js` → 4+
- [ ] `grep -n "ai_branch_context_too_long" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties docs/api/00_Contrato_de_Erro.md` → 5
- [ ] `grep -c "TC-BRC-" test/lib/test-ia-conversa.js` → ≥ 10; `npm test` verde sem regressão vs baseline
- [ ] `npm run gen:openapi` sem diff pendente; `07_ia_copiloto.http` com `prepareBranch` e o 1º turno bifurcado
- [ ] Shell: `grep -c "onBranchConversation\|btnBranch" apps/ctx-copilot/webapp/view/Copilot.view.xml apps/ctx-copilot/webapp/controller/Copilot.controller.js` → ≥ 3; `grep -c "stripScopeFrozen\|lnkAskElsewhere" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 0; `npm run lint` exit 0
- [ ] Sonda: `grep -n "E9" scripts/probe-copilot-titulo-runtime.js` → presente; roteiro parte A reescrita

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Schema + projeção + action + type (§2, §4.2) | `db/schema.cds`, `srv/ai-service.cds` |
| 2 | Operação, prompts, erro tipado (§4.4–4.6) | `model-policy.js`, `srv/ai/prompts/*`, `errors.js`, `_i18n/*`, `00_Contrato_de_Erro.md` |
| 3 | Service: `prepareBranch`, `chat` com bifurcação, bloco herdado em todo turno (§4.3) | `srv/ai-service.js` |
| 4 | Testes TC-BRC-1..10 + mutações (M-BRC-1: remover a regra do v2 → n/a estático; M-BRC-2: não pseudonimizar o resumo → TC-BRC-5; M-BRC-3: aceitar `branchOf` de outro dono → TC-BRC-3; M-BRC-4: gravar sem teto → TC-BRC-6; M-BRC-5: não reapresentar o bloco no 2º turno → TC-BRC-5) | `test/lib/test-ia-conversa.js`, `test/integration/test-ai-chat-surface.js` |
| 5 | Docs de API, OpenAPI, requests, parâmetros (§4.7) | `docs/api/*`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 6 | Shell: `Api.prepareBranch`; view (seletores na barra, botão Bifurcar, cartão herdado, cabeçalho limpo); controller (`onBranchConversation`, `onSend` com `branchOf`/`branchContext`, `_loadTranscript` com o cartão); i18n; css (§9) | `apps/ctx-copilot/webapp/*` |
| 7 | Bancada do shell: `TC-OUT-*` reescritos como `TC-BRC-UI-*`; `CP4` mantido; mutações | `tools/test-verbos-runtime.js` |
| 8 | Rebuild `dist/` + `.mtar`; `npm run lint` nos dois repos | — |
| 9 | Deploy dos dois MTAs; sonda E1–E9; roteiro parte A reescrita; validação em tela pelo operador | `scripts/`, `docs/work/anexos/…/roteiro-sessao-de-tela.md` |
| 10 | Registries de dívida; nota de fecho; PLAN anterior atualizado (parte (1) substituída) | `docs/` |

---

## 9. Frontend — app UI5 (`ctx-copilot`)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — app existente `apps/ctx-copilot` (freestyle; standalone + Work Zone) |
| **Justificativa** | é a única tela de conversa; bifurcar é ação da conversa aberta |
| **Serviços consumidos** | `AiAssistService`: `prepareBranch` (nova), `chat` (parâmetros novos), `AiConversations` (campos novos), `listSystemTypes`? não — os seletores continuam lendo `Systems`/`Sources` como hoje |
| **Roles** | as do app; `AI.Read` para tudo (gating `canUseAi` inalterado) |
| **App de referência** | o próprio `ctx-copilot` (`OverflowToolbar` do composer, `_turnoHistorico` para o cartão) |

### 9.2 Escopo do app

Faz: botão **Bifurcar conversa** (habilitado com `hasTurns`); cartão **Contexto herdado** no topo do transcript (título da origem, resumo, `generated` como nota "resumo gerado"/"trecho literal"), colapsável; seletores **Sistema** e **Fonte de dados** na barra de envio, com dica quando desabilitados; cabeçalho só com título, subtítulo do ambiente, Desempenho e Ajuda. **Fora de escopo:** editar o resumo antes de enviar — fica para depois da sonda desta frente; mudar o escopo de conversa aberta — descartado (ADR-0038 r.1).

### 9.3 Integração com backend

| Recurso | Tipo | Uso |
|---|---|---|
| `prepareBranch` | action | `onBranchConversation`: `Api.prepareBranch({ conversation })` → cartão + seletores + rascunho |
| `chat` | action | `onSend`: sem `conversation`, se `ui>/chat/branch` existe, envia `branchOf` e `branchContext` |
| `AiConversations` | entidade | `_loadTranscript`: lê `branchOfTitle`, `branchContext` para reconstruir o cartão ao reabrir |

### 9.4 UX

```
┌ Sistemas configurados no ambiente                      [📊] [?] ┐   ← título + ações (cabeçalho limpo)
│ Ambiente: Sistema IAS · Fonte IAS_Audit_Log_Service            │   ← subtítulo (ex-snappedContent)
├─────────────────────────────────────────────────────────────────┤
│ ▸ Contexto herdado da conversa «Sistemas configurados» (resumo  │   ← só em conversa bifurcada
│   gerado): o usuário investigava …; as respostas apontaram …;   │
│   ficou em aberto …                                              │
│ ┌ Você ────────────────────────────┐                             │
│ │ e aqui, quantos sistemas existem? │                             │
│ └──────────────────────────────────┘                             │
├─────────────────────────────────────────────────────────────────┤
│ [ pergunte sobre o ambiente…                                   ] │
│ Sistema [▾ IAS      ] Fonte de dados [▾ Todos ] [⑂ Bifurcar]      1.234 restantes  [➤] │
└─────────────────────────────────────────────────────────────────┘
```

Seletores desabilitados após o 1º turno com `tooltip` "O ambiente desta conversa é fixo. Para outro ambiente, bifurque a conversa." Em tela estreita os seletores vão ao overflow da barra; Enviar nunca.

### 9.5 Fluxo inicial do usuário

Inalterado até a conversa aberta. Bifurcar: `Api.prepareBranch` (busy no botão) → `onNewConversation` → `ui>/chat/branch = { of, ofTitle, context, generated }` → seletores = `scope` do preview → rascunho = última pergunta → foco no seletor de Sistema. Enviar: `onSend` inclui `branchOf`/`branchContext` e, no sucesso, `_applyTurn` mantém o cartão. Reabrir conversa bifurcada: `_loadTranscript` monta o cartão a partir de `branchOfTitle`/`branchContext` (origem excluída → "(conversa de origem excluída)").

### 9.6 Regras de negócio e permissões por role

| Situação | Comportamento na UI | Quem barra |
|---|---|---|
| Sem `AI.Read` | botão Bifurcar escondido com o resto | backend 403 |
| Conversa sem turno | botão desabilitado | handler recusa também |
| `prepareBranch` falha (rede) | erro verbatim; nada muda na tela | — |
| `branchContext` acima do teto | impossível pela tela (o servidor capa o preview) | backend 400 `ai_branch_context_too_long` |

### 9.7 Arquivos e integração no shell

Modificar: `view/Copilot.view.xml` (cabeçalho, barra de envio, cartão), `controller/Copilot.controller.js` (`onBranchConversation` substitui `onAskElsewhere`; `onSend`; `_loadTranscript`; `_applyTurn`), `service/Api.js` (`prepareBranch`), `i18n/i18n.properties` + `i18n_en.properties` (`scopeSystem=Sistema`, `scopeSource=Fonte de dados`, `btnBranch`, `branchCardTitle`, `branchGenerated`, `branchLiteral`, `branchSourceDeleted`, `scopeFrozenTooltip`; remover `linkAskElsewhere`, `msgScopeFrozen`), `css/style.css` (cartão). Sem manifest/rota/tile novos. **Pipeline:** rebuild do `dist/` obrigatório.

### 9.8 Verificação do frontend

- [x] técnico: `grep -c "btnBranch\|branchCard" view/Copilot.view.xml` → ≥ 2; `check-i18n`, `check-view-integrity`, `check-ux` verdes — confirmado na ETAPA 6, com os três checks verdes
- [x] integração: `dist/` reconstruído e deployado; `prepareBranch` respondendo no navegador — shell no ar às 06:05:28Z de 2026-09-10; o `POST prepareBranch` apareceu na aba Rede no A2
- [x] funcional: elos 1–7 da §5.2 pelo roteiro de tela — A1 a A4 e A7 aprovados pelo operador, E4b, E4c, E9a e E9b pela sonda; o elo 7 estrito, que é do título, ficou em `DT-CTX-AI-TITULO-LATENCIA-AB-01`

### 9.9 Nota de fecho (2026-09-10)

**Aprovado, executado, deployado e validado no mesmo dia, e é por isso que o par fecha.** O operador aprovou os quatro elos de tela da bifurcação: o botão só liga com turno (A1); o cartão herdado aparece antes da primeira pergunta, com a última pergunta no rascunho e o ambiente da origem destravado (A2); o envio sai como conversa nova, com `branchOf` e com `branchContext` igual ao texto do cartão (A3); e o cartão volta ao reabrir a conversa (A4). A sonda confirmou no banco que a nova aponta para a origem e guarda o texto herdado, que a origem ficou intacta, e que o preparo pagou exatamente uma geração `copilot.branch` (E9a, E9b e E4c).

**Dois achados de severidade alta saíram antes do deploy.** (i) A aresta `branchOf` nasceu sem classificação no mapa de integridade, e quem acusou foi o guard dirigido pelo CSN (TC-GRD-13): a §2 executada ao pé da letra deixaria um ponteiro pendurado a cada exclusão da origem. A decisão virou `ANULA`, nos dois caminhos que apagam conversa. (ii) O esboço do clique em Bifurcar encadeava o `then` fora do `_withBusy`, que resolve vazio e engole o erro: a tela viraria conversa nova sem resumo, justamente o que o operador tinha recusado. TC-BRC-UI-2 prova hoje que um preparo que falha não muda a tela.

**Nenhuma DT nova sai desta frente.** A medição estrita de latência do título pertence ao par do título e ficou represada até o gate final.
