# PROMPT — F3: Fila única de orquestração (Jobs + job-queue + worker)

**Ref:** [`PLAN_CTX_JOB_ORCHESTRATION.md`](PLAN_CTX_JOB_ORCHESTRATION.md) (fonte da verdade — este PROMPT executa, não re-decide); ADRs [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) e [0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md); padrão de conexão a container fixo em `mtx/sidecar/lib/platform-conn.js` (F1/F14); units node-puro 0/42/FAIL (`test/lib/test-rule-evaluator.js`); integração `cds.test` com log em fd 2 (`test/integration/test-rule-motor.js`); runtime doc categoria A: [`docs/runtime/guide.md`](../../runtime/guide.md) §6.2.
**Pré-requisito:** F2 integrada (par em `done/`, verificado na ETAPA 0); ADR-0020 **Aceita**.
**Resultado:** `Jobs` no container de cada tenant; `srv/lib/job-queue.js` com claim atômico, lease com fencing, teto na linha, reaper, backoff e devolução no SIGTERM sem consumir tentativa; app CF `mav-context-engine-worker` (mesmo droplet do srv) rodando com registry de executores **vazio**. Provas: 2 claims concorrentes → 1 vencedor; dono antigo pós-reaper escreve **0 linhas** e não reporta sucesso; em us10-001, job inserido por SQL no container do tenant é reivindicado em ≤ 1 ciclo, falha `no_executor_for_kind`, aplica backoff e fecha `FAILED` ao esgotar tentativas — tudo colado por SQL bruto + logs; mutações M1–M3 provadas.

**Criticidade: CRÍTICO** (fila/fencing/máquina de estados que F4–F6 consumirão) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões do repo: conexão a container fixo por `hdb` (`mtx/sidecar/lib/platform-conn.js`); erros snake_case pelo builder (`srv/lib/errors.js`); units 0/42/FAIL; integração com `fs.writeSync(2,…)` e **`srv.tx()`/camada certa** (pitfall §6.9 — `cds.tx()` pula handlers; aqui a lib É a camada de banco, então o teste chama a lib direto).
2. **Zero breaking changes** — Nada da F0–F2 muda de comportamento; `Jobs` é aditivo; o worker é app novo. Kill-switch `WORKER_ENABLED=false` desliga o consumo sem undeploy.
3. **Leitura antes de escrita** — Linhas citadas medidas em 2026-08-07; ler cada arquivo antes de editar.
4. **Validação de premissas externas** — Tudo que este PROMPT cita é verificado na ETAPA 0.
5. **Findings** — Divergências na tabela `FINDINGS E DÍVIDA TÉCNICA` ao fim de cada etapa.
6. **Premissas de framework** — `cds.tx({ tenant })` para acesso multitenant a partir do srv é padrão CAP; comportamento divergente (ex.: tenant desconhecido) vira finding antes de workaround.
7. **Contrato de retorno de lib externa** — O **retorno de DML** controla o claim/fencing (1 linha = venceu; 0 = perdeu). **Shapes MEDIDOS** (ADR-0020 norma 3; probes de 2026-08-07):
   - `@cap-js/hana` (HANA real, container do provider): `UPDATE … → { changes: 1 }` — medido na probe do ADR-0020.
   - `@cap-js/sqlite`: DML via CQN/`db.run` → `{ changes: N }` (mesma chave).
   - Violação de UNIQUE/PK (se o INSERT do `enqueue` disputar): sqlite `{ code: 'ERR_SQLite_ERROR'→genérico, errcode: 1555|2067 }`, HANA `{ code: 301, sqlState: '23000' }` — classificador existente `isUniqueViolation` (`srv/lib/errors.js`).
   O normalizador `affectedRows()` aceita `{changes}`, `{rowCount}` (defensivo) e número cru, com unit próprio (TC-F3-1); **a cláusula (a) da norma 3 exige colar na ETAPA 10 o shape re-observado no caminho REAL da lib contra HANA** (item grepável do checklist do PLAN §7).
