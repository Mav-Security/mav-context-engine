# PROMPT — E3c: ctx-matrices consumindo o servidor — condição servida, política efetiva por vínculo, escopo com fonte desligada, simulação da matriz e detalhe do snapshot (REGRAS_AUTORIA_COMPLETA · MATRICES)

**Ref:** [PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) — §0 (P2, P4, P6), §3.5, §3.6 (lado da matriz), §3.7 (metade **(b)** da `FONTE-DESLIGADA`), §4.7, §4.8, §4.9, §5.1 (TC-E3-20..27) e §8 (linha **E3c**) são a fonte da verdade; este PROMPT executa, não re-decide. Master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §9.4 (RF-MAT-02, 03, 04, 06, 07; RF-COM-01, RF-COM-02, RF-COM-03). Contrato: [docs/api/01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) e `srv/service.cds` §"Matrizes". Norma de UI do shell: `mav-context-engine-shell/docs/qualidade-ui.md` (§6, §10, §13, §18, §22) e `docs/new-app-guide.md` (§9, §10).
**Irmãos:** [E3a `…_FUNDACAO.md`](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md) — executada e deployada; criou `apps/shared/rule-policy.js` e `rule-summary.js`, que esta entrega passa a consumir no segundo app. [E3b `…_AUTORIA_RULES.md`](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md) — derivada; **pode correr em paralelo com esta**: as duas tocam apps diferentes, e o único arquivo comum é `tools/test-verbos-runtime.js`, em **blocos distintos**, cada um delimitado pelo par de marcos que calcula a parcela dele (`iCasosAntesRules`/`iCasosRules` para o `ctx-rules`, `iCasosAntesMatrices`/`iCasosMatrices` para o `ctx-matrices`) — cite por esses símbolos, e não por faixa de linha: a E3b fez o bloco do `ctx-rules` crescer de 951 para 1.842 linhas, e qualquer número escrito aqui vence antes de ser lido. Executá-las em paralelo exige só que a segunda releia o arquivo antes de editar.
**Resultado:** o `ctx-matrices` para de reescrever o servidor. (1) A condição de cada regra vinculada vem de `describeRuleDefinition` e passa a existir nos três modos — hoje a tela monta `field operator value` à mão, em **dois** lugares, e uma regra composta aparece como string vazia. (2) A política efetiva por vínculo vem de `apps/shared/rule-policy.js`, a mesma sede do `ctx-rules`, e a coluna de ajuste **nomeia campo, valor e origem** em vez do binário "Ajustada aqui"/"Como na regra". (3) O vínculo ganha a chave de supressão com os três estados que o backend distingue — herdar, desligar aqui, chave própria. (4) O escopo mostra a fonte desligada e explica a afinidade: quantas regras avaliam ali e quantas ficam de fora, por tipo. (5) A matriz ganha **Simular**, com `dryRunMatrix`, tabela por regra e a recusa de matriz não publicada mostrada como veio. (6) A versão publicada abre o detalhe do snapshot, com a condição congelada e a política efetiva da entrada.

