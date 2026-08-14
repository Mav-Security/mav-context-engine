# PLAN — Retenção e housekeeping das tabelas do tenant (expurgo por janela via fila única)

**TL;DR:** Hoje **nenhuma tabela do tenant tem expurgo** (`grep "DELETE.from" srv/` → 2 hits, ambos restauração de matriz — `srv/service.js:1131`, `srv/lib/pack-sync.js:508`): `Events`, `Findings`, `Jobs`, `Notifications` e `ConsumptionCounters` crescem para sempre em HANA por-tenant. Este PLAN entrega os **mapas canônicos `RETENTION_OWNED`/`RETENTION_EXEMPT`** (toda entidade de `db/schema.cds` classificada, teste dirigido pelo CSN que quebra com entidade nova sem decisão), um **executor `RETENTION` na fila única** (job com lease/teto/backoff — nunca `setInterval`), **knobs por tenant** no registry existente com **clamp na leitura**, e **3 índices HDI** para os predicados varridos em loop. Resultado observável: sweep diário por tenant com contagens logadas e `SELECT COUNT(*)` das linhas vencidas → 0.
**Status:** Executado *(aprovado e executado em 2026-08-14; sem trava de ADR — §3.6: janelas/knobs são política reversível sobre mecânica já decidida no ADR-0016)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-14 (nota de fecho)
>
> **Entregue e provado:** o produto ganhou seu primeiro apagador de TABELAS. As **21** entidades do CSN estão classificadas em dois mapas (5 OWNED, 16 EXEMPT) que o executor **itera** — declarar é ligar; o expurgo é job `RETENTION` da fila única, enfileirado por política idempotente; janelas por tenant com clamp na leitura; 3 índices HDI. Bateria: **TC-RET-1..14** em 2 suítes novas (9 + 10 casos) mais os knobs no registry; suíte completa **30/30 pass, 0 fail, 0 skip** (baseline 28). Mutações `M-RET-1/2/3` todas discriminadoras, revert por hash. **Runtime no DEV, 6 elos:** a política enfileirou sozinha após o deploy, o worker reivindicou e completou, e o efeito foi medido **com dado semeado de propósito** — 2 jobs vencidos (−60 d) inseridos por SQL, contagem de vencidos **2 → 0**, total **28 → 26**, `QUEUED` protegidos inalterados, log `removidas 2 linha(s)`, e os 3 índices listados em `SYS.INDEXES` no container do tenant. O gate do F6b apareceu no log real: `mav.context.Events: janela desligada (RETENTION_EVENTS_DAYS=0)`.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O GATE do §3.5 estava certo em existir e errado em como foi especificado.** Ele mandava provar que `cds build` empacota `db/src/` — e provou. Mas empacotar **não é** deployar: o `cf deploy` falhou 4× no `upgrade-all` porque o `.hdiconfig` que o CAP gera fica em `src/gen/`, um nível ABAIXO de onde os arquivos de `db/src/` aterrissam, e o HDI só procura na pasta ou nos **pais**. **Regra que fica:** GATE de artefato nativo se prova com **deploy de uma sonda**, não com `ls` no `gen/`. (O diagnóstico foi barato porque o erro nomeia o arquivo — como a Diretiva 6 previa.)
> 2. **A ordem canônica e o anti-join do §3.2 sobreviveram ao contato com o runtime**, mas a forma prescrita não: `{ or: [...] }` do CQN encadeado após outro `.where()` gera SQL inválido. O fallback de `Notifications` virou **duas passagens** com predicados AND — mais simples que o `or` e sem depender de forma ambígua. **Regra que fica:** predicado disjuntivo em CQN se resolve com passagens separadas, não com `or` aninhado.
> 3. **Uma guarda que o PLAN pediu nasceu inerte, e só a mutação revelou.** O §4.1 exigia que o período corrente dos counters nunca fosse expurgado "mesmo com knob adulterado para 0" — mas o parser de env convertia `0` no default, tornando a guarda inalcançável e o teste dela tautológico (M-RET-3 passou verde). Corrigido nos dois lados: o parser passou a aceitar qualquer inteiro (o valor ruim precisa CHEGAR para a guarda ter o que impedir) e o caso passou a usar `-3`, o único valor que produz corte no futuro. **Regra que fica:** guarda contra "valor absurdo" exige que o caminho até ela esteja aberto — sanitizar antes torna a guarda decorativa.
> 4. **`bulk` para entidade sem chave surrogate.** O executor assumia `ID` em toda entidade; `ConsumptionCounters` tem PK composta (`period`,`metric`). A saída foi declarar `bulk: true` no mapa (DELETE direto por predicado), aceitável só porque a cardinalidade é limitada — e isso está no comentário, não na cabeça de quem escreveu.
> 5. **O guard de registro do `registerAll` fez o trabalho dele**: a suíte ficou vermelha ao ver a política nova, exatamente como projetado. A correção incluiu assertar também o executor `RETENTION` — guarda **e** call site.
>
> **Sucessores:** `DT-CTX-TIER-FLOOR-01` saiu de represada para **⛔ aguardando decisão** (o gatilho `listTenantSettings` disparou; falta a escolha fail-open × fail-closed do caminho de request). A ativação de `Events` continua com a **F6b** (`PLAN_CTX_ARQUIVO_RETENCAO`), que acrescenta a checagem archive-before-purge e muda o default por tier. Visibilidade/alarme de sweep `FAILED` é de [PLAN_CTX_OBSERVABILIDADE_WORKER](../PLAN_CTX_OBSERVABILIDADE_WORKER.md).
**Dependências:** [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única — mecânica intocada) · F3/F5/F6 executadas ([PLAN_CTX_JOB_ORCHESTRATION](PLAN_CTX_JOB_ORCHESTRATION.md), [PLAN_CTX_CLASSIFY_NOTIFY](PLAN_CTX_CLASSIFY_NOTIFY.md), [PLAN_CTX_EVIDENCIA](PLAN_CTX_EVIDENCIA.md)) · harvest §1.5 do [PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) (molde: `sentinel/srv/lib/retention-purge.js:473` OWNED, `:511` EXEMPT, preâmbulo `:450-471`; `sentinel/test/lib/test-retention-coverage.js` CV-0..CV-5) · diagnóstico: health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório; docs 03 e 06 — candidato a PLAN B)
**Escopo:** Schema (enum `JobKind` + 1 campo + 3 índices HDI) | Lib (`srv/lib/retention.js`) | Worker (executor + política) | Platform-reader (leitor de settings) | Testes (2 suítes novas) | Docs (runbook + registries de DT). **Sem** arquivamento contínuo (F6b), **sem** UI.
**Arquivos afetados:**
- `db/schema.cds` — + `RETENTION` no enum `JobKind` (:57-62); + `Notifications.createdAt` (@cds.on.insert — a entidade só tem `sentAt`, nulo em PENDING/FAILED)
- `db/src/idx-events-classifiedat-source.hdbindex`, `db/src/idx-findings-status-matrix.hdbindex`, `db/src/idx-jobs-status-scheduledat.hdbindex` — **NOVOS** (§3.5)
- `srv/lib/retention.js` — **NOVO**: mapas `RETENTION_OWNED`/`RETENTION_EXEMPT`, resolução de janelas (tier + overrides + clamp), política `retention-schedule`, executor `RETENTION` (expurgo em lotes com `affectedRows` verificado)
- `srv/lib/tenant-settings-registry.js` — + 4 knobs `RETENTION_*` e função `clampSetting` (clamp de LEITURA alinhado à validação de escrita)
- `srv/lib/platform-reader.js` — + `listTenantSettings(tenantId)` (2º ponto único de SQL cru; dispara o gatilho da DT-CTX-TIER-FLOOR-01 — §3.6)
- `srv/worker/loop.js` — `plan` do tenant atravessa para o ctx de política e de executor (aditivo; o `listActiveTenants` já projeta `plan`)
- `srv/connectors/index.js` — registro do executor `RETENTION` + política `retention-schedule` no `registerAll` (:35-50)
- `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js` — **NOVOS**; `test/lib/test-settings-registry.js` — casos dos knobs novos
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — seção de retenção (envs, knobs, SQL de conferência); `docs/debt/*` — sincronização (§3.6)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** (PLAN_CTX_MASTER §1.5/P1) | Mapas, teste de cobertura e clamp nascem adaptados do molde Sentinel na NOSSA árvore; `grep -rn "sentinel/" srv/ test/` → 0 é item de checklist |
| P2 | **Fila única é a ÚNICA mecânica de trabalho assíncrono** (ADR-0016); a DT do Sentinel-mundo "purge em `setInterval`" não se repete aqui | Expurgo é job `RETENTION` (claim/lease/teto/backoff/`JobRuns`); `grep -n "setInterval" srv/lib/retention.js` → 0 |
| P3 | **Archive-before-purge é decisão travada do roteiro** (F6b, [ROTEIRO §4.7b](../../ROTEIRO_IMPLEMENTACAO.md) linha 268; master §4.6): o RAW só será capturável após F6b | `Events` entra no mapa OWNED mas o knob nasce **default 0 = desligado** (§3.3); o rollout ativo começa por `Jobs`/`Notifications`/`Findings` |
| P4 | **Invariante 11 (`AGENTS.md`): nada sem consumidor entra ativo** | O mapa é iterado pelo executor NESTA entrega (declarar = ligar — sem segunda lista de "fios"); todo knob novo tem call site no resolve de janelas |
| P5 | **SQL cru só nos 2 pontos únicos autorizados** (`srv/lib/job-queue.js`, `srv/lib/platform-reader.js`) | O expurgo é 100% CQN; a leitura de `TenantSettings` (modelo da plataforma, fora do CSN do srv) entra no `platform-reader` — o ponto já autorizado |
| P6 | **Toda escrita com efeito contado passa por `affectedRows`** (contrato medido, `srv/lib/job-queue.js:55-66`) | Cada `DELETE` de lote verifica o retorno; shape desconhecido = 0 = lado seguro (aborta o laço, não reporta expurgo fantasma) |
| P7 | **Gap fechado exige guarda E call site** (lição da metodologia) | Checklist do §7 exige arquivo:linha dos dois lados para cada mecanismo novo |