8. **(Específica — fencing L4)** TODA escrita de fecho/renovação (`renewLease`, `complete`, `fail`, `releaseOnShutdown`) carrega `AND lockedBy = ? AND status = 'RUNNING'` no predicado; **0 linhas afetadas = posse perdida** → a lib retorna `false`/aborta e o chamador NUNCA reporta sucesso. Sem exceção.
9. **(Específica — contrato de `attempts`)** `attempts` = execuções **iniciadas**: incrementa **só no claim**; `reap` não toca; `releaseOnShutdown` decrementa (devolução não consome tentativa). Qualquer outro caminho tocando `attempts` é defeito.
10. **(Específica — minimalismo, regra fechada)** Itens sem consumidor nesta frente entram **comentados** `PENDENTE-CONSUMIDOR(<frente>)`: `windowFrom/To` e `CANCELLED` no schema (PLAN §2). O registry de executores nasce **vazio**; nenhum executor de negócio é escrito aqui.

## Contexto

F2 entregou o motor; nada executa trabalho assíncrono ainda. Esta frente escreve a mecânica de fila UMA vez (ADR-0016), com as lições L4/L5 como requisitos, e o worker que a consome — executores chegam com F4/F5/F6. Emenda aprovada (§0.1 do PLAN): `scheduleNext`/`recovery`/TC-CTX-10 são política do SCAN e vão para a F4.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-07. Execução >7 dias depois → re-validar tudo e abortar em divergência.

### 0.1 Pré-requisito F2 integrada

```bash
ls docs/work/done/PROMPT_CTX_MODELO_MOTOR.md docs/work/done/PLAN_CTX_MODELO_MOTOR.md
git log --oneline -2 -- srv/service.js srv/lib/rule-evaluator.js   # commitados
npm test                                                            # baseline: 8 pass, 0 fail, 0 skip
```

Baseline ≠ 8 pass → **ABORTAR**.

### 0.2 Ancoragem no alvo

- [ ] `grep -c "entity Jobs" db/schema.cds` → **0** · `grep -c "^entity " db/schema.cds` → 6 (símbolo novo)
- [ ] `grep -n "scanWatermarkTo" db/schema.cds` → só em bloco comentado `PENDENTE-CONSUMIDOR(F4)` (sustenta a §0.1 do PLAN)
- [ ] `ls srv/lib/job-queue.js srv/lib/platform-reader.js srv/worker 2>&1` → inexistentes (novos)
- [ ] `grep -n "createPlatformDb" mtx/sidecar/lib/platform-conn.js` → padrão a replicar (anotar linha)
- [ ] `grep -n "mav-context-engine-hdi\|mav-context-engine-db" mta.yaml | head -6` → ambos requeridos pelo `srv` (o worker herda via `gen/srv`)
- [ ] `grep -n "isUniqueViolation" srv/lib/errors.js` → existente (anotar linha) · `grep -n "Aceita" docs/architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md` → 1+
- [ ] `grep -n "scheduleNext" docs/ROTEIRO_IMPLEMENTACAO.md` → texto pré-emenda presente (a ETAPA 1 o emenda)
- [ ] `cf target` → org/space da F1/F2 (para as ETAPAs 10)
- [ ] Contrato de tenant-tx: `node -e` probe rápido local (sqlite multitenancy off) NÃO se aplica — o acesso por tenant só é exercitável em CF; registrar que a integração local roda **single-tenant** e o multi-tenant é provado na ETAPA 10 (Diretiva 6)

**Runtime:** n/a (only static) — leitura/verificação.

---

## ETAPA 1 — Emenda do ROTEIRO §4.4 (Complexidade: Trivial)

**Arquivos:** `docs/ROTEIRO_IMPLEMENTACAO.md`.

Aplicar a decisão aprovada (PLAN §0.1): item 3 — "consumindo a lib" ganha nota de que executores chegam com as frentes donas (registry nasce vazio); item 4 — `scheduleNext`/`recovery` marcados como **emendados para a F4** com 1 linha de justificativa e link ao PLAN; critério de saída — TC-CTX-10 sai (vai à F4), permanece TC-CTX-13. Estilo das emendas anteriores (*"(Emenda …, operador 2026-08-07: …)"*).

