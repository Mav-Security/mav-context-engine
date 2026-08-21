# PLAN — F8b: crédito como limitador de capacidade — pesos versionados, ledger de concessões, extrato decomposto e degradação que nunca para a coleta

**TL;DR:** Materializa a camada comercial da [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) sobre os contadores que a F8a acabou de provar em produção: uma **tabela de pesos por operação versionada em código**, um **ledger de concessões de crédito** no container do provider (`CreditGrants` — assinatura, pacote avulso com validade de 12 meses, bônus), **saldo e extrato derivados na leitura** (nunca materializados — zero estado a reconciliar), a action **`getCreditStatement`** com decomposição plataforma × IA e projeção de esgotamento, e a política **`credit-watch`** no worker: saldo esgotado ou teto mensal atingido ⇒ a cadência de varredura **degrada** (espaça), e **coleta, trilha e notificação nunca param** — o invariante do ADR-0011 §4 vira teste proibitivo. Resultado observável: tenant com concessão vê extrato com saldo/burn/projeção; sem saldo, o próximo SCAN é agendado com o fator de degradação e a fonte continua `enabled`, o push continua aceito.
**Status:** Executado *(aprovado, executado e validado em runtime em 2026-08-19 — ver nota de fecho abaixo)*
**Dependências:** **F8a** ([PLAN_CTX_GTM_STORE](PLAN_CTX_GTM_STORE.md) — as 5 métricas de `ConsumptionCounters` com valor real; `tenant-plan.js`; `readTenant`) · F1 ([PLAN_CTX_SAAS_MTXS](PLAN_CTX_SAAS_MTXS.md) — `db-platform/`, deployer estático, registry de knobs) · F3/F4 ([PLAN_CTX_JOB_ORCHESTRATION](PLAN_CTX_JOB_ORCHESTRATION.md), [PLAN_CTX_INGESTAO](PLAN_CTX_INGESTAO.md) — políticas por tenant no worker; `scheduleNext` como ponto único de cadência) · [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (decisões 1–6 — este PLAN materializa, não re-decide) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) §4 (ordem de degradação; contadores de IA separados) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (o regime "conteúdo versionado em código" que os pesos espelham).
**Escopo:** Schema do **PROVIDER** (`db-platform/schema.cds` — 1 entidade nova; **zero** mudança no container do tenant) · Service (`srv/lib/credit-weights.js` e `srv/lib/credit.js` novos; action no `srv/service.js`) · Worker (política `credit-watch` + fator de degradação no `scheduleNext`) · Erros/i18n · Docs de API, runbook, registro de parâmetros. **Sem app UI5** (§9 removida: saldo/projeção na tela são F7+; esta entrega estabiliza o contrato que a tela consome). **Fora de escopo (declarado):** reporte de consumo ao billing da Store e pós-pago integral (**P9 aberta** — a mecânica de teto entra, o reporte não); compra self-service de pacote (Store/F8c); conversão crédito↔EUR (decisão de listagem — o produto opera em **créditos**, D6 residual "valor do crédito" é de pricing); contador e degradação de **IA** (`AiConsumptionCounters` nasce na IA-F0, hoje bloqueada — os **pesos** de IA nascem na tabela como dado versionado, com a linha zerada no extrato); UI de concessão (o INSERT de `CreditGrants` é ato do operador via runbook até a F8c).
**Arquivos afetados:**
- `db-platform/schema.cds` — **NOVA** entidade `CreditGrants` (ledger de concessões, container do provider)
- `srv/lib/credit-weights.js` — **NOVO**: tabela de pesos versionada (v1) + resolução por métrica
- `srv/lib/credit.js` — **NOVO**: saldo/extrato derivados (FIFO por expiração, função pura) + status com cache para o worker
- `srv/lib/platform-reader.js` — leitor de `CreditGrants` por tenant (mesmo módulo, mesmo padrão de alias quotado)
- `srv/service.js` — action `getCreditStatement` (read-only, decomposição + projeção)
- `srv/service.cds` — a action e seus tipos
- `srv/connectors/scan.js` — fator de degradação no `scheduleNext` (1 linha no cálculo do `scheduledAt`)
- `srv/worker/index.js` ou `srv/connectors/index.js` — registro da política `credit-watch`
- `srv/lib/tenant-settings-registry.js` — knob `CREDIT_MONTHLY_CAP` (teto do cliente, ADR-0021 decisão 5)
- `docs/api/06_Credito_e_Consumo.md` — **NOVO** doc da frente + `docs/api/requests/credito.http`
- `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/api/00_Contrato_de_Erro.md`, `_i18n/*`

