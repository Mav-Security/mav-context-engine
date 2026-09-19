# PROMPT — E1: contrato completo e diagnóstico do motor de regras (MOTOR_CONTRATO_E_DIAGNOSTICO)

**Ref:** [PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §4.1, §5.1 e §9.3; implementação de referência: `srv/lib/rule-evaluator.js` (`evaluateWhen` `:139-288`, `assertShape` `:312-416`, `compile` `:529-617`, `evaluate` `:628-642`, exports `:644-648`), `srv/lib/rule-attributes.js` (`listAttributes` `:87-96`), `srv/lib/i18n-content.js` (`resolveLocale` `:87`, `pickText` `:121`), `srv/service.js` (`chavesDoVocabulario` `:55`, `before CREATE/UPDATE Rules` `:859-948`, `UpsertSimpleRule` `:999-1065`, `publishRule` `:1067-1083`, `revertRule` `:1086-1150`, `dryRunRule` `:1223-1355`, `copyRule` `:1747-1800`, `listRuleAttributes` `:2894`), `srv/service.cds` (actions do motor `:236-286`, tipos `:501-544`, `RuleAttribute` `:702-708`), suítes-molde `test/lib/test-rule-dsl.js` (cabeçalho e harness `:1-40`) e `test/integration/test-rule-dsl-service.js` (`cds.test`, `srv.tx`, `falhaDeBoot` `:1-90`), sonda-molde `scripts/probe-dryrun-runtime.js`; contratos: `docs/api/01_Motor_de_Regras.md` §"Actions e functions" (`:157-176`) e §"Forma da regra e operadores" (`:177-291`), `docs/api/00_Contrato_de_Erro.md`.
**Pré-requisito:** master promovido a Planejado (2026-09-16) e ADR-0039 aceita; afinidade de conector por regra em `docs/work/done/` (concluída em 2026-09-16); M6 (`PROMPT_CTX_PACKS_AUDITLOG_POR_AREA`) parcial no working tree — a ETAPA 0.3 registra o estado e decide entre prosseguir com warning e abortar.
**Resultado:** `GET /main/ruleDslCapabilities()` devolve os 15 operadores da árvore, os 6 de `valueField`, os 6 do v1 e os limites do módulo; `POST /main/describeRuleDefinition` devolve `valid`, `mode`, `errorPath`/`errorDetail` nomeando o nó, `summary` em pt e en e `referencedFields`; `dryRunRule` aceita `definition` de 5.000 caracteres e, com `explain:true`, devolve por evento da amostra os nós com `path`, `nodeType`, `present`, `result` e sem valor; `revertRule` para snapshot com chave fora do vocabulário responde 400 nomeando o nó sem criar versão; `listRuleAttributes` traz `personalData`; `rule-evaluator.js` carregado em processo limpo traz só `aggregate-matcher.js`; o anexo `inventario-capacidades.md` classifica toda a lista fechada do PLAN §4.8.

**Status (2026-09-16):** redigido; **aguarda a promoção do PLAN E1 a Planejado** antes de executar (PLAN_GUIDE §7). A ETAPA 0.1 confere o Status do PLAN e aborta se ainda estiver em Planejamento.

**Categoria de criticidade:** SIMPLES — sem persistência transacional nova, sem worker, sem máquina de estados, sem isolamento de tenant; a única escrita afetada é a recusa antecipada em `revertRule`. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` foi removida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: recusa nomeando o nó `srv/lib/rule-evaluator.js:312-416`, texto de conteúdo com locale `srv/lib/rule-attributes.js:87-96` + `srv/lib/i18n-content.js:87-130`, handler de function `srv/service.js:2894`, `try/catch` de compilação `srv/service.js:907-911`, suíte unit `test/lib/test-rule-dsl.js:1-60`, suíte `cds.test` `test/integration/test-rule-dsl-service.js:1-120`, sonda HTTP no droplet `scripts/probe-dryrun-runtime.js:1-60`.
2. **Zero breaking changes** — `evaluateWhen`, `compile`, `evaluate` e `buildDefinition` mantêm assinatura e veredito; `DryRunResult` só ganha `explanations` (vazio por padrão); `RuleAttribute` só ganha `personalData`; `dryRunRule.definition` só alarga; nenhum snapshot publicado muda de bytes (TC-DSL-12 continua verde).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-16; `srv/service.js` e `srv/service.cds` estão modificados no working tree por outras entregas e evoluem.
4. **Validação de premissas externas** — Toda entidade CDS, módulo, função, constante, arquivo do SENTINEL e âncora `arquivo:linha` citada é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Duas fora do padrão já provado, ambas medidas na ETAPA 0: (a) se `tx.send` aplica o comprimento de `String(4000)` a parâmetro de action (decide a forma do TC-CTD-5); (b) `many String(20)` em `type` de function/action segue o molde de `RuleAttribute.values : many String(100)` (`srv/service.cds:707`) — sem molde novo.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa NOVO controla fluxo nesta entrega. `req.reject` lança no CAP 10 (comentário medido em `srv/service.js:838-839`); `compile` devolve `{ kind, field, operator, test }` (`srv/lib/rule-evaluator.js:554-583`, `:605-616`) — `field === null` distingue árvore/agregação de v1.
8. **A folha é MOVIDA, nunca reescrita** — o corpo de `evaluateLeaf` é o texto de `srv/lib/rule-evaluator.js:155-288` sem uma linha alterada; `git diff` da região mostra só a assinatura nova e o `return evaluateLeaf(...)`. TC-DSL-5 e TC-CTD-9 provam; M-CTD-3 discrimina.
9. **`explain` não devolve valor de evento** — nenhum nó carrega `value`, `actual` ou o conteúdo de `flat[...]`; TC-CTD-14 afirma `!('value' in node)` em todo nó. Quem quiser valores é a E3, com o catálogo de dado pessoal.
10. **Uma validação, seis portas de DEFINIÇÃO** — toda chamada a `compile(…, { knownKeys })` em `srv/service.js` passa por `validarDefinicao(req, …)`: `before CREATE/UPDATE Rules`, `UpsertSimpleRule`, `publishRule`, `revertRule`, `copyRule` e `dryRunRule`. `revertRule` valida ANTES de `publishSnapshot`. O `packs.assertValid` de `installContentPack` (`:1616`) **fica como está**: valida o pack inteiro e recusa com `content_pack_invalid` nomeando pack e regra — trocá-lo pelo helper mudaria o código do erro e quebraria as suítes de pack.
11. **Alias no import** — `explain` chega ao service como `explainDefinition`; `req.data.explain` é o booleano. Sem o alias, o handler chama `true(...)`.
12. **Inventário é lista fechada** — a ETAPA 1 classifica exatamente as capacidades do PLAN §4.8; capacidade descoberta fora da lista entra como finding com a classe e a evidência, nunca como linha nova sem registro.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 9); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O núcleo já é agnóstico e comporta árvore, `valueField` e agregação; o que falta é o **contrato servido** que a autoria e a simulação consomem sem duplicar avaliação: capacidades e limites, descrição de definição (validade com caminho do nó, resumo pt/en, campos referenciados), diagnóstico por nó no dry-run, parâmetro do dry-run do tamanho da coluna, validação com vocabulário em todas as portas (hoje `revertRule` não valida) e `personalData` no catálogo. O PLAN §1.1 traz o estado medido; o §3 as decisões; o §4 o código. O inventário SENTINEL × CTX (PLAN §4.8) é entregue como anexo e é o portão do PLAN da E2.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura, mais um script descartável no scratchpad.

PLAN e PROMPT redigidos em 2026-09-16. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Portões de processo

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR** — o PLAN E1 ainda não foi aprovado.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `grep -n "^Aceita" docs/architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md` → 1 linha.
- [ ] `ls docs/work/done/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md` → existe.
- [ ] `ls docs/work/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md docs/work/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → os dois presentes; `ls docs/work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → não existe.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `grep -n "NÃO tem dependências" srv/lib/rule-evaluator.js` → :32; `grep -n "require('./aggregate-matcher')" srv/lib/rule-evaluator.js` → :424.
- [ ] `grep -n "^function evaluateWhen" srv/lib/rule-evaluator.js` → :139; `grep -n "  const field = node.field;" srv/lib/rule-evaluator.js` → :155; `grep -n "^function assertShape" srv/lib/rule-evaluator.js` → :312; `grep -n "^function compile" srv/lib/rule-evaluator.js` → :529; `grep -n "^function evaluate(" srv/lib/rule-evaluator.js` → :628; `grep -n "^module.exports" srv/lib/rule-evaluator.js` → :644.
- [ ] `grep -c "^function evaluateLeaf" srv/lib/rule-evaluator.js` → **0**; `grep -c "^function explain" srv/lib/rule-evaluator.js` → **0**; `grep -c "^function dslCapabilities" srv/lib/rule-evaluator.js` → **0**; `ls srv/lib/rule-describe.js` → não existe.
- [ ] `grep -n "MAX_WINDOW_MINUTES, THRESHOLD_OPS, AGGREGATE_METRICS" srv/lib/rule-evaluator.js` → :423; `grep -n "module.exports" srv/lib/aggregate-matcher.js` → 1 linha com `parseWindow`, `MAX_WINDOW_MINUTES`, `THRESHOLD_OPS`, `AGGREGATE_METRICS`.
- [ ] `grep -n "^function listAttributes" srv/lib/rule-attributes.js` → :87; `grep -c "personalData" srv/lib/rule-attributes.js` → 2 (só comentários); `grep -c "personalData: true" srv/connectors/normalize.js` → 13.
- [ ] `grep -n "^function resolveLocale" srv/lib/i18n-content.js` → :87; `grep -n "^function pickText" srv/lib/i18n-content.js` → :121; `grep -n "^function ruleDefinitionInvalid" srv/lib/errors.js` → :360.
- [ ] `grep -n "definition : String(4000)" srv/service.cds` → :281; `grep -n "function listRuleAttributes" srv/service.cds` → :470; `grep -n "type DryRunResult" srv/service.cds` → :515; `grep -n "type RuleAttribute" srv/service.cds` → :702; `grep -c "ruleDslCapabilities" srv/service.cds` → **0**; `grep -c "describeRuleDefinition" srv/service.cds` → **0**.
- [ ] `grep -n "const chavesDoVocabulario" srv/service.js` → :55; `grep -c "knownKeys: chavesDoVocabulario()" srv/service.js` → 7 — as **seis** portas de definição (`:909`, `:1059`, `:1077`, `:1248`, `:1303`, `:1761`) mais `:1616`, que é `packs.assertValid` e **não** entra no helper: o escopo dela é o pack inteiro e o erro dela é `content_pack_invalid`, nomeando pack e regra; trocá-la por `validarDefinicao` mudaria o código do erro. `grep -n "this.on('revertRule'" srv/service.js` → :1086; `grep -n "const definition = JSON.parse(target.definition);" srv/service.js` → :1113; `grep -n "this.on('listRuleAttributes'" srv/service.js` → :2894; `grep -c "validarDefinicao" srv/service.js` → **0**.
- [ ] `grep -n "columns('ID', 'occurredAt', 'actorId', 'normalized')" srv/service.js` → :1282 (a amostra do dry-run já carrega `normalized`).
- [ ] `grep -n "^function assertValid" srv/lib/content-packs.js` → :147; `grep -n "compile(rule.definition ? rule.definition : rule, { knownKeys })" srv/lib/content-packs.js` → :243.
- [ ] `ls test/lib/test-rule-contrato.js test/integration/test-rule-contrato-service.js` → nenhum existe; `ls docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO` → não existe.
- [ ] Fontes do inventário: `ls ../sentinel/srv/lib/rule-evaluator.js ../sentinel/srv/lib/record-preprocess.js ../sentinel/db/schema.cds ../sentinel-shell/apps/admin_rules/webapp/view/RuleObjectPage.view.xml ../sentinel-shell/apps/admin_rules/webapp/view/fragments/RuleBuilder.fragment.xml ../sentinel-shell/apps/admin_matrix/webapp/view/fragments/EditBindingDialog.fragment.xml ../sentinel-shell/apps/admin_rules/webapp/model/ruleDefinitionMeta.json` → 7 arquivos; `grep -n "^function resolveEffectiveRule" ../sentinel/srv/lib/rule-evaluator.js` → :241; `grep -n "^function enrichRecord" ../sentinel/srv/lib/record-preprocess.js` → :150.

### 0.3 Estado do working tree e entregas vizinhas

- [ ] `git status --short srv/service.js srv/service.cds srv/lib/rule-evaluator.js srv/lib/rule-attributes.js` → anotar na tabela de findings quais estão `M`. `srv/service.js` e `srv/service.cds` modificados por M6/afinidade **não abortam**: prosseguir com warning `F0` e editar só os blocos ancorados, relidos no turno.
- [ ] `grep -n "^\*\*Status" docs/work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md` (ou o mesmo arquivo em `docs/work/done/`) → anotar; se o M6 estiver com ETAPA de código em curso que toque `srv/service.js`, **PARAR** (§10.2 item 8) e alinhar a ordem com o operador.

### 0.4 Premissa de framework — comprimento de parâmetro em `tx.send`

Script descartável (scratchpad, fora do repo), no molde de `test/integration/test-rule-dsl-service.js:56-80` (`cds.test`, `srv.tx({ user: new cds.User.Privileged() })`): enviar `dryRunRule` com `definition` = JSON válido de 4.100 caracteres (`{"when":{"field":"eventType","op":"in","value":[…]}}`) **contra o código atual**.

- [ ] Rejeita (erro de comprimento) → anotar `F0-len: programático aplica`; TC-CTD-5 prova pelo `tx.send` que 5.000 passam depois da mudança.
- [ ] Aceita → anotar `F0-len: só HTTP aplica`; TC-CTD-5 prova pelo CSN (`cds.LargeString` sem `length`) + `tx.send` aceitando, e o elo 4 da cadeia (§5.2 do PLAN) prova por HTTP no DEV.

### 0.5 Baseline

- [ ] `npm test` → anotar `N suítes, F falhas` na tabela de findings (baseline do HEAD + working tree); `npm run lint` → exit code anotado; `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — etapa de leitura/verificação; o script da 0.4 é descartável e não entra no repositório.

---

## ETAPA 1 — Inventário de capacidades SENTINEL × CTX (Complexidade: Média)

**Arquivos:** `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt`, `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` (novos).

Produzir o inventário do PLAN §4.8: uma linha por capacidade da lista fechada, colunas `Capacidade | Área | SENTINEL (arquivo:linha) | CTX (arquivo:linha) | Classe | Entrega dona`. Classe ∈ {`existe`, `falta`, `divergência deliberada`, `outro domínio`}; Entrega ∈ {`E1`…`E5`, `—`}. Regras:

- `arquivo:linha` medido com `grep -n` nos dois checkouts; capacidade ausente num lado recebe `— (não existe)` e o grep que provou a ausência.
- `divergência deliberada` só com a ADR ou o PLAN que a decidiu citado na linha (ex.: ausência em `eq`/`neq` → ADR-0033 r.3).
- `outro domínio` para o que não é motor (enriquecimento por conector → E4/E5; OrgUnits → proibido, AGENTS invariante 8).
- Fechar com a seção `## Portão da E2`: as capacidades classificadas `falta` com Entrega `E2`, em lista, cada uma com a linha da tabela — é essa lista que o PLAN da E2 consome.

`README.txt` no molde de `docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/README.txt`: primeiro o objetivo do PLAN E1 e onde vive o que ele não produz (a E2 e a E3), depois o índice com o comando que produziu cada arquivo.

### Validação da Etapa 1

**Estática:**

- [ ] `ls docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → 2 arquivos
- [ ] A lista fechada do PLAN §4.8 tem **50** capacidades (9 condição + 7 agregação + 9 metadados + 6 políticas + 11 autoria + 6 diagnóstico + 2 enriquecimento); `grep -c "^| " docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → ≥ 50 contando cabeçalhos e separadores das sete tabelas
- [ ] `grep -c "| falta |" docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → anotar; `grep -c "## Portão da E2" docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → 1
- [ ] Nenhuma linha de capacidade sem `:` numérico nas duas colunas de produto ou sem `não existe`: `grep -c "a confirmar" docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → 0
- [ ] `npm run gen:index` e `node scripts/lint-doc-links.js` → exit 0

**Runtime:** n/a (only static) — documento de evidência; nenhum caminho de código.

---

## ETAPA 2 — `rule-evaluator.js`: folha extraída, `explain`, `dslCapabilities`, cabeçalho (Complexidade: Média)

**Arquivos:** `srv/lib/rule-evaluator.js`, `test/lib/test-rule-contrato.js` (novo).

### 2.1 Cabeçalho

Substituir as linhas `:32-33` pelo bloco do PLAN §4.1 ("depende SOMENTE de `./aggregate-matcher`…").

### 2.2 `evaluateLeaf` e `evaluateWhen`

Mover o corpo `:155-288` (de `const field = node.field;` até o fechamento do `switch`) para `function evaluateLeaf(node, flat, ctx) { … }` declarada logo após `evaluateWhen`, com o comentário do PLAN §4.1. `evaluateWhen` fica com as quatro linhas de composição + `return evaluateLeaf(node, flat, ctx);`. Diretiva 8: nenhuma linha do corpo muda.

### 2.3 `explain` e `dslCapabilities`

Inserir as duas funções do PLAN §4.1 após `evaluate` (`:642`), na ordem `explain`, `dslCapabilities`. Exports: acrescentar `explain, dslCapabilities` ao `module.exports`; `evaluateLeaf` **não** entra.

### 2.4 Suíte unit — parte A

Criar `test/lib/test-rule-contrato.js` no molde de `test/lib/test-rule-dsl.js` (cabeçalho com cenários, tabela de mutações M-CTD-1..9 em comentário, harness `check`, `Resultado: N passed, M failed`, `process.exit`). Cada caso `TC-CTD-n` que materializa um aceite do master cita `(TC-MRA-0n)` no nome. Nesta etapa: TC-CTD-1, TC-CTD-2, TC-CTD-4, TC-CTD-7, TC-CTD-9 (PLAN §5.1). TC-CTD-2 limpa do `require.cache` toda chave com `srv` no caminho antes do `require`, e afirma o conjunto exato das chaves novas (dois arquivos) — o path builtin `node:crypto` não aparece em `require.cache`. TC-CTD-9 monta o corpus de 12 definições × 6 eventos cobrindo os 15 operadores, `valueField`, `not`, ausência e agregação (para agregação, `explain` avalia a materialidade do `when`).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "depende SOMENTE de" srv/lib/rule-evaluator.js` → 1; `grep -c "NÃO tem dependências" srv/lib/rule-evaluator.js` → 0
- [ ] `grep -c "^function evaluateLeaf" srv/lib/rule-evaluator.js` → 1; `grep -c "return evaluateLeaf(node, flat, ctx)" srv/lib/rule-evaluator.js` → 1; `grep -c "^function explain" srv/lib/rule-evaluator.js` → 1; `grep -c "^function dslCapabilities" srv/lib/rule-evaluator.js` → 1
- [ ] `grep -c "evaluateLeaf" srv/lib/rule-evaluator.js` → 5 (declaração, chamada em `evaluateWhen`, chamada em `explain`, dois comentários) — se o número real diferir por comentário, corrigir o esperado AQUI e registrar finding
- [ ] `grep -n "module.exports" srv/lib/rule-evaluator.js` → a linha e as seguintes contêm `explain, dslCapabilities`; `grep -c "evaluateLeaf," srv/lib/rule-evaluator.js` → 0 (não exportada)
- [ ] `node --check srv/lib/rule-evaluator.js` sem erro; `node -e "const m=require('./srv/lib/rule-evaluator');console.log(typeof m.explain, typeof m.dslCapabilities, m.dslCapabilities().treeOperators.length)"` → `function function 15`

**Runtime:**

- [ ] `node test/lib/test-rule-contrato.js` → `Resultado: 5 passed, 0 failed` (ou mais, se um caso tiver subcasos), exit 0
- [ ] `node test/lib/test-rule-dsl.js` → 0 failed (paridade TC-DSL-5 intacta após mover a folha); `node test/lib/test-rule-evaluator.js` → 0 failed; `node test/lib/test-aggregate-matcher.js` → 0 failed

**Após concluir:** documentar findings.

---

## ETAPA 3 — `rule-describe.js` e suíte unit parte B (Complexidade: Média)

**Arquivos:** `srv/lib/rule-describe.js` (novo), `test/lib/test-rule-contrato.js`.

### 3.1 Módulo

Criar `srv/lib/rule-describe.js` com o conteúdo integral do PLAN §4.2. Se `node scripts/check-exports-sem-consumidor.js` acusar `OP_TEXT_KEYS` ou `_dialect` (export sem leitor em `srv/`), aplicar a decisão do PLAN §4.2/R8: remover os dois exports e provar a cobertura de operadores em TC-CTD-8 chamando `describe` uma vez por operador de `WHEN_OPS` e de `OPERATOR_NAMES` e afirmando que o `summary` não contém o nome cru do operador — registrar como finding.

### 3.2 Suíte unit — parte B

Acrescentar TC-CTD-3 e TC-CTD-8 (PLAN §5.1) em `test/lib/test-rule-contrato.js`. Locales: `pt`, `en`, `ja` (fallback para `en`, contrato de `resolveLocale`).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "^function describe" srv/lib/rule-describe.js` → 1; `grep -c "^function referencedFields" srv/lib/rule-describe.js` → 1; `grep -c "^function summarize" srv/lib/rule-describe.js` → 1; `grep -c "require('./rule-evaluator')" srv/lib/rule-describe.js` → 1; `grep -c "require('@sap/cds')" srv/lib/rule-describe.js` → 0 — o grep casa o **require**, não a palavra: a docstring declara "sem @sap/cds" e um `grep -c "@sap/cds"` reprovaria o arquivo correto (§6.7)
- [ ] `grep -c "TC-CTD-" test/lib/test-rule-contrato.js` → ≥ 8
- [ ] `node --check srv/lib/rule-describe.js` sem erro; `node scripts/check-exports-sem-consumidor.js` → sem saída (ou finding + decisão da 3.1 aplicada)

**Runtime:**

- [ ] `node test/lib/test-rule-contrato.js` → `0 failed`, exit 0
- [ ] `node -e "const {describe}=require('./srv/lib/rule-describe');console.log(describe('{\"when\":{\"any\":[]}}').errorPath, '|', describe({when:{field:'eventType',op:'eq',value:'x'}},{locale:'pt'}).summary)"` → `when.any | eventType é igual a 'x'`

**Após concluir:** documentar findings.

---

## ETAPA 4 — Catálogo, CDS, helper único e handlers (Complexidade: Média)

**Arquivos:** `srv/lib/rule-attributes.js`, `srv/service.cds`, `srv/service.js`, `docs/api/openapi/main.v1.json` (gerado).

### 4.1 `rule-attributes.js`

Em `listAttributes` (`:89-95`), acrescentar `personalData: f.personalData === true,` após `values`; reescrever o comentário `:41-43` conforme PLAN §4.3.

### 4.2 `service.cds`

Inserir a function `ruleDslCapabilities` e a action `describeRuleDefinition` (PLAN §4.4) após `dryRunRule`; alterar `dryRunRule.definition` para `LargeString` e acrescentar `explain : Boolean` após `maxEvents` com o comentário do PLAN; acrescentar `explanations : many DryRunExplanation;` em `DryRunResult`; declarar os quatro tipos novos ao lado de `DryRunSample`; acrescentar `personalData : Boolean;` em `RuleAttribute`.

### 4.3 `service.js`

- Import `:56` com o alias (`explain: explainDefinition, dslCapabilities`) e `const { describe } = require('./lib/rule-describe');` na linha seguinte.
- `validarDefinicao` (PLAN §4.5) logo após `chavesDoVocabulario` (`:55`).
- Trocar os cinco blocos `try { compile(…, { knownKeys: chavesDoVocabulario() }) } catch …` (`:907-911`, `:1058-1062`, `:1076-1080`, `:1247-1251`, `:1761-1765`) por `validarDefinicao(req, <definição>)`; em `dryRunRule`, `const predicate = validarDefinicao(req, definition);` substitui a compilação de `:1248` e a linha `:1303` é removida.
- `revertRule`: após `const definition = JSON.parse(target.definition);` (`:1113`), inserir `validarDefinicao(req, definition);`.
- Handlers `ruleDslCapabilities` e `describeRuleDefinition` (PLAN §4.5) após `listRuleAttributes` (`:2894`).
- `dryRunRule`: bloco `explicar`/`explicacoes` (PLAN §4.5) antes dos dois `return`, com `explanations: explicacoes(gatilhos)` e `explanations: explicacoes(matchedRows)`.

### 4.4 OpenAPI

`npm run gen:openapi` → `docs/api/openapi/main.v1.json` regenerado.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "personalData: f.personalData === true" srv/lib/rule-attributes.js` → 1
- [ ] `grep -c "function ruleDslCapabilities" srv/service.cds` → 1; `grep -c "action describeRuleDefinition" srv/service.cds` → 1; `grep -c "definition : LargeString" srv/service.cds` → 2; `grep -c "explain    : Boolean" srv/service.cds` → 1; `grep -c "type RuleDslCapabilities" srv/service.cds` → 1; `grep -c "type RuleDefinitionDescription" srv/service.cds` → 1; `grep -c "type DryRunExplanation" srv/service.cds` → 1; `grep -c "type DryRunExplainedNode" srv/service.cds` → 1; `grep -c "explanations : many DryRunExplanation" srv/service.cds` → 1; `grep -c "personalData : Boolean" srv/service.cds` → 1
- [ ] `grep -c "validarDefinicao(req" srv/service.js` → 6 (as seis portas; a **definição** do helper é `validarDefinicao = (req, …)` e não casa este padrão); `grep -c "knownKeys: chavesDoVocabulario()" srv/service.js` → 4 (helper, `describeRuleDefinition`, `explicacoes` e o `assertValid` de `installContentPack`, que permanece); `grep -c "this.on('ruleDslCapabilities'" srv/service.js` → 1; `grep -c "this.on('describeRuleDefinition'" srv/service.js` → 1; `grep -c "explainDefinition(" srv/service.js` → 1; `grep -c "explanations: explicacoes(" srv/service.js` → 2
- [ ] `npx cds compile srv/ --to json > /dev/null` sem erro; `node --check srv/service.js` sem erro; `node scripts/gen-openapi.js --check` → OK
- [ ] `node test/lib/test-model-coverage.js` → 0 failed (function e action novas com `@requires` em array)

**Runtime:**

- [ ] `node test/integration/test-rule-dsl-service.js` → 0 failed (as portas continuam recusando e publicando como antes)
- [ ] `node test/lib/test-rule-vocabulario.js` → 0 failed (TC-VOC-8, drift de dado pessoal, intacto)

**Após concluir:** documentar findings.

---

## ETAPA 5 — Integração TC-CTD-5/10/11/12/13/14/15 e prova por mutação (Complexidade: Alta)

**Arquivos:** `test/integration/test-rule-contrato-service.js` (novo); leitura de `srv/lib/rule-evaluator.js`, `srv/lib/rule-describe.js`, `srv/lib/rule-attributes.js`, `srv/service.cds`, `srv/service.js` para as mutações.

### 5.1 Suíte

Criar no molde de `test/integration/test-rule-dsl-service.js`: `cds.test(ROOT)` com timeout de boot, `falhaDeBoot`, `srv.tx({ user })` com `cds.User` reais (`Viewer`, `Admin`, como em `test/lib/test-authz.js:76-79`) e `Privileged` só para semear. Cenários do PLAN §5.1: TC-CTD-5 (forma decidida na ETAPA 0.4), TC-CTD-10 (seis portas; as linhas de `publishRule` e `copyRule` são semeadas direto em `cds.db` com a chave inválida para contornar o `before`), TC-CTD-11 (v2 gravada direto em `RuleVersions`; `SELECT max(versionNo)` antes e depois), TC-CTD-12 (`srv.tx({ user, locale: 'pt' })` e `'en'`), TC-CTD-13, TC-CTD-14 (fonte + 3 eventos semeados; `explain:true`/ausente/regra v1) e TC-CTD-15.

### 5.2 Prova por mutação — 9 mutações, M-CTD-1..9, cada uma revertida por hash antes da seguinte

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-CTD-1 | `srv/lib/rule-evaluator.js`: `require('../connectors/normalize')` no topo | TC-CTD-2 |
| M-CTD-2 | `dslCapabilities()`: `treeOperators: [...WHEN_OPS].filter((o) => o !== 'regex')` | TC-CTD-7 |
| M-CTD-3 | `explain()`: substituir `evaluateLeaf(node, flat, {})` por cópia local em que `eq` compara em minúsculas | TC-CTD-9 |
| M-CTD-4 | `explain()`: `entry.value = flat[node.field]` | TC-CTD-14 |
| M-CTD-5 | `rule-describe.js`: remover `add(node.valueField)` de `referencedFields` | TC-CTD-8 |
| M-CTD-6 | `srv/service.js`: remover `validarDefinicao(req, definition)` de `revertRule` | TC-CTD-11 |
| M-CTD-7 | `srv/service.cds`: `dryRunRule.definition` de volta a `String(4000)` | TC-CTD-5 |
| M-CTD-8 | `srv/lib/rule-attributes.js`: remover `personalData` de `listAttributes` | TC-CTD-13 |
| M-CTD-9 | `srv/service.js`: no `before CREATE/UPDATE Rules`, `validarDefinicao` trocado por `compile(ef.definition)` sem `knownKeys` | TC-CTD-10 |

Procedimento por mutação: `sha256sum` do arquivo antes; aplicar; rodar a suíte nomeada; anotar `FAIL: <caso>` e exit ≠ 0; restaurar; `sha256sum` igual ao original. Registrar a tabela de desfechos na seção de findings (`caiu`/`sobreviveu`, exit code) — [testing.md §6.1](../../standards/testing.md). Mutação que sobrevive é finding **crítico** (§10.2 item 7).

**Desfechos medidos em 2026-09-16** — 9 de 9 caíram no caso nomeado, nenhuma sobreviveu, e cada arquivo voltou com o `sha256` de origem conferido:

| Mutação | Arquivo mutado | Caso que caiu | exit | sha revertido |
|---|---|---|---|---|
| M-CTD-1 | `srv/lib/rule-evaluator.js` | TC-CTD-2 | 1 | OK |
| M-CTD-2 | `srv/lib/rule-evaluator.js` | TC-CTD-7 | 1 | OK |
| M-CTD-3 | `srv/lib/rule-evaluator.js` | TC-CTD-9 | 1 | OK |
| M-CTD-4 | `srv/lib/rule-evaluator.js` | TC-CTD-14 | 1 | OK |
| M-CTD-5 | `srv/lib/rule-describe.js` | TC-CTD-8 | 1 | OK |
| M-CTD-6 | `srv/service.js` | TC-CTD-11 | 1 | OK |
| M-CTD-7 | `srv/service.cds` | TC-CTD-5 | 1 | OK |
| M-CTD-8 | `srv/lib/rule-attributes.js` | TC-CTD-13 | 1 | OK |
| M-CTD-9 | `srv/service.js` | TC-CTD-10 | 1 | OK |

Depois da bateria: `grep -rc "MUTACAO M-CTD" srv/` → 0 em todos os arquivos, nenhum `.orig` sobrou, e as duas suítes voltaram a `7 passed, 0 failed`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "TC-CTD-" test/integration/test-rule-contrato-service.js` → ≥ 7; `grep -c "TC-MRA-05" test/integration/test-rule-contrato-service.js` → 1
- [ ] `grep -c "'value' in" test/integration/test-rule-contrato-service.js` → ≥ 1 (a afirmação de ausência de valor existe)
- [ ] `sha256sum` dos cinco arquivos mutados igual ao medido antes da 5.2

**Runtime:**

- [ ] `node test/integration/test-rule-contrato-service.js` → `0 failed`, exit 0
- [ ] `node test/lib/test-rule-contrato.js` → `0 failed`, exit 0
- [ ] Cada M-CTD-1..9 produz exit ≠ 0 com `FAIL: TC-CTD-<n>` do caso nomeado; tabela de desfechos preenchida

**Após concluir:** documentar findings.

---

## ETAPA 6 — Doc de API, coleção de requests, features e ROTEIRO (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`.

- Tabela "Actions e functions" (`:157-176`): linhas de `ruleDslCapabilities` e `describeRuleDefinition`; linha de `dryRunRule` com `definition` `LargeString`, `explain?` e `explanations[]`; linha de `listRuleAttributes` com `personalData`.
- Parágrafo "Validação estrutural na escrita" (`:287`): listar `CREATE/UPDATE de Rules`, `UpsertSimpleRule`, `publishRule`, `revertRule`, `copyRule`, `dryRunRule` e `installContentPack`; frase sobre `revertRule` recusar snapshot com chave fora do vocabulário.
- Subseção nova `#### Capacidades, descrição e diagnóstico` após "Modo agregação" com os três exemplos do PLAN §1.3 (capacidades, descrição pt/en com `errorPath`, dry-run com `explain`).
- `.http`: `GET {{host}}/main/ruleDslCapabilities()`; dois `POST {{host}}/main/describeRuleDefinition` (`Accept-Language: pt` e `en`); um `POST {{host}}/main/dryRunRule` com `"explain": true`.
- Features `:46` ("Regras de negócio, limites e defaults"): uma frase sobre resumo servido e diagnóstico por nó; `:79` ("Planos futuros"): E1 sai, E2/E3 entram com link ao master.
- ROTEIRO: nota `> **✅ E1 (motor agnóstico — contrato e diagnóstico) EXECUTADA E VALIDADA EM RUNTIME — <data>** — par em …` após a última nota da onda do motor (M6 quando presente; senão M5, `:158`), com os números finais.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "ruleDslCapabilities" docs/api/01_Motor_de_Regras.md` → ≥ 2; `grep -c "describeRuleDefinition" docs/api/01_Motor_de_Regras.md` → ≥ 2; `grep -c "Capacidades, descrição e diagnóstico" docs/api/01_Motor_de_Regras.md` → 1; `grep -c "revertRule" docs/api/01_Motor_de_Regras.md` → ≥ 2
- [ ] `grep -c "describeRuleDefinition" docs/api/requests/01_motor_de_regras.http` → 2; `grep -c "ruleDslCapabilities()" docs/api/requests/01_motor_de_regras.http` → 1; `grep -c '"explain": true' docs/api/requests/01_motor_de_regras.http` → 1
- [ ] `grep -c "MOTOR_CONTRATO_E_DIAGNOSTICO" docs/ROTEIRO_IMPLEMENTACAO.md` → ≥ 1; `grep -c "PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER" docs/features/01_Regras_Versoes_Matrizes.md` → ≥ 1
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; o contrato descrito é provado nas ETAPAs 5 e 7.

---

## ETAPA 7 — Validação consolidada, deploy DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução; sonda descartável no molde de `scripts/probe-dryrun-runtime.js` (fora do repo ou, se ficar, com cabeçalho e nome `scripts/probe-contrato-runtime.js`).

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → sem regressão vs baseline; anotar `N suítes, 0 falhas` na tabela de findings
- [ ] `npm run lint` → exit 0; `npm run lint:docs` → exit 0
- [ ] Deploy no DEV conforme `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` (`mbt build` + `cf deploy`), depois `cf restart` do `srv` e do worker; re-extrair credenciais e reabrir o túnel (o deploy rotaciona as credenciais do PG/HANA — memória operacional do runbook)
- [ ] Sonda HTTP com JWT do tenant de teste percorrendo os elos 1, 2, 3, 4, 5 e 7 do PLAN §5.2, com o output real colado na tabela de findings: `treeOperators.length === 15`, `summary` começando por `TODAS(` (pt) e `ALL(` (en), `errorPath === 'when.any'`, 200 para 5.000 caracteres, `explanations[0].nodes` sem `value`, `actorId.personalData === true`
- [ ] Elo 6 no HDI do tenant: `revertRule` para a versão semeada inválida → 400; `SELECT versionNo FROM mav_context_RuleVersions WHERE rule_ID='<id>' ORDER BY versionNo DESC` → maior versão inalterada (nome físico conferido no container antes da sonda)
- [ ] Ambiente indisponível (sem login CF/credencial) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato, output esperado concreto e bloqueador; o par não é arquivado com ela aberta

### Cadeia de observação — executada em 2026-09-16 no HANA real

Sem deploy: a entrega é só de contrato e handler (sem DDL), então a árvore `srv/` + `db/` foi injetada como **overlay** no droplet, no molde de `scripts/probe-dryrun-runtime.js`. Sonda: `scripts/probe-contrato-runtime.js`. Tenant assinado `90ea880a-45db-4c36-a2c9-59634e2e9715`, adapter `hana` conferido pela própria sonda.

```bash
tar -czf /tmp/ctx-ov2.tgz srv/ db/ _i18n/ package.json && base64 -w0 /tmp/ctx-ov2.tgz > /tmp/ctx-ov2.b64
cat /tmp/ctx-ov2.b64 | cf ssh mav-ctx-srv -c "cat > /tmp/ov2.b64 && rm -rf /tmp/ctx-contrato-runtime && mkdir -p /tmp/ctx-contrato-runtime && base64 -d /tmp/ov2.b64 | tar -xzf - -C /tmp/ctx-contrato-runtime"
cat scripts/probe-contrato-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-contrato.js && ln -sfn /home/vcap/app/node_modules /tmp/ctx-contrato-runtime/node_modules && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production OVERLAY_ROOT=/tmp/ctx-contrato-runtime PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-contrato.js"
```

| Elo | Output real observado |
|---|---|
| 1 capacidades | `treeOperators: 15`, `maxNodes: 100`, `maxDepth: 8`, `aggregateMetrics: [count, distinctCount]` |
| 2 descrição | pt: `TODAS(eventType contém 'rolecollection'; NÃO(actorId começa com 'sb-'))` · en: `ALL(eventType contains 'rolecollection'; NOT(actorId starts with 'sb-'))` · `referencedFields: [eventType, actorId]` |
| 3 recusa | `valid=false`, `errorPath=when.any`, `errorDetail="when.any: array vazio"` |
| 4 definição longa | 5.010 caracteres aceitos, `evaluated=10` |
| 5 diagnóstico | 5 eventos com nós; 1º nó `{"path":"when","nodeType":"leaf","field":"eventType","op":"exists","present":true,"result":true}`; nenhum nó com `value`/`actual`; sem `explain`, `explanations=[]` e o mesmo `matched` |
| 6 **SQL bruto** | `revertRule` → 400 `rule_definition_invalid: when.all[0]: 'naoExisteNoVocabulario' não existe no vocabulário avaliável`; `SELECT MAX(VERSIONNO), COUNT(*) FROM MAV_CONTEXT_RULEVERSIONS` → maior `2 → 2`, total `2 → 2` |
| 7 catálogo | 40 atributos, 13 com `personalData: true` (`actorId`, `ip`, `loggedBy`, `onBehalfOf`, …) |
| papéis | Viewer: 200 em `ruleDslCapabilities` e `describeRuleDefinition`; **403** em `dryRunRule` |

Fecho da sonda: `OK — contrato servido, diagnóstico e recusa de revert observados por HTTP no HANA real.` A fixture criada foi removida pelo `finally`, e o overlay apagado do droplet ao fim (`rm -rf /tmp/ctx-contrato-runtime …`). **Nenhuma `DT-VALIDATION-RUNTIME-PENDING` aberta.**

---

## ETAPA 8 — Revisão adversarial da entrega (Complexidade: Média)

**Arquivos:** leitura de tudo que as ETAPAs 2–6 tocaram; escrita só na tabela de findings e, quando a correção for ordinária, no arquivo apontado.

Percorrer, com a suíte verde, as classes do [REVIEW_GUIDE §3](../../process/REVIEW_GUIDE.md) sobre o diff desta entrega: prosa que afirma mais que o código (D1), guarda que só existe em comentário, asserção tautológica (um caso de TC-CTD-9 que compare `explain` com ele mesmo), `grep` de validação que reprova o código certo (D5), consumidor prometido e ausente. Confrontar cada aceite do PLAN §7 com o arquivo:linha da guarda **e** do call site. Registrar cada achado com evidência; corrigir dentro do escopo; o que exigir redecisão segue o master P8.

### Validação da Etapa 8

- [ ] Tabela de findings com ≥ 1 linha `F8-*` (inclusive "nenhum achado" com o comando que o mediu não é aceito: listar as classes percorridas e o que cada uma leu)
- [ ] `npm test` → 0 falhas após as correções ordinárias

**Runtime:** n/a (only static) — a revisão lê; correções re-rodam as validações das etapas de origem.

---

## ETAPA 9 — Sincronização de registries de dívida, nota de fecho e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + `PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`, `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` (só a linha da E1 na §8).

### 9.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: **consumido** ou **removido** — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: comentado com `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha de serventia, ou apagado. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 9.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção **dedicada a este PROMPT** com marco de execução (contagens de teste, mutações, elos da cadeia); se a `DT-CTX-VOCABULARIO-POR-CONECTOR-01` ganhou a parte de diagnóstico (§27 da CONSOLIDADA: "diagnóstico contextual na simulação"), registrar **parcialmente atendida**, com a parte restante (enriquecimento do adaptador) mantida aberta para a E4/E5 — não fechar a DT.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` e `docs/debt/DIVIDAS_PENDENTES.md`: **REMOVER** só o que fechou por inteiro; atualizar contagens.

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] CONSOLIDADA em seção dedicada + linha na PENDENTES, no mesmo ato — DT nasce nos dois registries.

### 9.3 Nota de fecho e arquivamento

- [ ] Nota de fecho em blockquote no `PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` ([PLAN_GUIDE §7](../../process/PLAN_GUIDE.md)): entregue e provado, o que a execução ensinou sobre ESTE PLAN, sucessor (`PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO`, consumindo o anexo `inventario-capacidades.md` §"Portão da E2"). Status → `Executado`.
- [ ] No master, §8: a linha da E1 recebe `✅ executada em <data>` na coluna Resultado; **o master permanece em `docs/work/`** (cobre E2–E5).
- [ ] Mover o par (somente com as 3 portas atravessadas e sem `DT-VALIDATION-RUNTIME-PENDING` ativa):

  ```bash
  mv docs/work/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md docs/work/done/
  mv docs/work/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO\|work/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho por `docs/work/done/<arquivo>.md`; os links do PLAN arquivado ao anexo mudam de `anexos/` para `../anexos/`.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 9

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E1)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -c "MOTOR_CONTRATO_E_DIAGNOSTICO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1
- [ ] `ls docs/work/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → não existe; `ls docs/work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → presentes; `ls docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → presente
- [ ] `grep -rln "work/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO" docs/ | grep -v "/done/"` → 0 links quebrados; `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, working tree, premissa de comprimento, baseline (bloqueador) | Baixa | somente leitura |
| 1 | Inventário SENTINEL × CTX (anexo + README) | Média | `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/` |
| 2 | `evaluateLeaf`, `explain`, `dslCapabilities`, cabeçalho; unit parte A | Média | `srv/lib/rule-evaluator.js`, `test/lib/test-rule-contrato.js` |
| 3 | `rule-describe.js`; unit parte B | Média | `srv/lib/rule-describe.js`, `test/lib/test-rule-contrato.js` |
| 4 | `personalData`, CDS, helper único, handlers, OpenAPI | Média | `srv/lib/rule-attributes.js`, `srv/service.cds`, `srv/service.js`, `docs/api/openapi/main.v1.json` |
| 5 | Integração TC-CTD-5/10..15 + mutações M-CTD-1..9 | Alta | `test/integration/test-rule-contrato-service.js` |
| 6 | Doc de API, coleção, features, ROTEIRO | Baixa | `docs/api/*`, `docs/features/01_*`, `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 7 | Validação consolidada, deploy DEV, cadeia §5.2 | Alta | somente execução |
| 8 | Revisão adversarial | Média | tabela de findings |
| 9 | Sync de registries, nota de fecho, arquivamento (master fica) | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. A ETAPA 1 é independente das 2–6 e pode ser executada em paralelo por outro agente, desde que a ETAPA 0 esteja verde; as demais são sequenciais.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0 | 0 | Info | `srv/service.js` e `srv/service.cds` estão `M` no working tree (ondas de revisão + M6 parcial); `srv/lib/rule-evaluator.js` e `srv/lib/rule-attributes.js` limpos vs `2b533ef`. M6 tem código entregue e só a sessão de tela pendente (`DT-VALIDATION-RUNTIME-PENDING-14`) — nenhuma etapa de código dele em curso nestes arquivos | Nenhum: não há edição concorrente nos blocos desta entrega | Prosseguir com warning; editar só blocos ancorados, relidos no turno (Diretiva 3) |
| F0-len | 0.4 | Info | Premissa de framework medida: `tx.send('dryRunRule', {definition})` com 5.010 caracteres é **recusado em chamada programática** com `code=ASSERT_DATA_TYPE`; a mesma forma curta é aceita. O comprimento de `String(4000)` vale além da borda HTTP | TC-CTD-5 prova pelo `tx.send` e M-CTD-7 é discriminadora | Forma "programático aplica" adotada no TC-CTD-5 |
| F10 | 8 | Média | **Prosa que afirma mais do que se prova** (classe D1): o anexo e a nota do ROTEIRO diziam que "onze" das 14 divergências deliberadas são casos em que o CTX vai além. Contando linha a linha, o defensável são **oito**; das outras seis, cinco são diferença de desenho sem superioridade e uma (atributos avaliados do achado) é capacidade que o produto de referência TEM e o CTX decidiu não ter | Número inflado num documento que a E2 vai consumir como mapa | Corrigido para oito nos dois lugares, com as oito **nomeadas uma a uma** e as seis restantes explicadas |
| F9 | 8 | Info | Resposta de `dryRunRule` com `explain: true` medida no pior caso: árvore de 50 nós × 20 eventos da amostra ≈ **101 KB**; com o teto de 100 nós do dialeto chegaria a ~200 KB | Resposta grande, mas limitada por construção (a amostra é 20 e a árvore 100) e só sob pedido explícito, fora do caminho quente | Nenhuma; `maxEvents` menor reduz a amostra, e o teto já existe. Registrado para quem desenhar a tela na E3 |
| F8 | 8 | Baixa | O diagnóstico refazia `JSON.parse(r.normalized)` para cada evento da amostra, sobre linhas que o dry-run já havia parseado — trabalho repetido e um segundo lugar interpretando o contrato do evento | Sem defeito observável (as linhas da amostra já passaram pelo parse com sucesso), mas duplicação de interpretação | Corrigido: mapa `ID → normalized` montado do `parsed`, consultado pelo diagnóstico; as duas suítes de integração seguem verdes |
| F7 | 8 | Info | TC-CTD-9 compara `explain` com `compile().test` e com `evaluateWhen` — e os três compartilham `evaluateLeaf` por desenho (§3.1). A mutação M-CTD-3 prova que o caso discrimina uma **cópia** da folha, mas ele **não** detectaria uma mudança na própria `evaluateLeaf`, porque os dois lados mudariam juntos | Risco de ler o caso como cobertura da semântica da folha, que ele não é | Nenhuma correção: a semântica da folha é coberta por `TC-DSL-5` (paridade executável contra a suíte da origem) e `TC-F2-1` (vereditos fixos por operador). Registrado para não ser lido como mais do que é |
| F6 | 7 | Média | A suíte completa acusou 3 falhas que as etapas isoladas não viam: (a) e (b) as duas suítes novas fechavam com `Resultado: N passed, M failed`, que **não casa** o `FECHO_RE` do repositório (`scripts/lib/contrato-suite.js`: `caso(s), nenhum falhou.` / `caso(s) falharam.`), e o runner as reprovou como "exit 0 sem linha de fecho"; (c) `test-guardas-do-repo` caiu porque as âncoras de `EXPORT_MAX_WINDOW_DAYS`, `EXPORT_MAX_RUNS_PER_DAY` e `PRESIGNED_TTL_SECONDS` em `docs/runtime/ENVIRONMENT_PARAMS.md` apontavam `srv/service.js:193/195/197` e as leituras desceram para `:230/232/234` com as 37 linhas que a ETAPA 4 inseriu | Suíte completa vermelha; rodar as suítes isoladas não revelaria (a) nem (b) | (a)(b) fecho alinhado ao contrato nas duas suítes; (c) as três âncoras atualizadas. `check-harness`, `check-env-params` e `test-guardas-do-repo` verdes; suíte completa 71 pass / 0 fail |
| F5 | 4 | Média | `TC-VOC-10` (`test/lib/test-rule-vocabulario.js:295-304`) travava o shape da API em cinco chaves com a mensagem "personalData não pode vazar para a API" — era o guardião da decisão OPOSTA, tomada na M2. Publicar a flag (PLAN §3.6) derrubou a suíte, que estava verde no baseline | Teste que a entrega torna falso; sem tratar, a ETAPA 4 fecharia com regressão | Caso reescrito preservando a intenção (shape deliberado, travado, agora com seis chaves), mais duas asserções novas: `personalData` é sempre booleano e a lista publicada é idêntica à declarada no registry. O nome do caso mudou porque "sem vazar a flag" virou falso |
| F4 | 3 | Info | A cobertura de operadores do TC-CTD-8 ficou provada percorrendo `WHEN_OPS` e `OPERATOR_NAMES` do avaliador e chamando `describe` por operador, então os exports auxiliares `OP_TEXT_KEYS` e `_dialect` previstos no PLAN §4.2 **não nasceram**: `module.exports = { describe }`. A decisão conservadora do PLAN R8 foi aplicada antes de o problema existir | `check-exports-sem-consumidor` verde sem exceção declarada | Nenhuma; o PLAN §4.2 previa esta saída |
| F3 | 3 | Baixa | `grep -c "@sap/cds" srv/lib/rule-describe.js` → 1 e não 0: a docstring **declara a ausência** e contém a palavra (classe D5, §6.7). O require real é 0, e a prova executável mostra que o módulo carrega só `rule-evaluator`, `aggregate-matcher` e `i18n-content` | O grep escrito reprovaria o arquivo correto | Trocado por `grep -c "require('@sap/cds')"` na Validação da ETAPA 3 |
| F1 | 0.2 | Baixa | Três contagens de validação deste PROMPT reprovariam o código certo (classe D5, [REVIEW_GUIDE §3](../../process/REVIEW_GUIDE.md)): 0.2d dizia 6 para `knownKeys: chavesDoVocabulario()` quando são 7 (a 7ª é `packs.assertValid` em `:1616`, escopo de pack e erro próprio, fora do helper); a ETAPA 4 dizia 7 para `validarDefinicao(req` quando serão 6 (a definição do helper usa `= (req,` e não casa o padrão) e 3 para `knownKeys` quando serão 4; `copyRule` está em `:1761`, não `:1762` | Validação escrita antes do código reprovaria a implementação correta | Números corrigidos na 0.2d, na Diretiva 10 e na Validação da ETAPA 4; o checklist do PLAN §7 recebeu a mesma correção |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | — | — | — |
