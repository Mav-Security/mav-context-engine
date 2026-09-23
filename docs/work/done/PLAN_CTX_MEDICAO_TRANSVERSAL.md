# PLAN — Apuração transversal de consumo: fronteiras do worker e dos canais, tarifa por dimensão e ocupação amostrada

**TL;DR:** Tirar a apuração de consumo dos cinco call sites explícitos e colocá-la nas três fronteiras por onde todo trabalho passa — `runJob` e `policyTick` do worker e a requisição de canal (webhook push e cliente técnico OData) — com um módulo único `srv/lib/metering/` (acumulador em memória + flush em transação própria), dimensão no contador (`kind`, política, canal, entidade), tarifa v2 por (métrica, dimensão) com peso zero explícito para o que é custo do fornecedor, e amostragem diária de ocupação derivada do mapa de retenção. Resultado observável: todo kind de job, toda política e toda chamada de canal aparecem no extrato (cobrados ou "incluídos na assinatura"), evento que entra por push debita como o que entra por varredura, e um executor novo é apurado sem escrever uma linha de contador — provado por teste estrutural que reprova nomeando a classe sem entrada na tarifa.
**Status:** Executado (2026-09-19; elo 6 confirmado em tela em 2026-09-21) — código, testes, docs, deploy no DEV e a cadeia §5.2 inteira entregues; a `DT-VALIDATION-RUNTIME-PENDING-16` fechou em 2026-09-21 e o par foi arquivado. Nota de fecho na §10.

> ✅ **EXECUTADO E VALIDADO EM RUNTIME** — ETAPAs 0–12 do PROMPT em 2026-09-19 (suíte 76 suítes: 75 pass, 0 fail, 1 skip; 14 mutações derrubando; deploy do backend com `upgrade-all` e do shell no DEV; cadeia §5.2 elos 1–5 observada no HANA do tenant pelo `scripts/probe-medicao-runtime.js`), e o elo 6 — a tela do `ctx-admin` com o extrato 2.0.0, coluna Regra e seção "Incluído na assinatura" — confirmado pelo operador em 2026-09-21 depois de novo deploy ([RESOLVIDA §57](DIVIDA_TECNICA_RESOLVIDA.md)). O que a execução ensinou está na §10; as duas DTs que seguem abertas (`DT-CTX-CANAL-API-CLIENTE-TECNICO-01`, `DT-CTX-ENGINES-NODE-SQLITE-01`) vivem na CONSOLIDADA §30. *(Aprovado pelo operador em 2026-09-19, no mesmo ato em que aceitou a ADR-0040, com três decisões: os pesos v2 de partida do §3.4 entram como estão; a coluna "Regra" do `ctx-admin` — `weight`/`per` por linha, pendente em `mav-context-engine-shell/docs/work/PLAN_BACKEND_CREDIT_LINE_REGRA.md` desde 2026-09-16 — é absorvida nesta frente (§4.8, §9); e as duas medições de contrato da P8 ficam na ETAPA 0 do PROMPT, não antes da aprovação)*
**Dependências:** [ADR-0040](../../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) (Aceita em 2026-09-19) · [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) · [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) · [PLAN_CTX_CREDITO_CONSUMO](PLAN_CTX_CREDITO_CONSUMO.md) (executado)
**Escopo:** Schema | Service | Worker | App UI5 (`ctx-admin`, rótulos do extrato) | Docs
**Arquivos afetados:**
- `srv/lib/metering/index.js` — **NOVO**: `emit`/`flush`/`start`/`stop` — o único escritor de `ConsumptionCounters`
- `srv/lib/metering/counters.js` — **NOVO**: `bumpCounter` (movido de `srv/lib/extract/exporter.js`) com a chave `(period, metric, dimension)`
- `srv/lib/metering/channel.js` — **NOVO**: fronteira de canal — middleware express para rotas fora do OData e handler `before('*')` para cliente técnico
- `srv/lib/metering/occupancy.js` — **NOVO**: política `usage-sampler` (registros × dias, derivada de `RETENTION_OWNED`)
- `srv/worker/loop.js` — fronteira de job (`runJob`) e de política (`policyTick`) apuram runs, duração e a quantidade declarada pelo executor
- `srv/worker/executors.js` — contrato do executor ganha o retorno `{ usage }` (documentação do registry)
- `srv/worker/index.js` — `metering.start()` no boot, `metering.stop()` (flush final) no shutdown
- `srv/server.js` — `metering.start()` no `listening`; montagem da fronteira de canal no `served`
- `srv/connectors/scan.js`, `srv/connectors/ingest.js`, `srv/connectors/archive.js`, `srv/lib/extract/exporter.js`, `srv/lib/notify/digest.js` — executores devolvem `usage` em vez de somar contador; `bumpCounter` sai do exporter
- `srv/connectors/push.js` — `res.locals.tenant` no aceite (identidade para a fronteira de canal)
- `srv/connectors/index.js` — registra a política `usage-sampler`
- `srv/service.js` — observador do audit-log emite via `metering.emit`; `getCreditStatement` devolve `included[]`
- `srv/lib/ai/metering.js` — espelho `aiTokens` emite via `metering.emit` (a linha rica não muda)
- `srv/lib/credit-weights.js` — tarifa `2.0.0`: métricas de fronteira, `byDimension`, `debitOf(metric, units, dimension)`
- `srv/lib/credit.js` — extrato por (métrica, dimensão); `lines` (cobrado) e `included` (peso zero)
- `db/schema.cds` — `ConsumptionCounters` ganha a chave `dimension`; entidade `UsageSamples` (nova)
- `srv/service.cds` — `CreditLine.dimension`, `CreditStatement.included`
- `srv/lib/retention.js` — `UsageSamples` em `RETENTION_OWNED`
- `test/lib/test-metering.js` — **NOVO**: TC-MET-1..12
- `test/lib/test-credit.js` — TC-CRD-10 passa a provar paridade estrutural registry × tarifa (§5.1)
- `docs/api/06_Credito_e_Consumo.md`, `docs/api/02_Ingestao_e_Fontes.md` §10.1, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/requests/credito.http` — tarifa v2, métricas de fronteira, `METER_FLUSH_MS`
- `mav-context-engine-shell/apps/ctx-admin/webapp/controller/Admin.controller.js` + `i18n/*` — rótulo por (métrica, dimensão) e seção "Incluído na assinatura"

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | Apuração nas fronteiras de execução; apurado ≠ cobrado ([ADR-0040](../../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) r.1, r.4) | Nenhum executor, política ou handler chama `bumpCounter`; o único escritor de contador é `srv/lib/metering/`. Teste proibitivo TC-MET-10 |
| P2 | Tarifa vive em código versionado ([ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) d.1; [PLAN_CTX_CREDITO_CONSUMO §3.1](PLAN_CTX_CREDITO_CONSUMO.md)) | Pesos v2 são DADO em `credit-weights.js`; calibração é ato de pricing (D14 do GTM), fora deste PLAN. Os valores de partida abaixo são redondos, como foram os v1 |
| P3 | Saldo derivado na leitura, nunca materializado (`srv/lib/credit.js`) | As métricas novas entram na MESMA derivação; nada de coluna de saldo nem job de reconciliação |
| P4 | Fila única e políticas do worker são os únicos caminhos de trabalho em background ([ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md)) | Duas fronteiras cobrem todo o background: `runJob` e `policyTick`. Não existe terceiro caminho a apurar |
| P5 | Canal é adaptador de superfície, nunca fork ([ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) r.8) | A fronteira de canal é UMA (`channel.js`); cada adaptador só declara a identidade. Interação humana pela UI não gera débito por chamada (ADR-0040 r.6) |
| P6 | Nada sem consumidor entra ativo (AGENTS.md inv. 11) | `channelCalls` nasce com dois emissores vivos (`PUSH` e `API`); linhas de tarifa para `MCP`/`A2A` entram com a frente que monta o adaptador (IA-F7/IA-F8), forçadas pelo teste de paridade |
| P7 | Divergência sempre a favor do cliente (regime da F8b, `credit.js` cabeçalho) | Trabalho falho não é cobrado; contagem perdida no flush é perda, nunca duplicação; amostra repetida colide |
| P8 | Contrato externo é medido, nunca presumido ([ADR-0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) norma 3) | ETAPA 0 mede no DEV: (a) upgrade HDI de `ConsumptionCounters` com linhas existentes; (b) `req.user.is('system-user')` com token client-credentials real |

---

## 1. Contexto

### 1.1 Estado atual

- **Cinco emissores explícitos**, um por funcionalidade: `scanRuns`/`ingestedEvents` no fecho do SCAN (`srv/connectors/scan.js:294-302`), `exportRuns`/`storageBytes` no exporter (`srv/lib/extract/exporter.js:681-682`), `storageBytes` no arquivamento (`srv/connectors/archive.js:484`), `auditRecords` no observador do audit-log (`srv/service.js:3442-3469`, flush em `setImmediate` e tx própria) e o espelho `aiTokens` (`srv/lib/ai/metering.js:113-116`). Todos chamam `bumpCounter`, que vive em `srv/lib/extract/exporter.js:412-434` — o exporter é dono da primitiva de contador da plataforma inteira.
- **Contador**: `ConsumptionCounters` com chave `(period, metric)` e `value` (`db/schema.cds:939-951`), projeção `@readonly` para `Viewer` (`srv/service.cds:199-201`); expurgo por `RETENTION_COUNTERS_MONTHS` (`srv/lib/retention.js:253-258`).
- **Tarifa**: `WEIGHTS` v1 com 6 métricas (`srv/lib/credit-weights.js:33-40`); `debitOf(metric, units)`; extrato em `credit.js` (`monthlyDebitsFrom` :145-158, `lines` :172-183) lido pela action `getCreditStatement` (`srv/service.js:1788`) e pelo `credit-watch` (:288-291).
- **Guarda**: TC-CRD-10 (`test/lib/test-credit.js:199-212`) faz scrape de `metric: '…'` em 4 arquivos e confere contra `WEIGHTS` — prova que toda métrica EMITIDA tem peso.
- **Fronteiras existentes e não apuradas**: `runJob` (`srv/worker/loop.js:101-203`) já mede `Date.now() - startedAt` e só loga (:173); `policyTick` (:265-285) executa as 8 políticas de `srv/connectors/index.js:60-88` sem nenhuma contagem; a porta push aceita com 202 (`srv/connectors/push.js:251`) e enfileira `INGEST`.
- **Executor `INGEST`** (`srv/connectors/ingest.js:83-112`) insere eventos com o MESMO INSERT do SCAN e não soma `ingestedEvents`.
- **UI**: `ctx-admin` lê `lines[]` e rotula por `metric.<nome>` (`Admin.controller.js:225-241`, `i18n.properties:110-115`).

### 1.2 Problema

1. **Cobertura por memória.** A apuração existe onde alguém lembrou de chamá-la. TC-CRD-10 não alcança o módulo que não emite: o executor `INGEST` roda em produção desde a F4b sem nunca ter somado um evento — com a frente de push do S/4 em curso, o volume que mais cresce é exatamente o que não debita.
2. **Processamento sem medida.** `scanRuns` conta execuções; uma varredura de 2 s e uma de 2 min custam o mesmo crédito. `DIGEST`, `RETENTION` e `ARCHIVE` (jobs) e as 8 políticas não geram contagem nenhuma — nem para cobrar, nem para conhecer o custo de servir (D14 do GTM está aberta sem esse insumo).
3. **Ocupação só na escrita.** `storageBytes` cobra o byte gravado uma vez; o dado retido por 90 dias no HANA custa 90 dias e não aparece.
4. **Canal sem apuração.** Nenhuma requisição é contada por origem; quando MCP/A2A chegarem (IA-F7/F8), um agente em laço lerá o produto de graça — e hoje o webhook push já é uma chamada por entrega sem contagem.
5. **Primitiva no lugar errado.** `bumpCounter` mora no exporter e é importada por quatro módulos sem relação com extração.

### 1.3 Objetivo (verificável)

- `POST /main/getCreditStatement` devolve `lines[]` com `dimension` e, para um tenant que rodou 1 SCAN, 1 INGEST de 3 eventos, 1 DIGEST com 2 e-mails e 1 tick de políticas: linhas `jobRuns/SCAN`, `jobMillis/SCAN`, `jobMillis/INGEST`, `ingestedEvents`, `notificationsSent`, e em `included[]` as linhas `jobRuns/INGEST`, `jobRuns/DIGEST`, `policyRuns/<cada política>` — conferíveis contra `SELECT period, metric, dimension, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS`.
- `ingestedEvents` sobe `+3` após um `INGEST` com 3 eventos novos e 2 duplicados (o mesmo número que o SCAN somaria).
- `POST /ingest/em/<subdomain>/<sourceId>` aceito com 202 soma `channelCalls/PUSH` `+1`; requisição OData com token client-credentials concluída soma `channelCalls/API` `+1`; requisição de usuário humano não soma nada.
- Após o tick diário: `recordDays/<Entidade>` = `COUNT(*)` de cada entidade de `RETENTION_OWNED`, uma vez por dia UTC (segundo tick do mesmo dia: `UsageSamples` colide e nada soma).
- `node test/lib/test-credit.js`: TC-CRD-10 reprova nomeando a classe quando um kind/política/canal registrado não tem entrada na tarifa **e** quando a tarifa tem entrada sem classe registrada.
- `grep -rn "bumpCounter(" srv/ | grep -v srv/lib/metering/` → 0 hits.

---

## 2. Modelo de dados

```cds
/**
 * Consumo por período e classe (ADR-0040 r.5): a classe do trabalho é DIMENSÃO
 * da métrica, nunca métrica nova — kind do job, nome da política, identidade do
 * canal, entidade amostrada. `''` para métrica sem dimensão. Quantidade FÍSICA,
 * sempre: peso e conversão em crédito são da tarifa (`credit-weights.js`).
 * ÚNICO escritor: `srv/lib/metering/` (TC-MET-10 é proibitivo).
 */
