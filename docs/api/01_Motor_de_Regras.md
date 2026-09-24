# Motor de Regras (MainService)

Contrato do serviço que cadastra fontes, escreve regras, publica versões imutáveis, simula e instala content packs — a superfície OData V4 do produto na F2.

## Status

| Campo | Valor |
|---|---|
| Serviço CAP | `MainService` |
| Path | `/main` (OData V4) |
| Fonte CDS | [`srv/service.cds`](../../srv/service.cds) |
| Handler | [`srv/service.js`](../../srv/service.js) · libs: [`rule-evaluator.js`](../../srv/lib/rule-evaluator.js), [`rule-definition.js`](../../srv/lib/rule-definition.js), [`rule-attributes.js`](../../srv/lib/rule-attributes.js), [`content-packs.js`](../../srv/lib/content-packs.js), [`errors.js`](../../srv/lib/errors.js) |
| Status | Atual (F2 — modelo + motor) |

## Resumo do serviço

Expõe o núcleo de domínio no container do tenant: **fontes** conectadas (ponteiros para BTP Destinations), **regras** simples, **versões** publicadas (imutáveis), **eventos** normalizados (leitura) e **content packs** instalados. A avaliação de uma regra usa **sempre** a versão publicada — editar a regra não muda o que o sistema detecta enquanto não houver `publishRule`.

**O que ele não faz (por frente):** não cadastra conexão (é a destination — ADR-0023), não ingere eventos (F4), não agenda nem executa varredura (F3/F4), não grava findings nem notifica (F5), não expõe UI (F7).

## Autenticação e autorização

XSUAA (F1). Roles `Viewer`/`Admin`/`TenantAdmin` existem no `xs-security.json` mas **ainda não são exigidas por operação** — `@requires`/`@restrict` por entidade e action entram na F7, junto com a UI. Isolamento é estrutural: cada tenant tem seu HDI container (ADR-0014); nenhuma entidade tem discriminador de tenant.

## Entidades expostas

| Entidade | Projeção de | Chave | Escrita | Regras de validação |
|---|---|---|---|---|
| `Sources` | `mav.context.Sources` | `ID` (UUID) | CRUD | `destinationName` obrigatório e **único**; cadência: `scanEveryMinutes` ∈ [15, 1440] e `scanOverlapMinutes` ≤ intervalo |
| `Rules` | `mav.context.Rules` | `ID` (UUID) | CRUD | `name` obrigatório; **exatamente um modo por linha** (ADR-0033): ou `field`/`operator` (modo simples, obrigatórios juntos), ou `definition` (árvore `when`, validada estruturalmente na escrita — 400 nomeando o nó). Misturar os dois → 400 `rule_definition_invalid`. Enums validados server-side; regra com `baselineProtected` não é removível nem desativável. **Regra é definição: sozinha, não detecta nada** (§ Matrizes) |
| `RuleMatrices` | `mav.context.RuleMatrices` | `ID` (UUID) | CRUD | `name` único no tenant; nasce sempre `draft`/`active:false`/sem versão e **assim permanece por escrita direta**: o servidor descarta `active`, `status`, `publishedVersion/draftVersion`, `origin`, `baselineProtected` e a trilha em CREATE **e** UPDATE (com aviso no log). A máquina de estados só se move pelas actions — é lá que a trilha é escrita; matriz `origin: MAV` recusa mudança de **composição** (403 `matrix_managed_composition`), mas aceita ativação, destinatários e overrides. `digestEveryMinutes` (cadência de envio DESTA matriz — ADR-0026): `NULL` herda o default do produto; fora de [15, 1440] → 400 `cadence_below_floor`/`cadence_above_ceiling` |
| `MatrixRules` | `mav.context.MatrixRules` | **composta** `(matrix_ID, rule_ID)` | CRUD | vínculo regra↔matriz com `enabled`, `sortOrder` e overrides (`criticalityOverride`, `notifyOverride`, `cooldownMinutesOverride`); mudar a composição de matriz publicada joga a matriz para `draft` |
| `MatrixSources` | `mav.context.MatrixSources` | **composta** `(matrix_ID, source_ID)` | CRUD | escopo por fonte; **sem nenhuma linha = a matriz vale para todas as fontes** |
| `MatrixNotificationTargets` | `mav.context.MatrixNotificationTargets` | `ID` (UUID) | CRUD | destinatários **desta** matriz; endereço validado no servidor (400 `notification_target_invalid`); único por `(matrix, address)` |
| `MatrixVersions` | `mav.context.MatrixVersions` | **composta** `(matrix_ID, version)` | **@readonly** | snapshot imutável de cada publicação (`snapshotRules` + `snapshotHash`) |
| `RuleVersions` | `mav.context.RuleVersions` | **composta** `(rule_ID, versionNo)` | **@readonly** | histórico imutável — reversão cria versão nova |
| `Events` | `mav.context.Events` | `ID` (UUID) | **@readonly** | escrita é do pipeline de ingestão (F4); UNIQUE `(source, nativeEventId, payloadHash)` garante idempotência |
| `ContentPacks` | `mav.context.ContentPacks` | `packId` (String 60) | **@readonly** | criada por `installContentPack` |

**Chave composta de `RuleVersions`** — o key predicate precisa ser **completo** (armadilha conhecida, [pitfalls §6.6](../standards/pitfalls.md)):

```http
GET /main/RuleVersions(rule_ID=1f0a…,versionNo=2)          ← correto
GET /main/RuleVersions(2)                                   ← 400: predicate incompleto
GET /main/Rules(1f0a…)/versions?$orderby=versionNo desc     ← preferível (navegação)
```

`Sources`, `Rules` e `Events` seguem o corte mínimo da F2: campos de watermark/orçamento (F4) e de classificação (F5) nascem com suas frentes — ver blocos `PENDENTE-CONSUMIDOR` em [`db/schema.cds`](../../db/schema.cds).

## Matrizes: o que liga a detecção (ADR-0024)

Uma **regra é uma definição de monitoramento**. Criar, editar ou copiar regra não liga detecção nenhuma. Quem detecta é a **matriz**: um conjunto nomeado de regras (ex.: *Gestão de acessos*, *Compras*, *RH*), com escopo de fontes, lista própria de destinatários e um ciclo editorial próprio.

Uma matriz só é avaliada quando as **duas** condições valem — e elas são independentes de propósito:

| Dimensão | Campo | Significado |
|---|---|---|
| Conteúdo publicado | `status` + `publishedVersion` | *o que* vale — o snapshot congelado no ato da publicação |
| Ativação | `active` | *se* esse conteúdo é avaliado agora |

Consequências que valem a pena ter em mente:

- **Publicar não ativa.** `publishMatrix` cria a versão e nunca toca em `active`; ligar é ato separado (`setMatrixActive`), com quem/quando registrados. Toda matriz — inclusive a instalada por content pack — **nasce inativa**: quem opera decide o que entra em vigor.
- **Matriz sem publicação é dormente**: não avalia nada, mesmo ativa.
- **Rascunho não vaza para o motor**: alterar a composição de uma matriz publicada a joga para `draft`, mas ela continua avaliando a última versão publicada até você republicar (ou `discardDraft`, que restaura os vínculos daquela versão).
- **Editar uma regra não muda a detecção** enquanto a matriz não for republicada — o motor lê o snapshot, não o conteúdo vivo. O que vale na hora são os **interruptores**: `RuleMatrices.active`, `MatrixRules.enabled`, `Rules.enabled` e `MatrixSources.active`.
- **A mesma regra em duas matrizes gera dois achados** do mesmo evento (um por matriz), cada um com a criticidade efetiva daquela matriz — é isso que faz o relatório por matriz fechar.
- `firstMatchWins` é **por matriz**: com ele ligado, a matriz para no primeiro vínculo (por `sortOrder`) que casar.

### Afinidade de conector: quem declara é a REGRA

Uma regra é sempre específica de um conector — a folha que casa um evento de Audit Log jamais casa um changelog de IAS. Quem declara isso é `Rules.connectorType`: de que **tipo de fonte** aquela regra trata. `NULL` significa "qualquer fonte".

A matriz, por sua vez, é a **área** (gestão de acessos, segurança da informação, conformidade), e por isso pode conter — ao mesmo tempo — a variante de Audit Log e a variante de CF da mesma detecção, cada uma com a sua condição. Ao avaliar uma fonte, o motor compila só as entradas do conector dela:

