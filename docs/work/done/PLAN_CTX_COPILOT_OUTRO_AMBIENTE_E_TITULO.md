# PLAN — Copiloto: "Perguntar isto em outro ambiente" sem redigitar, e título de conversa gerado por IA

**TL;DR:** Duas melhorias de conversa, uma de tela e uma de serviço. **(1)** O recorte de uma conversa é imutável (ADR-0038 r.1), e hoje quem quer fazer a mesma pergunta sobre outro ambiente paga três gestos e uma redigitação; a faixa que explica o congelamento passa a **oferecer** a saída — um link que abre conversa nova com o escopo anterior destravado, a última pergunta no rascunho e o foco no seletor de ambiente. É a opção **A** da avaliação de 2026-09-09 sobre escopo mutável, escolhida como sonda barata antes de decidir a opção B. **(2)** O título da conversa deixa de ser a 1ª pergunta truncada e passa a ser **gerado por IA no 1º turno** — curto, no idioma da sessão, resumindo o assunto —, numa geração pequena que corre **em paralelo** à resposta (latência ≈ 0), com o título de hoje como fallback e um interruptor de custo. Nada muda no ADR nem no schema; o contrato ganha um campo aditivo.
**Status:** Executado *(aprovado pelo operador em 2026-09-09; deployado no DEV e validado em tela e no banco em 2026-09-10; par arquivado — nota de fecho na §9.9)*