### Validação da Etapa 1

**Estática:**
- [ ] `grep -c "Emenda" docs/ROTEIRO_IMPLEMENTACAO.md` → +1 vs ETAPA 0 · `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 2 — Schema: `Jobs` + types (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`.

CDS **exatamente** como o PLAN §2: `type JobKind` (4 valores), `type JobStatus` (4 ativos + `CANCELLED` **comentado** `PENDENTE-CONSUMIDOR(F6)`), `entity Jobs : cuid, managed` com as colunas da mecânica + `windowFrom/To` **comentados** `PENDENTE-CONSUMIDOR(F4)`. `@assert.range` nos enums (padrão do repo).

### Validação da Etapa 2

**Estática:**
- [ ] `npx cds compile db` → exit 0 · `grep -c "^entity " db/schema.cds` → **7** · `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **4** (2 da F2 + windowFrom/To + CANCELLED)
- [ ] Diretiva 9 da F2 re-aplicada: 3 fronteiras após `npx cds build --production` (tgz por NOMES contém `mav.context.Jobs.hdbtable`; `platform` → 0; plataforma fora do modelo do tenant)

**Runtime:** upgrade real da frota na ETAPA 10.

---

## ETAPA 3 — `job-queue.js`: normalizador + backoff + units (Complexidade: Média)

**Arquivos:** `srv/lib/job-queue.js` (início), `test/lib/test-job-queue.js`.

3.1 `affectedRows(result)` → aceita `{changes}`, `{rowCount}`, número; qualquer outro shape → **0 com WARN** (nunca `NaN`; 0 = perdeu, seguro por construção).
3.2 `backoffSeconds(attempts, base, cap)` → `min(base * 2^attempts, cap)`.
3.3 Units TC-F3-1 (matriz de shapes) e TC-F3-2 (progressão e saturação) — node puro, contrato 0/42/FAIL.

### Validação da Etapa 3

**Estática:**
- [ ] `node --check` nos 2 arquivos

**Runtime:**
- [ ] `node test/lib/test-job-queue.js` → `N ok / 0 FAIL`, exit 0

---

## ETAPA 4 — `job-queue.js`: mecânica completa (Complexidade: Alta)

**Arquivos:** `srv/lib/job-queue.js`.

Implementar a API do PLAN §4.1 (`enqueue`, `claim`, `renewLease`, `complete`, `fail`, `reap`, `releaseOnShutdown`), com: claim = `UPDATE … WHERE ID=? AND status='QUEUED' AND scheduledAt<=?` escolhendo candidatos por `SELECT` prévio (ordem `scheduledAt`), vencedor = `affectedRows === 1`; Diretivas 8 (fencing em TODO fecho) e 9 (`attempts` só no claim; shutdown decrementa); `fail` com `retry` → `QUEUED` + `scheduledAt = now + backoff` ou terminal `FAILED` quando `attempts >= maxAttempts`; `reap` requeueia lease vencida **sem tocar `attempts`** ou fecha `FAILED` se esgotadas; `owner` = token opaco do chamador; SQL parametrizado, tabela `mav.context.Jobs` via CQN onde possível e `db.run` cru **apenas** onde a contagem de linhas exige (P3) — toda query cru em UMA seção do arquivo, comentada.

### Validação da Etapa 4

**Estática:**
- [ ] Diretiva 8 grepável: `grep -c "lockedBy = ?" srv/lib/job-queue.js` (ou equivalente CQN) → ≥4 (renew/complete/fail/release) — **colar as 4 linhas** (guarda); call sites são a ETAPA 6/7
- [ ] `grep -n "attempts" srv/lib/job-queue.js` → só claim (+1), releaseOnShutdown (−1) e leituras (Diretiva 9)
- [ ] `node --check` → exit 0

**Runtime:** coberto pelas ETAPAs 7 (integração) e 10 (real).

---

## ETAPA 5 — `platform-reader.js` (Complexidade: Baixa)

**Arquivos:** `srv/lib/platform-reader.js`.

`listActiveTenants()` conforme PLAN §4.2 — replica o padrão `createPlatformDb` do sidecar (F14: `hdb` cru, `SET SCHEMA`, lazy, credenciais de `cds.env.requires['platform-db']` — **adicionar o require `[production]` correspondente no `package.json` raiz**, mesmo shape do sidecar com `vcap: { name: 'mav-context-engine-hdi' }`); sem binding/credenciais → `[]` + WARN (nunca "lista vazia = sucesso" silencioso — PLAN R4: log explícito por ciclo).

### Validação da Etapa 5

**Estática:**
- [ ] `grep -n "platform-db" package.json` → require novo em `[production]` · `node --check` → exit 0
- [ ] `grep -rn "db.run(" srv/ | grep -vE "lib/job-queue.js|lib/platform-reader.js"` → **0** (P3)

**Runtime:** ETAPA 10 (lista real de tenants no log do worker).

---

## ETAPA 6 — Worker: processo + registry vazio (Complexidade: Média)

**Arquivos:** `srv/worker/index.js`, `srv/worker/executors.js`.

6.1 `executors.js`: `register(kind, fn)`/`get(kind)`; **zero registros**; comentário por kind apontando a frente dona (F4 SCAN/INGEST, F5 DIGEST, F6 EXPORT).
6.2 `index.js` conforme PLAN §4.3: boot com log da configuração efetiva; kill-switch `WORKER_ENABLED` (default `true`); loop de poll (`WORKER_POLL_INTERVAL_MS`, default 5000) sobre `listActiveTenants()`; por tenant, operações da lib em `cds.tx({ tenant }, …)` **curtas** — executor roda FORA de transação, com `renewLease` a cada `WORKER_LEASE_SECONDS/3` e teto `runtimeCapSeconds` abortando via `Promise.race`; kind sem executor → `fail(no_executor_for_kind, retry: true)` (P7); reaper em `WORKER_REAPER_INTERVAL_MS` (default 60000); `SIGTERM`/`SIGINT` → `releaseOnShutdown` de todos os jobs em execução antes de sair; `uncaughtException`/`unhandledRejection` logados sem derrubar o loop.

### Validação da Etapa 6

**Estática:**
- [ ] `grep -cE "register\('(SCAN|DIGEST|EXPORT|INGEST)'" srv/worker/executors.js` → **0**
- [ ] `grep -n "releaseOnShutdown" srv/worker/index.js` → call site do fencing de shutdown (anotar linha — par da guarda da ETAPA 4)
- [ ] `node --check` nos 2 arquivos

**Runtime:** ETAPAs 7 e 10.

---

## ETAPA 7 — Integração + mutações M1–M3 (Complexidade: Alta)

**Arquivos:** `test/integration/test-worker-lifecycle.js`.

Boot via `cds.test` (raiz; sqlite single-tenant — a fila é exercitada pela LIB contra o `db` local; multi-tenant real é ETAPA 10). Log em fd 2. Casos do PLAN §5.1: TC-CTX-13a (2 claims concorrentes → 1 vencedor, 1 `RUNNING`), 13b (fencing: reaper requeueia; B reivindica; A falha em renew/complete e **não** reporta sucesso), 13c (reaper → `QUEUED`+backoff, `attempts` inalterado), 13d (attempts esgotadas → `FAILED` com `lastError`), TC-F3-3 (teto de runtime aborta sem bloquear o poll — usar executor fake local registrado SÓ no teste via `register('SCAN', …)` + `_reset()` do registry no teardown; isso não viola o registry vazio de produção — o teste é o consumidor), TC-F3-4 (SIGTERM simulado → `releaseOnShutdown` → `QUEUED`, `attempts` inalterado vs pré-claim), TC-F3-5 (kind sem executor → `no_executor_for_kind`, backoff, `FAILED` final), TC-F3-6 (`scheduledAt` futuro → `claim` devolve `null`), TC-F3-7 (`WORKER_ENABLED=false` → zero claims + log).

**Prova por mutação (reverter após cada; hash `sha1sum` conferido):**

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M1 | Remover `lockedBy` do predicado de `complete` | TC-CTX-13b |
| M2 | Remover `status='QUEUED'` do predicado do claim | TC-CTX-13a |
| M3 | Não decrementar `attempts` em `releaseOnShutdown` | TC-F3-4 |

### Validação da Etapa 7

**Estática:**
- [ ] `grep -c "TC-" test/integration/test-worker-lifecycle.js` → ≥9 casos nomeados

**Runtime:**
- [ ] `node test/integration/test-worker-lifecycle.js` → `N ok / 0 FAIL`, exit 0
- [ ] `npm test` → **10 suítes: 10 pass, 0 fail** (8 baseline + 2 novas) — colar sumário
- [ ] M1–M3 aplicadas → exit 1 no caso esperado; hash restaurado após cada revert

---

## ETAPA 8 — Módulo worker no MTA (Complexidade: Baixa)

**Arquivos:** `mta.yaml`.

Módulo `mav-context-engine-worker` conforme PLAN §4.4: `type: nodejs`, `path: gen/srv`, `instances: 1`, `memory: 512MB`, `no-route: true`, `health-check-type: process`, `command: node srv/worker/index.js`, requires `-db`/`-hdi`/`-auth`. Comentário-guarda: mesmo droplet do srv por desenho (P5) — mudar o `path` quebra o reuso de libs.

### Validação da Etapa 8

**Estática:**
- [ ] `grep -A12 "mav-context-engine-worker" mta.yaml` → parâmetros exatos acima · `npx cds build --production` → `gen/srv/srv/worker/index.js` presente no pacote

**Runtime:** deploy na ETAPA 10.

---

## ETAPA 9 — Runtime doc (categoria A) + runbook (Complexidade: Baixa)

**Arquivos:** `docs/runtime/job-queue.md` (NOVO), `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`.

9.1 `job-queue.md` seguindo **todas** as seções do guide §6.2 (worker standalone): visão geral + diagrama ASCII, **Configuração** (tabela `Variável | Default | Descrição` com `WORKER_ENABLED=true`, `WORKER_POLL_INTERVAL_MS=5000`, `WORKER_REAPER_INTERVAL_MS=60000`, `WORKER_LEASE_SECONDS=60`, `WORKER_BACKOFF_BASE_SECONDS=30` — defaults do CÓDIGO), ciclo de vida/sinais, claim (SQL colado com legenda de binds), processamento, finalização, recovery de órfão (reaper), concorrência (fencing; `instances: 1`), dependências, tabela de erros, deploy (bloco real do mta), DT/planos (§5.10 do guide de API como modelo do bloco final). Registro de parâmetros = a tabela de Configuração (§6.2 do PROMPT_GUIDE satisfeito aqui; **nenhum endpoint novo** → doc de API n/a, declarar).
9.2 Runbook: seção do worker (como observar logs, forçar ciclo com restart, kill-switch) + tabelas novas consultáveis no §4.

### Validação da Etapa 9

**Estática:**
- [ ] Todas as env vars do código presentes na tabela: `grep -c "WORKER_" docs/runtime/job-queue.md` ≥ 5 · `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 10 — Deploy + cadeia real + probe de DML (Complexidade: Média)

