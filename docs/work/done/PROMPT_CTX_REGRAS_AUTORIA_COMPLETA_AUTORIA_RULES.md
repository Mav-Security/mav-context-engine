# PROMPT — E3b: autoria completa no ctx-rules — construtor de árvore, agregação, editor JSON, política e simulação em dois contextos (REGRAS_AUTORIA_COMPLETA · AUTORIA_RULES)

**Status (2026-09-23):** **concluído.** ETAPAs 0–13 executadas e as três portas atravessadas. *Checklist:* `check-prompt-validacoes --prompt` OK. *Suíte:* shell `npm run lint` exit 0 com **271 casos** (linha de base 247); backend `npm test` `79 suíte(s): 78 pass, 0 fail, 1 skip`. *Runtime:* build RC 0 com `check-dist` OK, deploy `Process finished.`, artefatos baixados do **app-host** idênticos ao `dist/` por sha256, 13 casos do módulo **publicado** verdes, bundles iguais à fonte, serviço 401 sem token — e o roteiro **U1–U8 confirmado pelo operador na tela**, depois de duas rodadas de correção que o olhar dele gerou (F-47..F-57). `DT-VALIDATION-RUNTIME-PENDING-E3B-01` **fechada** ([RESOLVIDA §62](DIVIDA_TECNICA_RESOLVIDA.md)). O **PLAN fica** em `docs/work/`: é compartilhado com a E3c.

**Ref:** [PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md](../PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) — §0 (P1, P2, P4, P6, P7), §3.2, §3.3, §3.4, §3.6 (lado da regra), §4.4 (`definition-tree.js`), §4.5, §4.6 (página, construtor, agregação, editor, política, simulação, criação), §4.8, §4.9, §5.1 (TC-E3-03..08, 10..17) e §8 (linha **E3b**) são a fonte da verdade; este PROMPT executa, não re-decide. Master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §9.4 (RF-RUL-03, 04, 05, 06, 07, 08, 09, 10; RF-COM-01, RF-COM-02, RF-COM-03). Contrato: [docs/api/01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) §"Modo árvore", §"Modo agregação", §"Capacidades, descrição e diagnóstico". Norma de UI do shell: `mav-context-engine-shell/docs/qualidade-ui.md` (§6, §10, §13, §18, §22) e `mav-context-engine-shell/docs/new-app-guide.md` (§9 cadeia de guardas, §10 armadilhas).
**Irmão anterior:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md) (E3a) — concluída e arquivada em 2026-09-19, com os consertos de 2026-09-18 no ar e a confirmação visual do operador. As âncoras do `ctx-rules` que este PROMPT cita foram re-medidas em 2026-09-18, depois desses consertos.
**Resultado:** o `ctx-rules` deixa de ser um editor de condição única. (1) Uma regra composta é montada na tela como lista indentada de grupos `TODAS`/`QUALQUER`/`NÃO` e folhas, por um módulo puro provado em node, com atributo escolhido do catálogo servido, operador das capacidades servidas e o campo de valor na forma que o operador exige. (2) Uma regra de agregação tem janela, agrupamento, métrica, campo distinto e limiar, todos do vocabulário servido. (3) O mesmo conteúdo abre num editor JSON com Validar, Pretty-print e o diff rascunho × publicado lado a lado. (4) Salvar é **uma** requisição `PATCH Rules(ID)` com o estado completo, que troca de modo sem passo intermediário — hoje são duas e a troca de modo é impossível pela action. (5) O painel de política mostra criticidade, aviso, cooldown e chave de supressão por atributos, com `false`, `0` e lista vazia aparecendo como escolha, não como campo em branco. (6) A simulação passa a ter dois contextos — fonte ingerida e amostra colada — sempre com a definição completa do rascunho, com truncamento sinalizado e explicação por nó. (7) Criar regra composta ou de agregação navega para a rota nova `ruleNew`, sem inventar condição-placeholder.