---

## 1. Contexto

### 1.1 Estado atual

- **Só os bytes do Object Store expiram** (`srv/lib/extract/janitor.js` — 4 varreduras, `expiresAt` obrigatório, único apagador). Nenhuma TABELA tem housekeeping: `grep -rn "DELETE.from" srv/` → 2 ocorrências, ambas restauração de composição de matriz (`srv/service.js:1131`, `srv/lib/pack-sync.js:508`).
- Crescem sem limite: `Events` (`db/schema.cds:383` — ~450 registros/varredura/fonte a cada 15–60 min; em HANA por-tenant é a primeira a estourar), `Findings` (:445), `Jobs` (:413 — nada apaga `COMPLETED`/`FAILED`), `Notifications` (:478), `ConsumptionCounters` (:649). `ObjectAccessLog` (:637) é append-only por contrato.
- A fila única está pronta para receber um kind novo: registries `srv/worker/executors.js` (:26-38) e `srv/worker/policies.js` nascem vazios e são preenchidos por `registerAll` (`srv/connectors/index.js:35-50`); job de kind sem executor falha tipado `no_executor_for_kind` (`srv/worker/loop.js:62-74`). Enum `JobKind` em `db/schema.cds:57-62`.
- Knobs por tenant existem e são validados na ESCRITA (`srv/lib/tenant-settings-registry.js:11-15`, faixas + defaults por tier), gravados em `db-platform/schema.cds:31` (`TenantSettings`) pelos hooks de provisionamento — mas **nenhum caminho de runtime os LÊ** (DT-CTX-TIER-FLOOR-01 represada).
- **Zero índices declarados em `db/`** — os predicados varridos em loop (`classifiedAt IS NULL` do classifier `srv/lib/classifier.js:255`; `status='QUEUED' AND scheduledAt<=?` da fila `srv/lib/job-queue.js:102`; `Findings` por status/matriz no digest) fazem full scan a cada tick.

### 1.2 Problema

Sem expurgo, o container HDI de cada tenant cresce monotonicamente (risco nº 2 do health-check): custo de storage, degradação dos full scans do worker (5 s de poll sobre tabelas gigantes) e violação do princípio de minimização de dado pessoal (`Events.actorId` anotado em `db/data-privacy.cds`). Não existe sequer a DECISÃO por entidade — entidade nova entra no schema sem ninguém perguntar "quem apaga isso?".

### 1.3 Objetivo (verificável)

- `test/lib/test-retention-coverage.js` verde: toda entidade `mav.context.*` do CSN em exatamente um dos dois mapas; entidade fake plantada no teste → FAIL nomeando-a.
- Sweep em runtime (dados sintéticos vencidos): job `RETENTION` `COMPLETED` em `JobRuns` e `SELECT COUNT(*)` das linhas fora da janela → **0**, com as linhas dentro da janela e as não-terminais **intactas** (cadeia §5.2).
- Override por tenant respeitado: `TenantSettings RETENTION_JOBS_DAYS=7` → sweep seguinte usa 7 dias; valor fora da faixa → clamp com WARN, nunca crash nem "retenção desligada de fato".

