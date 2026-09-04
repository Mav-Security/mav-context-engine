# PROMPT — Copiloto conversacional por escopo: conversas persistidas, planner de análise e auditoria por conversa

**Ref:** [PLAN_CTX_IA_CONVERSA.md](PLAN_CTX_IA_CONVERSA.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) (conversa persistida; turno determinístico; regra 6 = planner); implementação de referência: `srv/ai-service.js` (handler IA-F1 inteiro), `srv/lib/ai/context-builder.js:103`, `srv/lib/ai/redactor.js:104`, `srv/lib/ai/orchestration.js:159`; docs: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md), [ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md).
**Pré-requisito:** IA-F1 executada e integrada ([done/PROMPT_CTX_IA_COPILOTO](PROMPT_CTX_IA_COPILOTO.md)) — verificar na ETAPA 0.
**Resultado:** `POST /ai/chat {message, scope, clientTurnId}` cria conversa persistida e responde na língua da sessão com evidência calculada por `AnalysisSpec` validado; a 2ª pergunta carrega o histórico; retry do MESMO `clientTurnId` devolve o turno pronto com `replayed: true` e custo zero; `AiConversations`/`AiMessages`/`AiTraces` mostram a conversa inteira por SQL com o plano aplicado gravado; o app `ctx-copilot` vira chat-first (conversas, transcript, Desempenho minimizável, zero seletor de idioma, zero entrada de achado).

Categoria de criticidade: **CRÍTICO** (persistência transacional multi-tabela por turno, isolamento de tenant/dono, contrato entre serviços `/ai` × shell) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/ai-service.js` (fluxo numerado, `respostaDe`, `_testables`) e `srv/lib/ai/context-builder.js:103` (canônico + hash).
2. **Zero breaking changes** — `explainFinding`, seu `ExplainResult` e a suíte IA-F1 preservados; `AiTraces` só GANHA colunas (e `finding` fica anulável — nunca removido); apps existentes do shell intocados.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-03; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado, env var ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável antes de entrar em caminho de produção — nesta entrega há DOIS: tx curtas desanexadas sob `cds.test` (0.3) e `response_format` JSON no Orchestration (0.4).
7. **Contrato de retorno de lib externa** — o serviço Orchestration (AI Core) controla fluxo, contrato MEDIDO na IA-F1 (2026-09-03): sucesso `200` com `orchestration_result.choices[0].message.content` + `.finish_reason` (`'length'` = truncado) + `usage.{prompt_tokens,completion_tokens}`; bloqueio de filtro `400` com `message` contendo os marcadores `'Filtering Module'` e `'blocked content'` (o cliente IA-F0 embrulha em `ai_call_failed` truncando ~300 chars — os marcadores aparecem antes). Consumo SÓ via `srv/lib/ai/orchestration.js` (ADR-0011).
8. **Pseudonímia é one-way fora do dicionário do turno** — `pseudonimo()` é HMAC; a ÚNICA des-pseudonimização legítima é inverter o dicionário devolvido por `redigirTexto` DENTRO do mesmo turno (valores de filtro do spec). Formato `nome-hex` não casa e-mail/IPv4/UUID — re-varredura é idempotente.
9. **Fast-path de idempotência roda ANTES de qualquer chamada de modelo** — violar a ordem faz o retry pagar o planner em silêncio (custo invisível com contrato "custo zero").

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A IA-F1 entregou `explainFinding` (1 achado → 1 explicação, cache pelo trace) e o app `ctx-copilot` v1 (seleção de achado + régua). Esta entrega o transforma no produto conversacional do PLAN: conversa persistida com escopo-teto (`Systems`/`Sources`/`RuleMatrices`), planner que traduz a pergunta em `AnalysisSpec` validado (agregados = fonte das conclusões; linhas = exemplos), resposta estruturada com âncoras validadas contra `CITABLE_IDS`, idempotência por `clientTurnId` e turno em transações curtas (o pool não fica preso durante a geração — fecha DT-CTX-AI-TX-ABERTA-01). Backend e shell na mesma entrega; PLAN §8 é a ordem.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (+ espigas descartáveis no scratchpad).

PLAN e PROMPT redigidos em 2026-09-03. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito IA-F1 integrado

```bash
grep -n "explainFinding" srv/ai-service.js srv/ai-service.cds        # handler + action presentes
git log --oneline -1 -- srv/ai-service.js
git diff HEAD -- srv/ai-service.js db/schema.cds | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Working tree divergindo de HEAD nos arquivos da IA-F1 → prosseguir com warning + `DT-GIT-PREREQ-IA_CONVERSA` (Alta) na tabela de findings (padrão da casa; o operador commita).

### 0.2 Ancoragem no alvo