**As três portas (atravessadas em 2026-09-23):** *Checklist:* `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → OK. *Suíte:* **(shell)** `npm run lint` exit 0 com a bancada acima da linha de base de **247 casos** e as mutações declaradas discriminando; backend inalterado (`npm test` igual à baseline). *Runtime:* build, deploy e sessão autenticada do shell pelo executor, em ciclo (norma `1.7.0`); só o juízo do operador (U1, U4) e os itens `aguarda degrau 4` ficam na `DT-VALIDATION-RUNTIME-PENDING-E3B-01`.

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
9. **Dois repositórios, duas leis** — Esta entrega é **inteiramente do shell**. O backend **não muda**: os 15 campos de `ruleDslCapabilities()` que a tela consome já são servidos (medido em 2026-09-17). Comandos do shell rodam em `mav-context-engine-shell/` e vêm marcados **(shell)**; nas validações estáticas os caminhos aparecem como `../mav-context-engine-shell/…` para `check-prompt-validacoes --prompt` resolver a partir da raiz do backend. **Build, deploy e sessão autenticada são do executor** (`PROMPT_GUIDE` §5.4, desde `1.7.0`): a porta de runtime fecha pelo ciclo, e a `DT-VALIDATION-RUNTIME-PENDING-E3B-01` carrega só o juízo do operador e os itens `aguarda degrau 4`.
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
7. **Deploy não é parada, nem no shell** — aqui **não há** deploy de backend (Diretiva 9); o build, o deploy e a sessão autenticada do shell são do executor, em ciclo (`PROMPT_GUIDE` §5.4, desde `1.7.0`).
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
- [ ] `ls docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` → existe. A E3a foi concluída e arquivada em 2026-09-19; as âncoras do `ctx-rules` que este PROMPT cita são as de depois dela e dos consertos de 2026-09-18.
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
- [x] **(shell)** `grep -c "^treeRefusal_" apps/ctx-rules/webapp/i18n/i18n.properties` → **6**. Eram cinco na redação; a revisão adversarial da ETAPA 12 acrescentou a sexta (`alvoInvalido`), porque duas recusas distintas vinham com a mensagem do `not` unário e mandavam o autor procurar um problema que não existia (finding F-40).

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

- [x] **(shell)** `node tools/test-verbos-runtime.js | tail -2` → `OK — nenhum caso falhou (266 = soma das parcelas, piso 200)`. São 250 da linha de base + 15 desta etapa + 1 da revisão adversarial (`TC-E3-09`, o salvar operacional de regra de pack — finding F-33).
- [x] **(shell)** `grep -o "TC-E3-[0-9]*[a-z]*" tools/test-verbos-runtime.js | sort -u | wc -l` → **23**. A composição é outra que a prevista, e a diferença está registrada em F-43: **7** pré-existentes na bancada e **16** novos, porque o identificador da suíte do módulo (`TC-E3-03`) é de outro arquivo — o módulo é puro, e carregá-lo num arnês de tela mediria o arnês.
- [ ] **(shell)** TC-E3-19 (regressão): `grep -cE "OPERATORS|CRITICALITIES|ORIGINS" apps/ctx-rules/webapp/model/formatter.js` → **0**; `grep -c "oCaps" apps/ctx-rules/webapp/model/formatter.js` → **≥ 3**.
- [ ] **(shell)** TC-E3-28 (regressão): `grep -c 'enabled="{app>/canManage}"' apps/ctx-rules/webapp/view/*.xml apps/ctx-rules/webapp/view/fragments/*.xml` → **0**.
- [x] **As oito mutações declaradas**, cada uma derrubando **exatamente** o caso nomeado e revertida por texto. As duas primeiras correram na ETAPA 1, sobre a suíte do módulo; as seis restantes correram **aqui**, porque cinco delas (M-E3B-3, 4, 5, 6, 8) têm como alvo casos que esta etapa cria — rodá-las cedo não provaria nada, e está registrado em F-18, F-25 e F-31.

| Mutação | O que remove | Caso que cai |
|---|---|---|
| M-E3B-1 | a omissão de `value` na folha por atributo | `TC-E3-03`, caso 7 |
| M-E3B-2 | a conferência de `not` unário | `TC-E3-03`, caso 3 |
| M-E3B-3 | o catálogo da conjunção que abre o conteúdo | `TC-E3-36` |
| M-E3B-4 | a exigência de definição válida na volta ao construtor | `TC-E3-07` |
| M-E3B-5 | o zero como escolha no texto do intervalo | `TC-E3-17` |
| M-E3B-6 | a leitura do corte da base | `TC-E3-15` |
| M-E3B-7 | a ausência de `origin` no corpo | `TC-E3-04` |
| M-E3B-8 | a republicação das marcas do catálogo | `TC-E3-36` **e** `TC-E3-41` (o caso irmão da entrega anterior, que mede a mesma sede — reforço, não ruído) |

- [x] **Mais duas, vindas da revisão adversarial da ETAPA 12**, pelas correções que ela obrigou: **M-E3B-9** (tirar a barreira que mantém os campos de conteúdo fora do corpo em regra de pack) derruba `TC-E3-09`; **M-E3B-10** (mandar a localização do erro pelo verbo de function em vez do de descrição) derruba `TC-E3-06`.
- [x] **Enumeração completa das mutações desta entrega:** M-E3B-1, M-E3B-2, M-E3B-3, M-E3B-4, M-E3B-5, M-E3B-6, M-E3B-7, M-E3B-8, M-E3B-9, M-E3B-10 — todas executadas, cada uma derrubando o caso nomeado acima e revertida por texto.

**Runtime:** a bancada é o substituto em node do navegador; a tela é a DT da ETAPA 11.

---

## ETAPA 11 — Validação consolidada e porta de runtime do shell (Complexidade: Média)

**Arquivos:** execução; tabela de findings deste PROMPT.

- [ ] **(shell)** `npm run lint` → exit 0 em tudo **menos** `check-dist`, que acusa `dist/ DEFASADO` pelos arquivos novos. Registrar o texto exato.
- [ ] Backend: `npm test` → **igual à baseline da ETAPA 0.4** (esta entrega não toca o backend); `npm run lint` e `npm run lint:docs` → exit 0.
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → `OK`.
- [x] Registrar **`DT-VALIDATION-RUNTIME-PENDING-E3B-01`** na forma da norma `1.7.0` (`DT_GUIDE.md` §6.5 — só juízo do operador e itens `aguarda degrau 4`; build, deploy e sessão são do executor):
  - **Prova de máquina (executor):** `npm run build > build.log 2>&1; RC=$?; echo $RC` → 0 e `tail -1 build.log` → `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n`; `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → `Process finished.`; `/sessao-dev` com os oito artefatos da E3b baixados de `dist/` idênticos à fonte (`model/definition-tree.js`, `view/fragments/{ConditionBuilder,AggregateForm,JsonEditor,PolicyPanel,ExplainDialog}.fragment.xml`, `controller/RuleObjectPage.controller.js`, `manifest.json` com `sap.ui.codeeditor`).
  - **`aguarda degrau 4` (comportamento, até `PLAN_CTX_FERRAMENTAL_NAVEGADOR`):** U2, U3, U5, U6, U7, U8 do roteiro abaixo.
  - **Juízo do operador:** U1 — na página de uma regra composta do pack, o construtor indentado ficou **legível** (antes: só `field/operator/value`); U4 — a barra de modo está **no lugar certo** da seção de definição, acima dos campos (antes: não existia).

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
- [x] Estado do par: a `DT-VALIDATION-RUNTIME-PENDING-E3B-01` **fechou** em 2026-09-23, com o operador confirmando U1–U8 na tela. O PROMPT foi arquivado em `docs/work/done/`; o **PLAN permanece** em `docs/work/`, porque é compartilhado com a E3c (`/close-dt` FASE 4 item 2: PLAN-pai com irmão em curso não se move).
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
| F-01 | 0 | Baixa | O PROMPT irmão da E3c existe em `docs/work/` mas nunca foi executado: sem linha `Status`, tabela de findings ainda com o texto de gabarito e nenhum arquivo do `ctx-matrices` tocado | Nenhum — a fronteira da Diretiva 5 do §10.2 é sobre a E3c **executada**; par não aberto não gera dúvida de fronteira | Nenhuma. Não é parada; registrado para a última etapa saber que o PLAN fica em `docs/work/` (par parcial, compartilhado) |
| F-02 | 0 | Baixa | As quatro citações `arquivo:linha` do caminho de gravação estão **+35 linhas** defasadas: `onSave` citado em `:779` está em `:814`, o `PATCH` de `connectorType: null` citado em `:860` está em `:895`, `UpsertSimpleRule` citado em `:874` está em `:909`, `canEditContent` citado em `:749` está em `:784` | Nenhum na execução: o deslocamento é **uniforme** e os quatro símbolos continuam únicos no arquivo, então a âncora resolve por símbolo | Nenhuma no PROMPT (documento de trabalho, não norma citável). A ETAPA 2 navega por símbolo, não por número |
| F-03 | 0 | Baixa | A árvore do shell está **mais limpa** que a esperada pelo PROMPT: 3 arquivos modificados, nenhum em `apps/ctx-rules/` — a E3a já entrou por completo | Nenhum — a linha de base mede o produto, não um meio-termo | Nenhuma |
| F-04 | 0 | Baixa | A ETAPA 0.3 declara 5 identificadores `TC-E3-*` pré-existentes na bancada; existem **8** | Nenhum — a aritmética da ETAPA 10 (23 = 8 + 15) já parte do número certo, então quem diverge é a frase da ETAPA 0, não a meta | Nenhuma. A meta de 23 identificadores distintos continua valendo como escrita |
| F-05 | 1 | Média | A tabela de guardas do §9 do `docs/new-app-guide.md` está desalinhada da cadeia `check:front` **nos dois sentidos**: três guardas rodam e não aparecem nela (`test-rule-policy`, `test-rule-summary`, `test-scope-filter`) e três linhas listadas não pertencem à cadeia (`check-workspaces`, `check-deps`, `check-apps` são scripts npm irmãos, encadeados antes dela no `npm run lint`) | Quem lê o guia para entender o que a cadeia cobra encontra três guardas invisíveis e três falsos membros — o guia deixa de ser o mapa da cadeia | Esta entrega **acrescenta** a linha de `test-definition-tree` na posição certa da cadeia e **não** fecha a lacuna inteira: o escopo do guia é decisão do operador. Ver `DT-CTX-SHELL-GUIA-GUARDAS-DESALINHADO-01` |
| F-06 | 1 | Baixa | `addLeaf` não confere `maxDepth`, por contrato: a tabela de contratos dá a recusa de profundidade a `addGroup` e só a ele. Uma folha pendurada num grupo que já está **exatamente** no teto nasce um nível abaixo dele e é recusada pelo servidor, não pela tela | Baixo e bem sinalizado: o servidor recusa com `errorPath` no nó exato, e a ETAPA 2 marca a linha certa. Só alcançável com 8 níveis de grupos aninhados | Nenhuma nesta entrega — o PROMPT executa, não re-decide um contrato que declarou. Ver `DT-CTX-RULES-ADDLEAF-SEM-TETO-DE-PROFUNDIDADE-01` |
| F-07 | 1 | Baixa | `check-dist` fica **vermelho** a partir da primeira edição em `webapp/`, porque os apps são servidos de `dist/`. É o comportamento correto da guarda, não defeito | A cadeia `npm run lint` fecha em 1, e a primeira guarda vermelha esconde as seguintes — ao diagnosticar, as restantes rodam direto | Nenhuma nesta execução, e por regra: build e deploy do shell são atos do **operador** (Diretiva 9). A guarda volta ao verde no rebuild dele, e é isso que a dívida de runtime carrega. Durante a entrega, cada etapa rodou a cadeia inteira e conferiu que **só** esta guarda acusa |
| F-08 | 2 | **Alta** | A recusa `rule_definition_invalid` (400) **não carrega `errorPath` estruturado**. O construtor de erros do servidor devolve `{code, status, message}` e nada mais: o caminho do nó existe só como prefixo do texto da mensagem. `errorPath` é campo da **função de descrição**, não do erro | Sem isso, ligar a recusa à linha da condição exigiria parsear a mensagem no cliente — exatamente o que o servidor evitou ao publicar a extração do caminho do seu lado, e que o comentário dele nomeia como contrato acidental | `onSave`, ao receber `rule_definition_invalid`, pergunta o caminho à função servida de descrição, com a mesma definição que acabou de ser recusada. As duas portas compilam com o mesmo vocabulário, então o caminho é o mesmo. Custa uma requisição, e só no caminho de erro |
| F-09 | 2 | Média | A validação `grep -cE "origin:|baselineProtected" … → 0` **não pode** dar 0: `baselineProtected` tem quatro leituras legítimas e pré-existentes no controller — o estado semente, duas escritas de estado de página e a leitura que trava a edição. Elas são o caminho de LEITURA, e tirá-las cegaria a tela sobre baseline protegida | A checagem, como escrita, reprovaria o código correto e induziria a apagar uma guarda de edição para ficar verde | Medido onde o invariante de fato vive — o corpo do montador do payload: `sed -n '/_savePayload: function/,/^    },$/p' … \| grep -cE "origin\|baselineProtected"` → **0**, e os 12 campos que ele monta conferidos um a um |
| F-10 | 2 | Baixa | Duas contagens da ETAPA 2 ficaram acima do previsto por motivo legítimo: `_markErrorPath` dá **3** (definição + o `catch` do salvar + o validador local dos modos compostos, que marca a linha em falta em vez de abrir caixa de diálogo) | Nenhum — a contagem prevista supunha um só consumidor | Nenhuma. A meta real é "nenhuma recusa sem linha marcada", e o terceiro call site a cumpre |
| F-11 | 2 | Média | A ETAPA 2 pede a validação local de agregação sem chave de agrupamento, que marca um campo do formulário criado só na ETAPA 4. `check-view-integrity` recusa: marca em id que nenhuma view declara não marca nada, e a recusa ficaria muda | A cadeia do shell ficaria vermelha entre as ETAPAs 2 e 4, e a primeira guarda vermelha esconde as seguintes | A conferência vai junto do campo que ela marca, na ETAPA 4. Nada se perde no tempo: o modo de agregação só é alcançável a partir da ETAPA 4, então não existe instante em que a falta deixasse de ser vista |
| F-12 | 2 | Média | A faixa de erro da definição nasceu **escrita e sem leitor**, e `check-modelo-sem-leitor` recusou as três escritas. A guarda oferece o escape declarado `MODELO-SEM-LEITOR: motivo` | Escrever estado que ninguém lê é a forma silenciosa de a recusa do servidor sumir da tela | Estendido, não allowlistado: a faixa ganhou binding na seção de definição que já existia, com `visible` pelo próprio texto. A recusa do servidor passa a ser visível já na ETAPA 2, e não só na 4 |
| F-13 | 2 | Média | A dependência AMD nova derrubou **dois** harnesses da bancada, não um: além do citado na Diretiva 12, há um segundo instanciador do mesmo controller, o que roda o ciclo de vida de verdade com o dublê completo de modelo | Sem o segundo dublê, dois casos de ciclo de vida caem com erro nominal sem relação com a mudança | Os dois ganharam o módulo **real**, no mesmo turno da dependência. Bancada de volta a 250 casos |
| F-14 | 2 | Baixa | Acrescentar a faixa na view deslocou 14 linhas e quebrou uma âncora `arquivo:linha` numa **norma** do shell, que citava a linha de um `noDataText` | `check-ancoras` reprova, e a norma passaria a apontar para a linha errada | Re-citada por símbolo único em vez de número, que é o que a própria guarda recomenda e o que não quebra na próxima edição da view |
| F-15 | 3 | Baixa | A validação pede `grep -c "catalogFailed" … → ≥ 2` no controller, mas o **molde que ela manda seguir** tem uma só: `capsFailed` é escrita uma vez e lida uma vez, e a leitura mora na **view**, não no controller | A contagem reprovaria a paridade que a própria etapa exige | Medida a paridade de fato, que é o invariante: `capsReady`/`catalogReady` têm 2 assentos no controller e 0 na view; `capsFailed`/`catalogFailed` têm 1 e 1. As quatro marcas seguem o mesmo molde, e nenhuma está no estado semente |
| F-16 | 3 | **Alta** | O dublê de backend da bancada servia `attributes` devolvendo lista **vazia**. Com a etapa em pé, vazio é falha — a página trava o conteúdo em leitura —, então um caso de ciclo de vida passou a medir o estado de erro achando que media o normal, e caiu | Diretiva 12 pedia que todo dublê ganhasse `attributes`; ele tinha o verbo e não tinha o dado. Um dublê vazio é pior que ausente: ele não falha nominalmente, ele mente | O dublê servido passou a devolver um catálogo de quatro atributos, com tipo e marca de dado pessoal, ao lado das capacidades que ele já servia. Bancada de volta a 250 |
| F-17 | 3 | Média | `catalogFailed` nasceu sem leitor, como a faixa de erro da ETAPA 2, e pela mesma razão: a faixa que explica é da view | Sem faixa, o conteúdo trava em leitura **sem dizer por quê** — o estado mudo que o caminho das capacidades já rejeitava | Faixa própria, com causa própria: juntar as duas na mensagem das capacidades tiraria do usuário exatamente o que não respondeu. A chave de i18n entrou nos **dois** bundles agora, por script Node em arquivo, e não na ETAPA 9: adiar deixaria chave crua na tela em todo estado intermediário |
| F-18 | 3 | Baixa | As mutações M-E3B-3 e M-E3B-8 têm como alvo um caso de bancada (`TC-E3-36`) que a **ETAPA 10** cria | Rodá-las aqui não provaria nada: não há caso para ficar vermelho | Executadas na ETAPA 10, junto do caso que elas derrubam |

| F-19 | 4 | Média | A etapa manda tornar o `SimpleForm` da definição visível **só** no modo simples. Ele carrega também nome, descrição, criticidade, tipo de conector e o interruptor de ativa — campos de TODOS os modos. Segui-la ao pé da letra faria nome e criticidade sumirem ao trocar para composta | A regra ficaria sem nome editável em dois dos três modos, e a criticidade sumiria até a ETAPA 6 movê-la para o painel de política | Condicionados apenas os três campos que são do modo simples — atributo, operador e valor —, cada um com o rótulo e o contêiner dele. O resto do formulário continua visível nos três modos, e a ETAPA 6 move criticidade e tipo de conector para o painel |
| F-20 | 4 | Baixa | O `placeholder` da caixa de lista do construtor foi recusado pela norma §3 (placeholder só em campo de busca) | — | Seguido o precedente do próprio app para a mesma regra de preenchimento: dica visível ABAIXO do campo, que continua legível depois de o autor começar a digitar. A chave de placeholder foi retirada dos dois bundles |
| F-21 | 4 | Baixa | Passar o tipo do grupo novo por dado customizado exigiria um namespace de extensão que **nenhum** arquivo do shell usa hoje | Estrear um namespace por um parâmetro constante | O grupo novo nasce em `TODAS` e o autor troca o tipo no `Select` do próprio grupo, que já existe na linha. Um botão por tipo encheria a linha de três botões para uma escolha que já tem campo |
| F-22 | 4 | Média | O tradutor de operador do app recebe **dois** argumentos (o bundle e a chave), e um template de XML não passa dois | Sem isso, os operadores apareceriam como chave crua (`eq`, `notContains`) nos `Select` do construtor e do limiar | Três tradutores de um argumento no controller, que leem o bundle por conta própria. Chave sem tradução aparece como está — falha visível, nunca item em branco. Nenhum deles decide o que a lista contém: as listas continuam sendo as servidas |
| F-23 | 4 | Média | Mais **três** alvos da bancada montavam os modelos da página à mão e não tinham o modelo do construtor. Mesma classe do F-13 | Três casos de diagnóstico caíam com erro nominal sem relação com o que mediam | Os três ganharam o modelo, semeado pelo mesmo estado que o controller usa. Bancada de volta a 250 |
| F-24 | 5 | **Alta** | A prova de que a biblioteca do editor resolve, como escrita, **não pode** passar: ela procura a biblioteca na árvore local, e este repositório **não tem UI5 local nenhum** — a pasta de bibliotecas do UI5 não existe em `node_modules`, e ainda assim as cinco libs que os apps já usam funcionam | Seguida ao pé da letra, a verificação declararia premissa caída e pararia a entrega por uma ausência que também vale para `sap.uxap` e `sap.ui.layout`, que estão em produção | Medido onde o app de fato resolve: o roteador serve a biblioteca de uma distribuição SAPUI5 em versão **fixada**, e nela `sap/ui/codeeditor/library.js` responde 200 — o mesmo código que `sap/uxap` e `sap/ui/layout`, as duas já em uso. Premissa **de pé**, sem parada |
| F-25 | 5 | Baixa | A mutação M-E3B-4 tem como alvo um caso de bancada que a **ETAPA 10** cria. Mesma situação do F-18 | Rodá-la aqui não provaria nada | Executada na ETAPA 10, junto do caso que ela derruba |

| F-26 | 6 | Média | A etapa move criticidade e tipo de conector para o painel de política, e a chave de supressão estreia editável. Mas a chave **não estava** na comparação com a versão publicada | Trocar por qual combinação a regra se cala não acenderia tarja nenhuma: a tela diria "publicado" enquanto o motor continua se calando pela chave ANTIGA, e um incidente amplo ficaria escondido atrás do primeiro aviso. É a mesma classe do defeito que a afinidade de conector já tinha fechado | A comparação ganhou a chave, com a mesma normalização de ausência — a versão omite a chave quando não há nenhuma, então ausência e lista vazia colapsam. `TC-E3-08` mede os dois lados |
| F-27 | 7 | **Alta** | A recusa de versão publicada valia para **toda** simulação. Com a amostra colada, isso fecharia o único caminho que uma regra recém-criada tem para ser experimentada — ela não tem versão nem base | Uma regra nova nasceria sem nenhuma forma de ser testada antes de publicar, que é o oposto do que a simulação existe para oferecer | A exigência passou a valer só onde faz sentido: contexto de fonte com a regra gravada. Colando amostra, o alvo é sempre o rascunho, porque perguntar sobre a versão publicada usando eventos que o autor acabou de escrever responde outra pergunta. `TC-E3-14` mede com a regra **não** publicada |
| F-28 | 7 | Média | Um alvo de bancada do caminho de simulação não tinha o tradutor de bundle, e a etapa passou a traduzir a política do resultado | O caso estourava antes de medir o que mede | O alvo ganhou o tradutor. Mesma classe de F-13, F-16 e F-23: **quatro** correções de harness nesta entrega, todas pela mesma causa — a bancada monta alvos à mão em vários pontos, e cada superfície nova do controller alcança todos eles |
| F-29 | 8 | Média | O módulo de backend do app não tinha verbo de **criação**: só leitura, action, `PATCH` e `DELETE` | O primeiro salvar de uma regra composta não teria por onde sair. A action de criação rápida não serve: ela descarta `null`, então as três colunas discretas nasceriam preenchidas e a regra nasceria em dois modos ao mesmo tempo | Verbo de criação acrescentado no molde exato do `PATCH`, pelo mesmo transporte que resolve CSRF, nova tentativa e idioma |
| F-30 | 9 | Baixa | As chaves de i18n **não** foram deixadas para esta etapa: cada uma entrou junto da etapa que a usa | Adiar deixaria chave crua na tela em todo estado intermediário, e a cadeia ficaria verde sobre uma tela que mostra identificadores | A etapa virou o que de fato restava: conferir paridade, renomear o prefixo das recusas para o vocabulário declarado, e ligar as sete ajudas novas a botões. Sem os botões, as ajudas seriam texto que ninguém alcança — mecanismo inerte |
| F-31 | 10 | Média | Quatro das oito mutações declaradas (M-E3B-3, 4, 5, 6, 8) têm como alvo casos que esta etapa cria, mas estavam prescritas nas ETAPAs 3, 5, 6 e 7 | Rodá-las cedo não provaria nada: não havia caso para ficar vermelho | Todas executadas aqui, **cada uma derrubando exatamente o caso nomeado** e revertida por texto. M-E3B-8 derrubou também o caso irmão da entrega anterior, que mede a mesma sede — reforço, não ruído |

| F-32 | 12 | **Crítica** | **Lente 1 (ida-e-volta sobre as definições reais).** Uma condição cuja raiz é uma **folha nua** — `{field, op, value}` sem grupo em volta — era tratada como "sem condição": a ida-e-volta a trocava por um grupo vazio. Três definições reais do produto têm essa forma, e o motor a aceita | **Perda silenciosa de conteúdo.** O autor abria a regra, salvava sem tocar em nada, e a regra gravava DIFERENTE do que estava. Nada na tela denunciava: o construtor mostrava um grupo vazio como se a regra não tivesse condição. As fixtures do teste não pegavam, porque foram escolhidas por quem escreveu o teste | A raiz passou a ser percorrida como qualquer nó, e a folha nua vira uma linha de folha na raiz, com ida-e-volta exata. Como uma folha não tem onde pendurar irmão, a troca de tipo passou a **envolver** um nó em grupo em vez de recusar, e a linha da raiz oferece esse controle. Caso 11 do módulo mede os dois lados. **Verificado em 58 definições distintas** colhidas dos packs e das fixtures do backend: ida-e-volta exata em todas, nenhum caminho podre |
| F-33 | 12 | **Crítica** | **Lente 5 (corpo da gravação).** O corpo emitia os **sete** campos de conteúdo sempre. Numa regra de content pack o servidor os recusa por PRESENÇA — e o botão de salvar aparece por estar em edição, enquanto o estado operacional é editável em regra de pack por decisão de produto | **Toda gravação operacional numa regra de pack era impossível pela tela.** Silenciar uma regra barulhenta do pack — o caso que o backend declara ser do cliente, para que "imutável" não obrigue ninguém a copiar o pack inteiro — colhia uma recusa nomeando sete campos que ninguém tocou, com os valores que o próprio servidor gravou. Eu supus que a barreira de tela tornava o caminho inalcançável; ela não torna | Em regra de pack o corpo carrega **só** o estado operacional. `TC-E3-09` mede os dois lados: nenhum campo de conteúdo vaza, e o que o cliente pode mudar chega. Mutação **M-E3B-9** derruba o caso |
| F-34 | 12 | **Alta** | **Lente 5.** A localização do erro de definição saía pelo verbo de **function** do módulo de backend, que emite GET com um parâmetro só. A descrição é **action**, e só aceita POST | A requisição morria, o `catch` a engolia, e a marca na linha **nunca** aparecia. O recurso inteiro ficava inerte — com a bancada verde, porque o caso dublava o verbo errado e media o dublê em vez do código | Passou ao verbo de descrição, que é POST, como os outros cinco pontos do app já faziam. O caso passou a dublar esse verbo e a **falhar** se a chamada sair pelo outro. Mutação **M-E3B-10** derruba o caso |
| F-35 | 12 | Média | **Lente 5.** A chave de supressão estava oferecida como campo **operacional**, e o servidor a lista entre os campos de conteúdo | Numa regra de pack o usuário podia mexer nela e a gravação recusava — pior que o campo estar bloqueado, porque a recusa nomeia um campo que ele de fato mexeu | Passou a acompanhar a edição de conteúdo, como a criticidade e o tipo de conector ao lado dela |
| F-36 | 12 | Média | Uma edição minha deixou um byte **NUL** no controller, e com ele o `ripgrep` passou a tratar o arquivo como binário e a interromper buscas em silêncio | Busca truncada sem aviso em revisões futuras. Conferido: as contagens desta entrega foram feitas com `grep` do GNU, que não trunca, e foram **remedidas** uma a uma depois da limpeza — todas idênticas | O separador virou uma serialização legível. O arquivo voltou a ser reconhecido como fonte JavaScript |
| F-37 | 12 | Baixa | **Lentes 3 e 4** sem achado, exercitadas com arnês próprio: resposta atrasada de uma digitação antiga **não** sobrescreve o veredito de uma mais nova, e o conteúdo dos três modos sobrevive à ida e volta entre eles, inclusive o formulário de agregação | — | Nenhuma. Registrado para que a ausência de achado seja verificável |

| F-38 | 12 | **Alta** | **Lente 2 (caminhos podres).** O invariante central **resistiu**: em 360.796 verificações sobre 19.000 sequências aleatórias com semente determinística, nenhuma linha apontou para nó inexistente ou de tipo divergente, e a contagem de nós e a profundidade bateram em todas. Mas a varredura achou que `addLeaf` **não confere o teto de profundidade** — e é alcançável pela tela: oito grupos aninhados, e a nona folha entra, com o contador exibindo "profundidade 9/8" sem estado de erro | É exatamente a falha que o cabeçalho do módulo diz existir para impedir: uma tela que aceita um nível a mais do que o servidor grava, com o erro aparecendo só no salvar, com a árvore já montada. Eu a tinha registrado como dívida de prioridade baixa por fidelidade ao contrato escrito; medida, ela é alcançável | A conferência de profundidade saiu de `addGroup` e passou à porta comum dos dois acréscimos — a profundidade vale para TODO nó, folha inclusive, que é como o motor conta. Caso 13 do módulo mede os dois lados. A dívida `DT-CTX-RULES-ADDLEAF-SEM-TETO-DE-PROFUNDIDADE-01` **nasce já fechada** e sai dos registries |
| F-39 | 12 | **Alta** | **Lente 2.** A ida-e-volta **apagava** `value: ""` e `value: []`. O motor ACEITA gravar os dois — vazio é presença, não ausência —, mas depois da volta o nó perdia a chave, e o mesmo servidor passava a recusar a regra por falta de valor | O autor abria uma regra viva, não tocava em nada, salvava, e colhia um erro que a **tela fabricou**. A validação local não pega: ela só exige valor em operador de lista | A linha passou a guardar a FORMA em que o valor estava — lista, escalar ou ausente — e a emissão a respeita. Valor que nunca esteve continua não sendo emitido, e aí quem nomeia a falta é o servidor, que é o certo. Caso 12 do módulo mede os três estados |
| F-40 | 12 | Média | **Lente 2.** Três recusas distintas respondiam com o motivo do `not` unário: caminho que não resolve, alvo que é folha, e tipo de grupo fora do dialeto. Esta última, além de mal nomeada, **destruía a condição** com resposta de sucesso — o nó virava uma chave que ninguém reconhece, passava a ser lido como folha, e os filhos sumiam | A mensagem mandava o autor procurar um `not` que a linha não tem. E o caminho de destruição, ainda que hoje inalcançável pela tela (os três itens são estáticos no XML), existia num módulo puro de contrato público | Motivo próprio (`alvoInvalido`) para as três, com chave nos dois bundles, e guarda de tipo na troca e no acréscimo de grupo. Caso 13 mede a recusa **e** que as linhas de origem não foram mutadas |
| F-41 | 12 | Baixa | **Lente 2.** A operação de envolver um nó em grupo — criada nesta mesma etapa para dar saída à folha nua na raiz — crescia a árvore sem consultar teto nenhum, porque não recebia os limites | Latente: o controle que a dispara só aparece na folha da raiz, onde envolver leva de 1 para 2 nós. Vira real no dia em que ele aparecer em folha não-raiz | A operação passou a receber os limites servidos e a aplicar os dois tetos, como as irmãs |
| F-42 | 12 | Baixa | **Lente 2, divergências de ida-e-volta julgadas e NÃO corrigidas:** item de lista com quebra de linha dentro vira dois itens (inerente a "um valor por linha", que é o desenho do campo); lista de números vira lista de textos (o motor compara com coerção, e o caso é raro); item de lista vazio some; nó com duas composições ao mesmo tempo perde uma (forma que o servidor recusa gravar, então não existe no produto) | Nenhum alcançável com dado que o produto grave, exceto o primeiro, que é o desenho do campo | Nenhuma. Registradas para que a escolha seja visível, e não descoberta de novo na próxima revisão |
| F-43 | 12 | Baixa | O identificador que o PROMPT dá à suíte do módulo (`TC-E3-03`) não aparecia em lugar nenhum, e a aritmética da ETAPA 10 o contava entre os da bancada — mas ele é de outro arquivo, porque o módulo é puro | A conta de 23 fechava por composição diferente da declarada: 7 pré-existentes na bancada e 16 novos, e não 8 + 15 | O identificador passou a nomear a suíte no cabeçalho dela, com a razão de ela viver fora da bancada. O total de 23 identificadores distintos na bancada permanece |

| F-44 | 12 | Média | **Lente 6 (vacuidade).** As dez mutações declaradas cobriam **oito** dos dezesseis casos novos; os outros oito, mais o de `_valueShape`, passavam sem prova de que discriminam | Um caso que passa com o comportamento removido se auto-aprova e dá confiança falsa — é o modo de falha que o F-34 já exibiu numa forma pior, com o caso medindo o dublê | Nove mutações adicionais, cada uma tirando exatamente o que **um** caso diz provar, rodadas contra a **bancada real** e não contra uma reprodução: `TC-E3-05` (a confirmação antes de trocar de modo), `TC-E3-08` (a chave de supressão na comparação com a versão), `TC-E3-10` (o conteúdo gerenciado na conjunção), `TC-E3-11` (o ramo de criação), `TC-E3-12` (o papel na conjunção), `TC-E3-13` (a política na definição simulada), `TC-E3-14` (o pedido de diagnóstico), `TC-E3-16` (o fechamento do painel após recusa) e `TC-E3-37` (a forma de valor saindo das capacidades). **Os nove caíram, e cada um caiu sozinho.** Com as dez declaradas, os dezesseis casos da bancada e os treze do módulo estão provados |

| F-45 | 12 | **Alta** | **Lente 6, segunda passada — a que as minhas nove mutações NÃO pegaram.** As minhas mutaram a **fórmula**; a do revisor esvaziou o **verbo inteiro**, e aí dois casos continuaram verdes: `TC-E3-12` afirmava que as três dimensões de edição são `false` para quem não administra, mas o estado semente já nasce com as três `false`; `TC-E3-16` afirmava que a recusa fecha o painel de resultado, mas o painel já nasce fechado e o caso nunca o abria antes. Um terceiro, `TC-E3-36`, tinha uma das três afirmações na mesma condição | **Asserção satisfeita pelo estado semente é auto-aprovação.** Quem apagasse o recálculo de editabilidade inteiro veria `TC-E3-12` verde; quem tirasse o fechamento do painel veria a bancada **toda** verde, nos 266 casos. É a mesma família do F-34, numa forma mais difícil de ver: lá o caso media o dublê, aqui ele mede a semente | Os três passaram a estabelecer o estado CONTRÁRIO antes de afirmar: `TC-E3-12` abre as três dimensões com o papel presente e só então tira o papel; `TC-E3-16` roda uma simulação que dá certo e só então provoca a recusa; `TC-E3-36` confere que o conteúdo abre com o catálogo em mãos antes de derrubá-lo. **Contraprova executada:** com `_recomputeEditability` e o fechamento do painel esvaziados por inteiro, os três caem. O revisor confirmou ainda que **nenhum** dos casos novos mede o dublê, e que nenhuma asserção compara um valor consigo mesmo |

| F-46 | 11 | Info | A norma `1.7.0` (`PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME`, 2026-09-23) mudou quem executa a porta de runtime: build, deploy e sessão autenticada passaram ao executor, nos dois repositórios; esta entrega é o **piloto** | A dívida `-E3B-01` deixa de carregar build e deploy; sobra o juízo do operador (U1, U4) e os itens `aguarda degrau 4` (U2, U3, U5–U8) | **Executado em 2026-09-23 (ETAPA 10 daquele PROMPT).** Build: `npm run build` → `RC=0`; `tail -1 build.log` → `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n` (`dist/` 16:43, `.mtar` 16:44). Deploy: `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f` → `Process finished.`, exit 0, `DEPLOY_ISO=2026-09-23T19:48:42Z`; `cf app mav-ctx-shell` → `last uploaded 16:48:11 -03`, `#0 running 2026-09-23T19:48:29Z`; app-host `ctxrules 1.0.0` com `last changed 19:47:22 GMT`. Artefato no ar: os oito artefatos baixados do app-host (`cf html5-get ctxrules-1.0.0`) **idênticos** ao `dist/` — `41af544b4ed2 model/definition-tree.js`, `7c29aabbd9dc ConditionBuilder`, `b350668732d2 AggregateForm`, `6898d72b4e8d JsonEditor`, `e511bda33b2c PolicyPanel`, `0a91e88207a4 ExplainDialog`, `710b45d16228 RuleObjectPage-dbg.controller.js`, `3b3a8be9ae23 manifest.json` (`sap.ui.codeeditor` → 1); os mesmos oito dentro do `.mtar` deployado, idênticos. `tools/test-definition-tree.js` sobre o `definition-tree.js` **publicado** → `OK — 13 caso(s), nenhum falhou.` Bundles publicados, desescapados, iguais à fonte (`i18n.properties` 1543 escapes, `i18n_en.properties` 892; 360 chaves cada; `treeRefusal_alvoInvalido` e `help.mode.text` presentes; mojibake 0). Serviço sem token: `GET /main/Rules?$top=1` → **401**; approuter sem sessão devolve o kickoff de 750 b, nenhum artefato. **Não executado:** a sessão de usuário (`/sessao-dev` FASE 2–4: 200 com token; os mesmos artefatos pelo approuter) — a preparação da sonda foi interrompida por classificador de segurança (F-13 de `PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME`); fica como item de máquina na `-E3B-01` |
| F-47 | pós-entrega (juízo do operador, 2026-09-23) | **Alta** | **O `ComboBox` de atributo gravava o RÓTULO no lugar da chave.** `selectedKey` e `value` ligados ao MESMO caminho (`ConditionBuilder.fragment.xml:119-120`, `:216-217`, `AggregateForm.fragment.xml:95-96`): ao escolher um item, o controle grava a chave em `selectedKey` e o TEXTO do item em `value`, e a última escrita vence. O autor escolhia "Source category" e a regra saía com `field: 'Source category'` | Corrupção silenciosa de definição em TRÊS campos. Antes de qualquer mensagem, `_fieldMeta` já devolvia `null` e a marca de dado pessoal sumia; depois, o servidor recusava citando um campo que o autor nunca digitou. Foi como o operador encontrou o defeito | A caixa passa a exibir `fieldLabel`/`valueFieldLabel`/`distinctFieldLabel` em mão ÚNICA, e os handlers novos (`onLeafFieldChange`, `onValueFieldChange`, `onDistinctFieldChange`) são os únicos escritores: com item, vale a chave do item; sem item, o texto digitado É a chave (digitação livre continua declarada legítima). Guarda: `TC-E3-45` |
| F-48 | pós-entrega (2026-09-23) | **Alta** | **Abrir regra composta já gravada renderizava a árvore crua.** `_decorateRows` só era chamado por `_setRows`; o caminho de CARGA (`_applyDefinition`) gravava as linhas direto com `setData`. Sem `depthClass` não há indentação, sem `valueShape` os três campos de valor ficam invisíveis, sem `personalData` some a marca | Atingia o U1 do roteiro — justamente o item de juízo que esperava o operador. Bastava mexer em qualquer nó para tudo aparecer, o que fazia o defeito parecer lentidão da tela | Os três ramos de `_applyDefinition` passam a fechar em `_setRows(oTree.rows)`. Guarda: `TC-E3-44`, que falhava com dez linhas nomeando cada ausência |
| F-49 | pós-entrega (2026-09-23) | Média | **A faixa do editor imprimia o caminho do nó duas vezes**: `when.all[0]: when.all[0]: …`. O `errorDetail` servido JÁ começa pelo caminho (é dele que o servidor DERIVA o `errorPath`, e `TC-CTD-3` do backend cobra `errorDetail.startsWith(caminho)`), e `JsonEditor.fragment.xml:50` somava o `errorPath` por cima | Toda recusa de definição saía com o prefixo dobrado | A faixa passa a ler `{editor>/errorDetail}` puro. `editor>/errorPath` sai do modelo — sem leitor, seria caminho só escrito, que a norma do shell proíbe. `_markErrorPath` não é afetado: ele lê `errorPath` da RESPOSTA, não do modelo |
| F-50 | pós-entrega (2026-09-23) | Média | **Editor JSON esvaziado prendia o autor na aba.** Texto em branco ia para o servidor, que recusa `definition` vazia com 400; `onEditorModeChange` reagia com modal + `_restoreEditorMode('json')`. Não havia default nenhum | O autor apagava tudo para colar outra coisa e não conseguia mais navegar entre as abas | Sede nova `_jsonDoEditor()`, usada pelos três pontos que leem o texto (troca de aba, Validar, Reindentar): em branco, repõe o MESMO vazio que o construtor semeia (`fromWhen(null)`) e avisa por `editor>/notice`. O `onJsonChange` não repõe — reescrever sob o cursor seria o editor brigando com quem digita — mas cala a rajada de 400 por tecla |
| F-51 | pós-entrega (2026-09-23) | Média | **`_definitionToSave` emitia a janela `"undefinedm"`.** `String(oAgg.window) + String(oAgg.windowUnit || "m")` com o campo de número LIMPO produz `"undefinedm"`/`"NaNm"`; o mesmo valia para `thresholdValue`, que virava `null` | A recusa do servidor voltava citando `recebido "undefinedm"`, e a palavra "undefined" chegava à tela parecendo mensagem de negócio — foi o `undefined` que o operador relatou | Sem número utilizável vale a semente de `_emptyTreeState()`, a mesma que a tela usa ao abrir |
| F-52 | pós-entrega (2026-09-23) | Baixa | **O rascunho de JSON não era zerado ao trocar de regra.** `_onRouteMatched` resetava `_page`, `_dryrun` e `_tree`, mas não `_editor` | A regra seguinte podia abrir já no editor cru, mostrando um texto que não era dela | `this._editor.setData(this._emptyEditorState())` ao lado do reset da árvore. O caso `TC-AJ-SHM-28` ganhou o modelo `_editor` no alvo — ele media um alvo mais pobre que a tela |
| F-53 | pós-entrega (2026-09-23) | Média | **JSON em forma v1 esvaziava a árvore em silêncio.** A volta ao construtor fazia `JSON.parse(sJson)` sem `try` e dereferenciava `oDef.when` — único dereference sem rede da cadeia. Definição v1 é descrita como VÁLIDA pelo servidor, então a volta era autorizada e `fromWhen(undefined)` devolvia árvore vazia | A condição escrita sumia com a troca respondendo que tinha dado certo | `parse` guardado e recusa explícita quando falta o bloco `when`, com aviso próprio (`msgJsonNoWhen`, chave nova nos dois bundles) |
| F-54 | pós-entrega (2026-09-23) | Média | **A barra de modo cortava "Composite" e "Aggregation".** `SegmentedButton` reparte a própria caixa em fatias IGUAIS e não cresce para caber texto; em inglês os rótulos têm 6/9/11 caracteres. É a classe do achado **B13** de `docs/AUDITORIA_FRONTEND_2026-09-06.md:164`, aberto desde então em `ctx-admin` e `ctx-notify` — a E3b trouxe o terceiro app | O operador não conseguia ler dois dos três modos | Trocado por `sap.m.Select width="14rem"`, que é o que a norma §10 faz de regra para conjunto fechado e o que o PRÓPRIO `ctx-rules` já usa nas outras três escolhas (`selNewMode`, `selFilterMode`, `selGroupType`). O handler passa a ler `selectedItem`, e o dublê de `TC-E3-05` acompanhou. **B13 continua aberto** para os outros dois apps |
| F-55 | pós-entrega (juízo do operador, 2ª rodada, 2026-09-23) | **Alta** | **Salvar com definição inválida falhava em SILÊNCIO.** O `PATCH Rules` voltava 400 `rule_definition_invalid` (`when.all: empty array`), `_locateDefinitionError` mapeava o caminho para a linha do **grupo** raiz, e só folhas tinham onde mostrar erro (`txtLeafError` dentro de `vbLeafRow`). A marca ia para uma linha sem tela, `_markErrorPath` devolvia `true`, e o `showError` era pulado | O autor via o salvar "passar" com a regra não gravada — o pior modo de falha de uma tela de edição | (1) a recusa do salvar passa a escrever a faixa de veredito do editor, que agora fica ACIMA dos dois painéis e aparece em qualquer modo; (2) a linha de grupo ganhou `txtGroupError`, o mesmo lugar que a folha já tinha. Guarda: `TC-E3-47` — servidor recusando em `when.all`, faixa e linha marcadas, `editMode` intacto |
| F-56 | pós-entrega (2ª rodada, 2026-09-23) | **Alta** | **A volta JSON → construtor exigia que o SERVIDOR aceitasse a definição.** Com a condição vazia da regra nova (`when.all: array vazio`), a troca era negada e o autor ficava preso no JSON — justamente sem acesso ao construtor, que é onde estão os campos predefinidos | Navegação entre os dois modos impossível no estado inicial de toda regra composta nova | Contrato reescrito: a troca pergunta só se o construtor **representa** a condição (`_whenRepresentable`: grupos `all`/`any`/`not`, folhas `field`/`op`/`value`/`valueField`); validade é do salvar. Malformado, sem `when` ou com chave estranha continua recusado, cada um com o seu aviso (`msgJsonNotRepresentable` é chave nova). O veredito sobre o texto é zerado na volta, porque as linhas vão mudar sem recalculá-lo. `TC-E3-07` reescrito para o contrato novo (5 ramos) |
| F-57 | pós-entrega (2ª rodada, 2026-09-23) | Média | **"Construtor" abria o painel ACIMA da barra e "JSON" abria o editor ABAIXO.** A barra Construtor × JSON morava no fragmento do editor, que era o último bloco da seção: em modo construtor o painel ficava acima dela, em modo JSON o editor ficava abaixo | O autor não sabia para onde olhar depois de clicar | O bloco do editor (barra, veredito e JSON cru) passou a vir ANTES dos dois painéis de construção: o que a barra escolhe aparece sempre abaixo dela. Guarda: `TC-E3-48` mede a ordem no XML |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-E3B-01 | 11 → reduzida na norma `1.7.0` | Build, deploy e sessão autenticada são do executor e correm no piloto de `PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME` (ETAPA 10). O que resta: **juízo do operador** — U1 (construtor indentado legível) e U4 (barra de modo no lugar certo) — e seis itens `aguarda degrau 4` (U2, U3, U5–U8) até o ferramental de navegador existir. Fecha quando o operador registrar a confirmação aqui | Média | O que resta é juízo, não ausência de prova; o comportamento espera o degrau de navegador (`DT-CTX-FERRAMENTAL-NAVEGADOR-01`) |
| DT-CTX-SHELL-GUIA-GUARDAS-DESALINHADO-01 | 1 | A tabela de guardas do §9 do `docs/new-app-guide.md` omite `test-rule-policy`, `test-rule-summary` e `test-scope-filter`, que rodam na cadeia `check:front`, e lista `check-workspaces`, `check-deps` e `check-apps`, que não rodam nela. Fechar exige decidir se a tabela documenta a cadeia `check:front` ou o `npm run lint` inteiro — são recortes diferentes | Média | O desalinhamento é anterior a esta entrega e tem duas leituras legítimas; escolher uma reescreve a seção inteira, o que excede o escopo de uma etapa que só precisava acrescentar uma linha. Ver F-05 |
| ~~DT-CTX-RULES-ADDLEAF-SEM-TETO-DE-PROFUNDIDADE-01~~ | 1 → 12 | **RESOLVIDA na mesma execução.** Aberta na ETAPA 1 por fidelidade ao contrato escrito (a tabela dá a recusa de profundidade a `addGroup` e só a ele); **medida** na revisão adversarial da ETAPA 12 e mostrada alcançável pela tela, com o contador exibindo "profundidade 9/8" sem estado de erro. A conferência passou à porta comum dos dois acréscimos, e o caso 13 do módulo a mede. Fecho em [RESOLVIDA §62](DIVIDA_TECNICA_RESOLVIDA.md) | — | Ver F-06 (abertura) e F-38 (medição e fecho) |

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
