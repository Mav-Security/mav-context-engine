# PROMPT — Afinidade de conector por REGRA: coluna, snapshot, filtro por entrada, guarda de vínculo e campo no app de regras

**Ref:** [PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md](PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência: `srv/lib/classifier.js:352-388` (afinidade da MATRIZ — o filtro por entrada replica a semântica "só pula com os dois lados conhecidos e diferentes"), `srv/lib/rule-definition.js:67-91` (`aggregate` emitido só quando existe — o molde da chave condicional), `srv/service.js:823-887` (validação de enum em `Rules`), `srv/lib/errors.js:254-257,:395-398` (fábricas de erro tipado); contratos: `docs/api/01_Motor_de_Regras.md` §"Afinidade de conector" (`:70-83`) e §"Forma da regra" (`:159-`), `docs/api/00_Contrato_de_Erro.md` §6.
**Pré-requisito:** M5 integrada (`PLAN_CTX_MOTOR_PORTE_REGRAS`, commit `afd2636` de 2026-08-23 — verificar na ETAPA 0). Nenhum PROMPT em curso toca os arquivos desta entrega (o par `COPILOT_OUTRO_AMBIENTE_E_TITULO` vive em `srv/ai-service*` e `srv/lib/ai/`).
**Resultado:** `Rules.connectorType` existe (nullable); `UpsertSimpleRule {connectorType:'AUDITLOG'}` grava e `'XPTO'` → 400 `field_invalid_value`; regra publicada carrega `"connectorType"` na versão e no snapshot da matriz **só quando tem valor** (regra sem tipo publica a string de hoje, byte a byte); uma matriz sem afinidade com uma entrada `AUDITLOG` e uma `CF_EVENTS` avalia só a primeira numa fonte de Audit Log e só a segunda numa fonte CF (`rules=1` no log), e as duas numa fonte de tipo desconhecido; vincular regra `CF_EVENTS` a matriz `AUDITLOG` → 400 `rule_connector_mismatch`; `btp-auditlog-corpus` v1.0.1 sincroniza as 32 regras do DEV para `AUDITLOG` e republica a matriz; o app `ctx-rules` mostra e grava "Fonte de dados". Na retomada, a simulação passou a prever a afinidade do motor e a UI permite escolher uma fonte com histórico e uma janela, consultadas na hora.

**Categoria de criticidade:** CRÍTICO (contrato do snapshot que o motor lê + filtro de elegibilidade do classificador + guarda em máquina de estados da matriz) — a seção `ATALHO DE VALIDAÇÃO PROFUNDA` permanece.

**Status (2026-09-16):** ✅ concluído e arquivado — ETAPAs 0–12 executadas; B1–B8 avaliados pelo operador; opção (a) implementada com seleção de sistema/fonte com histórico, janela sob demanda e afinidade igual à do motor. Três portas verdes e duas DTs encerradas.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões existentes; referências estruturais: filtro de afinidade `srv/lib/classifier.js:352-388`, chave condicional `srv/lib/rule-definition.js:73-75`, validação de enum `srv/service.js:876-885`, fábrica de erro `srv/lib/errors.js:395-398`, `Select` fechado do app `RuleObjectPage.view.xml:253-269` + `_fillSelects` `RuleObjectPage.controller.js:128-142`.
2. **Zero breaking changes** — Regra sem tipo continua avaliada em toda fonte; matriz com afinidade continua sendo pulada como na M5 (TC-PORT-11/12 permanecem verdes); snapshot e versão de regra sem tipo saem **byte a byte** iguais (TC-DSL-12); `UpsertSimpleRule` sem o parâmetro novo funciona como hoje; pack sem `connectorType` por regra instala como hoje.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-09; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, coluna, módulo, função e âncora `arquivo:linha` citada é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de CAP/UI5 fora do padrão já provado no repo: coluna nullable no molde de `RuleMatrices.connectorType` (`db/schema.cds:325`); parâmetro de action no molde de `criticality` em `UpsertSimpleRule` (`srv/service.cds:231`); `Select` + `Item` no molde da criticidade.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa NOVO controla fluxo nesta entrega. O único retorno de lib no caminho novo é `SELECT.one(...)` do `@sap/cds` devolvendo `undefined` sem linha — já usado com `?.connectorType` em `srv/lib/classifier.js:378`; replicar o `?.`. O decisor de linhas afetadas (`affectedRows`, `srv/lib/pack-sync.js`) não é tocado.
8. **Chave condicional, nunca `null` emitido** — `connectorType` entra em `buildDefinition` e em `buildSnapshot` **somente quando tem valor** (`...(rule.connectorType ? {…} : {})`). Emitir `connectorType: null` muda a string de todo snapshot já publicado e o `snapshotHash` de republicações sem mudança real (PLAN P7; M-AFN-1).
9. **Filtro lê o SNAPSHOT, nunca a linha viva** — o tipo é conteúdo (PLAN §3.3): `entry.connectorType`, não `Rules.connectorType`. Ler a linha viva faria uma edição em rascunho mudar a detecção sem publicação (TC-AFN-7).
10. **Na dúvida, avalia** — pular entrada exige os DOIS lados conhecidos e diferentes; fonte sem tipo resolvido avalia todas as entradas. Falso negativo por filtro é o defeito M-AFN-2.
11. **Trim antes de comparar** — `connectorType` é aparado na escrita (regra, action, pack): `' CF_EVENTS '` gravado literalmente deixaria de casar por igualdade em todo consumidor (precedente TC-PORT-19 em `Sources`).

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

A afinidade de conector vive na matriz (`RuleMatrices.connectorType`, M5) e o PLAN a move para a regra: coluna `Rules.connectorType` (conteúdo, `NULL` = qualquer fonte), carregada na versão publicada e no snapshot da matriz e filtrada **por entrada** na carga do job; a afinidade da matriz permanece como escopo grosso opcional e os dois filtros compõem por E. Entra também a guarda `rule_connector_mismatch` (vínculo/publicação com regra e matriz de tipos conhecidos e diferentes), o campo no app `ctx-rules` e o bump do corpus para 1.0.1 como prova do caminho de sync. Premissas fechadas: PLAN §0 (P1–P10); correção de premissa: o pin de `Sources.connectorType` no fecho da 1ª varredura (`scan.js:269-274`) torna o fallback pela coluna válido também no pull — o comentário do classificador está defasado e é corrigido aqui.

Dois repositórios: backend em `mav-context-engine/` (raiz deste arquivo) e o app em `mav-context-engine-shell/apps/ctx-rules/` (caminho a partir da pasta-mãe dos repos). O working tree do backend tem entregas de IA não commitadas (esperado — F1 da ETAPA 0).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-09. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado na main (M5 — afinidade da matriz)

```bash
# 1. Existe em working tree?
grep -n "connectorTypeInformado" srv/lib/classifier.js          # → :332 e :377
# 2. Último commit que tocou o arquivo
git log --oneline -1 -- srv/lib/classifier.js                     # → afd2636 (ou posterior)
# 3. Working tree diverge de HEAD?
git diff HEAD -- srv/lib/classifier.js db/schema.cds srv/lib/matrices.js srv/lib/rule-definition.js srv/lib/content-packs.js srv/lib/pack-sync.js srv/service.js srv/service.cds | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
# 4. O trecho específico está commitado?
git blame -L376,381 srv/lib/classifier.js                         # → afd26360, nunca 00000000
```

- Se (1) não casa: **ABORTAR** — a premissa do PLAN caiu.
- Se (3) diverge nos arquivos DESTA entrega OU (4) mostra `00000000`: pré-requisito ausente na main — registrar `DT-GIT-PREREQ-AFINIDADE` (Alta) em findings e **prosseguir com warning** (o working tree do repo carrega entregas de IA não commitadas em outros arquivos — `git status --porcelain` medido em 2026-09-09: 26 entradas, nenhuma nos arquivos desta entrega; registrar como F1 se a lista mudou).

### 0.2 Ancoragem no alvo — cada recurso citado

- [x] `grep -n "^entity Rules\|^entity RuleMatrices\|^entity MatrixRules\|^entity MatrixVersions\|^entity RuleVersions" db/schema.cds` → `:237,:285,:350,:368,:417`.
- [x] `grep -c "connectorType" db/schema.cds` → só `Sources` (`:197`) e `RuleMatrices` (`:325`) + comentários — **nenhuma** em `Rules` (é a coluna nova).
- [x] `grep -n "action UpsertSimpleRule" srv/service.cds` → `:221`; `grep -n "connectorType" srv/service.cds` → nenhuma dentro de `UpsertSimpleRule` (`:221-235`).
- [x] `grep -n "^function buildDefinition\|notify: rule.notify" srv/lib/rule-definition.js` → `:67,:78,:88`; `grep -c "connectorType" srv/lib/rule-definition.js` → 0.
- [x] `grep -n "^function buildSnapshot\|cooldownMinutes: Number" srv/lib/matrices.js` → `:49,:68`; `grep -c "connectorType" srv/lib/matrices.js` → 0.
- [x] `grep -n "async function loadEligibleMatrices\|publicadas.some\|const predicate = compilePinned\|PUSH apenas\|connectorType = null" srv/lib/classifier.js` → `:332,:376,:485,:364,:515`.
- [x] `grep -n "function recusaConteudoManaged\|this.before(\['CREATE', 'UPDATE'\], Rules\|this.on('UpsertSimpleRule'\|this.on('copyRule'\|this.before(\['CREATE', 'UPDATE', 'DELETE'\], MatrixRules\|this.on('publishMatrix'\|this.on('rollbackMatrix'\|this.on('installContentPack'\|const conteudo = {" srv/service.js` → `:814,:823,:941,:1559,:1825,:1877,:1988,:1432,:1462`.
- [x] `grep -n "const CONTENT_FIELDS\|^function assertValid\|knownConnectorTypes()\|^function contentOf\|^function syncPlan" srv/lib/content-packs.js` → `:196,:120,:136,:209,:238`.
- [x] `grep -n "columns('ID', 'name', 'ruleKey', 'criticality'\|columns('ID', 'name', 'ruleKey', 'origin'" srv/lib/pack-sync.js` → `:168,:448`; `grep -n "^function knownConnectorTypes" srv/lib/system-types.js` → `:116`.
- [x] `grep -n "set({ connectorType })" srv/connectors/scan.js` → `:273` (o pin — PLAN §0.1); `grep -n "deps.classify(db" srv/connectors/watchdog.js srv/connectors/ingest.js srv/connectors/archive.js` → 3 call sites sem `connectorType`.
- [x] `grep -n "rule_pack_content_immutable\|field_invalid_value" srv/lib/errors.js` → `:69,:49` (mapa `MESSAGES`) e `:397,:256` (fábricas); `grep -c "rule_connector_mismatch" srv/lib/errors.js _i18n/messages.properties docs/api/00_Contrato_de_Erro.md` → 0 em todos (é o código novo).
- [x] `grep -n '"version"' srv/packs/btp-auditlog-corpus.v1.json | head -1` → `"1.0.0"`; `grep -c '"connectorType"' srv/packs/btp-auditlog-corpus.v1.json` → 1 (só o cabeçalho).
- [x] `grep -n "TC-DSL-12" test/lib/test-rule-dsl.js` → `:352,:354`; `grep -n "TC-PORT-11\b\|TC-PORT-12" test/lib/test-pack-corpus.js` → presentes; `ls test/integration/test-rule-affinity.js` → **não existe**.
- [x] Shell (a partir da pasta-mãe): `grep -n "selCriticality" mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` → `:253,:260`; `grep -n "_fillSelects: function" …/controller/RuleObjectPage.controller.js` → `:128`; `grep -n "selNewCriticality" …/view/fragments/CreateRuleDialog.fragment.xml` → `:78,:79`; `grep -n "var mParams = {" …/controller/RuleObjectPage.controller.js` → `:457,:601`; `grep -n 'backend.call("UpsertSimpleRule"' …/controller/RulesList.controller.js` → `:403`; `grep -rn "connectorType\|listSystemTypes" …/controller …/model` → 0.
- [x] `npx cds compile db/ --to sql | grep -n "CREATE TABLE mav_context_Rules (\|CREATE TABLE mav_context_RuleMatrices ("` → as duas tabelas (nomes exatos para as validações seguintes).
- [x] Baseline da suíte: `npm test` → anotar `N suítes / pass / fail` na tabela de findings **antes** de qualquer edição.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Coluna, parâmetro da action e erro tipado (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/service.cds`, `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

### 1.1 `db/schema.cds` — `Rules.connectorType`

Inserir em `entity Rules` (`:237-266`), logo após `criticality` (`:251`), a coluna e o comentário do PLAN §2 (texto integral do bloco `cds` de lá — o comentário sobrevive ao PLAN).

### 1.2 `srv/service.cds` — `UpsertSimpleRule`

Acrescentar o parâmetro após `criticality` (`:231`):

```cds
    criticality     : String(10),
    // Afinidade de conector (conteúdo). Vazio/ausente = não altera; limpar é
    // `PATCH Rules {connectorType: null}` — a action descarta null (service.js).
    connectorType   : String(30),
```

### 1.3 `srv/lib/errors.js` — `rule_connector_mismatch`

No mapa `MESSAGES` (ao lado de `rule_pack_content_immutable`, `:69`):

```js
  rule_connector_mismatch: "Rule '{name}' is written for connector '{ruleType}' but matrix '{matrix}' is scoped to '{matrixType}': it would never be evaluated there.",
```

Fábrica (ao lado de `rulePackContentImmutable`, `:395-398`), exportada no `module.exports`:

```js
/** 400 — regra tipada vinculada/publicada em matriz de outro tipo (PLAN P6). */
function ruleConnectorMismatch(name, ruleType, matrix, matrixType) {
  return buildError('rule_connector_mismatch', 400, { name, ruleType, matrix, matrixType });
}
```

### 1.4 Bundles e contrato

- `_i18n/messages.properties` e `messages_en.properties`: `rule_connector_mismatch=` com o texto em inglês acima; `messages_pt.properties`: `rule_connector_mismatch=A regra '{name}' é escrita para o conector '{ruleType}', mas a matriz '{matrix}' está restrita a '{matrixType}': ela nunca seria avaliada ali.`
- `docs/api/00_Contrato_de_Erro.md` §6, tabela dos códigos `400`: linha `| \`rule_connector_mismatch\` | Vínculo (`MatrixRules`) ou publicação (`publishMatrix`/`rollbackMatrix`) com regra e matriz de conectores conhecidos e diferentes — a regra nunca seria avaliada | 400 | \`{name}\`, \`{ruleType}\`, \`{matrix}\`, \`{matrixType}\` |` — no formato das linhas vizinhas (`:172,:189`).

### Validação da Etapa 1

**Estática:**

- [x] `npx cds compile db/ --to sql | sed -n '/CREATE TABLE mav_context_Rules (/,/);/p' | grep -c connectorType` → 1
- [x] `grep -n "connectorType" srv/service.cds` → dentro de `UpsertSimpleRule`
- [x] `grep -c "rule_connector_mismatch" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties docs/api/00_Contrato_de_Erro.md` → 2 (errors: mapa + fábrica), 1, 1, 1, 1
- [x] `npm run build` → `[check-build] OK` (o CSN com a coluna viaja no `resources.tgz`); `node test/lib/test-error-contract-sync.js` → falha **esperada** nesta etapa por "chave sem call site" — o call site chega na ETAPA 4 (anotar em findings; a suíte volta verde na ETAPA 4)
- [x] `node test/lib/test-messages.js` → 0 fail (paridade `MESSAGES` ↔ bundles)

**Runtime:** n/a (only static) — coluna e código de erro sem consumidor até as ETAPAs 3 e 4.

---

## ETAPA 2 — Versão da regra e snapshot da matriz carregam o tipo (Complexidade: Baixa)

**Arquivos:** `srv/lib/rule-definition.js`, `srv/lib/matrices.js`, `srv/lib/pack-sync.js`

### 2.1 `srv/lib/rule-definition.js` — chave condicional nas duas formas

```js
// ANTES (:76-79) — forma árvore; idem em :86-89 (forma v1)
      criticality: rule.criticality,
      cooldownMinutes: rule.cooldownMinutes,
      notify: rule.notify,
      sources: sourceIds,
// DEPOIS — nas DUAS formas, entre `notify` e `sources`
      notify: rule.notify,
      // Afinidade de conector é CONTEÚDO e viaja na versão. Só quando presente:
      // regra sem tipo publica a MESMA string de sempre (TC-DSL-12 — o hash das
      // republicações sem mudança real não pode mudar por causa de uma chave nova).
      ...(rule.connectorType ? { connectorType: rule.connectorType } : {}),
      sources: sourceIds,
```

Atualizar o bloco de contratos do cabeçalho do arquivo (`:11-27`): shape v1 e árvore ganham `connectorType?` entre `notify` e `sources`, "só quando presente".

### 2.2 `srv/lib/matrices.js` — entrada do snapshot

```js
// DEPOIS (:60-69) — logo após `cooldownMinutes`
      cooldownMinutes: Number(rule.cooldownMinutes ?? 60),
      // Só quando presente (PLAN P7): snapshot de regra sem tipo é byte a byte o de hoje.
      ...(rule.connectorType ? { connectorType: rule.connectorType } : {}),
```

Atualizar o JSDoc de `buildSnapshot` (`:44-45`): `rulesById` passa a trazer `connectorType`.

### 2.3 `srv/lib/pack-sync.js:168` — o SELECT de `publishMatrixVersion`

```js
// ANTES
        .columns('ID', 'name', 'ruleKey', 'criticality', 'cooldownMinutes', 'notify', 'currentVersionNo')
// DEPOIS
        .columns('ID', 'name', 'ruleKey', 'criticality', 'cooldownMinutes', 'notify', 'currentVersionNo', 'connectorType')
```

`publishMatrixVersion` é o ponto único de publicação de matriz (`publishMatrix`, `rollbackMatrix`, `ensureManagedMatrix` e o sync passam por ele) — confirmar por `grep -n "publishMatrixVersion(" srv/service.js srv/lib/pack-sync.js` e **não** duplicar o SELECT em outro lugar.

### Validação da Etapa 2

**Estática:**

- [x] `grep -c "rule.connectorType ? { connectorType" srv/lib/rule-definition.js srv/lib/matrices.js` → 2 e 1
- [x] `grep -n "'connectorType'" srv/lib/pack-sync.js` → `:168`
- [x] `node --check srv/lib/rule-definition.js srv/lib/matrices.js srv/lib/pack-sync.js` sem erro

**Runtime:**

- [x] `node test/lib/test-rule-dsl.js` → 0 fail (TC-DSL-12 e 12b: a string de regra sem tipo **não** mudou); `node test/lib/test-matrices.js` → 0 fail
- [x] Smoke descartável (node): `buildDefinition({field:'eventType',operator:'EQ',value:'x',criticality:'LOW',cooldownMinutes:60,notify:true,connectorType:'AUDITLOG'})` → JSON com a chave **entre** `notify` e `sources`; o mesmo objeto sem `connectorType` → sem a chave

---

## ETAPA 3 — Classificador: tipo resolvido uma vez, filtro por entrada, comentário corrigido (Complexidade: Média)

**Arquivos:** `srv/lib/classifier.js`, `srv/connectors/watchdog.js`

### 3.1 Resolução única do tipo (`loadEligibleMatrices`, `:352-388`)

Substituir o bloco `:375-388` pelo trecho do PLAN §4.3 (primeira metade): `tipoDaFonte` é resolvido **sempre** que há matriz publicada — parâmetro, senão coluna (1 SELECT), senão `null`; o filtro de matriz continua `if (tipoDaFonte && publicadas.some((m) => m.connectorType))` com o mesmo `filter`/log/early-return de hoje.

### 3.2 Filtro por entrada (laço `:475-488`)

Antes da linha `const predicate = compilePinned(...)` (`:485`), inserir o `continue` do PLAN §4.3 (segunda metade) com o comentário; contar em `puladasPorTipo` (variável da função). Emitir `logger.debug` por matriz quando `puladasPorTipo > 0`: `[classifier] matriz <nome>: <N> entrada(s) puladas na fonte <id>: afinidade ≠ <tipoDaFonte>`; devolver a contagem na saída de `loadEligibleMatrices` (campo `skippedByType` no objeto de cada matriz) e somá-la em `stats.skippedByType` em `classifyPending` (`:533-534`), acrescentando `skippedByType=` na linha de log de fecho do `scan.js:301-303` ao lado de `matched`.

### 3.3 Comentários (PLAN §0.1)

Reescrever `:363-371` e `:511-515` na voz do que É: o tipo vem do parâmetro (scan) ou da coluna — preenchida pelo produto no push (F4b) e **gravada no fecho da 1ª varredura no pull** (`scan.js:269-274`); ausente nos dois = desconhecido = avaliado. Sem "era assim".

### 3.4 `srv/connectors/watchdog.js` — passar a coluna

No `SELECT` das fontes (`:191-193`) acrescentar `'connectorType'`; na chamada `classify(...)` do sintético passar `connectorType: source.connectorType ?? null` (localizar a chamada por `grep -n "classify(db" srv/connectors/watchdog.js`). `ingest.js:115` e `archive.js:449` ficam como estão (a coluna serve de fallback — PLAN P5).

### Validação da Etapa 3

**Estática:**

- [x] `grep -n "puladasPorTipo\|skippedByType" srv/lib/classifier.js` → declaração, incremento, saída (guarda **e** call site); `grep -n "skippedByType" srv/connectors/scan.js` → linha de log
- [x] `grep -c "PUSH apenas" srv/lib/classifier.js` → 0
- [x] `grep -n "connectorType" srv/connectors/watchdog.js` → no SELECT e na chamada de `classify`
- [x] `node --check srv/lib/classifier.js srv/connectors/watchdog.js srv/connectors/scan.js` sem erro

**Runtime:**

- [x] `node test/integration/test-classifier.js` → 0 fail (TC-M10/M10b intocados); `node test/lib/test-pack-corpus.js` → 0 fail (TC-PORT-11/12: o filtro de matriz continua igual); `node test/lib/test-watchdog.js` → 0 fail

---

## ETAPA 4 — Service: validação, `copyRule`, guarda de vínculo, install (Complexidade: Média)

**Arquivos:** `srv/service.js`

### 4.1 `before CREATE/UPDATE Rules` (`:823-887`)

No laço por entrada, após a validação de `origin` (`:883-885`):

```js
      // Afinidade de conector (PLAN P1/P9): aparada; vazia vira NULL; valor fora
      // do catálogo de tipos de sistema é recusado nomeando os aceitos.
      if (entrada.connectorType !== undefined) {
        const aparado = entrada.connectorType === null ? null : String(entrada.connectorType).trim();
        entrada.connectorType = aparado || null;
        if (entrada.connectorType !== null) {
          const conhecidos = systemTypes.knownConnectorTypes();
          if (!conhecidos.includes(entrada.connectorType)) {
            return req.reject(fieldInvalidValue('connectorType', entrada.connectorType, conhecidos));
          }
        }
      }
```

`systemTypes` = `require('./lib/system-types')` — confirmar se já está importado em `service.js` (`grep -n "system-types" srv/service.js`); se não, importar no bloco de requires. Como `entradasDe(req)` devolve as entradas do próprio `req.data`, a atribuição do valor aparado persiste (confirmar por leitura de `entradasDe`; se devolver cópias, gravar de volta em `req.data`).

### 4.2 `UpsertSimpleRule` (`:941-982`)

Após a validação de `criticality` (`:948-950`): mesmo bloco de aparar + validar sobre `payload.connectorType` (o `payload` já descartou `null`/`undefined`; `''` vira ausência — `delete payload.connectorType`). O INSERT/UPDATE existentes passam o campo sem outra mudança; `recusaConteudoManaged` cobre por `CONTENT_FIELDS` (ETAPA 5).

### 4.3 `copyRule` (`:1574-1602`)

Acrescentar `connectorType: rule.connectorType ?? null,` ao INSERT da cópia (após `notify`).

### 4.4 Guarda `rule_connector_mismatch` (PLAN P6)

Função local `assertConnectorCompatible(tx, matrixId, ruleIds)`: lê `RuleMatrices.connectorType` e `Rules.ID,name,connectorType` dos ids; para cada regra com tipo **e** matriz com tipo diferentes → `req.reject(ruleConnectorMismatch(rule.name, rule.connectorType, matrix.name, matrix.connectorType))`. Call sites:

- `before CREATE MatrixRules` (`:1825-1835`): após a guarda de composição gerenciada, para cada entrada `{matrix_ID, rule_ID}`.
- `publishMatrix` (`:1877`) e `rollbackMatrix` (`:1988`): antes de chamar `publishMatrixVersion`, com os `rule_ID` dos vínculos que vão para o snapshot (no rollback, os da versão alvo).

Importar `ruleConnectorMismatch` de `./lib/errors`.

### 4.5 `installContentPack` (`:1462-1497`)

No objeto `conteudo` (`:1462-1479`) e no INSERT (`:1481-1497`): `connectorType: (rule.connectorType ?? pack.connectorType ?? null)` — aparado. O snapshot v1 (`buildDefinition(conteudo)`) passa a carregar a chave quando há valor.

### Validação da Etapa 4

**Estática:**

- [x] `grep -n "fieldInvalidValue('connectorType'" srv/service.js` → 2 (before de `Rules` **e** `UpsertSimpleRule`)
- [x] `grep -n "assertConnectorCompatible" srv/service.js` → definição + 3 call sites (`MatrixRules`, `publishMatrix`, `rollbackMatrix`)
- [x] `grep -n "ruleConnectorMismatch" srv/service.js srv/lib/errors.js` → import, uso, fábrica, export
- [x] `grep -n "connectorType: rule.connectorType" srv/service.js` → `copyRule` **e** install
- [x] `node --check srv/service.js`; `npx cds compile srv/ --to json > /dev/null` sem erro

**Runtime:**

- [x] `node test/lib/test-error-contract-sync.js` → 0 fail (a chave nova tem doc **e** call site)
- [x] `node test/integration/test-rule-motor.js` → 0 fail (retrocompat: regras sem tipo, install do baseline)

---

## ETAPA 5 — Packs: tipo por regra, conteúdo managed, sync com default, bump do corpus (Complexidade: Média)

**Arquivos:** `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `srv/packs/btp-auditlog-corpus.v1.json`

### 5.1 `assertValid` por regra (`:143-180`)

Após a validação de `ruleKey` (`:151-153`), inserir o bloco do PLAN §4.5 (tipo conhecido; tipo ≠ cabeçalho tipado → recusa). Aparar antes de comparar.

### 5.2 `CONTENT_FIELDS` e o default do cabeçalho

```js
// :196
const CONTENT_FIELDS = ['field', 'operator', 'value', 'criticality', 'definition', 'connectorType'];
```

`contentOf(rule, pack)` ganha o pack: o valor efetivo de `connectorType` é `rule.connectorType ?? pack?.connectorType ?? null` (aparado). `syncPlan` passa `catalogPack` nas chamadas de `contentOf(wanted, catalogPack)` (`:271`) — e **não** para `contentOf(current)` (linha do banco já carrega o valor efetivo). Atualizar o comentário de `CONTENT_FIELDS` (`:188-195`): "campo novo entra aqui **ou** vira estado do cliente".

### 5.3 `pack-sync.js`

- SELECT das instaladas (`:448`): acrescentar `'connectorType'` (sem ele, `contentOf(current)` não vê o valor e o diff falso-positiva a cada tick — M-AFN-4).
- INSERT do `toCreate` (`:470-487`): `connectorType: rule.connectorType?.trim() ?? catalogPack.connectorType ?? null` (após `notify`).
- `ensureManagedMatrix`: **inalterado** (PLAN P2).

### 5.4 Corpus 1.0.1

`srv/packs/btp-auditlog-corpus.v1.json`: `"version": "1.0.1"`. Nenhuma regra muda — o default do cabeçalho passa a ser gravado por regra pelo sync (`toUpdate` de 32).

### Validação da Etapa 5

**Estática:**

- [x] `grep -n "'connectorType'" srv/lib/content-packs.js` → em `CONTENT_FIELDS` e na validação por regra
- [x] `grep -n "contentOf(wanted, catalogPack)\|contentOf(current)" srv/lib/content-packs.js` → os dois call sites
- [x] `grep -n "connectorType" srv/lib/pack-sync.js` → `:168` (ETAPA 2), SELECT `:448`, INSERT do `toCreate`
- [x] `grep -n '"version": "1.0.1"' srv/packs/btp-auditlog-corpus.v1.json` → 1
- [x] `node --check srv/lib/content-packs.js srv/lib/pack-sync.js`

**Runtime:**

- [x] `node test/lib/test-pack-sync.js` → 0 fail; `node test/lib/test-pack-corpus.js` → 0 fail (TC-PORT-1 não olha `version`; TC-PORT-5 continua)
- [x] Smoke descartável (`syncPlan` puro): corpus 1.0.1 × 32 instaladas com `connectorType: null` → `toUpdate.length === 32`; as mesmas com `'AUDITLOG'` → `toUpdate.length === 0` (o discriminador de M-AFN-4)

---

## ETAPA 6 — Bateria discriminadora TC-AFN-1..12 + mutações (Complexidade: Média)

**Arquivos:** `test/integration/test-rule-affinity.js` (**novo**), `test/lib/test-rule-dsl.js`, `test/lib/test-matrices.js`, `test/lib/test-pack-corpus.js`

Escrever `test-rule-affinity.js` no molde de `test/lib/test-pack-corpus.js` (`cds.test`, contrato 0/42/FAIL, helpers `check`/`rejects`, fonte de teste com `connectorType` na coluna e chamada de `classifyPending` com parâmetro — `:490-560` de lá) cobrindo **TC-AFN-1, 4, 5, 6, 7, 8, 9, 10, 11, 12** da tabela §5.1 do PLAN, com os valores esperados de lá. TC-AFN-2 entra em `test-rule-dsl.js` ao lado de TC-DSL-12; TC-AFN-3 em `test-matrices.js`; em `test-pack-corpus.js`, TC-PORT-5 passa a conferir `RULES.connectorType = 'AUDITLOG'` nas 32 após o install. Registrar o novo arquivo no runner se ele usa lista explícita (`grep -n "test-pack-corpus" scripts/run-all-tests.js` → copiar o padrão).

| # | Mutação (reverter após cada, conferindo por hash) | Caso que TEM de falhar | Resultado real |
|---|---|---|---|
| M-AFN-1 | `rule-definition.js`: emitir `connectorType: rule.connectorType ?? null` (chave sempre) | TC-DSL-12 / TC-AFN-2 | exit 1 — acusou `TC-DSL-12`, `TC-AFN-2`, `TC-DSL-12b` |
| M-AFN-2 | `classifier.js`: remover o `continue` do filtro por entrada | TC-AFN-4 | exit 1 — acusou `TC-AFN-4`, `TC-AFN-4b`, `TC-AFN-5` |
| M-AFN-3 | `service.js`: desligar o call site de `assertConnectorCompatible` em `MatrixRules` | TC-AFN-8 | exit 1 — acusou `TC-AFN-8` |
| M-AFN-4 | `content-packs.js`: `contentOf(wanted)` sem resolver o default do cabeçalho | TC-F5-4d (2ª passada deixa de ser no-op) | exit 1 — acusou `TC-F5-4d` |
| M-AFN-5 | `classifier.js`: ler `Rules.connectorType` vivo em vez de `entry.connectorType` | TC-AFN-7 | exit 1 — acusou `TC-AFN-7` |
| M-AFN-6 | `service.js`: `revertRule` volta a não espelhar `connectorType` na linha (o defeito F5) | TC-AFN-13 / 13b | exit 1 — acusou `TC-AFN-13`, `TC-AFN-13b` |
| M-AFN-7 | `pack-sync.js`: `publish` com `SELECT` de colunas explícitas, sem `connectorType` | TC-AFN-14 | exit 1 — acusou `TC-AFN-14` |
| M-AFN-8 | `classifier.js`: somar `skippedByType` sobre o RETORNO de `loadEligibleMatrices` | TC-AFN-15 | exit 1 — acusou `TC-AFN-15` (`delta=0`) |
| M-AFN-9 | `pack-sync.js`: `SELECT` do sync sem `definition` | TC-F5-5b | exit 1 — acusou `TC-F5-5b` |
| M-AFN-10 | `matrices.js`: snapshot lê o tipo da LINHA VIVA em vez da versão congelada | TC-AFN-3b | exit 1 — acusou `TC-AFN-3`, `TC-AFN-3b` |
| M-AFN-11 | `service.js`: desligar `assertDeepBindingsCompatible` (endereço deep) | TC-AFN-8c/8d/8e | exit 1 — acusou os três |
| M-AFN-12 | `service.js`: `normalizeMatrixConnectorType` volta a não aparar nem conferir | TC-AFN-8f | exit 1 — acusou `TC-AFN-8f` |
| M-UI-1 | `RuleObjectPage.controller.js`: `_differsFromPublished` sem `connectorType` | TC-RUL-AFN-1 | exit 1 — acusou `TC-RUL-AFN-1` |
| M-UI-2 | `RuleObjectPage.controller.js`: resumo sem o ramo de fonte ausente | TC-RUL-AFN-3 / 4 (b) | exit 1 — acusou `TC-RUL-AFN-3`, `TC-RUL-AFN-4` |
| M-UI-3 | `RuleObjectPage.controller.js`: a matriz desatualizada deixa de vencer o "sem fonte" | TC-RUL-AFN-4 (c) | exit 1 — acusou `TC-RUL-AFN-4` |
| M-UI-4 | `RuleObjectPage.controller.js`: o diagnóstico volta a olhar o tipo da LINHA viva | TC-RUL-AFN-4 (a, b) | exit 1 — acusou `TC-RUL-AFN-4` |
| M-UI-5 | `RuleObjectPage.controller.js`: a fonte sem tipo deixa de produzir o terceiro estado ("não sei") | TC-RUL-AFN-4 (d) | exit 1 — acusou `TC-RUL-AFN-4` |

Hash: `sha1sum <arquivo>` antes da mutação e após o revert — iguais nas 12.

As mutações M-AFN-8..12 nasceram da **revisão adversarial multi-lente** rodada sobre a
própria entrega (7 lentes × 2 verificadores por achado; 24 achados não-triviais, 17
confirmados por unanimidade, 5 deles a mesma causa). O que elas guardam está na tabela
de findings, F12–F19.

### Validação da Etapa 6

**Estática:**

- [x] `grep -c "TC-AFN-" test/integration/test-rule-affinity.js test/lib/test-rule-dsl.js test/lib/test-matrices.js` → ≥10, ≥1, ≥1

**Runtime:**

- [x] `node test/integration/test-rule-affinity.js` → `N passed, 0 failed`, exit 0
- [x] Cada mutação M-AFN-1..12 → exit 1 apontando o caso esperado; arquivo restaurado byte a byte (hash igual)

---

## ETAPA 7 — App `ctx-rules`: campo "Fonte de dados" (Complexidade: Média)

**Arquivos (a partir da pasta-mãe dos repos):** `mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `view/RulesList.view.xml`, `controller/RuleObjectPage.controller.js`, `controller/RulesList.controller.js`, `model/formatter.js`, `i18n/i18n.properties`, `i18n/i18n_en.properties`, `i18n/i18n_pt.properties` (confirmar os bundles existentes por `ls i18n/`), `dist/` do app

### 7.1 View — object page

Após o bloco da criticidade (`:253-269`), inserir `Label`+`HBox` idênticos com `Select id="selConnectorType" selectedKey="{rule>/connectorType}" enabled="{page>/canEditContent}" forceSelection="false"` e botão de ajuda com `CustomData key="help" value="connectorType"`.

### 7.2 Fragment — diálogo de criação

Após `selNewCriticality` (`:78-79`): `Label` + `<Select id="selNewConnectorType" selectedKey="{new>/connectorType}" forceSelection="false" />`.

### 7.3 Lista

Coluna `colConnectorType` (largura 9%, `minScreenWidth="Desktop" demandPopin="true"`, `sortKey` `connectorType`) após `colCriticality` (`RulesList.view.xml:218-221`), célula com `formatter.connectorTypeText`.

### 7.4 Controllers e formatter

- `RuleObjectPage.controller.js` `_fillSelects` (`:128-142`): preencher `selConnectorType` com item vazio (`key ""`, texto `i18n connectorType_ANY`) + 1 item por `connectorType` distinto de `backend.call`/`callFunction("listSystemTypes")` (confirmar o helper de function em `model/backend.js` — `grep -n "callFunction\|call: function" model/backend.js`; se só existe `call` para actions, replicar o padrão do `ctx-onboarding/webapp/service/Api.js` `callFunction`), texto `<connectorType> — <name da fonte>` (+ sufixo `i18n connectorType_planned` quando `availability !== 'available'`). Carregar uma vez; falha da function → só o item vazio + `showError` (nunca travar a tela).
- `_apply` (`:176-199`): `r.connectorType` chega da entidade; `r._connectorTypeText = formatter.connectorTypeText(oBundle, r.connectorType)`.
- Payload do salvar (`:457-467`): `if (oRule.connectorType) mParams.connectorType = oRule.connectorType;` e, quando o campo foi **limpo** numa regra que tinha valor (`oOriginal.connectorType && !oRule.connectorType`), enviar `backend.patch("Rules(" + ID + ")", { connectorType: null })` antes do `UpsertSimpleRule` (a action descarta `null` — Diretiva do PLAN §4.4).
- `RulesList.controller.js`: modelo `new` ganha `connectorType: ""` (`:321`), `_fillSelects` equivalente para `selNewConnectorType`, payload (`:403-413`) envia `connectorType` só quando preenchido; coluna da lista.
- `model/formatter.js`: `connectorTypeText(oBundle, sType)` → `sType || oBundle.getText("connectorType_ANY")`.

### 7.5 i18n (nos 3 bundles, com paridade)

`lblConnectorType=Fonte de dados` / `Data source`; `colConnectorType=Fonte` / `Source`; `connectorType_ANY=Qualquer fonte` / `Any source`; `connectorType_planned=(leitor planejado)` / `(reader planned)`; `help_connectorType=A regra só é avaliada em fontes deste tipo. Vazio = qualquer fonte.` / `The rule is only evaluated on sources of this type. Empty = any source.` (chave de ajuda no padrão das existentes — `grep -n "^help_criticality\|^help\." i18n/i18n.properties`).

### 7.6 Build

Rebuild do `dist/` do app pelo comando do shell (`npm run build` na raiz do shell ou o script por app — `grep -n "\"build" mav-context-engine-shell/package.json`); `dist/` é o que é servido.

### Validação da Etapa 7

**Estática:**

- [x] `grep -n "selConnectorType" view/RuleObjectPage.view.xml view/fragments/CreateRuleDialog.fragment.xml` → 1 + 1 (`selNewConnectorType`)
- [x] `grep -c "lblConnectorType\|colConnectorType\|connectorType_ANY\|connectorType_planned\|help_connectorType" i18n/i18n.properties i18n/i18n_en.properties i18n/i18n_pt.properties` → 5 em cada
- [x] `grep -nE '\{=.*\b(and|or|not)\b' view/*.xml view/fragments/*.xml` → 0
- [x] `grep -n "connectorType" controller/RuleObjectPage.controller.js controller/RulesList.controller.js model/formatter.js` → `_fillSelects`, `_apply`, payload, formatter
- [x] guardas do shell: `node tools/check-view-integrity.js` (ou o lint equivalente listado em `package.json` — `grep -n "check-" mav-context-engine-shell/package.json`) → exit 0; `ls -la apps/ctx-rules/dist/` mais novo que os fontes

**Runtime:**

- [x] Smoke manual após o deploy (ETAPA 9, elo 6): criar regra pelo diálogo com "Fonte de dados = AUDITLOG" → `GET /main/Rules(<id>)` devolve `connectorType: 'AUDITLOG'`; object page de regra de pack mostra o campo desabilitado

---

## ETAPA 8 — Docs de API, coleção de requests, features (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/api/openapi/` (gerado), `docs/INDEX.md` (gerado)

- `01_Motor_de_Regras.md` §"Afinidade de conector" (`:70-83`): reescrever na voz do que É — a afinidade canônica é da **regra** (`Rules.connectorType`, conteúdo, `NULL` = qualquer fonte; viaja na versão e no snapshot; filtro por entrada, "só pula com os dois lados conhecidos e diferentes"; tipo da fonte = parâmetro do scan → coluna → desconhecido); a afinidade da matriz é escopo grosso opcional e os dois compõem por E; `rule_connector_mismatch` na escrita; convenção `ruleKey` `<detecção>.<conector>`; pack: tipo por regra, cabeçalho = default. Tabela de actions (`:144`): `UpsertSimpleRule` com `connectorType?`. §"Forma da regra" (`:159-`): shapes v1/árvore com `connectorType?` "só quando presente".
- `01_motor_de_regras.http`: bloco `UpsertSimpleRule` com `connectorType`, `PATCH Rules {connectorType:null}`, e o 400 de vínculo incompatível.
- `docs/features/01_Regras_Versoes_Matrizes.md`: 1 parágrafo em "Conceitos" (regra declara a fonte que lê; matriz é a área) + linha em "Regras de negócio".
- `npm run gen:openapi` (o `service.cds` mudou) e `npm run gen:index`.

### Validação da Etapa 8

**Estática:**

- [x] `grep -c "rule_connector_mismatch" docs/api/01_Motor_de_Regras.md docs/api/requests/01_motor_de_regras.http` → ≥1 cada; `grep -n "connectorType" docs/api/requests/01_motor_de_regras.http` → ≥2
- [x] `npm run lint:docs` → exit 0 (inclui `gen-index --check` e `gen-openapi --check`)

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 9 — Validação consolidada, deploy DEV e cadeia de observação (Complexidade: Média)

**Arquivos:** somente execução.

Registrar o baseline do HEAD (ETAPA 0) **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [x] `npm test` → 0 FAIL, sem regressão vs baseline; anotar contagens em findings
- [x] `npm run lint` e `npm run lint:docs` → exit 0
- [x] `npm run build` → `[check-build] OK`; `mbt build` → `mta_archives/*.mtar`; `cf deploy` do backend (e do shell, para o `dist/` do `ctx-rules`) — receita e credenciais em `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` (hana-free desligada → religar e repetir)
- [x] Cadeia §5.2 do PLAN, elos 1–6, com os comandos de lá e o output real colado em findings — SQL pelo container do tenant conforme o runbook; **elo 4 exige varredura real** de uma fonte de Audit Log com a matriz ativa (não semear com a matriz inativa — DT-CTX-ATIVACAO-CLASSIFICACAO-01)
- [x] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando exato + output esperado + bloqueador); o par não é arquivado com ela aberta

**EXECUTADO em 2026-09-10.** `npm test` → **66 suítes: 65 pass, 0 fail, 1 skip**, exit 0 (baseline do HEAD: 65/64/0/1 — a suíte nova entrou, nada regrediu; o skip é o `test-ai-e2e`, que exige `AICORE_KEY`). `npm run lint` → **0 errors** (8 warnings, todos pré-existentes). `npm run lint:docs` → exit 0. `npm run build` → `[check-build] OK`, e o `resources.tgz` empacotado contém `connectorType` em `mav.context.Rules.hdbtable` **e** em `MainService.Rules.hdbview` (o risco de coluna que não chega ao assinante, coberto ANTES do deploy). `mbt build` + `cf deploy` → `Process finished`, exit 0, 4 apps `started`.

Cadeia de observação — `scripts/probe-afinidade-runtime.js` (NOVO, versionado) contra o HANA do tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`, output real:

```
  tenant: 90ea880a-45db-4c36-a2c9-59634e2e9715
  (pool aquecido na tentativa 1)
  ok   E1 — Rules.CONNECTORTYPE existe no container do tenant
  ok   E2a — as 32 regras do corpus com connectorType='AUDITLOG'
  ok   E2b — ContentPacks na versão 1.0.1 (o sync entrou no diff)
  ok   E2c — o snapshot v2 da matriz do corpus carrega o tipo nas entradas
  ok   E3 — a versão publicada carrega "connectorType":"AUDITLOG"
  ok   E4a — só 1 entrada compilada (a do conector da fonte)
  ok   E4b — skippedByType contabiliza a entrada descartada
  ok   E4c — o achado é da regra do conector certo, e SÓ dela
  ok   E5 — vínculo de conectores incompatíveis → rule_connector_mismatch
  ok   E6 — o endereço DEEP (`bindings` no corpo) é recusado NA ESCRITA
  ok   E7 — RuleMatrices.connectorType é aparado na escrita
  ok   E8 — o snapshot lê a versão CONGELADA, não a linha viva
  (limpeza concluída)

OK — a cadeia de afinidade fecha no HANA real.
```

Os elos **E6, E7 e E8** nasceram da revisão adversarial (findings F15, F14 e F12) e foram
medidos contra o HANA depois do redeploy das correções. O E8 é o mais importante dos três:
ele altera a LINHA viva da regra sem publicá-la, republica **só a matriz** e confere que o
snapshot gravado ainda diz `AUDITLOG` — antes da correção, dizia `CF_EVENTS`, e a regra
parava de detectar na fonte em que detectava.

O elo 2 é o mais informativo: o `pack-sync` rodou **sozinho** no boot pós-deploy, converteu as 32 regras do corpus para `AUDITLOG` e republicou a matriz gerenciada na **v2** — a migração da frota acontece sem ato manual, que é o que o bump para 1.0.1 existia para provar.

**Elo 6 (a tela) não foi observado** — exige sessão de usuário no navegador. Registrado como `DT-VALIDATION-RUNTIME-PENDING-09` (§10.2), e o par **não** é arquivado enquanto ela estiver aberta.

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado, `docs/work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md`

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [x] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção **dedicada a este PROMPT** com o marco de execução (contagens de teste, elos observados) — esta entrega não fecha DT pré-existente; se a execução fechar alguma, registrar aqui e **remover** da CONSOLIDADA e da PENDENTES.

### 10.2 Dívidas novas residuais criadas por este PROMPT

- [x] Adicionar em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` (seção dedicada: PROMPT de origem, arquivo, gatilho, prioridade) **e** a linha em `docs/debt/DIVIDAS_PENDENTES.md` — no mesmo ato. Candidatas conhecidas: `ingest.js`/`archive.js` sem parâmetro (fallback pela coluna — só vira DT se um elo mostrar fonte push/replay sem tipo); agrupador lógico de variantes por conector (P8 — sem consumidor).

### 10.3 Nota de fecho e sucessor

- [x] Nota de fecho no PLAN (PLAN_GUIDE §7) com o que a execução ensinou.
- [x] `docs/work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md`: reescrever para o contrato novo (P1 → "1 pack = 1 matriz = 1 área; conector é da regra"; packs sem `connectorType` no cabeçalho, cada regra com `connectorType: "AUDITLOG"`; §3.4, diagrama, TC-AREA-1/11/15 e elo 4 conferem o campo na regra e `NULL` na matriz; paridade das gêmeas compara `definition` **e** `connectorType`) — por remoção, sem trilha "era assim" (PLAN_GUIDE §7).

### 10.4 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [x] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md docs/work/done/
  mv docs/work/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md   docs/work/done/
  ```

- [x] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA\|work/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA" docs/ srv/ test/ | grep -v "/done/"` — para cada hit (o PLAN de áreas cita este PLAN), trocar o caminho por `done/…`.
- [x] `npm run gen:index` (o INDEX é gerado).
- [x] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [x] `grep -r "DT-<ID>" docs/debt/` → **0** para cada dívida fechada; para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1
- [x] `grep -c "AFINIDADE_CONECTOR_POR_REGRA" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 (marco)
- [x] `ls docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md` → não existe; `ls docs/work/done/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md docs/work/done/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md` → presentes
- [x] `grep -rln "work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA" docs/ | grep -v "/done/"` → 0; `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## ETAPA 11 — Retomada: dry-run contextual por sistema/fonte e janela (Complexidade: Média)

**Decisão do operador (2026-09-16):** adotar a opção (a), filtrando a amostra pelas fontes compatíveis para a simulação prever o motor, e evoluir a UX para seleção de uma fonte específica que possua qualquer histórico de execução. O usuário escolhe fonte + janela; os eventos são buscados na hora. O serviço mantém `source` opcional para não quebrar clientes existentes; a UI o exige.

### 11.1 Contrato e backend

- `service.cds`: `listDryRunSources()` retorna fonte, sistema, nomes, tipo e rótulo; `dryRunRule` ganha `source: UUID`.
- `service.js`: o catálogo considera `JobRuns.attempts > 0` (concluído ou falho contam; `QUEUED` sem tentativa não); a action restringe `Events.source_ID` e a janela. Tipos conhecidos incompatíveis retornam amostra vazia, como o classificador; sem fonte explícita, limita aos tipos compatíveis, preservando fontes de tipo desconhecido por P4.
- Nenhuma escrita, nova coleta ou simulação de ativação/composição de matriz.

### 11.2 UI e testes discriminadores

- `ctx-rules`: a seção dry-run carrega o catálogo, exige o par sistema/fonte, mantém a janela e envia `source`; a definição de rascunho carrega `connectorType` condicionalmente.
- `TC-AFN-16`: catálogo com execução concluída/falha, exclusão de fonte sem tentativa, filtro automático, seleção compatível e incompatível.
- `TC-RUL-AFN-5`: função real do controller carrega opções e envia fonte, janela e afinidade; controle negativo impede ação sem fonte.
- API, coleção HTTP, CSN/OpenAPI e texto da tela descrevem a consulta sob demanda.

### Validação da Etapa 11

- [x] `node test/integration/test-rule-motor.js` → 0 failed, incluindo TC-AFN-16.
- [x] `node tools/test-verbos-runtime.js` → 0 failed, incluindo TC-RUL-AFN-5.
- [x] checks de i18n/view + build do `ctx-rules` verdes.
- [x] mutações de fonte/afinidade derrubam nominalmente TC-AFN-16 e TC-RUL-AFN-5; restauração por hash.
- [x] `npm run gen:openapi`, `npm run gen:index` e `npm run lint:docs` verdes.

## ETAPA 12 — Revalidação final, fechamento das DTs e arquivamento (Complexidade: Média)

- Registrar o informe do operador para B1–B8 na evidência de `DT-VALIDATION-RUNTIME-PENDING-13`; conferir o guard 403 em serviço com handler real.
- Executar checklist, suíte/lints e runtime proporcional ao contrato novo. Sem runtime observado do dry-run novo, não remover a dívida nem arquivar o par.
- Rodar a revisão adversarial nas quatro frentes do skill: premissas, testes, segurança/robustez e análise estática.
- Quando as três portas fecharem, mover as duas DTs para uma seção dedicada de `DIVIDA_TECNICA_RESOLVIDA.md`, removê-las de `DIVIDA_TECNICA_CONSOLIDADA.md` e `DIVIDAS_PENDENTES.md`, atualizar contagens e arquivar PLAN/PROMPT em `docs/work/done/`.

### Validação da Etapa 12

- [x] cada ID fechado tem zero ocorrências nos registries ativos e uma ocorrência no histórico resolvido.
- [x] `npm test`, `npm run lint`, `npm run lint:docs` e lint/build do shell verdes.
- [x] cadeia runtime registra o catálogo, o recorte por fonte/janela e o zero por incompatibilidade.
- [x] caminhos cruzados e `docs/INDEX.md` apontam para `work/done/`; nenhum par ativo órfão.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) + baseline da suíte | Baixa | somente leitura |
| 1 | Coluna `Rules.connectorType`, parâmetro da action, `rule_connector_mismatch` | Baixa | `db/schema.cds`, `srv/service.cds`, `srv/lib/errors.js`, `_i18n/`, contrato |
| 2 | Versão e snapshot com chave condicional | Baixa | `rule-definition.js`, `matrices.js`, `pack-sync.js:168` |
| 3 | Classificador: tipo único + filtro por entrada + comentário; watchdog | Média | `classifier.js`, `watchdog.js`, `scan.js` (log) |
| 4 | Service: validação, `copyRule`, guarda P6, install | Média | `srv/service.js` |
| 5 | Packs: tipo por regra, `CONTENT_FIELDS`, default no sync, corpus 1.0.1 | Média | `content-packs.js`, `pack-sync.js`, corpus |
| 6 | TC-AFN-1..15 + mutações M-AFN-1..12 | Média | `test/…` |
| 7 | App `ctx-rules`: campo, coluna, i18n, rebuild | Média | shell |
| 8 | Docs de API, `.http`, features, openapi, index | Baixa | `docs/` |
| 9 | Validação consolidada + deploy DEV + cadeia §5.2 | Média | somente execução |
| 10 | Sync de registries, nota de fecho, revisão do PLAN de áreas, arquivamento | Trivial | registries + os dois PLANs |
| 11 | Dry-run contextual: catálogo com histórico, fonte/janela na hora, afinidade, UI e testes | Média | backend, shell, testes, docs |
| 12 | Três portas, revisão adversarial, DTs e arquivamento do par | Média | execução, registries, `work/done/` |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12. A ETAPA 7 (shell) é independente das 5–6 e pode ser feita antes da 6; a retomada 11–12 é sequencial e substitui o fecho parcial anterior.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Working tree do backend com 26 entradas não commitadas, todas da onda de IA (`srv/ai-service*`, `srv/lib/ai/`, `srv/lib/destinations.js`, suítes de IA, `docs/api/07_IA_Copiloto.md`). **Nenhuma** nos arquivos desta entrega — `git diff HEAD` nos 8 arquivos-alvo veio vazio, e `git blame` do bloco de afinidade da M5 devolveu `afd26360` (integrado) | nenhum | Prosseguido com warning, como o PROMPT autoriza. Não abri `DT-GIT-PREREQ-*`: o pré-requisito **está** na main |
| F2 | 0/7 | Baixa | O PROMPT §7.5 pedia as chaves de i18n "nos 3 bundles" do app; o `ctx-rules` tem **2** (`i18n.properties` = pt, `i18n_en.properties`). O próprio PROMPT mandava conferir com `ls i18n/` | nenhum | Chaves nos 2 bundles reais, com paridade conferida por `tools/check-i18n.js` |
| F3 | 7 | Baixa | O PROMPT §7.4 supunha `backend.patch(...)` existente no app. O `model/backend.js` do `ctx-rules` expunha só `read`/`readAll`/`call`/`remove`/`soft` — **nem** `patch` **nem** `callFunction` | limpar o campo e ler o catálogo de tipos seriam impossíveis | Os dois helpers criados no molde do `ctx-onboarding/webapp/service/Api.js` (`callFunction` paginado; `patch` via `send`, que já resolve CSRF e idioma) |
| F4 | 7 | Baixa | A convenção da chave de ajuda não é `help_<tópico>`: o `onHelp` compartilhado (`webapp/shared/base-controller-core.js:500-501`) monta `help.<tópico>.title` / `.text`, e `tools/check-i18n.js:220-238` cobra exatamente essas duas | seguir o PROMPT ao pé da letra deixaria a ajuda como chave crua na tela | Usadas `help.connectorType.title` e `help.connectorType.text` |
| F5 | 4 | **Alta** | **Defeito real, não previsto pelo PROMPT:** `revertRule` espelha a versão revertida na linha (`field/operator/value/definition/criticality/cooldownMinutes/notify`) e **não gravava `connectorType`**. Regra publicada `AUDITLOG` na v1 → editada para `CF_EVENTS` na v2 → revert para v1: a v3 dizia `AUDITLOG` e a LINHA continuava `CF_EVENTS`; o `publishMatrix` seguinte, que monta o snapshot lendo a linha, desfazia a reversão em silêncio. É o mesmo defeito que `definition` pagou na ETAPA 3b da M5 | reversão desfeita sem erro; linha e versão publicada discordando — as duas fontes que o motor usa | Corrigido no mesmo `UPDATE` (`?? null`, para que reverter a uma versão anterior ao campo LIMPE a coluna). Casos novos TC-AFN-13/13b + mutação **M-AFN-6**, que os discrimina |
| F6 | 4 | Info | `req.reject` **lança** (`node_modules/@sap/cds/lib/req/request.js:116` — `throw e`), então o `return` após `assertConnectorCompatible` é inalcançável e o `return undefined` do `publishVia` é código morto | nenhum — o comportamento (rejeitar) é o mesmo | Mantido: é exatamente o padrão de `recusaConteudoManaged` (`srv/service.js:814-820`), e mudá-lo alteraria a forma de guardas existentes fora do escopo. Diretiva 7 preenchida com o trecho do source |
| F7 | 4 | Info | O PROMPT previa "3 call sites" de `assertConnectorCompatible` (`MatrixRules`, `publishMatrix`, `rollbackMatrix`) | nenhum | São **2** call sites cobrindo os 3 caminhos: `publishVia` é o ponto único de publicação do service, e `publishMatrix`/`rollbackMatrix` passam os dois por ele. Concentrar ali é o que a M5 já fez com `publishMatrixVersion`; dois call sites separados duplicariam a mesma checagem |
| F8 | 8 | Info | `npm run gen:openapi` regravou `docs/api/openapi/ai-assist.v1.json`, arquivo que **já estava modificado** pela onda de IA | nenhum — o gerado reflete o `ai-service.cds` corrente, e `lint:docs` confirma "contrato OpenAPI em dia com o CDS" | Registrado para que a outra frente saiba que o arquivo foi regenerado |
| F9 | 6 | Info | `test-pack-sync.js` tinha 3 casos que congelavam a lista antiga de `CONTENT_FIELDS` e as chaves de `contentOf` | falhariam por decisão do PLAN, não por defeito | Listas atualizadas **sem afrouxar a asserção** (continuam `deepStrictEqual` de lista fechada) e 2 casos novos acrescentados (TC-F5-4c/4d), sendo o 4d o discriminador de M-AFN-4 |
| F10 | 6 | Média | **Lacuna de cobertura, não prevista pelo PROMPT:** TC-AFN-11 provava o caminho do **install**; o do **sync** (`pack-sync.publish`, que monta o snapshot lendo a LINHA) não tinha teste nenhum. É o caminho que roda na frota já instalada — um `SELECT` de colunas explícitas ali publicaria versões sem o tipo, e a linha e a versão dela nasceriam discordando | tenant instalado antes da frente ficaria com a coluna vazia para sempre, e o filtro avaliaria aquelas regras em toda fonte | Caso novo **TC-AFN-14** (força o estado pré-frente, sincroniza, confere linha + versão republicada + 2ª passada no-op) e mutação **M-AFN-7**, que o discrimina. O `SELECT` do `publish` é `SELECT *` (`pack-sync.js:69`), então o código já estava correto — o que faltava era a prova |
| F11 | 9 | Média | **Armadilha de plataforma descoberta na execução:** um probe injetado por `cf ssh` não consegue `cds.connect.to('MainService')` — serviço **provido** pelo app não está em `cds.requires`. Erro: `Didn't find a configuration for 'cds.requires.MainService'` | o probe morria antes de medir qualquer coisa | Corrigido com `cds.serve('MainService').from(cds.model)`, que instancia o serviço **com os handlers** (o ponto do probe: as guardas vivem neles). Registrado como **pitfall §4.19** (invariante 5 do AGENTS: conhecimento novo vai para o arquivo versionado, nunca para memória de agente) |

#### Findings da revisão adversarial (rodada sobre a própria entrega)

7 lentes independentes (guarda-inerte, contrato-snapshot, fidelidade, caminhos-escrita,
filtro-motor, shell-ui5, testes-e-docs) × 2 verificadores adversariais por achado, com
maioria exigida. 24 achados não-triviais, **17 confirmados por unanimidade** — cinco deles
a mesma causa (F13), o que é sinal de achado real e não de ruído de uma lente.

| # | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|
| F12 | **Alta** | O snapshot da matriz gravava `connectorType` da **LINHA VIVA** de `Rules`, enquanto a `definition` da MESMA entrada vinha da versão publicada. Bastava republicar a MATRIZ — por um `sortOrder` que mudou, por um rollback, pelo pack-sync — para um rascunho de regra nunca publicado passar a valer. A entrada ficava com a condição de uma versão e o tipo de outra | falso negativo silencioso: a regra parava de detectar na fonte em que detectava, com a versão publicada dela dizendo o contrário. Contradizia o contrato publicado ("é conteúdo, não interruptor") | `buildSnapshot` deriva o tipo da `definition` congelada (`matrices.frozenConnectorType`, com `try/catch` para que linha ilegível não derrube a publicação); o `SELECT` de `publishMatrixVersion` deixou de trazer a coluna. TC-AFN-3b + TC-AFN-7c + **M-AFN-10** |
| F13 | Média | `stats.skippedByType` reportava **0 exatamente no caso que ele existe para nomear**: matriz cujas entradas foram TODAS descartadas pelo filtro sai do retorno (`if (!entries.length) continue`) antes de a contagem ser somada | o log de fecho do scan dizia "0 entradas puladas" justo onde uma matriz inteira deixou de ser avaliada | `loadEligibleMatrices` acumula o total da execução e o entrega por um parâmetro `stats`; `classifyPending` parou de somar sobre o retorno. TC-AFN-15 + **M-AFN-8** |
| F14 | **Alta** | `RuleMatrices.connectorType` não era aparado nem conferido contra o catálogo — só `Rules` e `Sources` eram. Pela porta da matriz, a MESMA coluna aceitava ` AUDITLOG ` e `XPTO` | os dois calam a matriz INTEIRA sem um erro (a comparação do filtro é por igualdade), e o valor com espaço faria a guarda de vínculo recusar a regra CERTA | `normalizeMatrixConnectorType` no `before CREATE` e no `before UPDATE`, com o mesmo contrato das guardas vizinhas. TC-AFN-8f + **M-AFN-12** |
| F15 | Média | `assertConnectorCompatible` era contornável pelo **deep-update**: `PATCH RuleMatrices(M) {bindings:[…]}` gravava o vínculo impossível com 200 — o mesmo endereço que `MATRIX_DEEP_FIELDS` já reconhece. O deep-CREATE e o PATCH combinado `{connectorType, bindings}` também escapavam | a matriz ficava travada em rascunho, porque só a publicação recusava; e `docs/api/01_Motor_de_Regras.md` promete recusa **na escrita** | Núcleo extraído para `rejectIfMismatch` (não depende de a matriz já existir) + `assertDeepBindingsCompatible` nos dois handlers, conferindo a afinidade **efetiva**. TC-AFN-8c/8d/8e + **M-AFN-11** |
| F16 | Média | O `SELECT` do sync não trazia `definition`, então toda regra em modo árvore era eternamente "mudada" no diff. Medido: as 32 do corpus entravam em `toUpdate` com conteúdo igual | o pack republicaria 32 `RuleVersions` idênticas a cada bump, poluindo a trilha de auditoria | Coluna acrescentada + TC-F5-5b, que confere a lista contra `CONTENT_FIELDS` inteira (o pack do harness não tem regra de árvore, então nenhum caso funcional dali discriminaria). **M-AFN-9** |
| F17 | **Alta** | App: `_differsFromPublished` não comparava `connectorType`, então trocar a Fonte de dados escondia a tarja "alterações não publicadas" e o resumo seguia verde | a tela dizia "Avaliando" enquanto o motor lia o snapshot com a fonte ANTIGA — o silêncio inexplicável que a tela existe para explicar | Uma linha na cadeia, com o mesmo `fnStr` que colapsa `null`/ausente em `""` (regra "qualquer fonte" não acende tarja falsa) |
| F18 | **Alta** | App: o item "Qualquer fonte" NUNCA aparecia selecionado. `Select` com `forceSelection="false"` faz curto-circuito em `setSelectedKey("")` — `setSelection(null)` e o campo renderiza em branco | o default do produto, isto é, a maioria das regras, mostrava um campo aparentemente por preencher | Seleção pelo ITEM (`setSelectedItem`, que não tem o curto-circuito) nos pontos que reaplicam o valor: `_syncConnectorType`, `onCancelEdit` e a abertura do diálogo de criação (fora da guarda de primeira carga, que não roda na 2ª abertura) |
| F19 | **Alta** | App: a coluna e a seção "Avaliação" diziam "Avaliando" em verde para regra restrita a um tipo de fonte que o tenant não tem — inclusive os `planned`, que a própria tela oferece | a regra não avalia um evento sequer, para sempre, e nada na tela dizia por quê | As duas cadeias de diagnóstico passaram a ler `Sources`, com ramo próprio antes do teste de matriz viva. `!s.connectorType` conta como compatível de propósito: a coluna nasce NULL em fonte PULL e o motor com tipo desconhecido avalia tudo — sem esse termo a tela mentiria na direção oposta |
| F20 | Média | App: `PATCH` + `UpsertSimpleRule` não são atômicos e o `catch` não recarregava. PATCH OK + upsert falho deixava a fonte apagada no banco com a tela (e o Cancelar) mostrando a antiga | meia gravação com aparência de nenhuma | `_load()` no `catch` quando o PATCH realmente saiu |
| F21 | Média | **Lacuna de método:** o `ctx-rules` era o único app freestyle do shell **sem nenhum caso de runtime** — as correções F17 e F19 nasceriam sem prova de que não são inertes, e sumiriam no primeiro refactor. As guardas estáticas do shell (`check-i18n`, `check-view-integrity`, `check-ux`) não alcançam lógica de controller | duas correções de severidade Alta ficariam sem discriminador | Bloco `ctx-rules` em `tools/test-verbos-runtime.js` (TC-RUL-AFN-1/2/3), com o módulo REAL pelo loader AMD e controle negativo em cada caso, mais as mutações **M-UI-1** e **M-UI-2**, ambas exit 1 acusando o caso previsto, com revert por hash |
| F23 | Média | **Achado na 3ª passada, ao redigir o roteiro de tela do operador:** o diagnóstico "sem fonte deste tipo" (F19) olhava o tipo da **linha viva**, mas o motor avalia o tipo da versão **publicada** (é ela que a matriz congela). Entre salvar e publicar os dois divergem, e nessa janela a tela diria "não avalia nada" para uma regra que o motor avalia — ou "avaliando" para uma que ele descarta | a mesma classe de mentira que a F19 corrigiu, na direção oposta, e justo na janela mais comum de edição | A página da regra deriva o tipo da última versão publicada, com a linha viva só como fallback; e a matriz desatualizada **vence** o "sem fonte" (ela avalia uma versão de tipo desconhecido; "usando versão anterior" é sempre verdadeiro e é o passo que traz o tipo ao motor). A lista, que não carrega versões, segue com o tipo da linha, como já faz com todo campo de conteúdo. TC-RUL-AFN-4 (três casos, sobre o `_apply` real) + **M-UI-3** e **M-UI-4**. Lição: escrever o passo a passo do operador obriga a prever o que a tela dirá em cada estado intermediário — é revisão, e das boas |
| F24 | Média | **Achado ao medir as fontes do DEV para o roteiro:** o tenant tem uma fonte **sem tipo** na coluna (`IAS_Audit_Log_Service`, leitor planejado, nunca varrida com sucesso). O diagnóstico F19 a tratava como compatível com qualquer tipo, então diria "Avaliando" para uma regra que a varredura descarta (a varredura resolve o tipo pela destination, sem passar pela coluna); ignorá-la diria "sem fonte" para uma regra que pode ter fonte | com uma fonte sem tipo no tenant, "sem fonte deste tipo" não era afirmável para tipo nenhum, e a tela afirmava o contrário, em verde | Terceiro estado, **"não sei"**: nenhuma fonte é do tipo, mas há fonte sem tipo → linha da matriz "Fonte deste tipo: desconhecida" (neutra), resumo com o `evalUnknown` e explicação própria, lista idem. TC-RUL-AFN-4 (caso d, com o controle e) + **M-UI-5**. A fonte desligada ficou como limitação registrada (`DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01`): é outra dimensão, válida para toda regra |
| F22 | **Alta** | **Defeito nos próprios casos novos (achado na 2ª passada):** os três `caso(...)` do bloco `ctx-rules` foram escritos **sem `await`**. Eles imprimiam `ok` DEPOIS da linha de sumário e do `process.exit`, então a falha deles nunca chegava ao código de saída — a mutação M-UI-1 derrubou o caso e o processo saiu **0** | um teste que não pode reprovar é exatamente a guarda inerte que ele existia para impedir; passou a impressão de cobertura sem cobertura nenhuma | `await` nos três (a convenção do arquivo, que os 154 casos anteriores já seguiam). O sintoma que denunciou: as linhas `ok` saírem **depois** do sumário |

