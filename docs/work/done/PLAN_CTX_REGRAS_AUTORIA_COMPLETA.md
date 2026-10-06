# PLAN — E3: autoria completa no ctx-rules e leitura/escopo no ctx-matrices (REGRAS_AUTORIA_COMPLETA)

**TL;DR:** Fazer as duas telas do domínio de regras falarem a linguagem inteira do motor sem reimplementar nada dela: o `ctx-rules` passa a criar, ler, editar, validar, comparar e simular regras nos três modos (simples, composta e agregação) com o servidor como sede de operadores, catálogo, resumo, diagnóstico e política; o `ctx-matrices` mostra condição legível e política efetiva por vínculo, ajusta a chave de supressão, simula no contexto da matriz, explica fonte desligada e afinidade no escopo e abre o snapshot de cada versão por entrada. Uma guarda no shell impede que qualquer lista de operadores, atributos ou tipos de fonte volte a nascer num controller. Um único acréscimo de contrato no backend (a forma de valor de cada operador na projeção da DSL) fecha a lacuna que a E1 deixou.

**Status:** Executado *(E3a em 2026-09-17, E3b em 2026-09-23 e E3c em 2026-09-24; as três portas de cada irmã fechadas e o roteiro M1–M6 da E3c aprovado pelo operador em 2026-09-24)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-24 (nota de fecho)
>
> **Entregue e provado.** As duas telas do domínio de regras passaram a falar a linguagem inteira do motor sem reimplementar nada dela. O `ctx-rules` cria, lê, edita, valida, compara e simula regra nos três modos, com o servidor como sede de operadores, catálogo, resumo, diagnóstico e política. O `ctx-matrices` mostra condição servida, modo e tipo de fonte por vínculo, política efetiva de **uma** sede compartilhada, chave de supressão nos três estados que o backend distingue, escopo com a fonte desligada, simulação da matriz e detalhe do snapshot por versão. A guarda `tools/check-registros-servidos.js` impede que lista de operador, atributo ou tipo de fonte volte a nascer num controller. No backend, um único acréscimo aditivo de contrato. **Portas:** bancada do shell em **285 casos** (linha de base 247 na redação), `npm run lint` exit 0 nos 31 elos, `npm test` do backend 79 suítes com 0 falhas, e três ciclos de build e deploy no dia do fecho, o último em `2026-09-24T11:44:07Z`, com o artefato do app-host conferido contra `dist/` por sha256.
>
> **O que a execução ensinou sobre ESTE PLAN.** Três coisas, nesta ordem de importância. (1) **O juízo do operador acha o que a bancada não vê, e isso não é acidente:** a E3b levou sete defeitos em duas rodadas de tela sobre 266 casos verdes, e nenhum deles era de lógica — eram rótulo cortado, chave gravada no lugar do rótulo, painel abrindo do lado errado. A bancada prova contrato; ela não prova que a tela diz o que devia dizer. (2) **Requisito que o PLAN escreve em prosa não vira prova sozinho:** a RF-MAT-01 pedia condição, modo e tipo de conector na linha do vínculo, e por três semanas só a condição chegou à tela — os outros dois eram calculados e jogados fora, com a cadeia inteira verde. Requisito precisa de caso que o cobre pelo **nome**, e a auditoria de fecho foi o que descobriu isso. (3) **Guarda nova nasce cega até a mutação provar o contrário:** a guarda que achou o defeito acima passava na própria mutação que a motivou, porque aceitava um homônimo de outra tela como leitor.
>
> **Sucessor.** Nenhuma frente nova é aberta por este fecho. O que sobrevive está declarado: quatro dívidas do `ctx-matrices` (a corrida de carga com escrita em chave errada, a compatibilidade aproximada, a explicação não renderizada e os filtros do diálogo de vincular), o resíduo do editor do `ctx-rules` e o ponto cego das guardas do shell — todas em [CONSOLIDADA §36](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md). O master do motor **não** fecha com esta entrega: os aceites dele não rodam como escritos, e isso está em `DT-CTX-MASTER-ACEITES-SEM-ALVO-01`.

