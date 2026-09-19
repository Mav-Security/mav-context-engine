# PROMPT — E3a: fundação da autoria completa — forma do valor por operador, sedes compartilhadas, guarda de registros e lista/versões do ctx-rules (REGRAS_AUTORIA_COMPLETA · FUNDACAO)

**Ref:** [PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) — §0 (P1, P3, P6, P7), §0.1, §1.1, §3.1, §3.5, §3.7, §3.8, §4.1–§4.4, §4.5 (só o que a §8 atribui à E3a), §4.6 (lista, diálogo de criação, diálogo de publicação, coluna de política), §4.8, §4.9, §5.1 (TC-E3-01, 02, 09, 18, 19, 28, 29, 30, 31, 32), §8 (linha **E3a**) e §9 são a fonte da verdade; este PROMPT executa, não re-decide. Master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §4.3 e §9.4 (RF-RUL-01, RF-RUL-02, RF-RUL-11, RF-RUL-12, RF-COM-01, RF-COM-03). Contrato: [docs/api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) §"Capacidades, descrição e diagnóstico". Norma de UI do shell: `mav-context-engine-shell/docs/qualidade-ui.md` (§6, §10, §18, §22) e `mav-context-engine-shell/docs/new-app-guide.md` (§9 cadeia de guardas, §10 armadilhas). Moldes: `srv/lib/rule-evaluator.js:769` (`dslCapabilities`), `mav-context-engine-shell/tools/lib/guarda.js:185` (`criarGuarda`), `mav-context-engine-shell/tools/check-modelo-sem-leitor.js:61-77` (guarda no esqueleto, com `casos`), `mav-context-engine-shell/tools/test-app-url.js` (módulo AMD provado em node), `mav-context-engine-shell/tools/test-verbos-runtime.js:7644-8352` (bloco `ctx-rules` da bancada, `moduloRegras`/`instanciar`).
**Pré-requisito:** PLAN E3 `Planejado` (2026-09-17); E1 e E2 arquivadas em `docs/work/done/`; E1+E2 ainda **não integradas na `main`** (`DT-GIT-PREREQ-MOTOR-E1`, 278 arquivos modificados no working tree do backend em 2026-09-17) — a ETAPA 0.1 confere e prossegue com aviso, como a E2 fez. **Shell:** o working tree tem três arquivos rastreados **deletados sem commit** (`apps/ctx-admin/webapp/model/indicadores.js`, `apps/ctx-copilot/webapp/service/scope-filter.js`, `apps/ctx-copilot/webapp/view/fragments/ConversationActionsSheet.fragment.xml`) que outros arquivos ainda referenciam, e por isso `check-deps`, `check-i18n`, `test-scope-filter` e `test-verbos-runtime` reprovam hoje — a ETAPA 0.5 **para** enquanto isso valer (é limpeza do operador, com git no meio; esta entrega não toca esses arquivos). Nenhum PROMPT irmão (E3b `…_AUTORIA_RULES`, E3c `…_MATRICES`) começou.
**Resultado:** (1) `ruleDslCapabilities()` devolve, além do que já devolvia, `noValueOperators: ["IS_SET","exists"]`, `listValueOperators: ["IN_LIST","in","notIn"]` e `numericOperators: ["gt","gte","lt","lte"]`, lidos das sedes que a própria compilação usa, e a suíte prova a coincidência comportamento × projeção. (2) No `ctx-rules`, nenhuma lista de operadores, criticidades ou origens vive em JS: operadores vêm de `ruleDslCapabilities`, criticidade e origem são itens declarados no XML, e a guarda `check-registros-servidos` na cadeia `check:front` acusa `["EQ","NE"]` num controller nomeando `arquivo:linha`. (3) A lista de regras mostra, para as 41 regras do DEV, a condição **servida** por `describeRuleDefinition` (35 delas hoje vazias), o modo, o aviso e a supressão; a busca encontra regra em árvore por atributo; a coluna Avaliação diz "Fonte desligada" quando a única fonte compatível está desligada; a página mostra a condição servida no cabeçalho, nas versões e no diálogo de publicação (sem `" · Média"`), e a política efetiva por vínculo. (4) `apps/shared/rule-policy.js` e `apps/shared/rule-summary.js` existem, provados em node, e são consumidos pelo `ctx-rules`. (5) As chaves `criticality_*` e `operator_*` voltam aos dois bundles do `ctx-rules` (removidas em `53fd4d7`, 2026-09-13 — a tela mostra a chave crua desde então).

**Status (2026-09-17):** parcial — **ETAPAs 0 a 8 executadas e validadas**, registries sincronizados, backend e shell deployados no DEV, e os **8 itens do roteiro provados contra o tenant real** (sonda no droplet + controllers reais sobre 89 regras; tabela ao final deste arquivo). Resta só o que nenhuma sonda enxerga: **o desenho na tela** (`DT-VALIDATION-RUNTIME-PENDING-E3A-01`, agora Baixa). Move para `done/` quando o operador confirmar aqui que abriu o `ctx-rules` e as colunas estão no lugar. O PLAN **fica** em `docs/work/`: ele é compartilhado com a E3b e a E3c. **As âncoras do `ctx-rules` que a E3b e a E3c citam já estão estáveis** (mudaram na ETAPA 4, concluída), então as duas podem ser derivadas sem esperar este arquivamento.

**As três portas.** *Checklist:* todas as validações estáticas declaradas conferem com a árvore (`node scripts/check-prompt-validacoes.js --prompt …` → OK). *Suíte:* backend `75 suítes: 74 pass, 0 fail, 1 skip` (igual à baseline), `lint` e `lint:docs` exit 0; shell `npm run lint` **exit 0** — 21 guardas verdes e bancada em **247 casos** (242 da linha de base + 5 novos), com **6 mutações discriminando**. *Runtime:* backend e shell buildados e deployados no DEV; a sonda `scripts/probe-caps-runtime.js` provou 4 elos no HANA do tenant, e o artefato do shell no ar carrega os símbolos da entrega. Só a observação de tela resta.

> **O bloqueio que este PROMPT declarava não era decisão, era acidente.** A ETAPA 0.5 parou a execução por duas causas no working tree do shell. Investigadas em 2026-09-17: a primeira era uma deleção de working tree **não commitada**, feita 14 minutos depois do último commit e fora dele — os três arquivos estavam íntegros em HEAD e voltaram com `git restore`; a segunda era drift de **uma linha** em duas âncoras da norma de UI. Com as duas desfeitas, `npm run lint` do shell percorre **20 guardas verdes** e a bancada roda com **242 casos** — a linha de base que as ETAPAs 4 e 5 comparam. Só `check-dist` segue vermelho, por consequência prevista da ETAPA 2 (PR-4).