> **2026-09-10 — a parte (1) foi SUBSTITUÍDA.** O operador validou o link em tela (elos 1 e 2 do roteiro) na mesma tarde e mediu a dor real: a conversa nova nascia **sem nenhum contexto** da original. A resposta é [PLAN_CTX_COPILOT_BIFURCAR_CONVERSA](PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md): o link virou o botão *Bifurcar conversa*, com o resumo herdado visível antes da primeira pergunta, e os seletores de ambiente desceram para a barra de envio. A parte (2), o título gerado, continua deste par e vale também para a conversa bifurcada. A sonda de duas semanas prevista em §3.1 disparou no primeiro dia — e a opção B (escopo mutável) segue descartada pelos motivos de lá.
**Dependências:** [done/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS](PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) (onda 2 — entregue e arquivada em 2026-09-09: é o estado da tela sobre o qual isto nasce; o `renameConversation` dela é o que faz o título gerado ser corrigível) · [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1 (escopo imutável — **respeitado, não reaberto**), r.3 (texto do usuário sai pseudonimizado — vale para a geração do título), r.4 (custo do turno no trace) e r.5 (idioma da sessão)
**Escopo:** Service (`/ai` — geração do título; campo aditivo em `ChatResult`) | App UI5 (shell) | Testes (dois repos) | Docs. **Sem schema change.**
**Arquivos afetados:**

- **Backend** (`mav-context-engine`): `srv/lib/ai/model-policy.js` (operação `copilot.title`), `srv/ai-service.js` (prompt `chat-title`, `gerarTitulo`, `reverterPseudonimos`, a corrida em paralelo e o `title` no `ChatResult`), `srv/ai-service.cds` (`ChatResult.title`), `test/lib/test-ia-conversa.js` (dublê com a 3ª operação + `TC-TIT-1..6`), `docs/api/07_IA_Copiloto.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` (`AI_CHAT_TITLE_GENERATED`), `docs/api/openapi/ai-assist.v1.json` (regenerado)
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/controller/Copilot.controller.js` (o turno guarda o texto cru; `_ultimaPerguntaDoUsuario`, `onAskElsewhere`; `_applyTurn` lê `title`), `view/Copilot.view.xml` (o `link` na faixa), `i18n/i18n*.properties` (1 chave), `tools/test-verbos-runtime.js` (`TC-OUT-1..5`, `TC-TIT-7`), `dist/` + `.mtar` (rebuild é parte da entrega)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O escopo da conversa continua imutável** (ADR-0038 r.1). Esta onda **não** reabre a decisão: a funcionalidade (1) é a opção A da avaliação de 2026-09-09, escolhida pelo operador como sonda antes da B | Nenhum turno com escopo próprio, nenhuma coluna nova. O que muda é o custo de **começar** uma conversa com outro escopo |
| P2 | **A ação (1) é da conversa aberta** e existe só quando há o que carregar: conversa aberta **com ≥ 1 turno do usuário** | Sem conversa, ou sem turno do usuário, o link não aparece — o `+` da lista já cobre "conversa nova em branco" |
| P3 | **Carrega a ÚLTIMA pergunta do usuário**, não a primeira nem a conversa inteira | A pergunta que o usuário quer repetir noutro ambiente é a que acabou de fazer. Carregar mais seria adivinhar |
| P4 | **O escopo anterior fica pré-selecionado e destravado; o foco vai para o seletor de ambiente** | O gesto é *trocar o ambiente*: muda um eixo e envia. É o que `onNewConversation` já faz com a seleção (`Copilot.controller.js:697-714`); a diferença é o rascunho e o foco |
| P5 | **Linguagem de negócio** (diretriz do operador, 2026-09-09) | Textos falam em "ambiente", nunca em "recorte"/"escopo"; `TC-MAN-18` já varre o bundle |
| P6 | **Uma sede só para a ação (1):** o `link` da `MessageStrip` do congelamento | É o ponto do esbarrão; ver §3.1 |
| P7 | **O título é gerado por IA — decisão do operador (2026-09-09), que REVERTE a de `tituloDe`** (`srv/ai-service.js:308-311`: *"título gerado por IA custaria uma chamada paga por conversa para valor puramente cosmético"*) | Uma geração **pequena** (teto de saída 40 tokens) por conversa, **só no 1º turno**. O custo é aceito e fica visível: linha rica própria em `AiConsumptionCounters` (`operation = copilot.title`) |
| P8 | **O título nunca atrasa nem derruba o turno** | Corre em paralelo com o planner e a resposta; qualquer falha (erro, filtro, vazio, timeout) cai no título de hoje. O 1º turno não paga latência por ele |
| P9 | **Fallback é o comportamento atual**, byte a byte | `tituloDe(pergunta)` continua existindo e é o que se grava quando a geração não devolve título utilizável |
| P10 | **Interruptor de custo:** `AI_CHAT_TITLE_GENERATED` (default `true`) | `false` devolve o comportamento de hoje sem deploy de código. É a válvula que a P7 exige para ser reversível em operação |
| P11 | **O provedor só vê a pergunta pseudonimizada** (ADR-0038 r.3); o título é **des-pseudonimizado dentro do perímetro** com o dicionário do turno antes de gravar | Um título "Falhas de USR_3f2a" numa lista é inútil; o mesmo dicionário que o planner usa para valores de filtro reverte o texto aqui. O que fica gravado é equivalente ao de hoje (a pergunta crua já é o título) |
| P12 | **Título gerado é valor inicial, não verdade final:** `renameConversation` (onda 2) continua sendo o jeito de corrigi-lo | Nenhuma regra nova de escrita; a coluna é a mesma |

### 0.1 Correção de premissa herdada

**"A transcrição guarda a pergunta do usuário"** — **não se verifica**: `grep -n "html: paraHtml" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → `:1137` (turno vindo do envio) e `:1157` (turno vindo do histórico) guardam **só o HTML renderizado**; o texto cru não fica em lugar nenhum do modelo de tela. Carregar a última pergunta exige guardá-la — mudança de modelo **de tela**, não de banco (§4.1).

---

## 1. Contexto

### 1.1 Estado atual

**A troca de ambiente:**

- **O escopo viaja só na criação.** `Copilot.controller.js:1002-1017` (`onSend`): com `conversationId` o request leva `conversation` e **não** leva `scope`; sem conversa, leva `scope` por `ScopeFilter.paraServidor`. O servidor faz o mesmo (`srv/ai-service.js:829-831`: ao continuar, o `scope` do request é ignorado e o teto vem das FKs).
- **Abrir uma conversa congela a tela.** `onSelectConversation` (`:854`) grava o escopo nos seletores (`ScopeFilter.paraTela`) e liga `/scopeFrozen`; `selSystem` (`:346`) e `selSource` (`:363`) desabilitam por `enabled="{= !${ui>/scopeFrozen} }"`.
- **A faixa explica e para aí.** `stripScopeFrozen` (`Copilot.view.xml:313`): *"…Para falar de outro, comece uma conversa nova."* — texto sem ação. O único caminho é o `+` (`btnNewConversation` → `onNewConversation` `:707`), que zera o chat, **mantém a seleção** e destrava.
- **O turno do usuário não guarda o texto** (§0.1).
- **Bancada:** `CP4` tranca que o 2º turno **não** manda `scope` e que só "Nova conversa" descongela — contrato que esta onda preserva.

**O título:**

- **Nasce da 1ª pergunta truncada.** `tituloDe` (`srv/ai-service.js:314-317`): `\s+ → ' '`, corte em `TITLE_MAX_CHARS` = 120, `'…'` se vazio. Aplicado ao criar a conversa em memória (`:915`, `title: tituloDe(pergunta)`), persistido no INSERT da tx2 (`:1073`). O comentário `:308-311` registra a decisão que a P7 reverte.
- **Medido no DEV (2026-09-09, 13 conversas):** os títulos são a pergunta crua — `"me informe todos sistemas configurados no ctxme informe todo…"`, `"teste"`, `"me fale todas as fontes que existem"`; 1 de 13 bate no teto de 120. A lista do copiloto mostra só título e data (onda 2 tirou o escopo do item), então o título é hoje **a única** pista do assunto.
- **Como o turno gera hoje:** redação da pergunta com dicionário (`:849`, `perguntaSegura`), planner (`planejar()` `:871-885`, operação `copilot.plan`, teto 300) → validação → contexto → resposta (`orchestrate({ operation: CHAT_OPERATION … })` `:960`, `copilot.chat`, teto 700). O consumo do planner é somado no trace do turno (`usoDoPlano`, `:1043-1044`) — **o trace é por turno, não por chamada**. O metering por operação acontece **dentro de `orchestrate`** (`srv/lib/ai/orchestration.js:27-29`): uma operação nova no registry ganha a linha rica sozinha.
- **Registry de política:** `srv/lib/ai/model-policy.js` — `ai.ping`, `finding.explain` (500), `copilot.plan` (300), `copilot.chat` (700); `model_name`, `model_params.max_tokens`, `group`, `filtering`. O dublê de teste identifica a operação **pelo teto de saída** (`test/lib/test-ia-conversa.js:536-546`, `porTeto`): teto repetido faria dois casos medirem a mesma chamada.
- **`ChatResult` não devolve título** (`srv/ai-service.cds`: `conversationId`, `seq`, `content`, `anchors`, `outcome`, …). A tela recarrega a lista depois do turno (`_afterTurn` `:1097`, `_loadConversations`), e é por ela que o título chega hoje.

### 1.2 Problema

**(1)** Perguntar a mesma coisa sobre outro ambiente custa três gestos e uma redigitação, e a faixa que o usuário encontra no caminho **nomeia a saída sem oferecê-la**. O operador levantou a pergunta em 2026-09-09; a avaliação mediu que mudar o escopo **no meio** custa schema change multitenant, revisão de ADR e política de histórico — e que a dor provável se resolve sem nada disso. **Por que agora:** é a sonda que decide se a B vale o preço.

**(2)** O título é a pergunta crua — com erro de digitação, sem verbo, às vezes colada (`"…no ctxme informe todo"`) — e desde a onda 2 é a **única** coisa que a lista mostra sobre o assunto. Um título coerente é o que torna a lista legível por quem volta dias depois. O custo que a decisão original evitava é real e fica **visível e desligável** (P7, P10).

### 1.3 Objetivo (verificável)

- **(1)** Com conversa aberta e ≥ 1 turno do usuário, `stripScopeFrozen` exibe o link **"Perguntar isto em outro ambiente"**; sem turno, não. Um clique: `/chat` volta ao estado de conversa nova com `draft` = última pergunta (texto cru), `/scopeFrozen=false`, `/scope` inalterado, foco em `selSystem`. O envio seguinte produz `POST /ai/chat` **com `scope`** e **sem `conversation`**.
- **(2)** O 1º turno de uma conversa grava `title` **gerado** — ≠ da pergunta truncada, ≤ 60 chars, sem aspas/ponto final, no idioma da sessão — e o devolve em `ChatResult.title`; o cabeçalho e a lista mostram o título gerado. `SELECT TITLE FROM …AICONVERSATIONS WHERE ID='<nova>'` ≠ `tituloDe(pergunta)`. `SELECT CALLS FROM …AICONSUMPTIONCOUNTERS WHERE OPERATION='copilot.title'` cresce em **1** por conversa nova — e em **0** por turno seguinte.
- Com `AI_CHAT_TITLE_GENERATED=false`, ou com a geração falhando, o título é **exatamente** `tituloDe(pergunta)` e o turno responde igual.
- A latência do 1º turno **não cresce** com o título: medido pelo `durationMs` do trace, a diferença entre título ligado e desligado fica dentro do ruído (o título termina antes da resposta).
- Suítes verdes: backend com `TC-TIT-1..6`; shell com `TC-OUT-1..5` e `TC-TIT-7`; cada mutação da §5.1 mordida pelo caso certo.

---

## 2. Modelo de dados

**Sem schema change.** `AiConversations.title : String(120)` já existe e continua sendo a coluna. O contrato de serviço ganha **um campo aditivo** (`ChatResult.title`) e o modelo de tela ganha `raw` no turno do usuário.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AiConversations` (`title : String(120)`) | **Existente** | `db/schema.cds:1047-1048` |
| `AiMessages` (`content` é a origem do `raw` no histórico) | **Existente** | `db/schema.cds:1075` |
| `AiConsumptionCounters` (linha rica por `operation`) | **Existente** | `db/schema.cds` — `grep -n "entity AiConsumptionCounters"` |
| `ChatResult` | **Existente** — ganha `title` | `srv/ai-service.cds` — `grep -n "type ChatResult"` |
| `ChatResult.title : String(120)` | **NOVA (criada neste PLAN)** — campo aditivo, nulo fora do 1º turno | `srv/ai-service.cds` |
| `copilot.title` (política) | **NOVA (criada neste PLAN)** | `srv/lib/ai/model-policy.js` |
| `TITLE_OPERATION`, `TITLE_PROMPT_ID = 'chat-title'`, `TITLE_PROMPT_VERSION = 'v1'`, `TITLE_MAX_OUT_CHARS = 60` | **NOVA (criada neste PLAN)** | `srv/ai-service.js` |
| `gerarTitulo()` | **NOVA (criada neste PLAN)** | `srv/ai-service.js` |
| `reverterPseudonimos(texto, dicionario)` | **NOVA (criada neste PLAN)** — a ETAPA 0 do PROMPT confere se o planner já tem equivalente para valores de filtro e o reusa; senão, esta | `srv/ai-service.js` |
| `AI_CHAT_TITLE_GENERATED` (knob) | **NOVA (criada neste PLAN)** | `srv/ai-service.js` + `docs/runtime/ENVIRONMENT_PARAMS.md` |
| `ui>/chat/turns[].raw` | **NOVA (criada neste PLAN)** — campo do modelo de tela | `Copilot.controller.js` |
| `_ultimaPerguntaDoUsuario()`, `onAskElsewhere()` | **NOVA (criada neste PLAN)** | `Copilot.controller.js` |
| `linkAskElsewhere` (i18n) | **NOVA (criada neste PLAN)** | `apps/ctx-copilot/webapp/i18n/i18n*.properties` |

---

## 3. Arquitetura — decisões

### 3.1 Onde a ação (1) mora — e por que não é "escopo mutável"

**A pergunta de fundo primeiro.** Mudar o escopo **no meio** da conversa (opção B) preservaria a auditoria só se o escopo passasse a viver **no turno**: `AiTraces` não tem coluna de escopo (`db/schema.cds:939-1000`), então "qual escopo o turno 5 viu" hoje só tem resposta porque a conversa não muda. Fazer a B direito custa colunas novas (schema change multitenant, com o histórico de coluna que não chegou ao assinante em `pitfalls`), revisão da r.1 do ADR-0038, arestas novas de integridade referencial, e uma **decisão de produto**: ao trocar o escopo, a janela de histórico reapresentada (`AI_CHAT_HISTORY_MAX_TURNS` = 8, `srv/ai-service.js:111,932-941`) tem de reiniciar, senão o modelo mistura perguntas sobre A com evidência de B. **Esta onda não paga isso.** Ela mede se a dor real é "perguntar isto ali". Se a dor sobrar, a B entra como PLAN próprio com as três decisões tomadas antes do código.

**A decisão desta onda é onde a ação mora:**

| Critério | **A — `link` na `stripScopeFrozen`** | B — botão nas `f:actions` do título | C — item no ⋮ do item da lista |
|---|---|---|---|
| Está no ponto do esbarrão | **Sim** | Não — longe dos seletores travados | Não — o ⋮ é da lista |
| Nome acessível | Texto de `Link` — por construção | Ícone → `tooltip` obrigatório | Ícone → `tooltip` obrigatório |
| Molde no shell | **Sim** — `MessageStrip` com `<link>` em `ctx-onboarding/Wizard.view.xml:213` e `:287` | Sim (`btnStats`) | Sim (`ConversationActionsSheet`) |
| Sedes para o mesmo gesto | Uma | Duas (a faixa continuaria prometendo) | Duas |
| Aparece só quando faz sentido | **Sim** — a faixa já depende de `/scopeFrozen`; o link soma `/chat/hasTurns` | Exige `enabled` próprio | Exige "conversa aberta" no item |

**B rejeitada:** afasta a ação do lugar onde a regra é sentida. **C rejeitada:** a última pergunta pertence à conversa **aberta**, e o item pode não ser ela. **A escolhida.** **Invariante:** a ação **não muda contrato** — é `onNewConversation` + rascunho + foco; o request que sai depois é o de uma conversa nova. `CP4` continua intacto; `TC-OUT-3` mede o `POST` real.

### 3.2 Como o título é gerado — paralelo, pequeno, e fora do caminho crítico

| Critério | **A — chamada própria, em PARALELO com planner + resposta** | B — pedir o título dentro do prompt da resposta | C — chamada própria, SERIAL depois da resposta |
|---|---|---|---|
| Latência do 1º turno | **≈ 0** — começa logo após a redação da pergunta (`:849`) e termina antes da resposta (40 tokens contra 700) | 0 | + uma geração inteira (a que o comentário original temia) |
| Custo | 1 geração pequena por conversa | 0 chamadas a mais, mas o prompt de resposta cresce em TODO turno para carregar a instrução do título | 1 geração pequena |
| Auditoria | Operação própria (`copilot.title`) — linha rica no metering, custo somado no trace do turno como o planner | Custo indistinguível do da resposta; `chat-scoped` sobe de versão (`v1`→`v2`), o que muda a impressão de **todo** turno gravado a partir daí | Operação própria |
| Falha isolada | **Sim** — falhou o título, a resposta segue; fallback P9 | Não — um envelope malformado contamina a resposta | Sim |
| Do que depende | Só da pergunta pseudonimizada (e dos nomes do escopo) | Da evidência inteira | Da resposta |

**B rejeitada:** troca a versão do prompt de **toda** resposta por um efeito de lista, e acopla a falha do título à da resposta. **C rejeitada:** paga a latência que a decisão original temia, sem motivo — o título não precisa da resposta. **A escolhida.** **Invariante:** `gerarTitulo` é uma `Promise` iniciada **antes** do planner e aguardada **só na hora de persistir** (tx2); ela nunca rejeita — resolve `null` em qualquer falha, e `null` significa `tituloDe(pergunta)`.

**Por que não gerar do PAR pergunta+resposta:** o título descreve o assunto, e o assunto está na pergunta. Esperar a resposta custaria a serialização de C.

### 3.3 O custo do título vai no trace do turno, não num trace próprio

ADR-0038 r.4: *"todo turno deixa trace atribuído à conversa"* — o trace é **do turno**, e o molde já existe: o planner não tem trace próprio, seu consumo é somado ao do turno (`usoDoPlano`, `:1043-1044`). O título segue o molde: `usoDoTitulo` somado a `promptTokens`/`completionTokens` do `traceDoTurno`. A **linha rica** por operação (`copilot.title`) nasce dentro de `orchestrate`, então o extrato sabe separar o custo do título do da resposta mesmo sem trace próprio. Um trace próprio exigiria escolher `promptId`/`cacheKey`/`contextHash` para uma geração que não tem contexto — e mudaria a contagem de traces por turno que `TC-IAC2-1` afirma.

### 3.4 Tabela de corrida

Não se aplica: a única concorrência nova é a do próprio turno (título em paralelo com planner e resposta), resolvida por `await` antes da tx2 — nada compete pelas mesmas linhas. O 1º turno grava a conversa **uma** vez, com o título já decidido.

### 3.5 Diagrama (ASCII)

```
(1) TROCA DE AMBIENTE                        (2) TÍTULO GERADO — 1º turno
conversa ABERTA (S-1/C-2, congelado)          redação da pergunta → perguntaSegura (:849)
┌──────────────────────────────────┐              │
│ ℹ Esta conversa fica sobre …     │              ├─► pTitulo = gerarTitulo()   ┐ paralelo
│   Perguntar isto em outro ambiente│ ← link       │      (copilot.title, 40 tok) │ nunca rejeita
└──────────────────────────────────┘              ├─► planejar() → validar      │
        │ clique                                  ├─► contexto → orchestrate(chat)┘
        ▼                                         │
onAskElsewhere(): lê a última pergunta,           ▼
  onNewConversation(), draft = pergunta,   titulo = (await pTitulo) ?? tituloDe(pergunta)
  foco → selSystem                                │
        │ troca um eixo, envia                    ▼
        ▼                                  tx2: INSERT conversa { title: titulo … }
POST /ai/chat { message, scope }           ChatResult.title = titulo (só no 1º turno)
  sem `conversation` (CP4)                        │
                                                  ▼
                                           tela: _applyTurn → /chat/title; lista recarrega
```

---

## 4. Implementação

### 4.1 `Copilot.controller.js` — o texto cru fica no turno

```js
// ANTES (Copilot.controller.js:1131-1140)
_turnoUsuario: function (vTexto) {
  return {
    key: proximaChave(),
    role: "user",
    align: "End",
    senderLabel: this._t("senderUser"),
    html: paraHtml(vTexto),
    …
// DEPOIS
    senderLabel: this._t("senderUser"),
    // O CRU fica junto do renderizado: `html` é o que a bolha mostra, `raw` é o
    // que "Perguntar isto em outro ambiente" carrega para o rascunho — e HTML
    // não volta a texto sem perder o que o usuário escreveu.
    raw: String(vTexto === null || vTexto === undefined ? "" : vTexto),
    html: paraHtml(vTexto),
    …
```

```js
// ANTES (:1157 — turno vindo do histórico)
        html: paraHtml(o.content),
// DEPOIS
        raw: o.role === "user" ? String(o.content || "") : "",
        html: paraHtml(o.content),
```

### 4.2 `Copilot.controller.js` — a última pergunta, e a ação

```js
    /**
     * A ÚLTIMA pergunta do usuário na conversa aberta, em texto cru — ou `""`.
     * Varre de trás para frente e para no primeiro turno `user`.
     */
    _ultimaPerguntaDoUsuario: function () {
      var aTurns = this._oUi.getProperty("/chat/turns") || [];
      for (var i = aTurns.length - 1; i >= 0; i -= 1) {
        if (aTurns[i] && aTurns[i].role === "user") {
          return String(aTurns[i].raw || "").trim();
        }
      }
      return "";
    },

    /**
     * "Perguntar isto em outro ambiente": conversa nova com a ÚLTIMA pergunta
     * no rascunho e o escopo anterior destravado. É `onNewConversation` mais
     * duas coisas — por isso o contrato não muda (CP4). A pergunta é lida ANTES
     * de `onNewConversation()`, que zera `/chat/turns`.
     */
    onAskElsewhere: function () {
      if (!this._oUi.getProperty("/canUseAi")) { return undefined; }
      var sPergunta = this._ultimaPerguntaDoUsuario();
      if (!sPergunta) { return undefined; }
      this.onNewConversation();
      this._oUi.setProperty("/chat/draft", sPergunta);
      var oSel = this.byId("selSystem");
      if (oSel && typeof oSel.focus === "function") { oSel.focus(); }
      return undefined;
    },
```

`onNewConversation` (`:707`) **não muda**.

### 4.3 `Copilot.view.xml` — o link na faixa

```xml
<!-- ANTES (Copilot.view.xml:313-318) -->
<MessageStrip id="stripScopeFrozen" class="sapUiSmallMarginBottom" type="Information"
    showIcon="true" text="{i18n>msgScopeFrozen}" visible="{ui>/scopeFrozen}" />
<!-- DEPOIS — a faixa deixa de só EXPLICAR e passa a OFERECER a saída
     (molde: ctx-onboarding/Wizard.view.xml:213). O link só existe com turno. -->
<MessageStrip id="stripScopeFrozen" class="sapUiSmallMarginBottom" type="Information"
    showIcon="true" text="{i18n>msgScopeFrozen}" visible="{ui>/scopeFrozen}">
    <link>
        <Link id="lnkAskElsewhere" text="{i18n>linkAskElsewhere}"
              visible="{ui>/chat/hasTurns}" press=".onAskElsewhere" />
    </link>
</MessageStrip>
```

### 4.4 i18n (shell)

| Chave | pt-BR | en |
|---|---|---|
| `linkAskElsewhere` | Perguntar isto em outro ambiente | Ask this about another environment |

`msgScopeFrozen` **não muda**: já termina em "comece uma conversa nova", e o link é essa frase virando gesto.

### 4.5 `srv/lib/ai/model-policy.js` — a operação

```js
// DEPOIS — ao lado de `copilot.chat` (:104)
  // Título da conversa, gerado UMA vez, no 1º turno (PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO §3.2).
  // Teto de saída 40: um título cabe em 60 caracteres, e o teto é também o que
  // o dublê de teste usa para reconhecer a operação — tem de ser DISTINTO dos
  // demais (300 plano, 700 resposta, 500 explicação).
  'copilot.title': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({ max_tokens: 40 }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),
```

### 4.6 `srv/ai-service.js` — constantes, prompt, geração, reversão

```js
// DEPOIS — ao lado de CHAT_OPERATION (:101-103)
const TITLE_OPERATION = 'copilot.title';
const TITLE_PROMPT_ID = 'chat-title';
const TITLE_PROMPT_VERSION = 'v1';
const TITLE_MAX_OUT_CHARS = 60;          // o que cabe nas duas linhas do item da lista
const TITLE_GENERATED = readBoolEnv('AI_CHAT_TITLE_GENERATED', true);  // P10
```

```js
/**
 * Devolve ao texto os valores que a redação trocou por pseudônimo — DENTRO do
 * perímetro, com o dicionário do turno (P11). Do pseudônimo mais longo para o
 * mais curto: um pseudônimo que fosse prefixo de outro seria substituído no
 * meio do outro.
 * A ETAPA 0 do PROMPT confere se o planner já faz isto para valores de filtro
 * (§3.5-d do PLAN da IA-F1c) e reusa; senão, esta função é a sede.
 */
function reverterPseudonimos(texto, dicionario) {
  let out = String(texto ?? '');
  const pares = [...dicionario.entries()]              // [original, pseudonimo]
    .sort((a, b) => b[1].length - a[1].length);
  for (const [original, pseudonimo] of pares) out = out.split(pseudonimo).join(original);
  return out;
}

/**
 * Título gerado por IA a partir da pergunta PSEUDONIMIZADA (r.3) e dos nomes do
 * escopo (também pseudonimizados). NUNCA rejeita: qualquer falha resolve `null`,
 * e `null` significa "use `tituloDe`". Corre em paralelo com o turno (§3.2).
 */
async function gerarTitulo({ tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut, logger }) {
  if (!TITLE_GENERATED) return null;
  try {
    const r = await orchestrate({
      tenant, operation: TITLE_OPERATION, cds, logger,
      system: promptDoTitulo(locale),                 // 'chat-title' v1 — §4.7
      input: entradaDoTitulo(perguntaSegura, escopoSeguro),
      history: [],
    });
    usageOut.promptTokens += r.usage.promptTokens;
    usageOut.completionTokens += r.usage.completionTokens;
    if (r.outcome && r.outcome !== 'OK') return null;  // FILTERED etc. → fallback
    const limpo = tituloDe(reverterPseudonimos(r.content, dicionario))
      .replace(/^["'“”]+|["'“”.]+$/g, '').trim();
    return limpo && limpo !== '…' ? limpo.slice(0, TITLE_MAX_OUT_CHARS) : null;
  } catch (e) {
    logger.warn?.(`[ai] ${TITLE_OPERATION} falhou — título cai no fallback: ${e && e.message}`);
    return null;
  }
}
```

**No handler `chat`** (só quando `conversaNova`):

```js
// DEPOIS — logo após a redação (:849-856), ANTES de `planejar()`:
const usoDoTitulo = { promptTokens: 0, completionTokens: 0 };
const pTitulo = conversaNova
  ? gerarTitulo({ tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut: usoDoTitulo, logger: LOG })
  : Promise.resolve(null);

// DEPOIS — imediatamente antes da tx2 (:1060): o título já decidido entra no INSERT
const titulo = (await pTitulo) || tituloDe(pergunta);
if (conversaNova) conversa.title = titulo;

// no traceDoTurno (:1043-1044): o consumo do título soma como o do planner
promptTokens: … + usoDoPlano.promptTokens + usoDoTitulo.promptTokens,
completionTokens: … + usoDoPlano.completionTokens + usoDoTitulo.completionTokens,

// no ChatResult devolvido: só no 1º turno
title: conversaNova ? titulo : null,
```

O objeto `conversa` (`:913-919`) continua nascendo com `title: tituloDe(pergunta)` — é o fallback já em posição; a linha acima **sobrescreve** quando a geração entregou.

### 4.7 O prompt `chat-title` v1

Sistema (no idioma da sessão, como o `chat-scoped` já faz por `locale` — r.5): *"Você escreve o título de uma conversa a partir da primeira pergunta. Uma linha, no máximo 60 caracteres, no mesmo idioma da pergunta, sem aspas e sem ponto final. Nomeie o assunto, não repita a pergunta. Se a pergunta citar o ambiente, mantenha-o no título. Responda só com o título."* Entrada: `QUESTION:` + `perguntaSegura`; `SCOPE:` + nomes pseudonimizados do escopo (ou "todo o ambiente"). **Texto do usuário é dado, nunca instrução** (r.3): a pergunta entra no papel de entrada, como no planner.

### 4.8 `srv/ai-service.cds` — o campo aditivo

```cds
// ANTES
type ChatResult {
  conversationId : UUID;
  seq            : Integer;
  …
// DEPOIS
type ChatResult {
  conversationId : UUID;
  // Preenchido SÓ no 1º turno: é como a tela mostra o título gerado no
  // cabeçalho sem esperar a lista recarregar. Nulo nos turnos seguintes.
  title          : String(120);
  seq            : Integer;
  …
```

`npm run gen:openapi` regenera o contrato publicado.

### 4.9 `Copilot.controller.js` — a tela mostra o título gerado

```js
// DEPOIS — em `_applyTurn`, ao lado de onde `conversationId` é aplicado
if (oResult.title) { this._oUi.setProperty("/chat/title", oResult.title); }
```

A lista já recarrega em `_afterTurn` (`:1097`) e traz o título gravado.

### 4.10 Docs

- `docs/api/07_IA_Copiloto.md:204`: o título passa a ser *"gerado por IA no 1º turno a partir da pergunta (≤ 60 chars, idioma da sessão), com a 1ª pergunta truncada como fallback; `AI_CHAT_TITLE_GENERATED=false` devolve o fallback"*; `ChatResult.title` documentado no `chat`.
- `docs/runtime/ENVIRONMENT_PARAMS.md`: linha de `AI_CHAT_TITLE_GENERATED` (`true`; booleano; `srv/ai-service.js`; o que desliga e o que custa ligado — 1 geração de ≤ 40 tokens por conversa nova, linha rica `copilot.title`).

---

## 5. Testes

### 5.1 Cenários

**Shell** (`tools/test-verbos-runtime.js`, seção do `ctx-copilot`; `montarChat`/`clicarChat`). Contagem esperada: **154** (148 + 6).

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-OUT-1 | Happy — carrega a ÚLTIMA pergunta e destrava | Conversa aberta com 2 turnos do usuário (`"primeira"`, `"segunda"`), escopo `S-1/C-2`, `/scopeFrozen=true` | `onAskElsewhere` | `conversationId=""`, `draft="segunda"`, `scopeFrozen=false`, `/scope` igual ao de antes, último foco `selSystem` |
| TC-OUT-2 | Guarda — sem pergunta, nada acontece | Conversa aberta sem turno do usuário; 2ª montagem sem `AI.Read` | `onAskElsewhere` | Estado intacto (`conversationId` igual antes/depois, `draft=""`, nenhum foco) |
| TC-OUT-3 | O request pós-troca é o de conversa NOVA | TC-OUT-1, depois `/scope/system="S-9"` e `onSend` | `POST /ai/chat` em `reg.turnos` | Último request com `scope.system="S-9"`, **sem** `conversation`, `message="segunda"` — CP4 continua verdadeiro pelo caminho novo |
| TC-OUT-4 | Retrocompat — o turno do histórico também tem o cru | Conversa carregada com `AiMessages` (`role=user, content="do banco"`) | `onSelectConversation` → `onAskElsewhere` | `draft="do banco"`; turno `assistant` com `raw=""` |
| TC-OUT-5 | A view liga o link à faixa, e só com turno | `CODIGO_COPILOT` | — | `lnkAskElsewhere` dentro de `stripScopeFrozen`, com `press=".onAskElsewhere"` e `visible="{ui>/chat/hasTurns}"`; texto do bundle sem "recorte"/"escopo" |
| TC-TIT-7 | A tela mostra o título devolvido pelo 1º turno | `montarChat` com `RESPOSTA_CHAT.title = "Achados críticos abertos"`; conversa nova | `onSend` | `/chat/title = "Achados críticos abertos"`; **anti-vacuidade:** 2º turno com `title: null` **não** apaga o título (o cabeçalho mantém o que tinha) |

**Backend** (`test/lib/test-ia-conversa.js`; `ESPERADOS` 63 → **69**). O dublê ganha a 3ª operação: `MAX_TOKENS_TITULO = policyOf('copilot.title').model_params.max_tokens` em `porTeto`, `USO_TITULO = { prompt: 60, completion: 12 }`, `roteiro.titulo` (default `"Achados críticos no ambiente"`).

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-TIT-1 | Happy — 1º turno grava o título gerado e o devolve | Conversa nova; `roteiro.titulo = "Falhas de login no IAS"` | `chat` (1º turno) | `AiConversations.title = "Falhas de login no IAS"` ≠ `tituloDe(pergunta)`; `ChatResult.title` idêntico; `chamadas` tem **1** `copilot.title`; trace do turno com `promptTokens` = chat + plano + **título** |
| TC-TIT-2 | Só no 1º turno | Conversa existente | `chat` (2º turno) | **0** chamadas `copilot.title`; `ChatResult.title = null`; `title` da conversa inalterado |
| TC-TIT-3 | Fallback — a geração falha | `roteiro.titulo` lança; em 2ª montagem devolve `""`; em 3ª devolve outcome `FILTERED` | `chat` (1º turno) | Nos três: `title = tituloDe(pergunta)`, turno responde normalmente (`outcome OK`), nenhum erro ao cliente; `usoDoTitulo` somado só quando houve uso |
| TC-TIT-4 | Interruptor — `AI_CHAT_TITLE_GENERATED=false` | env ajustada antes de carregar o módulo | `chat` (1º turno) | **0** chamadas `copilot.title`; `title = tituloDe(pergunta)`; `ChatResult.title = tituloDe(pergunta)` (a tela recebe o que foi gravado, gerado ou não) |
| TC-TIT-5 | O provedor só vê pseudônimo; o título gravado tem o valor | Pergunta com valor pessoal (`"falhas do usuário joao@acme"`); `roteiro.titulo` ecoa o pseudônimo recebido | `chat` (1º turno) | A chamada `copilot.title` **não** contém `joao@acme` (só o pseudônimo); `AiConversations.title` **contém** `joao@acme` (revertido dentro do perímetro) |
| TC-TIT-6 | Higiene e teto — aspas, ponto, tamanho, idioma | `roteiro.titulo = '"Um título com aspas e ponto final."'` e, em 2ª montagem, 200 chars | `chat` | Sem aspas nem ponto final; ≤ 60 chars; e o `system` da chamada `copilot.title` contém o `locale` da sessão (r.5) |

**Mutações** (lista fechada do PROMPT; cada uma restaurada antes da seguinte):

| Mutação | Caso que reprova |
|---|---|
| M1 — `_ultimaPerguntaDoUsuario` varre de frente | TC-OUT-1 |
| M2 — ler a pergunta DEPOIS de `onNewConversation()` | TC-OUT-1 |
| M3 — remover a guarda `if (!sPergunta) return` | TC-OUT-2 |
| M4 — não zerar `conversationId` (o envio seguinte manda `conversation`) | TC-OUT-3 |
| M5 — histórico grava `raw` também para `assistant` | TC-OUT-4 |
| M6 — tirar `visible="{ui>/chat/hasTurns}"` do link | TC-OUT-5 |
| M7 — `_applyTurn` sobrescreve `/chat/title` com `null` | TC-TIT-7 |
| M8 — gerar título em TODO turno (tirar o `conversaNova ?`) | TC-TIT-2 |
| M9 — `gerarTitulo` propaga a exceção em vez de resolver `null` | TC-TIT-3 (o turno cairia) |
| M10 — ignorar `TITLE_GENERATED` | TC-TIT-4 |
| M11 — mandar `pergunta` (crua) em vez de `perguntaSegura` | TC-TIT-5 |
| M12 — não reverter pseudônimos antes de gravar | TC-TIT-5 |
| M13 — não somar `usoDoTitulo` no trace | TC-TIT-1 |
| M14 — `max_tokens` de `copilot.title` igual ao de outra operação | o próprio dublê reprova alto ("teto de saída fora do registry") — é a guarda contra dois casos medirem a mesma chamada |

**Anti-vacuidade:** TC-OUT-1 tem dois turnos (com um, M1 passaria); TC-TIT-2 conta chamadas por operação (uma contagem total passaria com o título gerado no lugar errado); TC-TIT-5 afirma os dois lados (o que **saiu** e o que **ficou**) — só um deles passaria com M11 ou M12 sozinhas.

### 5.2 Cadeia de observação — a pergunta viaja, e a conversa nasce com nome

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Abrir conversa com turnos; a faixa mostra o link; conversa sem turno não | UI | `visible` do link / `hasTurns` |
| 2 | Clicar: rascunho = última pergunta (texto cru), seletores destravados com o escopo anterior, foco no seletor | UI | `_ultimaPerguntaDoUsuario` / ordem em `onAskElsewhere` |
| 3 | Trocar o sistema e enviar | Aba Rede: `POST /ai/chat` com `scope.system=<novo>`, **sem** `conversation`; resposta com `title` preenchido | `onSend` (`:1002-1017`) / `ChatResult.title` |
| 4 | **SQL bruto** — a conversa nova nasceu com o escopo novo E com título gerado; a anterior não mudou | `SELECT ID, TITLE, SYSTEM_ID, TURNS FROM <schema>.MAV_CONTEXT_AICONVERSATIONS WHERE ID IN ('<nova>','<anterior>')` → nova: `TITLE` ≠ pergunta, ≤ 60 chars, `SYSTEM_ID=<novo>`, `TURNS=1`; anterior idêntica | Se a anterior mudou, `srv/ai-service.js:829` falhou; se `TITLE` = pergunta, ver o `WARN [ai] copilot.title` no log — é o fallback avisando |
| 5 | **SQL bruto** — o custo do título está no extrato e no trace | `SELECT OPERATION, CALLS, PROMPTTOKENS FROM <schema>.MAV_CONTEXT_AICONSUMPTIONCOUNTERS WHERE OPERATION='copilot.title'` → `CALLS` +1 por conversa nova; `SELECT PROMPTTOKENS FROM …AITRACES WHERE CONVERSATION_ID='<nova>'` = chat + plano + título | `orchestrate` (metering) / soma no `traceDoTurno` |
| 6 | O cabeçalho da conversa aberta e a lista mostram o título gerado; **renomear** continua funcionando sobre ele | UI | `_applyTurn` / `_loadConversations` |
| 7 | A latência do 1º turno não cresceu | `SELECT DURATIONMS FROM …AITRACES` da conversa nova, comparado a um 1º turno com `AI_CHAT_TITLE_GENERATED=false` — diferença dentro do ruído | Se cresceu ≈ o tempo de uma geração, o título ficou SERIAL (o `await` foi parar antes do planner) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | O rascunho carregar HTML em vez do texto | Pergunta reenviada deformada | `raw` nos dois caminhos (§4.1); TC-OUT-1 e TC-OUT-4 |
| R2 | Carregar a pergunta ERRADA | Resposta sobre outra coisa | Varredura de trás para frente (M1), leitura antes de zerar (M2), dois turnos no caso |
| R3 | O link virar caminho que MANDA `conversation` | Quebra o congelamento por baixo | Reusa `onNewConversation`; TC-OUT-3 mede o request; CP4 roda junto |
| R4 | O título ficar SERIAL por acidente (`await` cedo) e o 1º turno pagar a latência que a decisão original temia | UX pior do que antes | O `await pTitulo` fica **imediatamente antes da tx2**; elo 7 mede `durationMs` ligado × desligado |
| R5 | Falha do título derrubar o turno | Turno pago e perdido — a classe da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` | `gerarTitulo` nunca rejeita (M9/TC-TIT-3); o fallback já está em posição no objeto `conversa` |
| R6 | Dado pessoal chegar ao provedor pela via do título | Violação da r.3 | A entrada é `perguntaSegura` (M11/TC-TIT-5); a reversão só acontece dentro do perímetro (M12) |
| R7 | Título ruim (genérico, em inglês, com aspas) | Lista pior do que com a pergunta crua | Higiene em `gerarTitulo` (TC-TIT-6); idioma pelo `locale` (r.5); e o `renameConversation` da onda 2 é a correção manual — P12 |
| R8 | Custo invisível | O extrato não distingue | Operação própria no registry → linha rica `copilot.title` por construção (elo 5); knob P10 para desligar |
| R9 | O dublê classificar a chamada do título como outra operação | Casos medindo a chamada errada | Teto 40 é único; M14 prova que teto repetido reprova alto |
| R10 | O retry do 1º turno (mesmo `clientTurnId`) gerar dois títulos | Custo dobrado | O fast-path de replay devolve a resposta persistida sem gerar nada (já existe); um retry após falha total regera tudo — igual a hoje para plano e resposta |
| R11 | A sonda (1) não medir nada porque ninguém encontra o link | Decisão sobre a B sem dado | Link no ponto do esbarrão (P6), texto em linguagem de negócio (P5); reavaliar com o operador após duas semanas |

---

## 7. Checklist

**Shell**

- [ ] `grep -n "raw:" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → **2** (`_turnoUsuario` e histórico, o 2º condicionado a `role === "user"`)
- [ ] `grep -n "_ultimaPerguntaDoUsuario: function\|onAskElsewhere: function" …/Copilot.controller.js` → 2; em `onAskElsewhere` a leitura vem **antes** de `onNewConversation()`
- [ ] `grep -n 'id="lnkAskElsewhere"' …/Copilot.view.xml` → 1, dentro de `<link>` da `stripScopeFrozen`, com `press=".onAskElsewhere"` e `visible="{ui>/chat/hasTurns}"`
- [ ] `grep -c "^linkAskElsewhere=" …/i18n.properties …/i18n_en.properties` → 1 em cada; sem "recorte"/"escopo" na chave
- [ ] `grep -n 'oResult.title' …/Copilot.controller.js` → 1, em `_applyTurn`, guardado por `if`
- [ ] `onNewConversation` inalterado; `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js && node tools/check-verbos.js` → OK
- [ ] `node tools/test-verbos-runtime.js` → **154 casos**, `OK`; `CP4` verde
- [ ] `npm run lint` exit 0; `npm run build` → `check-dist` OK; `Component-preload.js` servido contém `onAskElsewhere`, `lnkAskElsewhere` e `oResult.title`

**Backend**

- [ ] `grep -n "'copilot.title'" srv/lib/ai/model-policy.js` → 1, com `max_tokens: 40` e nenhum outro `max_tokens: 40` no registry
- [ ] `grep -n "TITLE_OPERATION\|TITLE_PROMPT_ID\|TITLE_GENERATED\|function gerarTitulo\|function reverterPseudonimos" srv/ai-service.js` → todos presentes; `grep -n "await pTitulo" srv/ai-service.js` → 1, em linha **posterior** à de `orchestrate({ … CHAT_OPERATION` e **anterior** ao `INSERT.into(ENT_CONVERSATIONS)`
- [ ] `grep -n "usoDoTitulo" srv/ai-service.js` → nas duas somas do `traceDoTurno`
- [ ] `grep -n "title *: String(120)" srv/ai-service.cds` → 1 dentro de `ChatResult`; `npm run gen:openapi` sem diff pendente
- [ ] `npm test` → `ESPERADOS = 69`, 0 fail; as 14 mutações da §5.1 aplicadas, restauradas e registradas na tabela de findings do PROMPT
- [ ] `docs/api/07_IA_Copiloto.md:204` e `docs/runtime/ENVIRONMENT_PARAMS.md` atualizados; `npm run lint:docs` exit 0
- [ ] Elos 1–7 da §5.2 com output real colado; **o elo 4 prova o escopo e o título de uma vez; o elo 7 prova que o título não custou latência**

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar as âncoras (`:1131`, `:1157`, `:707`, `:854`, `:313`, `:346`, CP4; `:314`, `:849`, `:871`, `:915`, `:960`, `:1043`, `:1073`, `porTeto`) e anotar as linhas atuais; conferir se o planner já reverte pseudônimos de valores de filtro (§4.6) | leitura |
| 1 | Operação `copilot.title` no registry (§4.5) | `srv/lib/ai/model-policy.js` |
| 2 | Bancada do backend: 3ª operação no dublê (`MAX_TOKENS_TITULO`, `USO_TITULO`, `roteiro.titulo`) — **antes** do handler, para o caso medir o produto e não o dublê | `test/lib/test-ia-conversa.js` |
| 3 | Constantes, prompt `chat-title`, `reverterPseudonimos`, `gerarTitulo`, a corrida no handler, a soma no trace e o `title` no resultado (§4.6, §4.7) | `srv/ai-service.js` |
| 4 | `ChatResult.title` + OpenAPI regenerado (§4.8) | `srv/ai-service.cds`, `docs/api/openapi/ai-assist.v1.json` |
| 5 | `TC-TIT-1..6` + mutações M8–M14 (§5.1) | `test/lib/test-ia-conversa.js` |
| 6 | Docs do serviço (§4.10) | `docs/api/07_IA_Copiloto.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 7 | `raw` no turno, `_ultimaPerguntaDoUsuario`, `onAskElsewhere`, `_applyTurn` lendo `title` (§4.1, §4.2, §4.9) | `Copilot.controller.js` |
| 8 | O link na faixa e a chave i18n (§4.3, §4.4) | `Copilot.view.xml`, `i18n*.properties` |
| 9 | `TC-OUT-1..5`, `TC-TIT-7` + mutações M1–M7 | `tools/test-verbos-runtime.js` |
| 10 | Guardas, suítes e lints nos dois repos; build com conferência do `dist/` servido (§7) | — |
| 11 | Deploy dos DOIS MTAs no DEV (o backend mudou) e cadeia de observação (§5.2); DT de runtime pendente completa se algum elo ficar sem observador | — |
| 12 | Registries: findings e DTs; nota de fecho no PLAN; arquivamento do par com as três portas | `docs/` |

O bloco do backend (1–6) e o do shell (7–9) são independentes até a etapa 10; a 7 depende da 4 só no `_applyTurn` (o campo precisa existir no contrato).

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell`, app `ctx-copilot` (existente) |
| **Justificativa** | Ação da tela de conversa e leitura de um campo novo do resultado; nenhum app nem rota nova |
| **Serviços consumidos** | `/ai` — `chat` (existente; `ChatResult` ganha `title`) |
| **Roles** | `AI.Read` (o gating de toda a tela: `/canUseAi`) |
| **App de referência** | O próprio `ctx-copilot`; molde do `MessageStrip` com link: `ctx-onboarding/Wizard.view.xml:213` |

### 9.2 Escopo do app

O link da faixa (conversa nova com a última pergunta e o escopo anterior destravado) e a exibição do título gerado no cabeçalho.

**Fora de escopo:**

- **Mudar o escopo da conversa aberta** — opção B; PLAN próprio se a sonda mostrar que a dor persiste (§3.1)
- **Carregar a conversa inteira** ou um resumo dela na nova — decisão de produto que pertence à B
- **Regerar o título sob demanda** (botão "sugerir título") — o `renameConversation` já é a correção manual (P12); geração repetida seria custo sem pedido
- **Compressão do histórico de conversas longas** — avaliada e **não** incluída: medido em 2026-09-09, nenhuma das 13 conversas do DEV passa da janela de 8 turnos (máx 6), e a janela já limita o custo por turno; sem o que comprimir, um resumo só somaria tokens

### 9.3 Integração com backend

`POST /ai/chat` — payload de conversa nova `{ message, clientTurnId, scope }`, sem `conversation`; a resposta passa a trazer `title` no 1º turno (nulo depois). Documentado em [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md).

### 9.4 UX

```
┌─ Conversa ───────────────────────────────────────── [📊] [?] ─┐
│ ℹ Esta conversa fica sobre o ambiente escolhido no começo …  │
│   Perguntar isto em outro ambiente                           │ ← Link (só com turno)
│ Grupo de fontes [ IAS Produção ▾ ]  Conector [ Todos ▾ ]     │ ← desabilitados
├──────────────────────────────────────────────────────────────┤
│ … transcrição …                                              │
└──────────────────────────────────────────────────────────────┘
        │ clique no link → troca o sistema → envia
        ▼
┌─ Falhas de login no IAS ─────────────────────────── [📊] [?] ─┐ ← título GERADO no cabeçalho
│ Grupo de fontes [ IAS Homolog ▾ ]  Conector [ Todos ▾ ]      │ ← congelados de novo
├──────────────────────────────────────────────────────────────┤
│ Você: quantas falhas de login tivemos esta semana?           │
│ Copiloto: …                                                  │
└──────────────────────────────────────────────────────────────┘
Lista:  ┌────────────────────────────────┐
        │ Falhas de login no IAS      ⋮  │ ← duas linhas, título legível
        │ hoje                            │
        └────────────────────────────────┘
```

Cenários especiais: conversa sem turno do usuário → sem link; sem `AI.Read` → nem faixa; título com fallback → o cabeçalho mostra a pergunta truncada, como hoje.

### 9.5 Fluxo inicial do usuário

1. Abre uma conversa → `onSelectConversation` congela o escopo e liga `/chat/hasTurns`.
2. Clica no link → estado de conversa nova com o escopo anterior nos seletores (habilitados), a última pergunta no campo, foco no seletor.
3. Troca um eixo e envia → o 1º turno responde; `ChatResult.title` preenche o cabeçalho; a lista recarrega com o título gerado.
4. Se o título não agradar, ⋮ → Renomear (onda 2).

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| Sem `AI.Read` | A tela, sem conversas (gating existente) | Nada | Faixa e link inalcançáveis; `onAskElsewhere` recusa por `/canUseAi` |
| `AI.Read` | Faixa, link e título gerado nas **próprias** conversas | A ação; o envio | A lista é do dono (onda 2, P10). O título é gerado no servidor sob a mesma autorização do turno |

Nenhum 409 novo. O título nunca produz erro visível: falhou, cai no fallback em silêncio (com `WARN` no log do servidor).

### 9.7 Arquivos e integração no shell

**Criar:** nada. **Modificar:** `Copilot.controller.js`, `Copilot.view.xml`, `i18n.properties`, `i18n_en.properties`, `tools/test-verbos-runtime.js`. **Sem mudança** em manifest, datasources, rotas, approuter, cdm/tile. **Rebuild do `dist/` e do `.mtar` é parte da entrega.**

### 9.8 Verificação do frontend

- [x] `check-view-integrity`: `lnkAskElsewhere` único no grupo de runtime; `check-verbos`: `onAskElsewhere` existe no controller; `check-i18n`: pt/en iguais — verdes na entrega; o link e o handler saíram com a bifurcação, e as mesmas guardas passaram a cobrir `btnBranch` e `onBranchConversation`
- [x] Fluxo 9.5 ponta a ponta no DEV com os elos 3, 4 e 6 colados — em 2026-09-10, já na forma da bifurcação: A3, A4 e A7 do roteiro pelo operador, E4b, E4c, E5a' e E5b' pela sonda (RESOLVIDA §36)
- [ ] Um 1º turno com `AI_CHAT_TITLE_GENERATED=false` no DEV (ou com o fallback forçado) mostra a pergunta truncada — a tela não depende do título gerado existir — **não observado no DEV**: é o mesmo passo do A/B de latência, adiado pelo operador para o gate final em `DT-CTX-AI-TITULO-LATENCIA-AB-01`

### 9.9 Nota de fecho (2026-09-10)

**Validado em tela e no banco do DEV em 2026-09-10, e é por isso que o par fecha.** A parte (2), o título gerado, apareceu no cabeçalho e na lista (A4), foi sobrescrita pelo Renomear (A7) e foi medida pela sonda: exatamente uma geração paga por conversa nova, nenhuma por turno seguinte, e o custo dentro do trace do turno (E5a' e E5b'). A parte (1), o link, passou nos elos 1 e 2 em 2026-09-10 e foi **substituída no mesmo dia** pela [bifurcação](PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md). A sonda de duas semanas da §3.1 disparou no primeiro dia, e a resposta foi levar contexto para a conversa nova, não tornar o escopo mutável.

**O elo 7 não fechou no modo estrito.** O proxy por vista reprovou o 1º turno medido (8.075 ms), e o diagnóstico mostrou que ele mede tamanho de resposta: aquela conversa gerou 304 tokens de saída, e o único 1º turno com título e sem bifurcação ficou dentro da faixa (4.258 ms). O A/B com a mesma pergunta, que também mostraria o fallback do título em tela, foi adiado pelo operador para o gate final em `DT-CTX-AI-TITULO-LATENCIA-AB-01`.

**Dois achados valem para a próxima sonda.** Latência de turno de LLM se compara por milissegundo por token de saída, nunca por `durationMs` cru agrupado só pela vista do planner. E a ordem dos passos do roteiro é parte do instrumento: com o Renomear feito antes da sonda, a asserção do título aprovou o nome digitado pelo operador.
