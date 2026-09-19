# PLAN — Afinidade de conector por REGRA: a matriz é a área, a regra diz de que fonte é

**TL;DR:** Hoje a afinidade de conector vive na **matriz** (`RuleMatrices.connectorType`, M5): uma matriz avalia um tipo de fonte, e por isso conteúdo por área exigiria um pack e uma matriz por conector. Esta frente move a afinidade para onde a M5 já dizia que ela pertence — *"regra é sempre específica de um conector"* — com a coluna nova `Rules.connectorType` (nullable; `NULL` = qualquer fonte), carregada na versão publicada da regra e no snapshot da matriz, e filtrada **por entrada** no classificador na carga do job: uma matriz `Gestão de acessos` passa a conter a mesma detecção duas vezes (`…auditlog` e `…cf-events`, cada uma com a sua condição), atende fontes dos dois tipos e, ao avaliar uma fonte, só compila as entradas do conector dela. O pack declara o tipo por regra, o app de regras expõe o campo, e a coluna da matriz permanece como escopo grosso opcional do cliente. Resultado observável: uma matriz **sem** afinidade com uma regra `AUDITLOG` e uma `CF_EVENTS` avalia a primeira na fonte de Audit Log e a segunda na fonte CF — e nunca o contrário —, com o snapshot publicado carregando o tipo de cada entrada. Pré-requisito de [PLAN_CTX_PACKS_AUDITLOG_POR_AREA](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md), que passa a consumir este contrato.
**Status:** ✅ Concluído e arquivado em 2026-09-16 *(B1–B8 avaliados pelo operador; P10 resolvida pela opção (a), com seleção adicional de sistema/fonte com histórico)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-10 (nota de fecho)
>
> **Entregue e provado:** a afinidade de conector passou a ser declarada pela REGRA. `Rules.connectorType` viaja na versão publicada e no snapshot da matriz **só quando tem valor**, o classificador descarta a entrada incompatível antes de compilar, e vincular regra tipada a matriz de outro conector é recusado com `rule_connector_mismatch`. Bateria: **24 casos** novos (`TC-AFN-1..15`) mais casos em `test-rule-dsl`, `test-matrices` e `test-pack-sync`, com **12 mutações** discriminando — cada uma acusando nominalmente o caso previsto, com revert conferido por hash. `npm test` **66 suítes / 65 pass / 0 fail / 1 skip** (baseline 65/64/0/1); `npm run lint` 0 errors; `lint:docs` exit 0. No DEV (HANA real), `scripts/probe-afinidade-runtime.js` fechou os cinco elos: a coluna existe no container, as 32 regras do corpus estão em `AUDITLOG`, o snapshot da matriz v2 carrega o tipo, a versão publicada também, o filtro compila **1** entrada e descarta a outra (`skippedByType=1`) produzindo achado só da regra certa, e o vínculo impossível é recusado.
>
> **O que a execução ensinou — três coisas que o PLAN não previa:**
>
> 1. **O espelhamento do `revertRule` é uma superfície de conteúdo, e ela se repete a cada campo novo.** `revertRule` republica a versão antiga e reescreve a linha para refletir aquele conteúdo — e ele **não** gravava `connectorType`. A regra publicada diria um tipo e a linha outro, e o `publishMatrix` seguinte, que monta o snapshot lendo a LINHA, desfaria a reversão sozinho. É literalmente o defeito 2 da ETAPA 3b da M5, reencenado com o campo novo, dez meses depois. **Regra que decorre disso: campo que entra em `CONTENT_FIELDS` tem de entrar, no mesmo ato, nos QUATRO produtores de `RuleVersions.definition`** — `publishRule`, `revertRule`, `installContentPack` e o `publish` do pack-sync. O PLAN §4.4 listava só os dois primeiros.
> 2. **Provar o install não prova o sync.** `TC-AFN-11` cobria o caminho da instalação; o do `pack-sync.publish` — que é o que roda na frota **já instalada** e monta o snapshot lendo a linha — não tinha teste nenhum. O código estava certo por acidente feliz (`SELECT *` em `pack-sync.js:69`); bastava alguém ter escrito colunas explícitas ali para publicar versões sem o tipo. Fechado por `TC-AFN-14` + `M-AFN-7`.
> 3. **Chave nova em estrutura serializada é decisão de retrocompatibilidade, não de estilo.** Emitir a chave condicionalmente (nunca `null`) foi o que manteve intactos os snapshots já publicados e o `snapshotHash` de toda republicação sem mudança real. A mutação `M-AFN-1` mostra o custo do contrário: ela derruba `TC-DSL-12`, que é o contrato congelado desde a F2.
>
> **Divergências deliberadas do PROMPT, com o porquê:** a guarda ficou em **2** call sites e não 3 (`publishVia` é o ponto único que serve `publishMatrix` e `rollbackMatrix` — concentrar ali é o que a M5 já fizera com `publishMatrixVersion`); e `req.reject` **lança** (`node_modules/@sap/cds/lib/req/request.js:116`), então o `return` após a guarda é inalcançável — mantido por ser o padrão idêntico de `recusaConteudoManaged`, cuja mudança está fora deste escopo.
>
> **O que a REVISÃO ADVERSARIAL achou depois — e por que ela existe:** rodadas 7 lentes independentes sobre a entrega já verde, com 2 verificadores adversariais por achado e maioria exigida. Das 24 acusações não-triviais, **17 sobreviveram por unanimidade** — e as três de severidade Alta eram defeitos que nenhuma das três portas do DoD pegaria, porque **suíte verde só prova o que alguém pensou em perguntar**:
>
> 4. **Congelar a condição e ler o tipo ao vivo põe duas versões na MESMA entrada.** O snapshot tirava a `definition` da versão publicada e o `connectorType` da linha viva. Bastava republicar a MATRIZ — por um `sortOrder` que mudou, por um rollback, pelo pack-sync — para um rascunho nunca publicado passar a valer e calar a regra na fonte em que ela detectava. O contrato publicado dizia o contrário, e o filtro do classificador estava certo: quem mentia era quem MONTAVA o snapshot. **Regra que decorre disso: cada entrada do snapshot tira TODOS os campos de conteúdo da mesma versão congelada** — misturar as duas fontes numa entrada é um estado que nenhuma delas descreve.
> 5. **Guarda de escrita vale pelo endereço, não pela entidade.** `assertConnectorCompatible` cobria `POST MatrixRules` e passava ao largo do `bindings` no corpo da matriz — o mesmo endereço deep que `MATRIX_DEEP_FIELDS` já reconhecia no arquivo, 200 linhas acima. E o PATCH combinado `{connectorType, bindings}` escapava mesmo com a guarda ligada, porque conferia contra a afinidade VELHA. **A conferência é contra o estado EFETIVO — o que a escrita vai deixar —, nunca contra o gravado.**
> 6. **Contador de observabilidade some justamente no caso que ele nomeia.** `skippedByType` era somado sobre o retorno de `loadEligibleMatrices`, e a matriz cujas entradas foram TODAS descartadas sai do retorno antes disso. O log dizia "0 puladas" exatamente onde uma matriz inteira deixou de ser avaliada — um número que só existe para distinguir dois silêncios, e que era 0 nos dois.
>
> Mais: `RuleMatrices.connectorType` era a única das três colunas homônimas sem trim nem catálogo (espaço de borda cala a matriz inteira sem erro); o `SELECT` do sync sem `definition` fazia toda regra de árvore ser eternamente "mudada" no diff; e no app, a fonte de dados não entrava na comparação de "alterações não publicadas", o item "Qualquer fonte" nunca aparecia escrito no campo (curto-circuito do `Select` com `forceSelection="false"`), e a coluna "Avaliação" pintava de verde regra que o motor descarta em toda varredura por não haver fonte do tipo. Todos corrigidos, com **TC-AFN-3b, 7c, 8c, 8d, 8e, 8f, 15** e **TC-F5-5b**, discriminados pelas mutações **M-AFN-8..12**; e no HANA do DEV, três elos novos de sonda (**E6, E7, E8**). Detalhe por achado: findings F12–F22 do PROMPT.
>
> 7. **A 2ª passada acha o defeito que a 1ª criou.** O `ctx-rules` era o único app freestyle do shell sem nenhum caso de runtime, então as correções de tela nasceriam sem discriminador — foi criado o bloco `TC-RUL-AFN-1/2/3`. E os três nasceram **sem `await`**: imprimiam `ok` depois do sumário e do `process.exit`, de modo que a mutação derrubava o caso e o processo saía **0**. Um teste que não pode reprovar é a guarda inerte que ele existia para impedir. **O sintoma que denuncia é de graça: linha `ok` saindo DEPOIS do sumário.**
> 8. **Escrever o roteiro do operador é uma revisão.** Ao prever o que a tela diria em cada passo da sessão, apareceu que o diagnóstico novo olhava o tipo da LINHA quando o motor lê o da versão PUBLICADA: entre salvar e publicar a tela mentiria na direção oposta à que a F19 corrigiu. Corrigido antes da sessão (F23, TC-RUL-AFN-4, M-UI-3/4). E medir as fontes do DEV para o mesmo roteiro mostrou uma fonte **sem tipo** na coluna, que o diagnóstico tratava como compatível com tudo: nem "avaliando" nem "sem fonte" eram afirmáveis, e a tela ganhou a terceira resposta, "não sei" (F24, M-UI-5). **Quem descreve um estado intermediário para outra pessoa é obrigado a decidir o que ele significa.**
>
> **Conhecimento novo versionado:** pitfall **§4.19** — serviço PROVIDO pelo app se **serve** (`cds.serve(...).from(cds.model)`), não se **conecta**; `cds.connect.to('MainService')` num probe de `cf ssh` morre com `Didn't find a configuration for 'cds.requires.MainService'`. Pitfall **§5.10** — `Select` com `forceSelection="false"` não seleciona a chave vazia e renderiza o campo em branco. Pitfall **§6.14** — suíte e `mbt build` simultâneos produzem falso vermelho em bloco.
>
> **Retomada de fecho concluída (2026-09-16):** o operador informou a avaliação de B1–B8 e decidiu a dívida de dry-run pela opção (a). A UI agora seleciona uma fonte específica entre as que possuem histórico de execução e consulta essa fonte na janela escolhida. `TC-AFN-16` atravessou também HTTP real; `TC-RUL-AFN-5` provou o controller; as mutações de backend e UI falharam nominalmente; as suítes, lints, docs e build ficaram verdes. As duas DTs foram transferidas para o histórico resolvido §52 e o par foi arquivado.
>
> **Sucessor:** [PLAN_CTX_PACKS_AUDITLOG_POR_AREA](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md), já realinhado ao contrato desta entrega — a área deixou de ser "um pack por conector" e passou a ser a matriz que reúne as variantes, com o tipo declarado em cada regra.
**Dependências:** [PLAN_CTX_MOTOR_PORTE_REGRAS](PLAN_CTX_MOTOR_PORTE_REGRAS.md) (M5 — Executado; afinidade na matriz, P9) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz = unidade de ativação; snapshot de conteúdo × interruptores vivos) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (snapshot de regra autossuficiente, v1 byte a byte) · [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (vocabulário por conector — a razão de a regra ser específica) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (conteúdo managed imutável; `CONTENT_FIELDS`) · [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (o tipo da fonte vem da destination). **Sem ADR nova:** é atributo do modelo do motor, não muda nenhum princípio aceito — a ADR-0034 já enuncia que a superfície avaliável é por conector.
**Escopo:** Schema (**1 coluna NOVA** em `Rules` — DDL: `resources.tgz` obrigatório) | Lib (`matrices.js` snapshot, `rule-definition.js` versão, `classifier.js` filtro por entrada, `content-packs.js` gate/`CONTENT_FIELDS`, `pack-sync.js` install/sync) | Service (`Rules` guard, `UpsertSimpleRule`, `copyRule`, guarda de vínculo incompatível) | Testes | Docs de API | **App UI5** `ctx-rules` (campo no formulário e no diálogo de criação — §9).
**Arquivos afetados:**
- `db/schema.cds` — `Rules.connectorType : String(30)` (`:237-266`)
- `srv/service.cds` — `UpsertSimpleRule` ganha `connectorType` (`:221-235`); `Rules` já é projeção plana (`:76`)
- `srv/service.js` — validação em `before CREATE/UPDATE Rules` (`:823-887`), `UpsertSimpleRule` (`:941-982`), `copyRule` copia o campo (`:1574-1602`), guarda `rule_connector_mismatch` em `MatrixRules` e em `publishMatrix`
- `srv/lib/rule-definition.js` — `buildDefinition` emite `connectorType` quando presente (`:67-91`)
- `srv/lib/matrices.js` — entrada do snapshot ganha `connectorType` (`:60-69`)
- `srv/lib/classifier.js` — `loadEligibleMatrices` resolve o tipo da fonte uma vez e filtra **entradas** (`:332-500`)
- `srv/lib/content-packs.js` — `connectorType` por regra validado; `CONTENT_FIELDS` + `'connectorType'` (`:196`); pack-level vira default por regra (`:135-140`)
- `srv/lib/pack-sync.js` — INSERT/SELECT/snapshot com a coluna (`:168`, `:448`, `:470-487`); `srv/service.js` `installContentPack` idem (`:1481-1497`)
- `srv/lib/errors.js`, `_i18n/messages*.properties`, `docs/api/00_Contrato_de_Erro.md` — `rule_connector_mismatch` (400)
- `srv/packs/btp-auditlog-corpus.v1.json` — bump `1.0.1` (o default do pack passa a ser gravado por regra — prova do caminho de sync)
- `test/integration/test-rule-affinity.js` — **NOVO** (TC-AFN-1..15); `test/lib/test-matrices.js`, `test/lib/test-rule-dsl.js`, `test/lib/test-pack-corpus.js`, `test/integration/test-classifier.js` — casos estendidos
- `docs/api/01_Motor_de_Regras.md` (§"Afinidade de conector", §"Forma da regra"), `docs/api/requests/01_motor_de_regras.http`, `docs/features/01_Regras_Versoes_Matrizes.md`
- `mav-context-engine-shell/apps/ctx-rules/webapp/` — `view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `controller/RuleObjectPage.controller.js`, `controller/RulesList.controller.js`, `i18n/i18n*.properties`, `dist/` (§9)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A afinidade canônica é da REGRA** (decisão do operador, 2026-09-09): `Rules.connectorType`, nullable; `NULL` = a regra vale para qualquer fonte. A matriz é a **área**; pode conter a mesma detecção em variantes por conector | Coluna nova + campo no snapshot da matriz e na versão da regra; filtro por entrada no classificador; pack declara por regra |
| P2 | **`RuleMatrices.connectorType` permanece** como escopo grosso opcional do cliente (aditivo, sem migração) — os dois filtros compõem por **E** | Nenhuma linha existente muda de comportamento; `copyMatrix` continua copiando; a matriz gerenciada de pack **só** recebe afinidade quando o pack a declara no cabeçalho (semântica da M5, preservada) |
| P3 | **`connectorType` é CONTEÚDO** (ADR-0022): define *do que* a regra trata, como a condição — em regra `origin: PACK` é imutável no tenant e o sync o converge | Entra em `CONTENT_FIELDS`; `recusaConteudoManaged` e o diff do `syncPlan` passam a cobri-lo sem código novo; a cópia (`copyRule`) o herda |
| P4 | **Na dúvida, avalia-se** (M5 §3.5): entrada é pulada **só** quando o tipo dela e o da fonte são conhecidos e diferem; fonte de tipo desconhecido avalia todas as entradas | Falso negativo por filtro continua proibido; o `when` da regra decide |
| P5 | **Tipo da fonte resolvido uma vez por execução**: parâmetro do chamador (scan) → coluna `Sources.connectorType` (push desde a F4b; **pull desde a F4d, gravada no fecho da 1ª varredura** — `srv/connectors/scan.js:269-274`) → desconhecido | O filtro por entrada não acrescenta SELECT ao laço de eventos: decide na carga do job, antes de compilar |
| P6 | **Vínculo incompatível é recusado na escrita** (regra com tipo ≠ afinidade da matriz, ambos conhecidos): `rule_connector_mismatch` (400) no CREATE de `MatrixRules` e no `publishMatrix` | Impede a regra "instalada e muda" que nenhuma suíte de comportamento pega — a classe de defeito que a ADR-0022 nomeia |
| P7 | **Snapshots publicados não mudam de string** para regra sem tipo: `connectorType` só é emitido quando presente, na versão da regra e na entrada da matriz | `TC-DSL-12` (byte a byte) e os hashes de republicação sem mudança real continuam válidos; entrada sem a chave = `NULL` |
| P8 | **Convenção de chave para variantes por conector** no pack: `ruleKey` = `<detecção>.<conector-minúsculo>` (ex.: `admin-access-grant.auditlog`, `admin-access-grant.cf-events`); regra de conector único mantém a chave simples | `ruleKey` continua único por pack; o agrupador lógico entre variantes (para relatório cross-conector) fica **fora** — sem consumidor hoje (invariante 11) |
| P9 | **Valores válidos = `knownConnectorTypes()`** do catálogo de tipos de sistema (`srv/lib/system-types.js:116`), aparados, inclusive os `planned` — conteúdo pode chegar antes do leitor | Validação no service e no `assertValid` do pack; lista servida ao app pelo `listSystemTypes` já existente (sem função nova) |
| P10 | **Simulação (`dryRunRule`) prevê o motor** (decisão do operador, 2026-09-16): aplica a afinidade da definição e aceita uma fonte exata. A UI exige a escolha de sistema/fonte entre as que possuem qualquer execução iniciada; a janela e a fonte são consultadas na hora | `listDryRunSources()` deriva o catálogo de `JobRuns.attempts > 0`; `dryRunRule(source?)` restringe `Events.source_ID`. Fonte explícita incompatível com a regra produz zero avaliados; sem `source`, clientes antigos continuam funcionando com filtro pelos tipos compatíveis |

### 0.1 Correção de premissa herdada

O comentário de `srv/lib/classifier.js:363-371` afirma que `Sources.connectorType` é *"regime PUSH apenas … no PULL a coluna fica NULL"*. **Não se verifica desde a F4d (2026-09-01):** `srv/connectors/scan.js:269-274` grava o tipo na coluna no fecho da primeira varredura bem-sucedida (`UPDATE Sources SET connectorType WHERE connectorType IS NULL` — o "pin" da guarda R4). A coluna fica `NULL` só até a primeira varredura. Consequência: o fallback pela coluna **funciona** para o watchdog e para o replay de arquivo (que não passam o parâmetro); o parâmetro do scan continua sendo o caminho principal, sem SELECT. O comentário é corrigido nesta frente.

---

## 1. Contexto

### 1.1 Estado atual

- **Afinidade na matriz:** `RuleMatrices.connectorType` (`db/schema.cds:325`); o classificador pula a matriz inteira quando o tipo dela e o da fonte são conhecidos e diferem (`srv/lib/classifier.js:352-388`), com o tipo vindo do parâmetro (`scan.js:255`) ou da coluna. Matriz gerenciada herda o cabeçalho do pack (`pack-sync.js:250-258, :301`); `copyMatrix` copia (`service.js:2069`); PATCH em matriz `MAV` é recusado (`MATRIX_MANAGED_FIELDS`, `service.js:1642`).
- **Regra não sabe de que fonte é:** `Rules` (`db/schema.cds:237-266`) não tem o campo; a única amarração é indireta, pela matriz. Um pack com regras de dois conectores é impossível sem duas matrizes — e é isso que o PLAN de áreas precisaria multiplicar.
- **Snapshot da matriz** (`srv/lib/matrices.js:60-69`): entrada = `rule_ID, ruleKey, name, versionNo, definition, criticality, notify, cooldownMinutes` + overrides; o classificador compila cada entrada viva (`classifier.js:475-488`). **Versão da regra** (`srv/lib/rule-definition.js:67-91`): `{when|field/operator/value, [aggregate], criticality, cooldownMinutes, notify, sources}`, v1 byte a byte (TC-DSL-12).
- **Packs:** `connectorType` só no cabeçalho, validado contra `knownConnectorTypes()` (`content-packs.js:135-140`); `CONTENT_FIELDS = ['field','operator','value','criticality','definition']` (`:196`).
- **App de regras** (`ctx-rules`, freestyle): formulário com `Select` fechado para criticidade (`RuleObjectPage.view.xml:253-269`, itens em `_fillSelects` `:128-142`), diálogo de criação (`CreateRuleDialog.fragment.xml:79`), payload do `UpsertSimpleRule` (`RuleObjectPage.controller.js:457-467`, `RulesList.controller.js:403-413`). Nenhuma referência a `connectorType`.

### 1.2 Problema

1. **Uma matriz por conector contradiz "matriz = público".** O cliente que segrega por área (acessos, segurança, conformidade, plataforma) e lê duas fontes precisaria de 8 matrizes, 8 listas de destinatários e 8 ativações para o mesmo conteúdo lógico.
2. **A afinidade está no lugar errado.** A regra é específica de conector por construção (vocabulário, ADR-0034); a matriz não é. Guardar o tipo na matriz obriga o conteúdo a se organizar por fonte, não por assunto.
3. **Regra muda por composição.** Nada impede vincular uma regra de Audit Log a uma matriz de outro conector: ela é publicada, avaliada em cada job e nunca casa — sem aviso.

### 1.3 Objetivo (verificável)

- `SELECT CONNECTORTYPE FROM MAV_CONTEXT_RULES` existe; `UpsertSimpleRule {connectorType:'AUDITLOG'}` grava e `{connectorType:'XPTO'}` → 400 `field_invalid_value`.
- `publishRule` → `RULEVERSIONS.DEFINITION` contém `"connectorType":"AUDITLOG"`; regra sem tipo publica a **mesma string** de hoje.
- Matriz `connectorType NULL` com uma entrada `AUDITLOG` e uma `CF_EVENTS`, ativa e publicada: `classifyPending(fonte AUDITLOG)` reporta `rules=1` e gera achado só da primeira; `classifyPending(fonte CF_EVENTS)` idem para a segunda; fonte de tipo desconhecido → `rules=2`.
- `POST MatrixRules` ligando regra `CF_EVENTS` a matriz `AUDITLOG` → 400 `rule_connector_mismatch`.
- Pack com `connectorType` por regra instala a coluna; `btp-auditlog-corpus` v1.0.1 sincroniza as 32 para `AUDITLOG` e republica a matriz (SQL no DEV).
- O app de regras mostra e grava o campo; `dist/` reconstruído.

---

## 2. Modelo de dados

**Schema change (DDL): uma coluna.**

```cds
// db/schema.cds — entity Rules (após `criticality`)
  // AFINIDADE DE CONECTOR — de que tipo de fonte esta regra trata (a condição é
  // escrita sobre o vocabulário de UM conector, ADR-0034). NULL = qualquer fonte.
  // É CONTEÚDO (imutável em regra de pack; o sync converge) e viaja na versão
  // publicada e no snapshot da matriz. O classificador compila a entrada só
  // quando o tipo dela e o da fonte são compatíveis — pula SOMENTE com os dois
  // conhecidos e diferentes; na dúvida, avalia. A afinidade da MATRIZ
  // (`RuleMatrices.connectorType`) continua existindo como escopo grosso
  // opcional; os dois filtros compõem por E.
  connectorType      : String(30);
```

| Campo | Tipo | Default | Descrição |
|---|---|---|---|
| `Rules.connectorType` | `String(30)` | `NULL` | valor ∈ `knownConnectorTypes()`, aparado; `NULL` = qualquer fonte |

**Contratos derivados (aditivos):**

| Onde | Antes | Depois |
|---|---|---|
| `RuleVersions.definition` (`buildDefinition`) | `{…, notify, sources}` | `{…, notify, connectorType?, sources}` — chave **só quando presente** (P7) |
| `MatrixVersions.snapshotRules[]` (`buildSnapshot`) | entrada sem tipo | `connectorType` **só quando presente** (P7) |
| Pack (`srv/packs/*.json`) | `connectorType` no cabeçalho | por regra (`rule.connectorType`); cabeçalho = **default** das regras sem o campo **e** afinidade da matriz gerenciada (inalterado) |
| `UpsertSimpleRule` | — | `connectorType : String(30)` opcional |
| Erro | — | `rule_connector_mismatch` (400): vínculo/publicação com regra e matriz de tipos conhecidos e diferentes |

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `entity Rules` | **Existente** — ganha `connectorType` | `db/schema.cds:237` |
| `entity RuleMatrices.connectorType` | **Existente** — inalterada | `db/schema.cds:325` |
| `entity RuleVersions`, `entity MatrixVersions`, `entity MatrixRules` | **Existentes** — inalteradas (conteúdo JSON muda) | `db/schema.cds:417,:368,:350` |
| `buildDefinition` | **Existente** — alterada | `srv/lib/rule-definition.js:67` |
| `buildSnapshot` | **Existente** — alterada | `srv/lib/matrices.js:49` |
| `loadEligibleMatrices`, `classifyPending` | **Existentes** — alteradas | `srv/lib/classifier.js:332,:509` |
| `CONTENT_FIELDS`, `assertValid` | **Existentes** — alteradas | `srv/lib/content-packs.js:196,:120` |
| `knownConnectorTypes` | **Existente** | `srv/lib/system-types.js:116` |
| `action UpsertSimpleRule` | **Existente** — ganha parâmetro | `srv/service.cds:221` |
| `rule_connector_mismatch` | **NOVO (criado neste PLAN)** | `srv/lib/errors.js` + bundles + contrato |
| `test/integration/test-rule-affinity.js` | **NOVO (criado neste PLAN)** | `test/integration/` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: afinidade por regra, filtrada na carga do job

| Critério | **A — coluna em `Rules` + filtro por entrada na carga (escolhida)** | B — manter só a afinidade da matriz (1 matriz por conector e área) | C — inferir o conector da condição (`category` na folha) |
|---|---|---|---|
| Matriz = área com N conectores | sim | **não** — N matrizes por área | sim |
| Custo por evento | zero — decide-se por job, antes de compilar | zero | zero, mas a inferência é heurística |
| Regra muda por composição | recusada na escrita (P6) | invisível | invisível |
| Declaração explícita e auditável | sim — coluna, versão e snapshot | só na matriz | não — depende de a folha `category` existir e ser a primeira |
| Recorrência (próximos conectores) | conteúdo novo entra no **mesmo** pack/matriz | 4 packs por conector (§3.4 do PLAN de áreas) | — |

**B rejeitada:** é o desenho atual, e é ele que multiplica matrizes e onboarding. **C rejeitada:** regras de síntese (`source.silent`) e regras de agregação sem `category` na folha não têm de onde inferir; heurística no lugar de declaração é o defeito da "regra muda". **A escolhida.** A afinidade da matriz não é removida (P2): removê-la seria destrutivo e sem ganho — ela vira escopo grosso do cliente, e a matriz gerenciada só a recebe quando o pack a declara no cabeçalho.

### 3.2 Tabela de corrida

Não se aplica: nenhum caminho novo sobre linhas de caminho existente. O filtro por entrada corre **dentro** de `loadEligibleMatrices`, uma vez por job, na mesma execução que já carregava as entradas.

### 3.3 O que é conteúdo e o que é interruptor

`connectorType` é conteúdo (P3): entra em `CONTENT_FIELDS`, é congelado na versão da regra e no snapshot da matriz, e **não** é lido ao vivo pelo classificador — mudar o tipo de uma regra só vale depois de republicar regra e matriz, como qualquer edição de condição. Os interruptores (`active`/`enabled`) continuam vivos. Consequência: o filtro lê `entry.connectorType` do snapshot, nunca a linha de `Rules`.

### 3.4 Guarda de vínculo incompatível (P6)

Vínculo `MatrixRules` (CREATE) e `publishMatrix` recusam quando `rule.connectorType` e `matrix.connectorType` são ambos conhecidos e diferentes. Só a combinação impossível é recusada; regra `NULL` cabe em qualquer matriz e matriz `NULL` aceita qualquer regra. No `publishMatrix` a checagem cobre vínculos que já existiam antes desta frente (retrocompat: hoje não há regra com tipo, então nenhum snapshot atual é afetado). A matriz gerenciada de pack nunca cai nisso: o default do cabeçalho garante que regra e matriz coincidem, e `assertValid` recusa regra que declare tipo diferente do cabeçalho.

### 3.5 Diagrama

```
Rules {connectorType AUDITLOG|CF_EVENTS|…|NULL}  ──publishRule──▶ RuleVersions.definition {…, connectorType?}
        │ vínculo (recusa mismatch com matriz tipada)
        ▼
RuleMatrices "Gestão de acessos" {connectorType NULL}  ──publishMatrix──▶ MatrixVersions.snapshotRules[
                                                                            {ruleKey: admin-access-grant.auditlog,  connectorType: AUDITLOG,  …},
                                                                            {ruleKey: admin-access-grant.cf-events, connectorType: CF_EVENTS, …},
                                                                            {ruleKey: source-silent,                (sem chave = NULL),         …}]
classifyPending(fonte F, connectorType T?)   T = param (scan) ?? Sources.connectorType (pin/push) ?? desconhecido
   ├─ matriz: pula se matriz.tipo && T && matriz.tipo ≠ T        (M5, inalterado)
   └─ entrada: pula se entry.tipo && T && entry.tipo ≠ T          (NOVO — antes de compilar)
      T desconhecido ⇒ nada é pulado (na dúvida, avalia)
```

---

## 4. Implementação

### 4.1 `srv/lib/rule-definition.js` — a versão da regra carrega o tipo

```js
// ANTES (:76-79 e :86-88) — bloco final das duas formas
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

### 4.2 `srv/lib/matrices.js` — a entrada do snapshot carrega o tipo

```js
// DEPOIS (:60-69) — logo após `cooldownMinutes`
      cooldownMinutes: Number(rule.cooldownMinutes ?? 60),
      // Só quando presente (P7): snapshot de regra sem tipo é byte a byte o de hoje.
      ...(rule.connectorType ? { connectorType: rule.connectorType } : {}),
```

Os dois montadores de `rulesById` passam a selecionar a coluna: `srv/lib/pack-sync.js:168` (`publishMatrixVersion`) — é o ponto único de publicação de matriz (RESOLVIDA §1), então `publishMatrix`, `rollbackMatrix` e o sync herdam.

### 4.3 `srv/lib/classifier.js` — resolver o tipo uma vez, filtrar entradas

```js
// DEPOIS — em loadEligibleMatrices, o bloco :375-388 vira:
  // Tipo da fonte, resolvido UMA vez por execução (P5): parâmetro do chamador
  // (scan — sem SELECT), senão a coluna (push desde a F4b; pull gravada no fecho
  // da 1ª varredura — scan.js:269-274), senão desconhecido. Resolve-se sempre que
  // há matriz publicada: o filtro por ENTRADA (abaixo) precisa dele mesmo quando
  // nenhuma matriz declara afinidade.
  const tipoDaFonte = connectorTypeInformado
    || (await db.run(SELECT.one.from(SOURCES).columns('connectorType').where({ ID: sourceId })))?.connectorType
    || null;
  let matrices = publicadas;
  if (tipoDaFonte && publicadas.some((m) => m.connectorType)) {
    matrices = publicadas.filter((m) => !m.connectorType || m.connectorType === tipoDaFonte);
    // … log de matrizes puladas, como hoje …
    if (!matrices.length) return [];
  }

// DEPOIS — no laço de entradas (:475-488), antes de compilar:
      // AFINIDADE POR ENTRADA (a regra diz de que fonte é). Pula SOMENTE com os
      // dois lados conhecidos e diferentes — fonte de tipo desconhecido avalia
      // tudo (na dúvida, avalia; o `when` decide). Lê o SNAPSHOT, nunca a linha
      // viva: o tipo é conteúdo, e conteúdo só muda republicando.
      if (entry.connectorType && tipoDaFonte && entry.connectorType !== tipoDaFonte) { puladasPorTipo++; continue; }
```

`stats.rules` (já existente) passa a refletir só as entradas compiladas; o log de fecho ganha `skippedByType=N`. Sem SELECT novo no laço: a resolução do tipo custa no máximo 1 SELECT por execução, e só quando o chamador não informou.

### 4.4 `srv/service.js`

- `before CREATE/UPDATE Rules` (`:823-887`): `connectorType` aparado; `''` → `null`; valor fora de `knownConnectorTypes()` → `fieldInvalidValue('connectorType', v, conhecidos)`.
- `UpsertSimpleRule` (`:941-982`): parâmetro novo passa pelo mesmo `payload` (o filtro de `null` em `:943` significa que **limpar** o tipo é por `PATCH Rules {connectorType: null}` — documentado); `recusaConteudoManaged` cobre por `CONTENT_FIELDS`.
- `copyRule` (`:1574-1602`): `connectorType: rule.connectorType`.
- Guarda P6: `before CREATE MatrixRules` e dentro de `publishMatrix` — carrega `Rules.connectorType` dos vínculos e `RuleMatrices.connectorType`; incompatível → `req.reject(ruleConnectorMismatch(rule.name, rule.connectorType, matrix.connectorType))`. Chamado também pelo `rollbackMatrix` (republica composição antiga — pode conter vínculo hoje legal que a matriz retipada tornou ilegal).
- `installContentPack` (`:1481-1497`): `connectorType: rule.connectorType ?? pack.connectorType ?? null` no INSERT; o `conteudo` que monta o snapshot v1 leva o mesmo valor.

### 4.5 `srv/lib/content-packs.js` e `pack-sync.js`

```js
// content-packs.js — assertValid, por regra (após o `ruleKey`):
    if (rule.connectorType !== undefined && rule.connectorType !== null) {
      const conhecidos = systemTypes.knownConnectorTypes();
      if (typeof rule.connectorType !== 'string' || !conhecidos.includes(rule.connectorType.trim())) {
        throw invalidPack(`regra '${nome}': 'connectorType' inválido: ${JSON.stringify(rule.connectorType)}`);
      }
      // Cabeçalho tipado = matriz gerenciada tipada: regra de OUTRO tipo nela
      // nunca seria avaliada (P6) — recusar no catálogo, não descobrir no tenant.
      if (pack.connectorType && rule.connectorType.trim() !== pack.connectorType) {
        throw invalidPack(`regra '${nome}': connectorType '${rule.connectorType}' ≠ cabeçalho '${pack.connectorType}'`);
      }
    }
// CONTENT_FIELDS (:196)
const CONTENT_FIELDS = ['field', 'operator', 'value', 'criticality', 'definition', 'connectorType'];
// contentOf: o valor EFETIVO da regra do catálogo é `rule.connectorType ?? pack.connectorType ?? null`
// — `syncPlan` recebe o pack e resolve o default antes de comparar (senão toda regra
// que herda o cabeçalho pareceria "mudada" a cada tick).
```

`pack-sync.js`: SELECT das instaladas (`:448`) e INSERT do `toCreate` (`:470-487`) com a coluna; `ensureManagedMatrix` **inalterado** (P2). `srv/packs/btp-auditlog-corpus.v1.json` → `version: "1.0.1"`: nenhuma regra muda no arquivo — o default do cabeçalho passa a ser gravado por regra pelo sync (`toUpdate` de 32, republicação da versão de cada regra e da matriz) — é a prova de runtime do caminho de sync.

### 4.6 Correção do comentário herdado

`srv/lib/classifier.js:363-371` e `:511-515` passam a descrever a resolução real (P5/§0.1). Sem trilha "era assim".

### 4.7 Dry-run contextual — fonte com histórico + afinidade

`listDryRunSources()` lista uma fonte uma única vez quando existe `JobRuns.source_ID` com `attempts > 0`; execução concluída ou falha contam, job apenas enfileirado não. O retorno inclui os IDs e nomes de `Systems` e `Sources`, o tipo e um rótulo identificável. `dryRunRule(source?)` consulta somente os eventos da fonte explícita na janela pedida. Se os tipos conhecidos da fonte e da definição divergem, devolve zero avaliados, como o classificador; sem `source`, preserva retrocompatibilidade e restringe a amostra aos tipos compatíveis (fonte sem tipo continua elegível por P4). A consulta continua sem escrita e não dispara coleta.

---

## 5. Testes

### 5.1 Cenários (`test/integration/test-rule-affinity.js`, cds.test em memória; puros em `test/lib/`)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-AFN-1 | Escrita valida o tipo | — | `UpsertSimpleRule {connectorType:'AUDITLOG'}`; `{connectorType:' CF_EVENTS '}`; `{connectorType:'XPTO'}`; `PATCH Rules {connectorType:null}` | grava; grava aparado; 400 `field_invalid_value`; limpa |
| TC-AFN-2 | Versão carrega o tipo; sem tipo, string idêntica (puro, `test-rule-dsl`) | regra v1 e árvore com/sem tipo | `buildDefinition` | com tipo: chave presente entre `notify` e `sources`; sem tipo: **igual à string de TC-DSL-12** — mutação M-AFN-1 (emitir `connectorType: null`) → FAIL |
| TC-AFN-3 | Snapshot da matriz carrega o tipo (puro, `test-matrices`) | `rulesById` com/sem tipo | `buildSnapshot` | idem; entrada sem tipo sem a chave |
| TC-AFN-4 | Filtro por entrada, regime PULL | matriz `NULL` publicada+ativa com entradas `AUDITLOG` e `CF_EVENTS`; evento que casa as duas | `classifyPending(fonte, {connectorType:'AUDITLOG'})` | `rules=1`, 1 achado (a AUDITLOG); `{connectorType:'CF_EVENTS'}` → só a outra; mutação M-AFN-2 (remover o `continue`) → 2 achados → FAIL |
| TC-AFN-5 | Regime PUSH usa a coluna; desconhecido avalia tudo | fonte com `Sources.connectorType='CF_EVENTS'` sem parâmetro; fonte com coluna `NULL` sem parâmetro | `classifyPending` | coluna: só a CF; desconhecido: `rules=2`, 2 achados (P4) |
| TC-AFN-6 | Filtros compõem por E | matriz `AUDITLOG` com entrada `NULL` e entrada `AUDITLOG`; fonte CF | `classifyPending` | matriz pulada inteira (M5 preservado — TC-PORT-11 continua verde) |
| TC-AFN-7 | Conteúdo, não interruptor | regra `AUDITLOG` vinculada e publicada; `PATCH` para `CF_EVENTS` **sem** republicar | `classifyPending(fonte AUDITLOG)` | ainda avalia (snapshot manda); após `publishRule`+`publishMatrix` → pula |
| TC-AFN-8 | Guarda P6 | matriz `AUDITLOG`; regra `CF_EVENTS` | `POST MatrixRules`; `publishMatrix` com vínculo legado incompatível | 400 `rule_connector_mismatch` nos dois; regra `NULL` → 201; mutação M-AFN-3 (remover a guarda) → FAIL |
| TC-AFN-9 | Conteúdo managed | regra `origin: PACK` | `PATCH {connectorType}` / `UpsertSimpleRule` | 403 `rule_pack_content_immutable` nos dois caminhos; `copyRule` herda o tipo e a cópia aceita PATCH |
| TC-AFN-10 | Pack por regra | pack fixture com regras `AUDITLOG` e `CF_EVENTS` (cabeçalho sem tipo) | `installContentPack` | coluna gravada por regra; matriz `NULL`; pack com cabeçalho `AUDITLOG` e regra `CF_EVENTS` → `content_pack_invalid`; regra com tipo desconhecido → `content_pack_invalid` |
| TC-AFN-11 | Sync converge o default | corpus instalado v1.0.0 com coluna `NULL` nas 32 | `syncInstalledPacks` (catálogo 1.0.1) | 32 `toUpdate`, `RULES.CONNECTORTYPE='AUDITLOG'`, versão nova de cada regra com a chave, matriz republicada; 2ª passada no-op (mutação M-AFN-4: `contentOf` sem resolver o default → 32 atualizações a **cada** tick → FAIL) |
| TC-AFN-12 | Erro tipado | — | `rule_connector_mismatch` em `errors.js`, 3 bundles, contrato | `test-error-contract-sync` verde |
| TC-AFN-16 | Dry-run contextual | duas fontes com execução (`AUDITLOG` concluída, `CF_EVENTS` falha), uma sem histórico e um evento igual em cada conector | `listDryRunSources`; `dryRunRule` sem fonte, com fonte compatível e com fonte incompatível | só as duas fontes com tentativa aparecem; filtro automático e seleção AUDITLOG casam 1; seleção CF para regra AUDITLOG avalia 0. `TC-RUL-AFN-5` prova fonte, janela e `connectorType` no payload da UI |

Suítes existentes a estender: `test-rule-dsl.js` (TC-DSL-12 permanece; TC-AFN-2 ao lado), `test-matrices.js` (TC-AFN-3), `test-classifier.js` (TC-M10/M10b intocados), `test-pack-corpus.js` (TC-PORT-11/12 continuam; TC-PORT-5 confere a coluna nas 32 após install).

### 5.2 Cadeia de observação — DEV us10-001

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Coluna chegou ao assinante | `tar -tzf` do `resources.tgz` → DDL de `RULES` com `CONNECTORTYPE`; após o upgrade: `SELECT COLUMN_NAME FROM TABLE_COLUMNS WHERE TABLE_NAME='MAV_CONTEXT_RULES' AND COLUMN_NAME='CONNECTORTYPE'` → 1 | vazio → `resources.tgz` sem a coluna (pitfall do build) |
| 2 | Sync do corpus | `SELECT COUNT(*) FROM MAV_CONTEXT_RULES WHERE PACK_PACKID='btp-auditlog-corpus' AND CONNECTORTYPE='AUDITLOG'` → **32**; `MAV_CONTEXT_CONTENTPACKS.VERSION='1.0.1'`; `MAX(VERSION)` de `MATRIXVERSIONS` da matriz do corpus subiu 1 e `SNAPSHOTRULES LIKE '%"connectorType":"AUDITLOG"%'` | 0 → `syncPlan` não viu diff (default não resolvido) |
| 3 | Regra do cliente com tipo | `UpsertSimpleRule {name, definition, connectorType:'CF_EVENTS'}` → `publishRule` → `SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID=…` contém `"connectorType":"CF_EVENTS"` | — |
| 4 | Filtro na varredura real | vincular a regra CF a uma matriz `NULL` ativa que já tem regras `AUDITLOG`; próximo SCAN da fonte de Audit Log → log `[classifier] source=… matrices=N rules=<sem a CF> skippedByType=1` | `skippedByType=0` → tipo não chegou pelo parâmetro |
| 5 | Guarda P6 | `POST MatrixRules` ligando a regra CF à matriz do corpus (`AUDITLOG`) → **400** `rule_connector_mismatch` | 201 → guarda sem call site |
| 6 | App de regras | no Work Zone, `ctx-rules`: object page mostra "Fonte de dados = CF_EVENTS" na regra do elo 3; criar regra pelo diálogo com o campo → `GET Rules(…)` devolve `connectorType` | campo ausente → `dist/` não reconstruído |
| 7 | Simulação contextual | `listDryRunSources()` contém a fonte que já executou; `dryRunRule` nessa fonte e janela encontra somente seus eventos; a mesma fonte contra regra de tipo incompatível retorna `evaluated=0` | fonte sem histórico listada → critério do picker frouxo; evento de outra fonte contado → filtro ausente; incompatível contado → afinidade não espelhada |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Coluna nova não chega ao container do assinante | filtro inerte e `UpsertSimpleRule` 500 | guarda `check-build-resources` + elo 1 |
| R2 | Chave nova muda a string de snapshots já publicados | hash "mudou" sem mudança real | P7: chave só quando presente; TC-AFN-2/3 + M-AFN-1 |
| R3 | `contentOf` sem o default do cabeçalho → o sync "atualiza" as 32 a cada tick | trilha poluída, republicação infinita | resolver o default no `syncPlan`; TC-AFN-11 + M-AFN-4 |
| R4 | Filtro lendo a linha viva em vez do snapshot | tipo editado em rascunho altera detecção sem publicar | TC-AFN-7 |
| R5 | Watchdog e replay não passam o parâmetro | fonte nunca varrida (pin ausente) tem tipo desconhecido → avalia tudo; `source.silent` de fonte nunca lida pode casar regra tipada de outra área | aceito (P4 — falso negativo é pior); registrado na doc; watchdog passa `Sources.connectorType` quando presente |
| R6 | Cliente amarra regra tipada a matriz de outro tipo | regra muda | P6 recusa na escrita; TC-AFN-8 |
| R7 | Lista de tipos no app inclui `planned` | cliente cria regra para leitor inexistente | é legítimo (P9); o rótulo mostra disponibilidade |
| R8 | Alteração em `buildDefinition` derruba TC-DSL-12 | regressão de contrato | a chave entra **só** com valor; TC-DSL-12 continua exigindo a string antiga |
| R9 | O picker confunde job enfileirado com histórico ou o dry-run mistura fontes | amostra não auditável e previsão diferente do motor | `attempts > 0`, filtro por `source_ID`, TC-AFN-16 e TC-RUL-AFN-5 |

---

## 7. Checklist

- [x] `grep -n "connectorType" db/schema.cds` → 2 (em `RuleMatrices` **e** em `Rules`)
- [x] `grep -n "connectorType" srv/lib/rule-definition.js srv/lib/matrices.js` → chave emitida condicionalmente nos dois
- [x] Guarda **e** call site: filtro por entrada `srv/lib/classifier.js:<linha>` chamado no laço de `loadEligibleMatrices` **e** TC-AFN-4/5; `rule_connector_mismatch` `srv/service.js:<linha>` (MatrixRules) **e** `:<linha>` (publishMatrix/rollback) **e** TC-AFN-8
- [x] `grep -n "'connectorType'" srv/lib/content-packs.js` → em `CONTENT_FIELDS` e na validação por regra · `grep -n "connectorType" srv/lib/pack-sync.js` → SELECT `:168`, SELECT `:448`, INSERT do `toCreate`
- [x] `grep -n "connectorType" srv/service.cds` → `UpsertSimpleRule` · `npm run gen:openapi` executado
- [x] `grep -n "rule_connector_mismatch" srv/lib/errors.js _i18n/messages*.properties docs/api/00_Contrato_de_Erro.md` → 5
- [x] `grep -n '"version": "1.0.1"' srv/packs/btp-auditlog-corpus.v1.json` → 1
- [x] `grep -n "PUSH apenas" srv/lib/classifier.js` → 0 (comentário corrigido — §0.1)
- [x] `npm test` → 0 FAIL; mutações M-AFN-1..4 discriminam com revert por hash · `npm run lint:docs` → 0 · `npm run gen:index` incluído
- [x] Shell: `grep -n "selConnectorType" mav-context-engine-shell/apps/ctx-rules/webapp/view/RuleObjectPage.view.xml view/fragments/CreateRuleDialog.fragment.xml` → 2; `dist/` reconstruído
- [x] Cadeia §5.2 elos 1–6 com outputs reais na nota de fecho
- [x] `listDryRunSources` e parâmetro `source` presentes no CSN/OpenAPI; TC-AFN-16 + TC-RUL-AFN-5 verdes; cadeia §5.2 elo 7 observada

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Medir: string atual de `buildDefinition`/`buildSnapshot` para regra sem tipo (baseline de TC-AFN-2/3); confirmar o pin de `Sources.connectorType` no DEV (`SELECT ID, CONNECTORTYPE FROM MAV_CONTEXT_SOURCES`) | leitura + scratchpad |
| 1 | Coluna + `UpsertSimpleRule` + erro tipado (§2, §4.4) | `db/schema.cds`, `srv/service.cds`, `srv/lib/errors.js`, `_i18n/`, `docs/api/00_Contrato_de_Erro.md` |
| 2 | Versão e snapshot condicionais (§4.1, §4.2) + SELECT do `publishMatrixVersion` | `srv/lib/rule-definition.js`, `srv/lib/matrices.js`, `srv/lib/pack-sync.js` |
| 3 | Classificador: resolução única do tipo + filtro por entrada + comentário (§4.3, §4.6) | `srv/lib/classifier.js`, `srv/connectors/watchdog.js` (passa a coluna) |
| 4 | Service: validação, `copyRule`, guarda P6 em `MatrixRules`/`publishMatrix`/`rollbackMatrix`, install (§4.4) | `srv/service.js` |
| 5 | Packs: `assertValid` por regra, `CONTENT_FIELDS`, `contentOf` com default, sync (§4.5); bump do corpus | `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `srv/packs/btp-auditlog-corpus.v1.json` |
| 6 | TC-AFN-1..15 + mutações; extensões nas 4 suítes | `test/integration/test-rule-affinity.js`, `test/lib/test-rule-dsl.js`, `test/lib/test-matrices.js`, `test/lib/test-pack-corpus.js` |
| 7 | App de regras: campo no formulário e no diálogo, coluna na lista, i18n, rebuild (§9) | `mav-context-engine-shell/apps/ctx-rules/` |
| 8 | Docs de API (afinidade: regra canônica, matriz opcional; forma da regra), coleção `.http`, features; `gen:index`, `gen:openapi` | `docs/` |
| 9 | Suítes, lints, `mbt build` com `resources.tgz` conferido; deploy DEV; cadeia §5.2 | — |
| 10 | Sync de registries + nota de fecho + revisão do [PLAN_CTX_PACKS_AUDITLOG_POR_AREA](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md) para o contrato novo | registries + os dois PLANs |
| 11 | Dry-run contextual: catálogo de fontes com histórico, afinidade no backend, seleção sistema/fonte na UI, testes e docs | `srv/service.*`, `test-rule-motor.js`, `ctx-rules`, docs de API |
| 12 | Revalidar as três portas, fechar as duas DTs, registrar a revisão adversarial e arquivar o par | suíte, runtime, registries, `docs/work/done/` |

Estimativa: ~250 linhas de código (lib/service ~130, shell ~60, erro/i18n ~15, comentários) + ~220 de teste — dentro do alvo. Um PLAN só: região única (motor + contrato de pack) e um eixo de risco (regra avaliada no conector errado / nunca avaliada).

---

## 9. Frontend — app UI5 (`ctx-rules`)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — app existente `apps/ctx-rules` (freestyle; Work Zone do cliente + standalone) |
| **Justificativa** | o campo é conteúdo da regra e o app de regras é a única tela de autoria; sem ele o cliente só grava o tipo por API |
| **Serviços consumidos** | `MainService`: `Rules`, `UpsertSimpleRule`, `listSystemTypes`; na simulação, `listDryRunSources` e `dryRunRule(source, janela, regra/definição)` |
| **Roles** | as do app (inalteradas); campo editável sob `page>/canEditContent` (conteúdo — bloqueado em regra de pack, como criticidade) |
| **App de referência** | o próprio `ctx-rules` — `Select` de criticidade (`RuleObjectPage.view.xml:253-269`, `_fillSelects` `:128-142`) |

### 9.2 Escopo do app

Faz: `Select` "Fonte de dados" no formulário principal da object page (abaixo de criticidade) e no diálogo de criação; item vazio "Qualquer fonte" (= `NULL`); itens = `connectorType` distintos de `listSystemTypes().sources[]`, texto `código — nome da fonte` com sufixo de disponibilidade quando `planned`; coluna "Fonte" na lista (popin em telas menores). Na seção de simulação, um segundo `Select` obrigatório escolhe o par sistema/fonte exato devolvido por `listDryRunSources`; a janela continua editável e a consulta acontece ao clicar em Simular. **Fora de escopo:** filtro por fonte na lista e agrupador lógico de variantes — sem consumidor (P8); construtor visual de árvore — frente própria (ADR-0033).

### 9.3 Integração com backend

| Recurso | Tipo | Uso |
|---|---|---|
| `Rules.connectorType` | campo da entidade | leitura na object page e na lista |
| `UpsertSimpleRule.connectorType` | parâmetro de action | payload do salvar (`RuleObjectPage.controller.js:457-467`) e do criar (`RulesList.controller.js:403-413`); item vazio → **omitir** o parâmetro na criação e enviar `PATCH Rules {connectorType:null}` para limpar numa regra existente (o `UpsertSimpleRule` descarta `null`) |
| `listSystemTypes` | function | itens do `Select`, carregados uma vez em `_fillSelects` (mesmo padrão dos demais; `forceSelection="false"`) |
| `listDryRunSources` | function | catálogo do seletor da simulação; só fontes com qualquer execução iniciada, identificadas pelo sistema e pela fonte |
| `dryRunRule.source` | parâmetro opcional no serviço, obrigatório na UI | fonte exata da amostra; combinado com `windowFrom`/`windowTo` no pedido feito na hora |

### 9.4 UX

```
Object page — Condição e criticidade (form principal)
┌──────────────────────────────────────────────────────────┐
│ Nome*         [ Acesso admin concedido              ]    │
│ Campo*        [ objectTypeNorm ]  Operador* [ EQ ▾ ]     │
│ Valor         [ xsrolecollection2user ]                   │
│ Criticidade*  [ Alta ▾ ]                            (?)  │
│ Fonte de dados[ AUDITLOG — Audit Log do BTP ▾ ]      (?)  │  ← NOVO (Qualquer fonte | tipos do catálogo)
│ Habilitada    ( ● )                                 (?)  │
└──────────────────────────────────────────────────────────┘
Lista: … | Criticidade | Fonte | Origem | Estado | …
```

Ajuda contextual (`help=connectorType`): "A regra só é avaliada em fontes deste tipo. Vazio = qualquer fonte."

### 9.5 Fluxo inicial do usuário

Inalterado: `onInit` preenche os `Select`s (agora com a chamada a `listSystemTypes`), a rota carrega a regra e `_apply` escreve `connectorType` no modelo; regra de pack chega com o campo travado.

### 9.6 Regras de negócio e permissões por role

| Situação | Comportamento na UI | Quem barra |
|---|---|---|
| Regra `origin: PACK` | campo somente leitura (conteúdo) | backend 403 `rule_pack_content_immutable` |
| Valor inválido | impossível pelo `Select` | backend 400 `field_invalid_value` |
| Vincular a matriz incompatível (app de matrizes) | mensagem do erro | backend 400 `rule_connector_mismatch` |

### 9.7 Arquivos e integração no shell

Modificar: `view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `view/RulesList.view.xml` (coluna), `controller/RuleObjectPage.controller.js` (`_fillSelects`, `_apply`, payload), `controller/RulesList.controller.js` (coluna, payload), `model/formatter.js` (texto do tipo), `i18n/i18n.properties` + `i18n_en` + `i18n_pt` (`lblConnectorType`, `colConnectorType`, `connectorType_ANY`, `help_connectorType`). Sem manifest/rota/tile novos. **Pipeline:** rebuild do `dist/` obrigatório (memória do projeto).

### 9.8 Verificação do frontend

- [x] técnico: `grep -n "selConnectorType" view/*.xml view/fragments/*.xml` → 2; `grep -n "lblConnectorType" i18n/i18n*.properties` → 3
- [x] integração: `dist/` reconstruído e deployado; `listSystemTypes` respondendo no navegador
- [x] funcional: elo 6 da §5.2 (criar com tipo, ver na object page e na lista; regra de pack com o campo travado)
- [x] simulação: selecionar sistema/fonte com histórico + janela; conferir o payload no TC-RUL-AFN-5 e o elo 7 no runtime