**Dependências:** [master do motor agnóstico](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §4.3, §5.1 (TC-MRA-11, 12, 20, 21), §6 e §9 (Planejado, 2026-09-16); E1 executada ([`done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) — capacidades, catálogo, `describeRuleDefinition`, `explain`); E2 executada ([`done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md) — `EffectivePolicy`, `suppressionKeyFields`, `sampleEvents`, `dryRunMatrix`); norma de UI do shell (`mav-context-engine-shell/docs/qualidade-ui.md`) e [padrão de frontend](../../standards/ui5-frontend.md).

**Escopo:** Backend (aditivo, sem schema: `srv/lib/rule-evaluator.js`, `srv/service.cds`, teste, API) | Shell `mav-context-engine-shell` — `apps/ctx-rules`, `apps/ctx-matrices`, `apps/shared/` (1 módulo novo), `tools/` (1 guarda nova, casos novos na bancada) | i18n pt/en dos dois apps | Docs dos dois repositórios.

**Arquivos afetados:**

*Backend (`mav-context-engine`)*
- `srv/lib/rule-evaluator.js` — sedes nomeadas para "operador sem valor", "valor em lista" e "valor numérico" usadas pela própria compilação; `dslCapabilities()` as projeta.
- `srv/service.cds` — `RuleDslCapabilities` recebe três listas planas aditivas (`noValueOperators`, `listValueOperators`, `numericOperators`).
- `test/lib/test-rule-contrato.js` (TC-CTD-7 estendido), `test/integration/test-rule-contrato-service.js` (TC-CTD-13 estendido).
- `docs/api/01_Motor_de_Regras.md` (bloco de `ruleDslCapabilities`), `docs/api/openapi/main.v1.json` (gerado), `docs/features/01_Regras_Versoes_Matrizes.md` §"Planos futuros", `docs/ROTEIRO_IMPLEMENTACAO.md`, registries de DT.

*Shell (`mav-context-engine-shell`)*
- `apps/shared/rule-policy.js` — **NOVO**: política efetiva de um vínculo (override × regra), com o mesmo vocabulário de origem do backend (`override`/`rule`/`default`); sincronizado para os dois apps por `tools/sync-shared.js`.
- `apps/shared/rule-summary.js` — **NOVO**: cache e fila de chamadas a `describeRuleDefinition` para listas (recebe a porta de rede por parâmetro; serve aos dois apps).
- `apps/ctx-rules/webapp/model/formatter.js` — perde os registries literais; passa a formatar o que o servidor entrega.
- `apps/ctx-rules/webapp/model/definition-tree.js` — **NOVO**: árvore `when` ⇄ linhas planas indentadas do construtor (puro, sem UI5).
- `apps/ctx-rules/webapp/model/backend.js` — `describe`, `capabilities`, `attributes` (uma porta cada, com cache de sessão).
- `apps/ctx-rules/webapp/controller/RulesList.controller.js`, `controller/RuleObjectPage.controller.js`, `view/RulesList.view.xml`, `view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `view/fragments/DryRunSection.fragment.xml`, `view/fragments/PublishRuleDialog.fragment.xml`, `manifest.json` (rota `ruleNew`, lib `sap.ui.codeeditor`), `css/style.css`, `i18n/i18n.properties`, `i18n/i18n_en.properties`.
- `apps/ctx-rules/webapp/view/fragments/ConditionBuilder.fragment.xml`, `AggregateForm.fragment.xml`, `JsonEditor.fragment.xml`, `PolicyPanel.fragment.xml`, `ExplainDialog.fragment.xml` — **NOVOS**.
- `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`, `service/Backend.js`, `view/MatrixObjectPage.view.xml`, `view/fragments/EditBindingDialog.fragment.xml`, `view/fragments/LinkRulesDialog.fragment.xml`, `i18n/i18n.properties`, `i18n/i18n_en.properties`.
- `apps/ctx-matrices/webapp/view/fragments/MatrixDryRunDialog.fragment.xml`, `SnapshotDetailDialog.fragment.xml` — **NOVOS**.
- `tools/check-registros-servidos.js` — **NOVO**: a guarda da TC-MRA-21, no esqueleto `tools/lib/guarda.js`, encadeada em `check:front`.
- `tools/test-definition-tree.js`, `tools/test-rule-policy.js` — **NOVOS**: testes em node dos módulos puros (molde `tools/test-app-url.js`), encadeados em `check:front`.
- `tools/test-verbos-runtime.js` — casos novos nos blocos `ctx-rules` e `ctx-matrices`.
- `docs/new-app-guide.md` §9 (linha da guarda nova), `docs/AUDITORIA_FRONTEND_2026-09-06.md` (itens riscados com o fecho).

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | O servidor é a sede de catálogo, capacidades, validação, resumo e simulação; a tela só apresenta (master §9.4; RF-COM-01/02; ADR-0039 r.2) | Nenhum registry de operadores, atributos, perfis ou tipos de fonte em JS ou JSON dos apps; nenhum avaliador de condição no navegador; o resumo legível vem de `describeRuleDefinition` também para regra v1 |
| P2 | Um modo por regra, salvo em uma operação, sem coexistência de `definition` com `field/operator/value` e sem conversão automática de snapshots (master §4.3, §9.3; ADR-0033) | O salvar da página é **um `PATCH Rules(ID)`** com o estado completo (as colunas do outro modo vão como `null` na mesma requisição); `UpsertSimpleRule` fica só na criação rápida do modo simples |
| P3 | Requisito sem contrato de backend não entra na tela; contrato que falta é acrescentado como incremento aditivo e read-only, nunca como lista local (master §4.3 "cada um com o contrato de backend que o serve"; invariante 11) | A forma de valor de cada operador (sem valor / lista / número) entra em `ruleDslCapabilities`; a presença de atributo por adaptador (RF-RUL-05) **não** entra — é contrato da E4 (`DT-CTX-VOCABULARIO-POR-CONECTOR-01`) e a tela nasce sem esse filtro, com a ausência dita na §9.2 |
| P4 | Diagnóstico nunca devolve valores do evento (E1 P4; E2 P6) | A explicação por nó mostra caminho, presença e resultado; a coluna "valor" não existe na tela; `personalData` do catálogo marca o atributo no ComboBox |
| P5 | `false`, `0` e lista vazia são escolhas explícitas, distintas de "não definido" (RF-RUL-07; E2 P2) | No vínculo, `suppressionKeyFieldsOverride` tem três estados na tela: herdar (`null`), sem chave aqui (`[]`), lista própria; o efetivo aparece ao lado com a origem |
| P6 | A UI esconde a ação que o papel não permite; quem barra é o backend (norma §6; master §9.7) | Nos dois apps, toda ação de escrita fica em `visible` por papel; `enabled` fica para estado (seleção, modo de edição) — é a decisão da `DT-CTX-UI-ENABLED-VS-VISIBLE-01` **para estes dois apps** (§3.7) |
| P7 | Os apps são servidos de `dist/`, e a prova é nas duas superfícies (standalone e Work Zone) (RF-COM-04; [ui5-frontend §8](../../standards/ui5-frontend.md)) | A entrega inclui `npm run build` do shell e o roteiro de tela nas duas superfícies; editar `webapp/` sem rebuild não é entrega |
| P8 | Parar só pela lista fechada; descoberta vira finding (master P8/P9; PROMPT_GUIDE §10.2) | Contrato que se revelar insuficiente na execução é registrado como finding com a lacuna nomeada, não improvisado na tela |

### 0.1 Correção de premissa herdada

- O master §9.8 manda a guarda da TC-MRA-21 entrar "no `npm test` do shell". **O shell não tem `npm test`** (medido em 2026-09-16: `package.json` do `mav-context-engine-shell` só declara `build`, `lint`, `check:mbt`, `check:ws`, `check:deps`, `check:apps`, `check:front`). A suíte do shell é a cadeia `npm run lint` → `check:front`, que já encadeia 27 guardas e bancadas com `&&` (de `check-bootstrap` a `check-dist`). A guarda nova entra nessa cadeia, antes de `check-dist`, e é ela que fecha o portão 2 do DoD do lado do shell.
- O master §9.8 nomeia `tools/check-paging-callsites.js` como molde. Desde então o shell ganhou o esqueleto `tools/lib/guarda.js` (`criarGuarda` com `piso`, `sumario` e self-test obrigatório com caso `acusa` e caso `limpo`; guarda sem `selfTest()` é acusada por `check-deps`). O molde é o esqueleto; `check-paging-callsites.js` continua a referência para o **estilo** do self-test por mutação.
- O master §9.4 (RF-RUL-05) prevê "presença por adaptador como filtro opcional" e o master §9.3 diz que `listRuleAttributes` tem "metadados ampliados em E1/E4". A E1 entregou `key`, `label`, `description`, `example`, `values` e `personalData` (`srv/service.cds:927-939`); a presença por adaptador é matéria da E4. Esta entrega apresenta o que existe e não inventa a coluna.
- A `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` cita `formatter.js:174-175` e `:187-193` para o resumo vazio e o separador solto; hoje as linhas são `:169` (`conditionText` devolve `""` sem `field`) e `:187` (`" · "` concatenado à condição vazia). O código não mudou de forma; as linhas andaram.

---

## 1. Contexto

### 1.1 Estado atual

**Backend (E1 + E2, executadas e deployadas):** `ruleDslCapabilities` (`srv/service.cds:344`) projeta operadores dos dois modos, `valueFieldOperators`, limites e métricas, lidos das constantes do avaliador (`srv/lib/rule-evaluator.js:769-784`). `describeRuleDefinition` (`:356`) devolve `{valid, mode, errorPath, errorDetail, summary, referencedFields}` no idioma do request, para `Viewer`; `mode` ∈ `v1`/`tree`/`aggregate` (`srv/lib/rule-describe.js:174-177`). `listRuleAttributes` (`:540`) devolve o catálogo com `personalData`. `dryRunRule` (`:282`) aceita `definition` inline, `explain` e `sampleEvents`; devolve `evaluated`, `matched`, `truncated`, `notified`, `suppressed`, `policy`, `context`, `sample` e `explanations` (nós com `path`, `nodeType`, `field`, `op`, `present`, `valueField`, `valueFieldPresent`, `result` — `:636-645`). `dryRunMatrix` (`:324`) simula a versão publicada da matriz por fonte, janela e limite. `EffectivePolicy` (`:707-716`) carrega quatro valores e quatro origens. `MatrixRules.suppressionKeyFieldsOverride` e `Rules.suppressionKeyFields` existem; `copyRule` preserva a definição inteira e a chave. O `PATCH` em `Rules` é uma das seis portas que compilam a definição, recusa os dois modos na mesma linha com o estado atual em mãos (`srv/service.js:1011-1062`), valida a chave de supressão e o tipo de conector (`:1063-1098`), e recusa conteúdo de regra managed (403 `rule_pack_content_immutable`).

**O que falta no contrato:** a projeção diz quais operadores existem e quais aceitam `valueField`, mas não diz **qual forma de valor** cada um exige. Essa informação vive espalhada na compilação: `needsValue` por operador v1 (`rule-evaluator.js:67-74`), `op !== 'exists' && !temValue` (`:423`), `in`/`notIn` exigem array (`:426-430`), `gt/gte/lt/lte` comparam `Number(...)` (`:297-305`). Sem ela, um construtor que esconde o campo "valor" em `IS_SET`/`exists`, mostra lista em `IN_LIST`/`in`/`notIn` e teclado numérico em `gt`…`lte` precisaria de uma lista própria — exatamente o que RF-COM-01 proíbe.

**`ctx-rules` (medido em 2026-09-16 no working tree do shell):**
- `model/formatter.js:22-31` mantém `OPERATORS` (os seis do v1), `OPERATORS_WITHOUT_VALUE`, `OPERATOR_LIST`, `CRITICALITIES` e `ORIGINS` como "registries fechados espelhados de `db/schema.cds`"; `conditionText` (`:168-178`) devolve `""` quando não há `field`, e `definitionSummary` (`:181-188`) concatena `" · "` a essa string vazia — é o `" · Média"` do item B19 e a coluna vazia do B1.
- `controller/RuleObjectPage.controller.js`: `_fillSelects` (`:133`) preenche os `Select` a partir das listas do formatter; `onSave` (`:651-771`) exige `field`/`operator` de toda regra (A4), envia sempre as três discretas por `UpsertSimpleRule` (B11) e limpa `connectorType` num `PATCH` separado antes do upsert; `_differsFromPublished` (`:579-612`) compara só `field/operator/value` e política; `onRunDryRun` (`:897-975`) monta o rascunho só com as discretas (A5, HTTP 400 em regra de árvore), ignora `truncated` (B10) e nunca pede `explain`; `_apply` (`:307`) não deriva o modo da regra.
- `view/RuleObjectPage.view.xml`: `secDefinition` (`:120`) é um `SimpleForm` v1 com `inpField` (texto livre com popover), `selOperator`, `inpValue`/`taValueList`, `selCriticality`, `selConnectorType`, `swEnabled` e o painel `pnlAdvanced` (`:313`) com `inpCooldown` e `swNotify`; nenhum lugar mostra `suppressionKeyFields`; `secSimulation` (`:533`) inclui o fragment `DryRunSection` (fonte, janela, limite, veredito, amostra).
- `controller/RulesList.controller.js`: `_applyFilters` (`:262-292`) busca em `["name","ruleKey","field","description","value"]` — a condição de uma regra em árvore mora em `definition` (B18); filtros por criticidade, origem, estado e avaliação; a cadeia de avaliação (`:158-200`) olha o **tipo** da fonte e ignora `Sources.enabled` de propósito (`DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01`).
- Regra managed em árvore aparece sem condição e com "Editar" ativo que nunca salva; a cópia preserva tudo no servidor, mas a tela não mostra o que copiou.
- A bancada `tools/test-verbos-runtime.js` já instancia o controller real da página por `instanciar(ARQ_RULES_OP, stubs, …)` (`:7644-7690`) e prova cinco casos de afinidade (`TC-RUL-AFN-1..5`).

**`ctx-matrices`:** `_loadBindings` (`MatrixObjectPage.controller.js:363-403`) monta `_ruleCondition = [field, operator, value].join(" ")` (`:375`) — vazio para árvore; `_overridesText` (`:394`) só distingue "Ajustada aqui" de "Como na regra"; `RULE_EXPAND` (`:20-22`) não traz `definition`, `connectorType` nem `suppressionKeyFields`; `onLinkRules` (`:446-483`) repete a concatenação (`:457`) e o `LinkRulesDialog` só busca por texto; `EditBindingDialog.fragment.xml` tem os três overrides existentes e nenhum campo de supressão; `_loadScopes` (`:844-867`) calcula `_sourceEnabled` (`:854`) e nenhum consumidor lê; `_loadVersions` (`:1164-1188`) lista versões sem abrir o snapshot; não existe simulação no contexto da matriz.

**Referência funcional (SENTINEL, lida como comportamento):** `admin_rules` tem construtor plano (`RuleBuilder.fragment.xml`: um grupo `all`/`any`, 15 operadores literais, formulário de agregação), editor JSON (`JsonEditor.fragment.xml`: `sap.ui.codeeditor.CodeEditor` tipo `json`), diff original × atual (`pnlDiff`), botões Validar/Pretty-print, painel de resumo e de campos referenciados, simulação por payload colado; tudo avaliado **no navegador** com `ruleDefinitionMeta.json` estático (78 campos, 11 perfis, 15 operadores) e `RuleDefinitionValidator.ts` — o contra-exemplo de RF-COM-01/02. `admin_matrix` edita overrides por vínculo (`EditBindingDialog`: criticidade, bucket, aviso, canal, cooldown em segundos, `dedupKeyFields`).

### 1.2 Problema

O motor aceita, publica e avalia regras em três modos e com política por atributos desde a E1/E2, mas as telas só conhecem o modo simples de 2026-08. Resultado medido na auditoria de 2026-09-06 e ainda vigente: 35 das 41 regras do DEV aparecem sem condição, não são editáveis (o Salvar nunca sai), não são simuláveis como rascunho (400), não são encontradas pela busca e publicam com o resumo `" · Média"`. A política nova da E2 não tem tela nenhuma. No `ctx-matrices`, o vínculo de uma regra em árvore aparece vazio, o ajuste do vínculo não diz o que ajustou nem o que vale, e a chave de supressão por vínculo não é editável. E toda lista que a tela precisa (operadores, critérios, tipos) hoje nasce em JS — a primeira entrega que acrescentar um operador ao motor deixa a tela oferecendo uma linguagem que o motor não fala, ou o contrário.

### 1.3 Objetivo (verificável)

1. **Autoria nos três modos no `ctx-rules`:** criar, ler, editar, validar, comparar com a publicada, publicar, reverter, copiar e simular regra simples, composta (grupos `all`/`any`/`not` aninhados até `maxDepth`, folha com `value`, lista ou `valueField` nos operadores servidos) e de agregação (janela, grupo, métrica, campo distinto, limiar), com construtor e editor JSON intercambiáveis (TC-MRA-11; TC-E3-01..12).
2. **Servidor como sede:** `grep -rnE '"EQ", "NE"|ruleDefinitionMeta' apps/ctx-rules/webapp apps/ctx-matrices/webapp` → 0; `listRuleAttributes`, `ruleDslCapabilities` e `describeRuleDefinition` chamados nos dois apps; a guarda `check-registros-servidos` verde na cadeia e vermelha nominalmente sob a mutação que reintroduz `["EQ","NE"]` num controller (TC-MRA-21; TC-E3-30/31).
3. **Política e simulação:** painel de política com criticidade, aviso, cooldown em minutos e chave de supressão do catálogo; simulação em dois contextos (fonte ingerida × amostra colada) com avaliados, casados, avisados, suprimidos, truncamento sinalizado, política simulada e explicação por nó sem valores (TC-E3-13..17).
4. **`ctx-matrices`:** condição legível e modo nos vínculos e no diálogo de vincular; overrides com "usar valor da regra" explícito e efetivo ao lado, incluindo a chave de supressão; coluna Ajuste nomeando campo e valor; simulação no contexto da matriz sem escrita; escopo com fonte desligada e afinidade por entrada; detalhe do snapshot por versão (TC-MRA-20; TC-E3-20..27).
5. **Dívidas:** A4, A5, B1, B10, B11, B18 e B19 fechados com `arquivo:linha`; `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` fechada nos dois apps; `DT-CTX-UI-ENABLED-VS-VISIBLE-01` decidida e aplicada nos dois apps (TC-E3-18/19/28).
6. **Entrega provada:** `npm run lint` do shell verde com a guarda e as bancadas novas; `npm test`/`npm run lint`/`lint:docs` do backend verdes; `dist/` rebuildado; roteiro de tela observado no standalone e no Work Zone para os dois apps (§5.2).

---

## 2. Modelo de dados

**Sem mudança de schema.** As entidades e colunas consumidas já existem (E2). O único acréscimo de contrato é na projeção read-only `RuleDslCapabilities` (`srv/service.cds:648-661`), aditivo e plano como o tipo pede:

```cds
type RuleDslCapabilities {
  v1Operators           : many String(20);
  treeOperators         : many String(20);
  valueFieldOperators   : many String(20);
  // E3 — forma do valor por operador, lida das mesmas sedes que a compilação usa.
  // Operador fora das três listas exige um valor de texto.
  noValueOperators      : many String(20);   // IS_SET, exists
  listValueOperators    : many String(20);   // IN_LIST, in, notIn
  numericOperators      : many String(20);   // gt, gte, lt, lte
  maxDepth              : Integer;
  // … (inalterado)
}
```

Subconjuntos que a UI consome, por entidade (contrato completo em [docs/api/01](../../api/01_Motor_de_Regras.md)):

| Entidade / tipo | Campos usados na tela | Observação |
|---|---|---|
| `Rules` | `ID, name, description, field, operator, value, definition, criticality, connectorType, cooldownMinutes, suppressionKeyFields, notify, enabled, origin, baselineProtected, pack_ID, ruleKey, currentVersionNo, createdAt/By, modifiedAt/By` | `definition` é `LargeString` JSON `{when, aggregate?}`; `suppressionKeyFields` é `String(1000)` com JSON array; `PATCH` com o estado completo é a porta de gravação da página |
| `RuleVersions` | `versionNo, definition, publishedAt, publishedBy, note` | `definition` congelada tem o shape de `buildDefinition` (`{when|field…, criticality, cooldownMinutes, notify, connectorType?, suppressionKeyFields?, sources}`) |
| `MatrixRules` | `matrix_ID, rule_ID, enabled, sortOrder, criticalityOverride, notifyOverride, cooldownMinutesOverride, suppressionKeyFieldsOverride` + `rule($select=…)` e `matrix($select=…)` | `suppressionKeyFieldsOverride`: `null` herda, `'[]'` explícito, lista própria |
| `MatrixSources` | `source($select=ID,destinationName,enabled,connectorType)`, `active, processingOrder` | `connectorType` da fonte entra no expand para a afinidade por entrada |
| `MatrixVersions` | lista: `version, publishedBy, publishedAt, comment, snapshotHash, firstMatchWins`; detalhe: `snapshotRules` de **uma** versão | `snapshotRules` é JSON array de entradas `{rule_ID, ruleKey, name, versionNo, definition (string), criticality, notify, cooldownMinutes, connectorType?, suppressionKeyFields?, sortOrder, enabled, *Override}` (`srv/lib/matrices.js:114-135`) |
| `RuleAttribute` | `key, label, description, example, values, personalData` | ComboBox de atributo, chave de supressão, `groupBy`, `distinctField`, `valueField` |
| `RuleDslCapabilities` | todas | Selects de operador, limites do construtor, formulário de agregação |
| `RuleDefinitionDescription` | todas | Resumo em lista/página/versões/diálogos; painel de campos referenciados; Validar |
| `DryRunResult`, `DryRunExplanation`, `DryRunExplainedNode`, `EffectivePolicy`, `DryRunContext` | todas | Seção de simulação |
| `MatrixDryRunResult`, `MatrixDryRunRule` | todas | Diálogo de simulação da matriz |
| `DryRunSourceOption` | `source, label, connectorType` | Select de fonte nas duas simulações |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — o servidor descreve, a tela apresenta; uma porta por capacidade

Cada app tem **uma** porta para cada capacidade servida, com cache de sessão onde o dado é estável durante a sessão:

| Capacidade | Porta no `ctx-rules` | Porta no `ctx-matrices` | Cache |
|---|---|---|---|
| Capacidades da DSL | `backend.capabilities()` → `ruleDslCapabilities()` | — (não constrói regra) | uma vez por sessão do componente |
| Catálogo de atributos | `backend.attributes()` → `listRuleAttributes()` | `Backend.attributes()` | idem |
| Resumo/validade/campos | `backend.describe(definitionString)` → `describeRuleDefinition` | `Backend.describe(...)` | por string de definição (`model/rule-summary.js`) |
| Fontes simuláveis | `backend.callFunction("listDryRunSources")` (existe) | `Backend.callFunction(...)` (existe) | por abertura |

O `formatter.js` do `ctx-rules` deixa de exportar `OPERATORS`, `OPERATORS_WITHOUT_VALUE`, `OPERATOR_LIST`, `CRITICALITIES` e `ORIGINS`. `operatorText`, `criticalityText` e `originText` continuam: são **tradução por chave** (`operator_<key>`, `criticality_<key>`, `origin_<key>`) e não lista — chave sem texto no bundle mostra a própria chave, e a tela não esconde nem inventa operador. `usesValue(op)` e `isListOperator(op)` passam a receber as capacidades servidas. Criticidade e origem continuam sendo `Select` com itens declarados **no XML** (são escalas fechadas do produto, em `db/schema.cds`, sem projeção servida e fora da costura de extensão que RF-COM-01 nomeia); em JS não sobra nenhuma delas.

**Por quê uma porta com cache e não `$batch`:** o transporte dos apps (`model/backend.js`, `service/Backend.js`, `apps/shared/odata-transport.js`) não implementa `$batch` (medido: 0 ocorrências), e `describeRuleDefinition` é action (POST). A lista de regras do DEV tem 41 regras → 41 POSTs na abertura, uma vez por sessão por definição distinta, com concorrência 4 e sem bloquear a renderização (a coluna nasce com "…" e recebe o texto quando chega). É o custo do contrato que a E1 escolheu (resumo no idioma do request, sede única); a alternativa de resumir no navegador reimplementa o dialeto e é o que este PLAN existe para eliminar. O custo é medido e registrado na execução (número de chamadas e tempo até a última coluna preenchida na lista do DEV); se passar de 3 s na lista, vira finding com a proposta de servir o resumo na projeção de `Rules` (campo calculado no `after READ`) numa entrega de backend — não aqui.

### 3.2 Construtor: árvore como linhas planas indentadas, num módulo puro

O `when` aninhado vira, na tela, uma lista de linhas `{path, depth, kind: 'group'|'leaf', groupType: 'all'|'any'|'not', field, op, value, valueLines, valueField, useValueField}` produzida por `model/definition-tree.js` (`fromWhen(when) → rows`, `toWhen(rows) → when`, `addLeaf(rows, groupPath)`, `addGroup(rows, groupPath, type)`, `remove(rows, path)`, `setGroupType(rows, path, type)`, `stats(rows) → {depth, nodes}`), sem dependência de UI5. A lista é um `sap.m.List` com um único template cujas duas variantes (grupo × folha) alternam por `visible`; a indentação é uma classe `ctxDepthN` (`css/style.css`, N de 0 ao `maxDepth` servido, com o último degrau repetido acima dele). Regras do módulo: `not` tem exatamente um filho (o "+" some quando já tem); `addGroup` e `addLeaf` recusam além de `maxDepth`/`maxNodes` recebidos como argumento; `toWhen` produz o JSON canônico que o servidor compila (folha com `valueField` não carrega `value`; lista de `in`/`notIn` vem de `valueLines` como array de strings; numéricos vão como número quando `Number(v)` é finito).

**Rejeitado:** fragment recursivo por grupo (`Fragment.load` por nó) — mais fiel visualmente, mas o estado se espalha por N instâncias e a prova em node fica impossível; e `sap.m.Tree` — é de leitura, não de edição. A referência do SENTINEL é plana (um grupo); o CTX precisa de aninhamento e `not`, e a lista indentada entrega os dois com um único modelo.

### 3.3 Editor JSON, validação e diff sem sede local

O editor JSON é `sap.ui.codeeditor.CodeEditor` (`type="json"`) sobre a **mesma** definição do construtor (`page>/definitionJson`): a troca construtor → JSON serializa `toWhen(rows)` + `aggregate`; JSON → construtor só acontece quando `describe` diz `valid: true` (senão a troca é recusada com o `errorPath` no campo). Pretty-print é `JSON.stringify(JSON.parse(...), null, 2)` local (não é validação). **Validar** chama `describe` e mostra `errorPath`/`errorDetail` numa `MessageStrip` do editor ou o resumo e os campos referenciados no painel. O painel de resumo e de campos referenciados é atualizado com `describe` a cada alteração relevante, com debounce de 400 ms e cancelamento do anterior — a mesma chamada, nunca uma segunda sede.

O **diff** rascunho × publicado é um painel com dois `CodeEditor` somente-leitura lado a lado (a versão publicada pretty-printada × o rascunho canonizado pelo mesmo `toWhen`), no molde do `pnlDiff` do SENTINEL. Não há algoritmo de diff por linha nesta entrega: o objetivo é o operador ver os dois JSON inteiros antes de publicar. `_differsFromPublished` passa a comparar **conteúdo canônico**: modo, `when`/`aggregate` ou `field/operator/value`, `criticality`, `cooldownMinutes`, `notify`, `connectorType`, `suppressionKeyFields` — com a mesma normalização de ausência (`null`/`undefined`/`[]` colapsam), preservando o comportamento provado por `TC-RUL-AFN-1..5`.

### 3.4 Gravação em uma operação — `PATCH Rules(ID)` com o estado completo

`onSave` monta o estado completo e envia **um** `PATCH`: no modo simples `{field, operator, value, definition: null, …}`; em árvore/agregação `{field: null, operator: null, value: null, definition: "<json>", …}`; sempre com `name, description, criticality, connectorType (ou null), cooldownMinutes, notify, enabled, suppressionKeyFields (JSON array ou null)`. O `before` do `Rules` compila a definição, recusa modo misto com o estado atual em mãos, valida chave e conector e recusa conteúdo managed — as mesmas regras da action, numa requisição só. Some o `PATCH` prévio de `connectorType: null` e some o descarte silencioso de `null` da action. `UpsertSimpleRule` continua na criação rápida (`CreateRuleDialog`, modo simples) e na bancada existente; não é removida (compatibilidade da API).

**Criação de regra composta/agregação:** o `CreateRuleDialog` ganha o `Select` de modo. Modo simples segue o fluxo de hoje. Modos composto e agregação navegam para a rota nova `ruleNew` (`rule/new/{mode}`), a mesma página em estado de criação (sem versões, sem matrizes, sem publicar/copiar/excluir, simulação só por amostra colada ou fonte com `definition` inline); o primeiro Salvar faz `POST Rules` com o estado completo e navega para `ruleDetail`. **Rejeitado:** criar a regra com uma condição-placeholder inventada pela tela — conteúdo que ninguém pediu, gravado no tenant.

### 3.5 Política efetiva do vínculo — uma sede compartilhada no shell

`apps/shared/rule-policy.js` — `effective(rule, binding) → {criticality, criticalitySource, notify, notifySource, cooldownMinutes, cooldownMinutesSource, suppressionKeyFields, suppressionKeyFieldsSource}` com o **mesmo** vocabulário de origem que `srv/lib/matrices.js:208-221` (`override` quando o override está definido; `rule` quando a regra tem valor; `default` quando nenhum dos dois — na prática só a chave de supressão chega a `default`, porque as demais colunas de `Rules` são `not null`). É apresentação de precedência, não avaliação (RF-COM-02): nenhuma janela é calculada, nenhum evento é lido. É consumido por `RuleObjectPage` (matrizes vinculadas, RF-RUL-11), `MatrixObjectPage` (tabela de vínculos, diálogo de vínculo, detalhe do snapshot, RF-MAT-03/04/07) e testado em node por `tools/test-rule-policy.js` com os oito casos da E2 (TC-POL-4..6 espelhados: `null` herda, `'[]'` explícito, override parcial). **Risco declarado:** é uma segunda escrita da precedência. O que a mantém alinhada é o teste do shell replicar os casos do backend com os mesmos dados; se a E4/E5 mudar a precedência, o teste do shell é o primeiro a quebrar. Servir a política efetiva por vínculo (campo calculado em `MatrixRules`) é a alternativa registrada para quando a precedência ganhar uma quarta origem — hoje seria coluna sem consumidor além destas telas.

### 3.6 Simulação nos dois contextos e no contexto da matriz

`DryRunSection` ganha um `SegmentedButton` de contexto: **Fonte ingerida** (fonte de `listDryRunSources`, janela, limite — como hoje) e **Amostra colada** (`CodeEditor` JSON com um array de eventos normalizados; teto de 100 dito na tela, a recusa `dry_run_sample_invalid` é mostrada como veio). Nos dois, o rascunho enviado é a **definição completa** (`toWhen`/`aggregate` ou discretas, política, `connectorType`, `suppressionKeyFields`, `sources: []`) — fecha A5. O resultado mostra `evaluated`, `matched`, `notified`, `suppressed`; `truncated: true` troca o veredito por "a base foi cortada em N; casados é um piso" com `MessageStrip` de aviso (B10); `policy` aparece como quatro chips com a origem em tooltip; `context` como uma linha ("amostra de 12 eventos" / "fonte X, de … até …, versão v3"); `explain` é um `CheckBox` que, marcado, liga cada linha da amostra a um `ExplainDialog` com a tabela de nós (caminho, tipo, atributo, operador, presente, resultado; `valueField` quando houver) — sem coluna de valor (P4). A `MessageStrip` de "Simular exige versão publicada" some quando o contexto é rascunho.

No `ctx-matrices`, o botão **Simular** no cabeçalho abre `MatrixDryRunDialog`: fonte (as de `listDryRunSources` filtradas ao escopo quando o escopo não é vazio; fonte desligada aparece marcada), janela, limite, `explain`; chama `dryRunMatrix`; mostra `inScope`, `evaluated`, `truncated`, `skippedEntries`, `firstMatchWins` e uma tabela por regra (`name`, `versionNo`, `sortOrder`, `matched`, `notified`, `suppressed`, política efetiva resumida, tamanho da amostra) com o explain por linha quando pedido. 409 `matrix_not_published` é mostrado como veio, com o caminho ("publique a matriz antes de simular"). Nada é gravado; o diálogo diz isso na primeira linha.

### 3.7 Decisões sobre as dívidas que o master atribui à E3

| DT | Decisão nesta entrega | Como se prova |
|---|---|---|
| `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` — A4, A5, B1, B10, B11, B18, B19 | Absorvidos: A4/B11 pela gravação em uma operação (§3.4); A5 pelo rascunho completo na simulação (§3.6); B1/B19 pelo resumo servido (§3.1) e pelo separador só com condição; B10 pelo `truncated`; B18 pela busca sobre `_summary` e `_referencedFields` | TC-E3-04, 05, 13, 15, 02, 09; os sete itens riscados na auditoria com `arquivo:linha` do fecho |
| `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` | Fechada nos dois apps: (a) `ctx-rules`, lista e página, depois do teste de tipo e antes do de matriz viva: "há fonte compatível, mas nenhuma ligada" → estado próprio `evalNoEnabledSource` (aviso, não "Avaliando"); a leitura de `Sources` passa a trazer `enabled`; (b) `ctx-matrices`: `_sourceEnabled` ganha leitor — a coluna de status do escopo mostra "fonte desligada" (Warning) e o tooltip explica que a matriz não a abre | TC-E3-18 (bancada, bloco `ctx-rules`, com a mutação de devolver a cadeia ao teste só de tipo), TC-E3-25 |
| `DT-CTX-UI-ENABLED-VS-VISIBLE-01` (compartilhada, classe D11) | Decidida **para `ctx-rules` e `ctx-matrices`**: ação de escrita se esconde por papel (`visible`, norma §6); `enabled`/`editable` ficam para **estado** — modo de edição, seleção. Medido em 2026-09-16 nas views do `ctx-rules`: uma única ligação de `enabled` diretamente a papel (`btnRunDryRun`, `DryRunSection.fragment.xml:121`) e cinco a `page>/canEditContent`/`canEditOperational` (que embutem papel, managed **e** modo de edição — campo de formulário em leitura mostra o valor desabilitado, e esconder o campo esconderia o dado; essas ficam). Migra o botão; os fragments novos nascem na regra. A DT não fecha (os outros sete apps continuam divididos): ganha a linha "decidida e aplicada em ctx-rules e ctx-matrices na E3" e a contagem atualizada | TC-E3-28: `grep -c 'enabled="{app>/canManage}"' apps/ctx-rules/webapp/view/*.xml apps/ctx-rules/webapp/view/fragments/*.xml` → 0 em todos (hoje 1 no `DryRunSection`) |
| `DT-CTX-FRONT-FORMATADORES-SEM-DONO-01` | **Não absorvida** — o formatador de data do `ctx-matrices` (`model/Lifecycle.js:29-33`) está fora do eixo desta entrega; permanece na DT com o gatilho dela | — |
| `DT-CTX-VOCABULARIO-POR-CONECTOR-01` | Não é desta entrega; a tela apresenta o catálogo que a E1 serve e a §9.2 declara a ausência do filtro por adaptador | — |

### 3.8 Guarda `check-registros-servidos` — o que ela mede

Varre `apps/ctx-rules/webapp` e `apps/ctx-matrices/webapp` (fonte, nunca `dist/` nem `shared/` sincronizado — `tools/lib/fontes.js` já exclui os dois): em todo `.js` de `controller/`, `model/` e `service/`, cada **array literal com dois ou mais string literals** é julgado por quatro regras, cada uma com a sua mutação no self-test:

- **R1 maiúsculas** — todos os elementos em `MAIUSCULA_COM_SUBLINHADO` (`/^[A-Z][A-Z0-9_]*$/`): é o espelho de `RuleOperator`, `Criticality`, `RuleOrigin` e dos tipos de conector → acusa;
- **R2 declarado** — o array nasce numa declaração (`var|let|const NOME = [` ou `nome: [` em objeto) e os elementos são identificadores (`/^[A-Za-z_][A-Za-z0-9_.-]*$/`), em qualquer caixa: registro nomeado → acusa (é a forma dos `OPERATORS` do `RuleBuilder` do SENTINEL, minúsculos);
- **R3 itens** — os elementos são identificadores e, na mesma instrução, viram `new Item(`/`addItem(`: lista literal alimentando `Select`/`ComboBox` → acusa;
- **R4 catálogo** — todo `.json` sob `webapp/model/` (o `ruleDefinitionMeta` do contra-exemplo) → acusa, sem exceção.

Exceções de R1–R3: elementos só `"true"`/`"false"`/`""`, ou o marcador `REGISTRO-DA-TELA: <motivo>` num comentário ao lado (`comentarioAoLado`, o mesmo mecanismo de `MEMBRO-SEM-LEITOR`). Arrays **inline** de ids de controle (`["inpName", …].forEach(fieldOk)`) e de caminhos de busca passam sem marcador: não são declarados nem viram itens — medido em 2026-09-17, os nove arrays inline dos dois apps ficam limpos e as três declarações de `formatter.js:22/30/31` são as únicas acusadas até a E3a removê-las. `piso`: pelo menos um `.js` por app, senão vacuidade. `sumario`: fontes lidas, arrays inspecionados, marcadores declarados. Self-test com oito casos (quatro `acusa`, um por regra; quatro `limpo`: `["true","false"]`, ids inline sem `Item`, declaração com marcador e motivo, array de um elemento). A E3a fecha com **zero** marcadores; os que a E3b/E3c precisarem entram com motivo e são contados no sumário.

**Por que estática:** a lista literal não falha em runtime; ela funciona até o dia em que o motor muda. Só o texto do código denuncia a terceira sede.

### 3.9 Diagrama

```text
                ctx-rules (página da regra)                         backend (E1/E2 + incremento E3)
 ┌────────────────────────────────────────────────┐
 │ modo: simples | composta | agregação   editor: │      ruleDslCapabilities ──► operadores, forma do valor,
 │   construtor | JSON                            │◄───   limites, métricas
 │ ┌ ConditionBuilder (rows ⇄ when) ──────────┐   │      listRuleAttributes  ──► ComboBox de atributo
 │ │ TODAS                                    │   │◄───   (+personalData)
 │ │   eventType  contém  'rolecollection'    │   │
 │ │   NÃO ┐                                  │   │      describeRuleDefinition ◄── {definition}
 │ │       └ actorId  começa com  'sb-'       │   │──►    {valid, mode, errorPath, summary,
 │ │ [+ condição] [+ grupo ▾]                 │   │◄───    referencedFields}
 │ └──────────────────────────────────────────┘   │
 │ Resumo · Campos referenciados · [Validar][Diff]│
 │ Política: crit | aviso | cooldown min | chave  │
 │ Simulação: fonte | amostra colada  [explain]   │──►    dryRunRule {definition, source|sampleEvents,
 │   avaliados casados avisados suprimidos        │◄───    explain} → contagens, policy, context,
 │   [truncado!] policy(origem) explicação/nó     │        explanations (sem valores)
 │ [Salvar] ── PATCH Rules(ID) {estado completo} ─│──►    before Rules: modo único, compila, chave,
 └────────────────────────────────────────────────┘        conector, managed
                ctx-matrices (página da matriz)
 ┌────────────────────────────────────────────────┐
 │ Vínculos: regra | modo | condição (servida) |  │◄───   MatrixRules $expand rule(definition,…)
 │   crit | aviso | Ajuste: "crit HIGH (aqui) ·   │        + describe por definição (cache)
 │   chave [actorId] (regra)"                     │        + shared/rule-policy.effective()
 │ Editar vínculo: cada override com "usar valor  │
 │   da regra" e "efetivo: X (origem)"            │──►    PATCH MatrixRules(...)
 │ Escopo: fonte | ligada/DESLIGADA | afinidade   │◄───   MatrixSources $expand source(enabled,connectorType)
 │ [Simular] ── dryRunMatrix ─────────────────────│──►    por regra: matched/notified/suppressed/policy
 │ Versões: linha → SnapshotDetailDialog          │◄───   MatrixVersions(…).snapshotRules (1 versão)
 └────────────────────────────────────────────────┘
                shell/tools
   check-registros-servidos ── varre controller/model/service dos 2 apps ── acusa ["EQ","NE"] nominalmente
   test-definition-tree · test-rule-policy ── módulos puros em node
   test-verbos-runtime ── controllers reais com dublês: TC-E3-* nos blocos ctx-rules e ctx-matrices
```

---

## 4. Implementação

### 4.1 Backend — `srv/lib/rule-evaluator.js`, `srv/service.cds`

Três sedes nomeadas, usadas pela compilação e projetadas — nunca uma lista paralela:

```js
// rule-evaluator.js — ao lado de WHEN_OPS (:103) e VALUE_FIELD_SUPPORTED_OPS (:110)
const NO_VALUE_OPS   = new Set(['exists']);          // + os v1 com needsValue:false, via OPERATORS
const LIST_VALUE_OPS = new Set(['in', 'notIn']);     // + 'IN_LIST'
const NUMERIC_OPS    = new Set(['gt', 'gte', 'lt', 'lte']);
```

- `:423` passa a `!NO_VALUE_OPS.has(op) && !temValue`; `:426` a `LIST_VALUE_OPS.has(op)`; o `switch` numérico (`:297-305`) não muda (é o teste, não a forma) — o TC-CTD-7 estendido afirma que `NUMERIC_OPS` é exatamente o conjunto de `case`s numéricos, lido do próprio módulo.
- `dslCapabilities()` (`:769`) acrescenta `noValueOperators: [...OPERATOR_NAMES.filter(n => !OPERATORS[n].needsValue), ...NO_VALUE_OPS]`, `listValueOperators: ['IN_LIST', ...LIST_VALUE_OPS]`, `numericOperators: [...NUMERIC_OPS]`. O `'IN_LIST'` literal aqui é a sede v1 (o único operador de lista do registry v1, já nomeado em `OPERATORS`); se um dia o v1 ganhar outro, é nesta linha que ele entra.
- `srv/service.cds:648-661` — os três campos aditivos (§2). Nenhum handler muda.
- Docs: bloco de `ruleDslCapabilities` em `docs/api/01_Motor_de_Regras.md:302-312` ganha as três listas; `npm run gen:openapi` regenera `main.v1.json`.

### 4.2 Shell — `apps/shared/rule-policy.js` (NOVO) e `tools/test-rule-policy.js` (NOVO)

AMD sem dependências (molde `apps/shared/app-url.js`), sincronizado por `tools/sync-shared.js` para `webapp/shared/` dos dois apps; `check-shared` garante a cópia idêntica. Exporta `effective(rule, binding)` (§3.5), `parseKeyFields(raw)` (tolerante: string JSON, array, `null`; `'[]'` → `[]`, ilegível → `null`) e `describeSource(source, bundleText)` não — a tradução da origem fica no app (`policySource_override|rule|default` nos bundles). O teste em node carrega o módulo por `new Function` com `sap.ui.define` de dublê e prova os casos: override parcial, `null` herda, `'[]'` explícito, regra sem chave e sem override → `default` com lista vazia, cooldown `0` no override é override (não "ausente").

### 4.3 Shell — `tools/check-registros-servidos.js` (NOVO)

No esqueleto `criarGuarda` (`tools/lib/guarda.js:185`): `nome`, `coletar(raiz)` (via `coletarFontes` restrito a `apps/ctx-rules/webapp` e `apps/ctx-matrices/webapp`, `.js` de `controller/`, `model/`, `service/` e `.json` de `model/`), `verificar(modelo)` (§3.8), `piso`, `sumario`, `casos` (4). Entra em `package.json` → `check:front`, imediatamente antes de `node tools/check-fe-routing.js`. `docs/new-app-guide.md` §9 ganha a linha da guarda na tabela.

### 4.4 `ctx-rules` — `model/backend.js`, `model/formatter.js`, `model/definition-tree.js` (NOVO) e `apps/shared/rule-summary.js` (NOVO)

- `backend.js`: `capabilities()` e `attributes()` — `callFunction` com cache em closure (uma promessa por sessão; falha não é cacheada); `describe(sDefinition)` — `call("describeRuleDefinition", {definition})`.
- `formatter.js`: remove as cinco listas e `usesValue`/`linesToValue`/`valueToLines` passam a receber `oCaps` (`usesValue(oCaps, sOp)` = `oCaps.noValueOperators.indexOf(sOp) === -1`; `isListOperator(oCaps, sOp)`; `isNumericOperator(oCaps, sOp)`); `conditionText` e `definitionSummary` **saem** — o resumo é servido; fica `policySummary(oBundle, oPolicy)` (quatro valores com origem) e `modeText(oBundle, sMode)` (`mode_v1|tree|aggregate`). `connectorTypeOptions` e `dateTime` não mudam.
- `definition-tree.js`: §3.2. Sem `sap.*` além do `sap.ui.define`.
- `apps/shared/rule-summary.js`: `summarize(aRows, fnDescribe, fnApply)` — para cada linha com definição distinta (v1 vira `{field, operator, value}`), uma chamada `describe`, memo por string, fila de 4, `fnApply(row, description)` ao chegar; erro numa chamada preenche `_summary` com `summaryUnavailable` (nunca vazio) e `_summaryUnknown = true`. Sem dependência de UI5 além do `sap.ui.define`; o app injeta a porta (`backend.describe` / `Backend.describe`).

### 4.5 `ctx-rules` — `controller/RuleObjectPage.controller.js`

- `onInit`: modelos novos `caps` (capacidades), `catalog` (atributos), `tree` (`{rows, aggregate: {window, groupBy[], metric, distinctField, threshold:{op,value}}}`), `editor` (`{mode: 'builder'|'json', json, diffOpen, publishedJson}`); `page>/mode` ∈ `v1|tree|aggregate`; `page>/ready` só depois de `caps` e `catalog` carregados — falha em qualquer um mantém `page>/canEditContent = false` e mostra a razão (master §9.6 passo 1).
- `_apply`: deriva `page>/mode` do `describe` da definição salva (não da forma do JSON — o servidor decide), preenche `tree` a partir de `definition.when`/`aggregate`, pede o resumo da regra e das versões via `rule-summary`, e mantém a cadeia de afinidade (`:360-420`) com o degrau novo de fonte desligada (§3.7).
- `onModeChange`: troca explícita com `confirm()` quando o conteúdo do modo atual não está vazio; o outro modo é descartado só no salvar.
- `onSave` (§3.4): validação local mínima (nome; folha sem atributo; lista vazia; agregação sem `groupBy`) marcando o campo (norma §13); tudo o mais é o servidor (`errorPath` vira `fieldError` na linha da árvore quando o caminho casa `when.…`); `PATCH` único; `onConflict` recarrega.
- `onValidate`, `onPrettyPrint`, `onToggleDiff`, `onEditorModeChange`, `onJsonChange` (§3.3); `_describeDraft` com debounce.
- `onRunDryRun` (§3.6): `context` do modelo `dryrun` decide `source|sampleEvents`; `definition` sempre completa; `explain` opcional; `onOpenExplain(oEvent)` abre o `ExplainDialog` da linha.
- `_recomputeEditability` inalterado na semântica (managed continua bloqueando conteúdo); a página em estado de criação (`ruleNew`) usa `page>/isNew` para esconder publicar/copiar/excluir/versões/matrizes.
- Chave de supressão: `MultiComboBox` do `PolicyPanel` sobre `catalog>/`, `selectedKeys` ⇄ `rule>/_suppressionKeys` (array); no `PATCH` vira JSON array ou `null` quando vazio (na regra, vazio e ausente são a mesma coisa — E2 P2).

### 4.6 `ctx-rules` — views e fragments

- `RuleObjectPage.view.xml`: `secDefinition` passa a conter: barra de modo (`SegmentedButton`, `page>/mode`, `enabled` por modo de edição) e de editor (`editor>/mode`); o `SimpleForm` v1 existente (visível em `v1`); `ConditionBuilder.fragment.xml` (visível em `tree`/`aggregate`); `AggregateForm.fragment.xml` (visível em `aggregate`); `JsonEditor.fragment.xml` (visível em `editor>/mode === 'json'`), com Validar, Pretty-print e Diff; painel `pnlSummary` (resumo servido + `Tokenizer` de campos referenciados, com ícone quando `personalData`); `PolicyPanel.fragment.xml` substitui o `pnlAdvanced` (criticidade, aviso, cooldown com "min" no rótulo, chave de supressão, tipo de conector; `false`/`0`/lista vazia são mostrados como escolha). `secEvaluation` ganha a coluna "Política efetiva" por vínculo (`rule-policy.effective`, RF-RUL-11). `secVersions` mostra o resumo servido por versão e o modo. Todas as ações de escrita: `visible="{app>/canManage}"` (P6).
- `ConditionBuilder.fragment.xml`: `List` com `CustomListItem` (§3.2): linha de grupo = `Select` de tipo (`optGroupAll|Any|Not` no XML), `+ condição`, `+ grupo`, remover; linha de folha = `ComboBox` de atributo (`catalog>/`, `showSecondaryValues`, texto = `label`, chave = `key`, digitação livre aceita), `Select` de operador (`caps>/treeOperators`), `Input`/`TextArea`(lista)/`Input type=Number`(numérico) conforme `usesValue`/`isListOperator`/`isNumericOperator` das capacidades, `CheckBox` "comparar com outro atributo" só quando `caps>/valueFieldOperators` contém o operador, e então `ComboBox` de `valueField`.
- `AggregateForm.fragment.xml`: janela (`StepInput` + `Select` de unidade de `caps>/windowUnits`, teto `caps>/maxWindowMinutes`), `groupBy` (`MultiComboBox` do catálogo, ordem preservada), métrica (`caps>/aggregateMetrics`), campo distinto (visível em `distinctCount`), limiar (`Select` de `caps>/thresholdOperators` + `StepInput` ≥ 1).
- `DryRunSection.fragment.xml` (§3.6) e `ExplainDialog.fragment.xml`.
- `PublishRuleDialog.fragment.xml`: `publish>/summary` recebe o resumo servido; sem separador quando vazio (B19).
- `CreateRuleDialog.fragment.xml`: `Select` de modo (§3.4); o `Select` de operador passa a ler `caps>/v1Operators`.
- `RulesList.view.xml`: colunas modo, condição (servida), criticidade, tipo de conector, aviso, supressão ("por atributos: N" / "por regra"), estado, avaliação, versão; filtros modo, criticidade, origem, estado, tipo de conector (opções de `listSystemTypes`, como já faz a página), aviso, avaliação; busca inclui `_summary` e `_referencedFields` (B18). `manifest.json`: rota `ruleNew` (`rule/new/{mode}`) e `sap.ui.codeeditor` em `libs`.

### 4.7 `ctx-matrices` — `controller/MatrixObjectPage.controller.js`, `service/Backend.js`, views

- `Backend.js`: `describe`, `attributes` (uma porta cada, cache); `RULE_EXPAND` ganha `definition,connectorType,suppressionKeyFields`.
- `_loadBindings`: `_mode`, `_ruleCondition` (servida, via `rule-summary`), `_connectorType`, política efetiva por `rule-policy.effective` → `_effective*`; `_overridesText` nomeia campo e valor efetivo com origem ("criticidade HIGH (aqui) · chave [actorId, category] (aqui)"; "Como na regra" quando nada é ajustado) — RF-MAT-04; busca inclui `_ruleCondition`.
- `_openBindingDialog`/`onConfirmBinding`: `suppressionKeyFieldsOverride` com três estados (`Select` `optUseRuleValue|optNoKeyHere|optOwnKeys` + `MultiComboBox` do catálogo); cada override mostra "efetivo: X (origem)" ao lado, recalculado ao vivo por `rule-policy`; o `PATCH` grava `null` / `'[]'` / JSON array.
- `onLinkRules`: o `LinkRulesDialog` vira `Dialog` com `OverflowToolbar` (busca, `Select` de modo, `Select` de tipo de conector com opções derivadas das regras carregadas) e `Table` multi-seleção com colunas regra, modo, condição (servida), criticidade, tipo de conector, publicada (RF-MAT-02).
- `_loadScopes`: expand com `enabled,connectorType`; leitor de `_sourceEnabled` (§3.7); `_affinityText` por fonte: "N regras avaliam aqui; M ficam de fora (tipo X)" a partir dos vínculos carregados — RF-MAT-06.
- `onOpenMatrixDryRun` + `MatrixDryRunDialog` (§3.6).
- `onVersionPress` + `SnapshotDetailDialog`: `Backend.one("MatrixVersions", keys({matrix_ID, version}), {select: "snapshotRules"})`; cada entrada com regra, versão congelada, modo e condição (servidas por `describe` sobre `entry.definition`), política efetiva da entrada (`rule-policy.effective(entry, entry)` — a entrada carrega os dois lados), `enabled`, `sortOrder`; hash inteiro no cabeçalho — RF-MAT-07.
- Ações de escrita já estão em `visible` (22 ligações, 0 em `enabled` por papel — medido na DT); nada a migrar.

### 4.8 i18n

Chaves novas planas com o prefixo do vocabulário (norma §18), nos dois bundles de cada app; `check-i18n` garante a paridade. Famílias: `mode_v1|tree|aggregate`, `operator_<key>` para os 15 do dialeto (os seis v1 já existem), `optGroupAll|Any|Not`, `lblValueField`, `lblWindow|GroupBy|Metric|DistinctField|Threshold`, `lblSuppressionKeys`, `policySource_override|rule|default`, `lblEvaluated|Matched|Notified|Suppressed`, `msgDryRunTruncated`, `optContextSource|Sample`, `lblSampleJson`, `colNodePath|NodeType|Present|Result`, `evalNoEnabledSource` (+ tooltip), `msgSummaryUnavailable`, `optUseRuleValue|NoKeyHere|OwnKeys`, `scopeSourceDisabled`, `actionSimulateMatrix`, `titleSnapshotDetail`, `help.*` novos para modo, construtor, `valueField`, agregação, chave de supressão, amostra colada e explicação. Nenhum texto fixo em XML ou JS (RF-COM-03).

### 4.9 Testes (shell e backend)

- `tools/test-definition-tree.js`: ida-e-volta `fromWhen(toWhen(rows))` sobre a árvore do exemplo da API (`docs/api/01:318`), `not` com um filho, recusa além de `maxDepth`/`maxNodes`, folha `valueField` sem `value`, lista de `in` a partir de linhas, numérico como número.
- `tools/test-rule-policy.js`: §4.2.
- `tools/test-verbos-runtime.js`: bloco `ctx-rules` — `onSave` em regra de árvore envia **um** `PATCH` com `field/operator/value: null` e `definition` (backend-dublê registra as chamadas; nenhum `UpsertSimpleRule`); `onRunDryRun` em rascunho de árvore manda `definition` com `when` e, no contexto de amostra, `sampleEvents` sem `source`; `truncated: true` produz o veredito de piso; `_differsFromPublished` em árvore igual → `false`, com override de chave → `true`; cadeia de avaliação com fonte do tipo desligada → `evalNoEnabledSource` (mutação: devolver a cadeia ao teste só de tipo, o caso TEM de falhar). Bloco `ctx-matrices` — `_loadBindings` preenche `_ruleCondition` pelo `describe` dublê e `_overridesText` nomeia campo e efetivo; `onConfirmBinding` grava `'[]'` no estado "sem chave aqui" e `null` em "usar valor da regra"; `_loadScopes` marca fonte desligada.
- Backend: TC-CTD-7 e TC-CTD-13 estendidos às três listas (a primeira lê as sedes do módulo; a segunda chama a function como `Viewer`).

### 4.10 Docs

Backend: `docs/api/01` (bloco de capacidades), `docs/features/01` §"Planos futuros" (E3 sai; E4/E5 ficam), `docs/ROTEIRO_IMPLEMENTACAO.md` (nota E3), master §4.3 (desdobramento executado) e §8 (linha E3), registries de DT (§3.7). Shell: `docs/new-app-guide.md` §9 (guarda nova), `docs/AUDITORIA_FRONTEND_2026-09-06.md` (sete itens riscados com o fecho), `README.md` §Apps se a descrição dos dois apps mudar.

---

## 5. Testes

### 5.1 Cenários

| ID | Cenário | Onde roda | Resultado esperado |
|---|---|---|---|
| TC-E3-01 | `ruleDslCapabilities` projeta `noValueOperators`, `listValueOperators`, `numericOperators` das sedes do avaliador | backend (`test-rule-contrato.js`, `test-rule-contrato-service.js`) | Conjuntos iguais aos usados pela compilação; `Viewer` lê |
| TC-E3-02 | Lista de regras com regra v1, árvore e agregação | bancada `ctx-rules` | As três linhas têm `_summary` não vazio e `_mode` do `describe`; busca por um atributo só da árvore encontra a árvore (B1, B18) |
| TC-E3-03 | `definition-tree`: ida-e-volta, `not` unário, limites | `test-definition-tree.js` | JSON canônico igual ao exemplo da API; recusas com mensagem nominal |
| TC-E3-04 | Salvar regra em árvore | bancada `ctx-rules` | Um `PATCH Rules(ID)` com `definition` e as três discretas `null`; zero chamadas a `UpsertSimpleRule` (A4, B11) |
| TC-E3-05 | Salvar regra simples depois de trocar de árvore para simples | bancada | Um `PATCH` com `definition: null` e as discretas preenchidas; troca exigiu `confirm()` |
| TC-E3-06 | Salvar com resposta 400 `rule_definition_invalid` e `errorPath = when.all[1]` | bancada | A linha da árvore correspondente recebe `valueState=Error` com o `errorDetail`; a página continua em edição |
| TC-E3-07 | Validar no editor JSON com JSON inválido / definição inválida / válida | bancada | `errorPath` na strip; resumo e campos no painel quando válida; troca JSON → construtor recusada quando inválida |
| TC-E3-08 | Diff rascunho × publicado | bancada | Painel com os dois JSON; `_differsFromPublished` `false` para árvore idêntica, `true` para chave de supressão alterada |
| TC-E3-09 | Publicar regra em árvore | bancada | `publish>/summary` é o resumo servido; sem `" · "` solto (B19) |
| TC-E3-10 | Regra managed em árvore | bancada | Construtor e JSON em leitura, resumo e política completos, `canEditContent=false`, link "Copiar" visível para Admin |
| TC-E3-11 | Criação em modo composto pela rota `ruleNew` | bancada | Primeiro Salvar faz `POST Rules` com estado completo e navega para `ruleDetail` |
| TC-E3-12 | Papel Viewer | bancada + API | Nenhum botão de escrita renderizado (`visible=false`); `PATCH Rules` direto → 403 (TC-MRA-12) |
| TC-E3-13 | Simulação de rascunho em árvore por fonte | bancada | `dryRunRule` recebe `definition` com `when`, política e `sources: []`; sem 400 (A5) |
| TC-E3-14 | Simulação por amostra colada com `explain` | bancada | Requisição sem `source`, com `sampleEvents` e `explain: true`; resultado mostra política, contexto de amostra e o diálogo de nós sem coluna de valor |
| TC-E3-15 | Resultado `truncated: true` | bancada | Veredito de piso + strip de aviso; nunca "Nenhum evento casaria" (B10) |
| TC-E3-16 | Amostra com 101 eventos | bancada | Erro `dry_run_sample_invalid` mostrado como veio; nada recortado no cliente |
| TC-E3-17 | Painel de política com `notify=false`, `cooldownMinutes=0`, chave vazia | bancada | Os três aparecem como escolha explícita (texto "não"/"0 min"/"por regra"), nunca como campo em branco |
| TC-E3-18 | Regra tipada; única fonte do tipo com `enabled=false` | bancada (lista e página) | Estado `evalNoEnabledSource`, nunca "Avaliando"; mutação que devolve a cadeia ao teste só de tipo derruba o caso |
| TC-E3-19 | Formatter sem registries | estático | `grep -cE "OPERATORS|CRITICALITIES|ORIGINS" model/formatter.js` → 0; `grep -c "oCaps" model/formatter.js` ≥ 3 |
| TC-E3-20 | Vínculos com regra v1, árvore e agregação | bancada `ctx-matrices` | `_ruleCondition` servida e `_mode` nas três linhas; busca por atributo da árvore encontra o vínculo |
| TC-E3-21 | Coluna Ajuste com override de criticidade e chave | bancada | Texto nomeia os dois campos com valor e origem; sem override → "Como na regra" |
| TC-E3-22 | Diálogo do vínculo: efetivo ao lado de cada override | bancada | Trocar o override recalcula o efetivo ao vivo; origens `override`/`rule`/`default` traduzidas |
| TC-E3-23 | Gravar chave de supressão do vínculo nos três estados | bancada | `PATCH MatrixRules` com `null`, `'[]'` e `'["actorId"]'` respectivamente |
| TC-E3-24 | Diálogo de vincular com filtros | bancada | Filtro por modo e por tipo de conector reduz a lista; condição servida na coluna |
| TC-E3-25 | Escopo com fonte desligada e afinidade | bancada | Linha marca "fonte desligada"; texto de afinidade conta regras compatíveis e incompatíveis por tipo |
| TC-E3-26 | Simulação da matriz | bancada | `dryRunMatrix` recebe fonte do escopo, janela, limite, `explain`; tabela por regra com `matched/notified/suppressed` e política; 409 `matrix_not_published` mostrado como veio; zero escrita |
| TC-E3-27 | Detalhe do snapshot | bancada | Uma leitura de `MatrixVersions` com `select=snapshotRules`; entradas com modo, condição servida e política efetiva da entrada; hash inteiro |
| TC-E3-28 | `enabled` por papel no `ctx-rules` | estático | `grep -c 'enabled="{app>/canManage}"' view/*.xml view/fragments/*.xml` → 0 |
| TC-E3-29 | `rule-policy.effective` | `test-rule-policy.js` | Casos de §4.2 |
| TC-E3-30 | Guarda verde na base | `check-registros-servidos` | `OK`, sumário com ≥ 1 fonte por app e `0 REGISTRO-DA-TELA` ao fim da E3a; entre a criação da guarda e a remoção dos registries do `formatter.js`, `FALHA` nomeando `formatter.js:22`, `:30` e `:31` |
| TC-E3-31 | Guarda sob mutação `var OPERATORS = ["EQ","NE"]` em `RulesList.controller.js` | `check-registros-servidos` | `FALHA` nomeando `apps/ctx-rules/webapp/controller/RulesList.controller.js:<linha>`; revertida por texto (TC-MRA-21) |
| TC-E3-32 | i18n | `check-i18n` | Paridade pt/en nos dois apps; `help.*` novos com `.title` e `.text` |

**Cobertura dos aceites do master:** TC-MRA-11 = TC-E3-02..11 + 13..15 + roteiro §5.2; TC-MRA-12 = TC-E3-12; TC-MRA-20 = TC-E3-20..27; TC-MRA-21 = TC-E3-30/31.

### 5.2 Cadeia de observação — do atributo escolhido ao achado explicado

Prova em runtime, nas duas superfícies do shell (standalone e Work Zone) contra o DEV, com o backend da E3a deployado; cada elo tem o que se observa:

1. **Capacidades e catálogo chegam** — abrir a página de uma regra: `caps` e `catalog` carregados (rede: `ruleDslCapabilities()` e `listRuleAttributes()` uma vez); `Select` de operador com os 15 do dialeto; `ComboBox` de atributo com `label` e marca de dado pessoal.
2. **Construtor produz o JSON que o servidor aceita** — montar `TODAS(eventType contém 'rolecollection'; NÃO(actorId começa com 'sb-'))`; o painel mostra o resumo servido em pt e os campos `eventType, actorId`; trocar o idioma pelo ShellBar: o resumo vem em en.
3. **Salvar é uma operação** — rede: um `PATCH Rules(<id>)` com `definition` e discretas `null`; resposta 200; recarregar mantém a árvore.
4. **Simular rascunho por amostra** — colar dois eventos (um `sb-…`, um humano) com `explain`: `evaluated 2, matched 1`; explicação do não-casado mostra `when.all[1].not` com `result=false` e nenhum valor.
5. **Publicar e ver a política efetiva na matriz** — publicar; em `ctx-matrices`, o vínculo mostra modo "composta", a condição servida e a coluna Ajuste; definir chave `[actorId]` no vínculo → efetivo "chave [actorId] (aqui)".
6. **Simular na matriz** — `dryRunMatrix` sobre uma fonte do escopo: linha da regra com `matched/notified/suppressed` e política com origem `override` para a chave; 409 quando a matriz nunca foi publicada.
7. **Snapshot por versão** — abrir a versão publicada: entrada com a condição congelada e a política efetiva da entrada; hash igual ao da lista.
8. **Fonte desligada explicada** — desligar a única fonte do tipo no `ctx-sources`: `ctx-rules` mostra o estado próprio (não "Avaliando"); o escopo do `ctx-matrices` marca a fonte desligada.

O roteiro é executado pelo agente em ciclo até o degrau que o ferramental alcança (`docs/process/PROMPT_GUIDE.md` §5.4); enquanto `../mav-context-engine-shell/tools/navegador/` não existir, os itens de renderização e comportamento entram na dívida marcados `aguarda degrau 4` ao lado dos de juízo, e só esses esperam o operador; os elos 1–4 e 7 também são cobertos pela bancada com dublês, e o elo 3 pela prova de rede (contagem de requisições) que a bancada registra.

---

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Um POST de `describe` por regra na abertura da lista atrasa a coluna de condição (41 regras quando este PLAN foi escrito, em 2026-09-06) | Fila com concorrência 4, memo por definição, coluna com "…" até chegar; tempo medido no DEV e registrado; acima de 3 s → finding com a proposta do campo calculado servido |
| R2 | A troca de modo descarta conteúdo por engano | Troca explícita com `confirm()` quando há conteúdo; o descarte só se materializa no salvar; Cancelar restaura `_original` |
| R3 | `PATCH` com o estado completo grava por cima de uma edição concorrente | `onConflict` já recarrega em 409; a página compara `modifiedAt` recebido com o de `_original` antes de enviar e avisa quando divergem |
| R4 | Segunda escrita da precedência da política (`rule-policy.js`) diverge do backend | Teste do shell espelha os casos TC-POL-4..6 com os mesmos dados; a alternativa servida está nomeada em §3.5 |
| R5 | `sap.ui.codeeditor` não disponível na runtime do Work Zone | Lib padrão da distribuição UI5 (o `admin_rules` do SENTINEL a usa em Work Zone); a prova no elo 2 da §5.2 cobre; fallback declarado: `TextArea` monoespaçada se a lib faltar na versão pinada — decidido no PROMPT pela leitura do `ui5.yaml` |
| R6 | A guarda acusa listas legítimas da tela (caminhos de busca) | Marcador `REGISTRO-DA-TELA: motivo` ao lado; o PROMPT fixa quantos existem e a validação confere o número |
| R7 | Bancada com controllers reais quebra ao adicionar dependência AMD nova | `instanciar` resolve por nome e falha nominalmente; o PROMPT atualiza os stubs na mesma edição (guia §9) |
| R9 | Regra em árvore com `explain` de 100 nós × 20 eventos gera resposta de ~200 KB (E1 F9) | `explain` é opt-in por `CheckBox`; a tabela de nós é por evento, sob demanda |

---

## 7. Checklist

- [x] Backend: TC-E3-01 verde; `npm test` 0 falhas; `npm run lint` e `npm run lint:docs` exit 0; `docs/api/01` e `openapi` regenerados.
- [x] `grep -rnE '"EQ", "NE"|ruleDefinitionMeta' apps/ctx-rules/webapp apps/ctx-matrices/webapp` → 0 (excluindo `dist/`).
- [x] `grep -c "listRuleAttributes" apps/ctx-rules/webapp/model/backend.js apps/ctx-matrices/webapp/service/Backend.js` → ≥ 1 cada.
- [x] `node tools/check-registros-servidos.js` → `OK`; mutação TC-E3-31 → `FALHA` nominal; revertida por texto.
- [x] `npm run lint` do shell exit 0 (31 elos) com `check-registros-servidos`, `test-definition-tree`, `test-rule-policy` na cadeia `check:front` e a bancada com os casos TC-E3.
- [x] TC-E3-19 e TC-E3-28 (greps) verdes.
- [x] `check-i18n` verde nos dois apps; nenhuma chave nova fora do vocabulário §18.
- [x] `npm run build` do shell exit 0 (`check-mbt` → `mbt build` → `check-dist`), capturado antes de qualquer pipe.
- [x] Roteiro §5.2 observado até o degrau que o ferramental alcança, com o juízo e os itens `aguarda degrau 4` aprovados pelo operador em 2026-09-24, com evidência por elo no PROMPT (ou a DT pendente completa por elo bloqueado).
- [x] Registries: A1, A4, A5, B1, B9c, B10, B11, B18, B19 riscados com `arquivo:linha`; `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` fechada via `/close-dt`; `DT-CTX-UI-ENABLED-VS-VISIBLE-01` atualizada; master §4.3/§8 e ROTEIRO atualizados; par arquivado em `done/`.

---

## 8. Ordem de execução

A E3 se desdobra em **três PROMPTs irmãos**, no critério do PLAN_GUIDE §6 (o total estimado passa de 2.000 linhas; regiões disjuntas depois da fundação):

| PROMPT | Arquivo | Escopo | Depende de | Linhas estimadas |
|---|---|---|---|---|
| **E3a** — fundação | `PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md` | §4.1 (backend), §4.2 (`rule-policy` + teste), `apps/shared/rule-summary.js` + teste, §4.3 (guarda), `backend.js`/`formatter.js` do `ctx-rules`, `RulesList` (colunas, filtros, busca, fonte desligada), diálogo de criação com a forma do valor servida, página com resumo servido, política efetiva por vínculo e fonte desligada, diálogo de publicação, migração `enabled`→`visible`, reposição das chaves `criticality_*`/`operator_*`, docs do backend | E1, E2 | ~700 |
| **E3b** — autoria no `ctx-rules` | `PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` | §3.2–§3.4, §3.6 (lado da regra): `definition-tree` + teste, construtor, agregação, editor JSON, diff, painel de política, gravação em uma operação, rota `ruleNew`, simulação em dois contextos, explicação, casos da bancada | E3a | ~950 |
| **E3c** — `ctx-matrices` | `PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` | §4.7: vínculos e diálogo de vincular com resumo servido, overrides com chave e efetivo, escopo com fonte desligada e afinidade, simulação da matriz, detalhe do snapshot, casos da bancada; fecho das DTs e arquivamento do PLAN | E3a (E3b em paralelo) | ~600 |

Cada irmão é derivado **depois** de o anterior executar: as âncoras do `ctx-rules` que a E3b cita mudam com a E3a, e um PROMPT redigido antes nasceria com âncora morta. Nos dois repositórios, build, deploy e prova de runtime são do executor, em ciclo (`docs/process/PROMPT_GUIDE.md` §5.4, norma `1.7.0`); só o juízo do operador e os itens marcados `aguarda degrau 4` viram `DT-VALIDATION-RUNTIME-PENDING`, e é só isso que retém o arquivamento do par.

Dentro de cada PROMPT, a ordem é: contrato → módulo puro + teste em node → controller/view → i18n → bancada → docs → validação da cadeia. O rebuild de `dist/` e o roteiro §5.2 fecham a E3c (ou a E3b, se a E3c ainda não tiver começado quando o operador quiser a prova no DEV). Nenhum PROMPT inclui operação git.

---

## 9. Frontend — apps UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — apps existentes `ctx-rules` e `ctx-matrices` (freestyle `sap.m` + `sap.uxap`) |
| **Justificativa** | Único shell do produto; os dois apps já são donos do domínio; dados por tenant no container HDI; papéis `Viewer`/`Admin` do `MainService` cobrem leitura e autoria |
| **Serviços consumidos** | `MainService` em `odata/v4/main/` (relativa ao componente, `shared/app-url.js`) |
| **Roles** | `Viewer` lê tudo, inclusive resumo (`describeRuleDefinition` é `Viewer`); `Admin` edita, publica, simula (`dryRunRule`/`dryRunMatrix` são `Admin`), vincula e ajusta |
| **App de referência** | Os próprios apps; comportamento de referência em `sentinel-shell/apps/admin_rules` e `admin_matrix` (nunca código) |

### 9.2 Escopo dos apps

`ctx-rules`: autoria nos três modos, leitura completa de regra managed, cópia custom, política, versões com resumo e diff, simulação em dois contextos com explicação, diagnóstico de afinidade com fonte desligada. `ctx-matrices`: vínculos com condição, modo e política efetiva por entrada; overrides com a chave de supressão; escopo com interruptor e afinidade; simulação no contexto da matriz; detalhe do snapshot por versão.

**Fora de escopo:** presença de atributo por adaptador no ComboBox (contrato da E4 — `DT-CTX-VOCABULARIO-POR-CONECTOR-01`); resumo servido na projeção de `Rules` (entrega de backend futura, só se R1 se confirmar); conexões e onboarding de fontes (`ctx-sources`/`ctx-onboarding`); canais e destinatários (`ctx-notify`); leitura de achados (`ctx-findings`); formatador de data do `ctx-matrices` (`DT-CTX-FRONT-FORMATADORES-SEM-DONO-01`); os outros sete apps na `DT-CTX-UI-ENABLED-VS-VISIBLE-01`.

**Pré-requisitos funcionais:** backend com a E3a deployado (capacidades com forma de valor); tenant com pelo menos uma fonte com histórico para a simulação por fonte; matriz publicada para a simulação da matriz.

### 9.3 Integração com backend

| Recurso | Tipo | Uso | Estado |
|---|---|---|---|
| `Rules` | Entidade (`PATCH`/`POST` com estado completo; `GET`) | Gravar os três modos e a política; lista e página | EXISTENTE — `PATCH` é porta completa de validação |
| `RuleVersions` | Entidade | Versões com resumo servido; diff; reversão | EXISTENTE |
| `publishRule`, `revertRule`, `copyRule`, `UpsertSimpleRule` | Actions | Publicar, reverter, copiar; criação rápida simples | EXISTENTES |
| `dryRunRule` | Action | Simulação por fonte ou amostra, com `explain` | EXISTENTE (E2) |
| `dryRunMatrix` | Action | Simulação no contexto da matriz | EXISTENTE (E2) |
| `describeRuleDefinition` | Action (read-only, `Viewer`) | Resumo, modo, validade, campos referenciados | EXISTENTE (E1) |
| `ruleDslCapabilities` | Function | Operadores, forma do valor, limites, métricas | EXISTENTE + **três listas aditivas (E3a)** |
| `listRuleAttributes` | Function | ComboBox de atributo, chave de supressão, `groupBy`, `distinctField`, `valueField` | EXISTENTE |
| `listDryRunSources`, `listSystemTypes` | Functions | Fontes simuláveis; opções de tipo de conector | EXISTENTES |
| `MatrixRules`, `MatrixSources`, `MatrixVersions`, `RuleMatrices` | Entidades | Vínculos, escopo, versões e snapshot | EXISTENTES |
| `myScopes` | Function | Papéis (`app>/canManage`, `app>/canAdmin`) | EXISTENTE |

Contratos por entidade e payloads: §2 e [docs/api/01](../../api/01_Motor_de_Regras.md) §"Actions e functions" e §"Forma da regra e operadores". Observações críticas: `MatrixVersions` tem chave composta (`matrix_ID`, `version`) — `Backend.keys`; `snapshotRules` e `definition` são `LargeString` — nunca em `$filter`, e `snapshotRules` só no detalhe de uma versão; `describeRuleDefinition` é POST (sem `$batch` no transporte — §3.1); `dryRunRule` com `sampleEvents` ignora `source`; `suppressionKeyFields*` são strings JSON; a action `UpsertSimpleRule` descarta `null` (por isso a página grava por `PATCH`).

### 9.4 UX

**Abordagem:** object pages existentes; a seção de definição do `ctx-rules` vira um editor de três modos com dois editores; os diálogos do `ctx-matrices` crescem; dois diálogos novos por app.

```text
ctx-rules — página da regra (secDefinition)
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Managed: conteúdo da MAV — Copiar para editar]   [Alterações não publicadas] │
│ Nome ______________________  Descrição ____________________________________  │
│ Modo: (Simples) (Composta) (Agregação)         Editor: (Construtor) (JSON)    │
│ ┌ Condição ─────────────────────────────────────────────────────────────────┐ │
│ │ ▾ TODAS                                          [+ condição] [+ grupo ▾] │ │
│ │   ├ [eventType        ▾] [contém        ▾] [rolecollection            ] ✕ │ │
│ │   └ ▾ NÃO                                        [+ condição]            │ │
│ │       └ [actorId      ▾] [começa com    ▾] [sb-                       ] ✕ │ │
│ │         □ comparar com outro atributo                                     │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
│ ┌ Agregação (só no modo Agregação) ─────────────────────────────────────────┐ │
│ │ Janela [10] [min ▾]  Agrupar por [principalRef ×]  Métrica [contar ▾]     │ │
│ │ Campo distinto [—]   Limiar [≥ ▾] [10]                                    │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
│ ┌ JSON (editor alternativo) ─────────────────── [Validar] [Formatar] [Diff] ┐ │
│ │ { "when": { "all": [ … ] } }                                              │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
│ Resumo: TODAS(eventType contém 'rolecollection'; NÃO(actorId começa com 'sb-'))│
│ Campos referenciados: [eventType] [actorId ⚑ dado pessoal]                    │
│ ┌ Política ─────────────────────────────────────────────────────────────────┐ │
│ │ Criticidade [Alta ▾]  Avisar [●  ]  Intervalo (min) [60]                  │ │
│ │ Chave de supressão [actorId ×] [category ×]   Fonte [AUDITLOG — … ▾]      │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
secSimulation
│ Contexto: (Fonte ingerida) (Amostra colada)   □ explicar por nó               │
│ Fonte [▾] De [   ] Até [   ] Limite [1000]   │ Amostra (JSON, ≤100) [ … ]     │
│                                                        [Simular]              │
│ ⚠ Base cortada em 1000 eventos: "casados" é um piso, não um total             │
│ Avaliados 1000 · Casados 12 · Avisados 7 · Suprimidos 5                       │
│ Política simulada: Alta (regra) · avisar (regra) · 60 min (regra) · chave [actorId] (regra) │
│ Contexto: fonte X · 2026-09-01 → 2026-09-16 · versão v3                       │
│ Amostra: quando | ator | evento | [explicar]                                  │

ctx-matrices — vínculos e simulação
│ Vínculos (12)                       [🔍] [Vincular] [Editar] [Ligar/desligar] │
│ Regra            | Modo      | Condição                | Crit | Aviso | Ajuste │
│ Grant de papel   | composta  | TODAS(eventType…)       | Alta*| sim   | crit Alta (aqui) · chave [actorId] (aqui) │
│ Falhas de login  | agregação | contar(principalRef)≥10 em 10m | Média | sim | Como na regra │
│ Editar vínculo: Criticidade [usar valor da regra ▾]  efetivo: Média (regra)   │
│                 Chave de supressão [definir aqui ▾] [actorId ×] efetivo: [actorId] (aqui) │
│ Escopo: fonte | status (ativa · DESLIGADA) | afinidade: 5 regras avaliam; 2 de fora (CF_EVENTS) │
│ [Simular na matriz] → fonte do escopo | janela | limite | □ explicar          │
│   regra | versão | ordem | casados | avisados | suprimidos | política | amostra │
│ Versões: linha → Snapshot v3: entrada | modo | condição | política efetiva | hash │
```

**Tabelas:** lista de regras (client-side, JSON model, ordenação por coluna já existente; colunas §4.6); vínculos (100 por página, busca client-side); snapshot (por versão, sem paginação — ≤ dezenas de entradas). **Filtros:** modo (`Select`, valores de `describe`), criticidade/origem/estado (XML), tipo de conector (`listSystemTypes`), aviso (`Select` sim/não), avaliação. **Dialogs:** §4.6/§4.7. **Cenários especiais:** capacidades ou catálogo indisponíveis → escrita desabilitada com a razão na strip; `describe` indisponível → "resumo indisponível" (nunca vazio); matriz sem escopo → todas as fontes simuláveis; fonte do escopo desligada → marcada e simulável (a simulação lê `Events` já ingeridos).

### 9.5 Fluxo inicial do usuário

`ctx-rules`: (1) papéis (`myScopes`), capacidades e catálogo — em paralelo; falha em capacidades/catálogo → escrita desabilitada com motivo; (2) regra, versões, vínculos, fontes (`enabled` incluído) → modo pelo `describe`, resumo servido, cadeia de afinidade com fonte desligada; (3) Editar → construtor/JSON, Validar, Diff, simular rascunho; (4) Salvar (um `PATCH`) → Publicar; ativação continua na matriz. `ctx-matrices`: (1) papéis, matriz, vínculos com resumo servido e política efetiva, escopo com interruptor; (2) vincular com filtros, ajustar override com efetivo, ordenar; (3) simular na matriz; (4) publicar → snapshot por entrada.

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| Viewer | Definição nos três modos, resumo, política, versões, diff, vínculos, escopo, snapshot | Navegar, Validar (é `describe`, `Viewer`) | Botões de escrita e de simulação não renderizam (`visible`); `PATCH`/actions `Admin` recusados pelo backend (403) |
| Admin | Tudo | Editar custom, trocar modo, salvar, publicar, reverter, copiar, simular; vincular, ajustar override, ordenar, simular na matriz, abrir snapshot | Managed: conteúdo em leitura (403 `rule_pack_content_immutable` se forçar); troca de modo explícita; 409 recarrega sem sobrescrever rascunho; `matrix_not_published` na simulação de matriz dormente |

Papéis vêm de `myScopes()` pelo mecanismo compartilhado (`shared/user-scopes.js`); default seguro é somente leitura (`canManage`/`canAdmin` nascem `false` em `Component.js`). Mensagens por cenário: `rule_definition_invalid` com `errorPath` → erro no campo da linha; `rule_suppression_key_invalid` → erro no campo da chave nomeando o atributo; `dry_run_sample_invalid` → strip da amostra; `matrix_not_published` → strip do diálogo com o caminho; erro de rede → `showError`/`fail` do core (norma §7: mostrado, não reescrito).

### 9.7 Arquivos, manifest e integração no shell

Árvore a criar e lista a modificar: cabeçalho deste PLAN ("Arquivos afetados"). `manifest.json` do `ctx-rules`: rota `ruleNew` (`rule/new/{mode}` → mesma view `RuleObjectPage`), lib `sap.ui.codeeditor`; ids, `dataSources`, `sap.cloud.service` e tiles inalterados — nenhum app novo, nenhuma rota de approuter nova, nenhuma entrada em `workzone/cdm.json`. `apps/shared/rule-policy.js` entra pela sincronização (`tools/sync-shared.js`, vigiada por `check-shared`). Pipeline: `npm run build` (check-mbt → mbt build → check-dist) depois de toda edição em `webapp/`; deploy do `.mtar` é do operador; a prova é nas duas superfícies.

### 9.8 Verificação do frontend

**Técnico**
- [ ] `check-view-integrity`, `check-i18n`, `check-ux`, `check-modelo-sem-leitor`, `check-membros-sem-uso`, `check-amd-unused`, `check-urls`, `check-shared` verdes nos dois apps.
- [ ] `check-registros-servidos` verde e mutação TC-E3-31 acusada nominalmente.
- [ ] `test-definition-tree`, `test-rule-policy` e os casos TC-E3 da bancada verdes; `instanciar` sem "dependência sem dublê".
- [ ] Rota `ruleNew` registrada e `sap.ui.codeeditor` em `libs`; `dist/` mais novo que `webapp/` (`check-dist`).

**Integração**
- [ ] `mta.yaml`, approuter e `cdm.json` sem alteração (`check:apps` imprime a mesma contagem de apps e superfícies).
- [ ] Backend E3a deployado: `ruleDslCapabilities()` no DEV devolve as três listas.

**Funcional (roteiro §5.2, nas duas superfícies)**
- [ ] Elos 1–8 observados com evidência; `Viewer` sem botões de escrita e com resumo servido.
- [ ] Regra managed em árvore legível e protegida; cópia preserva árvore, agregação e chave.
- [ ] Idioma trocado no ShellBar muda o resumo servido e os textos da tela.

---

## Revisão de resíduo (master §3.5.2)

**Acoplamento.** A entrega **reduziu** acoplamento, que era o objetivo dela. Antes, cada tela reimplementava o que o motor já decide: a condição era montada por concatenação em dois lugares do `ctx-matrices` e num do `ctx-rules`, e a precedência de política era reescrita em cada controller. Agora há duas sedes compartilhadas — `apps/shared/rule-policy.js` e `apps/shared/rule-summary.js` — consumidas pelos dois apps, e o resumo da condição vem de `describeRuleDefinition`. **O custo aceito:** os dois apps passaram a depender de uma requisição por definição distinta na abertura de lista; o módulo de resumo tem cache e fila de concorrência justamente por isso. **O que não foi desacoplado:** a contagem de compatibilidade do escopo continua sendo uma conta do cliente que não reproduz `srv/lib/classifier.js` — declarado, não escondido, em `DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01`.

**Extensibilidade.** Operador, atributo, tipo de fonte e forma de valor passaram a vir do servidor, e a guarda `tools/check-registros-servidos.js` recusa que qualquer um deles volte a nascer literal num controller. Acrescentar um operador ao motor passou a não exigir mudança de tela. **O limite conhecido:** o seletor de atributo mostra só chave e rótulo; `description`, `example` e tipo já são servidos por `listRuleAttributes` e não aparecem — é espaço de crescimento, não dívida, porque nada depende deles hoje.

**Crescimento de estado.** **Nenhum.** A E3 não criou entidade, coluna nem tabela: o `MatrixRules` já tinha as quatro colunas de override e o `RuleMatrixVersions` já tinha o conteúdo congelado. O único acréscimo de contrato foi aditivo e sem persistência (a forma de valor por operador na projeção da DSL, na E3a). O estado que a entrega **removeu** da superfície é o `Rules.enabled`: a coluna continua no banco porque é o único freio de aposentadoria do `pack-sync`, mas saiu de quatro telas e dois corpos de requisição.

**Dívida introduzida.** Seis entradas, todas em [CONSOLIDADA §36](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md), e vale separá-las por natureza:

- **Introduzida por esta entrega:** `DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01` (a contagem de compatibilidade é aproximação declarada) e `DT-CTX-MATRICES-EXPLICACAO-NAO-RENDERIZADA-01` (o interruptor pede ao servidor um cálculo que a tela descarta). As duas nasceram de decisão consciente de escopo, com o caminho de fecho escrito.
- **Requisito entregue pela metade, por premissa caída:** `DT-CTX-MATRICES-FILTRO-VINCULAR-01` — o `TableSelectDialog` do UI5 1.136 não hospeda os dois `Select` que a RF-MAT-02 pede.
- **Pré-existente, alargada aqui:** `DT-CTX-MATRICES-GERACAO-DE-LEITURA-01` — a corrida de carga que grava em chave errada já existia; `_refreshAffinity` alargou a janela. É a de maior gravidade do conjunto e pede par próprio.
- **Pré-existente, revelada aqui:** `DT-CTX-SHELL-GUARDA-DECORACAO-SEM-LEITOR-01` (o ponto cego das guardas do shell) e `DT-CTX-RULES-RESIDUO-E3B-01` (o que ficou no meio do caminho no editor). Nenhuma das duas foi criada por esta entrega; as duas foram **medidas** por ela.

**Resíduo que NÃO virou dívida, e por quê:** o `Rules.enabled` continua no banco com dois donos (o `pack-sync` e o antigo botão). Não é dívida porque a duplicidade acabou — o botão saiu, e o único escritor restante é o `pack-sync`, com a razão registrada em `docs/qualidade-ui.md §4.1` do shell.

---

## Fecho dos requisitos do master §9.4

Os 23 requisitos de front-end do master, conferidos um a um contra o código de hoje no ato do arquivamento. A coluna de caso nomeia o que **exercita** o comportamento; quando ela está vazia, o comportamento existe e a prova não tem nome.

| RF | Entrega | Estado | Onde vive | Caso |
|---|---|---|---|---|
| RF-RUL-01 | E3a | ✅ | `RulesList.view.xml` (colunas, filtros) e `RulesList.controller.js` (ordenação) | TC-E3-02, 42, 18a, 46 |
| RF-RUL-02 | E3a | ✅ | condição servida em toda superfície dos dois apps | TC-E3-02, 09, 20, 24, 27 |
| RF-RUL-03 | E3b | ✅ | `ConditionBuilder` e `AggregateForm`, com `model/definition-tree.js` | TC-E3-34, 37, 44, 11, 04, 05 |
| RF-RUL-04 | E3b | ✅ | `JsonEditor.fragment.xml` (barra, caminho do nó, diff) | TC-E3-07, 48, 06 |
| RF-RUL-05 | E3b | ✅ | `ConditionBuilder` com o catálogo servido; digitação livre aceita | TC-E3-45, 36 |
| RF-RUL-06 | E3b | ⚠️ **não cumprido** | o `Tokenizer` dos campos referenciados não tem binding de agregação, e o painel só aparece no modo JSON | `DT-CTX-RULES-RESIDUO-E3B-01` |
| RF-RUL-07 | E3b | ✅ | `PolicyPanel.fragment.xml`; `false`, `0` e lista vazia como escolha | TC-E3-17 |
| RF-RUL-08 | E3b | ✅ | `DryRunSection` e `ExplainDialog` | TC-E3-13, 14, 15, 16, 39, 40 |
| RF-RUL-09 | E3b | ✅ | faixa de conteúdo gerenciado, bloqueio com motivo e link Copiar | TC-E3-10, 09 |
| RF-RUL-10 | E3b | ⚠️ **sem caso nomeado** | resumo por versão, diff e reversão existem e funcionam | `DT-CTX-RULES-RESIDUO-E3B-01` |
| RF-RUL-11 | E3a | ✅ | matrizes vinculadas com política efetiva e origem por campo | TC-E3-35 |
| RF-RUL-12 | E3a | ✅ | afinidade e fonte desligada explicadas na lista e na página | TC-E3-18a, 43 |
| RF-MAT-01 | E3c | ✅ | condição, **modo** e **tipo de fonte** na linha do vínculo | TC-E3-20, TC-E3-49 |
| RF-MAT-02 | E3c | ⚠️ **parcial** | cinco colunas entregues; os dois filtros não cabem no controle | `DT-CTX-MATRICES-FILTRO-VINCULAR-01` |
| RF-MAT-03 | E3c | ✅ | `EditBindingDialog` com "usar valor da regra" e o efetivo ao lado | TC-E3-22, 23 |
| RF-MAT-04 | E3c | ✅ | coluna Ajuste nomeando campo, valor e origem | TC-E3-21 |
| RF-MAT-05 | E3c | ✅ | `MatrixDryRunDialog`, por regra e sem escrita | TC-E3-26, 26b, 38, 39, 40 |
| RF-MAT-06 | E3c | ✅ | escopo com fonte desligada e compatibilidade por tipo | TC-E3-25 |
| RF-MAT-07 | E3c | ✅ | `SnapshotDetailDialog` com condição congelada, política e hash | TC-E3-27 |
| RF-COM-01 | E3a | ✅ | zero registry literal; guarda `check-registros-servidos.js` com self-test | TC-E3-30, 31, 32 |
| RF-COM-02 | E3a/E3c | ✅ | nenhuma avaliação no navegador; tudo pelo servidor | TC-E3-26, 14 |
| RF-COM-03 | as três | ✅ | toda chave nos bundles pt e en dos dois apps | guarda `check-i18n` |
| RF-COM-04 | as três | ✅ | `dist/` reconstruído e artefato servido conferido por sha256 | guarda `check-dist` + prova de runtime |

**Dois desvios deliberados, para o histórico não os ler como falha.** Na RF-RUL-01, a coluna e o filtro de *estado* foram retirados de propósito em 2026-09-23, junto com o `Rules.enabled` da tela: quem diz se a regra avalia é a coluna Avaliação, e o `TC-E3-46` guarda a decisão. Na RF-RUL-05, o filtro de *presença por adaptador* não existe porque é contrato da E4, em `DT-CTX-VOCABULARIO-POR-CONECTOR-01`.
