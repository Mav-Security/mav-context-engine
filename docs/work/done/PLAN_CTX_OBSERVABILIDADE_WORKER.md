# PLAN — Observabilidade do worker: visibilidade de FAILED, health real e telemetria mínima

**TL;DR:** Dar ao worker da fila única (F3) os três sentidos que o health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/` — fora do repositório, docs 03 e 06 — "Candidato a PLAN E") apontou como ausentes: **(E1)** job `FAILED` terminal visível por projeção agregada `JobStatusSummary` + marcador estruturado de log, sem DLQ; **(E2)** endpoint HTTP `/health` que distingue *processo vivo* de *loop vivo* (hoje o CF só checa o processo); **(E3)** telemetria por log estruturado — jobs por status, duração de tick/job e a métrica-chave **idade do evento mais antigo não classificado**, com sensor de warn sob cooldown (molde conceitual: `sentinel srv/lib/usage-recorder.js`). Resultado observável: `GET /main/JobStatusSummary` agrega a fila, `curl /health` responde 200/503 conforme o loop, e `cf logs` carrega `job_terminal_failure`/`unclassified_backlog`.
**Status:** Executado *(aprovado pelo operador em 2026-08-15, após revisão pós-onda com atualizações aplicadas na mesma data: gate de matriz ativa no E3 — motivado pela medição de 2026-08-14 no DEV —, herança do R3 do OCP_MOTOR declarada no E1/R8, R2 e checklist atualizados, âncoras de linha re-medidas)*
**Dependências:** F3 executada ([done/PLAN_CTX_JOB_ORCHESTRATION.md](../done/PLAN_CTX_JOB_ORCHESTRATION.md)) · F4/F5 executadas (a métrica E3 lê o predicado do classificador) · ADRs [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única), [0014](../../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) (container por tenant), [0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (porta de runtime).
**Ordem na onda:** pré-condição **satisfeita** — [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) executou em 2026-08-14 (as duas frentes editam `srv/worker/loop.js`; as âncoras de linha deste PLAN foram **re-medidas em 2026-08-15** contra o HEAD pós-onda — as de `db/schema.cds` continuam nominais). Executar **antes** de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), que mede o estado final e registra as 3 envs novas + `PORT`.
**Escopo:** Service (1 projeção agregada) | Worker (`srv/worker/`) | MTA | Testes | Docs (runtime + API). **Sem** schema change de tabela, **sem** DLQ, **sem** watchdog de silêncio (F4c), **sem** UI.

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-15 (nota de fecho)
>
> **Entregue e provado:** os três sentidos que faltavam ao worker. `JobStatusSummary` (`@readonly`, `Viewer`) agrega a fila por `kind`+`status`; `job_terminal_failure` marca TODO esgotamento de tentativas (2 caminhos de execução + agregado no reaper) e **não** marca retry; `GET /health` em `node:http` responde `ok`/`paused`/`stalled` pela régua `max(10×poll, 120 s)` e o `mta.yaml` do worker passou a `health-check-type: http`; a telemetria publica 1 linha por tenant a cada 5 min com o agregado da fila, a idade do backlog e a duração da coleta. Suíte **34/34 pass** (baseline 31), 4 mutações discriminadoras com revert por hash, e a cadeia §5.2 observada no DEV em 7 elos — incluindo o `Application "mav-ctx-worker" started` do próprio deploy, que com health-check `http` só acontece se o endpoint responder.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O gate de matriz ativa (acrescentado na revisão de 2026-08-15) era a decisão certa, e o DEV provou no primeiro tick.** A linha real saiu com `oldestUnclassifiedAgeSeconds: 299390` (3,5 dias), `hasActiveMatrix: false` e **zero** warns. Sem o gate, este tenant — e todo assinante novo — geraria um alarme por janela de cooldown, para sempre. **Regra que fica:** métrica de atraso precisa saber distinguir "parado de propósito" de "atrasado"; o predicado que já decide a pausa é a fonte certa do gate.
> 2. **Os snippets do §4.2/§4.3 tinham dois defeitos que só teste com relógio e banco revelam.** A sentinela `?? 0` do cooldown significa "warnou no epoch 0" e engolia o primeiro warn sob qualquer relógio injetado; e `attempts: job.attempts + 1` superestimava, porque `claim` já devolve o valor incrementado (`job-queue.js:226`) — o log divergiria da linha do banco que o operador lê ao lado. **Regra que fica:** PLAN que prescreve código também prescreve defeito; o teste discriminador é quem separa.
> 3. **`server.close()` não é fecho.** Com conexão keep-alive viva — e o cliente do `/health` é justamente o health-check da plataforma —, o `close()` não resolve e o `shutdown` fica preso até o CF matar o processo. `closeAllConnections()` fechou o buraco. **Regra que fica:** todo recurso que o shutdown aguarda precisa de um caso que prove que ele TERMINA, não só que foi chamado.
> 4. **O §3.2 acertou em fixar a régua no PLAN, e o R1 foi refutado pela realidade.** Nenhuma recalibração foi necessária, o kill-switch respondeu `200 paused` com o loop parado (`cf restart` OK — pausa não vira crash-loop) e a observação chegou a **9 h 14 min contínuas** (`uptimeSeconds: 33251`, `cycle: 6650`, zero eventos após o último restart deliberado) — **atravessando a parada noturna automática do HANA**. Um banco indisponível por horas não derrubou o worker, que é precisamente o que `lastTickAt` em `finally` existe para garantir: o health mede o LOOP, não o sucesso do trabalho.
> 5. **O free-tier do HANA para à noite e isso custa um ciclo de deploy inteiro.** O `cf deploy` das 01:00 falhou no deployer de plataforma e no `upgrade-all` com `HANA Database instance is stopped`; foi preciso religar a instância e usar `cf deploy -a retry`. **Regra que fica:** validação runtime fora do horário comercial confere o estado do banco ANTES do `mbt build`.


**Arquivos afetados:**
- `srv/service.cds` — projeção agregada `JobStatusSummary` **NOVA** (E1)
- `srv/worker/telemetry.js` — **NOVO**: coleta CQL (jobs por status, idade do backlog, gate de matriz ativa) + sensor de warn com cooldown (E3)
- `srv/worker/health.js` — **NOVO**: servidor HTTP mínimo (`node:http`) com semântica ok/paused/stalled (E2)
- `srv/worker/loop.js` — durações, marcador `job_terminal_failure`, `telemetryTick()` (E1/E3)
- `srv/worker/index.js` — estado de saúde, timer de telemetria, wiring do health server no boot/shutdown (E2/E3)
- `mta.yaml` — worker: `health-check-type: process` → `http` com endpoint (E2)
- `test/lib/test-worker-telemetry.js`, `test/lib/test-worker-health.js`, `test/integration/test-worker-observability.js` — **NOVOS**
- `docs/runtime/job-queue.md` §2/§3 — knobs novos e semântica do health; `docs/api/05_Autorizacao_e_Onboarding.md` §5 + `docs/api/requests/onboarding.http` — `JobStatusSummary`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER.md](../PLAN_CTX_MASTER.md) §1.5/P1). O `usage-recorder.js` do Sentinel entra como **molde conceitual** (cooldown de 1 warn por chave/período), não como código: o dele é SQL PostgreSQL com marcador persistido — anti-catálogo §1.5 | Nenhuma linha copiada; grep de import cross-repo continua 0; o cooldown daqui é em memória (§3.3) |
| P2 | **Invariante 11 (`AGENTS.md`): nada sem consumidor entra ativo.** `JobStatusSummary` nasce com consumidor: TC-OBS-1/2 + doc de API na mesma janela. O **badge/contador na UI** é consumidor visual futuro — item de PLAN do shell, registrado (R6), **não** implementado aqui | Nenhum campo/entidade `PENDENTE-CONSUMIDOR` novo; este PLAN não infla para o frontend |
| P3 | **SQL nativo restrito aos 2 pontos únicos da F3** (`job-queue.js`, `platform-reader.js`) | Telemetria e health usam **só CQL** (`SELECT.from` com agregação); checklist tem o grep que o prova |
| P4 | **O watchdog de silêncio é da F4c** ([../ROTEIRO_IMPLEMENTACAO.md](../../ROTEIRO_IMPLEMENTACAO.md):188-200) — este PLAN entrega a **métrica** que o alimentará (idade do backlog de classificação), nunca o finding sintético nem política nova de fonte | E3 é preparação declarada: nenhum evento canônico de silêncio, nenhuma escrita em `Events`/`Findings` |
| P5 | **A mecânica da fila é intocável**: `srv/lib/job-queue.js` não muda; observabilidade **lê e loga**, nunca escreve em `Jobs` | Zero caminho novo de escrita → sem tabela de corrida (§3.4); mutações da F3 continuam válidas |
| P6 | **Kill-switch preservado**: `WORKER_ENABLED=false` mantém o processo vivo (contrato do [../runtime/job-queue.md](../../runtime/job-queue.md) §2) | O `/health` responde **200 `paused`** quando desabilitado — pausa deliberada nunca vira restart do CF |
| P7 | **ADR-0029 (multitenant-only)**: nenhuma conexão outbound nova | O health server é inbound, sem rota externa (`no-route: true` permanece); telemetria roda dentro dos containers por tenant já ligados |

---

## 1. Contexto

### 1.1 Estado atual

- **Falha terminal é muda:** job que esgota `maxAttempts` vira `FAILED` com `lastError` (campo `lastError` de `entity Jobs`, `db/schema.cds`), visível **por linha** na projeção `JobRuns` (`srv/service.cds:168-170`); o caminho de falha do loop loga string informal (`srv/worker/loop.js:113-127`) sem marcador estável nem distinção retry×terminal. Nenhuma agregação, nenhum contador, ninguém avisado — diagnóstico doc 03: "Sem DLQ nem alarme".
- **Health de mentira:** `WORKER_ENABLED=false` mantém o processo vivo "para o health-check" (`srv/worker/index.js:71`), mas o check é `health-check-type: process` (`mta.yaml:86`) e **nenhum endpoint existe** — loop pendurado (event loop bloqueado, timer starvation, hang assíncrono) passa no check para sempre. A lição está paga no Sentinel: suíte verde não pega hang assíncrono.
- **Telemetria inexistente:** o único pulso é o heartbeat de 1 linha formatada a cada 60 ciclos (`srv/worker/index.js:85-89`) — sem jobs por status, sem duração, sem lag de classificação (doc 03, "Ausências notáveis": health endpoint, métricas/telemetria, DLQ/alarme).
- **O predicado que a métrica E3 reusa já existe:** classificação pendente = `classifiedAt IS NULL` (campo `classifiedAt` de `entity Events`, `db/schema.cds`; consumidor em `srv/lib/classifier.js:314`). E o classificador **ADIA deliberadamente** quando o tenant não tem matriz ativa e publicada (`hasAnyActiveMatrix`, exportado em `classifier.js:403`; estado chamado de "TRANSITÓRIO do onboarding" no bloco `:267-271`) — **medido no DEV em 2026-08-14**: 427 eventos com `classifiedAt IS NULL` desde 11/08 porque nenhuma matriz está ativa; backlog sem matriz ativa é pausa, não atraso.
- O worker carrega o modelo CSN no boot (`srv/worker/index.js:48`) — CQL com aliases quotados funciona nos dois motores (pitfall §3.1 coberto).

### 1.2 Problema

O worker é o coração do produto — toda ingestão, classificação e entrega passa pela fila — e é a peça com **menor visibilidade** do sistema: (a) credencial expirada numa fonte produz `FAILED` que só aparece se alguém abrir `JobRuns` e filtrar; (b) processo vivo ≠ loop vivo — o modo de falha mais provável do worker (hang) é exatamente o que o check atual não vê; (c) não existe métrica que diga "a classificação parou" antes de o cliente perceber digest vazio. Os três gaps são o "Candidato a PLAN E" do health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/06`, itens E1–E3).

