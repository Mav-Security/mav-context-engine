# PROMPT — Arquivamento contínuo (F6b): staging do RAW, job ARCHIVE, archive-before-purge e bucket do cliente

**Ref:** [PLAN_CTX_ARQUIVO_RETENCAO.md](PLAN_CTX_ARQUIVO_RETENCAO.md) (fonte da verdade — este PROMPT executa, não re-decide); implementações de referência: `srv/lib/extract/exporter.js` (registry-first + upload com meter: `beginObject:230`, fluxo `:253-295`, `module.exports:718`), `srv/lib/extract/ndjson.js` (writer streaming), `srv/lib/tenant-storage.js` (`putStream:264`, `s3():133`, `credentials():110`, `keyFor:219`), `srv/lib/retention.js` (`RETENTION_OWNED:98-104`, `RETENTION_EXEMPT:130`, `cutoffPredicates:289`, `purgeEntity:315`, sweep `:420-450`), `srv/connectors/scan.js:184-200` e `ingest.js:85-100` (os INSERTs de `Events`), `destinations.js:219/:420-428` (`resolveSourceDestination`+`validate` → `{destination, connectorType, properties}`); [master §4.6](../PLAN_CTX_MASTER.md); [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) · [ADR-0009](../../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) · [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md).
**Pré-requisito:** F6 integrada (`git log -1 -- srv/lib/extract/exporter.js`); retenção integrada (`git log -1 -- srv/lib/retention.js`); F4b integrada na working tree (o `ingest.js` que recebe a captura nasceu lá — conferir na ETAPA 0).
**Resultado:** evento ingerido (pull ou push) tem linha em `RawStaging` na mesma passada; janela diária fechada vira objeto `archive/<sourceId>/<YYYY-MM-DD>.ndjson.gz` **STORED** no `ObjectRegistry` com `recordCount`/`sha256`, `Sources.archiveWatermarkTo` avança (contíguo, nunca retrocede) e o staging da janela morre; com `RETENTION_EVENTS_DAYS` ligado, o sweep de `Events` deleta **só** `occurredAt < min(cutoff, watermark)` e loga alerta nomeando fonte+janela quando o guard reteve (TC-CTX-25); `replayArchive` reconstrói a janela pelo dedupe da UNIQUE; modo avançado grava no bucket **do cliente** e credencial revogada → job falha tipado com purge seguindo bloqueado (TC-CTX-26).

Entrega altera **persistência transacional, workers e um caminho DESTRUTIVO (expurgo)** — categoria **CRÍTICO**; a seção `ATALHO DE VALIDAÇÃO PROFUNDA` permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: `exporter.js:253-295` (registry PENDING → meter/putStream → markStored), `retention.js:233-273` (política com dupla guarda barata→cara), `scan.js:48-57` (deps injetáveis), `archive-schedule` no molde de `retention.schedule`.
2. **Zero breaking changes** — `RETENTION_EVENTS_DAYS` continua default 0 (nada passa a ser expurgado por esta entrega); extração da F6 intocada; o guard novo só **reduz** o alcance de um expurgo que hoje nem roda.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. Linhas medidas em 2026-08-19; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework prescrita fora do padrão já provado exige smoke descartável antes do caminho de produção. Nesta entrega: (a) `GetObject` streaming + gunzip para o replay (o repo só tem upload — smoke na ETAPA 0.3); (b) `S3Client` construído de Destination (endpoint de terceiro) — a sonda TC-ARC-10 é o teste vivo, mas o shape das properties se mede na ETAPA 0.3 contra uma destination de teste apontando o PRÓPRIO bucket do provider (não inventa provedor).
7. **Contrato de retorno de lib externa** — Dois retornos controlam fluxo: (a) o dedupe do replay usa `isUniqueViolation` (`srv/lib/errors.js:241-247` — sqlite `errcode` 1555/2067, HANA `code` 301; usar a função, nunca reimplementar); (b) todo DELETE conta linhas por `affectedRows` de `srv/lib/job-queue.js` (contrato já medido: shape desconhecido → 0 e o laço PARA — nunca reportar expurgo/limpeza que talvez não ocorreu).
8. **Nada de credencial persistida/logada** — a credencial da Destination do cliente vive só no escopo do request/job; nenhuma linha de banco, env, log ou erro a carrega (TC-ARC-9 varre). Mensagem de falha cita o NOME da destination, nunca propriedades.
9. **A ordem destrutiva é sagrada** — staging só é deletado APÓS `markStored` confirmado; watermark só avança com contiguidade; `Events` só sai sob o `min()` do guard. Inverter qualquer uma é perda de dado com suíte verde — cada uma tem mutação própria (M1–M3).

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

O expurgo de `Events` foi entregue **desligado de propósito** ("quem liga é o arquivamento contínuo" — `retention.js:95-97`): `normalized` é a única cópia do dado. Esta entrega cria a cópia durável (NDJSON no Object Store, registry-first) e o invariante que torna o expurgo seguro. Todas as decisões (staging×inline, ledger único, janela por `occurredAt`, watermark contíguo, modo avançado) estão no PLAN §3 — aqui viram passos.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura + 1 smoke descartável.

PLAN e PROMPT redigidos em 2026-08-19. Execução >7 dias depois → re-rodar todos os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

```bash
git log --oneline -1 -- srv/lib/extract/exporter.js srv/lib/retention.js
git status --porcelain srv/connectors/ingest.js   # F4b vive na working tree (não commitada) — esperado 'A '/'??'; anotar
grep -n "createMeter\|beginObject" srv/lib/extract/exporter.js | head -3
```

### 0.2 Ancoragem no alvo

- [ ] `grep -n "entity Sources : cuid, managed" db/schema.cds` → `:161`; `grep -n "scanWatermarkTo     :" db/schema.cds` → `:193`; `grep -c "archiveWatermarkTo" db/schema.cds` → **0**
- [ ] `grep -n "entity Events : cuid" db/schema.cds` → `:415`; `grep -n "assert.unique.idempotency" db/schema.cds` → `:432`
- [ ] `grep -n "type JobKind" db/schema.cds` → `:57`; `grep -c "ARCHIVE" db/schema.cds` → **0**; `grep -n "type ArtifactType" db/schema.cds` → `:594`
- [ ] `grep -n "extraction   : Association to Extractions not null" db/schema.cds` → `:662`; **inventário R3**: `grep -rn "extraction_ID\|\.extraction" srv/ --include=*.js | grep -v node_modules` — listar TODOS os call sites que assumem extração presente (esperados: `exporter.js`, `janitor.js:176` e a projeção do service) e anotar na tabela de findings o plano de ajuste de cada um
- [ ] `grep -n "'mav.context.Events': {" srv/lib/retention.js` → `:98`; `grep -n "RETENTION_EXEMPT" srv/lib/retention.js` → `:130`; `grep -n "RETENTION_EVENTS_DAYS" srv/lib/tenant-settings-registry.js` → `:26` (default 0, `zeroDisables`)
- [ ] `grep -n "function keyFor\|async function putStream\|function credentials\|function s3" srv/lib/tenant-storage.js` → `:219/:264/:110/:133`
- [ ] `grep -n "alive.has(row.extraction_ID)" srv/lib/extract/janitor.js` → presente (a reconciliação PENDING que a ETAPA 1 ajusta)
- [ ] `ls srv/connectors/archive.js test/lib/test-archive.js 2>&1` → **2× inexistente**; `grep -rn "RawStaging\|ArchiveSettings\|ARCHIVE_RETENTION_DAYS\|archive-schedule" srv/ db/ test/` → **0**
- [ ] `grep -n "entity NotificationSettings" db/schema.cds srv/service.cds` → padrão do singleton a espelhar
- [ ] `npm test 2>&1 | tail -3` → registrar baseline (esperado: 43 pass / 0 fail ou o vigente)

### 0.3 Smokes descartáveis (Diretiva 6)

1. **Download streaming**: com o binding real do DEV (ou sqlite/skip local), `GetObjectCommand` + pipe por `zlib.createGunzip()` de um objeto existente do bucket do provider — provar o caminho de LEITURA que o replay usa (o repo só tem upload). Se local sem binding: smoke adiado para a ETAPA 8 com anotação.
2. **Cliente por Destination**: criar no cockpit do DEV uma destination `CTX_ARCHIVE_SMOKE` apontando o PRÓPRIO bucket do provider (properties `MAV.connectorType=ARCHIVE`, `MAV.bucket`, `MAV.host`, `MAV.region`, `User`/`Password` = access key/secret) e medir: `resolveSourceDestination('CTX_ARCHIVE_SMOKE','ARCHIVE',{subdomain})` devolve as properties esperadas e um `S3Client` montado delas faz `HeadBucket` com sucesso. O shape medido vira a **receita documentada** (ETAPA 7). Sem acesso ao cockpit agora → registrar e medir na ETAPA 8 (o desenho não muda: `properties` é um dicionário — `destinations.js:420-428`).

**Runtime:** os smokes acima são a validação runtime desta etapa; o resto é leitura.

---

## ETAPA 1 — Schema + inventário do ledger (Complexidade: Média)

**Arquivos:** `db/schema.cds`, `srv/service.cds`, `srv/lib/extract/janitor.js`

1.1 `RawStaging`, `Sources.archiveWatermarkTo`, `JobKind.ARCHIVE`, `ArtifactType.ARCHIVE_NDJSON` — exatamente como no PLAN §2 (comentários incluídos: vida curta por desenho; espelho do scanWatermark; 7 chars no String(10)).
1.2 `ObjectRegistry`: `extraction` perde o `not null`; colunas novas nullable `source : Association to Sources`, `windowFrom`, `windowTo` (Timestamp), `recordCount` (Integer) — com o comentário "null ⇔ objeto de EXTRAÇÃO / preenchidos ⇔ objeto de ARQUIVO; a idempotência do arquivo é `(source, artifactType, windowFrom, part)`, garantida por 1-job-por-janela (PLAN §3.3)".
1.3 Ajustar os call sites do inventário R3 (ETAPA 0.2): a reconciliação PENDING do janitor trata linha com `extraction_ID` null pela liveness de **job ARCHIVE vivo da mesma (source, windowFrom)** (mesma mecânica do `alive` atual); o janitor de expiração ganha o pulo de objeto `mode TENANT` — como o registro não guarda o modo, a regra é: **objeto de arquivo cujo `objectKey` NÃO começa pelo prefixo do provider** (`t_<hash>/`) é do bucket do cliente → pular com log (o `assertPrefixedKey` de `tenant-storage.js` já protege o delete de qualquer forma — documentar o duplo cinto).
1.4 `srv/service.cds`: `ArchiveSettings` como projeção (padrão `NotificationSettings:130`) + declarar as actions da ETAPA 4.

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile db/ --to sql | grep -iE "rawstaging|archivewatermarkto|recordcount"` → colunas no DDL; `extraction_ID` sem `NOT NULL` na tabela do registry
- [ ] `node test/lib/test-retention-coverage.js` → **FALHA nomeando `RawStaging`** (é o guard funcionando — a classificação entra na ETAPA 5)

**Runtime:** n/a (only static) — consumidores chegam nas etapas 2-5.

---

## ETAPA 2 — Captura nas duas portas (Complexidade: Baixa)

**Arquivos:** `srv/connectors/scan.js`, `srv/connectors/ingest.js`

Após o `inserted++` de cada porta (`scan.js:196`, `ingest.js:~97`): `INSERT.into(RAW_STAGING).entries({ event_ID: <ID do INSERT>, source_ID, occurredAt: evt.occurredAt, raw: JSON.stringify(raw|ce), capturedAt: new Date(nowMs).toISOString() })`. Duplicata (`deduped`) **não** grava staging. Falha do INSERT de staging **propaga** (derruba o job — Diretiva 9; comentário no código citando P2).

### Validação da Etapa 2

**Estática:** `grep -n "RawStaging\|RAW_STAGING" srv/connectors/scan.js srv/connectors/ingest.js` → captura nas DUAS portas; `node --check` nos dois.
**Runtime:** coberto por TC-ARC-1 (ETAPA 6) — declarado para não duplicar harness.

---

## ETAPA 3 — `archive.js`: política + executor (Complexidade: Alta)

**Arquivos:** `srv/connectors/archive.js` (NOVO), `srv/connectors/index.js`

3.1 **Knobs** (padrão `readPositiveIntEnv` — `scan.js:43`): `ARCHIVE_GRACE_HOURS=24`, `ARCHIVE_MAX_STAGING_AGE_HOURS=72`, `ARCHIVE_BATCH_ROWS=5000`. `ARCHIVE_RETENTION_DAYS` vem do registry de TenantSettings (ETAPA 5).
3.2 **`schedule(db, ctx)`** — política (molde `retention.js:233`): janelas-dia fechadas (`dia(min(occurredAt, capturedAt)) < hoje − grace` — o `min()` cobre relógio de origem no futuro, PLAN R5) com staging pendente, agrupadas por fonte; sem job `ARCHIVE` vivo da mesma (fonte, janela) (predicado no molde `hasLiveScanJob`); enfileira `{kind:'ARCHIVE', source, payload:{windowFrom, windowTo, mode:'window'}}`. Staging mais velho que `ARCHIVE_MAX_STAGING_AGE_HOURS` sem arquivo → `logger.error('[archive] fail-closed: fonte X janela Y há Zh sem arquivo — purge bloqueado')`.
3.3 **`executor(job, ctx, overrides)` modo `window`**:
   1. registry: reusar `beginObject`/`markStored` do exporter SE a assinatura comportar os campos novos com ajuste mínimo (extractionId opcional + source/window/recordCount) — senão, funções irmãs locais no MESMO shape (decidir na leitura; anotar finding);
   2. `keyFor(prefix, 'archive', sourceId, 'YYYY-MM-DD' [+ '.pN'] + '.ndjson.gz')`; `part` = próximo livre da chave `(source, ARCHIVE_NDJSON, windowFrom)`; `part>1` ⇒ retardatário (PLAN §3.3);
   3. stream: `createMeter()` (exportado pelo exporter — conferir `module.exports:718`; senão extrair) → `putStream` → linhas via `createNdjsonWriter`: staging da janela em lotes de `ARCHIVE_BATCH_ROWS` com envelope `{eventId, sourceId, nativeEventId, occurredAt, payloadHash, normalized, raw}`; janela **legada** (Events com `occurredAt` na janela SEM staging e `< primeiro capturedAt`) → mesmas linhas sem `raw` e manifest `payloadKind:'normalized-only'` no log + `recordCount` do registro;
   4. `markStored` (+`recordCount`) → `bumpCounter('storageBytes')` (helper do exporter);
   5. **watermark**: avançar `Sources.archiveWatermarkTo = windowTo` SOMENTE se não existe staging pendente com `occurredAt < windowTo` da fonte E não existe janela anterior sem objeto STORED — UPDATE com guard anti-retrocesso (`where archiveWatermarkTo < X or is null`, molde `scan.js:216-219`);
   6. `DELETE RawStaging` da janela — **depois** do markStored (Diretiva 9), contado por `affectedRows`.
3.4 **modo `replay`** (payload `{objectKey|window, mode:'replay'}`): `GetObject` → gunzip → linha a linha → `INSERT Events` com `isUniqueViolation → deduped` (inserindo o `normalized` gravado — PLAN §3.7) → `classifyPending`. **Não** grava staging (o RAW já está arquivado) e **não** mexe em watermark.
3.5 Call sites em `registerAll()`: `executors.register('ARCHIVE', …)` + `policies.register('archive-schedule', …)` com comentários F6b.

### Validação da Etapa 3

**Estática:** `node --check srv/connectors/archive.js`; guarda E call site: `grep -n "function executor\|function schedule" srv/connectors/archive.js` **e** `grep -n "register('ARCHIVE'\|archive-schedule" srv/connectors/index.js`; `node test/lib/test-registry-coverage.js` e `node test/integration/test-scan-pipeline.js` → verdes (kind+política novos fixados nas asserções nominais — ajustar as listas é PARTE desta etapa).
**Runtime:** bateria da ETAPA 6.

---

## ETAPA 4 — Storage por Destination + settings + actions (Complexidade: Alta)

**Arquivos:** `srv/lib/tenant-storage.js`, `srv/service.js`, `srv/service.cds`

4.1 `tenant-storage.js`: `putStream`/`headObject`/`deleteObject` ganham parâmetro opcional `{ s3: {client, bucket} }` (default = provider via `s3()` — zero mudança para os chamadores atuais); função nova `clientFromDestination(properties)` monta `{client: S3Client, bucket}` das properties medidas na ETAPA 0.3 — **sem cache** (credencial transitória, Diretiva 8).
4.2 `ArchiveSettings` singleton (leitura lazy com default `mode:'PROVIDER'`); action `setArchiveMode(mode, destinationName)` (Admin) grava após sonda verde.
4.3 Action `checkArchiveDestination(destinationName)` (Admin) — 3 camadas no molde do `checkSourceDestination` (`check.js:214+`): (1) resolve `expectedType:'ARCHIVE'` tenant-aware; (2) monta cliente; (3) sonda: `putStream` de objeto `archive/__probe/<uuid>` no bucket DO CLIENTE → `headObject` → `deleteObject`; devolve `{ok, stage, code, message, checkedAt}`. Chaves de erro novas → catalogar (ETAPA 7).
4.4 O executor (ETAPA 3) resolve o cliente por `ArchiveSettings.mode` no INÍCIO do job; `TENANT_DESTINATION` com falha → erro tipado → retry/FAILED da fila (a consequência fail-closed é o watermark parado — nada mais a codar).

### Validação da Etapa 4

**Estática:** `grep -n "clientFromDestination" srv/lib/tenant-storage.js srv/connectors/archive.js` → definição + uso; `grep -n "checkArchiveDestination\|setArchiveMode\|replayArchive" srv/service.cds srv/service.js` → declaração + handlers; `npx cds compile srv/` sem erro.
**Runtime:**

- [ ] Comando: `node test/lib/test-tenant-storage.js` (estendida com o cliente injetado) → `0 fail`, provando que os chamadores atuais continuam no provider por default.

---

## ETAPA 5 — Guard archive-before-purge + classificação de retenção (Complexidade: Média)

**Arquivos:** `srv/lib/retention.js`, `srv/lib/tenant-settings-registry.js`

5.1 `RETENTION_OWNED['mav.context.Events']` ganha `archiveGuard: true`; no sweep (`:420-450`), entidade com `archiveGuard` roda **por fonte**: cutoff efetivo = `min(cutoffIso, source.archiveWatermarkTo)`; fonte sem watermark → pula com `logger.warn('[retention] archive-before-purge: fonte X sem arquivo confirmado — N linha(s) retida(s)')` contando as retidas (`SELECT count` barato). O knob 0 continua saindo ANTES (nada muda desligado).
5.2 `RawStaging` entra em `RETENTION_EXEMPT` com a justificativa do PLAN §2 (quem apaga é o fecho do ARCHIVE; velho-sem-arquivo é ALERTA).
5.3 Registry de settings: `ARCHIVE_RETENTION_DAYS: { type:'int', min:30, max:3650, default:365 }` + `TIER_DEFAULTS.FREE.ARCHIVE_RETENTION_DAYS: 90`; o executor lê via override do tenant (mesmo caminho do `retention.schedule`: `listTenantSettings` + `clampSetting`).

### Validação da Etapa 5

**Estática:** `grep -n "archiveGuard" srv/lib/retention.js` → spec + uso no sweep (guarda E call site); `node test/lib/test-retention-coverage.js` → **verde de novo** (RawStaging classificada); `node test/lib/test-settings-registry.js` → verde com o knob novo.
**Runtime:** TC-ARC-6 (ETAPA 6).

---

## ETAPA 6 — Bateria TC-ARC + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-archive.js` (NOVO), suítes vizinhas ajustadas

Harness `cds.test` + sqlite com CSN real (molde `test-retention.js`; storage = stub injetado em memória `{putStream, headObject, deleteObject, getStream}` — os BYTES reais são da ETAPA 8). Casos TC-ARC-1..12 exatamente como no PLAN §5.1 — IDs estáveis, um a um, incluindo os proibitivos TC-ARC-6 (TC-CTX-25) e TC-ARC-9 (TC-CTX-26, com a varredura de credencial em banco/log).

| # | Mutação (reverter após cada; hash conferido) | Caso que TEM de falhar |
|---|---|---|
| M1 | Remover o `min(cutoff, watermark)` do sweep (guard fora) | TC-ARC-6 |
| M2 | Watermark avança sem checar contiguidade | TC-ARC-5 |
| M3 | `DELETE RawStaging` ANTES do `markStored` | TC-ARC-2 (com storage stub que falha o upload) |
| M4 | `part` fixo em 1 | TC-ARC-4 |
| M5 | Captura best-effort (`try/catch` engolindo o INSERT de staging) | TC-ARC-1 |

### Validação da Etapa 6

**Estática:** `grep -c "TC-ARC-" test/lib/test-archive.js` → ≥12.
**Runtime:** `node test/lib/test-archive.js` → `≥12 pass, 0 fail`, exit 0; M1–M5 → exit 1 no caso esperado, revert byte a byte por `git hash-object`.