---

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-19
>
> Par executado pelo [PROMPT_CTX_CREDITO_CONSUMO](PROMPT_CTX_CREDITO_CONSUMO.md) (ETAPAs 0–10). Entregues: `CreditGrants` no container do **provider** (ledger append-only; saldo **nunca** é coluna), tabela de pesos versionada em código (`WEIGHTS_VERSION 1.0.0`, sincronismo peso×métrica guardado por teste), `credit.js` (FIFO por expiração em função **pura**, extrato decomposto plataforma × IA, projeção, teto do cliente `CREDIT_MONTHLY_CAP`), action `getCreditStatement`, e a política `credit-watch` → cache com TTL → fator no ponto único de cadência. Suíte: **46/46** (bateria `test-credit.js` 10 casos + TC-CRD-9/12 na integração); **6 mutações** com revert por hash (M1–M6), incluindo a M4 que prova o proibitivo: degradar **desabilitando** a fonte reprova.
>
> **Porta 3 fechada no DEV (tenant `90ea880a`), a cadeia §5.2 inteira:**
>
> - **Conceder reflete sem deploy:** `INSERT` de `PACKAGE 500` no provider → extrato seguinte com `mode: CREDIT`, `balance: 497` — o débito de 3 é a conta real do mês (`3 scanRuns×1 + 12 ingestedEvents/100 + …`, arredondada no total), conferível à mão contra `ConsumptionCounters`; `weightsVersion` e `projectionDays: 4970` no payload.
> - **Esgotar degrada — e só degrada:** grants removidas → `watch` real `{EXHAUSTED, factor 4, balance: -3}` → SCAN de fonte com cadência 60 min agendado a **240 min**, com a fonte **`enabled: true`**. E a prova involuntária mais forte: o **worker de produção**, sozinho, reagendou o SCAN da fonte REAL com `+480 min` (cadência 120 × fator 4) durante a janela esgotada — política, cache e `scheduleNext` reais, sem probe no meio.
> - **Recarga volta ao normal:** `BONUS 500` → `{OK, factor 1, balance: 494}` no tick seguinte.
> - **Nada parou:** fonte `enabled` o tempo todo; a cadeia real de SCAN foi reposta pelo `scan-recovery` e antecipada ao ritmo normal ao final; push/digest intocados (provados por TC-CRD-9 no servidor real: ingestão aceita e nenhum subsistema fora do fecho do SCAN consulta crédito — guard estrutural).
> - **Limpeza completa:** grants de teste zeradas, plano do tenant de volta a `FREE`, fila real restaurada, `/tmp` do droplet vazio.
>
> **O que a execução ensinou:** (F1) o cenário do FIFO precisava de ordens **divergentes** entre concessão e expiração para a mutação discriminar; (F2) política recebe `db` **tenant-scoped** do worker — probe que passa `db` cru mede vácuo; (F3) probe de degradação **nunca** deve usar a fonte real: o anti-duplicação do `scheduleNext` esconde o efeito e a limpeza machuca a fila viva — fonte semeada sempre.
>
> **Fora de escopo confirmado:** reporte à Store e pós-pago (P9 aberta — F8c), IA (`aiTokens` com peso e linha zerada, emissor na IA-F0), conversão crédito↔EUR (pricing/D14). **Próximo do trilho: F8c é ato do operador pós-gate; o trilho de código segue para o gate final (ROTEIRO §7) ou para os abertos (F4b represada, M1 do motor em Planejamento).**

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Uma moeda para o cliente, dois contadores por dentro** (ADR-0021 d.1): o extrato expõe o crédito único **decomposto** plataforma × IA | `getCreditStatement` devolve linhas por métrica com grupo `PLATFORM`/`AI`; a linha de IA existe desde já, zerada, esperando a IA-F0 |
| P2 | **O crédito é o limitador de capacidade; não há gate de contagem em plano pago** (ADR-0021 d.1) | Esta frente **não cria limite novo de cadastro**; o que ela faz com saldo esgotado é **degradar cadência** — e os trilhos físicos da F8a permanecem o que são: proteção, não preço |
| P3 | **Ordem de degradação do ADR-0011 §4**: IA cai primeiro, depois a cadência de varredura; **coleta e trilha nunca param** | Sem IA no produto ainda, o primeiro degrau ativo é a cadência. O invariante "nunca para" vira **teste proibitivo**: fonte segue `enabled`, push segue aceito, digest segue saindo, com saldo ≤ 0 |
| P4 | **Pacote pré-pago vale 12 meses; créditos da assinatura seguem o ciclo** (ADR-0021 d.6) | `CreditGrants.expiresAt` obrigatório; crédito expirado não usado é perdido — a atribuição débito→concessão é **FIFO por expiração**, determinística e derivada (nunca gravada) |
| P5 | **Teto configurável é escolha do cliente** (ADR-0021 d.5, D6a: instrumento de alçada) | Knob `CREDIT_MONTHLY_CAP` no registry fechado de `TenantSettings` (créditos/mês; `0` = sem teto adicional — no pré-pago o saldo já é o teto natural) |
| P6 | **D6 decidida, D6-residual e D14 abertas** (valor do crédito em EUR; custo de servir) | O produto opera em **créditos**; nenhum valor em EUR entra no código. Os **pesos v1 são calibráveis por natureza** (tabela versionada) e a calibração pré-GA é ato de pricing (D14), não de código |
| P7 | **P9 aberta** (reporte de uso ao billing da Store) | Pós-pago integral **não** entra; o modo desta entrega é o pré-pago com teto — a rede de segurança de overage vem com a F8c quando P9 fechar |
| P8 | **Tier gratuito opera sob COTA, não sob crédito** (ADR-0021 d.2a: a cota é o funil) | `credit-watch` e extrato aplicam-se a tenants **pagos**; tenant `FREE` responde o extrato com `mode: 'QUOTA'` e limites físicos — sem saldo, sem degradação por crédito |

