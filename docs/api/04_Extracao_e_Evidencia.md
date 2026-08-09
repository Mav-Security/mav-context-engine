# Extração e Evidência (F6)

Contrato do que o cliente **leva para fora** do produto: uma janela de eventos vira dois artefatos da mesma execução — planilha classificada para o auditor e NDJSON bruto para o corpus —, gravados sob prefixo obrigatório do tenant, com histórico real por pedido e download por URL assinada auditada.

## Status

| Campo | Valor |
|---|---|
| Serviço | `MainService` (`/main`, OData V4) |
| Entidades novas | `Extractions`, `ObjectRegistry`, `ObjectAccessLog`, `ConsumptionCounters` — todas **`@readonly`** na superfície (quem escreve são as actions, o executor e o janitor) |
| Actions | `requestExtraction(source?, matrix?, criticality?, windowFrom, windowTo)` · `getDownloadUrl(extraction, artifactType, part?)` |
| Executor | `EXPORT` (worker da fila única — [job-queue.md](../runtime/job-queue.md)) · política periódica `storage-janitor` |
| Fontes JS | [`srv/lib/tenant-storage.js`](../../srv/lib/tenant-storage.js) (ponto único do bucket) · [`srv/lib/extract/`](../../srv/lib/extract/exporter.js) (`exporter`/`excel`/`ndjson`/`janitor`) · [`srv/service.js`](../../srv/service.js) |
| Requests | [`requests/extracao.http`](requests/extracao.http) |
| Decisões | [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) (isolamento por prefixo) · [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) (artefato dual + retenção por tier) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única) |

## 1. O artefato dual — e por que dois

Toda execução materializa **os dois** artefatos, sob o mesmo prefixo de tenant e a partir da mesma leitura:

| Artefato | Conteúdo | Consumidor | Granularidade | Retenção |
|---|---|---|---|---|
| `EVIDENCE_XLSX` | Planilha `.xlsx` classificada, header fixo `occurredAt · eventType · actor · criticality · rule · matrix · source` | **Humano** (auditor/operador) — abre, filtra, anexa ao processo | **Uma linha por ACHADO**; evento sem achado entra com uma linha e as colunas de detecção vazias | `EVIDENCE_RETENTION_DAYS` (30 d) |
| `CORPUS_NDJSON` | `.ndjson.gz` — uma linha JSON por evento: `{ eventId, occurredAt, sourceId, normalized }`, com o `normalized` **bruto** | **Máquina** (pilar Analyze, reprocessamento) | **Uma linha por EVENTO** | `CORPUS_RETENTION_DAYS` (herda a da evidência quando não configurado) |

Um artefato só não atende os dois: planilha truncada e formatada não é insumo íntegro de treino, e NDJSON não é evidência que alguém abre numa auditoria (ADR-0009). Por isso **o corpus nunca é omitido**, mesmo quando a planilha é (§6).

**Os dois nascem antes da primeira página de eventos.** Janela sem nenhum evento produz uma planilha só com o cabeçalho e um NDJSON vazio — "varri e não detectei nada" é resposta, e é assinável; artefato ausente seria indistinguível de job que morreu no meio.

**Rótulos, não UUIDs.** As colunas `rule`, `matrix` e `source` saem com o nome da regra, o nome da matriz e o `destinationName` da fonte. Registro apagado depois do achado cai para o próprio ID — o achado histórico continua explicável.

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

O tick da política (`WORKER_POLICY_INTERVAL_MS`, default 600000) é knob do worker — [job-queue.md §2](../runtime/job-queue.md).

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
| Objeto no bucket sem linha no `ObjectRegistry` | Resíduo de tentativa anterior (retomada, §2.1) | O janitor remove na varredura (c) após o grace; se persistir, conferir o log `[janitor]` |
| `Extractions` parada em `RUNNING` e a fonte recusando pedido novo com 409 | Job `EXPORT` morreu **por fora** do executor (reaper, crash, recycle) | A varredura (d) do janitor marca `FAILED` no primeiro tick após `JANITOR_GRACE_MINUTES` e libera a fonte; o `error` da linha diz que veio da reconciliação |
| `ObjectRegistry` `EXPIRED` e o objeto ainda no bucket | Auto-`EXPIRED` de um `getDownloadUrl` negado — a marcação não apaga bytes (§5) | Nada a fazer: o próximo sweep trata a chave como órfã e a remove |
| URL assinada devolve 404 no bucket | Objeto expirou (ou foi removido) entre a emissão e o GET | Pedir outra URL; se o registro estiver `EXPIRED`, é a retenção fazendo seu trabalho |