### 1.3 Objetivo (verificável)

1. **E1:** `GET /main/JobStatusSummary` (papel `Viewer`) → linhas `{kind, status, total, lastChangeAt}`; com 2 jobs `FAILED` semeados, a linha `('SCAN','FAILED')` mostra `total=2`. Job esgotado gera **1** linha de log com marcador `job_terminal_failure` e `{ID, kind, attempts, error}` **nos caminhos de execução**; no reaper, a mesma linha sai **agregada** como `{tenant, count}` — `reap()` devolve contagens e a lib não muda (P5, §4.3). **Herança declarada (2026-08-15):** o R3 de [PLAN_CTX_OCP_MOTOR](../done/PLAN_CTX_OCP_MOTOR.md) aponta para cá a *visibilidade* da classe "entrega falha" — job `DIGEST` que esgota tentativas é exatamente uma linha `('DIGEST','FAILED')` neste agregado + o marcador terminal, então a herança é coberta pelo mecanismo do E1 sem item novo; a **reciclagem** dos `Findings` `NOTIFIED` órfãos segue fora deste PLAN (P5: observabilidade não escreve) e **sem dono declarado** (R8).
2. **E2:** `curl localhost:<PORT>/health` → `200 {"status":"ok", "lastTickAgeMs":<n>}` com o loop rodando; com `lastTickAt` mais velho que o limiar de stall → `503 {"status":"stalled"}`; com `WORKER_ENABLED=false` → `200 {"status":"paused"}`. `cf app mav-ctx-worker` mostra health-check `http` no endpoint `/health`.
3. **E3:** a cada tick de telemetria, 1 linha estruturada por tenant com `{jobs: [{kind,status,total}], oldestUnclassifiedAgeSeconds, hasActiveMatrix, tickDurationMs}`; evento não classificado além do limiar **com ≥1 matriz ativa e publicada no tenant** → **exatamente 1** warn `unclassified_backlog` por tenant por janela de cooldown. Sem matriz ativa, o warn **nunca** dispara (§3.3 — pausa deliberada do onboarding, espelho do `paused` do P6): a linha de telemetria continua publicando a idade crua + `hasActiveMatrix: false`.
4. **Baseline vigente de suítes + 3 suítes novas, 0 FAIL** (sem regressão vs baseline — a contagem absoluta não é fixada aqui porque outras frentes da mesma onda também acrescentam suítes); nenhuma escrita nova em `Jobs` (P5).

