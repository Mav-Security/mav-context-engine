# PLAN — Arquivamento contínuo (F6b): RAW por staging, job ARCHIVE por janela, archive-before-purge fail-closed e bucket do próprio cliente

**TL;DR:** Materializa a F6b ([ROTEIRO §4.7b](../../ROTEIRO_IMPLEMENTACAO.md), decisões travadas no [master §4.6](../PLAN_CTX_MASTER.md), Revisão 8): o payload **cru** de cada evento passa a ser capturado **na ingestão** (staging em HANA, vida curta = até o arquivamento), um job **`ARCHIVE`** consolida janelas diárias fechadas em NDJSON+manifest no Object Store (registry-first, idempotente por janela, com `part` para retardatários), e o expurgo de `Events` — hoje **desligado de propósito** (`RETENTION_EVENTS_DAYS=0`, gate F6b em `srv/lib/retention.js:98-104`) — só passa a rodar sob o invariante **archive-before-purge fail-closed**: linha só sai se a janela dela estiver coberta por arquivo **confirmado** (`Sources.archiveWatermarkTo`). Modo avançado: destino = Object Store do **próprio cliente** via Destination `MAV.connectorType=ARCHIVE` (tenant-aware, credencial nunca custodiada, probe com objeto-sonda). Resultado observável: TC-CTX-25 (janela sem arquivo → purge bloqueado + alerta; com arquivo → purge; replay do NDJSON reconstrói a janela pelo dedupe da UNIQUE) e TC-CTX-26 (objetos no bucket DO cliente, credencial revogada → job falha tipado e purge segue bloqueado).
**Status:** Executado *(aprovado pelo operador em 2026-08-19; executado e validado em runtime no mesmo dia — ver nota de fecho abaixo)*
**Dependências:** F6 executada ([PLAN_CTX_EVIDENCIA](PLAN_CTX_EVIDENCIA.md) — Object Store, registry-first, janitor, quotas) · F4/F4c executadas (portas de ingestão + retenção) · [PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md) (executor `RETENTION` + `RETENTION_OWNED` + gate de `Events`) · [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) (prefixo `t_<hash>/`, posse) · [ADR-0009](../../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) (registry-first, `expiresAt` obrigatório — **generalizado** aqui: o ledger ganha um 2º produtor, ver §3.2) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (kind novo na fila única) · [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (o mecanismo de resolução tenant-aware, aplicado a canal de SAÍDA no modo avançado) · [master §4.6](../PLAN_CTX_MASTER.md) (as 4 decisões (a)–(d) — este PLAN materializa, não re-decide).
**Escopo:** Schema (staging + watermark + enum) · Worker/Connectors (captura nos 2 executores de ingestão, `archive.js` novo, guard no `retention.js`) · Service (settings + 2 actions) · Docs de API + requests · Registro de parâmetros. **Sem app UI5 nesta entrega** (§9 removida — o passo opcional do wizard vive no repo `mav-context-engine-shell` e entra como ajuste da F7 DEPOIS de o contrato da action estabilizar; a validação TC-CTX-26 é integralmente de backend). **Fora de escopo (declarado):** enforcement de tier/pricing (F8 — aqui só o knob e o metering); corpus de ML consumidor (frente `PLAN_CTX_IA_SUGESTOES`, que depende desta); compressão/particionamento além de gzip+`part` (sem consumidor); UI do wizard (acima).
**Arquivos afetados:**
- `db/schema.cds` — **NOVA** entidade `RawStaging` (vida curta, 1:1 com `Events`); `Sources.archiveWatermarkTo` (espelho do `scanWatermarkTo` para o arquivo); `JobKind.ARCHIVE`; `ArtifactType.ARCHIVE_NDJSON`; `ObjectRegistry` generalizado (§3.2)
- `srv/connectors/scan.js` — captura do RAW no `onPage` (mesma passada do INSERT de `Events`)
- `srv/connectors/ingest.js` — idem para a porta push (o CloudEvent é o RAW)
- `srv/connectors/archive.js` — **NOVO**: executor `ARCHIVE` (janela → NDJSON+manifest → registry → watermark → limpa staging) + política `archive-schedule`
- `srv/connectors/index.js` — call sites: `executors.register('ARCHIVE', …)` + `policies.register('archive-schedule', …)`
- `srv/lib/retention.js` — guard **archive-before-purge** no sweep de `Events` (o gate deixa de ser só o knob)
- `srv/lib/tenant-storage.js` — cliente S3 a partir de Destination do tenant (modo avançado, credencial transitória)
- `srv/service.cds` / `srv/service.js` — `ArchiveSettings` (singleton) + actions `checkArchiveDestination` (sonda) e `replayArchive`
- `test/lib/test-archive.js` — **NOVO**: bateria TC-ARC; `test/lib/test-retention-coverage.js` e vizinhas — `RawStaging` entra no mapa de retenção (decisão OWNED/EXEMPT)
- `docs/api/04_Extracao_e_Evidencia.md` (ou seção própria em novo doc), `docs/api/requests/*.http`, `docs/runtime/ENVIRONMENT_PARAMS.md`, ROTEIRO §4.7b no fecho

---

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-19
>
> Par executado pelo [PROMPT_CTX_ARQUIVO_RETENCAO](PROMPT_CTX_ARQUIVO_RETENCAO.md) (ETAPAs 0–9). Entregues: `RawStaging` capturado nas **duas** portas de ingestão, executor `ARCHIVE` + política `archive-schedule`, `ObjectRegistry` generalizado para 2 produtores, guard **archive-before-purge** no sweep de `Events`, `ArchiveSettings` + 3 actions, cliente S3 efêmero por Destination, knob `ARCHIVE_RETENTION_DAYS` e metering de bytes. Suíte: **44/44** (bateria nova `test-archive.js` com 12 casos); 7 mutações com revert por hash (M1–M5 do PLAN + M6 da aresta de DELETE + M7 do payload da fila).
>
> **Porta 3 fechada no DEV (tenant `90ea880a`), cadeia inteira observada:**
>
> - **A política arquivou sozinha, janela a janela**, minutos após o deploy: 8 objetos NDJSON.gz (`2026-08-10` … `2026-08-17`) com `recordCount` **87 · 63 · 62 · 128 · 95 · 62 · 36 · 49** — batendo **exatamente** com a contagem de `Events` por dia UTC. Uma janela por tick, sempre a mais antiga não coberta.
> - **Bytes conferidos no bucket, não no registro:** `GET` + `gunzip` do objeto de 08-10 devolveu **87 linhas** e **9363 bytes**, iguais ao `recordCount`/`sizeBytes` declarados; `expiresAt` em **90 dias** (tier FREE valendo em produção) e `ConsumptionCounters.storageBytes = 9363`.
> - **Captura do RAW e ordem destrutiva:** fonte semeada com 3 linhas de staging → `[archive] … records=5 … staging-removido=3 destino=PROVIDER` → staging zerado **depois** do `STORED`, watermark em `2026-06-21`.
> - **Os dois portões do invariante, no mesmo sweep do worker real:** fonte SEM arquivo → `[retention] archive-before-purge: fonte … SEM arquivo confirmado — 4 linha(s) retida(s)` e **4 → 4** (nada perdido); fonte COBERTA → `cortada em 2026-06-21 (watermark) em vez de 2026-07-20 (knob)` e **10 → 0**.
> - **Replay real:** `mode: 'replay'` sobre o objeto arquivado restaurou **0 → 5** eventos com os `eventId` originais — o que também prova o `GetObject` em streaming contra o binding real.
> - Todo material semeado removido (2 fontes, eventos, staging, objeto no bucket, jobs) e o knob `RETENTION_EVENTS_DAYS` **desligado de volta**; só a fonte real permanece.
>
> **O que a execução ensinou (2 defeitos Alta que a suíte verde não pegava):**
>
> 1. **`Jobs.payload` volta do claim como Buffer, não string.** O claim da fila usa SQL nativo e o HANA devolve `LargeString` (NCLOB) como **Buffer** — pela CQN a mesma coluna volta string. A retenção discriminava por `typeof === 'string'` e tratava o Buffer como payload já parseado: **toda** janela caía para o default do tier e o sweep anunciava `janela desligada (RETENTION_EVENTS_DAYS=0)`, texto que se lê como configuração. Defeito **pré-existente** (os overrides de retenção nunca chegaram ao executor em produção), invisível porque os outros knobs têm default igual ao do tier — e que esta frente tornaria fatal. Corrigido no **ponto único** (`job-queue.js`: payload sempre string ou null) + defesa em profundidade no executor; TC-F3-3/3b, mutação M7.
> 2. **Fonte "vazia" volta a ser excluível — e levaria o arquivo junto.** Arquivar é o que autoriza o expurgo de `Events`; sem `Events`, o `BLOQUEIA` que protegia a fonte deixa de valer e um `DELETE` órfãos os objetos de conformidade (até 3650 d) e o destino do replay. As 2 arestas novas (`ObjectRegistry.source`, `RawStaging.source`) entraram no mapa de DELETE como `BLOQUEIA`, com TC-GRD-7b e a mutação M6.
>
> **Resíduo declarado:** `DT-CTX-ARCHIVE-TENANT-BUCKET-01` — o modo avançado (bucket do próprio cliente) não tocou um Object Store real: não há Destination `MAV.connectorType=ARCHIVE` nem bucket de cliente no tenant de teste. O caminho tem cobertura de teste e falha **fechada** (o arquivo continua no provider e o expurgo segue guardado pelo watermark), então é ato do operador com comando e output esperado registrados, não bloqueio da entrega — que é por isso que o par foi arquivado.

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Master §4.6(a), Revisão 8 (operador):** o RAW é capturado **na ingestão** — `Events` guarda só `payloadHash`+`normalized` e o cru não é reconstituível depois | A captura entra nos DOIS executores de ingestão (SCAN e INGEST); evento ingerido antes desta frente não tem RAW — o arquivo dessas janelas legadas leva `normalized` e o manifest declara isso (§3.4), nunca finge completude |
| P2 | **Master §4.6(b):** invariante **archive-before-purge fail-closed** — o expurgo de `Events` só alcança janela coberta por arquivo **confirmado**; ausente → bloqueia + alerta. A operação destrutiva é a deleção, nunca o atraso | O guard vive no sweep de `Events` do `retention.js` (que é quem deleta a TABELA); o janitor continua sendo o único apagador de BYTES. TC-CTX-25 é proibitivo |
| P3 | **Master §4.6(c):** dois destinos — default = bucket do provider (`t_<hash>/`, ADR-0008, zero-config); avançado = Object Store do **cliente** via Destination `MAV.connectorType=ARCHIVE` (resolução tenant-aware), credencial criada/rotacionada/revogada pelo cliente, **nunca custodiada** (uso transitório por job), sonda no onboarding; SaaS Registry não participa | Consequência contratual JÁ decidida: bucket indisponível/revogado → purge bloqueado fail-closed (o custo do atraso é do cliente); objetos apagados pelo cliente → o replay daquele período deixa de existir |
| P4 | **Master §4.6(d):** retenção do tier arquivo (365 d+) é item de **pricing** (enforcement na F8); metering de bytes em `ConsumptionCounters` | Aqui entram o knob (`ARCHIVE_RETENTION_DAYS` no registry de TenantSettings) e o `bumpCounter` de bytes; a recusa por teto fica para a F8 |
| P5 | Gate existente e deliberado: `RETENTION_EVENTS_DAYS` default **0** com `zeroDisables` (`srv/lib/tenant-settings-registry.js:26`) — "quem liga é o arquivamento contínuo" (`retention.js:95-97`) | Esta frente NÃO liga o expurgo por default: entrega o invariante que torna **seguro** ligá-lo; ligar continua sendo override de tenant/tier |
| P6 | Fila única (ADR-0016): kind novo = enum + executor + política no `connectors/index.js`, no mesmo ato (a allowlist de kinds sem executor está **vazia** desde a F4b e assim fica) | `ARCHIVE` (7 chars, cabe no `String(10)`) entra com executor registrado na MESMA entrega — `test-registry-coverage` acusa qualquer outra forma |
| P7 | O corpus de ML nasce daqui (a antiga IA-0 foi absorvida — charter §4.7b) | O envelope da linha NDJSON é SUPERSET do corpus da F6 (`eventId/occurredAt/sourceId` + `normalized` + `raw`): o consumidor futuro lê o arquivo, não uma segunda extração |

### 0.1 Correção de premissa herdada

Nenhuma premissa herdada desmentida pelo código — as âncoras do charter foram re-medidas nesta redação (2026-08-19): o gate de `Events` está onde o charter diz (`retention.js:98-104`), o registry-first está em `exporter.js:beginObject` keyed por `(extraction_ID, artifactType, part)` — e é exatamente essa chave que a §3.2 precisa generalizar, porque **`ObjectRegistry.extraction` é `not null`** (`db/schema.cds:662`) e objeto de arquivo não tem extração.

---

## 1. Contexto

### 1.1 Estado atual (com âncora)

- **O RAW morre na ingestão.** O SCAN normaliza e insere `{nativeEventId, payloadHash, occurredAt, actorId, normalized}` (`srv/connectors/scan.js:184-200`); o INGEST idem para CloudEvents (`srv/connectors/ingest.js:86-100`). O payload cru (`raw`/`ce`) existe só no loop — depois, apenas o hash.
- **O expurgo de `Events` existe e está desligado de propósito**: entrada no `RETENTION_OWNED` com `knob: 'RETENTION_EVENTS_DAYS'`, corte por `occurredAt`, anti-join de `Findings`, cursor (`srv/lib/retention.js:98-104`); knob default 0 + `zeroDisables` + `floorWhenOn: 30` (`tenant-settings-registry.js:26`); o sweep pula janela desligada (`retention.js:430-433`).
- **Mecânica de objeto pronta e provada (F6)**: `tenant-storage.js` (prefixo `t_<hash>` + `keyFor` + `putStream`/`headObject`/`presignGet`/`deleteObject`); registry-first no `exporter.js` (`beginObject` → upload → `markStored` com `sizeBytes`/`sha256`); NDJSON streaming com backpressure (`srv/lib/extract/ndjson.js`); janitor como **único apagador de bytes**, varrendo `ObjectRegistry STORED` vencido e marcando `EXPIRED` antes de apagar (`janitor.js:9-10,164-165`); metering por `bumpCounter` em `ConsumptionCounters` (`exporter.js:418-436`, métrica `storageBytes`).
- **Resolução tenant-aware de Destination** com `expectedType` (`destinations.js:219`) — o mecanismo que o modo avançado reusa com `ARCHIVE`.
- **Fila única** com claim/lease/backoff e políticas por tenant; kinds atuais `SCAN|DIGEST|EXPORT|INGEST|RETENTION` (`db/schema.cds:57-67`), allowlist de kinds sem executor **vazia**.

### 1.2 Problema

Três promessas do produto não se sustentam sem esta frente: (1) **retenção de conformidade barata** — manter 365 d+ de eventos no HANA free/paid é caro e o `normalized` é hoje a única cópia, então o expurgo está travado no gate; (2) **replay/backfill** — sem o cru arquivado, reprocessar uma janela (regra nova, correção de mapper) é impossível; (3) **corpus de ML** — o pilar Analyze (`PLAN_CTX_IA_SUGESTOES`) precisa de um corpus contínuo, e hoje só existe o NDJSON por extração sob demanda. Destravar o expurgo SEM o invariante archive-before-purge seria perda de dado disfarçada de housekeeping.

### 1.3 Objetivo (verificável)

- Evento ingerido (qualquer porta) → linha em `RawStaging` na mesma passada; após a janela diária fechar (+grace), objeto `t_<hash>/archive/<sourceId>/<janela>.ndjson.gz` **STORED** no registry com manifest (contagem+sha256) e `Sources.archiveWatermarkTo` avançado; staging da janela **removido**.
- `RETENTION_EVENTS_DAYS` ligado + janela **sem** arquivo confirmado → sweep de `Events` **não deleta** aquelas linhas e loga alerta nomeando fonte+janela (TC-CTX-25); com arquivo confirmado → deleta normalmente.
- `replayArchive(source, windowFrom, windowTo)` → job que lê o NDJSON do bucket e re-insere; contagem de `Events` da janela volta ao valor do manifest, sem duplicatas (UNIQUE).
- Modo avançado configurado → objetos SÓ no bucket do cliente (zero bytes novos no prefixo do provider); credencial revogada → job `ARCHIVE` falha **tipado**, watermark para, purge segue bloqueado (TC-CTX-26); `grep` em banco/env/log não encontra a credencial.

---

## 2. Modelo de dados

```cds
/**
 * Payload CRU aguardando arquivamento — vida curta POR DESENHO (master §4.6a):
 * a linha nasce na ingestão e morre no fecho do job ARCHIVE que a arquivou.
 * Não é histórico: é fila de material. Linha velha demais sem arquivo é ALERTA
 * (fail-closed), nunca expurgo direto.
 */
entity RawStaging {
  key event    : Association to Events;      // 1:1 — a identidade é a do evento
      source   : Association to Sources not null;  // varredura por (fonte × janela) sem join em Events
      occurredAt : Timestamp not null;             // cópia deliberada: define a JANELA do arquivo
      raw        : LargeString not null;           // JSON cru da origem (registro do Audit Log / CloudEvent)
      capturedAt : Timestamp not null;
}

// Sources — 1 coluna nova (espelho do scanWatermarkTo, para o ARQUIVO):
archiveWatermarkTo : Timestamp;   // fim da última janela CONTÍGUA confirmada; guard anti-retrocesso no UPDATE

// JobKind — valor novo (P6): ARCHIVE = 'ARCHIVE';
// ArtifactType — valor novo: ARCHIVE_NDJSON = 'ARCHIVE_NDJSON';

// ObjectRegistry — generalização (§3.2): `extraction` deixa de ser not null;
// colunas novas NULLABLE do produtor de arquivo:
extraction   : Association to Extractions;         // null ⇔ objeto de ARQUIVO
source       : Association to Sources;             // arquivo: dona da janela
windowFrom   : Timestamp;                          // arquivo: janela coberta
windowTo     : Timestamp;
recordCount  : Integer;                            // arquivo: contagem do manifest
```

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `entity Events` / UNIQUE idempotência | **Existente** | `db/schema.cds:415` / `:432` |
| `entity Sources` (+`scanWatermarkTo`) | **Existente (alterado)** | `db/schema.cds:161` / `:193` |
| `entity ObjectRegistry` (`extraction not null` hoje) | **Existente (alterado)** | `db/schema.cds:661-663` |
| `entity ConsumptionCounters` (`storageBytes`) | **Existente** | `db/schema.cds:697` |
| `RETENTION_OWNED['mav.context.Events']` | **Existente (alterado — ganha o guard)** | `srv/lib/retention.js:98-104` |
| `entity RawStaging` | **NOVA (criada neste PLAN)** | `db/schema.cds` |
| `Sources.archiveWatermarkTo` | **NOVA (criada neste PLAN)** | `db/schema.cds` |
| `JobKind.ARCHIVE` / `ArtifactType.ARCHIVE_NDJSON` | **NOVA (criada neste PLAN)** | `db/schema.cds:57-67` / `:593-597` |
| `srv/connectors/archive.js` / `ArchiveSettings` / actions | **NOVA (criada neste PLAN)** | ver §4 |

**Interações com a retenção existente (decisão explícita, senão `test-retention-coverage` quebra):** `RawStaging` entra em `RETENTION_EXEMPT` com justificativa — quem a apaga é o job `ARCHIVE` no fecho (linha arquivada) e **nunca** um TTL cego (linha não-arquivada velha é alerta, P2). `ObjectRegistry` de arquivo segue o regime existente do janitor via `expiresAt` (= `ARCHIVE_RETENTION_DAYS`).

---

## 3. Arquitetura — decisões

### 3.1 Captura do RAW: staging transacional, não escrita inline no bucket

| Critério | **A — staging em HANA, upload no job ARCHIVE (escolhida)** | B — escrita inline no Object Store no fecho do SCAN |
|---|---|---|
| Acoplamento do caminho quente | Ingestão continua só-banco: bucket fora do ar **não** para SCAN/INGEST | SCAN passa a depender do Object Store — indisponibilidade derruba ou (pior) pula o RAW em silêncio |
| Fail-closed (P2) | Natural: staging não-arquivado → watermark para → purge bloqueado | Escrita "best effort" é exatamente o buraco que P2 proíbe; fail-closed inline = SCAN parado por bucket |
| Forma dos objetos | 1 objeto/dia/fonte (grandes, baratos de listar) + `part` p/ retardatários | 1 objeto por janela de varredura (10 min!) — milhares de objetos minúsculos |
| Portas | UMA mecânica para SCAN e INGEST (a captura é 2 linhas em cada executor) | Push precisaria de caminho próprio (não tem "fecho de janela") |
| Custo | RAW duplicado no HANA **pela vida curta do staging** (~1-2 dias) | Zero duplicação |

**B rejeitada** pelo acoplamento e pela explosão de objetos; o custo transitório de A é limitado pelo próprio fecho do ARCHIVE (staging morre ao arquivar). É a mesma separação ingestão×entrega que a fila única já pratica.

### 3.2 Ledger de objetos: generalizar `ObjectRegistry`, não criar registro paralelo

| Critério | **A — `ObjectRegistry` generalizado (escolhida)** | B — entidade nova `ArchiveObjects` |
|---|---|---|
| Invariante do janitor | Preservado: "único apagador de bytes varre UM registro" (`janitor.js:164-165` continua a única query de expiração) | Janitor ganha 2ª fonte — duplicação da mecânica EXPIRED-antes-de-apagar |
| ADR-0009 | **Aplicado**, não alterado: registry-first e `expiresAt` obrigatório valem para o 2º produtor | Idem, mas com código duplicado |
| Custo | `extraction` vira nullable + 4 colunas nullable + idempotência própria (`(source, artifactType, windowFrom, part)` via guarda de service no produtor — corrida entre 2 jobs da mesma janela é impossível por desenho: 1 job por janela, ver §3.3) | Entidade + projeção + trilha + testes novos |
| Risco | Consumidores atuais assumem `extraction` presente — inventário obrigatório na execução (`grep -rn "extraction_ID" srv/`) e ajuste dos que projetam | Nenhum impacto no existente |

**B rejeitada**: o valor do ledger único é o janitor não ter segundo caminho. Registrar **adendo datado na `## Observações` do ADR-0009** (regra do README dos ADRs §4) documentando o 2º produtor — sem corpo alterado.

### 3.3 Janela, fechamento e idempotência

- **Janela = dia UTC por fonte, sobre `occurredAt`** — a MESMA régua do corte de retenção (`retention.js` corta `Events` por `occurredAt`), senão watermark e cutoff comparariam relógios diferentes.
- **Fecha** quando `now ≥ windowEnd + ARCHIVE_GRACE_HOURS` (default 24 h ≥ lookback default de 1440 min do SCAN — cobre overlap e a 1ª varredura).
- A política `archive-schedule` (tick por tenant, padrão `retention.schedule`) enfileira **1 job `ARCHIVE` por (fonte × janela fechada com staging pendente)** — sem job vivo duplicado (predicado igual ao `hasLiveScanJob`). 1 job por janela ⇒ sem corrida de produtores na mesma chave.
- **Retardatário** (staging com `occurredAt` numa janela JÁ arquivada — ex.: replay de scan, entrega atrasada do broker): novo job da mesma janela grava **`part` seguinte** (`ObjectRegistry.part` já existe para isso) e o watermark **não retrocede**; o manifest da parte declara `supplement: true`.
- **Watermark**: `Sources.archiveWatermarkTo` avança para `windowEnd` **somente** se todas as janelas anteriores da fonte estão confirmadas e sem staging pendente ≤ `windowEnd` (contíguo, como o charter exige); guard anti-retrocesso no UPDATE (mesmo padrão M1 do scan, `scan.js:216-219`).
- **Janelas legadas** (Events sem staging, ingeridos antes da F6b): o mesmo job as arquiva a partir de `normalized` (P1), com o manifest marcando `payload: 'normalized-only'` — cobre o purge sem mentir sobre o conteúdo.

### 3.4 O objeto e o manifest

- Chave: `keyFor(prefix, 'archive', sourceId, 'YYYY-MM-DD[.pN].ndjson.gz')` (`tenant-storage.js:219`).
- Linha NDJSON (superset do corpus da F6 — P7): `{ eventId, sourceId, nativeEventId, occurredAt, payloadHash, normalized, raw? }` — `raw` ausente ⇔ legado.
- Manifest no **próprio registro** (`recordCount`, `sha256`, `sizeBytes`, `windowFrom/To`) — não é arquivo separado: o registry É o catálogo (ADR-0009), e um `.manifest.json` órfão duplicaria a fonte de verdade.
- `expiresAt = now + ARCHIVE_RETENTION_DAYS` (knob por tier, §3.6); expiração pelo janitor existente.

### 3.5 O guard archive-before-purge (P2) — e a corrida com o retention

O sweep de `Events` ganha, ANTES do corte por knob, o predicado por fonte: `occurredAt < min(cutoff, source.archiveWatermarkTo ?? −∞)`. Fonte sem watermark ⇒ zero purge daquela fonte + **1 linha de alerta nomeando fonte e janela pendente** (não warn genérico). O knob continua mandando (`0` = desligado, P5) — o guard só **reduz** o alcance, nunca amplia.

**Tabela de corrida** (§3.9 do guia — o ARCHIVE alcança linhas que o RETENTION quer deletar):

| Caminho | Periodicidade | Predicado | Estado terminal |
|---|---|---|---|
| `ARCHIVE` (novo) | 1 job por (fonte×janela fechada), via política (tick ~10 min) | staging pendente da janela | objeto STORED + watermark + staging removido |
| `RETENTION` sweep de `Events` (existente) | ≤1 sweep/tenant a cada `RETENTION_EVERY_HOURS` (24 h) | `occurredAt < cutoff` ∧ **novo:** `< archiveWatermarkTo` | linhas de `Events` deletadas |
| janitor (existente) | tick | `ObjectRegistry STORED` com `expiresAt` vencido | bytes apagados + `EXPIRED` |

Quem chega primeiro no caso comum: o ARCHIVE (janela fecha em ~D+1; o cutoff mínimo é `floorWhenOn: 30` dias) — folga de ~29 dias. A corrida real é a DEGENERADA: archive parado por N dias ⇒ watermark parado ⇒ o RETENTION **não deleta nada daquela fonte** (fail-closed comprando tempo, que é o desenho); os dois gravam estados disjuntos (objeto×linha), sem interleaving destrutivo. `RawStaging` não é tocada pelo RETENTION (EXEMPT, §2).

### 3.6 Modo avançado — bucket do cliente (P3)

- `ArchiveSettings` (singleton por tenant, padrão `NotificationSettings` `db/schema.cds:579`): `{ mode: 'PROVIDER'|'TENANT_DESTINATION' (default PROVIDER), destinationName }`.
- Action `checkArchiveDestination` (Admin): resolve via `resolveSourceDestination(name, 'ARCHIVE', {subdomain})` (`destinations.js:219` — o `expectedType` já existe), monta cliente S3 **efêmero** com as credenciais da Destination (propriedades `MAV.*` documentadas na receita), grava+lê+apaga um **objeto-sonda** e devolve o diagnóstico em camadas (mesmo desenho de 3 camadas do `checkSourceDestination`). Credencial: só em memória do request/job — nunca em linha, env ou log (TC-CTX-26 varre).
- O executor `ARCHIVE` escolhe o cliente pelo `mode`; em `TENANT_DESTINATION`, falha de resolução/credencial → erro **tipado** → job em retry/FAILED → watermark parado → purge bloqueado: a consequência contratual do master §4.6(c) sai DE GRAÇA do invariante P2, sem código extra.
- Objeto no bucket do cliente **também** tem linha no `ObjectRegistry` (catálogo e trilha) — mas o janitor **não** apaga bytes de bucket alheio: `expiresAt` de objeto TENANT é informativo (a garantia de retenção passou ao cliente, master §4.6c); o janitor pula `mode TENANT` com log (decisão explícita, testada).

### 3.7 Replay/backfill

Action `replayArchive(source, windowFrom, windowTo)` (Admin) → valida janelas cobertas (registry STORED) → enfileira jobs `ARCHIVE` com `payload.mode='replay'` (1 por objeto): o executor faz stream-read do NDJSON, re-insere em `Events` linha a linha com `isUniqueViolation → deduped` (linhas com `raw` poderiam re-normalizar; **decisão: inserir o `normalized` gravado** — replay reconstrói o que existiu, não reinterpreta; re-normalização com mapper novo é caso de uso FUTURO do corpus, fora daqui) e fecha com `classifyPending`. Mesmo kind, dois modos, declarado no executor — segundo kind só com segundo consumidor (invariante 11).

### 3.8 Parâmetros (novos, todos registrados)

| Knob | Onde | Default | Racional |
|---|---|---|---|
| `ARCHIVE_RETENTION_DAYS` | TenantSettings registry (+`TIER_DEFAULTS`) | 365; FREE → 90 *(limiar proposto — revisor ajusta)* | Master §4.6(d): item de pricing |
| `ARCHIVE_GRACE_HOURS` | env | 24 | ≥ lookback do SCAN (1440 min) |
| `ARCHIVE_MAX_STAGING_AGE_HOURS` | env | 72 | Idade de staging NÃO-arquivado que dispara o alerta (fail-closed audível) |
| `ARCHIVE_BATCH_ROWS` | env | 5000 | Lote de leitura do staging no upload (streaming, P5 da F6) |

### 3.9 Diagrama

```
SCAN/INGEST ──INSERT Events──┬──INSERT RawStaging { raw }        (mesma passada)
                             ▼
        archive-schedule (tick): janela D fechada (now ≥ D+grace) e staging pendente?
                             │ enfileira ARCHIVE(fonte, D)
                             ▼
        ARCHIVE: registry PENDING ─▶ putStream NDJSON.gz (provider OU destination do cliente)
                 ─▶ markStored {count, sha256, bytes} ─▶ bumpCounter storageBytes
                 ─▶ Sources.archiveWatermarkTo = D.end (se contíguo; nunca retrocede)
                 ─▶ DELETE RawStaging da janela
                             ▼
        RETENTION (Events): occurredAt < min(cutoff, archiveWatermarkTo) → DELETE
                            sem watermark/janela pendente → 0 linhas + ALERTA (TC-CTX-25)
        janitor: expira objetos ARCHIVE do provider por expiresAt (mode TENANT: pula)
```

---

## 4. Implementação

### 4.1 Captura (SCAN e INGEST)

No `onPage` do SCAN (`scan.js:184-200`), após o INSERT de `Events` bem-sucedido: `INSERT RawStaging { event_ID, source_ID, occurredAt, raw: JSON.stringify(raw), capturedAt }`; duplicata do INSERT de `Events` (`deduped`) **não** grava staging (o RAW daquela linha já foi capturado quando ela nasceu). Mesmo par de linhas no `ingest.js:86-100` com `raw: JSON.stringify(ce)`. Falha do INSERT de staging **derruba o job** (retry da fila) — capturar "quase sempre" quebraria P2 em silêncio.

### 4.2 `archive.js` (esqueleto de contrato)

- `schedule(db, ctx)` — política: janelas fechadas com staging pendente por fonte (`SELECT source_ID, dia(occurredAt), count(*) FROM RawStaging GROUP BY …` com corte `< now − grace`), sem job vivo da mesma (fonte, janela); enfileira com `payload: { sourceId, windowFrom, windowTo, mode: 'window' }`. Também: staging mais velho que `ARCHIVE_MAX_STAGING_AGE_HOURS` sem arquivo → `logger.error` nomeando fonte+janela (o alerta do fail-closed).
- `executor(job, ctx, overrides)` — modo `window`: `beginObject`-equivalente generalizado (registry PENDING com `source`, `windowFrom/To`, `part` seguinte livre) → stream `RawStaging ∪ Events-legados` da janela pelo `createNdjsonWriter` (`ndjson.js`) → `markStored` (+`recordCount`) → `bumpCounter('storageBytes')` → watermark (regra §3.3) → `DELETE RawStaging` da janela. Modo `replay`: §3.7. Deps injetáveis (padrão `scan.js:48-57`).
- Cliente de storage: `tenant-storage.credentials()` (provider) ou cliente efêmero da Destination (`mode TENANT`) — função nova `clientFor(settings, ctx)` em `tenant-storage.js`, com a credencial fora de qualquer estrutura persistida/logada.

### 4.3 Guard no retention (P2)

`RETENTION_OWNED['mav.context.Events']` ganha `archiveGuard: true`; `purgeEntity`/predicados leem `Sources.archiveWatermarkTo` e aplicam o `min()` por fonte (loop por fonte no lugar do delete global — o cursor existente já segmenta). Alerta quando o guard reteve linhas que o knob mandava cortar.

### 4.4 Service

`ArchiveSettings` + actions (§3.6/§3.7) com `@requires: ['Admin']`; erros pelo contrato (chaves novas catalogadas na mesma janela); masking N/A (nada persiste credencial).

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-archive.js`, cds.test + sqlite com CSN real)

| # | Cenário | Esperado |
|---|---|---|
| TC-ARC-1 | Ingestão (pull e push) grava staging na mesma passada | 1 `RawStaging` por `Events` novo; `deduped` não duplica staging |
| TC-ARC-2 | Janela fechada → executor `window` | objeto STORED com `recordCount`=staging da janela; staging removido; watermark = fim da janela |
| TC-ARC-3 | Idempotência | mesmo job 2× → 1 objeto (registry reusa PENDING→STORED, mesmo `(source, tipo, janela, part)`); replay do schedule não duplica job vivo |
| TC-ARC-4 | Retardatário pós-arquivo | `part` 2 com `supplement`; watermark **não** retrocede |
| TC-ARC-5 | Contiguidade | janela D confirmada mas D−1 pendente → watermark fica em D−1 (não pula buraco) |
| TC-ARC-6 | **TC-CTX-25 proibitivo** | knob ligado + fonte sem watermark → sweep de `Events` deleta **0** e alerta nomeando; com watermark cobrindo o cutoff → deleta; **mutação: remover o guard faz este caso falhar** |
| TC-ARC-7 | Replay | apagar `Events` da janela arquivada → `replayArchive` → contagem volta ao `recordCount`, `deduped` no resto, `classifiedAt` preenchido |
| TC-ARC-8 | Legado sem RAW | `Events` pré-staging arquivado com `payload: normalized-only`; purge daquela janela liberado |
| TC-ARC-9 | **TC-CTX-26** | `mode TENANT` com destination-fake: objetos vão ao cliente (0 bytes no prefixo provider); resolução falha → job falha tipado, watermark parado; varredura: credencial ausente de banco/log |
| TC-ARC-10 | Sonda | `checkArchiveDestination` grava+lê+apaga o objeto-sonda; falha em cada camada → diagnóstico próprio |
| TC-ARC-11 | Janitor | objeto ARCHIVE provider vencido → EXPIRED+bytes fora; `mode TENANT` → pulado com log |
| TC-ARC-12 | Registries | `ARCHIVE` no enum ⇔ executor registrado; `RawStaging` classificada no mapa de retenção (EXEMPT com justificativa); knobs registrados (guards existentes acusam) |

Mutações mínimas (provadas com revert por hash): M1 guard do retention removido → TC-ARC-6; M2 watermark sem contiguidade → TC-ARC-5; M3 staging não deletado no fecho → TC-ARC-2; M4 `part` fixo 1 → TC-ARC-4; M5 captura fora da passada (best-effort) → TC-ARC-1.

### 5.2 Cadeia de observação — DEV (HANA + Object Store reais)

| # | Elo | Fonte de verdade |
|---|---|---|
| 1 | Ingestão real grava staging | `SELECT COUNT(*) FROM …_RAWSTAGING` (SQL bruto, probe no droplet) |
| 2 | Janela fecha → objeto | `SELECT OBJECTKEY, RECORDCOUNT, SHA256, STATUS FROM …_OBJECTREGISTRY WHERE ARTIFACTTYPE='ARCHIVE_NDJSON'` → STORED |
| 3 | Bytes reais | `headObject` do objeto (tamanho > 0) e download+gunzip com `recordCount` linhas |
| 4 | Watermark | `SELECT ARCHIVEWATERMARKTO FROM …_SOURCES` avançou |
| 5 | Guard | ligar `RETENTION_EVENTS_DAYS` no override do tenant de teste → sweep loga o alerta para janela pendente e deleta a coberta |
| 6 | Replay | apagar N linhas da janela no DEV → `replayArchive` → contagem restaurada |

*(material declarado: o tenant de teste já ingere Audit Log real — a janela fecha sozinha em D+1; o teste do dia usa `ARCHIVE_GRACE_HOURS` reduzido por env, não relógio mentiroso)*

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Staging cresce sem teto se o ARCHIVE parar | Pressão no HANA free | Alerta por idade (`ARCHIVE_MAX_STAGING_AGE_HOURS`) + telemetria do worker já loga backlog; o teto duro é decisão consciente contra P2 (não descartar RAW) — registrar tamanho no alerta |
| R2 | `LargeString raw` dobra a escrita da ingestão | Latência do SCAN | Medir no DEV (porta 3) com o Audit Log real; lote do INSERT já é por página; se doer, staging ganha INSERT em lote — decisão de execução, não de desenho |
| R3 | Consumidores atuais de `ObjectRegistry` assumem `extraction` presente | Query/projeção quebrando com null | Inventário obrigatório na ETAPA 0 do PROMPT (`grep -rn "extraction" srv/ app/`); janitor já lê só `status/expiresAt/objectKey` (medido `janitor.js:164,176` — `extraction_ID` aparece na 2ª query: ajustar junto) |
| R4 | Cliente S3 por Destination diverge do binding do provider (endpoint/assinatura) | Modo avançado falha só em runtime | Sonda (TC-ARC-10) é pré-condição de ativar o modo; receita `MAV.*` documentada com exemplo dos dois provedores de Object Store usuais |
| R5 | Janela por `occurredAt` com relógio de origem torto (evento "no futuro") | Janela nunca fecha | Corte da política usa `min(occurredAt, capturedAt)` para decidir fechamento — evento futuro entra na janela do `capturedAt`, registrado no manifest |
| R6 | Purge global vira loop por fonte (custo do sweep) | Sweep mais lento | Fontes são unidades (dezenas no máximo); o batch/cursor existente permanece por fonte |

---

## 7. Checklist

- [ ] Guarda E call site (P2): `grep -n "archiveWatermarkTo" srv/lib/retention.js` (guard) **e** `grep -n "archiveWatermarkTo" srv/connectors/archive.js` (quem escreve) → ambos com linha
- [ ] `grep -n "register('ARCHIVE'\|archive-schedule" srv/connectors/index.js` → executor + política registrados
- [ ] `grep -n "RawStaging" srv/connectors/scan.js srv/connectors/ingest.js` → captura nas DUAS portas
- [ ] `grep -rn "ARCHIVE_RETENTION_DAYS\|ARCHIVE_GRACE_HOURS\|ARCHIVE_MAX_STAGING_AGE_HOURS\|ARCHIVE_BATCH_ROWS" docs/runtime/ENVIRONMENT_PARAMS.md srv/lib/tenant-settings-registry.js` → registrados
- [ ] `node --check` nos módulos novos; `npm test` → 0 fail (baseline 43 + TC-ARC); TC-ARC-6 provado discriminador (mutação M1)
- [ ] Adendo datado na `## Observações` do ADR-0009 (2º produtor do ledger) — corpo intacto
- [ ] Actions novas → doc de API + coleção `.http` na MESMA janela; `npm run lint:docs` → exit 0
- [ ] Cadeia §5.2 no DEV com outputs reais (porta 3)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Schema (§2): `RawStaging`, watermark, enums, `ObjectRegistry` generalizado + inventário R3 | `db/schema.cds`, `srv/**` |
| 2 | Captura nas duas portas (§4.1) | `scan.js`, `ingest.js` |
| 3 | `archive.js` (política+executor, modos window/replay) + call sites | `srv/connectors/archive.js`, `index.js` |
| 4 | Cliente por Destination + `ArchiveSettings` + actions (§3.6/3.7) | `tenant-storage.js`, `service.cds/js` |
| 5 | Guard archive-before-purge (§4.3) + `RawStaging` no mapa de retenção | `srv/lib/retention.js` |
| 6 | Bateria TC-ARC-1..12 + mutações M1-M5 | `test/lib/test-archive.js` + suítes vizinhas |
| 7 | Knobs + docs de API/requests + adendo ADR-0009 + ROTEIRO §4.7b | `docs/**` |
| 8 | Suítes/lints vs baseline; cadeia §5.2 no DEV (porta 3) | — |

*(Sem etapa de commit/PR — operações git são exclusivas do operador humano.)*

**Estimativa:** ~40 (captura) + ~260 (archive.js) + ~50 (retention guard) + ~90 (settings/actions/storage) + ~30 (schema) ≈ **470 de produto** + ~350 de teste — coerente com o "~450" do master §8; frente única, sem portfólio.

*(§9 Frontend removida: sem app UI5 — o passo opcional do wizard (objeto-sonda) vive no repo `mav-context-engine-shell` e entra como ajuste da F7 quando o contrato da action estabilizar; TC-CTX-26 é backend.)*