entity ConsumptionCounters {
  key period    : String(7);       // 'YYYY-MM' (UTC)
  key metric    : String(30);
  key dimension : String(40) not null default '';   // '' = sem dimensão
      value     : Integer64 not null default 0;
}

/**
 * Árbitro da amostra diária de ocupação (ADR-0040 r.3): a UNIQUE da chave é o
 * que torna a amostra única por dia — o segundo tick do mesmo dia colide no
 * INSERT e não soma. Sem coluna de estado, sem "último dia amostrado" em
 * memória: um restart do worker não produz dupla contagem.
 */
entity UsageSamples {
  key day       : String(10);      // 'YYYY-MM-DD' (UTC)
      sampledAt : Timestamp not null;
}
```

| Campo | Tipo | Default | Descrição |
|---|---|---|---|
| `ConsumptionCounters.dimension` | `String(40)` | `''` | kind (`SCAN`…), política (`credit-watch`…), canal (`PUSH`, `API`, `MCP`, `A2A`), entidade (`mav.context.Events`…) ou `''` |
| `UsageSamples.day` | `String(10)` | — | dia UTC da amostra; chave |
| `UsageSamples.sampledAt` | `Timestamp` | — | instante da amostra |

**Migração**: `dimension` entra na chave de uma entidade com linhas. A ETAPA 0 mede o upgrade HDI no DEV sobre um tenant com linhas (P8). Se o HDI recusar a alteração de chave primária, a entidade nasce como `UsageCounters` (mesmos campos) e `ConsumptionCounters` fica somente-leitura para os períodos anteriores ao corte, lidos pelo extrato por união — desfecho fixado aqui, não deixado ao PROMPT.

**Mapas de decisão** (toda entidade nova decide nos dois): `UsageSamples` entra em `RETENTION_OWNED` com `{ key: 'day', unit: 'months', env: 'RETENTION_COUNTERS_MONTHS', bulk: true }` — o cutoff `'YYYY-MM'` compara lexicograficamente com `'YYYY-MM-DD'` na mesma direção de `period` (`'2026-08-15' < '2026-09'`, `'2026-09-01' > '2026-09'`); sem association, não entra no mapa de integridade referencial (`test/lib/test-referential-map.js` só exige decisão para aresta).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `ConsumptionCounters` | **Existente** (ganha `dimension`) | `db/schema.cds:939` |
| `UsageSamples` | **NOVA (criada neste PLAN)** | `db/schema.cds` (após `ConsumptionCounters`) |
| `AiConsumptionCounters` | **Existente** (intocada) | `db/schema.cds:961` |
| `CreditLine`, `CreditStatement` | **Existentes** (campos aditivos) | `srv/service.cds:805`, `:818` |
| `RETENTION_OWNED` | **Existente** (entrada nova) | `srv/lib/retention.js:99` |
| `bumpCounter` | **Existente** (movida) | `srv/lib/extract/exporter.js:412` → `srv/lib/metering/counters.js` |
| `metering.emit/flush/start/stop`, `channel.js`, `occupancy.js` | **NOVOS (criados neste PLAN)** | `srv/lib/metering/` |
| `debitOf(metric, units, dimension)` | **Existente** (assinatura estendida) | `srv/lib/credit-weights.js:47` |
| `executors.registeredKinds()`, `policies.all()` | **Existentes** | `srv/worker/executors.js:46`, `srv/worker/policies.js:28` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — onde a apuração acontece

| Critério | **A — fronteiras (escolhida)** | B — call site por funcionalidade | C — interceptador do banco |
|---|---|---|---|
| Cobertura de módulo novo | Automática: registrar no `executors`/`policies`/canal É atravessar a fronteira | Depende de lembrar; TC-CRD-10 não vê omissão | Automática, mas sem unidade de trabalho nem desfecho |
| Duração | Nativa (`startedAt` já existe em `runJob`) | Cada módulo cronometra | Não existe |
| Sucesso × falha | A fronteira conhece o desfecho | Cada módulo decide | Não distingue |
| Custo de apuração | 2 emits por job/política, em memória | 1 SELECT+UPDATE por chamada, na tx do trabalho | Comparável ao próprio trabalho |
| Guarda executável | Paridade registry × tarifa (§3.4) | Scrape de source | Nenhuma útil |
| Recorrência (§3.5.1 do guia) | Zero por executor/política/canal novo | 3–5 linhas por módulo, para sempre | — |

**Opção B rejeitada:** é o estado atual, e o `INGEST` sem contador é a prova de que a omissão é silenciosa.
**Opção C rejeitada:** ruído sem preço — um job lê e escreve dezenas de vezes por evento (ADR-0040, alternativa 2).
**Opção A escolhida:** duas fronteiras no worker (`runJob`, `policyTick`) e uma no serviço (canal). Invariante que a protege: `bumpCounter` só é chamado dentro de `srv/lib/metering/` (TC-MET-10) e toda classe registrada tem entrada na tarifa (TC-CRD-10 v2).

**O que o mercado faz** (mecanismos, não preços — os valores mudam; o que importa é o padrão):

| Produto | Onde apura | Lição aplicada aqui |
|---|---|---|
| Zapier (tasks) | Na engine de execução: cada action **concluída com sucesso** = 1 task; trigger, filtro e passo que não rodou não contam ([help.zapier.com](https://help.zapier.com/hc/en-us/articles/8496196837261-How-is-task-usage-measured-in-Zapier)) | Fronteira do worker apura só o `completed`; falha e `lost` não cobram (r.1) |
| Snowflake (credits) | Compute por **segundo** de warehouse; storage por TB-**mês**; *cloud services* (metadados, otimização) só cobrados acima de 10 % do compute diário ([docs.snowflake.com](https://docs.snowflake.com/en/user-guide/cost-understanding-overall)) | `jobMillis` como unidade de processamento; `recordDays` como ocupação; políticas com peso zero = "cloud services" incluídos |
| Microsoft Copilot Studio (credits) | Rate card por tipo de ação na runtime: resposta clássica 1, generativa 2, ação de agente 5, grounding no tenant 10, **ação autônoma 25** ([microsoft.com](https://www.microsoft.com/en-us/microsoft-365-copilot/pricing/copilot-studio)) | Tarifa por (métrica, dimensão); canal de agente pesa mais que chamada técnica simples (r.6) |
| Salesforce Agentforce (Flex Credits) | Uma moeda; cada **ação** discreta = 20 créditos (US$ 0,10); ação acima de 10 k tokens conta como duas ([salesforce.com](https://www.salesforce.com/agentforce/pricing/)) | Confirma o crédito único da ADR-0021 e o "por ação" para canal |
| Stripe Billing Meters / OpenMeter | Evento de uso emitido pelo produto (`event_name`, valor, idempotência) e **agregado** depois pela plataforma de billing ([docs.stripe.com](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage)) | `emit` desacoplado da persistência; agregação no flush; o emissor nunca escreve contador |
| AWS Lambda / Cloudflare Workers | Requests + GB-segundos / CPU-ms na runtime, não por feature | Tempo apurado na fronteira, não dentro do executor |

### 3.2 Tabela de corrida

Não se aplica: nenhum caminho novo grava estado que um caminho existente também grava. O único escritor de `ConsumptionCounters` passa a ser o flush do módulo de apuração; a amostra diária é arbitrada pela UNIQUE de `UsageSamples`, e a política de retenção só apaga linhas de períodos vencidos.

### 3.3 Dimensão no contador — chave estendida, não entidade nova

| Critério | **A — `dimension` na chave de `ConsumptionCounters` (escolhida)** | B — entidade `UsageDetails(period, metric, dimension)` ao lado | C — codificar `metric:dimension` no nome |
|---|---|---|---|
| Leitores | Um (`credit.js`) | Dois, com união a cada extrato | Um, com parse de string em todo leitor |
| Tarifa por dimensão | Direta | Exige que `lines` venha do detalhe | Direta, mas o namespace de métrica vira convenção |
| Migração | Chave alterada em tabela com linhas (gate na ETAPA 0, fallback fixado no §2) | Nenhuma | Nenhuma |
| Retenção | Entrada existente cobre | Segunda entrada | Entrada existente cobre |

**Opção B rejeitada:** duplica o leitor e a retenção para carregar o que é um atributo da mesma linha.
**Opção C rejeitada:** contrato implícito numa string; `WEIGHTS` passaria a depender de parse.
**Opção A escolhida:** uma tabela, uma chave, um leitor; o risco de migração é medido antes de qualquer linha de código (P8).

### 3.4 Tarifa v2 — peso padrão por métrica, sobrescrita por dimensão, paridade guardada

Estrutura: `WEIGHTS[metric] = { weight, per, group, byDimension? }`. `debitOf(metric, units, dimension)` usa `byDimension[dimension]` quando existe, senão `weight`. Métrica desconhecida continua devolvendo `null` (ignorada com WARN, como hoje); dimensão desconhecida de métrica conhecida cai no padrão da métrica — **nunca inventa preço, nunca ignora em silêncio**.

Pesos v2 de partida (DADO, calibrável por release — P2):

| Métrica | Dimensão | Peso | Denominador | Por quê |
|---|---|---|---|---|
| `jobRuns` | padrão | 0 | 1 run | Kind novo é apurado e **não cobrado** até a tarifa o nomear — e o teste de paridade obriga a nomear (§5.1, TC-CRD-10) |
| `jobRuns` | `SCAN` / `EXPORT` | 1 / 5 | 1 run | Os mesmos valores de `scanRuns`/`exportRuns` v1 — o débito por varredura e por extração não muda |
| `jobRuns` | `INGEST`, `DIGEST`, `RETENTION`, `ARCHIVE` | 0 | — | `INGEST` cobra pelos eventos; `DIGEST` pelas mensagens; `RETENTION`/`ARCHIVE` são decisão do produto (custo do fornecedor) |
| `jobMillis` | padrão | 1 | 60 000 ms | 1 crédito por minuto de execução concluída — a unidade de processamento (Snowflake/Cloudflare) |
| `jobMillis` | `RETENTION`, `ARCHIVE` | 0 | — | Housekeeping incluído na assinatura |
| `policyRuns`, `policyMillis` | padrão | 0 | — | Todas as políticas são custo do fornecedor; apuradas para o custo de servir |
| `channelCalls` | padrão | 1 | 100 chamadas | Cliente técnico (`API`) |
| `channelCalls` | `PUSH` | 0 | — | A entrega push já cobra pelos eventos aceitos |
| `ingestedEvents`, `storageBytes`, `auditRecords`, `aiTokens` | — | v1 inalterados | | |
| `notificationsSent` | — | 1 | 100 mensagens | Recurso de terceiro (relay SMTP); antes o digest não custava nada |
| `recordDays` | padrão | 1 | 1 000 000 registro-dias | Ocupação: 100 k eventos retidos 30 dias = 3 créditos/mês |

`scanRuns` e `exportRuns` saem da tarifa: são `jobRuns/SCAN` e `jobRuns/EXPORT`. Linhas antigas com esses nomes existem só nos tenants do DEV — a ETAPA 9 renomeia por SQL no container (`UPDATE … SET metric='jobRuns', dimension='SCAN' WHERE metric='scanRuns'`), receita no runbook; não há alias em código.

**Custo único × recorrente (§3.5.1 do guia):** a costura que cresce por entrega é o registry de executores/políticas/canais. Custo único pago aqui: `byDimension` + teste estrutural de paridade nos dois sentidos (`registeredKinds()` ∪ `policies.all()` ∪ `CHANNELS` ≡ chaves de `byDimension` das métricas de fronteira). Custo recorrente por kind novo: **uma linha de dado** em `byDimension` — e a suíte nomeia o kind até ela existir. Costura de custo único deixada em paz: o mapa `WEIGHTS` em si e `credit.js`.

### 3.5 Acumulador em memória + flush em transação própria

| Critério | **A — `emit` em memória, `flush` periódico em `cds.tx({tenant})` (escolhida)** | B — escrita síncrona no fecho de cada job/requisição |
|---|---|---|
| Caminho crítico | Zero I/O no emit; a fronteira não espera o banco | 1 SELECT + 1 UPDATE por job e por chamada de canal |
| Canal de alto volume | Agrega N chamadas em 1 upsert por (tenant, métrica, dimensão) | N upserts — o custo da apuração escala com o agente em laço |
| Perda | Janela de `METER_FLUSH_MS` (default 5 s) em crash — a favor do cliente (P7) | Nenhuma |
| Precedente no repo | Observador do audit-log (`setImmediate` + tx própria) | `scan.js` fecho |

**Opção B rejeitada:** põe o custo da apuração no caminho que o canal de agente vai esquentar.
**Opção A escolhida:** a chave do acumulador inclui o `period` no instante do emit (contagem de 23:59:59 flushada às 00:00:03 cai no mês certo). O flush é por tenant, em `cds.tx({ tenant })` própria (r.7); falha devolve as unidades ao acumulador com WARN. `stop()` no shutdown faz o flush final (SIGTERM do worker, `srv/worker/index.js:228`).

### 3.6 Origem da chamada — quem é canal e quem é humano

- **Rotas fora do OData** (webhook push; adaptadores MCP/A2A quando existirem): `channel.express('PUSH')` — middleware que, no `finish` da resposta com status 2xx e `res.locals.tenant` presente, emite `channelCalls/PUSH`. O handler do push já resolve o tenant (`push.js:190`) e passa a gravar `res.locals.tenant = tenant.tenantId` — identidade, não contagem. Rota sem tenant no `finish` → WARN `[metering] canal sem tenant` e nada emitido.
- **OData** (`MainService`, `AiAssistService`): `before('*')` instalado no `cds.on('served')` — se `req.user.is('system-user')` (pseudo-papel do CAP para token de client-credentials, independente de `xsuaa`/`ias`), registra `req.on('succeeded', …)` que emite `channelCalls/API` para `req.tenant`. Usuário humano (sem o pseudo-papel) não emite. `$batch` conta uma chamada por sub-requisição — "chamada" é operação, não envelope. A ETAPA 0 confirma o pseudo-papel com token CC real no DEV (P8).
- **`MCP`/`A2A`**: entram no registry `CHANNELS` de `channel.js` junto com o adaptador (IA-F7/IA-F8); até lá o registry tem `PUSH` e `API`, e a paridade da tarifa cobre exatamente esses dois.

### 3.7 Ocupação — amostra diária derivada do mapa de retenção

Política `usage-sampler` (registrada em `connectors/index.js`, mesmo molde de `credit-watch`): a cada tick, tenta `INSERT UsageSamples { day: hoje UTC }`; violação de UNIQUE = já amostrado hoje → retorna `{ skipped: 'amostra do dia existe' }`. Só quando o INSERT vence, faz `SELECT count(*)` em cada entidade de `RETENTION_OWNED` (`Object.keys`) e emite `recordDays/<entidade>` = contagem. Entidade que entra no expurgo entra na amostra sem lista paralela (ADR-0040 r.3); `AiConsumptionCounters`/`ConsumptionCounters`/`UsageSamples` também entram — cardinalidade de dezenas, custo nulo, e a regra não abre exceção. Tenant que não tem tick no dia (worker parado) perde a amostra — a favor do cliente.

### 3.8 Diagrama

```
                 ┌──────────────────── worker ────────────────────┐
  fila ──claim──►│ runJob ─► executor(job) ─► {usage?}            │
                 │   ├─ completed: emit jobRuns/<kind> +1          │
                 │   │            emit jobMillis/<kind> +dur       │
                 │   │            emit <usage.k>/'' +v  (declarado)│
                 │   └─ failed/lost: nada                          │
                 │ policyTick ─► fn(db,ctx) ─► emit policyRuns/<n> │
                 │                             emit policyMillis/<n>│
                 │ usage-sampler ─► UsageSamples(day)? ─► recordDays/<ent>
                 └───────────────────────┬────────────────────────┘
                                         │ emit (memória, chave period+tenant+metric+dim)
  ┌──────────────── srv ────────────────┐│
  │ webhook PUSH ─2xx─► emit channelCalls/PUSH
  │ OData system-user ─succeeded─► emit channelCalls/API
  │ audit-log outbox ─► emit auditRecords
  │ orchestrate ─► emit aiTokens (espelho; linha rica intocada)
  └──────────────────────────────────────┘│
                                         ▼
                        flush (METER_FLUSH_MS) ─► cds.tx({tenant}) ─► bumpCounter(period, metric, dimension)
                                         │
                        credit.js ─► lines (peso>0) + included (peso 0) ─► getCreditStatement ─► ctx-admin
