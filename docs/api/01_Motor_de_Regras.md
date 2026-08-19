# Motor de Regras (MainService)

Contrato do serviço que cadastra fontes, escreve regras, publica versões imutáveis, simula e instala content packs — a superfície OData V4 do produto na F2.

## Status

| Campo | Valor |
|---|---|
| Serviço CAP | `MainService` |
| Path | `/main` (OData V4) |
| Fonte CDS | [`srv/service.cds`](../../srv/service.cds) |
| Handler | [`srv/service.js`](../../srv/service.js) · libs: [`rule-evaluator.js`](../../srv/lib/rule-evaluator.js), [`content-packs.js`](../../srv/lib/content-packs.js), [`errors.js`](../../srv/lib/errors.js) |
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
| `Rules` | `mav.context.Rules` | `ID` (UUID) | CRUD | `name`/`field`/`operator` obrigatórios; enums validados server-side; regra com `baselineProtected` não é removível nem desativável. **Regra é definição: sozinha, não detecta nada** (§ Matrizes) |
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
| `UpsertSimpleRule` | `ID?`, `name`, `description?`, `field`, `operator`, `value?`, `criticality?`, `cooldownMinutes?`, `notify?`, `enabled?` | `Rules` | cria/atualiza a regra no catálogo. **Não publica e não liga detecção** — o escopo por fonte deixou de ser da regra (é da matriz, por `MatrixSources`) | sim, por `ID` |
| `publishRule` | `rule: UUID`, `note?` | `{rule, versionNo, publishedAt}` | congela o estado atual como `RuleVersions(N+1)` e atualiza `currentVersionNo` | não — cada chamada cria versão |
| `revertRule` | `rule: UUID`, `toVersionNo: Integer` | `{rule, versionNo, publishedAt}` | republica o snapshot da versão alvo como versão nova (`note: revert-to-N`) e realinha a regra | não — cada chamada cria versão |
| `dryRunRule` | `rule?`, `definition?` (JSON), `windowFrom?`, `windowTo?`, `maxEvents?` | `{evaluated, matched, sample[]}` | simula contra `Events` já ingeridos. **Não persiste nada** | sim |
| `installContentPack` | `packId` | `{packId, rulesCreated, skipped, matrix}` | cria as regras do pack (`origin: PACK`, `baselineProtected` herdada) + versão 1 de cada **e a matriz gerenciada** (publicada na v1, **inativa**) | **sim** — pack já instalado devolve `{rulesCreated: 0, skipped: true}` |
| `listContentPacks` *(function)* | — | `many PackCatalogEntry` | catálogo dos arquivos `srv/packs/*.json` + estado de instalação | sim |
| `publishMatrix` | `matrix: UUID`, `comment?` | `{matrix, version, snapshotHash, publishedBy, publishedAt}` | congela a composição atual como `MatrixVersions(N+1)`. **Nunca altera `active`** | não — cada chamada cria versão |
| `setMatrixActive` | `matrix: UUID`, `active: Boolean` | `RuleMatrices` | liga/desliga a matriz e grava a trilha (`activeChangedBy/At`). Permitido em qualquer matriz, inclusive a baseline | sim |
| `discardDraft` | `matrix: UUID` | `RuleMatrices` | descarta o rascunho: restaura os vínculos da `publishedVersion` e volta a `published`. Sem publicação anterior, é no-op | sim |
| `rollbackMatrix` | `matrix: UUID`, `toVersion: Integer`, `comment?` | `{matrix, version, …}` | restaura a composição da versão alvo e **publica como versão nova** (histórico denso; nunca sobrescreve) | não |
| `copyMatrix` | `matrix: UUID` | `RuleMatrices` | copia a matriz (vínculos, escopo e destinatários) como matriz do cliente, em `draft` e **inativa** | não — cada chamada cria uma cópia |
| `uploadNotificationTemplate` | `html: LargeString` | `NotificationTemplates` | grava a versão própria do e-mail (linha `CUSTOM`). Exige o token `{{findingsRows}}` (422 `template_invalid`) | sim |
| `setTemplateMode` | `mode: 'MANAGED' \| 'CUSTOM'` | `NotificationSettings` | escolhe qual template o digest usa | sim |

### Forma da regra e operadores

`definition` (snapshot em `RuleVersions.definition`) é autossuficiente:

```json
{
  "field": "eventType",
  "operator": "EQ",
  "value": "authentication.failed",
  "criticality": "MEDIUM",
  "cooldownMinutes": 60,
  "notify": true,
}
```

| Operador | `value` | Semântica |
|---|---|---|
| `EQ` / `NE` | texto | igualdade textual, case-insensitive, com trim |
| `CONTAINS` / `NOT_CONTAINS` | texto | substring, case-insensitive |
| `IN_LIST` | array ou JSON de array **não-vazio** | pertence à lista, case-insensitive |
| `IS_SET` | ignorado | campo presente e não-vazio |

