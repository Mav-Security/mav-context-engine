# PLAN — F6: Extração de evidência dual com Object Store (ADR-0008/0009)

**TL;DR:** Extração sob demanda com **histórico real** (cada execução é uma linha de `Extractions`, nada sobrescreve nada) e **artefato dual** da mesma execução — XLSX classificado para o auditor + NDJSON.gz bruto para o corpus (ADR-0009) — gravados no Object Store sob **prefixo obrigatório por tenant** com ponto único de montagem de chave, **registry-first** (objeto catalogado ANTES do primeiro byte — lição L2), download **só** por URL assinada emitida a partir do registro com posse verificada e trilha (`ObjectAccessLog` — ADR-0008), retenção por tier com `expiresAt` obrigatório e janitor como único apagador. Job `EXPORT` na fila única (kind já existe); quota e unicidade de exportação ativa por fonte como validação 409 no service (política fora da fila — P10 do master).
**Status:** Executado
**Dependências:** [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) e [ADR-0009](../../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) (Aceitos — as leis desta frente) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única; `JobKind.EXPORT` já existe em `db/schema.cds:60`) · F3 (fila) e F5 (Findings/matrizes) executadas · **harvest §1.5-③ do master** (leitura obrigatória): `sentinel/srv/lib/audit-excel.js` (ExcelJS streaming, rotação de sheet, multi-part), `category-buckets.js`, `objectstore-client.js`, desenho dual-artefato, markers/registry com TTL, presigned com auto-`EXPIRED` — adaptação, nunca import (`grep "sentinel/"` → 0).
**Escopo:** Schema (4 entidades novas) | Lib de storage (ponto único) | Action + job `EXPORT` (executor + política de retenção/janitor) | Geração XLSX/NDJSON em streaming | Testes (incl. o proibitivo de isolamento TC-CTX-16 no CI) | Docs de API | Runtime DEV (cadeia B). **Sem** UI (F7), **sem** arquivamento contínuo (F6b), **sem** quota por tier plena (o contador nasce; o enforcement por tier é da F8 — ver P8).
**Arquivos afetados:**
- `db/schema.cds` — + `Extractions`, `ObjectRegistry`, `ObjectAccessLog`, `ConsumptionCounters`; nada alterado nas existentes
- `srv/lib/tenant-storage.js` — **NOVO**: ponto único do bucket (montagem/sanitização de chave com prefixo `t_<hash>/`, put streaming, presigned GET, delete, `listByTenantPrefix`) — **nenhum outro arquivo fala com o SDK do Object Store**
- `srv/lib/extract/exporter.js` — **NOVO**: executor `EXPORT` (janela+filtros → stream de `Events`/`Findings` → XLSX particionado + NDJSON.gz, registry-first, `Extractions` como máquina de estados)
- `srv/lib/extract/excel.js`, `ndjson.js` — **NOVOS**: geração streaming (harvest ③ adaptado)
- `srv/lib/extract/janitor.js` — **NOVO**: política `storage-janitor` no registry do worker (expira `expiresAt` vencido; sweep de reconciliação de órfãos preservando jobs vivos)
- `srv/service.cds`/`service.js` — action `requestExtraction(...)` (409 de unicidade por fonte, quota), `getDownloadUrl(extraction, artifact)` (posse + trilha), entidades expostas (@readonly onde couber)
- `srv/lib/errors.js` — erros tipados novos (`extraction_active_conflict`, `extraction_window_invalid`, `quota_exceeded`, `artifact_not_available`, `artifact_expired`)
- `mta.yaml` — recurso `objectstore` (managed) + binding a `srv` e `worker`
- `test/lib/test-tenant-storage.js`, `test/lib/test-extract.js`, `test/integration/test-extraction-pipeline.js` — **NOVOS**; `.github/workflows/ci.yml` inalterado (a suíte nova entra pelo runner existente)
- `docs/api/04_Extracao_e_Evidencia.md` (**NOVO**) + `requests/extracao.http` (**NOVO**) + runbook §5.4 + registro de env vars