---

## 2. Modelo de dados

Schema change **aditivo** (sem migração destrutiva):

1. **`JobKind` ganha `RETENTION`** (`db/schema.cds:57-62`; 9 chars, cabe no `String(10)`).
2. **`Notifications.createdAt : Timestamp @cds.on.insert: $now`** — a entidade é só `cuid` e `sentAt` fica nulo em `PENDING` e em `FAILED`; sem âncora temporal não há predicado de expurgo. Só `createdAt` (sem o aspecto `managed` completo): `createdBy`/`modifiedAt` não teriam consumidor (P4).
3. **3 índices HDI** em `db/src/` (§3.5) — artefato nativo, não CDS.

| Recurso | Estado | Localização verificável |
|---|---|---|
| `JobKind.RETENTION` | **NOVO (criado neste PLAN)** | enum em `db/schema.cds:57-62` |
| `Notifications.createdAt` | **NOVO (criado neste PLAN)** | `db/schema.cds` (entidade :478) |
| `db/src/*.hdbindex` (3) | **NOVOS (criados neste PLAN)** | §3.5 |
| `RETENTION_OWNED` / `RETENTION_EXEMPT` | **NOVOS (criados neste PLAN)** | `srv/lib/retention.js` (§4.1) |
| `clampSetting` | **NOVA (criada neste PLAN)** | `srv/lib/tenant-settings-registry.js` (§4.2) |
| `listTenantSettings` | **NOVA (criada neste PLAN)** | `srv/lib/platform-reader.js` (§4.3) |
| executor `RETENTION` + política `retention-schedule` | **NOVOS (criados neste PLAN)** | `srv/lib/retention.js`, registrados em `srv/connectors/index.js` (§4.4) |
| `Events` | **Existente** | `db/schema.cds:383` |
| `Jobs` | **Existente** | `db/schema.cds:413` |
| `Findings` | **Existente** | `db/schema.cds:445` |
| `Notifications` | **Existente** | `db/schema.cds:478` |
| `CooldownStates` | **Existente** | `db/schema.cds:498` |
| `RuleVersions` / `MatrixVersions` | **Existentes** | `db/schema.cds:341` / `:292` |
| `Extractions` / `ObjectRegistry` / `ObjectAccessLog` | **Existentes** | `db/schema.cds:582` / `:617` / `:637` |
| `ConsumptionCounters` | **Existente** | `db/schema.cds:649` |
| `TenantSettings` (plataforma) | **Existente** | `db-platform/schema.cds:31` |

### 2.1 Classificação canônica (o conteúdo dos mapas — B1)

**`RETENTION_OWNED`** — `entidade → { key: chave temporal, knob, guards }`; a ordem de declaração É a ordem de expurgo:

| Entidade | Chave temporal | Knob (faixa · default FREE) | Guardas (nunca expurgar) |
|---|---|---|---|
| `Findings` | `detectedAt` | `RETENTION_FINDINGS_DAYS` (30–730 · 180) | `status='NEW'` (trabalho pendente do digest) |
| `Notifications` | `sentAt`, fallback `createdAt` | `RETENTION_NOTIFICATIONS_DAYS` (30–730 · 180; efetivo `>= Findings` — §3.2) | `status='PENDING'` |
| `Events` | `occurredAt` | `RETENTION_EVENTS_DAYS` (0=off, 30–730 · **0** — §3.3) | `classifiedAt IS NULL`; evento com `Finding` sobrevivente (anti-join) |
| `Jobs` | `modifiedAt` | `RETENTION_JOBS_DAYS` (7–365 · 30) | status não-terminal (`QUEUED`/`RUNNING`) |
| `ConsumptionCounters` | `period` (lexicográfico `YYYY-MM`) | env `RETENTION_COUNTERS_MONTHS` (default 24 — plataforma, não tenant: insumo de billing F8) | período corrente |

**`RETENTION_EXEMPT`** — `entidade → justificativa` (CV-5 exige ≥ 20 chars):
`Systems`, `Sources`, `Rules`, `RuleMatrices`, `MatrixRules`, `MatrixSources`, `MatrixNotificationTargets`, `ContentPacks`, `NotificationTemplates`, `NotificationSettings` — cadastro/config: cardinalidade dirigida por ato administrativo, não por volume de operação. `RuleVersions`, `MatrixVersions` — append-only IMUTÁVEL por contrato; `Findings.versionNo` aponta para elas (explicabilidade morre se expurgar). `CooldownStates` — cardinalidade limitada por |rules×sources×matrices|; linha vencida é REUTILIZADA por UPSERT no rearme (`srv/lib/classifier.js:309`). `Extractions`, `ObjectRegistry`, `ObjectAccessLog` — trilha de auditoria de evidência (ADR-0008); crescimento limitado por `EXPORT_MAX_RUNS_PER_DAY` (default 20/dia). A razão do EXEMPT é o **conteúdo**, não a forma do vínculo: `ObjectRegistry` é o índice de quem acessou qual artefato e quando — apagá-lo destrói a trilha que o ADR-0008 exige, independentemente de `accesses` ser Composition hoje ou Association depois de [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) (§4.5 daquele PLAN). Revisão de janela longa fica para pós-F8.

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: expurgo como job `RETENTION` da fila única

| Critério | **A — job na fila (escolhida)** | B — política deletando inline no `policyTick` | C — `setInterval` próprio |
|---|---|---|---|
| Teto de runtime/abort | `runtimeCapSeconds` na linha + `signal` | nenhum — purge longo bloqueia o tick das DEMAIS políticas de TODOS os tenants | nenhum |
| Concorrência/posse | claim atômico + lease + fencing (mecânica provada) | reentrância possível entre ticks | nenhuma |
| Observabilidade | linha em `Jobs`/`JobRuns` com `lastError` | só log | só log |
| Retry | backoff da fila | não | não |

**Opção C rejeitada** em 1 frase: viola o ADR-0016 e repete a dívida que o Sentinel pagou (purge fora da fila). **Opção B rejeitada**: o `policyTick` é serial por tenant×política (`srv/worker/loop.js:190-202`) — um tenant com milhões de linhas vencidas travaria `scan-recovery`/`digest-schedule`/`storage-janitor` de todos os outros. **Escolhida A**: a política `retention-schedule` só **enfileira** (barata, idempotente — molde `digest-schedule`, `srv/lib/notify/digest.js:535,:557`); quem apaga é o executor, sob lease. Invariante que a protege: `retention.js` sem `setInterval` e sem SQL cru (checklist).

### 3.2 Mapa canônico = fonte iterada (declarar é ligar) e alinhamento de janelas

