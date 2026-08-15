# PROMPT — Observabilidade do worker: FAILED visível, /health real e telemetria mínima

**Ref:** [`PLAN_CTX_OBSERVABILIDADE_WORKER.md`](PLAN_CTX_OBSERVABILIDADE_WORKER.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referências estruturais: `srv/worker/loop.js:188-208` (`policyTick` — o molde de `telemetryTick`), `srv/worker/loop.js:165-181` (`reapTick`), `test/lib/test-source-check.js:41-49` (molde das suítes unit node puro — `it`/`passed`/`failures`, exit 1 em falha), `test/integration/test-worker-lifecycle.js` (molde da integração: `cds.test` + `fs.writeSync(2,…)` + lib chamada com `cds.db`); ADRs [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única) · [0014](../../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) (container por tenant) · [0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (porta de runtime) · [0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (nenhum outbound novo — P7); docs a editar: [`job-queue.md`](../../runtime/job-queue.md) §2/§3, [`05_Autorizacao_e_Onboarding.md`](../../api/05_Autorizacao_e_Onboarding.md) §5, `docs/api/requests/onboarding.http`.
**Pré-requisito:** [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) **integrado** (as duas frentes editam `srv/worker/loop.js` — o `plan` no ctx do executor é a marca dela; verificar como integrado na ETAPA 0.1, não só presente). As âncoras de linha foram **medidas em 2026-08-15** contra o HEAD pós-onda (RET + OCP_MOTOR); as de `db/schema.cds` são nominais.
**Resultado:** `GET /main/JobStatusSummary` (Viewer) agrega a fila por `{kind, status, total, lastChangeAt}`; `curl localhost:<PORT>/health` responde `200 {"status":"ok"}` com o loop rodando, `200 {"status":"paused"}` sob `WORKER_ENABLED=false` e `503 {"status":"stalled"}` com `lastTickAt` além de `max(10×poll, 120 s)` — e o `mta.yaml` do worker usa `health-check-type: http` nesse endpoint; job que esgota tentativas gera **1** linha `job_terminal_failure` com `{ID, kind, attempts, error}`; a cada tick de telemetria sai 1 linha `[worker] telemetry` por tenant com `{jobs, oldestUnclassifiedAgeSeconds, hasActiveMatrix, tickDurationMs}`, e backlog acima do limiar **com matriz ativa** warna `unclassified_backlog` exatamente 1× por tenant por janela de cooldown — **sem matriz ativa nunca warna** (gate §3.3 do PLAN). Suíte: baseline vigente + 3 novas, 0 FAIL; nenhuma escrita nova em `Jobs`.

**Criticidade:** CRÍTICO (worker + semântica de restart do health-check da plataforma + estado do loop) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — `telemetryTick` replica `policyTick`/`reapTick` (`srv/worker/loop.js:188-208`/`:165-181`: por tenant via `withTenant`, falha de um tenant logada sem derrubar os demais); suítes unit no molde `test/lib/test-source-check.js:41-49`; integração no molde `test/integration/test-worker-lifecycle.js` (cds.test, `say` via `fs.writeSync`, lib com `cds.db`).
2. **Zero breaking changes** — Nenhuma env var existente muda; `WORKER_ENABLED=false` continua mantendo o processo vivo, agora respondendo `200 paused` (P6 — pausa nunca vira restart); `JobRuns`, fila, executores e telas intocados; os 3 knobs novos têm default no código e são opcionais.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-15**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado, env var e âncora `arquivo:linha` citada tem a existência verificada na ETAPA 0 (`grep`/`ls`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Duas construções fora do repertório já provado do repo entram **com o smoke embutido na própria entrega**: a projeção agregada CDS (`count(ID)`/`group by` em `service.cds`) e a agregação CQL (`columns('count(ID) as total').groupBy(...)`) são exercitadas contra banco real por TC-OBS-1/6 **antes** da validação consolidada — se o CAP recusar a forma, a etapa correspondente PARA (lista §10.2, contrato divergente) e a forma se resolve ali, nunca na etapa 9.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os contratos que controlam fluxo são internos ou da plataforma: `getState()` devolve o shape do §4.4 do PLAN (`{enabled, pollIntervalMs, owner, platformBinding, inFlight, bootAt, lastTickAt, lastReapAt, lastTelemetry, cycle}`); `queue.fail(...)` devolve `{outcome: 'retry'|'failed'}` ou `false` (posse perdida) — medido em `srv/worker/loop.js:71-77`/`:117-128`; o health-check `http` do CF reinicia o app sob 503 persistente (semântica de plataforma, configurada no `mta.yaml`).
8. **Fila e mecânica intocáveis (P5)** — `srv/lib/job-queue.js` NÃO muda; observabilidade **lê e loga**, nunca escreve em `Jobs`/`Events`/`Findings`. A única escrita nova do PROMPT é em `stdout`.
9. **CQL-only nos arquivos novos (P3)** — `telemetry.js`/`health.js` sem SQL cru (`db.run(\`...\`)` proibido); SQL nativo continua restrito a `job-queue.js`/`platform-reader.js`.
10. **Réguas fixadas — não recalibrar na execução** — stall = `max(10 × pollIntervalMs, 120 s)`, `lastTickAt` atualizado em `finally` (mede o LOOP, não o sucesso do trabalho); payload do `/health` só com contagens/idades/config — `lastError` e payloads NUNCA entram (R5).
11. **Gate de matriz ativa (§3.3 do PLAN)** — backlog sem matriz ativa+publicada NUNCA warna (pausa de onboarding, medida no DEV em 2026-08-14: 427 eventos ADIADOS); o gate usa `hasAnyActiveMatrix(db, cds)` já exportado (`srv/lib/classifier.js:101`, export `:403`). NÃO remover o gate "para simplificar" — TC-OBS-6b existe para morder isso.
12. **Harvest sem import (P1)** — o `usage-recorder.js` do Sentinel é molde CONCEITUAL do cooldown; nenhuma linha copiada; `grep -rn "sentinel/" srv/ test/` → 0 permanece verdade ao final.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O worker é a peça com menor visibilidade do produto: falha terminal só aparece linha a linha em `JobRuns`; o health-check do CF é `process` e não distingue processo vivo de loop vivo (o modo de falha mais provável — hang — passa no check para sempre); o único pulso é um heartbeat de 1 linha a cada 60 ciclos. Esta entrega adiciona os três sentidos decididos no PLAN: projeção agregada `JobStatusSummary` + marcador `job_terminal_failure` (E1), endpoint `/health` com semântica ok/paused/stalled e health-check `http` (E2), e telemetria por log estruturado com a métrica de idade do backlog de classificação sob gate de matriz ativa e warn com cooldown (E3). Nenhum schema change de tabela, nenhuma DLQ, nenhuma escrita nova. Detalhes de decisão: PLAN §3.1–3.4.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-15. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado (RETENCAO_DADOS tocou `loop.js`)

```bash
grep -n "plan" srv/worker/loop.js | head -5          # `plan` no runJob/ctx (:59, :107) — marca da RET
git log --oneline -1 -- srv/worker/loop.js           # commit existente (não working-tree órfão)
git diff HEAD -- srv/worker/loop.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- `plan` ausente do ctx do executor → **ABORTAR** (premissa de ordem caiu); working tree divergente → investigar antes de editar.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `grep -n "entity JobRuns" srv/service.cds` → ~`:170`, precedido de `@readonly` + restrict Viewer · `grep -c "JobStatusSummary" srv/service.cds` → **0** (novo) · `grep -n "service MainService" srv/service.cds` → `:30` com `@path: '/main'` (`:28`)
- [ ] `srv/worker/loop.js`: `grep -n "no_executor_for_kind"` → ~`:72` · `grep -n "job ${job.ID} falhou"` → ~`:127` (string única para retry E terminal — o que o marcador separa) · `grep -n "async function reapTick"` → ~`:165` · `grep -n "return { owner, config: cfg"` → ~`:233` com o objeto `{ owner, config: cfg, tick, reapTick, policyTick, releaseInFlight, inFlight, runJob }` · `grep -c "telemetryTick\|logTerminalFailure"` → **0** (novos)
- [ ] `srv/worker/index.js`: `grep -n "const CONFIG"` → ~`:30` (knobs atuais `:31-36`; `num()` em `:28` — **nota RET:** `num` exige `>0`, então `0` cai no default; adequado para intervalos) · `grep -n "let cycle = 0"` → ~`:78` · `grep -n "setInterval"` → 3 timers ~`:109-111` · `grep -n "const shutdown"` → ~`:115` com `reader.close()` ~`:128` · `grep -c "createHealthServer\|WORKER_TELEMETRY"` → **0** (novos)
- [ ] `srv/lib/classifier.js`: `grep -n "async function hasAnyActiveMatrix"` → `:101` com assinatura `(db, cds)` · `grep -n "hasAnyActiveMatrix" srv/lib/classifier.js | grep module` → exportado (`:403`) · `grep -n "classifiedAt: null"` → ~`:314` (o predicado que a métrica reusa)
- [ ] `srv/lib/platform-reader.js`: `grep -n "listActiveTenants\|isAvailable"` → `:99`/`:88`
- [ ] `mta.yaml`: `grep -n "health-check-type: process"` → 1 hit (módulo worker, ~`:86`) · `grep -n "no-route: true"` → presente no worker · `grep -n "instances: 1"` → worker (~`:82` — premissa do cooldown em memória)
- [ ] `ls db/src/idx-events-classifiedat-source.hdbindex` → existe (R2 — o filtro da métrica tem índice)
- [ ] `ls test/integration/test-worker-lifecycle.js` → existe · `ls test/lib/test-worker-telemetry.js test/lib/test-worker-health.js test/integration/test-worker-observability.js` → **nenhum existe** (novos)
- [ ] Docs: `grep -n "^## 2. Configuração" docs/runtime/job-queue.md` → `:34` (tabela com `WORKER_*` em `:38-43`) · `grep -n "^## 5." docs/api/05_Autorizacao_e_Onboarding.md` → `:180` (`JobRuns`) · `tail -5 docs/api/requests/onboarding.http` → último request é o 10b
- [ ] `grep -n "INGEST" test/lib/test-registry-coverage.js | head -2` → INGEST na allowlist SEM executor (é o kind usado para provocar falha terminal no DEV sem executor fake)
- [ ] Baseline: `npm test` → anotar contagem vigente (0 FAIL) na tabela de findings **antes** da primeira edição · `npm run lint` → exit 0

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Projeção agregada `JobStatusSummary` (E1) (Complexidade: Baixa)

**Arquivos:** `srv/service.cds`

1. Inserir o bloco CDS **do PLAN §2** (com o comentário de propósito incluído) imediatamente após `entity JobRuns` (~`:170`): `@readonly` + `@(restrict: [{ grant: 'READ', to: 'Viewer' }])`, `select from db.Jobs { key kind, key status, count(ID) as total : Integer, max(modifiedAt) as lastChangeAt : Timestamp } group by kind, status`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "entity JobStatusSummary" srv/service.cds` → 1 hit, precedido de `@readonly` e do restrict Viewer
- [ ] `npx cds compile srv` → exit 0

**Runtime:** coberto pela ETAPA 7 (TC-OBS-1/2 exercitam GET/escrita/auth contra banco real) — a view não tem consumidor até lá; o compile prova só sintaxe.

---

## ETAPA 2 — `telemetry.js`: coleta com gate + sensor com cooldown (E3) + unit TC-OBS-7 (Complexidade: Média)

**Arquivos:** `srv/worker/telemetry.js` (NOVO), `test/lib/test-worker-telemetry.js` (NOVO)

1. Criar `srv/worker/telemetry.js` **integralmente como no PLAN §4.2** (versão com o gate): `collect(db, {now})` → `{jobs, oldestUnclassifiedAgeSeconds, hasActiveMatrix}` (CQL agregado + `min(occurredAt)` com leitura defensiva de caixa + `hasAnyActiveMatrix(db, cds)`); `makeBacklogSensor({warnSeconds, cooldownSeconds, logger, now})` → `{observe(tenantId, ageSeconds)}` com `Map` por tenant, `observe` devolve `true` só quando warnou, idade `null`/abaixo do limiar limpa o estado.
2. Criar `test/lib/test-worker-telemetry.js` (molde `test-source-check.js`) com **TC-OBS-7**: sensor `warnSeconds:60, cooldownSeconds:3600`, relógio injetado; `observe('t1',120)` ×3 → exatamente **1** warn; `observe('t2',120)` → warna o seu (mapa por tenant); `observe('t1', 30)` seguido de `observe('t1', 120)` com relógio dentro do cooldown → o retorno ao normal limpou o estado e o novo estouro warna imediatamente; `observe('t1', null)` → limpa sem warn (é o valor que o gate injeta).
3. **Mutação M-OBS-1** (por edição; arquivo NOVO → revert por edição + `git hash-object` conferido — `git checkout` não restaura o que o índice não tem): remover a verificação de cooldown (`if (t - ... < cooldownSeconds*1000) return false;`) → TC-OBS-7 DEVE falhar (3 warns onde se espera 1); reverter + hash idêntico.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "hasAnyActiveMatrix" srv/worker/telemetry.js` → **2** (require + chamada) · `grep -nE "db\.run\((\x60|')" srv/worker/telemetry.js` → **0** (P3) · `node --check srv/worker/telemetry.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/lib/test-worker-telemetry.js` → `N passed, 0 failed`, exit 0
- [ ] M-OBS-1 aplicada → exit 1 nomeando TC-OBS-7; revertida → hash idêntico + suíte verde

---

## ETAPA 3 — `health.js`: servidor HTTP com semântica ok/paused/stalled (E2) + units TC-OBS-3/4/5 (Complexidade: Média)

**Arquivos:** `srv/worker/health.js` (NOVO), `test/lib/test-worker-health.js` (NOVO)

1. Criar `srv/worker/health.js` **integralmente como no PLAN §4.5**: `stallMs(pollIntervalMs) = max(10×poll, 120000)`; `createHealthServer({port, getState, logger})` em `node:http` puro — `GET /health` responde pela régua (paused → 200; ok → 200; stalled → 503), rota/método desconhecidos → 404, payload SÓ com contagens/idades/config (R5); resolve `{server, port, close}` com `close()` promissificado.
2. Criar `test/lib/test-worker-health.js` (mesmo molde; `port: 0` para porta efêmera; requests via `node:http`):
   - **TC-OBS-3** (happy): state `{enabled:true, lastTickAt: Date.now(), pollIntervalMs:5000, ...}` → `200 {"status":"ok"}` com `lastTickAgeMs` numérico; `GET /outra` → 404; `POST /health` → 404.
   - **TC-OBS-4** (stall): `lastTickAt = Date.now() − stallMs(5000) − 1` → **503** `{"status":"stalled"}` (usar a função `stallMs` exportada, não a constante).
   - **TC-OBS-5** (kill-switch, P6): `enabled:false` E `lastTickAt` velho → **200** `{"status":"paused"}` — pausa vence stall.
   - Payload sem vazamento: resposta não contém `lastError` nem `payload` (R5) — assert negativo no corpo.
3. **Mutação M-OBS-2** (por edição; hash conferido): neutralizar a régua (ex.: trocar a comparação de stall por `true`) → TC-OBS-4 DEVE falhar; reverter + hash idêntico.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "stallMs" srv/worker/health.js` → definição + uso · `grep -nE "db\.run|require\('@sap/cds'\)" srv/worker/health.js` → **0** (health não toca banco) · `node --check srv/worker/health.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/lib/test-worker-health.js` → `N passed, 0 failed`, exit 0
- [ ] M-OBS-2 aplicada → exit 1 nomeando TC-OBS-4; revertida → hash idêntico + suíte verde

---

## ETAPA 4 — `loop.js`: marcador terminal, durações e `telemetryTick` (E1/E3) (Complexidade: Média)

**Arquivos:** `srv/worker/loop.js`

1. **Marcador terminal (PLAN §4.3-1)** — helper único junto aos helpers do topo: `function logTerminalFailure(logger, fields) { logger.warn('[worker] job_terminal_failure', fields); }` (token estável — mudar é breaking de operação). **3 call sites**, todos condicionados a desfecho TERMINAL:
   - (a) caminho `no_executor_for_kind` (`:71-77`): após o `queue.fail`, se `r !== false && r.outcome === 'failed'` → `logTerminalFailure(logger, { ID: job.ID, kind: job.kind, attempts: job.attempts + 1, error: 'no_executor_for_kind' })`;
   - (b) caminho `catch` (`:117-128`): se `r.outcome === 'failed'` → `logTerminalFailure(logger, { ID: job.ID, kind: job.kind, attempts: job.attempts + 1, error: e.message })` (o log existente `:127` continua — ele é o texto humano; o marcador é o token estável);
   - (c) `reapTick` (`:165-181`): quando `r.failed > 0` → `logTerminalFailure(logger, { tenant: tenantId, count: r.failed })` — agregado, pois `reap()` devolve contagens e a lib não muda (P5).
2. **Durações (PLAN §4.3-2)** — `runJob` mede `Date.now()` em volta e inclui `durationMs` nos logs de fecho (completed e failed); `tick()` ganha `summary.durationMs` do ciclo.
3. **`telemetryTick()` (PLAN §4.3-3)** — no molde de `policyTick`: sensor criado **uma vez** em `createLoop` via `telemetry.makeBacklogSensor({ warnSeconds: cfg.backlogWarnSeconds, cooldownSeconds: cfg.backlogWarnCooldownSeconds, logger })`; por tenant ativo: `withTenant → telemetry.collect(db)` → **gate**: `sensor.observe(tenantId, snapshot.hasActiveMatrix ? snapshot.oldestUnclassifiedAgeSeconds : null)` → mede `Date.now()` em volta do `collect` e loga `logger.info('[worker] telemetry', { tenant, ...snapshot, tickDurationMs })`; devolve `{ at, tenants: [...] }`; falha de um tenant logada sem derrubar os demais. **Adicionar `telemetryTick` ao objeto de retorno** (`:233`) — sem isso a telemetria nasce inerte.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "logTerminalFailure" srv/worker/loop.js` → **4** (definição + 3 call sites) · `grep -n "telemetryTick" srv/worker/loop.js` → definição **e** presença no `return {…}` · `grep -n "hasActiveMatrix ?" srv/worker/loop.js` → 1 (o gate no call site) · `node --check srv/worker/loop.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/integration/test-worker-lifecycle.js` → `N passed, 0 failed`, exit 0 (a adição é aditiva — a suíte da fila não pode regredir) · TC-OBS-8/8b/6/6b chegam na ETAPA 7 (par de janela curta 4→7 para o marcador e o gate)

---

## ETAPA 5 — `index.js`: knobs, estado de saúde, timer de telemetria e wiring do health (E2/E3) (Complexidade: Média)

**Arquivos:** `srv/worker/index.js`

1. **Knobs (PLAN §4.4)** — acrescentar ao `CONFIG` (`:30-37`): `telemetryIntervalMs: num(process.env.WORKER_TELEMETRY_INTERVAL_MS, 300000)`, `backlogWarnSeconds: num(process.env.WORKER_BACKLOG_WARN_SECONDS, 1800)`, `backlogWarnCooldownSeconds: num(process.env.WORKER_BACKLOG_WARN_COOLDOWN_SECONDS, 3600)`.
2. **Estado de saúde** — em `main()`: `const state = { bootAt: Date.now(), lastTickAt: Date.now(), lastReapAt: null, lastTelemetry: null, cycle: 0 }`; `runTick` atualiza `state.lastTickAt` em **`finally`** (Diretiva 10 — mede o loop, não o sucesso); `runReaper` e o novo `runTelemetry` idem nos seus campos. **Migrar o contador**: remover `let cycle = 0` (`:78`) e trocar `cycle++`/`cycle % 60` (`:84`/`:87`) e a string do heartbeat (`:88`) por `state.cycle` — senão o `/health` publica `cycle: 0` para sempre.
3. **Timer** — `telemetryTimer = setInterval(runTelemetry, CONFIG.telemetryIntervalMs)` + primeiro tick `setTimeout(runTelemetry, 10000).unref?.()`; `clearInterval(telemetryTimer)` no `shutdown` junto dos demais (`:119-121`).
4. **Health server** — após o boot dos timers: `const health = await createHealthServer({ port: process.env.PORT || 8080, logger: LOG, getState: () => ({ enabled: CONFIG.enabled, pollIntervalMs: CONFIG.pollIntervalMs, owner: loop.owner, platformBinding: reader.isAvailable(), inFlight: loop.inFlight.size, ...state }) })`; no `shutdown` (`:115-131`), `await health.close()` **antes** de `reader.close()`/`process.exit(0)`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "WORKER_TELEMETRY_INTERVAL_MS\|WORKER_BACKLOG_WARN_SECONDS\|WORKER_BACKLOG_WARN_COOLDOWN_SECONDS" srv/worker/index.js` → 3 hits no CONFIG · `grep -c "state.cycle" srv/worker/index.js` → ≥3 e `grep -c "let cycle" srv/worker/index.js` → **0** · `grep -n "setInterval(runTelemetry" srv/worker/index.js` → 1 · `grep -n "createHealthServer" srv/worker/index.js` → require + chamada · `grep -n "health.close()" srv/worker/index.js` → 1 (no shutdown) · `node --check srv/worker/index.js` → sem erros

**Runtime:** coberto pelas ETAPAs 7 (TC-OBS-9 — shutdown fecha o server e libera a porta) e 9 (boot real no DEV: linha `health server na porta`, `/health` respondendo) — `main()` exige bindings de plataforma que não existem localmente.

---

## ETAPA 6 — `mta.yaml`: health-check `http` (E2) (Complexidade: Baixa)

**Arquivos:** `mta.yaml`

1. No módulo `mav-ctx-worker` (PLAN §4.6): `health-check-type: process` → `health-check-type: http` + `health-check-http-endpoint: /health` + `health-check-invocation-timeout: 10`; **`no-route: true` PERMANECE** (o check do CF fala com a porta do container sem rota externa).
2. Atualizar na mesma edição o comentário do módulo que descreve a saúde antiga ("saúde pelo processo"/equivalente) — texto que a entrega torna falso não sobrevive à janela.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "health-check-type: http" mta.yaml` → 1 · `grep -n "health-check-http-endpoint: /health" mta.yaml` → 1 · `grep -n "health-check-type: process" mta.yaml` → **0** · `no-route: true` do worker permanece

**Runtime:** coberto pela ETAPA 9 (deploy + `cf app mav-ctx-worker` mostrando o check `http` + ≥30 min sem restart indevido — R1).

---

## ETAPA 7 — Integração TC-OBS-1/2/6/6b/8/8b/9 + mutações M-OBS-3/4 (Complexidade: Alta)

**Arquivos:** `test/integration/test-worker-observability.js` (NOVO)

Molde: `test/integration/test-worker-lifecycle.js` (cds.test com sqlite real, `say` via `fs.writeSync(2,…)`, lib chamada com `cds.db`, `executors._reset()` + registro local do que o caso precisa). Logger capturado = objeto `{info/warn/error}` acumulando linhas — os asserts de log procuram o TOKEN (`job_terminal_failure`, `unclassified_backlog`, `[worker] telemetry`), nunca a frase inteira.

1. **TC-OBS-1** (E1 happy): seed via INSERT direto — 2×`Jobs` `('SCAN','FAILED')`, 1×`('DIGEST','COMPLETED')` → `GET /main/JobStatusSummary` (usuário com Viewer) → 2 linhas; `('SCAN','FAILED').total = 2`; `lastChangeAt` preenchido.
2. **TC-OBS-2** (guard): `POST`/`PATCH` na view → 405; `GET` sem papel → 403.
3. **TC-OBS-6** (E3 happy): 1 matriz **ativa e publicada** semeada; 2 `Events` `classifiedAt NULL` (`occurredAt` −2h/−1h) + 1 classificado → `telemetry.collect(db)` → `oldestUnclassifiedAgeSeconds ≈ 7200` (±60) e `hasActiveMatrix: true`; 1 `telemetryTick()` com logger capturado → linha `[worker] telemetry` com `jobs`, `oldestUnclassifiedAgeSeconds`, `hasActiveMatrix` **e `tickDurationMs`**; tudo classificado → idade `null`.
4. **TC-OBS-6b** (gate — cenário medido no DEV): mesmos `Events` velhos, **nenhuma** matriz ativa (ausente ou `active=false`/sem `publishedVersion`); sensor com `warnSeconds` baixo → `telemetryTick()` ×2 → **0** warns `unclassified_backlog` (idade ≫ limiar, `hasActiveMatrix: false`), linha de telemetria ainda publica a idade; ativando a matriz (UPDATE `active=true` + `publishedVersion=1`) → o tick seguinte warna **1** vez.
5. **TC-OBS-8** (E1 terminal, caminho no_executor): job `attempts = maxAttempts−1`, kind válido SEM executor registrado → 1 `tick()` → linha `job_terminal_failure` com `{ID, kind}`; job `FAILED` no banco.
6. **TC-OBS-8b** (discriminador retry × terminal, caminho catch): (a) job `attempts = maxAttempts−1` com executor que lança → **1** linha `job_terminal_failure` com `{ID, kind, attempts, error}`; (b) mesmo setup com `attempts` abaixo do limite → **0** linhas (`outcome === 'retry'`).
7. **TC-OBS-9** (retrocompat de shutdown): `createHealthServer({port: 0, ...})` → `close()` → nova conexão na mesma porta recusa (`ECONNREFUSED`) — o server não vaza; `test/integration/test-worker-lifecycle.js` re-rodado segue 0 FAIL.
8. **Mutação M-OBS-3** (gate; por edição em `loop.js`, hash conferido): trocar o call site do gate por `sensor.observe(tenantId, snapshot.oldestUnclassifiedAgeSeconds)` (ignorando `hasActiveMatrix`) → TC-OBS-6b DEVE falhar (warn sem matriz ativa); reverter + hash idêntico.
9. **Mutação M-OBS-4** (marcador terminal; por edição em `loop.js`, hash conferido): remover o call site (b) do `catch` → TC-OBS-8b DEVE falhar (0 linhas onde se espera 1); reverter + hash idêntico.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-OBS-" test/integration/test-worker-observability.js` → ≥7

**Runtime:**

- [ ] Comando: `node test/integration/test-worker-observability.js` → `N passed, 0 failed`, exit 0
- [ ] M-OBS-3 → exit 1 nomeando TC-OBS-6b; M-OBS-4 → exit 1 nomeando TC-OBS-8b; cada revert com hash idêntico + suíte verde

---

## ETAPA 8 — Docs na mesma janela: knobs, semântica do health, API + coleção (Complexidade: Baixa)

**Arquivos:** `docs/runtime/job-queue.md`, `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/requests/onboarding.http`

1. `job-queue.md` §2 (tabela `:34ss`): 3 linhas novas — `WORKER_TELEMETRY_INTERVAL_MS` (300000 = 5 min), `WORKER_BACKLOG_WARN_SECONDS` (1800), `WORKER_BACKLOG_WARN_COOLDOWN_SECONDS` (3600) — defaults **copiados do código**; anotar que o health server lê `PORT` (da plataforma). §3: semântica `ok`/`paused`/`stalled` com a régua `max(10×poll, 120 s)`, o gate de matriz ativa do warn e o marcador `job_terminal_failure` (token estável para alerta por log). *(O registro canônico `ENVIRONMENT_PARAMS.md` nasce em [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), que executa depois e medirá estas 3 envs + `PORT` — nada a criar aqui.)*
2. API `05_Autorizacao_e_Onboarding.md` §5: subseção `JobStatusSummary` — shape `{kind, status, total, lastChangeAt}`, papel Viewer, `@readonly`, exemplo de `$filter=status eq 'FAILED'`.
3. `onboarding.http`: request novo (após o 10b) — `GET {{base}}/JobStatusSummary?$filter=status eq 'FAILED'` com `TOKEN_VIEWER`.

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n "WORKER_TELEMETRY_INTERVAL_MS" docs/runtime/job-queue.md` → 1 · `grep -n "stalled" docs/runtime/job-queue.md` → ≥1 · `grep -n "JobStatusSummary" docs/api/05_Autorizacao_e_Onboarding.md docs/api/requests/onboarding.http` → ≥2
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 9 — Validação consolidada + cadeia no DEV (Complexidade: Média)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `node --check` nos 4 JS tocados/criados (`telemetry.js`, `health.js`, `loop.js`, `index.js`) → sem erros
- [ ] `npm test` → **baseline da ETAPA 0 + 3 suítes novas, 0 FAIL** · `npm run lint` → exit 0 · `npm run lint:docs` → exit 0
- [ ] `grep -nE "db\.run\((\x60|')" srv/worker/telemetry.js srv/worker/health.js` → **0** (P3) · `grep -rn "UPDATE(\|INSERT.into(\|DELETE.from(" srv/worker/telemetry.js srv/worker/health.js` → **0** (P5) · `grep -rn "sentinel/" srv/ test/` → 0 (P1)
- [ ] **Cadeia §5.2 do PLAN no DEV** (deploy/observação executados pelo agente — Protocolo item 7; `mbt build` + `cf deploy`; acesso SQL ao container do tenant pela receita do runbook §4 — script via `cf ssh mav-ctx-srv`, driver `hdb`, creds via service-manager):
  1. **Provocar falha terminal sem tocar produto**: INSERT de job `KIND='INGEST'` (enum válido, SEM executor — allowlist do registry), `MAXATTEMPTS=1`, `STATUS='QUEUED'`, `SCHEDULEDAT=CURRENT_TIMESTAMP` → `cf logs mav-ctx-worker --recent` → linha `job_terminal_failure` com `{ID, kind:'INGEST'}`;
  2. **SQL** — `SELECT STATUS, ATTEMPTS, LASTERROR FROM <schema>.MAV_CONTEXT_JOBS WHERE ID='<X>'` → `('FAILED', 1, 'no_executor_for_kind')`;
  3. **Agregado deployado** — descobrir a view (`SELECT VIEW_NAME FROM SYS.VIEWS WHERE VIEW_NAME LIKE '%JOBSTATUSSUMMARY%'`) e `SELECT * FROM <schema>.<view> WHERE STATUS='FAILED'` → linha `('INGEST','FAILED', total ≥ 1)`; o GET OData com papel Viewer fica registrado como conferência do operador pela shell (TC-OBS-1 já prova o handler);
  4. **Health** — SSH do worker volta desabilitado pós-deploy (runbook §3): `cf enable-ssh mav-ctx-worker && cf restart mav-ctx-worker`; `cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"` → `200 {"status":"ok", "cycle": <n>0, ...}` com `telemetry.tenants[...]`; `cf app mav-ctx-worker` mostra check `http` no `/health`;
  5. **Paused (P6)** — `cf set-env mav-ctx-worker WORKER_ENABLED false && cf restart mav-ctx-worker` → `curl /health` → `200 {"status":"paused"}` e **sem** crash-loop; reverter (`cf unset-env` + restart) → `200 ok`;
  6. **Telemetria + gate observado** — `cf logs mav-ctx-worker --recent` → linha `[worker] telemetry` com `oldestUnclassifiedAgeSeconds` alto, `hasActiveMatrix: false` e **nenhum** warn `unclassified_backlog` (o DEV sem matriz ativa é exatamente o cenário do gate — pausa ≠ atraso);
  7. **R1** — ≥30 min após o deploy: `cf events mav-ctx-worker` sem restart por health-check.
- [ ] Ambiente DEV genuinamente indisponível (sem login/credencial)? → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com os 3 campos (comandos acima, outputs esperados acima, bloqueador); o par **não** é arquivado com ela aberta.

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + [`PLAN_CTX_OBSERVABILIDADE_WORKER.md`](PLAN_CTX_OBSERVABILIDADE_WORKER.md).

Operações git NUNCA são etapa — o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Verificar por grep se alguma DT ativa é fechada por esta entrega: `grep -rniE "observab|health|telemetr|FAILED terminal|backlog" docs/debt/` — hoje **nenhuma** DT ativa cita estes gaps; nenhuma encontrada → registrar "nenhuma DT pré-existente fechada" no marco da RESOLVIDA (seção dedicada a este PROMPT, com contagens de teste).

### 10.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Resíduo declarado pelo PLAN que NÃO vira DT automaticamente: **R8** — a reciclagem dos `Findings` `NOTIFIED` órfãos de entrega esgotada segue **sem dono declarado** (a visibilidade foi entregue aqui; a decisão de abrir DT/frente é do operador — re-apresentar no RELATÓRIO FINAL). Registrar como DT **somente** o que a execução criar de novo e sem dono — nos dois registries no mesmo ato.

### 10.3 Nota de fecho + arquivamento (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` — o que a execução ensinou) + `Status: Executado`.
- [ ] `mv docs/work/PROMPT_CTX_OBSERVABILIDADE_WORKER.md docs/work/done/` e `mv docs/work/PLAN_CTX_OBSERVABILIDADE_WORKER.md docs/work/done/`.
- [ ] Links cruzados: `grep -rln "work/PROMPT_CTX_OBSERVABILIDADE_WORKER\|work/PLAN_CTX_OBSERVABILIDADE_WORKER" docs/ srv/ test/ | grep -v "/done/"` → corrigir cada hit (atenção: [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) e o R3 arquivado do OCP_MOTOR apontam para este par); links internos do par movido ganham nível conforme o lint apontar.
- [ ] DoD parcial? **NÃO mover** — nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 10

- [ ] Para cada DT nova (se houver): presente na PENDENTES (1×) e na CONSOLIDADA (≥1×)
- [ ] `ls docs/work/PROMPT_CTX_OBSERVABILIDADE_WORKER.md` → não existe; par presente em `docs/work/done/` (ou nota `parcial` com gatilho)
- [ ] `grep -rln "work/PROMPT_CTX_OBSERVABILIDADE_WORKER" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (RET integrada; âncoras; baseline) | Baixa | somente leitura |
| 1 | Projeção agregada `JobStatusSummary` (PLAN §2/§4.1) | Baixa | srv/service.cds |
| 2 | `telemetry.js` (coleta + gate + sensor) + TC-OBS-7 + M-OBS-1 | Média | srv/worker, test/lib |
| 3 | `health.js` (ok/paused/stalled) + TC-OBS-3/4/5 + M-OBS-2 | Média | srv/worker, test/lib |
| 4 | `loop.js`: marcador terminal + durações + `telemetryTick` | Média | srv/worker/loop.js |
| 5 | `index.js`: knobs + estado + timer + wiring do health | Média | srv/worker/index.js |
| 6 | `mta.yaml`: health-check `http` | Baixa | mta.yaml |
| 7 | Integração TC-OBS-1/2/6/6b/8/8b/9 + M-OBS-3/4 | Alta | test/integration |
| 8 | Docs: knobs §2 + semântica §3 + API §5 + coleção | Baixa | docs |
| 9 | Validação consolidada + cadeia §5.2 no DEV | Média | somente execução |
| 10 | Sync de registries + nota de fecho + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. As frentes 1, (2,3) e 6 são independentes entre si; 4 depende de 2 (require de `telemetry`), 5 depende de 3 e 4; **4→7 é par de janela curta** (o marcador/gate só ganham teste discriminador na 7); 8 pode correr em paralelo a 7.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0 | 0 | Info | Baseline medido antes da primeira edição: **31 suítes, 31 pass, 0 fail, 0 skip**; `npm run lint` exit 0 (6 warnings pré-existentes); HEAD `e0c2ac8` | Referência para atribuir regressão | — |
| F1 | 2 | Média | O snippet do PLAN §4.2 usa `lastWarnAt.get(tenantId) ?? 0` como sentinela de "nunca warnou" — o que na prática significa "warnou no epoch 0". Sempre que `now()` for menor que a janela de cooldown, `t - 0 < cooldownSeconds*1000` e o **primeiro** warn é engolido. TC-OBS-7a/7b/7c falharam de saída com relógio injetado | Em produção o defeito é invisível (`Date.now()` ≫ janela), mas o sensor fica indefensável em teste e a semântica "nunca warnou" ficaria dependendo da magnitude do relógio — qualquer relógio monotônico/injetado (o que o próprio PLAN prescreve para o teste) reintroduz o silêncio | Trocado por `lastWarnAt.has(tenantId) && t - lastWarnAt.get(tenantId) < …` (`srv/worker/telemetry.js:69`), com comentário explicando por que a sentinela numérica não serve. TC-OBS-7a passou a exercitar deliberadamente relógio abaixo da janela (start `1_000_000` ms) |
| F2 | 7 | Média | O PROMPT (ETAPA 4) e o PLAN §4.3 prescreviam `attempts: job.attempts + 1` no marcador terminal. **Contrato medido:** `queue.claim` já devolve o valor incrementado (`srv/lib/job-queue.js:226` — `attempts: Number(candidate.attempts) + 1`), então `job.attempts` **é** a tentativa em curso. TC-OBS-8b pegou (`attempts: 2` onde a linha do banco diz 1) | O log de falha terminal reportaria uma tentativa a mais que a linha de `Jobs` que o operador consulta ao lado — divergência entre as duas fontes de verdade no exato momento do diagnóstico | `attempts: job.attempts` nos dois call sites (`srv/worker/loop.js:111` e `:172`), com comentário fixando o contrato do claim. TC-OBS-8b assere o trio `{ID, kind, attempts}` contra o valor real |
| F3 | 7 | Média | `server.close()` sozinho **só resolve quando toda conexão viva termina** — e o cliente do `/health` é o health-check da plataforma, que usa keep-alive. TC-OBS-9 provou o cenário: com 1 conexão keep-alive aberta, o `close()` original não retornava | O `await health.close()` do `shutdown` (`index.js`) ficaria pendurado até o CF matar o processo por timeout — os jobs já teriam sido devolvidos, mas o encerramento limpo viraria SIGKILL, e cada restart pagaria o atraso | `close()` passou a chamar `server.closeAllConnections?.()` junto do `close(r)` (`srv/worker/health.js:53-62`); seguro porque quem fala com o endpoint só lê status. TC-OBS-9 assere o fecho em ≤3 s **com** conexão keep-alive aberta, além da porta liberada (`ECONNREFUSED` com `agent:false` — com o agente global, o pool devolveria `ECONNRESET` e o caso mediria o cliente, não o servidor) |
| F4 | 9 | Info | O `cf deploy` falhou no `mav-ctx-db-platform-deployer` e no hook `upgrade-all` do sidecar com `HANA Database instance is stopped` — o **free-tier para automaticamente à noite** (falha às 01:01 local / 04:01 UTC), comportamento documentado no [RUNBOOK_DEV_HANA_FREE](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §1. O `mav-ctx-srv` subiu (staging não toca o banco); o worker nem chegou a ser deployado (`deployed-after: mav-ctx-mtx`) | DEV ficou momentaneamente com versões mistas (srv novo, containers de tenant sem o modelo novo, worker velho) e a cadeia §5.2 não tinha como rodar | Instância religada com `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'` (procedimento de rotina do runbook, reversível, free tier) e a operação MTA retomada com `cf deploy -i <id> -a retry`. **Lição para o PROMPT/PLAN:** validação runtime agendada fora do horário comercial precisa checar o estado do banco ANTES do `mbt build` — o custo aqui foi um ciclo de deploy inteiro |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

Seção de diagnóstico pós-deploy — NÃO é executada durante a entrega original; consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (worker + semântica de restart do health-check + estado do loop).

### Resumo de mudanças (factual)

- Projeção agregada `@readonly` `JobStatusSummary` (kind+status+total+lastChangeAt) no MainService.
- Helper `logTerminalFailure` em `loop.js` com 3 call sites (no_executor terminal, catch terminal, reaper agregado); `durationMs` nos fechos.
- `telemetryTick` por tenant: `collect` (CQL agregado + idade de backlog + `hasActiveMatrix`) → sensor com cooldown; warn `unclassified_backlog` gated por matriz ativa.
- Servidor `node:http` `/health` (ok/paused/stalled; régua `max(10×poll, 120 s)`); `mta.yaml` do worker: `health-check-type: http`.
- Fila (`job-queue.js`), schema de tabelas e telas: zero mudança.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Endpoint | `GET /health` (worker, porta do container) | `200 ok` com loop rodando; `200 paused` sob kill-switch; `503 stalled` só com loop parado | `cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"` |
| View | `JobStatusSummary` (container do tenant) | linhas kind+status com totais coerentes com `MAV_CONTEXT_JOBS` | `SELECT * FROM <schema>.<view JOBSTATUSSUMMARY>` × `SELECT KIND, STATUS, COUNT(*) FROM <schema>.MAV_CONTEXT_JOBS GROUP BY KIND, STATUS` |
| Log | marcador `job_terminal_failure` | presente em TODO esgotamento (execução e reaper), ausente em retry | `cf logs mav-ctx-worker --recent \| grep job_terminal_failure` |
| Log | linha `[worker] telemetry` | 1 por tenant por tick de 5 min, com `hasActiveMatrix` e `tickDurationMs` | `cf logs mav-ctx-worker --recent \| grep "\[worker\] telemetry"` |
| Estado | `state.lastTickAt` em `finally` | tenant quebrado NÃO derruba o health (tick falho ainda atualiza) | TC-OBS + inspeção `srv/worker/index.js` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| — (nenhuma externa) | `queue.fail(...)` interno | `{outcome: 'retry'\|'failed'}` ou `false` (posse perdida) | `srv/lib/job-queue.js` (medido em `loop.js:71-77`/`:117-128`) |
| — (plataforma) | CF health-check `http` | 503 persistente ⇒ restart do app; 200 mantém | `mta.yaml` módulo worker + doc CF |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Worker em crash-loop pós-deploy | régua de stall apertada demais ou health server não sobe antes do primeiro check (`index.js` wiring) — R1 |
| `/health` sempre `stalled` com loop saudável | `state.lastTickAt` não atualiza em `finally` (movido para o caminho de sucesso) |
| `cycle: 0` perpétuo no `/health` | contador não migrado para `state.cycle` (`index.js:78/:84/:87`) |
| warn `unclassified_backlog` a cada janela em tenant recém-assinado | gate de matriz ativa removido/ignorado (`loop.js`, call site do observe) — TC-OBS-6b deveria ter pego |
| Nenhuma linha `[worker] telemetry` nos logs | `telemetryTick` fora do `return` de `createLoop` ou timer não agendado (`setInterval(runTelemetry` ausente) |
| `job_terminal_failure` em retry (attempts < max) | condição `outcome === 'failed'` trocada/removida no call site — TC-OBS-8b |

### Comandos de smoke profundo

```bash
# 1) Health + estado (SSH precisa estar habilitado no worker)
cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"
# 2) Fila agregada × verdade bruta (receita runbook §4 — script hdb via cf ssh mav-ctx-srv)
SELECT * FROM <schema>.<view JOBSTATUSSUMMARY>;
SELECT KIND, STATUS, COUNT(*) FROM <schema>.MAV_CONTEXT_JOBS GROUP BY KIND, STATUS;
# 3) Marcadores na janela recente
cf logs mav-ctx-worker --recent | grep -E "job_terminal_failure|unclassified_backlog|\[worker\] telemetry"
# 4) Restarts indevidos (R1)
cf events mav-ctx-worker
```

### Cobertura runtime conhecida

- **Suíte default:** `test-worker-telemetry` (TC-OBS-7 — cooldown/gate por tenant), `test-worker-health` (TC-OBS-3/4/5 — régua e paused), `test-worker-observability` (TC-OBS-1/2/6/6b/8/8b/9 — view, gate, marcador, shutdown), `test-worker-lifecycle` (fila inalterada) — tudo node/sqlite, sem BTP.
- **Smoke manual obrigatório:** cadeia §5.2 elos 1–7 da ETAPA 9 (marcador provocado com job INGEST, view no container, `/health` ok/paused, gate observado com o tenant sem matriz ativa, ≥30 min sem restart) — só existem contra o DEV.