---

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-09
>
> Entregue por [PROMPT_CTX_EVIDENCIA](PROMPT_CTX_EVIDENCIA.md). As três portas do DoD fechadas: checklist verificado item a item, **20/20 suítes** verdes (`0 failed`), e a **cadeia B inteira observada no DEV** — os cinco elos, com output real:
>
> 1. **Extração completa:** `status: COMPLETED`, `eventCount: 22`, `findingCount: 22`, `xlsxParts: 1`.
> 2. **Isolamento por prefixo:** 2 objetos `STORED` sob `t_77ca324bd394ef32/extractions/<id>/`, cada um com `sha256` e `sizeBytes` no registro.
> 3. **Download real ponta a ponta:** `EVIDENCE_XLSX parte 1: registro=7436B · download HTTP 200 · 7436B · confere=true` e `CORPUS_NDJSON parte 1: registro=1411B · 200 · 1411B · confere=true`, com 2 linhas gravadas em `ObjectAccessLog` — os bytes baixados batem com o que o registro afirma, e o acesso deixou trilha.
> 4. **Histórico real (TC-CTX-14 em runtime):** segunda execução da mesma fonte → `extracoes: 2, objetos: 4, chavesDistintas: 4, trilha: 4`. **Zero sobrescrita** — a chave carrega o ID da extração, não o da fonte.
> 5. **Janitor como único apagador:** `sweep → expired: 2`; os dois objetos da extração alvo viraram `EXPIRED` e **os da outra extração continuaram `STORED`** (a varredura não é cega); `headObject` do objeto expirado → `null` (bytes fora do bucket) e `getDownloadUrl` do mesmo artefato → **`artifact_expired` · status 410**.
>
> **O que a execução ensinou** (além dos findings, na tabela do PROMPT):
>
> - **O contrato do banco muda com o banco.** O defeito mais grave da onda (F-2) não era lógica: o HANA devolve `LargeString` como `Buffer` e o sqlite como `string`. A suíte inteira passava em sqlite enquanto **todo job `EXPORT` falhava em produção**. Registrado como pitfall §3.1a — e é a justificativa retroativa mais forte que temos para a porta 3 do DoD existir.
> - **Revisão adversarial pega o que a suíte verde não pega.** Nove defeitos reais numa onda paralela com a suíte já verde (terceira vez consecutiva nesta frente).
> - **`existing-service` no MTA** é o caminho certo quando o recurso é provisionado fora do deploy: o `mta.yaml` referencia `mav-ctx-object-store` sem tentar criá-lo, e o binding entra normalmente em `srv` e `worker`.
> - **Furo fechado por ausência de chamador não é furo fechado** — daí a DT-CTX-TRILHA-COMPOSITION-01 existir mesmo sem nenhum caminho atual que a acione.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **ADR-0008 é lei**: prefixo `t_<hash>` como 1º segmento de TODA chave, derivado por função única do tenant; montagem SÓ em `tenant-storage.js`; leitura/URL sempre resolvida do REGISTRO (nunca de input do cliente); toda emissão de URL gera `ObjectAccessLog`; listagem só escopada; **TC-CTX-16 proibitivo no CI** | `grep -rn "putObject\|getSignedUrl\|S3Client" srv/ \| grep -v tenant-storage.js` → 0 é item de checklist |
| P2 | **ADR-0009 é lei**: 2 artefatos por execução (XLSX evidência + NDJSON.gz corpus) sob o mesmo prefixo; `expiresAt` obrigatório em todo objeto (evidência = `EVIDENCE_RETENTION_DAYS` default 30; corpus = knob do tenant, opt-in — sem opt-in o NDJSON nasce com a retenção da evidência); registry-first com aborto; XLSX particionado acima de `XLSX_MAX_ROWS_PER_FILE` e OMITIDO com motivo tipado acima de `XLSX_MAX_ROWS_ABS` (o NDJSON sempre existe) | Retenções distintas por tipo de artefato na MESMA execução |
| P3 | **Histórico real (P10 do master)**: `Extractions` com chave própria por execução; "1 exportação ATIVA por fonte" é validação **409 no service** (`extraction_active_conflict`), nunca PK/constraint; job `EXPORT` carrega `Jobs.source` (coluna já existe) e o ID da extração no payload | Política fora da fila; a fila continua genérica |
| P4 | **Escopo da extração** (o produto de 2026): janela `[from, to)` obrigatória + filtros opcionais `source`, `matrix` (achados por matriz — o modelo do ADR-0024 chega à evidência), `criticality`; conteúdo = `Events` normalizados enriquecidos com os `Findings`/matrizes que os marcaram | O XLSX de evidência mostra POR MATRIZ o que a matriz detectou |
| P5 | **Streaming de ponta a ponta** (harvest ③): leitura de `Events` paginada por `occurredAt/ID`, ExcelJS em modo streaming com rotação de sheet, gzip por stream; NUNCA materializar o dataset em memória (`EXPORT_PAGE_SIZE` default 2000) | Runtime cap do job (`Jobs.runtimeCapSeconds`) dimensionado por página, não por total |
| P6 | **Download nunca passa pelo CAP** (padrão provado da referência): `getDownloadUrl` devolve URL assinada de curta duração (`PRESIGNED_TTL_SECONDS` default 300) emitida a partir do `ObjectRegistry`, com posse verificada e trilha; objeto vencido → 410 `artifact_expired` com o registro marcado `EXPIRED` (auto-`EXPIRED` do harvest) | Sem streaming de bytes pelo service; auditoria completa de quem baixou o quê |
| P7 | **Janitor é o ÚNICO apagador** (L6): política `storage-janitor` no worker (mesma mecânica das políticas existentes) expira objetos vencidos (delete + `ObjectRegistry.status=EXPIRED`) e reconcilia órfãos (objeto sem registro OU registro `PENDING` de job morto → remove, preservando jobs vivos por `leaseUntil`) | Nenhum outro caminho chama delete |
| P8 | **Quota mínima agora, enforcement pleno na F8**: `ConsumptionCounters` (por tenant/mês: `exportRuns`, `storageBytes`) alimentado pelo executor; a action recusa acima de `EXPORT_MAX_RUNS_PER_DAY` (default 20, knob de plataforma) — o teto POR TIER (FREE×PAID) entra na F8 com o resto do enforcement | O contador nasce com consumidor real (invariante 11 respeitado) |
| P9 | **Object Store é pré-requisito do OPERADOR** (não verificado na R6): entitlement `objectstore` (plano `standard`/S3) na subaccount us10-001; o recurso entra no `mta.yaml` como managed. **Probe da ETAPA 0 é gate**: mede o shape REAL das credenciais do binding (S3 keys × host/uris) ANTES de escrever o client — o SDK/estratégia (aws-sdk v3 × REST assinado) é decidido pela probe, registrado no PROMPT | Sem o entitlement, as etapas de runtime ficam DEFERIDAS (padrão das frentes anteriores) |
| P10 | **Harvest ③ com adaptação de persistência**: markers/registry do Sentinel eram tabelas PG próprias — aqui viram `ObjectRegistry` via CQL; `audit-excel.js` entra adaptado ao nosso shape de `Events.normalized`; dependência nova `exceljs` (a MESMA major provada na referência) | Import cross-repo proibido; leitura dos fontes é sub-passo da ETAPA da lib |

