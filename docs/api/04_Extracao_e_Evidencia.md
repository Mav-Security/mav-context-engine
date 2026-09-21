# Extração e Evidência (F6 · F6b)

Contrato do que o cliente **leva para fora** do produto: uma janela de eventos vira dois artefatos da mesma execução — planilha classificada para o auditor e NDJSON bruto para o corpus —, gravados sob prefixo obrigatório do tenant, com histórico real por pedido e download por URL assinada auditada. A **F6b** (§12) acrescenta o terceiro artefato, que ninguém pede: o arquivamento **contínuo** do payload cru, que é o que autoriza o expurgo do HANA.

## Status

| Campo | Valor |
|---|---|
| Serviço | `MainService` (`/main`, OData V4) |
| Entidades novas | `Extractions`, `ObjectRegistry`, `ObjectAccessLog`, `ConsumptionCounters` — todas **`@readonly`** na superfície (quem escreve são as actions, o executor e o janitor). **F6b:** `ArchiveSettings` (`@readonly`; muda por action, depois da sonda) e `RawStaging` (staging interno, **sem** superfície OData) |
| Actions | `requestExtraction(source?, matrix?, criticality?, windowFrom, windowTo)` · `getDownloadUrl(extraction, artifactType, part?)` · **F6b:** `checkArchiveDestination(destinationName)` · `setArchiveMode(mode, destinationName?)` · `replayArchive(source, windowFrom, windowTo)` |
| Executor | `EXPORT` (worker da fila única — [job-queue.md](../runtime/job-queue.md)) · política periódica `storage-janitor` · **F6b:** executor `ARCHIVE` + política `archive-schedule` |
| Fontes JS | [`srv/lib/tenant-storage.js`](../../srv/lib/tenant-storage.js) (ponto único do bucket) · [`srv/lib/extract/`](../../srv/lib/extract/exporter.js) (`exporter`/`excel`/`ndjson`/`janitor`) · [`srv/service.js`](../../srv/service.js) · **F6b:** [`srv/connectors/archive.js`](../../srv/connectors/archive.js) e o guard em [`srv/lib/retention.js`](../../srv/lib/retention.js) |
| Requests | [`requests/extracao.http`](requests/extracao.http) |
| Decisões | [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) (isolamento por prefixo) · [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) (artefato dual + retenção por tier) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única) · [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (destination na subaccount do tenant — mecanismo aplicado ao canal de **saída** no modo avançado) |

## 1. O artefato dual — e por que dois

Toda execução materializa **os dois** artefatos, sob o mesmo prefixo de tenant e a partir da mesma leitura:

| Artefato | Conteúdo | Consumidor | Granularidade | Retenção |
|---|---|---|---|---|
| `EVIDENCE_XLSX` | Planilha `.xlsx` classificada, header fixo `occurredAt · eventType · actor · criticality · rule · matrix · source` | **Humano** (auditor/operador) — abre, filtra, anexa ao processo | **Uma linha por ACHADO**; evento sem achado entra com uma linha e as colunas de detecção vazias | `EVIDENCE_RETENTION_DAYS` (30 d) |
| `CORPUS_NDJSON` | `.ndjson.gz` — uma linha JSON por evento: `{ eventId, occurredAt, sourceId, normalized }`, com o `normalized` **bruto** | **Máquina** (pilar Analyze, reprocessamento) | **Uma linha por EVENTO** | `CORPUS_RETENTION_DAYS` (herda a da evidência quando não configurado) |

Um artefato só não atende os dois: planilha truncada e formatada não é insumo íntegro de treino, e NDJSON não é evidência que alguém abre numa auditoria (ADR-0009). Por isso **o corpus nunca é omitido**, mesmo quando a planilha é (§6).

**Os dois nascem antes da primeira página de eventos.** Janela sem nenhum evento produz uma planilha só com o cabeçalho e um NDJSON vazio — "varri e não detectei nada" é resposta, e é assinável; artefato ausente seria indistinguível de job que morreu no meio.

**Rótulos, não UUIDs.** As colunas `rule`, `matrix` e `source` saem com o nome da regra, o nome da matriz e o `destinationName` da fonte. Registro apagado depois do achado cai para o próprio ID — o achado histórico continua explicável.

> **Existe um terceiro tipo — e ele não é da extração.** `ARCHIVE_NDJSON` (§12) nasce do arquivamento **contínuo**, não de um pedido: não tem `extraction` dona, não é baixável por `getDownloadUrl` e é o **único** que carrega o payload **cru** do sistema de origem. As duas linhas desta tabela continuam sendo o que uma execução de `requestExtraction` produz.

## 2. O ciclo de uma execução

| # | Ato | Onde | Resultado |
|---|---|---|---|
| 1 | `requestExtraction(...)` | `srv/service.js` | Valida janela, filtros, unicidade e quota (§7) → `INSERT Extractions QUEUED` + job `EXPORT` na **mesma transação**. Devolve a linha `QUEUED` |
| 2 | Worker reivindica o job | fila única | `Extractions` passa a `RUNNING`; os registros de uma tentativa anterior são **reciclados**, nunca apagados (§2.1) |
| 3 | **Registry-first**, por artefato e por parte | `srv/lib/extract/exporter.js` | (1) linha `ObjectRegistry PENDING` com `objectKey` e `expiresAt` já calculados → (2) upload em streaming → (3) `STORED` com `sizeBytes`/`sha256` |
| 4 | Fecho | `exporter.js` | `Extractions COMPLETED` com `eventCount`/`findingCount`/`xlsxParts` + `ConsumptionCounters` (`exportRuns` +1, `storageBytes` += bytes que sobreviveram) |
| 5 | `getDownloadUrl(...)` | `srv/service.js` | Objeto resolvido **no registro** → URL assinada de curta duração + linha em `ObjectAccessLog` |

**A ordem do passo 3 é o invariante da frente** (lição L2, paga na referência): catalogar depois do upload deixa bytes que ninguém sabe apagar. Falha ao registrar derruba o job **sem tocar no bucket**; falha no upload deixa o `PENDING` apontando o resíduo para o sweep do janitor (§5). Nenhum caminho do produto grava no bucket fora dessa ordem.

**Nada é sobrescrito** (P10 do master). Dois pedidos iguais da mesma fonte produzem duas linhas de `Extractions` e quatro objetos — o histórico é o registro de auditoria, e uma execução nunca apaga a evidência da anterior.

### 2.1 Retomada (job que volta depois de crash ou retry)

A extração é **reprocessada do zero**, não retomada de onde parou: saber quantas linhas cada parte já tinha exigiria reler a parte do bucket — mais caro que reproduzir, e frágil. Consequências de contrato:

- **Nenhum registro é apagado na entrada.** Toda linha da tripla `(extração, tipo, parte)` — `PENDING` ou `STORED` — é **reciclada** (mesma chave determinística, mesma linha, de volta a `PENDING` antes do primeiro byte), nunca duplicada: `getDownloadUrl` resolve o artefato por essa tripla, e duas linhas tornariam a resposta um sorteio. Apagar a linha apagaria junto, **em cascata**, a trilha de `ObjectAccessLog` daquela emissão (`accesses` é uma composição) — e a trilha é append-only por contrato.
- O que a tentativa nova não reescrever fica `PENDING` e cai na varredura (b) do janitor (§5), que apaga os bytes: vestígio rastreável, em vez de órfão que só a listagem do bucket alcança.
- Se a tentativa nova produzir **menos** partes, as sobras voltam a `PENDING` no fecho e o janitor apaga os bytes.
- Job re-executado sobre uma extração já `COMPLETED` **não faz nada** e termina limpo.

## 3. Estados

**`Extractions`** — o histórico do pedido:

| Estado | Significado |
|---|---|
| `QUEUED` | Pedido aceito e enfileirado; nenhum byte existe ainda |
| `RUNNING` | Executor trabalhando **ou** tentativa falhada com retry restante (`error` traz o motivo da última) |
| `COMPLETED` | Os dois artefatos fecharam; `eventCount`/`findingCount`/`xlsxParts` são as contagens declaradas — é o que a auditoria confere contra a planilha |
| `FAILED` | A fila esgotou as tentativas **ou** o janitor reconciliou uma extração cujo job morreu por fora (§5, varredura (d)); `error` guarda a última falha. Estado terminal — o caminho é pedir outra extração |

> **`RUNNING` com `error` preenchido não é falha definitiva.** `FAILED` só é gravado quando a fila não vai mais tentar; anunciar falha antes disso mandaria o auditor refazer um pedido que ainda está de pé.

> **Só extração `COMPLETED` entrega artefato.** A rotação marca cada parte `STORED` assim que ela fecha, então uma execução que morreu no meio deixa partes íntegras de uma planilha **truncada**. `getDownloadUrl` recusa qualquer status diferente de `COMPLETED` com `artifact_not_available` (404) — baixar um terço da evidência sem sinal disso seria pior do que não baixar nada.

**`ObjectRegistry`** — o ciclo de vida de cada objeto (`part` ≥ 1; XLSX particionado tem uma linha por parte):

| Estado | Significado | Bytes no bucket |
|---|---|---|
| `PENDING` | Catalogado **antes** do primeiro byte, ou devolvido ao sweep | Talvez — parciais ou nenhum |
| `STORED` | Upload confirmado; `sizeBytes` e `sha256` medidos **em trânsito**, sobre os mesmos bytes que subiram | Sim |
| `EXPIRED` | Retenção vencida | **Não** — por contrato do modelo, `EXPIRED` afirma que os bytes já foram apagados (§5) |

**`ObjectAccessLog`** — append-only, uma linha por URL emitida (`registry`, `emittedAt`, `emittedBy`, `ttlSeconds`). Como o download não passa pelo CAP, esta tabela é a **única** resposta para "quem baixou a evidência, e quando". Não existe handler de UPDATE nem de DELETE para ela no serviço.

## 4. Isolamento no Object Store (ADR-0008)

O bucket é **único do provider** e fica fora do alcance do container HDI: aqui o isolamento não é físico, é **código com prova**. Quatro regras sustentam isso:

| Regra | Como é implementada |
|---|---|
| **Prefixo obrigatório** | Toda chave começa por `t_<16 hex>` — `t_` + sha256 do tenant truncado, determinístico e sem lookup (derivação única do produto, compartilhada com o resto do sistema) |
| **Ponto único de montagem** | `keyFor(prefix, ...segmentos)` em [`tenant-storage.js`](../../srv/lib/tenant-storage.js) é o único lugar que monta chave; `objectKey` **nunca** chega pronto de fora. Segmento fora de `[A-Za-z0-9._-]` (ou `.`/`..`) é **rejeitado**, não reescrito — trocar caractere proibido colapsaria chaves distintas e duas extrações se sobrescreveriam em silêncio |
| **Posse verificada** | O cliente endereça a **extração**, jamais a chave: `getDownloadUrl` resolve o objeto no `ObjectRegistry` do próprio container do tenant. Aceitar `objectKey` no payload devolveria a fronteira de isolamento ao chamador |
| **Listagem escopada** | Só existe `listByTenantPrefix` — não há listagem sem prefixo na superfície do produto |

Chave lida do banco (janitor, presign) é **revalidada na porta de cada operação**: ela não passou por `keyFor` neste processo, e é dela que sai um DELETE.

Layout das chaves (o mesmo que o janitor lê para descobrir a extração dona de um resíduo):

| Artefato | Chave | Content-Type |
|---|---|---|
| `EVIDENCE_XLSX`, parte *n* | `t_<hash>/extractions/<extraction>/evidence-part-<n>.xlsx` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| `CORPUS_NDJSON` | `t_<hash>/extractions/<extraction>/corpus.ndjson.gz` | `application/gzip` |
| `ARCHIVE_NDJSON` (§12), modo `PROVIDER` | `t_<hash>/archive/<source>/<AAAA-MM-DD>[.p<n>].ndjson.gz` | `application/gzip` |
| `ARCHIVE_NDJSON` (§12), modo `TENANT_DESTINATION` | `ctx-archive/<source>/<AAAA-MM-DD>[.p<n>].ndjson.gz` — **sem** `t_<hash>`: o bucket é do próprio cliente, e prefixar por tenant um bucket de um só tenant seria ruído | `application/gzip` |

**O download nunca passa pelo CAP.** `getDownloadUrl` devolve URL assinada com validade de `PRESIGNED_TTL_SECONDS` (300 s) — endereço temporário, não link estável: guardá-lo não substitui pedir outro, e cada pedido novo é mais uma linha na trilha, que é exatamente o ponto. Objeto que sumiu entre a emissão e o GET responde **404 do próprio bucket** (aceito: a trilha registra que a URL foi emitida).

## 5. Retenção e o janitor — o único apagador

`expiresAt` é **obrigatório em todo objeto** e calculado pelo tipo no momento em que o registro nasce (evidência × corpus, §1). Sem data de morte, o bucket cresce para sempre e o dado sensível fica exposto além do necessário.

A política `storage-janitor` roda **por tenant** a cada `WORKER_POLICY_INTERVAL_MS`, ao lado de `pack-sync` e `digest-schedule`, e é o **único** caminho do produto que chama delete (lição L6):

| Varredura | O que apanha | Regra |
|---|---|---|
| (a) **Retenção** | `STORED` com `expiresAt` no passado | Apaga os bytes **e só então** marca `EXPIRED`. Marcar antes deixaria bytes vivos que ninguém mais procura; o delete é idempotente, então o sweep seguinte repete sem consequência |
| (b) **Reconciliação** | `PENDING` mais velho que `JANITOR_GRACE_MINUTES` cujo job `EXPORT` **não está vivo** | Vivo = job `QUEUED`, ou `RUNNING` com `leaseUntil` no futuro — o mesmo predicado de posse da fila. Job em plena execução nunca tem seu artefato apagado |
| (c) **Órfão sem registro** | Chave sob o prefixo deste tenant sem linha `PENDING`/`STORED` | A idade sai da **extração dona da chave** (a listagem do bucket não devolve timestamp). Chave fora do layout da §4 é **avisada, nunca removida** — apagar o que não se sabe explicar é destruição sem prova |
| (d) **Extração presa** | `Extractions QUEUED`/`RUNNING` mais velha que o grace e sem job `EXPORT` vivo | O `catch` do executor é o único lugar que grava `FAILED`, e ele não roda quando o job morre **por fora** (reaper por lease vencida, crash, recycle da instância). Sem esta varredura o histórico ficaria `RUNNING` para sempre e o 409 do §7 bloquearia a fonte de forma permanente |

**Nada é apagado fora do prefixo do tenant.** As varreduras (a) e (b) conferem que a chave da linha começa com o prefixo deste tenant antes de deletar: a guarda do ponto único valida o **formato** `t_<hash>/…`, e uma chave de outro tenant tem formato perfeito. Chave alheia é avisada e o registro fica como está.

Dois efeitos que valem como contrato:

- **`getDownloadUrl` de artefato vencido marca `EXPIRED` mas não apaga nada** (auto-`EXPIRED`): sem essa marcação o registro seguiria anunciando bytes que a retenção já condenou. Quem remove os bytes é a varredura (c) do sweep seguinte — o janitor continua sendo o dono da expiração.
- **Bucket inacessível não anula o trabalho já feito**: (a) e (b) valem, a varredura de órfãos fica para o tick seguinte.

**O arquivo da F6b não abre exceção a nada disso** — ele entra no mesmo `ObjectRegistry`, com `expiresAt` obrigatório (`ARCHIVE_RETENTION_DAYS`), e é o janitor que o apaga quando vence. Duas notas de fronteira:

- **Objeto de arquivo no bucket DO CLIENTE (modo `TENANT_DESTINATION`) é registrado, contado e vencido — mas não apagado por nós.** A varredura (a) reconhece a chave fora do prefixo do tenant, registra em log e segue; deletar exigiria custodiar a credencial do cliente, que o produto **nunca** guarda (§12). Quem apaga é a *lifecycle rule* do bucket do cliente, ou o cliente. O registro permanece `STORED` vencido — descrição honesta do que o produto sabe.
- **`RawStaging` não é bucket.** O staging morre por `DELETE` de linhas no HANA, no fecho da janela que as arquivou (§12) — é ciclo de vida de tabela, não de objeto, e por isso não passa pelo janitor nem contradiz o "único apagador de bytes".

## 6. Particionamento e omissão da planilha

O XLSX é escrito em streaming (nenhum dataset em memória) e rotaciona a cada `XLSX_MAX_ROWS_PER_FILE` linhas, gerando **partes numeradas** — cada uma com sua linha no `ObjectRegistry` e sua própria chave. Baixar uma extração particionada é baixar parte por parte (`part` na action).

Acima de `XLSX_MAX_ROWS_ABS` **linhas de planilha** (que é o teto absoluto, conhecido só em trânsito), a evidência é **omitida**:

- `Extractions.xlsxParts` = `0` e `xlsxOmittedReason` explica o motivo;
- a parte em voo é abortada e as partes já `STORED` voltam a `PENDING` para o janitor apagar — entregar meia planilha seria pior que nenhuma;
- **o NDJSON segue até o fim** (ADR-0009): o corpus tem os eventos completos, e é dele que sai qualquer recorte posterior.

Valores fora do domínio da planilha são normalizados na escrita: célula acima do limite do Excel é truncada com marca visível (arquivo corrompido não abre), e `null` vira célula vazia — nunca o texto `"null"`, que o auditor leria como dado.

## 7. Janela, unicidade e quota

`requestExtraction` valida **nesta ordem**, e a primeira falha responde:

| # | Regra | Falha |
|---|---|---|
| 1 | `windowFrom`/`windowTo` presentes e instantes válidos; `from < to`; amplitude ≤ `EXPORT_MAX_WINDOW_DAYS` | `extraction_window_invalid` (400) com o detalhe |
| 2 | `criticality`, quando informada, dentro do enum | `field_invalid_value` (400) |
| 3 | `source`/`matrix`, quando informados, existem no tenant | `entity_not_found_by_id` (404) |
| 4 | Nenhuma extração `QUEUED`/`RUNNING` **da mesma fonte** | `extraction_active_conflict` (409) |
| 5 | Execuções criadas hoje (UTC) < `EXPORT_MAX_RUNS_PER_DAY` | `quota_exceeded` (429) |

Notas de contrato que mudam o comportamento esperado:

- **A janela é semiaberta `[from, to)`.** Duas extrações que se encostam (`to` de uma = `from` da outra) não contam o mesmo evento duas vezes.
- **`criticality` é PISO, não igualdade.** `MEDIUM` traz `MEDIUM`, `HIGH` e `CRITICAL`.
- **Com filtro de detecção** (`matrix` e/ou `criticality`), evento sem achado qualificado fica fora **dos dois** artefatos — o pedido foi por evidência daquela matriz, não pela varredura inteira.
- **Filtro apontando para linha inexistente é recusado** (regra 3) em vez de produzir planilha vazia: evidência vazia parece prova de que "não houve nada".
- **Pedido sem `source` tem bucket próprio na regra 4** (`null`): é a extração mais cara do produto, e deixá-la de fora permitiria N varreduras do tenant inteiro em paralelo.
- **O 409 é UX, não invariante de integridade.** Dois pedidos simultâneos escapam pela janela entre o `SELECT` e o `INSERT` — viram dois históricos e dois jobs, o que é benigno por desenho (a unicidade é política de service, nunca chave primária).
- **O 429 e o `ConsumptionCounters` são eixos diferentes.** A recusa conta as **execuções do dia (UTC)** na própria tabela `Extractions`; o contador é **mensal** (`YYYY-MM`) e é alimentado pelo executor no fecho, como telemetria e insumo do metering da F8. Falha ao somar o contador **não** derruba a extração — os objetos já estão no bucket, e reprocessar tudo por causa de telemetria seria o erro maior.

## 8. Actions — contrato

### `requestExtraction(source?, matrix?, criticality?, windowFrom, windowTo) → Extractions`

Cria o histórico e enfileira; **não** produz artefato. Devolve a linha `QUEUED` — o acompanhamento é por `Extractions.status`. `requestedBy` guarda o usuário do request.

`Extractions` é `@readonly` na superfície justamente para que esta seja a única porta de entrada: um `POST` direto entraria na fila sem janela validada, sem o 409 e sem quota.

### `getDownloadUrl(extraction, artifactType, part?) → DownloadUrl`

`artifactType` ∈ `EVIDENCE_XLSX | CORPUS_NDJSON`; `part` default `1` (artefato não particionado tem uma só). Retorno:

| Campo | Semântica |
|---|---|
| `url` | URL assinada — **temporária** |
| `expiresIn` | Segundos de validade (`PRESIGNED_TTL_SECONDS`) |
| `artifactType`, `part` | O que foi efetivamente resolvido no registro |
| `sizeBytes` | Tamanho medido no upload (`null` quando o registro não o tem) |

Resolução e recusas, nesta ordem: extração com status diferente de `COMPLETED` → `artifact_not_available` (404) com o **status da extração** (é ele que explica se o artefato ainda vai nascer ou se o job morreu); sem registro para a tripla → o mesmo 404; registro `PENDING` → 404 com o status do objeto; registro `EXPIRED` **com `expiresAt` no futuro** → 404 também, porque ali o artefato nunca existiu (é a reconciliação da §5, não a retenção); vencido de fato → `artifact_expired` (410) com o `expiresAt`, e o registro é marcado `EXPIRED` (§5). A chave do registro ainda é conferida contra o prefixo do tenant do contexto antes da assinatura — posse, não só formato (§4). Cada emissão bem-sucedida grava `ObjectAccessLog`.

## 9. Exemplo — a cadeia completa

*(exemplo ilustrativo; IDs abreviados)*

```http
POST /main/requestExtraction
Content-Type: application/json

{ "matrix": "3f1c…", "windowFrom": "2026-03-01T00:00:00Z", "windowTo": "2026-04-01T00:00:00Z" }
```

```json
{ "ID": "a91b…", "status": "QUEUED", "eventCount": 0, "xlsxParts": 0, "requestedBy": "auditor@cliente.exemplo" }
```

O worker executa o job `EXPORT`; segundos depois:

```http
GET /main/Extractions(a91b…)?$select=status,eventCount,findingCount,xlsxParts,xlsxOmittedReason
GET /main/ObjectRegistry?$filter=extraction_ID eq a91b…&$select=artifactType,part,status,sizeBytes,expiresAt
```

```json
{ "status": "COMPLETED", "eventCount": 530, "findingCount": 41, "xlsxParts": 1, "xlsxOmittedReason": null }
```

Com a extração `COMPLETED` e o objeto `STORED`, a URL:

```http
POST /main/getDownloadUrl
Content-Type: application/json

{ "extraction": "a91b…", "artifactType": "EVIDENCE_XLSX" }
```

```json
{ "url": "https://<bucket>.s3.amazonaws.com/t_9c2…/extractions/a91b…/evidence-part-1.xlsx?X-Amz-…",
  "expiresIn": 300, "artifactType": "EVIDENCE_XLSX", "part": 1, "sizeBytes": 48213 }
```

O GET dessa URL vai direto ao bucket (não passa pelo produto) e a emissão fica registrada:

```http
GET /main/ObjectAccessLog?$filter=registry_ID eq <id-do-objeto>&$select=emittedAt,emittedBy,ttlSeconds
```

Trinta dias depois, com o objeto expirado e já apagado pelo janitor, o mesmo pedido responde `410 artifact_expired` — e o corpus, se o tenant configurou retenção maior, continua disponível.

## 10. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `EVIDENCE_RETENTION_DAYS` | 30 | Vida do `EVIDENCE_XLSX` — vira o `expiresAt` do registro no momento em que ele nasce (retroativo não existe: mudar o env não move objeto já gravado) |
| `CORPUS_RETENTION_DAYS` | = `EVIDENCE_RETENTION_DAYS` | Vida do `CORPUS_NDJSON`. Sem knob próprio o corpus nasce com a retenção da evidência: default mais curto apagaria o insumo do Analyze sem ninguém pedir, e default infinito faria o bucket crescer para sempre |
| `XLSX_MAX_ROWS_PER_FILE` | 100000 | Linhas por parte da planilha; ao cruzar, o exporter fecha a parte e abre a seguinte |
| `XLSX_MAX_ROWS_ABS` | 1000000 | Teto absoluto: acima dele a planilha é **omitida** com motivo (§6). O NDJSON não tem teto |
| `EXPORT_PAGE_SIZE` | 2000 | Tamanho da página de leitura de `Events`; é o que dimensiona o pico de memória do job, não o total do dataset |
| `EXPORT_MAX_RUNS_PER_DAY` | 20 | Teto **diário** de execuções por tenant — acima dele, `quota_exceeded` (429) |
| `EXPORT_MAX_WINDOW_DAYS` | 90 | Amplitude máxima da janela pedida — acima dela, `extraction_window_invalid` (400) |
| `PRESIGNED_TTL_SECONDS` | 300 | Validade da URL assinada; também o `ttlSeconds` gravado na trilha |
| `JANITOR_GRACE_MINUTES` | 30 | Margem antes de o sweep considerar `PENDING`/chave sem registro um vestígio abandonado (§5) |
| `ARCHIVE_GRACE_HOURS` | 24 | Carência após o fim do dia UTC antes de a janela ser considerada fechada (§12). **Precisa cobrir o lookback do SCAN** (1440 min): fechar antes transformaria evento normal em retardatário a cada ciclo |
| `ARCHIVE_MAX_STAGING_AGE_HOURS` | 72 | Idade de `RawStaging` sem fecho a partir da qual a política **alerta** — o sinal de que o `Events` está preso porque o arquivo não avança (§12) |
| `ARCHIVE_BATCH_ROWS` | 5000 | Lote de leitura do staging e do legado durante a consolidação; dimensiona o pico de memória do job `ARCHIVE`, não o tamanho da janela |

O tick da política (`WORKER_POLICY_INTERVAL_MS`, default 600000) é knob do worker — [job-queue.md §2](../runtime/job-queue.md).

> **`ConsumptionCounters` tem CINCO métricas desde a F8a** — `exportRuns` e `storageBytes` (desta frente), mais `scanRuns`, `ingestedEvents` e `auditRecords` ([02_Ingestao_e_Fontes.md §10.1](02_Ingestao_e_Fontes.md)). Métrica é **linha**, não coluna: acrescentar uma não migra nada, e todas contam quantidade física — preço é da camada de crédito ([ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md)).

**Knob por tenant** (`TenantSettings`, com clamp na leitura — tabela completa no [runbook §5](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)):

| Knob | Faixa | Default | FREE | Efeito |
|---|---|---|---|---|
| `ARCHIVE_RETENTION_DAYS` | 30–3650 | 365 | 90 | Vida do `ARCHIVE_NDJSON` — item de pricing do tier de conformidade. **Nunca é `0`/desligável**: `expiresAt` é obrigatório em todo objeto (ADR-0009), e arquivo sem prazo é bucket que cresce para sempre |

## 11. Erros e troubleshooting

Envelope e regras gerais: [00_Contrato_de_Erro.md](00_Contrato_de_Erro.md). Erros próprios desta frente:

| Sintoma | Causa provável | Ação |
|---|---|---|
| `extraction_window_invalid` (400) | Janela ausente, invertida, ilegível ou acima de `EXPORT_MAX_WINDOW_DAYS` | O detalhe da mensagem diz qual das quatro; recortar a janela e repetir |
| `extraction_active_conflict` (409) | Já existe extração `QUEUED`/`RUNNING` **daquela fonte** (ou do "todas as fontes", quando o pedido não traz `source`) | Aguardar o fecho — `GET /main/Extractions?$filter=status eq 'RUNNING'` — ou consultar o histórico, que talvez já tenha o artefato pedido |
| `quota_exceeded` (429) | `EXPORT_MAX_RUNS_PER_DAY` atingido no dia (UTC) | Aguardar a virada do dia ou ajustar o teto; extrações menores e mais frequentes consomem a mesma cota que as grandes |
| `artifact_not_available` (404) | Extração não está `COMPLETED` (o status vem na mensagem), objeto `PENDING`, registro `EXPIRED` com vencimento no futuro (reconciliação), `part` inexistente, ou chave fora do prefixo do tenant | Conferir `Extractions.status` e `ObjectRegistry`; `FAILED` com `error` preenchido pede um pedido novo |
| `artifact_expired` (410) | `expiresAt` no passado — a retenção do tier venceu | Pedir extração nova; para prazo maior no corpus, `CORPUS_RETENTION_DAYS` (o valor vale para objetos **futuros**) |
| `objectstore_binding_missing` (500) | Binding `mav-ctx-object-store` ausente no `srv`/`worker` | Não é erro do usuário: [runbook §5.4](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) |
| Job `EXPORT` em retry com `Extraction … não encontrado` | Job enfileirado com payload apontando extração que não existe (base restaurada, resíduo) | O job termina `FAILED` ao esgotar tentativas; nada é gravado no bucket |
| `Extractions COMPLETED` com `xlsxParts = 0` | **Comportamento correto**: dataset acima de `XLSX_MAX_ROWS_ABS` (§6) | Ler `xlsxOmittedReason` e usar o `CORPUS_NDJSON`, que tem os eventos completos |
| Planilha com menos linhas que `eventCount` | **Esperado** quando há filtro de detecção, ou quando o dataset foi omitido | `eventCount` conta eventos; a planilha tem uma linha por achado (§1) |
| `Extractions COMPLETED` com `eventCount = 0` e `findingCount = 0`, numa janela que tem eventos | **Comportamento correto** quando o pedido traz `matrix` e/ou `criticality`: evento sem achado qualificado não entra na contagem (§7), e a extração de uma matriz sem achado na janela fecha legitimamente vazia | Conferir os achados **daquela matriz** na janela (`GET /main/Findings?$filter=matrix_ID eq <uuid> and detectedAt ge <de> and detectedAt lt <até>&$count=true&$top=0`); repetir sem o filtro de detecção mostra o volume bruto da janela. Zero aqui não distingue "nada a extrair" de "pedi a matriz errada" — a contagem de achados é que distingue |
| Objeto no bucket sem linha no `ObjectRegistry` | Resíduo de tentativa anterior (retomada, §2.1) | O janitor remove na varredura (c) após o grace; se persistir, conferir o log `[janitor]` |
| `Extractions` parada em `RUNNING` e a fonte recusando pedido novo com 409 | Job `EXPORT` morreu **por fora** do executor (reaper, crash, recycle) | A varredura (d) do janitor marca `FAILED` no primeiro tick após `JANITOR_GRACE_MINUTES` e libera a fonte; o `error` da linha diz que veio da reconciliação |
| `ObjectRegistry` `EXPIRED` e o objeto ainda no bucket | Auto-`EXPIRED` de um `getDownloadUrl` negado — a marcação não apaga bytes (§5) | Nada a fazer: o próximo sweep trata a chave como órfã e a remove |
| URL assinada devolve 404 no bucket | Objeto expirou (ou foi removido) entre a emissão e o GET | Pedir outra URL; se o registro estiver `EXPIRED`, é a retenção fazendo seu trabalho |
## 12. Arquivamento contínuo (F6b)

A extração das §§1–11 é **sob demanda**: alguém pede uma janela e leva dois artefatos. O arquivamento é o oposto — **ninguém pede**, ele roda sozinho, e o que ele produz é a condição para o produto poder **apagar** `Events` do HANA. As duas coisas dividem bucket, ledger e janitor; não dividem gatilho nem finalidade.

### 12.1 As duas janelas do modelo (staging → objeto)

O `Events` guarda o **normalizado** — o formato do produto, suficiente para detectar. O payload **cru** do sistema de origem não cabe nele (nem deve: é a tabela quente do motor). Sem o cru não há reprocessamento com regra nova nem prova do que a fonte realmente disse. Daí as duas janelas:

| Janela | Onde vive | Quando nasce | Quando morre |
|---|---|---|---|
| **Staging** (`RawStaging`) | HANA, no container do tenant | **Na ingestão**, na mesma transação lógica do `INSERT` do `Events` — as duas portas (PULL do `SCAN`, PUSH do `S4_EVENTS`) capturam | No **fecho** do job `ARCHIVE` que arquivou aquela janela. Não é TTL: staging só morre com objeto `STORED` confirmado |
| **Objeto** (`ARCHIVE_NDJSON`) | Object Store (provider ou do cliente — §12.4) | Job `ARCHIVE`, um por **fonte × dia UTC** de `occurredAt` | `expiresAt` = `ARCHIVE_RETENTION_DAYS`, pelo janitor (§5) |

**A captura é obrigatória, não best-effort.** Falha ao gravar o staging **derruba a página inteira de ingestão** — o job tenta de novo. Engolir a falha reabriria em silêncio o buraco que a frente inteira existe para fechar: `Events` vivo sem cópia do cru, e o expurgo passando por cima. (Duplicata de overlap, que o dedupe já descarta, não grava staging — o cru daquela linha entrou quando ela nasceu.)

Uma linha do NDJSON é o envelope completo de um evento:

```json
{"eventId":"…","sourceId":"…","nativeEventId":"…","occurredAt":"2026-07-10T08:12:00Z","payloadHash":"…","actorId":"…","normalized":"{…}","raw":"{…}"}
```

`normalized` e `raw` viajam como **string** — o que foi gravado, byte a byte, sem reinterpretação. Evento ingerido **antes** da F6b não tem staging: ele entra no arquivo pelo passe de legado, com o envelope completo **menos** o `raw`. Arquivo honesto sobre o que existia é melhor que arquivo que finge ter o cru de todo mundo.

### 12.2 A janela, o fecho e o `part`

- **Régua de conteúdo:** dia UTC sobre `occurredAt` — a **mesma** régua do corte de retenção. Duas réguas diferentes deixariam faixa cinza permanente entre o que foi arquivado e o que pode ser apagado.
- **Régua de tempo:** a janela `D` só fecha quando `now ≥ fim(D) + ARCHIVE_GRACE_HOURS`, medido no **relógio de parede**. A carência precisa cobrir o lookback do `SCAN` — do contrário, o evento que a fonte entrega com atraso normal viraria retardatário todo ciclo.
- **Uma janela por vez, por fonte.** A política enfileira a janela **mais antiga não coberta** e não enfileira outra enquanto houver job `ARCHIVE` vivo para aquela fonte. É essa disciplina que faz o watermark avançar em sequência, sem cálculo de contiguidade espalhado pelo código.
- **Retardatário vira `part`.** Staging que aparece **abaixo** do watermark (a janela dele já fechou) gera um job suplementar, que grava `<dia>.p2.ndjson.gz`, `.p3`, … O suplemento **não mexe no watermark**: ele não estende a fronteira do que está coberto, só completa o que já estava.
- **Idempotência:** a chave do objeto é determinística por `(fonte, janela, part)`, e o registro é **registry-first** como no `EXPORT` (§2). Job re-executado recicla o `PENDING` e reescreve a mesma chave.

### 12.3 O invariante: archive-before-purge, fail-closed

O expurgo de `Events` nasceu **desligado de propósito** (`RETENTION_EVENTS_DAYS = 0`): sem arquivo, apagar seria destruir a única cópia. Com a F6b ele pode ser ligado, e passa a obedecer **dois portões**:

```text
corte efetivo da fonte = min( cutoff do knob , Sources.archiveWatermarkTo )
```

| Situação da fonte | O que a retenção faz |
|---|---|
| `archiveWatermarkTo` **nulo** (nenhuma janela arquivada) | **Nada é apagado** daquela fonte — e o log avisa: `[retention] archive-before-purge: fonte <ID> SEM arquivo confirmado — N linha(s) retida(s)` |
| Watermark **anterior** ao corte do knob | Apaga só até o watermark — o resto espera o arquivo alcançar |
| Watermark **além** do corte | O corte do knob manda; arquivar não antecipa expurgo |

**Fail-closed é o ponto:** todo caminho de falha do arquivamento (bucket fora, credencial revogada, job travado) resulta em **menos** expurgo, nunca em mais. A ordem destrutiva dentro do job segue o mesmo princípio, e cada inversão dela é coberta por teste discriminador: (1) objeto `STORED` confirmado → (2) só então `DELETE` do staging → (3) só então o watermark avança → (4) só então a retenção alcança aquelas linhas.

Na prática a corrida não é apertada: o arquivo fecha em ~D+1 e o corte de retenção fica a ≥30 dias (piso do knob) — cerca de 29 dias de folga.

### 12.4 Modo avançado — o bucket do próprio cliente

Por padrão (`PROVIDER`) o arquivo vai para o bucket do provider, sob o prefixo do tenant (ADR-0008). O cliente que precisa do arquivo **na sua própria conta** — política interna, região específica, retenção que ele controla — configura o modo `TENANT_DESTINATION`.

**A credencial nunca é custodiada.** Ela vive na Destination da subaccount **do cliente**, é lida por requisição/job e morre com o escopo — o produto não guarda, não loga e não devolve. Revogar a Destination é ato do cliente e o efeito é imediato: o job `ARCHIVE` falha tipado, o watermark não avança e o expurgo **continua bloqueado** (§12.3).

Receita da Destination (subaccount do assinante):

| Campo | Valor |
|---|---|
| **Name** | à escolha do cliente — é o que se informa em `checkArchiveDestination` / `setArchiveMode` |
| **Type** | `HTTP` |
| **URL** | o endpoint do Object Store (mesmo valor de `MAV.host`; o campo é obrigatório no cockpit) |
| **Authentication** | `BasicAuthentication` — **User** = *access key id*, **Password** = *secret access key* |
| `MAV.connectorType` | `ARCHIVE` — é o que distingue esta Destination das de **fonte** (ADR-0023) |
| `MAV.bucket` | nome do bucket de destino |
| `MAV.host` | endpoint S3-compatível (ex.: `s3.eu-central-1.amazonaws.com`) |
| `MAV.region` | região do bucket (ex.: `eu-central-1`) |

O produto grava **somente** sob `ctx-archive/` nesse bucket. A permissão mínima da credencial é `PutObject`, `GetObject`, `HeadObject` e `DeleteObject` nesse prefixo — `GetObject` é exigido pelo replay (§12.5) e `DeleteObject`, apenas para o objeto-sonda se limpar.

**A sonda é obrigatória para ligar o modo.** `setArchiveMode('TENANT_DESTINATION', …)` roda a mesma verificação de `checkArchiveDestination` **na própria chamada** e recusa com `422` se ela reprovar — trocar o destino do arquivo às cegas mandaria o produto arquivar em lugar nenhum e o expurgo pararia dias depois, longe da causa. A sonda tem três camadas, e o campo `stage` do resultado diz onde parou:

| `stage` | O que foi provado (ou falhou) |
|---|---|
| `DESTINATION` | A Destination resolve na subaccount do assinante e cumpre o contrato de propriedades |
| `CLIENT` | O cliente S3 nasce dessas propriedades e da credencial |
| `PROBE` | Um objeto-sonda foi **gravado, lido e removido** no bucket do cliente — o único elo que prova permissão de verdade |

Trocar de modo **não move** o que já foi arquivado: objeto antigo continua onde está, registrado e válido. O ledger é um só; a chave de cada linha diz de qual bucket ela é.

### 12.5 Replay — reconstruir uma janela a partir do arquivo

`replayArchive(source, windowFrom, windowTo)` enfileira um job por objeto `STORED` que **intersecta** a janela pedida (partes incluídas). Cada job baixa o NDJSON, descompacta e re-insere os eventos. Janela sem nenhum objeto é **recusada** com `404`, não respondida com lista vazia: "replay concluído, 0 objetos" leria como janela restaurada.

- **Reconstrói, não reinterpreta.** O `normalized` gravado é reinserido como está; o `eventId` **original** é preservado. Replay não é reprocessamento com regra nova — é trazer de volta a linha que existia.
- **Dedupe pela UNIQUE.** Evento que ainda está no HANA colide em `(source, nativeEventId, payloadHash)` e é contado como `deduped`, não como erro. Rodar replay duas vezes é seguro.
- **Reclassificação é consequência esperada:** o evento reinserido nasce sem `classifiedAt` e volta à fila de classificação — que é o comportamento correto para uma linha que voltou a existir.

### 12.6 Troubleshooting específico

| Sintoma | Causa provável | Ação |
|---|---|---|
| `[retention] archive-before-purge: fonte <ID> SEM arquivo confirmado` | Fonte nunca teve janela arquivada — ou o primeiro `ARCHIVE` ainda não fechou | **É o invariante trabalhando.** Conferir `Jobs` de `kind='ARCHIVE'` daquela fonte e `ObjectRegistry` com `artifactType='ARCHIVE_NDJSON'`; nada a "consertar" na retenção |
| `[archive] fail-closed: fonte <ID> … purge bloqueado` | Staging mais velho que `ARCHIVE_MAX_STAGING_AGE_HOURS` sem fecho | Ver por que o job não fecha: `Jobs.lastError` da fonte, binding do Object Store, ou (modo avançado) a Destination |
| Job `ARCHIVE` em `FAILED` com `archiveDestination` inválida | Destination sem `MAV.bucket`/`MAV.host`, ou credencial revogada | Rodar `checkArchiveDestination` — o `stage` diz a camada. Enquanto durar, o expurgo daquela fonte fica parado (correto) |
| `setArchiveMode` recusado com `422 archive_probe_failed` | A sonda reprovou na chamada | O `message` traz o detalhe da camada; corrigir a Destination e repetir. O modo **não** muda com sonda vermelha |
| Watermark não avança, mas os objetos estão `STORED` | Buraco: a janela fechada não encosta no watermark anterior | Log `[archive] watermark NÃO avançado: buraco antes de …`. A guarda é deliberada — avançar por cima do buraco autorizaria expurgo de janela sem arquivo |
| `ObjectRegistry` `STORED` e vencido, com chave `ctx-archive/…` | Objeto no bucket **do cliente** (§12.4) — o janitor não apaga fora do prefixo do tenant | Esperado. A expiração daquele objeto é do cliente (lifecycle rule do bucket dele) |
| `replayArchive` recusado com `404` (`ArchiveObject`) | Nenhum objeto `STORED` intersecta a janela pedida | Conferir se a janela já foi arquivada (`archiveWatermarkTo`) e se o `expiresAt` não venceu — objeto expirado foi apagado pelo janitor. A recusa é deliberada: devolver "0 objetos" com `200` leria como janela restaurada |
