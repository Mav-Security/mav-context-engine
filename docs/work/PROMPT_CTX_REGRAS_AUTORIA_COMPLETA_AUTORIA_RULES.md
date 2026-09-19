# PROMPT — E3b: autoria completa no ctx-rules — construtor de árvore, agregação, editor JSON, política e simulação em dois contextos (REGRAS_AUTORIA_COMPLETA · AUTORIA_RULES)

**Ref:** [PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) — §0 (P1, P2, P4, P6, P7), §3.2, §3.3, §3.4, §3.6 (lado da regra), §4.4 (`definition-tree.js`), §4.5, §4.6 (página, construtor, agregação, editor, política, simulação, criação), §4.8, §4.9, §5.1 (TC-E3-03..08, 10..17) e §8 (linha **E3b**) são a fonte da verdade; este PROMPT executa, não re-decide. Master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §9.4 (RF-RUL-03, 04, 05, 06, 07, 08, 09, 10; RF-COM-01, RF-COM-02, RF-COM-03). Contrato: [docs/api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) §"Modo árvore", §"Modo agregação", §"Capacidades, descrição e diagnóstico". Norma de UI do shell: `mav-context-engine-shell/docs/qualidade-ui.md` (§6, §10, §13, §18, §22) e `mav-context-engine-shell/docs/new-app-guide.md` (§9 cadeia de guardas, §10 armadilhas).
**Irmão anterior:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md) (E3a) — ETAPAs 0 a 8 executadas, deployadas no DEV e com o roteiro de tela provado contra o tenant real; aberta só a confirmação visual (`DT-VALIDATION-RUNTIME-PENDING-E3A-01`, Baixa). **Este PROMPT não espera aquele arquivamento:** as âncoras do `ctx-rules` que ele cita foram medidas em 2026-09-17, depois da ETAPA 4 da E3a.
**Resultado:** o `ctx-rules` deixa de ser um editor de condição única. (1) Uma regra composta é montada na tela como lista indentada de grupos `TODAS`/`QUALQUER`/`NÃO` e folhas, por um módulo puro provado em node, com atributo escolhido do catálogo servido, operador das capacidades servidas e o campo de valor na forma que o operador exige. (2) Uma regra de agregação tem janela, agrupamento, métrica, campo distinto e limiar, todos do vocabulário servido. (3) O mesmo conteúdo abre num editor JSON com Validar, Pretty-print e o diff rascunho × publicado lado a lado. (4) Salvar é **uma** requisição `PATCH Rules(ID)` com o estado completo, que troca de modo sem passo intermediário — hoje são duas e a troca de modo é impossível pela action. (5) O painel de política mostra criticidade, aviso, cooldown e chave de supressão por atributos, com `false`, `0` e lista vazia aparecendo como escolha, não como campo em branco. (6) A simulação passa a ter dois contextos — fonte ingerida e amostra colada — sempre com a definição completa do rascunho, com truncamento sinalizado e explicação por nó. (7) Criar regra composta ou de agregação navega para a rota nova `ruleNew`, sem inventar condição-placeholder.

**As três portas (a atravessar):** *Checklist:* `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → OK. *Suíte:* **(shell)** `npm run lint` exit 0 com a bancada acima da linha de base de **247 casos** e as mutações declaradas discriminando; backend inalterado (`npm test` igual à baseline). *Runtime:* build e deploy do shell são do operador — nasce `DT-VALIDATION-RUNTIME-PENDING-E3B-01` com comandos exatos e roteiro concreto.

**Categoria:** MÉDIA — tela de autoria com módulo puro, máquina de modos e uma mudança de contrato de gravação (duas requisições → uma). Sem persistência nova, sem worker, sem migração. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` não se aplica; a ETAPA 11 (revisão adversarial) é obrigatória.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que já existe: módulo puro AMD sem dependências `apps/shared/rule-policy.js:1` (forma `sap.ui.define([], function () {` + `"use strict";`); teste de módulo em node `tools/test-rule-policy.js:47-56` (`carregar` com `new Function("sap", src)` injetando **só** o que o módulo lê); porta de rede `apps/ctx-rules/webapp/model/backend.js:311` (`patch`) e `:280` (`describe`); fragment carregado por controller `RuleObjectPage.controller.js` (os dois `loadFragment` de `PublishRuleDialog` e `CreateRuleDialog`); fragment incluído na view por `core:Fragment` (`RuleObjectPage.view.xml:561`, a Simulação); `Select` com `<core:Item>` declarado no XML (`RuleObjectPage.view.xml:279-282`, criticidade).
2. **Zero breaking changes** — `UpsertSimpleRule` **continua existindo e continua sendo usada na criação rápida em modo simples** (`CreateRuleDialog`); nenhuma action, function ou entidade do backend muda nesta entrega. Os 247 casos da bancada continuam verdes; `TC-RUL-AFN-1..5`, `TC-AJ-SHM-22/26/27/30` e os cinco casos `TC-E3-*` da E3a são regressão obrigatória.
3. **Leitura antes de escrita** — Ler o código antes de alterar. As linhas citadas foram medidas em **2026-09-17**, depois da ETAPA 4 da E3a; o shell evolui por outras entregas.
4. **Validação de premissas externas** — Toda função, chave de bundle, arquivo e âncora `arquivo:linha` é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Divergências e dívidas entram na tabela `FINDINGS E DÍVIDA TÉCNICA` **ao final de cada etapa**, não no fim.
6. **Premissas de framework** — Uma é nova e tem etapa própria: `sap.ui.codeeditor` **não existe em nenhum app do shell hoje** (`grep -rn "sap.ui.codeeditor" .` fora de `node_modules` → 0). A ETAPA 5 a declara no `manifest.json` e **prova que resolve** antes de usar; se a biblioteca não resolver no bootstrap, é parada do §10.2 (premissa caída), não improviso com `TextArea`.
7. **Contrato de retorno do servidor — três armadilhas medidas, todas obrigatórias:**
   - `describeRuleDefinition` devolve **`summary`**, não `text` (`srv/service.cds:682`). Ler `text` devolve `undefined`.
   - Em definição **inválida**, `mode` volta **string vazia** (`srv/lib/rule-describe.js:193`), não o modo tentado. A tela **nunca** escolhe o editor por `mode` do describe enquanto o autor digita: o modo é estado local (`page>/mode`), e o describe só o confirma quando `valid: true`.
   - `personalData` **não** vem do describe (`grep -c personalData srv/lib/rule-describe.js` → 0); vem de `listRuleAttributes`, chave a chave. Marcar dado pessoal é cruzar `referencedFields` com o catálogo — duas chamadas, não uma.