O executor **itera `RETENTION_OWNED`** — não existe segunda lista de "fios" a esquecer (lição do molde `sentinel/srv/lib/retention-purge.js:450-471`). Entidade nova no CSN sem entrada em um dos mapas quebra `test-retention-coverage` (§5). Duas relações estruturais viram invariantes de código, não convenção:

- **Ordem canônica** `Findings → Notifications → Events → Jobs → Counters`: `Notifications.findings` é Composition (`db/schema.cds:490`) — o purge de uma notification faz deep-delete dos seus findings; como todo finding é MAIS VELHO que sua notification, com **janela efetiva `Wn >= Wf`** (clamp no resolve, com WARN quando ajustar) e Findings varrido ANTES, o deep-delete atinge conjunto já vazio.
- **`Events` atrás de `Findings`**: evento vencido só sai se nenhum `Finding` sobrevivente o referencia (`Findings.event not null`, `db/schema.cds:446`) — anti-join em 2 passos CQN com **cursor por `(occurredAt, ID)`** que avança mesmo quando o lote inteiro está retido (senão o laço gira em vazio no mesmo lote).

### 3.3 Fronteira com F6b (`PLAN_CTX_ARQUIVO_RETENCAO`) — este PLAN é EXPURGO, não arquivamento

F6b ([ROTEIRO §4.7b](../../ROTEIRO_IMPLEMENTACAO.md), linha 268) é **arquivamento contínuo** NDJSON no Object Store + retenção longa (365 d+) com invariante **archive-before-purge fail-closed** (TC-CTX-25). Este PLAN é o **apagador de tabelas HANA** que aquele invariante irá governar. Complementaridade decidida (não "a definir"):

- `Events` entra no mapa OWNED **agora** (a decisão de classificação não espera F6b), mas `RETENTION_EVENTS_DAYS` nasce **default 0 = desligado**: `Events.normalized` é hoje a única cópia do dado — expurgar antes de existir arquivamento destruiria corpus e conformidade. Quem liga é a F6b, que acrescenta ao executor a checagem "janela coberta por arquivo confirmado" e muda o default por tier.
- `Jobs`, `Notifications`, `Findings` e `ConsumptionCounters` **não dependem** de F6b (histórico operacional, não dado-fonte; a evidência auditável já tem materialização própria na F6) — nascem ativos.

### 3.4 Knobs por tenant com clamp na LEITURA (B4)

Escrita já é validada (`tenant-settings-registry.js:29-42`). A leitura ganha `clampSetting(name, raw, tier)` no MESMO registry, usando a MESMA faixa: valor ausente/não-numérico → `defaultsForTier(tier)[name]` (o tier é argumento porque `REGISTRY[name].default` e `TIER_DEFAULTS` são coisas diferentes — `tenant-settings-registry.js:12-15` × `:19-22`); fora da faixa → clamp ao limite com WARN. Motivo (lição paga no Sentinel, `sentinel/srv/lib/customer-param-registry.js:33-36`): validar só na escrita reabre o buraco de `paramValue='999999'` gravado por outro caminho desligando a retenção de fato. Resolução por tenant: `defaultsForTier(plan)` (o `plan` já é projetado por `listActiveTenants`, `srv/lib/platform-reader.js:104` — passa a atravessar o ctx em `loop.js`) + overrides via `listTenantSettings(tenantId)` novo no platform-reader + clamp. A política resolve as janelas no ENFILEIRAMENTO e as grava no `payload` do job; o executor re-aplica `clampSetting` ao consumir (defesa contra payload adulterado — clamp vive num único lugar, chamado dos dois lados). Sem binding de plataforma (dev local): overrides vazios com WARN, tier `FREE` — fail-safe para janelas DEFAULT, nunca para "sem retenção". **`plan` fora de `TIER_DEFAULTS` → cai em `FREE` com WARN, nunca `throw`**: hoje `defaultsForTier` lança para tier desconhecido (`tenant-settings-registry.js:45-47`) e a coluna `PLAN` da plataforma é `String(20)` livre (`db-platform/schema.cds:21`) — um `plan='TRIAL'` derrubaria a política, que `srv/worker/loop.js:197-200` engole com WARN, desligando a retenção em silêncio. A resolução do tier acontece antes da chamada e normaliza o desconhecido.

### 3.5 Índices para os predicados varridos em loop (B5)

| Critério | **A — `.hdbindex` nativo em `db/src/` (escolhida)** | B — `@sql.append` no CDS | C — DDL manual pós-deploy |
|---|---|---|---|
| Suporte | caminho documentado CAP/HDI para artefato nativo; `cds build --production` empacota `gen/db`, que é a FONTE do deploy por assinatura do sidecar (`mta.yaml:12-16`) | `hdbtable` não aceita índice secundário inline — não há o que appendear | funciona uma vez |
| Tenant novo | nasce com índice (o sidecar deploya o mesmo artefato) | — | **nasce SEM índice** (cada assinatura exigiria cirurgia) |
| Local (sqlite) | ignorado — inócuo | — | — |

Índices (nomes de coluna do DDL gerado, FKs achatadas), **cada um com o predicado que o justifica** — a coluna líder é sempre a do filtro mais seletivo do predicado real:

| Arquivo | Índice | Predicado que o justifica |
|---|---|---|
| `idx-events-classifiedat-source.hdbindex` | `MAV_CONTEXT_EVENTS(CLASSIFIEDAT, SOURCE_ID)` | loop do classifier `{ source_ID, classifiedAt: null }` (`srv/lib/classifier.js:255`) **e** o predicado de expurgo `classifiedAt IS NOT NULL AND occurredAt < cutoff` (§2.1), que **não** filtra por fonte — por isso `CLASSIFIEDAT` lidera e `SOURCE_ID` completa |
| `idx-findings-status-matrix.hdbindex` | `MAV_CONTEXT_FINDINGS(STATUS, MATRIX_ID)` | seleção do digest por status+matriz (`srv/lib/notify/digest.js:327`) e o predicado de expurgo por `status in (…)` |
| `idx-jobs-status-scheduledat.hdbindex` | `MAV_CONTEXT_JOBS(STATUS, SCHEDULEDAT)` | claim da fila `status='QUEUED' AND scheduledAt<=?` (`srv/lib/job-queue.js:102`) |

