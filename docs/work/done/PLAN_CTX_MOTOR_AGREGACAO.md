# PLAN — Motor de regras M3: agregação por janela com estado persistido (ADR-0035)

**TL;DR:** Materializa a [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md): o motor ganha o tipo `aggregate` — cópia adaptada do matcher da referência (`sentinel/srv/lib/aggregate-matcher.js`, 123 linhas) com janela tumbling ancorada na época sobre o `occurredAt`, `groupBy` por chaves planas do vocabulário, métricas `count`/`distinctCount` e threshold `{gte|gt|eq, value}` — com as DUAS correções estruturais que o batch do MCE exige: **estado numa entidade nova** `AggregateStates` (a memória em Map da origem no caminho batch não soma janelas repartidas entre lotes) e **fire-once por UPDATE condicional** `WHERE fired = false` (vencedor por linhas afetadas — o padrão do claim da fila e do flush realtime da origem). O disparo vira `Finding` normal apontando o evento-gatilho, com cooldown/supressão intactos. Validação do bloco na ESCRITA (threshold.op desconhecido é RECUSADO — na origem caía silenciosamente em `gte`, defeito nº 6; `aggregate` sem `when` é RECUSADO — nº 9). `dryRunRule` simula agregação com estado efêmero da chamada. Portabilidade medida (2026-08-21): **4 das 7 regras aggregate do corpus** portáveis já com o vocabulário M2 (as 3 restantes bloqueadas por conector CF/CPI inexistente).
**Status:** Executado *(aprovado pelo operador em 2026-08-21, no mesmo ato em que aceitou a ADR-0035 e autorizou a execução do PROMPT)*