### 0.1 Correção de premissa herdada

Nenhuma premissa herdada a corrigir — mas um vazio a declarar: o charter do master §8 para a F8b foi escrito por esta sessão na decomposição de 2026-08-19 e nunca teve redação anterior; a fonte normativa é a ADR-0021 direto. `grep -n "F8b" docs/work/PLAN_CTX_MASTER.md` → a linha aponta `PLAN_CTX_CREDITO_CONSUMO` *(a criar)* — este arquivo é a criação.

---

## 1. Contexto

### 1.1 Estado atual

- As **5 métricas físicas** existem e movem em produção desde a F8a: `ConsumptionCounters` no container do tenant (`db/schema.cds`, chave `(period, metric)`), alimentadas por `EXPORT`/`ARCHIVE`/`SCAN`/observador do audit-log. Nenhum consumidor comercial as lê.
- O plano da assinatura decide cota do gratuito e piso de cadência (`srv/lib/tenant-plan.js`, F8a). Nenhuma noção de crédito, saldo ou teto existe: `grep -rn "credit\|crédito" srv/ db-platform/ --include=*.js --include=*.cds` → 0.
- O worker roda políticas por tenant com `{tenant, subdomain, plan}` no contexto (`srv/worker/loop.js:241-253`); a cadência do próximo SCAN nasce num ponto único: `scheduledAt = nowMs + scanEveryMinutes*60_000` (`srv/connectors/scan.js:282`).
- O container do **provider** tem `Tenants`/`TenantSettings`/`ProvisioningLog` (`db-platform/schema.cds`), deployado pela task estática `mav-ctx-db-platform-deployer` (`mta.yaml:104-110`) — schema change do provider é um deploy normal, sem tocar tenants.

### 1.2 Problema