Decisão registrada (não deixar as duas versões conviverem): o par `(SOURCE_ID, OCCURREDAT)` foi **descartado** — em container por-tenant com 1–2 fontes a seletividade de `SOURCE_ID` é ~0 e ele não serve nem ao classifier (que filtra por `classifiedAt`) nem ao expurgo (que não filtra por fonte). A paginação `(occurredAt, source_ID)` do exporter (`srv/lib/extract/exporter.js:309-314`) é caminho sob demanda, não varredura em loop — fica **fora** deste PLAN, declarado. **Premissa a provar na ETAPA 0 do PROMPT (gate):** `cds build --production` local inclui `db/src/*.hdbindex` em `gen/db` (probe barata antes de escrever os 3 arquivos); paridade arquivo↔inventário↔predicado vira caso do teste de cobertura (TC-RET-11, §5). Runtime DEV confirma via `M_INDEXES` no SQL do runbook.

### 3.6 Dívidas cruzadas: decisão registrada (não silêncio)

- **DT-CTX-PURGE-QUEUE-01** ([DIVIDAS_REPRESADAS](../../debt/DIVIDAS_REPRESADAS.md)) — **não tocar, e o gatilho continua não disparando**: a DT é sobre o purge do PROVIDER (sidecar, `setInterval`); a fila entregue continua POR TENANT e este PLAN não cria mecânica de fila aplicável ao provider (`grep -rn "job-queue" mtx/sidecar/` segue 0). A execução registra a reconferência datada na linha da DT.
- **DT-CTX-TIER-FLOOR-01** (represada) — o gatilho **dispara com esta entrega**: `grep -n "listTenantSettings" srv/lib/platform-reader.js` passa a ter hit. Na sincronização de registries a DT sai de REPRESADAS para [DIVIDAS_PENDENTES](../../debt/DIVIDAS_PENDENTES.md) com o resíduo restante (settings no caminho de REQUEST + decisão fail-open×fail-closed — fora do escopo deste PLAN, que só consome settings no worker).
- **Sem ADR novo**: janelas/knobs são política de produto reversível por configuração; a mecânica reusa contrato existente (ADR-0016); a única decisão duradoura envolvida (archive-before-purge) já está travada no roteiro F6b/master §4.6 — nada aqui cria contrato estrutural novo.

### 3.7 Tabela de corrida — caminhos que alcançam as mesmas linhas

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| claim da fila (`job-queue.js:106-108`) | 5 s (`WORKER_POLL_INTERVAL_MS`) | `Jobs status='QUEUED' AND scheduledAt<=now` | `RUNNING` |
| reaper (`job-queue.js` reap) | 60 s | `Jobs status='RUNNING' AND leaseUntil<now` | `QUEUED`/`FAILED` |
| classifier (`classifier.js:255`) | por job SCAN (15–60 min/fonte) | `Events classifiedAt IS NULL` | `classifiedAt=now` |
| digest (`digest.js`) | política 600 s + job por cadência | `Findings status='NEW'`; `Notifications PENDING` | `NOTIFIED`/`SENT`/`FAILED` |
| **`RETENTION` (novo)** | política 600 s enfileira ≤ 1 job/tenant/24 h (`RETENTION_EVERY_HOURS`); claim ≤ 5 s depois | **complemento estrito**: só terminais/classificados/vencidos (guardas §2.1) | **remove a linha** |
| storage-janitor | 600 s | `ObjectRegistry`/`Extractions` — tabelas fora do OWNED | `EXPIRED`/`FAILED` |
| `before DELETE` dos guardrails ([PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) §3.3) | por request de DELETE de `Systems`/`Sources`/`Rules`/`RuleMatrices` (ato administrativo) | `CooldownStates` da aresta apagada; `Jobs` **terminais** do pai | LIMPA (remove a linha) / ANULA (`matrix_ID`/`source_ID` := NULL — e `modifiedAt` renovado) |

Leitura mecânica: os conjuntos de seleção são **disjuntos por construção** (o RETENTION exclui exatamente os estados que os donos ainda escrevem — corrida benigna, sem estado terminal divergente para a mesma causa). A janela real de interseção é uma linha atingir o estado terminal entre o SELECT do lote e o DELETE — inócua: o predicado do DELETE é por `ID` de linhas já selecionadas como terminais/vencidas, e linha recém-terminal só vence a janela ≥ 7 dias depois.

**Interação numerada com o relógio de retenção (último caminho da tabela):** o `UPDATE … set matrix_ID/source_ID = NULL` em `Jobs` terminais toca `modifiedAt` (managed) — que é exatamente a chave temporal de `RETENTION_JOBS_DAYS` (default 30 d, §2.1). Efeito medido em dias: um job terminal com 29 dias volta a 0 e só sai na janela seguinte, atrasando o expurgo daquela linha em **≤ 30 dias**. **Benigna:** o atraso é de no máximo uma janela; ocorre uma vez por DELETE de pai (ato administrativo, não caminho de volume); não cria linha órfã nem inconsistência (o job já é terminal e o vínculo foi anulado de propósito — `NULL = legado`, `db/schema.cds:417`); e o sweep seguinte a alcança sem intervenção. **O que a mitigaria** (não feito aqui): chave temporal própria imune a `modifiedAt` — schema change sem consumidor hoje, barrado pelo invariante 11.

### 3.8 Diagrama

```
policyTick (600 s, por tenant)                      worker tick (5 s)
┌─────────────────────────────┐   Jobs(RETENTION)   ┌──────────────────────────┐
│ retention-schedule           │ ──── enqueue ─────► │ claim → executor          │
│  já há job QUEUED/RUNNING?   │  payload={janelas}  │  para cada OWNED em ordem │
│  último sweep < 24 h? → skip │                     │   Findings→Notif→Events→  │
│  resolve janelas:            │                     │   Jobs→Counters           │
│   tier(plan)+overrides+clamp │                     │  lote: SELECT ids (500)   │
└──────────────┬──────────────┘                      │   → DELETE in → affected  │
               │ listTenantSettings                  │   → repete até lote<500   │
        platform-reader (HANA provider)              │     ou signal.aborted     │
                                                     └──────────────────────────┘
```

---

## 4. Implementação

### 4.1 `srv/lib/retention.js` (NOVO — coração da entrega)

Shape (o PROMPT implementa sem inventar):