| `connectorType` da regra | `connectorType` da fonte | A entrada é avaliada? |
|---|---|---|
| `NULL` | qualquer (inclusive `NULL`) | **sim** — NULL na regra significa "qualquer fonte" |
| `AUDITLOG` | `AUDITLOG` | sim |
| `AUDITLOG` | `NULL` (tipo da fonte desconhecido) | **sim** — na dúvida, avalia-se |
| `AUDITLOG` | `CF_EVENTS` | não |

A regra de leitura é uma só: **pula-se apenas quando os dois lados são conhecidos e diferem**. Um falso negativo por filtro seria pior que uma avaliação a mais — quem decide se o evento casa continua sendo o `when` da regra.

**O tipo da fonte** vem, nesta ordem: do parâmetro que a varredura passa (ela já resolveu a destination — [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)); da coluna `Sources.connectorType`, preenchida no push e gravada no fecho da primeira varredura bem-sucedida do pull; ou de lugar nenhum, e aí é desconhecido.

**É conteúdo, não interruptor.** `connectorType` viaja na versão publicada da regra e no snapshot da matriz — trocar o tipo só muda a detecção depois de republicar a regra **e** a matriz, como qualquer edição de condição. Publicar só a matriz não promove o rascunho: cada entrada do snapshot tira o tipo da mesma versão congelada de onde tira a condição, nunca da linha viva. Em regra `origin: PACK` o campo é imutável no tenant, e `copyRule` o leva junto para a cópia.

`RuleMatrices.connectorType` continua existindo como **escopo grosso opcional** da matriz: quando preenchido, a matriz inteira é pulada nas fontes de outro tipo, antes de qualquer entrada. Os dois níveis compõem por **E**. A matriz gerenciada de um pack herda o `connectorType` declarado no cabeçalho do catálogo (e nela a coluna não é editável por PATCH — o sync a restauraria); a matriz do cliente é campo normal, e `copyMatrix` leva a afinidade junto. Os packs de área (§ Content packs do produto) não declaram `connectorType` no cabeçalho: a matriz gerenciada deles nasce sem afinidade própria, e quem declara o conector é cada regra.

Vincular uma regra tipada a uma matriz restrita a outro conector é **recusado na escrita** (`rule_connector_mismatch`, 400) e na publicação — a regra seria publicada, avaliada a cada varredura e permanentemente muda. A recusa na escrita cobre os dois endereços: o `POST MatrixRules` e o `bindings` no corpo da própria matriz (`POST`/`PATCH RuleMatrices`), este último conferido contra a afinidade que a matriz terá **depois** da escrita — os dois campos podem chegar juntos.

Nos dois níveis o valor é aparado e conferido contra o catálogo de tipos: espaço de borda ou valor inventado seriam gravados sem erro e calariam a regra (ou a matriz inteira) em todas as fontes, porque a comparação do filtro é por igualdade. String vazia significa "qualquer fonte" e é gravada como `NULL`.

**No catálogo de packs**, o tipo é declarado por regra; o `connectorType` do cabeçalho é o **default** das regras que não o declaram (e a afinidade da matriz gerenciada). Uma regra que declare tipo diferente do cabeçalho é recusada na validação do pack. Convenção de `ruleKey` para variantes: `<detecção>.<conector>` (ex.: `admin-access-grant.auditlog`, `admin-access-grant.cf-events`).

## Content packs do produto

Packs são catálogo built-in ([ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)): instalar é uma action por tenant, e cada pack vira **uma matriz gerenciada**, publicada e inativa. O conteúdo de Audit Log é dividido por **área**: cada área é um público, que recebe o resumo da sua matriz com os destinatários e a cadência dela ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)).

| `packId` | Regras | Modo | `baselineProtected` | Público |
|---|---|---|---|---|
| `btp-auditlog-identity` | 13 (2 de limiar) | árvore (`definition`) | não | gestão de identidades e acessos |
| `btp-auditlog-security` | 17 (2 de limiar) | árvore | não | segurança da informação (SOC) |
| `btp-auditlog-compliance` | 7 (5 gêmeas; 1 de limiar) | árvore | **sim** — as regras não se removem nem se desligam no catálogo (`Rules.enabled`); o cliente desliga cada uma na matriz (`MatrixRules.enabled`) ou desativa a matriz da área (`setMatrixActive`) | auditoria interna e compliance |
| `btp-auditlog-platform` | 8 (1 de limiar) | árvore | não | operação de plataforma (Basis, integração) |
| `connectivity-baseline` | 1 | v1 discreto | não | quem opera as fontes (silêncio de ingestão, em qualquer conector) |
| `btp-audit-baseline` | 6 | v1 discreto | sim | **descontinuado** (`2.0.0`) — `replacedBy` = as 4 áreas; 409 no install; o sync esvazia a matriz instalada sem tocar `active` |
| `btp-auditlog-corpus` | 32 | árvore | não | **descontinuado** (`2.0.0`) — `replacedBy` = as 4 áreas; 409 no install; o sync esvazia a matriz instalada sem tocar `active` |

O que cada área cobre. A ordem das regras no arquivo é o `sortOrder` do vínculo e, com `firstMatchWins`, a precedência: limiar primeiro, depois criticidade decrescente.

- **Gestão de acessos** — revogação em massa de grupos de autorização (3 usuários distintos pelo mesmo autor em 5 min) e exclusão em massa de usuários (3 em 5 min); autoatribuição e autorrevogação; criação, alteração e exclusão de grupos de autorização, inclusão e remoção de roles neles, atribuição e revogação a principals; criação e exclusão de usuários.
- **Segurança da informação** — rajada de falhas de autenticação do mesmo cliente OAuth (10 em 10 min) e a severa (100 em 10 min); provedores de identidade e configuração de confiança; OAuth clients do XSUAA e credencial ou certificado embarcado em destination; destinations criadas, alteradas ou removidas por ator humano; backup de keystore, material de segurança, credenciais e data sources do CPI.
- **Auditoria e conformidade** — trilha de auditoria silenciosa e serviço de auditoria sem conexões; e, como gêmeas, autoatribuição, autorrevogação, exclusão de subconta, exclusão em massa de subcontas e backup de keystore do CPI.
- **Operação de plataforma** — exclusão em massa de subcontas (2 pelo mesmo autor em 1 h, fora as marcadas como não produtivas); criação, alteração e exclusão de subcontas; entitlements e quotas, com a redução de quota como regra própria; deploy de iFlow no runtime do CPI.

Propriedades que valem a pena saber antes de instalar e ativar:

- **O conector é declarado por regra; a matriz de área nasce sem afinidade.** Nenhum dos 4 packs de área declara `connectorType` no cabeçalho, e as 45 regras deles declaram `AUDITLOG`. A matriz gerenciada nasce com `connectorType` nulo, e em cada fonte o motor compila só as regras do conector dela (§ Afinidade de conector) — a variante de outro conector entra depois na mesma área, na mesma matriz.
- **Gêmeas declaradas (`twinOf`).** A mesma detecção serve a dois públicos: a regra da área de conformidade declara `twinOf: "<packId>/<ruleKey>"`, apontando a regra-casa em outro pack. Gêmea e casa têm a mesma `ruleKey`, a mesma condição (`definition` na regra de árvore, `field`/`operator`/`value` na v1) e o mesmo conector efetivo, conferidos no carregamento do catálogo; criticidade, cooldown e `notify` são livres por pack. Instalada, a gêmea é uma linha própria de `Rules`: com as duas matrizes ativas, o mesmo evento gera um achado em cada uma. As 5 de hoje: `access-principal-grant-self` e `access-principal-revoke-self` (casa em `btp-auditlog-identity`), `int-keystore-backup` (casa em `btp-auditlog-security`), `plat-subaccount-delete` e `mass-subaccount-delete-prod` (casa em `btp-auditlog-platform`).
- **O catálogo é lido no boot do `srv` e do worker.** Cada pack passa pela mesma validação estrutural do install e do sync (`assertValid`: `ruleKey`, forma de `deprecated` e de `twinOf`, regras compiláveis), e o catálogo inteiro pela consistência entre packs: `replacedBy` que não existe ou aponta outro pack descontinuado; gêmea sem casa, gêmea de gêmea, gêmea com `ruleKey` diferente da casa, gêmea viva com casa num pack descontinuado, ou gêmea com condição ou conector diferente da casa. Qualquer um lança `content_pack_invalid` nomeando pack e regra já no boot: o `srv` sai com código 1 antes de escutar a porta, com a pilha `Error: content pack inválido: …` no log; o worker sai com código 1 e `[worker] falha no boot: …`; nenhum dos dois responde `/health`. O catálogo reprovado não fica em cache — a chamada seguinte falha de novo.
- **Pack descontinuado** — cabeçalho `"deprecated": { "replacedBy": [...] }`, com bump de versão. Sai de `listContentPacks`; `installContentPack` responde 409 `content_pack_deprecated` com `replacedBy`, instalado ou não; e no tenant que já o tem, a passada seguinte do `pack-sync` desativa todas as regras de pack dele — inclusive as já desligadas —, remove os vínculos da matriz gerenciada e a republica vazia, sem tocar `RuleMatrices.active`. O `lastSyncOutcome` passa a começar por `descontinuado →` seguido dos substitutos. Sem matriz gerenciada (pack instalado antes do ADR-0024), o sync não cria uma. O arquivo continua no catálogo com as regras. Procedimento para retirar um pack com tenant instalado: [runbook de descontinuação](../operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md).
- **O cooldown é calibrado por criticidade** — `CRITICAL` 15 min, `HIGH` 30 min, `MEDIUM`/`LOW` 60 min — e é ajustável **por vínculo**, sem tocar a regra. A calibração é o **padrão**, não requisito: uma regra pode ter o seu tempo, desde que o desvio esteja **declarado** por chave e com o motivo (`SILENCIO_DECLARADO` em `test/lib/test-pack-areas.js`, conferido pelo caso `TC-AREA-20` em todo pack vivo). Hoje os desvios são as duas regras de síntese do silêncio de fonte, `audit-source-silent` e `source-silent` da `connectivity-baseline` (`HIGH`, cooldown 0): o vigia já emite no máximo um evento por fonte e por faixa, e um cooldown só esconderia um silêncio novo.
- **As regras nascem ligadas, a matriz não.** Instalar não muda a detecção; ativar a matriz é o ato que faz as regras valerem, e vale para os eventos que chegarem **depois**.

Cada regra dos packs de área carrega o campo `source` citando a origem (identificador do catálogo de referência, pack de origem ou vocabulário do produto) — proveniência, ignorada por instalação e sync.

## Cadastro de sistema-fonte: a destination é o cadastro

Não existe tela nem entidade de conexão no produto ([**ADR-0023**](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)). Criar uma fonte é: **o cliente** cadastra a destination na **própria subaccount** (a que assinou o produto, no cockpit dele) e aponta `Sources.destinationName` para ela. O produto resolve tenant-aware — nunca procura a destination na subaccount do provider.

**Contrato `MAV.*` v1** (Additional Properties da destination):

| Propriedade | Obrigatória | Valores | Significado |
|---|---|---|---|
| `MAV.connectorType` | sim | `AUDITLOG`, `CPI`, `IAS_CHANGELOG`, `EVENT_MESH` — nunca um tipo que exija Cloud Connector/túnel ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)) | qual conector lê esta fonte (consumido na F4) |

Exemplo de destination (cockpit **do cliente** → Connectivity → Destinations):

```
Name:                btp-audit-dev
Type:                HTTP
URL:                 https://auditlog-management.cfapps.us10.hana.ondemand.com
Authentication:      OAuth2ClientCredentials
Additional Properties:
  MAV.connectorType = AUDITLOG
```

```http
POST /main/Sources
{ "destinationName": "btp-audit-dev", "scanEveryMinutes": 60, "scanOverlapMinutes": 5 }
```

> A leitura efetiva da destination (e a validação de `MAV.*`) é da F4 — na F2 o campo é um ponteiro conferido por unicidade, não por existência.

## Actions e functions

| Nome | Parâmetros | Retorno | Efeito | Idempotência |
|---|---|---|---|---|
| `UpsertSimpleRule` | `ID?`, `name`, `description?`, `field?`, `operator?`, `value?`, `definition?`, `criticality?`, `connectorType?`, `cooldownMinutes?`, `notify?`, `enabled?`, `suppressionKeyFields?` | `Rules` | cria/atualiza a regra no catálogo — modo simples (`field`+`operator`) **ou** árvore (`definition`, quando `field`/`operator` são dispensados). **Não publica e não liga detecção** — o escopo por fonte deixou de ser da regra (é da matriz, por `MatrixSources`). `connectorType` é aparado e conferido contra o catálogo de tipos de sistema; a action **não limpa** o campo (ela descarta `null` do corpo) — para tirar a afinidade, `PATCH Rules(<id>) {"connectorType": null}` | sim, por `ID` |
| `publishRule` | `rule: UUID`, `note?` | `{rule, versionNo, publishedAt}` | congela o estado atual como `RuleVersions(N+1)` e atualiza `currentVersionNo` | não — cada chamada cria versão |
| `revertRule` | `rule: UUID`, `toVersionNo: Integer` | `{rule, versionNo, publishedAt}` | republica o snapshot da versão alvo como versão nova (`note: revert-to-N`) e realinha a regra | não — cada chamada cria versão |
| `listDryRunSources` *(function)* | — | `many {source, sourceName, system, systemName, connectorType, label}` | lista somente fontes com ao menos uma execução iniciada (`JobRuns.attempts > 0`) para o seletor da simulação | sim |
| `dryRunRule` | `rule?`, `definition?` (JSON, `LargeString`), `source?`, `windowFrom?`, `windowTo?`, `maxEvents?`, `explain?`, `sampleEvents?` (JSON, `LargeString`) | `{evaluated, matched, truncated, sample[], explanations[], notified, suppressed, policy, context}` | consulta, na hora, os `Events` já ingeridos da fonte e janela pedidas e aplica a afinidade de conector. **Não persiste nada**. `source` ausente preserva clientes antigos: a action filtra pelos tipos compatíveis quando a definição tem afinidade. `explain: true` acrescenta o diagnóstico por nó dos eventos da amostra; ausente devolve `explanations` vazio. **`sampleEvents` cola a amostra no pedido** (até 100 eventos normalizados): nesse contexto `Events` não é lido e `source`/janela são ignorados — `context.kind` diz qual dos dois respondeu | sim |
| `dryRunMatrix` | `matrix: UUID`, `source: UUID`, `windowFrom?`, `windowTo?`, `maxEvents?`, `explain?` | `{matrix, version, active, firstMatchWins, source, inScope, evaluated, truncated, skippedEntries, rules[]}` | simula a **versão publicada** da matriz numa fonte, pela mesma elegibilidade do motor (escopo, afinidade, vínculo e regra habilitados) e com a política efetiva de cada vínculo. **Não persiste nada.** Matriz inativa simula (é o "antes de ativar"); sem publicação → 409 `matrix_not_published`; fonte fora do escopo → `inScope: false` com `rules` vazia | sim |
| `installContentPack` | `packId` | `{packId, rulesCreated, skipped, matrixId}` | cria as regras do pack (`origin: PACK`, `baselineProtected` herdada) + versão 1 de cada **e a matriz gerenciada** (publicada na v1, **inativa**). Pack descontinuado → 409 `content_pack_deprecated`, sem criar nada | **sim** — pack já instalado devolve `{rulesCreated: 0, skipped: true}` |
| `listContentPacks` *(function)* | — | `many PackCatalogEntry` | catálogo dos arquivos `srv/packs/*.json` + estado de instalação, **sem** os packs descontinuados | sim |
| `listRuleAttributes` *(function)* | — | `many RuleAttribute` | catálogo dos atributos avaliáveis (`key`, `label`, `description`, `example`, `values`, `personalData`, `type`, `producers[]`) — **gerado** da UNIÃO dos vocabulários de todas as portas de ingestão (ADR-0034), no idioma do request (allowlist `{pt, en}`); `values` vazio = texto livre; `personalData` é a declaração do catálogo, sempre booleana; `type` e `producers[]` descritos em *Metadados do atributo*, abaixo | sim |
| `ruleDslCapabilities` *(function)* | — | `RuleDslCapabilities` | capacidades da linguagem servidas do próprio avaliador: operadores dos dois modos, quais aceitam `valueField`, a forma do valor por operador (`noValueOperators`, `listValueOperators`, `numericOperators`), limites da árvore (`maxDepth`, `maxNodes`, `maxRegexLength`, `maxFieldNameLength`) e o vocabulário da agregação (`aggregateMetrics`, `thresholdOperators`, `windowUnits`, `maxWindowMinutes`). Nenhum cliente mantém lista própria | sim |
| `describeRuleDefinition` | `definition` (JSON, `LargeString`) | `{valid, mode, errorPath, errorDetail, summary, referencedFields[]}` | descreve **sem persistir**: validade pela mesma compilação das portas de escrita, `errorPath` com o caminho do nó recusado, resumo legível no idioma do request e os atributos que a definição lê. É action (não function) porque a definição viaja no corpo | sim |
| `publishMatrix` | `matrix: UUID`, `comment?` | `{matrix, version, snapshotHash, publishedBy, publishedAt}` | congela a composição atual como `MatrixVersions(N+1)`. **Nunca altera `active`** | não — cada chamada cria versão |
| `setMatrixActive` | `matrix: UUID`, `active: Boolean` | `RuleMatrices` | liga/desliga a matriz e grava a trilha (`activeChangedBy/At`). Permitido em qualquer matriz, inclusive a baseline | sim |
| `discardDraft` | `matrix: UUID` | `RuleMatrices` | descarta o rascunho: restaura os vínculos da `publishedVersion` e volta a `published`. Sem publicação anterior, é no-op | sim |
| `rollbackMatrix` | `matrix: UUID`, `toVersion: Integer`, `comment?` | `{matrix, version, …}` | restaura a composição da versão alvo e **publica como versão nova** (histórico denso; nunca sobrescreve) | não |
| `copyMatrix` | `matrix: UUID` | `RuleMatrices` | copia a matriz (vínculos, escopo e destinatários) como matriz do cliente, em `draft` e **inativa** | não — cada chamada cria uma cópia |
| `uploadNotificationTemplate` | `html: LargeString` | `NotificationTemplates` | grava a versão própria do e-mail (linha `CUSTOM`). Exige o token `{{findingsRows}}` (422 `template_invalid`) | sim |
| `setTemplateMode` | `mode: 'MANAGED' \| 'CUSTOM'` | `NotificationSettings` | escolhe qual template o digest usa | sim |

