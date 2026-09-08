# PROMPT — Refino do copiloto: histórico de volta, escopo em cascata e a vista de inventário

**Ref:** [PLAN_CTX_COPILOT_REFINO.md](PLAN_CTX_COPILOT_REFINO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.6 (escopo é TETO; plano declarativo validado); implementação de referência: [done/PROMPT_CTX_IA_CONVERSA.md](PROMPT_CTX_IA_CONVERSA.md) (fronteira em três: executor → planner → nota ao modelo), `srv/lib/ai/analysis-planner.js:138` (registry `ANALYSIS_VIEWS`), `srv/lib/ai/context-builder-scoped.js:174` (registry `VIEWS` do executor) e `srv/lib/ai/context-builder-scoped.js:759` (`buildScopedContext`); docs: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md) §3.2/§3.4, [qualidade-ui do shell](../../standards/ui5-frontend.md) (norma; a lista de qualidade vive em `mav-context-engine-shell/docs/qualidade-ui.md` §3, §8, §10), [pitfalls §6.2](../../standards/pitfalls.md) (drift de contrato no stub).
**Pré-requisito:** IA-F1c integrada nos DOIS repositórios — backend em `a9b1e5c` (`srv/lib/ai/*`, `srv/ai-service.js`), shell em `4e20349`/`128f10c` (branch `vini`) — verificar na ETAPA 0.
**Resultado:** no DEV, recarregar o `ctx-copilot` com conversas existentes lista-as por `lastAt desc` sem erro no console e sem MessageBox após turno; `[FUTURE FATAL] templateShareable` some do console; "quais sistemas estão configurados?" numa conversa sem escopo responde com os NOMES do cadastro, âncoras `system:<uuid>` conferidas, `plannerOutcome: PLANNED` e `plan.view: 'inventory'` no trace; os três seletores viram `ComboBox` com filtro *contains* em cascata (Sistema → Conector → Matriz por tipo), "Todos" como opção vazia, filho inválido limpo; `node tools/test-verbos-runtime.js` verde com o módulo REAL de `odata-paging` carregado; no estado vazio, ABAIXO do campo de pergunta, cards de sugestão (título + detalhe) com "O que está configurado" em primeiro — clicar preenche o campo com a pergunta completa, o campo continua editável e nada é enviado.

**Status (2026-09-07): CONCLUÍDO — as 3 portas do DoD atravessadas e o par arquivado.** A `DT-VALIDATION-RUNTIME-PENDING-08` fechou no mesmo dia: o operador observou em tela o caminho principal, os cards, o transcript (fechando o achado A7), o aviso de escopo congelado, o 1366×768, o console limpo, o layout do composer e o escopo visível ao rolar; a cascata de três eixos foi descartada (o eixo Matriz sai da tela — sucessor abaixo) e o polling do `ctx-onboarding` foi transferido para a `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01`, dona do defeito que o tornava inalcançável. Fecho registrado em [done/DIVIDA_TECNICA_RESOLVIDA.md §33](DIVIDA_TECNICA_RESOLVIDA.md). **Sucessores:** [PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO](../PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) (onda 1) e [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS](../PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) (onda 2).

*(Registro do estado anterior, mantido para leitura da execução:)* **parcial — executado e deployado; faltava a observação em TELA.** ETAPAs 0–10 concluídas: código, testes, docs, registries sincronizados, rebuild dos dois MTAs e deploy no DEV. A vista `inventory` está provada em runtime por probe contra o **serviço deployado** — turno ponta a ponta pelo planner real devolveu `outcome OK`, `plannerOutcome PLANNED`, `plan.view inventory`, plano sem `period` e resposta em pt-BR citando o cadastro por nome. **Move para `done/` após** o operador fechar a `DT-VALIDATION-RUNTIME-PENDING-08` (elos de tela — exigem navegador, que o agente não tem).

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../../process/PROMPT_GUIDE.md) — classificação da mudança de código, sem relação com `Findings.criticality`, que é campo da regra de detecção): **CRÍTICO** — confirmado com o operador em 2026-09-06 (tratamento completo): a fronteira nova do executor (`inventario`) lê três coleções de cadastro sob o teto do escopo, e o contrato `/ai` × shell ganha vista e âncoras novas; sem schema, sem transação nova, sem worker. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida e preenchida ao final — roteiro de diagnóstico pós-deploy, consumido só se o smoke identificar comportamento inesperado não explicado pelas dívidas declaradas.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/ai/context-builder-scoped.js:759` (executor: notas semeadas, teto ANDado, `CITABLE_IDS` enumerado, `analysis` = o que RODOU) e, no shell, `apps/ctx-copilot/webapp/service/Api.js:183-242` (`listar`/`listAi`) e `apps/shared/odata-paging.js:46-62` (UMD carregável em node).
2. **Zero breaking changes** — `chat`, `ChatResult`, `conversationStats`, as projeções `@readonly` e o `chat-scoped.v1` preservados; `listAi`/`list` continuam leitores de coleção INTEIRA; `plan-analysis.v1.md` permanece byte a byte; as vistas `findings`/`jobs` e o `DEFAULT_SPEC` não mudam.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-06; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado, constante, âncora `arquivo:linha` e ferramenta citada tem a existência verificada na ETAPA 0 (`grep`/`ls`/`sed`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `sap.m.ComboBox#setFilterFunction((sValue, oItem) => boolean)` e o evento `change` com `getSelectedItem()` nulo para texto sem item são API já provada no `admin_matrix` do Sentinel (`sentinel-shell/apps/admin_matrix/webapp/controller/BaseController.ts:231-236`) — replicar, não redescobrir. `templateShareable: false` em binding de `items` dentro de template clonado é o caminho documentado do UI5 para o aviso `[FUTURE FATAL]`; qualquer outra API de UI5 fora do padrão do repo exige smoke descartável antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — o comportamento que controla o fluxo desta entrega é o do CAP OData V4 com `$top`: **com `$top` explícito o CAP NÃO emite `@odata.nextLink`** (medido e registrado em `apps/shared/odata-paging.js:31-36`) — por isso "voltou cheia" (`rows.length >= CONVERSATIONS_TOP`) é o único sinal de truncamento que `pageAi` pode dar, e é o chamador que o interpreta. Nenhuma outra lib externa controla branch/return nesta entrega.
8. **`$top` só viaja por `pageAi`** — é o ÚNICO verbo da camada `Api` autorizado a carregar `$top`; `listAi`/`list` continuam passando pelo paginador, que rejeita `$top` por contrato (`odata-paging.js:108-113`). Nenhum `fetch` cru fora de `service/Api.js` (R1b do `check-http-lang`).
9. **Ids de prompt são imutáveis** — capacidade nova anunciada ao planner = arquivo NOVO `srv/ai/prompts/plan-analysis.v2.md`; o `v1` não recebe um byte. O registry (`srv/lib/ai/prompt-registry.js`) carrega por nome de arquivo e NÃO tem lista de ids — o "registro do v2" é o pino `PLAN_PROMPT_VERSION` em `srv/lib/ai/analysis-planner.js:58` (decisão D1 da ETAPA 0.4).
10. **Executor primeiro; o planner só aceita o que o executor executa; a nota chega ao modelo** — fronteira em três da IA-F1c. A vista `inventory` nasce no executor; o planner só a aceita com o shape mínimo (`{"view":"inventory"}`); qualquer recorte pedido junto (período, comparação, filtro, agrupamento, métrica ≠ `count`) é DESCARTADO com nota tipada que entra em `context.notes`. Nunca "aceitar e ignorar".
11. **A cascata espelha o dado, nunca inventa vínculo** — Sistema→Conector por `Sources.system_ID`; Conector→Matriz por `connectorType` com a MESMA tolerância a NULL do motor (`db/schema.cds:317-325`: só pula quando os dois lados são conhecidos e diferem); Sistema↔Matriz NÃO tem vínculo e a tela não o cria. A mesma regra vale no executor do inventário (teto do escopo, D3).
12. **Apps rodam de `dist/`** — editar `webapp/` sem `ui5 build` + `mbt build` é fix inerte (norma ui5-frontend §8; `tools/check-dist.js` é o tripwire e é o ÚLTIMO elo de `npm run lint` — entre a edição e o rebuild da ETAPA 8 ele fica vermelho de propósito; nas ETAPAs 1-4 validar pelos tools nomeados, não pelo `npm run lint` inteiro).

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

A IA-F1c entregou o copiloto conversacional (conversas persistidas, planner → `AnalysisSpec` → executor determinístico, âncoras conferidas). Três coisas ficaram fora do que o usuário vê: (A) a lista de conversas não carrega porque `_loadConversations` roteia um `$top=50` pelo paginador compartilhado, que o recusa por contrato — e o dublê do runtime-test aprovava a chamada que o módulo real reprova; (B) a pergunta mais básica ("o que existe configurado aqui?") não tem vista na allowlist e cai, honestamente, em "fora do escopo"; (C) os três seletores são `Select` independentes que aceitam combinações sem sentido e divergem do padrão de qualidade já validado no `admin_matrix` do Sentinel; (D) as sugestões do estado vazio são chips acima do transcript, longe do campo que preenchem, e nenhuma anuncia a pergunta de inventário; (E) a MESMA raiz de (A) mata o polling da primeira varredura no `ctx-onboarding`, e nenhuma guarda impede a terceira ocorrência. Este PROMPT executa as cinco frentes na ordem do PLAN §8: A → prova de A → C+D → prova de C+D → E + achados de UX → B → prova de B → docs → rebuild/suítes → deploy DEV + cadeia de observação → registries.

**Aviso de ambiente (medido em 2026-09-06):** outra sessão editou este shell durante a primeira execução e reverteu parte do trabalho. Antes de começar E ao terminar, **meça o estado com `grep`** — não confie no que foi relatado. Se um símbolo que você acabou de escrever tiver sumido, isso é o risco R8 do PLAN, não erro seu: reaplique e registre. Dois repositórios: `mav-context-engine` (raiz deste documento) e `mav-context-engine-shell` (`../mav-context-engine-shell` a partir da raiz do backend — os caminhos `apps/...` e `tools/...` abaixo são relativos à raiz do shell).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN redigido em 2026-09-04; PROMPT em 2026-09-06. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito IA-F1c integrado (dois repos)

```bash
# backend (raiz do mav-context-engine)
grep -n "ANALYSIS_VIEWS = deepFreeze" srv/lib/ai/analysis-planner.js          # 138
git log --oneline -1 -- srv/lib/ai/analysis-planner.js srv/lib/ai/context-builder-scoped.js   # a9b1e5c
git diff HEAD -- srv/lib/ai/ srv/ai-service.js srv/ai/prompts/ test/lib/test-ia-conversa.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
# shell (raiz do mav-context-engine-shell)
git log --oneline -1 -- apps/ctx-copilot/webapp/controller/Copilot.controller.js   # 4e20349 (ou posterior)
git status --short apps/ctx-copilot apps/shared tools | grep -q . && echo "SHELL DIVERGE DE HEAD"
```

- (1) não casa → **ABORTAR**: a premissa do PLAN caiu.
- Working tree divergindo nos arquivos da IA-F1c → prosseguir com warning + `DT-GIT-PREREQ-COPILOT_REFINO` (Alta) na tabela de findings (git é ato do operador).

### 0.2 Ancoragem — backend

