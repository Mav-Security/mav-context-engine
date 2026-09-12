# PROMPT — Copiloto: bifurcar a conversa com o contexto herdado à vista, e o ambiente na barra de envio

**Ref:** [PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md](PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md) (fonte da verdade — este PROMPT executa, não re-decide; em especial §0 P1–P10, §3.1 (resumo gerado com fallback), §3.2 (`prepareBranch` antes do envio; o cliente devolve o texto exibido), §3.3 (`chat-scoped.v2`) e §9 (barra de envio)). Moldes: `srv/ai-service.js:396-430` (`gerarTitulo` — geração pequena que nunca rejeita, com `usageOut` e reversão de pseudônimos), `srv/ai-service.js:945-969` (validação de estado em tx curta; dono), `srv/ai-service.js:1059-1067` (conversa nova em memória; a tx2 grava `...conversa`, `:1236-1238`), `srv/ai-service.js:609` (`historicoParaPrompt`), `srv/ai/prompts/chat-title.v1.md` (formato de prompt), `srv/lib/ai/model-policy.js:130-135` (política do título), `test/lib/test-ia-conversa.js:473-476,536-573,3605-3637` (dublê por teto; TC-TIT-1), `test/integration/test-ai-chat-surface.js:120-166` (`tipoDe`), `apps/ctx-copilot/webapp/controller/Copilot.controller.js:707-761,901-1004,1024-1139` (conversa nova, abrir conversa, enviar), `apps/ctx-copilot/webapp/view/Copilot.view.xml:246-395,618-671` (cabeçalho, barra de envio), `tools/test-verbos-runtime.js:2606-2800,6208-6432` (`montarChat`; TC-OUT-1..5). Docs: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md), [ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md), [00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md).
**Pré-requisito:** [PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO](PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) executado (parcial: falta tela) e **deployado no DEV em 2026-09-10** — o título gerado, `onAskElsewhere` e a faixa com o link existem no working tree dos dois repositórios (não commitados; ver ETAPA 0.1).
**Resultado:** No DEV: (1) numa conversa com turnos, o botão **Bifurcar conversa** na barra de envio abre uma conversa nova que mostra, antes de qualquer pergunta, o cartão "Contexto herdado da conversa «título»" com o resumo, os seletores **Sistema** e **Fonte de dados** destravados com o ambiente da origem, e a última pergunta no rascunho; trocar o Sistema e enviar produz `POST /ai/chat` com `scope.system`, `branchOf` e `branchContext` (o texto do cartão) e sem `conversation`; (2) `AiConversations` da conversa nova tem `branchOf_ID` = origem e `branchContext` = o texto exibido; a origem fica intacta; (3) todo turno da conversa bifurcada leva o bloco `INHERITED CONTEXT` ao modelo, pseudonimizado; (4) o cabeçalho da conversa tem só título, subtítulo do ambiente, Desempenho e Ajuda; (5) `AI_CHAT_BRANCH_SUMMARY_GENERATED=false` ou falha da geração cai no trecho literal, e a bifurcação funciona igual.
**Status (2026-09-10):** **CONCLUÍDO** — ETAPAs 0 a 10 executadas, os dois MTAs no DEV (`EXIT_DEPLOY=0` ×2) e **validados em tela e no banco** no mesmo dia; par arquivado em `done/` junto com o do título. Backend **66/65/0/1** (`test-ia-conversa` em **79**, superfície **8/8**), shell **159**; **8 mutações** (M-BRC-1..5, M-UI-BRC-1..3) mordendo o caso nomeado com restauração conferida por hash; `lint`, `lint:docs` e `check-dist` em 0 nos dois repos; conteúdo dos dois pacotes conferido por dentro. 15 findings, dois de severidade alta (F1 aresta sem decisão no mapa de integridade → ANULA; F5 esboço do §6.3 era mecanismo inerte → cadeia dentro do `_withBusy`). O operador aprovou A1–A4 do roteiro em `docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/`, e a fase `depois` da sonda confirmou o ponteiro para a origem, o texto herdado e a geração `copilot.branch` paga pelo preparo (E9a e E9b), com a origem intacta (E4c).

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../../process/PROMPT_GUIDE.md)): **MEIO-TERMO** (confirmado pela aprovação do operador em 2026-09-10) — toca o caminho transacional do turno (colunas novas gravadas na tx2), o contrato `chat` e o prompt de resposta (`v2`), sem operação destrutiva nem mudança de isolamento. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural do backend é `gerarTitulo` (`srv/ai-service.js:396-430`) e a do shell é `onAskElsewhere` (`Copilot.controller.js:750-761`), que esta entrega substitui pelo mesmo desenho: conversa nova + rascunho + foco, mais o preparo.
2. **Zero breaking changes** — `chat` só ganha parâmetros opcionais; `AiConversations` só ganha colunas anuláveis; `prepareBranch` é action nova; o kill-switch é `AI_CHAT_BRANCH_SUMMARY_GENERATED=false`. A conversa sem bifurcação continua byte a byte igual no banco (colunas NULL).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-10**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado, env var, arquivo de prompt e recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `OverflowToolbarLayoutData` com `group` (controles do mesmo grupo vão juntos ao overflow) e `sap.m.ExpandableText` são API documentada do UI5 1.136; sem molde no repo, a ETAPA 6 confere no navegador standalone que o par rótulo/campo não se separa no overflow e que o cartão colapsa. Nada mais fora do padrão provado.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. O que controla fluxo é nosso: `orchestrate()` (`srv/lib/ai/orchestration.js:207`) devolve `{ content, usage: { promptTokens, completionTokens }, model }` e **lança** em filtro de conteúdo (`foiFiltrado(e)`) — por isso `gerarResumoDeBifurcacao` trata **toda** exceção como "sem resumo" e cai no determinístico.
8. **O resumo é entrada do usuário no `chat`** — `branchContext` vem do cliente e passa pela MESMA redação da pergunta (`redigirTextoComDicionario`, com o dicionário do turno) antes de qualquer prompt, em **todo** turno da conversa bifurcada. Nunca vai cru ao provedor (P6).
9. **`gerarResumoDeBifurcacao` nunca rejeita** — resolve `null` em qualquer falha (erro, filtro, vazio, `-`), e `null` significa `resumoDeterministico` (P8). Uma rejeição derrubaria o preparo por causa do modelo.
10. **`max_tokens` de `copilot.branch` é ÚNICO no registry** (200) — os dois dublês de teste reconhecem a operação pelo teto; teto repetido faz dois casos medirem a mesma chamada.
11. **`chat-scoped.v1.md` é imutável** — a mudança é um arquivo `v2` novo; `CHAT_PROMPT_VERSION` passa a `'v2'`. Editar o v1 mudaria a impressão de todo trace já gravado com ele.
12. **Os ids `selSystem`, `selSource`, `chatInput`, `btnSend` não mudam** — a bancada do shell os resolve por `byId` (`EIXO_DO_SELETOR`, `campoPergunta`); mudá-los apagaria os casos que provam a cascata e a validação de campo.
13. **Linguagem de negócio nas chaves novas** — nunca "recorte", "turno", "evidência" (pt) nem "scope of", "turn(", "evidence" (en): `TC-MAN-18` varre os valores dos dois bundles e reprova.
14. **`_emptyChat` ganha `branch` vazio, sem texto de i18n** — o estado inicial é construído antes de o bundle chegar (`TC-CEN-11`); os textos do cartão vêm da view por binding.
15. **`onNewConversation` não muda de contrato** — `onBranchConversation` o compõe (chama e depois preenche `branch`, seletores, rascunho e foco), como `onAskElsewhere` fazia (`CP4` continua medindo o `POST` real).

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