> **✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-21.** Entregue como planejado: matcher puro, terceiro modo no `compile` com validação estrutural na escrita (10 recusas nomeadas), ramo de agregação no classificador, `dryRunRule` com estado efêmero, doc de API + coleção de requests. Suíte **52/52**, `npm run lint` sem erros, **12 mutações discriminadas** (M-AGG-1..12) com reversão conferida por hash. No DEV (HANA), cadeia §5.2 completa: escrita recusando `threshold.op` inválido, snapshot publicado carregando o bloco, contagem e disparo único com o gatilho correto, fire-once entre execuções, dry-run sem tocar o estado, rajada **repartida entre execuções** cruzando o limiar, evento **atrasado de 3 dias** contando sem realarmar, merge de distintos **somando sob concorrência**, estado de matriz **desativada** expurgado e compensação devolvendo a contagem ao valor real.
>
> **O que a execução ensinou.** A entrega passou por **duas revisões adversariais** e as duas acharam defeitos com a suíte verde — a segunda achou-os **dentro das correções da primeira**:
>
> 1. **O snapshot descartava o bloco `aggregate`** (F3): `buildDefinition` só propagava `when`, e o 1º smoke deu 5 achados para 5 eventos com `AggregateStates` vazia. Nenhum teste de unidade pegava, porque todos compilavam a definição direto, sem passar pela publicação.
> 2. **Um teste meu não discriminava** (F5): a 1ª versão do TC-AGG-9 passava com a mutação aplicada — o cache em memória barrava o 2º disparo antes de o `UPDATE ... WHERE fired = false` ser exercitado.
> 3. **1ª revisão adversarial — 3 defeitos** (F8/F9/F10): limiar decidido pela parcela em memória; expurgo pela idade da janela matando estado de evento atrasado no mesmo fecho que o criava; `fired` gravado antes do achado sem compensação.
> 4. **O texto da ADR carregava o defeito do expurgo**: a r.6 mandava expurgar por início de janela, critério que contradiz a r.3 da própria ADR. Corrigido por adendo datado em `## Observações`, sem tocar o corpo — a decisão não mudou, só o sinal que identifica janela encerrada.
> 5. **2ª revisão adversarial, sobre as CORREÇÕES — mais 4** (F13..F16): a correção do limiar **não valia para `distinctCount`** (reescrita do conjunto = *lost update*, com a releitura medindo a própria sobrescrita); a compensação desfazia o disparo **mas não a contagem** (com `eq`, falso negativo permanente causado pelo próprio mecanismo de compensação); o expurgo só alcançava matriz elegível para a fonte varrida, deixando **estado órfão imortal** numa tabela isenta de retenção; e o estágio **não reserva o evento**, então duas execuções sobrepostas contam o mesmo evento duas vezes.
> 6. **O runtime pegou o que teste nenhum pegaria** (F18): o compare-and-swap escrito para corrigir o F13 comparava um `LargeString` — e **NCLOB não é comparável no HANA**. Passava 51/51 em SQLite e mataria toda regra `distinctCount` no **segundo** evento de cada grupo, porque a primeira escrita usa `IS NULL`, que não é comparação. O token do CAS virou `count`; a armadilha virou `pitfalls.md §3.1b` e uma guarda executável (`TC-GRD-15`) que varre o CSN e proíbe coluna `LargeString` dentro de `.where(...)`.
>
> **Três lições que valem além desta entrega:** (a) **corrigir é escrever código novo, e código novo merece a mesma desconfiança** — 3 dos 4 defeitos da 2ª onda estavam dentro das correções da 1ª; (b) **guarda só vale com teste que cai quando ela sai** — TC-AGG-12 passava com o critério certo *e* com o errado até o fixture parar de igualar `lastEventAt` a `windowStart`; (c) **fixture que emula um escritor impossível mede ficção** — dois casos (um de teste, um de probe) só ficaram honestos quando o escritor injetado passou a mover o mesmo token que o produto move.
>
> **Fora de escopo, com decisão registrada:** `DT-CTX-CLASSIFY-EVENT-LEASE-01` (🔴 reserva de evento no estágio — as duas saídas têm custos opostos e a escolha é de arquitetura) e `DT-CTX-DRYRUN-SAMPLE-ORDER-01` (🟠 amostra da simulação sem `ORDER BY`).
**Dependências:** [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (Aceita — decisões D-D/D-E; este PLAN materializa, não re-decide) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) regra 4 (o FORMATO do bloco `aggregate` já é decidido — "herda desta ADR o formato sem novo debate") · [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (`groupBy`/`distinctField` só endereçam o catálogo) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (padrão de escrita condicional) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz na chave do estado; Finding por matriz) · M1+M2 executados ([done/PLAN_CTX_MOTOR_DSL.md](PLAN_CTX_MOTOR_DSL.md), [done/PLAN_CTX_MOTOR_VOCABULARIO.md](PLAN_CTX_MOTOR_VOCABULARIO.md)) — dialeto, catálogo e vocabulário **já existem**.
**Escopo:** Schema (1 entidade NOVA — `resources.tgz`!) | Service lib (`rule-evaluator.js` modo aggregate na escrita, `aggregate-matcher.js` NOVO, `classifier.js` integração, `retention.js` registro) | Service (`dryRunRule`) | Testes | Docs de API. **Sem worker novo** (roda dentro do classifyPending existente). **Sem app UI5** (autoria visual é M4). **Sem métricas além de count/distinctCount** (fora por ADR).
**Arquivos afetados:**
- `db/schema.cds` — **NOVA** entidade `AggregateStates` (PK composta `matrix, rule, windowStart, groupHash`)
- `srv/lib/aggregate-matcher.js` — **NOVO**: cópia adaptada do matcher (pertencimento de janela, chave do estado, incremento count/distinct, decisão de threshold) — PURO, estado via parâmetro
- `srv/lib/rule-evaluator.js` — `assertAggregateShape` (escrita) + `compile()` reconhece o modo aggregate (devolve `{kind:'aggregate', when, aggregate, test}`)
- `srv/lib/classifier.js` — ramo aggregate no laço de eventos + flush race-safe + fires viram Findings + expurgo de janelas mortas no fecho
- `srv/lib/retention.js` — `AggregateStates` em `RETENTION_EXEMPT` (quem apaga é o próprio estágio)
- `srv/service.js` — `dryRunRule` com agregação efêmera
- `test/lib/test-aggregate-matcher.js` (**NOVO**) e `test/integration/test-aggregate-flow.js` (**NOVO**)
- `docs/api/01_Motor_de_Regras.md` + `docs/api/requests/01_motor_de_regras.http`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A ADR-0035 decide; este PLAN materializa** (6 regras: dialeto do bloco; validação na escrita; janela = função do instante do evento; estado por (matriz, regra, janela, grupo); fire-once por escrita condicional; ciclo de vida do estado) | Nenhuma etapa re-discute janela deslizante, estado em memória ou dedupe por Findings |
| P2 | **O formato do bloco é herdado** (ADR-0033 r.4) e o `when` da regra aggregate é a MESMA árvore do dialeto — avaliada pelo `evaluateWhen` existente, intocado | `rule-evaluator.js` ganha reconhecimento do modo, nunca semântica nova de folha |
| P3 | **Cópia adaptada com fonte citada, nunca import** (`sentinel/srv/lib/aggregate-matcher.js`, 123 linhas) — com as correções da ADR: `threshold.op` desconhecido RECUSADO na escrita (origem: fallback silencioso p/ `gte`, `aggregate-matcher.js:101-103`, defeito nº 6 do doc 08); `aggregate` sem `when` RECUSADO na escrita (origem: nunca dispara em silêncio, `:42`, defeito nº 9); SEM fallback de relógio de parede (origem usa `new Date()` quando o record não tem timestamp — no MCE `occurredAt` é `not null` por modelo, `db/schema.cds:435`) | O veredito de janela/contagem de material VÁLIDO é idêntico à origem; muda só o que ENTRA e onde o estado vive |
| P4 | **`groupBy`/`distinctField` = chaves planas do catálogo** (ADR-0034; na origem eram dot-paths do achatamento) | Validação de escrita consulta `catalogFields()` — chave fora do catálogo é recusada nomeando-a |
| P5 | **Fire-once no BANCO** — `UPDATE ... SET fired=true WHERE ... AND fired=false`, vencedor = linhas afetadas (padrão já provado no produto: claim da fila `job-queue.js:106-108`; contrato de DML medido: rows só com SELECT/WITH/CALL — usar `changes ?? rowCount`) | Nenhuma decisão de disparo em memória; o perdedor da corrida NÃO insere Finding |
| P6 | **Matriz na chave do estado** (divergência DELIBERADA da origem, onde `matrix_id` ficava fora e o escopo era do caller): no MCE a unidade de avaliação/achado é a matriz (ADR-0024 d.6, dedup `(event, rule, matrix)`) e o classifier itera por matriz | `AggregateStates` PK = `(matrix, rule, windowStart, groupHash)`; a mesma regra em 2 matrizes conta 2× — coerente com "2 achados do mesmo evento" |
| P7 | **Corpus**: 4/7 aggregates da referência portáveis com o vocabulário M2 (`AUTH_CLIENT_AUTH_FAILED_BURST`, `MASS_ROLE_REVOKE`, `MASS_SUBACCOUNT_DELETE_PROD`, `MASS_USER_DELETE` — todos AUDITLOG, só renomear campos p/ chaves planas); 2 bloqueados por conector CF, 1 por CPI | O porte em si é M5; este PLAN entrega o motor e usa as 4 como fixtures de teste |
| P8 | **Execução sob o protocolo do PROMPT_GUIDE §10** | Paradas só pela lista fechada §10.2 |