---

## 2. Modelo de dados

**Sem schema change.** Nenhuma tabela ou coluna nova em `db/schema.cds`; a única adição de modelo é uma **projeção agregada de leitura** no service (view aditiva, sem persistência própria — chega aos containers de tenant pelo upgrade normal do modelo):

```cds
/**
 * Agregado da fila por kind+status (PLAN E1). É o contador que a UI do shell
 * (badge — item de PLAN futuro, ver R6) e o monitoramento leem sem varrer
 * JobRuns linha a linha.
 * Só leitura: quem move status é a mecânica da fila (ADR-0016).
 */
@readonly
@(restrict: [{ grant: 'READ', to: 'Viewer' }])
entity JobStatusSummary as select from db.Jobs {
  key kind,
  key status,
  count(ID)       as total        : Integer,
  max(modifiedAt) as lastChangeAt : Timestamp
} group by kind, status;
```

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Jobs` | **Existente** | `db/schema.cds` → `entity Jobs` (âncora nominal: [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) insere `RETENTION` no enum `JobKind` acima e desloca as linhas) |
| `Events` (`classifiedAt`) | **Existente** | `db/schema.cds` → `entity Events`, campo `classifiedAt` (âncora nominal, mesma razão) |
| `JobRuns` | **Existente** | `srv/service.cds:170` |
| `JobStatusSummary` | **NOVA (criada neste PLAN)** | `srv/service.cds` (destino: após `JobRuns`) |
| `telemetry.js`, `health.js` | **NOVOS (criados neste PLAN)** | `srv/worker/` |

---

## 3. Arquitetura — decisões

**Sem ADR novo** — nenhuma decisão estrutural nova: a fila única já é o [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md), o isolamento por container é o [ADR-0014](../../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) e a ausência de outbound novo é o [ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (P7). O item que mais se aproximaria de estrutural — a troca de `health-check-type: process` → `http` no worker (§3.2) — é **mudança de parâmetro de plataforma**, não de arquitetura: nenhuma rota externa nasce (`no-route: true` permanece), nenhum contrato muda e o rollback é 1 linha de `mta.yaml`. A régua de stall fica fixada no §3.2 e replicada no código, não num ADR.

### 3.1 E1 — como o `FAILED` terminal fica visível (decisão central)

| Critério | **A — projeção agregada + marcador de log (escolhida)** | B — notificação interna via pipeline digest | C — DLQ (tabela separada) |
|---|---|---|---|
| Acoplamento | Zero: view de leitura + log; fila intocada (P5) | Alto: digest é canal de **produto** por matriz; falha de fila é sinal de **operação** — misturaria públicos | Médio: segunda tabela espelhando `Jobs` |
| Auto-referência | Log/health sobrevivem à fila morta | **O digest roda como job da própria fila** — worker travado nunca entregaria o alerta sobre si mesmo | ok |
| Informação nova | `total` por kind+status + marcador estável para alerta por log | nenhuma (mesmo `lastError`) | nenhuma — `FAILED` já persiste com `lastError` na própria linha |
| Custo/resíduo | ~15 linhas CDS + helper de log | template, destinatário e supressão novos | retenção e consumidor novos sem F6b existir |

**B rejeitada** — canal de produto não reporta a morte do próprio transportador; **C rejeitada** — DLQ sem informação nova é cópia de `Jobs` com dívida de retenção (o diagnóstico doc 06 recomenda explicitamente "começar por visibilidade, sem DLQ"). **A escolhida:** invariante que a protege — a view é `@readonly`+`Viewer` e o marcador `job_terminal_failure` vive num helper único de `loop.js` chamado nos 3 caminhos terminais (§4.3), verificável por grep.

### 3.2 E2 — health-check de verdade: `http` com semântica de stall

| Critério | **A — `health-check-type: http` + `/health` (escolhida)** | B — manter `process` + endpoint só informativo |
|---|---|---|
| Loop pendurado | CF vê 503 e **reinicia** — auto-cura do modo de falha real | processo segue "saudável" para sempre; endpoint só ajuda quem lembrar de olhar |
| Pausa deliberada | `paused` → 200 (P6): kill-switch nunca vira crash-loop | idem |
| Risco de restart indevido | Mitigado por limiar generoso (R1) | zero, mas mantém o gap que motivou o PLAN |

**B rejeitada** — mantém exatamente o gap diagnosticado. **A escolhida**, com a régua fixada aqui (não no PROMPT): **healthy ⇔ `!enabled` (paused) OU `now − lastTickAt ≤ max(10 × pollIntervalMs, 120 s)`** — com poll default de 5 s, stall dispara após **2 min** sem tick. `lastTickAt` atualiza em `finally` do tick: mede **o loop**, não o sucesso do trabalho (tenant quebrado não derruba o worker — já é o contrato de `tick()`). Servidor em `node:http` (zero framework; subir o express só para 1 rota seria dependência sem função). `no-route: true` permanece: o health-check do CF fala com a porta do container sem rota externa. Payload **sem conteúdo sensível**: contagens, idades e config — `lastError` e payloads nunca entram (R5).

### 3.3 E3 — fonte da métrica de backlog e forma do cooldown

**Idade do backlog** = `now − min(occurredAt)` dos `Events` com `classifiedAt IS NULL` — o mesmo predicado idempotente do classificador (`classifier.js:314`). **Gate de matriz ativa (revisão 2026-08-15):** o warn só considera o backlog quando `hasAnyActiveMatrix(db, cds)` (`srv/lib/classifier.js:101`, **já exportado** em `:403`) — o MESMO predicado com que o classificador decide ADIAR. Backlog sem matriz ativa é pausa deliberada do onboarding, não atraso (o comentário `classifier.js:267-271` chama de "estado TRANSITÓRIO"); o sensor recebe idade `null` nesse caso, limpa o estado e não warna — matriz ativada depois com backlog acima do limiar warna no tick seguinte. A linha de telemetria publica a idade crua + `hasActiveMatrix` nos dois casos (a F4c vai querer o valor mesmo pausado). **Alternativa rejeitada em 1 frase:** warnar sem olhar matriz ativa transformaria cada tenant recém-assinado em alarme perpétuo — falso por construção, **medido no DEV em 2026-08-14** (427 eventos ADIADOS por ausência de matriz ativa, e o warn dispararia a cada janela de cooldown para sempre). **Opção rejeitada em 1 frase:** adicionar `createdAt` a `Events` (que é `cuid` sem `managed`) daria idade de *ingestão* exata, mas é schema change cujo único consumidor seria esta telemetria — invariante 11; a F4c decide se precisa dela ao definir "última ingestão efetiva". Consequência aceita e documentada: backfill de eventos antigos infla o valor momentaneamente (R3) — o sinal operacional é **persistência/crescimento**, não o valor absoluto.

**Cooldown do warn** (molde `sentinel srv/lib/usage-recorder.js`, que persiste `guardrailwarnedat` por período): aqui **em memória**, `Map(tenantId → lastWarnAt)`, 1 warn por tenant por janela. **Persistir rejeitado em 1 frase:** exigiria coluna/tabela sem outro consumidor (invariante 11) e o worker é `instances: 1` (`mta.yaml:82`) — o único custo é 1 warn duplicado pós-restart, inócuo (R4). Recuperou (idade < limiar) → estado limpo → novo estouro warna imediatamente.

**Cadência:** timer próprio `WORKER_TELEMETRY_INTERVAL_MS` (default **300 000 ms** = 5 min), no padrão dos timers existentes (poll/reaper/policy — `index.js:109-111`). Custo: 2 queries agregadas × tenant × 5 min (R2).

### 3.4 Sem tabela de corrida — declaração

Nenhum caminho novo **escreve** em linhas que caminho existente alcança: telemetria e health são somente leitura + log (P5); a única escrita nova do PLAN é em `stdout`. (§3.9 do PLAN_GUIDE não se aplica.)

### 3.5 Diagrama (ASCII)

```
mav-ctx-worker (instances 1, no-route)
  ├─ poll 5s ──── tick() ─────────────► lastTickAt (finally)      ┐
  ├─ reaper 60s ─ reapTick() ────────► lastReapAt                 │ estado
  ├─ telemetria 5min ─ telemetryTick():                           │ em
  │     por tenant: collect(db) ─ CQL ─► {jobs/status, backlog}   │ memória
  │                 sensor.observe() ──► warn unclassified_backlog│
  │                 log estruturado por tenant                    ┘
  └─ node:http :$PORT  GET /health ◄─── getState()
        200 ok | 200 paused (P6) | 503 stalled (>max(10×poll,120s))
        ▲ CF health-check http (mta) — 503 persistente ⇒ restart
  terminal: runJob/reapTick ─► log job_terminal_failure ─► cf logs / alerta
  OData:   /main/JobStatusSummary (Viewer) ◄─ agregado kind+status