---

## ETAPA 7 — Parâmetros, docs, ADR-adendo e ROTEIRO (Complexidade: Baixa)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/04_Extracao_e_Evidencia.md`, `docs/api/requests/extracao.http`, `docs/architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

1. Envs novas na tabela OWNED (consumidor `arquivo:linha` real); knob de tenant documentado junto dos `RETENTION_*`.
2. Seção "Arquivamento contínuo (F6b)" no doc de evidência: as duas janelas do modelo (staging→objeto), o invariante, o modo avançado com a **receita medida** da destination `ARCHIVE`, replay, e o troubleshooting (alerta de fail-closed = o que conferir).
3. Coleção `.http`: `checkArchiveDestination`, `setArchiveMode`, `replayArchive` (+ casos de recusa).
4. **Adendo datado** na `## Observações` do ADR-0009 (2º produtor do ledger; corpo intacto — regra README §4).
5. ROTEIRO §4.7b: itens marcados entregues com evidência de 1 linha (paths `work/` até o arquivamento do par).

### Validação da Etapa 7

**Estática:** `node test/lib/test-env-registry.js` → 0 fail; `grep -n "checkArchiveDestination" docs/api/requests/extracao.http` → presente; `grep -n "2026-08" docs/architecture/adr/ADR-0009-*.md` → adendo datado; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação/registro.