A ADR-0021 decidiu que **crédito é o limitador de capacidade** — e nada no produto sabe o que é um crédito. Sem pesos, o consumo físico não vira valor; sem ledger, não há o que a assinatura concede; sem saldo, o teto da D6a (instrumento de alçada: o comprador é aprovado contra base + teto) não existe; sem degradação, um tenant pesado é prejuízo sem limite (IA no COGS quando a IA chegar — e HANA/varredura desde já). A F8c (listagem na Store) não tem o que listar enquanto a mecânica não operar.

### 1.3 Objetivo (verificável)

- `POST /main/getCreditStatement` num tenant pago com concessão devolve `{weightsVersion, balance, monthlyCap, burn30d, projectionDays, lines[]}` com uma linha por métrica (grupo `PLATFORM`/`AI`), batendo com `Σ counters × pesos` conferível à mão.
- `INSERT` de uma `CreditGrants` no provider muda o `balance` na leitura seguinte — **sem job, sem reconciliação, sem deploy**.
- Com saldo ≤ 0 (ou teto do mês atingido): o próximo SCAN é agendado com `scanEveryMinutes × CREDIT_DEGRADE_FACTOR` (visível no `scheduledAt` do job), a fonte **continua `enabled`**, o push **continua aceito** e o digest **continua saindo** — os três provados por teste.
- Tenant `FREE`: extrato responde `mode: 'QUOTA'` e nenhuma degradação por crédito acontece.
- `grep -n "CREDIT_MONTHLY_CAP" srv/` → declaração **e** call site.

---

## 2. Modelo de dados

Schema change **só no container do PROVIDER** (`db-platform/schema.cds`). **Nenhuma mudança no container do tenant** — o consumo já está lá (`ConsumptionCounters`, F6/F8a).

```cds
/**
 * Ledger de CONCESSÕES de crédito — append-only por prática (não há UPDATE de
 * concessão; correção é concessão nova, negativa é proibida). O SALDO nunca é
 * coluna: é derivado na leitura (concessões vigentes − consumo × pesos), com
 * atribuição FIFO por expiração — zero estado duplicado, zero reconciliação.
 */
entity CreditGrants : managed {
  key ID        : UUID;
      tenant    : Association to Tenants not null;
      @assert.range
      kind      : String(12) enum { SUBSCRIPTION; PACKAGE; BONUS } not null;
      credits   : Integer not null;        // sempre > 0 (guard no produtor)
      grantedAt : Timestamp not null;
      expiresAt : Timestamp not null;      // pacote: +12 meses; assinatura: fim do ciclo
      note      : String(255);             // origem humana (pedido, campanha, ajuste)
}
```

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `CreditGrants` | **NOVA (criada neste PLAN)** | `db-platform/schema.cds` |
| `Tenants` (alvo da associação) | **Existente** | `grep -n "entity Tenants" db-platform/schema.cds` |
| `ConsumptionCounters` | **Existente** | `grep -n "entity ConsumptionCounters" db/schema.cds` |
| `credit-weights.js`, `credit.js` | **NOVOS (criados neste PLAN)** | `srv/lib/` |
| `readCreditGrants` | **NOVA (criada neste PLAN)** | `srv/lib/platform-reader.js` |
| `getCreditStatement` | **NOVA (criada neste PLAN)** | `srv/service.cds` / `srv/service.js` |
| `CREDIT_MONTHLY_CAP` | **NOVO (criado neste PLAN)** | `srv/lib/tenant-settings-registry.js` |
| política `credit-watch` | **NOVA (criada neste PLAN)** | `srv/lib/credit.js` + call site no registro de políticas |

---

## 3. Arquitetura — decisões

### 3.1 Onde vive a tabela de pesos (decisão central)

| Critério | **A — código versionado no repo (escolhida)** | B — entidade editável no provider |
|---|---|---|
| "Versionada e auditável" (ADR-0021 d.1) | Versão = release do produto; trilha = git; o `weightsVersion` sai no extrato | Versão = coluna que alguém precisa disciplinar; trilha = quem deu UPDATE |
| Quem muda um peso | Release (revisão humana, testes de paridade rodam) | Qualquer escrita no banco, sem teste nenhum |
| Retroatividade | Peso novo vale para o extrato inteiro (recalcula derivado) — comportamento **declarado** (§3.4) | Igual — a entidade não resolve retroatividade, só esconde |
| Precedente no repo | `system-types.v1.json`, content packs (ADR-0022), `TIER_DEFAULTS` | Nenhum |