**As três portas (a atravessar):** *Checklist:* `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → OK. *Suíte:* **(shell)** `npm run lint` exit 0 com a bancada acima da linha de base de **247 casos** e as mutações declaradas discriminando; backend inalterado. *Runtime:* build, deploy e sessão autenticada do shell pelo executor, em ciclo (norma `1.7.0`); só o juízo do operador e os itens `aguarda degrau 4` viram dívida.

**Status (2026-09-24):** **Executado.** As três portas fecharam: checklist (`check-prompt-validacoes --prompt` → OK), suíte (shell `npm run lint` exit 0 com a bancada em **285 casos**; backend idêntico à baseline) e runtime (build RC 0, `cf deploy` RC 0, artefato do app-host conferido contra `dist/` por sha256). O operador aprovou o roteiro M1–M6 em 2026-09-24, fechando a `DT-VALIDATION-RUNTIME-PENDING-E3C-01`. Par arquivado em `docs/work/done/`.

**Categoria:** MÉDIA — consumo de contrato já servido, dois diálogos novos e a remoção de uma reimplementação de precedência. Sem persistência nova, sem mudança de backend.

## Diretivas de Implementação

1. **Consistência de padrão** — O `ctx-rules` já fez tudo isto e é o molde: porta com cache de sessão `apps/ctx-rules/webapp/model/backend.js:245` (`capabilities`) e `:280` (`describe`); consumo do resumo servido `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:390` (`RuleSummary.summarize(aRows, backend.describe.bind(backend), …)`); texto de política com origem `apps/ctx-rules/webapp/model/formatter.js:189` (`policyText`). No próprio `ctx-matrices`, o molde de override de três estados **já existe**: `MatrixObjectPage.controller.js:628` (`notifyOverride`, `true`/`false`/herda).
2. **Zero breaking changes** — Nenhuma action, function ou entidade do backend muda. Os 247 casos da bancada continuam verdes, e em especial `TC-AJ-SHM-1,2,3,5,6,7,8,9` (bloco desta entrega) e `TC-AJ-SHC-47a/47d/47e/47f/47g` (que usam `montarMatriz` de **fora** do bloco).
3. **Leitura antes de escrita** — As linhas citadas foram medidas em **2026-09-17**. Ler antes de editar.
4. **Validação de premissas externas** — Toda âncora é verificada na ETAPA 0.
5. **Findings** — Divergências e dívidas entram na tabela ao final de cada etapa.
6. **A propriedade de papel deste app é `canAdmin`, não `canManage`** — medido: `grep -rn "canManage" apps/ctx-matrices/` devolve **0** em todo o app. São 22 ligações de papel, **todas** em `visible` (17 literais mais 5 dentro de expressões), e **zero** em `enabled`. `canManage` é vocabulário do `ctx-rules`, um app diferente. Nada a migrar aqui: a norma §6 já está cumprida, e os fragments novos nascem nela.
7. **Uma sede para a precedência, não duas** — `_loadBindings` hoje reescreve a precedência com `if`s manuais (`MatrixObjectPage.controller.js:382-393`). Essa reescrita **sai** e dá lugar a `RulePolicy.effective`, o mesmo módulo que o `ctx-rules` usa e que `tools/test-rule-policy.js` prova contra os casos do backend. O vocabulário de origem é `override` | `rule` | `default`, literal em `srv/lib/matrices.js:208`.
8. **Nenhuma condição formatada na tela (RF-COM-01/02)** — hoje a condição é montada à mão em **dois** lugares (`:375` no carregamento dos vínculos e `:457` no diálogo de vincular). Os dois passam a usar `RuleSummary.summarize` sobre `describeRuleDefinition`. Uma regra composta hoje sai **vazia** nos dois, porque `field` é `null`.
9. **Cinco armadilhas medidas no contrato de `dryRunMatrix`, todas obrigatórias:**
   - `firstMatchWins` volta **`null`**, não `false`, quando a matriz está fora do escopo (`srv/service.js:1634` faz `carregada?.firstMatchWins ?? null`, enquanto o tipo declara `Boolean`). A tela trata `null` como "não se aplica", não como "desligado".
   - **Não existe** `matched`, `notified` nem `suppressed` no nível do resultado da matriz — só **por regra** (`srv/service.cds:770-772`). O total da matriz, se mostrado, é somado no cliente e dito como soma.
   - `explanations` por regra só é preenchido em regra de modo **árvore** (`srv/service.js:1684` exige `entry.predicate.field === null`). Regra simples e de agregação devolvem lista vazia mesmo com `explain: true`, e a tela diz isso em vez de mostrar um diálogo vazio.
   - `skippedEntries` é da **execução inteira**, não por regra (`srv/service.js:1639`); a regra pulada por afinidade simplesmente não aparece em `rules`.
   - A amostra por regra corta em **20** (`srv/service.js:1679`) enquanto `matched` conta tudo: `sample.length < matched` é o caso normal, e a tela não pode sugerir que a amostra é o total.
10. **O snapshot não garante três chaves** — `connectorType`, `suppressionKeyFields` e `suppressionKeyFieldsOverride` só entram na entrada quando presentes (`srv/lib/matrices.js:131`, `:134`, `:137-143`), por decisão deliberada de não mexer no `snapshotHash` de republicações sem mudança real. O detalhe do snapshot lê com ausência tolerada, nunca assumindo a chave.
11. **Dois repositórios, duas leis** — Esta entrega é **inteiramente do shell**; o backend **não muda** (ETAPA 0.2 confirma que tudo já é servido, e que `gen/srv` está em paridade com `srv`). Comandos do shell vêm marcados **(shell)**; nas validações estáticas os caminhos aparecem como `../mav-context-engine-shell/…`. Build, deploy e sessão autenticada do shell são do executor, em ciclo (`PROMPT_GUIDE` §5.4, desde `1.7.0`).
12. **Servidor como sede (RF-COM-01)** — Nenhum array literal de operadores, atributos, métricas ou tipos de conector em `controller/`, `model/`, `service/`. Quem prova é `check-registros-servidos`, que **já cobre os dois apps** (`tools/check-registros-servidos.js:67`) e hoje fecha com `0 REGISTRO-DA-TELA`. Marcador novo entra só com motivo, e é contado no sumário.
13. **Bancada: o bloco tem usuários de fora** — `montarMatriz`, `backendMatrizes` e `drenar` são chamados **fora** do bloco `ctx-matrices`, nos casos `TC-AJ-SHC-47d/47e/47f` (linhas 9929–9988). Estendê-los é permitido; mudar a assinatura sem atualizar esses três call sites quebra a bateria. Todo dublê de `Backend` passado a `moduloMatrizes` ganha `describe` e `attributes` no mesmo turno.
14. **`.properties` só por script Node em arquivo** (guia do shell §10.1) — UTF-8, chave plana com o prefixo do vocabulário (§18), nos **dois** bundles no mesmo ato.
15. **Nenhuma âncora numérica em comentário de código do shell** — `check-ancoras` confere; cite por símbolo.
16. **Token só em código** — nos arquivos de produção, os comentários não repetem os tokens que as validações contam (`_effectivePolicy`, `_affinityText`, `_snapshotEntries`, `dryRunMatrix`, `suppressionKeyFieldsOverride`, `optNoKeyHere`).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1; não peça permissão.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 12).
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas verbatim.
5. **PARE somente** pelas condições do §10.2.
6. **NÃO pare para** confirmar etapa verde nem re-perguntar o que o PLAN decide.
7. **Deploy não é parada, nem no shell** — o backend não muda; o build, o deploy e a sessão autenticada do shell são do executor, em ciclo (`PROMPT_GUIDE` §5.4).
8. **RELATÓRIO FINAL** no formato do §10.4. Git nunca — commit, branch, push, PR e merge são atos exclusivos do operador.

## Contexto

O `ctx-matrices` é o app da **ativação**: a matriz é a unidade que liga regra a fonte. Ele ficou para trás do motor. A condição de cada vínculo é montada na tela concatenando `field operator value`, o que dá string vazia para toda regra composta ou de agregação — e o tenant do DEV tem hoje **89 regras**, das quais **67 em árvore e 13 de agregação**, contra 9 simples. A precedência de política está reescrita à mão dentro do controller, em paralelo à sede do backend. A fonte desligada é calculada (`_sourceEnabled`) e **nunca mostrada**. E o que o backend serve há duas entregas — `dryRunMatrix` com resultado por regra, `EffectivePolicy` com origem, `snapshotRules` com o conteúdo congelado — não tem um único consumidor: `grep -rni "dryrun" apps/ctx-matrices/webapp/` devolve **0**. Esta entrega fecha a E3 e arquiva o PLAN.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PROMPT redigido em 2026-09-17. Execução >7 dias depois: re-rodar **todos** os greps e abortar/atualizar em divergência.

### 0.1 Portões de processo

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md` → contém `Planejado`. `Planejamento` → **ABORTAR**.
- [ ] `ls docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → existe; `ls docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **não** existe.
- [ ] Irmãos: `ls docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md docs/work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → os dois existem (a E3a está arquivada desde 2026-09-19). A E3b **pode** estar em execução; se estiver, esta entrega **relê `tools/test-verbos-runtime.js` imediatamente antes de editá-lo** (ETAPA 9) — é o único arquivo em comum, e os blocos são disjuntos.

### 0.2 O backend não muda — confirmar que já serve tudo

- [ ] `grep -n "  action dryRunMatrix(" srv/service.cds` → :324; `grep -c "matrix : UUID" srv/service.cds` → ≥ 1; `grep -n "^  type MatrixDryRunResult {" srv/service.cds` → :749; `grep -n "^  type MatrixDryRunRule {" srv/service.cds` → :764; `grep -n "^  type EffectivePolicy {" srv/service.cds` → :715.
- [ ] `grep -n "^function effectivePolicy" srv/lib/matrices.js` → :206; `grep -c "'override'" srv/lib/matrices.js` → ≥ 1 (o vocabulário de origem é literal ali — Diretiva 7); `grep -c "criticalitySource" srv/lib/matrices.js` → ≥ 1 (a função devolve as oito chaves, valor e origem para cada um dos quatro campos). O PLAN §3.5 cita a faixa `208-221`, que ainda cai **dentro** da função; a assinatura de hoje é a linha acima.
- [ ] `grep -n "      snapshotRules : LargeString not null;" db/schema.cds` → :399; `grep -n "^entity MatrixRules {" db/schema.cds` → :371; `grep -c "Override " db/schema.cds` → **4** (as quatro colunas de override do vínculo).
- [ ] `grep -n "  return buildError('matrix_not_published', 409, { matrix });" srv/lib/errors.js` → :389.
- [ ] Paridade com o build: `diff -q srv/lib/matrices.js gen/srv/srv/lib/matrices.js && diff -q srv/service.js gen/srv/srv/service.js` → sem saída, exit 0. **Divergência aqui é parada** (§10.2): o droplet estaria servindo outra coisa.
- [ ] `git status --short -- srv/ db/ test/` → anotar. **Qualquer `M` em `srv/lib/matrices.js`, `srv/service.cds` ou `db/schema.cds` fora da E1/E2/E3a é parada** (§10.2, item 8).

### 0.3 Ancoragem no shell (caminhos a partir da raiz do backend)

- [ ] Módulos compartilhados prontos, **sem consumidor neste app**: `ls ../mav-context-engine-shell/apps/ctx-matrices/webapp/shared/rule-policy.js ../mav-context-engine-shell/apps/ctx-matrices/webapp/shared/rule-summary.js` → os dois existem (cópia de `tools/sync-shared.js`); `grep -rc "rule-policy\|rule-summary" ../mav-context-engine-shell/apps/ctx-matrices/webapp/controller ../mav-context-engine-shell/apps/ctx-matrices/webapp/service` → **0** em todos. Esta entrega é o primeiro leitor.
- [ ] `MatrixObjectPage.controller.js` (1251 linhas em 2026-09-17): `grep -n "^  var RULE_EXPAND =" ../mav-context-engine-shell/apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → :20; `grep -n "^    _loadBindings: function () {" …` → :363; `grep -n "^    onLinkRules: function () {" …` → :446; `grep -n "^    _openBindingDialog: function (binding) {" …` → :608; `grep -n "^    onConfirmBinding: function () {" …` → :646; `grep -n "^    _loadScopes: function () {" …` → :844; `grep -n "^    _loadVersions: function () {" …` → :1164; `grep -n "^    onVersionSelectionChange: function () {" …` → :1188.
- [ ] O que **sai** nesta entrega: `grep -c "b._ruleCondition = \[rule.field, rule.operator, rule.value\].filter(Boolean).join(\" \");" …/controller/MatrixObjectPage.controller.js` → **1** (:375); `grep -c "r._condition = \[r.field, r.operator, r.value\].filter(Boolean).join(\" \");" …` → **1** (:457); `grep -c "b._criticality = b.criticalityOverride || rule.criticality || \"\";" …` → **1** (:382, a reescrita da precedência).
- [ ] O molde de três estados que **já existe**: `grep -n "        notifyOverride: binding.notifyOverride === true ? \"true\"" …/controller/MatrixObjectPage.controller.js` → :628.
- [ ] O que está calculado e nunca exibido: `grep -c "s._sourceEnabled = src.enabled !== false;" …/controller/MatrixObjectPage.controller.js` → **1** (:854); `grep -c "_sourceEnabled" ../mav-context-engine-shell/apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` → **0** (a metade **(b)** da `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01`).
- [ ] `Backend.js` (235 linhas): `grep -n "^    list: function (entity, options) {" …/service/Backend.js` → :187; `grep -n "^    one: function (entity, keyLiteral, options) {" …` → :205; `grep -n "^    action: function (name, payload) {" …` → :230; `grep -c "describe\|attributes" …/service/Backend.js` → **0** (as duas portas nascem na ETAPA 1).
- [ ] Views: `grep -n 'id="tblBindings"' …/view/MatrixObjectPage.view.xml` → :299; `grep -n 'id="colTuned"' …` → :392; `grep -n 'id="secScope"' …` → :448; `grep -n 'id="tblScopes"' …` → :473; `grep -n 'id="colScopeStatus"' …` → :520; `grep -n 'id="secVersions"' …` → :638; `grep -n 'id="tblVersions"' …` → :651; `grep -n 'id="dlgEditBinding"' …/view/fragments/EditBindingDialog.fragment.xml` → :6; `grep -n 'id="dlgLinkRules"' …/view/fragments/LinkRulesDialog.fragment.xml` → :16.
- [ ] Papel: `grep -c "canManage" ../mav-context-engine-shell/apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` → **0** (Diretiva 6); `grep -c 'enabled="{app>/canAdmin}"' …/view/MatrixObjectPage.view.xml` → **0**; `grep -c 'visible="{app>/canAdmin}"' …/view/MatrixObjectPage.view.xml` → anotar (17 literais nas duas views em 2026-09-17).
- [ ] Ausências esperadas: `ls ../mav-context-engine-shell/apps/ctx-matrices/webapp/view/fragments/MatrixDryRunDialog.fragment.xml ../mav-context-engine-shell/apps/ctx-matrices/webapp/view/fragments/SnapshotDetailDialog.fragment.xml` → **nenhum existe**; `grep -rci "dryrun" ../mav-context-engine-shell/apps/ctx-matrices/webapp/service/Backend.js` → **0**.
- [ ] Bancada: `grep -n "const iCasosAntesMatrices = casos;" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → :8840; `grep -n "^  function backendMatrizes(mVerbos) {" …` → :8848; `grep -n "^  function moduloMatrizes(sArquivo, oBackend, oLifecycle) {" …` → :8872; `grep -n "^  function montarMatriz(mOpcoes) {" …` → :8901; `grep -n "^  function drenar(iVoltas) {" …` → :8965; `grep -n "const iCasosMatrices = casos - iCasosAntesMatrices;" …` → :9219.
- [ ] Série de casos: `grep -o "TC-AJ-SHM-[0-9]*" ../mav-context-engine-shell/tools/test-verbos-runtime.js | sort -u | wc -l` → **17** (atenção, Diretiva 13: o prefixo **não** identifica o app — 9 dessas ocorrências estão no bloco do `ctx-rules`). Os ids que este PROMPT usa são `TC-E3-20..27` e `TC-E3-38..40`; `grep -c "TC-E3-20" …` → **0** antes de começar.
- [ ] i18n: `grep -c "^[A-Za-z0-9_.]*=" …/apps/ctx-matrices/webapp/i18n/i18n.properties` → **253**; mesmo grep em `i18n_en.properties` → **253**.

### 0.4 Baseline dos dois repositórios

- [ ] Backend: `npm test`, `npm run lint`, `npm run lint:docs` → anotar; **esta entrega não altera nenhum**.
- [ ] **(shell)** `npm run lint > lint-base.log 2>&1; echo $?` → **0**. Exit ≠ 0 é parada (§10.2).
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -1` → `OK — nenhum caso falhou (247 = soma das parcelas, piso 200)`. **247 é a linha de base.**
- [ ] **(shell)** `node tools/check-registros-servidos.js` → `OK`, com o sumário trazendo `0 REGISTRO-DA-TELA` (medido em 2026-09-17: `12 fonte(s) de 2 app(s) · 18 array(s) inspecionado(s) · 0 REGISTRO-DA-TELA`).