**Arquivos:** somente execução (runbook §3/§4).

10.1 `npm test` verde → `mbt build` → `cf deploy`; upgrade de frota medido (timestamps do mtx); `cf apps` → worker `running` (process health).
10.2 **Probe da norma 3 (cláusula a)**: no caminho REAL da lib contra HANA — inserir job de teste no container do tenant (SQL, runbook §4), deixar o worker reivindicar e colar do log/SQL o resultado do claim (`affectedRows=1`) + shape observado; **colar aqui e citar `arquivo:linha`** do normalizador.
10.3 Cadeia §5.2 do PLAN, colando cada elo: INSERT `Jobs` (`kind='SCAN'`, `QUEUED`, `scheduledAt=now`, `maxAttempts=2`) → worker reivindica em ≤ 1 ciclo (`RUNNING`, `lockedBy`, `attempts=1`) → `no_executor_for_kind` + `QUEUED` com `scheduledAt` futuro → esgota → `FAILED`; logs do worker com a lista de tenants ativos (ETAPA 5/R4).
10.4 Kill-switch real: `cf set-env mav-context-engine-worker WORKER_ENABLED false` + restart → zero claims no log; reverter.
10.5 `cf restart` durante job em execução? Sem executor real o job fecha rápido — o SIGTERM real é observado pelo log de shutdown (`releasing N jobs`); a devolução sob execução longa foi provada na ETAPA 7 (TC-F3-4). Registrar a limitação como observação (não finding).

