# PLAN — F2: Modelo de negócio do tenant + motor de regras com versões (MODELO_MOTOR)

**TL;DR:** Substituir o esqueleto `Items` pelo **núcleo de domínio do container do tenant** — as **6 entidades que o motor consome** (`Sources` como ponteiro para **BTP Destination**, `Rules`, `RuleSources`, `RuleVersions`, `ContentPacks`, `Events`; **sem OrgUnits, sem matrizes** — ADR-0015; minimalismo do operador: nada schema-only especulativo) — e entregar o **motor de regras**: avaliador que executa **sempre sobre `RuleVersions` publicadas**, `UpsertSimpleRule` + publicação + **reversão em 1 passo** + dry-run/simulação contra janela histórica, guards de cadência das `Sources` (400 tipado i18n) e **content packs** (estrutura + 1º pack com baseline protegida). Cadastro de sistema-fonte é **exclusivamente a destination BTP** (Additional Properties `MAV.*` — ADR-0019); auditoria oficial ativada (`@PersonalData` + `@cap-js/audit-logging` → ALS premium). Resultado observável: TC-CTX-3 e TC-CTX-12 verdes em runtime real (regra publicada → versão consultável por SQL bruto no container do tenant → simulação com matches sobre eventos de fixture).
**Status:** **Executado** *(aprovado em 2026-08-07 com duas emendas — destinations BTP como cadastro único + minimalismo de schema; executado e validado em runtime real no mesmo dia — ver nota de fecho)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME REAL — 2026-08-07 (nota de fecho)
>
> **Entregue e provado em us10-001, no container do tenant consumer:** modelo do motor (6 entidades ativas, `Items` removido), avaliador com registry fechado, ciclo `Upsert → publish → dryRun → revert` com versões **imutáveis** e content pack instalável. Provas com JWT do tenant e SQL bruto no container: cadência rejeitada nos 3 limites com código estável (`cadence_below_floor`/`cadence_above_ceiling`/`overlap_exceeds_interval`) e aceita em 15 min; versões `1 → 2 → 3(revert-to-1)` visíveis por `SELECT` no HANA, com a v1 intacta; avaliação sobre 4 eventos reais devolvendo `matched=2` na versão vigente, `1` em `CONTAINS destination`, `4` em `IS_SET` e **`0` em `NE` sobre campo ausente**; pack `btp-audit-baseline` com 6 regras protegidas (`rulesCreated=6` → repetição `0/skipped`), `DELETE` e `PATCH enabled=false` recusados com **403**; `$metadata` com as 6 entidades; upgrade de frota em **3,69 s/tenant**. Suíte local: **8 suítes, 0 FAIL** (13 units do avaliador + 16 casos de integração). Mutações **M1–M4** aplicadas e revertidas com hash conferido, cada uma derrubando só o caso previsto.
>
> **O que a execução ensinou sobre ESTE PLAN (9 findings — os 4 que mudam prática):** (F6) **defeito real de produto** pego pelo TC-F2-4 — guarda que extrai ID de `req.data`/`req.params` não cobre `DELETE`/`UPDATE` por where-clause; a forma correta é `SELECT.from(req.subject)`; (F7) `cds.tx()` em teste executa **direto no banco**, passando por cima dos handlers — a suíte inteira de rejeições dava falso verde até trocar por `srv.tx()`; (F8) `@PersonalData.EntitySemantics: 'Other'` **descartava o titular** em runtime (sem entidade `DataSubject` navegável) — anotação que compila não é trilha completa, só o log do plugin prova; (F4) o shape do erro de UNIQUE não era o suposto — `code` do sqlite é genérico, o discriminador é `errcode` numérico. Pitfalls §6.9/§6.10 registrados; F1/F5 ajustaram contrato de erro (snake_case pelo builder do repo) e nomes de operadores (`IN_LIST`/`IS_SET`, palavras reservadas em CDS).
>
> **Minimalismo aplicado (emenda do operador):** entraram **ativas** só as 6 entidades com consumidor nesta frente; `Jobs`, `Findings`, `Notifications`, `Extractions`, `Object*`, contadores e trio de IA nascem nas frentes donas. Dois blocos `PENDENTE-CONSUMIDOR(F4)` em `Sources` (watermark e orçamento) guardam o desenho sem materializar coluna — mecanismo agora normativo (invariante 11 do `AGENTS.md`).
>
> **Sucessor:** F3 — `PLAN_CTX_JOB_ORCHESTRATION` (ROTEIRO §4.4; a entidade `Jobs` nasce lá, junto com a mecânica). **Resíduo:** DT-CTX-TIER-FLOOR-01 (piso de cadência por tier, represada). **Ato do operador pendente:** promover o **ADR-0019** de Proposta a Aceita.
**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §2.2 (cardápio)/§4.4/§8-F2 · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.3 · F1 executada ([`done/PLAN_CTX_SAAS_MTXS.md`](PLAN_CTX_SAAS_MTXS.md)) · ADRs [0015](../../architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) (modelo limpo), [0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) (auditoria via plugin) e [**0019**](../../architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md) (destinations BTP como cadastro único — nasceu desta frente, P10; Status Proposta → operador promove) · **Pré-condição de ambiente:** entitlement **Audit Log premium** — **atribuído pelo operador em 2026-08-07** ✓.
**Escopo:** Schema (núcleo do motor — 6 entidades) | Service (motor de regras + guards) | Lib (avaliador) | Packs | Auditoria (plugin) | MTA (resource `auditlog`) | Emendas de minimalismo no master/ROTEIRO + ADR-0019 | Testes | Docs/API. **Sem** UI (F7), **sem** fila (F3 — inclusive a entidade `Jobs`, P1), **sem** conectores/ingestão/Destination Service (F4), **sem** `Findings` e mecânica de classify (F5), **sem** trigger HDI do `AiRuleChangeLog` (IA-F4).
**Arquivos afetados:**
- `db/schema.cds` — `Items`/`ItemStatus` saem; entram as 17 entidades do master §2.2 (§2)
- `srv/service.cds` — `MainService` (path `/main` mantido) passa a expor o modelo real + actions do motor (§3.1)
- `srv/service.js` — handlers: guards de cadência, validação de enum server-side (L10), actions de regra/pack (§4)
- `srv/lib/rule-evaluator.js` — **NOVO**: compilação/avaliação de regra simples (registry fechado de operadores) (§4.2)
- `srv/packs/btp-audit-baseline.v1.json` — **NOVO**: 1º content pack (§4.4)
- `srv/_i18n/messages.properties` — **NOVO**: textos dos erros tipados (TC-CTX-3)
- `package.json` — dep `@cap-js/audit-logging` (major travada na ETAPA 0 do PROMPT)
- `mta.yaml` — resource managed `mav-context-engine-auditlog` (`auditlog`/premium) + require no srv
- `test/lib/test-rule-evaluator.js`, `test/integration/test-rule-motor.js` — **NOVOS**
- `docs/architecture/adr/ADR-0019-*.md` — **NOVO** (P10); `docs/work/PLAN_CTX_MASTER.md` §2 + `docs/ROTEIRO_IMPLEMENTACAO.md` §4.3/§4.4 — emendas de minimalismo (P1)
- `docs/api/*` (doc das actions + coleção de requests + contrato `MAV.*`), `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` (janela de upgrade re-medida)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Minimalismo de schema (diretriz do operador, 2026-08-07):** nada **ativo** sem consumidor na própria frente — o que a frente prevê mas não consome entra **comentado** com `PENDENTE-CONSUMIDOR(<frente>)` (invariante 11 do `AGENTS.md`; [cap-backend §4](../../standards/cap-backend.md) regra 6). **Supersede** a leitura "todas nascem em F1/F2" do master §2 e o ROTEIRO §4.3-1/§4.4 (ambos emendados nesta frente) | F2 entrega **ativas só as 6 entidades do motor** (§2); `Jobs` nasce na F3, `Findings`/`Notifications`/`CooldownStates` na F5, `Extractions`/`Object*` na F6, contadores na frente que medir, trio de IA na IA-F* — sempre aditivo via `cds upgrade` (~2,8 s/tenant provado na F1). Campo previsto de frente futura pode ficar comentado no lugar exato, **fora** de testes/checklist/doc de API |
| P10 | **Cadastro de sistema-fonte EXCLUSIVAMENTE via BTP Destinations** (diretriz do operador, 2026-08-07 → **ADR-0019**): conexão (URL/auth/tipo) vive na destination do subaccount do provider, com **Additional Properties `MAV.*`** (`MAV.connectorType=AUDITLOG\|CPI\|IAS_CHANGELOG\|…`); o produto **não tem** tela/CRUD de conexão (a referência tinha 2 telas com o mesmo propósito — eliminado) | `Sources` guarda só o **ponteiro** (`destinationName` UNIQUE) + estado de produto (cadência, `enabled`); **sem `connectorType` persistido** (resolvido da destination quando o conector ler — F4); existência/leitura da destination e binding do Destination Service entram na F4; o wizard da F7 **lista** destinations filtradas por `MAV.connectorType` |
| P2 | **Sem OrgUnits, sem matrizes, sem discriminador de tenant; PKs naturais** (ADR-0015; contraexemplo Sentinel) | `RuleSources` N:N direto; `RuleVersions` com PK natural `(rule, versionNo)`; `grep -rniE "orgunit\|matrix\|RuleMatrices" db/ srv/` → **0** é invariante |
| P3 | **Avaliação sempre sobre `RuleVersions` publicadas** — nunca sobre `Rules` mutável (ADR-0015 §3) | O avaliador recebe o **snapshot** (`definition`); editar regra não muda comportamento até publicar; reversão = republicar versão anterior (1 passo) |
| P4 | **Trigger HDI append-only do `AiRuleChangeLog` NÃO nasce aqui** (ROTEIRO §4.3-2; entrega da IA-F4 com TC-CTX-24c) | A entidade nasce vazia e sem escritor (RuleOps é IA-F*); nenhum guard de trigger neste PLAN |
| P5 | **Auditoria pelo caminho oficial** (ADR-0018): `@PersonalData` + `@cap-js/audit-logging` + ALS **premium**; nenhuma integração manual | Resource `auditlog`/premium no mta; a cicatriz BR10 do Sentinel vira risco R1 com fallback explícito |
| P6 | **Guards de cadência do P3 do master**: piso 15 min, teto 1440 min, `overlap ≤ intervalo` → 400 tipado i18n (TC-CTX-3) | Vivem em `before CREATE/UPDATE Sources`; piso efetivo = `max(15, MIN_SCAN_MINUTES do tier)` (registry da F1, aplicado em leitura) |
| P7 | **Content pack é artefato versionado do produto** (master P7/§2.2): instalar = criar `Rules`+`RuleVersions` com origem `PACK` e flag `baselineProtected` herdada | Packs são arquivos JSON em `srv/packs/` (nunca CSV em `db/data` — CSV semearia TODO container no deploy); instalação é action idempotente por tenant |
| P8 | Serviço único `MainService` @path `/main` permanece (template/F1); split de serviços só quando a UI (F7) ou a IA (§11.1) exigirem | Renomear depois é barato (`@path` estável); evita superfície prematura |
| P9 | Operadores do avaliador formam **registry fechado v1**: `EQ, NE, CONTAINS, NOT_CONTAINS, IN, EXISTS` — sem REGEX na v1 (risco de ReDoS sem sandbox) | Operador fora do registry → 400 na criação/publicação; extensão futura = mudança no registry + testes (mesmo padrão do settings-registry da F1) |