Dois repositórios. **Backend** (`mav-context-engine`): o turno valida a conversa e o dono em tx curta (`:945-969`), redige a pergunta com o dicionário do turno (`:976-983`), dispara o título em paralelo (`:1005-1007`), roda o planner, monta a conversa nova em memória (`:1059-1067`), lê a janela de histórico (`:1085-1089`), renderiza `chat-scoped.v1` com `context` + `question` (`:1097-1101`) e grava tudo na tx2 (`:1236-1238`, `...conversa`). O registry de política tem `copilot.plan` (300), `copilot.chat` (700), `copilot.title` (40). **Shell** (`mav-context-engine-shell`): o cabeçalho é um `DynamicPage` com faixa + seletores no header (`view:302-395`); a barra de envio é `chatComposer` (`view:618-671`); `onAskElsewhere` faz conversa nova + rascunho + foco (`controller:750-761`); `onSend` manda `scope` só sem `conversation` (`:1046-1062`); `_applyTurn` congela (`:1134`); a bancada tem 158 casos, e cinco deles (`TC-OUT-1..5`) medem o link que esta entrega substitui. Nas duas pontas, a pseudonimização é dentro do perímetro e o modelo nunca vê nome real.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-10**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: a onda anterior no working tree (não commitada)

```bash
cd mav-context-engine
grep -n "TITLE_OPERATION = 'copilot.title'\|const tituloGerado" srv/ai-service.js        # 2 linhas
git diff HEAD --stat -- srv/ai-service.js srv/ai-service.cds | tail -1                    # diverge de HEAD — esperado
cd ../mav-context-engine-shell
grep -n "onAskElsewhere: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js   # 1
git diff HEAD --stat -- apps/ctx-copilot/webapp | tail -1                                  # diverge — esperado
```

- Se o primeiro grep não casa: **ABORTAR** — o título gerado não está no lugar.
- Working tree divergindo de HEAD é o estado **conhecido** (`DT-GIT-PREREQ-ADMIN_CONSUMO` já registra a pilha de entregas sem commit): prosseguir com warning e **não** abrir DT nova por isso.

### 0.2 Ancoragem no alvo — cada recurso citado pelo PROMPT