**Opção B rejeitada:** preço que muda por UPDATE sem passar por release é exatamente o oposto de "auditável" — e não existe UI nem operador de banco no modelo low-touch.
**Opção A escolhida:** `srv/lib/credit-weights.js` exporta `WEIGHTS_VERSION` e o mapa fechado métrica → `{weight, per, group}`. A tabela é **fechada e sincronizada por teste** com as métricas emitidas (mesmo desenho do teste TC-GTM-14 da F8a): métrica emitida sem peso, ou peso sem métrica, reprova nominalmente — com a exceção **declarada** das métricas de IA (grupo `AI`, emissor na IA-F0).

**Pesos v1 (calibráveis por release — P6):** `scanRuns` 1 crédito/varredura · `ingestedEvents` 1/100 eventos · `exportRuns` 5/extração · `storageBytes` 1/GB gravado · `auditRecords` 1/1000 registros · `aiTokens` (grupo `AI`) 1/1000 tokens, **sem emissor até a IA-F0**. Números redondos de partida; o que a entrega prova é a **mecânica** — o valor é dado, não código.

### 3.2 Saldo derivado na leitura, nunca materializado

| Critério | **A — derivar a cada leitura (escolhida)** | B — materializar saldo (coluna/job) |
|---|---|---|
| Corrida | Nenhuma — não há segundo estado | Reconciliação eterna contador×saldo (a classe de defeito que a F6b caçou no archive) |
| Custo | 1 leitura de grants (provider) + 1 de counters (tenant) por chamada; cacheável no worker | 1 job novo + 1 tabela + os bugs dos dois |
| Auditabilidade | O extrato **é** a conta, refeita na hora, conferível à mão | O extrato mostra um número gravado que alguém precisa acreditar |

**Opção B rejeitada:** materializar saldo é criar a segunda fonte de verdade que toda a arquitetura do repo evita (registry-first, watermark, derivado > gravado).
**Opção A escolhida** com a atribuição débito→concessão **determinística**: concessões ordenadas por `expiresAt` (FIFO — consome primeiro o que expira primeiro), débitos mensais (`Σ counters(period) × pesos`) aplicados na ordem dos períodos desde a primeira concessão; o que uma concessão expirada não cobriu **morre com ela** (crédito perdido, ADR-0021 d.6). Função **pura** (`computeBalance(grants, monthlyDebits, now)`) — testável sem banco, provada com mutações.

### 3.3 Degradação: fator no ponto único de cadência, estado só em memória do worker

O `credit-watch` (política por tenant, tick de `WORKER_POLICY_INTERVAL_MS`) calcula o status e o **publica num cache em memória do worker** (`credit.statusCache`, TTL = 2 ticks); `scheduleNext` consulta `credit.degradeFactorFor(tenant)` — `1` (OK/WARN/FREE/desconhecido) ou `CREDIT_DEGRADE_FACTOR` (EXHAUSTED) — e multiplica o intervalo. Sem coluna nova em lugar nenhum: o estado é recalculável a cada tick, o worker é instância única (`instances: 1`), e **indisponibilidade da plataforma ⇒ fator 1** (fail-open, mesma decisão e mesmo motivo da F8a: degradar por defeito de infra é punir cliente pagante).

O que a degradação **nunca** faz (P3 — teste proibitivo TC-CRD-9): desabilitar fonte, recusar push, suprimir digest/notificação, parar retenção/arquivo. Ela só **espaça** a varredura — o produto continua coletando e avisando, mais devagar.

### 3.4 Retroatividade de pesos — declarada, não escondida

Peso novo em release recalcula o extrato **inteiro** (o débito é derivado). Consequência aceita e documentada: o saldo de um tenant pode mudar num deploy que altere pesos. Mitigação: `WEIGHTS_VERSION` sai em todo extrato e a mudança de peso é entrada de release — quem calibra (D14) sabe que mexe em saldo vivo. A alternativa (congelar débito por período com a versão vigente) exigiria materializar débito — rejeitada pela §3.2; revisitável na F8c se a Store exigir extrato imutável.

