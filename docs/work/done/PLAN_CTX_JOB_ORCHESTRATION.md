# PLAN — F3: Fila única de orquestração (Jobs + lib de claim/lease/fencing + worker)

**TL;DR:** Criar a entidade `Jobs` no container do tenant e a **mecânica de fila escrita uma única vez** (`srv/lib/job-queue.js`): claim atômico, lease renovado com **fencing por dono**, teto de runtime na linha do job, reaper, backoff com kill-switch e devolução no SIGTERM sem consumir tentativa (lição L4). Um **módulo worker** (`srv/worker/`, app CF próprio) percorre os tenants ativos e executa jobs através de um **registry de executores** por `kind` — vazio nesta frente por desenho: quem registra executor é a frente dona do kind (F4/F5/F6). Resultado observável: job inserido no container de um tenant real é reivindicado, executado (ou falhado com `no_executor_for_kind`), com lease renovado, fencing barrando o dono antigo e reaper requeueando lease vencida — tudo provado por SQL bruto e por mutação.
**Status:** **Executado** *(aprovado em 2026-08-07; executado e validado em runtime real em 2026-08-07/08 — ver nota de fecho)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME REAL — 2026-08-08 (nota de fecho)
>
> **Entregue e provado em us10-001:** `Jobs` no container de cada tenant, a mecânica única em `srv/lib/job-queue.js` (claim otimista, lease com fencing, teto na linha, reaper, backoff, devolução no shutdown) e o app CF `mav-context-engine-worker` — mesmo droplet do `srv`, sem rota, health por processo. **Cadeia completa observada por SQL bruto no container do tenant:** job `QUEUED` → reivindicado em **1 ciclo** (`RUNNING`, `lockedBy`, `attempts=1`) → sem executor → `no_executor_for_kind` com backoff de **60 s** → 2ª tentativa → **`FAILED` com `attempts=2/2`**, `lockedBy` nulo. **Kill-switch real:** `WORKER_ENABLED=false` → job semeado ficou `QUEUED attempts=0` (zero claims); restaurado, voltou a reivindicar. **Probe da norma 3a do ADR-0020** no caminho REAL do claim contra HANA: UPDATE que casa → `{changes:1}`, que **não** casa → `{changes:0}`, `hdb` cru → `1`. Suíte local: **10 suítes, 0 FAIL** (12 casos de integração + 9 units da fila). Mutações **M1** (fencing), **M2** (claim sem `status='QUEUED'` → literalmente "esperava 1 vencedor, houve 2"), **M3** (shutdown consumindo tentativa) e **M4** (aliases não quotados) aplicadas e revertidas com hash conferido.
>
> **O que a execução ensinou sobre ESTE PLAN — os 2 defeitos que só o ambiente real mostrou:** (F1, Alta) **o HANA devolve colunas do SQL cru em MAIÚSCULAS** quando o identificador não é quotado, enquanto o sqlite ecoa a caixa pedida: `kind`/`attempts` chegaram `undefined`, o worker falhou o job por motivo falso (`kind='undefined'`) e, como `attempts` também vinha `undefined`, o `fail` caía no default `0/3` — **o job nunca terminaria**. Corrigido com alias quotado em todo SELECT + guarda de leitura no claim + **TC-F3-1c** (teste estrutural que roda em sqlite e protege o HANA) e a mutação M4; virou o pitfall **§3.0**. (F2, Média) o worker subia **antes** do hook `upgrade-all`, logando `Could not find table` por ~10 s a cada deploy com schema change → `deployed-after: [mav-context-engine-mtx]`. Ambos são exatamente a classe que o ADR-0020 diz que a porta 3 captura — e capturou, no mesmo ciclo.
>
> **Escopo mantido enxuto:** registry de executores **vazio** por desenho (F4 registra SCAN/INGEST, F5 DIGEST, F6 EXPORT); `Jobs.windowFrom/To` e `JobStatus.CANCELLED` entregues **comentados** (`PENDENTE-CONSUMIDOR`); `scheduleNext`/`recovery`/TC-CTX-10 movidos para a F4 com o ROTEIRO §4.4/§4.5 emendado nos dois lados.
>
> **DTs reavaliadas (ETAPA 11):** ambos os gatilhos estavam **mal redigidos** e foram reescritos — DT-CTX-PURGE-QUEUE-01 (glob `PROMPT_CTX_FILA*` que nunca casaria; **não dispara**: a fila é por tenant, o purge é do provider) e DT-CTX-TIER-FLOOR-01 (grep que casava com arquivo da F1, "disparando" desde sempre; **dispara parcialmente** — o leitor existe e traz `plan`, falta settings-por-tenant e a decisão fail-open×fail-closed no caminho de request). Nenhuma fechada; ambas com resíduo real e gatilho conferível.
>
> **Sucessor:** F4 — `PLAN_CTX_INGESTAO` (ROTEIRO §4.5), que registra o **primeiro executor** e descomenta os campos de janela/watermark.
**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §3.2/§8-F3 · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.4 (com a emenda da §0.1) · F2 executada ([`done/PLAN_CTX_MODELO_MOTOR.md`](PLAN_CTX_MODELO_MOTOR.md)) · ADRs [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única — decisão), [0014](../../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) (1 container por tenant), [**0020**](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (validação em duas camadas, sem QAS — Aceita) · lições **L4** (fencing) e **L5** (SQL cru) do [pitfalls](../../standards/pitfalls.md).
**Escopo:** Schema (`Jobs`) | Lib de fila | Worker (módulo CF novo) | Leitor da plataforma | MTA | Testes | Docs/runtime. **Sem** executores de negócio (SCAN→F4, INGEST→F4, DIGEST→F5, EXPORT→F6), **sem** `scheduleNext`/`recovery` (política de kind — §0.1), **sem** UI.
**Arquivos afetados:**
- `db/schema.cds` — entidade `Jobs` **NOVA** (§2)
- `srv/lib/job-queue.js` — **NOVA**: toda a mecânica (claim/lease/fencing/reaper/backoff/shutdown)
- `srv/lib/platform-reader.js` — **NOVA**: lista tenants `ACTIVE` do container do provider (consumidor: o worker)
- `srv/worker/index.js` — **NOVO**: processo do worker (boot, loop por tenant, sinais)
- `srv/worker/executors.js` — **NOVO**: registry `kind → executor` (nasce vazio, por desenho)
- `srv/lib/errors.js` — códigos novos da fila
- `mta.yaml` — módulo `mav-context-engine-worker` (mesmo `gen/srv`, comando próprio, sem rota)
- `test/lib/test-job-queue.js`, `test/integration/test-worker-lifecycle.js` — **NOVOS**
- `docs/runtime/job-queue.md` — **NOVO** (categoria A do [runtime guide](../../runtime/guide.md)); runbook atualizado

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Mecânica escrita UMA vez** (ADR-0016): claim, lease com fencing, teto de runtime na linha, reaper, backoff, SIGTERM vivem só em `job-queue.js`; nenhum consumidor reimplementa nada disso | Frente que precisar de fila chama a lib; fila paralela é violação de invariante (`AGENTS.md` #9) |
| P2 | **Política por `kind` vive no service que enfileira, nunca na fila** (ADR-0016 §4) | A lib não sabe o que é SCAN; ela só orquestra. Unicidade, cadência e janela são de quem enfileira |
| P3 | **SQL nativo restrito a DOIS pontos únicos documentados**, cada um com teste de contrato (L5): `job-queue.js` (mecânica — o claim exige `UPDATE … WHERE` com contagem de linhas afetadas, que CQN não expõe de forma portável) e `platform-reader.js` (leitura da plataforma — o modelo do provider não está no CSN do srv, CQL é **impossível** ali; mesma exceção documentada do `platform.js` da F1) | Toda outra leitura/escrita do produto continua em CQL; o grep do checklist exclui exatamente esses 2 arquivos |
| P4 | **Minimalismo (invariante 11 — regra FECHADA, sem deliberação):** escreve-se o código completo no momento do desenho; o que não tem consumidor nesta frente **entra comentado** com `PENDENTE-CONSUMIDOR(<frente>)` e é descomentado pela entrega que traz o call site | O registry de executores nasce **vazio** (executores são o call site das frentes donas); `Jobs` ativa só as colunas que a mecânica lê/escreve — `windowFrom/To` já escritos, comentados (§2); nada disso é rediscutido no PROMPT |
| P5 | **Worker é módulo CF próprio** (ADR-0016 §3), mas **compartilha o droplet do srv** (`path: gen/srv`, comando próprio) | Zero duplicação de lib (o worker importa `srv/lib/*` direto); um único `cds build`; sem rota HTTP e `health-check-type: process` |
| P6 | **A fila é por tenant** (container é a fronteira — ADR-0014): não existe fila global | O worker enumera tenants `ACTIVE` no container do PROVIDER (binding `-hdi`, já ligado ao srv); **cada operação da lib** (claim, renew, fecho, reap) roda numa transação **curta** no contexto do tenant — a execução do executor roda **fora** de transação de banco (coerente com §3.1/§4.1) |
| P7 | **Job de `kind` sem executor falha limpo**, com `lastError` e backoff — não fica preso nem some | Comportamento permanente e defensivo (não é código de teste); é o que permite provar a mecânica em runtime real antes de existir o primeiro executor de negócio |
| P8 | **Paridade de motor pelo ADR-0020**: suíte em sqlite prova a lógica; contrato do driver se prova contra HANA real na porta de runtime (shape colado no PROMPT); nenhuma primitiva exclusiva de um motor no caminho crítico | Decide o §3.1 (claim otimista em vez de `FOR UPDATE SKIP LOCKED`); a probe de DML no HANA é etapa obrigatória da ordem (§8-9) |

### 0.1 Correção de premissa herdada

O [ROTEIRO §4.4](../../ROTEIRO_IMPLEMENTACAO.md) item 4 atribui à F3 implementar **`scheduleNext` (fecho de SCAN)** e **`recovery` (10 min)**; o item 3 fala em worker "consumindo a lib para `SCAN|DIGEST|EXPORT|INGEST`" e o critério de saída pede **TC-CTX-10** (recovery em ≤ 10 min). `scheduleNext`/`recovery` são **política do kind SCAN**, não mecânica de fila — o próprio ADR-0016 §4 fixa que "política por kind vive no service que enfileira". Além disso, `scheduleNext` depende de `Sources.scanWatermarkTo`, que **não existe ativo**: está comentado como `PENDENTE-CONSUMIDOR(F4)` — verificável em `grep -n "scanWatermarkTo" db/schema.cds` → só dentro de bloco comentado. Implementá-los aqui exigiria materializar campo de outra frente e escrever política dentro da fila, violando P2 e P4.

**Decisão:** `scheduleNext`, `recovery` e o **TC-CTX-10** passam para a **F4** (dona do kind SCAN e do watermark); o "consumindo a lib para os 4 kinds" do item 3 lê-se como *a mecânica serve aos 4 kinds* — cada executor chega com sua frente dona (o registry nasce vazio, P4). A F3 sai com **TC-CTX-13** (fencing/reaper/claim). O ROTEIRO §4.4 (itens 3 e 4 + critério de saída) é emendado na execução (etapa 0 da ordem), e a tabela de corrida (§3.2) já registra os caminhos da F4 com a frente dona, para que a análise de concorrência não nasça incompleta. *(Aprovada pelo operador em 2026-08-07.)*

---

## 1. Contexto

### 1.1 Estado atual

- `db/schema.cds` — 6 entidades do motor (F2); **`Jobs` não existe**: `grep -c "entity Jobs" db/schema.cds` → 0.
- Nada no produto executa trabalho assíncrono. O único laço temporizado do sistema é o `purge-sweep` do sidecar (`mtx/sidecar/lib/lifecycle.js`, `setInterval`), que opera na **plataforma** e tem DT própria de migração (DT-CTX-PURGE-QUEUE-01, represada).
- `srv` já tem os dois bindings de que o worker precisa: `mav-context-engine-hdi` (container do provider) e `mav-context-engine-db` (service-manager → containers de tenant) — `mta.yaml:52-55`.
- Padrão de conexão a um container fixo por driver `hdb` já provado na F1: `mtx/sidecar/lib/platform-conn.js` (finding F14 — o `@cap-js/hana` do sidecar é multitenant e ignora binding estático).
- `srv/lib/errors.js` concentra o envelope de erro em snake_case; `srv/service.js` mostra o padrão de guarda com `req.subject`.

### 1.2 Problema

Todo o valor do produto depende de trabalho que roda sozinho: varrer fontes na cadência (F4), montar e entregar digest (F5), exportar evidência (F6). Hoje não existe nem a tabela nem o executor — e a referência (Sentinel) mostra exatamente o custo de resolver isso três vezes: filas irmãs com lease sem fencing, teto de runtime fora da linha do job e re-execução de job vivo (lição L4). A F3 escreve a mecânica **uma vez**, sob teste adversarial, antes de existir qualquer consumidor que a copie errado.

### 1.3 Objetivo (verificável)

1. `grep -c "entity Jobs" db/schema.cds` → 1; `cds compile` verde e as colunas da mecânica presentes no container de cada tenant após `cds upgrade`.
2. **Claim exclusivo provado:** duas reivindicações concorrentes do mesmo job → exatamente **uma** vence (`changes = 1`) e a outra recebe 0 linhas; nenhum job em `RUNNING` com dois donos.
3. **Fencing provado:** dono antigo (lease expirada, job requeueado pelo reaper) que tenta fechar o job → **0 linhas afetadas**, job permanece com o dono novo e o zumbi **não** reporta sucesso.
4. **Reaper provado:** job `RUNNING` com `leaseUntil` no passado → volta a `QUEUED` com backoff; após `maxAttempts`, termina `FAILED` com `lastError`.
5. **Runtime real (us10-001):** job inserido por SQL no container do tenant → worker reivindica em ≤ 1 ciclo, tenta executar, falha com `no_executor_for_kind`, aplica backoff e, esgotadas as tentativas, fecha `FAILED` — sequência observada por `SELECT` bruto e nos logs do app worker.
6. `SIGTERM` durante execução → job volta a `QUEUED` **sem consumir tentativa** (`attempts` inalterado).

---

## 2. Modelo de dados

Uma entidade **NOVA** no container do tenant. Só as colunas que a mecânica lê ou escreve (P4) — política de kind (janela, unicidade, cadência) chega com as frentes donas.

```cds
type JobKind   : String(10) enum { SCAN; DIGEST; EXPORT; INGEST; }
type JobStatus : String(10) enum { QUEUED; RUNNING; COMPLETED; FAILED; CANCELLED; }

entity Jobs : cuid, managed {
  kind              : JobKind not null;
  status            : JobStatus not null default 'QUEUED';
  source            : Association to Sources;          // opcional: nem todo kind tem fonte
  payload           : LargeString;                     // parâmetros do executor (JSON), opaco para a fila
  scheduledAt       : Timestamp not null;              // não roda antes disso (backoff escreve aqui)
  leaseUntil        : Timestamp;                       // posse expira aqui
  lockedBy          : String(64);                      // dono atual — token de fencing
  attempts          : Integer not null default 0;
  maxAttempts       : Integer not null default 3;
  runtimeCapSeconds : Integer not null default 300;    // teto NA LINHA do job (L4)
  lastError         : String(1000);

  // PENDENTE-CONSUMIDOR(F4): janela de trabalho do job — o SCAN filtra/telemetra
  // por período no fecho; até lá a janela viaja opaca em `payload`.
  // windowFrom        : Timestamp;
  // windowTo          : Timestamp;
}
```

O enum `JobStatus` ativa 4 valores; `CANCELLED` fica **comentado** no type (`// CANCELLED = 'CANCELLED'; — PENDENTE-CONSUMIDOR(F6): cancelamento de exportação em curso`) — nenhum caminho da F3 o escreve, e valor de enum sem escritor é contrato morto (invariante 11 aplica-se a valores tanto quanto a colunas).

`kind` declara os 4 valores do contrato do ADR-0016 desde já — valor de enum não materializa coluna, logo não cria órfão; o que chega por frente é o **executor**. `windowFrom/To` seguem a regra fechada do P4: escritos agora, comentados até a F4 lhes dar leitor.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Jobs`, `JobKind`, `JobStatus` | **NOVA (criada neste PLAN)** | `db/schema.cds` (destino) |
| `Sources` | **Existente** | `db/schema.cds` (F2) |
| `job-queue.js`, `platform-reader.js`, `worker/` | **NOVOS (criados neste PLAN)** | `srv/lib/`, `srv/worker/` |
| `Tenants` (plataforma, leitura) | **Existente** | `db-platform/schema.cds` (F1) |
| `platform-conn.js` (padrão de conexão) | **Existente** | `mtx/sidecar/lib/platform-conn.js` (F1) |

---

## 3. Arquitetura — decisões

### 3.1 Como o claim é atômico (decisão central)

| Critério | **A — claim otimista por `UPDATE` condicional (escolhida)** | B — `SELECT … FOR UPDATE SKIP LOCKED` |
|---|---|---|
| Paridade dev/prod (P8) | Idêntico em sqlite e HANA | `SKIP LOCKED` não existe em sqlite e depende de versão/sintaxe no HANA (`IGNORE LOCKED`) — a suíte deixaria de provar o caminho real |
| Atomicidade | O próprio `UPDATE … WHERE status='QUEUED'` é a seção crítica: quem afeta 1 linha venceu | Depende de transação aberta durante a seleção |
| Duração da transação | Curtíssima (um UPDATE); a execução roda **fora** de transação | Transação aberta enquanto o lote é selecionado |
| Custo sob concorrência | Perdedor recebe `changes = 0` e tenta o próximo candidato | Bloqueio/skip resolvido pelo banco |

**B rejeitada:** quebraria a paridade que sustenta a suíte (a mecânica seria testada em sqlite por um caminho diferente do que roda em produção — o modo de falha mais caro que este projeto já viu). **A escolhida** — o claim é:

```sql
UPDATE Jobs SET status='RUNNING', lockedBy=?, leaseUntil=?, attempts=attempts+1, modifiedAt=?
 WHERE ID=? AND status='QUEUED' AND scheduledAt<=?
```

Venceu quem obtiver **1 linha afetada**. Invariante que protege: **toda escrita de fecho repete o predicado de posse** (`AND lockedBy=? AND status='RUNNING'`) — é o fencing (§3.2). Contrato de retorno de `db.run` para DML (`{changes}` vs `rowCount`) é armadilha conhecida ([pitfalls §3.2](../../standards/pitfalls.md)): a lib normaliza em um ponto único e tem teste de contrato (L5/P3).

### 3.2 Tabela de corrida — caminhos sobre as mesmas linhas de `Jobs` (por tenant)

| Caminho | Frente | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|---|
| `claim` | **F3** | poll a cada 5 s × tenant ativo | `status='QUEUED' AND scheduledAt<=now` | `QUEUED → RUNNING` (1 linha ou nenhuma) |
| `renewLease` | **F3** | a cada 1/3 do lease durante a execução | `ID=? AND lockedBy=? AND status='RUNNING'` | só estende `leaseUntil` |
| `complete`/`fail` | **F3** | fim da execução | `ID=? AND lockedBy=? AND status='RUNNING'` | `RUNNING → COMPLETED\|FAILED\|QUEUED(retry)` |
| `reaper` | **F3** | a cada 60 s × tenant ativo | `status='RUNNING' AND leaseUntil<now` | `RUNNING → QUEUED` (com backoff, **sem tocar `attempts`** — tentativa conta só no claim) ou `FAILED` (`attempts ≥ maxAttempts`, já contadas no claim) |
| `releaseOnShutdown` | **F3** | SIGTERM/SIGINT | `ID=? AND lockedBy=? AND status='RUNNING'` | `RUNNING → QUEUED` com `attempts = attempts-1` (não consome tentativa) |
| `scheduleNext` | **F4** | evento, ~0 s após `COMPLETED` de SCAN | insere próximo `QUEUED` | linha **nova** — nunca regrava terminal |
| `recovery` | **F4** | 10 min | fonte `enabled` sem job `QUEUED/RUNNING` do kind | linha **nova** |

**Leitura mecânica.** O único par que disputa a **mesma linha** é `reaper` × (`renewLease`/`complete`) — e a disputa é resolvida por construção: os três exigem `lockedBy` no predicado. Se o reaper vencer (lease vencida), ele troca o estado e o `lockedBy` do dono antigo deixa de casar → toda escrita subsequente do zumbi afeta **0 linhas**, e a lib trata 0 linhas como **perda de posse** (loga, aborta, não reporta sucesso). O caminho comum nunca chega perto disso: o lease é renovado a cada 1/3 do seu prazo, então o reaper só alcança job cujo processo morreu ou travou além do teto. `scheduleNext` e `recovery` (F4) apenas **inserem** — não tocam linha em estado terminal, logo não conflitam.

### 3.3 Diagrama (ASCII)

```
worker (app CF próprio, sem rota, instances 1)
  │ boot: platform-reader → Tenants ACTIVE no container do PROVIDER (binding -hdi)
  ▼
  loop 5s ─ para cada tenant ativo (ops da lib em tx CURTAS no tenant;
            execução do executor FORA de transação) ────────────────────────┐
     claim()  UPDATE … WHERE status='QUEUED' AND scheduledAt<=now → changes=1?
        │ não → próximo candidato/tenant
        │ sim
        ▼
     executors[kind] existe?
        │ não → fail('no_executor_for_kind')  ← permanente e defensivo (P7)
        │ sim → executor(job, ctx)   ⟲ renewLease a cada lease/3
        │                            ⏱ teto runtimeCapSeconds aborta a execução
        ▼
     complete() | fail() → SEMPRE com predicado de posse (lockedBy + RUNNING)
        └ 0 linhas afetadas = POSSE PERDIDA → não reporta sucesso, loga e segue
  reaper 60s ─ RUNNING com leaseUntil<now → QUEUED (backoff) ou FAILED
  SIGTERM ─ devolve jobs em execução a QUEUED sem consumir tentativa
```

---

## 4. Implementação

### 4.1 `srv/lib/job-queue.js` — a mecânica (NOVA)

API pública (toda função recebe a conexão do tenant; a lib não abre transação própria):

```js
enqueue(db, { kind, source, payload, scheduledAt, maxAttempts, runtimeCapSeconds }) → { ID }
claim(db, { owner, kinds, leaseSeconds, now }) → job | null   // UPDATE condicional (§3.1)
renewLease(db, { ID, owner, leaseSeconds }) → boolean          // false = posse perdida
complete(db, { ID, owner }) → boolean
fail(db, { ID, owner, error, retry }) → { outcome: 'retry'|'failed' } | false
reap(db, { now, backoffBaseSeconds }) → { requeued, failed }
releaseOnShutdown(db, { ID, owner }) → boolean                 // devolve sem consumir tentativa
```

Regras internas: `owner` = `${appInstance}:${pid}:${uuid}` (token de fencing); `backoff = min(base * 2^attempts, teto)` escrito em `scheduledAt`; **toda** escrita de fecho carrega `AND lockedBy=? AND status='RUNNING'`; retorno de DML normalizado em um único helper (`affectedRows(result)`) que aceita `{changes}` e `{rowCount}` (L5) e tem unit próprio.

### 4.2 `srv/lib/platform-reader.js` — tenants ativos (NOVA)

`listActiveTenants()` → `[{ tenantId, subdomain, plan }]` lendo `MAV_CONTEXT_PLATFORM_TENANTS WHERE STATUS='ACTIVE'` no container do provider, com o padrão `hdb` do `platform-conn.js` (F1/F14: no perfil multitenant o `@cap-js/hana` resolve o pool pelo tenant do contexto e ignora binding estático). Em dev/test, sem binding, devolve `[]` e o worker loga e dorme.

> **Efeito colateral desejado:** este leitor é exatamente o gatilho conferível da **DT-CTX-TIER-FLOOR-01** (piso de cadência por tier). Com ele em `srv/lib/`, o bloco `PENDENTE-CONSUMIDOR(F8)` de `srv/service.js` passa a ter consumidor — a DT é reavaliada na etapa final desta frente (fechar aqui ou reescrever o resíduo real).

### 4.3 `srv/worker/index.js` + `executors.js` (NOVOS)

`index.js`: boot (log de configuração efetiva), loop de poll por tenant, reaper em intervalo próprio, handlers de `SIGTERM`/`SIGINT`/`uncaughtException`/`unhandledRejection`, kill-switch `WORKER_ENABLED`. `executors.js`: `register(kind, fn)` + `get(kind)` — **nasce vazio**, com comentário apontando a frente dona de cada kind. Job de kind sem executor: `fail(..., { error: 'no_executor_for_kind', retry: true })` (P7).

### 4.4 `mta.yaml` — módulo worker

```yaml
- name: mav-context-engine-worker
  type: nodejs
  path: gen/srv                 # mesmo droplet do srv — zero duplicação de lib (P5)
  parameters:
    instances: 1
    memory: 512MB
    health-check-type: process  # sem rota HTTP
    no-route: true
    command: node srv/worker/index.js
  requires: [ -db, -hdi, -auth ]
```

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-F3-1 (unit) | `affectedRows` normaliza contratos de DML | retornos `{changes:1}`, `{rowCount:1}`, `1`, `undefined` | chamada direta | 1,1,1,0 — nunca `NaN`/exceção (L5) |
| TC-F3-2 (unit) | backoff cresce e respeita o teto | attempts 0..10 | cálculo | progressão exponencial, saturando no teto |
| TC-CTX-13a (integr.) | **Claim exclusivo** | 1 job `QUEUED` | 2 `claim()` concorrentes | exatamente 1 vence; o outro recebe `null`; 1 linha `RUNNING` |
| TC-CTX-13b (integr.) | **Fencing** (guarda crítica) | job `RUNNING` de A; reaper requeueia; B reivindica | A tenta `renewLease`/`complete` | ambos `false`; job continua de B; A **não** reporta sucesso |
| TC-CTX-13c (integr.) | Reaper requeue com backoff | `RUNNING` com `leaseUntil` no passado | `reap()` | `QUEUED` com `scheduledAt` futuro; `attempts` **inalterado** — tentativa conta **só no claim** (contrato: `attempts` = execuções iniciadas; requeue não é execução) |
| TC-CTX-13d (integr.) | Reaper esgota tentativas | job com `attempts = maxAttempts` | `reap()` | `FAILED` com `lastError`; nunca volta a `QUEUED` |
| TC-F3-3 (integr.) | Teto de runtime na linha | executor que dorme além de `runtimeCapSeconds` | ciclo do worker | execução abortada, job `FAILED`/retry — o poll **não** fica bloqueado |
| TC-F3-4 (integr.) | SIGTERM devolve sem consumir tentativa | job em execução | sinal | `QUEUED`, `attempts` **inalterado**, `lockedBy` limpo |
| TC-F3-5 (integr.) | Kind sem executor (P7) | job `kind` sem registro | ciclo | `no_executor_for_kind`, backoff e `FAILED` após `maxAttempts` — nunca preso em `RUNNING` |
| TC-F3-6 (integr.) | `scheduledAt` futuro não é reivindicado | job agendado para +1h | `claim()` | `null` (job intocado) |
| TC-F3-7 (integr.) | Kill-switch | `WORKER_ENABLED=false` | boot | nenhum claim; log explícito |

**Provas por mutação (guardas críticas):** M1 — remover `lockedBy` do predicado de `complete` → TC-CTX-13b falha; M2 — remover `status='QUEUED'` do claim → TC-CTX-13a falha; M3 — não decrementar `attempts` no shutdown → TC-F3-4 falha.

### 5.2 Cadeia de observação — job atravessa a fila no ambiente real

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Job inserido no container do tenant | **SQL bruto** (runbook §4): `INSERT INTO …MAV_CONTEXT_JOBS (…) VALUES ('SCAN','QUEUED',…)` | credencial/SM |
| 2 | Worker reivindica | `SELECT STATUS, LOCKEDBY, ATTEMPTS FROM …MAV_CONTEXT_JOBS` → `RUNNING`, owner preenchido, `attempts=1` | `cf logs mav-context-engine-worker` |
| 3 | Sem executor → falha limpa | `LASTERROR = 'no_executor_for_kind'`, `STATUS='QUEUED'` com `SCHEDULEDAT` futuro | log do worker |
| 4 | Tentativas esgotadas | `STATUS='FAILED'`, `ATTEMPTS = MAXATTEMPTS` | log do worker |
| 5 | Renderização final | **F7** — a fila não tem UI nesta frente (por desenho) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Contrato de DML diferente entre sqlite e HANA (`{changes}` × `rowCount`) faz o claim "sempre vencer" ou "nunca vencer" | Fila inoperante ou job duplicado — o defeito mais caro possível aqui | `affectedRows` único com unit (TC-F3-1) **e** probe contra HANA real na etapa de runtime, colando o shape observado (Diretiva 7 do PROMPT) |
| R2 | Worker multiplicado (escala horizontal futura) com claim correto mas reaper agressivo | Job vivo requeueado | Lease renovado a 1/3 do prazo; reaper só alcança lease vencida; fencing garante que o antigo não escreve. `instances: 1` nesta frente |
| R3 | Poll de N tenants × 5 s vira carga constante no HANA free | Consumo desnecessário em DEV | Intervalo e batch configuráveis; kill-switch; medir custo por ciclo na etapa de runtime e registrar no runbook |
| R4 | Leitor da plataforma indisponível no boot | Worker sem lista de tenants | Falha visível no log + retry no ciclo seguinte; nunca "assume lista vazia = sucesso" |
| R5 | `Jobs` sem executor acumulando `FAILED` em produção | Ruído | É o comportamento correto (P7) e some quando a F4 registra o primeiro executor; documentado no runtime doc |
| R6 | Migração do purge-sweep (DT-CTX-PURGE-QUEUE-01) parecer "destravada" por esta entrega | Reabrir dívida sem base | A fila é **por tenant**; o purge é operação de **provider** no sidecar — o gatilho da DT é reavaliado explicitamente na etapa final, com decisão registrada |

---

## 7. Checklist

- [ ] `grep -c "entity Jobs" db/schema.cds` → 1 · `npx cds compile db` exit 0 · 7 entidades ativas no modelo do tenant
- [ ] Fencing — guarda **E** call sites: predicado de posse em `srv/lib/job-queue.js:<linha>` **e** citado em `complete`/`fail`/`renewLease`/`releaseOnShutdown` (colar as 4 linhas); mutação M1 derruba TC-CTX-13b
- [ ] `grep -rn "db.run(" srv/ | grep -vE "lib/job-queue.js|lib/platform-reader.js"` → **0** fora dos 2 pontos únicos (P3/L5)
- [ ] `grep -cE "register\('(SCAN|DIGEST|EXPORT|INGEST)'" srv/worker/executors.js` → **0** (nenhum executor registrado — registry vazio por desenho, P4; a *definição* de `register()` existe e não conta)
- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **3** (2 blocos de `Sources`/F2 + 1 de `Jobs`/`windowFrom-To`)
- [ ] Registry de parâmetros: `WORKER_ENABLED`, `WORKER_POLL_INTERVAL_MS`, `WORKER_REAPER_INTERVAL_MS`, `WORKER_LEASE_SECONDS`, `WORKER_BACKOFF_BASE_SECONDS` documentados em `docs/runtime/job-queue.md` com defaults do **código**
- [ ] `npm test` → 0 FAIL (suítes F0–F2 sem regressão) · `npm run lint:docs` → exit 0
- [ ] Runtime us10-001: objetivos 1.3-2..6 com outputs colados (SQL bruto + logs do worker); shape de DML do HANA colado
- [ ] DT-CTX-TIER-FLOOR-01 reavaliada (fechada ou resíduo reescrito) e DT-CTX-PURGE-QUEUE-01 com decisão registrada

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Emenda do ROTEIRO §4.4 (§0.1: `scheduleNext`/`recovery` → F4) | `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 1 | Entidade `Jobs` + types (§2) | `db/schema.cds` |
| 2 | `affectedRows` + backoff + units (TC-F3-1/2) | `srv/lib/job-queue.js`, `test/lib/test-job-queue.js` |
| 3 | Mecânica completa: claim/lease/fencing/reaper/shutdown (§4.1) | `srv/lib/job-queue.js`, `srv/lib/errors.js` |
| 4 | Leitor da plataforma (§4.2) | `srv/lib/platform-reader.js` |
| 5 | Worker + registry vazio (§4.3) | `srv/worker/index.js`, `srv/worker/executors.js` |
| 6 | Integração + mutações M1–M3 (§5.1) | `test/integration/test-worker-lifecycle.js` |
| 7 | Módulo no MTA (§4.4) | `mta.yaml` |
| 8 | Doc de runtime (categoria A) + runbook | `docs/runtime/job-queue.md`, runbook |
| 9 | Build, deploy, smoke real da cadeia (§5.2), probe de DML no HANA | — |
| 10 | Reavaliar as 2 DTs; suítes e lints finais | registries |

---

**§9 Frontend — não se aplica:** a F3 é infraestrutura de execução, sem app UI5 (a fila ganha superfície visível na F7, se e quando houver caso de uso de operação).