```bash
cd mav-context-engine
grep -n "^entity AiConversations" db/schema.cds                                    # 1056
grep -c "branchOf\|branchContext" db/schema.cds srv/ai-service.cds srv/ai-service.js   # 0 0 0 — símbolos NOVOS
grep -n "action chat(" srv/ai-service.cds                                          # 114
grep -n "^async function gerarTitulo\|^function historicoParaPrompt\|^function reverterPseudonimos\|^function chatResultDe" srv/ai-service.js   # 396, 609, 371, 631
grep -n "INSERT.into(ENT_CONVERSATIONS)" srv/ai-service.js                         # 1236
grep -n "'copilot.title'" srv/lib/ai/model-policy.js                               # 130
ls srv/ai/prompts/chat-scoped.v1.md srv/ai/prompts/chat-title.v1.md               # existem
ls srv/ai/prompts/chat-scoped.v2.md srv/ai/prompts/chat-branch.v1.md 2>&1 | grep -c "No such"   # 2 — NOVOS
grep -n "^function aiInputTooLong" srv/lib/errors.js                               # 681
grep -n "AI_CHAT_TITLE_GENERATED" docs/runtime/ENVIRONMENT_PARAMS.md               # 1 linha (molde da linha nova)
grep -n "const ESPERADOS = " test/lib/test-ia-conversa.js                          # 3784 → 69
grep -n "^function tipoDe" test/integration/test-ai-chat-surface.js               # 120
cd ../mav-context-engine-shell
grep -n 'id="stripScopeFrozen"\|id="scopeBar"\|id="chatComposerBar"\|id="selSystem"\|id="selSource"' apps/ctx-copilot/webapp/view/Copilot.view.xml   # 5 ids
grep -n "onAskElsewhere: function\|_emptyChat: function\|onSend: function\|_loadTranscript: function\|onSelectConversation: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js   # 5
grep -n "chat: function (mArgs)\|renameConversation: function" apps/ctx-copilot/webapp/service/Api.js   # 299, 342
grep -c "prepareBranch\|btnBranch\|branchCard" apps/ctx-copilot/webapp/view/Copilot.view.xml apps/ctx-copilot/webapp/controller/Copilot.controller.js apps/ctx-copilot/webapp/service/Api.js   # 0 0 0
grep -n 'caso("TC-OUT-[1-5]' tools/test-verbos-runtime.js | wc -l                  # 5
grep -n "^scopeSystem=\|^scopeSource=\|^linkAskElsewhere=\|^msgScopeFrozen=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties   # 8
```

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Schema, projeção, action e contrato (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/ai-service.cds`

### 1.1 `db/schema.cds` — duas colunas em `AiConversations` (PLAN §2)

Depois de `createdAt : Timestamp not null;` (`:1065`), acrescentar `branchOf : Association to AiConversations;` e `branchContext : LargeString;` com o comentário do PLAN §2 (auditoria sem FK; texto legível como `AiMessages.content`; nunca em predicado — NCLOB).

### 1.2 `srv/ai-service.cds`

- `action chat(conversation : UUID, message : LargeString, scope : ScopeInput, clientTurnId : UUID, branchOf : UUID, branchContext : LargeString) returns ChatResult;` — doc do JSDoc: os dois só valem sem `conversation`; com `conversation` são ignorados como o `scope`.
- `action prepareBranch(conversation : UUID) returns BranchPreview;` e `type BranchPreview { summary : LargeString; sourceTitle : String(120); scope : ScopeInput; generated : Boolean; }` (PLAN §4.2, com o JSDoc de lá).
- Projeção `AiConversations` (`:257`): acrescentar `branchOf.ID as branchOfId : UUID, branchOf.title as branchOfTitle : String(120)` e manter `branchContext` (vem da entidade); `excluding { system, source, matrix, branchOf }`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "branchOf\|branchContext" db/schema.cds` → 2 colunas em `AiConversations`
- [ ] `grep -n "action prepareBranch\|type BranchPreview\|branchOf : UUID, branchContext" srv/ai-service.cds` → 3
- [ ] `npx cds compile srv/ --to sql | grep -c "BRANCHOF_ID\|BRANCHCONTEXT"` → 2 (a coluna existe no DDL gerado — é o que o `resources.tgz` levará)

**Runtime:** n/a (only static) — o caminho é exercitado nas ETAPAs 3 e 4.

---

## ETAPA 2 — Política, prompts e erro tipado (Complexidade: Baixa)

**Arquivos:** `srv/lib/ai/model-policy.js`, `srv/ai/prompts/chat-branch.v1.md` (novo), `srv/ai/prompts/chat-scoped.v2.md` (novo), `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

### 2.1 `copilot.branch` no registry (PLAN §4.4) — após `'copilot.title'`, `max_tokens: 200`, `group: 'GENERATION'`, `filtering: CONTENT_SAFETY_ESTRITO`, sem `response_format` (texto puro, como o título), com o comentário de por quê 200 é único.

### 2.2 `chat-branch.v1.md` — frontmatter `id: chat-branch / version: v1 / operation: copilot.branch` + nota de desenho; `# system` (PLAN §4.5): resume UMA conversa do copiloto para servir de contexto de fundo a uma conversa nova, possivelmente sobre outro ambiente; até 120 palavras, em prosa corrida; três coisas em ordem — o que se investigava, o que as respostas afirmaram, o que ficou em aberto; pseudônimos (`actorId_…`, `email_…`) são rótulos a copiar exatamente; idioma pelo `{locale}`; só o resumo, sem preâmbulo, sem aspas; `-` quando não houver o que resumir. `# user`: `SCOPE:\n{scope}\n\nTRANSCRIPT:\n{transcript}\n\nWrite the summary.`

### 2.3 `chat-scoped.v2.md` — cópia integral do `v1` com `version: v2`, mais: (a) na nota de desenho, o item "• contexto herdado é FUNDO, não evidência → impede citar achado da conversa de origem como se fosse deste ambiente"; (b) no `# system`, depois da regra "If the user asks for a cut outside…": `- The INHERITED CONTEXT block, when present, is background from a previous conversation, possibly about another environment: use it only to understand what the user is following up on. Never cite it as evidence and never take numbers, names or dates from it; when the block is empty, there is no inherited context.`; (c) no `# user`, entre `CONTEXT` e `QUESTION`: `INHERITED CONTEXT:\n{inherited}\n\n`.

### 2.4 `ai_branch_context_too_long` — em `MESSAGES` (após `ai_input_too_long`): `"The inherited context has {length} characters and the limit is {max}. Nothing was sent to the model — branch the conversation again."`; factory `aiBranchContextTooLong(length, max)` → `buildError('ai_branch_context_too_long', 400, { length, max })`; exportar; a chave nos três `.properties` (mesmo texto em en; pt traduzido); linha na tabela 400 do contrato de erro ao lado de `ai_input_too_long`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "'copilot.branch'" srv/lib/ai/model-policy.js` → 1; `grep -c "max_tokens: 200" srv/lib/ai/model-policy.js` → 1
- [ ] `grep -c "INHERITED CONTEXT" srv/ai/prompts/chat-scoped.v2.md` → ≥ 2; `grep -c "{inherited}" srv/ai/prompts/chat-scoped.v2.md` → 1; `diff <(sed -n '/^# system/,$p' srv/ai/prompts/chat-scoped.v1.md) <(sed -n '/^# system/,$p' srv/ai/prompts/chat-scoped.v2.md) | grep -c '^>'` → 3 (só as linhas novas)
- [ ] `grep -n "ai_branch_context_too_long" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties docs/api/00_Contrato_de_Erro.md` → 5+
- [ ] `node test/lib/test-error-contract-sync.js` → verde (chave com mensagem e call site — o call site entra na ETAPA 3; até lá o teste pode acusar, como na entrega anterior)

**Runtime:** n/a (only static) — exercitado na ETAPA 3/4.

---

## ETAPA 3 — Service: `prepareBranch`, `chat` com bifurcação, bloco herdado em todo turno (Complexidade: Alta)

**Arquivos:** `srv/ai-service.js`

### 3.1 Constantes (junto de `TITLE_*`, `:114-116,145,154`)

```js
const BRANCH_OPERATION = 'copilot.branch';
const BRANCH_PROMPT_ID = 'chat-branch';
const BRANCH_PROMPT_VERSION = 'v1';
const BRANCH_CONTEXT_MAX_CHARS = 2000;
const BRANCH_MSG_MAX_CHARS = 400;
const BRANCH_SUMMARY_TURNS = readPositiveIntEnv('AI_CHAT_BRANCH_TURNS', 6);
const resumoGerado = () => readBoolEnv('AI_CHAT_BRANCH_SUMMARY_GENERATED', true);
```
e `CHAT_PROMPT_VERSION = 'v2'` (`:107`).

### 3.2 `resumoDeterministico({ titulo, escopoTexto, linhas })` — cabeçalho `Conversa «${titulo}» (${escopoTexto})`; para cada linha (ordem cronológica, últimos `BRANCH_SUMMARY_TURNS*2`): `— Você: …` / `— Copiloto: …` com o `content` colapsado em espaços e truncado a `BRANCH_MSG_MAX_CHARS` (`…`); resultado capado em `BRANCH_CONTEXT_MAX_CHARS`. Exportar em `_testables`.

### 3.3 `gerarResumoDeBifurcacao({ tenant, transcriptSeguro, escopoSeguro, dicionario, locale, usageOut, logger })` — molde de `gerarTitulo`: `if (!resumoGerado()) return null;` `try { tpl = load(BRANCH_PROMPT_ID, BRANCH_PROMPT_VERSION); system = render(tpl.system, { locale }); input = render(tpl.user, { scope: <eixos ou 'whole environment', como no título>, transcript: transcriptSeguro }); r = await orchestrate({ tenant, operation: BRANCH_OPERATION, input, system, cds, logger }); usageOut += r.usage; limpo = reverterPseudonimos(r.content, dicionario).replace(/\s+/g,' ').trim() sem aspas de borda; if (!limpo || limpo === '-') return null; return limpo.slice(0, BRANCH_CONTEXT_MAX_CHARS); } catch (e) { logger.warn(...); return null; }`.

### 3.4 Handler `prepareBranch` (ao lado de `renameConversation`, `:1428`)

1. `conversation` obrigatório (`fieldRequired`); tx curta: `SELECT.one` da conversa → `aiConversationNotFound` / `createdBy !== dono` → `aiConversationForbidden` (os mesmos erros de `chat`); `resolveScopeNames` para o texto do escopo; últimas `BRANCH_SUMMARY_TURNS*2` mensagens (`seq desc`, reinvertidas).
2. Fora da tx: `dicionario = new Map()`; `transcript = historicoParaPrompt(linhas, { tenant, dicionario })` → montar o texto pseudonimizado `Você: … / Copiloto: …` por linha; `escopoSeguro = redigirNomesDoEscopo(names, { tenant, dicionario })`; `uso = {0,0}`; `resumo = await gerarResumoDeBifurcacao(...)`.
3. `generated = resumo !== null`; `summary = resumo ?? resumoDeterministico({ titulo: conversa.title, escopoTexto: <nomes reais unidos por ' · ' ou 'todo o ambiente'>, linhas })`.
4. Devolver `{ summary, sourceTitle: conversa.title, scope: { system: conversa.system_ID, source: conversa.source_ID, matrix: conversa.matrix_ID }, generated }`. Sem trace (não há turno); o metering da operação já registrou a linha rica dentro de `orchestrate`.

### 3.5 Handler `chat` — bifurcação

- Logo após ler `conversationId` e `pergunta`: `const branchOf = req.data.branchOf || null; let branchContext = req.data.branchContext == null ? null : String(req.data.branchContext);` — com `conversationId` presente, **ignorar os dois** (`LOG.info` uma linha, como o `scope`).
- Sem `conversationId`: `if (branchContext && branchContext.length > BRANCH_CONTEXT_MAX_CHARS) return req.reject(asError(aiBranchContextTooLong(branchContext.length, BRANCH_CONTEXT_MAX_CHARS)));`; na tx curta de estado (`:945-969`), se `branchOf`: `SELECT.one` da origem → not found / forbidden pelos mesmos erros; guardar `origem` no estado.
- Conversa nova em memória (`:1060-1067`): acrescentar `branchOf_ID: estado.origem ? estado.origem.ID : null, branchContext: estado.origem ? (branchContext || null) : null` — sem origem válida, nada é gravado.
- **Bloco herdado em todo turno:** depois de `escopoSeguro` (`:983`), `const heranca = conversa.branchContext ? redigirTextoComDicionario(conversa.branchContext, tenant, dicionario).texto : '';` — atenção: `conversa` só existe após `:1060`; mover o cálculo para logo após a montagem da conversa (antes da tx1) e usar `conversa.branchContext` (na continuação ele vem do `SELECT.one` de `:948`, que é `*`).
- Prompt (`:1099-1101`): `render(tpl.user, { context: …, inherited: heranca, question: perguntaSegura })`.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "CHAT_PROMPT_VERSION = 'v2'\|^async function gerarResumoDeBifurcacao\|^function resumoDeterministico\|BRANCH_CONTEXT_MAX_CHARS\|this.on('prepareBranch'\|inherited: heranca" srv/ai-service.js` → 6+
- [ ] `grep -c "aiBranchContextTooLong" srv/ai-service.js` → 2 (import + call site)
- [ ] `node --check srv/ai-service.js`; `npm run lint` → 0 errors

**Runtime:**

- [ ] Comando: `node test/lib/test-ia-conversa.js` → todos os casos existentes verdes (o `v2` com bloco vazio não muda o que os casos de histórico medem; `promptVersion` muda para `v2` — ajustar os casos que fixam `'v1'`, se houver: `grep -n "'v1'" test/lib/test-ia-conversa.js`)
  Output esperado: `OK — N caso(s), nenhum falhou.` com N = ESPERADOS (ETAPA 4 sobe o número)

---

## ETAPA 4 — Bateria discriminadora (Complexidade: Média)

**Arquivos:** `test/lib/test-ia-conversa.js`, `test/integration/test-ai-chat-surface.js`

### 4.1 Dublês

- `test-ia-conversa.js:473-478`: `MAX_TOKENS_BRANCH = policyOf('copilot.branch')…`; o assert de tetos distintos passa a exigir **5**; `porTeto` ganha `[MAX_TOKENS_BRANCH]: 'copilot.branch'`; no roteiro (`:560-572`), antes do `chat` default: `if (operacao === 'copilot.branch') { const f = roteiro.resumo || (() => 'O usuário investigava falhas de login; as respostas apontaram 3 achados críticos; ficou em aberto o ator.'); return corpoOk(await f(config, n), { finishReason: 'stop', uso: USO_BRANCH }); }` com `USO_BRANCH` de números distintos dos demais; helper `deResumo()`.
- `test-ai-chat-surface.js:120-131,157-163`: `porTeto` ganha `'branch'`; `BRANCH_TOKENS`; `respostaBranch` default `completionOk('Resumo herdado de teste', BRANCH_TOKENS)`.

### 4.2 Casos TC-BRC-1..10 (PLAN §5.1), no molde de TC-TIT-1..3 (`:3605-3700`): `prepareBranch` via `tx.send('prepareBranch', { conversation })`; TC-BRC-5 lê `deChat()[k].template` e afirma `includes('INHERITED CONTEXT:')` e `includes(<resumo pseudonimizado>)` e **não** `includes(<nome real>)` nos dois turnos; TC-BRC-9 afirma `t.promptVersion === 'v2'` e que `template` do chat contém `INHERITED CONTEXT:\n\n` vazio. `ESPERADOS` = 69 + 10.

### 4.3 Mutações (reverter após cada, conferindo por hash)

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-BRC-1 | `srv/ai-service.js`: `inherited: ''` no render (bloco nunca preenchido) | TC-BRC-5 |
| M-BRC-2 | `srv/ai-service.js`: `heranca = conversa.branchContext` cru, sem `redigirTextoComDicionario` | TC-BRC-5 (nome real no prompt) |
| M-BRC-3 | `srv/ai-service.js`: `prepareBranch` sem o teste `createdBy !== dono` | TC-BRC-3 |
| M-BRC-4 | `srv/ai-service.js`: sem o teto de `branchContext` | TC-BRC-6 |
| M-BRC-5 | `srv/ai-service.js`: gravar `branchOf_ID` sem `estado.origem` (aceitar id inexistente) | TC-BRC-4' (origem inexistente → `ai_conversation_not_found`) |

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "TC-BRC-" test/lib/test-ia-conversa.js` → ≥ 10; `grep -n "const ESPERADOS = 79" test/lib/test-ia-conversa.js` → 1

**Runtime:**

- [ ] `node test/lib/test-ia-conversa.js` → `OK — 79 caso(s), nenhum falhou.`; `node test/integration/test-ai-chat-surface.js` → verde
- [ ] Cada M-BRC-x → exit 1 apontando o caso esperado; hash igual após o revert

---

## ETAPA 5 — Docs de API, OpenAPI, requests, parâmetros (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/openapi/ai-assist.v1.json` (gerado), `docs/api/requests/ia.http`, `docs/runtime/ENVIRONMENT_PARAMS.md`

- `07_IA_Copiloto.md` §3: tabela de parâmetros ganha `branchOf` e `branchContext` (só no 1º turno; ignorados com `conversation`; teto 2.000 → `ai_branch_context_too_long`); nova subseção **§3.8 Bifurcar: `prepareBranch` e o contexto herdado** (o que devolve, `generated`, o texto exibido é o texto enviado, redação em todo turno, custo no metering sem trace, `chat-scoped` v2 com o bloco `INHERITED CONTEXT` que nunca é evidência); §9: `chat-scoped` **v2** e `chat-branch` v1.
- `ia.http`: `### 18. Preparar a bifurcação` (`POST {{ai}}/prepareBranch { "conversation": "<uuid-da-conversa-do-request-7>" }`) e `### 19. 1º turno da conversa bifurcada` (`chat` com `scope.system` outro, `branchOf`, `branchContext` = o `summary` do 18).
- `ENVIRONMENT_PARAMS.md`: linhas `AI_CHAT_BRANCH_SUMMARY_GENERATED` (`true`, booleano) e `AI_CHAT_BRANCH_TURNS` (`6`, turnos), no molde de `AI_CHAT_TITLE_GENERATED` (`:28`).
- `npm run gen:openapi`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "prepareBranch\|branchOf" docs/api/07_IA_Copiloto.md` → ≥ 6; `grep -c "prepareBranch" docs/api/openapi/ai-assist.v1.json` → ≥ 1; `grep -n "### 18\.\|### 19\." docs/api/requests/ia.http` → 2
- [ ] `node test/lib/test-env-registry.js` → verde (as duas envs registradas); `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação e registro.

---

## ETAPA 6 — Shell: a tela (Complexidade: Alta)

**Arquivos:** `mav-context-engine-shell/apps/ctx-copilot/webapp/service/Api.js`, `view/Copilot.view.xml`, `controller/Copilot.controller.js`, `i18n/i18n.properties`, `i18n/i18n_en.properties`, `css/style.css`

### 6.1 `service/Api.js`

- `prepareBranch: function (sConversation) { return send(_sAi, "POST", "prepareBranch", { conversation: sConversation }); }` (molde `renameConversation`, `:342-347`), com JSDoc curto.
- `chat` (`:299-316`): no ramo sem `conversation`, depois do `scope`: `if (o.branchOf) { oBody.branchOf = o.branchOf; oBody.branchContext = o.branchContext == null ? "" : String(o.branchContext); }`; atualizar o JSDoc de `mArgs`.

### 6.2 `view/Copilot.view.xml`

- **Cabeçalho (`:246-395`):** remover o `<f:header>` inteiro (faixa `stripScopeFrozen` + `scopeBar`). No `DynamicPageTitle`, `heading` vira `VBox` com o `Title id="chatTitle"` e o `Text id="chatScopeLabel"` (mesmo binding `{= ${ui>/chat/scopeLabel} || ${i18n>scopeAll} }`, classe `ctxMuted`); remover `snappedContent`; manter `f:actions`. Remover `toggleHeaderOnTitleClick`/`headerPinned` (não há header).
- **Cartão herdado** — antes de `chatEmpty` (`:425`), dentro de `chatCol`:
  ```xml
  <VBox id="branchCard" class="ctxBranchCard sapUiSmallMarginBottom" visible="{= !!${ui>/chat/branch/context} }">
      <HBox id="branchCardHead" alignItems="Center">
          <core:Icon id="branchCardIcon" src="sap-icon://journey-change" class="sapUiTinyMarginEnd" />
          <Text id="branchCardTitle" text="{i18n>branchCardTitle}" class="ctxBranchCardTitle" />
          <Text id="branchCardOrigin" text="{= ${ui>/chat/branch/ofTitle} ? '«' + ${ui>/chat/branch/ofTitle} + '»' : ${i18n>branchSourceDeleted} }" class="sapUiTinyMarginBegin" />
      </HBox>
      <ExpandableText id="branchCardText" text="{ui>/chat/branch/context}" maxCharacters="320" overflowMode="InPlace" />
      <Text id="branchCardNote" text="{= ${ui>/chat/branch/generated} ? ${i18n>branchGenerated} : ${i18n>branchLiteral} }" class="ctxMuted" />
  </VBox>
  ```
- **Barra de envio (`:633-670`):** o `OverflowToolbar id="chatComposerBar"` passa a conter, nesta ordem: `Label id="lblSystem" text="{i18n>scopeSystem}" labelFor="selSystem"` + `ComboBox id="selSystem"` (os mesmos atributos de hoje, `width="12rem"`, mais `tooltip="{= ${ui>/scopeFrozen} ? ${i18n>scopeFrozenTooltip} : '' }"`), ambos com `<layoutData><OverflowToolbarLayoutData priority="Low" group="1"/></layoutData>`; `Label id="lblSource"` + `ComboBox id="selSource"` idem, `group="2"`; `Button id="btnBranch" icon="sap-icon://journey-change" text="{i18n>btnBranch}" tooltip="{i18n>btnBranchTooltip}" type="Transparent" enabled="{= ${ui>/canUseAi} &amp;&amp; ${ui>/chat/hasTurns} &amp;&amp; !${ui>/chat/sending} }" press=".onBranchConversation"` com `priority="Low"`; depois `chatCharsLeft`, `ToolbarSpacer`, `btnSend` (inalterados). Mover para cá o comentário de desenho dos seletores (cascata, `ComboBox` e não `Select`) e escrever o motivo da mudança (P4: o ambiente qualifica o envio e mora ao lado dele; o par rótulo/campo vai junto ao overflow pelo `group`).

### 6.3 `controller/Copilot.controller.js`

- `_emptyChat` (`:406-417`): `branch: { of: "", ofTitle: "", context: "", generated: false }`.
- `onAskElsewhere` (`:735-761`) vira **`onBranchConversation`**: guardas (`canUseAi`; `conversationId` e `hasTurns`, senão nada); `sPergunta = this._ultimaPerguntaDoUsuario()`; `sOrigem = /chat/conversationId`; `return this._withBusy(Api.prepareBranch(sOrigem)).then(function (oPreview) { this.onNewConversation(); this._oUi.setProperty("/chat/branch", { of: sOrigem, ofTitle: oPreview.sourceTitle || "", context: oPreview.summary || "", generated: oPreview.generated === true }); this._oUi.setProperty("/scope", ScopeFilter.paraTela({ system: (oPreview.scope || {}).system, source: (oPreview.scope || {}).source })); this._derivarCascata(); this._oUi.setProperty("/chat/draft", sPergunta); <foco em selSystem> }.bind(this)).catch(ApiError.handle)` — na falha do preparo **nada muda** na tela (a conversa aberta continua aberta).
- `onSend` (`:1055-1062`): no ramo sem `conversation`, depois de `mArgs.scope`: `var oBranch = this._oUi.getProperty("/chat/branch") || {}; if (oBranch.of) { mArgs.branchOf = oBranch.of; mArgs.branchContext = oBranch.context; }`.
- `onSelectConversation` (`:908-912`): `oChat.branch = { of: oRow.branchOfId || "", ofTitle: oRow.branchOfTitle || "", context: oRow.branchContext || "", generated: true }` (o `generated` não é persistido; ao reabrir, a nota do cartão diz "resumo herdado" — usar a chave `branchInherited` nesse caso: `generated: null` → view `{= ${ui>/chat/branch/generated} === true ? … : ${ui>/chat/branch/generated} === false ? … : ${i18n>branchInherited} }`).
- Remover `_ultimaPerguntaDoUsuario`? **Não** — continua em uso.

### 6.4 i18n (pt / en) — chaves novas: `scopeSystem=Sistema / System`, `scopeSource=Fonte de dados / Data source`, `btnBranch=Bifurcar conversa / Branch conversation`, `btnBranchTooltip=Abre uma conversa nova que herda um resumo desta, para perguntar sobre outro ambiente / Opens a new conversation that inherits a summary of this one, to ask about another environment`, `scopeFrozenTooltip=O ambiente desta conversa é fixo. Para outro ambiente, bifurque a conversa. / This conversation's environment is fixed. For another environment, branch the conversation.`, `branchCardTitle=Contexto herdado da conversa / Context inherited from the conversation`, `branchGenerated=Resumo gerado por IA a partir da conversa de origem. / AI-generated summary of the source conversation.`, `branchLiteral=Trecho literal das últimas mensagens da conversa de origem. / Literal excerpt of the last messages of the source conversation.`, `branchInherited=Resumo herdado da conversa de origem. / Summary inherited from the source conversation.`, `branchSourceDeleted=(conversa de origem excluída) / (source conversation deleted)`. Remover `linkAskElsewhere` e `msgScopeFrozen` (órfãs → `check-dist`/`check-i18n` acusam).

### 6.5 `css/style.css` — `.ctxBranchCard { border-left: 0.1875rem solid var(--sapInformationBorderColor); padding: 0.5rem 0.75rem; background: var(--sapInformationBackground); border-radius: 0.25rem; } .ctxBranchCardTitle { font-weight: 600; }` com o comentário de propósito.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "stripScopeFrozen\|lnkAskElsewhere\|onAskElsewhere\|linkAskElsewhere\|msgScopeFrozen" view/Copilot.view.xml controller/Copilot.controller.js i18n/i18n.properties i18n/i18n_en.properties` → 0 0 0 0
- [ ] `grep -c 'id="btnBranch"\|id="branchCard"\|group="1"\|group="2"' view/Copilot.view.xml` → 4; `grep -n "onBranchConversation: function\|prepareBranch" controller/Copilot.controller.js service/Api.js` → 3+
- [ ] `node tools/check-i18n.js && node tools/check-view-integrity.js && node tools/check-ux.js` → exit 0

**Runtime:** na ETAPA 8/9.

---

## ETAPA 7 — Bancada do shell (Complexidade: Média)

**Arquivos:** `mav-context-engine-shell/tools/test-verbos-runtime.js`

- `montarChat` (`:2673-2726`): o stub `Api` ganha `prepareBranch: function (sConv) { reg.bifurcacoes.push(sConv); const v = o.respostaBranch; if (v instanceof Error) return Promise.reject(v); return Promise.resolve(v === undefined ? { summary: "resumo de teste", sourceTitle: "Conversa de origem", scope: { system: "S-1", source: "" }, generated: true } : v); }` e `reg.bifurcacoes = []`.
- `TC-OUT-1..5` (`:6208-6401`) viram **`TC-BRC-UI-1..6`**: (1) bifurcar carrega a ÚLTIMA pergunta, o cartão (`/chat/branch` = preview), o ambiente da origem (do preview, não da tela) e foca `selSystem`; (2) sem turno / sem `AI.Read` / preparo que falha → nada muda e a conversa aberta continua; (3) o envio pós-troca é conversa NOVA com `scope.system` novo, `branchOf` = origem e `branchContext` = o texto do cartão, sem `conversation`; (4) texto cru no rascunho (inalterado, com `onBranchConversation`); (5) a view: `btnBranch` na `chatComposerBar`, ligado a `.onBranchConversation`, `enabled` com `hasTurns`; `selSystem`/`selSource` DENTRO da `chatComposerBar` com `group`; **nenhum** `stripScopeFrozen`; (6) reabrir conversa bifurcada (`onSelectConversation` com `branchOfId/branchOfTitle/branchContext` na linha) monta o cartão, e o `+` o limpa.
- Mutações M-UI-BRC-1 (`onSend` sem `branchOf`) → (3); M-UI-BRC-2 (`onBranchConversation` sem `prepareBranch`, cartão vazio) → (1); M-UI-BRC-3 (`_emptyChat` sem `branch`) → (6).

### Validação da Etapa 7

- [ ] `node tools/test-verbos-runtime.js` → `OK — nenhum caso falhou.` (159 casos: 158 − 5 + 6); mutações exit 1 com hash restaurado

---

## ETAPA 8 — Build, lint, deploy dos dois MTAs (Complexidade: Média)

- Backend: `npm test` (66 suítes, 0 fail vs baseline 66/65/0/1) · `npm run lint` · `mbt build` · conferir `gen/mtx/sidecar/_main/resources.tgz` com `BRANCHCONTEXT` no DDL · `cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f`.
- Shell: `npm run build` (sincroniza `shared/`, `dist/`, `.mtar`) · `npm run lint` · `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f`.
- **Nunca** suíte e `mbt build` ao mesmo tempo (pitfall §6.14).

### Validação da Etapa 8

- [x] `EXIT_DEPLOY=0` ×2 (`Process finished` nos dois, 2026-09-10: backend com `mav-ctx-srv` reiniciado às 05:57:29Z e `mav-ctx-worker` às 05:59:39Z; `mav-ctx-shell` às 06:05:28Z); `cf apps` → `started` em `mav-ctx-srv`, `mav-ctx-worker`, `mav-ctx-shell`. Backend: `npm test` 66/65/0/1 (= linha de base), `npm run lint` 0, `resources.tgz` com as duas colunas, prompts `chat-branch.v1.md` + `chat-scoped.v2.md` em `gen/srv`. Shell: `npm run build` 0 (`check-dist` OK) e `npm run lint` 0 **depois** do build — a primeira rodada do lint deu 1 só porque o `check-dist` correu antes do build e viu o `dist/` defasado; o `ctx-copilot.zip` do `.mtar` serve `prepareBranch`, `btnBranch`, `branchCard` e zero `lnkAskElsewhere`.

---

## ETAPA 9 — Sonda, roteiro e validação em tela (Complexidade: Média)

**Arquivos:** `scripts/probe-copilot-titulo-runtime.js`, `docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/roteiro-sessao-de-tela.md`

- Sonda: fase `depois` ganha **E9** — se `nova.branchOf_ID`: `branchOf_ID === idAnterior` e `LENGTH(branchContext) > 0`; contadores: `copilot.branch` com `calls ≥ 1`; a fase `antes` lista `copilot.branch` entre as operações. Inferência da anterior passa a preferir `nova.branchOf_ID` quando presente.
- Roteiro: parte A reescrita — A1 (botão Bifurcar habilitado só com turno), A2 (cartão herdado com o resumo e o título da origem; seletores na barra de envio destravados com o ambiente da origem; rascunho), A3 (`POST /ai/prepareBranch` na Rede; `POST /ai/chat` com `branchOf`/`branchContext`/`scope.system`, sem `conversation`), A4–A7 mantidos; A0 idem. Elo 4 do roteiro ganha `BRANCHOF_ID`/`LENGTH(BRANCHCONTEXT)`.
- Rodar a sonda `antes` de novo (a linha de base anterior é de antes do deploy desta entrega e o restart do `cf deploy` apagou o `/tmp`).

### Validação da Etapa 9

- [x] `cat scripts/… | cf ssh mav-ctx-srv -c "… PROBE_FASE=antes …"` → `OK — linha de base capturada.` com `copilot.branch calls=0` — **feito às 06:01:45Z de 2026-09-10**, depois do deploy do backend: 14 conversas, `copilot.title calls=1` (a conversa "Sistemas configurados" que o operador criou pelo link antigo às 04:57Z nasceu com título gerado), `copilot.branch calls=0`, controle do elo 7 com n=13 (mediana 4.135 ms). Base64 gravado no roteiro; a linha de base de 01:59Z foi descartada.
- [x] Elos de tela (A1–A4 e B) — **ato do operador**; a fase `depois` fecha E4–E9 depois. — **2026-09-10:** A1–A4 aprovados pelo operador; a parte B do roteiro é da `DT-VALIDATION-RUNTIME-PENDING-13`, do par da afinidade, e segue aberta lá. Fase `depois`: E4b, E4c, E5a', E5b', E9a e E9b ok; o E7 pelo proxy reprovou por tamanho de resposta, e o modo estrito foi adiado pelo operador em `DT-CTX-AI-TITULO-LATENCIA-AB-01`. Output na RESOLVIDA §36.

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN, o PLAN anterior.

> Última etapa, sempre. **Operações git NUNCA são etapa** — são exclusivas do operador humano.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [x] Nenhuma pré-existente fecha aqui. A `DT-VALIDATION-RUNTIME-PENDING-12` **mudou de forma** (os elos 1–3 passaram a ser os da bifurcação; elos 4–7 do título continuam; elo 9 = E9 da sonda): reescrita nos dois registries em 2026-09-10 (título, bullet "Reformulada", cadeia de elos, instrumentos de prova, bloqueio dos dois pares). **Fechada na mesma data**, depois da sessão de tela (RESOLVIDA §36); a `DT-CTX-SHELL-ROLAGEM-VERTICAL-01` fechou na mesma sessão (RESOLVIDA §35).

### 10.2 Dívidas novas residuais

- [x] Nenhuma DT nova desta frente: os elos de tela entraram na própria `DT-VALIDATION-RUNTIME-PENDING-12` (uma sessão de navegador fechou as duas ondas). Depois da sessão, o elo 7 estrito do título virou `DT-CTX-AI-TITULO-LATENCIA-AB-01`, represada, e os contadores fecham em **34** no corpo = **30** acionáveis + **1** aguardando decisão + **3** represadas, conferidos pelos quatro comandos do cabeçalho da CONSOLIDADA. O F12 (norma `qualidade-ui.md` §20.1 item 4 × P4) foi resolvido na própria norma, com a exceção escrita ao lado da regra, em vez de virar dívida.

### 10.3 Arquivamento

- [x] Movido para `done/` em 2026-09-10, junto com o par do título, depois de a PENDING-12 fechar. Nota de status no cabeçalho deste PROMPT e nota de fecho na §9.9 do PLAN. No PLAN anterior (`PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO`), nota logo abaixo do Status de que a parte (1) foi substituída por este par.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Schema, projeção, action, contrato | Baixa | `db/schema.cds`, `srv/ai-service.cds` |
| 2 | Política, prompts, erro tipado | Baixa | `model-policy.js`, `prompts/*`, `errors.js`, `_i18n/*`, contrato |
| 3 | Service: preparo, bifurcação, bloco herdado | Alta | `srv/ai-service.js` |
| 4 | TC-BRC-1..10 + mutações | Média | `test/…` |
| 5 | Docs, OpenAPI, requests, parâmetros | Baixa | `docs/…` |
| 6 | Shell: tela | Alta | `apps/ctx-copilot/webapp/*` |
| 7 | Bancada do shell | Média | `tools/test-verbos-runtime.js` |
| 8 | Build, lint, deploy ×2 | Média | — |
| 9 | Sonda, roteiro, tela | Média | `scripts/`, anexos |
| 10 | Registries + estado do par | Trivial | `docs/` |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 8(backend) e 6 → 7 → 8(shell) em paralelo → 9 → 10. As ETAPAs 6–7 dependem da 1 só no contrato (`prepareBranch`, `branchOf`/`branchContext`, `branchOfId`/`branchOfTitle`), que este PROMPT já fixa.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 3 | **Alta** | **Aresta sem decisão no mapa de integridade.** `test/lib/test-referential-map.js` (TC-GRD-13) enumera as associações do CSN e exigiu uma classificação para `AiConversations.branchOf → AiConversations`. O PLAN §2 falava em "sem constraint, a origem pode ser excluída e a bifurcada continua íntegra" — o que, executado ao pé da letra, deixaria um ponteiro pendurado: a órfã que o mapa existe para impedir | ponteiro pendurado em todo `deleteConversation` e em todo expurgo por retenção da origem | Decisão **ANULA**, o mesmo modo das três arestas de escopo da conversa: excluir a origem zera `branchOf_ID` de quem apontava para ela e não toca no resto (o texto herdado é coluna da bifurcada e fica; a tela diz "origem excluída" quando o texto existe e o ponteiro não). Executada nos DOIS caminhos que apagam conversa: `apagarArvoreDaConversa` (action) e o housekeeper de retenção, que ganhou a chave genérica `nullify` no mapa `RETENTION_OWNED` — validada no CSN por `test-retention-coverage` e medida por **TC-RET-14**. TC-BRC-8 reescrito para a semântica certa; PLAN §2 e `db/schema.cds` alinhados |
| F2 | 1 | Info | O grep do PROMPT (`cds compile … \| grep -c "BRANCHOF_ID\|BRANCHCONTEXT"`) deu **0** com as colunas presentes: o DDL gerado sai em `branchOf_ID`/`branchContext` (caixa do CSN), não em maiúsculas | nenhum — o `resources.tgz` do build é conferido por conteúdo na ETAPA 8 | Conferido com `grep -i`; validação do PROMPT corrigida no ato |
| F3 | 3 | Média | O `chat-scoped.v2` quebrou **dois helpers de teste** que fatiavam o prompt entre `CONTEXT:` e `\n\nQUESTION:` e faziam `JSON.parse` do meio (`contextoDoPrompt` em `test-ia-conversa.js` e em `test-ai-chat-surface.js`): com o bloco `INHERITED CONTEXT` no meio, 12 casos da unit e 1 da superfície falharam com "Unexpected non-whitespace character after JSON" | suíte vermelha por moldura, não por defeito | Os dois helpers passaram a fatiar até `\n\nINHERITED CONTEXT:`, e a unit ganhou `herancaDoPrompt(c)`, que é o que os TC-BRC-5/7/8/9 medem. Nenhum caso existente foi afrouxado |
| F4 | 3 | Info | O `test-retention-coverage` valida as chaves do mapa contra o CSN cru, onde a associação `branchOf` existe mas a coluna gerada `branchOf_ID` não | a chave nova `nullify` acusaria falso positivo | A validação aceita coluna OU chave de associação (`<assoc>_ID` com `cds.Association`), com o motivo escrito no teste |
| F5 | 6 | **Alta** | **O esboço do PROMPT §6.3 era mecanismo inerte:** `this._withBusy(Api.prepareBranch(…)).then(fn)` nunca receberia o preview (`_withBusy` resolve `undefined`) e rodaria o `then` também na falha (o `catch` do `_withBusy` engole o erro e chama `ApiError.handle`) — a tela viraria conversa nova sem resumo, exatamente o que o operador recusou | bifurcação sem contexto herdado, sem erro visível | A cadeia foi composta DENTRO do `_withBusy`, como `onSelectConversation` já faz; TC-BRC-UI-2 ④ prova "preparo falha → nada muda na tela, erro verbatim" |
| F6 | 6 | Média | O PROMPT omitia que `_loadConversations` reduz cada linha da projeção a 8 campos: `oRow.branchOfId` em `onSelectConversation` seria sempre `undefined` e o cartão nunca reapareceria ao reabrir | cartão herdado sumindo ao reabrir a conversa (o sintoma previsto no ATALHO) | `branchOfId`/`branchOfTitle`/`branchContext` mapeados na linha; TC-BRC-UI-6 passa pelo mapeamento real (fixture em `PATH_CONVERSAS`), não por linha entregue à mão |
| F7 | 6 | Baixa | §6.3 contradizia-se sobre `generated` ao reabrir (`true` num trecho, `null` noutro) | nota do cartão afirmando "gerado por IA" sem saber | `null` → chave `branchInherited` ("resumo herdado"); `branch` só é preenchido com `branchOfId`, senão fica o vazio de `_emptyChat` (UI-6 ③ prova que o cartão não vaza entre conversas) |
| F8 | 6 | Baixa | A validação 6.b esperava 4 ocorrências de `btnBranch|branchCard|group="1"|group="2"`; o próprio desenho põe `group` no rótulo E no campo → 6 | nenhum | Desenho mantido; contagem real registrada (6) |
| F9 | 6 | Baixa | `conversationsEmpty`, `chatEmptyText` e `help.scope.text` (pt/en) diziam "escolha **acima**" — com os seletores na barra de envio apontariam para o nada; `help.scope.text` dizia "deixe em branco" (o default é «Todos») | texto apontando para um lugar que não existe mais | Reescritos para "na barra de envio" / «Todos», com a saída por bifurcar; TC-MAN-18 (jargão) verde |
| F10 | 6 | Baixa | O `Title` do cabeçalho era estático (`{i18n>chatTitle}`): o título gerado pela onda anterior chegava ao modelo (TC-TIT-7) e **nunca à tela** — o elo 6 do roteiro anterior teria falhado no navegador | cabeçalho sem o título gerado | Ligado a `/chat/title` com fallback no nome da tela; o cabeçalho passa a ter "só título, subtítulo, Desempenho e Ajuda" de fato |
| F11 | 7 | Média | CP4 media a faixa `stripScopeFrozen`/`scopeBar` e quebraria com a remoção do header (o PLAN R6 previa; o PROMPT dizia "CP4 mantido") | caso vermelho por moldura | O POST continua medido; as asserções da faixa migraram para o `tooltip` dos seletores (`scopeFrozenTooltip` + `${ui>/scopeFrozen}`) |
| F12 | 6 | Baixa | A norma `docs/qualidade-ui.md` §20.1 item 4 (detalhe = DynamicPage com header/snappedContent) deixa de valer para o `ctx-copilot` por P4 | norma e app em desacordo | Norma não editada (fora do escopo); registrada em 10.2 como resíduo |
| F13 | 6 | Média | Premissas de framework (Diretiva 6): `OverflowToolbarLayoutData.group` com Label/ComboBox e `ExpandableText` não têm molde no repo | só o navegador confirma | Ficam para os elos A1–A3 do roteiro (+ overflow em coluna estreita) |
| F14 | 7 | Baixa | O check de CRLF do executor por `grep $'\r$'` foi vácuo (contava todas as linhas); a contagem em bytes mostra controller/Api/css/i18n em CRLF e view/harness em LF — **como já estavam antes** (índice git LF com `autocrlf=true`) | nenhum — o executor corrigiu a própria afirmação "CRLF intacto" | Nada convertido: git normaliza no índice |
| F15 | 7 | Info | `npx eslint tools/test-verbos-runtime.js` deu exit 1 sem saída uma vez; três reexecuções → 0 | nenhum | Sem ação; `npm run lint` da ETAPA 8 é o árbitro |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** MEIO-TERMO (confirmado pela aprovação do operador em 2026-09-10).

### Resumo de mudanças (factual)

- `AiConversations` ganha `branchOf` e `branchContext` (anuláveis); a tx2 do 1º turno as grava.
- `prepareBranch` gera (ou monta) o resumo e o devolve; `chat` aceita `branchOf`/`branchContext` no 1º turno.
- `chat-scoped` v2 com bloco `INHERITED CONTEXT`, renderizado em todo turno (vazio sem bifurcação).
- Operação `copilot.branch` (200) no registry; env `AI_CHAT_BRANCH_SUMMARY_GENERATED`, `AI_CHAT_BRANCH_TURNS`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `MAV_CONTEXT_AICONVERSATIONS.BRANCHOF_ID`, `.BRANCHCONTEXT` | existem no container do assinante | sonda E9 (`SELECT … WHERE ID=<nova>`) |
| Action | `prepareBranch` | `{ summary, sourceTitle, scope, generated }` | `POST /ai/prepareBranch` (request 18) |
| Prompt | `chat-scoped.v2` | `promptVersion='v2'` nos traces novos; `INHERITED CONTEXT:` no prompt | dublê (TC-BRC-5/9) |
| Metering | `copilot.branch` | `calls` +1 por preparo | `SELECT OPERATION, CALLS FROM …AICONSUMPTIONCOUNTERS` |

### Sintomas esperados se quebrar

| Sintoma observável | Provável elo quebrado |
|---|---|
| bifurcar dá 500 no HANA com a suíte verde | coluna que não chegou ao assinante (`resources.tgz`) |
| resposta da conversa bifurcada cita achado da origem como se fosse do ambiente novo | regra do `v2` ausente / bloco enviado como CONTEXT |
| nome real no `input` do dublê | `heranca` sem redação (M-BRC-2) |
| cartão some ao reabrir a conversa | `onSelectConversation` sem `branch` da linha / projeção sem `branchContext` |

### Comandos de smoke profundo

```bash
# 1) preparo + 1º turno bifurcado — request 18/19 de docs/api/requests/ia.http
# 2) sonda E1–E9 — scripts/probe-copilot-titulo-runtime.js (fases antes/depois)
```

### Cobertura runtime conhecida

- **Suíte default:** TC-BRC-1..10 (unit), TC-BRC-UI-1..6 (shell), TC-IAC2-* (regressão do turno).
- **Smoke manual obrigatório:** elos de tela A1–A4 do roteiro.