```

---

## 4. Implementação

### 4.1 `srv/service.cds` — projeção agregada (E1)

Inserir o bloco CDS do §2 imediatamente após `JobRuns` (`srv/service.cds:170`), com o comentário de propósito incluído.

### 4.2 `srv/worker/telemetry.js` — coleta + sensor (NOVO, E3)

```js
'use strict';
// telemetry.js — leitura agregada da fila e do backlog de classificação (PLAN E3).
// Só CQL (P3): SQL cru continua restrito a job-queue.js/platform-reader.js.
// A métrica de backlog reusa o predicado do classificador (classifiedAt IS NULL)
// e é PREPARAÇÃO da F4c (watchdog) — nenhum finding sintético nasce aqui (P4).
const cds = require('@sap/cds');
// O gate reusa o MESMO predicado com que o classificador decide adiar (§3.3):
// backlog sem matriz ativa é pausa de onboarding, nunca warn.
const { hasAnyActiveMatrix } = require('../lib/classifier');
const JOBS = 'mav.context.Jobs';
const EVENTS = 'mav.context.Events';

/**
 * Snapshot por tenant: jobs por kind+status, idade (s) do evento mais antigo
 * não classificado e se existe matriz ativa+publicada (gate do warn — §3.3).
 */
async function collect(db, { now = Date.now() } = {}) {
  const { SELECT } = cds.ql;
  const jobs = await db.run(
    SELECT.from(JOBS).columns('kind', 'status', 'count(ID) as total').groupBy('kind', 'status')
  ) || [];
  const row = await db.run(
    SELECT.one.from(EVENTS).columns('min(occurredAt) as oldest').where({ classifiedAt: null })
  );
  // Leitura defensiva de caixa (lição F10/pitfall §3.1): alias quotado pelo CQL
  // com modelo carregado, mas o custo da guarda é zero e o do defeito foi um dia.
  const oldest = row?.oldest ?? row?.OLDEST ?? null;
  const oldestUnclassifiedAgeSeconds =
    oldest ? Math.max(0, Math.round((now - Date.parse(oldest)) / 1000)) : null;
  const hasActiveMatrix = await hasAnyActiveMatrix(db, cds);
  return { jobs, oldestUnclassifiedAgeSeconds, hasActiveMatrix };
}