- [ ] `grep -n "^entity Systems\|^entity Sources\|^entity RuleMatrices\|^entity Jobs\|^entity Findings\|^entity Events\|^entity AiTraces" db/schema.cds` → linhas ~151/172/285/507/539/459/936
- [ ] `grep -n "system   : Association to Systems" db/schema.cds` → ~227 (Sources→Systems); `grep -n "source        : Association to Sources" db/schema.cds` → ~460 (Events→Sources); `grep -n "matrix      : Association to RuleMatrices" db/schema.cds` → ~545 (Findings→matriz)
- [ ] `grep -n "finding          : Association to Findings not null" db/schema.cds` → ~937 (vai perder o `not null` na ETAPA 1)
- [ ] `grep -c "entity AiConversations\|entity AiMessages" db/schema.cds` → **0** (novas)
- [ ] `grep -n "function mensagens\|async function orchestrate" srv/lib/ai/orchestration.js` → ~77/~159; `grep -n "RETENTION_OWNED" srv/lib/retention.js` → ~76; `grep -n "'finding.explain'" srv/lib/ai/model-policy.js` → ~60; `grep -c "copilot.plan\|copilot.chat" srv/lib/ai/model-policy.js` → **0**
- [ ] `grep -n "module.exports = { redact" srv/lib/ai/redactor.js` → ~139; conferir se `redigirTexto` está exportada — se não, exportá-la (com o dicionário) é parte da ETAPA 3
- [ ] `grep -n "AI_CHAT_" docs/runtime/ENVIRONMENT_PARAMS.md` → **0** (knobs novos); `grep -n "CONTEXT_MAX_ATTRIBUTES" docs/runtime/ENVIRONMENT_PARAMS.md` → presente (~22)
- [ ] Shell: `ls ../mav-context-engine-shell/apps/ctx-copilot/webapp/view/Copilot.view.xml ../mav-context-engine-shell/apps/ctx-copilot/webapp/controller/Copilot.controller.js` → existem; `grep -n "chat" ../mav-context-engine-shell/apps/shared/Api.js` → **0** verbos de conversa

### 0.3 MEDIÇÃO bloqueadora — tx curtas desanexadas sob `cds.test` (PLAN §3.1/R3)

Espiga descartável no scratchpad: subir `cds.test` (SQLite, como `test/integration/test-ai-surface.js`), e num handler de action de teste executar em SEQUÊNCIA `await cds.tx({tenant}, tx => SELECT)` → (sem tx) `await new Promise(r=>setTimeout(r,50))` → `await cds.tx({tenant}, tx => INSERT+SELECT)`, SEM tocar `cds.tx(req)`.
Output esperado: os dois blocos completam, exit 0, **sem deadlock** (a IA-F1 mediu deadlock com tx ANINHADA; aqui é sequencial-desanexado).
**Se travar:** PARAR o redesenho de tx — manter o padrão de tx única da IA-F1 no chat E no explain, registrar o resultado na tabela de findings e manter DT-CTX-AI-TX-ABERTA-01 aberta (fallback previsto no PLAN §6-R3). As demais etapas seguem.

### 0.4 MEDIÇÃO — `response_format` JSON no Orchestration (PLAN §3.5-f)

Espiga contra o Orchestration real (chave via env `AICORE_KEY`, receita da IA-F1): enviar uma geração `gpt-4o-mini` pedindo JSON com `response_format: {type: 'json_object'}` nos `model_params`.
Output esperado: `200` com `content` JSON parseável.
**Se o parâmetro for rejeitado:** decisão JÁ tomada no PLAN — JSON por instrução de prompt + parse robusto com degradação (TC-IAC2-27 cobre); registrar o resultado aqui e seguir.

**Runtime:** as espigas 0.3/0.4 SÃO runtime; nenhum caminho de produção é alterado nesta etapa.

---

## ETAPA 1 — Schema + retenção (Complexidade: Média)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`

### 1.1 Entidades novas + delta de `AiTraces` (PLAN §2, verbatim)

Adicionar após o bloco de `AiTraces`: `AiConversations` (title/system/source/matrix/turns/lastAt/createdBy/createdAt) e `AiMessages` (conversation/seq/role/content/trace/clientTurnId/createdAt) com as DUAS unicidades — `@assert.unique.ordem: [conversation, seq]` e `@assert.unique.turno: [clientTurnId]` (GLOBAL: retry do 1º turno chega sem `conversationId`; comentário do PLAN §2 vai junto). Em `AiTraces`: remover `not null` de `finding`; adicionar `conversation : Association to AiConversations;`, `plan : LargeString;`, `plannerOutcome : String(12);`.

### 1.2 Retenção (PLAN §4.7)

Em `RETENTION_OWNED` (`srv/lib/retention.js:76`), declarar `AiMessages` → `AiTraces` → `AiConversations` — nesta ordem, TODOS antes de `Findings` — chave `createdAt`, knob `RETENTION_FINDINGS_DAYS` (mensagem referencia trace; trace referencia achado e conversa).

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile srv/ --to json > /dev/null` → exit 0
- [ ] `grep -n "assert.unique.turno" db/schema.cds` → 1 linha, chave `[clientTurnId]` (sem conversation)
- [ ] `grep -n "AiMessages\|AiTraces\|AiConversations\|Findings" srv/lib/retention.js | head -6` → ordem declarada correta

**Runtime:**

- [ ] `node test/lib/test-retention-coverage.js` (nome real conferido na ETAPA 0) → exit 0 — as 3 entidades novas cobertas; suíte quebrando por entidade sem decisão = a guarda funcionando: declarar e re-rodar

---

## ETAPA 2 — `orchestrate` com histórico e transações próprias; `explainFinding` migrado (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/orchestration.js`, `srv/ai-service.js`, `srv/lib/ai/*` call sites

> CONDICIONAL ao resultado da 0.3: se a medição travou, executar SOMENTE o item 2.1 (histórico) mantendo o parâmetro `db`, e pular 2.2/2.3 registrando o finding.

### 2.1 Histórico multi-turno

`mensagens(input, system, history = [])` monta `[system?, ...history, {role:'user', content: input}]`; `orchestrate` ganha `history` e o repassa. `history` chega JÁ pseudonimizado (Diretiva 8).

### 2.2 Transações curtas próprias (PLAN §4.2)

`orchestrate` perde `db`: gate de budget lê em `cds.tx({tenant})` curta própria; a chamada HTTP roda SEM transação; `metering.record` (inclusive `usageDeErro` no catch) grava em `cds.tx({tenant})` curta própria. Atualizar TODOS os call sites (`grep -rn "orchestrate({" srv/` — explain, sonda `ai.ping`, testes).