---

## ETAPA 8 — Validação consolidada + cadeia no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Baseline do HEAD antes de atribuir falha à entrega.

- [ ] `npm test` → sem regressão vs baseline (+TC-ARC); `npm run lint` → exit 0
- [ ] **Deploy DEV** (receitas provadas): HANA ligado; build de `Y:` **conferindo o guard** `check-build-resources` (schema change! — a lição da F4b); `cf deploy`; upgrade dos tenants confirmado com probe de colunas (`RAWSTAGING`, `ARCHIVEWATERMARKTO` no container do assinante)
- [ ] **Cadeia §5.2 do PLAN** com `ARCHIVE_GRACE_HOURS` reduzido por env no worker: staging real → objeto STORED (registry + `headObject` + download/gunzip com `recordCount` linhas) → watermark → alerta do guard com janela pendente → purge da janela coberta → replay restaurando contagem. Outputs reais na tabela de findings; probe no droplet com `cds.model` linkado antes do `connect`; **limpar** todo material semeado.
- [ ] Smokes adiados da ETAPA 0.3 (destination `ARCHIVE` real) executam aqui.
- [ ] Impossível no ambiente → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador).

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** registries de dívida + este par.

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] DT pré-existente resolvida por esta entrega → fluxo `/close-dt` (RESOLVIDA primeiro; remover, nunca tachar). Conferir: `grep -in "arquiv\|archive\|F6b" docs/debt/*.md`.
- [ ] DTs novas → CONSOLIDADA + PENDENTES no mesmo ato.
- [ ] 3 portas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), `mv` do par para `done/` com ajuste de links (`](../../x/` → `](../../../x/`; irmãos), links cruzados re-apontados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota `**Status:** parcial — <falta>. Move após <gatilho>.`

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + inventário R3 + smokes de leitura/destination | Média | leitura + smokes |
| 1 | Schema + generalização do ledger + janitor | Média | `db/schema.cds`, `service.cds`, `janitor.js` |
| 2 | Captura do RAW nas duas portas | Baixa | `scan.js`, `ingest.js` |
| 3 | `archive.js` (política+executor window/replay) + call sites | Alta | `archive.js`, `index.js` |
| 4 | Cliente por Destination + settings + actions | Alta | `tenant-storage.js`, `service.*` |
| 5 | Guard archive-before-purge + EXEMPT + knob de tier | Média | `retention.js`, `tenant-settings-registry.js` |
| 6 | Bateria TC-ARC-1..12 + mutações M1-M5 | Alta | `test/lib/test-archive.js` |
| 7 | Params + docs + requests + adendo ADR-0009 + ROTEIRO | Baixa | `docs/**` |
| 8 | Consolidada + cadeia no DEV | Alta | execução |
| 9 | Sync de dívidas + arquivamento do par | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (2 e 4 independentes entre si após a 1; 3 depende de 1-2; 5 de 3; 6 de 2-5).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 5 | Baixa | O PLAN mapeou `RawStaging` como EXEMPT mas omitiu `ArchiveSettings` do mapa de retenção — `test-retention-coverage` reprovou as duas | Guarda de cobertura funcionando como desenhada | `ArchiveSettings` classificada EXEMPT com justificativa (singleton de configuração, sem série temporal) em `srv/lib/retention.js` |
| F2 | 5 | Baixa | TC-RET-5/6 quebraram com o `archiveGuard` novo: fixtures antigas não setavam watermark (o guard reteve tudo, como manda o invariante) | Nenhum — comportamento correto; teste desatualizado | Fixtures atualizadas para provar o contrato de 2 portões (sem watermark → retido; com watermark → expurgado) em `test/lib/test-retention.js` |
| F3 | 6 | Baixa | `defaultsForTier` devolve STRINGS (`String(spec.default)`) — TC-ARC-12 esperava número | Nenhum — contrato do registry (valor vira `TenantSettings.paramValue`) | Asserção corrigida para `'90'` com comentário do contrato em `test/lib/test-archive.js` |
| F4 | 6 | Info | Mutação M4 original (`if (!isSupplement)` → `if (true)`) NÃO discriminou: a guarda monotônica do UPDATE (`archiveWatermarkTo < windowTo`) já torna o avanço em suplemento inócuo — defesa em profundidade real | Positivo — redundância intencional confirmada | Mutação reforçada (derruba o bloco inteiro: avanço incondicional sem guarda) + TC-ARC-4 endurecido com watermark adiante do suplemento; discriminou |
| F7 | 8 | **Alta** (pré-existente, exposto aqui) | **Defeito de produção medido no DEV**: o claim da fila lê por **SQL nativo** e o HANA devolve `Jobs.payload` (LargeString/NCLOB) como **Buffer**, não string (pela CQN volta string — medido lado a lado no droplet). O executor de retenção discriminava por `typeof === 'string'` e tratava o Buffer como payload **já parseado**: toda chave virava `undefined`, as janelas caíam para o default do tier e o sweep anunciava `[retention] mav.context.Events: janela desligada (RETENTION_EVENTS_DAYS=0)` — legível como configuração, não como falha | Overrides de retenção do tenant **silenciosamente ignorados em produção** desde a F-retenção; com a F6b vira a diferença entre o expurgo guiado por arquivo funcionar ou nunca acontecer. Os outros 5 consumidores de payload escapam por acidente (`JSON.parse` aceita Buffer por coerção) | Normalização no **ponto único** da fronteira da fila (`srv/lib/job-queue.js:220` — `payload` sempre string ou null) + defesa em profundidade no executor (`srv/lib/retention.js:412-421`); TC-F3-3 e TC-F3-3b novos em `test/lib/test-job-queue.js`, discriminados pela mutação M7 (remover a normalização → só TC-F3-3 falha) |
| F6 | 8 | **Alta** | `test-referential-map` reprovou: as 2 FKs novas para `Sources` (`ObjectRegistry.source`, `RawStaging.source`) sem decisão no mapa de DELETE. A de `ObjectRegistry` é um buraco **real aberto por esta entrega**: arquivar é o que autoriza o expurgo de `Events`, e sem `Events` a fonte volta a ser excluível — levando junto a referência do NDJSON de conformidade (até 3650 d no bucket) e o destino do replay | Fonte "vazia" excluível órfãos o arquivo de conformidade | Ambas classificadas `BLOQUEIA` em `srv/lib/referential-integrity.js:63-75` com justificativa; TC-GRD-7b novo em `test/integration/test-cud-guardrails.js` (fonte sem Events + com arquivo → 409 citando `ObjectRegistry`), provado discriminador pela mutação M6 (remover a aresta → só TC-GRD-7b falha, revert por hash `930c08f8`) |
| F5 | 6 | Baixa | Janela de crash: `Events` inserido + INSERT de staging falho + retry → dedupe (`unique violation`) pula o staging → o RAW daquela linha nunca é capturado | Degradação estreita e benigna: o passe legado da janela arquiva a linha normalized-only (mesmo caminho dos eventos pré-F6b); invariante "nenhum Events morre sem cópia durável" preservado | Aceito e documentado; captura permanece obrigatória (falha propaga — sub-caso de sabotagem em TC-ARC-1) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência transacional + worker + caminho destrutivo de expurgo)

