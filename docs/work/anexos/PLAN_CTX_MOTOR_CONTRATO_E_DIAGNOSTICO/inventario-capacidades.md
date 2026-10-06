# Inventário de capacidades do motor de regras — SENTINEL × CTX

As 50 capacidades da lista fechada do [PLAN E1 §4.8](../../done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md), cada uma com âncora `arquivo:linha` medida nos dois checkouts em 2026-09-16, sua classe e a entrega dona.

## 1. Como ler

**Classe** responde "o CTX tem isto?", em quatro valores:

- **existe** — capacidade presente nos dois, com a mesma intenção.
- **falta** — presente no SENTINEL, ausente no CTX, e o CTX quer.
- **divergência deliberada** — diferente por decisão registrada; a linha cita a ADR ou o PLAN que decidiu.
- **outro domínio** — não é do motor; pertence a adaptador, conteúdo ou tela de outro app.

**Entrega dona** é quem fecha o que falta: `E1`…`E5` do [master](../../done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §4, ou `—` quando nada há a fazer.

Ausência é provada com o comando que a mediu, na coluna do produto. As linhas do SENTINEL são do checkout irmão `../sentinel` e `../sentinel-shell`; as do CTX, deste repositório e de `../mav-context-engine-shell`.

## 2. Condição

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Composição `all`/`any`/`not` | `srv/lib/rule-evaluator.js:73-83` | `srv/lib/rule-evaluator.js:143-153` | existe | — |
| 15 operadores de folha | `srv/lib/rule-evaluator.js:124-210` (switch) | `srv/lib/rule-evaluator.js:193-287`; conjunto em `:99` | existe | — |
| `valueField` (campo a campo) | `srv/lib/rule-evaluator.js:40`, `:112-118` | `srv/lib/rule-evaluator.js:106`, `:174-191` | existe | — |
| Prefixo `(?i)` e teto de regex (500) | `srv/lib/rule-evaluator.js:36`, `:152-158` | `srv/lib/rule-evaluator.js:93`, `:224-241` | existe | — |
| Teto de nome de campo (200) | `srv/lib/rule-evaluator.js:37`, `:96` | `srv/lib/rule-evaluator.js:94`, `:166` | existe | — |
| Campo ausente em `eq`/`neq` | `srv/lib/rule-evaluator.js:124-131` — a guarda de ausência vale **só** em modo `valueField`; com `value` literal, `coerceStr(undefined)` vira `'undefined'` e casa | `srv/lib/rule-evaluator.js:194-205` — nunca casa, nos dois modos | divergência deliberada ([ADR-0033](../../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) r.3) | — |
| `notIn` com campo ausente | `srv/lib/rule-evaluator.js:140-142` | `srv/lib/rule-evaluator.js:214-216` | existe | — |
| Validação estrutural na porta de escrita | não existe — `rg -c "assertShape\|validateShape" srv/lib/rule-evaluator.js` → 0 | `srv/lib/rule-evaluator.js:312-416`, aplicada em 6 portas de `srv/service.js` | divergência deliberada (ADR-0033 r.3) | — |
| Limites de profundidade e de nós | não existe — `rg -c "MAX_WHEN_DEPTH" srv/lib/rule-evaluator.js` → 0 e `MAX_WHEN_NODES` → 0 | `srv/lib/rule-evaluator.js:95-96`, `:314-319` | divergência deliberada (ADR-0033 r.3) | — |

## 3. Agregação

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Janela `m`/`h` ancorada na época | `srv/lib/record-preprocess.js:339-359` | `srv/lib/aggregate-matcher.js:60-66`; teto em `:37` | existe | — |
| `groupBy` | `srv/lib/aggregate-matcher.js:33-38` | `srv/lib/rule-evaluator.js:461-475` (validação), `aggregate-matcher.js` (chave do grupo) | existe | — |
| Métricas `count` / `distinctCount` | `srv/lib/aggregate-matcher.js:50`, `:60-92` | `srv/lib/aggregate-matcher.js:52` | existe | — |
| Limiar `gte`/`gt`/`eq` | `srv/lib/aggregate-matcher.js:51-55`, `:100` | `srv/lib/aggregate-matcher.js:49` | existe | — |
| Disparo único por janela e grupo | `srv/lib/aggregate-store.js:98` (UPSERT `DO UPDATE … WHERE fired=false`) | `srv/lib/classifier.js` (escrita condicional no banco) | existe | — |
| Contagem exactly-once por livro | não existe — `rg -c "Contribution" db/schema.cds` → 0 | `db/schema.cds:681` (`AggregateContributions`), `srv/lib/classifier.js:61` | divergência deliberada ([ADR-0036](../../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md)); o CTX vai além | — |
| `firstMatchWins` | `srv/lib/rule-evaluator.js:411-413`; `db/schema.cds:66` | `db/schema.cds:310`, `:386`; `srv/lib/classifier.js:470` | existe | — |

## 4. Metadados

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Identificador natural da regra | `db/schema.cds:82` — `ruleId String(80)`, parte da **chave** | `db/schema.cds:274` — `ruleKey String(60)`, coluna comum; a chave é o `ID` técnico | divergência deliberada ([ADR-0030](../../../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md)) | — |
| `classId` (classe taxonômica) | `db/schema.cds:87` | não existe — `rg -c "classId" db/schema.cds` → 0 | falta | E2 |
| Escala de severidade | `db/schema.cds:88` (`critLevelId String(10)`) + entidade própria `CriticalityLevels` `:194-200` com `rank` | `db/schema.cds:38-43` — enum fechado `LOW/MEDIUM/HIGH/CRITICAL` | divergência deliberada; o mapeamento explícito entre as escalas é decisão de política | E2 |
| `bucket` (agrupamento operacional) | `db/schema.cds:98` | não existe em `Rules` — os acertos de `bucket` em `db/schema.cds` são do object store (`:773`, `:797`, `:840`) | falta | E2 |
| `appliesToCategory` | `db/schema.cds:92` | não existe — `rg -c "appliesToCategory" db/schema.cds` → 0 | falta | E2 |
| `ruleType` (`event`/`aggregate`) | `db/schema.cds:97` — coluna própria | derivado da definição: `srv/lib/rule-evaluator.js:554`, `:575` devolvem `kind` | divergência deliberada — coluna e definição discordariam; a definição manda | — |
| `enabled` | `db/schema.cds:106` | `db/schema.cds:268` | existe | — |
| `description` | `db/schema.cds:91` | `db/schema.cds:243` | existe | — |
| Afinidade de conector na regra | não existe em `Rules` — o único `connectorType` do schema está em `TechDestinations` (`db/schema.cds:222`, campo `:238`) | `db/schema.cds:264` (`Rules.connectorType`), propagado ao snapshot em `srv/lib/rule-definition.js:88` | divergência deliberada — o CTX vai além (frente de afinidade, 2026-09-16) | — |

## 5. Políticas

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| `notify` | `db/schema.cds:100` | `db/schema.cds:266` | existe | — |
| Canal de aviso na regra | `db/schema.cds:101` (`notifyChannel`) | não existe em `Rules`; o canal é da **matriz**: `db/schema.cds:342` (`notificationChannel`) | divergência deliberada ([ADR-0024](../../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md): a matriz é quem tem público) | — |
| Cooldown de supressão | `db/schema.cds:103` — `dedupCooldownSec` em **segundos** | `db/schema.cds:265` — `cooldownMinutes` em **minutos** | divergência deliberada de unidade; conversão exata sem arredondamento silencioso | E2 |
| Chave de supressão por atributos | `db/schema.cds:104` (`dedupKeyFields`) + `srv/lib/rule-evaluator.js:261-268` | não existe — `rg -c "dedupKeyFields" srv db` → 0; a chave é fixa `matriz#regra` com a fonte implícita no job: `srv/lib/classifier.js:774` | falta | E2 |
| Overrides por vínculo | `db/schema.cds:132-137` — **seis**: criticidade, bucket, aviso, canal, cooldown e chave de dedup | `db/schema.cds:368-370` — **três**: criticidade, aviso e cooldown | falta (parcial) | E2 |
| `sortOrder` do vínculo | `db/schema.cds:129` | `db/schema.cds:367` | existe | — |

## 6. Autoria

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Construtor de condição | `apps/admin_rules/webapp/view/fragments/RuleBuilder.fragment.xml:21-83` — grupo **plano** `all`/`any`, sem `not` e sem aninhamento | não existe — o editor só monta `field`/`operator`/`value`: `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:926-941` | falta | E3 |
| Editor JSON alternativo | `apps/admin_rules/webapp/view/RuleObjectPage.view.xml:218` (`sbEditorMode`) | não existe | falta | E3 |
| Diff rascunho × publicado | `apps/admin_rules/webapp/view/RuleObjectPage.view.xml:228`, `:249-270` | parcial: compara só as três colunas v1 — `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:591-592` | falta (parcial) | E3 |
| Pretty-print | `apps/admin_rules/webapp/view/RuleObjectPage.view.xml:233` | não existe | falta | E3 |
| Validar definição | `apps/admin_rules/webapp/controller/RuleObjectPage.controller.ts:628` — valida **no navegador** | não existe; a recusa só chega ao salvar | falta | **E1** (servida), E3 consome |
| Resumo legível da regra | `apps/admin_rules/webapp/controller/RuleObjectPage.controller.ts:822` (`generateRuleSummary`, no navegador) | parcial e só v1: `apps/ctx-rules/webapp/model/formatter.js:168-186`; devolve vazio sem `field` | falta | **E1** (servido), E3 consome |
| Campos referenciados | `apps/admin_rules/webapp/controller/RuleObjectPage.controller.ts:823` (`extractReferencedFields`) | não existe | falta | **E1** (servido), E3 consome |
| Perfis de campo por conector | `apps/admin_rules/webapp/model/ruleDefinitionMeta.json` — 78 campos e 11 perfis, **estáticos no app** | catálogo servido e gerado do normalizador: `srv/lib/rule-attributes.js:45-54`, `srv/service.cds:470` | divergência deliberada ([ADR-0039](../../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) r.2: o app não mantém lista); presença por adaptador é da E4 | E4 |
| Simulação com amostra colada | `apps/admin_rules/webapp/view/fragments/DryRunSection.fragment.xml:13-15`; avalia no navegador (`controller:1354`) | só sobre eventos já ingeridos: `srv/service.js:1223-1355` | falta | E2 |
| Criar, duplicar e excluir | `apps/admin_rules/webapp/controller/RulesList.controller.ts:658`, `:700` | `apps/ctx-rules/webapp/controller/RulesList.controller.js:354`; `RuleObjectPage.controller.js:832`, `:854` | existe | — |
| Histórico de versões da regra | não existe como entidade — `rg -c "entity RuleVersions" db/schema.cds` → 0; a regra tem só `status` draft/published (`db/schema.cds:109`) | `db/schema.cds:430` (`RuleVersions`, imutável) + `revertRule` em `srv/service.js:1086` | divergência deliberada ([ADR-0024](../../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)); o CTX vai além | — |

## 7. Diagnóstico

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Atributos avaliados do achado | `apps/audit_findings/webapp/view/fragments/EvaluatedAttributes.fragment.xml:30-46`; `controller/Findings.controller.ts:1049` | não existe **por decisão**: `db/schema.cds:565-566` — o contexto é reconstituído de `Events.normalized` pela camada de IA | divergência deliberada (IA-F1) | — |
| Correspondências relacionadas do evento | `apps/audit_findings/webapp/view/fragments/RelatedMatches.fragment.xml:92-175` | não existe | outro domínio — é tela de achados (`ctx-findings`), não do motor | — |
| `warnings` de avaliação | `srv/lib/rule-evaluator.js:219-227` | `srv/lib/rule-evaluator.js:122-127` | existe | — |
| Sinal de amostra truncada | não existe no dry-run — `rg -c "truncated" srv/lib/rule-evaluator.js` → 0 | `srv/service.js:1336`, `:1351`; contrato em `srv/service.cds:526` | divergência deliberada; o CTX vai além | — |
| Amostra do resultado | resultado cru em `TextArea` — `apps/admin_rules/webapp/view/fragments/DryRunSection.fragment.xml:45` | `srv/service.cds:531` (`DryRunSample`), `srv/service.js:1354` | existe | — |
| Explicação por nó da árvore | não existe — `rg -c "function explain\|nodeResult" srv/lib/rule-evaluator.js` → 0 | não existe | falta | **E1** |

## 8. Enriquecimento (fora do motor)

| Capacidade | SENTINEL | CTX | Classe | Entrega |
|---|---|---|---|---|
| Derivados por categoria no produtor | `srv/lib/record-preprocess.js:150` (`enrichRecord`), com blocos para AuditLog, CPI, CF, IAS e S4 | mappers sem blocos por categoria: `srv/connectors/normalize.js:616` (`mapAuditlog`), `:736` (`mapS4Event`), `:829` (`mapCfEvent`); `isSystemUser` existe só no AUDITLOG (`:205`, `:463-471`) | outro domínio — é contrato do adaptador, não do motor; é a `DT-CTX-VOCABULARIO-POR-CONECTOR-01` | E4/E5 |
| Vocabulário por conector | `apps/admin_rules/webapp/model/ruleDefinitionMeta.json` (`fieldProfiles`, 11 perfis estáticos) | registry derivado: `srv/connectors/normalize.js:988` (`FIELD_LISTS`) → `srv/lib/rule-attributes.js:45` | outro domínio — declaração do adaptador | E4 |

## 9. Portão da E2

As oito capacidades cuja entrega dona é a **E2**, que o PLAN `PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO` consome como escopo de partida. Seis estão classificadas `falta`; duas são `divergência deliberada` que exige mapeamento explícito, e por isso entram no portão.

| # | Capacidade | Seção | Classe | O que a E2 decide |
|---|---|---|---|---|
| 1 | `classId` | §4 | falta | se o CTX ganha classe taxonômica e com que domínio |
| 2 | Escala de severidade | §4 | divergência | mapeamento `P0–P3`/`rank` ↔ `LOW..CRITICAL`, sem descartar metadado |
| 3 | `bucket` | §4 | falta | agrupamento operacional da regra |
| 4 | `appliesToCategory` | §4 | falta | recorte declarado de categoria |
| 5 | Cooldown em unidade explícita | §5 | divergência | conversão exata segundos ↔ minutos, sem arredondamento silencioso |
| 6 | Chave de supressão por atributos | §5 | falta | equivalente de `dedupKeyFields`, com ciclo de vida do estado novo |
| 7 | Overrides por vínculo | §5 | falta | os três que faltam: bucket, canal e chave de supressão |
| 8 | Simulação com amostra colada | §6 | falta | o segundo contexto de simulação, sobre evento fornecido na hora |

Quatro capacidades `falta` são desta entrega e fecham na **E1**: validar definição, resumo legível e campos referenciados (§6), mais a explicação por nó (§7). Quatro são da **E3**, que as consome depois de E1 e E2: construtor, editor JSON, diff completo e pretty-print (§6). Nenhuma capacidade `falta` pertence à E4: o que a E4 deve é a presença por adaptador no catálogo (classificada divergência em §6) e o vocabulário por conector (outro domínio, §8).

## 10. Contagem

| Classe | Capacidades |
|---|---|
| existe | 19 |
| divergência deliberada | 14 |
| falta | 14 |
| outro domínio | 3 |
| **total** | **50** |

Distribuição das 14 que faltam: 4 na E1, 6 na E2, 4 na E3. O portão da §9 lista oito itens porque soma às seis da E2 as duas divergências de política que exigem decisão explícita antes de implementar.

**Oito** das 14 divergências deliberadas são casos em que o **CTX vai além** do produto de referência, cada uma nomeada: semântica de ausência em `eq`/`neq` (§2), validação estrutural na escrita (§2), limites de profundidade e nós (§2), contagem exactly-once (§3), afinidade de conector na regra (§4), histórico imutável de versões da regra (§6), catálogo de campos servido em vez de estático no app (§6) e sinal de amostra truncada (§7). Nenhuma delas é candidata a alinhamento.

As outras seis são diferenças de desenho sem juízo de superioridade: identificador natural, escala de severidade, `ruleType` derivado da definição, canal na matriz em vez da regra, unidade do cooldown e os atributos avaliados do achado — esta última é a única em que o produto de referência oferece algo que o CTX decidiu **não** ter (a camada de IA reconstitui o contexto do evento normalizado).