Regras transversais do avaliador:

- **Campo ausente nunca casa** — inclusive em `NE`/`NOT_CONTAINS`: num motor de detecção, casar por ausência alarmaria todo evento de formato diferente. Presença se testa com `IS_SET`.
- **`field` é caminho plano** no evento normalizado (`normalized`), resolvido por lookup direto — sem `eval`, sem regex do usuário (`REGEX` fora do registry v1 por risco de ReDoS).
- Registry **fechado**: operador fora da lista é recusado na criação, na publicação e na instalação de pack.

## Parâmetros e configurações

| Parâmetro | Origem | Tipo | Default | Obrigatório | Uso | Fonte |
|---|---|---|---|---|---|---|
| `SCAN_FLOOR_MINUTES` | constante | int | `10` | — | piso absoluto de cadência de FONTE (emenda de 2026-08-10 à P3 do master; caiu de 15 para a detecção de silêncio caber em 10 min) | `srv/service.js` |
| `DIGEST_FLOOR_MINUTES` | constante | int | `15` | — | piso da cadência de DIGEST (ADR-0026) — constante PRÓPRIA desde 2026-08-19 | `srv/service.js` |
| `SCAN_CEILING_MINUTES` | constante | int | `1440` | — | teto de cadência (1 dia) | `srv/service.js` |
| `DRY_RUN_MAX_EVENTS` | constante | int | `5000` | — | teto duro de eventos por simulação | `srv/service.js` |
| `maxEvents` | request | int | `5000` | não | limita a janela da simulação (nunca acima do teto) | `dryRunRule` |

**Nenhuma variável de ambiente nova** nesta entrega. O piso de cadência **por tier** (`MIN_SCAN_MINUTES` de `TenantSettings`) ainda não é aplicado — ver Dívida técnica.

## Fluxos principais

1. **Conectar fonte** — o cliente cadastra a destination com `MAV.connectorType` na própria subaccount → cria `Sources` apontando para ela → guards de cadência aprovam ou rejeitam com 400 tipado.
2. **Escrever e publicar regra** — `UpsertSimpleRule` (não muda comportamento) → `dryRunRule` com `definition` inline para conferir o alcance → `publishRule` → a versão passa a valer para tudo que vier depois.
3. **Reverter** — `RuleVersions` mostra o histórico → `revertRule(rule, toVersionNo)` cria a versão nova com o snapshot antigo; a v1 permanece intacta.
4. **Adotar baseline** — `listContentPacks` → `installContentPack('btp-audit-baseline')` → 6 regras protegidas, já publicadas em v1.

## Exemplos

```http
### Publicar e simular
POST /main/publishRule
{ "rule": "1f0a…", "note": "vigilância de login" }
→ 200 { "rule": "1f0a…", "versionNo": 1, "publishedAt": "2026-08-07T20:14:02.113Z" }

POST /main/dryRunRule
{ "rule": "1f0a…", "windowFrom": "2026-08-01T00:00:00Z", "maxEvents": 1000 }
→ 200 { "evaluated": 412, "matched": 7, "sample": [ { "event": "…", "occurredAt": "…", "actorId": "…" } ] }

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
| `rule_definition_invalid` | 400 | operador fora do registry, `value` ausente, `IN_LIST` sem array, JSON malformado | conferir o snapshot com a tabela de operadores |
| `rule_not_published` | 409 | `dryRunRule(rule)` numa regra sem versão | publicar antes, ou simular com `definition` inline |
| `rule_version_conflict` | 409 | duas publicações da mesma regra ao mesmo tempo | repetir a chamada (a sequência de versões nunca fica com buraco) |
| `rule_version_not_found` | 404 | `revertRule` para versão inexistente | listar versões via navegação `Rules(<id>)/versions` |
| `rule_baseline_protected` | 403 | tentativa de remover/desativar/editar regra de baseline | baseline sai com o pack (desinstalação — futura) |
| `content_pack_not_found` / `content_pack_invalid` | 404 / 400 | `packId` fora do catálogo, ou arquivo do pack quebrado | `listContentPacks`; pack inválido não instala nada (tudo-ou-nada) |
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
- `dryRunRule` lê no máximo 5000 eventos por chamada e devolve amostra de 20.
- Desinstalar content pack não existe — baseline instalada permanece.
- `MAV.*` da destination não é validado nesta frente (a F4 valida ao conectar).

### Planos futuros

- F3: `Jobs` e a fila única passam a agendar varreduras usando `Sources.scanEveryMinutes`.
- F4: conectores leem a destination (`MAV.connectorType`), ingerem `Events` e alimentam watermark/orçamento.
- F5: avaliação contínua grava `Findings`, aplica cooldown e notifica.

### Fora do escopo deste documento

- Operação do ambiente e diagnóstico SQL: [runbook DEV](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
- Ciclo de vida de tenant (subscribe/grace/purge): [docs/runtime/lifecycle.md](../runtime/lifecycle.md).