## 1. Contexto

O produto detecta e avisa (F4/F5 + matrizes), mas não **entrega evidência**: um auditor não tem como levar "o que a matriz de acessos detectou em março" para fora do sistema, e o corpus de ML (pilar Analyze) não tem materialização. O Sentinel provou o padrão dual e pagou as lições que os ADRs travaram: bytes órfãos por upload-antes-do-registro (L2), planilha estourando memória (daí o streaming com rotação), URL assinada sem posse. **Objetivo verificável (cadeia B):** `requestExtraction` → job `EXPORT` na fila → `ObjectRegistry` PENDING antes do 1º byte → 2 objetos no bucket sob `t_<hash>/` → `Extractions COMPLETED` com contagens → `getDownloadUrl` devolve URL que baixa o XLSX real → linha em `ObjectAccessLog`; TC-CTX-16 provando que o tenant A não alcança objeto de B; 2ª execução da mesma fonte → 2ª linha e 4 objetos (zero sobrescrita); janitor expirando artefato vencido.

## 2. Modelo de dados

| Recurso | Estado | Shape |
|---|---|---|
| `Extractions` | **NOVA** | cuid, managed; `source` (Assoc, opcional), `matrix` (Assoc, opcional), `windowFrom/To` not null, `criticality` (filtro, opcional), `status` (`QUEUED\|RUNNING\|COMPLETED\|FAILED`), `eventCount`, `findingCount`, `xlsxParts`, `xlsxOmittedReason`, `requestedBy`, `error` |
| `ObjectRegistry` | **NOVA** | cuid, managed; `extraction` (Assoc not null), `artifactType` (`EVIDENCE_XLSX\|CORPUS_NDJSON`), `objectKey` (String 500 — SEMPRE com prefixo), `part` (Integer, default 1), `sizeBytes`, `sha256`, `status` (`PENDING\|STORED\|EXPIRED`), `expiresAt` not null |
| `ObjectAccessLog` | **NOVA** | cuid; `registry` (Assoc not null), `emittedAt` not null, `emittedBy`, `ttlSeconds` — **append-only** (sem handler de UPDATE/DELETE) |
| `ConsumptionCounters` | **NOVA** | key `period` (String 7, `YYYY-MM`) + key `metric` (String 30); `value` (Integer64) — por tenant via container |
| `Jobs`, `JobKind.EXPORT`, `Events`, `Findings`, matrizes | **Existentes — intocados** | `EXPORT` já está no enum (`db/schema.cds:60`) |