### Forma da regra e operadores

Uma regra tem **exatamente um** de dois modos ([ADR-0033](../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)); o snapshot publicado (`RuleVersions.definition`) é autossuficiente nos dois:

```json
// MODO SIMPLES (v1) — condição única nas colunas field/operator/value
{ "field": "eventType", "operator": "EQ", "value": "authentication.failed",
  "criticality": "MEDIUM", "cooldownMinutes": 60, "notify": true, "sources": [] }

// MODO ÁRVORE — coluna Rules.definition = {"when": <nó>}
{ "when": { "all": [
    { "field": "eventType", "op": "contains", "value": "rolecollection" },
    { "not": { "field": "actorId", "op": "startsWith", "value": "sb-" } }
  ] },
  "criticality": "HIGH", "cooldownMinutes": 60, "notify": true,
  "connectorType": "AUDITLOG", "sources": [] }
```

`connectorType` aparece entre `notify` e `sources` **somente quando a regra tem afinidade declarada** — regra sem tipo publica exatamente a string que sempre publicou, e nenhum `snapshotHash` já gravado muda por causa do campo.

Nos dois modos `field` é **chave plana** do evento normalizado (`normalized`), resolvida por lookup direto — o catálogo do que existe vem de `listRuleAttributes`. Não há dot-path.

#### Metadados do atributo — `type` e `producers`

Cada entrada de `listRuleAttributes` diz também **como ler o valor** e **quem o produz**. Os dois são declaração do catálogo, como `personalData`: o compilador e o avaliador não leem nenhum deles, e uma regra continua podendo endereçar qualquer chave do vocabulário. Quem os consome é a autoria, para escolher o operador e filtrar a lista por origem.

`type` é a natureza semântica do valor. **Todo valor viaja como texto** — o tipo diz como interpretá-lo, não muda a comparação:

| `type` | O que é | O que isso significa para a regra |
|---|---|---|
| `identifier` | código, enum, GUID, nome técnico | comparação por igualdade, ou por prefixo com `startsWith` |
| `text` | texto livre ou valor sem forma fixa | `contains` e `regex` são as operações úteis |
| `boolean` | só `"true"` ou `"false"` | compare com a **string**: `success EQ "true"` |
| `json` | estrutura serializada | é texto; filtre com `contains`/`regex` |
| `timestamp` | instante | ainda sem campo que o use no vocabulário de hoje |
| `number` | numérico | ainda sem campo que o use no vocabulário de hoje |

`producers[]` lista as origens que emitem a chave, **na ordem em que entraram no produto**, cada uma com `presence` e `categories`:

- `presence: "always"` — a origem emite a chave em **todo** evento dela. É propriedade do normalizador, não dos dados observados: um campo pode estar presente em todos os eventos de hoje e ainda assim ser `conditional`, porque o produtor pode omiti-lo.
- `presence: "conditional"` — depende do registro. Quando a condição é a **categoria**, `categories` lista quais; vazio quer dizer que a condição é outra (o campo simplesmente pode não vir).

```json
// compartilhada pelas três origens, sempre presente em todas
{ "key": "eventType", "type": "identifier",
  "producers": [ { "connectorType": "AUDITLOG",  "presence": "always", "categories": [] },
                 { "connectorType": "S4_EVENTS", "presence": "always", "categories": [] },
                 { "connectorType": "CF_EVENTS", "presence": "always", "categories": [] } ] }

// exclusiva de uma origem, e só nos registros de uma categoria dela
{ "key": "objectType", "type": "identifier",
  "producers": [ { "connectorType": "AUDITLOG", "presence": "conditional",
                   "categories": ["audit.configuration"] } ] }
```

A lista nunca sai vazia: chave sem origem que a produza não existe no catálogo. E a chave compartilhada continua entrando **uma vez** — o que a composição dos adaptadores garante é que as origens a descrevem do mesmo jeito, inclusive no `type`.

#### Vocabulário avaliável (ADR-0034)

O que uma regra pode endereçar é **exclusivamente** o vocabulário normalizado: chaves derivadas na ingestão e catalogadas. O payload cru nunca é superfície de regra — ele vive na fila de arquivamento e no arquivo NDJSON, e reavaliar o passado é replay, nunca reprocessamento. Chave nova vale para eventos ingeridos a partir da entrega que a criou.

**Porta AUDITLOG** (categorias `audit.*`) — 26 chaves. Identidade e contexto: `eventType`, `category`, `actorId`, `isSystemUser`, `tenant`, `orgId`, `spaceId`, `appOrServiceId`. Objeto configurado: `objectType`, `objectTypeNorm` (minúsculas sem underscore — a mesma coisa escrita de um jeito só), `crudType`, `operationType`, `objectEntity`, `objectIdType`, `objectStatus`. Pessoas envolvidas: `loggedBy` (quem registrou), `onBehalfOf` (delegação), `targetUserId` (quem recebeu a ação). Evento de segurança: `eventName`, `secLevel`, `secOrigin`, `principalRef`, `ip`. Resultado: `success`. Detalhe composto: `attributes`, `secData`.

**Porta PUSH** (`push.cloudevent`) — 7 chaves, das quais 4 exclusivas: `ceType`, `ceSource`, `ceSubject`, `objectKey` (as outras três — `eventType`, `category`, `actorId` — são as mesmas do AUDITLOG, vistas por esta porta).

Duas regras de leitura valem para todo o vocabulário:

- **Campo ausente é chave ausente.** O mapper OMITE a chave quando o registro cru não traz o dado — nunca materializa `""`. Na prática: `exists` é falso, `notContains` casa, e igualdade não casa.
- **Estrutura composta entra como string JSON** (regime "estrutura como string"), filtrável por `contains`/`regex`. São exatamente **duas** chaves assim: `attributes` (lista de atributos alterados) e `secData` (bloco de detalhe do evento de segurança). Uma terceira estrutura como string só nasce com decisão registrada.

`isSystemUser` distingue rotina técnica de ação humana (conta vazia, `sb-*`, `client/*`, `idz-admin-*`, UUID puro e uma lista fechada de nomes técnicos contam como sistema). É o filtro que faz uma regra de acesso valer a pena: sem ele, todo alarme dispara igualmente para o robô e para a pessoa.

**Tabela de tradução — vocabulário de origem → chave do produto.** Útil ao portar regra escrita para um motor irmão que avalia o registro cru achatado:

| Campo na origem | Chave aqui | Observação |
|---|---|---|
| `category`, `user` | `category`, `actorId` | mesmos dados, nome do produto |
| `isSystemUser` | `isSystemUser` | mesma heurística, com os overrides de conectores que este produto ainda não tem deixados de fora |
| `crudTypeResolved`, `successResolved`, `objectTypeNorm` | `crudType`, `success`, `objectTypeNorm` | — |
| `message.object.type` | `objectType` | — |
| `message.object.id.{loggedBy, operationType, entity, onBehalfOf, user_id, type}` | `loggedBy`, `operationType`, `objectEntity`, `onBehalfOf`, `targetUserId`, `objectIdType` | detalhe do identificador composto |
| `message.status`, `message.attributes`, `message.data` | `objectStatus`, `attributes`, `secData` | as duas últimas como string JSON |
| `secEvent.{eventType, principalRef}`, `data.level`, `data.origin` | `eventName`, `principalRef`, `secLevel`, `secOrigin` | — |
| `cfEventType`, `actor.guid`, `actor.type`, `actor.name`, `target.*`, `space.guid`, `organization.guid`, `data.*` | `cfEventType`, `actorGuid`, `actorType`, `actorName`, `targetGuid`/`targetType`/`targetName`, `spaceGuid`, `orgGuid`, `cfData` | porta **CF_EVENTS** (F4d, 2026-09-01) — o bloco `data` inteiro vira `cfData` (texto JSON) em vez de virar chave dinâmica, que a lista fechada da [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) proíbe |
| `resourceType`, `action`, `attributeName`, `attributeValue`, `userId`, `integrationFlowName` | *(sem equivalente)* | pertencem a conectores que este produto ainda não tem; entram com o conector dono, nunca por adaptação silenciosa da regra |

**Divergência declarada** em relação ao motor de origem: lá, campos de evento de segurança são materializados como `""` quando ausentes; aqui a chave é omitida. O veredito de `exists` é o mesmo nos dois — a diferença não muda o resultado de nenhuma regra portada.

#### Modo simples (v1) — registry de 6 operadores, CAIXA_ALTA

| Operador | `value` | Semântica |
|---|---|---|
| `EQ` / `NE` | texto | igualdade textual, case-insensitive, com trim |
| `CONTAINS` / `NOT_CONTAINS` | texto | substring, case-insensitive |
| `IN_LIST` | array ou JSON de array **não-vazio** | pertence à lista, case-insensitive |
| `IS_SET` | ignorado | campo presente e não-vazio |

- **Campo ausente nunca casa** — inclusive em `NE`/`NOT_CONTAINS`: num motor de detecção, casar por ausência alarmaria todo evento de formato diferente. Presença se testa com `IS_SET`.
- `REGEX` **não existe neste modo** (enum fechado) — regex é recurso do modo árvore, onde o padrão é validado na escrita.
- Registry **fechado**: operador fora da lista é recusado na criação, na publicação e na instalação de pack.

#### Modo árvore — dialeto `when` (15 operadores, minúsculos)

Nós de composição: `all` (E — todos casam), `any` (OU — algum casa), `not` (negação de 1 nó) — **um por nó**, aninháveis. Folha: `{ "field", "op", "value" }` ou `{ "field", "op", "valueField" }` (comparação campo-a-campo, só em `eq`/`neq`/`gt`/`gte`/`lt`/`lte`). Comparações textuais são **case-sensitive** (diferente do v1); coerção é `String(v)`.

| `op` | `value` | Semântica | Campo ausente |
|---|---|---|---|
| `eq` / `neq` | texto | igualdade/desigualdade textual | **nunca casa** (nos dois) |
| `in` / `notIn` | array não-vazio | pertence / não pertence (coerção textual por item) | ausente vira o literal `"undefined"` na coerção — só casa lista que contenha esse literal |
| `contains` / `startsWith` / `endsWith` | texto | substring / prefixo / sufixo | não casa |
| `notContains` | texto | ausência de substring | **casa** (ausente não contém nada) |
| `regex` / `notRegex` | padrão ≤ 500 chars; prefixo `(?i)` = ignore-case | casa / não casa o padrão | avaliado como `""` (string vazia) |
| `exists` | ignorado | presente, não-nulo e não-vazio (trim) | não casa (`not`+`exists` testa ausência) |
| `gt` / `gte` / `lt` / `lte` | número (ou `valueField`) | comparação numérica (`Number(v)`) | não casa (`NaN`) |

#### Modo agregação — regra de limiar (ADR-0035)

Uma regra de agregação **conta** os eventos que casam o seu `when` dentro de uma janela e só produz achado quando o contador cruza o limiar. Acrescente o bloco `aggregate` ao lado do `when`:

```json
{ "when": { "all": [ { "field": "category", "op": "eq", "value": "audit.security-events" },
                     { "field": "eventName", "op": "eq", "value": "PrincipalAuthenticationFailure" } ] },
  "aggregate": { "window": "10m", "groupBy": ["principalRef"],
                 "metric": "count", "threshold": { "op": "gte", "value": 10 } } }
```

| Campo | Valores | Significado |
|---|---|---|
| `window` | `<n>m` ou `<n>h`, teto **1440 min** | tamanho da janela de contagem |
| `groupBy` | array não-vazio de **chaves planas** do vocabulário | conta separadamente por combinação de valores (a ordem faz parte da identidade do grupo) |
| `metric` | `count` (default) ou `distinctCount` | quantos eventos, ou quantos valores diferentes |
| `distinctField` | chave do vocabulário | obrigatório em `distinctCount`, proibido de estar no `groupBy` |
| `threshold` | `{ "op": "gte" \| "gt" \| "eq", "value": <inteiro > 0> }` | quando o contador vira achado |

Como a contagem se comporta:

- **A janela é fixa e ancorada na época**, calculada sobre o instante do **evento** (`floor(instante / janela) × janela`) — nunca sobre o relógio de quem classifica. Consequência declarada: uma rajada que atravessa a fronteira da janela se divide entre duas e pode não cruzar o limiar em nenhuma. Quem precisa de mais sensibilidade aumenta a janela ou baixa o limiar.
- **`when` é obrigatório** — sem ele nada seria contado, então a escrita recusa.
- **Um achado por janela e grupo.** Cruzar o limiar produz **um** `Finding`, apontando o **evento-gatilho** — aquele em que a contagem atingiu o limiar. O gatilho é o N-ésimo evento **na ordem em que o estágio processou o lote**, que nem sempre é a ordem cronológica: o achado identifica a rajada, não o instante exato do N-ésimo evento por relógio. O contador segue subindo sem alarmar de novo, e a janela seguinte é uma contagem nova que pode alarmar outra vez.
- **A contagem é por matriz.** A mesma regra em duas matrizes conta e dispara separadamente — cada matriz tem seu público.
- **Cada evento conta exatamente uma vez.** A contagem é durável e vive no banco: eventos da mesma janela e grupo que chegam em lotes ou execuções diferentes somam no mesmo total, e uma rajada repartida entre passagens do estágio alarma normalmente. Reapresentar um evento — replay de arquivo, retentativa de um job, duas execuções simultâneas sobre a mesma fonte — **não o conta de novo**: cada contribuição é registrada com identidade própria `(matriz, regra, evento)` e a segunda tentativa é recusada pelo banco. Um total "N na janela" corresponde a N eventos reais, distintos.
- **O alarme carrega a evidência.** As contribuições de uma janela e grupo são a lista exata dos eventos que compuseram o total — a resposta reconstituível para "quais eventos geraram este achado", e não apenas um número. Elas vivem enquanto a janela vive e são descartadas com ela.
- **O limiar é por travessia, não por igualdade instantânea.** A contagem cresce de um em um, então `eq N` significa "a contagem **passou** por N", e não "está exatamente em N no instante em que alguém olhou". A diferença aparece na recuperação: se um alarme se perde por falha transitória e a contagem, nesse meio-tempo, já passou de N, o achado ainda sai — uma vez só. Sem isso, a janela emudeceria para sempre justamente no caso em que houve mais ataque, não menos.
- **Evento atrasado conta na janela dele.** Replay de arquivo e backlog de onboarding entram na janela do próprio instante e podem produzir achado de uma janela antiga. O estado de contagem é descartado por **inatividade** — nenhum evento novo naquele grupo por mais que o teto de janela (1440 min) mais uma folga —, não pela idade da janela. Depois do descarte, um evento retardatário daquela mesma janela recomeça a contagem do zero e pode alarmar outra vez.
- O achado segue o ciclo normal: criticidade efetiva, cooldown e supressão como qualquer outro. Como o cooldown é por `(matriz, regra, fonte)`, o disparo de um grupo pode suprimir o de outro grupo da mesma regra dentro da janela de cooldown.
- **Simular não conta**: `dryRunRule` com bloco `aggregate` devolve em `matched` o número de **grupos** que cruzariam e a amostra com o gatilho de cada um, sem gravar estado nenhum. A UI exige uma fonte devolvida por `listDryRunSources` e combina essa escolha com a janela no pedido feito na hora; a consulta não dispara nova coleta. **Cuidado com o tamanho da amostra:** a simulação lê no máximo `maxEvents` eventos (teto 5000), dos mais recentes para os mais antigos. Acima do teto, um grupo anterior pode ficar fora da fatia e não cruzar o limiar, dando `matched=0` para uma regra correta; `truncated=true` torna o corte explícito. Para simular uma rajada com exatidão, estreite com `windowFrom`/`windowTo`.