---

## 1. Contexto

### 1.1 Estado atual

- **O produto não tem agregação nenhuma**: `grep -i aggregate srv/` → 0 ocorrências. `compile()` (`srv/lib/rule-evaluator.js:407-465`) tem um único branch de modo (`def.when !== undefined` → árvore; senão v1); um snapshot `{type:'aggregate', when, aggregate}` HOJE é aceito como árvore comum — o bloco `aggregate` é **silenciosamente ignorado** (chaves de topo desconhecidas não são validadas) e a regra dispara por evento individual, o que seria um falso positivo grave se alguém publicasse esse conteúdo.
- **O classificador é batch particionado**: `classifyPending` (`srv/lib/classifier.js:248`) processa lotes de 500 (`DEFAULT_BATCH:49`) sobre `classifiedAt IS NULL` (`:312-315`), com 4 chamadores possíveis para a MESMA fonte (SCAN `scan.js:232`, INGEST `ingest.js:115`, ARCHIVE-replay `archive.js:449`, WATCHDOG `watchdog.js:263`) e sem dedupe de job por fonte no INGEST — concorrência real existe; a proteção atual é a UNIQUE de Findings engolida (`:351-354`) e o `WHERE classifiedAt: null` (`:326,:388`).
- **Finding e cooldown**: INSERT com `(event, rule, matrix, versionNo, criticality, status, detectedAt)` (`:341-350`), UNIQUE `(event, rule, matrix)` (`db/schema.cds:536`); cooldown por `(matrix, rule, source)` em `CooldownStates` (`db/schema.cds:571-582`), achado dentro da janela nasce `SUPPRESSED` (`:336,:348`).
- **A referência resolve o problema em dois caminhos**: batch com `Map` in-memory descartado por job (o defeito estrutural que a ADR rejeita: comentário da própria origem declara `state.fired` in-memory como "o único guard"; janela repartida entre 2 jobs não soma) e realtime com tabela `AggregateCounters` + UPSERT `DO UPDATE ... WHERE fired = false`, vencedor por `affectedRows > 0` (`aggregate-store.js:114-189`) — este segundo é o modelo que a ADR-0035 adota para o batch do MCE.
- **Retenção**: entidade nova exige entrada em `RETENTION_OWNED` ou `RETENTION_EXEMPT` (justificativa ≥ 20 chars) senão `test-retention-coverage` TC-RET-1a falha nomeando-a; a ordem do mapa OWNED é invariante de expurgo (`srv/lib/retention.js:23-31`).
- **Schema até os tenants**: entidade nova = schema change = `resources.tgz` no build (guard `scripts/check-build-resources.js`) + `cds-mtx upgrade` no deploy.