### Resumo de mudanças (factual)

- `RawStaging` capturado nas duas portas de ingestão; job/política `ARCHIVE` consolida janelas-dia em NDJSON no Object Store via `ObjectRegistry` generalizado (`extraction` nullable + source/window/recordCount).
- `Sources.archiveWatermarkTo` (contíguo, anti-retrocesso) e guard `min(cutoff, watermark)` no sweep de `Events` do retention.
- `ArchiveSettings` + actions `checkArchiveDestination`/`setArchiveMode`/`replayArchive`; cliente S3 efêmero por Destination `MAV.connectorType=ARCHIVE`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha | `RawStaging` por evento novo | nasce com o INSERT de `Events`; morre no fecho do ARCHIVE | `SELECT COUNT(*) FROM <schema>_RAWSTAGING` antes/depois da janela |
| Objeto | `t_<hash>/archive/<src>/<dia>.ndjson.gz` | STORED com `recordCount`=linhas do gunzip e `sha256` batendo | registry + `headObject` + download |
| Coluna | `SOURCES.ARCHIVEWATERMARKTO` | avança só com janela contígua confirmada | SQL bruto no droplet |
| Guard | sweep de `Events` | fonte sem watermark → 0 deleções + warn nominal | log `[retention] archive-before-purge` |
| Credencial | destination do cliente | ausente de banco/env/log | `grep` no dump/log (TC-ARC-9) |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape verificado | Source de verdade |
|---|---|---|---|
| driver (via cds) | INSERT em violação de UNIQUE (replay) | `errcode` 1555/2067 · `code` 301 | `srv/lib/errors.js:241-247` |
| job-queue | `affectedRows(res)` de todo DELETE | shape desconhecido → 0 e PARA | `srv/lib/job-queue.js` |
| @aws-sdk `Upload` | `upload.done()` | resolve só com multipart completo; abort via `stream.destroy()` | `tenant-storage.js:264-274` + `exporter.js:258-268` |