**Validação estrutural na escrita** — as **seis** portas que recebem uma definição passam pela mesma compilação com o vocabulário do tenant: CREATE/UPDATE de `Rules`, `UpsertSimpleRule`, `publishRule`, `revertRule`, `copyRule` e `dryRunRule`. Árvore malformada é recusada com 400 `rule_definition_invalid` **nomeando o caminho do nó** (ex.: `when.all[1].any: array vazio`).

`revertRule` valida o snapshot **antes** de republicá-lo: uma chave que saiu do vocabulário desde aquela publicação faria a versão revertida nascer muda, e regra publicada que não casa nada é o pior estado de uma vigilância. Quem precisa do conteúdo antigo usa `copyRule` e corrige a chave na cópia. `installContentPack` tem porta própria (`content_pack_invalid`), que nomeia pack e regra. Na **leitura** (varredura) o regime continua fail-soft por regra, como manda a [ADR-0033](../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) r.3. Recusas: nó nulo/não-objeto, composição vazia ou dupla (`all`+`any`), composição misturada com folha, `op` fora do dialeto, `value` e `valueField` juntos, `valueField` em operador sem suporte, `in`/`notIn` sem array não-vazio, regex inválida ou > 500 chars, profundidade > 8, mais de 100 nós.

**Limites e execução**: a árvore validada compila para um predicado puro; avaliação é fail-soft por regra na varredura (árvore que só quebra em runtime nunca derruba o lote — mas a escrita impede que exista).

#### Capacidades, descrição e diagnóstico

Três superfícies servem à autoria e à simulação sem que nenhum cliente reimplemente o dialeto.

**`ruleDslCapabilities`** devolve o que a linguagem aceita, lido das constantes do avaliador:

```jsonc
{ "v1Operators": ["EQ","NE","CONTAINS","NOT_CONTAINS","IN_LIST","IS_SET"],
  "treeOperators": ["eq","neq","in","notIn","contains","notContains","regex","notRegex",
                    "startsWith","endsWith","exists","gt","gte","lt","lte"],
  "valueFieldOperators": ["eq","neq","gt","gte","lt","lte"],
  "noValueOperators": ["IS_SET","exists"],
  "listValueOperators": ["IN_LIST","in","notIn"],
  "numericOperators": ["gt","gte","lt","lte"],
  "maxDepth": 8, "maxNodes": 100, "maxRegexLength": 500, "maxFieldNameLength": 200,
  "regexIgnoreCasePrefix": "(?i)",
  "aggregateMetrics": ["count","distinctCount"], "thresholdOperators": ["gte","gt","eq"],
  "windowUnits": ["m","h"], "maxWindowMinutes": 1440 }
```

As três listas de **forma do valor** atravessam os dois dialetos porque quem as consome oferece um campo só: `noValueOperators` diz quais dispensam `value` (o campo some), `listValueOperators` quais exigem array (o campo vira lista) e `numericOperators` quais comparam com `Number()` (o campo aceita número). Operador fora das três exige um valor de texto — **salvo** os de `valueFieldOperators`, que aceitam outro atributo no lugar do valor. Elas saem das constantes do avaliador, e o contrato é conferido pelo veredito: a suíte compila cada operador com e sem valor, com texto e com array, e compara o resultado com o que a lista declara. Uma tela que mantivesse a própria tabela desgarraria na primeira entrega que acrescentasse um operador.

No dialeto v1 o valor de `IN_LIST` é armazenado como **string de JSON**; a publicação o converte para array antes de congelar, e é sobre o array que o resumo é escrito (`está em ['a', 'b']`). Quem descreve uma regra v1 a partir das colunas vivas precisa fazer a mesma conversão — senão o mesmo `IN_LIST` recebe duas descrições, uma com o JSON escapado à vista.

**`describeRuleDefinition`** responde no idioma do request. Definição válida traz o resumo e as chaves lidas; inválida traz o caminho do nó recusado, e nenhum resumo:

```jsonc
// POST /main/describeRuleDefinition  (Accept-Language: pt)
// { "definition": "{\"when\":{\"all\":[{\"field\":\"eventType\",\"op\":\"contains\",\"value\":\"rolecollection\"},{\"not\":{\"field\":\"actorId\",\"op\":\"startsWith\",\"value\":\"sb-\"}}]}}" }
{ "valid": true, "mode": "tree", "errorPath": "", "errorDetail": "",
  "summary": "TODAS(eventType contém 'rolecollection'; NÃO(actorId começa com 'sb-'))",
  "referencedFields": ["eventType", "actorId"] }

// a mesma chamada com {"when":{"any":[]}}
{ "valid": false, "mode": "", "errorPath": "when.any",
  "errorDetail": "when.any: array vazio", "summary": "", "referencedFields": [] }
```

Em inglês o mesmo resumo sai como `ALL(eventType contains 'rolecollection'; NOT(actorId starts with 'sb-'))`. Locale fora da allowlist `{pt, en}` cai no padrão, sem mudar de idioma em silêncio.

**`dryRunRule` com `explain: true`** acrescenta, por evento da amostra, a árvore avaliada:

```jsonc
{ "evaluated": 3, "matched": 1, "truncated": false,
  "sample": [ { "event": "…", "occurredAt": "…", "actorId": "humano@mav" } ],
  "explanations": [ { "event": "…", "result": true, "nodes": [
    { "path": "when.all[0]", "nodeType": "leaf", "field": "eventType", "op": "contains", "present": true, "result": true },
    { "path": "when.all[1].not", "nodeType": "leaf", "field": "actorId", "op": "startsWith", "present": true, "result": false },
    { "path": "when.all[1]", "nodeType": "not", "result": true },
    { "path": "when", "nodeType": "all", "result": true } ] } ] }
```

Três propriedades do diagnóstico, todas deliberadas:

- **Nenhum valor do evento sai na resposta.** `present` diz se a chave existia, `result` o que o nó devolveu — a distinção entre "o dado não veio" e "o dado veio e não casou". O catálogo declara o que é dado pessoal (`personalData`), e mostrar valor é decisão de quem constrói a tela, com essa declaração em mãos.
- **O percurso não tem curto-circuito.** Todos os ramos são avaliados, inclusive os que `all`/`any` pulariam, porque é justamente o ramo pulado que explica por que a regra não casou. O resultado da raiz é o mesmo do veredito.
- **Os nós saem em pós-ordem**, filhos antes do pai: o último é sempre a raiz `when`.

Regra em modo simples (v1) não tem nós — a resposta vem com `explanations` vazio, como a de quem não pediu.

#### Política efetiva, supressão por atributos e os dois contextos de simulação

**A chave de supressão por atributos.** Por padrão a janela de cooldown é por `(regra, fonte, matriz)`: o primeiro match notificável arma, e os seguintes viram `SUPPRESSED`. Com `Rules.suppressionKeyFields` — um array JSON de até 10 chaves do catálogo, por exemplo `["actorId"]` — a janela passa a ser **por combinação de valores** desses atributos: dois atores diferentes disparando a mesma regra na mesma hora produzem **dois** avisos, e cada um só é silenciado na própria repetição.

A chave é **conteúdo**: viaja na versão publicada da regra e no snapshot da matriz, e é imutável em regra de pack. O vínculo pode ajustá-la com `MatrixRules.suppressionKeyFieldsOverride`, no mesmo regime dos demais overrides:

| Valor do override | Significa |
|---|---|
| ausente (`null`) | herda a chave da regra |
| `[]` (lista vazia **explícita**) | desliga os atributos **neste vínculo** — volta à janela por regra/fonte/matriz |
| `["campo", …]` | substitui a chave da regra neste vínculo |

Lista vazia é **valor**, não ausência: é assim que um time desliga a granularidade sem mexer na regra que outro time usa.

**Política efetiva com a origem.** Toda resposta de simulação traz `policy`, e cada campo vem acompanhado da sua procedência — `override` (ajustado neste vínculo), `rule` (valor da regra) ou `default` (o padrão do catálogo). A origem existe porque o valor sozinho não responde à pergunta que a tela faz: `notify: true` de uma regra e `notify: true` de um override são indistinguíveis sem ela, e o operador não saberia o que muda ao limpar o ajuste.

```jsonc
"policy": {
  "criticality": "LOW",            "criticalitySource": "override",
  "notify": true,                  "notifySource": "rule",
  "cooldownMinutes": 60,           "cooldownMinutesSource": "rule",
  "suppressionKeyFields": [],      "suppressionKeyFieldsSource": "override"
}
```

**Contexto 1 — amostra colada.** `dryRunRule` aceita `sampleEvents`: uma lista de eventos normalizados no próprio pedido. Nesse modo nenhuma linha de `Events` é lida, e `source`/`windowFrom`/`windowTo` são ignorados. Serve para experimentar uma regra antes de existir dado ingerido.

```jsonc
// POST /main/dryRunRule
// { "definition": "…", "sampleEvents": "[{\"eventType\":\"user.created\",\"actorId\":\"ana@mav\"},…]" }
{ "evaluated": 3, "matched": 2, "truncated": false,
  "notified": 2, "suppressed": 0,
  "sample": [ { "event": null, "sampleIndex": 0, "occurredAt": "…", "actorId": "ana@mav" } ],
  "policy": { "…": "…" },
  "context": { "kind": "sample", "source": null, "windowFrom": null, "windowTo": null,
               "ruleVersion": null, "sampleSize": 3 } }
```

Sem `occurredAt` em cada item, a **ordem colada** é a ordem simulada — a supressão depende da sequência, e a lista do autor é a única sequência que existe. Acima de 100 eventos a chamada é recusada com `dry_run_sample_invalid`; a amostra nunca é cortada em silêncio.

**Contexto 2 — a matriz.** `dryRunMatrix` responde o que a matriz publicada faria numa fonte, regra a regra:

```jsonc
// POST /main/dryRunMatrix  { "matrix": "…", "source": "…" }
{ "matrix": "…", "version": 3, "active": false, "firstMatchWins": true,
  "source": "…", "inScope": true, "evaluated": 120, "truncated": false, "skippedEntries": 2,
  "rules": [ { "rule": "…", "ruleKey": "ACCESS_GROUP_DELETE", "name": "…", "versionNo": 4, "sortOrder": 0,
               "matched": 12, "notified": 3, "suppressed": 9,
               "policy": { "…": "…" }, "sample": [ … ], "explanations": [ … ] } ] }
```

Quatro propriedades, todas deliberadas:

- **Matriz inativa simula.** É justamente a pergunta de quem vai ligar uma matriz pela primeira vez. `active` na resposta diz em que estado ela está.
- **Lê a versão PUBLICADA.** Editar overrides em rascunho não muda a simulação, pelo mesmo motivo que não muda a detecção.
- **Fonte fora do escopo responde `inScope: false`** com `rules` vazia, em vez de inventar números: o motor também não avaliaria nada ali.
- **Nada é gravado.** `SuppressionStates`, `CooldownStates`, `AggregateStates` e `Findings` ficam com as mesmas contagens antes e depois.

Duas **divergências declaradas** em relação ao motor, ambas da mesma classe da que a agregação já declara acima:

| Aspecto | O motor | A simulação |
|---|---|---|
| Quando a janela de supressão é armada | no instante da **classificação** | no instante do **evento** (`occurredAt`) |
| Como o limiar de agregação é decidido | por **travessia** do livro persistido (ADR-0036) | cruzamento na hora, sobre estado efêmero |

As duas coincidem com fonte em dia e divergem em backlog ou replay — quem simula uma janela antiga deve ler os números como ordem de grandeza, não como previsão exata.

**Equivalência com o catálogo de referência.** Os metadados do produto de referência que não viraram coluna aqui têm destino decidido, e é esta tabela que o importador de catálogo consome:

| Na referência | No CTX |
|---|---|
| `critLevelId` `P0`/`P1`/`P2`/`P3` | `Rules.criticality`: `P0 → CRITICAL`, `P1 → HIGH`, `P2 → MEDIUM`, `P3 → LOW` |
| `classId` (família) | registrado no manifesto (`metadata.classId`); decide a **área do pack** pela tabela classe → área do manifesto — o `ruleKey` é editorial (medido: começa pela classe em 22 das 37 regras com seed) |
| `bucket` (público) | a **matriz** — o CTX já tem a unidade de público (ADR-0024) |
| `appliesToCategory` | folha `{"field":"category","op":"eq","value":…}` na árvore |
| `notifyChannel` | canal da matriz (`RuleMatrices.notificationChannel`) |
| `dedupCooldownSec` | **não é herdado por padrão**: o tempo de silêncio é editorial (`policy.cooldownMinutes`), porque a referência traz zero em quase toda regra e o produto o calibra por criticidade (§ acima). A entrada que declarar herdá-lo (`ctx.inherits`) é conferida por divisão exata por 60 — valor que **não** seja múltiplo de 60 é recusado nominalmente, **nunca arredondado** |
| `dedupKeyFields` | `Rules.suppressionKeyFields`, com as chaves traduzidas para o vocabulário do CTX |

O importador é `scripts/gen-rules-manifest.js`, e a sede executável dos dois mapas acima são as constantes dele (`CRITICIDADE` para a escala, `MAPPING_KEYS` para as chaves) — o manifesto as grava no cabeçalho (`mapping`, `policy`, `areaByClass`), e `gen-rules-manifest.js --check` confere que a fotografia não se afastou da sede. O bloco `policy` é outra coisa: ele diz, por dimensão, o REGIME (herdada, herdada com tradução, editorial), não o mapeamento. Cada bloco de definição publicado na referência vira uma entrada de `content/rules-manifest.v1.json` com a razão de estar ou não estar no produto escrita por extenso, e a paridade entre o que o manifesto afirma e o que os packs fazem é conferida pelo lint. O mecanismo inteiro está em [catalogo-de-regras-compartilhado.md](../architecture/catalogo-de-regras-compartilhado.md).

## Parâmetros e configurações

| Parâmetro | Origem | Tipo | Default | Obrigatório | Uso | Fonte |
|---|---|---|---|---|---|---|
| `SCAN_FLOOR_MINUTES` | constante | int | `10` | — | piso absoluto de cadência de FONTE (emenda de 2026-08-10 à P3 do master; caiu de 15 para a detecção de silêncio caber em 10 min) | `srv/service.js` |
| `DIGEST_FLOOR_MINUTES` | constante | int | `15` | — | piso da cadência de DIGEST (ADR-0026) — constante PRÓPRIA desde 2026-08-19 | `srv/service.js` |
| `SCAN_CEILING_MINUTES` | constante | int | `1440` | — | teto de cadência (1 dia) | `srv/service.js` |
| `DRY_RUN_MAX_EVENTS` | constante | int | `5000` | — | teto duro de eventos por simulação | `srv/service.js` |
| `DRY_RUN_MAX_SAMPLE_EVENTS` | constante | int | `100` | — | teto da amostra **colada** (`sampleEvents`); acima disso a chamada é recusada com `dry_run_sample_invalid`, nunca truncada em silêncio | `srv/service.js` |
| `DRY_RUN_SAMPLE_SIZE` | constante | int | `20` | — | quantos eventos voltam em `sample[]` (por regra, na simulação de matriz) | `srv/service.js` |
| `maxEvents` | request | int | `5000` | não | limita a janela da simulação (nunca acima do teto) | `dryRunRule` |

**Nenhuma variável de ambiente nova** nesta entrega. O piso de cadência **por tier** (`MIN_SCAN_MINUTES` de `TenantSettings`) ainda não é aplicado — ver Dívida técnica.

## Fluxos principais