```js
// Mapas canônicos (§2.1) — a ordem de declaração É a ordem de expurgo.
const RETENTION_OWNED = {
  'mav.context.Findings':      { key: 'detectedAt', knob: 'RETENTION_FINDINGS_DAYS',
                                 where: { status: { in: ['NOTIFIED', 'SUPPRESSED'] } } },
  'mav.context.Notifications': { key: 'sentAt', fallbackKey: 'createdAt', knob: 'RETENTION_NOTIFICATIONS_DAYS',
                                 where: { status: { in: ['SENT', 'ACCEPTED_NO_ID', 'FAILED'] } } },
  'mav.context.Events':        { key: 'occurredAt', knob: 'RETENTION_EVENTS_DAYS',   // 0 = OFF (P3/F6b)
                                 where: { classifiedAt: { '!=': null } }, antiJoin: 'mav.context.Findings/event_ID' },
  'mav.context.Jobs':          { key: 'modifiedAt', knob: 'RETENTION_JOBS_DAYS',
                                 where: { status: { in: ['COMPLETED', 'FAILED'] } } },
  'mav.context.ConsumptionCounters': { key: 'period', unit: 'months', env: 'RETENTION_COUNTERS_MONTHS' },
};
const RETENTION_EXEMPT = { 'mav.context.Systems': 'cadastro; cardinalidade = atos administrativos', /* …§2.1 */ };

// resolveWindows(plan, overridesRows) → { RETENTION_JOBS_DAYS: n, ... }
//   defaultsForTier(plan) + overrides + clampSetting em CADA leitura; aplica Wn>=Wf com WARN.
// schedule(db, ctx) → política: sem job RETENTION QUEUED|RUNNING e último sweep > RETENTION_EVERY_HOURS
//   → queue.enqueue(db, { kind: 'RETENTION', payload: resolveWindows(...), runtimeCapSeconds: 600 }).
// executor(job, ctx) → itera RETENTION_OWNED na ordem; por entidade:
//   loop: ids = SELECT ID … where(pred + cutoff).limit(BATCH=RETENTION_BATCH_SIZE|500) [+ cursor p/ Events]
//         del = await db.run(DELETE.from(E).where({ ID: { in: ids } }));
//         if (affectedRows(del, logger) !== ids.length) logger.warn(…)   // corrida benigna: contar, nunca mentir
//   até lote < BATCH ou ctx.signal.aborted; devolve { entidade: totalRemovido } logado no fecho.
```

Regras fixas: CQN puro (P5); `affectedRows` de `srv/lib/job-queue.js` em todo DELETE (P6); `Notifications` usa predicado `sentAt < cutoff OR (sentAt IS NULL AND createdAt < cutoff)`; `Events` com cursor `(occurredAt, ID)` que avança sobre lote 100% retido; contadores por entidade no log do fecho (telemetria mínima — a visibilidade plena de falha/backlog é de [PLAN_CTX_OBSERVABILIDADE_WORKER](../PLAN_CTX_OBSERVABILIDADE_WORKER.md)).

**`ConsumptionCounters` — cutoff lexicográfico, não temporal (a única entidade com unidade `months`):** `period` é `String(7)` no formato `'YYYY-MM'` (`db/schema.cds:650`), então o executor calcula `cutoffPeriod = 'YYYY-MM'` de (hoje − `RETENTION_COUNTERS_MONTHS` meses) e compara `period < cutoffPeriod` — comparação de string, jamais `Timestamp`. Guarda obrigatória: o **período corrente** (`'YYYY-MM'` de hoje) nunca entra no lote, mesmo que a subtração produza um cutoff igual ou maior (defesa contra knob adulterado para 0 — o insumo de billing do mês em curso não pode ser apagado).

### 4.2 `srv/lib/tenant-settings-registry.js`

```js
// ANTES (:11-15) — só PURGE_GRACE_DAYS, MAX_SOURCES, MIN_SCAN_MINUTES
// DEPOIS — + 4 knobs (faixas §2.1) e clamp de LEITURA alinhado à escrita:
RETENTION_JOBS_DAYS:          { type: 'int', min: 7,  max: 365, default: 30 },
RETENTION_FINDINGS_DAYS:      { type: 'int', min: 30, max: 730, default: 180 },
RETENTION_NOTIFICATIONS_DAYS: { type: 'int', min: 30, max: 730, default: 180 },
RETENTION_EVENTS_DAYS:        { type: 'int', min: 0,  max: 730, default: 0, zeroDisables: true, floorWhenOn: 30 },
// TIER_DEFAULTS.STANDARD += { RETENTION_FINDINGS_DAYS: 365, RETENTION_NOTIFICATIONS_DAYS: 365 }
// function clampSetting(name, raw, tier = 'FREE') — mesma REGISTRY da validação de escrita;
// ausente/não-numérico → defaultsForTier(tier)[name]; fora da faixa → limite com WARN;
// tier fora de TIER_DEFAULTS → 'FREE' com WARN (nunca throw — §3.4);
// 0 só onde zeroDisables; retorna Number (a escrita retorna String).
```

### 4.3 `srv/lib/platform-reader.js` — `listTenantSettings(tenantId)`

Mesmo padrão de `listActiveTenants` (:98-110): `SELECT PARAMNAME AS "paramName", PARAMVALUE AS "paramValue" FROM MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID = ?`, aliases quotados (pitfall da caixa HANA), `[]` com WARN sem binding. Consumidor: `retention.schedule` via reader lazy singleton no módulo — o `registerAll` é chamado no boot do worker (`srv/worker/index.js:24`), **antes** de o reader do `:51` existir; o lazy resolve a ordem sem inverter o wiring (mesma razão do padrão de deps injetáveis do `digest`). Custo declarado: uma **2ª conexão `hdb`** por processo do worker (`platform-reader.js:71-83` instancia cliente próprio); a alternativa — injetar `tenantSettings` pelo ctx da política, já que `createLoop` é construído com o reader em escopo (`srv/worker/index.js:53-58`) — fica registrada como decisão do operador, não reaberta na execução.

### 4.4 Wiring

`srv/connectors/index.js` (registerAll): `executors.register('RETENTION', retention.executor)` + `policies.register('retention-schedule', retention.schedule)`. O `plan` do tenant atravessa por dois caminhos distintos — **política:** `srv/worker/loop.js:196`, onde o objeto `t` do tenant está em escopo, ganha `plan: t?.plan`; **executor:** `t` **não** existe no escopo de `runJob` (assinatura `:55`, hoje `runJob(db, tenantId, job, subdomain)`), então o `plan` entra como parâmetro — `:55` passa a `runJob(db, tenantId, job, subdomain, plan)`, o call site `:148` passa `t?.plan` (mesmo padrão já usado para `subdomain`) e `:103` acrescenta `plan` ao objeto de ctx. Aditivo nos dois lados, nenhum contrato muda.

---

## 5. Testes

### 5.1 Cenários (suítes novas no runner de autodescoberta `test/**/test-*.js`)