Tudo aditivo — sem risco de migração HDI (pitfall §4.12 não se aplica).

## 3. Arquitetura — decisões

### 3.1 Ponto único de storage (a decisão de isolamento)

`tenant-storage.js` é o ÚNICO arquivo que conhece o SDK do bucket: `keyFor(tenantHash, ...segments)` (sanitiza segmentos, injeta o prefixo — chave NUNCA vem pronta de fora), `putStream`, `presignGet`, `deleteObject`, `listByTenantPrefix`. O hash do tenant vem de função única (`tenantPrefix(tenantId)` = `t_` + sha256 truncado — determinística, sem lookup). **Alternativa rejeitada** (client por chamador, como a referência fazia): foi exatamente o contraexemplo que o ADR-0008 registrou — chave montada em call site é onde o prefixo se perde.

### 3.2 Registry-first como máquina de estados

Ordem IMUTÁVEL no executor: (1) INSERT `ObjectRegistry PENDING` (com `objectKey` e `expiresAt` já calculados); (2) upload streaming; (3) UPDATE `STORED` + `sizeBytes/sha256`. Falha em (1) → job falha SEM tocar o bucket; falha em (2) → o registro PENDING aponta o órfão para o sweep. O sweep só remove PENDING cujo job não está vivo (mesmo predicado de vida do reaper da fila — `leaseUntil`).

### 3.3 Tabela de corrida

| Caminho novo | Corrida | Mitigação |
|---|---|---|
| 2 `requestExtraction` simultâneos da mesma fonte | ambos passam no SELECT do 409 | janela benigna: viram 2 jobs e 2 históricos — o 409 é UX, não invariante de integridade (P3/P10 do master); documentado |
| janitor × executor | sweep apanha PENDING de job VIVO | predicado de vida por `Jobs.leaseUntil` (o mesmo do reaper) + margem `JANITOR_GRACE_MINUTES` (default 30) |
| `getDownloadUrl` × janitor | URL emitida de objeto que expira no meio do TTL | TTL da URL (300 s) ≪ granularidade do janitor; objeto some no S3 → 404 do próprio bucket (aceito; trilha registra a emissão) |

## 4. Implementação (resumo por arquivo — o PROMPT detalha)

`exporter.js`: valida payload → carrega página de `Events` (janela+filtros; join com `Findings` da matriz quando filtrado) → alimenta `excel.js` (workbook streaming; rotação a cada `XLSX_MAX_ROWS_PER_FILE`; acima do teto absoluto, omite com `xlsxOmittedReason`) e `ndjson.js` (linha por evento normalizado bruto, gzip) → registry-first por artefato/parte → fecho: `Extractions COMPLETED` + contadores. `service.js`: `requestExtraction` (validações tipadas + 409 + quota + `INSERT Extractions QUEUED` + enqueue `EXPORT` com `source`/payload) e `getDownloadUrl` (registro → posse implícita pelo container → presign + `ObjectAccessLog`; `EXPIRED`/vencido → 410). `janitor.js`: política registrada no worker ao lado de `pack-sync`/`digest-schedule`.

## 5. Testes