1. **Conectar fonte** — o cliente cadastra a destination com `MAV.connectorType` na própria subaccount → cria `Sources` apontando para ela → guards de cadência aprovam ou rejeitam com 400 tipado.
2. **Escrever e publicar regra** — `UpsertSimpleRule` (não muda comportamento) → `listDryRunSources` → escolher sistema/fonte e janela → `dryRunRule` com `definition` inline para conferir o alcance sob a mesma afinidade do motor → `publishRule` → a versão passa a valer para tudo que vier depois.
3. **Reverter** — `RuleVersions` mostra o histórico → `revertRule(rule, toVersionNo)` cria a versão nova com o snapshot antigo e a regra volta ao modo daquela versão; a v1 permanece intacta. **Só vale em regra do cliente** (`origin: USER`): reverter uma regra de pack é reescrever conteúdo gerenciado e responde `403 rule_pack_content_immutable`. Para recuperar uma versão antiga de uma regra de pack, use `copyRule` e reverta **na cópia** — o histórico da regra original continua registrado.
4. **Adotar uma área** — `listContentPacks` → `installContentPack('btp-auditlog-<área>')` (`identity`, `security`, `compliance` ou `platform`) → as regras da área e a matriz gerenciada, publicada, **inativa** e sem afinidade própria → `setMatrixActive(matrix, true)` quando quiser que passem a valer. Cada área é uma chamada; só as regras de `btp-auditlog-compliance` são protegidas. Um pack descontinuado responde 409 `content_pack_deprecated`.

## Exemplos

```http
### Publicar e simular
POST /main/publishRule
{ "rule": "1f0a…", "note": "vigilância de login" }
→ 200 { "rule": "1f0a…", "versionNo": 1, "publishedAt": "2026-08-07T20:14:02.113Z" }

POST /main/dryRunRule
{ "rule": "1f0a…", "source": "9ab2…", "windowFrom": "2026-08-01T00:00:00Z", "maxEvents": 1000 }
→ 200 { "evaluated": 412, "matched": 7, "truncated": false, "sample": [ { "event": "…", "occurredAt": "…", "actorId": "…" } ] }

### Cadência inválida
POST /main/Sources
{ "destinationName": "x", "scanEveryMinutes": 5 }
→ 400 { "error": { "code": "cadence_below_floor", "message": "Intervalo de 5 min abaixo do piso de 10 min permitido pelo plano." } }
```

Coleção executável completa: [`requests/01_motor_de_regras.http`](requests/01_motor_de_regras.http).

## Erros e troubleshooting

Formato do payload: [`00_Contrato_de_Erro.md`](00_Contrato_de_Erro.md). Códigos específicos deste serviço:

| Código | Status | Causa provável | Ação sugerida |
|---|---|---|---|
| `cadence_below_floor` / `cadence_above_ceiling` | 400 | intervalo fora de [15, 1440] | ajustar `scanEveryMinutes` |
| `overlap_exceeds_interval` | 400 | sobreposição maior que o intervalo | reduzir `scanOverlapMinutes` |
| `field_invalid_value` | 400 | enum inválido (`operator`, `criticality`, `origin`) | usar valor da lista devolvida em `accepted` |
| `rule_definition_invalid` | 400 | operador fora do registry/dialeto, `value` ausente, `IN_LIST`/`in` sem array, JSON malformado, árvore malformada (a mensagem **nomeia o nó**), os dois modos na mesma regra, bloco `aggregate` inválido (a mensagem **nomeia o campo**: `aggregate.window`, `aggregate.groupBy[i]`, `aggregate.threshold.op`…) | conferir com a tabela de operadores do modo; para árvore, corrigir o nó apontado |
| `rule_not_published` | 409 | `dryRunRule(rule)` numa regra sem versão | publicar antes, ou simular com `definition` inline |
| `rule_suppression_key_invalid` | 400 | `suppressionKeyFields` (ou o override do vínculo) não é array JSON de chaves, passa de 10, repete uma chave ou usa chave fora do vocabulário — a mensagem **nomeia o campo** | conferir com `listRuleAttributes`; `[]` é válido e significa "sem atributos" |
| `dry_run_sample_invalid` | 400 | `sampleEvents` não é array JSON de objetos, passa de 100 eventos, ou traz item que não é objeto — a mensagem diz **qual** | reduzir a amostra ou corrigir o item apontado |
| `matrix_not_published` | 409 | `dryRunMatrix` numa matriz dormente (sem `publishedVersion`) | publicar a matriz antes de simular; o rascunho não é simulável, pelo mesmo motivo que não é avaliado |
| `rule_version_conflict` | 409 | duas publicações da mesma regra ao mesmo tempo | repetir a chamada (a sequência de versões nunca fica com buraco) |
| `rule_version_not_found` | 404 | `revertRule` para versão inexistente | listar versões via navegação `Rules(<id>)/versions` |
| `rule_baseline_protected` | 403 | tentativa de remover/desativar/editar regra de baseline | regra de baseline não se remove: quando o pack é descontinuado, o sync a desliga e ela fica no tenant, protegida; para customizar, `copyRule` |
| `content_pack_not_found` / `content_pack_invalid` | 404 / 400 | `packId` fora do catálogo, ou arquivo do pack quebrado | `listContentPacks`; pack inválido não instala nada (tudo-ou-nada) |
| `content_pack_deprecated` | 409 | pack descontinuado (`deprecated` no catálogo), instalado ou não | instalar um dos packs em `replacedBy` |
| `entity_has_children` | 409 | `DELETE` de regra com vínculos/achados, ou de **matriz com histórico** (achados, notificações, extrações, pack) | **matriz com histórico não se exclui — desativa-se** (`setMatrixActive(false)`); regra: desvincular das matrizes antes. A mensagem traz a contagem por dependente |
| `entity_duplicate_key` | 409 | CREATE que colide com uma constraint do modelo (ex.: `RuleMatrices.name` repetido) | recarregar a lista antes de repetir — outro usuário pode ter criado o registro |
| `payload_property_unknown` | 400 | campo fora do modelo no payload (typo), na raiz **ou** dentro de uma Composition | conferir a grafia; a operação é recusada por inteiro, nada é gravado |

**Nota sobre `DELETE` de matriz e regra:** a recusa por dependentes é deliberada — o produto preserva o histórico que explica um achado. Enquanto não houver retenção por prazo, um tenant não "limpa" matriz antiga por exclusão; ele a desativa. O guard de conteúdo gerenciado continua vindo **antes**: matriz `origin=MAV` responde `matrix_managed_composition`, não `entity_has_children`.

## Dívida técnica e planos

### Dívida técnica atual

- [ ] Piso de cadência **por tier** não aplicado: vale só o piso absoluto de 10 min. `MIN_SCAN_MINUTES` existe no registry de settings (F1) mas exige leitura do container do provider a partir do `srv` — marcado `PENDENTE-CONSUMIDOR(F8)` em `srv/service.js`.

### Limitações conhecidas

- Sem autorização por role nas entidades/actions (chega na F7 com a UI).
- `RuleVersions` é imutável **por contrato** (`@readonly` + ausência de handler de escrita); a garantia estrutural por trigger HDI é entrega da IA-F4.
- `dryRunRule` lê no máximo 5000 eventos por chamada e devolve amostra de 20; `truncated` avisa quando a consulta tocou o teto. A amostra **colada** (`sampleEvents`) tem teto próprio de 100 eventos, e acima dele a chamada é recusada em vez de cortada.
- A simulação arma a janela de supressão no instante do **evento**, e o motor no da **classificação** — os números divergem quando a fonte está em backlog (ver a tabela de divergências declaradas acima).
- Desinstalar content pack não existe; pack descontinuado é esvaziado pelo sync e a matriz permanece, inativável pelo cliente.
- `MAV.*` da destination não é validado nesta frente (a F4 valida ao conectar).

### Planos futuros

- F3: `Jobs` e a fila única passam a agendar varreduras usando `Sources.scanEveryMinutes`.
- F4: conectores leem a destination (`MAV.connectorType`), ingerem `Events` e alimentam watermark/orçamento.
- F5: avaliação contínua grava `Findings`, aplica cooldown e notifica.

### Fora do escopo deste documento

- Operação do ambiente e diagnóstico SQL: [runbook DEV](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
- Ciclo de vida de tenant (subscribe/grace/purge): [docs/runtime/lifecycle.md](../runtime/lifecycle.md).
