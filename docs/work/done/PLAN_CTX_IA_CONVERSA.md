# PLAN — Copiloto conversacional por escopo: conversas persistidas, grounding de sistema/conector/matriz e auditoria por conversa

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-09-03).** No DEV, uma conversa sobre um sistema real respondeu em português com evidência calculada — *"Há um total de 1 falha de segurança detectada com criticidade MEDIUM… A regra associada é a Falha de autenticação"* — citando **5 âncoras conferidas** (`agg:criticality:MEDIUM`, `agg:status:NOTIFIED`, `agg:total`, `finding:<uuid>`, `rule:<uuid>`) e sugerindo 3 perguntas seguintes. O turno analítico produziu `plannerOutcome: PLANNED` com `comparison` de 7×7 dias e filtro de criticidade; o **retry com o mesmo `clientTurnId` devolveu `replayed: true`, 0 ms, 0+0 tokens, mesmo texto e mesmo `traceId`**; `conversationStats` devolveu os seis números com o retry **não** contado (`turns: 2`). Por SQL bruto no container do tenant: transcript alternado com `clientTurnId` só na linha `user`, trace com o plano aplicado (`partialDay`, `asOf`, `plannerModel`), e o metering separando `copilot.plan` (3 chamadas, 5.595 tokens) de `copilot.chat` (3, 6.752) — soma das linhas ricas = espelho = **14.367**, fecha.
>
> **O que a execução ensinou sobre ESTE PLAN.** A revisão adversarial (5 dimensões × 3 céticos por achado) confirmou **22 defeitos e refutou 4**, e a causa-raiz dos quatro críticos de planner não estava no código de nenhum agente: estava **no desenho deste PLAN**. Havia duas allowlists — a que o planner valida e a que o executor executa — e nada as obrigava a coincidir. O resultado medido: filtro por `actorId` saía como `PLANNED`, sem nota, era gravado no trace e virava chip na tela, enquanto o CQN ia só com escopo e janela; perguntar *"quantos achados do usuário P000123?"* devolveria **o total do sistema inteiro** com a interface jurando que filtrou. A correção reorganizou a fronteira em três: o **executor** virou a fonte da verdade do que foi analisado (o `plan` persistido é o que virou consulta), o **planner** passou a só aceitar o que o executor executa (descarte com nota tipada), e as **notas chegam ao modelo**, que fica obrigado a declarar a lacuna antes de qualquer número. O teste que fecha isso é de **paridade** e itera as próprias allowlists — um campo novo sem suporte no executor reprova sozinho, sem ninguém lembrar de escrever caso.
>
> Outros dois críticos merecem registro porque violavam decisões escritas neste mesmo par: os **nomes do escopo iam crus ao planner** (o ADR-0038 r.6 exige a pergunta pseudonimizada, e o mesmo provedor recebia o valor cru e o pseudônimo — entregando de graça a correlação que a pseudonimização existe para impedir), e o operador **`ne`, prometido ao modelo pelo próprio prompt**, virava `eq` em silêncio: *"tudo exceto X"* respondido como *"igual a X"*, o complemento exato do pedido. A lição que atravessa os três: **prometer capacidade no prompt sem a validação e a execução correspondentes cria uma mentira coerente** — o modelo obedece, o sistema aceita, e a resposta parece certa.