### 1.2 Problema

Sem agregação, o produto não expressa a família de detecção por LIMIAR — rajada de autenticação falhada, revogação em massa, deleção em massa — exatamente as regras de maior valor do corpus de referência (as `MASS_*` e `*_BURST`). E o perigo é ativo, não só ausência: conteúdo aggregate colado numa regra HOJE é aceito e dispara **por evento individual** (o bloco é ignorado em silêncio), transformando uma regra de "10 falhas em 10 minutos" em alarme a cada falha. M2 entregou o vocabulário que essas regras consomem (`principalRef`, `targetUserId`, `isSystemUser`, `objectTypeNorm`); falta o motor que conta.

### 1.3 Objetivo (verificável)

- Publicar uma regra `{when, aggregate:{window:'10m', groupBy:['principalRef'], metric:'count', threshold:{op:'gte', value:3}}}` numa matriz ativa; semear 3 eventos do mesmo `principalRef` na mesma janela e 2 de outro → `classifyPending` real produz **exatamente 1 Finding** (do grupo que cruzou), apontando o evento-gatilho; re-executar a classificação → **0 Findings novos** (fire-once persistido).
- `SELECT` bruto em `MAV_CONTEXT_AGGREGATESTATES` mostra a linha com `count=3, fired=true` e a do outro grupo com `count=2, fired=false`.
- Escrita de bloco inválido (threshold.op `'lt'`, groupBy com chave fora do catálogo, aggregate sem when) → 400 `rule_definition_invalid` nomeando o campo.
- `dryRunRule` com a mesma definition sobre janela de eventos → `matched` = nº de GRUPOS que cruzariam (estado efêmero, nada persistido).
- `npm test` = baseline 49 + 2 suítes novas, 0 fail; mutações discriminam com revert por hash.

---

## 2. Modelo de dados

```cds
/**
 * Estado parcial de agregação (ADR-0035) — memória entre lotes do classificador.
 *
 * PK composta SEM surrogate (padrão CooldownStates): a chave É o escopo de
 * contagem — (matriz, regra, início-da-janela, hash-do-grupo). A matriz entra
 * por decisão (ADR-0035 r.4): a unidade de avaliação e de achado é a matriz.
 *
 * NÃO é histórico: janela encerrada é estado morto, expurgado pelo próprio
 * estágio de classificação (RETENTION_EXEMPT). Reclassificação deliberada
 * (replay) reconstrói do zero.
 */
entity AggregateStates {
  key matrix       : Association to RuleMatrices not null;
  key rule         : Association to Rules not null;
  key windowStart  : Timestamp not null;        // floor(occurredAt / windowMs) * windowMs
  key groupHash    : String(64) not null;       // sha256 dos valores do groupBy, na ordem
      count        : Integer not null default 0;
      distinctJson : LargeString;               // JSON array dos valores distintos (só distinctCount)
      fired        : Boolean not null default false;
      lastEventAt  : Timestamp;
}
```