### Validação da Etapa 10

**Runtime (obrigatória):** outputs de 10.1–10.4 **colados** (SQL antes/depois, logs, tempos); upgrade re-medido no runbook.

**Executada em 2026-08-07/08 — outputs reais:**
- [x] **10.1** `mbt build` + `cf deploy` → exit 0; `cf apps` com `mav-context-engine-worker started web:1/1` **sem rota** (health por processo). Upgrade de frota com `Jobs`: **2,94 s/tenant** (22:51:43.88 → 22:51:46.82). Boot do worker: `[worker] configuração efetiva: {...}` + `[worker] em operação`, com o tenant real enumerado pelo `platform-reader`.
- [x] **10.2 — probe da norma 3a do ADR-0020** (caminho REAL do claim, contra HANA):
  - `@cap-js/hana` UPDATE que **casa** → `{"changes":1}` (typeof `object`)
  - `@cap-js/hana` UPDATE que **não casa** → `{"changes":0}` ← o sinal de "perdi o claim" funciona no motor de produção
  - `hdb` cru UPDATE → `1` (typeof `number`) — coberto pelo mesmo normalizador
  - Normalizador: `srv/lib/job-queue.js:56` (`affectedRows`); call sites em `claim`/`renewLease`/`complete`/`fail`/`reap`/`releaseOnShutdown`.