| F25 | Info — inventário re-medido em 2026-09-15 | A precondição da ETAPA 0.2 diz que há três chamadas diretas `deps.classify(db`; há duas, em `srv/connectors/ingest.js:117` e `srv/connectors/archive.js:543`. `srv/connectors/watchdog.js:270` chama o alias local `classify(db` | A contagem literal de três falharia mesmo com os três caminhos de classificação presentes | Registro da premissa atual para a próxima leitura deste PROMPT; nenhum caminho de produto alterado e nenhuma reexecução desta frente por esta onda |
| F26 | Média | A retomada tinha prova do dry-run pela transação do serviço, mas não pelo transporte HTTP; o mesmo valia para o 403 da afinidade managed | Um erro de rota, serialização dos parâmetros ou envelope HTTP poderia sobreviver com toda a lógica verde | `TC-AFN-16` passou a chamar `GET /main/listDryRunSources()` e `POST /main/dryRunRule` com fonte+janela; TC-F2-4 executa `PATCH /main/Rules(<id>)` e exige status 403 + `rule_pack_content_immutable`. Ambos usam auth mocked com os papéis reais exigidos pelo serviço |

### Dívida Técnica

Nenhuma dívida residual da retomada. A dívida do dry-run foi resolvida pela opção (a), e a pendência de validação foi encerrada com B1–B8 informados pelo operador e o 403 observado por HTTP. O histórico canônico está em `DIVIDA_TECNICA_RESOLVIDA.md` §52.

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO — contrato do snapshot lido pelo motor, filtro de elegibilidade e guarda na máquina de estados da matriz.