### 3.5 Tabela de corrida — o cache de status × o consumo em curso

| Caminho | Periodicidade | Predicado | Estado que grava |
|---|---|---|---|
| `credit-watch` (política) | `WORKER_POLICY_INTERVAL_MS` (600 s) | tenants pagos do tick | `statusCache[tenant] = {factor, expiresAt}` (memória) |
| `scheduleNext` (fecho do SCAN) | por varredura | `degradeFactorFor(tenant)` | nada (lê) |
| consumo (bump dos counters) | por varredura/export/emissão | — | `ConsumptionCounters` (tenant) |

Janela de divergência: um tenant pode esgotar o saldo e ainda agendar **1** próxima varredura na cadência cheia (o cache só vira no tick seguinte, ≤ 600 s + TTL). Aceito: o dano é uma varredura a mais, medida e cobrável; o inverso (consultar saldo no caminho quente do fecho) poria uma leitura cross-container em toda varredura de todo tenant. Divergência **para o lado do cliente**, nunca do bloqueio.

### 3.6 Diagrama (ASCII)

```
 operador (runbook §5.7) ──INSERT──► [provider] CreditGrants ◄─(F8c: billing da Store)
                                          │
        ┌─────────────────────────────────┴──────────────┐
        ▼ readCreditGrants (platform-reader)             │
  srv/lib/credit.js                                      │
   computeBalance(grants, débitos, now)  ◄── ConsumptionCounters × credit-weights
        │            │                        [tenant]            [código, versionado]
        ▼            ▼
  getCreditStatement  credit-watch (worker, por tenant pago)
  {saldo, extrato,      │ EXHAUSTED (saldo ≤ 0 OU mês ≥ CREDIT_MONTHLY_CAP)
   projeção, versão}    ▼
                    statusCache (memória, TTL 2 ticks; plataforma fora ⇒ fator 1)
                        │
                        ▼
  scheduleNext: scheduledAt = now + scanEveryMinutes × fator(1 | CREDIT_DEGRADE_FACTOR)
      — fonte segue enabled · push segue aceito · digest segue saindo (TC-CRD-9)
```

---

## 4. Implementação

### 4.1 `srv/lib/credit-weights.js` (NOVO)

```js
const WEIGHTS_VERSION = '1.0.0';
// Mapa FECHADO métrica → peso. `per` é o denominador físico (o contador guarda
// unidades; o débito é ceil? NÃO — proporcional com 4 casas, arredondado no
// TOTAL do período, uma vez: arredondar por métrica acumula erro sistemático).
const WEIGHTS = Object.freeze({
  scanRuns:       { weight: 1,  per: 1,        group: 'PLATFORM' },
  ingestedEvents: { weight: 1,  per: 100,      group: 'PLATFORM' },
  exportRuns:     { weight: 5,  per: 1,        group: 'PLATFORM' },
  storageBytes:   { weight: 1,  per: 2 ** 30,  group: 'PLATFORM' },   // por GB gravado
  auditRecords:   { weight: 1,  per: 1000,     group: 'PLATFORM' },
  aiTokens:       { weight: 1,  per: 1000,     group: 'AI' },         // emissor: IA-F0
});
```

### 4.2 `srv/lib/credit.js` (NOVO) — o coração

- `computeBalance(grants, monthlyDebits, nowMs)` — **pura**: ordena grants por `expiresAt`, aplica débitos mês a mês (FIFO), devolve `{balance, expired, byGrant}`; grant expirada leva o resíduo.
- `statement(deps, ctx)` — junta `readCreditGrants` (provider) + `ConsumptionCounters` (tenant) + pesos → `{weightsVersion, mode, balance, monthlyCap, monthDebit, burn30d, projectionDays, lines[]}`; `mode: 'QUOTA'` para FREE (P8) com `lines` ainda presentes (transparência) e saldo nulo.
- `watch(db, ctx)` — a política: pago? calcula; publica `statusCache`; loga WARN nominal em `EXHAUSTED`/`WARN` (< `CREDIT_WARN_PCT`% do concedido vigente).
- `degradeFactorFor(tenant, nowMs)` — lê o cache; ausente/vencido/erro ⇒ `1`.