- [x] **10.3 — cadeia completa (§5.2 do PLAN)**, por SQL bruto no container do tenant:
  1. `INSERT` job `SCAN/QUEUED/attempts=0/max=2` → `{"status":"QUEUED","attempts":0}`
  2. worker reivindica em **1 ciclo** → log `ciclo 1: 1 tenant(s), 1 claim(s), 0 ok, 1 falha(s), 0 posse(s) perdida(s)`
  3. sem executor → `{"status":"QUEUED","attempts":1,"lastError":"no_executor_for_kind"}` com `scheduledAt` empurrado **60 s** (backoff `30×2¹` — com `attempts` lido corretamente após o fix do F1) e log `sem executor para kind='SCAN'`
  4. 2ª tentativa esgota → **`{"status":"FAILED","attempts":2,"max":2,"lockedBy":null}`** — nunca preso em `RUNNING`
- [x] **10.4 — kill-switch:** `cf set-env WORKER_ENABLED false` + restart → log `WORKER_ENABLED=false — nenhum job será reivindicado (processo segue vivo para o health-check)`; job semeado permaneceu `{"status":"QUEUED","attempts":0}` (**zero claims**); `cf unset-env` + restart → worker volta a `em operação` e reivindica (`attempts:1`) no ciclo seguinte.
- [x] **10.5** SIGTERM sob execução longa: provado localmente (TC-F3-4); em produção não há executor real até a F4 — limitação registrada no runtime doc, não é finding.
- [x] **Defeitos encontrados AQUI e corrigidos** (a porta 3 fazendo seu trabalho): **F1** (caixa de coluna do HANA — job seria eterno) e **F2** (ordem de deploy do worker vs `upgrade-all`). Ambos com correção + guarda + teste; F1 gerou o pitfall §3.0 e a mutação **M4**.

---

## ETAPA 11 — Reavaliação das 2 DTs + sync de registries + arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