Sem exposição OData (entidade interna do estágio — não entra em `srv/service.cds`; o teste C1 do model-coverage só fotografa entidades EXPOSTAS).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AggregateStates` | **NOVA (criada neste PLAN)** | `db/schema.cds` (após `CooldownStates`) |
| `CooldownStates` (molde de PK composta) | **Existente** | `db/schema.cds:571-582` |
| `classifyPending` | **Existente** | `srv/lib/classifier.js:248` |
| `compile()` / branch de modos | **Existente** | `srv/lib/rule-evaluator.js:407-465` |
| `catalogFields()` (validação de groupBy) | **Existente** | `srv/lib/rule-attributes.js:40` |
| `RETENTION_EXEMPT` | **Existente** | `srv/lib/retention.js:134-153` |
| `isUniqueViolation` | **Existente** | `srv/lib/errors.js` (usada em `classifier.js:351`) |
| `aggregate-matcher.js` (MCE) | **NOVO (cópia adaptada)** | `srv/lib/aggregate-matcher.js` |
| Fonte da cópia | **Referência (leitura, nunca require)** | `sentinel/srv/lib/aggregate-matcher.js` (123 linhas) + `aggregate-store.js:114-189` (flush) |

---

## 3. Arquitetura — decisões

### 3.1 Onde a agregação roda: dentro do laço existente do classifyPending

| Critério | **A — ramo no laço de eventos do classifyPending** | B — segundo estágio/worker próprio |
|---|---|---|
| Partição/concorrência | herda o regime já provado (lotes, 4 chamadores, `classifiedAt`) | novo predicado de pendência + nova corrida a resolver |
| Consistência com evento | o MESMO evento avaliado uma vez para event-rules e aggregates | evento visitado 2× (2 estágios), janela entre eles |
| Custo | +1 ramo e 1 flush por lote | job kind novo (executor no enum + registry + retention + telemetria) |

**Opção B rejeitada:** duplica a mecânica de pendência que o ADR-0016 manda existir uma vez, e um `JobKind` novo dispara o TC-OCP-7 (executor + política) sem ganho — a agregação consome os MESMOS eventos pendentes.
**Opção A escolhida:** dentro do laço, entradas com `kind:'aggregate'` incrementam estado em memória DO LOTE (cache de leitura), e o **flush por lote** persiste com escrita condicional; fires confirmados viram Findings no mesmo lote. Invariante protegido: o evento é marcado `classifiedAt` SÓ depois do flush do lote que o contou (falha de flush → lote inteiro re-executa pela fila — idempotente porque incrementos são re-aplicados sobre janela recarregada... **não**: re-execução re-contaria. Ver §3.2 — o incremento é idempotente POR EVENTO via recarga do estado ANTES do lote e delta calculado do lote; a proteção contra recontagem é o `classifiedAt IS NULL`: evento já marcado não volta ao lote. Falha DEPOIS do flush e ANTES do `classifiedAt` = janela de recontagem rara → contagem para MAIS, nunca para menos; o fire-once impede alarme duplicado; declarado em Riscos R2).

### 3.2 Tabela de corrida — quem escreve o estado e quem decide o disparo

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `classifyPending` via SCAN | cadência da fonte (≥ 15 min) | eventos `classifiedAt IS NULL` da fonte | `AggregateStates` UPSERT + `fired=true` condicional; `Findings` INSERT |
| `classifyPending` via INGEST (push) | por entrega | idem | idem |
| `classifyPending` via WATCHDOG | tick da política | idem | idem |
| `classifyPending` via ARCHIVE-replay | ato do operador | idem | idem |

Dois caminhos simultâneos para a MESMA fonte são possíveis (INGEST não tem guarda de job vivo). A corrida se resolve em DUAS camadas, ambas no banco: (1) **incremento**: `UPDATE AggregateStates SET count = count + :delta ...` por chave (não read-modify-write de count); em `distinctCount`, merge do JSON com last-write-wins — subcontagem rara aceita pela ADR (consequência declarada); (2) **disparo**: `UPDATE ... SET fired = true WHERE <PK> AND fired = false` — quem afeta 1 linha insere o Finding; quem afeta 0, não. Estados diferentes para a mesma causa não existem: os dois caminhos gravam nas MESMAS linhas com as mesmas condições.

### 3.3 O contrato do matcher copiado (e o que muda na adaptação)

O `srv/lib/aggregate-matcher.js` do MCE é PURO como a origem (estado via parâmetro, zero I/O): `pertence(evento, when)` → usa `evaluateWhen` existente; `janelaDe(occurredAtMs, windowMs)` = `floor(ts/win)*win` (aritmética idêntica à origem); `chaveDoGrupo(normalized, groupBy)` = sha256 dos valores na ordem, ausente = `''` (idêntico); `aplicar(estado, evento, aggregate)` devolve `{ delta, cruzou }` sem decidir disparo. Adaptações (todas DECLARADAS): nomes de chave planos; `occurredAt` obrigatório (sem fallback de relógio); limites de cardinalidade preservados (warn 10k, hard cap 1M); a decisão de `fired` NÃO vive no matcher — vive no flush do classifier (escrita condicional), porque é lá que existe banco.

### 3.4 Validação na escrita e compile()

`assertAggregateShape(def)` no `rule-evaluator.js`, chamada por `compile()` quando `def.aggregate !== undefined` (novo terceiro modo): exige `when` presente (e o valida com `assertShape` existente), `window` `^\d+(m|h)$` ≤ 1440 min, `groupBy` array não-vazio de chaves ∈ catálogo (injeção: `compile` não pode importar rule-attributes [ciclo]; a lista de chaves válidas entra por parâmetro `opts.knownKeys` — o service e o pack-sync passam `catalogFields().map(f=>f.key)`; sem `opts.knownKeys` a validação de pertencimento é PULADA com a estrutural mantida — declarado no contrato), `metric ∈ {count, distinctCount}`, `distinctField` obrigatório/proibido-no-groupBy, `threshold.op ∈ {gte,gt,eq}`, `value` inteiro > 0. `compile()` devolve `{kind:'aggregate', field:null, operator:null, aggregate, test:(ev)=>evaluateWhen(when,ev)}` — `test` responde "este evento é material?" (o disparo é do classifier). Consumidores existentes que só chamam `.test()` continuam funcionando (dryRun v1 conta matches de material). Snapshot com `aggregate` E discretas → recusa (mesmo guard de modos).

### 3.5 Fluxo (ASCII)

```
evento pendente ──casa when?──► não ─► (só event-rules seguem)
      │ sim
      ▼