### 4.3 `srv/connectors/scan.js` — 1 linha no ponto único

```js
// ANTES (srv/connectors/scan.js:282)
  const scheduledAt = nowMs + Number(source.scanEveryMinutes ?? 60) * 60_000;
// DEPOIS — degradação por crédito (ADR-0011 §4: espaça, nunca para; fator 1 sem informação)
  const fator = deps.degradeFactorFor?.(/* tenant do ctx */) ?? 1;
  const scheduledAt = nowMs + Number(source.scanEveryMinutes ?? 60) * 60_000 * fator;
```

*(o tenant chega ao `scheduleNext` pelo ctx que o executor já carrega; o wiring exato é decisão de implementação do PROMPT, com a restrição de não criar segundo caminho de contexto)*

### 4.4 Knobs e envs

- Registry `TenantSettings`: `CREDIT_MONTHLY_CAP { type:'int', min:0, max:1_000_000, default:0, zeroDisables:true }` — teto em créditos/mês, escolhido pelo cliente (D6a); `0` = sem teto adicional.
- Envs OWNED novas: `CREDIT_DEGRADE_FACTOR` (4), `CREDIT_WARN_PCT` (20), `CREDIT_STATUS_TTL_TICKS` (2 — interno do cache). Registradas com consumidor real.

### 4.5 Action e erro

`getCreditStatement()` no MainService, `@restrict` Viewer, read-only. Erro novo: nenhum — extrato de tenant FREE não é erro (`mode: 'QUOTA'`), plataforma indisponível devolve o extrato com `balance: null` e WARN (fail-open de leitura; a UI futura mostra "indisponível", nunca bloqueia).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Esperado |
|---|---|---|---|
| TC-CRD-1 | FIFO por expiração | 2 grants (A expira antes), débitos que consomem A e meio B | `byGrant` mostra A zerada antes de B tocada; `balance` exato |
| TC-CRD-2 | Crédito expirado morre | grant vencida com resíduo | resíduo em `expired`, fora do `balance` |
| TC-CRD-3 | Extrato decomposto | counters nas 5 métricas | 1 linha/métrica com grupo; `Σ lines = monthDebit`; arredondamento no total |
| TC-CRD-4 | Projeção | burn conhecido em 30d | `projectionDays = balance/burn` (null com burn 0) |
| TC-CRD-5 | Teto mensal | `CREDIT_MONTHLY_CAP` < débito do mês | status `EXHAUSTED` mesmo com saldo positivo |
| TC-CRD-6 | FREE = QUOTA | tenant FREE | `mode:'QUOTA'`, sem degradação, `credit-watch` pula |
| TC-CRD-7 | Degradação espaça | cache `EXHAUSTED` | `scheduledAt` com fator; volta a 1 quando o cache vira |
| TC-CRD-8 | Fail-open | leitor do provider lançando | fator 1, extrato `balance:null` + WARN — nada bloqueia |
| TC-CRD-9 | **PROIBITIVO — nunca para** | saldo ≤ 0 | fonte `enabled` intacta; push aceito; digest sai; retenção/arquivo intocados |
| TC-CRD-10 | Peso×métrica síncronos | — | métrica emitida sem peso (e vice-versa) reprova nominalmente; exceção declarada: grupo `AI` |
| TC-CRD-11 | Grant inválida | credits ≤ 0, sem expiresAt | produtor recusa (guard no runbook/futura F8c — a função pura ignora com WARN) |
| TC-CRD-12 | Action real | serviço bootado, grant+counters semeados | statement completo com `weightsVersion` |

**Mutações mínimas (revert por hash):** M1 FIFO por `grantedAt` em vez de `expiresAt` → TC-CRD-1; M2 expirada segue contando → TC-CRD-2; M3 arredondar por métrica → TC-CRD-3; M4 fator aplicado mas fonte desabilitada junto → TC-CRD-9; M5 cache sem TTL → TC-CRD-7 (fator eterno); M6 teto ignorado → TC-CRD-5.