/**
 * Sensor de backlog com cooldown de warn (molde conceitual: usage-recorder do
 * Sentinel — lá persistido por período; aqui em memória, instances:1 — §3.3).
 * Retorna true quando warnou (contrato do TC-OBS-7).
 */
function makeBacklogSensor({ warnSeconds = 1800, cooldownSeconds = 3600, logger = console, now = Date.now } = {}) {
  const lastWarnAt = new Map();   // tenantId → epoch ms do último warn
  return {
    observe(tenantId, ageSeconds) {
      if (ageSeconds == null || ageSeconds < warnSeconds) { lastWarnAt.delete(tenantId); return false; }
      const t = now();
      if (t - (lastWarnAt.get(tenantId) ?? 0) < cooldownSeconds * 1000) return false;
      lastWarnAt.set(tenantId, t);
      logger.warn('[worker] unclassified_backlog', { tenant: tenantId, ageSeconds, warnSeconds });
      return true;
    },
  };
}

module.exports = { collect, makeBacklogSensor };
```

### 4.3 `srv/worker/loop.js` — durações, marcador terminal, `telemetryTick` (E1/E3)

1. **Marcador terminal (helper único + 3 call sites):**

```js
// NOVO (junto aos helpers do topo) — marcador ESTÁVEL para alerta por log (E1):
// grep/alerta casam com 'job_terminal_failure'; mudar o token é breaking de operação.
function logTerminalFailure(logger, fields) { logger.warn('[worker] job_terminal_failure', fields); }
```

Call sites: (a) caminho `no_executor_for_kind` quando `r.outcome === 'failed'` (hoje `loop.js:71-77` devolve sem distinguir); (b) caminho `catch` quando `r.outcome === 'failed'` (hoje `loop.js:127` loga a mesma string para retry e terminal); (c) `reapTick` quando `r.failed > 0` — agregado `{tenant, count}`, pois `reap()` devolve contagens e a lib não muda (P5).

2. **Durações:** `runJob` mede `Date.now()` em volta da execução e inclui `durationMs` no log de fecho (completed e failed); `tick()` ganha `summary.durationMs` (medido do início ao fim do ciclo).

3. **`telemetryTick()` (NOVA, no padrão de `reapTick` — `loop.js:165-181`):** cria o sensor uma vez em `createLoop` (`telemetry.makeBacklogSensor({ warnSeconds: cfg.backlogWarnSeconds, cooldownSeconds: cfg.backlogWarnCooldownSeconds, logger })`); por tenant ativo: `withTenant → telemetry.collect(db)` → **gate do §3.3**: `sensor.observe(tenantId, snapshot.hasActiveMatrix ? snapshot.oldestUnclassifiedAgeSeconds : null)` (sem matriz ativa a idade vira `null` — o sensor limpa o estado e nunca warna) → **mede `Date.now()` em volta do `collect`** e loga `logger.info('[worker] telemetry', { tenant, ...snapshot, tickDurationMs })` (o `tickDurationMs` do §1.3-3 nasce **aqui**; o `durationMs` do item 2 acima é de `runJob`/`tick()` da fila, outro número); devolve `{ at, tenants: [...] }` (o `index.js` guarda para o `/health`). Falha de um tenant é logada e não derruba os demais — mesma regra dos ticks existentes. **`telemetryTick` entra no objeto de retorno de `createLoop`** (`loop.js:233`, hoje `{ owner, config: cfg, tick, reapTick, policyTick, releaseInFlight, inFlight, runJob }`) — sem isso o `index.js` não tem o que agendar e a telemetria nasce inerte (checklist §7, elo (c)).

### 4.4 `srv/worker/index.js` — estado, timer, health server (E2/E3)

```js
// ANTES (index.js:30-37): CONFIG sem knobs de observabilidade
// DEPOIS — acrescentar:
telemetryIntervalMs: num(process.env.WORKER_TELEMETRY_INTERVAL_MS, 300000),      // E3 — 5 min
backlogWarnSeconds: num(process.env.WORKER_BACKLOG_WARN_SECONDS, 1800),          // E3 — 30 min
backlogWarnCooldownSeconds: num(process.env.WORKER_BACKLOG_WARN_COOLDOWN_SECONDS, 3600), // E3 — 1 h
```

- **Estado de saúde** (em `main()`): `const state = { bootAt: Date.now(), lastTickAt: Date.now(), lastReapAt: null, lastTelemetry: null, cycle: 0 }`; `runTick` atualiza `state.lastTickAt` em `finally` (§3.2); `runReaper` e o novo `runTelemetry` idem nos seus campos. **O contador de ciclos passa a viver no `state`**, senão o `/health` publica `cycle: 0` para sempre: remover `let cycle = 0` (`index.js:78`) e trocar `cycle++` (`:84`) e `cycle % 60` (`:87`) por `state.cycle++` / `state.cycle % 60` — inclusive na string do heartbeat.
- **Timer novo:** `telemetryTimer = setInterval(runTelemetry, CONFIG.telemetryIntervalMs)` + primeiro tick ~10 s pós-boot; limpo no `shutdown` junto dos demais (`index.js:119-121`).
- **Health server:** após o boot dos timers, `const health = await createHealthServer({ port: process.env.PORT || 8080, logger: LOG, getState: () => ({ enabled: CONFIG.enabled, pollIntervalMs: CONFIG.pollIntervalMs, owner: loop.owner, platformBinding: reader.isAvailable(), inFlight: loop.inFlight.size, ...state }) })`; no `shutdown` (`index.js:115-131`), `await health.close()` antes do `process.exit(0)`.

### 4.5 `srv/worker/health.js` — servidor HTTP mínimo (NOVO, E2)

```js
'use strict';
// health.js — GET /health do worker (PLAN E2). node:http puro: zero framework.
// Semântica (régua do PLAN §3.2 — não recalibrar na execução):
//   paused  → 200: WORKER_ENABLED=false é pausa deliberada (P6), nunca crash.
//   ok      → 200: loop tickou dentro de max(10×pollIntervalMs, 120s).
//   stalled → 503: loop parado além da régua — CF http health-check reinicia.
// Payload SÓ com contagens/idades/config — lastError e payload NUNCA entram (R5).
const http = require('node:http');