janela = floor(occurredAt/window)·window        grupo = sha256(groupBy vals)
      │
      ▼   (memória do lote: cache lido de AggregateStates no início)
count++ / distinct.add(hash)  ──► cruzou threshold pela 1ª vez no lote?
      │                                   │ sim: candidato a fire (evento-gatilho anotado)
      ▼ (fim do lote)                     ▼
FLUSH: UPDATE count=count+δ / merge distinctJson
       UPDATE fired=true WHERE PK AND fired=false ──1 linha──► INSERT Finding(gatilho, rule, matrix)
                                        └─0 linhas─► perdeu a corrida: sem Finding
marcar classifiedAt do lote  ─►  expurgo: DELETE windowStart < now − 1440m − folga
```

---

## 4. Implementação

### 4.1 `db/schema.cds` — entidade nova (§2) + `srv/lib/retention.js`

`AggregateStates` como no §2, logo após `CooldownStates` (mesmo estilo). Em `RETENTION_EXEMPT`: `AggregateStates: 'estado de janela de agregação — expurgado pelo próprio estágio de classificação no fecho de cada execução (windowStart < agora − janela máxima − folga); janela encerrada é estado morto, não histórico'`.

### 4.2 `srv/lib/aggregate-matcher.js` (NOVO — cópia adaptada, §3.3)

Módulo puro, sem `@sap/cds`. Exporta `janelaDe`, `chaveDoGrupo`, `aplicar`, `WINDOW_RE`, `MAX_WINDOW_MINUTES = 1440`, `DISTINCT_WARN = 10_000`, `DISTINCT_HARD_CAP = 1_000_000`. Header cita a fonte (`sentinel/srv/lib/aggregate-matcher.js` + `aggregate-store.js`) e as adaptações.

### 4.3 `srv/lib/rule-evaluator.js` — `assertAggregateShape` + terceiro modo em `compile()` (§3.4)

Antes/depois no branch de modos (`:407-465`): novo `if (def.aggregate !== undefined)` ANTES do branch `when` (aggregate exige when; a ordem garante que o bloco nunca é ignorado de novo). Recusas com `invalidDefinition` nomeando o campo (`aggregate.window`, `aggregate.groupBy[1]`, …).

### 4.4 `srv/lib/classifier.js` — integração (§3.1/§3.2)

No `loadEligibleMatrices`, entradas compiladas ganham `kind`; `classifyPending`: (a) carregar estados das janelas vivas das regras aggregate da fonte no início (`SELECT ... WHERE matrix IN ... AND windowStart >= now − maxWindow − folga`); (b) no laço, ramo aggregate: material → aplicar no cache com delta por chave; candidato a fire = primeira travessia no lote com `fired=false` no cache; (c) pós-laço, POR CHAVE suja: `UPDATE count/distinctJson` (INSERT em UNIQUE-violation → re-UPDATE — padrão INSERT-or-UPDATE do repo); para candidatos: `UPDATE fired WHERE fired=false` → vencedor INSERT Finding `{event: gatilho, rule, matrix, versionNo, criticality: effectiveCriticality, status: cooldown ? 'SUPPRESSED' : 'NEW', detectedAt}` (UNIQUE engolida como hoje) + arma cooldown se notificável (mecânica existente intacta); (d) `classifiedAt` do lote DEPOIS do flush; (e) fecho da execução: `DELETE FROM AggregateStates WHERE windowStart < cutoff` (call site do EXEMPT).

### 4.5 `srv/service.js` — `dryRunRule` (escopo mínimo)

Definition com `aggregate`: avaliar com estado efêmero (Map da chamada, mesmo `aplicar`): `evaluated` = eventos lidos, `matched` = nº de grupos que cruzariam, `sample` = evento-gatilho de cada grupo (até o teto atual). Nada persiste (contrato "função PURA" do dry-run preservado).

### 4.6 Docs

`01_Motor_de_Regras.md`: seção do modo aggregate (bloco, semânticas, janela/borda declarada, fire-once, interação com cooldown e `firstMatchWins` — aggregate participa da ordem como qualquer vínculo, mas só dispara no cruzamento); `.http`: escrita válida, 3 recusas, dryRun aggregate.

---

## 5. Testes

### 5.1 Cenários

`test/lib/test-aggregate-matcher.js` (unit puro) e `test/integration/test-aggregate-flow.js` (cds.test, molde `test-rule-motor.js`):

| # | Cenário | Esperado |
|---|---|---|
| TC-AGG-1 | janela: aritmética de pertencimento (10m: 10:07→[10:00,10:10); borda 10:09:59 vs 10:10:00) | janelas distintas; função pura e idêntica à da origem |
| TC-AGG-2 | chave do grupo: ordem dos valores; campo ausente = `''`; grupos distintos não se misturam | hashes estáveis |
| TC-AGG-3 (guard) | escrita: window `'10x'`/`'2000m'`, groupBy `[]`/chave fora do catálogo, metric `'sum'`, distinctField no groupBy, threshold.op `'lt'`, value `0`/`1.5`, aggregate SEM when | `rule_definition_invalid` nomeando o campo, nos 8 casos |
| TC-AGG-4 (correção) | `threshold.op: 'banana'` | RECUSADO na escrita (na origem caía em `gte` silencioso — defeito nº 6) |
| TC-AGG-5 | count: 3 eventos mesmo grupo cruza `gte 3`; 2 não; `eq` dispara exatamente no N-ésimo | vereditos idênticos à origem |
| TC-AGG-6 | distinctCount: 3 eventos com 2 valores distintos não cruza `gte 3`; valor null não conta; teto duro trunca com aviso | idem |
| TC-AGG-7 (**partição**) | integração: 2 eventos num lote, 1 no lote seguinte (mesma janela/grupo, `batch:2`) | o 3º evento cruza — o estado SOMOU entre lotes (o defeito estrutural da origem batch não existe aqui) |
| TC-AGG-8 (**fire-once**) | integração: threshold cruzado → 1 Finding; re-execução da classificação sobre eventos novos do MESMO grupo/janela | 0 Findings novos; `fired=true` persistido |
| TC-AGG-9 (**corrida**) | 2 flushes concorrentes simulados sobre a mesma chave (UPDATE condicional direto) | exatamente 1 vencedor (1 linha afetada + 0) |
| TC-AGG-10 | Finding do disparo: aponta o evento-gatilho, `versionNo` do snapshot, criticality efetiva, cooldown arma e suprime o próximo disparo de OUTRA janela | ciclo de achado intacto |
| TC-AGG-11 (retrocompat) | matriz mista (event-rules + aggregate): event-rules continuam com vereditos idênticos; `firstMatchWins` corta como hoje | suítes vizinhas verdes sem editar asserções |
| TC-AGG-12 | expurgo: estados de janela morta somem no fecho; janela viva permanece | guarda + call site |
| TC-AGG-13 | dryRun aggregate: grupos que cruzariam; nada persistido (`AggregateStates` vazia após) | função pura |
| TC-AGG-14 (fixtures do corpus) | as 4 regras portáveis (P7) traduzidas para chaves planas compilam e produzem os vereditos esperados sobre fixtures sintéticas | conteúdo real exercita o motor |

**Mutações de prova** (revert por hash): **M-AGG-1** remover `WHERE fired = false` do UPDATE de disparo → TC-AGG-8/9; **M-AGG-2** restaurar fallback silencioso de `threshold.op` → TC-AGG-4; **M-AGG-3** trocar a âncora da janela para o relógio do processo → TC-AGG-1; **M-AGG-4** decidir fire no cache em memória (ignorar linhas afetadas) → TC-AGG-9; **M-AGG-5** remover o expurgo do fecho → TC-AGG-12.

### 5.2 Cadeia de observação — regra de rajada, da escrita ao achado único (DEV)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Escrita recusa bloco inválido | `POST /main/Rules` com threshold.op `'lt'` → **400** nomeando `aggregate.threshold.op` | `assertAggregateShape` |
| 2 | Publicação carrega o bloco | **SQL bruto**: `RuleVersions.DEFINITION` da regra publicada contém `"aggregate"` | snapshot |
| 3 | Estado conta | semear 3+2 eventos (2 grupos, mesma janela) na fonte real + `classifyPending` no droplet → **SQL bruto**: `MAV_CONTEXT_AGGREGATESTATES` com `count=3, fired=true` e `count=2, fired=false` | matcher/flush |
| 4 | Achado único com gatilho | `MAV_CONTEXT_FINDINGS`: **1** linha, `event_ID` = 3º evento do grupo vencedor | fires→Findings |
| 5 | Fire-once atravessa execuções | 4º evento do mesmo grupo + nova classificação → Findings continua **1**; `count=4` | escrita condicional |
| 6 | dryRun simula sem tocar estado | `dryRunRule` com a mesma definition → grupos cruzando; `AggregateStates` inalterada (SQL) | §4.5 |
| — | Limpeza | material semeado removido (padrão dos probes M1/M2) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Schema change não chega aos tenants (bit conhecido do build Windows) | `invalid column name` em runtime com deploy verde | guard `check-build-resources` + conferir `resources.tgz` dentro do mtar (receita M1) |
| R2 | Falha entre flush e `classifiedAt` re-conta eventos do lote na re-execução | contagem para MAIS (nunca para menos); com fire-once, sem alarme duplicado — no pior caso um disparo antecipado legítimo | janela declarada; TC-AGG-8 prova que não duplica Finding |
| R3 | `distinctJson` cresce com o grupo (LargeString) | linha grande em grupo patológico | teto duro 1M herdado (trunca com aviso) + expurgo por janela |
| R4 | Corrida de merge de distintos entre chamadores concorrentes | subcontagem rara (consequência aceita na ADR) | declarada; fire-once não depende dela |
| R5 | Regra aggregate publicada ANTES desta entrega (bloco ignorado = alarme por evento) | falso positivo em massa | medição na ETAPA 0: corpus do tenant não tem aggregate publicado (grep no snapshot); a partir da entrega, a escrita valida |
| R6 | Cooldown por (matrix, rule, source) suprime disparos de GRUPOS diferentes da mesma regra | rajadas simultâneas de 2 principals → 2º achado nasce SUPPRESSED | comportamento herdado da mecânica existente; declarado na doc; refinamento por grupo é decisão futura de conteúdo |

---

## 7. Checklist

- [ ] `grep -n "AggregateStates" db/schema.cds srv/lib/retention.js srv/lib/classifier.js` → entidade + EXEMPT + call site do expurgo (guarda E call site)
- [ ] `grep -n "fired = false\|fired: false" srv/lib/classifier.js` → o UPDATE condicional existe e é o ÚNICO decisor de disparo; `grep -c "changes ?? rowCount\|rowCount ?? changes" srv/lib/classifier.js` → ≥1 (contrato de DML)
- [ ] `grep -n "assertAggregateShape" srv/lib/rule-evaluator.js srv/service.js srv/lib/pack-sync.js` → guarda + call sites com `knownKeys`
- [ ] `grep -rn "require.*sentinel" srv/ test/` → 0; cabeçalho do matcher cita a fonte da cópia
- [ ] `npx cds compile db/ --to sql | grep -i AGGREGATESTATES` → DDL presente; build com `resources.tgz` conferido
- [ ] `npm test` → 49 + 2 novas, 0 fail; 5 mutações discriminaram com revert por hash; `npm run lint` → 0 erros
- [ ] Cadeia §5.2 completa no DEV com material limpo

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Entidade + retenção (§4.1) | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | Matcher puro por cópia adaptada (§4.2) | `srv/lib/aggregate-matcher.js` |
| 3 | `assertAggregateShape` + modo aggregate no `compile()` (§4.3) | `srv/lib/rule-evaluator.js`, call sites (`service.js`, `pack-sync.js`) |
| 4 | Integração no classificador (§4.4) | `srv/lib/classifier.js` |
| 5 | dryRun com estado efêmero (§4.5) | `srv/service.js` |
| 6 | TC-AGG-1..14 + mutações M-AGG-1..5 (§5.1) | `test/lib/test-aggregate-matcher.js`, `test/integration/test-aggregate-flow.js` |
| 7 | Docs de API + requests (§4.6) | `docs/api/…` |
| 8 | Suítes/lints vs baseline; deploy DEV (schema change!) + cadeia §5.2; sincronização de registries e arquivamento | — |

*Sem seção 9 — a mudança não inclui app UI5 (autoria visual do bloco aggregate é M4).*