### 2.3 `explainFinding` no mesmo padrão

Handler deixa de usar `cds.tx(req)`: fase de leitura (contexto+cache) em tx curta desanexada; geração fora; INSERT do trace em tx curta. Fluxo e comentários preservados.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "async function orchestrate" -A1 srv/lib/ai/orchestration.js` → assinatura com `history`, sem `db`
- [ ] `grep -c "cds.tx(req)" srv/ai-service.js` → 0

**Runtime:**

- [ ] `node test/lib/test-ia-copiloto.js` → `22 casos, nenhum falhou` (regressão IA-F1 zero — ajustar STUBS ao contrato novo é esperado; defeito de produção não)
- [ ] `timeout 250 node test/integration/test-ai-surface.js` → `6 caso(s), nenhum falhou`

---

## ETAPA 3 — Planner de análise (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/analysis-planner.js` (novo), `srv/lib/ai/redactor.js`

### 3.1 `redigirTexto` devolve o dicionário do turno

Estender para retornar `{ texto, dicionario }` (Map raw→pseudônimo) SEM quebrar call sites existentes (novo export `redigirTextoComDicionario` se preciso — decidir pelo menor diff).

### 3.2 `analysis-planner.js` (PLAN §4.3, §3.5-a/b/c/d)

- `ANALYSIS_VIEWS` congelado: `findings` (dimensões `criticality|status|rule|matrix|source|system|day` + chaves do catálogo de vocabulário; métrica `count`) e `jobs` (dimensões `kind|status|source|matrix|day`; métricas `count|avgAttempts`).
- `planAnalysis({tenant, question, scopeNames, cds, logger})` → `orchestrate` com `copilot.plan` → spec bruto (JSON parse; falha → `null`).
- `validateSpec(spec, {scope, turnDict, views, maxDays, maxRows})` → `{applied, outcome}`: campo/métrica/agrupamento fora da vista → descarta (clamp) ou `FALLBACK` (plano inteiro inválido); `period`/`limit` clampados aos knobs; filtros ANDados com o escopo (NUNCA alargam); valores de filtro des-pseudonimizados pelo `turnDict` invertido; referência por nome resolve por lookup tenant-scoped `name→ID` (ambíguo/inexistente → nota de evidência); pergunta sem recorte → `DEFAULT_SPEC` com `outcome: 'DEFAULT'`. Exceção qualquer → `{applied: DEFAULT_SPEC, outcome: 'FALLBACK'}` — nunca propaga.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "ANALYSIS_VIEWS" srv/lib/ai/analysis-planner.js` → registry congelado com 2 vistas; `node --check srv/lib/ai/analysis-planner.js` → exit 0

**Runtime:** coberto pela bateria da ETAPA 7 (TC-IAC2-18..24) — módulo puro sem efeito próprio até o handler existir.

---

## ETAPA 4 — Executor do spec (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/context-builder-scoped.js` (novo)