11.1 **DT-CTX-TIER-FLOOR-01**: o gatilho textual ("leitor do container do provider no srv") dispara com `platform-reader.js`. Reavaliar conforme PLAN §4.2: o leitor entrega **Tenants**, não `TenantSettings` — decidir entre (a) fechar implementando `max(15, MIN_SCAN_MINUTES)` no guard (se ≤ ~20 linhas + teste, com consumidor real) ou (b) reescrever o resíduo com gatilho refinado (leitor de `TenantSettings`/frente de tiers). Registrar a decisão e executar a dança correspondente (RESOLVIDA primeiro, ou reescrita nos 2 registries).
11.2 **DT-CTX-PURGE-QUEUE-01**: registrar decisão — a fila é **por tenant**; o purge é operação de **provider** no sidecar → gatilho NÃO dispara com esta entrega; a DT permanece represada com o texto atual (nota de reavaliação com data).
11.3 Com as 3 portas do DoD atravessadas: mover PROMPT **e** PLAN para `done/`, corrigir links cruzados (`grep -rln "work/PLAN_CTX_JOB_ORCHESTRATION\|work/PROMPT_CTX_JOB_ORCHESTRATION" docs/ srv/ test/ | grep -v done`), nota de fecho no PLAN, `npm run gen:index` + `npm run lint:docs` → exit 0. **Operações git nunca são etapa.**

### Validação da Etapa 11

- [ ] Decisões 11.1/11.2 registradas com data; registries coerentes (greps do padrão `/close-dt`)
- [ ] `ls docs/work/done/PROMPT_CTX_JOB_ORCHESTRATION.md docs/work/done/PLAN_CTX_JOB_ORCHESTRATION.md` → presentes; ausentes de `docs/work/`

**Runtime:** n/a (only static) — registries/arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação (F2 integrada, âncoras, baseline 8 pass) | Baixa | leitura |
| 1 | Emenda ROTEIRO §4.4 | Trivial | ROTEIRO |
| 2 | Schema `Jobs` + types (+comentados P4) | Baixa | `db/schema.cds` |
| 3 | Normalizador + backoff + units | Média | `job-queue.js`, `test/lib/…` |
| 4 | Mecânica completa (claim/fencing/reaper/shutdown) | Alta | `job-queue.js` |
| 5 | `platform-reader.js` + require `platform-db` no srv | Baixa | `srv/lib/…`, `package.json` |
| 6 | Worker + registry vazio | Média | `srv/worker/*` |
| 7 | Integração + M1–M3 | Alta | `test/integration/…` |
| 8 | Módulo worker no MTA | Baixa | `mta.yaml` |
| 9 | Runtime doc (cat. A) + runbook + registro de parâmetros | Baixa | `docs/runtime/job-queue.md`, runbook |
| 10 | Deploy + cadeia real + probe de DML (norma 3a) | Média | execução |
| 11 | Reavaliar 2 DTs + sync de registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 (1 e 9 podem andar em paralelo às vizinhas; 3–6 são sequenciais).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 10 | **Alta** | **HANA devolve colunas do SQL cru em MAIÚSCULAS** quando o identificador não é quotado; o sqlite ecoa a caixa pedida. Os `SELECT` da lib projetavam `kind, attempts, maxAttempts…` sem alias → em produção chegaram `undefined`: o worker logou `sem executor para kind='undefined'` e, como `attempts` também vinha `undefined`, o `fail` relia da base (mesma falha) e caía no default `0/3` — **o job nunca terminaria**, repetindo backoff de 30 s para sempre. A suíte sqlite passou verde o tempo todo | Job eterno na fila, falhando por motivo falso; a mecânica parecia sadia | Todos os `SELECT` da lib com **alias quotado por coluna** (`kind AS "kind"`); **guarda de leitura** no `claim` que quebra alto se a linha vier ilegível (em vez de executar `kind: undefined`); **TC-F3-1c** valida a estrutura de todos os SELECTs e falha se um alias sumir (mutação M4 provada). Variante HANA do pitfall §3.1 |
| F2 | 10 | Média | Ordem de deploy: o worker subia **antes** do hook `upgrade-all` do sidecar, então em todo deploy com schema change ele logava `Could not find table MAV_CONTEXT_JOBS` por ~10 s (3 ciclos) até o upgrade aplicar o modelo | Ruído recorrente que mascara erro real; o loop absorve (erro é por tenant) e se recupera sozinho | `deployed-after: [mav-context-engine-mtx]` no módulo worker do `mta.yaml`, com comentário explicando o porquê |
| F3 | 10 | Info | Upgrade de frota com `Jobs` (7 tabelas): **2,94 s/tenant** (22:51:43.88 → 22:51:46.82) | — | Runbook §5 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(reavaliações da 11.1/11.2 entram aqui + registries)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO (fila com fencing; máquina de estados `QUEUED→RUNNING→terminal` que F4–F6 consumirão). NÃO executar durante a entrega — consumir só se o smoke pós-deploy revelar comportamento não explicado.