8. **Payload do `PATCH` é montado, nunca devolvido inteiro** — medido no backend: `srv/service.js:1128-1131` filtra `origin` e `baselineProtected` por `!== undefined` e recusa, ou seja, por **presença**, não por mudança; em regra `origin: PACK`, `srv/service.js:1134` recusa qualquer um dos sete campos de conteúdo (`srv/lib/content-packs.js:278`) pela mesma regra. Reenviar o registro lido produz `rulePackContentImmutable` com o valor idêntico ao gravado. O `onSave` monta a lista branca de campos e nada mais.
9. **Dois repositórios, duas leis** — Esta entrega é **inteiramente do shell**. O backend **não muda**: os 15 campos de `ruleDslCapabilities()` que a tela consome já são servidos (medido em 2026-09-17). Comandos do shell rodam em `mav-context-engine-shell/` e vêm marcados **(shell)**; nas validações estáticas os caminhos aparecem como `../mav-context-engine-shell/…` para `check-prompt-validacoes --prompt` resolver a partir da raiz do backend. **Build e deploy do shell são do operador** (`docs/new-app-guide.md` §10.4): o executor edita, roda `npm run lint`, e a porta de runtime nasce como `DT-VALIDATION-RUNTIME-PENDING-E3B-01`.
10. **Servidor como sede (RF-COM-01)** — Nenhum array literal de operadores, atributos, métricas, unidades de janela ou tipos de conector em `controller/`, `model/`, `service/`. Tipos de grupo (`all`/`any`/`not`) e modos (`v1`/`tree`/`aggregate`) são **vocabulário estrutural do dialeto**, não catálogo servido: entram como `<core:Item>` declarado no XML, como a criticidade já entrou na E3a. Quem prova é `check-registros-servidos`, já na cadeia.
11. **Nenhuma avaliação no navegador (RF-COM-02)** — O módulo `definition-tree.js` **transforma** forma (linhas ⇄ JSON) e **não avalia** nada: nenhuma comparação de valor de evento, nenhuma contagem, nenhuma janela. Validade e resumo vêm de `describeRuleDefinition`; casamento vem de `dryRunRule`.
12. **Bancada: dependência AMD nova exige dublê no mesmo turno** — `instanciar` resolve por NOME e falha nominalmente. `../model/definition-tree` entra **real** (é módulo puro, como o `formatter`); todo dublê de backend passado a `moduloRegras` ganha `attributes` além de `describe`/`capabilities`.
13. **`.properties` só por script Node em arquivo** (guia do shell §10.1) — UTF-8, nunca `node -e` inline, `sed` ou pipeline do PowerShell; chave nova plana com o prefixo do vocabulário (§18) nos **dois** bundles no mesmo ato.
14. **Nenhuma âncora numérica em comentário de código do shell** — `check-ancoras` confere `arquivo:linha` citado em comentário; cite por símbolo.
15. **Token só em código** — nos arquivos de produção, os comentários não repetem os tokens que as validações contam (`fromWhen`, `toWhen`, `addLeaf`, `addGroup`, `setGroupType`, `definition-tree`, `sampleEvents`, `ruleNew`, `codeeditor`, `_sample`): a prosa descreve, o código carrega o nome.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 12); `in_progress` ao iniciar, `completed` só com a validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` inteiro e reporte 1-2 linhas com o resultado-chave verbatim; falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; contrato real difere do assumido; comando falha com erro não trivial; ambiguidade sem caminho conservador; seria preciso inventar nome/shape/valor; finding crítico; dúvida de fronteira com a E3c.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN decide, registrar finding não-crítico.
7. **Deploy não é parada** no backend; aqui **não há** deploy de backend (Diretiva 9). No shell, build e deploy são do operador por regra do repositório.
8. **RELATÓRIO FINAL** no formato do §10.4. Git nunca — commit, branch, push, PR e merge são atos exclusivos do operador.

## Contexto

A E1 serve o dialeto, os limites e o diagnóstico; a E2 serve política efetiva e simulação; a E3a fez o `ctx-rules` **ler** o servidor — a lista mostra a condição servida das 89 regras do tenant, o modo, a política efetiva por vínculo e a fonte desligada explicada, e nenhum registro de operador sobrevive em JS. Mas a **autoria** ainda é a de 2026-08: a página edita um `field/operator/value` e nada mais. Uma regra composta do pack abre em leitura e não pode ser tocada; uma regra de agregação não tem formulário; trocar de modo é impossível, porque a gravação passa por `UpsertSimpleRule`, que descarta `null` e por isso **nunca** limpa as três colunas discretas — medido: com a linha ainda em v1, a recusa de modo misto dispara sempre. Esta entrega abre a autoria dos três modos e troca a gravação por um `PATCH` único, que é o único caminho que vira o modo. O `ctx-matrices` é da E3c.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PROMPT redigido em 2026-09-17. Execução >7 dias depois: re-rodar **todos** os greps e abortar/atualizar em divergência.

### 0.1 Portões de processo

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md` → contém `Planejado`. `Planejamento` → **ABORTAR**.
- [ ] `ls docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → existe; `ls docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **não** existe.
- [ ] `grep -c "^\*\*Status (" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` → 1 (a E3a segue `parcial`; é esperado e **não** bloqueia — a ETAPA 4 dela, que move as âncoras, está concluída).
- [ ] `ls docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **não** existe (a E3c não começou; se existir com ETAPA de código em curso, **PARAR**: as duas tocariam `apps/shared/` no mesmo período).

### 0.2 O backend não muda — confirmar que já serve tudo

- [ ] `node -e "const c=require('./srv/lib/rule-evaluator.js').dslCapabilities(); const f=['treeOperators','valueFieldOperators','windowUnits','aggregateMetrics','thresholdOperators','maxDepth','maxNodes','maxWindowMinutes','noValueOperators','listValueOperators','numericOperators','v1Operators','maxRegexLength','maxFieldNameLength','regexIgnoreCasePrefix']; const falta=f.filter(k=>c[k]===undefined); console.log('campos:',Object.keys(c).length,'faltando:',JSON.stringify(falta));"` → `campos: 15 faltando: []`. **Qualquer campo faltando é parada** (§10.2, premissa caída): a tela depende dele e a E3a deveria tê-lo servido.
- [ ] `grep -n "summary .*: String(2000);" srv/service.cds` → :682 (o campo é `summary`, **não** `text` — Diretiva 7); `grep -c "text .*: String" srv/service.cds` → anotar, e conferir que nenhuma ocorrência está no bloco `type RuleDefinitionDescription`.
- [ ] `grep -c "personalData" srv/lib/rule-describe.js` → **0**; `grep -c "personalData" srv/lib/rule-attributes.js` → ≥ 1 (a flag vive no catálogo).
- [ ] `grep -c "this.on('UPDATE'" srv/service.js` → **0** (o `UPDATE` genérico do CAP persiste o payload; não há handler próprio a contornar).
- [ ] `grep -n "rulePackContentImmutable" srv/service.js` → anotar as linhas (medido em 2026-09-17: a recusa por **presença** de `origin`/`baselineProtected` e a dos sete campos de conteúdo em regra de pack — Diretiva 8).
- [ ] `git status --short -- srv/ test/ db/` → anotar. **Qualquer `M` em `srv/lib/rule-evaluator.js`, `srv/lib/rule-describe.js` ou `srv/service.cds` que não venha da E1/E2/E3a é parada** (§10.2, item 8).

### 0.3 Ancoragem no shell — o que a E3a deixou pronto (caminhos a partir da raiz do backend)

- [ ] Módulos e guardas que **já existem** (a E3b **não** os recria): `ls ../mav-context-engine-shell/apps/shared/rule-policy.js ../mav-context-engine-shell/apps/shared/rule-summary.js ../mav-context-engine-shell/tools/test-rule-policy.js ../mav-context-engine-shell/tools/test-rule-summary.js ../mav-context-engine-shell/tools/check-registros-servidos.js` → 5 arquivos.
- [ ] Ausências esperadas: `ls ../mav-context-engine-shell/apps/ctx-rules/webapp/model/definition-tree.js ../mav-context-engine-shell/tools/test-definition-tree.js` → **nenhum existe**; `grep -rc "definition-tree" ../mav-context-engine-shell/package.json` → **0**; `grep -c "ruleNew" ../mav-context-engine-shell/apps/ctx-rules/webapp/manifest.json` → **0**; `grep -c "codeeditor" ../mav-context-engine-shell/apps/ctx-rules/webapp/manifest.json` → **0**.
- [ ] Molde do módulo puro: `grep -n "^sap.ui.define(\[\], function () {" ../mav-context-engine-shell/apps/shared/rule-policy.js` → :1 (forma exata a copiar); `grep -n "^function carregar() {" ../mav-context-engine-shell/tools/test-rule-policy.js` → :47, e as três linhas de comentário logo acima registram por que a injeção é reduzida a `sap` — copiar essa razão junto com a forma.
- [ ] `RuleObjectPage.controller.js` (1124 linhas em 2026-09-17): `grep -n "^    onInit: function () {" …/controller/RuleObjectPage.controller.js` → :41; `grep -n "^    _emptyPageState: function () {" …` → :105; `grep -n "^    _emptyDryRunState: function () {" …` → :134; `grep -n "^    _fillSelects: function () {" …` → :168; `grep -n "^    _fillOperatorSelect: function () {" …` → :181; `grep -n "^    _apply: function" …` → :373; `grep -n "^    _describeRule: function () {" …` → :617; `grep -n "^    _applyEvaluationSummary: function (oDiag) {" …` → :642; `grep -n "^    _differsFromPublished: function (oRule, oLastVersion) {" …` → :735; `grep -n "^    _recomputeEditability: function () {" …` → :768; `grep -n "^    onSave: function () {" …` → :814; `grep -n "^    _loadDryRunSources: function () {" …` → :1049; `grep -n "^    onRunDryRun: function () {" …` → :1066.
- [ ] A gravação de hoje, em **duas** requisições: `grep -n "var bClearConnector = " …/controller/RuleObjectPage.controller.js` → :888; `grep -c "backend.patch(\"Rules(\" + this._guid(this._ruleId) + \")\", { connectorType: null })" …` → 1 (:860); `grep -c "return backend.call(\"UpsertSimpleRule\", mParams);" …` → 1 (:874). **Esses três somem na ETAPA 2.**
- [ ] Portas e formatador: `grep -n "^    attributes: function () {" …/model/backend.js` → :260 (**zero consumidores hoje** — a ETAPA 3 é o primeiro leitor); `grep -n "^    patch: function (sPath, oData) {" …/model/backend.js` → :311; `grep -n "^    describe: function" …/model/backend.js` → :280; `grep -n "^    isNumericOperator: function" …/model/formatter.js` → :59 (**zero consumidores hoje** — a ETAPA 3 é o primeiro leitor); `grep -n "^    policyText: function (oBundle, oPolicy) {" …/model/formatter.js` → :189.
- [ ] Views: `grep -n 'id="secDefinition"' …/view/RuleObjectPage.view.xml` → :120; `grep -n 'id="secEvaluation"' …` → :404; `grep -n 'id="secVersions"' …` → :474; `grep -n 'id="secSimulation"' …` → :557; `grep -n 'id="pnlAdvanced"' …` → 1 linha na faixa :330-377; `grep -n 'id="cbUseDraft"' …/view/fragments/DryRunSection.fragment.xml` → :37; `grep -c 'enabled="{app>/canManage}"' …/view/*.xml …/view/fragments/*.xml` → **0** (a E3a já migrou; TC-E3-28 nasce verde e é regressão).
- [ ] `manifest.json`: `grep -n '"pattern": "rule/{ruleId}"' …/apps/ctx-rules/webapp/manifest.json` → :151; `grep -n '"sap.ui.layout": {}' …` → :103 (última lib; `sap.ui.codeeditor` entra depois dela na ETAPA 5); `grep -n '"minUI5Version"' …` → :97.
- [ ] Bancada: `grep -n "const iCasosAntesRules = casos;" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → :7665; `grep -n "const iCasosRules = casos - iCasosAntesRules;" …` → :8831 (**os casos novos entram antes desta linha**); `grep -n "^  function moduloRegras(" …` → :7708; `grep -n "^  function portasServidas(" …` → :7700; `grep -n "^  function moduloShared(" …` → :7692; `grep -n "^  const CAPS = {" …` → :7674; `grep -n "^  function moduloLista(" …` → :8425; `grep -n "^  function alvoDaLista(" …` → :8453; `grep -n "^function instanciar" …` → :251.
- [ ] Série de casos: `grep -o "TC-E3-[0-9]*[a-z]*" ../mav-context-engine-shell/tools/test-verbos-runtime.js | sort -u` → exatamente `TC-E3-02 TC-E3-09 TC-E3-18a TC-E3-34 TC-E3-35`. Os ids que este PROMPT usa (`TC-E3-03..08`, `10..17`) **não** aparecem — são os do PLAN §5.1, ainda livres. Primeiro id novo fora do PLAN: **TC-E3-36**.
- [ ] i18n: `grep -c "^[A-Za-z0-9_.]*=" …/apps/ctx-rules/webapp/i18n/i18n.properties` → **265**; mesmo grep em `i18n_en.properties` → **265**.

### 0.4 Baseline dos dois repositórios

- [ ] Backend: `npm test` → anotar `N suítes, P pass, F fail, S skip`; `npm run lint` e `npm run lint:docs` → exit 0. **Esta entrega não altera nenhum deles**; são medidas de controle para o fecho.
- [ ] **(shell)** `npm run lint > lint-base.log 2>&1; echo $?` → **0**. Medido em 2026-09-17: última linha `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n`. **Exit ≠ 0 é parada** (§10.2): a linha de base precisa estar verde antes de editar código existente.
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -2` → a última linha traz `OK — nenhum caso falhou (250 = soma das parcelas, piso 200)`. **250 é a linha de base** que as ETAPAs 9 e 10 comparam — ela subiu de 247 com os casos TC-E3-41, TC-E3-42 e TC-E3-43, do conserto de 2026-09-18.
- [ ] **(shell)** `git status --short | wc -l` → anotar (em 2026-09-17: 10 arquivos `M` em `apps/ctx-rules`, todos da E3a, não commitados — é o estado esperado, não um bloqueio).

**Runtime:** n/a — etapa de leitura.

---

## ETAPA 1 — `definition-tree.js`: a árvore como linhas planas, num módulo puro (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/model/definition-tree.js` (NOVO), `tools/test-definition-tree.js` (NOVO), `package.json`, `docs/new-app-guide.md`.

O `when` aninhado vira lista de linhas indentadas (PLAN §3.2). O módulo é **puro**: transforma forma, nunca avalia (Diretiva 11).

### 1.1 O módulo

`apps/ctx-rules/webapp/model/definition-tree.js`, no molde exato de `apps/shared/rule-policy.js:1` (`sap.ui.define([], function () {` + `"use strict";`). Vive em `model/` do app, **não** em `apps/shared/` — é vocabulário do `ctx-rules`, e `apps/shared/` é sincronizado para os nove apps por `tools/sync-shared.js`.

Linha: `{path, depth, kind, groupType, field, op, value, valueLines, valueField, useValueField, fieldError}`.
- `path` é o caminho canônico do nó no JSON (`"when"`, `"when.all[0]"`, `"when.all[1].not"`), o mesmo vocabulário do `errorPath` que o servidor devolve — é o que liga a recusa do servidor à linha da tela (ETAPA 2).
- `kind` é `"group"` ou `"leaf"`; `groupType` é `"all"`, `"any"` ou `"not"` e só existe em grupo.

Sete funções exportadas, **todas com call site nesta entrega** (invariante 11 do repositório, registrada em `apps/shared/rule-summary.js`):

| Função | Contrato | Call site nesta entrega |
|---|---|---|
| `fromWhen(oWhen)` | JSON → linhas, em pré-ordem, com `path` e `depth` preenchidos. `oWhen` nulo/vazio → uma linha de grupo `all` vazia (a raiz sempre existe) | ETAPA 4, `_applyDefinition` |
| `toWhen(aRows)` | linhas → JSON canônico. Folha com `useValueField` carrega `valueField` e **não** `value`; operador de lista lê `valueLines` e emite array de strings; operador numérico emite número quando `Number(v)` é finito, senão a string como veio; operador sem valor não emite nem `value` nem `valueField` | ETAPAs 2, 4, 5, 7 |
| `addLeaf(aRows, sGroupPath, oLimites)` | insere folha vazia no fim do grupo; recusa quando `not` já tem filho ou quando `stats` passaria de `maxNodes` | ETAPA 4, `onAddLeaf` |
| `addGroup(aRows, sGroupPath, sType, oLimites)` | idem, e recusa quando a profundidade passaria de `maxDepth` | ETAPA 4, `onAddGroup` |
| `remove(aRows, sPath)` | remove o nó e a subárvore; remover a raiz é recusado | ETAPA 4, `onRemoveNode` |
| `setGroupType(aRows, sPath, sType)` | troca o tipo do grupo; virar `not` com mais de um filho é recusado | ETAPA 4, `onGroupTypeChange` |
| `stats(aRows)` | `{depth, nodes}` — o que a tela mostra ao lado dos limites servidos e o que as recusas consultam | ETAPA 4, `_refreshTreeStats` |

**Recusas:** cada uma devolve `{ok: false, motivo: "<chave>"}` com `motivo` ∈ `notUnario`, `maxDepth`, `maxNodes`, `raizNaoRemovivel`, `notComMuitosFilhos` — chave, não frase: o texto mora no bundle (RF-COM-03). Sucesso devolve `{ok: true, rows: <novas linhas>}`. As linhas são **recriadas**, nunca mutadas no lugar: `path` e `depth` de todos os nós mudam quando um irmão entra ou sai, e mutar em lugar deixaria caminhos podres apontando para o nó errado.

**O que o módulo NÃO faz:** não chama `describe`, não valida semântica (atributo existe? regex compila?), não conhece `aggregate`. Validade é do servidor; o bloco de agregação é um objeto plano tratado na ETAPA 4.

### 1.2 O teste em node

`tools/test-definition-tree.js`, no molde de `tools/test-rule-policy.js:47-56` — `new Function("sap", src)` injetando **só** `sap`, porque o módulo não lê mais nada; injetar `document`/`URL` a mais esconderia uma dependência nova em vez de denunciá-la (o cabeçalho de `test-rule-policy.js` registra exatamente isso).

**TC-E3-03**, no mínimo estes dez casos:
1. Ida-e-volta sobre o exemplo canônico da API (`docs/api/01_Motor_de_Regras.md:190-195`, `all` com `contains` e `not`/`startsWith`): `toWhen(fromWhen(x))` é **igual** a `x` por `JSON.stringify` de chaves ordenadas.
2. Ida-e-volta sobre aninhamento de três níveis (`all` → `any` → folha).
3. `not` com um filho: `addLeaf` num `not` que já tem filho → `{ok:false, motivo:"notUnario"}`.
4. `setGroupType` para `not` num grupo com dois filhos → `{ok:false, motivo:"notComMuitosFilhos"}`.
5. `addGroup` além de `maxDepth: 2` → `{ok:false, motivo:"maxDepth"}`; com `maxDepth: 8` a mesma chamada passa.
6. `addLeaf` além de `maxNodes: 3` → `{ok:false, motivo:"maxNodes"}`.
7. Folha com `useValueField: true`: `toWhen` emite `valueField` e **não** emite `value` (`Object.prototype.hasOwnProperty.call(no, "value")` → `false`).
8. Operador de lista: `valueLines: "a\nb\n\n c "` → `value: ["a","b","c"]` (vazias fora, bordas aparadas); a volta por `fromWhen` reconstrói as linhas.
9. Operador numérico: `value: "10"` → `10` (número); `value: "dez"` → `"dez"` (string, porque o servidor é quem recusa).
10. `remove` da raiz → `{ok:false, motivo:"raizNaoRemovivel"}`; `remove` de um grupo com dois filhos tira os três nós e `stats().nodes` cai de 4 para 1.

O arquivo imprime `OK — N caso(s), nenhum falhou.` e sai 1 na primeira falha, como os irmãos.

### 1.3 Cadeia e guia

`package.json` → `check:front`: `node tools/test-definition-tree.js &&` imediatamente **depois** de `node tools/test-rule-summary.js` (agrupa os três testes de módulo puro do motor de regras).

`docs/new-app-guide.md` §9, tabela de guardas: uma linha nova para `test-definition-tree`. **Finding a registrar, não a corrigir aqui:** a tabela já está devendo três guardas que rodam e não aparecem nela (`test-rule-policy`, `test-rule-summary`, `test-scope-filter`) e lista três que **não** pertencem ao `check:front` (`check-workspaces`, `check-deps`, `check-apps`, que são scripts npm irmãos). Registrar `F1-guia` e abrir DT; fechar a lacuna inteira é decisão do operador sobre o escopo do guia.

### Validação da ETAPA 1

- [ ] **(shell)** `node tools/test-definition-tree.js` → `OK — 10 caso(s), nenhum falhou.`, exit 0.
- [ ] **(shell)** `grep -c "definition-tree" package.json` → **1**.
- [ ] **(shell)** `grep -c "sap.ui.define(\[\], function () {" apps/ctx-rules/webapp/model/definition-tree.js` → **1** (módulo sem dependências).
- [ ] **(shell)** `grep -cE "describe|dryRun|evaluate|matched" apps/ctx-rules/webapp/model/definition-tree.js` → **0** (Diretiva 11: não avalia, não fala com o servidor).
- [ ] **(shell)** `grep -c "test-definition-tree" docs/new-app-guide.md` → **1**.
- [ ] **(shell)** `node tools/check-registros-servidos.js` → `OK` (o módulo novo não introduz registro de tela; `all`/`any`/`not` **não** aparecem como array literal em JS — são `<core:Item>` no XML, ETAPA 4).
- [ ] **Mutação M-E3B-1** — em `definition-tree.js`, na emissão de folha com `useValueField`, trocar a omissão de `value` por emissão dos dois campos. `node tools/test-definition-tree.js` **FALHA** no caso 7 (`toWhen` com valueField não emite value). Reverter por texto e re-rodar → `OK`.
- [ ] **Mutação M-E3B-2** — em `addLeaf`, remover a checagem de `not` unário. `node tools/test-definition-tree.js` **FALHA** no caso 3 (`not` aceita segundo filho). Reverter por texto e re-rodar → `OK`.

**Runtime:** n/a — módulo puro provado em node; o consumo em tela é da ETAPA 4.

---

## ETAPA 2 — Gravação em uma operação: `PATCH Rules(ID)` com o estado completo (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

Hoje `onSave` (`:779`) faz **duas** requisições: um `PATCH` condicional de `connectorType: null` (`:860`) e a action `UpsertSimpleRule` (`:874`). Passa a fazer **uma** (PLAN §3.4).

**Por que a action não serve, medido:** `UpsertSimpleRule` descarta `null` e `undefined` do payload (`srv/service.js:1156`), então nunca limpa `field`/`operator`/`value`; com a linha ainda em v1, a recusa de modo misto sobre `{...atual, ...payload}` (`srv/service.js:1203`) dispara sempre. A troca v1 → árvore **só** existe pelo `PATCH`. A action fica onde já funciona: a criação rápida em modo simples (`CreateRuleDialog`) e os casos de bancada que a exercitam.

### 2.1 O payload — lista branca, nunca o registro lido

`_savePayload()` monta exatamente estes campos e **nada mais** (Diretiva 8): `name`, `description`, `criticality`, `connectorType` (valor ou `null`), `cooldownMinutes`, `notify`, `enabled`, `suppressionKeyFields` (JSON array ou `null`), e, conforme `page>/mode`:

| Modo | `field` | `operator` | `value` | `definition` |
|---|---|---|---|---|
| `v1` | valor | valor | valor | `null` |
| `tree` | `null` | `null` | `null` | `JSON.stringify({when: DefinitionTree.toWhen(rows)})` |
| `aggregate` | `null` | `null` | `null` | `JSON.stringify({when: …, aggregate: {…}})` |

`origin` e `baselineProtected` **nunca** entram — o backend os recusa por presença, com o valor idêntico ao gravado. Em regra `origin: PACK` o conteúdo inteiro é imutável e `page>/canEditContent` já é `false` (`:749`), então o caminho não é alcançável; a lista branca é a segunda barreira.

### 2.2 `onSave`

Validação local mínima (norma §13, campo marcado, não `MessageBox`): nome vazio; em `tree`/`aggregate`, folha sem atributo ou sem operador, operador de lista com `valueLines` vazio, agregação sem `groupBy`. Tudo o mais é do servidor.

Um `backend.patch("Rules(" + this._guid(this._ruleId) + ")", this._savePayload())`. Na resposta: recarrega pela mesma rota de hoje; `onConflict` inalterado.

**Erro com `errorPath`** (`rule_definition_invalid`, 400): `_markErrorPath(sPath, sDetail)` procura a linha de `tree>/rows` cujo `path` **é igual** ao `errorPath` ou é o prefixo mais longo dele, marca `fieldError` nessa linha e rola a lista até ela; sem casamento, o texto vai para a `MessageStrip` da seção. A página continua em edição (TC-E3-06).

### 2.3 O que sai

Somem: `bClearConnector` (`:853`), o `PATCH` prévio (`:860`) e a chamada a `UpsertSimpleRule` (`:874`) **de dentro de `onSave`**. `_differsFromPublished` (`:700`) ganha `definition` na comparação, com a mesma normalização de ausência já usada (`null`/`undefined`/`''` colapsam), preservando `TC-RUL-AFN-1..5`.

### Validação da ETAPA 2

- [ ] **(shell)** `grep -c "UpsertSimpleRule" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **0**.
- [ ] **(shell)** `grep -c "UpsertSimpleRule" apps/ctx-rules/webapp/controller/RulesList.controller.js` → **1** (a criação rápida **continua** na action — Diretiva 2).
- [ ] **(shell)** `grep -c "bClearConnector" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **0**.
- [ ] **(shell)** `grep -c "_savePayload" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **2** (definição e o único call site em `onSave`).
- [ ] **(shell)** `grep -cE "origin:|baselineProtected" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **0** (Diretiva 8).
- [ ] **(shell)** `grep -c "_markErrorPath" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **2**.
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -1` → `OK`, com total **≥ 247** (a suíte ainda não tem os casos novos; os antigos não podem quebrar). `TC-AJ-SHM-26` e `TC-RUL-AFN-1..5` verdes.
- [ ] **(shell)** `npm run lint` → exit 0.

**Runtime:** a prova de rede (uma requisição, não duas) é da ETAPA 10, pelo backend-dublê da bancada, que conta as chamadas. Em navegador, é o elo 3 do roteiro na DT da ETAPA 11.

---

## ETAPA 3 — Catálogo de atributos e forma do valor (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

`backend.attributes()` (`model/backend.js:260`) e `formatter.isNumericOperator` (`model/formatter.js:59`) existem desde a E3a e têm **zero consumidores**. Esta etapa é o primeiro leitor dos dois — é o que a regra do repositório sobre saída exportada sem consumidor exige que aconteça na entrega que a usa.

- `onInit` (`:41`) ganha, ao lado de `backend.capabilities()` (`:66`): `backend.attributes()` populando o modelo `catalog` (lista de `{key, label, type, personalData, examples}`), com `page>/catalogReady` e `page>/catalogFailed` no mesmo molde de `capsReady`/`capsFailed` (`:68`/`:72`).
- `_recomputeEditability` (`:733`): `canEditContent` passa a exigir **capacidades e catálogo** (`bCaps && bCatalog`). Sem catálogo, o construtor não tem de onde tirar atributo, e editar às cegas produziria regra que o servidor recusa.
- **`catalogReady`/`catalogFailed` seguem o molde que JÁ existe, e não o inverso.** `DT-CTX-RULES-CAPSREADY-RESET-01` foi corrigida em 2026-09-18, antes desta entrega: as marcas do dialeto saíram de `_emptyPageState()` e ganharam sede em `_publishCapsState()`, chamado na criação do modelo, nos dois callbacks das capacidades e logo depois do `setData` da navegação. A causa era de **categoria** — essas marcas descrevem a **view**, não a **regra** —, e as duas novas são da mesma categoria. Publique-as pelo mesmo método, **nunca** acrescentando-as ao objeto que `_onRouteMatched` substitui: fazê-lo rearmaria a armadilha com dois nomes a mais. Trate resposta **vazia** do catálogo como falha, pela razão já escrita no caminho das capacidades — travar sem acender a faixa é o estado mudo, pior que os dois estados honestos.
- `_fieldMeta(sKey)` devolve a entrada do catálogo pela chave, ou `null` quando o autor digitou um atributo livre — digitação livre **continua aceita** (RF-RUL-05); quem diagnostica é o servidor.
- `_valueShape(sOp)` devolve `"none"`, `"list"`, `"number"` ou `"text"`, consultando `formatter.usesValue`, `formatter.isListOperator` e `formatter.isNumericOperator` sobre `this._caps`. É a sede única da forma do campo de valor na página — a mesma decisão que a E3a já tomou no diálogo de criação.

### Validação da ETAPA 3

- [ ] **(shell)** `grep -c "backend.attributes()" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **1**.
- [ ] **(shell)** `grep -c "isNumericOperator" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **1**.
- [ ] **(shell)** `grep -c "catalogReady" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 2**; `grep -c "catalogFailed" …` → **≥ 2**.
- [ ] **(shell)** As quatro flags de estado da view saíram do objeto que a navegação substitui: `sed -n '/_emptyPageState: function/,/^    },/p' apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js | grep -cE "capsReady|capsFailed|catalogReady|catalogFailed"` → **0**.
- [ ] **(shell)** `node tools/check-amd-unused.js && node tools/check-membros-sem-uso.js` → `OK` nas duas.
- [ ] **Mutação M-E3B-3** — em `_recomputeEditability`, remover `bCatalog` da conjunção de `canEditContent`. A bancada **FALHA** em `TC-E3-36` (ETAPA 10: catálogo indisponível mantém o conteúdo bloqueado). Reverter por texto e re-rodar.
- [ ] **Mutação M-E3B-8** — tirar do caminho da navegação a republicação das marcas do CATÁLOGO, deixando só a das capacidades. A bancada **FALHA** em `TC-E3-36` (ETAPA 10: com o catálogo em mãos, a segunda regra continua editável). **Medido em 2026-09-18 e registrado para não se repetir:** devolver a marca ao `_emptyPageState()` **sem** tirar a republicação é mutação **vazia** — a bancada segue verde, porque a republicação a sobrescreve. Quem carrega o conserto é a republicação, e é nela que a mutação tem de morder.

**Runtime:** n/a — o consumo em tela é da ETAPA 4.

---

## ETAPA 4 — Construtor de árvore e formulário de agregação (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`, `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml`, `apps/ctx-rules/webapp/view/fragments/ConditionBuilder.fragment.xml` (NOVO), `apps/ctx-rules/webapp/view/fragments/AggregateForm.fragment.xml` (NOVO), `apps/ctx-rules/webapp/css/style.css`.

### 4.1 Modelos e modo

`onInit` ganha os modelos `catalog` (ETAPA 3), `tree` (`{rows: [], aggregate: {window: 10, windowUnit: "m", groupBy: [], metric: "count", distinctField: "", thresholdOp: "gte", thresholdValue: 1}, stats: {depth: 0, nodes: 0}}`) e `editor` (ETAPA 5). `page>/mode` ∈ `v1|tree|aggregate`.

`_applyDefinition(oRule)`, chamado de `_apply` (`:338`): lê `rule>/definition`, e quando há JSON, `page>/mode` sai de `"aggregate"` quando o objeto tem bloco `aggregate`, senão `"tree"`; sem `definition`, `"v1"`. **O modo é estado local, decidido pela forma do JSON salvo, e não pelo `mode` do describe** — em definição inválida o describe devolve string vazia (Diretiva 7), e a tela precisa mostrar o editor certo justamente enquanto o autor corrige. O `mode` servido continua a ser o que a lista e as versões exibem (`_describeRule`, `:582`, intocado).

`onModeChange`: quando o conteúdo do modo atual não está vazio, `MessageBox.confirm` antes de trocar; o conteúdo do outro modo fica em memória e só é descartado no salvar (PLAN §3.4). Nada é gravado na troca.

### 4.2 `ConditionBuilder.fragment.xml`

`sap.m.List` sobre `tree>/rows` com um `CustomListItem` único cujas duas variantes alternam por `visible` (`{= ${tree>kind} === 'group'}` e `=== 'leaf'`) — um template, não um fragment recursivo (PLAN §3.2: o estado se espalharia por N instâncias e a prova em node ficaria impossível).

- **Grupo:** `Select` de tipo com `<core:Item>` declarado — `optGroupAll`, `optGroupAny`, `optGroupNot` (Diretiva 10: vocabulário estrutural, não catálogo servido) — mais `+ condição`, `+ grupo` e remover.
- **Folha:** `ComboBox` de atributo sobre `catalog>/` com `showSecondaryValues`, texto = `label`, chave = `key`, digitação livre aceita; `Select` de operador sobre `caps>/treeOperators`; o campo de valor conforme `_valueShape` — `Input` (texto), `TextArea` (lista, uma por linha), `Input type="Number"` (numérico), nada (sem valor); `CheckBox` "comparar com outro atributo" **visível só** quando `caps>/valueFieldOperators` contém o operador, e então um `ComboBox` de `valueField` sobre o mesmo catálogo.
- **Indentação:** classe `ctxDepth0`..`ctxDepth8` em `css/style.css` (hoje 23 linhas, 3 regras), `padding-left` crescente, com o último degrau repetido acima do `maxDepth` servido.
- **Marca de dado pessoal:** ícone no item do `ComboBox` quando a entrada do catálogo traz `personalData` (Diretiva 7: a flag vem do catálogo, não do describe).

Abaixo da lista, uma linha com `stats` e os limites servidos (`{tree>/stats/nodes} de {caps>/maxNodes} nós · profundidade {tree>/stats/depth} de {caps>/maxDepth}`) e a `MessageStrip` das recusas do módulo, traduzidas pela chave `motivo`.

### 4.3 `AggregateForm.fragment.xml`

Janela (`StepInput` + `Select` de unidade sobre `caps>/windowUnits`, teto `caps>/maxWindowMinutes`); `groupBy` (`MultiComboBox` do catálogo, ordem preservada); métrica (`Select` sobre `caps>/aggregateMetrics`); campo distinto (`ComboBox` do catálogo, visível só em `distinctCount`); limiar (`Select` sobre `caps>/thresholdOperators` + `StepInput` ≥ 1). O bloco `when` da regra de agregação é o **mesmo** construtor da §4.2 — uma regra de agregação tem condição e agregação.

### 4.4 A view

`secDefinition` (`:120`) passa a conter, em ordem: a barra de modo (`SegmentedButton` sobre `page>/mode`, `enabled` por modo de edição — é estado, não papel, e a norma §6 reserva `visible` para papel); o `SimpleForm` v1 existente (`visible` em `v1`); `ConditionBuilder` (`visible` em `tree`/`aggregate`); `AggregateForm` (`visible` em `aggregate`). O `pnlAdvanced` (:330-377) sai desta seção na ETAPA 6; o bloco de auditoria `formAudit` (:379-396) fica onde está.

### Validação da ETAPA 4

- [ ] **(shell)** `ls apps/ctx-rules/webapp/view/fragments/ConditionBuilder.fragment.xml apps/ctx-rules/webapp/view/fragments/AggregateForm.fragment.xml` → os dois existem.
- [ ] **(shell)** `grep -c "optGroupAll" apps/ctx-rules/webapp/view/fragments/ConditionBuilder.fragment.xml` → **1**; `grep -cE "\"all\"|'all'" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **0** fora de `definition-tree.js` (Diretiva 10: o vocabulário de grupo é declarado no XML, não em JS).
- [ ] **(shell)** `grep -c "caps>/treeOperators" apps/ctx-rules/webapp/view/fragments/ConditionBuilder.fragment.xml` → **1**; `grep -c "caps>/aggregateMetrics" apps/ctx-rules/webapp/view/fragments/AggregateForm.fragment.xml` → **1**; `grep -c "caps>/windowUnits" …/AggregateForm.fragment.xml` → **1**; `grep -c "caps>/thresholdOperators" …/AggregateForm.fragment.xml` → **1**.
- [ ] **(shell)** `grep -c "ctxDepth" apps/ctx-rules/webapp/css/style.css` → **≥ 9**.
- [ ] **(shell)** `node tools/check-view-integrity.js && node tools/check-verbos.js && node tools/check-ux.js` → `OK` nas três (toda `press`/`change` declarada tem handler no controller).
- [ ] **(shell)** `node tools/check-registros-servidos.js` → `OK` (nenhuma lista literal nasceu em JS).
- [ ] **(shell)** `npm run lint` → exit 0, **exceto** `check-dist`, que passa a acusar `dist/ DEFASADO` — consequência prevista dos arquivos novos, e responsabilidade do operador (Diretiva 9). Anotar o texto exato para a DT da ETAPA 11.

**Runtime:** observação de tela, na DT da ETAPA 11 (elos 1 e 2 do roteiro).

---

## ETAPA 5 — Editor JSON, validação, pretty-print e diff (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/manifest.json`, `apps/ctx-rules/webapp/view/fragments/JsonEditor.fragment.xml` (NOVO), `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml`, `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

### 5.1 A biblioteca — declarar e provar que resolve

`sap.ui.codeeditor` **não existe em nenhum app do shell** (medido: 0 ocorrências fora de `node_modules`). Entra em `manifest.json` → `sap.ui5.dependencies.libs`, depois de `"sap.ui.layout": {}` (`:103`).

**Antes de escrever o fragment:** `node tools/check-bootstrap.js` → `OK`, e confirmar que a biblioteca resolve na árvore de dependências do shell (`ls node_modules/@openui5/sap.ui.codeeditor` ou o equivalente do `ui5.yaml` do app). **Se não resolver, PARE** (§10.2, premissa caída): a decisão do PLAN §3.3 é `CodeEditor`, e substituí-la por `TextArea` é re-decidir, não executar.

### 5.2 O editor

`JsonEditor.fragment.xml`: `CodeEditor type="json"` sobre `editor>/json`, com Validar, Pretty-print e Diff, e uma `MessageStrip` própria. Modelo `editor`: `{mode: "builder"|"json", json: "", diffOpen: false, publishedJson: "", valid: null, errorPath: "", errorDetail: ""}`.

- `onEditorModeChange`: construtor → JSON serializa `toWhen(rows)` mais o bloco `aggregate`. JSON → construtor **só** acontece quando o describe respondeu `valid: true`; inválido, a troca é recusada e o `errorPath` fica na strip. É a regra do PLAN §3.3, e é o que impede o JSON malformado de virar linhas sem sentido.
- `onPrettyPrint`: `JSON.stringify(JSON.parse(s), null, 2)` local. **Não é validação** — reformatar JSON sintaticamente válido não diz nada sobre a definição.
- `onValidate`: `backend.describe(sJson)` → `valid`, `errorPath`, `errorDetail`, `summary`, `referencedFields`.
- `onJsonChange` → `_describeDraft`, com **debounce de 400 ms e cancelamento do anterior** (uma resposta atrasada não pode sobrescrever o resultado de uma digitação mais nova). O painel `pnlSummary` mostra `summary` e um `Tokenizer` de `referencedFields`, com o ícone de dado pessoal vindo do cruzamento com o catálogo (Diretiva 7).

### 5.3 O diff

`onToggleDiff`: painel com dois `CodeEditor` somente-leitura lado a lado — a versão publicada pretty-printada (`editor>/publishedJson`, de `versions>/0`) e o rascunho canonizado pelo mesmo `toWhen`. Sem algoritmo de diff por linha nesta entrega (PLAN §3.3): o objetivo é o operador ver os dois JSON inteiros antes de publicar.

### Validação da ETAPA 5

- [ ] **(shell)** `grep -c "sap.ui.codeeditor" apps/ctx-rules/webapp/manifest.json` → **1**.
- [ ] **(shell)** `ls apps/ctx-rules/webapp/view/fragments/JsonEditor.fragment.xml` → existe; `grep -c "sap.ui.codeeditor.CodeEditor" apps/ctx-rules/webapp/view/fragments/JsonEditor.fragment.xml` → **≥ 2** (o editor e os dois do diff contam por namespace; aceitar ≥ 2).
- [ ] **(shell)** `grep -c "_describeDraft" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 2**.
- [ ] **(shell)** `grep -c "onPrettyPrint\|onValidate\|onToggleDiff\|onEditorModeChange\|onJsonChange" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 5**.
- [ ] **(shell)** `node tools/check-bootstrap.js && node tools/check-view-integrity.js && node tools/check-verbos.js` → `OK` nas três.
- [ ] **Mutação M-E3B-4** — em `onEditorModeChange`, permitir a volta JSON → construtor com `valid: false`. A bancada **FALHA** em `TC-E3-07` (ETAPA 10: troca recusada com definição inválida). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 11.

---

## ETAPA 6 — Painel de política e chave de supressão por atributos (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/view/fragments/PolicyPanel.fragment.xml` (NOVO), `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml`, `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

`PolicyPanel.fragment.xml` substitui o `pnlAdvanced` (`:330-377`): criticidade, aviso, cooldown com **"min" no rótulo**, chave de supressão e tipo de conector.

**A regra que define esta etapa (RF-RUL-07, TC-E3-17):** `false`, `0` e lista vazia aparecem como **escolha explícita**, nunca como campo em branco. Aviso desligado mostra o texto de "não avisar"; cooldown `0` mostra "0 min"; chave de supressão vazia mostra "por regra". Um campo em branco diz "não sei"; estes três dizem "foi escolhido assim".

Chave de supressão: `MultiComboBox` sobre `catalog>/`, `selectedKeys` ⇄ `rule>/_suppressionKeys` (array). No payload vira JSON array, ou `null` quando vazio — na regra, vazio e ausente são a mesma coisa (decisão da E2). No **vínculo** não são, e é por isso que a E3c trata os três estados; aqui são dois.

### Validação da ETAPA 6

- [ ] **(shell)** `ls apps/ctx-rules/webapp/view/fragments/PolicyPanel.fragment.xml` → existe; `grep -c 'id="pnlAdvanced"' apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` → **0**.
- [ ] **(shell)** `grep -c "catalog>/" apps/ctx-rules/webapp/view/fragments/PolicyPanel.fragment.xml` → **1**.
- [ ] **(shell)** `grep -c "_suppressionKeys" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 2**.
- [ ] **(shell)** `node tools/check-i18n.js` → `OK` (nenhum rótulo órfão depois de o painel antigo sair).
- [ ] **Mutação M-E3B-5** — no texto do cooldown, tratar `0` como ausente (`oRule.cooldownMinutes || ""`). A bancada **FALHA** em `TC-E3-17` (ETAPA 10: `0` aparece como escolha). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 11.

---

## ETAPA 7 — Simulação em dois contextos, com truncamento e explicação (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml`, `apps/ctx-rules/webapp/view/fragments/ExplainDialog.fragment.xml` (NOVO), `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

Hoje há **um** contexto (fonte ingerida) com o eixo regra × rascunho por `cbUseDraft` (`DryRunSection.fragment.xml:37`). Passa a haver dois (PLAN §3.6).

- `SegmentedButton` de contexto: **Fonte ingerida** (fonte, janela, limite — como hoje) e **Amostra colada** (`CodeEditor` JSON com array de eventos normalizados; teto de 100 **dito na tela**, e a recusa `dry_run_sample_invalid` mostrada como veio, sem recorte no cliente — TC-E3-16).
- Nos **dois**, o rascunho enviado é a **definição completa**: `toWhen`/`aggregate` ou as discretas, mais política, `connectorType`, `suppressionKeyFields` e `sources: []`. É o que fecha o item A5 da auditoria.
- Resultado: `evaluated`, `matched`, `notified`, `suppressed` (hoje só `evaluated`/`matched`/`sample` são lidos, `:1083`). `truncated: true` troca o veredito por "a base foi cortada em N; casados é um piso", com `MessageStrip` de aviso — **nunca** "Nenhum evento casaria" (item B10, TC-E3-15).
- `policy` como quatro chips com a origem em tooltip; `context` como uma linha ("amostra de 12 eventos" / "fonte X, de … até …, versão v3").
- `explain` é um `CheckBox` que, marcado, liga cada linha da amostra a um `ExplainDialog` com a tabela de nós: caminho, tipo, atributo, operador, presente, resultado, e `valueField` quando houver. **Sem coluna de valor** (decisão P4 do PLAN: a explicação diz se o nó casou, não o que o evento continha).
- A `MessageStrip` de "Simular exige versão publicada" some quando o contexto é rascunho.

### Validação da ETAPA 7

- [ ] **(shell)** `ls apps/ctx-rules/webapp/view/fragments/ExplainDialog.fragment.xml` → existe.
- [ ] **(shell)** `grep -c "sampleEvents" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 1**.
- [ ] **(shell)** `grep -c "truncated" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 1**.
- [ ] **(shell)** `grep -cE "notified|suppressed" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 2**.
- [ ] **(shell)** `grep -ci "colNodeValue\|valorDoEvento" apps/ctx-rules/webapp/view/fragments/ExplainDialog.fragment.xml` → **0** (decisão P4).
- [ ] **(shell)** `node tools/check-view-integrity.js && node tools/check-verbos.js` → `OK` nas duas.
- [ ] **Mutação M-E3B-6** — em `onRunDryRun`, ignorar `truncated` e manter o veredito normal. A bancada **FALHA** em `TC-E3-15` (ETAPA 10: veredito de piso com base cortada). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 11 (elo 4 do roteiro).

---

## ETAPA 8 — Rota `ruleNew` e criação em modo composto (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/manifest.json`, `apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml`, `apps/ctx-rules/webapp/controller/RulesList.controller.js`, `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

- `manifest.json`: rota `ruleNew` com padrão `rule/new/{mode}`, alvo `ruleDetail` (a mesma página, em estado de criação). Hoje há duas rotas (`:143-156`).
- `CreateRuleDialog.fragment.xml` (148 linhas) ganha o `Select` de modo com `<core:Item>` declarado (`optModeV1`, `optModeTree`, `optModeAggregate`). **Modo simples segue o fluxo de hoje**, por `UpsertSimpleRule` (Diretiva 2). Composto e agregação **navegam** para `ruleNew`.
- `page>/isNew`: esconde publicar, copiar, excluir, versões e matrizes; a simulação fica só por amostra colada. O primeiro Salvar faz `POST Rules` com o estado completo e navega para `ruleDetail`.
- **Nada é gravado na navegação.** Criar a regra com uma condição-placeholder inventada pela tela foi rejeitado no PLAN §3.4: seria conteúdo que ninguém pediu, gravado no tenant.

### Validação da ETAPA 8

- [ ] **(shell)** `grep -c "ruleNew" apps/ctx-rules/webapp/manifest.json` → **1**; `grep -c "rule/new/{mode}" apps/ctx-rules/webapp/manifest.json` → **1**.
- [ ] **(shell)** `grep -c "optModeTree" apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` → **1**.
- [ ] **(shell)** `grep -c "isNew" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` → **≥ 3**.
- [ ] **(shell)** `node tools/test-nav.js && node tools/check-fe-routing.js` → `OK` nas duas.
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -1` → `OK`.

**Runtime:** observação de tela, na DT da ETAPA 11.

---

## ETAPA 9 — i18n nos dois bundles (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/i18n/i18n.properties`, `apps/ctx-rules/webapp/i18n/i18n_en.properties`.

Por script Node em arquivo, UTF-8 (Diretiva 13). Chaves planas com o prefixo do vocabulário (norma §18). Famílias (PLAN §4.8, só o lado do `ctx-rules`): `mode_v1|tree|aggregate` **já existem** da E3a — conferir antes de acrescentar; `operator_<key>` para os 15 do dialeto (os 6 do v1 já existem); `optGroupAll|Any|Not`; `optModeV1|Tree|Aggregate`; `lblValueField`; `lblWindow|GroupBy|Metric|DistinctField|Threshold`; `lblSuppressionKeys`; `lblEvaluated|Matched|Notified|Suppressed`; `msgDryRunTruncated`; `optContextSource|Sample`; `lblSampleJson`; `colNodePath|NodeType|Present|Result`; as cinco recusas do módulo (`treeRefusal_notUnario`, `_maxDepth`, `_maxNodes`, `_raizNaoRemovivel`, `_notComMuitosFilhos`); `msgCatalogUnavailable`; e `help.*` novos para modo, construtor, `valueField`, agregação, chave de supressão, amostra colada e explicação, cada um com `.title` e `.text`.

Nenhum texto fixo em XML ou JS (RF-COM-03).

### Validação da ETAPA 9

- [ ] **(shell)** `node -e "const fs=require('fs');const p=s=>fs.readFileSync(s,'utf8').split('\n').filter(l=>/^[A-Za-z0-9_.]+=/.test(l)).map(l=>l.split('=')[0]).sort();const a=p('apps/ctx-rules/webapp/i18n/i18n.properties'),b=p('apps/ctx-rules/webapp/i18n/i18n_en.properties');console.log('pt',a.length,'en',b.length,'difere',JSON.stringify(a.filter(k=>!b.includes(k)).concat(b.filter(k=>!a.includes(k)))));"` → mesma contagem nos dois e `difere []`. Linha de base: 265 em cada.
- [ ] **(shell)** `node tools/check-i18n.js` → `OK` (nenhuma chave sem leitor, nenhum leitor sem chave).
- [ ] **(shell)** `node tools/check-http-lang.js` → `OK`.
- [ ] **(shell)** `grep -c "^treeRefusal_" apps/ctx-rules/webapp/i18n/i18n.properties` → **5**.

**Runtime:** n/a.

---

## ETAPA 10 — Bancada: os casos da E3b e as mutações (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js`.

Os casos entram no bloco `ctx-rules` (`:7664`–`:8614`), **antes** da linha `const iCasosRules = casos - iCasosAntesRules;` — a parcela é calculada, não literal, então nenhum número precisa ser editado à mão. A infraestrutura da E3a é reusada tal como está: `CAPS` (`:7673`), `DESCRICAO_V1` (`:7685`), `moduloShared()` (`:7691`), `portasServidas()` (`:7699`), `moduloRegras()` (`:7707`).

Todo dublê de backend passado a `moduloRegras` ganha `attributes` (Diretiva 12), devolvendo um catálogo de três atributos, um deles com `personalData: true`.

| Caso | O que prova |
|---|---|
| `TC-E3-04` | Salvar em árvore: **um** `PATCH Rules(ID)` com `definition` preenchida e `field`/`operator`/`value` `null`; **zero** chamadas a `UpsertSimpleRule`; o payload **não** contém `origin` nem `baselineProtected` |
| `TC-E3-05` | Trocar de árvore para simples e salvar: um `PATCH` com `definition: null` e as discretas preenchidas; a troca pediu confirmação |
| `TC-E3-06` | `PATCH` responde 400 `rule_definition_invalid` com `errorPath: "when.all[1]"`: a linha correspondente recebe `fieldError`; a página continua em edição |
| `TC-E3-07` | Editor JSON: JSON malformado, definição inválida e definição válida — a troca JSON → construtor é recusada nas duas primeiras e aceita na terceira |
| `TC-E3-08` | Diff: `_differsFromPublished` `false` para árvore idêntica, `true` quando a chave de supressão muda |
| `TC-E3-10` | Regra `origin: PACK` em árvore: construtor e JSON em leitura, resumo e política completos, `canEditContent` `false`, "Copiar" visível para Admin |
| `TC-E3-11` | Criação em modo composto pela rota `ruleNew`: o primeiro Salvar faz `POST Rules` com o estado completo; **nada** é gravado na navegação |
| `TC-E3-12` | Papel Viewer: nenhum botão de escrita renderizado (`visible` `false`) |
| `TC-E3-13` | Simulação de rascunho em árvore por fonte: `dryRunRule` recebe `definition` com `when`, política e `sources: []` |
| `TC-E3-14` | Simulação por amostra com `explain`: requisição **sem** `source`, com `sampleEvents` e `explain: true`; o diálogo de nós não tem coluna de valor |
| `TC-E3-15` | `truncated: true` → veredito de piso e strip de aviso; nunca "Nenhum evento casaria" |
| `TC-E3-16` | Amostra com 101 eventos: `dry_run_sample_invalid` mostrado como veio; nada recortado no cliente |
| `TC-E3-17` | Política com `notify=false`, `cooldownMinutes=0` e chave vazia: os três como escolha explícita |
| `TC-E3-36` | Catálogo indisponível (`attributes` rejeita): `catalogFailed`, `canEditContent` `false` e a razão na tela — o construtor não edita às cegas |
| `TC-E3-37` | `_valueShape` sobre os operadores servidos: `exists` sem campo, `in` com lista, `gt` numérico, `contains` texto — a forma vem das capacidades, não de literal |

**TC-E3-19** e **TC-E3-28** são estáticos e **já verdes** desde a E3a; entram na validação como regressão, não como casos novos.

### Validação da ETAPA 10

- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -2` → `OK — nenhum caso falhou (N = soma das parcelas, piso 200)` com **N ≥ 265** (250 da linha de base + 15 novos).
- [ ] **(shell)** `grep -o "TC-E3-[0-9]*[a-z]*" tools/test-verbos-runtime.js | sort -u | wc -l` → **23** (os 5 da E3a, os 3 do conserto de 2026-09-18 e os 15 desta etapa).
- [ ] **(shell)** TC-E3-19 (regressão): `grep -cE "OPERATORS|CRITICALITIES|ORIGINS" apps/ctx-rules/webapp/model/formatter.js` → **0**; `grep -c "oCaps" apps/ctx-rules/webapp/model/formatter.js` → **≥ 3**.
- [ ] **(shell)** TC-E3-28 (regressão): `grep -c 'enabled="{app>/canManage}"' apps/ctx-rules/webapp/view/*.xml apps/ctx-rules/webapp/view/fragments/*.xml` → **0**.
- [ ] **As sete mutações declaradas** (M-E3B-1 a M-E3B-6 e M-E3B-8) foram executadas nas ETAPAs 1, 3, 5, 6 e 7, cada uma derrubando o caso nomeado e revertida por texto.
- [ ] **Mutação M-E3B-7** — em `_savePayload`, acrescentar `origin: oRule.origin` ao payload. A bancada **FALHA** em `TC-E3-04` (o caso afirma que o payload não carrega `origin`). Reverter por texto e re-rodar. **Total com esta: 8 mutações, ids M-E3B-1, M-E3B-2, M-E3B-3, M-E3B-4, M-E3B-5, M-E3B-6, M-E3B-7, M-E3B-8.**

**Runtime:** a bancada é o substituto em node do navegador; a tela é a DT da ETAPA 11.

---

## ETAPA 11 — Validação consolidada e porta de runtime do shell (Complexidade: Média)

**Arquivos:** execução; tabela de findings deste PROMPT.

- [ ] **(shell)** `npm run lint` → exit 0 em tudo **menos** `check-dist`, que acusa `dist/ DEFASADO` pelos arquivos novos. Registrar o texto exato.
- [ ] Backend: `npm test` → **igual à baseline da ETAPA 0.4** (esta entrega não toca o backend); `npm run lint` e `npm run lint:docs` → exit 0.
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → `OK`.
- [ ] Registrar **`DT-VALIDATION-RUNTIME-PENDING-E3B-01`** na tabela de findings, com os três campos obrigatórios (`DT_GUIDE.md` §6.5):
  - **Comandos:** `npm run build > build.log 2>&1; echo $?` na raiz do shell; `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar`; depois `node tools/check-dist.js`.
  - **Output esperado:** build exit 0; `check-dist` → `OK — cadeia webapp/ → dist/ → .mtar em ordem`; e, no navegador autenticado (standalone **e** Work Zone), o roteiro abaixo.
  - **Bloqueador:** build e deploy do shell são atos do operador (`docs/new-app-guide.md` §10.4).

**Roteiro de tela da E3b — o que observar.** O tenant do DEV tem **89 regras**, **50 definições distintas** e **9 fontes** (medido em 2026-09-17; a auditoria de 2026-09-06 media 41 e 1 — quem citar aqueles números cita retrato vencido).

| # | Onde | O que tem de aparecer | O que era antes |
|---|---|---|---|
| U1 | Página de uma regra composta do pack | Construtor com a árvore em linhas indentadas; `Select` de operador com os 15 do dialeto; `ComboBox` de atributo com rótulo e marca de dado pessoal | árvore invisível; só `field/operator/value` |
| U2 | Construtor, montando `TODAS(eventType contém 'rolecollection'; NÃO(actorId começa com 'sb-'))` | O painel mostra o resumo servido e os campos `eventType, actorId`; o contador de nós e profundidade acompanha os limites servidos | não existia |
| U3 | Salvar | **Uma** requisição `PATCH Rules(<id>)` na aba de rede, com `definition` e as discretas `null`; 200; recarregar mantém a árvore | duas requisições, e a troca de modo era impossível |
| U4 | Editor JSON | Validar devolve `errorPath` no nó errado; Pretty-print reformata; Diff mostra publicado × rascunho lado a lado | não existia |
| U5 | Painel de política com aviso desligado e cooldown 0 | "não avisar" e "0 min" escritos; chave vazia diz "por regra" | campos em branco |
| U6 | Simulação por amostra colada, dois eventos, com explicação | `avaliados 2, casados 1`; a explicação do não-casado mostra `when.all[1].not` com resultado falso e **nenhuma coluna de valor** | só fonte ingerida |
| U7 | Simulação com base cortada | Veredito de piso e strip de aviso | dizia "Nenhum evento casaria" |
| U8 | Criar → modo composto | Navega para a página em estado de criação; nada gravado até o primeiro Salvar | só modo simples |

**Runtime:** a porta fecha quando o operador registrar aqui o output observado.

---

## ETAPA 12 — Revisão adversarial (Complexidade: Média)

**Arquivos:** tabela de findings deste PROMPT.

Entrega com máquina de modos, transformação ida-e-volta e mudança de contrato de gravação tem defeito que suíte verde não vê. Revisar com pelo menos estas seis lentes, cada achado submetido a céticos independentes antes de virar correção:

1. **Ida-e-volta que perde informação** — `toWhen(fromWhen(x))` sobre as **50 definições distintas do tenant real** (exportáveis pela sonda do droplet, molde da E3a), não só sobre as fixtures. Qualquer divergência é defeito.
2. **Caminhos podres** — depois de `addGroup`/`remove`/`setGroupType`, todo `path` de `tree>/rows` continua batendo com o JSON que `toWhen` produz? Um `path` obsoleto faz `_markErrorPath` marcar a linha errada.
3. **Corrida do debounce** — uma resposta lenta de `_describeDraft` pode sobrescrever o resultado de uma digitação mais nova?
4. **Troca de modo** — o conteúdo do modo abandonado sobrevive de verdade até o salvar? Trocar ida e volta perde alguma coisa?
5. **Payload** — existe algum caminho em que `origin`, `baselineProtected` ou um campo de conteúdo de regra de pack entre no `PATCH`? Incluir o caminho do `POST` da rota `ruleNew`.
6. **Vacuidade dos casos novos** — algum dos 15 casos passa sem asserção que discrimine? Rodar a contraprova: comentar o corpo do verbo exercitado e confirmar que o caso cai.

Findings reais entram na tabela e são corrigidos na mesma etapa; refutados entram com a refutação.

**Runtime:** n/a.

---

## ETAPA 13 — Sincronização de registries e estado do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/AUDITORIA_FRONTEND_2026-09-06.md` (shell), este PROMPT.

- [ ] `DT-CTX-AUDITORIA-FRONT-RESIDUO-01`: riscar **A4**, **A5** e **B11** com `arquivo:linha` do fecho (A4/B11 pela gravação em uma operação; A5 pelo rascunho completo na simulação). **B10** fecha com o veredito de piso. Restam os itens que a E3c fecha.
- [ ] `DT-CTX-UI-ENABLED-VS-VISIBLE-01`: acrescentar que os fragments novos nasceram na regra (escrita por `visible`, `enabled` só para estado); a DT **não** fecha — os outros sete apps continuam divididos.
- [ ] DTs novas desta execução (incluindo `F1-guia`, da tabela de guardas do §9) nascem na CONSOLIDADA **e** na PENDENTES no mesmo ato (PROMPT_GUIDE §7.2-b). DT pré-existente que esta execução resolveu → fechar via `/close-dt`.
- [ ] `docs/AUDITORIA_FRONTEND_2026-09-06.md` (shell): riscar os itens fechados com o `arquivo:linha` do fecho.
- [ ] Estado do par: com `DT-VALIDATION-RUNTIME-PENDING-E3B-01` aberta, nota no cabeçalho — `**Status (AAAA-MM-DD):** parcial — build/deploy do shell e roteiro U1–U8 pelo operador (DT-VALIDATION-RUNTIME-PENDING-E3B-01). Move para done/ após o operador registrar aqui o output observado.` O **PLAN fica** em `docs/work/`: é compartilhado com a E3c.
- [ ] `npm run gen:index` se algum `.md` nasceu/moveu; sempre `npm run lint:docs` → exit 0.
- [ ] **Âncora morta a corrigir** (medida em 2026-09-17): `docs/INDEX.md:148` cita `mav-context-engine-shell/tools/test-verbos-runtime.js:7644-8352` como o bloco `ctx-rules` da bancada. A faixa real hoje é **7664–8614**, e com esta entrega cresce de novo. Atualizar para a faixa medida no fecho.

**Runtime:** n/a.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação nos dois repositórios; confirma que o backend **já serve** as 15 capacidades e que a cadeia do shell está verde | Baixa | somente leitura |
| 1 | `model/definition-tree.js` + `tools/test-definition-tree.js` + cadeia + guia | Alta | `model/definition-tree.js`, `tools/test-definition-tree.js`, `package.json`, `docs/new-app-guide.md` |
| 2 | Gravação em **uma** operação: `PATCH` único com lista branca de campos; `errorPath` vira marca na linha | Alta | `controller/RuleObjectPage.controller.js` |
| 3 | Catálogo de atributos e forma do valor — primeiro leitor de `backend.attributes` e `formatter.isNumericOperator` | Média | `controller/RuleObjectPage.controller.js` |
| 4 | Construtor de árvore e formulário de agregação; modelos `tree`/`catalog`, `page>/mode`, indentação | Alta | `ConditionBuilder.fragment.xml`, `AggregateForm.fragment.xml`, `RuleObjectPage.view.xml`, controller, `css/style.css` |
| 5 | Editor JSON, Validar, Pretty-print e diff; `sap.ui.codeeditor` declarado e **provado** | Alta | `manifest.json`, `JsonEditor.fragment.xml`, view, controller |
| 6 | Painel de política e chave de supressão do catálogo; `false`/`0`/vazio como escolha | Média | `PolicyPanel.fragment.xml`, view, controller |
| 7 | Simulação em dois contextos, truncamento e explicação por nó | Alta | `DryRunSection.fragment.xml`, `ExplainDialog.fragment.xml`, controller |
| 8 | Rota `ruleNew` e criação em modo composto | Média | `manifest.json`, `CreateRuleDialog.fragment.xml`, os dois controllers |
| 9 | i18n nos dois bundles | Média | `i18n.properties`, `i18n_en.properties` |
| 10 | Bancada: 15 casos (`TC-E3-04..08, 10..17, 36, 37`) + a 7ª mutação | Alta | `tools/test-verbos-runtime.js` |
| 11 | Validação consolidada e `DT-VALIDATION-RUNTIME-PENDING-E3B-01` com o roteiro U1–U8 | Média | execução + tabela |
| 12 | Revisão adversarial (6 lentes, com a ida-e-volta sobre as 50 definições reais) | Média | tabela de findings |
| 13 | Sync de registries, âncora do `INDEX.md` e estado do par | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13. A 1 é independente (módulo puro). A 2 não depende da 1 em modo v1, mas depende dela para os modos novos, então vem depois. A 4 depende da 1 e da 3; a 5 depende da 4 (o construtor é a outra metade do editor); a 10 depende de tudo.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| | | | *(a preencher durante a execução — Diretiva 5)* | | |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| | | *(a preencher durante a execução)* | | |

## Pré-condições medidas em 2026-09-17 (o que a E3a deixou pronto)

Estas foram verificadas contra o código vivo antes da redação deste PROMPT. Se alguma tiver mudado, a ETAPA 0 acusa.

| # | O que | Situação |
|---|---|---|
| P-1 | As 15 capacidades da DSL servidas por `ruleDslCapabilities()` | ✅ Todas as 8 que este PROMPT consome, mais 7 outras. **A E3b não tem etapa de backend.** |
| P-2 | `apps/shared/rule-policy.js`, `rule-summary.js`, `tools/test-rule-policy.js`, `tools/test-rule-summary.js`, `tools/check-registros-servidos.js` | ✅ Existem e estão na cadeia `check:front` — o PLAN os marcava como "NOVO"; quem os criou foi a E3a |
| P-3 | `formatter.js` sem registries literais; `usesValue`/`isListOperator`/`isNumericOperator` sobre `oCaps` | ✅ Feito na E3a — TC-E3-19 nasce verde |
| P-4 | `enabled="{app>/canManage}"` no `ctx-rules` | ✅ **0 ocorrências** — a E3a migrou a única (o botão de simular); TC-E3-28 nasce verde |
| P-5 | Cadeia do shell verde e bancada em 247 casos (piso 200) | ✅ `npm run lint` exit 0 em 2026-09-17 |
| P-6 | `model/definition-tree.js`, `tools/test-definition-tree.js`, rota `ruleNew`, `sap.ui.codeeditor` | ⬜ **Nenhum existe** — são o trabalho desta entrega |
| P-7 | `backend.attributes()` e `formatter.isNumericOperator` com consumidor | ⬜ **Zero consumidores hoje** — a ETAPA 3 é o primeiro leitor dos dois |
