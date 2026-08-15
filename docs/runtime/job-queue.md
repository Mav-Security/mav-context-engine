# Runtime — fila única de orquestração (`srv/lib/job-queue.js` + `srv/worker/`)

> Categoria **A — worker standalone** ([guide.md §6.2](guide.md)): app CF próprio
> (`mav-ctx-worker`), sem rota, que percorre os tenants ativos e executa
> jobs da tabela `Jobs` de cada container.

## 1. Visão geral

Uma tabela (`Jobs`) e uma mecânica (`job-queue.js`) para todos os tipos de trabalho assíncrono do produto (ADR-0016). A **mecânica** é escrita uma vez — claim atômico, lease com fencing, teto de runtime na linha do job, reaper, backoff, devolução no shutdown; a **política** de cada `kind` (quando enfileirar, com que janela, unicidade) vive no service que enfileira, nunca aqui.

O worker roda do **mesmo droplet do `srv`** (`path: gen/srv`, comando `node srv/worker/index.js`): importa `srv/lib/*` direto, sem duplicação e com um único `cds build`.

```
boot ─ platform-reader → Tenants ACTIVE (container do PROVIDER, binding -hdi)
   │
   ├── poll a cada 5s ─ para cada tenant ─ cds.tx({tenant}) ────────────┐
   │      claim: UPDATE … WHERE status='QUEUED' AND scheduledAt<=now    │
   │        └ 1 linha afetada = venci · 0 = outro levou (segue adiante) │
   │      executors[kind]?                                              │
   │        ├ não → fail('no_executor_for_kind', retry)                 │
   │        └ sim → executor(job, ctx)                                  │
   │                 ⟲ renewLease a cada lease/3                        │
   │                 ⏱ runtimeCapSeconds aborta ESTE job                │
   │      complete/fail ─ SEMPRE com predicado de posse                 │
   │        └ 0 linhas = POSSE PERDIDA → não reporta sucesso            │
   │                                                                    │
   ├── reaper a cada 60s ─ RUNNING com leaseUntil<now                   │
   │      └ QUEUED (backoff, sem tocar attempts) ou FAILED              │
   └── SIGTERM/SIGINT ─ devolve jobs em execução (attempts −1)
```

**Estado atual (F3):** o registry de executores nasce **vazio** — SCAN/INGEST chegam na F4, DIGEST na F5, EXPORT na F6. Até lá, todo job cai em `no_executor_for_kind`, sofre backoff e termina `FAILED`; é o comportamento correto e é o que prova a mecânica em runtime real.

## 2. Configuração

| Variável | Default | Descrição |
|---|---|---|
| `WORKER_ENABLED` | `true` | Kill-switch. `false` mantém o processo vivo (health-check) mas **nenhum job é reivindicado** |
| `WORKER_POLL_INTERVAL_MS` | `5000` (5 s) | Intervalo entre ciclos de claim |
| `WORKER_REAPER_INTERVAL_MS` | `60000` (60 s) | Intervalo do reaper |
| `WORKER_LEASE_SECONDS` | `60` (s) | Duração da posse; renovada a cada 1/3 desse valor durante a execução |
| `WORKER_BACKOFF_BASE_SECONDS` | `30` (s) | Base do backoff exponencial `min(base × 2^attempts, 3600)` |
| `WORKER_POLICY_INTERVAL_MS` | `600000` (10 min) | Tick das **políticas periódicas** por tenant (§5.1) — F4 registra `scan-recovery`; primeiro tick ~5 s após o boot |
| `WORKER_TELEMETRY_INTERVAL_MS` | `300000` (5 min) | Tick de **telemetria** por tenant (§3.1): 1 linha `[worker] telemetry` com o agregado da fila, a idade do backlog de classificação e a duração da própria coleta; primeiro tick ~10 s após o boot |
| `WORKER_BACKLOG_WARN_SECONDS` | `1800` (30 min) | Idade do evento não classificado mais antigo a partir da qual o tick emite `unclassified_backlog` |
| `WORKER_BACKLOG_WARN_COOLDOWN_SECONDS` | `3600` (1 h) | Janela mínima entre dois warns de backlog **do mesmo tenant** — sem ela, um backlog de um dia renderia ~288 linhas iguais |

O servidor de saúde escuta a porta que a plataforma injeta em `PORT` (fallback `8080` — §3.1).