### Resumo de mudanças

- `Jobs` no modelo do tenant; lib única de fila (claim otimista, lease/fencing, reaper, backoff, SIGTERM).
- Worker CF próprio (mesmo droplet do srv), registry de executores vazio; kill-switch.
- Leitor de tenants ativos da plataforma no srv (padrão hdb da F1).

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_JOBS` (container do tenant) | nunca 2 donos p/ mesmo job; `attempts` = execuções iniciadas | SQL bruto (runbook §4) |
| Guarda | predicado de posse (`job-queue.js:<linha>`) | escrita de zumbi afeta 0 linhas | TC-CTX-13b / M1 |
| Guarda | claim condicional (`job-queue.js:<linha>`) | 2 concorrentes → 1 vencedor | TC-CTX-13a / M2 |
| Processo | `mav-context-engine-worker` | `running` sem rota; logs de ciclo por tenant | `cf apps`, `cf logs` |
| Kill-switch | `WORKER_ENABLED` | `false` → zero claims | 10.4 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape verificado | Source de verdade |
|---|---|---|---|
| `@cap-js/hana` | DML (claim/fecho) | `{ changes: N }` — **medido 2026-08-07** (probe ADR-0020) | probe + `node_modules/@cap-js/hana` |
| `@cap-js/sqlite` | DML na suíte | `{ changes: N }` | probes F2/F3 |
| `hdb` | leitura da plataforma | rows array; schema via `SET SCHEMA` | `platform-conn.js` (F1) |

### Sintomas esperados se quebrar

| Sintoma | Provável elo |
|---|---|
| Job executado 2× | claim sem `status='QUEUED'` (M2) ou fencing ausente no fecho (M1) |
| Job preso em `RUNNING` eterno | reaper não roda (intervalo/kill-switch) ou `leaseUntil` nunca gravada |
| `attempts` explodindo sem execução | incremento fora do claim (Diretiva 9) |
| Worker "roda" mas nada acontece | `listActiveTenants` devolvendo `[]` silencioso (R4) — checar WARN por ciclo |
| Claim "sempre perde" | normalizador de DML com shape errado (Diretiva 7) |

### Comandos de smoke profundo

```bash
cf logs mav-context-engine-worker --recent | grep -iE "claim|reap|release|tenants|error"
# SQL bruto no container do tenant (runbook §4):
# SELECT ID, KIND, STATUS, LOCKEDBY, ATTEMPTS, LEASEUNTIL, SCHEDULEDAT, LASTERROR
#   FROM "<schema>".MAV_CONTEXT_JOBS ORDER BY MODIFIEDAT DESC;
```

### Cobertura runtime conhecida

- **Suíte default:** units do normalizador/backoff + integração completa da mecânica (sqlite, single-tenant).
- **E2E real:** ETAPA 10 (multi-tenant, HANA, worker CF, kill-switch) — smoke manual obrigatório com outputs colados.
- **Gap deliberado:** SIGTERM sob execução longa só é provado localmente (TC-F3-4) — sem executor real em produção até a F4 (registrado na 10.5).