**Runtime:** n/a — etapa de leitura.

---

## ETAPA 1 — `Backend.js`: as duas portas que faltam (Complexidade: Baixa)

**Arquivos:** `apps/ctx-matrices/webapp/service/Backend.js`.

O `Backend.js` tem `list` (`:187`), `one` (`:205`) e `action` (`:230`), e **nenhuma** porta para o catálogo ou para a descrição. Ganha duas, no molde exato do `ctx-rules` (`apps/ctx-rules/webapp/model/backend.js:245` e `:280`):

- `describe(sDefinition)` → `action("describeRuleDefinition", {definition: sDefinition})`. **Sem cache próprio** — o memo é de `rule-summary.js`, por definição distinta, e duplicá-lo aqui criaria duas políticas de invalidação para a mesma resposta.
- `attributes()` → o catálogo por `listRuleAttributes`, com cache de sessão em closure (uma promessa por sessão; **falha não é cacheada**, senão um erro de rede transitório congela a tela pelo resto da sessão).

Hoje o único estado memorizado do módulo é o token CSRF (`:45`); o cache do catálogo entra ao lado dele.

### Validação da ETAPA 1

- [ ] **(shell)** `grep -c "describeRuleDefinition" apps/ctx-matrices/webapp/service/Backend.js` → **1**.
- [ ] **(shell)** `grep -c "listRuleAttributes" apps/ctx-matrices/webapp/service/Backend.js` → **1**.
- [ ] **(shell)** `node tools/check-amd-unused.js && node tools/check-urls.js` → `OK` nas duas.
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -1` → `OK` (nenhum caso existente quebra com portas novas não consumidas ainda).

**Runtime:** n/a — o consumo é da ETAPA 2.

---

## ETAPA 2 — Vínculos: condição servida, modo e política efetiva de uma sede só (Complexidade: Alta)

**Arquivos:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`, `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml`.

### 2.1 O que sai

A concatenação `[rule.field, rule.operator, rule.value].join(" ")` (`:375`) e a reescrita da precedência com `if`s (`:382-393`). A primeira dá **string vazia** para regra composta; a segunda é uma segunda sede da regra de negócio (Diretiva 7).

### 2.2 O que entra

- `RULE_EXPAND` (`:20-22`) ganha `definition`, `connectorType` e `suppressionKeyFields` — sem eles, nem o resumo nem a política efetiva têm o que ler.
- `_ruleCondition` e `_mode` passam a vir de `RuleSummary.summarize(aRows, Backend.describe.bind(Backend), fnApply)`, exatamente como o `ctx-rules` faz em `RuleObjectPage.controller.js:390`. Erro numa chamada preenche a condição com o texto de indisponível, **nunca** com vazio.
- `_effective*` vem de `RulePolicy.effective(rule, binding)` — as oito chaves, com as origens `override` | `rule` | `default`.
- `_overridesText` deixa de ser binário e passa a **nomear campo, valor efetivo e origem**: `criticidade ALTA (aqui) · chave [actorId, category] (aqui)`; sem nenhum ajuste, `Como na regra` (RF-MAT-04). O molde do texto é `formatter.policyText` do `ctx-rules` (`model/formatter.js:189`); a função equivalente nasce no `ctx-matrices` lendo o mesmo retorno de `effective`.
- A busca da tabela de vínculos (`sfBindings`, view `:316`) passa a incluir `_ruleCondition`.
- A coluna `colTuned` (view `:392`) mostra o texto novo.

### Validação da ETAPA 2