Envs do **conector** (F4; detalhe em [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §6): `CONNECTOR_HTTP_TIMEOUT_MS` (120000), `CONNECTOR_DESTINATION_TIMEOUT_MS` (`min(30000, HTTP)`), `SOURCE_BUDGET_PAGES_PER_HOUR` (120).

Envs da **notificação** (F5; detalhe em [03_Classificacao_e_Notificacao.md](../api/03_Classificacao_e_Notificacao.md) §7): `DIGEST_EVERY_MINUTES` (60, piso 15), `DIGEST_MAX_FINDINGS` (50), `NOTIFY_MAIL_DESTINATION` (`SMTP_MAIL`), `NOTIFY_MAIL_FROM` (`no-reply@mavhub.com` — obrigatório), `NOTIFY_MAIL_TIMEOUT_MS` (30000). O kill-switch do cliente **não** é env: é dado do tenant (`NotificationSettings`).

Parâmetros **por job**, lidos da linha (nunca de env): `maxAttempts` (default 3) e `runtimeCapSeconds` (default 300) — quem enfileira decide. Desde a F4 a linha também carrega `windowFrom/windowTo` — a janela de trabalho gravada pelo executor SCAN (telemetria/reprocesso por período).

A configuração efetiva é logada no boot (`[worker] configuração efetiva: {...}`) junto do `owner`, do estado do binding da plataforma e dos executores registrados.

## 3. Ciclo de vida do processo

1. `cds.connect.to('db')` — carrega o modelo (necessário para `cds.tx({tenant})` resolver o container via service-manager).
2. `platform-reader` lê os tenants `ACTIVE`; sem binding, devolve `[]` **com WARN** (nunca silêncio).
3. Timers de poll, reaper, políticas e telemetria; primeiro ciclo em ~1 s. Depois deles sobe o **servidor de saúde** (§3.1).
4. `SIGTERM`/`SIGINT`: para os timers, devolve os jobs em execução (`attempts −1`), **fecha o servidor de saúde** e sai com 0.
5. `uncaughtException`/`unhandledRejection`: logados, **sem derrubar** o loop — o reaper recupera o que ficar pendurado.

Log de ciclo: sempre que houver claim, e a cada 60 ciclos como heartbeat — silêncio absoluto não distingue "ocioso" de "travado".

### 3.1 Saúde (`GET /health`) — processo vivo × LOOP vivo

O worker não tem rota externa (`no-route: true`), mas **tem** health-check HTTP: o `mta.yaml` declara `health-check-type: http` com endpoint `/health` e `health-check-invocation-timeout: 10`, e a plataforma fala com a porta do container. A diferença é a que motivou a frente: o check `process` dá o worker por saudável para sempre quando o loop pendura (hang assíncrono, event loop bloqueado) — o modo de falha mais provável dele.

| Estado | HTTP | Quando |
|---|---|---|
| `paused` | **200** | `WORKER_ENABLED=false`. Pausa deliberada **nunca** vira restart — kill-switch não é crash-loop |
| `ok` | **200** | o loop tickou dentro de `max(10 × WORKER_POLL_INTERVAL_MS, 120 s)` — com o poll default, 2 min |
| `stalled` | **503** | o loop não tickou dentro da régua. 503 persistente ⇒ **o CF reinicia o app** |

O carimbo `lastTickAt` é atualizado em `finally`: mede o **loop**, não o sucesso do trabalho — tenant com banco quebrado não derruba a saúde de todos (falha por tenant já é tratada no ciclo). O corpo traz só contagens, idades e configuração (`status`, `enabled`, `owner`, `cycle`, `lastTickAgeMs`, `lastReapAt`, `inFlight`, `platformBinding`, `uptimeSeconds`, `telemetry`) — `lastError` e payloads de job **nunca** entram.

Conferência em runtime (o SSH do worker volta desabilitado a cada deploy):

```bash
cf enable-ssh mav-ctx-worker && cf restart mav-ctx-worker
cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"
```

### 3.2 Telemetria e falha terminal (o que procurar no log)

A cada `WORKER_TELEMETRY_INTERVAL_MS` sai **1 linha por tenant**:

```
[worker] telemetry { tenant, jobs: [{kind,status,total}], oldestUnclassifiedAgeSeconds, hasActiveMatrix, tickDurationMs }
```

`oldestUnclassifiedAgeSeconds` é `now − min(occurredAt)` dos `Events` com `classifiedAt IS NULL` — o mesmo predicado do classificador. **O warn `unclassified_backlog` só dispara com `hasActiveMatrix: true`**: sem matriz ativa e publicada o classificador ADIA de propósito (estado transitório do onboarding), então backlog ali é pausa, não atraso — a idade continua publicada, o alarme não. Um tenant recém-assinado, portanto, aparece com idade crescente e nenhum warn; isso é o comportamento correto, não um sensor quebrado.

Dois marcadores estáveis para alerta por log (tokens são contrato de operação — filtrar por eles é o uso previsto):

| Token | Onde nasce | Campos |
|---|---|---|
| `job_terminal_failure` | job que esgotou `maxAttempts` — nos caminhos de execução e, agregado, no reaper | `{ID, kind, attempts, error, durationMs}` ou `{tenant, count, source: 'reaper'}` |
| `unclassified_backlog` | tick de telemetria, sob o gate acima e o cooldown | `{tenant, ageSeconds, warnSeconds}` |

`retry` **não** emite `job_terminal_failure` — só a desistência definitiva. O agregado por `kind`+`status` está exposto em `JobStatusSummary` ([05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md) §5).

## 4. Aquisição de trabalho (claim)

Claim **otimista por UPDATE condicional** — não usa `FOR UPDATE SKIP LOCKED` (inexistente em sqlite e dependente de versão no HANA; a paridade dev/prod é requisito do ADR-0020):

```sql
UPDATE mav_context_Jobs
   SET status = 'RUNNING', lockedBy = ?, leaseUntil = ?, attempts = attempts + 1, modifiedAt = ?
 WHERE ID = ? AND status = 'QUEUED' AND scheduledAt <= ?
-- $1 owner (token de fencing) · $2 agora+lease · $3 agora
-- $4 ID do candidato          · $5 agora (janela de agendamento)
```

O predicado **é** a seção crítica: quem obtiver **1 linha afetada** venceu; 0 significa que outro worker levou o job (normal sob concorrência) e o laço tenta o próximo candidato. Os candidatos vêm de um `SELECT … WHERE status='QUEUED' AND scheduledAt<=now ORDER BY scheduledAt`.

**Contrato de retorno de DML** (ADR-0020 norma 3 — medido, não presumido): `@cap-js/sqlite` e `@cap-js/hana` devolvem `{ changes: N }`. `affectedRows()` normaliza isso (aceita `rowCount` e número cru por defesa) e trata **shape desconhecido como 0** — o lado seguro: melhor perder um claim do que reportar sucesso falso.

## 5. Processamento

O executor roda **fora de transação de banco** (as operações da fila são transações curtas). Durante a execução:

- **Lease renovada** a cada `lease/3`; se `renewLease` devolver `false`, a posse foi perdida (reaper requeueou) → a execução é abortada via `AbortSignal`.
- **Teto de runtime na linha** (`runtimeCapSeconds`) via `Promise.race`: estoura → aborta **este** job, sem bloquear o ciclo dos demais.
- Kind sem executor → `fail('no_executor_for_kind', retry: true)`.

### 5.1 Políticas periódicas (registry `srv/worker/policies.js` — F4)

Trabalho recorrente por tenant que **não é job** (não passa pela fila): registrado no boot pelo módulo dono (`srv/connectors/index.js`), executado por `loop.policyTick()` a cada `WORKER_POLICY_INTERVAL_MS` com `cds.tx({tenant})` — mesma mecânica do reaper; falha de uma política é logada e não derruba as demais. Registradas hoje:

| Política | Dona | O que faz |
|---|---|---|
| `scan-recovery` | F4 (`srv/connectors/scan.js`) | Fonte `enabled` sem job SCAN vivo (`QUEUED`/`RUNNING`) → insere SCAN com `scheduledAt = now` — repara cadeia quebrada em ≤ 10 min (TC-CTX-10). O caminho comum continua sendo o `scheduleNext` do fecho (~0 s) |
| `pack-sync` | F5 (`srv/lib/pack-sync.js`) | Pack instalado com versão < catálogo built-in → sobrescreve o **conteúdo** das regras `origin: PACK` publicando `RuleVersion` (`publishedBy='pack-sync'`), cria as novas, desativa (nunca apaga) as que saíram, e grava a trilha em `ContentPacks` (ADR-0022) |
| `digest-schedule` | F5 (`srv/lib/notify/digest.js`) | Decide QUANDO há resumo a enviar. 1ª condição: `NotificationSettings.digestEnabled` (kill-switch do cliente — desligado, nada é enfileirado). Depois: sem `DIGEST` vivo, regra com `notify=true`, achados `NEW` e cadência (`DIGEST_EVERY_MINUTES`) vencida |

A separação é a mesma do ADR-0016 §4: o worker tem a MECÂNICA (timer/tenants/registry); o CONTEÚDO da política vive no módulo do kind.

## 6. Finalização

`complete`/`fail` **sempre** com o predicado de posse (`AND lockedBy = ? AND status = 'RUNNING'`). Retorno `false` = **posse perdida**: o worker loga e **não** reporta sucesso — é a defesa contra o processo zumbi sobrescrever o trabalho do dono novo (lição L4).

`fail` com `retry` e `attempts < maxAttempts` → volta a `QUEUED` com `scheduledAt = now + backoff`; caso contrário → `FAILED` com `lastError`.

## 7. Recovery de trabalho órfão (reaper)

A cada 60 s por tenant: `status='RUNNING' AND leaseUntil < now` → requeue com backoff, ou `FAILED` se `attempts >= maxAttempts`. O UPDATE do reaper também carrega `lockedBy` do dono vencido: se o dono renovou a lease entre o SELECT e o UPDATE, o UPDATE afeta 0 linhas e **o job vivo é poupado**.

**O reaper não toca `attempts`** — o contrato é: `attempts` = execuções **iniciadas**, contadas só no claim; a devolução no shutdown decrementa.

## 8. Concorrência e locking

| Mecanismo | Como |
|---|---|
| Exclusividade do claim | predicado `status='QUEUED'` no próprio UPDATE (1 linha = vencedor) |
| Fencing | `lockedBy` (token `origem:instância:pid:uuid`) em toda escrita de renovação/fecho |
| Teto de execução | `runtimeCapSeconds` na linha do job, aplicado por `Promise.race` |
| Recuperação | reaper por lease vencida, com backoff |
| Shutdown limpo | devolução dos jobs em execução sem consumir tentativa |

`instances: 1` nesta frente. A mecânica é segura para N instâncias (claim e fencing não pressupõem instância única); escalar exige revisitar apenas o ritmo de poll/reaper — decisão da frente que precisar.

## 9. Dependências externas

| Módulo | Caminho | Função |
|---|---|---|
| `job-queue.js` | `srv/lib/job-queue.js` | mecânica + **único** ponto de SQL cru da fila |
| `platform-reader.js` | `srv/lib/platform-reader.js` | tenants `ACTIVE` do container do provider (segundo e último ponto de SQL cru do produto) |
| `executors.js` | `srv/worker/executors.js` | registry `kind → executor` (vazio na F3) |
| `@sap/cds` | — | `cds.tx({tenant})` resolve o container do tenant via service-manager |

## 10. Tratamento de erros

| Cenário | Comportamento |
|---|---|
| Binding da plataforma ausente | `listActiveTenants()` → `[]` **com WARN** por ciclo; nenhum claim |
| Erro no ciclo de um tenant | logado; os demais tenants seguem |
| Executor lança | `fail` com retry/backoff; terminal ao esgotar tentativas |
| Teto de runtime estourado | job abortado, `lastError: runtime_cap_exceeded (Ns)` |
| Lease perdida durante a execução | `AbortSignal` disparado; fecho retorna `false`; nada é reportado como sucesso |
| Shape de DML desconhecido | tratado como 0 linhas + WARN (nunca `NaN`) |
| Exceção não tratada no processo | logada; loop continua; reaper recupera o pendurado |

## 11. Deploy

```yaml
- name: mav-ctx-worker
  type: nodejs
  path: gen/srv                 # MESMO droplet do srv — não trocar
  parameters:
    instances: 1
    memory: 512MB
    no-route: true
    health-check-type: process
    command: node srv/worker/index.js
  requires: [ -db, -hdi, -auth ]
```

Editar `srv/` sem rebuildar não tem efeito: o deploy roda de `gen/`. Diagnóstico: `cf logs mav-ctx-worker --recent`; SQL da fila pelo caminho do [runbook §4](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).

## 12. Dívida técnica e planos

### Dívida técnica atual

_Sem itens registrados._

### Limitações conhecidas

- Registry de executores **vazio** na F3 (por desenho): todo job termina `FAILED` com `no_executor_for_kind` até a F4 registrar o primeiro executor.
- `instances: 1` — a mecânica suporta N, mas a escala não foi exercitada.
- `scheduleNext` (encadeamento pós-fecho) e `recovery` (cadeia quebrada) **não** existem aqui: são política do kind SCAN e chegam na F4 (emenda do ROTEIRO §4.4).
- SIGTERM sob execução longa é provado na suíte (TC-F3-4); em produção só será exercitado de verdade quando houver executor real.

### Planos futuros

- F4 registra `SCAN`/`INGEST`, descomenta `Jobs.windowFrom/To` e implementa `scheduleNext`/`recovery`.
- F5 (`DIGEST`) e F6 (`EXPORT`) registram seus executores na mesma mecânica.
- Migração do `purge-sweep` do sidecar para a fila **não** se aplica: a fila é por tenant; o purge é operação de provider (DT-CTX-PURGE-QUEUE-01 segue represada).

### Fora do escopo deste documento

- Operação do ambiente e diagnóstico SQL: [runbook DEV](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
- Ciclo de vida de tenant: [lifecycle.md](lifecycle.md).