const stallMs = (pollIntervalMs) => Math.max(10 * (pollIntervalMs || 5000), 120000);

function createHealthServer({ port, getState, logger = console } = {}) {
  const server = http.createServer((req, res) => {
    const path = (req.url || '').split('?')[0];
    if (req.method !== 'GET' || path !== '/health') {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end('{"error":"not_found"}');
    }
    const s = getState();
    const lastTickAgeMs = s.lastTickAt ? Date.now() - s.lastTickAt : null;
    const status = !s.enabled ? 'paused'
      : (lastTickAgeMs != null && lastTickAgeMs <= stallMs(s.pollIntervalMs)) ? 'ok' : 'stalled';
    res.writeHead(status === 'stalled' ? 503 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      status, enabled: s.enabled, owner: s.owner, cycle: s.cycle,
      lastTickAgeMs, lastReapAt: s.lastReapAt, inFlight: s.inFlight,
      platformBinding: s.platformBinding ? 'ok' : 'AUSENTE',
      uptimeSeconds: Math.round((Date.now() - s.bootAt) / 1000),
      telemetry: s.lastTelemetry ?? null,
    }));
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, () => {
      logger.info(`[worker] health server na porta ${server.address().port}`);
      resolve({ server, port: server.address().port, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

module.exports = { createHealthServer, stallMs };
```

### 4.6 `mta.yaml` — health-check http (E2)

```yaml
# ANTES (mta.yaml:85-86)
      no-route: true
      health-check-type: process
# DEPOIS (no-route PERMANECE — o check do CF fala com a porta do container sem rota)
      no-route: true
      health-check-type: http
      health-check-http-endpoint: /health
      health-check-invocation-timeout: 10
```

Atualizar o comentário do módulo (`mta.yaml:69-70` "Sem rota HTTP; saúde pelo processo") para a semântica nova na mesma edição — texto que a entrega torna falso não sobrevive à janela.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-OBS-1 (integr.) | **Happy E1** — agregação | seed via INSERT: 2×`SCAN/FAILED`, 1×`DIGEST/COMPLETED` | `GET /main/JobStatusSummary` (Viewer) | 2 linhas; `('SCAN','FAILED').total=2`; `lastChangeAt` preenchido |
| TC-OBS-2 (integr.) | **Guard** — view é só leitura | idem | `POST/PATCH` na view; `GET` sem papel | 405/403; sem papel → 403 |
| TC-OBS-3 (unit) | **Happy E2** | `createHealthServer({port:0})`, state com `lastTickAt=now`, `enabled:true` | `GET /health` | 200 `{status:'ok'}`; rota desconhecida → 404 |
| TC-OBS-4 (unit) | **Guard E2** — stall | `lastTickAt = now − stallMs(5000) − 1` (= `now − 120001`; `stallMs` é função, não constante) | `GET /health` | **503** `{status:'stalled'}` |
| TC-OBS-5 (unit) | **Fallback E2** — kill-switch (P6) | `enabled:false` e `lastTickAt` velho | `GET /health` | **200** `{status:'paused'}` — pausa nunca é stall |
| TC-OBS-6 (integr.) | **Happy E3** — métrica de backlog + linha estruturada | 1 matriz **ativa e publicada** semeada; 2 `Events` com `classifiedAt NULL` (`occurredAt` −2h/−1h), 1 classificado | `telemetry.collect(db)` e 1 `telemetryTick()` com logger capturado | `oldestUnclassifiedAgeSeconds ≈ 7200` (±60) e `hasActiveMatrix: true`; tudo classificado → `null`; a linha `[worker] telemetry` traz `jobs`, `oldestUnclassifiedAgeSeconds`, `hasActiveMatrix` **e `tickDurationMs`** (§1.3-3) |
| TC-OBS-6b (integr.) | **Gate E3** — pausa ≠ atraso (§3.3; cenário medido no DEV) | mesmos `Events` velhos, **nenhuma** matriz ativa (inexistente ou `active=false`/sem `publishedVersion`); sensor com `warnSeconds` baixo | `telemetryTick()` ×2 com logger capturado | **0** warns `unclassified_backlog` (idade ≫ limiar, mas `hasActiveMatrix: false`); a linha de telemetria ainda publica a idade crua; ativando a matriz (UPDATE `active=true` + `publishedVersion`) → o tick seguinte warna **1** vez |
| TC-OBS-7 (unit) | **Guard E3** — cooldown do warn | sensor `warnSeconds:60, cooldownSeconds:3600`, relógio injetado | `observe('t1', 120)` ×3; `observe('t2', 120)` | exatamente **1** warn para t1; t2 warna o seu (mapa por tenant); idade < limiar limpa o estado |
| TC-OBS-8 (integr.) | **E1 terminal** — marcador, caminho `no_executor_for_kind` | job `attempts = maxAttempts−1`, kind sem executor | 1 ciclo do loop | log `job_terminal_failure` com `{ID, kind}`; job `FAILED` no banco |
| TC-OBS-8b (integr.) | **Discriminador retry × terminal** — caminho `catch` | (a) job `attempts = maxAttempts−1` com executor que lança; (b) o mesmo com `attempts` abaixo do limite | 1 ciclo do loop | (a) **1** linha `job_terminal_failure` com `{ID, kind, attempts, error}`; (b) **0** linhas (`r.outcome === 'retry'`) — hoje `loop.js:127` loga o mesmo texto nos dois casos |
| TC-OBS-9 (integr.) | **Retrocompat** — shutdown limpo | worker com health server e timers ativos | fluxo de shutdown | server fechado (porta liberada), telemetryTimer limpo; `test/integration/test-worker-lifecycle.js` segue 0 FAIL |

Isolamento de tenant: estrutural — a view agrega **dentro** do container do tenant (ADR-0014) e o sensor é chaveado por `tenantId` (coberto em TC-OBS-7); não há predicado novo de tenant a testar.

### 5.2 Cadeia de observação — falha terminal visível ponta-a-ponta

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Job esgota tentativas no tenant | `cf logs mav-ctx-worker` → linha `job_terminal_failure {ID:'<X>', kind:'SCAN', ...}` | ausente → helper não chamado no caminho terminal (§4.3) |
| 2 | **SQL bruto** — estado persistido | `SELECT STATUS, ATTEMPTS, LASTERROR FROM MAV_CONTEXT_JOBS WHERE ID='<X>'` → `('FAILED', 2, '...')` | vazio/RUNNING → mecânica da fila (fora do escopo — F3) |
| 3 | Agregado no OData | `GET /main/JobStatusSummary?$filter=status eq 'FAILED'` → linha `kind='SCAN'` com `total ≥ 1` | view não deployada no container ou restrict errado |
| 4 | Health expõe o snapshot | `cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"` → 200 com `telemetry.tenants[].jobs` contendo a linha FAILED | `telemetryTick` não roda ou estado não alimentado (§4.4) |
| 5 | UI renderiza badge | **fora deste PLAN** — o consumidor visual pertence à frente **F7 (UI/Work Zone)**, que ainda não tem PLAN derivado; nenhum dos PLANs ativos de `docs/work/` o cobre (P2/R6) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Health-check `http` com régua apertada → CF reinicia worker saudável em ciclo | Crash-loop operacional | Régua generosa fixa (`max(10×poll, 120 s)`); `lastTickAt` em `finally` (mede o loop, não o sucesso); validação em runtime observa ≥30 min sem restart antes de fechar a porta 3 |
| R2 | `min(occurredAt)` sobre `Events` fica caro com o crescimento. **Atualização 2026-08-15:** [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) (executado) entregou o índice `db/src/idx-events-classifiedat-source.hdbindex` — coluna líder `classifiedAt`, serve exatamente o filtro desta métrica — e o expurgo por janela; **mas `RETENTION_EVENTS_DAYS` nasce 0 = desligado** (gate F6b), então `Events` ainda cresce sem teto | Custo por tick de telemetria no HANA (menor que na concepção, não zero) | Cadência 5 min configurável; medir custo na validação de runtime e colar no runbook |
| R3 | `occurredAt` como proxy de idade (E3): backfill de eventos antigos infla o valor | Warn falso pontual | Aceito e documentado (§3.3): o sinal é persistência/crescimento; limiar default 30 min; F4c refina ao definir "última ingestão efetiva" |
| R4 | Cooldown em memória zera no restart | 1 warn duplicado pós-restart | Aceito (§3.3): `instances: 1`, warn duplicado é inócuo; persistir exigiria coluna sem outro consumidor (invariante 11) |
| R5 | `/health` vazar conteúdo sensível | Exposição de dados de tenant | Payload só com contagens/idades/config — `lastError`/payload nunca entram (§4.5); sem rota externa (`no-route`) |
| R6 | Sem badge na UI, a visibilidade E1 depende de quem consultar a API | Alarme "passivo" | Consumidores desta entrega: teste + doc de API + marcador de log (alertável por `cf logs`); badge = item registrado de PLAN futuro do shell — não inflar este (decisão do escopo) |
| R7 | Doc de runtime/API defasar da entrega (knobs e semântica novos) | Runbook mente | Docs na mesma janela (§8 etapa 8); checklist exige defaults **do código** na tabela §2 do runtime doc |
| R8 | **Herança OCP_MOTOR R3 (registrada 2026-08-15):** `Findings` `NOTIFIED` apontando para Notification de entrega esgotada ficam fora de digests futuros — resíduo pré-existente, não introduzido aqui | Achado já detectado some do fluxo de aviso até intervenção manual | Este PLAN entrega a **visibilidade** da classe (linha `('DIGEST','FAILED')` no summary + marcador terminal — §1.3-1); a **reciclagem** exigiria escrita (viola P5) e segue **sem dono declarado** — decisão de abrir DT/frente pertence ao operador, fora deste escopo |

---

## 7. Checklist

- [ ] `grep -n "entity JobStatusSummary" srv/service.cds` → 1 hit, precedido de `@readonly` + `restrict` Viewer; `npx cds compile srv` exit 0
- [ ] E1 guarda **E** call sites: definição de `logTerminalFailure` em `srv/worker/loop.js:<linha>` **e** 3 chamadas (no_executor terminal, catch terminal, reapTick) — `grep -c "logTerminalFailure" srv/worker/loop.js` → **4**
- [ ] E2 guarda **E** call site: régua de stall em `srv/worker/health.js:<linha>` **e** `createHealthServer` chamado em `srv/worker/index.js:<linha>`; `health.close()` presente no `shutdown`
- [ ] `grep -n "health-check-type: http" mta.yaml` → 1 · `grep -n "health-check-http-endpoint: /health" mta.yaml` → 1 · `no-route: true` permanece
- [ ] E3 guarda **E** call sites (4 elos — provar `observe` dentro de `telemetryTick` não prova que `telemetryTick` roda): (a) cooldown em `srv/worker/telemetry.js:<linha>` (`makeBacklogSensor`); (b) `sensor.observe` em `srv/worker/loop.js:<linha>` (`telemetryTick`) **com o gate do §3.3** (`hasActiveMatrix ? age : null`); (c) **wiring**: `grep -n "telemetryTick" srv/worker/loop.js` → definição **e** presença no `return {…}` de `loop.js:233`, **e** `grep -n "setInterval(runTelemetry" srv/worker/index.js` → 1 hit; (d) **gate**: `grep -c "hasAnyActiveMatrix" srv/worker/telemetry.js` → 2 (require + chamada no `collect`)
- [ ] `grep -nE "db\.run\((\x60|')" srv/worker/telemetry.js srv/worker/health.js` → **0** (nenhum SQL cru fora dos 2 pontos únicos — P3)
- [ ] `grep -rn "UPDATE\(\|INSERT\(\|DELETE\." srv/worker/telemetry.js srv/worker/health.js` → **0** (observabilidade não escreve — P5)
- [ ] `node --check` sem erro nos 4 arquivos JS tocados/criados
- [ ] Knobs novos (`WORKER_TELEMETRY_INTERVAL_MS`, `WORKER_BACKLOG_WARN_SECONDS`, `WORKER_BACKLOG_WARN_COOLDOWN_SECONDS`) na tabela §2 de [../runtime/job-queue.md](../../runtime/job-queue.md) com os defaults do código; semântica ok/paused/stalled no §3. O **registro canônico** de envs (`docs/runtime/ENVIRONMENT_PARAMS.md`) nasce em [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), que executa depois e mede estas 3 envs mais o `PORT` lido pelo health server (§4.4) — nada a criar aqui
- [ ] [../api/05_Autorizacao_e_Onboarding.md](../../api/05_Autorizacao_e_Onboarding.md) §5 com `JobStatusSummary` + request na coleção `docs/api/requests/onboarding.http`
- [ ] `npm test` → **baseline vigente + 3 suítes novas, 0 FAIL** (sem regressão; a contagem absoluta não é fixada aqui — outras frentes da onda também acrescentam suítes) · `npm run lint` → exit 0 (4º portão do CI desde QUALIDADE_ESTATICA; `no-console: error` cobre `srv/worker/**` — logs só via `logger`/`cds.log`) · `npm run lint:docs` → exit 0
- [ ] Runtime (porta 3): output do `curl /health` colado (200 `ok` e 200 `paused` sob kill-switch), linha `telemetry` e `job_terminal_failure` provocado observados em `cf logs`; ≥30 min sem restart indevido (R1)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Projeção agregada `JobStatusSummary` (§4.1/§2) | `srv/service.cds` |
| 2 | Coleta (com gate de matriz ativa) + sensor com unit TC-OBS-7 (§4.2; TC-OBS-6/6b entram na integração da etapa 7) | `srv/worker/telemetry.js`, `test/lib/test-worker-telemetry.js` |
| 3 | Health server com units TC-OBS-3/4/5 (§4.5) | `srv/worker/health.js`, `test/lib/test-worker-health.js` |
| 4 | Durações + marcador terminal + `telemetryTick` (§4.3) | `srv/worker/loop.js` |
| 5 | Estado, knobs, timer de telemetria, wiring do health no boot/shutdown (§4.4) | `srv/worker/index.js` |
| 6 | Health-check `http` + comentário do módulo (§4.6) | `mta.yaml` |
| 7 | Integração TC-OBS-1/2/6/6b/8/8b/9 (§5.1) | `test/integration/test-worker-observability.js` |
| 8 | Docs na mesma janela: runtime §2/§3 + API §5 + coleção de requests | `docs/runtime/job-queue.md`, `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/requests/onboarding.http` |
| 9 | Rodar suítes e lints; comparar com baseline (§7) | — |

---

**Estimativa e decisão de portfólio (PLAN_GUIDE §6):** ~590 linhas (código+teste; E1 ~40 · E2 ~120 · E3 ~180 · testes ~250) — dentro do alvo §6. PLAN único porque os três itens tocam a mesma região (`srv/worker/`) e o mesmo eixo de risco (visibilidade do loop): fatiá-los duplicaria o overhead de bateria e de porta de runtime, e E2/E3 dividem o mesmo `state` em `index.js`. Decomposição rejeitada ("1 PLAN por E"): E1 isolado entregaria <60 linhas (§6.2 — o overhead supera o valor).

**§9 Frontend — não se aplica:** mudança de Worker/Service, sem app UI5. O badge/contador de jobs `FAILED` na UI (consumidor visual da `JobStatusSummary`) fica registrado para a frente **F7 (UI/Work Zone)** — que ainda não tem PLAN derivado e não é coberta por nenhum PLAN ativo de `docs/work/` (P2/R6) — fora deste PLAN por decisão de escopo.