- [ ] **(shell)** `grep -c "\[rule.field, rule.operator, rule.value\]" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **0**.
- [ ] **(shell)** `grep -c "b.criticalityOverride || rule.criticality" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **0** (a precedência saiu do controller).
- [ ] **(shell)** `grep -c "RulePolicy.effective" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 1**; `grep -c "RuleSummary.summarize" …` → **≥ 1**.
- [ ] **(shell)** `grep -c "definition" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 1** (entrou no `RULE_EXPAND`).
- [ ] **(shell)** `node tools/check-registros-servidos.js && node tools/check-shared.js` → `OK` nas duas.
- [ ] **Mutação M-E3C-1** — em `_overridesText`, voltar ao binário "Ajustada aqui"/"Como na regra". A bancada **FALHA** em `TC-E3-21` (ETAPA 9: o texto nomeia campo, valor e origem). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 3 — Diálogo do vínculo: chave de supressão com três estados (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/view/fragments/EditBindingDialog.fragment.xml`, `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`.

O backend distingue **três** estados em `suppressionKeyFieldsOverride` (`db/schema.cds:382`): `null` herda a chave da regra, `'[]'` desliga a supressão por atributos **neste vínculo**, e um JSON array define chave própria. Hoje o diálogo não tem o campo, e o payload de `onConfirmBinding` (`:678`) tem cinco campos sem ele.

- `Select` com `<core:Item>` declarado: `optUseRuleValue`, `optNoKeyHere`, `optOwnKeys` — o mesmo molde de três estados que `notifyOverride` já usa em `:628`.
- `MultiComboBox` do catálogo (`Backend.attributes()`, ETAPA 1), visível só em `optOwnKeys`.
- Ao lado de **cada** override, o efetivo recalculado ao vivo por `RulePolicy.effective`, com a origem traduzida: trocar o override muda o texto sem ida ao servidor (RF-MAT-03).
- `onConfirmBinding` grava `null`, `'[]'` ou `JSON.stringify(array)` conforme o estado.

### Validação da ETAPA 3

- [ ] **(shell)** `grep -c "optNoKeyHere" apps/ctx-matrices/webapp/view/fragments/EditBindingDialog.fragment.xml` → **1**.
- [ ] **(shell)** `grep -c "suppressionKeyFieldsOverride" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 2**.
- [ ] **(shell)** `node tools/check-view-integrity.js && node tools/check-verbos.js && node tools/check-ux.js` → `OK` nas três.
- [ ] **Mutação M-E3C-2** — em `onConfirmBinding`, colapsar `optNoKeyHere` em `null`. A bancada **FALHA** em `TC-E3-23` (ETAPA 9: os três estados gravam `null`, `'[]'` e o array). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 4 — Diálogo de vincular: condição servida e filtros (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/view/fragments/LinkRulesDialog.fragment.xml`, `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`.

`onLinkRules` (`:446`) lê as regras com um `$select` sem `definition` (`:450`) e monta a condição à mão (`:457`) — a segunda sede que a Diretiva 8 remove.

- O `$select` ganha `definition`, `connectorType` e `suppressionKeyFields`; a condição vem de `RuleSummary.summarize`.
- O diálogo (58 linhas, `TableSelectDialog`) ganha `Select` de modo e `Select` de tipo de conector, com as opções **derivadas das regras carregadas** (não de lista literal — RF-COM-01), mais a coluna de modo ao lado das quatro existentes (`colAvailRuleName` :32, `colAvailCondition` :35, `colAvailCriticality` :38, `colAvailPublished` :41). RF-MAT-02.

### Validação da ETAPA 4

- [ ] **(shell)** `grep -c "\[r.field, r.operator, r.value\]" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **0**.
- [ ] **(shell)** `grep -c "colAvailMode" apps/ctx-matrices/webapp/view/fragments/LinkRulesDialog.fragment.xml` → **1**.
- [ ] **(shell)** `node tools/check-registros-servidos.js` → `OK` (as opções de tipo de conector são derivadas, não declaradas).
- [ ] **(shell)** `node tools/test-verbos-runtime.js | tail -1` → `OK`.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 5 — Escopo: fonte desligada visível e afinidade explicada (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`, `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml`.

Esta etapa fecha a metade **(b)** de `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` — a metade (a), no `ctx-rules`, fechou na E3a.

- `_loadScopes` (`:844`) — o `$expand` (`:848`) ganha `connectorType`. `_sourceEnabled` (`:854`) já é calculado; passa a ter **leitor**: a coluna de status do escopo (`colScopeStatus`, view `:520`) mostra "fonte desligada" com estado de aviso, e o tooltip explica que a matriz não a abre. Hoje `_statusText` (`:855`) olha só `s.active` e **ignora** `src.enabled`.
- `_affinityText` por fonte: "N regras avaliam aqui; M ficam de fora (tipo X)", derivado dos vínculos já carregados. RF-MAT-06. É contagem de compatibilidade de tipo, **não** avaliação (RF-COM-02): nenhum evento é lido.

### Validação da ETAPA 5

- [ ] **(shell)** `grep -c "_sourceEnabled" apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` → **≥ 1** (o leitor existe — era 0 na ETAPA 0).
- [ ] **(shell)** `grep -c "_affinityText" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 1**.
- [ ] **(shell)** `grep -c "connectorType" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 2**.
- [ ] **(shell)** `node tools/check-modelo-sem-leitor.js` → `OK`.
- [ ] **Mutação M-E3C-3** — em `_statusText`, voltar a ignorar `_sourceEnabled`. A bancada **FALHA** em `TC-E3-25` (ETAPA 9: a linha marca fonte desligada). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 6 — Simulação da matriz (Complexidade: Alta)

**Arquivos:** `apps/ctx-matrices/webapp/view/fragments/MatrixDryRunDialog.fragment.xml` (NOVO), `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml`, `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`.

`dryRunMatrix` é servida desde a E2 e **não tem um único consumidor** (`grep -rni "dryrun" apps/ctx-matrices/webapp/` → 0). Botão **Simular** no cabeçalho abre o diálogo.

- Entradas: fonte (de `listDryRunSources`, filtradas ao escopo quando o escopo não é vazio; fonte desligada aparece **marcada**, não escondida), janela, limite e `explain`. Os seis parâmetros da action são `matrix`, `source`, `windowFrom`, `windowTo`, `maxEvents`, `explain` — não há filtro por regra, e a resposta é sempre a matriz inteira.
- Resultado: `inScope`, `evaluated`, `truncated`, `skippedEntries`, `firstMatchWins`, e uma tabela **por regra** com `name`, `versionNo`, `sortOrder`, `matched`, `notified`, `suppressed`, política efetiva resumida e o tamanho da amostra.
- **As cinco armadilhas da Diretiva 9 são obrigatórias aqui:** `firstMatchWins` `null` vira "não se aplica"; não existe total de casados no nível da matriz, e se a tela somar, diz que somou; `explanations` vazio em regra simples ou de agregação é explicado, não é diálogo vazio; `skippedEntries` é da execução; a amostra corta em 20 enquanto `matched` conta tudo, e a tela não sugere que a amostra é o total.
- `409 matrix_not_published` é mostrado **como veio**, com o caminho ("publique a matriz antes de simular"). Matriz **inativa** simula normalmente — é o caso de uso "antes de ativar", e a recusa é só por falta de publicação.
- **Nada é gravado**, e o diálogo diz isso na primeira linha.

### Validação da ETAPA 6

- [ ] **(shell)** `ls apps/ctx-matrices/webapp/view/fragments/MatrixDryRunDialog.fragment.xml` → existe.
- [ ] **(shell)** `grep -c "dryRunMatrix" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **1**.
- [ ] **(shell)** `grep -c "listDryRunSources" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **1**.
- [ ] **(shell)** `grep -cE "skippedEntries|firstMatchWins|inScope" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **≥ 3**.
- [ ] **(shell)** `node tools/check-view-integrity.js && node tools/check-verbos.js` → `OK` nas duas.
- [ ] **Mutação M-E3C-4** — tratar `firstMatchWins: null` como `false`. A bancada **FALHA** em `TC-E3-38` (ETAPA 9: fora de escopo, o campo diz "não se aplica"). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 7 — Detalhe do snapshot por versão (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/view/fragments/SnapshotDetailDialog.fragment.xml` (NOVO), `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml`, `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`.

Hoje a linha de versão (view `:694`) não tem `type="Navigation"` nem `press`, e `_loadVersions` (`:1164`) deixa `snapshotRules` **deliberadamente** fora do `$select` (`:1170`) — é `LargeString`, e carregá-lo na lista traria o conteúdo congelado de toda regra de toda versão.

- A linha ganha navegação e `onVersionPress`, que faz **uma** leitura: `Backend.one("MatrixVersions", <chaves>, {select: "snapshotRules"})`. A lista continua sem o campo.
- Cada entrada mostra regra, versão congelada, **modo e condição servidas** por `describe` sobre `entry.definition`, a **política efetiva da entrada** por `RulePolicy.effective(entry, entry)` — a entrada carrega os dois lados, valor da regra e override, o que a torna seu próprio vínculo —, `enabled` e `sortOrder`. `snapshotHash` inteiro no cabeçalho. RF-MAT-07.
- **Ausência tolerada** (Diretiva 10): `connectorType`, `suppressionKeyFields` e `suppressionKeyFieldsOverride` podem não existir na entrada; a tela lê com ausência prevista e nunca assume a chave.

### Validação da ETAPA 7

- [ ] **(shell)** `ls apps/ctx-matrices/webapp/view/fragments/SnapshotDetailDialog.fragment.xml` → existe.
- [ ] **(shell)** `grep -c "snapshotRules" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **1** (só a leitura sob demanda; a lista continua sem o campo).
- [ ] **(shell)** `grep -c "onVersionPress" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → **1**; `grep -c "onVersionPress" apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` → **1**.
- [ ] **(shell)** `node tools/check-paging-callsites.js && node tools/test-odata-paging.js` → `OK` nas duas.
- [ ] **Mutação M-E3C-5** — acrescentar `snapshotRules` ao `$select` de `_loadVersions`. `node tools/check-paging-callsites.js` ou a bancada **FALHA** em `TC-E3-27` (a leitura do snapshot é sob demanda, uma por versão aberta). Reverter por texto e re-rodar.

**Runtime:** observação de tela, na DT da ETAPA 10.

---

## ETAPA 8 — i18n nos dois bundles (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/i18n/i18n.properties`, `apps/ctx-matrices/webapp/i18n/i18n_en.properties`.

Por script Node em arquivo, UTF-8 (Diretiva 14). Linha de base: **253 chaves em cada**. Famílias (PLAN §4.8, lado do `ctx-matrices`): `mode_v1|tree|aggregate`; `policySource_override|rule|default`; `optUseRuleValue|NoKeyHere|OwnKeys`; `lblSuppressionKeys`; `scopeSourceDisabled` (+ tooltip); `lblAffinity`; `actionSimulateMatrix`; `lblEvaluated|Matched|Notified|Suppressed`; `msgDryRunTruncated`; `msgDryRunNoWrite`; `msgFirstMatchNotApplicable`; `msgExplainOnlyTree`; `msgSampleCapped`; `titleSnapshotDetail`; `colNodePath|NodeType|Present|Result`; `msgSummaryUnavailable`; e `help.*` novos para ajuste do vínculo, chave de supressão, afinidade, simulação da matriz e detalhe do snapshot, cada um com `.title` e `.text`.

Nenhum texto fixo em XML ou JS (RF-COM-03).

### Validação da ETAPA 8

- [ ] **(shell)** `node -e "const fs=require('fs');const p=s=>fs.readFileSync(s,'utf8').split('\n').filter(l=>/^[A-Za-z0-9_.]+=/.test(l)).map(l=>l.split('=')[0]).sort();const a=p('apps/ctx-matrices/webapp/i18n/i18n.properties'),b=p('apps/ctx-matrices/webapp/i18n/i18n_en.properties');console.log('pt',a.length,'en',b.length,'difere',JSON.stringify(a.filter(k=>!b.includes(k)).concat(b.filter(k=>!a.includes(k)))));"` → mesma contagem nos dois e `difere []`.
- [ ] **(shell)** `node tools/check-i18n.js && node tools/check-http-lang.js` → `OK` nas duas.
- [ ] **(shell)** `grep -c "^policySource_" apps/ctx-matrices/webapp/i18n/i18n.properties` → **3**.

**Runtime:** n/a.

---

## ETAPA 9 — Bancada: os casos da E3c (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js`.

Os casos entram no bloco `ctx-matrices` (`:8623`–`:9002`), **antes** da linha `const iCasosMatrices = casos - iCasosAntesMatrices;`. A parcela é calculada, não literal.

**Antes de editar, reler o arquivo** (Diretiva 13): a E3b pode ter inserido casos no bloco `ctx-rules`, deslocando as linhas. E `montarMatriz`, `backendMatrizes` e `drenar` têm usuários fora do bloco (`TC-AJ-SHC-47d/47e/47f`): estender é permitido, mudar assinatura sem atualizar os três call sites quebra a bateria.

Todo dublê de `Backend` passado a `moduloMatrizes` ganha `describe` e `attributes`.

| Caso | O que prova |
|---|---|
| `TC-E3-20` | Vínculos com regra v1, árvore e agregação: `_ruleCondition` servida e `_mode` nas três; buscar um atributo só da árvore encontra o vínculo |
| `TC-E3-21` | Coluna Ajuste com override de criticidade **e** de chave: o texto nomeia os dois campos com valor e origem; sem override, "Como na regra" |
| `TC-E3-22` | Diálogo do vínculo: trocar o override recalcula o efetivo ao vivo, sem ida ao servidor; as origens `override`/`rule`/`default` traduzidas |
| `TC-E3-23` | Gravar a chave do vínculo nos três estados: `PATCH MatrixRules` com `null`, `'[]'` e `'["actorId"]'` |
| `TC-E3-24` | Diálogo de vincular: filtro por modo e por tipo de conector reduz a lista; a condição servida aparece na coluna |
| `TC-E3-25` | Escopo com fonte desligada: a linha marca "fonte desligada"; o texto de afinidade conta compatíveis e incompatíveis por tipo |
| `TC-E3-26` | `dryRunMatrix` recebe fonte do escopo, janela, limite e `explain`; tabela por regra com `matched`/`notified`/`suppressed` e política; 409 `matrix_not_published` mostrado como veio; **zero** escrita |
| `TC-E3-27` | Detalhe do snapshot: **uma** leitura de `MatrixVersions` com `select=snapshotRules`; entradas com modo, condição servida e política efetiva da entrada; hash inteiro |
| `TC-E3-38` | `firstMatchWins: null` com `inScope: false` → "não se aplica", nunca "desligado" |
| `TC-E3-39` | `explanations` vazio em regra simples com `explain: true` → a tela explica por quê, e não abre diálogo vazio |
| `TC-E3-40` | `sample.length` 20 com `matched` 137 → a tela diz que a amostra é parcial, e nunca apresenta 20 como o total |

### Validação da ETAPA 9

- [x] **(shell)** `node tools/test-verbos-runtime.js | tail -2` → `OK — nenhum caso falhou (285 = soma das parcelas, piso 200)`. O bloco do `ctx-matrices` foi de 8 para 22, e a E3b já tinha entrado. Previsto **N ≥ 258** (247 da linha de base + 11 novos; se a E3b já tiver entrado, N é maior — o que importa é que **nenhum caso caiu**).
- [x] **(shell)** `grep -o "TC-E3-2[0-7]" tools/test-verbos-runtime.js | sort -u | wc -l` → **8**; `grep -o "TC-E3-3[89]\|TC-E3-40" tools/test-verbos-runtime.js | sort -u | wc -l` → **3**.
- [x] **(shell)** `node tools/test-verbos-runtime.js 2>&1 | grep -c "FAIL"` → **0**.
- [x] **As cinco mutações declaradas** (M-E3C-1 a M-E3C-5) foram executadas nas ETAPAs 2, 3, 5, 6 e 7, cada uma derrubando o caso nomeado e revertida por texto. **Total: 5 mutações, ids M-E3C-1, M-E3C-2, M-E3C-3, M-E3C-4, M-E3C-5.**
- [x] **Mutação M-E3C-6** — em `_loadBindings`, passar um `fnDescribe` que sempre rejeita. A bancada **FALHA** em `TC-E3-20` se o caso não afirmar o texto de indisponível; com o caso correto, a condição **nunca** fica vazia. Reverter por texto e re-rodar. **Total com esta: 6 mutações, ids M-E3C-1, M-E3C-2, M-E3C-3, M-E3C-4, M-E3C-5, M-E3C-6.**

**Runtime:** a bancada é o substituto em node do navegador.

---

## ETAPA 10 — Validação consolidada e porta de runtime (Complexidade: Média)

**Arquivos:** execução; tabela de findings deste PROMPT.

- [x] **(shell)** `npm run lint` → exit 0 em tudo **menos** `check-dist`, que acusa `dist/ DEFASADO` pelos dois fragments novos. Registrar o texto exato.
- [x] Backend: `npm test`, `npm run lint` e `npm run lint:docs` → **iguais à baseline da ETAPA 0.4**.
- [x] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → `OK`.
- [x] **Porta de runtime em ciclo (executor):** `npm run build > build.log 2>&1; RC=$?; echo $RC` → 0 com `tail -1 build.log` → `[check-dist] OK`; `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → `Process finished.`; `/sessao-dev` conferindo os artefatos do `ctx-matrices` desta entrega em `dist/` contra a fonte. O roteiro M1–M6 abaixo, dividido em **prova de máquina** (o que a sessão e, quando existir, a sonda em navegador provam) e **juízo do operador** (só o que é gosto). Só o juízo e os itens `aguarda degrau 4` viram `DT-VALIDATION-RUNTIME-PENDING-E3C-01`.

**Roteiro de tela da E3c.** O tenant do DEV tem **89 regras** (67 em árvore, 13 de agregação, 9 simples) e **9 fontes**, medidos em 2026-09-17.

| # | Onde | O que tem de aparecer | O que era antes |
|---|---|---|---|
| M1 | Vínculos de uma matriz com regra composta | A condição aparece **escrita por extenso** e a coluna Modo diz "Composta" | célula vazia (a tela concatenava `field operator value`) |
| M2 | Coluna Ajuste de um vínculo com override de criticidade e chave | Nomeia os dois campos, com valor e origem entre parênteses | dizia só "Ajustada aqui" |
| M3 | Diálogo do vínculo → trocar a chave para "sem chave aqui" | O efetivo ao lado muda ao vivo; gravar manda `'[]'`, não `null` | o campo não existia |
| M4 | Escopo com a fonte desligada no `ctx-sources` | A linha marca "fonte desligada" e o tooltip explica; a afinidade conta compatíveis e incompatíveis | o interruptor era lido e nunca mostrado |
| M5 | Cabeçalho → Simular | Tabela por regra com casados, avisados e suprimidos, e a política com origem; matriz nunca publicada devolve a recusa como veio; **nada gravado** | o botão não existia |
| M6 | Versão publicada → abrir | Entradas com a condição congelada e a política efetiva da entrada; hash inteiro; **uma** requisição | a linha não era clicável |

**Prova de máquina (executada em 2026-09-24).** Os três degraus que existem hoje foram percorridos pelo executor:

1. **Bancada com dublês** — `npm run lint` exit 0, **284 casos** (piso 200, linha de base 271; o bloco do `ctx-matrices` foi de 8 para 21). Cada mutação declarada derruba o caso nomeado e restaura por hash.
2. **Build e deploy** — `npm run build` RC 0 com `[check-dist] OK`; `cf deploy` RC 0, `Process finished.`, às `2026-09-24T10:41:14Z`.
3. **Artefato servido** — `cf html5-list` mostra `ctxmatrices 1.0.0 … last changed Thu, 24 Sep 2026 10:39:07 GMT`; `cf html5-get ctxmatrices-1.0.0 280457e6-…` baixado e comparado por sha256 com `dist/`: **sete arquivos, todos IGUAIS** (controller, view, os três fragmentos e os dois bundles). Medido dentro do artefato servido: mapa literal da criticidade **4/4**, código cru do servidor no texto da tela **0**, coluna da tabela lendo o texto **1** e o código para a cor **1**, catálogo lendo o texto **1** e o cru **0**, `dateValue` nos pickers **2**, coluna Estado do snapshot **0**.

**Juízo do operador (registrado em 2026-09-24).** O degrau 4 — navegador — não tem ferramental (`DT-CTX-FERRAMENTAL-NAVEGADOR-01`, que **continua aberta**), então **renderização e comportamento** de M1 a M6 nunca foram provados por máquina: foram para a `DT-VALIDATION-RUNTIME-PENDING-E3C-01` com a marca `aguarda degrau 4`, junto com os três itens de gosto (legibilidade da condição por extenso, densidade da coluna Ajuste, se a tabela da simulação cabe na janela).

O operador aprovou o roteiro **inteiro**, sem ressalva, em 2026-09-24. Não há veredito item a item porque ele não o deu: a aprovação foi do conjunto, e escrever seis observações que ninguém fez seria inventar prova. Com ela, a dívida fechou ([RESOLVIDA §65](DIVIDA_TECNICA_RESOLVIDA.md)) e o par foi arquivado.

**O que a aprovação NÃO cobre, e ficou declarado:** entre a aprovação e o arquivamento, uma auditoria de fecho achou que a tabela de vínculos nunca mostrou o **modo** nem o **tipo de fonte** — os dois eram calculados e jogados fora (F-18). As colunas entraram, foram para o ar num terceiro ciclo de build e deploy, e o `TC-E3-49` passou a guardá-las; **elas não estavam na tela que o operador aprovou.**

---

## ETAPA 11 — Revisão adversarial (Complexidade: Média)

**Arquivos:** tabela de findings deste PROMPT.

Seis lentes, cada achado submetido a céticos independentes antes de virar correção:

1. **Segunda sede sobrevivente** — sobrou algum lugar do `ctx-matrices` que decide precedência ou formata condição por conta própria? Varrer `controller/`, `service/` e as views.
2. **As cinco armadilhas da Diretiva 9** — cada uma tem caso que a prove? Rodar a contraprova: injetar o valor da armadilha no dublê e confirmar que o caso cai.
3. **Ausência tolerada no snapshot** — entrada sem `connectorType`, sem `suppressionKeyFields` e sem `suppressionKeyFieldsOverride` renderiza sem `undefined` na tela?
4. **Três estados que colapsam** — existe algum caminho em que `'[]'` vira `null` ou o contrário, entre o `Select`, o modelo e o payload? Incluir o caminho de reabrir o diálogo depois de gravar.
5. **Concorrência do resumo** — `summarize` com fila de 4 sobre uma matriz de muitos vínculos: alguma resposta chega depois de a tela ter trocado de matriz e escreve na linha errada?
6. **Vacuidade dos casos novos** — algum dos 11 casos passa sem asserção que discrimine? Comentar o corpo do verbo exercitado e confirmar que o caso cai.

**Runtime:** n/a.

---

## ETAPA 12 — Fecho da E3: registries, arquivamento do PLAN e do par (Complexidade: Baixa)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/AUDITORIA_FRONTEND_2026-09-06.md` (shell), `docs/work/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md`, este PROMPT.

Esta é a **última** das três irmãs: ela fecha o PLAN.

- [x] `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` — a metade **(b)** fecha aqui (a metade (a) fechou na E3a). Com as duas fechadas, a DT **sai** do CONSOLIDADA e do PENDENTES e vai inteira para o RESOLVIDA, com o `arquivo:linha` de cada metade.
- [x] `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` — o **`B9c`** (criticidade crua no `ctx-matrices`) saiu da lista, fechado pela varredura de fecho desta ETAPA. **A DT continua aberta:** sobram `B3 B4 B15 B16 B28` no `ctx-matrices` e os itens dos outros quatro apps.
- [x] `DT-CTX-UI-ENABLED-VS-VISIBLE-01` — acrescentado que `ctx-matrices` **já** estava na regra (22 ligações de papel, todas em `visible`, zero em `enabled`) e que os fragments novos nasceram nela. A DT **não** fecha: os outros sete apps continuam divididos.
- [x] DTs novas nos **dois** registries no mesmo ato: `DT-CTX-MATRICES-GERACAO-DE-LEITURA-01`, `DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01`, `DT-CTX-MATRICES-EXPLICACAO-NAO-RENDERIZADA-01`, `DT-CTX-MATRICES-FILTRO-VINCULAR-01` e `DT-VALIDATION-RUNTIME-PENDING-E3C-01`, todas com entrada na CONSOLIDADA **§36** e linha na PENDENTES (contagem 70 → 74).
- [x] `docs/AUDITORIA_FRONTEND_2026-09-06.md` (shell): `B9c` marcado como fechado, com o registro de que o mapa entrou **literal** em vez da concatenação que a auditoria sugeria — chave montada por pedaços é invisível para a guarda de idioma.
- [x] **PLAN atravessado:** as três irmãs executaram e as três portas de runtime (`E3A-01`, `E3B-01`, `E3C-01`) fecharam — as duas primeiras com o arquivamento das irmãs, a `E3C-01` com a aprovação do operador em 2026-09-24. `PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md` passou a `Status: Executado`, recebeu a nota de fecho do PLAN_GUIDE §7, a revisão de resíduo do master §3.5.2 e a tabela de fecho dos 23 requisitos da §9.4, e foi arquivado em `docs/work/done/` junto com os **três** PROMPTs, este inclusive. Quando as três portas de runtime (`E3A-01`, `E3B-01`, `E3C-01`) estiverem fechadas pelo operador. Enquanto qualquer uma estiver aberta, cada par fica com a nota de `parcial` e o PLAN fica em `docs/work/`.
- [x] Master `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md`: a linha **E3** da §8 e o desdobramento da §4.3 registram as três irmãs executadas, com o par da E3c aguardando o juízo.
- [x] `npm run gen:index` e `npm run lint:docs` → **exit 0** (`gen-index OK — 130 documento(s) + 121 em work/done/`).
- [x] **Varredura de fecho (F-16 e F-17):** dois defeitos desta própria entrega achados ao fechar — a criticidade crua em cinco superfícies e a prosa prometendo os filtros que a premissa caída removeu. Corrigidos, com `TC-E3-41` novo e três casos reforçados; a mutação **M-E3C-7** derruba os quatro e foi revertida por hash (`b1463c5046d9` antes e depois).
- [x] **Enumeração completa das mutações desta entrega:** M-E3C-1 a M-E3C-8, mais M-LENTE-A, M-LENTE-B e M-LENTE-C. **Total: 11.** A `M-E3C-8` nasceu da 2ª varredura de fecho: esvaziar a célula de modo da tabela de vínculos derruba o `TC-E3-49`, que sem ela passava.
- [x] **`DT-VALIDATION-RUNTIME-PENDING-E3C-01` registrada** na forma da norma `1.7.0` (`DT_GUIDE.md` §6.5): só os seis itens do roteiro com a marca `aguarda degrau 4` e os três de gosto. O que a máquina prova ficou **fora** dela.
- [x] **Estado do par:** completo. PROMPT e PLAN em `docs/work/done/`, com a `DT-VALIDATION-RUNTIME-PENDING-E3C-01` fechada em 2026-09-24. **Nenhuma operação git foi executada nem proposta.**

**Runtime:** n/a.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação nos dois repositórios; confirma que o backend **já serve tudo** e está em paridade com o build | Baixa | somente leitura |
| 1 | `Backend.js`: portas `describe` e `attributes` | Baixa | `service/Backend.js` |
| 2 | Vínculos: condição servida, modo e política efetiva de **uma** sede; sai a precedência reescrita | Alta | `controller/MatrixObjectPage.controller.js`, `view/MatrixObjectPage.view.xml` |
| 3 | Diálogo do vínculo: chave de supressão com três estados e efetivo ao vivo | Média | `EditBindingDialog.fragment.xml`, controller |
| 4 | Diálogo de vincular: condição servida, modo e filtros derivados | Média | `LinkRulesDialog.fragment.xml`, controller |
| 5 | Escopo: fonte desligada visível e afinidade — fecha a metade (b) da DT | Média | controller, view |
| 6 | Simulação da matriz, com as cinco armadilhas do contrato tratadas | Alta | `MatrixDryRunDialog.fragment.xml`, view, controller |
| 7 | Detalhe do snapshot por versão, com ausência tolerada | Média | `SnapshotDetailDialog.fragment.xml`, view, controller |
| 8 | i18n nos dois bundles | Média | `i18n.properties`, `i18n_en.properties` |
| 9 | Bancada: 11 casos (`TC-E3-20..27`, `38..40`) + a 6ª mutação | Alta | `tools/test-verbos-runtime.js` |
| 10 | Porta de runtime em ciclo (build, deploy, sessão) e o roteiro M1–M6 dividido em máquina × juízo | Média | execução + tabela |
| 11 | Revisão adversarial (6 lentes) | Média | tabela de findings |
| 12 | **Fecho da E3**: registries, `Status: Executado` do PLAN e arquivamento das três irmãs | Baixa | registries + PLAN + master |

**Ordem:** 0 → 1 → … → 12. A 1 é pré-requisito da 2, da 3 e da 4 (as portas). A 2 é pré-requisito da 4 (a mesma sede de resumo). A 5, a 6 e a 7 são independentes entre si. A 9 depende de tudo. A 12 depende de a E3a e a E3b terem fechado.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F-01 | 0 | Info | `grep -c "Override " db/schema.cds` devolve **5**, não 4: o padrão casa também o comentário de `:379` ("// Override da chave de supressão…"). As quatro colunas existem, em `:376`, `:377`, `:378` e `:382` | Nenhum — a premissa vale; o número da expectativa é que media comentário junto | Medido por `grep -c '^ *[a-zA-Z]*Override *:'` → **4** |
| F-02 | 0 | Info | Três âncoras com deslocamento de uma linha ou duas: `matrix_not_published` em `srv/lib/errors.js:390` (esperado `:389`) e `id="tblBindings"` na view em `:300` (esperado `:299`) | Nenhum: os símbolos são únicos e as etapas navegam por texto | Nenhuma; anotado para as ETAPAs 2 e 6 usarem as linhas medidas |
| F-03 | 0 | Info | As âncoras da **bancada** deslocaram ~981 linhas: `iCasosAntesMatrices` em `:9821` (esperado `:8840`), `backendMatrizes` `:9829`, `moduloMatrizes` `:9853`, `montarMatriz` `:9882`, `drenar` `:9946`, `iCasosMatrices` `:10200`; os call sites de fora do bloco (`TC-AJ-SHC-47d/e/f`) em `:11127`, `:11152`, `:11179` | Nenhum, e era previsto: a E3b cresceu o bloco do `ctx-rules`. A Diretiva 13 e a ETAPA 0.1 mandam citar por símbolo, não por faixa — foi o que se fez | A ETAPA 9 relê o arquivo imediatamente antes de editar, como a Diretiva 13 exige |
| F-04 | 0 | Info | A linha de base da bancada é **271**, não 247: a E3b entrou e fechou em 2026-09-23, acrescentando `TC-E3-44..48` e reescrevendo `TC-E3-07`. `check-registros-servidos` passou de `12 fonte(s) · 18 array(s)` para `13 · 20`, e continua com **0 REGISTRO-DA-TELA** | Nenhum: o que a ETAPA 9 exige é que nenhum caso caia, não um número fixo. O piso segue 200 | A validação da ETAPA 9 passa a ler **≥ 282** (271 + 11), e o que decide é `FAIL` = 0 |
| F-05 | 0 | Baixa | `git status` do backend mostra `M` em `srv/lib/rule-describe.js`, `srv/lib/rule-evaluator.js`, `srv/service.js` e dois testes, mais `srv/lib/rule-definition-detail.js` novo — a tradução dos `detail` do avaliador, entregue e **deployada** hoje | Nenhum para esta entrega: a parada do §10.2 é sobre `srv/lib/matrices.js`, `srv/service.cds` e `db/schema.cds`, e **nenhum dos três** está modificado. A paridade `gen/srv` está IGUAL, porque o `mbt build` de hoje regenerou o `gen/` | Nenhuma. Registrado para o operador saber que o working tree do backend carrega a entrega de i18n aguardando commit dele |
| F-06 | 0 | Info | A sessão do executor não tem `TodoWrite`, que o protocolo (bullet 2) e a `/run-prompt` FASE 2 exigem | Nenhum no resultado; o acompanhamento por etapa vai nas mensagens, com a validação de cada uma reportada verbatim | Nenhuma. É a mesma ausência registrada na E3b (F-01 de lá) |
| F-07 | 4 | **Média — premissa caída (§10.2)** | A ETAPA 4 manda o diálogo de vincular ganhar `Select` de modo e `Select` de tipo de conector. `sap.m.TableSelectDialog` **não hospeda controle arbitrário** na versão do projeto (`minUI5Version` 1.136): o language server do UI5 recusou `infoToolbar` e `subHeader` — *"is neither a class name in the sap.m namespace nor an aggregation of the sap.m.TableSelectDialog class"*. Não há precedente de nenhuma das duas no shell, e `check-view-integrity` **não** valida nome de aggregation, então a forma errada passaria na cadeia e quebraria só ao abrir o diálogo | Os dois filtros declarados na ETAPA 4 e no `TC-E3-24` não existem. O resto da etapa foi entregue e **a validação dela fecha inteira**: a concatenação saiu (0), a condição é servida por `RuleSummary.summarize`, a coluna `colAvailMode` existe e a busca passou a varrer `_condition` — que é onde o texto da regra composta mora | Caminho conservador tomado: entregar tudo menos os dois `Select`, e **não** inventar o controle. Hospedá-los exige trocar `TableSelectDialog` por `Dialog` + `Table` (aí `infoToolbar` existe), o que reescreve seleção múltipla, busca, `growing` e confirmação de um diálogo que funciona — redesenho, não execução (§10.2: o PROMPT executa, não re-decide). Vira `DT-CTX-MATRICES-FILTRO-VINCULAR-01`; o `TC-E3-24` é escrito na ETAPA 9 só sobre a parte entregue, com a parte de filtro declarada ausente |
| F-08 | 9 | Info | O PROMPT declara as mutações M-E3C-1 a M-E3C-5 nas ETAPAs 2, 3, 5, 6 e 7, mas os casos que elas derrubam (`TC-E3-21`, `23`, `25`, `38`, `27`) só nascem na ETAPA 9 | Nenhum no resultado: não há como derrubar caso que ainda não existe. Rodar antes seria teatro | As **seis** rodaram na ETAPA 9, cada uma com o caso nomeado caindo e restauração conferida por **hash** do arquivo. A M-E3C-1 precisou do texto real (`t(` e não `this.t(`), o que o próprio mecanismo acusou como "trecho não achado" em vez de passar verde |
| F-09 | 9 | **Média** | A `M-E3C-5` não tinha discriminador: o `TC-E3-27` provava a leitura sob demanda, mas **não** que a lista de versões continua sem o campo. A mutação passaria verde — caso que não cai com a mutação declarada é caso vazio (lente 6 da ETAPA 11) | Uma das cinco mutações do PROMPT não media nada | O `TC-E3-27` ganhou a asserção que faltava — monta um segundo alvo, chama `_loadVersions` e confere o `$select` — **antes** de a mutação rodar. Com ela, a M-E3C-5 cai |
| F-10 | 9 | **Média** | Duas lacunas do ARNÊS da bancada, não do produto: `JSONModelDouble` sem `setSizeLimit` e o dublê de diálogo sem `getBinding`. A segunda é a séria — `onLinkRules` **já** chamava `getBinding` antes desta entrega, e nenhum caso exercitava aquele verbo | O erro morria dentro do `catch` do verbo, a lista chegava vazia, e o caso acusaria o PRODUTO por uma falta do teste. Foi preciso instrumentar o caso para ver `oDialog.getBinding is not a function` | Os dois métodos entraram no arnês, com o motivo escrito. `reg.filtros` passou a guardar o que a tela filtrou, para quem quiser medir |
| F-11 | 11 | **Alta** | **A afinidade era uma SEGUNDA SEDE — o pecado que esta entrega existe para remover.** O texto dizia "N regras **avaliam aqui**", que é a conta de `srv/lib/classifier.js` (`loadEligibleMatrices`), e a minha divergia em quatro pontos: ignorava o `connectorType` da própria matriz (`classifier.js:415-416` descarta a matriz inteira), lia o tipo **vivo** da regra em vez do congelado (`classifier.js:523-527` lê do snapshot), contava regra sem versão publicada (`matrices.js:106-108` a mantém fora do snapshot) e somava vínculo e regra desligados (`classifier.js:468` e `:518`) | Matriz pinada em AUDITLOG com fonte S4 no escopo diria "5 regra(s) avaliam aqui" e o motor avaliaria **zero**. E a deriva regra-publicada-sem-republicar apareceria invertida, contada como "fica de fora" na aba Fontes enquanto o motor avalia | Os dois filtros que a linha viva **permite** aplicar entraram (publicação e liveness dos dois lados). O texto deixou de afirmar o que o classificador decide: passou a falar de **compatibilidade de tipo** (`affinityAll`/`affinitySome`/`lblAffinity` reescritos nos dois bundles). Os dois que dependem do snapshet — tipo congelado e `connectorType` da matriz — ficam na `DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01` |
| F-12 | 11 | **Alta** | **A coluna "Estado" do detalhe do snapshot dizia "Ligada" para toda entrada, de toda versão, sempre.** `MatrixRules.enabled` **não** viaja no conteúdo congelado: `srv/lib/matrices.js:30` fecha `BINDING_FIELDS` em `sortOrder` mais os três overrides, e o cabeçalho do módulo declara que liveness fica de fora de propósito. `e.enabled` era sempre `undefined`, e `undefined === false` é sempre falso | O diálogo existe para mostrar o que a matriz **avalia**, e afirmava avaliar uma regra que o classificador pula. Pior: **a fixture do `TC-E3-27` inventava `enabled` nas entradas**, um campo que o produto nunca escreve — o caso exercitava um snapshot inexistente e por isso não pegava nada | Coluna removida do fragmento (o estado do vínculo já tem coluna na aba Regras, onde é verdade) e o derivado saiu do controller. A fixture parou de inventar o campo, e o caso passou a **cobrar** que nenhum derivado de estado nasça do congelado |
| F-13 | 11 | **Alta** | **A janela da simulação ligava `value=` do `DateTimePicker` a uma string ISO.** `value` é a string no formato de EXIBIÇÃO do controle, não uma data: no instante em que o operador ajusta a janela — que é a razão do diálogo existir — o binding devolvia `"2026-09-24-10-00-00"` ao modelo, e isso ia num parâmetro `Timestamp` | Ou a action é recusada, ou volta lista vazia e a tela anuncia "Eventos avaliados 0" para uma janela que o operador acabou de digitar. **A bancada ficava verde porque nenhum caso tocava nos pickers** — só o caminho "não mexa e aperte Simular" era exercitado | `dateValue` nos dois pickers, `Date` no modelo e ISO na montagem da chamada — a forma que `ctx-rules` (`DryRunSection`) já usa. `TC-E3-26` passou a cobrar ISO-8601 no payload; a mutação `M-LENTE-B` derruba |
| F-14 | 11 | Média | **Três casos passavam com o verbo esvaziado** (lente 6): a carga das fontes do dry-run podia ser apagada inteira (nenhuma asserção lia `/sources`, e os cinco casos escreviam `/source` à mão), a **leitura** dos três estados da chave nunca era exercitada com valor diferente de `null`, e a guarda de `explanations` não tinha o lado positivo — `TC-E3-39` entregava lista vazia nos dois ramos | Caso que não cai com a mutação declarada é caso vazio: as três armadilhas estavam "tratadas" sem nada que o provasse | Os três ganharam discriminador. Provado por mutação: `M-LENTE-A` (carga das fontes), `M-LENTE-B` (janela em ISO) e `M-LENTE-C` (leitura da chave própria), cada uma derrubando o caso nomeado e restaurando por hash |
| F-15 | 11 | Média | **A afinidade apagava a cada escrita de escopo e envelhecia a cada escrita de vínculo.** `_refreshAffinity` tinha uma única chamada, dentro de `_loadAll`: pausar um escopo, adicionar ou remover fonte, reordenar — todos reconstruíam as linhas com o texto em branco e ninguém recalculava. É determinístico, não corrida | A coluna sumia da tela até o operador sair da matriz e voltar; e no sentido inverso, vincular três regras deixava a contagem antiga na aba Fontes | Chamada no fim de `_loadScopes` **e** de `_loadBindings`. O método já era idempotente e não faz requisição |
| F-16 | 12 | **Alta** | **A criticidade chegava à tela como código do servidor — e esta entrega alargou o defeito.** `B9c` da auditoria de 2026-09-06 já registrava `MEDIUM/HIGH/CRITICAL` crus na tabela de regras e no diálogo de vincular, com as quatro chaves traduzidas existindo nos dois bundles e usadas **só** nos itens do `Select` de ajuste. A E3c acrescentou **três** superfícies novas com o mesmo vício: a coluna Ajuste, o efetivo ao lado do campo no diálogo de vínculo e a política da simulação — que o detalhe do snapshot reaproveita | A coluna Ajuste existe para **nomear** o que foi ajustado, e respondia `Criticidade HIGH (ajustada aqui)`: metade em português, metade no vocabulário interno. O operador escolhe "Crítica" num `Select` logo acima e o campo ao lado respondia `CRITICAL` | Mapa literal completo (`CHAVE_DA_CRITICIDADE`) e formatador `_textoDaCriticidade`, no molde dos dois vizinhos — montar a chave por concatenação esconderia o texto da guarda de idioma. As **cinco** superfícies passaram a ler o texto; o código cru fica na linha só para a **cor** da marca, que compara com ele. Valor fora do vocabulário volta como veio, porque célula vazia perde o dado. `TC-E3-41` novo, `TC-E3-21`, `TC-E3-22` e `TC-E3-24` reforçados; a mutação **M-E3C-7** (formatador devolvendo o código) derruba os quatro e foi revertida por hash. **`B9c` fecha** |
| F-17 | 12 | Média | **Prosa prometendo os filtros que a premissa caída removeu.** Depois do F-07 ficaram no controller cinco blocos descrevendo um recorte por modo e por tipo de fonte que não existe: a abertura de `onLinkRules` dizia que "os dois filtros são DERIVADOS das regras carregadas", dois comentários de documentação órfãos ("Modo escolhido no filtro", "Tipo de fonte escolhido no filtro") sobraram sobre uma função que não é nenhum dos dois, o texto do montador falava em "os três filtros somados", o fecho da descrição afirmava republicar opções de um `Select` inexistente, e uma linha de documentação dizia apenas "O diálogo que contém um controle do `infoToolbar`" — resíduo da forma recusada pelo UI5 | Quem lê o controller para entender o diálogo encontra três filtros; quem lê o fragmento encontra um. A prosa deixa de ser mapa do código, e o próximo a mexer ali acredita nela antes de medir | Os cinco blocos reescritos pelo que o código faz, com a ausência **declarada** e apontada para a `DT-CTX-MATRICES-FILTRO-VINCULAR-01`. A forma de lista do montador fica, porque é onde o recorte entra quando a DT fechar |
| F-18 | 12 | **Alta** | **A tabela de vínculos nunca mostrou o modo nem o tipo de fonte — e os dois eram calculados a cada carga.** A RF-MAT-01 pede condição, **modo** e **tipo de conector da regra** na linha do vínculo. `_modeText` era decorado em `_loadBindings` e lido **zero** vezes em `view/MatrixObjectPage.view.xml`; `_connectorTypeText` era decorado no catálogo do diálogo de vincular e lido por **ninguém**, em lugar nenhum | O operador via a condição por extenso sem saber se a regra é simples, composta ou de agregação — que é o que decide se ela tem o que avaliar na fonte varrida. A RF-MAT-02 perdia a mesma coluna no diálogo de escolher. **Nenhuma guarda pegou:** `check-modelo-sem-leitor` varre `setProperty` de caminho literal, e decoração de linha entregue por `setData` não é isso; `check-membros-sem-uso` olha membro de controller, não de objeto de dado | Duas colunas novas na tabela de vínculos (modo e tipo de fonte, com `demandPopin`) e uma no diálogo de vincular, mais `b._connectorTypeText` decorado no vínculo. Chave `colConnectorType` nos dois bundles. **RF-MAT-01 fecha**; a RF-MAT-02 fica só com os dois filtros, que seguem na `DT-CTX-MATRICES-FILTRO-VINCULAR-01` |
| F-19 | 12 | **Alta** | **Três decorações de linha mortas, e a terceira e a quarta só apareceram quando a guarda existiu.** Além das duas do F-18: `b._ruleId` era gravado e lido por ninguém (`b.rule_ID` é o campo real), e `b._policy` guardava o objeto de política inteiro que o diálogo **recalcula** por conta própria | Trabalho por linha de vínculo, a cada carga, jogado fora — e, no caso do `_policy`, um objeto inteiro copiado para dentro do modelo da tela sem leitor. Pior: eram indistinguíveis de campo que a tela devia ler e não lê, que é o defeito do F-18 | As duas atribuições removidas. **A guarda nova `TC-E3-49`** varre as decorações de `_loadBindings` e cobra que cada uma tenha leitor — na tela **pelo prefixo `bindings>`** ou no próprio controller. Foi ela que achou `_ruleId` e `_policy`, depois de ser escrita para o F-18 |
| F-20 | 12 | Média | **A primeira versão da guarda nova passava na mutação.** `TC-E3-49` aceitava leitura por **qualquer** modelo, e `_modeText` também é lido como `availableRules>_modeText` e `snapshot>_modeText`: esvaziar a célula da tabela de vínculos deixava a bancada verde, porque o homônimo de outra tela respondia por ele | Guarda que não cai com a mutação declarada é guarda cega — e esta nasceria cega justamente sobre o defeito que a motivou | O prefixo passou a importar: decoração de `_loadBindings` só conta como lida se a tela a lê como `bindings>`. A mutação **M-E3C-8** (esvaziar a célula de modo) passou a derrubar o caso, e o arquivo voltou ao hash `efc1da17caa7` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-MATRICES-FILTRO-VINCULAR-01 | 4 | O diálogo de vincular regras não tem filtro por **modo** nem por **tipo de fonte** (RF-MAT-02). A busca por texto cobre nome, descrição e a condição servida, mas num catálogo de 89 regras achar "as de agregação do AUDITLOG" continua sendo leitura linha a linha. Causa: `sap.m.TableSelectDialog` não aceita controle arbitrário, e hospedar os dois `Select` exige trocá-lo por `Dialog` + `Table` — redesenho do diálogo, com seleção múltipla, busca, `growing` e confirmação reescritos | 🟠 Média | O dado já está na tela (`_modeText` e `connectorType` em cada linha) e a busca acha por texto; o que falta é o recorte declarado. Fazer o redesenho dentro desta entrega poria em risco um diálogo que funciona, por um ganho de conveniência — e o PROMPT executa, não re-decide (§10.2) |
| DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01 | 11 | A coluna de compatibilidade do escopo conta pela linha VIVA de `Rules`, não pelo conteúdo congelado, e **não** confere o `connectorType` da própria matriz — que `srv/lib/classifier.js:415-416` usa para descartar a matriz inteira. Ela já aplica publicação e liveness dos dois lados, e o texto foi reescrito para falar de compatibilidade de tipo em vez de afirmar "avaliam aqui", justamente porque a conta do motor ela não pode reproduzir. Restam duas divergências: regra cujo tipo mudou depois da última republicação da matriz é contada pelo tipo novo, e matriz pinada num tipo não mostra que descarta a fonte inteira | 🟠 Média | O número é uma **aproximação declarada**, e o texto não promete mais do que entrega. O caminho certo é derivar de `dryRunMatrix`, que já serve `inScope` e `skippedEntries` para o par matriz×fonte — mas isso é uma requisição por linha de escopo e um desenho que o PROMPT não decidiu. `MATRIX_FIELDS` também precisaria do `connectorType` da matriz |
| DT-CTX-MATRICES-GERACAO-DE-LEITURA-01 | 11 | **Pré-existente, alcançada por esta entrega.** Nenhuma leitura do `MatrixObjectPage` confere a qual matriz a resposta pertence. `onScopeOrderChange` é o único mutador de escopo **sem** `setBusy`: com a tela livre, dá para voltar e abrir outra matriz enquanto a recarga da anterior está em voo, e a resposta atrasada vence — a aba passa a mostrar escopos ou vínculos de outra matriz. A partir daí `_move`, `onUnlinkRule` e `onToggleBindingEnabled` montam a chave com `this._matrixId` (já a nova) e `rule_ID` (da antiga), gravando em chave que ou não existe ou é de outro vínculo. Esta entrega **alarga** a janela: `_refreshAffinity` cruza o modelo de escopos com `_allBindings` sem conferir que são da mesma matriz, e produz um número plausível e errado | 🔴 Alta | Escrita em chave errada é a pior classe de defeito desta tela, e ela existia antes. O conserto é um contador de geração em `_onRouteMatched`, capturado por `_loadAll` e conferido em cada `.then`, mais `setBusy` no `onScopeOrderChange` — mudança no ciclo de carga inteiro do controller, que o PROMPT não escopou e que pede o seu próprio par PLAN/PROMPT |
| DT-CTX-MATRICES-EXPLICACAO-NAO-RENDERIZADA-01 | 11 | O interruptor "Explicar por nó" da simulação faz o servidor gastar um `explainDefinition` por evento amostrado (`srv/service.js:1687-1690`) e a tela **não mostra nenhum nó**: o diálogo não tem coluna, painel nem clique que leia `explanations`. O único efeito visível do interruptor é quando ele FALHA — a faixa que explica por que a lista veio vazia em regra simples e de agregação | 🟠 Média | O PROMPT pede que `explanations` vazio seja explicado, e isso está feito e provado. Renderizar os nós é desenho novo — o `ctx-rules` já tem o molde (`ExplainDialog.fragment.xml`). Enquanto não for feito, o interruptor pede ao servidor um cálculo que a tela descarta; a alternativa honesta seria retirá-lo |

## Pré-condições medidas em 2026-09-17

| # | O que | Situação |
|---|---|---|
| P-1 | `dryRunMatrix` (6 parâmetros, resultado com 10 campos e 11 por regra), `EffectivePolicy` (8 campos, origens `override`/`rule`/`default`), `snapshotRules`, as 4 colunas de override de `MatrixRules`, `listDryRunSources` e a recusa 409 | ✅ Todos servidos, e `gen/srv` em paridade com `srv`. **A E3c não tem etapa de backend.** |
| P-2 | `apps/shared/rule-policy.js` e `rule-summary.js` sincronizados para `ctx-matrices/webapp/shared/` | ✅ Existem — e têm **zero consumidores** neste app. Esta entrega é o primeiro leitor |
| P-3 | Gating por papel em `visible` | ✅ 22 ligações, todas em `visible`, zero em `enabled`. **A propriedade é `canAdmin`; `canManage` não existe neste app** |
| P-4 | `check-registros-servidos` cobrindo os dois apps | ✅ `0 REGISTRO-DA-TELA` em 2026-09-17 |
| P-5 | Cadeia do shell verde, bancada em 247 casos (piso 200), bloco `ctx-matrices` com 8 casos | ✅ `npm run lint` exit 0 |
| P-6 | `MatrixDryRunDialog`, `SnapshotDetailDialog`, `Backend.describe`, `Backend.attributes`, `_affinityText`, leitor de `_sourceEnabled` | ⬜ **Nenhum existe** — são o trabalho desta entrega |
| P-7 | Condição formatada na tela em dois lugares e precedência reescrita no controller | ⬜ **Existem e saem** nas ETAPAs 2 e 4 |