```

---

## 4. Implementação

### 4.1 `srv/lib/metering/index.js` — NOVO

```js
'use strict';
/**
 * metering — o ÚNICO escritor de `ConsumptionCounters` (ADR-0040).
 *
 * `emit` é síncrono e sem I/O: acumula em memória por
 * (period, tenant, metric, dimension). `flush` persiste por tenant em
 * `cds.tx({tenant})` PRÓPRIA (r.7) — nunca dentro da transação do trabalho
 * apurado. Falha no flush devolve as unidades ao acumulador com WARN; crash
 * perde no máximo METER_FLUSH_MS de contagem, sempre a favor do cliente.
 *
 * Quem chama `emit`: as três fronteiras (loop.js, channel.js) e os emissores
 * de quantidade declarada (audit observer, espelho de IA). Nenhum executor,
 * política ou handler escreve contador — TC-MET-10 é proibitivo.
 */
const cds = require('@sap/cds');
const { readPositiveIntEnv } = require('../destinations');
const { bumpCounter } = require('./counters');
const LOG = cds.log('metering');

const FLUSH_MS = readPositiveIntEnv('METER_FLUSH_MS', 5000);
const SEP = '\0';
const pending = new Map();          // `${period}${SEP}${tenant}${SEP}${metric}${SEP}${dimension}` → units
let timer = null;
let flushing = null;                // promise do flush em curso (start/stop não sobrepõem)