- [ ] `grep -n "^const ANALYSIS_VIEWS\|^  findings: {\|^  jobs: {\|^const DEFAULT_SPEC" srv/lib/ai/analysis-planner.js` → 138 / 140 / 161 / 190
- [ ] `grep -n "PLAN_PROMPT_VERSION = 'v1'" srv/lib/ai/analysis-planner.js` → 58
- [ ] `grep -n "^function vistaHonraOTeto\|^async function validateSpec\|^function retratoPadrao\|^function nota(" srv/lib/ai/analysis-planner.js` → 689 / 743 / 709 / 371
- [ ] `grep -n "const temRecorte" srv/lib/ai/analysis-planner.js` → 818 (o `nomeVista !== 'findings'` já marca vista nova como `PLANNED`)
- [ ] `grep -n "^const VIEWS = Object.freeze\|^const ESCOPO_POR_VISTA\|^const CATALOGOS\|^const ENT = Object.freeze\|^async function buildScopedContext\|^function enumerarCitaveis\|^function executedPlan\|^async function resolveScopeNames" srv/lib/ai/context-builder-scoped.js` → 174 / 217 / 145 / 127 / 759 / 730 / 1029 / 485
- [ ] `grep -n "const viewName = VIEWS\[spec.view\] ? spec.view : 'findings'" srv/lib/ai/context-builder-scoped.js` → 783 (ponto do desvio do inventário)
- [ ] `grep -c "inventory" srv/lib/ai/analysis-planner.js srv/lib/ai/context-builder-scoped.js srv/ai/prompts/plan-analysis.v1.md srv/ai-service.js` → **0** em todos; `ls srv/ai/prompts/plan-analysis.v2.md` → não existe
- [ ] `grep -c "plan-analysis" srv/lib/ai/prompt-registry.js` → **0** — prova de que o registry não lista ids (carrega `${id}.${version}.md` por nome); ver D1
- [ ] `grep -n "context\.\(examples\|series\|aggregates\)" srv/ai-service.js` → **0** — o handler trata o contexto como opaco (`redact` + `context.analysis` em `:967`); o shape novo do inventário não quebra o handler
- [ ] `grep -an "TC-IAC2-31:\|TC-IAC2-32:\|não tem dimensão de domínio fechado\|conferidos >= 20\|conferidos >= 10" test/lib/test-ia-conversa.js` → 1686 / 1789 / 1806 / 1785 / 1848; `grep -ac "await it('TC-IAC2-" test/lib/test-ia-conversa.js` → 40; `grep -ac "TC-CPR-" test/lib/test-ia-conversa.js` → **0**
- [ ] `grep -an "^async function executarSpec\|^function montar\|^function semear\|^const SYS_A\|^const SYS_B\|^const SRC_A\|^const MTX" test/lib/test-ia-conversa.js` → 532 / 677 / 658 / 591 / 592 / 593 / 595
- [ ] `grep -n "^entity Systems\|^entity Sources\|^entity RuleMatrices" db/schema.cds` → 151 / 172 / 285; `grep -n "  system   : Association to Systems;" db/schema.cds` → ~227 (`Sources.system_ID` existe e a projeção `Sources` do `MainService` a expõe — `srv/service.cds:68`, `*` menos `pushCredentialHash`); `grep -n "  connectorType     : String(30);" db/schema.cds` → ~325 (`RuleMatrices.connectorType`, exposto pela projeção)
- [ ] `grep -n "^| \`jobs\`" docs/api/07_IA_Copiloto.md` → 131; `grep -n "^### 13\." docs/api/requests/ia.http` → 117; `grep -c "inventory" docs/api/07_IA_Copiloto.md docs/api/requests/ia.http` → 0 / 0

### 0.3 Ancoragem — shell

- [ ] `grep -n "listAi: function\|^  function listar\|^  function send(" apps/ctx-copilot/webapp/service/Api.js` → 242 / 183 / 118; `grep -c "pageAi" apps/ctx-copilot/webapp/service/Api.js` → **0**
- [ ] `grep -n "CONVERSATIONS_TOP" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 83, 438, 456; `grep -n "Api.listAi(sPath)" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 439 (o defeito); `grep -n "_loadScopeLists: function\|_rotuloDaFonte: function\|onScopeChange: function\|onNewConversation: function\|onSelectConversation: function\|_chipsDoPlano: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 353 / 392 / 411 / 424 / 473 / 852
- [ ] `grep -n "use paginação OU \$top" apps/shared/odata-paging.js` → 110 (a guarda que o dublê escondia)
- [ ] `grep -n 'id="scopeBar"\|id="selSystem"\|id="selSource"\|id="selMatrix"\|id="btnNewConversation"\|id="btnHelpScope"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 73 / 76 / 87 / 98 / 112 / 120; `grep -n 'items="{ui>planChips}"\|items="{ui>anchorChips}"\|items="{ui>followUps}"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 391 / 407 / 420; `grep -c "templateShareable" apps/ctx-copilot/webapp/view/Copilot.view.xml` → **0**
- [ ] `grep -n "^scopeAny=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → `(qualquer)` / `(any)`; `grep -c "analysisView.inventory\|msgScopeNoMatch" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 0 / 0
- [ ] `grep -n '"ctx-copilot/shared/odata-paging": { readAll' tools/test-verbos-runtime.js` → 3499 (o dublê permissivo); `grep -n "const PATH_CONVERSAS\|const PATH_SOURCES\|const PATH_MATRICES\|const LISTAS_ESCOPO\|const COLUNAS_SERVIDOR\|stubs\[\"ctx-copilot/service/Api\"\] = {" tools/test-verbos-runtime.js` → 2153 / 2251 / 2252 / 2263 / 2176 / 2306
- [ ] `grep -n '"apiBudgetTokens", "apiBudgetRefillAt", "system_ID"\]' tools/test-verbos-runtime.js` → 2182 e `grep -n '"publishedAt", "origin", "baselineProtected", "connectorType",' tools/test-verbos-runtime.js` → 2186 — o dublê JÁ conhece `Sources.system_ID` e `RuleMatrices.connectorType`: o `$select` novo não é recusado; só as constantes `PATH_*` e as linhas de `LISTAS_ESCOPO` precisam acompanhar
- [ ] `grep -n "byId: function (sId) {" tools/test-verbos-runtime.js` → 2367 (só `chatInput` responde — os ComboBoxes precisam de dublê na ETAPA 4)
- [ ] `ls apps/ctx-copilot/webapp/service/scope-filter.js tools/test-scope-filter.js` → nenhum existe; `ls tools/test-odata-paging.js` → existe (molde); `grep -o "node tools/test-odata-paging.js" package.json` → 1 hit (ponto de inserção do tool novo em `check:front`)
- [ ] `sed -n 231,236p ../sentinel-shell/apps/admin_matrix/webapp/controller/BaseController.ts` → `_applyContainsFilter` (`oItem.getText().toLowerCase().includes(sValue.toLowerCase())`); `sed -n 42,60p ../sentinel-shell/apps/admin_matrix/webapp/view/MatrixList.view.xml` → `HBox wrap="Wrap" alignItems="End"` com `VBox` + `Label` acima do campo, larguras fixas
- [ ] `grep -n "R2 §3" tools/check-ux.js` → `placeholder` só em `SearchField` (o ComboBox novo NÃO leva `placeholder`; a dica vai para `help.scope.text`)
- [ ] `grep -n "SUGGESTION_KEYS = \[\|_sugestoes: function\|onSuggestion: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 92 / 325 / 700; `grep -n 'id="chatEmpty"\|id="suggestionsBox"\|id="chatComposer"\|id="chatAiNotice"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → os quatro presentes, NESTA ordem de linha (o bloco de sugestões hoje vive dentro do `chatEmpty`, acima do transcript; o composer vem depois); `grep -c 'id="suggestionsList"\|suggestionsTitle' apps/ctx-copilot/webapp/view/Copilot.view.xml` → **0**
- [ ] `grep -c "^suggestion\." apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 6 / 6; `grep -c "suggestion\.inventory\|^suggestionsTitle" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 0 / 0; `grep -n "^\.ctxChipButton" apps/ctx-copilot/webapp/css/style.css` → 116 (ponto de inserção das classes dos cards)
- [ ] `grep -n "CP13 estado vazio\|function eventoChip" tools/test-verbos-runtime.js` → 3228 / 2413 — o CP13 assere `≥ 4` sugestões vindas do bundle e as duas analíticas por regex, sem limitar a contagem: permanece intacto e o TC-CPR-11 se soma a ele

### 0.4 Decisões escritas aqui (premissas do PLAN refinadas pela leitura do código)

- **D1 — onde o `v2` é "registrado".** `prompt-registry.js` não tem lista (0.2): o pino é `PLAN_PROMPT_VERSION = 'v2'` em `analysis-planner.js:58`. `prompt-registry.js` **não é editado**; o item "registro do `plan-analysis.v2`" do PLAN §4.5 se cumpre nessa constante. O checklist do PLAN §7 (`grep plan-analysis.v2 prompt-registry.js`) lê-se como `grep -n "PLAN_PROMPT_VERSION = 'v2'" srv/lib/ai/analysis-planner.js`.
- **D2 — a bateria de paridade precisa de RAMO para vista sem dimensão.** `TC-IAC2-32` exige, por vista, uma dimensão de domínio fechado (`assert.ok(entrada, "'${nomeVista}' não tem dimensão de domínio fechado…")`) e um `ESCOPO_POR_VISTA[vista]` com os mesmos `scopePaths`; a vista `inventory` (sem dimensões) reprovaria como está. Opções: (i) afrouxar a asserção para pular vistas sem dimensão — **rejeitada**, é a guarda anti-vácuo; (ii) ramo explícito: vista com `kind: 'inventory'` é conferida pelo que ELA promete — spec com `period`/`comparisonPeriod`/`filters`/`groupBy`/`orderBy`/`metrics≠count` sai do `validateSpec` com TODOS descartados e uma nota `inventory_cut_unsupported` por campo; o teto vira predicado nas três coleções; `scopePaths` ≡ `ESCOPO_POR_VISTA.inventory`; os contadores `conferidos` continuam subindo — **escolhida** (é o TC-CPR-10 do PLAN). Vista sem dimensão e sem `kind: 'inventory'` continua reprovando.
- **D3 — como o TETO se expressa no inventário (PLAN §4.5: "escopo intersecta como teto").** Registry (planner e executor): `scopePaths`/`ESCOPO_POR_VISTA.inventory = { system: 'ID', source: 'ID', matrix: 'ID' }` — cada eixo do escopo restringe a coleção HOMÔNIMA à própria linha. As outras coleções seguem só os vínculos REAIS (Diretiva 11): `scope.system` ⇒ `Sources.system_ID = system`; matrizes NÃO se restringem por sistema (sem vínculo) e o contexto ganha a nota `inventory_matrices_not_linked_to_system`; `scope.source` ⇒ `Systems.ID = source.system_ID` (fonte sem sistema ⇒ lista de sistemas vazia + nota `inventory_source_without_system`) e `RuleMatrices` por tipo com tolerância a NULL (`source.connectorType` nulo ⇒ todas); `scope.matrix` ⇒ `Sources` por tipo com tolerância a NULL (`matrix.connectorType` nulo ⇒ todas) e `Systems.ID in (system_ID das fontes resultantes)`; eixos combinados ⇒ AND das restrições aplicáveis. Teto de **50 linhas por coleção** (`INVENTORY_MAX_ROWS`, constante congelada — entra no hash, nunca env) + `COUNT` total por coleção, cada bloco declarando `shown`/`total`.
- **D4 — shape do contexto de inventário** (o `chat-scoped.v1` NÃO muda — P7): `scope` (igual às demais vistas); `analysis: { view: 'inventory', entities: [ENT.SYSTEMS, ENT.SOURCES, ENT.MATRICES], scope: <aplicado>, filters: [], groupBy: [], metrics: ['count'], limit: 50, notes }` — **sem `period`** (o chip de período não é construído quando `oPlan.period` falta, `Copilot.controller.js:866`); `aggregates: { inventory: { systems: { shown, total }, sources: { shown, total }, matrices: { shown, total } } }` (é daqui que o modelo lê números — regra "números só de `aggregates`"); `inventory: { systems: { items: [{ id, name }] }, sources: { items: [{ id, label, connectorType, systemId, enabled }] }, matrices: { items: [{ id, name, connectorType, active, status }] } }` com `label` da fonte = `destinationName` ou o rótulo push que o builder já usa (`CATALOGOS.source.labelColumn`; fonte push = `connectorType`); `notes` (mesma referência em `analysis.notes`); `CITABLE_IDS` = `agg:inventory:systems|sources|matrices` + `system:<uuid>` + `source:<uuid>` + `matrix:<uuid>` de cada item presente — enumerados pela própria função do inventário (o `enumerarCitaveis` das vistas de evento não é chamado). Sem chave `examples` (nada para o modelo "contar por engano").
- **D5 — o tool novo entra na cadeia.** `tools/test-scope-filter.js` é adicionado a `check:front` em `package.json` imediatamente após `node tools/test-odata-paging.js` (o `check-dist` continua sendo o ÚLTIMO elo).

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Frente A: a lista de conversas volta a carregar + `templateShareable` (Complexidade: Baixa)