| # (cenário) | Setup | Esperado |
|---|---|---|
| TC-RET-1 (cobertura) | CSN×mapas: anti-vacuidade, exclusividade, sem fantasmas, forma do spec, justificativa — via `cds.load('db')` (molde CV-0..CV-5) | toda entidade em exatamente 1 mapa; OWNED com `key` existente no CSN da entidade; EXEMPT com justificativa ≥ 20 chars; piso de entidades ≥ 15; **e todo valor de `JobStatus`/`FindingStatus`/`NotificationStatus` do CSN está no `where` da entidade OWNED ou numa allowlist explícita com justificativa** (`QUEUED`/`RUNNING`/`NEW`/`PENDING` = não-terminal) — estado terminal novo (ex.: `CANCELLED`, hoje comentado em `db/schema.cds:70-72` como `PENDENTE-CONSUMIDOR(F6)`) nunca escapa em silêncio |
| TC-RET-2 (mutação — o teste do teste) | entidade fake injetada no CSN carregado / entrada fantasma no mapa | FAIL nomeando a entidade nos DOIS sentidos |
| TC-RET-3 (happy) | sqlite semeado: jobs terminais/findings NOTIFIED/notifications SENT vencidos + equivalentes dentro da janela | vencidos somem; dentro da janela intactos; contagens do retorno conferem com `affectedRows` |
| TC-RET-4 (guardas) | `Jobs QUEUED` antigo; `Findings NEW` antigo; `Notifications PENDING` antiga; `Events classifiedAt NULL`; evento vencido COM finding sobrevivente | **nenhum** expurgado (proibitivos — travam §2.1) |
| TC-RET-5 (F6b gate) | default FREE (`RETENTION_EVENTS_DAYS=0`) com eventos vencidos classificados sem findings | `Events` intacto; com knob=30 no payload, expurga |
| TC-RET-6 (lotes/cursor) | vencidos > 2×BATCH; lote de Events 100% retido por findings | múltiplos lotes até exaustão; cursor avança (sem loop infinito — asserção por nº de SELECTs) |
| TC-RET-7 (clamp/fallback) | override `999999`, `abc`, ausente; **tier desconhecido (`plan='TRIAL'`)**; sem binding de plataforma | clamp ao teto com WARN / default do tier / **`FREE` com WARN, sem `throw`** / defaults FREE com WARN; `Wn>=Wf` forçado |
| TC-RET-8 (idempotência da política) | job `RETENTION` já QUEUED; último sweep < 24 h | zero enqueue novo (molde digest-schedule) |
| TC-RET-9 (retrocompat) | `Notifications` antiga sem `createdAt` (linha pré-mudança), `sentAt` nulo | não expurgada e sem crash (fica para trás — declarado, não silencioso) |
| TC-RET-10 (ordem/deep-delete) | notification vencida com findings vencidos compostos | após sweep: findings saíram pela REGRA de Findings (antes), deep-delete atinge vazio; contagem por entidade bate |
| TC-RET-11 (índices — ex-`CV-6` do molde) | inventário de `db/src/*.hdbindex` × tabela de predicados da §3.5 | cada arquivo declarado no inventário do teste com o predicado que o justifica, e vice-versa (arquivo sem predicado, ou predicado sem arquivo → FAIL nomeando) |
| TC-RET-12 (fallback `createdAt` — prova o campo novo) | `Notifications` `FAILED` com `sentAt IS NULL` e `createdAt` FORA da janela; a MESMA linha com `createdAt` DENTRO da janela | fora da janela → **expurgada**; dentro → intacta. Cenário real: `srv/lib/notify/digest.js:348-355` grava `FAILED` **sem** `sentAt` (só o caminho pós-veredito `:357-362` o escreve). Discriminante: reverter o campo ou o fallback deixa este caso vermelho |
| TC-RET-13 (counters) | `ConsumptionCounters` com `period='2023-01'`, um período dentro da janela e o período corrente; `RETENTION_COUNTERS_MONTHS=24` | `'2023-01'` expurgado; período dentro da janela **e período corrente** intactos; predicado lexicográfico (`period < cutoffPeriod`), nenhum `Timestamp` envolvido |

Isolamento de tenant: coberto por construção (executor recebe `db` já no contexto do tenant via `withTenant` — mesma garantia das suítes da fila; sem caminho cross-tenant novo).

### 5.2 Cadeia de observação — sweep visível (runtime DEV)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | política enfileira | log `[worker]` + `SELECT KIND, STATUS FROM MAV_CONTEXT_JOBS WHERE KIND='RETENTION'` → 1 linha `QUEUED` | ver §4.4 (registro) e idempotência TC-RET-8 |
| 2 | claim ≤ 5 s | linha vira `RUNNING` com `lockedBy` | executor não registrado → `no_executor_for_kind` em `lastError` |
| 3 | **SQL bruto — efeito** | `SELECT COUNT(*) FROM MAV_CONTEXT_JOBS WHERE STATUS IN ('COMPLETED','FAILED') AND MODIFIEDAT < ADD_DAYS(CURRENT_UTCTIMESTAMP, -30)` → **0**; mesma conferência para `FINDINGS`/`NOTIFICATIONS` vencidas | > 0 → predicado/janela do executor; conferir payload do job |
| 4 | linhas protegidas intactas | `SELECT COUNT(*) … STATUS='QUEUED'` inalterado antes/depois | guardas §2.1 furadas → TC-RET-4 no CI deveria ter pego |
| 5 | fecho observável | `JobRuns` (OData) com job `RETENTION COMPLETED`, `lastError` nulo; log com contagens por entidade | `FAILED` → `lastError` tipado; consultar runbook |
| 6 | índices no DEV | `SELECT INDEX_NAME FROM M_INDEXES WHERE TABLE_NAME='MAV_CONTEXT_EVENTS'` → índice novo listado | ausente → probe da ETAPA 0 (gen/db) mentiu ou build task não empacotou |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Deep-delete de Composition apagar histórico fora de janela (`Notifications.findings`) | perda de Findings dentro da janela | ordem canônica + clamp `Wn>=Wf` (§3.2) + TC-RET-10 (o `ObjectRegistry` é EXEMPT pelo CONTEÚDO da trilha — §2.1 —, não pela forma do vínculo, que muda com o PLAN de guardrails) |
| R2 | Expurgo de `Events` reabrir a janela de idempotência (`@assert.unique` :400) — evento antigo re-entregue re-ingere | duplicata lógica tardia | piso de 30 dias quando ligado ≫ `scanLookbackMinutes` (1440 min) + overlap; re-ingestão cai em `classifiedAt NULL` e é reclassificada — comportamento correto, documentado no runbook |
| R3 | Purge longo × `runtimeCapSeconds` | job abortado no meio | lotes de 500 com progresso persistente por DELETE; job re-tenta com backoff e o sweep seguinte continua do que sobrou (expurgo é idempotente por predicado) |
| R4 | Override gravado por fora desligar retenção de fato (`999999`) | crescimento silencioso | clamp na LEITURA (§3.4) + TC-RET-7; WARN com `source` do valor |
| R5 | `.hdbindex` não empacotado pelo build/sidecar | índice só no papel | probe ETAPA 0 é GATE (§3.5); elo 6 da cadeia confere no DEV; TC-RET-11 trava paridade arquivo↔inventário↔predicado |
| R6 | Linhas `Notifications` antigas sem `createdAt` nunca expurgadas | resíduo pequeno e finito | aceito e declarado (TC-RET-9); volume DEV é ínfimo; nota no runbook |
| R7 | Expurgo de `ConsumptionCounters` apagar insumo de billing da F8 — a entidade nasce OWNED e o executor a itera JÁ nesta entrega (P4: declarar = ligar) | perda de base histórica de cobrança/uso | knob de **plataforma** (não editável pelo tenant), default 24 meses ≫ qualquer ciclo de faturamento; período corrente e janela vigente sempre protegidos (§4.1); TC-RET-13 prova os três casos; quando a F8 fixar o horizonte contábil, ajusta-se `RETENTION_COUNTERS_MONTHS` sem tocar código |
| Nota | Resíduos fora do alvo de linhas: visibilidade/alarme de `FAILED` ([PLAN_CTX_OBSERVABILIDADE_WORKER](../PLAN_CTX_OBSERVABILIDADE_WORKER.md) — DLQ segue fora de escopo também lá), janela longa de `Extractions`/`ObjectRegistry` (pós-F8), ativação de `Events` por tier (F6b) | — | registrados com dono ou frente nomeada — não inflar este PLAN |