### 5.2 Cadeia de observação — do INSERT da concessão à varredura espaçada

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Operador concede | `INSERT INTO ..._CREDITGRANTS` (provider, runbook §5.7) | trilha do provider |
| 2 | Extrato reflete sem deploy | `POST /main/getCreditStatement` → `balance` novo | leitor `readCreditGrants` |
| 3 | Conta confere à mão | `SELECT ... CONSUMPTIONCOUNTERS` × pesos v1 = `monthDebit` | `credit.js` |
| 4 | Esgotar ⇒ espaçar | zerar grants → tick do watch → job SCAN novo com `scheduledAt` ≈ intervalo × fator | log `[credit]` + `Jobs.scheduledAt` |
| 5 | Nada parou | fonte `enabled`, push 2xx, digest `COMPLETED` no período | TC-CRD-9 em runtime |
| 6 | Restaurar | re-conceder → tick → fator 1 | cache |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Pesos v1 mal calibrados (D14 aberta) | Saldo drena rápido/devagar demais | São dado versionado; calibração pré-GA é release + `WEIGHTS_VERSION` no extrato; a retroatividade é declarada (§3.4) |
| R2 | Leitura cross-container no extrato | Latência da action | 2 leituras por chamada, action é read-only e esporádica; o caminho quente (scheduleNext) usa só o cache |
| R3 | Worker escalar horizontalmente um dia | `statusCache` por instância diverge | Mesmo regime já aceito do purge-sweep (`DT-CTX-PURGE-QUEUE-01`): instância única por desenho; divergência de cache seria fator aplicado com atraso, nunca bloqueio |
| R4 | Degradação punir demais (fator alto) | Cliente esgotado quase sem varredura | Fator default 4 (60→240 min), teto absoluto de cadência do produto continua valendo; knob de env |
| R5 | Retroatividade de peso surpreender extrato | Saldo muda num deploy | §3.4 — declarada, documentada, versão exposta |
| R6 | `CreditGrants` sem retenção (provider) | Crescimento eterno | Cardinalidade = concessões por tenant (unidades/ano); igual a `ProvisioningLog`, aceito e documentado |

---

## 7. Checklist

- [ ] `grep -n "CreditGrants" db-platform/schema.cds` → entidade; `grep -rn "readCreditGrants" srv/` → leitor **e** call site
- [ ] `grep -n "CREDIT_MONTHLY_CAP" srv/lib/tenant-settings-registry.js srv/lib/credit.js` → declaração e consumidor
- [ ] `grep -n "degradeFactorFor" srv/connectors/scan.js srv/lib/credit.js` → guarda e call site no ponto único
- [ ] `grep -n "CREDIT_DEGRADE_FACTOR\|CREDIT_WARN_PCT" docs/runtime/ENVIRONMENT_PARAMS.md` → registradas
- [ ] `node test/lib/test-credit.js` → 0 fail; mutações M1–M6 com revert por hash
- [ ] TC-CRD-9 (proibitivo) presente e discriminante
- [ ] `npm test` sem regressão vs baseline (45 suítes) · `npm run lint` 0 erros
- [ ] Cadeia §5.2 no DEV com material semeado removido e grants de teste apagadas
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | `CreditGrants` no schema do provider (§2) | `db-platform/schema.cds` |
| 2 | Pesos versionados (§4.1) + teste de sincronismo | `srv/lib/credit-weights.js` |
| 3 | `computeBalance` + `statement` + `watch` + cache (§4.2) | `srv/lib/credit.js`, `srv/lib/platform-reader.js` |
| 4 | Action `getCreditStatement` (§4.5) | `srv/service.cds`, `srv/service.js` |
| 5 | Fator no `scheduleNext` + registro da política (§4.3) | `srv/connectors/scan.js`, call site do registry |
| 6 | Knob + envs (§4.4) | `srv/lib/tenant-settings-registry.js` |
| 7 | Bateria TC-CRD-1..12 + mutações M1–M6 | `test/lib/test-credit.js`, integração |
| 8 | Docs: doc novo da frente, `.http`, params, runbook §5.7 (receita de concessão), contrato de erro se preciso | `docs/**` |
| 9 | Suítes, lints, deploy DEV (schema do provider!), cadeia §5.2, limpeza | — |
| 10 | Sincronização de registries de dívida e arquivamento do par | `docs/debt/**`, `docs/work/done/` |