**Arquivos (shell):** `apps/ctx-copilot/webapp/service/Api.js`, `apps/ctx-copilot/webapp/controller/Copilot.controller.js`, `apps/ctx-copilot/webapp/view/Copilot.view.xml`

### 1.1 `Api.pageAi` (PLAN §4.1, verbatim) — inserir logo após `listAi` (`Api.js:242`)

```js
    /**
     * UMA página de coleção do AiAssistService, com `$top` explícito — leitura de
     * NAVEGAÇÃO, em contraste com `listAi` (coleção INTEIRA, para dado que não
     * pode ser afirmado pela metade). Com `$top` o CAP não emite
     * `@odata.nextLink` (contrato do `shared/odata-paging`): "voltou cheia" é o
     * único sinal honesto de que há mais, e é o CHAMADOR quem o interpreta.
     * Passa pelo MESMO `send` — Accept-Language, CSRF e contrato de erro.
     */
    pageAi: function (sPath) {
      return send(_sAi, "GET", sPath).then(function (oJson) {
        return { rows: (oJson && oJson.value) || [] };
      });
    },
```

### 1.2 `_loadConversations` (`Copilot.controller.js:438-456`)

```js
// ANTES
      return Api.listAi(sPath).then(function (oResult) {
        …
          truncated: !!oResult.truncated || aRows.length >= CONVERSATIONS_TOP,
// DEPOIS
      return Api.pageAi(sPath).then(function (oResult) {
        …
          truncated: aRows.length >= CONVERSATIONS_TOP,
```

Atualizar o comentário de `CONVERSATIONS_TOP` (`:77-83`) para nomear `pageAi` como o verbo da leitura de navegação. `_loadTranscript` (`:542`) continua em `listAi` — coleção inteira, sem `$top`, correto como está.

### 1.3 `templateShareable` (`Copilot.view.xml:391, 407, 420`)

```xml
<!-- ANTES -->  <HBox id="turnPlanChips" wrap="Wrap" items="{ui>planChips}">
<!-- DEPOIS --> <HBox id="turnPlanChips" wrap="Wrap" items="{path: 'ui>planChips', templateShareable: false}">
```

Idem `turnAnchorChips` (`ui>anchorChips`) e `turnFollowChips` (`ui>followUps`). O `suggestionsBox` fica fora: não vive dentro de template clonado.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "pageAi" apps/ctx-copilot/webapp/service/Api.js` → definição (1 hit no `return {…}`); `grep -n "Api.pageAi(sPath)\|Api.listAi(sPath)" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → `pageAi` em `_loadConversations`, `listAi` só no transcript
- [ ] `grep -n '\$top' apps/ctx-copilot/webapp/controller/Copilot.controller.js` → apenas a URL passada a `pageAi`
- [ ] `grep -c "templateShareable: false" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 3
- [ ] `node --check apps/ctx-copilot/webapp/service/Api.js apps/ctx-copilot/webapp/controller/Copilot.controller.js` → exit 0

**Runtime:** ETAPA 2 (o módulo real do paginador é o que prova que a rota nova não passa por ele) e cadeia da ETAPA 9 (elos 1-3).

---

## ETAPA 2 — Dublê → módulo REAL no runtime-test + TC-CPR-1/2 (Complexidade: Média)

**Arquivos (shell):** `tools/test-verbos-runtime.js`

### 2.1 O paginador real onde o defeito nasceu (`:3499`)

```js
// ANTES
      "ctx-copilot/shared/odata-paging": { readAll: function () { return Promise.resolve({ rows: [], truncated: false }); } },
// DEPOIS — o módulo REAL: UMD carrega em node (tools/test-odata-paging.js:20 prova),
// e a guarda do $top volta a rodar onde o defeito nasceu.
      "ctx-copilot/shared/odata-paging": require(path.join(ROOT, "apps", "shared", "odata-paging.js")),
```

### 2.2 O stub de `Api` do controller ganha `pageAi` (`montarChat`, `:2306`)

`pageAi: function (sCaminho) { reg.paginas.push(sCaminho); return lerColecao(sCaminho, reg.listasAi); }` — com `paginas: []` em `reg`. Ele registra em `reg.listasAi` TAMBÉM (CP1 e CP2 continuam afirmando "a lista foi lida de `AiConversations`") e em `reg.paginas` (é o que discrimina o verbo).

### 2.3 Casos novos (padrão `caso(...)`, seção do ctx-copilot)

- **TC-CPR-1** (via `carregarApi`, molde do CP18): fetch dublê com 3 linhas; `Api.pageAi("AiConversations?$orderby=lastAt%20desc&$top=50")` → `{ rows: [3] }`, **1** requisição, header `Accept-Language` presente, e o paginador real NÃO foi chamado (o único fetch é o do `send`).
- **TC-CPR-2** (via `carregarApi`, módulo real): `Api.listAi("AiConversations?$top=5")` → rejeição cuja mensagem contém `use paginação OU $top` — a guarda intacta. Mutação: reverter o §1.2 (voltar a `listAi` no controller) tem de reprovar em **CP2** — acrescentar a CP2 a asserção `amb.reg.paginas.indexOf(PATH_CONVERSAS) !== -1` **e** que nenhum caminho com `$top` está em `reg.listasAi` fora de `reg.paginas` (isto é, o `$top` só chegou por `pageAi`).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "readAll: function" tools/test-verbos-runtime.js` → **0** (dublê removido); `grep -c "TC-CPR-1\|TC-CPR-2" tools/test-verbos-runtime.js` → 2

**Runtime:**

- [ ] `node tools/test-verbos-runtime.js` → linha final `OK — nenhum caso falhou.` e a contagem de casos do ctx-copilot sobe em 2 vs baseline (anotar N); rodar a suíte INTEIRA aqui e absorver o R1 do PLAN (casos que dependiam do dublê permissivo reprovando = o teste fazendo o trabalho que o dublê impedia — corrigir o app, não o teste)
- [ ] Mutação M-A (reverter §1.2 no controller): `node tools/test-verbos-runtime.js` → CP2 FAIL; restaurar

---

## ETAPA 3 — Frentes C e D: cascata, ComboBox *contains*, faixa, textos e cards de sugestão (Complexidade: Alta)

**Arquivos (shell):** `apps/ctx-copilot/webapp/service/scope-filter.js` (**NOVO**), `apps/ctx-copilot/webapp/controller/Copilot.controller.js`, `apps/ctx-copilot/webapp/view/Copilot.view.xml`, `apps/ctx-copilot/webapp/i18n/i18n.properties`, `apps/ctx-copilot/webapp/i18n/i18n_en.properties`, `apps/ctx-copilot/webapp/css/style.css`

### 3.1 `scope-filter.js` — cascata como funções puras (UMD, molde `apps/shared/odata-paging.js:46-62`)

```js
(function (factory) {
  "use strict";
  if (typeof sap !== "undefined" && sap.ui && sap.ui.define) { sap.ui.define([], factory); }
  // eslint-disable-next-line no-undef
  else if (typeof module !== "undefined" && module.exports) { module.exports = factory(); } // eslint-disable-line no-undef
}(function () {
  "use strict";
  /** Fonte aparece se não há sistema escolhido OU pertence a ele. Fonte desanexada (systemId vazio) só em "Todos". */
  function filtrarFontes(aFontes, sSistemaId) { … }
  /** Matriz aparece se não há fonte OU a fonte não tem tipo OU a matriz não tem tipo OU os tipos são iguais (regra M5, db/schema.cds:317-325). */
  function filtrarMatrizes(aMatrizes, oFonte) { … }
  /** A key sobrevive se ainda existe na lista filtrada; senão "" (sem recorte). A opção vazia (ID "") sempre sobrevive. */
  function manterSelecao(aLinhas, sKey) { … }
  return { filtrarFontes: filtrarFontes, filtrarMatrizes: filtrarMatrizes, manterSelecao: manterSelecao };
}));
```

### 3.2 Controller

- `sap.ui.define` ganha `"ctx-copilot/service/scope-filter"` (após `service/Api`).
- `_loadScopeLists` (`:353`): o `$select` de `Sources` vira `ID,destinationName,connectorType,system_ID` e o de `RuleMatrices` vira `ID,name,connectorType`; cada linha mapeada guarda `systemId: oRow.system_ID || ""` (fontes) e `connectorType: oRow.connectorType || ""` (fontes e matrizes); as listas COMPLETAS vão para `/systemsAll`, `/sourcesAll`, `/matricesAll` (com a opção vazia em primeiro) e `_derivarCascata()` deriva as visíveis `/systems`, `/sources`, `/matrices`. `_emptyState` declara as três chaves `*All`.
- `_derivarCascata()`: lê `/scope`; `/systems` = `/systemsAll`; `/sources` = `filtrarFontes(/sourcesAll, scope.system)`; `/matrices` = `filtrarMatrizes(/matricesAll, fonte selecionada em /sourcesAll)`; aplica `manterSelecao` a `scope.source` e `scope.matrix` (troca de pai limpa filho inválido e preserva o válido). **Com `/scopeFrozen` true, as três listas visíveis são as COMPLETAS** — a conversa aberta exibe o recorte que o servidor gravou, e a cascata nunca esconde o registro de auditoria.
- `onScopeChange(oEvent)`: mantém o toast de escopo congelado; identifica o eixo pelo `CustomData` `axis` (`system|source|matrix`) do ComboBox de origem; **texto livre**: `getSelectedItem()` nulo com `getValue()` não vazio ⇒ `setValue("")`, chave do eixo = `""`, `valueState="Error"` + `valueStateText` = `msgScopeNoMatch` (qualidade-ui §10 — digitação nunca vira valor de escopo); seleção válida ⇒ `valueState="None"`; em seguida `_derivarCascata()`.
- `onNewConversation` (`:424`): após descongelar, `_derivarCascata()` (mantém a seleção atual, limpa só o que ficou inválido). `onSelectConversation` (`:485`): após gravar `/scope`, `_derivarCascata()` (congelado ⇒ listas completas).
- `_aplicarFiltroContains(["selSystem", "selSource", "selMatrix"])` no `onInit`, depois do bundle: `setFilterFunction(function (sValue, oItem) { return oItem.getText().toLowerCase().indexOf(sValue.toLowerCase()) !== -1; })` — molde `BaseController.ts:231-236` do Sentinel, em JS.
- Comentários da faixa (`:333-352`, `:402-416`) reescritos na voz do que fazer (AGENTS §12b): descrevem ComboBox + cascata, sem "antes era Select".

### 3.3 View (`:68-129`) — faixa no molde do Sentinel (`MatrixList.view.xml:42-60`)

O `OverflowToolbar id="scopeBar"` vira `HBox id="scopeBar" wrap="Wrap" alignItems="End"` com três `VBox` (Label ACIMA do campo) e, à direita (`HBox` com `layoutData` `growFactor="1"` como espaçador + os dois botões inalterados). Um seletor, os outros dois idênticos trocando o eixo:

```xml
<VBox id="scopeSystemBox" class="sapUiTinyMarginEnd">
    <Label id="lblSystem" text="{i18n>scopeSystem}" labelFor="selSystem" />
    <ComboBox
        id="selSystem"
        width="14rem"
        selectedKey="{ui>/scope/system}"
        change=".onScopeChange"
        enabled="{= !${ui>/scopeFrozen} }"
        valueStateText="{i18n>msgScopeNoMatch}"
        items="{ui>/systems}">
        <core:Item id="itemSystem" key="{ui>ID}" text="{ui>name}" />
        <customData><core:CustomData id="axisSystem" key="axis" value="system" /></customData>
    </ComboBox>
</VBox>
```