### Resumo de mudanças (factual)

- `Rules.connectorType` (nullable) é conteúdo: validado na escrita, imutável em regra de pack, copiado por `copyRule`, instalado/sincronizado pelo pack (default do cabeçalho).
- `RuleVersions.definition` e `MatrixVersions.snapshotRules[]` ganham `connectorType` **só quando presente**.
- `loadEligibleMatrices` resolve o tipo da fonte uma vez (parâmetro → coluna → desconhecido) e descarta entradas de tipo diferente antes de compilar; `stats.skippedByType` no log.
- `rule_connector_mismatch` (400) em `MatrixRules` CREATE, `publishMatrix` e `rollbackMatrix`.
- `btp-auditlog-corpus` 1.0.1: sync grava `AUDITLOG` nas 32 regras instaladas e republica a matriz.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `MAV_CONTEXT_RULES.CONNECTORTYPE` | existe; 32 linhas `AUDITLOG` do corpus | `SELECT COUNT(*) FROM MAV_CONTEXT_RULES WHERE PACK_PACKID='btp-auditlog-corpus' AND CONNECTORTYPE='AUDITLOG'` → 32 |
| Snapshot | `MAV_CONTEXT_MATRIXVERSIONS.SNAPSHOTRULES` (última versão da matriz do corpus) | contém `"connectorType":"AUDITLOG"` 32× | `SELECT VERSION, LENGTH(SNAPSHOTRULES) - LENGTH(REPLACE(SNAPSHOTRULES,'"connectorType":"AUDITLOG"','')) FROM …` |
| Função | `loadEligibleMatrices` (`srv/lib/classifier.js`) | `skippedByType` no log do scan | `cf logs mav-ctx-srv --recent \| grep "skippedByType"` |
| Action | `installContentPack`/`UpsertSimpleRule` | `connectorType` gravado aparado | `GET /main/Rules?$filter=connectorType eq 'AUDITLOG'&$count=true` |
| Guarda | `assertConnectorCompatible` (`srv/service.js`) | 400 `rule_connector_mismatch` | `POST /main/MatrixRules` com regra CF em matriz AUDITLOG |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap/cds` (ql) | `db.run(SELECT.one.from(SOURCES).columns('connectorType').where({ID}))` | objeto da linha ou `undefined` | padrão já em uso em `srv/lib/classifier.js:378` (`?.connectorType`) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `snapshotHash` muda ao republicar matriz sem mudança | chave emitida como `null` (Diretiva 8) — `rule-definition.js`/`matrices.js` |
| Regra `CF_EVENTS` gera achado em fonte de Audit Log | filtro por entrada ausente ou lendo a linha viva (`classifier.js`) |
| Regra `AUDITLOG` **não** gera achado em fonte de Audit Log de tipo desconhecido | filtro pulando com um lado desconhecido (Diretiva 10) |
| Sync do corpus republica a matriz a cada tick | `contentOf` sem o default do cabeçalho ou SELECT `:448` sem a coluna |
| 500 em `UpsertSimpleRule` no DEV | coluna não chegou ao container (`resources.tgz`) |

### Comandos de smoke profundo

```bash
# 1) coluna no container do tenant (receita do runbook DEV)
SELECT COLUMN_NAME FROM TABLE_COLUMNS WHERE TABLE_NAME='MAV_CONTEXT_RULES' AND COLUMN_NAME='CONNECTORTYPE';
# 2) corpus sincronizado
SELECT PACKID, VERSION, LASTSYNCOUTCOME FROM MAV_CONTEXT_CONTENTPACKS WHERE PACKID='btp-auditlog-corpus';
# 3) filtro em ação (varredura real)
cf logs mav-ctx-srv --recent | grep -E "\[classifier\].*skippedByType"
```

### Cobertura runtime conhecida

- **Suíte default:** `test-rule-affinity.js` (TC-AFN-1,4–12), `test-rule-dsl.js` (TC-AFN-2, TC-DSL-12), `test-matrices.js` (TC-AFN-3), `test-pack-corpus.js` (TC-PORT-5/11/12), `test-classifier.js` (TC-M10/M10b).
- **Opt-in / E2E:** nenhum — cobertura de fonte CF real depende da `DT-VALIDATION-RUNTIME-PENDING-01` (RBAC do CF no DEV); o elo 4 usa a fonte de Audit Log.
- **Smoke manual obrigatório:** elo 6 (app de regras no Work Zone).