**As três portas do DoD, atravessadas para a parte entregue:** checklist (todas as validações das ETAPAs 0, 1 e 2 verdes; a triagem `--prompt` só diverge nas etapas não executadas); suíte (`75 suítes: 74 pass, 0 fail, 1 skip`, exit 0, igual à baseline; `lint` e `lint:docs` exit 0; no shell, 16 casos novos verdes dentro da cadeia real e `eslint .` exit 0); **runtime observado** (build, `mbt build`, `cf deploy` exit 0 com o hook `upgrade-all`, e a sonda `scripts/probe-caps-runtime.js` com 4 elos verdes contra o HANA do tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`).

Entregue: a forma do valor por operador servida em `ruleDslCapabilities`, provada contra a própria compilação — operador a operador, na suíte e **no código deployado**; `apps/shared/rule-policy.js` e `apps/shared/rule-summary.js` com 16 casos em node, na cadeia `check:front`. A revisão adversarial (6 lentes, 37 achados, 3 céticos por achado) derrubou 95 vereditos e sobreviveram 5, **todos corrigidos** — entre eles uma regressão real na condição de regra `IN_LIST` e um ramo de cache sem asserção nenhuma (findings F7-*).

**Categoria:** SIMPLES — incremento aditivo e read-only de contrato, módulos puros, guarda estática e tela; nenhuma persistência, worker ou máquina de estados. Sem seção `ATALHO DE VALIDAÇÃO PROFUNDA`.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: projeção de capacidades `srv/lib/rule-evaluator.js:769-784`; porta de rede do app `mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js:205-227` (`callFunction`) e `:233-242` (`call`); guarda no esqueleto `tools/check-modelo-sem-leitor.js:61-77`; módulo compartilhado **sem dependências** `apps/shared/surface.js:1` (forma exata `sap.ui.define([], function () {` + `"use strict";` — `user-scopes.js` **não** serve de molde aqui: ele declara duas dependências); teste de módulo AMD em node `tools/test-app-url.js:30-45` (`carregar` com `sap.ui.define` de dublê); casos da bancada `tools/test-verbos-runtime.js:7697-7760` (TC-RUL-AFN-1..3).
2. **Zero breaking changes** — `RuleDslCapabilities` só ganha campos; `UpsertSimpleRule`, `PATCH Rules`, `describeRuleDefinition` e `listRuleAttributes` não mudam; os casos TC-RUL-AFN-1..5, TC-AJ-SHM-22/27/30 e os demais do bloco `ctx-rules` da bancada continuam verdes (com os dublês atualizados na mesma edição, Diretiva 11); o modo simples continua editável e gravado por `UpsertSimpleRule` como hoje (a gravação em uma operação é da E3b).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-17; os dois repositórios evoluem por outras entregas.
4. **Validação de premissas externas** — Toda função, constante, chave de bundle, arquivo, script e âncora `arquivo:linha` citada é verificada na ETAPA 0 antes da primeira linha de código — nos **dois** repositórios.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma fora do padrão já provado: `sap.m.Select` com `<core:Item>` declarado no XML é o de `EditBindingDialog.fragment.xml:66-73` do `ctx-matrices`; `read("<function>()")` para function de retorno estruturado é a forma de `backend.read` (GET simples); `Promise.all` de filas com concorrência limitada é JS puro.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. `ResourceBundle.getText` de chave ausente devolve a própria chave (é o defeito visível de hoje, não uma premissa nova); `fetch` já é tratado pela porta existente.
8. **Dois repositórios, duas leis** — Comandos de backend rodam em `mav-context-engine/` (raiz deste arquivo); comandos do shell rodam em `mav-context-engine-shell/` (irmão na pasta-mãe) e vêm marcados **(shell)** neste documento; nas validações estáticas, caminhos do shell aparecem como `../mav-context-engine-shell/…` para que `check-prompt-validacoes --prompt` os resolva a partir da raiz do backend. **No shell, build e deploy são do operador** (`docs/new-app-guide.md` §10.4, de 2026-09-16): o executor edita, roda `npm run lint` e a bancada, e entrega; `npm run build`/`cf deploy` do shell **não** são executados por ele e viram `DT-VALIDATION-RUNTIME-PENDING-E3A-01` com comando e output concretos. No backend vale o protocolo abaixo (build e deploy pelo executor).
9. **Servidor como sede** — Nenhum array literal de operadores, atributos ou tipos de fonte em `controller/`, `model/`, `service/` dos dois apps; criticidade, origem e modo entram como `<core:Item>` no XML; quem prova é `check-registros-servidos` (ETAPA 3), que fica **vermelha de propósito** entre a ETAPA 3 e a ETAPA 4 acusando `formatter.js:22`, `:30` e `:31`.
10. **Token só em código** — nos arquivos de produção desta entrega, os comentários não repetem os tokens que as validações contam (`noValueOperators`, `listValueOperators`, `numericOperators`, `NO_VALUE_OPS`, `LIST_VALUE_OPS`, `evalNoEnabledSource`, `effectNoEnabledSource`, `_searchText`, `REGISTRO-DA-TELA`): a prosa descreve, o código carrega o nome.
11. **Bancada: dependência AMD nova exige dublê no mesmo turno** — `instanciar` resolve por NOME e falha nominalmente; `ctx-rules/shared/rule-summary` e `ctx-rules/shared/rule-policy` entram **reais** (como o `formatter`), e todo objeto de backend-dublê passado a `moduloRegras` ganha `describe`, `capabilities` e `attributes`.
12. **`.properties` só por script Node em arquivo** (guia do shell §10.1) — UTF-8, nunca `node -e` inline, `sed` ou pipeline do PowerShell; chave nova plana com o prefixo do vocabulário (§18) nos **dois** bundles no mesmo ato.
13. **Nenhuma âncora numérica em comentário de código do shell** — `check-ancoras` confere `arquivo:linha` citado em comentário; cite por símbolo.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 8); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira entre entregas.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente". (No shell, a Diretiva 8 prevalece: build e deploy são do operador e nascem como DT pendente por regra do repositório, não por indisponibilidade.)
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A E1 serve operadores, limites, resumo e diagnóstico; a E2, política efetiva e simulação em dois contextos. As telas ainda vivem em 2026-08: `formatter.js` mantém cinco listas literais, `conditionText` devolve vazio para 35 das 41 regras do DEV, a busca não alcança a condição de árvore, e a criticidade e a comparação aparecem como chave crua desde `53fd4d7`. Esta entrega é a **fundação** do PLAN §8: fecha a única lacuna de contrato (a forma do valor por operador), cria as duas sedes compartilhadas do shell e a guarda da TC-MRA-21, e leva o `ctx-rules` a consumir o servidor no que já existe — lista, versões, diálogo de publicação, vínculos com política efetiva e o diagnóstico de fonte desligada. O construtor, o editor JSON, a gravação em uma operação e a simulação em dois contextos são da E3b; o `ctx-matrices` é da E3c.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-17. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

> **Esta ETAPA já foi executada: o que está abaixo é o retrato do estado ANTERIOR à entrega, e é assim que se lê.** Os greps que hoje não casam com nada — `formatter.OPERATORS`, `conditionText`, `definitionSummary`, `_fillFilterSelects`, `op !== 'exists'` — não casam **porque a entrega os removeu**: a ausência deles é a prova, não um defeito de ancoragem. Os greps de símbolos que continuam existindo e só mudaram de lugar foram **re-medidos em 2026-09-18**, depois do conserto de `DT-CTX-RULES-CAPSREADY-RESET-01`, para continuarem navegáveis; os números originais de 2026-09-17 não foram preservados, porque o arquivo não estava versionado.

### 0.1 Portões de processo

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR**.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `ls docs/work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md docs/work/done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → os dois presentes.
- [ ] `ls docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_*.md` → **só** este arquivo; `ls docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` → não existe.
- [ ] Pré-requisito integrado: `git log --oneline -1 -- srv/lib/rule-evaluator.js srv/service.cds` e `git diff HEAD --stat -- srv/lib/rule-evaluator.js srv/lib/rule-describe.js srv/service.cds srv/service.js` → anotar. Arquivos da E1/E2 com `00000000 (Not Committed Yet)` em `git blame -L769,784 srv/lib/rule-evaluator.js`: prosseguir com aviso — `DT-GIT-PREREQ-MOTOR-E1` já registra a integração como ato do operador; anotar `F0-git` na tabela.

### 0.2 Ancoragem no backend

- [ ] `grep -n "^const OPERATORS = {" srv/lib/rule-evaluator.js` → :67; `grep -n "^  IS_SET:" srv/lib/rule-evaluator.js` → :73; `grep -n "^const OPERATOR_NAMES" srv/lib/rule-evaluator.js` → :77; `grep -n "^const WHEN_OPS" srv/lib/rule-evaluator.js` → :103; `grep -n "^const VALUE_FIELD_SUPPORTED_OPS" srv/lib/rule-evaluator.js` → :110; `grep -n "} else if (op !== 'exists' && !temValue) {" srv/lib/rule-evaluator.js` → :423; `grep -n "if ((op === 'in' || op === 'notIn')) {" srv/lib/rule-evaluator.js` → :426; `grep -n "^function dslCapabilities" srv/lib/rule-evaluator.js` → :792; `grep -n "valueFieldOperators: \[...VALUE_FIELD_SUPPORTED_OPS\]," srv/lib/rule-evaluator.js` → :796; `grep -n "^module.exports" srv/lib/rule-evaluator.js` → :817.
- [ ] `grep -n "  type RuleDslCapabilities {" srv/service.cds` → :648; `grep -n "    valueFieldOperators   : many String(20);" srv/service.cds` → :651.
- [ ] `grep -n "check('TC-CTD-7" test/lib/test-rule-contrato.js` → :167; `grep -n "assert.strictEqual(c.v1Operators.length, 6);" test/lib/test-rule-contrato.js` → :193; `grep -n "await check('TC-CTD-13" test/integration/test-rule-contrato-service.js` → :227; `grep -n "assert.strictEqual(caps.treeOperators.length, 15);" test/integration/test-rule-contrato-service.js` → :242.
- [ ] `grep -n '"valueFieldOperators": \["eq","neq","gt","gte","lt","lte"\],' docs/api/01_Motor_de_Regras.md` → :308; `grep -n "^| \`ruleDslCapabilities\` \*(function)\*" docs/api/01_Motor_de_Regras.md` → :170; `grep -n "ruleDslCapabilities()" docs/api/requests/01_motor_de_regras.http` → :354.
- [ ] Símbolos novos ausentes: `grep -c "noValueOperators" srv/lib/rule-evaluator.js` → **0**; `grep -c "noValueOperators" srv/service.cds` → **0**; `grep -c "NO_VALUE_OPS" srv/lib/rule-evaluator.js` → **0**.

### 0.3 Ancoragem no shell (caminhos a partir da raiz do backend)

- [ ] `ls ../mav-context-engine-shell/tools/lib/guarda.js ../mav-context-engine-shell/tools/lib/fontes.js ../mav-context-engine-shell/tools/check-modelo-sem-leitor.js ../mav-context-engine-shell/tools/test-app-url.js ../mav-context-engine-shell/tools/sync-shared.js` → 5 arquivos; `grep -n "^function criarGuarda" ../mav-context-engine-shell/tools/lib/guarda.js` → :185; `grep -n "^function coletarFontes" ../mav-context-engine-shell/tools/lib/fontes.js` → :8; `grep -n "^function comentarioAoLado" ../mav-context-engine-shell/tools/lib/fontes.js` → :76.
- [ ] Ausências esperadas: `ls ../mav-context-engine-shell/tools/check-registros-servidos.js ../mav-context-engine-shell/apps/shared/rule-policy.js ../mav-context-engine-shell/apps/shared/rule-summary.js ../mav-context-engine-shell/tools/test-rule-policy.js ../mav-context-engine-shell/tools/test-rule-summary.js` → nenhum existe; `grep -c "check-registros-servidos" ../mav-context-engine-shell/package.json` → **0**.
- [ ] `grep -n '"check:front"' ../mav-context-engine-shell/package.json` → :19; `grep -c "node tools/check-fe-routing.js" ../mav-context-engine-shell/package.json` → 1; `grep -n "check-membros-sem-uso\` |" ../mav-context-engine-shell/docs/new-app-guide.md` → :170.
- [ ] `formatter.js`: `grep -n "^  var OPERATORS = " ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → :22; `grep -n "^  var CRITICALITIES = " …/model/formatter.js` → :30; `grep -n "^  var ORIGINS = " …/model/formatter.js` → :31; `grep -n "^    conditionText: function" …/model/formatter.js` → :168; `grep -n "^    definitionSummary: function" …/model/formatter.js` → :181.
- [ ] `backend.js`: `grep -n "^    callFunction: function (sName) {" …/model/backend.js` → :219; `grep -n "^    call: function (sAction, mParams) {" …/model/backend.js` → :289; `grep -n "^  var _token = null;" …/model/backend.js` → :48 (logo abaixo de `var BASE = AppUrl.odata();`, em :47).
- [ ] `RulesList.controller.js`: `grep -n "r._condition = formatter.conditionText(oBundle, r);" …/controller/RulesList.controller.js` → :133; `grep -n "^    _fillFilterSelects: function" …` → :211 (o JSDoc do bloco ocupa :205-210 e o `},` de fecho está em :237; `onFilterChange` começa em :239); `grep -n 'filters: \["name", "ruleKey", "field", "description", "value"\]' …` → :268; `grep -n "formatter.OPERATORS.forEach" …` → :406; `grep -n "formatter.CRITICALITIES.forEach" …` → :415; `grep -n "if (formatter.OPERATORS.indexOf(oData.operator) === -1) {" …` → :486; `grep -n 'Sources?$select=ID,connectorType' …` → 1 linha (dentro de `_load`).
- [ ] `RuleObjectPage.controller.js`: `grep -n "^    _fillSelects: function" …/controller/RuleObjectPage.controller.js` → :168; `grep -n "r._condition = formatter.conditionText(oBundle, r);" …` → :321; `grep -n "o._summary = formatter.definitionSummary(oBundle, v.definition);" …` → :347; `grep -n "^    _applyEvaluationSummary: function" …` → 1 linha; `grep -n "^    _recomputeEditability: function" …` → :768; `grep -n "^    onOperatorChange: function" …` → :808; `grep -n "if (formatter.OPERATORS.indexOf(oRule.operator) === -1) {" …` → :680; `grep -n "summary: formatter.conditionText(oBundle, this._rule.getData())" …` → :775; `grep -n "value: formatter.linesToValue(oRule.operator, oRule._valueLines)," …` → :934.
- [ ] Views: `grep -n '<Text text="{rule>/_condition}" />' …/view/RuleObjectPage.view.xml` → :32 e :35; `grep -n 'id="selCriticality"' …/view/RuleObjectPage.view.xml` → :261; `grep -n '<Column><Text text="{i18n>colEffect}" /></Column>' …/view/RuleObjectPage.view.xml` → :420; `grep -n 'enabled="{app>/canManage}"' …/view/fragments/DryRunSection.fragment.xml` → :121; `grep -n "'IS_SET'" …/view/fragments/CreateRuleDialog.fragment.xml` → :61 e :66; `grep -n 'id="selFilterCriticality"' …/view/RulesList.view.xml` → :61; `grep -n 'id="colCondition"' …/view/RulesList.view.xml` → :215.
- [ ] Bundles: `grep -c "^criticality_" …/i18n/i18n.properties` → **0** (as chaves saíram em `53fd4d7`; `git -C ../mav-context-engine-shell show HEAD:apps/ctx-rules/webapp/i18n/i18n.properties | grep -c "^criticality_"` → 0 confirma que não é edição local); `grep -c "^operator_" …/i18n/i18n.properties` → **0**; `grep -c "^origin_" …/i18n/i18n.properties` → 3; `grep -n "^# ── Registry fechado: comparações" …/i18n/i18n.properties` → :228. Anotar `F0-i18n` (regressão pré-existente que a ETAPA 4 corrige).
- [ ] Bancada: `grep -n "const iCasosAntesRules = casos;" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → :7665; `grep -n "^  function moduloRegras(oBackendStub) {" …` → :7708; `grep -n "const iCasosRules = casos - iCasosAntesRules;" …` → :8831; `grep -n "^function instanciar" …` → :251; `grep -n "^  function ModeloCaminho" …` → :2026; `grep -n "^  function selectDuble" …` → :8150; `grep -n "^  function drenar" …` → :8965.

### 0.4 Estado dos working trees e entregas vizinhas

- [ ] `git status --short | wc -l` → anotar (279 em 2026-09-17: E1+E2 mais os arquivos desta entrega; é campo de anotação, não de igualdade); `git status --short srv/lib/rule-evaluator.js srv/service.cds test/lib/test-rule-contrato.js test/integration/test-rule-contrato-service.js docs/api/01_Motor_de_Regras.md` → anotar quais estão `M`.
- [ ] **(shell)** `git status --short` → anotar; em 2026-09-17 havia exatamente três linhas ` D` (`apps/ctx-admin/webapp/model/indicadores.js`, `apps/ctx-copilot/webapp/service/scope-filter.js`, `apps/ctx-copilot/webapp/view/fragments/ConversationActionsSheet.fragment.xml`). Nenhum arquivo desta entrega está entre eles.
- [ ] `grep -rn "^\*\*Status" docs/work/PROMPT_*.md | grep -v FUNDACAO` → anotar; PROMPT com ETAPA de código em curso que toque `srv/lib/rule-evaluator.js`, `srv/service.cds` ou `apps/ctx-rules/` → **PARAR** (§10.2, item 8) e alinhar a ordem com o operador.

### 0.5 Baseline dos dois repositórios

- [ ] Backend: `npm test` → anotar `N suítes, P pass, F fail, S skip`; `npm run lint` → exit 0 (medido em 2026-09-17: `[guarda] self-test OK`); `npm run lint:docs` → exit 0; `node test/lib/test-rule-contrato.js` → `OK — 7 caso(s), nenhum falhou.`; `node test/integration/test-rule-contrato-service.js` → `OK — 7 caso(s), nenhum falhou.`.
- [ ] **(shell)** `npm run lint > lint-base.log 2>&1; echo $?` → **precisa ser 0 antes das etapas que editam código EXISTENTE do shell (4 e 5)**. Em 2026-09-17 saía ≠ 0 por **duas** causas alheias a esta entrega:
  - **(i) três arquivos rastreados deletados sem commit** — `check-deps` (`Copilot.controller.js` referencia `ConversationActionsSheet`, que não existe), `check-i18n` (`btnRenameConversation` sem leitor), `test-scope-filter` e `test-verbos-runtime` (`require` de `scope-filter.js` em `:2318`, `instanciar` de `indicadores.js` em `:2087`);
  - **(ii) `check-ancoras` com 2 problemas** em `docs/qualidade-ui.md:169` (âncora `Wizard.view.xml:270` sem o símbolo `IllustratedMessage`) e `:170` (`ctx-rules/RuleObjectPage.view.xml:403` sem `noDataText`) — **sem relação** com os três deletados, e por isso a cadeia continua vermelha mesmo depois da limpeza.

  Enquanto qualquer uma valer: **não executar as ETAPAs 3, 4, 5 e 6** e devolver ao operador — restaurar os arquivos, concluir a limpeza ou corrigir as duas âncoras da norma envolve git e decisões dele; esta entrega não edita nada disso. As **ETAPAs 1 e 2 seguem**: a 1 é backend puro (baseline própria verde) e a 2 só **cria** arquivos no shell, com testes que rodam isolados — nenhuma das duas depende da cadeia quebrada nem edita código existente do shell sem rede.
- [ ] Com a cadeia verde, anotar o número de casos da bancada (`… = N caso(s).` na última linha) — é a linha de base que as ETAPAs 4 e 5 comparam. **Hoje esse número não existe**: a bancada morre em `:2318` com `Cannot find module …scope-filter.js` e imprime `execução incompleta; fecho e piso não alcançados`, sem a linha de total.
- [ ] **(shell)** `node tools/check-dist.js` → `OK` (em 2026-09-17: `9 de 9 app(s) com dist/`). Depois desta entrega ele acusará `dist/ DEFASADO` até o build do operador (Diretiva 8).

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Backend: forma do valor por operador na projeção (Complexidade: Baixa)

**Arquivos:** `srv/lib/rule-evaluator.js`, `srv/service.cds`, `test/lib/test-rule-contrato.js`, `test/integration/test-rule-contrato-service.js`, `docs/api/01_Motor_de_Regras.md`, `docs/api/openapi/main.v1.json` (gerado).

Três sedes nomeadas, usadas pela compilação e projetadas — nunca uma lista paralela (PLAN §4.1).

### 1.1 Sedes e compilação

Logo após `VALUE_FIELD_SUPPORTED_OPS` (`:110`):

```js
// Forma do VALOR por operador (E3): as três sedes que a compilação consulta
// abaixo e que `dslCapabilities()` projeta — a tela lê daqui, nunca de lista
// própria. Operador fora das três exige um valor de texto.
const NO_VALUE_OPS = new Set(['exists']);
const LIST_VALUE_OPS = new Set(['in', 'notIn']);
const NUMERIC_OPS = new Set(['gt', 'gte', 'lt', 'lte']);
```

```js
// ANTES (:423)
  } else if (op !== 'exists' && !temValue) {
// DEPOIS
  } else if (!NO_VALUE_OPS.has(op) && !temValue) {
```

```js
// ANTES (:426)
  if ((op === 'in' || op === 'notIn')) {
// DEPOIS
  if (LIST_VALUE_OPS.has(op)) {
```

`NUMERIC_OPS` não altera a avaliação (o `switch` numérico continua onde está); a coincidência com o comportamento é afirmada por TC-E3-01.

### 1.2 Projeção

Em `dslCapabilities()`, logo após a linha `:773`:

```js
    // v1: os que declaram `needsValue: false`; árvore: a sede acima. `IN_LIST` é
    // a única entrada v1 que consome `s.list` — é a sede v1 da lista.
    noValueOperators: [...OPERATOR_NAMES.filter((n) => !OPERATORS[n].needsValue), ...NO_VALUE_OPS],
    listValueOperators: ['IN_LIST', ...LIST_VALUE_OPS],
    numericOperators: [...NUMERIC_OPS],
```

Atualizar o `@returns` do JSDoc de `dslCapabilities` com os três campos. **Não** exportar as sedes (nenhum consumidor fora do módulo — `check-exports-sem-consumidor` acusaria).

### 1.3 `srv/service.cds`

Após `:651`:

```cds
    // E3 — forma do valor por operador, lida das sedes que a compilação usa.
    // Operador fora das três listas exige um valor de texto.
    noValueOperators      : many String(20);
    listValueOperators    : many String(20);
    numericOperators      : many String(20);
```

### 1.4 Testes

- `test/lib/test-rule-contrato.js`, dentro de TC-CTD-7, após `:190`:

```js
  // E3 — a forma do valor é SERVIDA e coincide com o que a compilação exige.
  assert.deepStrictEqual(c.noValueOperators, ['IS_SET', 'exists']);
  assert.deepStrictEqual(c.listValueOperators, ['IN_LIST', 'in', 'notIn']);
  assert.deepStrictEqual(c.numericOperators, ['gt', 'gte', 'lt', 'lte']);
  for (const op of c.treeOperators) {
    const semValor = () => compile({ when: { field: 'eventType', op } });
    if (c.noValueOperators.includes(op)) assert.doesNotThrow(semValor, `${op} deveria aceitar folha sem value`);
    else assert.throws(semValor, `${op} deveria exigir value`);
  }
  for (const op of c.listValueOperators.filter((o) => c.treeOperators.includes(o))) {
    assert.throws(() => compile({ when: { field: 'eventType', op, value: 'x' } }), `${op} deveria exigir array`);
    assert.doesNotThrow(() => compile({ when: { field: 'eventType', op, value: ['x'] } }));
  }
  assert.throws(() => compile({ field: 'eventType', operator: 'IN_LIST', value: 'x' }), 'IN_LIST deveria exigir array');
  assert.doesNotThrow(() => compile({ field: 'eventType', operator: 'IS_SET' }), 'IS_SET deveria dispensar value');
  for (const op of c.numericOperators) {
    // '10' > '9' só é verdadeiro numericamente — como texto, '1' < '9'.
    const p = compile({ when: { field: 'n', op, value: '9' } });
    assert.strictEqual(p.test({ n: '10' }), op === 'gt' || op === 'gte', `${op} não comparou numericamente`);
  }
```

  Atualizar o cabeçalho do arquivo (linha de TC-CTD-7 e a lista de discriminadores: `M-E3A-1 noValueOperators sem 'exists' → TC-CTD-7 (TC-E3-01)`). Se `compile` de `{ field, operator }` (forma v1) recusar por falta de `knownKeys` ou outro motivo, é **divergência de contrato** (§10.2) — o TC-CTD-4 já compila sem vocabulário, então não deve acontecer.
- `test/integration/test-rule-contrato-service.js`, dentro de TC-CTD-13, após `:242`: `assert.deepStrictEqual(caps.noValueOperators, doModulo.noValueOperators); assert.deepStrictEqual(caps.listValueOperators, doModulo.listValueOperators); assert.deepStrictEqual(caps.numericOperators, doModulo.numericOperators);`

### 1.5 Docs

- `docs/api/01_Motor_de_Regras.md:308` — acrescentar, após a linha de `valueFieldOperators`: `"noValueOperators": ["IS_SET","exists"], "listValueOperators": ["IN_LIST","in","notIn"], "numericOperators": ["gt","gte","lt","lte"],`; na linha `:170`, depois de "quais aceitam `valueField`", inserir ", a forma do valor por operador (`noValueOperators`, `listValueOperators`, `numericOperators`)".
- `npm run gen:openapi` → `docs/api/openapi/main.v1.json` regenerado.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "^const NO_VALUE_OPS" srv/lib/rule-evaluator.js` → 1; `grep -c "^const LIST_VALUE_OPS" srv/lib/rule-evaluator.js` → 1; `grep -c "^const NUMERIC_OPS" srv/lib/rule-evaluator.js` → 1; `grep -c "NO_VALUE_OPS.has(op)" srv/lib/rule-evaluator.js` → 1; `grep -c "LIST_VALUE_OPS.has(op)" srv/lib/rule-evaluator.js` → 1; `grep -c "op !== 'exists'" srv/lib/rule-evaluator.js` → 0; `grep -c "noValueOperators" srv/lib/rule-evaluator.js` → 2 (JSDoc e projeção); `grep -c "module.exports = { OPERATOR_NAMES, compile, evaluate, invalidDefinition," srv/lib/rule-evaluator.js` → 1 (exports inalterados)
- [ ] `grep -c "noValueOperators" srv/service.cds` → 1; `grep -c "listValueOperators" srv/service.cds` → 1; `grep -c "numericOperators" srv/service.cds` → 1; `npx cds compile srv/ --to json > /dev/null` sem erro
- [ ] `grep -c "check('TC-CTD-" test/lib/test-rule-contrato.js` → 7 (já vale **antes** da edição: só afirma que nenhum caso foi perdido, não discrimina a entrega); os que discriminam: `grep -c "c.noValueOperators" test/lib/test-rule-contrato.js` → 2; `grep -c "c.listValueOperators" test/lib/test-rule-contrato.js` → 2; `grep -c "c.numericOperators" test/lib/test-rule-contrato.js` → 2; `grep -c "caps.noValueOperators" test/integration/test-rule-contrato-service.js` → 1
- [ ] `grep -c '"noValueOperators": \["IS_SET","exists"\]' docs/api/01_Motor_de_Regras.md` → 1; `grep -c "noValueOperators" docs/api/openapi/main.v1.json` → 1; `node scripts/gen-openapi.js --check` → OK

**Runtime:**

- [ ] `node test/lib/test-rule-contrato.js` → `OK — 7 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/integration/test-rule-contrato-service.js` → `OK — 7 caso(s), nenhum falhou.`, exit 0
- [ ] `node -e "const c=require('./srv/lib/rule-evaluator').dslCapabilities();console.log(c.noValueOperators.join(','),'|',c.listValueOperators.join(','),'|',c.numericOperators.join(','))"` → `IS_SET,exists | IN_LIST,in,notIn | gt,gte,lt,lte`

**Após concluir:** documentar findings.

---

## ETAPA 2 — Shell: sedes compartilhadas `rule-policy` e `rule-summary`, provadas em node (Complexidade: Média)

**Arquivos (shell):** `apps/shared/rule-policy.js` (novo), `apps/shared/rule-summary.js` (novo), `tools/test-rule-policy.js` (novo), `tools/test-rule-summary.js` (novo), `package.json`.

### 2.1 `apps/shared/rule-policy.js`

AMD sem dependências (forma de `user-scopes.js:1`), cabeçalho explicando que é a **apresentação** da precedência override × regra × default com o mesmo vocabulário de origem de `srv/lib/matrices.js` (`override`/`rule`/`default`), nunca avaliação (PLAN §3.5, RF-COM-02).

```js
sap.ui.define([], function () {
  "use strict";

  /** JSON array de chaves → array; `'[]'` → `[]`; ausente ou ilegível → null. */
  function parseKeyFields(vRaw) {
    if (vRaw === null || vRaw === undefined || vRaw === "") { return null; }
    if (Array.isArray(vRaw)) { return vRaw.map(String); }
    try {
      var a = JSON.parse(String(vRaw));
      return Array.isArray(a) ? a.map(String) : null;
    } catch (e) { return null; }
  }
  function definido(v) { return v !== null && v !== undefined; }
  function origem(vOverride, vOwn) {
    return definido(vOverride) ? "override" : (definido(vOwn) ? "rule" : "default");
  }

  /**
   * @param {object} oRule linha de `Rules` (ou entrada de snapshot)
   * @param {object} oBinding linha de `MatrixRules` (ou a mesma entrada)
   * @returns {{criticality, criticalitySource, notify, notifySource, cooldownMinutes,
   *   cooldownMinutesSource, suppressionKeyFields, suppressionKeyFieldsSource}}
   */
  function effective(oRule, oBinding) {
    var r = oRule || {};
    var b = oBinding || {};
    var aOverride = parseKeyFields(b.suppressionKeyFieldsOverride);
    var aRule = parseKeyFields(r.suppressionKeyFields);
    // A regra sem atributos não publica chave nenhuma (o snapshot omite a
    // lista vazia): para ela a origem é "default", como no servidor.
    var bRuleHasKeys = Array.isArray(aRule) && aRule.length > 0;
    return {
      criticality: definido(b.criticalityOverride) ? b.criticalityOverride : (definido(r.criticality) ? r.criticality : null),
      criticalitySource: origem(b.criticalityOverride, r.criticality),
      notify: definido(b.notifyOverride) ? b.notifyOverride === true : (definido(r.notify) ? r.notify !== false : null),
      notifySource: origem(b.notifyOverride, r.notify),
      cooldownMinutes: definido(b.cooldownMinutesOverride) ? Number(b.cooldownMinutesOverride)
        : (definido(r.cooldownMinutes) ? Number(r.cooldownMinutes) : null),
      cooldownMinutesSource: origem(b.cooldownMinutesOverride, r.cooldownMinutes),
      suppressionKeyFields: Array.isArray(aOverride) ? aOverride : (bRuleHasKeys ? aRule : []),
      suppressionKeyFieldsSource: Array.isArray(aOverride) ? "override" : (bRuleHasKeys ? "rule" : "default")
    };
  }

  return { effective: effective, parseKeyFields: parseKeyFields };
});
```

### 2.2 `apps/shared/rule-summary.js`

Cache por definição (vive a sessão do componente), fila de 4, `fnApply(row, description|null)` — `null` é "indisponível", nunca vazio; erro **não** é cacheado (PLAN §3.1, §4.4).

```js
sap.ui.define([], function () {
  "use strict";
  var CONCORRENCIA = 4;
  var mCache = {};

  /** A definição que o servidor descreve: a árvore como está, ou o v1 montado das discretas. */
  function chaveDe(oRow) {
    if (oRow.definition) { return String(oRow.definition); }
    if (oRow.field && oRow.operator) {
      return JSON.stringify({ field: oRow.field, operator: oRow.operator, value: oRow.value === undefined ? null : oRow.value });
    }
    return null;
  }

  /**
   * @param {object[]} aRows linhas com `definition` ou `field/operator/value`
   * @param {function} fnDescribe (definição JSON string) → Promise<RuleDefinitionDescription>
   * @param {function} fnApply (linha, descrição|null) — chamada uma vez por linha
   * @returns {Promise} resolve quando todas as linhas receberam `fnApply`
   */
  function summarize(aRows, fnDescribe, fnApply) {
    var mPorChave = {};
    (aRows || []).forEach(function (oRow) {
      var sKey = chaveDe(oRow);
      if (sKey === null) { fnApply(oRow, null); return; }
      if (mCache[sKey]) { fnApply(oRow, mCache[sKey]); return; }
      (mPorChave[sKey] = mPorChave[sKey] || []).push(oRow);
    });
    var aChaves = Object.keys(mPorChave);
    var i = 0;
    function proxima() {
      if (i >= aChaves.length) { return Promise.resolve(); }
      var sKey = aChaves[i++];
      return Promise.resolve().then(function () { return fnDescribe(sKey); }).then(function (oDesc) {
        mCache[sKey] = oDesc;
        mPorChave[sKey].forEach(function (oRow) { fnApply(oRow, oDesc); });
      }, function () {
        mPorChave[sKey].forEach(function (oRow) { fnApply(oRow, null); });
      }).then(proxima);
    }
    var aFilas = [];
    for (var k = 0; k < CONCORRENCIA; k++) { aFilas.push(proxima()); }
    return Promise.all(aFilas);
  }

  return { summarize: summarize };
});
```

### 2.3 Testes em node

`tools/test-rule-policy.js` e `tools/test-rule-summary.js` no molde de `tools/test-app-url.js`: `carregar()` lê o fonte e o executa com `sap.ui.define` de dublê que captura `{deps, factory}`; `caso(nome, fn)` com `try/catch` somando `falhas`; fecho `console.log(falhas ? "[test-x] FALHA — " + falhas + " caso(s)" : "[test-x] OK — N casos")` + `process.exit(falhas ? 1 : 0)`. **O molde real usa `new Function("sap", "document", "URL", src)(sap, document, URL)`** — quatro parâmetros, porque `app-url.js` lê `document` e `URL`. Os dois módulos desta etapa declaram `[]` e não tocam nenhum dos dois, então basta `new Function("sap", src)(sap)`; a redução é deliberada, não descuido. `tools/*.js` roda como CommonJS de Node (o eslint libera `no-console` ali), mas os **módulos** em `apps/shared/` caem na regra `"no-console": "error"` — nenhum `console.*` neles.

- `test-rule-policy.js` — **8 casos**: override parcial (só criticidade → `criticalitySource === "override"`, os demais `rule`); `null` herda (todos `rule`); `'[]'` explícito → `suppressionKeyFields: []` com origem `override`; regra sem chave e sem override → `[]` com origem `default`; regra `'[]'` sem override → `default`; `cooldownMinutesOverride: 0` → `0` com origem `override`; `notifyOverride: false` → `false` com origem `override`; string ilegível na regra → `default` e `parseKeyFields("{x")` → `null`.
- `test-rule-summary.js` — **6 casos**: duas linhas com a mesma `definition` → `fnDescribe` chamada **uma** vez e `fnApply` duas; linha v1 (`field/operator/value`) → chave `{"field":…,"operator":…,"value":…}` recebida por `fnDescribe`; linha sem nada → `fnApply(row, null)` sem chamada; `fnDescribe` rejeita → `fnApply(row, null)` e uma segunda `summarize` volta a chamar (erro não cacheado); dez definições distintas com `fnDescribe` que só resolve depois → no máximo 4 em voo ao mesmo tempo; a promessa devolvida só resolve depois de todas as `fnApply` (contagem igual ao número de linhas). O segundo módulo é instanciado **de novo** em cada caso que precisa de cache limpo (o cache vive no closure).

### 2.4 Sincronização e cadeia

- **(shell)** `node tools/sync-shared.js` → as cópias `apps/<app>/webapp/shared/rule-policy.js` e `rule-summary.js` nascem nos 9 apps (artefato ignorado pelo git).
- `package.json:19` — após `node tools/test-user-scopes.js && ` inserir `node tools/test-rule-policy.js && node tools/test-rule-summary.js && `.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "sap.ui.define(\[\], function () {" ../mav-context-engine-shell/apps/shared/rule-policy.js` → 1; `grep -c "sap.ui.define(\[\], function () {" ../mav-context-engine-shell/apps/shared/rule-summary.js` → 1; `grep -c "function effective" ../mav-context-engine-shell/apps/shared/rule-policy.js` → 1; `grep -c "function summarize" ../mav-context-engine-shell/apps/shared/rule-summary.js` → 1; `grep -c "var CONCORRENCIA = 4;" ../mav-context-engine-shell/apps/shared/rule-summary.js` → 1
- [ ] `grep -c "test-rule-policy.js" ../mav-context-engine-shell/package.json` → 1; `grep -c "test-rule-summary.js" ../mav-context-engine-shell/package.json` → 1; `ls ../mav-context-engine-shell/apps/ctx-rules/webapp/shared/rule-policy.js ../mav-context-engine-shell/apps/ctx-matrices/webapp/shared/rule-summary.js` → presentes
- [ ] **(shell)** `node tools/check-shared.js` → `OK`; `node tools/check-membros-sem-uso.js` → `OK` (os testes em `tools/` são leitores até a ETAPA 4 trazer os do app)

**Runtime:**

- [ ] **(shell)** `node tools/test-rule-policy.js` → `[test-rule-policy] OK — 8 casos`, exit 0
- [ ] **(shell)** `node tools/test-rule-summary.js` → `[test-rule-summary] OK — 6 casos`, exit 0

**Após concluir:** documentar findings.

---

## ETAPA 3 — Shell: guarda `check-registros-servidos` (TC-MRA-21) (Complexidade: Média)

**Arquivos (shell):** `tools/check-registros-servidos.js` (novo), `package.json`, `docs/new-app-guide.md`.

### 3.1 A guarda

No esqueleto `criarGuarda` (`tools/lib/guarda.js:185`), molde `check-modelo-sem-leitor.js:61-77`. Cabeçalho na forma das demais guardas (o defeito que fecha: a lista literal funciona até o dia em que o motor muda; RF-COM-01; contra-exemplo `ruleDefinitionMeta.json` do SENTINEL).

- `coletar(raiz)`: `coletarFontes(raiz)` filtrado a `rel` que case `^apps/(ctx-rules|ctx-matrices)/webapp/(controller|model|service)/.+\.js$` e a `.json` sob `^apps/(ctx-rules|ctx-matrices)/webapp/model/`. (`fontes.js` já exclui `dist/` e `webapp/shared/`.)
- `verificar(m)` → `string[]` via `problema(rel, linha, oQue, oQueFazer)`. Sobre `semComentarios(txt)` (strings preservadas, comentários apagados), toda ocorrência de **array literal de strings** `\[\s*(?:"[^"\n]*"|'[^'\n]*')(?:\s*,\s*(?:"[^"\n]*"|'[^'\n]*'))+\s*,?\s*\]` com dois ou mais elementos:
  - **R1 MAIÚSCULAS** — todos os elementos casam `^[A-Z][A-Z0-9_]*$` → acusa (é o espelho de `RuleOperator`, `Criticality`, `RuleOrigin`, tipos de conector);
  - **R2 DECLARADO** — o texto imediatamente antes do `[` (mesma linha) casa `(?:var|let|const)\s+[A-Za-z_$][\w$]*\s*=\s*$` **ou** `[A-Za-z_$][\w$]*\s*:\s*$` (propriedade de objeto), e todos os elementos casam `^[A-Za-z_][A-Za-z0-9_.-]*$` → acusa (registro nomeado, qualquer caixa);
  - **R3 ITENS** — todos os elementos casam `^[A-Za-z_][A-Za-z0-9_.-]*$` e, do `]` até o próximo `;` (máximo 300 caracteres), aparece `new Item(` ou `addItem(` → acusa (lista literal virando opções de `Select`/`ComboBox`);
  - exceções de R1–R3: elementos ⊆ {`"true"`, `"false"`, `""`}; ou `comentarioAoLado(txt, indice, "REGISTRO-DA-TELA")` (marcador com motivo, na linha ou nas duas anteriores);
  - **R4 CATÁLOGO** — todo `.json` coletado sob `webapp/model/` → acusa, sem exceção.
  - Mensagem: `registro literal [a, b, …] (R<n>) — sirva do servidor (ruleDslCapabilities, listRuleAttributes, listSystemTypes) ou declare REGISTRO-DA-TELA: <motivo> ao lado`.
- `piso(m)`: pelo menos um `.js` coletado de **cada** app, senão `"apps/:1: nenhuma fonte de ctx-rules ou ctx-matrices coletada — confira a raiz"`.
- `sumario(m)`: `${js} fonte(s) JS · ${arrays} array(s) inspecionado(s) · ${marcados} REGISTRO-DA-TELA`.
- `casos` (8; `fixture(rel, txt)` monta `{ arquivos: [{ rel, txt }] }` com um arquivo de cada app para passar o piso):
  1. `acusa` — `apps/ctx-rules/webapp/model/x.js`: `var OPERATORS = ["EQ", "NE"];` (R1);
  2. `acusa` — controller: `["eq", "neq", "in"].forEach(function (k) { oSel.addItem(new Item({ key: k })); });` (R3);
  3. `acusa` — service: `var TIPOS = ["auditlog", "cfEvents"];` (R2);
  4. `acusa` — `apps/ctx-matrices/webapp/model/campos.json` com `{}` (R4);
  5. `limpo` — `fnFill("selFilterState", ["true", "false"]);`;
  6. `limpo` — `["inpName", "inpField"].forEach(function (s) { that.fieldOk(s); });` (ids inline, sem `Item`);
  7. `limpo` — `var CAMPOS = ["inpName", "inpField"]; // REGISTRO-DA-TELA: ids dos campos do formulário`;
  8. `limpo` — `var x = ["EQ"];` (um elemento não é lista).
- `module.exports = guarda; if (require.main === module) { guarda.executar(); }`

### 3.2 Cadeia e guia

- `package.json:19` — antes de `node tools/check-fe-routing.js` inserir `node tools/check-registros-servidos.js && `.
- `docs/new-app-guide.md:170` — nova linha logo abaixo: `| \`check-registros-servidos\` | nenhum registro literal de operadores, atributos ou tipos de fonte em controller/model/service do \`ctx-rules\` e do \`ctx-matrices\` — o servidor serve, a tela apresenta (RF-COM-01 do motor agnóstico); exceção só com \`REGISTRO-DA-TELA: motivo\` ao lado |`.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "nome: \"check-registros-servidos\"" ../mav-context-engine-shell/tools/check-registros-servidos.js` → 1; `grep -c "espera: \"acusa\"" ../mav-context-engine-shell/tools/check-registros-servidos.js` → 4; `grep -c "espera: \"limpo\"" ../mav-context-engine-shell/tools/check-registros-servidos.js` → 6 (os 4 originais mais os DOIS falsos positivos reais que a R2 larga produziu, agora como controle negativo — ver F3-ok)
- [ ] `grep -c "check-registros-servidos" ../mav-context-engine-shell/package.json` → 1; `grep -c "check-registros-servidos" ../mav-context-engine-shell/docs/new-app-guide.md` → 1

**Runtime:**

- [ ] **(shell)** `node tools/check-registros-servidos.js` → self-test OK (4 acusa, 4 limpo) e, sobre a árvore real, **`FALHA — 3 problema(s)`** nomeando `apps/ctx-rules/webapp/model/formatter.js:22`, `:30` e `:31` — é o estado esperado até a ETAPA 4; anotar como `F3-baseline` e seguir.
- [ ] TC-E3-31 (prova positiva sobre o app, fora da árvore medida): criar `<scratch>/apps/ctx-rules/webapp/controller/RulesList.controller.js` com o conteúdo do arquivo real **mais** a linha `var OPERATORS = ["EQ", "NE"];` no topo do corpo do módulo, e `<scratch>/apps/ctx-matrices/webapp/model/Lifecycle.js` com o conteúdo real (piso); `node tools/check-registros-servidos.js <scratch>` → `FALHA` com a linha `apps/ctx-rules/webapp/controller/RulesList.controller.js:<n>: registro literal [EQ, NE] (R1)…`, exit 1. Anotar `<n>` na tabela.

**Após concluir:** documentar findings.

---

## ETAPA 4 — `ctx-rules`: porta, formatter sem registries, lista, diálogo de criação, página e bundles (Complexidade: Alta)

**Arquivos (shell, todos sob `apps/ctx-rules/webapp/`):** `model/backend.js`, `model/formatter.js`, `controller/RulesList.controller.js`, `controller/RuleObjectPage.controller.js`, `view/RulesList.view.xml`, `view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `view/fragments/DryRunSection.fragment.xml`, `i18n/i18n.properties`, `i18n/i18n_en.properties`; e `tools/test-verbos-runtime.js` (só os dublês do bloco `ctx-rules`, Diretiva 11).

### 4.1 `model/backend.js` — três portas com cache de sessão

Ao lado de `var _token = null;` (`:47`): `var _caps = null; var _attrs = null;`. Antes de `call` (`:233`):

```js
    /**
     * Capacidades da DSL e catálogo de atributos — SERVIDOS e memorizados pela
     * sessão: o dialeto não muda entre dois cliques, e a tela nunca mantém
     * lista própria (check-registros-servidos). Falha não é memorizada.
     */
    capabilities: function () {
      if (!_caps) {
        _caps = this.read("ruleDslCapabilities()").catch(function (oErr) { _caps = null; throw oErr; });
      }
      return _caps;
    },
    attributes: function () {
      if (!_attrs) {
        _attrs = this.callFunction("listRuleAttributes").catch(function (oErr) { _attrs = null; throw oErr; });
      }
      return _attrs;
    },
    /** Resumo, validade e campos referenciados de UMA definição — o servidor descreve, a tela apresenta. */
    describe: function (sDefinition) {
      return this.call("describeRuleDefinition", { definition: sDefinition });
    },
```

### 4.2 `model/formatter.js` — formata o que o servidor entrega

- Remover as linhas `:21-31` (`OPERATORS`, `OPERATORS_WITHOUT_VALUE`, `OPERATOR_LIST`, `CRITICALITIES`, `ORIGINS`) e as cinco exportações correspondentes; reescrever o cabeçalho (`:6-19`): as listas vêm do servidor; o que mora aqui é tradução por chave (`operator_<key>`, `criticality_<key>`, `origin_<key>`, `mode_<key>`) — chave sem texto mostra a própria chave, e a tela não esconde nem inventa operador.
- Substituir `usesValue`, `valueToLines` e `linesToValue` pelas versões que recebem as capacidades; acrescentar `isListOperator`, `isNumericOperator`, `modeText`, `policyText`; **remover** `conditionText` (`:168-178`) e `definitionSummary` (`:181-188`):

```js
    /** Sem capacidades (rede caiu) o campo aparece: sumir por engano esconde dado. */
    usesValue: function (oCaps, sOperator) {
      return !(oCaps && Array.isArray(oCaps.noValueOperators) && oCaps.noValueOperators.indexOf(sOperator) !== -1);
    },
    isListOperator: function (oCaps, sOperator) {
      return !!(oCaps && Array.isArray(oCaps.listValueOperators) && oCaps.listValueOperators.indexOf(sOperator) !== -1);
    },
    isNumericOperator: function (oCaps, sOperator) {
      return !!(oCaps && Array.isArray(oCaps.numericOperators) && oCaps.numericOperators.indexOf(sOperator) !== -1);
    },
    modeText: function (oBundle, sMode) {
      return sMode ? text(oBundle, "mode_" + sMode) : "";
    },
    valueToLines: function (oCaps, sOperator, sValue) {
      if (!this.isListOperator(oCaps, sOperator)) { return sValue == null ? "" : String(sValue); }
      // … corpo atual de IN_LIST inalterado …
    },
    linesToValue: function (oCaps, sOperator, sLines) {
      if (!this.usesValue(oCaps, sOperator)) { return null; }
      if (!this.isListOperator(oCaps, sOperator)) {
        return sLines == null || sLines === "" ? null : String(sLines);
      }
      // … corpo atual da lista inalterado …
    },
    /** "Alta (regra) · avisar (aqui) · 30 min (regra) · chave actorId, category (aqui)" */
    policyText: function (oBundle, oPolicy) {
      var p = oPolicy || {};
      var src = function (s) { return " (" + text(oBundle, "policySource_" + s) + ")"; };
      var aKeys = p.suppressionKeyFields || [];
      return [
        this.criticalityText(oBundle, p.criticality) + src(p.criticalitySource),
        text(oBundle, p.notify ? "policyNotifyOn" : "policyNotifyOff") + src(p.notifySource),
        text(oBundle, "policyCooldown", [String(p.cooldownMinutes)]) + src(p.cooldownMinutesSource),
        (aKeys.length ? text(oBundle, "policyKey", [aKeys.join(", ")]) : text(oBundle, "policyKeyNone")) + src(p.suppressionKeyFieldsSource)
      ].join(" · ");
    },
```

### 4.3 `controller/RulesList.controller.js`

- Dependências: acrescentar `"ctx-rules/shared/rule-summary"` e `"ctx-rules/shared/rule-policy"` ao fim do array e `RuleSummary, RulePolicy` ao fim da fábrica.
- `onInit`: `this._caps = null;` e `backend.capabilities().then(function (o) { that._caps = o; }, function (oErr) { that.showError(oErr); });`; **remover** a chamada `this._fillFilterSelects();` (`:49`) e o método inteiro **com o seu JSDoc** (`:205-237` — do comentário `/**` ao `},` de fecho, parando **antes** de `onFilterChange` em `:239`; o cabeçalho de seção `// ══ Filtros ══` de `:203` fica) — os itens dos filtros passam ao XML; acrescentar `this._fillConnectorTypeFilter();` (novo: item vazio já está no XML; `backend.callFunction("listSystemTypes")` → `formatter.connectorTypeOptions` → `addItem` em `selFilterConnectorType`, reconciliando por chave; falha → `showError`, sem impedir a lista).
- `_load`: `backend.soft("Sources?$select=ID,connectorType,enabled")`; após `that._rules.setData(that._enrich(...))`, chamar `that._describe(that._rules.getData())` antes de `_applyFilters()`.
- `_enrich`: além de `mSourceTypes`, montar `mEnabledSourceTypes` (tipos com ao menos uma fonte `enabled !== false`) e `bAnyEnabledSource`. Substituir `:133` por:

```js
        r._condition = that.i18n("summaryPending");
        r._mode = "";
        r._modeText = "";
        r._referencedFields = [];
        r._notifyText = r.notify === false ? that.i18n("no") : that.i18n("yes");
        var aKeys = RulePolicy.parseKeyFields(r.suppressionKeyFields) || [];
        r._suppressionText = aKeys.length
          ? that.i18n("suppressionByAttributes", [String(aKeys.length)])
          : that.i18n("suppressionByRule");
        r._searchText = that._searchTextOf(r);
```

  Na cadeia de avaliação, **entre** o ramo "sem fonte deste tipo" e o ramo `aLive.length === 0`, o degrau novo (DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01, PLAN §3.7):

```js
        } else if (bSourcesKnown && aSources.length > 0 && !bAnyUntypedSource
                   && (r.connectorType ? !mEnabledSourceTypes[r.connectorType] : !bAnyEnabledSource)) {
          // Há fonte compatível, e nenhuma LIGADA: a varredura não abre fonte
          // desligada, então "Avaliando" seria mentira e "sem fonte" também.
          r._evaluating = false;
          r._evaluationText = that.i18n("evalNoEnabledSource");
          r._evaluationState = "Warning";
          r._evaluationIcon = "sap-icon://alert";
          r._evaluationTooltip = that.i18n("evalNoEnabledSourceTooltip", [r._connectorTypeText || ""]);
```

- Novos métodos: `_searchTextOf(r)` → `[r.name, r.ruleKey, r.description, r._condition, (r._referencedFields || []).join(" ")].join(" ")`; `_describe(aRows)` → `RuleSummary.summarize(aRows, backend.describe, function (oRow, oDesc) { oRow._condition = oDesc && oDesc.summary ? oDesc.summary : that.i18n("summaryUnavailable"); oRow._mode = oDesc ? (oDesc.mode || "") : ""; oRow._modeText = formatter.modeText(oBundle, oRow._mode); oRow._referencedFields = (oDesc && oDesc.referencedFields) || []; oRow._searchText = that._searchTextOf(oRow); }).then(function () { that._rules.refresh(true); that._applyFilters(); })`.
- `_applyFilters` (`:262-292`): o bloco de busca vira **um** filtro `new Filter({ path: "_searchText", operator: FilterOperator.Contains, value1: sQuery, caseSensitive: false })`; acrescentar `selFilterMode` (`_mode` EQ), `selFilterConnectorType` (`connectorType` EQ) e `selFilterNotify` (`notify` EQ `sKey === "true"`). `onClearFilters`: os sete ids no array inline (continua inline — sem `Item`, sem declaração).
- `onCreateRule`: `_new` ganha `usesValue: true, isListOperator: false`; `_fillDefinitionSelects(sOperatorId, sConnectorId)` deixa de preencher criticidade (itens no XML) e preenche operador a partir de `this._caps.v1Operators` (se `this._caps` ainda é null: `backend.capabilities().then(preencher)`; falha → `showError`, o `Select` fica vazio e a criação não passa do obrigatório); `onNewOperatorChange` (novo) → `this._new.setProperty("/usesValue", formatter.usesValue(this._caps, sOp)); this._new.setProperty("/isListOperator", formatter.isListOperator(this._caps, sOp));`.
- `onConfirmCreate`: `formatter.usesValue(this._caps, oData.operator)`; a checagem `:486` vira `if (!(this._caps && this._caps.v1Operators.indexOf(oData.operator) !== -1))`; a checagem `:490` vira `if (!oData.criticality)` (mesma `fieldError`); `:501` → `formatter.linesToValue(this._caps, oData.operator, oData.valueLines)`; `taNewValueList`/`inpNewValue` escolhidos por `oData.isListOperator`.

### 4.4 `view/RulesList.view.xml`

- Filtros: `selFilterCriticality` (`:60-63`) ganha `<core:Item key="" text="{i18n>filterAll}" />` + `CRITICAL`/`HIGH`/`MEDIUM`/`LOW` com `{i18n>criticality_<KEY>}`; `selFilterOrigin` → `""` + `USER`/`PACK`/`AI` (`{i18n>origin_<KEY>}`); `selFilterState` → `""`/`true`/`false` (`stateEnabled`/`stateDisabled`); `selFilterEvaluation` → `""`/`yes`/`no` (`evalFilterYes`/`evalFilterNo`); novos `VBox`+`Label`+`Select` na mesma `HBox`: `selFilterMode` (`""`, `v1`, `tree`, `aggregate` com `{i18n>mode_<key>}`), `selFilterConnectorType` (só `""`; o resto por JS), `selFilterNotify` (`""`/`true`/`false` com `yes`/`no`). Todos `change=".onFilterChange"`, `width="12rem"`, `forceSelection="false"` **não** — mantêm o default (o item vazio é o primeiro, como hoje).
- Colunas (`:210-246`): após `colCondition` (sortKey → `_condition`), `colMode` (sortKey `_mode`, `minScreenWidth="Tablet"`); após `colOrigin`, `colNotify` (sortKey `notify`, Desktop) e `colSuppression` (sortKey `_suppressionText`, Desktop); larguras: name 18%, condition 22%, mode 8%, criticality 9%, connectorType 8%, origin 7%, notify 6%, suppression 8%, state 7%, evaluation 12%, version 6%. Células na **mesma** ordem: `_condition`, `_modeText` (`Text`), …, `_notifyText`, `_suppressionText`.
- `filterSearchPlaceholder` passa a descrever o alcance real (chave editada nos dois bundles).

### 4.5 `view/fragments/CreateRuleDialog.fragment.xml`

- `selNewOperator` (`:53`): `change=".onNewOperatorChange"`.
- `:61` → `visible="{new>/usesValue}"`; `:66` → `visible="{= ${new>/usesValue} &amp;&amp; !${new>/isListOperator} }"`; `:67` → `visible="{new>/isListOperator}"`.
- `selNewCriticality` (`:80`): quatro `<core:Item>` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) com `{i18n>criticality_<KEY>}`.

### 4.6 `controller/RuleObjectPage.controller.js`

- Dependências: `"ctx-rules/shared/rule-summary"`, `"ctx-rules/shared/rule-policy"` (fim do array e da fábrica).
- `onInit`: `this._caps = null;`; `_emptyPageState` ganha `capsReady: false, capsFailed: false`; `backend.capabilities().then(function (o) { that._caps = o; that._page.setProperty("/capsReady", true); that._fillOperatorSelect(); that._recomputeEditability(); }, function (oErr) { that._page.setProperty("/capsFailed", true); that.showError(oErr); });`. `_fillSelects` (`:133-148`) passa a só chamar `this._fillConnectorTypes()`; `_fillOperatorSelect` (novo) preenche `selOperator` de `this._caps.v1Operators` uma única vez (guarda por `getItems().length`); os itens de `selCriticality` vão para o XML (4.7).
- `_recomputeEditability` (`:612`): `canEditContent` ganha `&& this._page.getProperty("/capsReady")`.
- `_apply`: `:320` → `formatter.valueToLines(this._caps, r.operator, r.value)`; `:321` → `r._condition = this.i18n("summaryPending"); r._mode = "";`; após `this._original = …`: `this._describeRule();` (novo: `RuleSummary.summarize([this._rule.getData()], backend.describe, function (oRow, oDesc) { var sTexto = oDesc && oDesc.summary ? oDesc.summary : that.i18n("summaryUnavailable"); that._rule.setProperty("/_condition", sTexto); that._rule.setProperty("/_mode", oDesc ? (oDesc.mode || "") : ""); if (that._original) { that._original._condition = sTexto; } })`); `:347` → `o._summary = that.i18n("summaryPending");` e, após `this._versions.setData(aRows)`, `RuleSummary.summarize(aRows, backend.describe, function (oRow, oDesc) { oRow._summary = oDesc && oDesc.summary ? oDesc.summary : that.i18n("summaryUnavailable"); }).then(function () { that._versions.refresh(true); })`; `:469-470` → `formatter.usesValue(this._caps, r.operator)` e `formatter.isListOperator(this._caps, r.operator)`.
- Fonte desligada na página: junto de `bTypeHasNoSource`/`bTypeSourceUnknown`, calcular `bNoEnabledSource = bSourcesKnown && aSources.length > 0 && !bUntypedSource && (sTypeInEngine ? (bMatchingSource && !aSources.some(function (s) { return s.connectorType === sTypeInEngine && s.enabled !== false; })) : !aSources.some(function (s) { return s.enabled !== false; }))`; a leitura de `Sources` em `_load` passa a `$select=ID,connectorType,enabled`; na cadeia de efeito por matriz, **após** o ramo `bTypeHasNoSource`, o ramo `else if (bNoEnabledSource) { o._effectText = that.i18n("effectNoEnabledSource"); o._effectState = "Warning"; o._effectTooltip = that.i18n("effectNoEnabledSourceTooltip", [sTypeInEngineText || ""]); }` (não conta em `iLive`); a coluna nova de política, no mesmo laço: `o._policyText = formatter.policyText(oBundle, RulePolicy.effective(r, b));` (RF-RUL-11).
- `_applyEvaluationSummary` passa a receber **um objeto** `oDiag = { known, published, links, live, stale, typeHasNoSource, typeText, typeSourceUnknown, noEnabledSource }` (parâmetro posicional novo no fim seria o defeito silencioso que a bancada não veria); os dois chamadores internos e os dois da bancada (TC-RUL-AFN-3) mudam na mesma edição; o ramo novo entra **após** o de `typeHasNoSource && stale === 0`: `else if (oDiag.noEnabledSource && oDiag.stale === 0) { evalDormant / Warning / alert / evalExplainNoEnabledSource [typeText] / Warning }`.
- `onCancelEdit` (`:634-635`) e `onOperatorChange` (`:647-648`): `formatter.usesValue(this._caps, …)` e `formatter.isListOperator(this._caps, …)`.
- `onSave`: `:669` → `formatter.usesValue(this._caps, oRule.operator)`; `:680` → `if (!(this._caps && this._caps.v1Operators.indexOf(oRule.operator) !== -1))`; `:684` → `if (!oRule.criticality)`; `:689` → `formatter.linesToValue(this._caps, oRule.operator, oRule._valueLines)`; o `fieldError` do valor usa `formatter.isListOperator(this._caps, oRule.operator)` para escolher o controle.
- `onOpenPublish` (`:771-781`): `var sCond = this._rule.getProperty("/_condition") || ""; var sCrit = formatter.criticalityText(oBundle, this._rule.getProperty("/criticality")); summary: sCond ? sCond + " · " + sCrit : sCrit` (B19).
- `onRunDryRun` (`:934`): `formatter.linesToValue(this._caps, oRule.operator, oRule._valueLines)`.

### 4.7 Views da página

- `view/RuleObjectPage.view.xml`: `selCriticality` (`:261-265`) ganha os quatro `<core:Item>` (`LOW`…`CRITICAL`, `{i18n>criticality_<KEY>}`); na tabela `tblMatrices`, após `:420` a coluna `<Column minScreenWidth="Desktop" demandPopin="true"><Text text="{i18n>colPolicy}" /></Column>` e, após a célula de `_effectText` (`:435-438`), `<Text text="{matrices>_policyText}" wrapping="true" />`; `MessageStrip` nova logo abaixo de `msgUnpublished` (`:151-157`): `id="msgCapsUnavailable" text="{i18n>msgCapsUnavailable}" type="Warning" visible="{page>/capsFailed}"`.
- `view/fragments/DryRunSection.fragment.xml:121`: `enabled="{app>/canManage}"` → `visible="{app>/canManage}"` (P6; TC-E3-28).

### 4.8 Bundles (`i18n.properties` e `i18n_en.properties`, por script Node em arquivo — Diretiva 12)

Sob `# ── Registry fechado: comparações` (`:228`) e `# ── Registry fechado: criticidade` (`:230`), e num bloco novo `# ── E3a: modo, política, supressão e fonte desligada`:

| Chave | pt | en |
|---|---|---|
| `operator_EQ` / `NE` / `CONTAINS` / `NOT_CONTAINS` / `IN_LIST` / `IS_SET` | é igual a / é diferente de / contém / não contém / está na lista / está preenchido | equals / differs from / contains / does not contain / is in list / is set |
| `operator_eq` / `neq` / `in` / `notIn` / `contains` / `notContains` / `regex` / `notRegex` / `startsWith` / `endsWith` / `exists` / `gt` / `gte` / `lt` / `lte` | é igual a / é diferente de / está em / não está em / contém / não contém / casa o padrão / não casa o padrão / começa com / termina com / existe / maior que / maior ou igual a / menor que / menor ou igual a | equals / differs from / in / not in / contains / does not contain / matches pattern / does not match pattern / starts with / ends with / exists / greater than / greater or equal to / less than / less or equal to |
| `criticality_CRITICAL` / `HIGH` / `MEDIUM` / `LOW` | Crítica / Alta / Média / Baixa | Critical / High / Medium / Low |
| `mode_v1` / `mode_tree` / `mode_aggregate` | Simples / Composta / Agregação | Simple / Composite / Aggregation |
| `colMode` / `colNotify` / `colSuppression` / `colPolicy` | Modo / Aviso / Supressão / Política efetiva | Mode / Alert / Suppression / Effective policy |
| `filterMode` / `filterConnectorType` / `filterNotify` | Modo / Fonte / Aviso | Mode / Source / Alert |
| `filterSearchPlaceholder` (editar) | Nome, chave, descrição, condição ou atributo | Name, key, description, condition or attribute |
| `summaryPending` / `summaryUnavailable` | … / Resumo indisponível | … / Summary unavailable |
| `suppressionByRule` / `suppressionByAttributes` | Por regra / Por {0} atributo(s) | Per rule / By {0} attribute(s) |
| `evalNoEnabledSource` | Fonte desligada | Source switched off |
| `evalNoEnabledSourceTooltip` | Há fonte compatível ({0}), mas nenhuma está ligada. A varredura não abre fonte desligada; ligue-a em Fontes. | There is a compatible source ({0}), but none is switched on. Scans skip switched-off sources; switch one on in Sources. |
| `evalExplainNoEnabledSource` | Existe fonte compatível ({0}), mas todas estão desligadas. A varredura não abre fonte desligada, então esta regra não avalia nada até uma delas ser ligada em Fontes. | A compatible source ({0}) exists, but all are switched off. Scans skip switched-off sources, so this rule evaluates nothing until one is switched on in Sources. |
| `effectNoEnabledSource` / `effectNoEnabledSourceTooltip` | Fonte desligada / As fontes do tipo {0} estão desligadas: a varredura não as abre. | Source switched off / Sources of type {0} are switched off: scans do not open them. |
| `policySource_override` / `_rule` / `_default` | aqui / regra / padrão | here / rule / default |
| `policyCooldown` / `policyNotifyOn` / `policyNotifyOff` / `policyKey` / `policyKeyNone` | {0} min / avisar / sem aviso / chave {0} / sem chave por atributos | {0} min / alert / no alert / key {0} / no attribute key |
| `msgCapsUnavailable` | Não foi possível ler as capacidades do motor. A definição fica em leitura até a próxima recarga. | The engine capabilities could not be read. The definition stays read-only until the next reload. |

### 4.9 Bancada — dublês (na mesma edição)

Em `tools/test-verbos-runtime.js`, bloco `ctx-rules`: a constante `CAPS` (fixture com `v1Operators`, `treeOperators`, `valueFieldOperators`, `noValueOperators: ["IS_SET", "exists"]`, `listValueOperators: ["IN_LIST", "in", "notIn"]`, `numericOperators: ["gt", "gte", "lt", "lte"]`, `maxDepth: 8`, `maxNodes: 100`) e `DESCRICAO_V1` (`{ valid: true, mode: "v1", errorPath: "", errorDetail: "", summary: "eventType é igual a 'x'", referencedFields: ["eventType"] }`); em `moduloRegras` (`:7662-7684`): o backend-dublê padrão ganha `describe: function () { return Promise.resolve(DESCRICAO_V1); }, capabilities: function () { return Promise.resolve(CAPS); }, attributes: function () { return Promise.resolve([]); }`, e o mapa de stubs ganha `"ctx-rules/shared/rule-summary": instanciar(path.join(ROOT, "apps", "shared", "rule-summary.js"), {}, { location: { href: "" } }, { log() {}, warn() {}, error() {} })` e o mesmo para `rule-policy`; os `espiao` de TC-RUL-AFN-5 e TC-AJ-SHM-30 ganham os três métodos; TC-RUL-AFN-3 passa a chamar `_applyEvaluationSummary` com o objeto (`{ known: true, published: true, links: 1, live: 1, stale: 0, typeHasNoSource: true, typeText: "AUDITLOG — Audit Log", typeSourceUnknown: false, noEnabledSource: false }` e o controle com `typeHasNoSource: false`); o `alvo` de TC-RUL-AFN-5 ganha `_caps: CAPS`; os `alvo` de TC-RUL-AFN-4 e TC-AJ-SHM-22 ganham `_caps: CAPS` e `i18n` já devolve a chave (o `summaryPending` vira a própria chave — asserção nenhuma depende dele).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "OPERATORS" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 0; `grep -c "CRITICALITIES" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 0; `grep -c "ORIGINS" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 0; `grep -c "conditionText" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 0; `grep -c "function (oCaps" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 5; `grep -c "policyText: function" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/formatter.js` → 1 (TC-E3-19)
- [ ] `grep -c "capabilities: function" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js` → 1; `grep -c "attributes: function" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js` → 1; `grep -c "describe: function" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js` → 1
- [ ] `grep -c "formatter.OPERATORS" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 0; `grep -c "formatter.CRITICALITIES" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 0; `grep -c "_fillFilterSelects" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 0; `grep -c "_searchText" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 4; `grep -c "evalNoEnabledSource" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 2; `grep -c "RuleSummary.summarize" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 1; `grep -c "Sources?\$select=ID,connectorType,enabled" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 1
- [ ] `grep -c "formatter.OPERATORS" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 0; `grep -c "formatter.CRITICALITIES" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 0; `grep -c "formatter.conditionText" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 0; `grep -c "formatter.definitionSummary" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 0; `grep -c "RuleSummary.summarize" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 2; `grep -c "RulePolicy.effective" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 1; `grep -c "effectNoEnabledSource" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 2; `grep -c "_applyEvaluationSummary: function (oDiag)" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → 1
- [ ] `grep -c 'id="selFilterMode"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1; `grep -c 'id="selFilterConnectorType"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1; `grep -c 'id="selFilterNotify"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1; `grep -c 'core:Item key="CRITICAL"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1; `grep -c 'id="colMode"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1; `grep -c 'id="colSuppression"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RulesList.view.xml` → 1
- [ ] `grep -c "onNewOperatorChange" ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` → 2 (o `change=` do Select e a menção no comentário que explica de onde vem a forma do campo); `grep -c "'IS_SET'" ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` → 0; `grep -c "'IN_LIST'" ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` → 0; `grep -c 'core:Item key="CRITICAL"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` → 1
- [ ] `grep -c 'core:Item key="CRITICAL"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` → 1; `grep -c "colPolicy" ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` → 1; `grep -c "_policyText" ../mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` → 1; `grep -c 'enabled="{app>/canManage}"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml` → 0; `grep -c 'visible="{app>/canManage}"' ../mav-context-engine-shell/apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml` → 1 (TC-E3-28)
- [ ] `grep -c "^criticality_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties` → 4; `grep -c "^operator_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties` → 21; `grep -c "^mode_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties` → 3; `grep -c "^policySource_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties` → 3; `grep -c "^criticality_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n_en.properties` → 4; `grep -c "^operator_" ../mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n_en.properties` → 21
- [ ] `grep -c "describe: function" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → 3 (dublê padrão e os dois `espiao`); `grep -c "ctx-rules/shared/rule-summary" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → 1
- [ ] **(shell)** `node tools/check-registros-servidos.js` → `OK` (sumário com `0 REGISTRO-DA-TELA`) — TC-E3-30; `node tools/check-i18n.js` → `OK`; `node tools/check-view-integrity.js` → `OK`; `node tools/check-ux.js` → `OK`; `node tools/check-modelo-sem-leitor.js` → `OK`; `node tools/check-amd-unused.js` → `OK`; `node tools/check-membros-sem-uso.js` → `OK`; `node tools/check-deps.js` → `OK`; `node tools/check-ancoras.js` → **sem problema NOVO**: hoje ele acusa 2 linhas de `docs/qualidade-ui.md` alheias a esta entrega (ETAPA 0.5 (ii)); a validação é "os 2 mesmos problemas, nenhum a mais", e a segunda delas cita `RuleObjectPage.view.xml:403`, linha que esta etapa desloca — corrigir a âncora da norma é pré-requisito do operador, registrado na tabela de findings

**Runtime:**

- [ ] **(shell)** `node tools/test-verbos-runtime.js` → `OK — nenhum caso falhou (N = soma das parcelas, piso 200)` com o **mesmo N** da linha de base da ETAPA 0.5 — os casos existentes do bloco `ctx-rules` continuam verdes com os dublês novos
- [ ] A prova de consumo é `grep -c "RulePolicy.parseKeyFields" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → 1 (caminho com o prefixo do shell, Diretiva 8 — sem ele `check-prompt-validacoes --prompt` devolve "não foi possível executar" e a Validação da ETAPA 7 nunca fecha)

**Após concluir:** documentar findings.

---

## ETAPA 5 — Bancada: casos TC-E3 e prova por mutação (Complexidade: Média)

**Arquivos (shell):** `tools/test-verbos-runtime.js` (casos novos, inseridos imediatamente **antes** de `const iCasosRules = casos - iCasosAntesRules;`, para contarem em `iCasosRules`); leitura dos arquivos de produção das ETAPAs 1–4 para as mutações.

### 5.1 `moduloLista(oBackendStub)`

Ao lado de `moduloRegras`: instancia `apps/ctx-rules/webapp/controller/RulesList.controller.js` com dublês por nome: `./BaseController` (`extend` devolve os métodos), `sap/ui/model/json/JSONModel` (`ModeloCaminho`), `sap/ui/model/Filter` e `sap/ui/model/Sorter` (construtores que guardam os argumentos), `sap/ui/model/FilterOperator` (`{ Contains: "Contains", EQ: "EQ" }`), `sap/ui/core/Item` (`function (m) { this.m = m; }`), `sap/m/ViewSettingsDialog` e `sap/m/ViewSettingsItem` (construtores vazios), `../model/backend` (o dublê recebido, com `describe/capabilities/attributes`), `../model/formatter` (real, como em `moduloRegras`), `ctx-rules/shared/rule-summary` e `ctx-rules/shared/rule-policy` (reais).

### 5.2 Casos

| Caso | O que prova |
|---|---|
| `TC-E3-02 lista: condição SERVIDA, modo e busca por atributo em regra de árvore` | `_enrich` de três regras (v1, árvore, agregação) com `describe` dublê devolvendo `mode`/`summary`/`referencedFields` por definição; após `_describe` + `drenar(8)`: as três têm `_condition` igual ao `summary` servido, `_modeText` igual a `mode_<mode>`, e `_searchText` da regra em árvore contém o atributo `objectTypeNorm` que só existe em `referencedFields`; a chave enviada a `describe` pela regra v1 é `{"field":"eventType","operator":"EQ","value":"x"}` |
| `TC-E3-09 publicar mostra o resumo servido, sem separador solto` | `onOpenPublish` com `_condition` servida → `publish>/summary` = `"<resumo> · criticality_MEDIUM"`; com `_condition` vazia → `"criticality_MEDIUM"` sem `" · "` |
| `TC-E3-18a lista: única fonte do tipo DESLIGADA não sai como 'Avaliando'` | regra `AUDITLOG` publicada, vínculo em matriz publicada e ativa, `Sources` = `[{ connectorType: "AUDITLOG", enabled: false }]` → `_evaluationText === "evalNoEnabledSource"` e `_evaluating === false`; controle: a mesma fonte com `enabled: true` → `evalActive(1)`; regra **sem** tipo com todas as fontes desligadas → `evalNoEnabledSource`; regra sem tipo com uma fonte ligada → `evalActive(1)` |
| `TC-E3-18b página: fonte desligada explica o efeito e o resumo` | `_apply` (molde TC-RUL-AFN-4) com a única fonte do tipo publicado `enabled: false` → linha da matriz `effectNoEnabledSource`, resumo `evalDormant` com explicação `evalExplainNoEnabledSource(...)`; controle com `enabled: true` → `effectEvaluating` e `Success` |
| `TC-E3-34 criação: a forma do valor vem das capacidades servidas` | `onNewOperatorChange` com `_caps = CAPS`: `IS_SET` → `usesValue false`; `IN_LIST` → `isListOperator true`; `EQ` → `true/false`; com `_caps = null` → `usesValue true` e `isListOperator false` (o campo nunca some por engano) |
| `TC-E3-35 vínculo mostra a política efetiva com origem` | `_apply` com vínculo `criticalityOverride: "HIGH"` e `suppressionKeyFieldsOverride: '["actorId"]'` sobre regra `MEDIUM`/`notify true`/`60`/sem chave → `_policyText` começa com `criticality_HIGH (policySource_override)` e contém `policyKey(actorId) (policySource_override)` e `policyCooldown(60) (policySource_rule)` |

### 5.3 Prova por mutação — **6 mutações, M-E3A-1..6, cada uma revertida por hash antes da seguinte**

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-E3A-1 | `srv/lib/rule-evaluator.js`: `noValueOperators` sem `'exists'` (`...NO_VALUE_OPS` removido da projeção) | TC-CTD-7 (TC-E3-01), `node test/lib/test-rule-contrato.js` |
| M-E3A-2 | `apps/shared/rule-policy.js`: `'[]'` tratado como herdar (`parseKeyFields` devolve `null` para array vazio) | TC-E3-29, `node tools/test-rule-policy.js` |
| M-E3A-3 | `apps/shared/rule-summary.js`: sem memo (`mCache[sKey]` nunca lido) | TC-E3-33, `node tools/test-rule-summary.js` |
| M-E3A-4 | `RulesList.controller.js`: o degrau de fonte desligada removido da cadeia | TC-E3-18a, `node tools/test-verbos-runtime.js` |
| M-E3A-5 | `RulesList.controller.js`: `_searchTextOf` sem `_condition` e sem `_referencedFields` | TC-E3-02, `node tools/test-verbos-runtime.js` |
| M-E3A-6 | `tools/check-registros-servidos.js`: R1 desligada (regex de maiúsculas trocada por `^$`) | TC-E3-30 — o self-test da própria guarda reprova no caso 1 e `executar()` sai 1 antes de varrer |

TC-E3-33 é o caso de memo de `tools/test-rule-summary.js` (ETAPA 2); TC-E3-29 é o de `'[]'` de `tools/test-rule-policy.js`.

Procedimento por mutação: `sha256sum` do arquivo antes; aplicar; rodar a suíte nomeada; anotar `FAIL: <caso>` e exit ≠ 0; restaurar; `sha256sum` igual ao original — conferir a reversão por **texto**, e abortar a bateria se a base não estiver verde antes de mutar (é assim que a prova por mutação deixa de se auto-aprovar).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c 'caso("TC-E3-' ../mav-context-engine-shell/tools/test-verbos-runtime.js` → 5 (TC-E3-02, 09, 18a, 34 e 35; o TC-E3-18b da página foi absorvido pelo 18a, que já exercita a cadeia com e sem fonte ligada e o caso da regra sem tipo); `grep -c "function moduloLista" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → 1
- [ ] `sha256sum` dos seis arquivos mutados igual ao medido antes da 5.3; `grep -rc "MUTACAO M-E3A" srv/ ../mav-context-engine-shell/apps/ ../mav-context-engine-shell/tools/` → 0 em todos

**Runtime:**

- [ ] **(shell)** `node tools/test-verbos-runtime.js` → `OK — nenhum caso falhou (N = soma das parcelas, piso 200)` com N = linha de base + 6
- [ ] Cada M-E3A-1..6 produz exit ≠ 0 nomeando o caso da tabela; tabela de desfechos (mutação, arquivo, caso que caiu, exit, sha revertido) preenchida nesta seção

**Após concluir:** documentar findings.

---

## ETAPA 6 — Validação consolidada, deploy DEV do backend e a porta de runtime do shell (Complexidade: Média)

**Arquivos:** somente execução; `scripts/probe-politicas-runtime.js` (elo novo `caps`).

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] Backend: `npm test` → sem regressão vs baseline; anotar `N suítes, P pass, 0 fail`; `npm run lint` → exit 0; `npm run lint:docs` → exit 0; `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.
- [ ] Backend, build e deploy conforme `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §3 (a mesma receita da E2, sem DDL desta vez): `npm run build` (inclui `scripts/check-build-resources.js`), `mbt build` (binário **global**), `cf deploy mta_archives/mav-context-engine_1.0.0.mtar`, depois `cf restart` do `srv` e do worker.
- [ ] Sonda no droplet: acrescentar a `scripts/probe-politicas-runtime.js` o elo `caps` — `GET /main/ruleDslCapabilities()` pela mesma porta in-process do molde (`srv/csn.json`, auth `mocked`, usuário `leitor`, `PROBE_TENANT=<tenant>`) — e rodar via `cf ssh mav-ctx-srv`. Output esperado: linha `caps: noValueOperators=IS_SET,exists listValueOperators=IN_LIST,in,notIn numericOperators=gt,gte,lt,lte` e os oito elos da E2 ainda `OK`.
- [ ] **(shell)** `npm run lint > lint-e3a.log 2>&1; echo $?` → todas as guardas e bancadas **verdes até `check-fe-routing`**; `check-dist` acusa **só** `dist/ DEFASADO` (nos 9 apps: a sincronização de `apps/shared/` renovou `webapp/shared/` de todos) — é o estado esperado enquanto o build for do operador (Diretiva 8). Qualquer outra acusação é regressão desta entrega.
- [ ] **(shell)** Registrar na tabela de findings `DT-VALIDATION-RUNTIME-PENDING-E3A-01` com os três campos: (1) comandos — `npm run build > build.log 2>&1; echo $?` (na raiz do shell) e `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar`, depois `node tools/check-dist.js`; (2) output esperado — `npm run build` exit 0 e `check-dist` `OK — cadeia webapp/ → dist/ → .mtar em ordem`; no navegador, standalone **e** Work Zone, o roteiro dos elos 1 e 8 do PLAN §5.2 reduzido ao que esta entrega entrega: rede com `ruleDslCapabilities()` e `listRuleAttributes()` uma vez por sessão e `describeRuleDefinition` uma vez por definição distinta; a lista do DEV com **0** células vazias na coluna Condição (eram 35 de 41), a coluna Modo preenchida, a busca por `objectTypeNorm` devolvendo as regras em árvore que o referenciam (0 hoje), "Média"/"Alta" no lugar de `criticality_*`; desligar a única fonte `AUDITLOG` no `ctx-sources` → lista e página mostram "Fonte desligada", nunca "Avaliando"; religar → "Avaliando em N"; a página de uma regra vinculada mostra a coluna Política efetiva com a origem entre parênteses; (3) bloqueador — build e deploy do shell são atos do operador (`docs/new-app-guide.md` §10.4). O PROMPT **não é arquivado** com ela aberta.

---

## ETAPA 7 — Revisão adversarial da entrega (Complexidade: Média)

**Arquivos:** leitura de tudo que as ETAPAs 1–6 tocaram; escrita só na tabela de findings e, quando a correção for ordinária, no arquivo apontado.

Percorrer, com as suítes verdes, as classes do [REVIEW_GUIDE §3](../process/REVIEW_GUIDE.md) sobre o diff desta entrega: prosa que afirma mais que o código (D1 — cabeçalhos do `formatter.js`, da guarda e dos módulos compartilhados); grep de validação com o sinal errado (D5 — cada `grep -c` deste PROMPT rodado contra o código como ficou); guarda nova auditando o estado errado (a guarda passa a acusar? rodar `check-registros-servidos` numa cópia com `var TIPOS = ["AUDITLOG", "CF_EVENTS"]` num controller do `ctx-matrices` — tem de acusar); asserção tautológica (TC-E3-18a sem o controle negativo seria uma); mutante equivalente (a tabela 5.3); número sem script; regra reenunciada sem sede (`lint:regra-uma-sede`); âncora numérica em comentário do shell (`check-ancoras`).

### Validação da Etapa 7

- [ ] Tabela de findings com ≥ 1 linha `F7-*` (listar as classes percorridas e o que cada uma leu; "nenhum achado" sem o comando que o mediu não é aceito)
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` → sem problemas
- [ ] `npm test` → 0 falhas após as correções ordinárias; **(shell)** `node tools/test-verbos-runtime.js` → 0 falhas

**Runtime:** n/a (only static) — a revisão lê; correções re-rodam as validações das etapas de origem.

---

## ETAPA 8 — Sincronização de registries de dívida e estado do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT; o PLAN **fica** em `docs/work/` (irmãos E3b e E3c ainda não executados).

### 8.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona; **(shell)** `grep -rn "PENDENTE-CONSUMIDOR" apps tools` → idem.
- [ ] Símbolo novo desta entrega sem consumidor: comentado com `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha de serventia, ou apagado. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída. As chaves `operator_<op>` do dialeto de árvore têm leitor por composição (`"operator_" +` no `formatter.js`) e o consumidor de tela chega na E3b — não são marcador.

### 8.1 Dívidas resolvidas/atualizadas por este PROMPT

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção **§55 — E3a do motor agnóstico: fundação da autoria completa (PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO)** com o marco de execução (contagens de teste dos dois repositórios, 6 mutações M-E3A-1..6 e o elo `caps` no DEV), o fechamento de **B1, B18 e B19** da auditoria de 2026-09-06 com `arquivo:linha` (resumo servido em `RulesList.controller.js` e `RuleObjectPage.controller.js`; busca por `_searchText`; `onOpenPublish` sem separador solto) e a correção `F0-i18n` (chaves `criticality_*`/`operator_*` repostas).
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:308` (`DT-CTX-AUDITORIA-FRONT-RESIDUO-01`, item `ctx-rules`): retirar `B1`, `B18` e `B19` da lista e do texto, deixando `A4`, `A5`, `B10`, `B11` com a nota "fecham na E3b (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES`)"; `docs/debt/DIVIDAS_PENDENTES.md:42`: a mesma lista.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:509` (`DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01`): a metade (a) — `ctx-rules`, lista e página — fechada nesta entrega com `arquivo:linha` e o caso TC-E3-18; a metade (b) — leitor de `_sourceEnabled` no `ctx-matrices` — fecha na E3c. A DT **continua aberta** nos dois registries.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:356` (`DT-CTX-UI-ENABLED-VS-VISIBLE-01`): a linha do `ctx-rules` passa a "0 ligações de `enabled` a papel (E3a); as cinco a `page>/canEdit*` são estado de edição, não papel"; a DT continua aberta para os outros apps.

### 8.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Nenhuma prevista. Se a execução criar alguma: CONSOLIDADA em seção dedicada + linha na PENDENTES, no mesmo ato. `DT-VALIDATION-RUNTIME-PENDING-E3A-01` vive na tabela de findings deste PROMPT (é a porta de runtime do shell, não uma dívida de produto).

### 8.3 Estado do par

- [ ] Com as três portas atravessadas **no backend** e a porta do shell pendente por regra do repositório: nota no cabeçalho deste PROMPT — `**Status (AAAA-MM-DD):** parcial — build/deploy do shell e roteiro em navegador pelo operador (DT-VALIDATION-RUNTIME-PENDING-E3A-01). Move para done/ após o operador registrar aqui o output observado.` O PLAN fica em `docs/work/` (PLAN compartilhado por três irmãos).
- [ ] Quando o operador registrar o output: mover **só** este PROMPT para `docs/work/done/`, atualizar links cruzados (`grep -rln "work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO" docs/ | grep -v "/done/"` → 0), `npm run gen:index`, `npm run lint:docs` → exit 0.

### Validação da Etapa 8

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E3a)" db/ srv/ mtx/ apps/ tools/` → **0**; **(shell)** `grep -rn "PENDENTE-CONSUMIDOR(E3a)" apps tools` → **0**
- [ ] `grep -c "REGRAS_AUTORIA_COMPLETA_FUNDACAO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -c "B18" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0; `grep -c "DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01" docs/debt/DIVIDAS_PENDENTES.md` → 1 (continua aberta)
- [ ] `grep -n "^\*\*Status" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` → a nota de parcial presente enquanto a DT pendente estiver aberta; `ls docs/work/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md` → presente (fica)
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas nos dois repositórios, baseline; **para** se a cadeia do shell estiver vermelha por causa alheia | Baixa | somente leitura |
| 1 | Backend: sedes `NO_VALUE_OPS`/`LIST_VALUE_OPS`/`NUMERIC_OPS`, projeção, CDS, TC-CTD-7/13 estendidos, API + OpenAPI | Baixa | `srv/lib/rule-evaluator.js`, `srv/service.cds`, `test/lib/test-rule-contrato.js`, `test/integration/test-rule-contrato-service.js`, `docs/api/01_*`, `docs/api/openapi/main.v1.json` |
| 2 | Shell: `rule-policy` e `rule-summary` compartilhados + testes em node + cadeia | Média | `apps/shared/rule-policy.js`, `apps/shared/rule-summary.js`, `tools/test-rule-policy.js`, `tools/test-rule-summary.js`, `package.json` |
| 3 | Shell: guarda `check-registros-servidos` (TC-MRA-21) + cadeia + guia; vermelha até a ETAPA 4 | Média | `tools/check-registros-servidos.js`, `package.json`, `docs/new-app-guide.md` |
| 4 | `ctx-rules`: porta, formatter sem registries, lista (colunas, filtros, busca, fonte desligada), criação, página (resumo servido, política efetiva, fonte desligada, publicação), views, bundles, dublês da bancada | Alta | `apps/ctx-rules/webapp/**`, `tools/test-verbos-runtime.js` |
| 5 | Bancada: TC-E3-02/09/18a/18b/34/35 + mutações M-E3A-1..6 | Média | `tools/test-verbos-runtime.js` |
| 6 | Validação consolidada, deploy DEV do backend, elo `caps` na sonda, `npm run lint` do shell, DT pendente do shell | Média | execução + `scripts/probe-politicas-runtime.js` |
| 7 | Revisão adversarial | Média | tabela de findings |
| 8 | Sync de registries (B1/B18/B19; FONTE-DESLIGADA metade a; ENABLED-VS-VISIBLE) e estado do par (PLAN fica) | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. As ETAPAs 1, 2 e 3 são independentes entre si (a 3 só fica verde depois da 4); a 4 depende da 1 (as capacidades servidas) só em runtime — no DEV, a lista do shell só mostra a forma do valor depois do deploy da ETAPA 6; a 5 depende da 4.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F8-resgate | — | **Alta** | **A causa dos três arquivos sumidos foi diagnosticada e desfeita (2026-09-17).** Eles estavam **íntegros em HEAD**: a deleção era só de working tree, feita às 22:50 de 2026-09-16 — **14 minutos depois** do commit `ad74bc3` (22:36) e **fora** dele. Não foram movidos (o `dist/` ainda tinha as cópias do build anterior, e é por isso que o app no ar seguia funcionando). `git restore` dos três devolveu tudo, e as quatro guardas que reprovavam passaram a sair 0. **Descoberta separada, no mesmo levantamento:** o commit `ad74bc3` apagou, esse sim deliberadamente, **325 arquivos** de `docs/work/anexos/PROMPT_BACKEND_FINDINGS_ANALITICOS/` (5,3 MB) — todos anexos, nenhum código. Por decisão do operador, os **71 de medição** (baselines, registros de falha do HANA, SQL físico e as duas sondas `.cjs`) foram restaurados do commit pai `0c7498c`; os 254 de cópia do droplet ficaram fora | As ETAPAs 3, 4 e 5 estavam bloqueadas por uma deleção acidental, não por decisão | ✅ Destravado |
| F8-ancoras | — | Média | **As duas âncoras de `docs/qualidade-ui.md` eram drift de uma linha**, ambas causadas pelo commit `79b7916`: `IllustratedMessage` está em `Wizard.view.xml:271` (a norma dizia :270) e `noDataText` em `RuleObjectPage.view.xml:404` (dizia :403). Corrigido no texto da norma — é o conserto que a própria guarda prescreve | Último bloqueio da cadeia | ✅ `check-ancoras` OK |
| F0-shell | 0 | Alta | ~~Bloqueio~~ **resolvido por F8-resgate.** Registro do que foi medido: | Três arquivos rastreados deletados sem commit no shell, ainda referenciados por `Copilot.controller.js`, `tools/test-scope-filter.js` e `tools/test-verbos-runtime.js:2087,:2318,:6203`; `check-deps` reprova com 5 problemas e a bancada morre em `:2318` (`Cannot find module …scope-filter.js`), imprimindo `execução incompleta; fecho e piso não alcançados` — **a linha `… = N caso(s).` não existe**, então a linha de base das ETAPAs 4/5 é inobtenível, não apenas vermelha | ETAPAs 3, 4, 5 e 6 sem rede de proteção | ETAPAs 1 e 2 executadas (backend puro + arquivos novos com testes isolados); 3–6 devolvidas ao operador |
| F0-ancoras | 0 | Alta | **Segunda causa de vermelho, não prevista na redação e alheia aos três deletados:** `node tools/check-ancoras.js` reprova com 2 problemas em `docs/qualidade-ui.md:169` (âncora `Wizard.view.xml:270` sem o símbolo `IllustratedMessage`) e `:170` (`ctx-rules/RuleObjectPage.view.xml:403` sem `noDataText`) | `npm run lint` do shell continua ≠ 0 **mesmo depois** de o operador limpar os três arquivos; e a ETAPA 4 desloca justamente a linha 403 que a segunda âncora cita | ETAPA 0.5 reescrita com as duas causas; Validação da ETAPA 4 passa a exigir "nenhum problema NOVO" em vez de `OK` |
| F0-i18n | 0 | Média | `criticality_*` e `operator_*` saíram dos bundles do `ctx-rules` em `53fd4d7` (2026-09-13); confirmado no `HEAD`, não é edição local | Coluna Criticidade e comparação ilegíveis no DEV | ETAPA 4.8 repõe as chaves nos dois bundles (bloqueada com a ETAPA 4) |
| F0-git | 0 | Info | `git blame -L769,775 srv/lib/rule-evaluator.js` → `00000000 (Not Committed Yet)`: E1+E2 no working tree do backend, não na `main` (`DT-GIT-PREREQ-MOTOR-E1`); `git status --short` = 279 linhas | Deploy da ETAPA 6 levaria o working tree | Prosseguir com aviso, como a E2 |
| F0-anc-1 | 0 | Média | **Âncora morta (1/4):** `model/backend.js` — `call: function (sAction, mParams) {` está em **:235**, não :233; `var _token = null;` em **:48**, não :47 (`:47` é `var BASE = AppUrl.odata();`) | Edição por âncora cairia no JSDoc | ETAPA 0.3 corrigida |
| F0-anc-2 | 0 | Alta | **Âncora morta (2/4) com risco de dano:** `RulesList.controller.js` — `_fillFilterSelects` está em **:211**, não :216; e o `sed -n '216,240p'` que o PROMPT mandava usar para ler o bloco começa na 6ª linha do corpo e **ultrapassa o fim da função** (:237), capturando `onFilterChange` (:239) | Remover "o método inteiro (:216-236)" apagaria meio bloco e levaria `onFilterChange` junto | ETAPA 4.3 corrigida para `:205-237` (JSDoc + corpo, parando antes de `onFilterChange`) |
| F0-anc-3 | 0 | Média | **Molde errado:** a Diretiva 1 citava `apps/shared/user-scopes.js:1` como forma do módulo AMD sem dependências, mas a linha real é `sap.ui.define(["./app-url", "./http-lang"], …)`. A forma `sap.ui.define([], function () {` está em `apps/shared/surface.js:1` | Quem "lê o molde antes de escrever" abriria o arquivo errado | Diretiva 1 corrigida para `surface.js:1` |
| F0-anc-4 | 0 | Baixa | **Molde impreciso:** `tools/test-app-url.js` carrega com `new Function("sap", "document", "URL", src)(sap, document, URL)`, não com `new Function("sap", src)` como a ETAPA 2.3 descrevia | Descrição divergente do arquivo citado | ETAPA 2.3 corrigida, com a redução declarada como deliberada |
| F0-val-1 | 0 | Média | **Validação inexecutável:** a prova de consumo da ETAPA 4 usava caminho do shell **sem** o prefixo `../mav-context-engine-shell/`; `check-prompt-validacoes --prompt` já devolvia "não foi possível executar" para ela | A Validação da ETAPA 7 (`sem problemas`) nunca fecharia | Caminho corrigido |
| F0-val-2 | 0 | Baixa | **Número já satisfeito antes da edição:** `grep -c "check('TC-CTD-"` → 7 já hoje | Validação que não discrimina a entrega | Marcada como tal; acrescentados os três greps que discriminam |
| F1-ok | 1 | Info | **ETAPA 1 executada e validada.** Estática: as três sedes declaradas 1× cada, `NO_VALUE_OPS.has(op)` e `LIST_VALUE_OPS.has(op)` 1× cada, `op !== 'exists'` → 0, `module.exports` intacto, CDS com os 3 campos, `gen-openapi --check` OK. Runtime: `node test/lib/test-rule-contrato.js` → `OK — 7 caso(s), nenhum falhou.`; `node test/integration/test-rule-contrato-service.js` → idem; a projeção devolve `IS_SET,exists \| IN_LIST,in,notIn \| gt,gte,lt,lte`; `npm test` → `75 suítes: 74 pass, 0 fail, 1 skip` (igual à baseline), `lint` e `lint:docs` exit 0 | — | — |
| F2-fila | 2 | Média | **Defeito real no teste que eu mesmo escrevi, achado ao rodá-lo.** A primeira versão do caso da fila checava `pendentes.length` **antes** de a primeira microtask rodar: encontrava 0, saía do laço e travava no `await`. O processo terminou **com exit 0 e sem imprimir o fecho** — promessa pendente sem handle ativo encerra o Node em silêncio, o mesmo modo falho que `tools/test-verbos-runtime.js` registra | Um teste que trava sairia "verde" sem ter provado nada | Drenagem reescrita com critério de parada na promessa (não na fila) e teto de 200 voltas; `process.once("beforeExit")` acusa execução incompleta com exit 1. Provado: `summarize` que nunca resolve → `FALHA — execução incompleta`, exit **1** |
| F2-mut | 2 | Info | **Prova por mutação da ETAPA 2** (exit capturado **antes** do pipe, pitfall do README do shell): `CONCORRENCIA 4 → 2` derruba o caso da fila (`2 !== 4`), exit real **1**; `summarize` devolvendo promessa pendente derruba a guarda de fecho, exit real **1**; revertido por `cp` e conferido por `sha256sum` (`84d11ebe…` nas três medições) | — | — |
| F2-ok | 2 | Info | **ETAPA 2 executada e validada.** `node tools/test-rule-policy.js` → `OK — 8 casos`; `node tools/test-rule-summary.js` → `OK — 6 casos`; `check-shared`, `check-membros-sem-uso`, `check-amd-unused`, `check-modelo-sem-leitor` → `OK`; `npx eslint .` do shell → exit 0; `sync-shared` → `23 arquivo(s) × 9 app(s)`; e os dois testes **alcançados dentro da cadeia real** (`npm run check:front` os executa e passa, parando depois em `check-i18n`, a falha alheia) | — | — |
| F3-ok | 3 | Média | **A regra R2 da guarda nasceu larga e foi estreitada na primeira medição.** A primeira redação acusava todo array nomeado de identificadores, e produziu **5 falsos positivos** logo de cara: listas de COLUNA de entidade (`["ID","name","description","active"]` para `$select`; `["name","ruleKey","field",…]` para montar filtro de busca). A tela conhece o nome das colunas que ela mesma projeta — isso não é vocabulário do motor | Guarda que acusa o certo é desligada pela equipe em uma semana (o próprio `tools/lib/guarda.js` diz isso) | R2 passou a exigir **pertinência**: array nomeado **e** usado em `indexOf`/`includes`/`has` no mesmo arquivo. É o que um registry faz; lista de coluna **itera** (`.map`, `.some`) para montar caminho. Self-test foi de 8 para 10 casos, com os dois falsos positivos reais como controle negativo. Resultado: acusa exatamente as 3 linhas do `formatter.js`, zero ruído |
| F4-refresh | 4 | Média | **Dublê de modelo sem `refresh`.** O resumo servido chega depois da renderização e precisa de `refresh(true)` para o binding reenviar. `JSONModelDouble` e os **três** dublês `Modelo` locais dos casos copiam o protótipo método a método, e nenhum tinha `refresh` — a bancada morria com `TypeError` num ponto sem relação com o caso | 242 casos não rodavam | `refresh` acrescentado aos quatro dublês |
| F4-caps | 4 | Média | **Diretiva 11 em ação.** `onSave` passou a exigir `this._caps` (sem capacidades o `Select` de operador está vazio e salvar mandaria operador em branco). `TC-AJ-SHM-26`, que exercita o fluxo de conflito, parava antes do PATCH e falhava com "0 carga(s), esperada 1" | Caso existente reprovando por estado novo, não por regressão | `_caps: CAPS` no alvo do caso, com o motivo ao lado |
| F4-ancora | 4 | Info | **A âncora de `docs/qualidade-ui.md:170` quebrou de novo**, como o finding F0-ancoras previu: as edições na view empurraram `noDataText` de 404 para **422**. A guarda pegou na primeira execução | — | Número corrigido. O padrão se repetirá a cada edição daquele arquivo por qualquer frente; citar por símbolo (sem `:NNN`) resolveria de vez, mas mudar a convenção da norma é decisão do operador |
| F5-ok | 5 | Info | **ETAPA 5 executada.** Cinco casos novos na bancada, no bloco `ctx-rules`: TC-E3-02 (condição servida nos três modos e busca alcançando o atributo da árvore), TC-E3-18a (fonte compatível desligada não sai como "Avaliando", com controle e o caso da regra sem tipo), TC-E3-34 (forma do campo de valor vinda das capacidades, incluindo o default sem capacidades), TC-E3-09 (resumo servido e separador só entre os dois lados) e TC-E3-35 (política efetiva com origem por campo). Bancada: **247 casos**, exit 0 — os 242 da linha de base mais 5 | — | — |
| F5-mutacao | 5 | Info | **Prova por mutação: 6 mutações, todas morreram no caso que nomeiam**, com sha conferido antes e depois de cada uma e a base verde antes da bateria. `M-E3A-7` busca sem condição/atributos → TC-E3-02; `M-E3A-8` degrau da fonte desligada removido → TC-E3-18a; `M-E3A-9` forma do valor por literal → TC-E3-34; `M-E3A-10` separador solto de volta → TC-E3-09; `M-E3A-11` origem sempre "rule" → TC-E3-35; `M-E3A-12` regra R1 da guarda desligada → o self-test dela | — | — |
| F5-invalida | 5 | Média | **Uma mutação nasceu inválida e foi reescrita antes de valer.** `M-E3A-8` casava duas linhas da condição, com indentação, e o trecho não era encontrado: o script relatava "TRECHO NÃO ENCONTRADO" em vez de um falso verde. Mutação que não aplica prova apenas que o arquivo foi tocado — é a terceira forma de auto-aprovação que este portfólio já registrou | A bateria teria 5 provas e uma promessa | Reescrita para casar só a segunda linha da condição, que carrega o critério inteiro. O script foi escrito para **relatar** trecho ausente como falha, e não para seguir em silêncio |
| F7-lista | 7 | **Alta** | **Regressão real, achada na revisão adversarial e corrigida.** `chaveDe` mandava ao servidor o `value` **cru** de um operador de lista. Na coluna, o valor de `IN_LIST` é uma string de JSON; a publicação a converte para array antes de congelar (sede: `srv/lib/rule-definition.js`, `valorDoSnapshot`, cujo próprio comentário chama a string de "JSON escapado dentro de JSON"). Com a string, `describeRuleDefinition` devolve `está em '["a","b"]'`; com o array, `está em ['a', 'b']` | A **mesma** regra apareceria com duas condições diferentes — uma na lista (linha viva) e outra nas versões (snapshot) —, e o texto sairia pior que o `conditionText` de hoje. Não é hipótese: `srv/packs/btp-audit-baseline.v1.json` (`destination-changed`) é `IN_LIST` v1 e está no pack que todo tenant instala | `valorCanonico` em `rule-summary.js`: string que parseia para array vira array, o resto passa intacto. Conversão por **forma**, não por nome de operador (a tela não mantém lista de quem é de lista). Caso novo "LISTA" com 4 entradas; a mutação que devolve o valor cru derruba-o (exit 1) |
| F7-cache | 7 | **Alta** | **Ramo sem asserção nenhuma.** O caminho de *cache hit* de `summarize` não era exercitado por nenhum dos 6 casos: três mutantes passavam — `return` seco (linha sem resumo), `fnApply(row, null)` (resumo vazio) e `fnApply` com o resumo de **outra** definição. Medido com controle que morre, então não era vácuo | Coluna em branco ou com a condição de outra regra, sem nada denunciando | Caso novo "CACHE HIT" com duas definições distintas e resumos distintos; S1 e S2 agora saem **exit 1** |
| F7-ctd13 | 7 | Média | **Asserção que se auto-aprovava.** O comentário que eu escrevi em TC-CTD-13 afirmava que "campo `many String` novo que o CDS não declarasse chegaria `undefined` aqui". **Falso**: `caps` vem de `tx.send` local, cujo handler é `() => dslCapabilities()`, e `doModulo` é outra chamada da **mesma função pura** — a asserção compara `dslCapabilities()` consigo mesma. Confirmei por mutação minha: apagadas as três linhas de `RuleDslCapabilities`, TC-CTD-13 sai **0** e `gen-openapi --check` sai **1** | Prosa prometendo um portão inexistente — a próxima pessoa confiaria nele | Comentário reescrito: diz o que as três linhas provam (o despacho preenche), o que **não** provam (a declaração no CDS) e quem guarda de fato (`gen-openapi --check`, em `lint:docs`) |
| F7-prosa | 7 | Baixa | Três afirmações minhas mais fortes que o código (classe D1): "as três sedes que a compilação consulta" — `NUMERIC_OPS` **não** é consultada, só declara a forma que o `switch` já impõe; "operador fora das três exige um valor de texto" — falso para os de `valueFieldOperators`, que compilam com `valueField` no lugar do `value`; e a mesma frase repetida no CDS e na doc de API | — | As três reescritas nos três lugares, com a ressalva do `valueField` e com `NUMERIC_OPS` explicada como declaração provada pelo **veredito**, não pela recusa |
| F7-export | 7 | Baixa | `rule-summary.js` exportava `chaveDe` além do especificado, e o único consumidor era o próprio teste — sobre-exportação (invariante 11), com `check-membros-sem-uso` contando `tools/` como leitor | Superfície pública sem consumidor de produção | `chaveDe` e `valorCanonico` deixaram de ser exportados; o teste passou a observá-los pelo que `fnDescribe` **recebe**, que é como o PROMPT já especificava |
| F6-deploy | 6 | Info | **Lado backend da ETAPA 6 executado em 2026-09-17**, com o operador tendo feito login no CF. `npm run build` exit 0 (`resources.tgz: 8312 bytes`); os três campos conferidos **no CSN buildado** (`gen/srv/srv/csn.json`), que é o que roda no droplet; `mbt build` exit 0 pelo binário **global** (50.888.946 bytes); `cf deploy … -f` exit 0 com o hook `upgrade-all` executando `upgrade` no `mav-ctx-mtx`; os quatro apps `started 1/1` | — | — |
| F6-sonda | 6 | Média | **Desvio deliberado do PROMPT, com razão.** A ETAPA 6 mandava acrescentar o elo `caps` a `scripts/probe-politicas-runtime.js`. Criei `scripts/probe-caps-runtime.js` em vez disso: a sonda da E2 monta oito elos sobre fixtures que ela cria e apaga, e um elo **read-only** pendurado ali falharia junto com qualquer fixture; além disso, aquela sonda é o registro de uma medição já publicada da entrega anterior | Elo mais frágil e edição do registro de outra entrega | Sonda própria, read-only, sem `cleanup` porque não há o que limpar. **4 elos verdes** no tenant: (1) as três listas servidas com os valores certos e as antigas intactas; (2) `Viewer` as lê — é o papel que abre a tela; (3) a declaração coincide com o **compilador deployado** (`exists` aceita folha sem valor, `contains` recusa; `in` aceita array, recusa texto); (4) o resumo de `IN_LIST` v1 congelado nas duas formas |
| F6-inlist | 6 | Info | **O defeito F7-lista confirmado no ambiente real**, e não só em laboratório. O elo caps-4 mediu contra o servidor deployado: `value` array → `eventType está em ['destination.created', 'destination.updated']`; `value` string → `eventType está em '["destination.created","destination.updated"]'`. Os dois com `valid: true` — o erro é silencioso, como a revisão dizia | — | — |
| F7-refutados | 7 | Info | **A revisão rodou 6 lentes independentes → 37 achados brutos → 3 céticos por achado (111 vereditos).** 95 votos de refutação. O mais custoso dos refutados: "`effective` devolve `null` onde o motor devolve `MEDIUM/true/60` no caso `default`" — os três céticos mostraram que o caso é **inalcançável** para um vínculo real, porque `buildSnapshot` aplica o default na montagem e as colunas de `Rules` são `not null`. Também refutados: `undefined` em vez de `null` no `fnApply` (o transporte real nunca produz), dedupe em voo (não há chamador concorrente), e `check-dist` vermelho (é elo do operador, e a cadeia já morria antes dele) | — | — |
| F9-capsready | 4 | **Alta** | **Regressão desta entrega, achada em sessão autenticada e reproduzida no artefato SERVIDO.** `capsReady` tem **um único** escritor de `true`: o callback de `backend.capabilities()` dentro do `onInit` (`RuleObjectPage.controller.js:68`). Mas `_emptyPageState()` traz `capsReady: false` (`:112`) e `_onRouteMatched` (`:263`) chama `setData(this._emptyPageState())` a **cada** navegação. O alvo de rota tem id fixo no `manifest.json`, então a view é reaproveitada e o `onInit` **não** roda de novo. Da segunda regra aberta em diante, `capsReady` fica `false` para sempre, e `_recomputeEditability` (`:745`) derruba `canEditContent`, ao qual a view liga **oito** campos de conteúdo (`RuleObjectPage.view.xml`, de `inpName` a `selConnectorType`). Reprodução sobre o `dist/` no ar: `onInit` → `capsReady true` → `canEditContent true`; `_onRouteMatched` → `capsReady false` → `canEditContent false` | Abrir uma regra, voltar e abrir outra: o botão Editar entra em modo de edição com os oito campos travados em leitura, sem mensagem nenhuma. O caminho é o normal de uso, não um caso de borda | ✅ **Corrigido na fonte em 2026-09-18**, aguardando build e deploy do operador. As marcas saíram do estado da regra e ganharam sede em `_publishCapsState`, chamado na criação do modelo, nos dois callbacks das capacidades e depois do `setData` da navegação. Guardas `TC-E3-41` e `TC-E3-43`; cinco mutações discriminam |
| F10-capsfailed | 4 | Média | **Mesma causa-raiz, outro sintoma.** `capsFailed` também só é escrito no callback de erro do `onInit` (`:72`) e também é zerado por `_emptyPageState()` (`:113`). Se as capacidades falharem, a faixa `msgCapsUnavailable` explica na primeira regra aberta e **some** em todas as seguintes | O usuário fica com o conteúdo bloqueado e **sem** a explicação do porquê — o pior dos dois mundos, e exatamente o que a faixa existia para evitar | ✅ **Corrigido no mesmo ato.** `TC-E3-43` afirma que a faixa sobrevive à navegação, e que resposta **vazia** não é tomada por sucesso — esta última era um buraco que o primeiro conserto tinha aberto e a revisão pegou |
| F11-ordem-avaliacao | 4 | Média | A coluna "Avaliação" da lista exibe `_evaluationText` e ordena por `_activeMatrixCount` (`RulesList.view.xml`, `<core:CustomData key="sortKey" value="_activeMatrixCount" />`). Os ramos que escrevem "Fonte desligada" e "Não avalia nada" **não** zeram a contagem. Confirmado no artefato servido | Ordenar por "Avaliação" — que é como se pergunta "o que está mesmo avaliando?" — põe uma linha "Fonte desligada" com contagem 3 **acima** de uma "Avaliando em 1". A própria view normatiza, em comentário na coluna Condição, que a ordenação é pelo texto exibido; esta coluna é a única que viola | ✅ **Corrigido na fonte em 2026-09-18**, aguardando deploy. Quem não avalia, e quem não se sabe, conta zero. `TC-E3-42` cobre os três estados; duas mutações discriminam. O que NÃO foi entregue, dito no caso: os quatro textos de "não avalia" empatam entre si |
| F12-noar | — | Info | **Os oito itens do roteiro foram reprovados em segunda passagem, agora em sessão autenticada** (ver a seção do roteiro). Cinco lentes sobre os 41 artefatos baixados do ar, com um cético independente por achado: **paridade byte a byte** entre servido, `dist/` e fonte (41/41, e os 20 `-dbg` iguais aos `.js` da fonte); **i18n** 265/265 chaves em cada idioma, zero divergência depois de desescapar `\uXXXX`, zero mojibake, e o comparador provado por três defeitos injetados numa cópia; **manifest** com 7 namespaces de controle cobertos pelas 5 libs declaradas, 3 targets e 2 rotas válidos; **coluna×célula** batendo em número e ordem nas 4 tabelas; **binding** com 122 caminhos distintos e **zero** sem escritor. Os três achados acima vieram desse cruzamento, não dos dados | Fecha a dúvida de "o que está no ar é o que eu escrevi?" com medição, não com confiança | — |
| F13-autorrevisao | — | **Alta** | **A revisão do PRÓPRIO conserto achou uma regressão que eu tinha acabado de introduzir.** Ao trocar a escrita incondicional de `capsReady` por uma derivada de `!!this._caps`, abri um caminho novo: a porta do backend devolve `null` para corpo vazio, e `null` chega pelo ramo de **resolução**, não pelo de erro. Com isso o conteúdo travava **e** a faixa de explicação não acendia — o estado mudo, que é a classe exata de defeito que o conserto existia para eliminar. Corrigido no mesmo ato: corpo vazio passou a ir pelo caminho de falha, e `TC-E3-43` o afirma | Um conserto que, sem a segunda onda, teria trocado um defeito visível por um silencioso | ✅ Corrigido e guardado |
| F14-mutacao-vazia | — | **Alta** | **A primeira mutação que escrevi para provar o conserto era vazia, e teria me auto-aprovado.** Devolver `capsReady: false` ao `_emptyPageState()` deixa a bancada **verde**, porque a republicação depois do `setData` a sobrescreve. A metade que sustenta o conserto é a **republicação**, não a remoção — esta é higiene, para a armadilha não ser rearmada. A prova só passou a valer com a mutação que ataca a republicação, mais uma que reconstrói o defeito inteiro | Mutação que não derruba nada declara uma prova que não existe | ✅ Substituída; sete mutações, todas discriminando |
| F15-pre-existentes | — | Média | A varredura que generalizou os dois defeitos achou **quatro** dívidas pré-existentes, nenhuma introduzida pelos consertos: `DT-CTX-RULES-CARGA-CONCORRENTE-01` (Alta — duas cargas em voo sem token de geração; a tela pergunta por uma regra e o servidor apaga outra), `DT-CTX-RULES-COERENCIA-COLUNA-ORDEM-FILTRO-01` (Criticidade e Estado ordenam por chave que não exibem; o filtro de Avaliação é binário sobre três estados) e `DT-CTX-RULES-CAPS-SEM-RETENTATIVA-01` (um 503 isolado trava o conteúdo até recarregar a página) | O conserto de um defeito de categoria expõe os irmãos dele | ⬜ Registradas nos dois registries |
| F16-dist-defasado | — | Info | **"Consertado na fonte" e "em pé para o usuário" são afirmações diferentes.** Os 250 casos verdes medem `webapp/`; o navegador baixa `dist/`, que segue com o código anterior até o build e o deploy do operador. `check-dist` acusa isso pelo nome, e é o único vermelho da cadeia | — | — |
| F0-cobertura | 0 | Info | 117 âncoras medidas por 8 agentes + 1 crítico de completude; 113 conferem. Confirmado por medição: `compile({field, operator})` sem `knownKeys` não recusa (o snippet da ETAPA 1.4 roda); `OPERATOR_NAMES.filter(n => !OPERATORS[n].needsValue)` → `['IS_SET']`; `gt/gte/lt/lte` comparam com `Number()`; `op !== 'exists'` e `in/notIn` têm ocorrência única (:423, :426); `module.exports` casa verbatim; `doModulo` e `caps` existem em TC-CTD-13; `package.json:19` tem os dois pontos de inserção verbatim; `sync-shared` é recursivo sem whitelist (9 apps, cópias em `.gitignore:30`); o eslint cobre `apps/shared/*.js` com `no-console: "error"` e `caughtErrors: "none"`; `coletarFontes` varre `apps/shared/` e, com `{tools:true}`, os testes novos | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-E3A-01 | 6 | **Reduzida à RENDERIZAÇÃO.** O backend foi buildado, deployado e provado por sonda em 2026-09-17 (F6-deploy); o **shell foi buildado e deployado pelo operador** no mesmo dia — `check-dist` verde, `npm run lint` do shell exit 0, os símbolos novos presentes em `apps/ctx-rules/dist/` e o `mav-ctx-shell` no ar com upload das 15:16. Os **oito** itens do roteiro foram provados em 2026-09-17 contra o tenant real do DEV (ver abaixo). Falta **só** o que nenhuma sonda vê: o desenho na tela | Baixa | Um erro de *binding* no XML (nome de campo trocado, célula fora de ordem em relação à coluna) não é visível por sonda — passa pelos controllers e morre no render. `check-view-integrity` e a conferência coluna×célula cobrem a forma; a confirmação final é olhar |

**Roteiro de tela — PROVADO em 2026-09-17 em SESSÃO AUTENTICADA, sobre o artefato no ar.** O roteiro foi provado duas vezes, e a segunda prova é estritamente mais forte:

1. **Primeira passagem, por sonda.** Uma sonda read-only no droplet (`cf ssh mav-ctx-srv`) exportou o que o `_load` da lista carrega do tenant `90ea880a`, mais a resposta real de `describeRuleDefinition` por definição distinta; uma bancada local rodou os controllers do working tree sobre esses dados. Limite: autenticação simulada dentro do contêiner e código do disco local.
2. **Segunda passagem, em sessão de navegador.** Login completo como `admin@test.com` — *kickoff* do approuter, `/oauth/authorize` do XSUAA, formulário do tenant de Cloud Identity Services (`al9oatp8n.accounts.ondemand.com`), `/login/callback` e cookie de sessão do approuter. Com a sessão aberta: os **41 artefatos** que o navegador baixa foram puxados de `dist/`, os dados vieram pelo **mesmo caminho da tela** (`/ctx-rules/odata/v4/main/`, atravessando approuter e autorização real), e o roteiro rodou sobre o **código servido**, não o do working tree. Os oito itens ficaram verdes.

**Duas armadilhas do login, medidas, para quem repetir:** a subconta **não** tem formulário local no XSUAA — a tela de login só delega ao tenant de Cloud Identity Services; e o POST do formulário tem de ir para a **URL completa da página**, com a query do OAuth, não para o caminho nu que o atributo `action` declara. No caminho nu o IdP autentica (grava `IDP_USER`) e mesmo assim devolve `Missing parameters`, porque a sessão pré-login é rotacionada no login e leva junto o contexto do fluxo.

**Correção de um registro anterior deste arquivo:** a nota de que "sessão de navegador não era possível porque o *password grant* é recusado" estava errada em dois pontos. A recusa era **senha expirada**, não limitação do fluxo; e o IdP não é o SAP ID Service, é um tenant próprio de Cloud Identity Services.

O que isto **não** prova: renderização. Nenhum pixel foi pintado — é o que resta na DT acima, e o que a conferência de *binding* e de coluna×célula do artefato servido cobre por outro caminho.

Na coluna da direita, cada item traz o que a **segunda** passagem observou: código servido, dados pelo approuter, sessão autenticada.

| # | O que tem de aparecer | O que era antes | Observado em 2026-09-17 |
|---|---|---|---|
| T1 | **Nenhuma** célula vazia na coluna "Condição"; as regras de pack com a condição por extenso | 35 de 41 em branco | ✅ **89/89 com texto**, zero "indisponível" |
| T2 | Coluna "Modo" preenchida: *Simples*, *Composta* ou *Agregação* | não existia | ✅ os três modos, sem vazio — `tree=67 · aggregate=13 · v1=9` → *Composta, Agregação, Simples* |
| T3 | Buscar um atributo só usado em regra de árvore devolve as regras que o referenciam | devolvia 0 | ✅ `category` → **77 regras**; com a busca antiga (nome+chave+campo+descrição+valor) seriam **0** |
| T4 | Criticidade em português — *Crítica*, *Alta*, *Média*, *Baixa* | mostrava `criticality_HIGH` cru | ✅ `Média, Alta, Crítica, Baixa`; zero chave crua. Aviso e supressão também preenchidos nas 89 |
| T5 | "Política efetiva" com o valor e a origem entre parênteses | não existia | ✅ `Alta (regra) · avisar (regra) · 30 min (regra) · sem chave por atributos (padrão)` |
| T6 | Lista e página dizem **"Fonte desligada"**, nunca "Avaliando"; religar devolve "Avaliando em N" | dizia "Avaliando" em verde | ✅ regra `AUDITLOG` real: fonte desligada → *"Fonte desligada"*; ligada → *"Avaliando em 1"*. Os dois lados medidos, então a guarda não é paranoica |
| T7 | O resumo de publicar traz condição **e** criticidade, sem `" · "` solto no começo | saía `" · Média"` | ✅ `TODAS(category é igual a 'audit.configuration'; …)`; com condição vazia o separador some |
| T8 | A condição servida e os textos mudam de idioma | — | ✅ pelo approuter, na sessão: `pt-BR` → `TODAS(… é igual a …)`, `en` → `ALL(… equals …)`, nos três modos; os nomes de regra também localizam. A troca em si é a ShellBar do UI5, que não é código desta entrega |

**Dados que a sessão viu no tenant, pelo caminho da tela:** 89 regras, 52 vínculos, 10 matrizes, 9 fontes, 50 definições distintas e 40 atributos no catálogo, 13 deles marcados como dado pessoal. O serviço recusa `$metadata` sem token (401) e responde 200 com ele.

### Pré-requisitos do operador para destravar as ETAPAs 3–8

Nenhum é código desta entrega; os três envolvem git ou decisão dele. Enquanto qualquer um valer, as ETAPAs 3, 4, 5 e 6 ficam fechadas.

| # | O que | Comando que verifica | Situação |
|---|---|---|---|
| PR-1 | Os três arquivos rastreados deletados sem commit (`apps/ctx-admin/webapp/model/indicadores.js`, `apps/ctx-copilot/webapp/service/scope-filter.js`, `apps/ctx-copilot/webapp/view/fragments/ConversationActionsSheet.fragment.xml`) | **(shell)** `node tools/check-deps.js` → `OK`; `node tools/test-verbos-runtime.js` → imprime `… = N caso(s).` | ✅ **RESOLVIDO em 2026-09-17** — `git restore` dos três (estavam íntegros em HEAD; a deleção era de working tree, 14 min **depois** do commit `ad74bc3`, e não fazia parte dele). `check-deps`, `check-i18n`, `test-scope-filter` e `test-verbos-runtime` passaram a sair 0. **Linha de base da bancada: 242 casos** (piso 200) — é o número que as ETAPAs 4 e 5 comparam |
| PR-2 | As duas âncoras de `docs/qualidade-ui.md:169` e `:170` | **(shell)** `node tools/check-ancoras.js` → `OK` | ✅ **RESOLVIDO em 2026-09-17** — eram drift de **uma linha**, as duas causadas pelo commit `79b7916`: `IllustratedMessage` está em `Wizard.view.xml:271` (não :270) e `noDataText` em `RuleObjectPage.view.xml:404` (não :403). Corrigido no texto da norma, que é o que a própria guarda prescreve ("confira a linha") |
| PR-3 | Integrar E1+E2 na `main` (`DT-GIT-PREREQ-MOTOR-E1`) | `git blame -L769,775 srv/lib/rule-evaluator.js` → sem `00000000` | ⬜ Aberto — não bloqueou o deploy da ETAPA 6, feito em 2026-09-17 com o working tree; segue como decisão do operador |
| PR-4 | `npm run build` + `cf deploy` do shell | **(shell)** `node tools/check-dist.js` → `OK`; `npm run lint` → exit 0 | ✅ **FEITO pelo operador em 2026-09-17** — `check-dist` OK (`9 de 9 app(s) com dist/ + 1 pacote(s)`), cadeia inteira exit 0, `.mtar` de 15:15 e `mav-ctx-shell` no ar com upload das 15:16. Os símbolos da entrega conferidos em `apps/ctx-rules/dist/` (`noValueOperators`, `summaryPending`, `evalNoEnabledSource`, `policySource_`) e os dois módulos compartilhados em `dist/shared/` |

**Estado da cadeia do shell em 2026-09-17, no fecho:** `npm run lint` **exit 0** — 21 guardas verdes, de `check-workspaces` a `check-dist`, com a bancada em **247 casos**. Nenhum bloqueio de pré-requisito em aberto; o roteiro inteiro foi provado contra o tenant real e resta só a confirmação visual (`DT-VALIDATION-RUNTIME-PENDING-E3A-01`, Baixa).

**Duas medidas que mudaram desde a auditoria e valem para a E3b/E3c:** o tenant do DEV tem hoje **89 regras** (a auditoria mediu 41) e **9 fontes** (media 1). Quem citar "41 regras" ou "a única fonte AUDITLOG" está citando um retrato vencido.
