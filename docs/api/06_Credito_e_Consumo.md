# Crédito e Consumo (F8b)

Contrato da camada comercial da [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md): o cliente vê **uma moeda — crédito** —, o consumo físico vira débito por uma **tabela de pesos versionada**, o saldo é sempre **derivado na leitura**, e a falta dele **espaça a varredura sem nunca parar o produto**.

## Status

| Campo | Valor |
|---|---|
| Serviço | `MainService` (`/main`, OData V4) |
| Action | `getCreditStatement()` — extrato completo, `@requires: Viewer` |
| Entidade nova | `CreditGrants` — **container do PROVIDER** (`db-platform/schema.cds`), sem superfície OData: quem insere é o operador ([runbook §5.7](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)) e, na F8c, o billing da Store |
| Worker | política `credit-watch` (tick de `WORKER_POLICY_INTERVAL_MS`) → fator de degradação consumido pelo agendamento do `SCAN` |
| Fontes JS | [`srv/lib/credit-weights.js`](../../srv/lib/credit-weights.js) (pesos) · [`srv/lib/credit.js`](../../srv/lib/credit.js) (saldo/extrato/watch) · [`srv/lib/platform-reader.js`](../../srv/lib/platform-reader.js) (`readCreditGrants`) |
| Requests | [`requests/credito.http`](requests/credito.http) |
| Decisões | [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (moeda única, FIFO/expiração, teto do cliente) · [ADR-0011 §4](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (ordem de degradação; contadores de IA separados) |

## 1. O modelo em uma tabela

| Conceito | Onde vive | Regra |
|---|---|---|
| **Consumo físico** | `ConsumptionCounters` (container do tenant, por `YYYY-MM` × métrica × **dimensão**) | Quantidades, nunca valor — [02_Ingestao_e_Fontes.md §10.1](02_Ingestao_e_Fontes.md). A classe do trabalho (kind, política, canal, entidade) é **dimensão** da métrica, nunca métrica nova |
| **Apuração** | As três fronteiras de execução — job (`runJob`), política (`policyTick`) e canal (webhook push / OData com cliente técnico) — e o módulo `srv/lib/metering/` (acumula em memória, grava a cada `METER_FLUSH_MS` em transação própria por tenant) | [ADR-0040](../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md): o módulo que executa **não chama contador**; só o trabalho **concluído** apura; recurso de terceiro é **declarado** ao fecho pelo executor (`usage`); ocupação é **amostrada** uma vez por dia (`recordDays`); humano na tela não gera débito por chamada |
| **Pesos** | Código versionado (`credit-weights.js`, `WEIGHTS_VERSION`) | Peso muda por **release**, nunca por UPDATE; a versão sai em todo extrato. **Apurado ≠ cobrado**: toda classe apurada tem entrada na tarifa, e peso **zero** é entrada válida — "custo do fornecedor, incluído na assinatura" |
| **Concessões** | `CreditGrants` (container do provider) | Append-only por prática; `SUBSCRIPTION` (ciclo), `PACKAGE` (12 meses — d.6), `BONUS`; `credits > 0` sempre |
| **Saldo** | **Não vive em lugar nenhum** | Derivado a cada leitura: concessões vigentes − Σ(counters × pesos), FIFO por expiração. Zero estado duplicado ⇒ zero reconciliação |
| **Teto do cliente** | Knob `CREDIT_MONTHLY_CAP` (`TenantSettings`) | Escolha do **cliente** (instrumento de alçada — D6a); `0` = sem teto adicional; atingiu ⇒ mesmo efeito de saldo esgotado |
| **Teto de IA** | Knob `AI_MONTHLY_TOKEN_CAP` (`TenantSettings`, grupo AI — IA-F0) | Alçada ADICIONAL do cliente sobre tokens de IA (`0` = sem teto, default); estourou ⇒ `ai_budget_exhausted` 429 **antes** de qualquer chamada — detecção/coleta/notificação seguem intactas (ADR-0011 r.4) |
| **Degradação** | Cache em memória do worker → agendamento do `SCAN` | Espaça a **próxima** varredura por `CREDIT_DEGRADE_FACTOR`; **nunca** para nada (§4) |

## 2. Pesos v2 (versão `2.0.0`) — por métrica e dimensão

A tarifa pesa por **(métrica, dimensão)**: cada métrica tem um peso **padrão** e pode sobrescrevê-lo por dimensão (`byDimension`). Dimensão desconhecida de métrica conhecida cai no padrão da métrica — **nunca inventa preço, nunca ignora em silêncio**; métrica desconhecida fica fora do débito com WARN nominal. Kind, política e canal registrados no código têm de ter a sua entrada (teste de paridade nos dois sentidos, TC-CRD-10).

| Métrica | Dimensão | Grupo | Peso | Denominador | Por quê |
|---|---|---|---|---|---|
| `jobRuns` | padrão | PLATFORM | 0 | 1 execução | Kind novo é apurado e **não cobrado** até a tarifa o nomear |
| `jobRuns` | `SCAN` / `EXPORT` | PLATFORM | 1 / 5 | 1 execução | O mesmo débito por varredura e por extração da v1 |
| `jobRuns` | `INGEST`, `DIGEST`, `RETENTION`, `ARCHIVE` | PLATFORM | 0 | — | Ingestão cobra pelos eventos, digest pelas mensagens; retenção e arquivo são decisão do produto |
| `jobMillis` | padrão (`SCAN`, `EXPORT`, `INGEST`, `DIGEST`) | PLATFORM | 1 | 60 000 ms | 1 crédito por minuto de execução **concluída** — a unidade de processamento |
| `jobMillis` | `RETENTION`, `ARCHIVE` | PLATFORM | 0 | — | Housekeeping incluído na assinatura |
| `policyRuns`, `policyMillis` | padrão | PLATFORM | 0 | — | Políticas são custo do fornecedor; apuradas para o custo de servir |
| `channelCalls` | `API` | PLATFORM | 1 | 100 chamadas | Cliente técnico (token client-credentials) — humano na tela não conta |
| `channelCalls` | `PUSH` | PLATFORM | 0 | — | A entrega push já cobra pelos eventos aceitos |
| `ingestedEvents` | — | PLATFORM | 1 | 100 eventos novos | Declarado por `SCAN` e `INGEST`; duplicata deduplicada não conta |
| `storageBytes` | — | PLATFORM | 1 | 1 GB gravado | Declarado por `EXPORT` e `ARCHIVE` |
| `auditRecords` | — | PLATFORM | 1 | 1000 registros | Repasse do Audit Log (observador, uma vez por requisição) |
| `notificationsSent` | — | PLATFORM | 1 | 100 mensagens | Recurso de terceiro (relay SMTP), declarado pelo `DIGEST` |
| `aiTokens` | — | AI | 1 | 1000 tokens | Espelho mensal da linha rica de `AiConsumptionCounters` (IA-F0) |
| `recordDays` | entidade retida | PLATFORM | 1 | 1 000 000 registro-dias | Ocupação: 100 mil eventos retidos por 30 dias = 3 créditos/mês |

O débito de um período é `round(Σ unidades/denominador × peso)` — arredondado **no total, uma vez** (por métrica acumularia erro sistemático). Números redondos de partida: a calibração real é ato de pricing (D14) e entra por release. `scanRuns`/`exportRuns` da v1 são `jobRuns/SCAN` e `jobRuns/EXPORT` (linhas legadas em containers antigos são renomeadas por SQL — [runbook §5.6](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md); não há alias em código).

> **Retroatividade declarada:** peso novo recalcula o extrato **inteiro** (o débito é derivado). O saldo de um tenant pode mudar num deploy que altere pesos — `weightsVersion` é o rastro. Congelar débito por período exigiria materializá-lo; revisitável na F8c se a Store exigir extrato imutável.

## 3. O extrato — `getCreditStatement`

`POST /main/getCreditStatement` devolve:

| Campo | Significado |
|---|---|
| `weightsVersion` | Versão da tabela de pesos que produziu ESTA conta |
| `mode` | `CREDIT` (tenant pago) ou `QUOTA` (tier gratuito — a cota é o funil, d.2a: sem saldo, sem degradação; as `lines` continuam presentes por transparência) |
| `balance` | Saldo derivado. **`null` = plataforma indisponível** (fail-open) ou modo `QUOTA` — nunca um número inventado |
| `expired` | Créditos que expiraram sem uso — perdidos (d.6) |
| `uncovered` | Débito que nenhuma concessão cobriu (o "negativo") |
| `monthlyCap` / `monthDebit` | Teto do cliente e débito do mês corrente |
| `burn30d` / `projectionDays` | Consumo aproximado dos últimos 30 dias (pelos períodos) e dias até o esgotamento (`null` sem burn) |
| `lines[]` | O **cobrado**: uma linha por (métrica, dimensão) com peso > 0 — `{metric, dimension, group, units, credits, weight, per}`. `weight`/`per` são o peso e o lote **efetivos** da linha (a "Regra" da tela: "1 cr a cada 100 eventos"), os mesmos que o débito usa. As dimensões que a tarifa nomeia aparecem sempre, zeradas quando sem contador; a conta é conferível à mão contra `ConsumptionCounters` |
| `included[]` | O **apurado com peso zero** — mesma forma, `credits: 0`, `weight: 0`: execuções de job incluídas, políticas, chamadas push. Só o que foi observado. É o custo de servir visível ao cliente como "incluído na assinatura" |
| `status` | `OK` \| `WARN` \| `EXHAUSTED` — derivado NA LEITURA pela **mesma** função pura do worker (`deriveStatus`, ADMIN_CONSUMO §3.2): a tela nunca diverge do comportamento real da cadência. `null` em `QUOTA` e em plataforma indisponível (a UI mostra "indisponível", nunca inventa OK) |
| `degradeFactor` | Fator aplicado à cadência quando `EXHAUSTED` (`CREDIT_DEGRADE_FACTOR`, default 4); `null` fora disso |

A atribuição débito→concessão é **FIFO por expiração**: consome primeiro o que expira primeiro, e um débito só consome concessão **vigente naquele período**. Determinística e re-calculada a cada leitura.

## 4. Degradação — o que muda e o que NUNCA muda

Quando `balance ≤ 0` **ou** `monthDebit ≥ monthlyCap` (teto > 0), a política `credit-watch` publica o fator e a **próxima** varredura é agendada com `scanEveryMinutes × CREDIT_DEGRADE_FACTOR` (default 4: 60 min → 240 min). O log avisa: `[scan] cadência degradada por crédito (fator N) — fonte X; coleta e notificação seguem`.

O vigia de silêncio ([02_Ingestao_e_Fontes.md](02_Ingestao_e_Fontes.md) §9) lê o **mesmo** fator: a **cadência efetiva** é uma só, para agendar e para vigiar. Sem isso o produto espaçaria a varredura de propósito e depois alarmaria por tê-la espaçado. Três qualificações que a fórmula impõe: o fator entra na janela de **medição**, nunca na grade de identidade do alarme; vale só para fonte de **pull** (a push não varre); e o piso `WATCHDOG_MIN_WINDOW_MINUTES` é aplicado **depois** da multiplicação e não escala — onde o piso já dominava, a janela cresce menos que o fator. O log do worker registra `[watchdog] tenant=… fator=N — janela de silêncio usa a cadência efetiva (scanEveryMinutes × N) nas fontes de PULL`.

**O que a degradação NUNCA faz** (ADR-0011 §4 — teste proibitivo TC-CRD-9): desabilitar fonte, recusar a porta push, suprimir digest/notificação, tocar retenção ou arquivo. O produto continua coletando, classificando e avisando — mais devagar. Recarga (concessão nova) volta o fator a 1 no tick seguinte, sem reiniciar nada.

Janela declarada: o status vive num cache com TTL de 2 ticks — um tenant recém-esgotado pode agendar **uma** varredura na cadência cheia antes de o fator virar (≤ ~20 min). A divergência é sempre **para o lado do cliente**.

## 5. Troubleshooting

| Sintoma | Causa provável | Ação |
|---|---|---|
| `balance: null` num tenant pago | Container do provider indisponível (fail-open — nada foi bloqueado) | WARN `[credit]`/`[platform-reader]` no log do `srv`; o consumo segue medido |
| Saldo mudou num deploy | Release alterou pesos (retroatividade declarada, §2) | Conferir `weightsVersion` antes×depois |
| `mode: 'QUOTA'` | Tenant no tier gratuito — crédito não se aplica (d.2a) | Limites físicos: [02_Ingestao_e_Fontes.md §10](02_Ingestao_e_Fontes.md) |
| Varredura espaçada "do nada" | Saldo esgotado ou teto do mês atingido | `getCreditStatement` (o extrato é a conta); conceder crédito (runbook §5.7) volta o fator a 1 no tick seguinte |
| Fator não volta após recarga | Tick do `credit-watch` ainda não rodou (≤ `WORKER_POLICY_INTERVAL_MS`) | Aguardar o tick; o TTL do cache garante que fator velho **expira sozinho** |
| Métrica no contador ignorada no débito | Métrica sem peso (WARN nominal `[credit]`) | Sincronismo é guardado por teste (TC-CRD-10) — se apareceu, é release quebrada |
| Varredura PAROU de vez | **Nunca é o crédito** — a degradação só espaça | Procurar em fonte desabilitada, orçamento de API, watchdog de silêncio ([02 §9](02_Ingestao_e_Fontes.md)) |

## 6. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `CREDIT_DEGRADE_FACTOR` | 4 | Multiplicador do intervalo de varredura sob esgotamento |
| `CREDIT_WARN_PCT` | 20 | % do concedido vigente abaixo do qual o watch loga WARN |
| `CREDIT_STATUS_TTL_TICKS` | 2 | Vida do fator no cache, em ticks de política — expira sozinho |
| `METER_FLUSH_MS` | 5000 | Cadência do flush do acumulador de apuração (`srv/lib/metering/`) — é a janela máxima de contagem perdida num crash, sempre a favor do cliente; o shutdown faz o flush final |

Knob por tenant: `CREDIT_MONTHLY_CAP` (créditos/mês, `0` = sem teto adicional) — [runbook §5](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