**TL;DR:** O `ctx-copilot` vira um copiloto de produto: o usuário escolhe um recorte (sistema, conector, matriz — qualquer combinação, inclusive nenhuma) e conversa em texto livre sobre a postura de conformidade daquele recorte. Entre a pergunta e a evidência existe um **planner de análise**: a IA traduz a pergunta num `AnalysisSpec` estruturado (período, filtros, agrupamento, métricas, comparação — nunca SQL), o backend valida contra allowlist, intersecta com o escopo da conversa (o escopo é TETO; o turno só estreita) e executa consultas determinísticas — "compare esta semana com a anterior" e "só os críticos das últimas 48h" respondem com evidência calculada. Cada conversa é persistida no servidor com trace por turno que registra o plano aplicado ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md)), auditável na aba Conversas e medida na aba Desempenho (minimizável). O idioma vem da sessão do usuário no launchpad, nunca de opção no chat; achado individual deixa de ser entrada da UI.
**Status:** Executado *(aprovado em 2026-09-03; executado e validado em runtime no DEV no mesmo dia — ADR-0038 promovido a Aceita pelo operador durante a execução)*
**Dependências:** [done/PLAN_CTX_IA_COPILOTO](PLAN_CTX_IA_COPILOTO.md) (IA-F1 executada), IA-F0 (Orchestration/metering), [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md), [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) *(Proposta — aprovação junto com este PLAN)*, [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (motor embarcado é o produto)
**Escopo:** Schema | Service | App UI5 | Docs. Estimativa acima do alvo de 300–700 LOC (duas pontas); entrega em par único porque validar CONVERSA exige backend e UI juntos — fatiar deixaria a primeira metade sem efeito observável e duplicaria dublês; o PROMPT estagia por ETAPAs.
**Arquivos afetados:**

- `db/schema.cds` — entidades `AiConversations`/`AiMessages` NOVAS; `AiTraces.finding` vira anulável + associação `conversation`
- `srv/ai-service.cds` — action `chat`, function `conversationStats`, projeções readonly das entidades novas; metadados OpenAPI (`@title`)
- `srv/ai-service.js` — handler `chat` (turno em transações curtas), visibilidade por dono, `explainFinding` migra para o mesmo padrão de tx
- `srv/lib/ai/orchestration.js` — histórico multi-turno + transações internas curtas (o pool não fica preso durante a chamada HTTP)
- `srv/lib/ai/analysis-planner.js` — NOVO: pergunta → `AnalysisSpec` via LLM + validação dura contra a allowlist de vistas (clamp/fallback)
- `srv/lib/ai/context-builder-scoped.js` — NOVO: executor determinístico do `AnalysisSpec` (interseção com o escopo, consultas, evidência)
- `srv/lib/ai/redactor.js` — reuso: varredura de texto livre sobre pergunta e histórico devolvendo o DICIONÁRIO do turno (raw→pseudônimo, para des-pseudonimizar valores de filtro)
- `srv/lib/ai/model-policy.js` — operações `copilot.plan` e `copilot.chat`
- `srv/ai/prompts/plan-analysis.v1.md` e `srv/ai/prompts/chat-scoped.v1.md` — NOVOS: prompts versionados do planner e da resposta
- `srv/lib/retention.js` — `AiMessages`/`AiConversations` no mapa de expurgo (antes de `Findings`)
- `srv/lib/errors.js` + `_i18n/*` — erros tipados novos da conversa
- `test/lib/test-ia-conversa.js` (NOVO), `test/integration/test-ai-chat-surface.js` (NOVO)
- `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json`, `docs/runtime/ENVIRONMENT_PARAMS.md`
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/*` — redesenho chat-first (view/controller/i18n/css), `shared/Api.js` (verbos novos), `tools/test-verbos-runtime.js`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **App dedicado `ctx-copilot` é a morada da conversa** (decisão do operador, 2026-09-03; fecha a questão de morada aberta na IA-F1 §3.5 com as primeiras medições: 2,5–4,8 s e ~0,9 crédito por geração — viável como app interativo) | O redesenho acontece DENTRO do app existente; nenhum fragment embutido em outros apps nesta entrega (explicação pontual embutida usa `explainFinding` quando houver demanda — fica fora, ver §9.2) |
| P2 | **Idioma é parâmetro do sistema** (ADR-0038 r.5): a língua vem da sessão do usuário no launchpad (`sap-locale` que o shell já propaga) | Zero seletor de idioma na UI; o backend continua resolvendo `req.locale`; o turno registra em qual língua respondeu |
| P3 | **Escopo por sistema/conector/matriz, nunca por achado**: em produção há milhares/milhões de achados — achado individual não é entrada de UI | Os três seletores mapeiam `Systems`/`Sources`/`RuleMatrices`; todos opcionais (nenhum = tenant inteiro); escopo congela na criação da conversa (ADR-0038 r.1) |
| P3b | **Dois níveis de recorte** (ADR-0038 r.6): o escopo da conversa define o que a IA PODE enxergar (teto, imutável); os filtros do turno — derivados da pergunta pelo planner — definem o que ela analisa AGORA ("só críticos", "últimas 48h", "o job X") | `AnalysisSpec` sempre intersectado com o escopo: estreita, nunca alarga; pergunta que extrapola o teto recebe resposta honesta "fora do escopo desta conversa" |
| P8 | **O modelo propõe a análise; o perímetro decide e executa** (ADR-0038 r.6): o planner produz plano declarativo, nunca SQL/CQN; validação por allowlist fechada; plano inválido degrada para o retrato padrão do escopo, SEMPRE registrado no trace | Módulo `analysis-planner.js` com registry de vistas; a resposta nunca é bloqueada por falha do planner |
| P4 | **Geração sem efeito de estado** (master §11.1, ADR-0037): conversa lê e explica; nenhuma agência | `AiAssistService` continua sem caminho de escrita além do registro interno de conversa/trace |
| P5 | `explainFinding` permanece no contrato publicado (OpenAPI, IA-F7 consome); a UI é que deixa de expô-lo | Suíte da IA-F1 continua verde; nenhuma remoção de action. Assimetria ACEITA: suas âncoras seguem o protocolo v1 (linha `ANCHORS`, não validada contra IDs) — migra para o regime §3.5-f junto com a superfície que voltar a exibi-lo |
| P6 | Modelo/params/filtro por operação no registry (`copilot.chat`), filtro de conteúdo estrito obrigatório | Nenhuma escolha de modelo na UI ou por request |
| P7 | **Texto livre do usuário é entrada NÃO CONFIÁVEL — nunca instrução privilegiada** (ADR-0038 r.3): papel `user`, pseudonimizado com o MESMO HMAC do grounding; jamais produz/altera system, política, autorização ou limite de consulta | Pergunta que cita um e-mail e evidência que contém o e-mail convergem no mesmo pseudônimo — correlação preservada; a intenção analítica só alcança os dados pelo plano validado |
| P9 | **Escopo persistido não é autorização** (ADR-0038 r.7): cada turno revalida a autorização VIGENTE; o recorte efetivo = escopo da conversa ∩ o que o usuário pode ver agora | A autorização do produto é por papel no tenant (`AI.Read` conferido a CADA request pelo `@requires` + dono conferido no handler) — a interseção é satisfeita por construção; quando existir entitlement por instância (sistema/fonte), a regra 7 já governa a integração, sem redesenho |

---

## 1. Contexto

### 1.1 Estado atual

O `AiAssistService` expõe uma única operação, `explainFinding` (`srv/ai-service.cds:52`), que explica UM achado escolhido por UUID; o app `ctx-copilot` (shell, `apps/ctx-copilot/webapp/`, 427+531 linhas) oferece um `Select` de achados, botões de geração com escolha de idioma e uma aba "Gerações registradas" que pagina `AiTraces` linha a linha. O contexto é montado por achado (`srv/lib/ai/context-builder.js:103`), a redação pseudonimiza catálogo + texto livre (`srv/lib/ai/redactor.js:104`), a política por operação vive no registry (`srv/lib/ai/model-policy.js:60`) e o trace é o cache (`db/schema.cds:955`). O handler segura `cds.tx(req)` aberta durante a geração inteira (`srv/ai-service.js:127` — DT-CTX-AI-TX-ABERTA-01) e a aba de histórico arrasta o `output` LargeString de até 20×1000 linhas (DT-CTX-AI-LEITURA-SEM-TETO-01).

### 1.2 Problema

A superfície atual é um instrumento de validação, não um produto: (a) selecionar achado por UUID não sobrevive a um tenant real com milhões de achados; (b) uma pergunta = uma resposta — não há diálogo, e investigação de conformidade é inerentemente iterativa; (c) o idioma é escolha por clique, quando é atributo da sessão do usuário; (d) latência/custo ocupam o lugar visual da resposta; (e) a auditoria cataloga chamadas avulsas em vez de conversas — quem auditar precisa remontar o diálogo na cabeça; (f) um retrato fixo de evidência (janela única, agregados pré-definidos) responde "como está?" mas não "compare as falhas de autenticação desta semana contra a anterior", "quais jobs pioraram desde segunda?" nem "qual conector causa mais incidentes críticos?" — as perguntas que um analista de verdade faz. Copilotos enterprise de referência (Joule, M365 Copilot, Einstein) convergem no mesmo desenho: conversa persistida, escopo/grounding declarado, citações, custo governado — e é esse o degrau que falta.

### 1.3 Objetivo (verificável)

- `POST /ai/chat {message, scope}` cria conversa, responde em texto na língua da sessão e persiste 2 mensagens + 1 trace; `POST /ai/chat {conversation, message}` continua a conversa com o histórico presente no prompt (provado no dublê).
- Achado de FORA do escopo declarado não aparece na evidência (provado no dublê por ausência).
- Pergunta comparativa ("esta semana contra a anterior") produz `AnalysisSpec` com `comparisonPeriod`, e a evidência carrega as duas séries rotuladas; "só os críticos das últimas 48h" produz filtro+período que restringem a evidência (ambos provados no dublê); filtro que extrapola o escopo da conversa devolve evidência vazia naquela faceta + instrução de resposta honesta.
- `SELECT` bruto em `AiConversations`/`AiMessages`/`AiTraces` mostra a conversa inteira com seq ordenado, trace por turno atribuído e custo agregável por conversa.
- UI: conversas listadas por conversa (não por prompt), transcript com bolhas, aba Desempenho minimizada por default, zero seletor de idioma, zero entrada de achado.

---

## 2. Modelo de dados

```cds
// db/schema.cds — NOVAS
entity AiConversations : cuid {
  title      : String(120) not null;            // 1ª mensagem truncada — sem geração extra
  system     : Association to Systems;          // escopo declarado na criação — IMUTÁVEL (ADR-0038 r.1)
  source     : Association to Sources;          //   os três anuláveis; nenhum = tenant inteiro
  matrix     : Association to RuleMatrices;
  turns      : Integer not null default 0;      // nº de turnos concluídos — token de concorrência do turno (§3.4)
  lastAt     : Timestamp not null;              // última atividade (ordenação da lista)
  createdBy  : String(255) not null;
  createdAt  : Timestamp not null;
}

entity AiMessages : cuid {
  conversation : Association to AiConversations not null;
  seq          : Integer not null;              // 1,2,3… user/assistant alternados
  role         : String(10) not null;           // 'user' | 'assistant'
  content      : LargeString;                   // nulo no assistant FILTERED
  trace        : Association to AiTraces;       // só no assistant (1:1 com a geração)
  clientTurnId : UUID;                          // só no user — chave de idempotência do turno (§3.4)
  createdAt    : Timestamp not null;
}
annotate AiMessages with @assert.unique.ordem: [ conversation, seq ];   // árbitro da corrida de turno
annotate AiMessages with @assert.unique.turno: [ clientTurnId ];        // árbitro do retry — GLOBAL de propósito, não por
// conversa: o retry do PRIMEIRO turno chega SEM conversationId (a resposta que o informava se perdeu); chave por conversa
// não teria como casar e o retry criaria conversa duplicada + segunda geração. NULL (linhas assistant) não disputa.

// AiTraces (db/schema.cds:936) — DELTA
//   finding : Association to Findings;          ← perde o `not null` (turno de conversa não tem achado único)
//   conversation : Association to AiConversations;  ← NOVA anulável (atribuição por conversa; explain continua sem)
//   plan : LargeString;                         ← NOVA: AnalysisSpec APLICADO (JSON validado — auditoria mostra o que FOI analisado)
//   plannerOutcome : String(12);                ← NOVA: 'PLANNED' | 'DEFAULT' (pergunta sem recorte) | 'FALLBACK' (plano inválido)
```

Nota sobre a UNIQUE de cache: o que a conversa precisa é ficar **fora** da chave de cache (diálogo não cacheia, ADR-0038; a corrida de turno é arbitrada por `AiMessages.ordem`), e é a coluna `AiTraces.cacheKey` que a mantém fora — o trace de conversa grava nela o ID da própria linha, único por construção. O `finding` nulo **não** isenta: no HANA o nulo participa da chave composta como valor ([pitfalls §3.1d](../../standards/pitfalls.md)), e enquanto a chave contava com isso os turnos com evidência determinística colidiam entre si — defeito nascido aqui, medido no DEV e fechado em [PLAN_CTX_COPILOT_REFINO §3.8](PLAN_CTX_COPILOT_REFINO.md).

**Dado pessoal:** `AiConversations.createdBy`, `AiMessages.content` (texto livre pode citar pessoas) e `AiTraces.createdBy` são dado pessoal. O programa de anotação `@PersonalData` + audit-log do [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) ainda não tem NENHUM uso no schema — esta entrega não inaugura a convenção sozinha; as três entidades entram na onda do ADR-0018 quando ela rodar (a retenção §4.7 já limita a vida do dado até lá).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Systems` / `Sources` (com `system` Assoc) / `RuleMatrices` | **Existentes** | `db/schema.cds:151` / `:172` (`:227`) / `:285` |
| `Findings` (`event`, `rule`, `matrix`, `criticality`, `status`, `detectedAt`) | **Existente** | `db/schema.cds:539-547` |
| `Events.source` | **Existente** | `db/schema.cds:460` |
| `AiTraces` + UNIQUE de cache | **Existente** (delta acima) | `db/schema.cds:936` / `:955` |
| `AiConversations`, `AiMessages` | **NOVAS (criadas neste PLAN)** | `db/schema.cds` |
| `RETENTION_OWNED` | **Existente** (entradas novas) | `srv/lib/retention.js:76` |

---

## 3. Arquitetura — decisões

### 3.0 Requisitos enterprise → onde cada um vive

Pensando como ISV para cliente enterprise (benchmark: copilotos embarcados de sucesso), cada requisito tem morada explícita — nada fica implícito:

| Requisito enterprise | Onde vive nesta entrega |
|---|---|
| Grounding declarado e citável (nunca "a IA achou") | Escopo na conversa + `ANCHORS` por turno → chips "Fontes citadas" |
| Perguntas analíticas (comparar períodos, filtrar, agrupar, rankear) | Planner → `AnalysisSpec` validado → consultas determinísticas (§3.5); chips "Análise aplicada" mostram o recorte usado |
| Confiabilidade de rede (retry nunca duplica custo nem turno) | `clientTurnId` idempotente em dois degraus (§3.4), inclusive no 1º turno |
| Dado pessoal declarado (gating de marketplace) | conversas carregam texto livre + `createdBy` → entram no programa `@PersonalData`/audit-log do [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) quando ele rodar (programa ainda sem uso no schema — nota em §2) |
| Auditoria completa (quem, o quê, sobre o quê, quanto custou) | `AiConversations`/`AiMessages`/`AiTraces` por conversa; aba Conversas |
| Custo governado | Budget IA-F0 intacto + linha rica `copilot.chat` + aba Desempenho por conversa |
| Privacidade (nada de PII no provedor) | Redactor sobre grounding + pergunta + histórico (P7) |
| Sem agência não autorizada | P4 — serviço segue somente-leitura |
| Multi-idioma | P2 — locale da sessão, registrado por turno |
| Extensível a canais de agente (Joule/A2A, IA-F7) | Mesmo motor por trás (`orchestrate`), contrato OpenAPI regenerado com metadados |
| Latência percebida | Indicador "pensando…" + envio desabilitado em voo; streaming = DT explícita (§6-R6) |

### 3.1 Turno em transações curtas (fecha DT-CTX-AI-TX-ABERTA-01)

| Critério | **A — tx curtas por fase (escolhida)** | B — tx única do request (atual) |
|---|---|---|
| Pool do tenant durante a geração (2–8 s) | livre | 1 conexão presa por conversa em voo |
| Concorrência de N usuários conversando | N × latência de SQL curta | esgota `pool.max` |
| Complexidade | handler orquestra 3 fases | trivial |

**Opção B rejeitada:** conversa multiplica gerações em voo — o defeito da DT deixa de ser teórico.
**Opção A escolhida:** fase 1 (ler/criar conversa + grounding + histórico) em tx curta; geração FORA de transação; fase 2 (persistir turno) em tx curta. `orchestrate` passa a abrir as PRÓPRIAS txs curtas para gate de budget e metering (§4.2) — o handler não lhe empresta mais `db`. `explainFinding` migra para o mesmo padrão (um helper só). **Invariante:** nenhuma transação aberta atravessa a chamada HTTP ao modelo — provado por teste de spans (§5.1 TC-IAC2-15). Risco SQLite: a suíte da IA-F1 mediu deadlock com tx ANINHADA; o padrão aqui é sequencial-desanexado (sem aninhamento) — re-medir na ETAPA 0 do PROMPT é bloqueador (§6-R3).

### 3.2 Tabela de corrida

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `chat` (novo) | por clique do usuário | conversa por `ID` + `turns` esperado | +2 `AiMessages` (seq N+1, N+2), 1 `AiTraces`, `turns+1` |
| `chat` concorrente (mesmo usuário, double-send) | idem | mesmo `turns` lido | o 2º colide em `AiMessages.ordem` → erro tipado `ai_conversation_busy` (409); NADA meio-gravado (tx da fase 2 é atômica) |
| `chat` em retry (mesmo `clientTurnId`, resposta HTTP perdida — inclusive do 1º turno, sem `conversationId`) | reenvio do frontend | `[clientTurnId]` global (linhas user) | NENHUM estado novo: fast-path devolve o turno persistido (`replayed: true`); retry durante a geração original → UNIQUE do turno, perdedor relê o vencedor |
| `explainFinding` (existente) | por clique | UNIQUE de cache (`AiTraces`) | comportamento intacto — quem tira o trace de conversa dessa chave é `cacheKey` (ID da própria linha), não o `finding` nulo (nota do §2) |
| housekeeper de retenção (existente) | diário | janela `RETENTION_FINDINGS_DAYS` | expurga `AiMessages` → `AiTraces` → `AiConversations` ANTES de `Findings` (§4.7) — mensagem nunca sobrevive ao próprio trace |
| metering (IA-F0, dentro de `orchestrate`) | por geração | contadores do período | soma em tx própria curta; a falha da fase 2 do turno NÃO desfaz o metering (token foi consumido de verdade — divergência aceita: consumo sem mensagem persistida é o custo honesto do erro raro) |

### 3.3 Fluxo do turno (ASCII)

```
usuário ── POST /ai/chat {conversation?, message, scope?, clientTurnId} ── AI.Read
   │
   ├─ tx0 (curta): fast-path de idempotência — clientTurnId já persistido?
   │               ⇒ replay do turno pronto (custo ZERO; nem o planner roda)
   ├─ redação da pergunta (fora de tx): pseudônimos HMAC + DICIONÁRIO do turno
   ├─ planner (fora de tx): orchestrate(copilot.plan) → AnalysisSpec bruto
   ├─ tx1 (curta): conversa (cria com escopo validado | carrega + confere dono)
   │               validateSpec (allowlist + interseção com o TETO + des-pseudonimização)
   │               execução determinística do spec → evidência · histórico (M turnos) · hash
   ├─ redação da evidência + histórico (fora de tx)
   ├─ geração (fora de tx): orchestrate(copilot.chat: system, história[], pergunta)
   │               └─ budget-gate (tx curta própria) · HTTP · metering (tx curta própria)
   └─ tx2 (curta): re-lê turns (≠ esperado → ai_conversation_busy)
                   INSERT user msg + assistant msg + trace{plan, plannerOutcome} · turns+1 · lastAt
   → ChatResult {conversationId, seq, content, anchors, outcome, truncated, custo…}
```

### 3.4 Concorrência e idempotência do turno — dois problemas, dois mecanismos

**Corrida (dois turnos DIFERENTES ao mesmo tempo):** `turns` na conversa é o token otimista — a fase 2 recusa se outro turno concluiu entre as fases (`ai_conversation_busy`), e a UNIQUE `[conversation, seq]` arbitra a janela residual entre o re-check e o INSERT. A UI desabilita o envio em voo — o erro é o cinto, não o fluxo.

**Retry (o MESMO turno de novo):** o turno gerou, o servidor persistiu, a resposta HTTP caiu e o frontend reenviou — sem idempotência isso seria uma segunda geração paga e um turno duplicado. Cada envio carrega `clientTurnId` (obrigatório; UUID gerado pela UI e reusado no retry), com dois degraus no padrão guarda-mais-árbitro da casa: (1) fast-path ANTES do planner — `clientTurnId` já persistido no tenant ⇒ devolve o turno pronto (`replayed: true`, custo ZERO — nem o planner roda); a busca é POR `clientTurnId`, sem exigir `conversation`, porque o caso mais traiçoeiro é o retry do PRIMEIRO turno, em que o cliente nunca soube o `conversationId` — o replay o devolve; linha achada de OUTRO dono não casa (segue como turno novo); (2) a UNIQUE global `[clientTurnId]` arbitra o retry que chega enquanto o original ainda gera — o perdedor da fase 2 relê o turno do vencedor e devolve o mesmo resultado. Janela residual aceita: dois requests do MESMO `clientTurnId` gerando em paralelo pagam duas gerações e persistem UMA — custo raro, consistência sempre.

### 3.5 Da pergunta à evidência: planner estruturado + execução determinística (ADR-0038 r.6)

```
pergunta (pseudonimizada) ── LLM planner (copilot.plan) ──► AnalysisSpec (JSON)
                                                              │ validação dura (allowlist de vistas)
                                                              │ interseção com o escopo da conversa (TETO)
                                                              │ des-pseudonimização de valores (dicionário do turno)
                                                              ▼
                                            consultas determinísticas (CQN) ──► evidência ──► LLM resposta (copilot.chat)
```

**a) `AnalysisSpec`** — plano declarativo, nunca consulta: `{ view, period, comparisonPeriod?, filters[], groupBy[], metrics[], orderBy?, limit? }`. O planner (prompt `plan-analysis.v1`, operação `copilot.plan`, `max_tokens` ~300, JSON) recebe a pergunta e o resumo do escopo; pergunta sem recorte analítico ("como está?") produz `{view:'findings'}` puro → retrato padrão (`plannerOutcome: DEFAULT`).

**b) Allowlist de vistas** — registry fechado (`ANALYSIS_VIEWS`, custo único da costura; vista nova = registrar campos, não escrever código): vista **`findings`** (dimensões `criticality`/`status`/`rule`/`matrix`/`source`/`system`/`day` + atributos do catálogo de vocabulário; métrica `count`) e vista **`jobs`** (dimensões `kind`/`status`/`source`/`matrix`/`day`; métricas `count`, `avgAttempts` — "quais jobs pioraram desde segunda?" = FAILED por dia/fonte comparado). Campo, métrica ou agrupamento fora do registry → clamp quando parcial. Plano INTEIRO inválido (view desconhecida, JSON quebrado) → **uma única nova tentativa controlada do planner**; persistindo inválido, `plannerOutcome: FALLBACK`: o turno responde com o retrato padrão, o contexto leva o marcador estruturado `analysisFallback` e o prompt obriga a resposta a **abrir declarando que o recorte pedido não pôde ser aplicado** — responder "compare as semanas" com um retrato de 30 dias SEM dizer isso seria responder a uma pergunta diferente da feita, com convicção. **A resposta nunca é bloqueada pelo planner, e nunca finge o recorte** — nem nos chips, nem no texto; a degradação fica no trace.

**c) Interseção com o teto (P3b)** — os filtros do spec são ANDados com o escopo da conversa; um filtro que aponta para FORA do teto (outro sistema numa conversa escopada) produz evidência vazia naquela faceta + nota estruturada no contexto, e o prompt de resposta instrui a dizer "fora do escopo desta conversa — abra outra com esse recorte". Tetos duros de validação: `period ≤ AI_CHAT_SPEC_MAX_DAYS`, `limit ≤ AI_CHAT_SPEC_MAX_ROWS`, nº de filtros/grupos limitado.

**d) Pseudônimo nos filtros (o detalhe que quebraria em produção)** — a pergunta vai ao planner JÁ pseudonimizada (P7), então um filtro por e-mail/usuário volta com o PSEUDÔNIMO como valor. `redigirTexto` devolve o **dicionário do turno** (raw→pseudônimo); a validação inverte o dicionário para des-pseudonimizar valores de filtro ANTES de consultar — o dado cru nunca sai do perímetro, e o filtro funciona. Valor que não resolve (pseudônimo desconhecido) filtra por igualdade literal e naturalmente devolve vazio. Referência por NOME ("o job X", "a matriz LGPD") resolve por lookup determinístico tenant-scoped (name→ID); ambíguo/inexistente → nota de evidência, nunca chute.

**e) Execução e evidência — agregados são a fonte das conclusões; linhas são EXEMPLOS** — todo número e toda comparação vêm de consultas agregadas no banco (CQN do spec validado; `comparisonPeriod` = a MESMA consulta na janela deslocada, séries rotuladas `current`/`previous`, deltas calculados no perímetro). As top-K linhas compactas (K = `AI_CHAT_CONTEXT_MAX_FINDINGS`, default 10, ordenação determinística `detectedAt desc, ID asc`; até `AI_CHAT_FINDING_ATTRS` = 8 atributos do catálogo em ordem alfabética) entram no contexto sob a chave `examples` — exemplificação e drill-down, nunca base de cálculo: com milhões de achados, pedir ao modelo para raciocinar sobre uma amostra de 10 produziria "existem 10 falhas" com convicção. O prompt de resposta é explícito: números SÓ dos agregados; a forma-alvo é "existem 1.284 falhas, aumento de 37%; os três principais padrões são X/Y/Z; exemplos: A/B/C". Janelas ancoradas no dia UTC. **Toda lista truncada no contexto declara o tamanho do universo** — `topRules` diz "top 5 de N regras distintas", `examples` diz "10 exemplos de 1.284" — a mesma natureza do defeito amostra-vs-agregado, fechada na ESTRUTURA do contexto, não só no prompt. Evidência inteira passa pelo redactor antes da geração de resposta. Escopo inexistente no tenant → `ai_scope_not_found` (404 tipado) ANTES de qualquer geração; o spec APLICADO (pós-validação) é persistido no trace (`plan`) — com `asOf` (o instante de ancoragem das janelas) e o modelo do planner embutidos no próprio JSON, porque plano persistido sozinho não reproduz análise: reexecutá-lo amanhã dá números diferentes; plano + instante + hash do contexto (a impressão digital da evidência resultante, já calculada APÓS a execução) é o trio que a auditoria precisa — e devolvido no `ChatResult` para os chips "Análise aplicada".

**f) Resposta estruturada com âncoras VÁLIDAS — o modelo escolhe, o perímetro confere** — o contexto enumera os IDs citáveis (`agg:criticality:HIGH`, `series:current`, `finding:<uuid>`, `job:<uuid>`, `rule:<uuid>`…) e a geração de resposta devolve JSON `{answer, anchorIds, followUps}` (response_format JSON na chamada). O backend valida `anchorIds ⊆ IDs enumerados` — âncora inventada é DESCARTADA em silêncio, então cada chip "Fontes citadas" aponta para um elemento real da evidência daquele turno. `followUps` (≤3 sugestões de pergunta seguinte, ≤80 chars cada, tratadas como texto) viram chips clicáveis na UI. **Salvaguarda da lição IA-F1** (âncora malformada é ausência de âncora, não erro): JSON de resposta imparseável — truncagem no teto, formato divergente — degrada para `answer` = texto bruto + `anchorIds`/`followUps` vazios; a resposta NUNCA se perde por causa do envelope.

### 3.6 Visibilidade por dono — e autorização revalidada por turno

> **A metade de LEITURA desta decisão foi substituída em 2026-09-08.** `Admin`/`TenantAdmin` **não** leem mais as conversas alheias por este serviço: o `before READ` das três projeções filtra por dono para todo papel. Auditar continua legítimo, mas por uma **porta própria**, criada junto com o app de auditoria — o contrato dela está em [`docs/api/07_IA_Copiloto.md` §4.2](../../api/07_IA_Copiloto.md). O que motivou: a lista do `ctx-copilot` mostrava ao TenantAdmin as conversas dos colegas, comportamento que nenhuma tela decidiu. A metade de ESCRITA (só o dono continua) segue valendo como escrito abaixo.

Dono vê e continua as próprias conversas; `Admin`/`TenantAdmin` leem TODAS (auditoria) mas só continuam as próprias. Guarda no serviço (handler de leitura das 3 projeções + fase 1 do chat), nunca só na UI. **O escopo persistido nunca é grant** (P9/ADR-0038 r.7): a autorização é conferida a CADA turno — `AI.Read` pelo `@requires` do serviço, dono pelo handler, tenant pelo container — e o transcript antigo permanece legível como registro; só a evidência NOVA responde à autorização vigente.

### 3.7 Rejeitadas em uma frase

- **Streaming (SSE) neste par** — action CAP não fala SSE; entra como DT explícita com gatilho de feedback de latência (§6-R6).
- **Threads no provedor / histórico no cliente / idioma por mensagem** — rejeitadas no [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md).
- **Escopo mutável por turno** — quebra a unidade de auditoria (ADR-0038 r.1); trocar recorte = nova conversa (1 clique).
- **Cache de resposta em diálogo** — janela de histórico muda a cada turno; cache viraria mecanismo morto (ADR-0038, consequências).
- **NL→SQL/CQN gerado pelo modelo** — rejeitada no ADR-0038: injeção direta, acesso não limitável, auditoria ilegível; o spec declarativo validado dá a capacidade com fronteira demonstrável.
- **Planner obrigatório (sem fallback)** — plano inválido bloquearia a resposta; degradar para o retrato padrão COM registro no trace mantém a conversa fluida e a falha visível.
- **Título gerado por IA** — custo por conversa para valor cosmético; 1ª mensagem truncada em 120 chars resolve.

---

## 4. Implementação

### 4.1 `srv/ai-service.cds` — contrato

```cds
// título/descrição do serviço p/ o OpenAPI (fecha DT-CTX-AI-OPENAPI-META-01)
@title: 'MAV Context Engine — AI Assist'
@Core.Description: 'Explicação e conversa fundamentadas na evidência do tenant; geração sem efeito de estado.'
service AiAssistService {
  // … AiTraces e explainFinding intactos …

  action chat(conversation : UUID, message : LargeString, scope : ScopeInput, clientTurnId : UUID) returns ChatResult;
  // clientTurnId OBRIGATÓRIO (400 tipado sem ele): a UI gera um UUID por envio e REUSA no retry —
  // resposta HTTP perdida não vira segunda geração paga nem turno duplicado (§3.4)
  type ScopeInput { system : UUID; source : UUID; matrix : UUID; }   // todos opcionais; ignorado quando `conversation` vem
  type ChatResult {
    conversationId : UUID; seq : Integer;
    content : LargeString; anchors : LargeString;
    outcome : String(12); code : String(40); message : LargeString;  // FILTERED = desfecho no resultado (regime IA-F1)
    truncated : Boolean; model : String(60); locale : String(5);
    plan : LargeString; plannerOutcome : String(12);                 // spec APLICADO → chips "Análise aplicada"
    followUps : LargeString;                                          // JSON array ≤3 sugestões (§3.5-f)
    replayed : Boolean;                                               // true = retry idempotente devolveu turno já produzido
    durationMs : Integer; promptTokens : Integer; completionTokens : Integer;  // totais do turno (plan + resposta)
  }

  function conversationStats(conversation : UUID) returns ConversationStats;  // agregado SQL — a UI nunca arrasta output
  type ConversationStats { turns: Integer; promptTokens: Integer; completionTokens: Integer;
                           avgDurationMs: Integer; filtered: Integer; truncated: Integer; }

  @readonly entity AiConversations as projection on db.AiConversations
    { *, system.ID as systemId : UUID, system.name as systemName,
         source.ID as sourceId : UUID, source.name as sourceName,
         matrix.ID as matrixId : UUID, matrix.name as matrixName }
    excluding { system, source, matrix };          // associações FORA — lição da IA-F1 (porta lateral p/ /Findings)
  @readonly entity AiMessages as projection on db.AiMessages
    { *, conversation.ID as conversationId : UUID, trace.ID as traceId : UUID }
    excluding { conversation, trace };
}
```

### 4.2 `srv/lib/ai/orchestration.js` — histórico + txs próprias

```js
// ANTES (srv/lib/ai/orchestration.js:77,159)
function mensagens(input, system) { … [system?, user] }
async function orchestrate({ tenant, operation, input, system, db, cds, … })

// DEPOIS
function mensagens(input, system, history = []) {
  // history: [{role:'user'|'assistant', content}] JÁ pseudonimizado — vira turnos entre o system e o user atual
  … [system?, …history, { role:'user', content: input }]
}
async function orchestrate({ tenant, operation, input, system, history, cds, … }) {
  // sem `db`: gate de budget lê em cds.tx({tenant}) curta PRÓPRIA; HTTP roda SEM transação;
  // metering.record grava em cds.tx({tenant}) curta própria (inclusive no catch de usageDeErro).
}
```

Call sites atualizados no mesmo ato (`ai-service.js` explain+chat, sonda `ai.ping`); `history` só é passado pelo chat — e o teste TC-IAC2-2 DEPENDE do histórico presente (nunca default silencioso auditando vácuo).

### 4.3 `srv/lib/ai/analysis-planner.js` — NOVO

`planAnalysis({ tenant, question, scopeNames, cds, logger })` → chama `orchestrate` com `copilot.plan` (prompt `plan-analysis.v1`, saída JSON) e devolve o spec BRUTO; `validateSpec(spec, { scope, turnDict, views })` → `{ applied, outcome }` com clamps, interseção com o teto, des-pseudonimização de valores via `turnDict` invertido e resolução name→ID tenant-scoped (§3.5-b/c/d). `ANALYSIS_VIEWS` congelado no módulo (vistas `findings` e `jobs`). Qualquer exceção do planner (JSON inválido, timeout) → `{ applied: DEFAULT_SPEC, outcome: 'FALLBACK' }` — nunca propaga.

### 4.3b `srv/lib/ai/context-builder-scoped.js` — NOVO

`buildScopedContext(db, cds, { scope, spec, nowMs, maxFindings, maxAttrs })` → `{ context, contextHash, scopeNames }`; `spec` é OBRIGATÓRIO (o retrato padrão é `DEFAULT_SPEC` explícito — parâmetro que muda a resposta nunca é opcional com default silencioso); `context = { scope, analysis: specAplicado, aggregates, series: {current, previous?}, rows: [compactas…] }`; hash = SHA-256 da serialização canônica (mesmo helper da IA-F1), calculado ANTES da redação. `sameRuleFrequency` não se aplica aqui (contexto de recorte, não de achado).

### 4.4 `srv/ai-service.js` — handler `chat` (fluxo §3.3)

Valida entrada (`message` e `clientTurnId` obrigatórios, teto `AI_CHAT_INPUT_MAX_CHARS` senão `ai_input_too_long`; conversa existente → dono ou `ai_conversation_forbidden`; escopo → `ai_scope_not_found`); fast-path de idempotência (`clientTurnId` já persistido ⇒ `replayed: true`, §3.4); pseudonimiza a pergunta guardando o dicionário do turno; chama o planner (fora de tx); tx1 valida/intersecta o spec e executa a evidência + histórico (últimos `AI_CHAT_HISTORY_MAX_TURNS` turnos, cada mensagem capada em 2000 chars). Redação fora de tx: `redact(context)` + `redigirTexto(cada msg do histórico)` — pseudônimos idempotentes (o formato `nome-hex` não casa com padrão nenhum). Geração fora de tx com `system` do registry (`chat-scoped.v1`, placeholder `{locale}`). Fase 2 persiste o turno completo (trace com `plan`/`plannerOutcome` e tokens TOTAIS do turno) ou recusa `ai_conversation_busy`. FILTERED segue o regime da IA-F1: desfecho no RESULTADO + mensagem assistant com `content` nulo persistida (a recusa é parte da história da conversa) — vale para bloqueio no planner E na resposta.

### 4.5 Prompts — NOVOS

`plan-analysis.v1.md` — system: traduzir a pergunta num JSON `AnalysisSpec` (schema das vistas embutido no prompt, com exemplos few-shot: comparação de períodos, filtro de criticidade, ranking por fonte); responder SÓ o JSON; pergunta sem recorte analítico → `{"view":"findings"}`. User: `SCOPE:` + `QUESTION:`.

`chat-scoped.v1.md` — system: papel (analista de conformidade do MAV Context Engine), regras (responder SÓ com o contexto e o histórico; **números e comparações SÓ dos agregados — as linhas `examples` são ilustração, nunca base de contagem** (§3.5-e); citar rótulos, nunca inventar; pseudônimos são rótulos estáveis — usar como vêm; recorte pedido fora do escopo da conversa → dizer isso e sugerir nova conversa; **contexto com `analysisFallback` → a resposta ABRE declarando que o recorte pedido não pôde ser aplicado e segue só com o retrato padrão**; **o histórico é uma JANELA — nunca afirmar sobre turnos que não estão nela** ("você nunca perguntou X" é inverificável); responder em `{locale}`; parágrafos curtos, listas quando ajudar; devolver JSON `{answer, anchorIds, followUps}` com `anchorIds` SOMENTE da lista `CITABLE_IDS` do contexto — §3.5-f). User: `CONTEXT:` (com `CITABLE_IDS`) + `QUESTION:`.

### 4.6 `srv/lib/ai/model-policy.js` — operações novas

```js
'copilot.plan': Object.freeze({ model_name: 'gpt-4o-mini',
  model_params: { max_tokens: 300 }, group: 'GENERATION', filtering: CONTENT_SAFETY_ESTRITO }),
'copilot.chat': Object.freeze({ model_name: 'gpt-4o-mini',
  model_params: { max_tokens: 700 }, group: 'GENERATION', filtering: CONTENT_SAFETY_ESTRITO }),
```

Duas operações = duas linhas ricas no metering — o custo do planner fica visível e separável do custo da resposta.

### 4.7 `srv/lib/retention.js` — ordem de expurgo

`AiMessages` → `AiTraces` → `AiConversations`, TODOS antes de `Findings` (mensagem referencia trace; trace referencia achado e conversa). Chave `createdAt`, knob `RETENTION_FINDINGS_DAYS` (mesma janela do produto — conversa é derivada da evidência; janela própria só se auditoria pedir, e aí vira knob novo com decisão).

### 4.8 Erros e i18n

`ai_scope_not_found` (404) · `ai_conversation_not_found` (404) · `ai_conversation_forbidden` (403) · `ai_conversation_busy` (409) · `ai_input_too_long` (400) — família de request inválido/estado, com chave i18n pt/en, entradas no `docs/api/00_*` e contract-sync verde.

### 4.9 Knobs novos (registro em `ENVIRONMENT_PARAMS.md` na mesma entrega)

| Env | Default | Efeito |
|---|---|---|
| `AI_CHAT_HISTORY_MAX_TURNS` | `8` | turnos do histórico reapresentados por geração |
| `AI_CHAT_CONTEXT_MAX_FINDINGS` | `10` | achados compactos no grounding |
| `AI_CHAT_FINDING_ATTRS` | `8` | atributos de catálogo por achado compacto |
| `AI_CHAT_INPUT_MAX_CHARS` | `4000` | teto da pergunta (acima → `ai_input_too_long`) |
| `AI_CHAT_SPEC_MAX_DAYS` | `90` | período máximo que um `AnalysisSpec` pode pedir (clamp) |
| `AI_CHAT_SPEC_MAX_ROWS` | `50` | `limit` máximo de linhas de evidência por consulta (clamp) |

---

## 5. Testes

### 5.1 Cenários (novos; suíte IA-F1 intacta é o teste de retrocompatibilidade)

| # | Cenário | Esperado |
|---|---|---|
| TC-IAC2-1 | 1º turno sem `conversation` | conversa criada (title=1ª msg truncada, escopo gravado), msgs seq 1/2, trace com `conversation_ID`, `turns=1` |
| TC-IAC2-2 | 2º turno | dublê captura `messages`: `[system, user₁ᵖˢᵉᵘᵈ, assistant₁, user₂]` — histórico PRESENTE e pseudonimizado |
| TC-IAC2-3 | escopo filtra | achado de OUTRO sistema semeado → AUSENTE do prompt capturado |
| TC-IAC2-4 | escopo inexistente/de outro tenant | `ai_scope_not_found`, zero geração, zero linhas |
| TC-IAC2-5 | pergunta cita e-mail que existe na evidência | prompt leva o MESMO pseudônimo nos dois lugares; e-mail cru ausente |
| TC-IAC2-6 | FILTERED no meio da conversa | assistant msg persistida com content nulo + trace FILTERED + `code/message`; turno seguinte funciona |
| TC-IAC2-7 | corrida de turno (2 sends, mesmo `turns`) | 1 vence; o outro `ai_conversation_busy`; nada meio-gravado |
| TC-IAC2-8 | visibilidade | user B não lê nem continua conversa de A (403); TenantAdmin lê e NÃO continua |
| TC-IAC2-9 | locale da sessão | req pt → turno `locale='pt'`; req en na MESMA conversa → turno `'en'` (registrado por turno) |
| TC-IAC2-10 | `message` > teto | `ai_input_too_long`, nada persistido |
| TC-IAC2-11 | `finish_reason='length'` | msg com `truncated=true` no trace e no ChatResult |
| TC-IAC2-12 | teto de história (knob=2, turno 4) | prompt carrega SÓ os 2 últimos turnos |
| TC-IAC2-13 | metering | linha rica `copilot.chat` + espelho sobem exatamente os tokens do turno |
| TC-IAC2-14 | retenção | cobertura exige as 3 entidades novas; ordem AiMessages→AiTraces→AiConversations antes de Findings |
| TC-IAC2-15 | tx curtas | dublê de `cds.tx` registra spans: NENHUM span aberto cruza o span do HTTP (vale p/ chat E explain refatorado) |
| TC-IAC2-16 | `conversationStats` | 2 turnos → somas/média/contadores certos, sem tocar `output` |
| TC-IAC2-17 | grounding vazio (escopo sem achados) | conversa funciona; contexto declara contagens zero (o assistente diz "nada encontrado", não alucina) |
| TC-IAC2-18 | planner feliz (dublê devolve spec de comparação) | evidência com séries `current`/`previous` rotuladas; trace `plannerOutcome='PLANNED'` e `plan` = spec aplicado |
| TC-IAC2-19 | filtro do turno ("só CRITICAL, 48h") | evidência só com os críticos da janela; achado MEDIUM semeado AUSENTE do prompt |
| TC-IAC2-20 | spec inválido DUAS vezes (campo fora da allowlist / JSON quebrado / view desconhecida) | retrato padrão; `plannerOutcome='FALLBACK'`; contexto com `analysisFallback` (a resposta é obrigada a declarar a degradação); nada explode |
| TC-IAC2-21 | clamp (period 400d, limit 9999) | spec aplicado com `AI_CHAT_SPEC_MAX_DAYS`/`_MAX_ROWS`; trace registra o aplicado, não o pedido |
| TC-IAC2-22 | spec tenta alargar o teto (outro sistema em conversa escopada) | faceta com evidência vazia + nota estruturada; consulta NUNCA sai do escopo (provado no CQN capturado) |
| TC-IAC2-23 | filtro por valor pessoal (pergunta cita e-mail) | planner recebe pseudônimo; validação des-pseudonimiza via dicionário do turno; CQN filtra pelo valor CRU; prompt de resposta segue sem o cru |
| TC-IAC2-24 | vista `jobs` ("quais jobs pioraram?") | agregação FAILED por dia/fonte com comparação; dimensões/métricas da vista respeitadas |
| TC-IAC2-25 | retry idempotente (mesmo `clientTurnId` após turno persistido) — DUAS variantes: com `conversation` e SEM (retry do 1º turno, `conversationId` nunca chegou ao cliente) | mesmo ChatResult com `replayed: true` e o `conversationId` correto; ZERO conversa/geração/trace/mensagem novos, metering inalterado |
| TC-IAC2-26 | âncora inventada (dublê devolve `anchorIds` com id fora de `CITABLE_IDS`) | id inexistente DESCARTADO; só âncoras válidas chegam ao resultado |
| TC-IAC2-27 | JSON de resposta imparseável (truncagem no envelope) | `answer` = texto bruto, `anchorIds`/`followUps` vazios — a resposta não se perde |
| TC-IAC2-28 | contexto rotula certo | agregados sob `aggregates`/`series` com totais calculados no banco; linhas sob `examples`; `CITABLE_IDS` enumera exatamente os elementos presentes |
| TC-IAC2-29 | retry com `clientTurnId` de OUTRO dono | NUNCA devolve o turno alheio — nem no fast-path, nem no caminho de colisão da UNIQUE (segue como turno novo / `ai_conversation_busy`) |
| TC-IAC2-30 | planner falha na 1ª e acerta na retentativa | `plannerOutcome='PLANNED'`, spec da 2ª aplicado; exatamente 2 chamadas de planner no dublê |

Guardas críticas com prova por mutação: histórico (remover `history` do `mensagens` → TC-IAC2-2 FAIL), filtro de escopo (remover WHERE → TC-IAC2-3 FAIL), token de turno (remover re-check → TC-IAC2-7 FAIL), visibilidade (remover guarda → TC-IAC2-8 FAIL), **allowlist do planner** (aceitar campo desconhecido → TC-IAC2-20 FAIL), **interseção com o teto** (remover o AND do escopo → TC-IAC2-22 FAIL), **validação de âncoras** (remover o filtro `⊆ CITABLE_IDS` → TC-IAC2-26 FAIL), **idempotência** (remover fast-path E UNIQUE do turno → TC-IAC2-25 FAIL), **dono no replay** (remover a conferência de dono em `turnoPersistido` → TC-IAC2-29 FAIL), **degradação declarada** (remover o marcador `analysisFallback` do contexto → TC-IAC2-20 FAIL).

### 5.2 Cadeia de observação — conversa real no DEV

| # | Elo | Fonte de verdade |
|---|---|---|
| 1 | `POST /ai/chat` turno 1 (escopo=1 sistema real) | 200, `content` na língua da sessão, `conversationId` |
| 2 | turno 2 analítico ("compare com a semana anterior, só críticos") | resposta com números das DUAS janelas; chips "Análise aplicada" mostram período/comparação/filtro |
| 3 | SQL bruto | `SELECT seq, role, length(content) FROM ai_messages WHERE conversation_ID=…` → 4 linhas ordenadas; `SELECT outcome, planner_outcome, plan FROM ai_traces` → 2 traces com o spec aplicado gravado |
| 4 | espelho + linhas ricas | `aiTokens` sobe a soma; `AiConsumptionCounters` com `copilot.plan.calls = 2` E `copilot.chat.calls = 2` (custo do planner separável) |
| 5 | UI | lista mostra 1 CONVERSA (não 2 prompts); transcript com 4 bolhas; Desempenho minimizado abre com os números do elo 4 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Injeção via texto livre | modelo desvia das regras | papéis separados + grounding só do builder + filtro estrito + TC-IAC2-2/5; system nunca interpola dado |
| R2 | Custo por turno (sem cache) | consumo cresce com diálogo | tetos de história/grounding/entrada + budget IA-F0 + Desempenho visível por conversa |
| R3 | Padrão tx-curta no SQLite da suíte | deadlock como o medido na IA-F1 | ETAPA 0 do PROMPT MEDE o padrão sequencial-desanexado sob `cds.test` ANTES de refatorar; falhando, fallback = tx única mantida e DT-CTX-AI-TX-ABERTA-01 segue aberta (documentado) |
| R4 | Pseudônimo aflorando na resposta | usuário vê rótulo, não o valor | prompt instrui tratar como rótulo estável; custo aceito do ADR-0038 |
| R5 | Conversa órfã de escopo apagado (Source/Matrix deletados) | associação anulável fica nula | UI mostra "(escopo removido)"; conversa continua legível — auditoria não quebra |
| R6 | Latência percebida sem streaming | UX inferior a copilotos com stream | indicador de digitação + envio travado em voo; **DT-CTX-AI-STREAMING-01** nasce nesta entrega com gatilho = feedback de latência da validação |
| R7 | Mtime do OneDrive no build do shell | `check-dist` falso vermelho | re-empacotar (pitfall conhecido da IA-F1) |
| R8 | Turno analítico paga 2 gerações (plano + resposta) | latência ~+1–2 s e custo por turno | `copilot.plan` com `max_tokens` 300 e linha rica própria — se a medição da validação mostrar custo alto em pergunta simples, o gatilho de curto-circuito (regex "pergunta sem verbo analítico" pula o planner) entra como evolução MEDIDA, não como chute agora |
| R9 | Fallback do planner silencioso (usuário acha que a análise foi feita) | resposta genérica lida como resposta calculada — a IA responderia OUTRA pergunta com convicção | TRÊS camadas: retentativa única do planner; a PRÓPRIA resposta abre declarando a degradação (`analysisFallback` no contexto + regra de prompt); chips AUSENTES na UI; tudo em TC-IAC2-20/30 com mutação |

---

## 7. Checklist

- [ ] `grep -n "entity AiConversations\|entity AiMessages" db/schema.cds` → 2 entidades; `grep -n "finding          : Association to Findings;$" db/schema.cds` → sem `not null`
- [ ] `grep -n "action chat\|conversationStats" srv/ai-service.cds` → contrato presente; `grep -c "@title" srv/ai-service.cds` → ≥1
- [ ] `grep -n "async function orchestrate" -A1 srv/lib/ai/orchestration.js` → assinatura com `history` e SEM `db` (txs curtas próprias); `grep -n "function mensagens" srv/lib/ai/orchestration.js` → aceita histórico
- [ ] `grep -n "copilot.plan\|copilot.chat" srv/lib/ai/model-policy.js` → 2 operações; retention com AiMessages ANTES de AiTraces ANTES de AiConversations
- [ ] `grep -n "ANALYSIS_VIEWS" srv/lib/ai/analysis-planner.js` → registry congelado com vistas `findings` e `jobs`; `grep -n "plannerOutcome" srv/ai-service.js db/schema.cds` → gravado no trace E no contrato
- [ ] Guarda E call site (visibilidade): `grep -n "ai_conversation_forbidden" srv/ai-service.js` → guarda na leitura E na fase 1 do chat
- [ ] `node test/lib/test-ia-conversa.js` → 30 casos, 0 fail; 10 mutações discriminando; `npm test` → 0 fail (baseline 62 pass preservado + suítes novas)
- [ ] `grep -n "clientTurnId" srv/ai-service.cds db/schema.cds srv/ai-service.js` → contrato + UNIQUE + fast-path E árbitro (guarda e call site dos dois degraus)
- [ ] `grep -n "CITABLE_IDS" srv/lib/ai/context-builder-scoped.js srv/ai-service.js` → enumeração na evidência E validação `⊆` no handler
- [ ] OpenAPI regenerado com `chat`/`conversationStats`/entidades novas e SEM `/Findings`; `npm run lint:docs` → exit 0
- [ ] `/close-dt` executado com prova para: DT-CTX-AI-TX-ABERTA-01 (se R3 medir verde), DT-CTX-AI-LEITURA-SEM-TETO-01, DT-CTX-AI-OPENAPI-META-01; DT-CTX-AI-STREAMING-01 registrada nos DOIS registries
- [ ] Shell: `npm run lint` exit 0; runtime-verbos com os CPs novos; zero ocorrência de seletor de idioma e de entrada de achado no app (`grep -c "explainFinding" apps/ctx-copilot/webapp/controller/*.js` → 0 chamadas de UI)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Medir padrão tx-curta sob `cds.test` (R3 — bloqueador) | espiga em scratch |
| 1 | Schema + retenção (§2, §4.7) | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | `orchestrate` com história + txs próprias; `explainFinding` migra (§4.2) | `srv/lib/ai/orchestration.js`, `srv/ai-service.js` |
| 3 | Planner + validação + executor do spec (§4.3, §4.3b) | `srv/lib/ai/analysis-planner.js`, `context-builder-scoped.js` |
| 4 | Contrato + handler chat + visibilidade + stats (§4.1, §4.4) | `srv/ai-service.cds`, `srv/ai-service.js` |
| 5 | Prompts, políticas, erros, i18n, knobs (§4.5–4.9) | prompts, model-policy, errors, `_i18n` |
| 6 | Baterias novas + mutações (§5.1) | `test/lib/`, `test/integration/` |
| 7 | Docs de API + requests + OpenAPI + params (§4.9) | `docs/api/*`, `docs/runtime/` |
| 8 | App chat-first no shell (§9) + CPs de runtime | `apps/ctx-copilot/*`, `tools/` |
| 9 | Registries de DT (fechar 3, abrir streaming) + suítes/lints vs baseline | `docs/debt/*` |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (Work Zone do assinante) — app EXISTENTE `ctx-copilot`, redesenhado no lugar (P1) |
| **Serviços consumidos** | `/ai` (chat, conversationStats, AiConversations, AiMessages) + `/main` (Systems, Sources, RuleMatrices — seletores) |
| **Roles** | `AI.Read` (feature) + `Viewer` (dados dos seletores) — herdadas das collections existentes (medido na IA-F1) |
| **App de referência** | o próprio `ctx-copilot` v1 (5 superfícies, `shared/Api.js`, `sap-locale` via camada compartilhada — `check-http-lang` proíbe Accept-Language literal) |

### 9.2 Escopo do app

Conversa por escopo, transcript, auditoria por conversa, desempenho minimizável. **Fora de escopo:** explicação pontual embutida em apps de trabalho (usa `explainFinding`; entra quando houver demanda de fragment — gatilho registrado na DT de streaming NÃO; é decisão de produto futura, sede = PLAN do app que a pedir); administração de escopos (vive em `ctx-sources`/`ctx-rules`); exportação de conversa (futuro, junto de relatórios IA-F2).

### 9.4 UX

```
┌ Copiloto MAV Context ─────────────────────────────────────────────┐
│ [Sistema ▾][Conector ▾][Matriz ▾]                 [+ Nova conversa]│
├──────────────────┬────────────────────────────────────────────────┤
│ CONVERSAS        │  IAS Produção · Matriz LGPD        (escopo ⛁)  │
│ ▸ Falhas IAS (3t)│  ┌──────────────────────────────────────────┐  │
│ ▸ Matriz LGPD…   │  │        Como está este sistema? [user] ▐  │  │
│ ▸ …              │  │ ▌[IA] Nos últimos 30 dias, 42 achados…   │  │
│                  │  │      Fontes: (criticality)(auth.failed)  │  │
│ ──────────────── │  │        E os 5 críticos? [user] ▐         │  │
│ ▹ Desempenho     │  │ ▌[IA] Os críticos concentram-se em…      │  │
│   (minimizado)   │  └──────────────────────────────────────────┘  │
│                  │  [sugestões quando vazia: "Resumo do período"…]│
│                  │  [ pergunte sobre este recorte…      (Enviar) ]│
│                  │  ⓘ Conteúdo gerado por IA. Verifique os fatos. │
└──────────────────┴────────────────────────────────────────────────┘
```

Bolhas user/assistant (CSS próprio); resposta renderiza markdown LEVE via `FormattedText` com conversor próprio (escapar HTML primeiro, depois `**negrito**`, listas `- `, quebras) — nunca HTML cru do modelo; sob cada bolha do assistente, chips "Análise aplicada" (período, comparação, filtros, agrupamento — do `plan` do ChatResult; AUSENTES quando `plannerOutcome='FALLBACK'`: a UI não finge recorte que não houve), chips de fontes (SÓ âncoras validadas — §3.5-f) e chips de `followUps` clicáveis que preenchem o campo de pergunta; recusa (FILTERED) = bolha de aviso persistente; `replayed: true` não adiciona bolha duplicada (o turno já está na tela ou chega pelo reload); `truncated` = MessageStrip na bolha; "pensando…" enquanto em voo com Enviar desabilitado; sugestões iniciais i18n por estado de escopo. Painel Desempenho (`Panel expandable`, colapsado por default): `conversationStats` da conversa aberta (turnos, tokens, créditos, latência média, recusas, cortes). Aba/lista CONVERSAS substitui "Gerações registradas": uma linha por conversa (título, escopo, turnos, quando), transcript ao clicar; admins veem as de todos (backend filtra). Escopo congela após o 1º turno (seletores desabilitam; mudou seleção → botão vira "Nova conversa com este escopo").

### 9.5 Fluxo inicial

1. `myScopes` → sem `AI.Read` = tela de bloqueio (padrão v1); 2. carrega seletores (`/main`) + lista de conversas (`/ai/AiConversations?$orderby=lastAt desc&$top=50` — SEM campo de texto pesado); 3. estado default = conversa nova vazia com sugestões; 4. idioma: NENHUMA ação — `sap-locale` da sessão viaja pela camada `Api`.

### 9.6 Regras por role

| Role | Pode ver | Pode executar |
|---|---|---|
| AI.Read (dono) | suas conversas | conversar, continuar as suas |
| + Admin/TenantAdmin | todas as conversas do tenant (auditoria) | continuar SÓ as próprias |

UI esconde; quem barra é o backend (§3.6). Erros mapeados: `ai_conversation_busy` → toast "aguarde a resposta"; `ai_input_too_long` → contador no TextArea (`maxLength` espelha o knob); `ai_scope_not_found` → refresh dos seletores.

### 9.7 Arquivos e integração no shell

Modificar: `view/Copilot.view.xml`, `controller/Copilot.controller.js`, `css/style.css`, `i18n/i18n{,_en}.properties`, `shared/Api.js` (verbos `chat`/`conversationStats`/listas; o verbo `chat` gera o `clientTurnId` por envio e o REUSA no retry automático), `tools/test-verbos-runtime.js`. Sem manifest/rota/tile novos (app e dataSources `/ai`+`/main` já integrados nas 5 superfícies). Rebuild `dist/` + `.mtar` na entrega (R7).

### 9.8 Verificação do frontend

- [ ] CPs runtime novos: fluxo de envio, histórico renderizado, escopo congelado, recusa, truncado, sugestões (incluindo analíticas: "compare com a semana anterior"), chips de análise presentes com `plan` e AUSENTES no `FALLBACK`, Desempenho colapsado por default + valores, lista POR CONVERSA, ausência de seletor de idioma (mutação: reintroduzir → FAIL), envio travado em voo, markdown seguro (input com `<script>` vira texto)
- [ ] `check-i18n` pt×en; `check-urls`; `check-http-lang` (locale só pela camada Api)
- [ ] Acessibilidade das bolhas: remetente + conteúdo legíveis por leitor de tela (labels/papéis ARIA nos containers custom); foco volta ao campo de pergunta após resposta
- [ ] Ponta-a-ponta manual no DEV: cadeia §5.2 elo 5