---

## 7. Checklist (cada item verificável)

- [ ] `grep -n "RETENTION" db/schema.cds` → 1 hit no enum `JobKind` [guarda]
- [ ] `grep -n "kind: 'RETENTION'" srv/lib/retention.js` → 1 [call site do enqueue] (P7: guarda + chamador em arquivos diferentes = 2 itens)
- [ ] `grep -n "createdAt" db/schema.cds` → 1 hit na entidade `Notifications` com `@cds.on.insert`
- [ ] `grep -c "RETENTION_OWNED\|RETENTION_EXEMPT" srv/lib/retention.js` ≥ 2 [guarda] E `grep -n "Object.entries(RETENTION_OWNED)" srv/lib/retention.js` → 1, no laço do executor [call site: declarar = ligar]
- [ ] `grep -n "register('RETENTION'\|retention-schedule" srv/connectors/index.js` → 2 hits (executor + política)
- [ ] `grep -n "clampSetting" srv/lib/tenant-settings-registry.js srv/lib/retention.js` → definição E ≥ 2 call sites (política + executor)
- [ ] `grep -n "listTenantSettings" srv/lib/platform-reader.js srv/lib/retention.js` → definição E call site; DT-CTX-TIER-FLOOR-01 movida REPRESADAS→PENDENTES na sincronização
- [ ] `ls db/src/*.hdbindex | wc -l` → 3; probe: `ls gen/db/src/*.hdbindex` → 3 após build local
- [ ] `grep -rn "DELETE.from" srv/ | grep -v retention.js` → 2 (só as restaurações de matriz — retention.js é o único apagador novo)
- [ ] `grep -n "setInterval" srv/lib/retention.js` → 0 · `grep -rn "sentinel/" srv/ test/` → 0 · `grep -c "affectedRows" srv/lib/retention.js` → ≥ 1 **no laço de lotes** (o executor é genérico: um chamador cobre as 5 OWNED) · `grep -n "require.*job-queue" srv/lib/retention.js` → 1 (helper reusado, não reimplementado)
- [ ] `node --check srv/lib/retention.js` (e demais tocados) sem erro
- [ ] `npm test` → **baseline vigente + 2 suítes novas, 0 FAIL**, contrato 0/42/FAIL preservado
- [ ] Runtime DEV: cadeia §5.2 completa com outputs colados (elos 3 e 6 em SQL bruto)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Re-validar as âncoras de `db/schema.cds` por NOME antes de editar** (`enum JobKind`, `entity Notifications`) — PLANs da mesma onda inserem linhas no mesmo arquivo e deslocam números; + **probe do empacotamento `db/src` no build** (GATE §3.5) + leitura do molde harvest (P1) | — |
| 1 | Schema: enum `RETENTION` + `Notifications.createdAt` | `db/schema.cds` |
| 2 | Knobs + `clampSetting` + casos de teste do registry | `srv/lib/tenant-settings-registry.js`, `test/lib/test-settings-registry.js` |
| 3 | `listTenantSettings` no leitor de plataforma | `srv/lib/platform-reader.js` |
| 4 | Mapas + resolve + política + executor (§4.1) | `srv/lib/retention.js` |
| 5 | Wiring: registro no `registerAll` + `plan` no ctx (política `:196`; executor `:55`/`:148`/`:103`). **Fechar junto com a etapa 1**: se [PLAN_CTX_OCP_MOTOR](../PLAN_CTX_OCP_MOTOR.md) já estiver entregue, `RETENTION` no enum sem executor registrado deixa o TC-OCP-7 daquele PLAN vermelho (kind órfão fora da allowlist) | `srv/connectors/index.js`, `srv/worker/loop.js` |
| 6 | Índices HDI (3) | `db/src/*.hdbindex` |
| 7 | Suítes novas (TC-RET-1..13) | `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js` |
| 8 | Docs na mesma janela: runbook (envs `RETENTION_EVERY_HOURS`/`RETENTION_BATCH_SIZE`/`RETENTION_COUNTERS_MONTHS`, knobs, SQL de conferência, nota R2/R6/R7). As 3 envs novas entram depois no registro canônico `docs/runtime/ENVIRONMENT_PARAMS.md`, criado por [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) — que executa por último e mede o conjunto vigente | `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` |
| 9 | Validação consolidada (suítes + lints vs baseline) + cadeia §5.2 no DEV + sincronização dos registries de DT (§3.6) | — |

**Estimativa:** ~320 linhas de código (lib ~270 + wiring/schema/registry ~45-50 — `clampSetting` ~20, `listTenantSettings` ~12, 4 knobs + `TIER_DEFAULTS` + ctx do `plan` + schema — e 3 índices) + ~350 de teste ≈ **670 código+teste** — dentro do alvo do master. Sem endpoint novo → sem doc de API/coleção (§5.2 do PLAN_GUIDE não se aplica; o runbook é a doc da mudança).

---

**§9 Frontend — não se aplica:** sem app UI5; mudança de schema/worker/lib. A visibilidade do sweep é `JobRuns` (projeção já exposta) + logs + runbook.