| # | Cenário | Esperado |
|---|---|---|
| TC-CTX-14 | Dual + histórico | 2 execuções da mesma fonte → 2 `Extractions`, 4 objetos (2 XLSX + 2 NDJSON), zero sobrescrita; contagens declaradas conferem |
| TC-CTX-15 | Registry-first | registro falhando → job aborta SEM byte no bucket (stub conta uploads); órfão PENDING de job morto removido pelo sweep; PENDING de job vivo preservado |
| TC-CTX-16 (proibitivo, CI) | Isolamento | chave sempre prefixada (mutação no `keyFor` derruba); tenant A não lista nem assina objeto de B; toda emissão gera `ObjectAccessLog` |
| TC-CTX-20 | Quota/409 | 2ª extração ATIVA da mesma fonte → 409 `extraction_active_conflict`; acima de `EXPORT_MAX_RUNS_PER_DAY` → 429 `quota_exceeded`; janela invertida/gigante → 400 |
| TC-E1 | Particionamento | dataset > `XLSX_MAX_ROWS_PER_FILE` → N partes registradas; > teto absoluto → XLSX omitido com motivo, NDJSON existe |
| TC-E2 | Filtro por matriz (P4) | extração com `matrix` → só eventos com achado daquela matriz; XLSX com a coluna da matriz |
| TC-E3 | Expiração | `expiresAt` vencido → janitor deleta + `EXPIRED`; `getDownloadUrl` → 410 `artifact_expired` |
| TC-E4 | Streaming | página a página (spy no reader): pico de memória não cresce com o dataset (asserção por contagem de páginas, não por RSS) |

Mutações mínimas: M-E1 (remover o prefixo do `keyFor`) → TC-CTX-16; M-E2 (upload antes do INSERT) → TC-CTX-15; M-E3 (sweep ignorar `leaseUntil`) → TC-CTX-15; M-E4 (remover o 409) → TC-CTX-20. **Cadeia B (runtime DEV us10-001):** descrita no §1 — com download REAL do XLSX (bytes conferidos) e SQL colado de `Extractions`/`ObjectRegistry`/`ObjectAccessLog`.

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Shape do binding do Object Store diferente do assumido (S3 keys × outro protocolo) | Probe da ETAPA 0 é GATE (P9) — o client só é escrito depois da medição |
| R2 | `exceljs` streaming com HANA/CF (memória do dyno) | Harvest ③ provou em produção na referência; `EXPORT_PAGE_SIZE` + rotação; TC-E4 |
| R3 | Credencial mestra do bucket no worker | É o desenho do ADR-0008 (custo aceito); mitigação = ponto único + posse + trilha + TC-CTX-16 no CI |
| R4 | Objeto grande × `runtimeCapSeconds` do job | Cap por página (P5); job FAILED re-tenta com a MESMA extração (payload carrega o ID — mesmo padrão da retomada do digest) |

## 7. Checklist

- [ ] `grep -rn "putObject\|getSignedUrl\|S3Client\|@aws-sdk" srv/ | grep -v tenant-storage` → 0 · `grep -c "entity Extractions\|entity ObjectRegistry\|entity ObjectAccessLog\|entity ConsumptionCounters" db/schema.cds` → 4
- [ ] Guarda E call site (mutações provadas): prefixo `tenant-storage.js:<linha>` E TC-CTX-16; registry-first `exporter.js:<linha>` E TC-CTX-15; janitor-vida `janitor.js:<linha>` E TC-CTX-15; 409 `service.js:<linha>` E TC-CTX-20
- [ ] `npm test` → 20 suítes 0 FAIL (17 + 3 novas) · compile db/srv 0 · lint verde · env vars novas no registro de parâmetros · docs 04 + `.http` na mesma entrega
- [ ] Runtime us10-001: cadeia B com outputs colados; TC-CTX-16 rodando no CI

## 8. Ordem de execução

| Etapa | Tarefa |
|---|---|
| 0 | Re-validação + **probe do Object Store** (binding real — GATE; sem entitlement → runtime DEFERIDO) + leitura do harvest ③ |
| 1 | Schema (4 entidades) + `mta.yaml` (recurso + bindings) + erros novos |
| 2 | `tenant-storage.js` (ponto único) + TC-CTX-16 unitário |
| 3 | `excel.js`/`ndjson.js` (streaming, harvest adaptado) + units |
| 4 | `exporter.js` (executor EXPORT, registry-first) + `janitor.js` (política) + registro no worker |
| 5 | Service: `requestExtraction`/`getDownloadUrl` + exposição + validações |
| 6 | Bateria integrada (TC-CTX-14/15/20, TC-E1..E4) + mutações M-E1..M-E4 |
| 7 | Docs: `04_Extracao_e_Evidencia.md`, `extracao.http`, runbook §5.4, registro de env vars |
| 8 | Validação consolidada + build + deploy + cadeia B + TC-CTX-16 no CI |
| 9 | Registries + arquivamento do par |

Estimativa: ~550–650 linhas (código+teste) — no alvo do master para a F6.

---

**§9 Frontend — não se aplica:** sem app UI5; a F7 expõe extrações/downloads sobre estes contratos.