---

## 1. Contexto

### 1.1 Estado atual

- `db/schema.cds:34` — única entidade `Items` (exemplo do template) + `type ItemStatus` (`:18`); campo `note` (`:38`) usado na F1 só para medir upgrade de frota.
- `srv/service.cds:12-13` — `MainService` @path `/main` projeta `Items`; `srv/service.js:42-82` — validação de enum server-side (L10) e action de exemplo.
- Multitenancy real operante (F1): tenant consumer `ACTIVE`, containers por assinatura, upgrade de frota via hook `upgrade-all`, diagnóstico por `cf ssh`+`hdb` (runbook §4).
- Plataforma (provider): `Tenants`/`TenantSettings`/`ProvisioningLog` + registry fechado de settings (`srv/lib/tenant-settings-registry.js`) — o knob `MIN_SCAN_MINUTES` já existe e ninguém o consome ainda.

### 1.2 Problema

O produto não tem domínio: nenhum cliente pode conectar fonte, escrever regra ou ver um finding — o container do tenant carrega um exemplo. Tudo que vem depois (fila F3, ingestão F4, classify/notify F5, UI F7, trilho de IA) consome este modelo e este avaliador; a F2 é o coração de domínio do portfólio (master §8) e destrava as demais frentes. Por que agora: a F1 entregou a fundação SaaS e o CI está ativo (o primeiro teste proibitivo roda em push/PR).

### 1.3 Objetivo (verificável)

1. `npx cds compile db --to json` lista exatamente as 6 entidades do §2 (e nenhuma outra — P1) e `grep -rniE "orgunit|matrix"` → **0**.
2. **TC-CTX-12 em runtime real (us10-001):** `UpsertSimpleRule` → `publishRule` → `SELECT` bruto no container do tenant mostra `RULEVERSIONS` com `versionNo=1` → `dryRunRule` sobre eventos de fixture retorna `matched ≥ 1` → após 2ª publicação, `revertRule` restaura o comportamento da v1 (simulação prova).
3. **TC-CTX-3 em runtime real:** `POST Sources` com `scanEveryMinutes=5` → **400** com código i18n estável; caso válido → 201.
4. Pack instalado: `installContentPack('btp-audit-baseline')` cria N regras com `origin='PACK'` e `baselineProtected=true`; re-execução **não duplica** (idempotente).
5. Upgrade de frota re-medido com o modelo completo (runbook atualizado; TC-CTX-9 continua verde).

---

## 2. Modelo de dados

Tudo no **container do TENANT** (`db/schema.cds`, namespace `mav.context`). O master §2.2 é o **cardápio-alvo**; pelo P1 (minimalismo), esta frente cria **somente o que o motor consome** — as demais entidades nascem nas frentes donas (`Jobs`→F3; `Findings`/`Notifications`/`CooldownStates`→F5; `Extractions`/`ObjectRegistry`/`ObjectAccessLog`→F6; `ConsumptionCounters`→primeira frente que medir; `AiTraces`/`AiRuleChangeLog`/`AiConsumptionCounters`→IA-F*). `Items`/`ItemStatus` **saem** (breaking aceito: nada os consome além do smoke da F1, que será substituído).

**As 6 entidades da F2 (todas com consumidor nesta frente):**

| Entidade | Chave | Campos (essência — enxutos pelo P1) | Notas |
|---|---|---|---|
| `Sources` **NOVA** | `cuid`, `managed` | `destinationName` (200) nn **UNIQUE** (ponteiro para a BTP Destination — P10), `scanEveryMinutes` int nn def 60, `scanOverlapMinutes` int nn def 5, `enabled` bool nn def true | Guards P6 no before (consumidor: TC-CTX-3). **Sem** `connectorType`/watermark/budget — chegam com os conectores (F4), lidos/derivados da destination (`MAV.*`) |
| `Rules` **NOVA** | `cuid`, `managed` | `name` (100) nn, `description` (1000), `field` (100) nn, `operator` enum P9 nn, `value` (1000), `criticality` enum `LOW\|MEDIUM\|HIGH\|CRITICAL` nn def `MEDIUM`, `cooldownMinutes` int nn def 60, `notify` bool nn def true, `enabled` bool nn def true, `origin` enum `USER\|PACK\|AI` nn def `USER`, `baselineProtected` bool nn def false, `pack` → ContentPacks, `currentVersionNo` int, `sources` = composição de `RuleSources` | `cooldownMinutes`/`notify` são **definição da regra** (entram no snapshot que a F5 consome), não mecânica |
| `RuleSources` **NOVA** | `(rule, source)` naturais | — | N:N direto (ADR-0015 §3); vazio = regra vale para todas as fontes |
| `RuleVersions` **NOVA** | **`(rule, versionNo)`** naturais | `definition` LargeString (snapshot JSON) nn, `publishedAt` ts nn, `publishedBy` (255) nn, `origin` enum, `note` (500) | **Imutável por contrato** (service sem UPDATE/DELETE; trigger é IA-F4); reversão = INSERT de versão nova com snapshot antigo |
| `ContentPacks` **NOVA** | `packId` String(60) | `name` (100), `area` enum `SECURITY\|BASIS\|IDENTITY\|S4`, `version` (20), `baselineProtected` bool nn, `installedAt` ts, `rulesCreated` int | Linha = pack **instalado neste tenant**; o catálogo vem dos arquivos `srv/packs/*.json` |
| `Events` **NOVA** | `cuid` | `source` → Sources nn, `nativeEventId` (255) nn, `payloadHash` (64) nn, `occurredAt` ts nn, `actorId` (255) **@PersonalData**, `normalized` LargeString nn (JSON plano — o que o avaliador lê) | `@assert.unique.idempotency: [source, nativeEventId, payloadHash]`; populada por fixture até F4; **@readonly** na API. Campos discretos extras (`action`, `objectType`…) só quando um consumidor indexar (F5/F7) — hoje vivem dentro de `normalized` |

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Items` / `ItemStatus` | **Existentes — REMOVIDOS neste PLAN** | `db/schema.cds:18,34` |
| 6 entidades acima | **NOVAS (criadas neste PLAN)** | `db/schema.cds` (destino) |
| `rule-evaluator.js` | **NOVA (criada neste PLAN)** | `srv/lib/rule-evaluator.js` |
| `tenant-settings-registry.js` (`MIN_SCAN_MINUTES`) | **Existente** | `srv/lib/tenant-settings-registry.js` (F1) |
| `Findings`, `Jobs`, demais do cardápio | **Não criadas aqui — frente dona registrada acima (P1)** | master §2.2 (cardápio) |

---

## 3. Arquitetura — decisões

### 3.1 Forma do snapshot e da reversão (decisão central)

| Critério | **A — snapshot JSON completo em `RuleVersions.definition`; reversão = INSERT de versão nova (escolhida)** | B — versão como diff/ponteiro para `Rules` |
|---|---|---|
| Estabilidade da avaliação | Avaliador lê 1 campo autossuficiente; regra pode mudar/sumir sem afetar histórico | Reconstruir estado = join + replay; regra deletada quebra o ponteiro |
| Reversão em 1 passo (ADR-0015) | INSERT copiando o `definition` antigo; `currentVersionNo` atualizado | UPDATE in place — perde a trilha de que houve reversão |
| Diff na UI/Change Gate (§11.4) | diff entre dois JSONs endereçáveis | precisa reconstruir os dois lados |

**B rejeitada:** log/diff não entrega snapshot estável, versão endereçável nem reversão em 1 passo (ADR-0015, alternativa 2 — mesma razão). **A escolhida** — invariantes que a protegem: `definition` contém TUDO que o avaliador precisa (`field/operator/value/criticality/cooldownMinutes/notify/sources[]`); o service **não expõe** UPDATE/DELETE em `RuleVersions` (imutabilidade por contrato até o trigger da IA-F4); `versionNo = max(versionNo)+1` sob a UNIQUE da PK natural.

### 3.2 Tabela de corrida — `publishRule` × `revertRule` sobre o mesmo `rule`

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `publishRule` (novo) | ação humana | `max(versionNo)+1` do rule | INSERT `RuleVersions(rule, N+1)` |
| `revertRule` (novo) | ação humana | idem (snapshot de versão antiga) | INSERT `RuleVersions(rule, N+1)` |

Concorrência simultânea dos dois no mesmo `rule`: ambos calculam `N+1`; a PK natural `(rule, versionNo)` faz o segundo INSERT falhar → **409 tipado** (`VERSION_CONFLICT`; cliente re-tenta) — divergência aceita: perder a corrida custa um retry, nunca uma versão fantasma (TC-F2-3). Nenhum caminho da F1 (hooks/sweep, container do provider) alcança estas linhas.

### 3.3 Diagrama (ASCII)

```
BTP cockpit: Destinations (+ Additional Properties MAV.*)   ← cadastro do SISTEMA (P10/ADR-0019)
        │ (F2 só guarda o ponteiro; leitura real é F4)
MainService (/main, OData V4)                       srv/lib/rule-evaluator.js
  Sources  (ponteiro destinationName + guards P6)      compile(definition) → predicate
  Rules    (CRUD; editar ≠ publicar)                     · registry fechado P9
  RuleVersions (RO) · Events (RO) · ContentPacks (RO)    · avalia SEMPRE snapshot (P3)
  actions:                                                       ▲
   UpsertSimpleRule ─▶ Rules                                     │
   publishRule ──▶ snapshot ─▶ INSERT RuleVersions (N+1) ────────┤
   revertRule ───▶ snapshot da versão alvo ─▶ INSERT (N+1) ──────┤
   dryRunRule ───▶ Events da janela ─▶ evaluator ─▶ {matched, sample} (sem persistir)
   installContentPack ─▶ srv/packs/*.json ─▶ Rules+RuleVersions (origin PACK,
                                             baselineProtected herdada) — idempotente
@PersonalData + @cap-js/audit-logging ─▶ ALS premium (binding -auditlog)
```

---

## 4. Implementação

### 4.1 `db/schema.cds` — substituição integral

`Items`/`ItemStatus` (`db/schema.cds:18-38`) saem; entram os `type`s enum (`RuleOperator`, `Criticality`, `RuleOrigin`, `PackArea` — **só os consumidos**, P1) e as 6 entidades do §2 — enums sempre como `type` nomeado (validação server-side L10, padrão do template preservado). Aspectos `cuid, managed` no núcleo; PKs naturais onde o §2 marca; `@assert.unique` para a idempotência de `Events` e o `destinationName` de `Sources`.

### 4.2 `srv/lib/rule-evaluator.js` — NOVO (função pura, node puro)

```js
compile(definition) → { test(normalizedEvent) → boolean }
// - definition: JSON do snapshot (P3); valida operador contra o REGISTRY (P9)
// - resolução de campo: lookup plano normalizedEvent[field] (sem eval, sem regex)
// - EQ/NE: string case-insensitive · CONTAINS/NOT_CONTAINS: substring CI
// - IN: value é array · EXISTS: campo presente e não-vazio
// - definition inválida → throw tipado (nunca avalia "meio certo")
evaluate(definition, events, { maxSample = 20 }) → { evaluated, matched, sample }  // dryRun
```

Guarda E call site: registry de operadores em `rule-evaluator.js` (guarda) + `dryRunRule`/`publishRule` validando na entrada (call sites) — teste discriminador com operador fora do registry (TC-F2-1).

### 4.3 `srv/service.cds` + `srv/service.js` — motor

- Projeções: `Sources`, `Rules` (CRUD), `RuleVersions`/`Events`/`ContentPacks` (`@readonly`).
- `before CREATE/UPDATE Sources`: P6 (piso/teto/overlap; piso efetivo = `max(15, MIN_SCAN_MINUTES do tier)`) → `req.reject(400, '<código i18n>')` — códigos estáveis: `CADENCE_FLOOR`, `CADENCE_CEILING`, `OVERLAP_GT_INTERVAL`.
- `before DELETE Rules` e toggle `enabled=false`: `baselineProtected` → **403 tipado** `BASELINE_PROTECTED` — regra baseline sai só com desinstalação de pack (fora de escopo F2; declarado na doc de API).
- Actions (assinaturas no `.cds`; validação de enum reusa o padrão L10 de `srv/service.js:50`):
  `UpsertSimpleRule(payload) → Rule` · `publishRule(ruleId, note) → versionNo` · `revertRule(ruleId, toVersionNo) → versionNo` · `dryRunRule(ruleId?, definition?, windowFrom, windowTo, maxEvents=5000) → {evaluated, matched, sample}` · `installContentPack(packId) → {rulesCreated, skipped}` · function `listContentPacks() → catálogo+estado de instalação`.
- `RuleVersions` sem nenhum handler de escrita — imutabilidade por contrato (§3.1).

### 4.4 `srv/packs/btp-audit-baseline.v1.json` — 1º pack

Área `SECURITY`, `baselineProtected: true`, ~6 regras sobre eventos AUDITLOG BTP normalizados (falha de login repetida, mudança de destination, mudança de role collection, mudança de trust/IdP, criação de usuário, criação de service key). Formato: `{ packId, name, area, version, baselineProtected, rules: [definition…] }` — o **mesmo shape** do snapshot (P3), validado pelo evaluator na instalação (pack inválido não instala nada — tudo-ou-nada).

### 4.5 Auditoria (ADR-0018)

`@PersonalData` em `Events.actorId` e `ObjectAccessLog.userId` (+ `EntitySemantics`/`FieldSemantics` exigidas pelo plugin); dep `@cap-js/audit-logging` (major travada na ETAPA 0 do PROMPT); `mta.yaml`: resource `mav-context-engine-auditlog` (`auditlog`/**premium**) + require no `srv`. Smoke: leitura de `Events` com `actorId` → registro visível no Audit Log viewer do subaccount.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-F2-1 (unit) | Evaluator: cada operador do registry P9 (happy + negativo) | eventos sintéticos | `compile().test(e)` | matriz de verdade completa; operador fora do registry → throw |
| TC-F2-2 (unit) | Evaluator: definition inválida / campo ausente | snapshot corrompido | `compile()` / `test()` | throw tipado; `EXISTS` false para campo vazio |
| TC-CTX-3 (integr.) | Guards de cadência | tenant sqlite | `POST Sources` com 5 / 1500 / overlap>intervalo | **400** com código i18n estável; caso válido → 201 |
| TC-CTX-12 (integr.) | Regra → versão → avaliação → reversão | fixture de `Events` | Upsert → publish → dryRun → editar+publish v2 → dryRun → revert p/ v1 → dryRun | v1 e v2 com `matched` distintos; pós-revert = comportamento da v1; `versionNo` 1, 2, 3 |
| TC-F2-3 (integr.) | Corrida de publicação (§3.2) | 2 publish simultâneos no mesmo rule | `Promise.all` | um 200, outro **409** `VERSION_CONFLICT`; sequência de versões sem buraco |
| TC-F2-4 (integr.) | Pack: instalação, idempotência, baseline | — | `installContentPack` ×2; `DELETE` em regra baseline | N regras `origin='PACK'` criadas; 2ª chamada `{rulesCreated: 0}`; DELETE → **403** `BASELINE_PROTECTED` |
| TC-F2-5 (integr.) | Dry-run não persiste | fixture | `dryRunRule` | COUNT de `RuleVersions` e `Events` inalterados; `sample ≤ 20` |
| TC-F2-6 (integr.) | L10: enum inválido no CREATE | — | `POST Rules` com operator `LIKE` | **400** server-side (nunca persiste) |

Isolamento de tenant: coberto estruturalmente pela F1 (TC-CTX-4, credencial por container) — sem caso novo; o modelo não introduz discriminador (P2).

### 5.2 Cadeia de observação — publicar regra e ver a simulação responder

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | `publishRule(ruleId)` | OData 200 → `{versionNo: 1}` | `cf logs mav-context-engine-srv` |
| 2 | Versão persistida no container DO TENANT | **SQL bruto** (runbook §4, `cf ssh`+hdb): `SELECT versionNo, publishedBy FROM RULEVERSIONS WHERE rule_ID = '…'` → `1` | schema errado no tenant → validação F16 (resources do sidecar) |
| 3 | `dryRunRule` sobre fixture | OData 200 → `{evaluated: N, matched ≥ 1, sample: […]}` | evaluator (TC-F2-1/2) |
| 4 | Renderização final | **F7** (UI de regras/versões) — a cadeia desta frente termina no OData, por desenho (a cadeia A completa do master nasce em F5/F7) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Binding do `auditlog`/premium falhar na prática (cicatriz BR10 do Sentinel: plano não-bindable na região) | Deploy da F2 trava | R6 da F1 confirmou o premium em CF-US10; validar o binding no primeiro deploy da frente; fallback documentado: plugin desativado por perfil até o operador acionar a SAP — o restante da F2 não depende dele |
| R2 | Upgrade de frota com o modelo novo falhar em tenant vivo | Janela de upgrade cresce | Mudança aditiva exceto a remoção de `Items` (tabela vazia em todos os tenants); re-medir TC-CTX-9 e registrar no runbook |
| R8 | Contrato `MAV.*` das destinations sem validador até a F4 (destination mal cadastrada só aparece ao conectar) | Fonte "conectada" que nunca lê | ADR-0019 fixa o contrato (chaves, valores, exemplos); doc de API da F2 publica o formato; a F4 valida na leitura e o wizard da F7 filtra pelo contrato |
| R3 | Corrida de `versionNo` gerar versão duplicada | Histórico corrompido | PK natural `(rule, versionNo)` + 409 tipado (§3.2; TC-F2-3) |
| R4 | Operador malicioso/regex no avaliador (ReDoS/injeção) | Worker de classify (F4+) herdaria o risco | Registry fechado P9 sem REGEX; `field` por lookup plano (sem `eval`); pack validado na instalação |
| R5 | Seeds acidentais: pack como CSV em `db/data` semearia TODOS os containers no deploy | Regras fantasma em tenant novo | Packs só em `srv/packs/*.json`; checklist `ls db/data` → vazio |
| R6 | Chave composta de `RuleVersions` na API (pitfall §6.6: key predicate completo) | Consumo da UI/coleção quebra | Doc de API com URLs completas de exemplo; leitura preferencial via navegação `Rules → versions` |
| R7 | `dryRunRule` sobre janela gigante | Timeout/memória no srv | `maxEvents` default 5000 (teto duro) + janela obrigatória; contrato na doc de API |

---

## 7. Checklist

- [ ] `grep -rniE "orgunit|matrix|RuleMatrices" db/ srv/` → **0** (ADR-0015 §5)
- [ ] `grep -c "^entity " db/schema.cds` → **6** · `grep -cn "entity Jobs\|entity Findings\|connectorType" db/schema.cds` → **0** (P1/P10 — nada especulativo) · `grep -n "Items" db/schema.cds srv/service.cds` → 0
- [ ] Emendas de minimalismo aplicadas: master §2 (nota P1 + grep "todas nascem" reescrito) e ROTEIRO §4.3-1/§4.4 (pré-condição da F3 = "F2 executada"); ADR-0019 criado e no índice de ADRs
- [ ] `npx cds compile db --to json | grep -c '"Tenants"'` → **0** (modelo de plataforma não vazou — Diretiva 9 da F1)
- [ ] `tar -tzf gen/mtx/sidecar/_main/resources.tgz | grep -c 'platform'` → **0** E lista as tabelas novas do tenant (validação F16, por NOMES de arquivo)
- [ ] Guarda E call site do registry de operadores: `srv/lib/rule-evaluator.js:<linha>` E `srv/service.js:<linha>` (colar ambos); mutação "operador fora do registry aceito" → TC-F2-1 FALHA
- [ ] Guarda E call site do baseline: `srv/service.js:<linha do 403>` E TC-F2-4 provando por mutação
- [ ] Imutabilidade por contrato: `grep -n "UPDATE.*RuleVersions\|DELETE.*RuleVersions" srv/` → 0 fora de comentário
- [ ] `ls db/data` → vazio (R5) · `ls srv/packs/btp-audit-baseline.v1.json` → existe
- [ ] `grep -c "@PersonalData" db/schema.cds` → ≥2 · dep `@cap-js/audit-logging` no `package.json` · resource `auditlog` no `mta.yaml`
- [ ] `npm test` → 0 FAIL (suítes F0/F1 sem regressão; contrato 0/42/FAIL) · `npm run lint:docs` → exit 0
- [ ] Runtime us10-001: objetivos 1.3-2/3/4 com outputs colados; TC-CTX-9 re-medido (runbook atualizado)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Emendas de minimalismo no master §2 e ROTEIRO §4.3/§4.4 + ADR-0019 (destinations BTP — /new-adr) | `docs/work/PLAN_CTX_MASTER.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/architecture/adr/` |
| 1 | Schema do núcleo (6 entidades, §4.1) + compile verde + validação F16 do pacote do sidecar | `db/schema.cds` |
| 2 | Avaliador + units TC-F2-1/2 (§4.2) | `srv/lib/rule-evaluator.js`, `test/lib/test-rule-evaluator.js` |
| 3 | Serviço: projeções, guards P6, L10, actions, i18n (§4.3) | `srv/service.cds`, `srv/service.js`, `srv/_i18n/messages.properties` |
| 4 | Estrutura de packs + 1º pack + install idempotente (§4.4) | `srv/packs/btp-audit-baseline.v1.json`, `srv/service.js` |
| 5 | Auditoria: anotações + plugin + mta (§4.5) | `db/schema.cds`, `package.json`, `mta.yaml` |
| 6 | Integração local (cds.test sqlite, padrões da F1: log no fd 2, sweep off) — TC-CTX-3/12, TC-F2-3/4/5/6 | `test/integration/test-rule-motor.js` |
| 7 | Doc de API das actions + coleção de requests (mesma janela — PROMPT_GUIDE §6.3); runbook com upgrade re-medido | `docs/api/*`, runbook |
| 8 | Build, deploy, upgrade de frota medido, smoke runtime dos objetivos 1.3 (outputs colados) | — |
| 9 | Suítes e lints finais vs baseline (§7); findings/DTs na tabela do PROMPT | — |

---

**§9 Frontend — não se aplica:** a F2 não inclui app UI5 (UI integral nasce na F7; a superfície desta frente termina no OData V4 + coleção de requests).