### Sintomas esperados se quebrar (predictive)

| Sintoma | Provável elo |
|---|---|
| Staging crescendo sem objetos novos | política não fecha janela (grace/relógio) ou jobs ARCHIVE falhando — `cf logs` do worker |
| Purge zerado com knob ligado | watermark parado (fail-closed CORRETO) — olhar o alerta antes de "consertar" |
| Objeto com `recordCount` ≠ linhas | corrida de retardatário sem `part` novo — conferir M4 |
| `Events` sumindo sem objeto da janela | guard removido/furado — TC-ARC-6 e M1 |
| Replay duplicando | `isUniqueViolation` não discrimina no dialeto — conferir Diretiva 7 |

### Comandos de smoke profundo

```bash
# 1) fila e política
cf logs mav-ctx-worker --recent | grep -E "\[archive\]|ARCHIVE"
# 2) cobertura da janela (droplet, cds.model antes do connect)
SELECT OBJECTKEY, RECORDCOUNT, STATUS FROM <schema>_OBJECTREGISTRY WHERE ARTIFACTTYPE='ARCHIVE_NDJSON' ORDER BY WINDOWFROM;
SELECT ID, ARCHIVEWATERMARKTO FROM <schema>_SOURCES;
# 3) fail-closed audível
cf logs mav-ctx-worker --recent | grep "archive-before-purge"
```

### Cobertura runtime conhecida

- **Suíte default:** TC-ARC-1..12 (staging, janela, idempotência, retardatário, contiguidade, guard proibitivo, replay, legado, modo avançado, sonda, janitor, registries).
- **Opt-in / E2E:** cadeia da ETAPA 8 no DEV com bytes reais e grace reduzido.
- **Smoke manual obrigatório:** destination `ARCHIVE` real criada no cockpit (ETAPA 0.3-b/8) — é o único passo fora do produto.