`buildScopedContext(db, cds, {scope, spec, nowMs, maxFindings, maxAttrs})` → `{context, contextHash, scopeNames}` (PLAN §4.3b, §3.5-e/f): agregados/séries calculados NO BANCO (deltas no perímetro; `comparisonPeriod` = mesma consulta na janela deslocada, `current`/`previous`); linhas top-K sob `examples`; **toda lista truncada declara o universo** (`topRules: top 5 de N`; `examples: K de M`); `CITABLE_IDS` enumera exatamente os elementos presentes (`agg:*`, `series:*`, `finding:<uuid>`, `job:<uuid>`, `rule:<uuid>`); janelas ancoradas no dia UTC; hash canônico ANTES da redação (helper da IA-F1); `spec` OBRIGATÓRIO.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "CITABLE_IDS\|examples\|universo" srv/lib/ai/context-builder-scoped.js` → presentes; `node --check` exit 0

**Runtime:** coberto pela bateria da ETAPA 7 (TC-IAC2-3/17/28).

---

## ETAPA 5 — Contrato + handler `chat` + visibilidade (Complexidade: Alta)

**Arquivos:** `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/errors.js`, `srv/_i18n/*`

### 5.1 Contrato (PLAN §4.1 verbatim)

`@title`/`@Core.Description` no serviço; action `chat(conversation, message, scope, clientTurnId)`; `ScopeInput`; `ChatResult` completo (com `plan`, `plannerOutcome`, `followUps`, `replayed`, `truncated`, custo); function `conversationStats`; projeções `@readonly` `AiConversations`/`AiMessages` com IDs achatados e associações EXCLUÍDAS (lição IA-F1: associação exposta abre porta lateral).

### 5.2 Handler `chat` (PLAN §3.3/§4.4 — a ordem é o desenho)

tx0 fast-path (`clientTurnId` persistido no tenant? confere dono; achou → monta ChatResult do turno pronto, `replayed: true` — ANTES do planner, Diretiva 9) → validações tipadas (`ai_input_too_long`, `ai_conversation_not_found`/`_forbidden`, `ai_scope_not_found`) → redação da pergunta + dicionário → `planAnalysis` (fora de tx) → tx1: conversa (criar com escopo validado/título=1ª msg truncada | carregar) + `validateSpec` + `buildScopedContext` + histórico (M turnos, msg ≤2000 chars) → redação evidência+histórico → geração `copilot.chat` fora de tx → parse `{answer, anchorIds, followUps}` com degradação (JSON quebrado → texto bruto + vazios) + `anchorIds ⊆ CITABLE_IDS` (inválidas descartadas) + `followUps` ≤3×80 chars → tx2: re-lê `turns` (≠ → `ai_conversation_busy`), INSERT user msg + assistant msg + trace (`plan`, `plannerOutcome`, tokens TOTAIS plan+chat), `turns+1`, `lastAt`; colisão em `ordem` → busy; colisão em `turno` → relê o vencedor e devolve `replayed: true`. FILTERED (no plan OU no chat) = desfecho no resultado + assistant msg `content` nulo persistida (regime IA-F1).

### 5.3 Visibilidade por dono (PLAN §3.6)

Handler de leitura das 3 projeções: sem `Admin`/`TenantAdmin`, filtra `createdBy = req.user.id`; `chat` em conversa de outro dono → `ai_conversation_forbidden` (guarda E call site — os dois lados citados no relatório).

### 5.4 Erros + i18n

`ai_scope_not_found`, `ai_conversation_not_found`, `ai_conversation_forbidden`, `ai_conversation_busy`, `ai_input_too_long` em `srv/lib/errors.js` + `_i18n` pt/en + família correta no [contrato de erro](../../api/00_Contrato_de_Erro.md); contract-sync verde.

### Validação da Etapa 5

**Estática:**

- [ ] `npx cds compile srv/ --to json > /dev/null` → exit 0; `grep -c "excluding" srv/ai-service.cds` → ≥3
- [ ] `grep -n "CITABLE_IDS" srv/ai-service.js` → validação `⊆` presente no handler (call site da guarda da ETAPA 4)

**Runtime:** bateria da ETAPA 7 + integração da ETAPA 8.

---

## ETAPA 6 — Prompts versionados + política (Complexidade: Média)

**Arquivos:** `srv/ai/prompts/plan-analysis.v1.md`, `srv/ai/prompts/chat-scoped.v1.md`, `srv/lib/ai/model-policy.js`

Escrever os dois prompts pelo PLAN §4.5 — `plan-analysis.v1`: system com o schema das vistas + 3 exemplos few-shot (comparação de período; filtro criticidade+48h; ranking por fonte) + "responda SÓ o JSON"; user `SCOPE:`+`QUESTION:`. `chat-scoped.v1`: system com papel, números SÓ dos agregados (linhas `examples` são ilustração), histórico é JANELA (nunca afirmar sobre turnos fora dela), pseudônimos são rótulos estáveis, fora-do-escopo → sugerir nova conversa, responder em `{locale}`, devolver JSON `{answer, anchorIds, followUps}` com `anchorIds` SÓ de `CITABLE_IDS`; user `CONTEXT:`+`QUESTION:`. Política: `copilot.plan` (max_tokens 300) e `copilot.chat` (max_tokens 700), ambos `CONTENT_SAFETY_ESTRITO`; incluir `response_format` JSON conforme a medição 0.4.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "copilot.plan\|copilot.chat" srv/lib/ai/model-policy.js` → 2 operações; `grep -c "CITABLE_IDS" srv/ai/prompts/chat-scoped.v1.md` → ≥1; `grep -c "JANELA\|janela" srv/ai/prompts/chat-scoped.v1.md` → ≥1

**Runtime:** `node -e "const r=require('./srv/lib/ai/prompt-registry');const a=r.load('plan-analysis','v1');const b=r.load('chat-scoped','v1');console.log(!!a.system, !!b.system)"` → `true true`

---

## ETAPA 7 — Bateria unitária discriminadora (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-conversa.js` (novo)

28 casos TC-IAC2-1..28 EXATAMENTE como a tabela do PLAN §5.1 (mini-ql/fakeDb + dublês no padrão de `test/lib/test-ia-copiloto.js`; asserções por `includes()` literais — regex em geradores quebra, lição IA-F1). Prova por mutação (reverter após cada, conferir por hash — `git diff` não serve em arquivo novo):

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M1 | remover `history` de `mensagens()` | TC-IAC2-2 |
| M2 | remover o WHERE de escopo do executor | TC-IAC2-3 |
| M3 | remover o re-check de `turns` na fase 2 | TC-IAC2-7 |
| M4 | remover a guarda de dono da leitura | TC-IAC2-8 |
| M5 | `validateSpec` aceita campo fora da vista | TC-IAC2-20 |
| M6 | remover o AND do escopo na interseção | TC-IAC2-22 |
| M7 | remover o filtro `anchorIds ⊆ CITABLE_IDS` | TC-IAC2-26 |
| M8 | remover fast-path E árbitro `turno` | TC-IAC2-25 |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-IAC2-" test/lib/test-ia-conversa.js` → ≥28

**Runtime:**

- [ ] `node test/lib/test-ia-conversa.js` → `28 casos, nenhum falhou`, exit 0
- [ ] Cada M1–M8 → exit 1 apontando o caso esperado; hash do arquivo idêntico antes/depois de cada revert

---

## ETAPA 8 — Integração com serviço real (Complexidade: Média)

**Arquivos:** `test/integration/test-ai-chat-surface.js` (novo)

`cds.test` + SQLite, dublê `_setHttp` (**rotear `/completion` PRIMEIRO** — a URL contém "deployments", lição IA-F1), isolamento POR DADO. Casos mínimos: conversa 2 turnos ponta a ponta pela action (histórico no 2º prompt do dublê), retry idempotente das DUAS variantes (com e sem `conversation`), FILTERED persistido, visibilidade dono×admin pela projeção, `conversationStats` sem tocar `output`, tx curtas (TC-IAC2-15: spans do dublê de `cds.tx` — nenhum span aberto cruza o span do HTTP; CONDICIONAL à 0.3).

### Validação da Etapa 8

**Estática:** `grep -c "caso\|TC-" test/integration/test-ai-chat-surface.js` → ≥7 casos.

**Runtime:**

- [ ] `timeout 300 node test/integration/test-ai-chat-surface.js` → `N caso(s), nenhum falhou`, exit 0 (anotar N real)

---

## ETAPA 9 — Docs de API, requests, OpenAPI e parâmetros (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado), `docs/runtime/ENVIRONMENT_PARAMS.md`

Doc 07: seções da conversa (contrato `chat` com os 3 desfechos + replay + FILTERED, duas-camadas de recorte, planner e vistas, visibilidade, stats). `ia.http`: requests de conversa completos (criar, continuar, retry com mesmo `clientTurnId`, stats, listas). `npm run gen:openapi` — conferir que `/chat`, `/conversationStats`, `/AiConversations`, `/AiMessages` aparecem e `/Findings` NÃO. ENVIRONMENT_PARAMS: 6 knobs novos (`AI_CHAT_HISTORY_MAX_TURNS` 8, `AI_CHAT_CONTEXT_MAX_FINDINGS` 10, `AI_CHAT_FINDING_ATTRS` 8, `AI_CHAT_INPUT_MAX_CHARS` 4000, `AI_CHAT_SPEC_MAX_DAYS` 90, `AI_CHAT_SPEC_MAX_ROWS` 50) no formato da tabela.

### Validação da Etapa 9

**Estática:**

- [ ] `grep -c "AI_CHAT_" docs/runtime/ENVIRONMENT_PARAMS.md` → ≥6; `grep -n "clientTurnId" docs/api/07_IA_Copiloto.md docs/api/requests/ia.http` → presentes
- [ ] `node scripts/gen-openapi.js --check` → exit 0; `grep -c "\"/Findings\"" docs/api/openapi/ai-assist.v1.json` → 0
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação e artefato gerado; o gerador já foi exercitado.

---

## ETAPA 10 — Shell: `ctx-copilot` chat-first (Complexidade: Alta)

**Arquivos:** `../mav-context-engine-shell/apps/ctx-copilot/webapp/{view,controller,css,i18n}/*`, `../mav-context-engine-shell/apps/shared/Api.js`, `../mav-context-engine-shell/tools/test-verbos-runtime.js`

Redesenho pelo PLAN §9 (layout §9.4): coluna Conversas + painel Desempenho colapsado (via `conversationStats`); chat com bolhas, markdown leve SEGURO (escapar primeiro; `<script>` vira texto), chips Análise aplicada (ausentes no `FALLBACK`), chips de fontes validadas, `followUps` clicáveis, recusa/truncado por bolha, sugestões iniciais (incluindo analíticas), envio travado em voo, ARIA nas bolhas; seletores de escopo congelam após 1º turno; ZERO seletor de idioma, ZERO entrada de achado (`explainFinding` sai da UI). `Api.js`: verbos `chat` (gera `clientTurnId` por envio, REUSA no retry), `conversationStats`, listas SEM campo de texto pesado; locale só pela camada (check-http-lang). CPs novos no runner (lista do §9.8, com mutações no padrão do shell — inclusive reintroduzir seletor de idioma → FAIL). Rebuild `dist/` + `.mtar` (mtime do OneDrive: re-empacotar no falso vermelho).

### Validação da Etapa 10

**Estática:** `cd ../mav-context-engine-shell && npm run lint` → exit 0 (todas as superfícies).

**Runtime:**

- [ ] `node tools/test-verbos-runtime.js` (do lint) → contagem sobe vs baseline (anotar N), 0 fail; mutações do shell discriminando
- [ ] `grep -c "explainFinding" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 0 chamadas de UI

---

## ETAPA 11 — Deploy DEV + cadeia de observação (Complexidade: Média)

**Arquivos:** somente execução (builds via junção ASCII `C:\mavctxbe` — guard `ID: mav-context-engine`; `mbt.exe` do caminho ASCII).

Build + deploy dos 2 MTAs (backend com `rm -f mta_archives/*.mtar` prévio; conferir `resources.tgz` no assinante se coluna nova não chegar). Depois, a cadeia do PLAN §5.2 com token real (receita IA-F1: creds via `cf ssh`, tenant `90ea880a-…`):

1. `POST /ai/chat` turno 1 (escopo = 1 sistema real) → 200, `conversationId`, resposta na língua da sessão
2. turno 2 analítico ("compare com a semana anterior, só críticos") → números das DUAS janelas; `plan` no resultado
3. **retry do turno 2 com o MESMO `clientTurnId`** → `replayed: true`, custo zero
4. SQL bruto no droplet (`cf ssh` + probe Node, receita IA-F1): `ai_messages` 4 linhas ordenadas; `ai_traces` 2 com `plan`/`planner_outcome`; espelho `aiTokens` = soma; `AiConsumptionCounters` com `copilot.plan.calls=2` e `copilot.chat.calls=2` (o retry NÃO soma)
5. UI standalone: lista por CONVERSA, transcript 4 bolhas, Desempenho com os números do elo 4

Output esperado de cada elo colado verbatim na tabela de findings. Tile no Work Zone = atualização de content channel (ato do operador; indisponível → DT-VALIDATION-RUNTIME-PENDING com os 3 campos).

---

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 12.1 Dívidas resolvidas por este PROMPT (via `/close-dt`, uma a uma, com as 3 portas)

- [ ] `DT-CTX-AI-TX-ABERTA-01` — SOMENTE se a 0.3 mediu verde e a ETAPA 2 completou (prova: TC-IAC2-15 + spans)
- [ ] `DT-CTX-AI-LEITURA-SEM-TETO-01` — UI nova não arrasta `output` (prova: verbo de lista + `conversationStats`)
- [ ] `DT-CTX-AI-OPENAPI-META-01` — `@title`/`@Core.Description` + OpenAPI regenerado

### 12.2 Dívidas novas residuais

- [ ] `DT-CTX-AI-STREAMING-01` (Média) nos DOIS registries: resposta não transmitida em stream; gatilho = feedback de latência da validação da IA-F1c/conversa.
- [ ] Nota das entidades novas no programa `@PersonalData` (ADR-0018) — registrar como observação na DT existente do programa, se houver; senão, DT nova Baixa.

### 12.3 Arquivamento do par (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

- [ ] Nota `✅ EXECUTADO E VALIDADO EM RUNTIME` + Status `Executado` no PLAN; `mv` do par para `docs/work/done/`; links cruzados corrigidos (`grep -rln "work/PROMPT_CTX_IA_CONVERSA\|work/PLAN_CTX_IA_CONVERSA" docs/ | grep -v done`→ 0); estado master §11.6 + ROTEIRO §5 atualizados; `npm run gen:index` + `npm run lint:docs` → exit 0.

### Validação da Etapa 12

- [ ] `grep -r "DT-CTX-AI-TX-ABERTA-01\|DT-CTX-AI-LEITURA-SEM-TETO-01\|DT-CTX-AI-OPENAPI-META-01" docs/debt/` → 0 (se fechadas); `grep -c "DT-CTX-AI-STREAMING-01" docs/debt/DIVIDAS_PENDENTES.md` → 1

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + medições bloqueadoras (tx curtas; response_format) | Baixa | leitura + espigas |
| 1 | Schema (2 entidades, delta AiTraces) + retenção | Média | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | `orchestrate` (history + txs próprias) + explain migrado | Alta | `srv/lib/ai/orchestration.js`, `srv/ai-service.js` |
| 3 | Planner (vistas, validateSpec, dicionário) | Alta | `srv/lib/ai/analysis-planner.js`, redactor |
| 4 | Executor do spec (agregados/exemplos/CITABLE_IDS) | Alta | `srv/lib/ai/context-builder-scoped.js` |
| 5 | Contrato + handler chat + visibilidade + erros | Alta | `srv/ai-service.cds`, `srv/ai-service.js`, errors/i18n |
| 6 | Prompts + política (2 operações) | Média | `srv/ai/prompts/*`, model-policy |
| 7 | Bateria unitária 28 casos + 8 mutações | Alta | `test/lib/test-ia-conversa.js` |
| 8 | Integração cds.test | Média | `test/integration/test-ai-chat-surface.js` |
| 9 | Docs API + OpenAPI + 6 knobs | Baixa | `docs/api/*`, `docs/runtime/*` |
| 10 | Shell chat-first + CPs + rebuild | Alta | `apps/ctx-copilot/*`, `shared/Api.js`, tools |
| 11 | Deploy DEV + cadeia de 5 elos | Média | somente execução |
| 12 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 (3 e 4 são independentes entre si; 9 pode correr após 5; 10 depende de 5/6 pelo contrato).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.1 | Alta | Working tree diverge de HEAD em 7 arquivos (`db/schema.cds`, `srv/lib/ai/*`, `srv/lib/errors.js`, `srv/lib/retention.js`, `srv/service.js`, `srv/connectors/normalize.js`): é a **própria IA-F1** ainda não commitada pelo operador | O código do pré-requisito está presente e executável na working tree; só não está integrado na main | Prosseguido com warning conforme ETAPA 0.1 → `DT-GIT-PREREQ-IA_CONVERSA` (git é ato exclusivo do operador) |
| F2 | 0.2 | Info | `redigirTexto` existe em `srv/lib/ai/redactor.js` mas **não é exportada** (`module.exports:139` traz só `redact`, `chavesPessoais`, `pseudonimo`, `MASKING_PROFILE`, `_clearCatalog`) | O planner precisa dela e do dicionário do turno | Previsto na ETAPA 3.1 — exportação + dicionário fazem parte da entrega |
| F3 | 0.3 | Info | Espiga com SQLite `:memory:` mediu o VÁCUO: com pool, cada conexão in-memory é um banco distinto (o 2º ciclo viu `no such table`) — não era deadlock | Um teste de concorrência sobre `:memory:` provaria nada | Espiga refeita com SQLite em ARQUIVO; medição válida obtida (ver F4) |
| F4 | 0.3 | Info | **MEDIÇÃO BLOQUEADORA VERDE** — padrão tx-curta → gap sem transação → tx-curta NÃO trava: `antes=0 depois=1` num ciclo e `antes=1 depois=2 \| antes=1 depois=3` em dois ciclos CONCORRENTES | O deadlock da IA-F1 era exclusivo de tx ANINHADA; o desenho sequencial-desanexado do PLAN §3.1 é viável | ETAPA 2 autorizada; `DT-CTX-AI-TX-ABERTA-01` passa a ser fechável nesta entrega |
| F5 | 0.4 | Info | **MEDIÇÃO VERDE** — `response_format: {type:'json_object'}` é ACEITO pelo Orchestration: `HTTP OK, finish=stop, JSON parseável=true, tokens=60+87`; controle sem o parâmetro também respondeu JSON (por instrução), mas sem garantia estrutural | A resposta estruturada `{answer, anchorIds, followUps}` do §3.5-f tem garantia do serviço, não sorte de prompt | `response_format` incluído nas políticas `copilot.plan` e `copilot.chat` (ETAPA 6) |
| F6 | 0.4 | Baixa | O dump de erro do SDK trouxe o **token de acesso** no `config.headers.authorization` ao serializar a exceção | Credencial em log/arquivo de diagnóstico | Arquivo de saída removido no mesmo turno; probes futuros devem imprimir só `e.response.data`, nunca o objeto de erro inteiro |
| F7 | 9 | Média | `conversationStats` é **function**, não action: a invocação é `GET /ai/conversationStats(conversation=<uuid>)`, e o PROMPT/briefing do shell dizia POST com corpo | O app chamaria por um verbo que o CAP não expõe; um CP escrito contra POST provaria o dublê, não o contrato | Corrigido nos docs e no shell (`Api.js` + CP18, com allowlist de UUID antes de montar a URL — `Edm.Guid` é literal sem aspas); mutação (g) reprova se voltar a sair por POST |
| F8 | 10 | Info | `class` não aceita binding em view XML do UI5 | As bolhas não podiam alternar estilo por `role` da mensagem | Papel exposto como `CustomData` (`data-ctxrole`) e o CSS seleciona por atributo |
| F9 | 10 | Média | Um `clientTurnId` previsível (fallback `Math.random`) colidiria na UNIQUE **global** e o retry devolveria o turno de OUTRO usuário | Vazamento cross-user pela porta da idempotência | Duas defesas independentes: o verbo do shell recusa gerar id sem fonte criptográfica (`err.noCrypto`), e o backend **confere o dono** em `turnoPersistido` — no fast-path E no caminho de colisão (`srv/ai-service.js:511-522`, chamado em `:662` e `:864`), devolvendo `null` (segue como turno novo / `ai_conversation_busy`) quando a conversa é de outro dono |
| F10 | 10 | Info | `AiMessages` não publica `plan`/`anchors` (vivem no trace), então bolhas remontadas do histórico não têm como exibir chips | Inventá-los afirmaria um recorte que a tela não leu | Ausência assumida e ASSERIDA (CP3 do shell reprova se aparecerem) — mesma regra do `FALLBACK` |
| F12 | 7 | **Alta** | **DEFEITO REAL achado pela bateria**: o executor fazia `String(descritor)` sobre os objetos de `groupBy` que o planner entrega — `String({field:'day',…})` = `"[object Object]"`, então **nenhum agrupamento planejado jamais foi executado** (coluna inexistente, em silêncio) | "agrupe por dia/regra/fonte" produzia agregado errado com a suíte verde | Corrigido na ETAPA 7; caso que invoca o caminho (não confere existência de código) |
| F13 | 7-8 | Info | Instrumentação de spans (TC-IAC2-15) construída com 3 defesas contra medir o vácuo: contador de `cds.tx(ctx)` sem callback (faz o caso FALHAR dizendo que a medição não vale), controle do detector, e exigência de ORDEM (tx fechou antes / abriu depois), não só ausência | Sem elas, "zero spans abertos" poderia ser um detector quebrado | É a prova que fecha DT-CTX-AI-TX-ABERTA-01 |
| F14 | 8 | **Alta** | `test-referential-map.js` (TC-GRD-13) reprovou: as 3 associações novas de `AiConversations` (system/source/matrix) não tinham decisão de integridade declarada — **guarda executável do repo funcionando** | Sem decisão, apagar um Source deixaria a conversa apontando para o nada | Declaradas `LIMPA` em `srv/lib/referential-integrity.js` (conversa é registro de diálogo, não evidência; `BLOQUEIA` faria "já conversei sobre este sistema" virar trava permanente de exclusão) |
| F15 | 9 | **CRÍTICA** | **Revisão adversarial (5 dimensões × 3 céticos): 22 confirmados / 4 refutados.** Causa-raiz dos 4 críticos de planner: **duas allowlists divergentes** — `validateSpec` aceitava filtro/`groupBy` por chave do vocabulário (`actorId`, `ip`) e por `day`, devolvia `PLANNED` sem nota, e o executor descartava em silêncio: o CQN saía só com escopo+janela | O trace e os chips **afirmavam um recorte que nunca virou consulta**; o modelo recebia o total do escopo e responderia "existem 1.284 achados de P000123" — a exata família de defeito que esta entrega existe para impedir | Arquitetura da correção: **o executor vira a fonte da verdade** do `plan` persistido; o planner só aceita o que o executor executa (descarte com NOTA); as notas chegam ao modelo; o prompt para de prometer o que não existe |
| F16 | 9 | **CRÍTICA** | Nomes do escopo (`Systems`/`Sources`/`RuleMatrices`) iam **crus** ao provedor no prompt do planner — `System.name` é texto livre do cliente e pode conter e-mail; pior, o MESMO provedor recebia o valor cru (planner) e o pseudônimo (chat) | Vazamento de dado pessoal **e** entrega da correlação pseudônimo→valor que a pseudonimização existe para impedir; viola ADR-0038 r.6 | Nomes passam pelo `redigirTextoComDicionario` com o dicionário do turno antes do planner |
| F17 | 9 | **CRÍTICA** | Operador `ne`, **prometido ao modelo pelo prompt**, não estava em `FILTER_OPS` e o normalizador fazia fallback para `eq` — devolvendo o **complemento exato** do pedido ("tudo exceto X" vira "igual a X") | Resposta descreve o oposto do que foi perguntado, com convicção | `ne` incluído (o executor já o implementa) e operador desconhecido passa a DESCARTAR com nota — inverter predicado nunca é degradação aceitável |
| F18 | 9 | **CRÍTICA** | Notas do `validateSpec` (`filter_ref_not_found`, `pseudonym_unresolved`) nunca chegavam ao contexto: "matriz LGPD" que não resolve vira filtro por ID inexistente → zero achados | O modelo lê zero como "não há achados" — **falso negativo com confiança**, o oposto do que a nota existe para evitar | `buildScopedContext` semeia as notas do plano; regra nova no prompt obriga a explicar a lacuna |
| F19 | 9 | Alta | Janela de comparação enviesada: a atual terminava no **fim do dia UTC de hoje** (futuro, dia incompleto) e a anterior era completa | Todo delta nascia torto para baixo — "caiu 12%" sem ter caído | Janelas simétricas + `analysis.period` declara ao modelo qual janela ele lê |
| F20 | 9 | Alta | **App não inicializava em runtime real**: o seletor de conector pedia `Sources?$select=ID,name`, mas `Sources` não tem coluna `name` (é `destinationName`) → 400 do MainService | Tela morreria no carregamento — e o CP passava verde porque o **dublê aceitava qualquer `$select`** | Corrigido; e o dublê passa a recusar coluna inexistente (a lição vale mais que o conserto) |
| F21 | 9 | Média | `tx2` commitava PARCIAL: com `turns` afetando 0 linhas, os INSERTs de trace e das 2 mensagens já tinham ocorrido e o `return false` não desfazia nada | A promessa "nada meio-gravado" era falsa nesse caminho | Exceção sentinela força rollback; a tradução para `ai_conversation_busy` acontece fora da tx |
| F22 | 9 | Info | **4 achados REFUTADOS** pelos céticos, todos pelo motivo certo: eram **decisões explícitas do PLAN** implementadas fielmente (busca do fast-path sem exigir `conversation`; reenvio manual com id novo; beco do `clientTurnId` alheio; `in` sem teto) | — | Nenhuma ação; a refutação é o resultado esperado quando o código segue o desenho |
| F11 | 10 | Info | `mbt.exe` precisa ser invocado pelo caminho ASCII **e** pela junção `C:\mavctxbuild`: pelo Git Bash ele resolve o próprio executável para o caminho acentuado e o make morre | Build do shell falhava de forma opaca | Invocação corrigida; `check-dist` fechou sem falso vermelho de mtime desta vez |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência transacional por turno, isolamento de tenant/dono, contrato `/ai` × shell)

### Resumo de mudanças (factual)

- 2 entidades novas (`AiConversations`, `AiMessages`) + 3 colunas e 1 anulabilidade em `AiTraces`
- `orchestrate` sem `db` (txs curtas próprias) + histórico multi-turno; `explainFinding` migrado ao padrão
- Action `chat` com fast-path de idempotência + planner (`copilot.plan`) + executor de `AnalysisSpec` + resposta estruturada validada
- App `ctx-copilot` redesenhado chat-first; verbos novos na camada `Api`

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| UNIQUE | `AiMessages.turno [clientTurnId]` | retry não cria 2ª linha | 2× POST mesmo id → `SELECT count(*) FROM ai_messages WHERE clientturnid='…'` → 1 |
| UNIQUE | `AiMessages.ordem [conversation, seq]` | corrida de turno → 409 tipado | 2 POSTs concorrentes ids distintos → 1 sucesso + 1 `ai_conversation_busy` |
| Coluna | `ai_traces.plan` / `planner_outcome` | spec aplicado gravado por turno de chat | `SELECT planner_outcome, length(plan) FROM ai_traces WHERE conversation_id IS NOT NULL` |
| Guarda | `anchorIds ⊆ CITABLE_IDS` (handler) | chip nunca aponta p/ elemento inexistente | dublê devolve id falso → resultado sem ele (TC-IAC2-26) |
| Fluxo | txs curtas | nenhuma tx cruza o HTTP | TC-IAC2-15 (spans) + pool do tenant estável sob 3 chats concorrentes |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| Orchestration (AI Core) | POST `/completion` | `orchestration_result.choices[0].message.content` + `finish_reason` + `usage.*`; filtro = 400 com `'Filtering Module'`/`'blocked content'` | medido IA-F1 2026-09-03 (`srv/ai-service.js` bloco CONTENT_FILTER_MARKERS) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| retry cobra 2× e duplica turno | fast-path ausente/depois do planner, ou UNIQUE `turno` por conversa |
| "existem 10 falhas" com 1.284 no banco | `examples` sem rótulo/universo ou prompt sem a regra de agregados |
| chip de fonte sem elemento correspondente | validação `⊆ CITABLE_IDS` removida do handler |
| conversa de outro usuário legível | guarda de dono fora do handler de leitura |
| pool esgota com poucos usuários | tx atravessando a geração (regressão da ETAPA 2) |

### Comandos de smoke profundo

```bash
# 1) turno + retry idempotente (token real; SRV/TOK da receita IA-F1)
curl -s -X POST "$SRV/ai/chat" -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"message":"como está?","scope":{},"clientTurnId":"11111111-1111-4111-8111-111111111111"}'
# repetir o MESMO body → "replayed":true e mesmos tokens
# 2) traces do chat no droplet
# SELECT planner_outcome, prompt_tokens, completion_tokens FROM ai_traces WHERE conversation_id IS NOT NULL
```

### Cobertura runtime conhecida

- **Suíte default:** TC-IAC2-1..28 (unit) + integração cds.test; IA-F1 (22+6) como regressão.
- **Opt-in / E2E:** cadeia da ETAPA 11 contra o DEV (token real).
- **Smoke manual obrigatório:** clique real no Work Zone após atualização do content channel (operador).