Sem `placeholder` (check-ux R2), sem `selectionChange` (é `change`), ids novos sem colisão.

### 3.4 i18n (paridade pt/en — `tools/check-i18n.js`)

| Chave | pt | en |
|---|---|---|
| `scopeAny` | `Todos` | `All` |
| `msgScopeNoMatch` (NOVA) | `Escolha um item da lista. O texto digitado não corresponde a nenhum sistema, conector ou matriz.` | `Pick an item from the list. The text you typed matches no system, connector or matrix.` |
| `analysisView.inventory` (NOVA) | `Inventário` | `Inventory` |
| `help.scope.text` | acrescentar 1 frase: `O sistema escolhido filtra a lista de conectores, e o conector filtra a lista de matrizes compatíveis por tipo.` | `The chosen system filters the connector list, and the connector filters the list of matrices compatible by type.` |

Auditoria dos textos de autoria do app contra os moldes do PLAN §9.6 (instrução no imperativo; botão no infinitivo; vazio "Nenhum(a) X …" nomeando o escopo; tooltip só em ícone/abreviação): reescrever só o que desviar; mensagens de servidor verbatim não se tocam. Registrar na tabela de findings QUAIS chaves mudaram.

### 3.5 Frente D — sugestões como cards abaixo do campo de pergunta (PLAN §3.5/§4.7, P8; molde Open WebUI)

- **Controller:** `SUGGESTION_KEYS` (`:92-99`) ganha `"suggestion.inventory"` como PRIMEIRO item; `_sugestoes()` (`:325`) devolve `{ key: sKey, title: this._t(sKey + ".title"), hint: this._t(sKey + ".hint"), text: this._t(sKey) }`; `onSuggestion` (`:700`) continua lendo `text` — preenche, nunca envia. **`_chipsDoPlano` está em `:852` e o chip de período em `:866`** (medido na ETAPA 0; reancore por conteúdo, não por número). Comentário de `SUGGESTION_KEYS` reescrito (cards; inventário em primeiro porque é a pergunta de primeiro contato).
- **View:** o `HBox id="suggestionsBox"` sai do `chatEmpty` (a `IllustratedMessage` fica); logo APÓS o `HBox id="chatComposer"` e ANTES do `chatAiNotice` entra:

```xml
<VBox id="suggestionsBlock" visible="{= !${ui>/chat/hasTurns} }" class="sapUiSmallMarginTop">
    <HBox id="suggestionsHeader" alignItems="Center" class="sapUiTinyMarginBottom">
        <core:Icon id="suggestionsIcon" src="sap-icon://lightbulb" class="sapUiTinyMarginEnd ctxMuted" />
        <Text id="suggestionsTitle" text="{i18n>suggestionsTitle}" class="ctxMuted" />
    </HBox>
    <List id="suggestionsList" showSeparators="None" ariaLabelledBy="suggestionsTitle" items="{ui>/suggestions}">
        <items>
            <CustomListItem
                id="suggestionCard"
                type="{= ${ui>/canUseAi} ? 'Active' : 'Inactive' }"
                press=".onSuggestion"
                class="ctxSuggestionCard">
                <VBox id="suggestionCardBox">
                    <Text id="suggestionCardTitle" text="{ui>title}" class="ctxSuggestionTitle" />
                    <Text id="suggestionCardHint" text="{ui>hint}" class="ctxSuggestionHint ctxMuted" />
                </VBox>
            </CustomListItem>
        </items>
    </List>
</VBox>
```

- **CSS** (`css/style.css`, ao lado de `.ctxChipButton`, `:116`): `.ctxSuggestionCard` (padding `0.5rem 0.75rem`, `border-radius: 0.75rem`, hover com `var(--sapList_Hover_Background)`), `.ctxSuggestionTitle` (`font-weight: 600`), `.ctxSuggestionHint` (`font-size: 0.8125rem`). Mesmas variáveis de tema que as classes de chip.
- **i18n** (os seis textos completos atuais permanecem — o CP13 os assere por regex):

| Chave | pt | en |
|---|---|---|
| `suggestionsTitle` | `Sugestões` | `Suggested` |
| `suggestion.inventory` | `Quais sistemas, conectores e matrizes estão configurados?` | `Which systems, connectors and matrices are configured?` |
| `suggestion.inventory.title` / `.hint` | `O que está configurado` / `sistemas, conectores e matrizes deste recorte` | `What is configured` / `systems, connectors and matrices of this scope` |
| `suggestion.summary.title` / `.hint` | `Resumo do recorte` / `como está nos últimos 30 dias` | `Scope summary` / `how it is doing over the last 30 days` |
| `suggestion.critical.title` / `.hint` | `Achados críticos` / `quais estão abertos agora` | `Critical findings` / `which ones are open right now` |
| `suggestion.compare.title` / `.hint` | `Compare períodos` / `esta semana contra a anterior` | `Compare periods` / `this week against the previous one` |
| `suggestion.worse.title` / `.hint` | `Execuções que pioraram` / `quais jobs falham mais desde segunda` | `Runs that got worse` / `which jobs fail more since Monday` |
| `suggestion.topSource.title` / `.hint` | `Conector mais crítico` / `qual causa mais incidentes críticos` | `Most critical connector` / `which one causes the most critical incidents` |
| `suggestion.trend.title` / `.hint` | `Tendência de falhas` / `as falhas de autenticação estão subindo?` | `Failure trend` / `are authentication failures trending up?` |

### 3.6 Os dois achados de UX absorvidos (PLAN §3.7/§4.9, premissa P9)

- **Aviso de escopo congelado num canal que existe.** `enabled=false` não emite `change`: o toast do `onScopeChange` é inalcançável por construção (medido em navegador — clicar com a conversa em curso dá `toast: 0`). Acrescente, imediatamente ACIMA do `HBox id="scopeBar"`:

```xml
<MessageStrip
    id="stripScopeFrozen"
    class="sapUiSmallMarginTop sapUiSmallMarginBeginEnd"
    type="Information"
    showIcon="true"
    text="{i18n>msgScopeFrozen}"
    visible="{ui>/scopeFrozen}" />
```

  e **remova do `onScopeChange` o ramo do toast** (ele fica só com a cascata do §3.2). A chave `msgScopeFrozen` NÃO é apagada — muda de canal. Mantenha o `enabled="{= !${ui>/scopeFrozen} }"` nos três ComboBoxes: ele continua sendo o espelho da regra do servidor.

- **Altura elástica sem risco de tela vazia.** `height="100%"` numa FlexBox é o caminho conhecido para altura zero (tela em branco, sem erro). Faça por **teto relativo à viewport**: mantenha `height="24rem"` em `masterScroll` e `height="28rem"` em `transcriptScroll` como piso, acrescente a cada um `class="ctxCopilotMasterScroll"` / `class="ctxCopilotTranscriptScroll"`, e em `css/style.css`, ao lado de `.ctxCopilotMaster`:

```css
/* Teto RELATIVO à viewport: em 1366×768 o painel Desempenho caía fora da área
   visível (medido: statsPanel.top 900 de 1000). O `height` da view continua
   sendo o piso — trocar por `height:100%` aqui é o caminho conhecido para o
   defeito de altura zero, que apaga a tela sem erro nenhum. */
.ctxCopilotMasterScroll { max-height: min(24rem, 38vh); }
.ctxCopilotTranscriptScroll { max-height: min(28rem, 46vh); }
```

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "<ComboBox" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 3; `grep -c "<Select" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 0; `grep -n 'placeholder=' apps/ctx-copilot/webapp/view/Copilot.view.xml` → só o do campo de pergunta (`chatPlaceholder`)
- [ ] `grep -n "^scopeAny=\|^msgScopeNoMatch=\|^analysisView.inventory=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 3 chaves × 2 bundles
- [ ] `grep -n "filtrarFontes\|filtrarMatrizes\|manterSelecao" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → call sites em `_derivarCascata` (guarda E call site)
- [ ] `grep -n 'id="chatComposer"\|id="suggestionsList"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → `chatComposer` numa linha MENOR que `suggestionsList`; `grep -c 'id="suggestionsBox"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 0; `grep -n '"suggestion.inventory"' apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 1 hit, primeiro item de `SUGGESTION_KEYS`
- [ ] `grep -c "^suggestion\." apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 21 / 21 (7 × texto/título/detalhe); `grep -n "^suggestionsTitle=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/ctx-copilot/webapp/i18n/i18n_en.properties` → 1 em cada; `grep -c "ctxSuggestionCard\|ctxSuggestionTitle\|ctxSuggestionHint" apps/ctx-copilot/webapp/css/style.css` → 3
- [ ] `grep -c 'id="stripScopeFrozen"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 1 e ele aparece em linha MENOR que `id="scopeBar"`; `grep -c "msgScopeFrozen" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → **0** (o ramo morto saiu) e → 1 em cada bundle i18n (a chave permanece)
- [ ] `grep -c "ctxCopilotMasterScroll\|ctxCopilotTranscriptScroll" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 2 e `... css/style.css` → 2; `grep -n 'height="24rem"\|height="28rem"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 2 (o piso permanece)
- [ ] `node --check apps/ctx-copilot/webapp/service/scope-filter.js apps/ctx-copilot/webapp/controller/Copilot.controller.js` → exit 0; `node tools/check-ux.js` e `node tools/check-i18n.js` → exit 0

**Runtime:** ETAPA 4 (funções puras + verbo no runtime-test) e cadeia da ETAPA 9 (elo UI).

---

## ETAPA 4 — Provas das Frentes C e D: TC-CPR-3/4/5, CP20/CP21 e TC-CPR-11 (Complexidade: Média)

**Arquivos (shell):** `tools/test-scope-filter.js` (**NOVO**, molde `tools/test-odata-paging.js`), `tools/test-verbos-runtime.js`, `package.json`

### 4.1 `tools/test-scope-filter.js`

`require` do módulo UMD; casos TC-CPR-3 (2 sistemas, 3 fontes — uma desanexada: `filtrarFontes(aFontes, "S1")` só fontes de S1; desanexada só com `""`), TC-CPR-4 (fonte sem tipo mantém todas; matriz sem tipo é mantida sob qualquer fonte; tipos iguais mantém; tipos diferentes remove), TC-CPR-5 (`manterSelecao`: key presente sobrevive, ausente vira `""`, `""` sempre sobrevive). Saída no molde: `OK — nenhum caso falhou.` / exit 1 com contagem. Registrar em `check:front` (D5).

### 4.2 Runtime-test