const periodOf = (ms) => new Date(ms).toISOString().slice(0, 7);

function emit({ tenant, metric, dimension = '', units, nowMs = Date.now() }) {
  if (!tenant || typeof metric !== 'string' || !metric) return false;      // sem tenant não é volume de cliente
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return false;
  const key = [periodOf(nowMs), tenant, metric, String(dimension ?? '')].join(SEP);
  pending.set(key, (pending.get(key) || 0) + n);
  return true;
}

async function flush({ withTenant = (t, fn) => cds.tx({ tenant: t }, (tx) => fn(tx)), logger = LOG } = {}) {
  if (flushing) return flushing;
  flushing = (async () => {
    const lote = [...pending.entries()];
    pending.clear();
    const porTenant = new Map();
    for (const [key, units] of lote) {
      const [period, tenant, metric, dimension] = key.split(SEP);
      if (!porTenant.has(tenant)) porTenant.set(tenant, []);
      porTenant.get(tenant).push({ key, period, metric, dimension, units });
    }
    for (const [tenant, linhas] of porTenant) {
      try {
        await withTenant(tenant, async (tx) => {
          for (const l of linhas) {
            const ok = await bumpCounter(tx, cds, { period: l.period, metric: l.metric, dimension: l.dimension, delta: l.units, logger });
            if (!ok) pending.set(l.key, (pending.get(l.key) || 0) + l.units);   // concorrência esgotada: tenta no próximo flush
          }
        });
      } catch (e) {
        for (const l of linhas) pending.set(l.key, (pending.get(l.key) || 0) + l.units);
        logger.warn?.(`[metering] flush do tenant ${tenant} falhou (${e.message}) — ${linhas.length} linha(s) voltam ao acumulador`);
      }
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

function start({ intervalMs = FLUSH_MS, logger = LOG } = {}) {
  if (timer) return;
  timer = setInterval(() => { flush({ logger }).catch((e) => logger.warn?.(`[metering] flush periódico: ${e.message}`)); }, intervalMs);
  timer.unref?.();
}

async function stop(opts) {           // shutdown: flush final
  if (timer) { clearInterval(timer); timer = null; }
  await flush(opts);
}

/** Só para teste: esvazia o acumulador. */
function _reset() { pending.clear(); }
/** Só para teste: foto do acumulador. */
function _pending() { return new Map(pending); }

module.exports = { emit, flush, start, stop, _reset, _pending };
```

`srv/lib/metering/counters.js`: `bumpCounter` movida de `exporter.js:412-434` sem mudar a mecânica (SELECT → INSERT com catch de UNIQUE → UPDATE condicional por `value`), com `dimension` na chave do `where`/`entries` e o log com prefixo `[metering]`. `exporter.js` passa a não exportar `bumpCounter`; `srv/lib/ai/metering.js:33` e `srv/service.js` deixam de importá-la (§4.6).

### 4.2 `srv/worker/loop.js` — fronteira de job e de política

```js
// ANTES (loop.js:162-174)
await Promise.race([
  withTenant(tenantId, (db) => executor(job, { tenant: tenantId, subdomain, plan, db, logger, signal: controller.signal })),
  capped,
]);
const ok = await withTenant(tenantId, (db) => queue.complete(db, { ID: job.ID, owner: job.owner, logger }));
if (!ok) { …; return { outcome: 'lost' }; }
logger.info(`[worker] job ${job.ID} (${job.kind}) concluído em ${Date.now() - startedAt}ms`);
return { outcome: 'completed' };

// DEPOIS
const execStartedAt = Date.now();
const resultado = await Promise.race([
  withTenant(tenantId, (db) => executor(job, { tenant: tenantId, subdomain, plan, db, logger, signal: controller.signal })),
  capped,
]);
const execMs = Date.now() - execStartedAt;
const ok = await withTenant(tenantId, (db) => queue.complete(db, { ID: job.ID, owner: job.owner, logger }));
if (!ok) { …; return { outcome: 'lost' }; }
// FRONTEIRA (ADR-0040 r.1/r.2): só o `completed` apura — e apura DEPOIS do
// fecho comitado, em memória, sem tocar o banco aqui. `usage` é a quantidade
// que o executor DECLAROU (evento aceito, byte gravado, mensagem entregue);
// chave fora da tarifa é WARN, nunca preço inventado.
metering.emit({ tenant: tenantId, metric: 'jobRuns', dimension: job.kind, units: 1 });
metering.emit({ tenant: tenantId, metric: 'jobMillis', dimension: job.kind, units: execMs });
for (const [metric, units] of Object.entries((resultado && resultado.usage) || {})) {
  if (!WEIGHTS[metric]) { logger.warn(`[metering] executor ${job.kind} declarou '${metric}' sem tarifa — ignorado`); continue; }
  metering.emit({ tenant: tenantId, metric, units });
}
logger.info(`[worker] job ${job.ID} (${job.kind}) concluído em ${execMs}ms`);
return { outcome: 'completed' };
```

`policyTick` (loop.js:277): cronometra `fn(db, ctx)`; no sucesso emite `policyRuns/<name>` `+1` e `policyMillis/<name>` `+ms`; no `catch` nada (o WARN existente permanece). `withTenant` continua sendo a única forma de abrir transação: o emit é em memória.

Contrato do executor em `executors.js` (comentário do registry): `async (job, ctx) => void | { usage?: Record<string, number> }` — lançar sinaliza falha; `usage` é quantidade física por métrica da tarifa.

### 4.3 Executores declaram quantidade; ninguém soma contador

| Executor | Antes | Depois |
|---|---|---|
| `scan.js:294-302` | `bumpCounter(scanRuns +1)`, `bumpCounter(ingestedEvents +inserted)` | `return { usage: { ingestedEvents: inserted } }` — a run é da fronteira |
| `ingest.js:83-124` | sem contagem | `return { usage: { ingestedEvents: inserted } }` (fecha o item 1 do §1.2) |
| `exporter.js:681-682` | `bumpCounter(exportRuns +1)`, `bumpCounter(storageBytes +out.storageBytes)` | `return { usage: { storageBytes: out.storageBytes } }` |
| `archive.js:484` | `bumpCounter(storageBytes +meter.sizeBytes)` | `return { usage: { storageBytes: meter.sizeBytes } }` |
| `digest.js:398-503` | sem contagem | `deliver` devolve `outcome`; o executor soma `SENT` e faz `return { usage: { notificationsSent: enviados } }` |

Rollback é grátis por construção: a quantidade só chega ao acumulador quando `queue.complete` já comitou.

### 4.4 `srv/lib/metering/channel.js` — NOVO

```js
'use strict';
/** Fronteira de canal (ADR-0040 r.6). `CHANNELS` é registry FECHADO: adaptador
 *  novo (MCP, A2A) entra aqui e ganha linha em `WEIGHTS.channelCalls.byDimension`
 *  — TC-CRD-10 reprova até as duas existirem. `UI` não é canal: humano na
 *  interface não gera débito por chamada. */
const cds = require('@sap/cds');
const metering = require('./index');
const LOG = cds.log('metering');
const CHANNELS = Object.freeze(['PUSH', 'API']);

/** Middleware express para rota fora do OData: emite no `finish` 2xx. */
function express(channel, { logger = LOG } = {}) {
  if (!CHANNELS.includes(channel)) throw new Error(`channel.express: canal '${channel}' fora do registry`);
  return (req, res, next) => {
    res.on('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      const tenant = res.locals && res.locals.tenant;
      if (!tenant) { logger.warn?.(`[metering] canal ${channel} respondeu ${res.statusCode} sem tenant — não apurado`); return; }
      metering.emit({ tenant, metric: 'channelCalls', dimension: channel, units: 1 });
    });
    next();
  };
}

/** Handler `before('*')` para serviços OData: cliente técnico = pseudo-papel `system-user`. */
function odata(srv) {
  srv.before('*', (req) => {
    if (!req.user || typeof req.user.is !== 'function' || !req.user.is('system-user')) return;
    if (!req.tenant) return;
    req.on('succeeded', () => metering.emit({ tenant: req.tenant, metric: 'channelCalls', dimension: 'API', units: 1 }));
  });
}

module.exports = { CHANNELS, express, odata };
```

Montagem: `srv/server.js` — `cds.on('bootstrap', (app) => mountEmWebhook(app, { channel: channel.express('PUSH') }))` (o `mountEmWebhook` recebe o middleware por `overrides` e o instala na rota, antes do `express.json`); `cds.on('served', (services) => { for (const s of [services.MainService, services.AiAssistService]) if (s) channel.odata(s); })`; `cds.on('listening', () => metering.start())`. `push.js:197`: `res.locals.tenant = tenant.tenantId;` ao lado do `deps.tx(tenant.tenantId, …)`.

### 4.5 `srv/lib/metering/occupancy.js` — NOVO (política `usage-sampler`)

```js
'use strict';
/** Ocupação por amostra diária (ADR-0040 r.3): registros × dias por entidade
 *  de RETENTION_OWNED. A UNIQUE de `UsageSamples.day` arbitra: o INSERT que
 *  perde devolve `skipped`, nunca soma. */
const { isUniqueViolation } = require('../errors');
const metering = require('./index');
const SAMPLES = 'mav.context.UsageSamples';

async function sample(db, { tenant, logger, now = Date.now() }, { cds = require('@sap/cds'), owned = require('../retention').RETENTION_OWNED } = {}) {
  const { INSERT, SELECT } = cds.ql;
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    await db.run(INSERT.into(SAMPLES).entries({ day, sampledAt: new Date(now).toISOString() }));
  } catch (e) {
    if (isUniqueViolation(e)) return { skipped: `amostra de ${day} já existe` };
    throw e;
  }
  const amostra = {};
  for (const entity of Object.keys(owned)) {
    const row = await db.run(SELECT.one.from(entity).columns('count(*) as total'));
    const total = Number(row?.total ?? row?.TOTAL ?? 0);          // leitura defensiva de caixa (pitfall §3.1)
    amostra[entity] = total;
    metering.emit({ tenant, metric: 'recordDays', dimension: entity, units: total, nowMs: now });
  }
  logger?.info?.(`[metering] amostra de ocupação ${day}: ${Object.keys(amostra).length} entidade(s)`);
  return { day, amostra };
}

module.exports = { sample };
```

`connectors/index.js`: `policies.register('usage-sampler', (db, ctx) => require('../lib/metering/occupancy').sample(db, ctx));`. `RETENTION_OWNED` já é exportado por `retention.js:711`.

### 4.6 Emissores de quantidade no `srv`

- `srv/service.js:3452-3468` (observador do audit-log): o corpo do `setImmediate` vira `metering.emit({ tenant, metric: 'auditRecords', units: n })` — sem `cds.tx`, sem `bumpCounter`; o `setImmediate` e o tally por contexto permanecem (é o que garante "requisição que falha não conta").
- `srv/lib/ai/metering.js:113-116`: o espelho vira `metering.emit({ tenant, metric: 'aiTokens', units: delta.totalTokens })` — `record` passa a receber `tenant` (o `orchestrate` já o tem). A linha rica (`AiConsumptionCounters`) continua síncrona e intocada.

### 4.7 `srv/lib/credit-weights.js` — tarifa 2.0.0

```js
const WEIGHTS_VERSION = '2.0.0';
const WEIGHTS = Object.freeze({
  // ── fronteira de job (ADR-0040 r.1) — dimensão = kind; padrão 0: kind novo é
  //    apurado e não cobrado até ganhar linha aqui (TC-CRD-10 obriga a linha) ──
  jobRuns:      Object.freeze({ weight: 0, per: 1,      group: 'PLATFORM', byDimension: Object.freeze({ SCAN: 1, EXPORT: 5, INGEST: 0, DIGEST: 0, RETENTION: 0, ARCHIVE: 0 }) }),
  jobMillis:    Object.freeze({ weight: 1, per: 60000,  group: 'PLATFORM', byDimension: Object.freeze({ SCAN: 1, EXPORT: 1, INGEST: 1, DIGEST: 1, RETENTION: 0, ARCHIVE: 0 }) }),
  // ── fronteira de política — custo do fornecedor, visível no custo de servir ──
  policyRuns:   Object.freeze({ weight: 0, per: 1,      group: 'PLATFORM' }),
  policyMillis: Object.freeze({ weight: 0, per: 60000,  group: 'PLATFORM' }),
  // ── fronteira de canal (r.6) — dimensão = canal do registry CHANNELS ──
  channelCalls: Object.freeze({ weight: 1, per: 100,    group: 'PLATFORM', byDimension: Object.freeze({ PUSH: 0, API: 1 }) }),
  // ── quantidade declarada ao fecho (r.2) ──
  ingestedEvents:    Object.freeze({ weight: 1, per: 100,     group: 'PLATFORM' }),
  storageBytes:      Object.freeze({ weight: 1, per: 2 ** 30, group: 'PLATFORM' }),
  auditRecords:      Object.freeze({ weight: 1, per: 1000,    group: 'PLATFORM' }),
  notificationsSent: Object.freeze({ weight: 1, per: 100,     group: 'PLATFORM' }),
  aiTokens:          Object.freeze({ weight: 1, per: 1000,    group: 'AI' }),
  // ── ocupação (r.3) — dimensão = entidade de RETENTION_OWNED ──
  recordDays:   Object.freeze({ weight: 1, per: 1_000_000, group: 'PLATFORM' }),
});

function weightOf(metric, dimension = '') {
  const spec = WEIGHTS[metric];
  if (!spec) return null;
  const w = spec.byDimension && Object.prototype.hasOwnProperty.call(spec.byDimension, dimension) ? spec.byDimension[dimension] : spec.weight;
  return { weight: w, per: spec.per, group: spec.group };
}
function debitOf(metric, units, dimension = '') {
  const w = weightOf(metric, dimension);
  if (!w) return null;
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return (n / w.per) * w.weight;
}
module.exports = { WEIGHTS_VERSION, WEIGHTS, weightOf, debitOf, groupOf };
```

### 4.8 `srv/lib/credit.js` — extrato por (métrica, dimensão)

- `monthlyDebitsFrom`: `debitOf(row.metric, row.value, row.dimension ?? '')`; métrica sem peso continua ignorada com WARN.
- `statement`: `lines` = uma linha por (métrica, dimensão) com `weightOf(...).weight > 0`, união de (métricas da tarifa × dimensões explícitas em `byDimension` com peso > 0, zeradas quando sem contador) e (linhas observadas com peso > 0); `included` = linhas observadas com peso 0 — `{metric, dimension, group, units, credits: 0}`. `readCounters` (`:288-291` e `service.js:1791`) projeta também `dimension`.
- `srv/service.cds`: `CreditLine.dimension : String(40)`; `CreditLine.weight : Decimal(9,4)` e `CreditLine.per : Integer64` — o peso e o lote **efetivos** da linha, lidos de `weightOf(metric, dimension)` (absorve o `PLAN_BACKEND_CREDIT_LINE_REGRA` do shell, cuja versão v1 lia `WEIGHTS[metric]` direto — com `byDimension` isso mostraria na tela uma regra diferente da que o débito usa); `CreditStatement.included : array of CreditLine` (com `weight = 0`). Aditivo — nenhum campo muda de tipo. TC-CRD-10 v2 afirma também que toda linha de `lines`/`included` traz `weight`/`per` numéricos iguais aos de `weightOf`.

### 4.9 Schema, retenção, env

- `db/schema.cds`: §2. `srv/lib/retention.js`: entrada de `UsageSamples` (§2); a entrada de `ConsumptionCounters` não muda (`bulk`, `period`).
- `docs/runtime/ENVIRONMENT_PARAMS.md`: `METER_FLUSH_MS` (default `5000`, ms, `srv/lib/metering/index.js` — janela máxima de contagem perdida em crash; doc `06_Credito_e_Consumo.md`). `scripts/check-env-params.js` confere nos dois sentidos.

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-metering.js`, node puro com `withTenant` injetado; TC-CRD-10 em `test-credit.js`)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-MET-1 | Fronteira de job: sucesso apura runs + duração | `createLoop` com executor stub que resolve em ~30 ms, `withTenant` em memória | `runJob(t1, {kind:'X'})` | acumulador: `jobRuns/X = 1`, `jobMillis/X ≥ 30`; nada no banco antes do flush |
| TC-MET-2 | Fronteira de job: falha e posse perdida NÃO apuram | executor que lança; executor ok com `complete` devolvendo `false` | `runJob` ×2 | acumulador vazio nos dois casos |
| TC-MET-3 | Quantidade declarada só no `completed` | executor `→ {usage:{ingestedEvents:3, foo:1}}` | `runJob` | `ingestedEvents/'' = 3`; `foo` ignorado com WARN nominal; mesmo executor lançando após declarar → nada |
| TC-MET-4 | INGEST real declara `inserted` | `ingest.executor` com `normalize`/`classify` dublados, 3 novos + 2 duplicados (UNIQUE) | executor | retorno `{usage:{ingestedEvents:3}}` (fecha §1.2-1); SCAN idem via `scan.executor` |
| TC-MET-5 | Fronteira de política | `policies.register('p1', ok)`, `('p2', throws)` | `policyTick()` | `policyRuns/p1 = 1`, `policyMillis/p1 > 0`; nada para `p2`; `summary.failures = 1` |
| TC-MET-6 | `emit`/`flush`: chave por período, agregação, tx por tenant, retentativa | 5 emits em 2 tenants, `withTenant` que falha 1× para t2 | `flush()` ×2 | t1 gravado no 1º flush; t2 volta ao acumulador com WARN e grava no 2º; `bumpCounter` chamado com `dimension`; emit sem tenant/units≤0 → `false` |
| TC-MET-7 | Canal express: 2xx com tenant apura; 4xx e sem tenant não | `channel.express('PUSH')` sobre `res` fake | `finish` com 202+tenant / 401+tenant / 202 sem tenant | `channelCalls/PUSH = 1` só no 1º; WARN "sem tenant" no 3º; canal fora de `CHANNELS` lança |
| TC-MET-8 | Canal OData: só `system-user` e só no `succeeded` | `srv` fake com `before`; `req.user.is` dublado | humano / técnico ok / técnico que falha | `channelCalls/API = 1` só no técnico ok |
| TC-MET-9 | Amostra diária arbitrada pela UNIQUE | `db` em memória; 2 entidades no `owned` dublado | `sample()` ×2 no mesmo dia; ×1 no dia seguinte | 1º: `recordDays/<e> = count`; 2º: `{skipped}` e nada emitido; 3º: nova amostra |
| TC-MET-10 | **Proibitivo**: ninguém escreve contador fora do módulo | scrape de `srv/` | `grep bumpCounter(` e `INSERT.into(COUNTERS|'mav.context.ConsumptionCounters'` | 0 hits fora de `srv/lib/metering/`; autoprova: injetar a string num arquivo temporário reprova |
| TC-MET-11 | Isolamento de tenant | emits para t1 e t2 | `flush()` | `withTenant` invocado uma vez por tenant, cada um com só as suas linhas |
| TC-MET-12 | Extrato: `lines` × `included`, dimensão desconhecida → padrão, métrica desconhecida → WARN | counters com `jobRuns/SCAN`, `jobRuns/NOVO`, `policyRuns/x`, `zzz` | `statement()` | `SCAN` em `lines` (1 crédito/run); `NOVO` em `included` (padrão 0); `policyRuns/x` em `included`; `zzz` ausente com WARN; `monthDebit` = soma arredondada uma vez; `weightsVersion = '2.0.0'` |
| TC-CRD-10 (v2) | **Paridade estrutural registry × tarifa, nos dois sentidos** | `connectors/index.registerAll()` num registry limpo; `CHANNELS` | comparação | `deepStrictEqual(sorted(registeredKinds()), sorted(keys(jobRuns.byDimension)))` e idem para `jobMillis`; `deepStrictEqual(sorted(CHANNELS), sorted(keys(channelCalls.byDimension)))`; toda métrica emitida em `srv/` (`metric: '…'` e `usage: {…}`) tem peso; autoprova: kind fantasma reprova nomeando-o |
| TC-CRD-3/9/12 | Retrocompatibilidade da suíte existente | — | — | continuam verdes com `debitOf(metric, units)` (dimensão default `''`) e com `lines` ainda presentes |

### 5.2 Cadeia de observação — evento por push vira débito no extrato

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Broker entrega 1 CloudEvent novo | `POST /ingest/em/<sub>/<src>` → `202 {accepted:1, job}` | 4xx → credencial/forma; ver `[push]` no log |
| 2 | Job INGEST concluído | log `[worker] job <id> (INGEST) concluído em Nms` | não aparece → executor lançou (`[ingest]` no log) |
| 3 | Flush persistiu | log `[metering]` sem WARN em ≤ `METER_FLUSH_MS` | WARN "flush do tenant … falhou" → `bumpCounter`/tx |
| 4 | **SQL bruto** | `SELECT metric, dimension, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS WHERE period='<YYYY-MM>' AND metric IN ('ingestedEvents','jobRuns','jobMillis','channelCalls')` → `ingestedEvents/''` +1, `jobRuns/INGEST` +1, `jobMillis/INGEST` +N, `channelCalls/PUSH` +1 | linha ausente → emit não rodou (fronteira) ou flush não gravou |
| 5 | Extrato | `POST /main/getCreditStatement` → `lines[]` contém `{metric:'ingestedEvents', units:+1}`; `included[]` contém `jobRuns/INGEST` e `channelCalls/PUSH` | `included` vazio → `statement` não separa peso 0 |
| 6 | UI | `ctx-admin` → linha "Eventos ingeridos" com as unidades; seção "Incluído na assinatura" listando "Execuções de job · Ingestão por push" | rótulo cru `jobRuns` → i18n sem a chave |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | HDI recusa a chave nova em `ConsumptionCounters` com linhas | Upgrade de tenant falha | Gate na ETAPA 0 sobre tenant do DEV com linhas; fallback fixado no §2 (`UsageCounters` + união no leitor) |
| R2 | `req.user.is('system-user')` não vale para o token CC do XSUAA nesta versão do `@sap/xssec` | `channelCalls/API` nunca sobe (gap com cara de fechado) | ETAPA 0 mede com token CC real; se falso, a detecção usa `req.user.tokenInfo.getGrantType() === 'client_credentials'` — decisão registrada aqui, não no PROMPT |
| R3 | Tempo de parede inclui espera pela fonte/relay/modelo | `jobMillis` superestima processamento | Peso de partida baixo (1/min) e cobrança só de kinds com trabalho do cliente; RETENTION/ARCHIVE em 0 |
| R4 | Crash entre emit e flush | Contagem perdida (≤ 5 s) | A favor do cliente (P7); `stop()` no SIGTERM faz flush final |
| R5 | `INSERT` da amostra vence e o `COUNT` lança (tenant sem tabela nova ainda) | Dia sem amostra | Falha é logada pelo `policyTick`; a UNIQUE já gravada impede repetição — dia perdido a favor do cliente |
| R6 | `lines` sem `scanRuns` quebra rótulo do `ctx-admin` | UI mostra chave crua | §9: rótulo por (métrica, dimensão) com fallback ao nome; i18n para as 7 métricas e as dimensões conhecidas |
| R7 | Executor declara métrica fora da tarifa | Volume sem preço | WARN nominal + TC-CRD-10 v2 varre `usage: {…}` no source |
| R8 | Linhas `scanRuns`/`exportRuns` antigas no DEV | WARN a cada extrato e débito histórico sumido | ETAPA 9: `UPDATE` de renomeação no container (runbook), conferido por `SELECT DISTINCT metric` |

---

## 7. Checklist

- [ ] `grep -rn "bumpCounter(" srv/ | grep -v "srv/lib/metering/"` → 0 hits
- [ ] `grep -n "key dimension" db/schema.cds` → 1 hit; `grep -n "entity UsageSamples" db/schema.cds` → 1 hit
- [ ] `grep -n "UsageSamples" srv/lib/retention.js` → entrada em `RETENTION_OWNED`
- [ ] `grep -n "metering.emit" srv/worker/loop.js` → ≥ 4 hits (jobRuns, jobMillis, usage, policyRuns/policyMillis)
- [ ] `grep -n "return { usage" srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/archive.js srv/lib/extract/exporter.js srv/lib/notify/digest.js` → 5 hits
- [ ] `grep -n "res.locals.tenant" srv/connectors/push.js` → 1 hit; `grep -n "channel.express\|channel.odata\|metering.start" srv/server.js` → 3 hits
- [ ] `grep -n "usage-sampler" srv/connectors/index.js` → 1 hit
- [ ] `grep -n "WEIGHTS_VERSION = '2.0.0'" srv/lib/credit-weights.js` → 1 hit; `grep -c "byDimension" srv/lib/credit-weights.js` → ≥ 3
- [ ] `grep -n "included" srv/service.cds srv/lib/credit.js` → tipo e extrato
- [ ] `grep -cE "^\s+(weight|per)\s+:" srv/service.cds` → 2 (os dois campos em `CreditLine`); `grep -n "weight, per" srv/lib/credit.js` → na montagem das linhas
- [ ] `grep -n "METER_FLUSH_MS" docs/runtime/ENVIRONMENT_PARAMS.md srv/lib/metering/index.js` → declaração E call site
- [ ] `grep -n "metric.jobRuns\|metric.jobMillis\|metric.channelCalls\|metric.notificationsSent\|metric.recordDays" mav-context-engine-shell/apps/ctx-admin/webapp/i18n/i18n.properties` → 5 hits (e em `i18n_en.properties`)
- [ ] `node --check` em todos os `.js` tocados
- [ ] `node test/lib/test-metering.js` → 0 FAIL; `node test/lib/test-credit.js` → 0 FAIL com TC-CRD-10 v2
- [ ] `npm test` verde sem regressão vs baseline; `npm run lint` e `npm run lint:docs` exit 0
- [ ] DEV: SQL da cadeia §5.2 elo 4 com as 4 linhas; `SELECT DISTINCT metric FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS` sem `scanRuns`/`exportRuns`

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Medições de contrato (P8)** no DEV: (a) upgrade HDI de `ConsumptionCounters` com `dimension` na chave sobre tenant com linhas — output real do `cds-mtx upgrade`; (b) `req.user.is('system-user')` com token client-credentials real contra `/main/$metadata` — output real. Registrar os dois em anexo; fallback do §2/R2 só se a medição mandar | anexo `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/` |
| 1 | Schema + retenção (§2) | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | Módulo de apuração (§4.1) e `bumpCounter` movida | `srv/lib/metering/index.js`, `counters.js`, `srv/lib/extract/exporter.js` |
| 3 | Fronteiras do worker (§4.2) + contrato do executor + start/stop | `srv/worker/loop.js`, `executors.js`, `index.js` |
| 4 | Executores declaram `usage` (§4.3) | `scan.js`, `ingest.js`, `archive.js`, `exporter.js`, `digest.js` |
| 5 | Fronteira de canal (§4.4) + `res.locals.tenant` + bootstrap | `srv/lib/metering/channel.js`, `srv/connectors/push.js`, `srv/server.js` |
| 6 | Ocupação (§4.5) + registro da política | `srv/lib/metering/occupancy.js`, `srv/connectors/index.js` |
| 7 | Emissores do `srv` (§4.6); tarifa v2 e extrato (§4.7, §4.8) com `weight`/`per` por linha; tipos CDS | `srv/service.js`, `srv/lib/ai/metering.js`, `srv/lib/credit-weights.js`, `srv/lib/credit.js`, `srv/service.cds` |
| 8 | Testes (§5.1): suíte nova + TC-CRD-10 v2 | `test/lib/test-metering.js`, `test/lib/test-credit.js` |
| 9 | Docs e coleção na mesma janela (§5.2 do guia): tarifa v2, métricas de fronteira, `METER_FLUSH_MS`, receita de renomeação das linhas legadas no runbook | `docs/api/06_Credito_e_Consumo.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/requests/credito.http`, runbook DEV |
| 10 | Frontend (§9) + rebuild de `dist/` | `mav-context-engine-shell/apps/ctx-admin/` |
| 11 | Rodar suítes e lints; comparar com baseline (§7); cadeia §5.2 no DEV | — |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (portal do assinante) |
| **Justificativa** | O extrato é do tenant; a mudança é de rótulo e de uma seção nova no app que já o renderiza |
| **Serviços consumidos** | `MainService` — `getCreditStatement` (`lines[]` com `dimension`, `included[]`) |
| **Roles** | `Viewer` (leitura do extrato, como hoje) |
| **App de referência** | o próprio `ctx-admin` (`Admin.controller.js`, `_groupLabel`) |

### 9.2 Escopo do app

Rotular cada linha por (métrica, dimensão) e mostrar, em seção recolhida, o que foi apurado com peso zero. **Fora de escopo:** extrato por operação de IA (DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01, decisão própria); calibração de pesos (pricing).

### 9.3 Integração com backend

`lines[]`: `{metric, dimension, group, units, credits, weight, per}` — rótulo = `metric.<metric>` + (`dimension` ? ` · ` + `dimension.<dimension>` : ``), fallback ao valor cru. `included[]`: mesma forma, `credits = 0` e `weight = 0`. A coluna "Regra" já existente no app (`_ruleText`, escondida enquanto `hasRules` é falso) passa a aparecer com os campos do backend: "1 cr por varredura" / "1 cr a cada 100 eventos" para peso > 0, e o texto de `section.included` ("incluído na assinatura") para peso 0. Contrato em [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md) §3.

### 9.4 UX

```
┌ Consumo do mês ─────────────────────────────────────────────┐
│ Plataforma                                    Créditos      │
│  Execuções de job · Varredura        720 run      720       │
│  Tempo de execução · Varredura     54 000 ms        1       │
│  Eventos ingeridos                 12 300          123      │
│  Chamadas de canal · Cliente técnico   80            1      │
│  Mensagens enviadas                    40            0,4    │
│  Ocupação · Eventos             3 100 000 reg·dia    3      │
│ IA                                                          │
│  Tokens de IA                     41 000           41       │
│ ▸ Incluído na assinatura (apurado, sem débito)              │
│    Execuções de job · Ingestão por push   410      —        │
│    Execuções de política · credit-watch  4 320     —        │
└─────────────────────────────────────────────────────────────┘
```

Seção "Incluído na assinatura" recolhida por default; sem `included` → seção oculta. Sem dados → cartão vazio como hoje.

### 9.5 Fluxo inicial do usuário

1. Carrega o contexto e a role (como hoje). 2. `callAction('getCreditStatement')`. 3. Mapeia `lines` e `included` com o rótulo composto. 4. Soma por grupo só sobre `lines` (o `included` não entra no total — `credits` é 0 por contrato).

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| `Viewer` | extrato inteiro | nada | somente leitura |
| `Admin` | idem | idem | — |

Sem mudança de permissões; a UI só rotula. Quem barra é o backend.

### 9.7 Arquivos e integração no shell

Modificar: `apps/ctx-admin/webapp/controller/Admin.controller.js` (mapeamento de `included`, rótulo composto, `_ruleText` com o ramo de peso zero), `apps/ctx-admin/webapp/view/Admin.view.xml` (painel recolhível), `apps/ctx-admin/webapp/i18n/i18n.properties` + `i18n_en.properties` (chaves `metric.jobRuns`, `metric.jobMillis`, `metric.policyRuns`, `metric.policyMillis`, `metric.channelCalls`, `metric.notificationsSent`, `metric.recordDays`, `dimension.SCAN`, `dimension.INGEST`, `dimension.DIGEST`, `dimension.EXPORT`, `dimension.RETENTION`, `dimension.ARCHIVE`, `dimension.PUSH`, `dimension.API`, `section.included`). Rebuild do `dist/` do app (os apps são servidos do artefato buildado).

### 9.8 Verificação do frontend

- [ ] técnico: nenhum datasource novo; chaves i18n presentes nos dois arquivos
- [ ] integração: `dist/` do `ctx-admin` reconstruído e servido
- [ ] funcional: extrato de um tenant com INGEST mostra "Eventos ingeridos" com as unidades e "Execuções de job · Ingestão por push" na seção recolhida
- [ ] funcional: a coluna "Regra" aparece (`hasRules` verdadeiro) com "1 cr a cada 100 eventos" na linha de eventos e "incluído na assinatura" nas linhas de peso zero

## 10. Nota de fecho (2026-09-19)

Executado no mesmo dia da aprovação, com deploy no DEV e a cadeia §5.2 observada de ponta a ponta pelo instrumento versionado `scripts/probe-medicao-runtime.js` (elos 1–5); o elo 6 (`DT-VALIDATION-RUNTIME-PENDING-16`) foi confirmado em tela pelo operador em 2026-09-21. O que a execução mudou ou ensinou em relação a este PLAN:

- **As duas medições da P8 confirmaram os caminhos principais** (HDI migra a chave com dados por *shadow table*; `system-user` sai da fábrica do CAP com token real). Os fallbacks do §2 e do R2 não foram usados, mas ficam escritos.
- **R1 tem um custo que o PLAN não nomeou:** o upgrade do tenant RECRIA `ConsumptionCounters` (cópia de dados) — dezenas de linhas, sem efeito prático; conta para uma tabela grande no futuro.
- **Um defeito só visível no SQLite** (o corte de meses da retenção presumia a coluna `period`) mostrou que "entidade nova em `RETENTION_OWNED`" é mudança de contrato do executor, não só de mapa — o cutoff passou a honrar a `key` (F13).
- **A fronteira apura o job concluído mesmo quando o executor não declara nada** (um `EXPORT` que encontra a extração já COMPLETED): no worker real esse run é `lost` pelo fencing; o único jeito de produzir um job no-op concluído é um enfileiramento duplicado que o 409 impede. Registrado no F15; não é caso de produto.
- **O elo 5 por HTTP depende de uma decisão que não é desta frente:** o cliente técnico precisa de papel (`DT-CTX-CANAL-API-CLIENTE-TECNICO-01`). A apuração e a tarifa já o esperam.
- **Custo recorrente confirmado como uma linha de dado:** o `usage-sampler` entrou no registry e a paridade de TC-CRD-10 exigiu exatamente isso — nenhum emissor novo, nenhuma métrica nova.
- **Portabilidade:** `prompt-registry` normaliza CRLF; `engines.node` ficou desalinhado do plugin de SQLite (`DT-CTX-ENGINES-NODE-SQLITE-01`).