- `PATH_SOURCES` (`:2251`) → `Sources?$select=ID,destinationName,connectorType,system_ID&$orderby=destinationName`; `PATH_MATRICES` (`:2252`) → `RuleMatrices?$select=ID,name,connectorType&$orderby=name`; linhas de `LISTAS_ESCOPO` (`:2263`) ganham `system_ID` (F-1 → "S-1"; F-PUSH → null) e `connectorType` na matriz (M-9 → null) + uma 2ª matriz `M-2` com `connectorType: "AUDITLOG"` e um 2º sistema `S-2`.
- `montarChat`: stub `"ctx-copilot/service/scope-filter"` = módulo REAL (`require(path.join(ROOT, "apps", "ctx-copilot", "webapp", "service", "scope-filter.js"))`); `byId` (`:2367`) devolve, para `selSystem|selSource|selMatrix`, um dublê de ComboBox que registra `setValueState`/`setValue`/`setFilterFunction` em `reg`.
- **CP20** cascata: `_loadScopeLists` → `/sourcesAll` tem 2 fontes e `/sources` também (sem sistema); `onScopeChange` com evento cujo `getSource()` é o dublê de `selSystem` (`axis: system`, item "S-1") → `/sources` só F-1 (F-PUSH desanexada some), `/matrices` inalterada; escolher F-PUSH (tipo AUDITLOG) com `/scope/matrix = "M-9"` (tipo nulo) → M-9 sobrevive, M-2 idem (mesmo tipo); trocar para F-1 (tipo nulo) → todas; mutação de `/scope/matrix` para uma matriz que saiu da lista → vira `""`.
- **CP21** texto livre: `getSelectedItem()` nulo + `getValue()` "banana" → chave do eixo `""`, `setValueState("Error")` registrado, `setValue("")` registrado; seleção válida em seguida → `setValueState("None")`.
- **TC-CPR-11** cards de sugestão (ao lado do CP13, que permanece): `_sugestoes()` devolve 7 itens, cada um com `key`/`title`/`hint`/`text` (no dublê de bundle, todos começando com `suggestion.`), o PRIMEIRO com `text === "suggestion.inventory"`; bundles reais pt/en trazem `suggestion.inventory=`, `suggestion.inventory.title=`, `suggestion.inventory.hint=` e um par `.title`/`.hint` para cada uma das 7 chaves; no XML, `id="chatComposer"` aparece ANTES de `id="suggestionsList"` e `id="suggestionsBox"` não existe; `onSuggestion` com `eventoChip({ title: "O que está configurado", hint: "…", text: "Quais sistemas, conectores e matrizes estão configurados?" })` → `/chat/draft` igual a `text` (não ao título), foco no campo, e `reg.turnos.length === 0` (o card nunca envia).
- Eventos das CPs seguem `eventoLista`/`invocar` já existentes; strict-dublê (membro inexistente derruba) continua valendo.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "TC-CPR-3\|TC-CPR-4\|TC-CPR-5" tools/test-scope-filter.js` → 3; `grep -o "node tools/test-scope-filter.js" package.json` → 1 hit, posicionado após `test-odata-paging.js`
- [ ] `grep -c "CP20\|CP21" tools/test-verbos-runtime.js` → 2; `grep -c "TC-CPR-11" tools/test-verbos-runtime.js` → 1

**Runtime:**

- [ ] `node tools/test-scope-filter.js` → `OK — nenhum caso falhou.`, exit 0
- [ ] `node tools/test-verbos-runtime.js` → `OK — nenhum caso falhou.`; contagem do ctx-copilot = baseline da ETAPA 2 + 3
- [ ] Mutações (reverter após cada; conferir hash do arquivo, `git diff` não serve em arquivo novo): M-C1 `filtrarFontes` ignora `sSistemaId` → TC-CPR-3 FAIL; M-C2 `filtrarMatrizes` compara tipos sem tolerância a NULL → TC-CPR-4 FAIL; M-C3 `manterSelecao` devolve `sKey` sempre → TC-CPR-5 FAIL; M-C4 `onScopeChange` deixa de limpar texto livre → CP21 FAIL; M-C5 remover `"suggestion.inventory"` de `SUGGESTION_KEYS` → TC-CPR-11 FAIL; M-C6 `onSuggestion` preencher com `title` em vez de `text` → TC-CPR-11 FAIL

---

## ETAPA 4C — Frente E: o mesmo `$top` no `ctx-onboarding` + a guarda que fecha a classe (Complexidade: Média)

**Arquivos (shell):** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `tools/check-paging-callsites.js` (**NOVO**), `package.json`, `tools/test-verbos-runtime.js`

A frente A conserta UM call site de um defeito que tem DOIS, e a causa é de contrato entre camadas — URL com `$top` entregue a um verbo que a recusa. Esta etapa fecha o segundo e impede o terceiro (PLAN §3.6, premissas P9/P10).

### 4C.1 O call site (`Wizard.controller.js:1135`)

```js
// ANTES
      return Api.list(sJobPath).then(function (aJobs) {
        var oJob = aJobs[0] || null;
// DEPOIS
      // `Api.read`, não `Api.list`: o `$top=1` é DELIBERADO — a pergunta é
      // "qual é o último SCAN desta fonte?" e a resposta é uma linha —, e o
      // paginador compartilhado recusa `$top` por contrato (com ele o CAP não
      // emite `@odata.nextLink` e a paginação viraria código morto). Roteada
      // por `Api.list`, esta leitura era rejeitada ANTES da rede e o laço de
      // polling reagendava para sempre: 14 s de "rodando" com ZERO requisição.
      // `Api.count`, logo abaixo, sempre leu assim — é o precedente da casa.
      return Api.read(sJobPath).then(function (oBody) {
        var aJobs = (oBody && oBody.value) || [];
        var oJob = aJobs[0] || null;
```

### 4C.2 Erro sem `status` não é soluço de rede (`Wizard.controller.js:1172-1182`)

No `then(null, function (oErr) { … })`, ANTES do ramo 401/403:

```js
        // Erro SEM `status` não veio do servidor nem da rede (rede legítima
        // chega com `status: 0`): é defeito de contrato — verbo errado, shape
        // inesperado, TypeError. Insistir nele é laço infinito silencioso, que
        // foi exatamente o modo falho desta tela. Para o laço e mostra.
        if (!oErr || oErr.status === undefined) {
          ApiError.handle(oErr);
          m.setProperty("/run/running", false);
          m.setProperty("/run/canCheck", true);
          return true;
        }
```

### 4C.3 `tools/check-paging-callsites.js` (NOVO) — a guarda que impede a terceira ocorrência

Molde: `tools/check-ux.js` (`coletar()` faz I/O, `verificar()` é puro, anti-vacuidade, self-test por mutação, problemas no formato `app: o quê — o que fazer`).

Regra: em `apps/*/webapp/**/*.js`, o PRIMEIRO argumento de `Api.list(`, `Api.listAi(` e `.callFunction(` não pode ser uma URL com `$top` — em **duas formas**, e a segunda é a que importa: (①) literal de string contendo `$top`; (②) **identificador cuja atribuição no mesmo arquivo monta uma URL com `$top`**. O ramo ② não é refinamento: as duas ocorrências históricas passavam VARIÁVEL (`Api.list(sJobPath)`, `Api.listAi(sPath)`), e uma guarda que olhasse só literal aprovaria as duas — nasceria verde e inerte. O cabeçalho do arquivo explica o defeito que ele fecha (dois apps, duas funcionalidades mortas em silêncio, nenhuma delas com erro visível) e por que a guarda é ESTÁTICA: o erro nasce antes da rede, então nenhum teste de integração o alcança sem um navegador.

Anti-vacuidade: falhe se varrer 0 arquivo. Self-test por mutação: injete em memória os dois call sites históricos (`Api.list("JobRuns?$top=1&...")` e `Api.listAi("AiConversations?...&$top=50")`) e exija que `verificar()` acuse os dois, nomeando arquivo:linha e o verbo.

Registre em `package.json`, no `check:front`, logo após `node tools/test-scope-filter.js`. O `check-dist` continua sendo o ÚLTIMO elo.

### 4C.4 TC-CPR-12 e TC-CPR-13 no runtime-test

Na seção do `ctx-onboarding` de `tools/test-verbos-runtime.js` (se não houver uma, crie-a no molde da do `ctx-copilot`, com o mesmo dublê estrito), dois casos:

- **TC-CPR-12** — dublê de `Api` com `read` E `list` instrumentados: `_pollOnce()` chama **`read`** (e nunca `list`), a URL preserva `$top=1`, e o job devolvido chega ao modelo.
- **TC-CPR-13** — o dublê rejeita: com erro **sem `status`**, `running=false`, `canCheck=true`, o erro é reportado e a promessa resolve `true` (laço encerrado); com `status: 0` (rede legítima), o laço CONTINUA. A distinção entre os dois É o caso.

### Validação da Etapa 4C

**Estática:**

- [ ] `grep -n "Api.list(sJobPath)" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → **0**; `grep -n "Api.read(sJobPath)" ...` → 1
- [ ] `grep -n "oErr.status === undefined" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → 1
- [ ] `grep -o "node tools/check-paging-callsites.js" package.json` → 1 hit, após `test-scope-filter.js`; `node --check` nos .js tocados → exit 0

**Runtime:**

- [ ] `node tools/check-paging-callsites.js` → exit 0 no repo corrigido, com a linha de contagem (N arquivos varridos, 0 problemas) e o self-test de mutação acusando os 2 call sites históricos
- [ ] `node tools/test-verbos-runtime.js` → verde, com TC-CPR-12 e TC-CPR-13 presentes; mutação: reverter o §4C.1 (voltar a `Api.list(sJobPath)`) faz **TC-CPR-12 reprovar E `check-paging-callsites` acusar** — os dois lados, guarda e call site; restaure byte a byte conferindo por hash

---

## ETAPA 5 — Frente B: vista `inventory` — executor, planner, prompt v2, pino (Complexidade: Alta)

**Arquivos (backend):** `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/analysis-planner.js`, `srv/ai/prompts/plan-analysis.v2.md` (**NOVO**). **Nesta ordem** — executor primeiro (PLAN §3.2).

### 5.1 Executor (`context-builder-scoped.js`)

- Constantes: `INVENTORY_VIEW = 'inventory'`, `INVENTORY_MAX_ROWS = 50` (bloco das constantes congeladas, `:113-118` — entra no hash, nunca env); `ESCOPO_POR_VISTA.inventory = Object.freeze({ system: 'ID', source: 'ID', matrix: 'ID' })` (`:217`).
- `async function inventario(db, cds, { scope, notas, spec })` → `{ context, contextHash, scopeNames }` no shape D4, com o teto D3: três leituras (`Systems` `ID,name` por `name`; `Sources` `ID,destinationName,connectorType,system_ID,enabled` por `destinationName`; `RuleMatrices` `ID,name,connectorType,active,status` por `name`), cada uma `limit INVENTORY_MAX_ROWS` + `count(1)` total sob as MESMAS cláusulas; cláusulas sempre uma por objeto (`:254-260`); `resolveScopeNames` reusado para `scope` e `scope_not_found`; rótulos de fonte push pelo mesmo critério do builder (`destinationName` nulo ⇒ `connectorType`); `notes` = notas do plano (cópia rasa, `:780-782`) + as do executor (`inventory_matrices_not_linked_to_system`, `inventory_source_without_system`, `scope_not_found`); `CITABLE_IDS` próprios; `hashOf(context)` antes de qualquer redação.
- Desvio em `buildScopedContext`, imediatamente após semear as notas e ANTES da linha `:783`: `if (spec.view === INVENTORY_VIEW) return inventario(db, cds, { scope, notas, spec });` — o registry `VIEWS` das vistas de evento não recebe entrada `inventory` (shape incompatível: sem `timeColumn`/`exampleColumns`); o cabeçalho do módulo (`:152-173`) ganha o parágrafo que explica os dois regimes (vista de evento × vista de cadastro).
- `executedPlan` (`:1029`) permanece: `context.analysis` do inventário é o que vai para `AiTraces.plan`/`ChatResult.plan`.

### 5.2 Planner (`analysis-planner.js`)

- `ANALYSIS_VIEWS.inventory` (após `jobs`, `:178`):

```js
  // "quais sistemas/conectores/matrizes estão configurados?" — vista de CADASTRO
  // do recorte: sem período, sem filtro, sem agrupamento, métrica única `count`.
  // O que o executor devolve (`context-builder-scoped.js`, `inventario`) é o
  // TETO desta vista; o planner só aceita o shape mínimo (Diretiva 10).
  inventory: {
    kind: 'inventory',
    entities: ['mav.context.Systems', 'mav.context.Sources', 'mav.context.RuleMatrices'],
    dimensions: {},
    metrics: { count: { expr: 'count(1)' } },
    scopePaths: { system: 'ID', source: 'ID', matrix: 'ID' },
  },
```

- Em `validateSpec` (`:743`), logo após a guarda `vistaHonraOTeto` (`:765-771`): `if (vista.kind === 'inventory') return validarInventario(spec, vista, scope, notas, tetoLinhas);` — função nova: para cada campo presente em `spec` entre `period`, `comparisonPeriod` (e os apelidos `comparison`/`compareTo`), `filters` (não vazio), `groupBy` (não vazio), `orderBy`, `metrics` (≠ `['count']`) ⇒ `nota(notas, 'inventory_cut_unsupported', { field })`; `applied = { view: 'inventory', entities: vista.entities, filters: [], groupBy: [], metrics: ['count'], limit: Math.min(INVENTORY_MAX_ROWS_DO_PLANNER, tetoLinhas), scope: normalizarEscopo(scope), scopePaths: { ...vista.scopePaths }, notes: notas }` — **sem `period`**; `outcome: PLANNED`. `retratoPadrao`/`DEFAULT_SPEC` seguem em `findings`. `MAX_FILTERS`/`MAX_GROUP_BY`/`FILTER_OPS` intocados.
- `PLAN_PROMPT_VERSION = 'v2'` (`:58`) com comentário de 1 linha: "v2 = v1 + vista `inventory`; o v1 permanece para trace antigo".
- Exportar `validarInventario` só se a bateria precisar invocá-la direto; o caminho canônico dos testes é `validateSpec`.

### 5.3 Prompt `plan-analysis.v2.md`

Cópia do v1 com `version: v2` no frontmatter e, no `# system`: (a) no shape, `"view": "findings" | "jobs" | "inventory"`; (b) seção da vista:

```
`inventory` — what is CONFIGURED in the scope: the systems, the connectors (sources) and the rule matrices, by name and count. Use it ONLY when the question asks what exists, is configured or registered ("which systems are configured?", "how many connectors are there?", "list the matrices"). It takes NO period, NO comparison, NO filters, NO groupBy and NO other metric: reply exactly `{"view":"inventory"}`. A question that mixes inventory with a cut ("systems created this month", "only the active matrices") is still `{"view":"inventory"}` — the backend records the cut it could not apply and the answer states it.
```

(c) exemplo 6: `"quais sistemas e conectores estão configurados aqui?"` → `{"view":"inventory"}`; (d) nota no frontmatter explicando por que a vista recusa recorte (executor primeiro). Nada mais muda em relação ao v1.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "inventory" srv/lib/ai/analysis-planner.js srv/lib/ai/context-builder-scoped.js` → registry (planner), `validarInventario` + call site em `validateSpec`, `ESCOPO_POR_VISTA.inventory`, `inventario` + desvio em `buildScopedContext` (guarda E call site nos dois módulos)
- [ ] `grep -n "PLAN_PROMPT_VERSION = 'v2'" srv/lib/ai/analysis-planner.js` → 1 hit; `git diff --stat HEAD -- srv/ai/prompts/plan-analysis.v1.md` → vazio (v1 intacto); `grep -c "inventory" srv/ai/prompts/plan-analysis.v2.md` → ≥3
- [ ] `node --check srv/lib/ai/analysis-planner.js srv/lib/ai/context-builder-scoped.js` → exit 0

**Runtime:**

- [ ] `node -e "const r=require('./srv/lib/ai/prompt-registry');const t=r.load('plan-analysis','v2');console.log(t.version, t.system.includes('inventory'), t.user.includes('{question}'))"` → `v2 true true`
- [ ] Bateria da ETAPA 6 (TC-CPR-6..10) — módulos sem efeito próprio até o handler executá-los.

---

## ETAPA 6 — Provas da Frente B: TC-CPR-6..10 + ramo de paridade (Complexidade: Alta)

**Arquivos (backend):** `test/lib/test-ia-conversa.js`

Casos EXATAMENTE como a tabela do PLAN §5.1, nomeados `TC-CPR-6` … `TC-CPR-10` (o runner extrai o id até `:`), com os helpers existentes (`montar`/`semear`/`turno`/`executarSpec`, dublê de plano por `roteiro.plano`):

- **TC-CPR-6** — dublê LLM devolve `{"view":"inventory"}`; `turno('quais sistemas estão configurados?')` → `r.plannerOutcome === 'PLANNED'`, `JSON.parse(r.plan).view === 'inventory'`, trace persistido com o mesmo `plan`; contexto do prompt (`contextoDoPrompt`) com `inventory.systems.items` contendo o NOME de `SYS_A` e `aggregates.inventory.systems.total` ≥ 1; `CITABLE_IDS` ⊇ `system:<SYS_A>`; âncora `system:<SYS_A>` devolvida pelo dublê sobrevive ao filtro do handler (`r.anchors`).
- **TC-CPR-7** — conversa com `ESCOPO_A` (`SYS_A`): `inventory.systems.items` NÃO contém `SYS_B` (prova por ausência), `inventory.sources.items` só fontes com `system_ID = SYS_A`; e via `executarSpec({view:'inventory'}, {scope:{system: SYS_A}})` o CQN de `Systems` carrega `ID=<SYS_A>` e o de `Sources` carrega `system_ID=<SYS_A>` (`selectsDe`/`predsDe`).
- **TC-CPR-8** — dublê pede `{"view":"inventory","period":{"lastDays":7},"filters":[{"field":"status","op":"eq","value":"NEW"}]}` → `applied` sem `period`/`filters`, `notes` com `inventory_cut_unsupported` para `period` E `filters`, `plannerOutcome` `PLANNED`, e o prompt da resposta traz as notas (o `chat-scoped.v1` obriga a lacuna antes do número).
- **TC-CPR-9** — pergunta de postura comum (`{"view":"findings",…}`) inalterada: `applied.view === 'findings'`, `analysis.period` presente (retrocompatibilidade).
- **TC-CPR-10** — paridade (D2): em `TC-IAC2-31`/`TC-IAC2-32`, vista com `kind === 'inventory'` entra pelo ramo próprio — `scopePaths` ≡ `executor.ESCOPO_POR_VISTA[nomeVista]`; para cada chave do teto, `executarSpec({view:'inventory'}, {scope:{[chave]: UUID_DE_TESTE}})` tem predicado `ID=<uuid>` na coleção homônima e `context.analysis.scope[chave]` registrado; spec com todos os recortes proibidos sai com `notes` cobrindo cada campo; `conferidos` sobe (≥ 20 + 3 e ≥ 10 + 3). Vista sem dimensão E sem `kind` continua reprovando pela asserção original.

Prova por mutação (reverter após cada; conferir por hash):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-B1 | remover `inventory` de `ANALYSIS_VIEWS` | TC-CPR-6 (`view_unknown` → FALLBACK) |
| M-B2 | `validarInventario` deixa de anotar `period` | TC-CPR-8 |
| M-B3 | `inventario()` deixa de restringir `Systems` por `ID=scope.system` | TC-CPR-7 |
| M-B4 | `inventario()` não soma `system:<uuid>` a `CITABLE_IDS` | TC-CPR-6 |
| M-B5 | remover o ramo `kind` da paridade | TC-CPR-10 (asserção original reprova a vista sem dimensão) |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -ac "await it('TC-CPR-" test/lib/test-ia-conversa.js` → 5

**Runtime:**

- [ ] `node test/lib/test-ia-conversa.js` → `45 casos, nenhum falhou` (40 + 5), exit 0
- [ ] Cada M-B1..M-B5 → exit 1 apontando o caso esperado; hash do arquivo idêntico antes/depois de cada revert
- [ ] `timeout 300 node test/integration/test-ai-chat-surface.js` → `8 caso(s), nenhum falhou` (regressão zero da IA-F1c)

---

## ETAPA 7 — Docs de API e coleção de requests (Complexidade: Baixa)

**Arquivos (backend):** `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`

- 07 §3.2 (tabela `:128-131`): linha `` `inventory` `` — dimensões "nenhuma (vista de cadastro: sistemas, conectores e matrizes do recorte; recorte pedido é descartado com nota `inventory_cut_unsupported`)", métricas `count`; parágrafo curto abaixo da tabela sobre o teto do inventário (D3) e o fato de a vista não ter `period`. §3.4 (`:153`): acrescentar `system:<uuid>`, `source:<uuid>`, `matrix:<uuid>` e `agg:inventory:<coleção>` à lista de ids citáveis. §9 (prompts versionados): `plan-analysis` v2 vigente, v1 preservado para trace.
- `ia.http`: request `### 14. Pergunta de INVENTÁRIO` — `POST {{ai}}/chat` com `"message": "Quais sistemas, conectores e matrizes estão configurados?"`, `scope: {}` e `clientTurnId` novo; NOTA: `plannerOutcome: PLANNED`, `plan.view: 'inventory'`, âncoras `system:`/`source:`/`matrix:`.
- Sem parâmetro/env var novo (`INVENTORY_MAX_ROWS` é constante congelada) — `docs/runtime/ENVIRONMENT_PARAMS.md` não muda. Sem CDS novo — OpenAPI não muda.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "inventory" docs/api/07_IA_Copiloto.md docs/api/requests/ia.http` → tabela §3.2 + §3.4 + request 14
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 8 — Rebuild do app, suítes e lints dos DOIS repos vs baseline (Complexidade: Média)

**Arquivos:** somente execução (+ `apps/ctx-copilot/dist/` e `mta_archives/` regenerados no shell).

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega (backend: `65 suíte(s): 64 pass, 0 fail, 1 skip`; shell: `npm run lint` exit 0 com o `dist/` atual).

- Shell: `cd apps/ctx-copilot && npm run build` (prebuild `sync-shared` + `ui5 build --config ui5-deploy.yaml --clean-dest --dest dist`), depois na raiz do shell `npm run build` (`mbt build` + `check-dist`) conforme [runbook §8.1](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) — build direto, sem junção (remedido 2026-09-06); conferir timestamp do `.mtar` (pitfalls §4.14: `.mtar` antigo no disco deploya código velho).

**Runtime (obrigatória):**

- [ ] Shell: `npm run lint` → exit 0 (todas as guardas, `check-dist` verde com `dist/` mais novo que `webapp/`); `node tools/check-urls.js` R7 verde sobre o `Component-preload.js` novo
- [ ] Backend: `npm test` → `66 suíte(s): 65 pass, 0 fail, 1 skip` ou o baseline real + 0 regressões (anotar contagens na tabela de findings); `npm run lint` e `npm run lint:docs` → exit 0
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador)

---

## ETAPA 9 — Deploy DEV + cadeia de observação (Complexidade: Média)

**Arquivos:** somente execução.

**Pré-condição do deploy do backend (conferir ANTES, não depois):** a instância `hana-free` do DEV **para sozinha toda noite**, e com ela parada a task do `mav-ctx-db-platform-deployer` falha com `HANA Database instance is stopped` — o deploy inteiro reprova sem que nada esteja errado com o MTA. Religue e só então deploie:

```bash
cf service mav-context-engine-hana-free | grep -i "message"      # "HanaService is ready" NÃO garante que não está parada
cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'   # ~2,5 min
until cf service mav-context-engine-hana-free | grep -q "update succeeded"; do sleep 20; done
```

O deploy que falhar por isso é **retomável**, não precisa refazer o build: `cf deploy -i <operation-id> -a retry` (o id sai na própria mensagem de erro).

Deploy dos DOIS MTAs — backend: `rm -f mta_archives/*.mtar; mbt build; cf deploy mta_archives/mav-context-engine_1.0.0.mtar` ([runbook §3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md); conferir `resources.tgz` no assinante se o comportamento novo não chegar); shell: `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f` (runbook §8.1). Depois, a cadeia do PLAN §5.2 com token real (receita da IA-F1c, [done/PROMPT_CTX_IA_CONVERSA](PROMPT_CTX_IA_CONVERSA.md) ETAPA 11; SQL no schema do TENANT pela receita do runbook §4/§5.5):

1. App standalone com conversas existentes → aba Rede: `GET …/odata/v4/ai/AiConversations?$orderby=lastAt%20desc&$top=50` → **200** com N linhas; console sem erro de paginação e sem `[FUTURE FATAL] … templateShareable`
2. SQL bruto: `SELECT ID, TITLE, LASTAT FROM <schema>.MAV_CONTEXT_AICONVERSATIONS ORDER BY LASTAT DESC` → as mesmas N
3. Lista lateral com N itens ordenados; abrir uma conversa remonta o transcript; enviar um turno NÃO abre MessageBox
4. Turno `quais sistemas estão configurados?` numa conversa sem escopo → `SELECT PLAN, PLANNEROUTCOME FROM <schema>.MAV_CONTEXT_AITRACES WHERE CONVERSATION_ID = '<uuid>' ORDER BY CREATEDAT DESC` → `PLANNED` e `"view":"inventory"` no `PLAN`
5. Bolha lista os sistemas por NOME; chips "Fontes citadas" com `system:<uuid>`; chip "Vista: Inventário"
6. Cascata: escolher Sistema → ComboBox de Conector lista só as fontes dele; escolher Conector → Matriz lista só as compatíveis por tipo; "Todos" é o texto da opção vazia dos três; digitar texto sem item → campo em erro e escopo vazio
7. Estado vazio (conversa nova): cards abaixo do campo de pergunta, "O que está configurado" em primeiro; clicar preenche o campo com a pergunta completa, o campo continua editável e a aba Rede NÃO mostra `POST …/ai/chat` até o Enviar; após o 1º turno o bloco de cards some e os `followUps` da resposta assumem
8. **Transcript exercitado à mão** (A7 da auditoria — este caminho nunca executou em produção): clicar numa conversa da lista → bolhas na ordem, chips "Análise aplicada" e "Fontes citadas" quando o trace os tem, ressalva de resposta cortada quando `truncated`, painel Desempenho com os números daquela conversa
9. Com a conversa em curso, o `MessageStrip` de escopo congelado **aparece** (antes a mensagem era inalcançável); em viewport de 1366×768 o painel Desempenho fica dentro da área visível e o transcript não perde o último turno
10. `ctx-onboarding`: concluir o assistente e ligar o monitoramento → a aba Rede mostra `GET …/JobRuns?$top=1&…` a cada ciclo do polling e o passo 6 sai de "Aguardando o agendamento da varredura…"

Output esperado de cada elo colado verbatim na tabela de findings. Superfície Work Zone: mesmos elos 3-9 pelo tile do assinante; se a atualização do content channel for ato do operador e não puder ser observada nesta execução → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (próximo número livre — hoje `-08`; conferir com `grep -rho "DT-VALIDATION-RUNTIME-PENDING-[0-9]*" docs/ | sort -u`) com comando exato, output esperado e bloqueador; o par **não** é arquivado com ela aberta.

---

## ETAPA 10 — Sincronização de registries de dívida, nota de fecho e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md` (gerado), este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

Nenhuma DT registrada cobre o defeito do `$top` nem a vista de inventário (0.2: `grep copilot docs/debt/` → só `DT-CTX-AI-STREAMING-01` e `DT-CTX-AI-OUTCOME-FAILED-01`, ambas fora deste escopo e **mantidas**). Registrar na RESOLVIDA apenas o **marco de execução** deste PROMPT (sumário + contagens de teste + elos observados).

### 10.2 Dívidas novas residuais

- [ ] Toda DT aberta na tabela de findings (inclusive `DT-VALIDATION-RUNTIME-PENDING-<NN>` da ETAPA 9, se houver) nasce nos DOIS registries no mesmo ato: seção dedicada na CONSOLIDADA (origem, arquivo, gatilho, prioridade) + linha na PENDENTES na faixa correta.
- [ ] Conhecimento novo descoberto na execução (armadilha de framework/lib) → `docs/standards/pitfalls.md`, nunca memória de agente (AGENTS §5).

### 10.3 Nota de fecho no PLAN + arquivamento (somente com as 3 portas atravessadas)

- [ ] PLAN: `**Status:** Executado` + nota `✅ EXECUTADO E VALIDADO EM RUNTIME (AAAA-MM-DD)` com o que a execução revelou (D1-D5 desta ETAPA 0 e findings materiais); o PLAN descreve o desenho atual, sem trilha "era X, agora Y".
- [ ] `npm run gen:index` (o INDEX é gerado — invariante 1) e `npm run lint:docs` → exit 0.
- [ ] `mv docs/work/PROMPT_CTX_COPILOT_REFINO.md docs/work/done/` e `mv docs/work/PLAN_CTX_COPILOT_REFINO.md docs/work/done/`; `grep -rln "work/PROMPT_CTX_COPILOT_REFINO\|work/PLAN_CTX_COPILOT_REFINO" docs/ srv/ test/ | grep -v "/done/"` → 0 após corrigir os links; `npm run gen:index` de novo.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1
- [ ] `grep -c "PROMPT_CTX_COPILOT_REFINO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 (marco)
- [ ] `ls docs/work/PROMPT_CTX_COPILOT_REFINO.md` → não existe; `ls docs/work/done/PROMPT_CTX_COPILOT_REFINO.md docs/work/done/PLAN_CTX_COPILOT_REFINO.md` → presentes; `node scripts/gen-index.js --check` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas nos 2 repos + decisões D1-D5 | Baixa | somente leitura |
| 1 | Frente A: `pageAi` + `_loadConversations` + `templateShareable` ×3 | Baixa | shell: `Api.js`, controller, view |
| 2 | Paginador REAL no runtime-test + `pageAi` no stub + TC-CPR-1/2 | Média | shell: `tools/test-verbos-runtime.js` |
| 3 | Frentes C e D: `scope-filter.js`, cascata, ComboBox *contains*, faixa, i18n, cards de sugestão | Alta | shell: service, controller, view, `i18n*`, `css/style.css` |
| 4 | TC-CPR-3/4/5 (tool novo em `check:front`) + CP20/CP21 + TC-CPR-11 + fixtures | Média | shell: `tools/test-scope-filter.js`, runtime-test, `package.json` |
| 4C | Frente E: `ctx-onboarding` + guarda de call site + TC-CPR-12/13 | Média | shell: `Wizard.controller.js`, `tools/check-paging-callsites.js`, `package.json`, runtime-test |
| 5 | Frente B: executor `inventario` → planner `validarInventario` → prompt v2 → pino v2 | Alta | backend: `context-builder-scoped.js`, `analysis-planner.js`, `plan-analysis.v2.md` |
| 6 | TC-CPR-6..10 + ramo de paridade + 5 mutações | Alta | backend: `test/lib/test-ia-conversa.js` |
| 7 | Docs 07 §3.2/§3.4/§9 + `ia.http` request 14 | Baixa | backend: `docs/api/*` |
| 8 | Rebuild `dist/` + `.mtar`; suítes e lints dos 2 repos vs baseline | Média | somente execução |
| 9 | Deploy DEV (2 MTAs) + cadeia de 6 elos (standalone e Work Zone) | Média | somente execução |
| 10 | Sync de registries + nota de fecho no PLAN + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 4C → 5 → 6 → 7 → 8 → 9 → 10. Os blocos shell (1-4C) e backend (5-7) são independentes entre si e podem ser executados em qualquer ordem relativa; 8 depende de todos; 9 depende de 8; a pergunta de inventário do elo 4-5 da ETAPA 9 exige o backend deployado E o app rebuildado (chip `analysisView.inventory`).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | `prompt-registry.js` não lista ids (carrega por nome de arquivo); o PLAN §4.5/§7 previa "registro" nele | O checklist do PLAN apontava para um grep que nunca casaria | Decisão D1: pino `PLAN_PROMPT_VERSION = 'v2'` em `analysis-planner.js:59`; `prompt-registry.js` intocado |
| F2 | 0 | Média | `TC-IAC2-32` exige dimensão de domínio fechado por vista; o PLAN §3.2(3) afirmava que a vista nova entraria na paridade "sem caso escrito à mão" | A vista `inventory` reprovaria a bateria como está | Decisão D2: ramo explícito para `kind: 'inventory'` (TC-CPR-10), sem afrouxar a asserção anti-vácuo |
| F3 | 1/3/4 | **Alta** | **Sessão paralela editando o mesmo shell**: as frentes A e C foram aplicadas, revertidas por um `checkout` de terceiro e reaplicadas. Medido por `grep` (`pageAi`=0 onde havia 1) e por mtime | Trabalho perdido em silêncio, com METADE aplicada — o pior estado possível | Reaplicação integral + medição obrigatória ANTES e DEPOIS de cada etapa (risco R8 do PLAN, nascido daqui). O desfecho foi benigno: o operador commitou (`de6b887`, `9bf171f`) |
| F4 | 4C | **Alta** | A regra do §4C.3 como especificada ("argumento LITERAL contendo `$top`") **não alcançaria nenhuma** das duas ocorrências históricas — as duas passam variável | A guarda nasceria verde e inerte, dando falsa sensação de classe fechada | Guarda entregue examina as duas formas (literal e identificador rastreado no mesmo arquivo); self-test com 9 mutações. PROMPT e PLAN corrigidos para descrever o que existe |
| F5 | 4 | **Alta** | `tools/test-scope-filter.js` nasceu com IIFE síncrona: `caso()` é `Promise.resolve().then(fn)`, então `process.exit(0)` corria ANTES de qualquer asserção | O teste clássico que passa sem testar — teria entrado na cadeia como cobertura fantasma | Corrigido na própria etapa pelo agente, com `await` nos casos |
| F6 | 4 | **Alta** | O CP4 media o toast de `msgScopeFrozen` que o item 3.6 REMOVEU, e chamava `onScopeChange` sem evento — o `getSource()` lançava e ninguém via | Caso verde medindo um caminho morto | Reescrito para afirmar o `MessageStrip`; a exceção deixou de ser engolida |
| F7 | rev | **Crítica** | **`dist/` construído no MEIO da entrega** por build de terceiro (18:07) e deployado (21:04): view nova com controller, i18n e CSS velhos. Na tela, 7 cards mudos, cabeçalho imprimindo `suggestionsTitle` e o clique escrevendo `suggestion.inventory` no campo | O app servido ficou **pior que antes** da entrega, e o `check-dist` (que mede recência) não vê isso | Rebuild completo na ETAPA 8 + conferência de `dist` por CONTEÚDO, não por timestamp. Virou `pitfalls §4.14b` |
| F8 | rev | **Alta** | `CPR-EXEC-02`: com escopo de dois eixos e `connectorType` pinado pelo SCAN após a criação, o inventário respondia "não há nenhuma matriz configurada" sobre a matriz que dá nome ao recorte | Falso negativo com convicção, na capacidade recém-criada | Nota tipada `inventory_scope_axes_incompatible` + TC-CPR-19 (o cenário não tinha caso nenhum) |
| F9 | rev | **Alta** | `BAT-1/2/3`: três guardas do executor sobreviviam à própria remoção com os 45 casos verdes — universo por `COUNT`, teto de linhas e a tolerância a NULL da cascata | Cobertura fantasma exatamente nas linhas que a entrega criou | TC-CPR-15..18, cada um provado por mutação aplicada, reprovada e restaurada por hash |
| F10 | rev | **Alta** | `C-02`/`C-06`: `setSelectedKey("")` limpa o campo em vez de selecionar "Todos" — o mesmo estado lógico tinha duas aparências conforme o caminho | O critério de aceite 4 do PLAN e a premissa P2 eram **inobserváveis no produto** | Sentinela `ScopeFilter.TODOS` com tradução num ponto único; CP22 mede o VALOR EXIBIDO |
| F11 | 8 | **Alta** | Dois modos falhos de build, ambos enganosos: `npm run build` resolve o `mbt` de `node_modules` (caminho acentuado → `Error 127`), e o timeout de 10 min por módulo conta tempo de RELÓGIO — a máquina hibernou e o `ctx-matrices` "estourou" após 8h40 | Build reprovando por causa que não é do MTA; diagnóstico erra o alvo | `mbt` do PATH (ASCII) + máquina acordada. Virou `pitfalls §4.15b` |
| F12 | 8 | Média | `npm ci` do `ctx-launchpad` falhava com `EBUSY` — OneDrive (6h20 de CPU) segurando `common.d.ts`; apagar, remover o ramo e renomear falharam | Cadeia de entrega bloqueada por lock de sincronização, sem relação com o código | Operador pausou o OneDrive; processo encerrado para liberar os handles e reiniciado ao fim do build |
| F13 | 9 | Média | Deploy do backend reprovou com `HANA Database instance is stopped` — o free tier do DEV **para sozinho toda noite** | `EXIT_DEPLOY=1` por pré-condição de ambiente, não por defeito do MTA | HANA religada (`cf update-service … serviceStopped:false`) e `cf deploy -a retry` (retomável, sem refazer build). Pré-condição acrescentada à ETAPA 9 |
| F14 | 9 | Média | **O trace não registra a versão do prompt do PLANNER**: `AiTraces` grava só o da resposta (`chat-scoped` v1). Medido: turno com `plan.view: inventory` gravou `promptVersion: v1` | Quem auditar conclui que o plano nasceu do `plan-analysis.v1`, que é outro texto. Invisível enquanto ambos eram v1 | `DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01` (exige schema change, fora do escopo declarado) |
| F15 | rev | Info | **41 achados REFUTADOS** pelos céticos, contra 9 confirmados — a maioria por serem decisões explícitas do PLAN implementadas fielmente, ou por guarda a montante que o revisor não viu | — | Nenhuma ação; a taxa de refutação é o resultado esperado quando o código segue o desenho |
| F16 | rev | Info | A "janela cega" do `Api.pageAi` era **parcial, não total**: com o verbo removido, o TC-CPR-1 também reprova (ele carrega o módulo real) | O buraco existia, mas menor do que o relatado na execução | CP23 mantido (cobre os demais verbos que o controller invoca); correção de rumo registrada aqui |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-08 | 9 | Elos de TELA não abertos em navegador (lista de conversas, cascata, cards, transcript, aviso de escopo congelado, 1366×768, polling do onboarding) — comando, output esperado e bloqueador na §22 da CONSOLIDADA | Alta | O agente não tem navegador. Tudo o que é provável por SQL, probe no droplet e conteúdo do artefato foi provado; **bloqueia o arquivamento do par** |
| DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01 | 9 | `AiTraces` não registra a versão do prompt do planner | Média | Exige coluna nova, e esta entrega é declaradamente sem schema change (PLAN §2) |
| DT-CTX-AUDITORIA-FRONT-RESIDUO-01 | rev | Achados da auditoria de front-end de 2026-09-06 fora do escopo desta entrega | Média | Cada um é de um app diferente, com causa própria; agrupá-los aqui trocaria uma frente coesa por um mutirão sem critério de aceite |
| DT-CTX-PAGING-GUARD-RECEPTOR-01 | 4C | `check-paging-callsites` só reconhece o receptor literal `Api`; `ctx-matrices` usa `Backend` | Baixa | Generalizar exige definir o que É uma porta de dados (hoje é convenção); e aquele app não tem call site com `$top` — seria mecanismo sem defeito para fechar |
| DT-CTX-PORTA-CONTRATO-DIVERGENTE-01 | 4C | `write.js` do ctx-sources e `Backend.list` do ctx-matrices divergem do contrato dos irmãos | Baixa | Padronização em apps que esta entrega não toca |
| DT-CTX-COPILOT-CASCATA-FIM-DE-TURNO-01 | 3 | `_derivarCascata()` não roda no congelamento do 1º turno | Baixa | Sem efeito observável (seletores desabilitados); a correção é uma linha, mas entraria sem detector |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (confirmado com o usuário em 2026-09-06 — tratamento completo)

### Resumo de mudanças (factual)

- Verbo `pageAi` (página única com `$top`) na camada `Api` do `ctx-copilot`; `_loadConversations` migra para ele; o runtime-test passa a carregar o paginador REAL
- Vista `inventory`: executor `inventario` (Systems/Sources/RuleMatrices sob o teto do escopo, 50 linhas + COUNT por coleção, `CITABLE_IDS` `system:`/`source:`/`matrix:`), `validarInventario` no planner (recorte pedido vira nota `inventory_cut_unsupported`), `plan-analysis.v2` + pino `PLAN_PROMPT_VERSION = 'v2'`
- Seletores de escopo: `Select` → `ComboBox` *contains* em cascata (`scope-filter.js`), "Todos" como opção vazia, texto livre recusado com `valueState`
- Sugestões do estado vazio: cards (título + detalhe) abaixo do campo de pergunta, `inventory` em primeiro; `onSuggestion` inalterado (preenche, nunca envia)
- Docs 07/`ia.http` atualizados na mesma janela
- **Cadeia de entrega (ETAPA 8, condição de fecho):** os apps são servidos de `dist/`, então a entrega só chega ao usuário depois do `ui5 build` de `ctx-copilot` e `ctx-onboarding` e do `mbt build` do shell. Enquanto `node tools/check-dist.js` não sair exit 0, nenhum critério de aceite de tela é observável — e um `dist/` construído no MEIO da entrega é pior que um defasado: mistura view nova com controller velho

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Verbo | `Api.pageAi` (`apps/ctx-copilot/webapp/service/Api.js`) | UM `GET` com `$top=50`; nenhum `@odata.nextLink` seguido | aba Rede: `GET …/odata/v4/ai/AiConversations?$orderby=lastAt%20desc&$top=50` → 200 e nenhum GET subsequente à mesma coleção |
| Registry | `ANALYSIS_VIEWS.inventory.scopePaths` × `ESCOPO_POR_VISTA.inventory` | idênticos nos dois lados | `node -e "const p=require('./srv/lib/ai/analysis-planner');const e=require('./srv/lib/ai/context-builder-scoped');console.log(JSON.stringify(p.ANALYSIS_VIEWS.inventory.scopePaths)===JSON.stringify(e.ESCOPO_POR_VISTA.inventory))"` → `true` |
| Guarda | `validarInventario` — recorte descartado COM nota | `PLANNED` + `notes[]` com `inventory_cut_unsupported` para cada campo pedido | `node -e "require('./srv/lib/ai/analysis-planner').validateSpec({view:'inventory',period:{lastDays:7}},{}).then(r=>console.log(r.outcome, JSON.stringify(r.applied.notes), 'period' in r.applied))"` → `PLANNED [{"code":"inventory_cut_unsupported","field":"period"}] false` |
| Coluna | `ai_traces.plan` / `planner_outcome` do turno de inventário | `"view":"inventory"`, `PLANNED`, sem `period` | `SELECT PLANNER_OUTCOME, PLAN FROM <schema>.MAV_CONTEXT_AITRACES WHERE CONVERSATION_ID='<uuid>' ORDER BY CREATEDAT DESC` |
| Guarda | `anchorIds ⊆ CITABLE_IDS` com os prefixos novos | chip `system:<uuid>` só quando o id está na evidência do turno | TC-CPR-6 (dublê devolve `system:<SYS_A>` → sobrevive; id inventado → descartado) + chips "Fontes citadas" na resposta real |
| Pino | `PLAN_PROMPT_VERSION` | `'v2'`; `plan-analysis.v1.md` intacto | `grep -n "PLAN_PROMPT_VERSION = 'v2'" srv/lib/ai/analysis-planner.js` → 1; `git diff --stat HEAD -- srv/ai/prompts/plan-analysis.v1.md` → vazio |
| View | `suggestionsList` abaixo de `chatComposer` | cards visíveis só sem turnos; clique preenche o campo | DOM: elemento com id terminado em `--suggestionsList` vem DEPOIS do `--chatInput`; após o 1º turno o bloco some |
| Verbo | `Api.read` no polling (`Wizard.controller.js`) | 1 `GET JobRuns?$top=1…` por ciclo, com resposta 200 | aba Rede do `ctx-onboarding` no passo 6; zero requisição = o call site voltou ao `Api.list` |
| Guarda | `tools/check-paging-callsites.js` | verde no repo; morde os 2 call sites históricos | `node tools/check-paging-callsites.js` → exit 0 + self-test de mutação acusando `JobRuns?$top=1` e `AiConversations…$top=50` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| CAP OData V4 (`@sap/cds`) | `GET <coleção>?$top=N` | `value` com ≤ N linhas e **sem** `@odata.nextLink` (o link só sai quando o limite aplicado difere do `$top` pedido) | `apps/shared/odata-paging.js:31-36` (medido) |
| SAPUI5 `sap.m.ComboBox` | `setFilterFunction(fn)`; evento `change` | `fn(sValue, oItem)` com `oItem.getText()`; `getSelectedItem()` nulo quando o texto não casa item | `sentinel-shell/apps/admin_matrix/webapp/controller/BaseController.ts:231-236` (em uso validado com usuários) |
| SAPUI5 `sap.m.CustomListItem` | `type="Active"` + `press` | `press` só dispara em `Active`; `getSource()` é o item, com o contexto de binding da linha | transcript do próprio app (`Copilot.view.xml`, `CustomListItem`) + `onSuggestion` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Lista de conversas vazia + MessageBox por turno | `_loadConversations` de volta em `listAi`, ou `$top` fora de `pageAi` |
| "quais sistemas…" responde "fora do escopo" com `plannerOutcome: FALLBACK` | pino em `v1` (prompt sem a vista) ou `inventory` ausente de `ANALYSIS_VIEWS` |
| Conversa escopada em X lista sistemas de Y | restrição `ID=scope.system` / `system_ID` ausente em `inventario()` |
| Nomes certos sem chip "Fontes citadas" | `CITABLE_IDS` do inventário sem `system:`/`source:`/`matrix:` |
| Chip "Período" numa resposta de inventário | `applied.period` vazando do `validateSpec` para a vista |
| Matriz some ao escolher conector sem tipo | `filtrarMatrizes` sem tolerância a NULL |
| Card visível mas clique morto | `CustomListItem` sem `type="Active"` (ou `Inactive` por `canUseAi=false`) |
| Card preenche o campo com o título curto | `onSuggestion` lendo `title` em vez de `text` |
| Assistente de onboarding em "Aguardando o agendamento" para sempre, sem requisição | `_pollOnce` de volta em `Api.list`, ou o ramo de erro sem `status` removido |
| Mensagem de escopo congelado invisível com a conversa em curso | `stripScopeFrozen` ausente, ou `visible` amarrado à propriedade errada |
| Painel Desempenho fora da tela em laptop | classes de `max-height` ausentes na view ou no CSS |

### Comandos de smoke profundo

```bash
# 1) lista de conversas por página única (token real; SRV/TOK da receita IA-F1c)
curl -s "$SRV/ai/AiConversations?\$orderby=lastAt%20desc&\$top=50" -H "Authorization: Bearer $TOK" -H "Accept-Language: pt" | grep -c '"@odata.nextLink"'   # 0
# 2) turno de inventário
curl -s -X POST "$SRV/ai/chat" -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" -H "Accept-Language: pt" \
  -d '{"message":"quais sistemas, conectores e matrizes estão configurados?","scope":{},"clientTurnId":"22222222-2222-4222-8222-222222222222"}'
# esperado: "plannerOutcome":"PLANNED", "plan" contendo \"view\":\"inventory\", "anchors" com "system:"
# 3) trace no schema do TENANT (runbook §4/§5.5)
# SELECT PLANNER_OUTCOME, PLAN FROM <schema>.MAV_CONTEXT_AITRACES ORDER BY CREATEDAT DESC LIMIT 1
```

### Cobertura runtime conhecida

- **Suíte default:** backend — TC-CPR-6..10 (`test/lib/test-ia-conversa.js`) + regressão IA-F1c (40 unit + 8 integração); shell — TC-CPR-1/2, CP20/CP21, TC-CPR-11 (`tools/test-verbos-runtime.js`) e TC-CPR-3/4/5 (`tools/test-scope-filter.js`).
- **Opt-in / E2E:** cadeia da ETAPA 9 contra o DEV (token real; SQL no schema do tenant).
- **Smoke manual obrigatório:** clique real nas duas superfícies (standalone e Work Zone) — cascata, cards e chips só se provam no navegador.
