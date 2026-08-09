# PROMPT — F6: Extração de evidência dual com Object Store (ADR-0008/0009)

**Ref:** [PLAN_CTX_EVIDENCIA.md](PLAN_CTX_EVIDENCIA.md) (fonte da verdade — executa, não re-decide); [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md); [ADR-0009](../../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md); harvest §1.5-③ (leitura obrigatória, nunca import): `sentinel/srv/lib/audit-excel.js`, `category-buckets.js`, `objectstore-client.js`.
**Pré-requisito:** F5 + matrizes + cadência integradas na main (verificar na ETAPA 0). **Pré-requisito do OPERADOR (P9):** entitlement `objectstore` na subaccount us10-001 — sem ele, as etapas de runtime ficam DEFERIDAS e o par não arquiva.
**Resultado:** `requestExtraction` cria histórico + job `EXPORT`; o executor materializa XLSX classificado (particionado quando preciso) + NDJSON.gz brutos sob `t_<hash>/…` com registry-first; `getDownloadUrl` devolve URL assinada com posse verificada e trilha; janitor expira e reconcilia; TC-CTX-14/15/16/20 + TC-E1..E4 verdes com M-E1..M-E4 discriminantes; TC-CTX-16 proibitivo no CI; cadeia B observada no DEV com download real.

**Criticidade:** CRÍTICA — isolamento de tenant no storage (a fronteira é código com prova — ADR-0008) + máquina de estados do registry. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — políticas do worker (`pack-sync`/`digest-schedule`/`storage-janitor` lado a lado); executor no contrato do registry (`srv/worker/executors.js`); erros via `srv/lib/errors.js`; retomada por payload (padrão do digest).
2. **Zero breaking changes** — tudo aditivo; nenhuma entidade/action existente muda.
3. **Leitura antes de escrita** — âncoras medidas em 2026-08-09.
4. **Validação de premissas externas** — ETAPA 0 bloqueadora; em especial a PROBE do binding do Object Store (P9/R1): o client só nasce depois do shape medido e colado.
5. **Findings** — tabela ao final de cada etapa.
6. **Premissas de framework** — `exceljs` (dependência NOVA) entra na major provada pela referência; o modo streaming (`WorkbookWriter`) é validado por probe descartável antes do caminho de produção; gzip por `zlib.createGzip` (node core).
7. **Contrato de retorno de lib externa** — a preencher NA ETAPA 0 com o trecho do SDK escolhido para o bucket (aws-sdk v3 `Upload`/`getSignedUrl` OU cliente REST — decisão da probe) + `node_modules/<lib>/<arquivo>:linhas`. Interno: `affectedRows` para linhas afetadas; `isUniqueViolation` onde houver corrida de INSERT.
8. **Nenhum caminho fora do ponto único**: `putObject/getSignedUrl/delete/list` só existem em `tenant-storage.js`; `objectKey` NUNCA chega pronto de fora — o service/executor passam SEGMENTOS e o ponto único monta com o prefixo. Violação é o defeito que TC-CTX-16 existe para pegar.
9. **Mutação se reverte por CÓPIA** (`cp` + `sha1sum -c`), nunca por git (lição de 2026-08-09 — working tree pode ter onda não commitada).

## Protocolo de execução

O padrão do PROMPT_GUIDE §10: sequência com TodoWrite; paradas só pela lista fechada; deploy é do agente; git nunca; RELATÓRIO FINAL com as 3 portas.

## ETAPA 0 — Re-validação + PROBE do Object Store (bloqueador; a probe é GATE)

**Estática:**

- [ ] `git log --oneline -1` (cadência por matriz integrada) · `grep -c "entity Extractions\|ObjectRegistry\|ObjectAccessLog\|ConsumptionCounters" db/schema.cds` → 0 · `grep -n "EXPORT" db/schema.cds` → kind existente · `grep -rn "exceljs" package.json` → 0 (dependência nova).
- [ ] `grep -n "policies.register" srv/connectors/index.js srv/worker/*.js` → onde `storage-janitor` se registra · `grep -n "registeredKinds\|executors.register" srv/worker/executors.js` → onde `EXPORT` entra.
- [ ] Harvest lido: `sentinel/srv/lib/audit-excel.js` (rotação/multi-part), `objectstore-client.js` (assinatura/expiração) — anotar as decisões adaptadas.

**Runtime (GATE — P9/R1):**

- [ ] Operador confirma o entitlement → `cf marketplace | grep -i objectstore` → plano disponível em us10-001; `cf create-service objectstore <plano> mav-context-engine-objectstore` (nome final — o recurso do mta adota `existing` ou managed conforme o que a probe criar) + service key descartável.
- [ ] Probe no scratchpad: colar o SHAPE REAL das credenciais (chaves presentes — `access_key_id`/`bucket`/`host`? `uri`?) e UMA operação real de ida e volta (put de objeto-sonda + presigned GET baixado + delete). **A decisão de SDK (aws-sdk v3 × REST) é registrada AQUI**, com o trecho do contrato para a Diretiva 7. Apagar credenciais do scratchpad ao final.
- [ ] Sem entitlement/plano → registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>`, marcar ETAPAs 8+ DEFERIDAS e SEGUIR nas 1–7 (client fica provado por stub + contrato da probe adiada).

## ETAPA 1 — Schema + mta + erros

Shapes do PLAN §2 (comentários citando ADR-0008/0009 e as lições L2/L6); `mta.yaml`: recurso `objectstore` + binding a `srv` e `worker`; erros novos (`extraction_active_conflict` 409, `extraction_window_invalid` 400, `quota_exceeded` 429, `artifact_not_available` 404, `artifact_expired` 410) com mensagens no padrão do arquivo. Compile db/srv → 0; `PENDENTE-CONSUMIDOR` → 3 (inalterado).

## ETAPA 2 — `tenant-storage.js` (ponto único)

`tenantPrefix(tenantId)` determinística (`t_` + sha256 hex truncado em 16); `keyFor(prefix, ...segments)` sanitizando cada segmento (`[a-zA-Z0-9._-]`, sem `..`, sem `/` interno); `putStream/presignGet/deleteObject/listByTenantPrefix` sobre o SDK decidido na probe; `_setClient` para stub de teste (padrão `_setLookup` do destinations). Unit TC-CTX-16a: toda chave sai prefixada; segmento hostil não escapa do prefixo; mutação M-E1 (remover o prefixo) derruba.

## ETAPA 3 — `excel.js` + `ndjson.js` (streaming, harvest adaptado)

`excel.js`: `WorkbookWriter` streaming, header fixo (occurredAt, eventType, actor, criticidade, regra, MATRIZ, source), rotação a cada `XLSX_MAX_ROWS_PER_FILE` (default 100000) devolvendo partes; acima de `XLSX_MAX_ROWS_ABS` (default 1000000) → `{omitted: reason}`. `ndjson.js`: linha = `Events.normalized` bruto + envelope mínimo (`eventId/occurredAt/sourceId`), via `zlib.createGzip`. Units com datasets sintéticos (contagem de partes; round-trip do gzip).

## ETAPA 4 — `exporter.js` (executor) + `janitor.js` (política)

Executor `EXPORT` no contrato do registry: payload `{extraction}`; retomada = recarregar a linha e continuar do estado (`Extractions.status` + registros PENDING); ordem registry-first IMUTÁVEL (PLAN §3.2); leitura paginada (P5) com filtros (P4 — join de matriz via `Findings`); fecho `COMPLETED` + `ConsumptionCounters` (`exportRuns`+1, `storageBytes`+Σ). `janitor.js`: política registrada; expira `expiresAt < now` (delete + `EXPIRED`); reconcilia `PENDING` de job morto (predicado `leaseUntil` + `JANITOR_GRACE_MINUTES`); `listByTenantPrefix` para órfão sem registro.

## ETAPA 5 — Service

`requestExtraction(source?, matrix?, windowFrom, windowTo, criticality?)`: validações tipadas (janela obrigatória, `from < to`, teto `EXPORT_MAX_WINDOW_DAYS` default 90), 409 de ativa por fonte, 429 de quota diária, `INSERT Extractions QUEUED` + enqueue (`kind: EXPORT`, `source`, payload com o ID) — devolve a linha. `getDownloadUrl(extraction, artifactType, part?)`: resolve pelo `ObjectRegistry` (nunca por chave de input), `STORED` e não vencido → presign (TTL `PRESIGNED_TTL_SECONDS`) + `ObjectAccessLog`; vencido → 410 com auto-`EXPIRED`. Exposição: `Extractions` @readonly (criação só pela action), `ObjectRegistry`/`ObjectAccessLog` @readonly.

## ETAPA 6 — Bateria integrada + mutações

TC-CTX-14/15/20 + TC-E1..E4 (tabela do PLAN §5) em `test/integration/test-extraction-pipeline.js` (storage stubado via `_setClient` — o stub emula o contrato MEDIDO na probe, com fidelidade declarada no cabeçalho); TC-CTX-16 completo em `test/lib/test-tenant-storage.js` (**entra no CI pela suíte normal**). Mutações M-E1..M-E4 (aplicar → FAIL no caso alvo → reverter por CÓPIA + `sha1sum -c`).

## ETAPA 7 — Docs

`docs/api/04_Extracao_e_Evidencia.md` (contrato completo: actions, estados, retenção, erros, exemplo de cadeia) + `requests/extracao.http` + runbook §5.4 (diagnóstico: SQL de `Extractions`/`ObjectRegistry`, forçar janitor) + **registro de env vars** (`EVIDENCE_RETENTION_DAYS`, `CORPUS_RETENTION_DAYS`, `XLSX_MAX_ROWS_PER_FILE`, `XLSX_MAX_ROWS_ABS`, `EXPORT_PAGE_SIZE`, `EXPORT_MAX_RUNS_PER_DAY`, `EXPORT_MAX_WINDOW_DAYS`, `PRESIGNED_TTL_SECONDS`, `JANITOR_GRACE_MINUTES`) + master/ROTEIRO (marcar a F6 em execução/executada). Lint verde.

## ETAPA 8 — Validação consolidada + deploy + cadeia B (porta 3)

`npm test` (20 suítes) · compile · lint · `mbt build` · `cf deploy` (religar hana-free se preciso — runbook §2). Cadeia B no tenant `90ea880a-…`: (1) `requestExtraction` da janela com dados reais (filtro pela matriz gerenciada); (2) SQL: `Jobs EXPORT` COMPLETED, `Extractions COMPLETED` com contagens, `ObjectRegistry STORED` ×2 com `sha256/sizeBytes`; (3) `getDownloadUrl` → **baixar o XLSX de verdade** (bytes > 0, abre) + `ObjectAccessLog` com a emissão; (4) 2ª execução → 2ª linha, 4 objetos, zero sobrescrita (TC-CTX-14 em runtime); (5) janitor: encurtar `expiresAt` de um objeto de teste → política roda → `EXPIRED` + objeto fora do bucket → `getDownloadUrl` 410; (6) limpeza dos resíduos de prova.

## ETAPA 9 — Registries + arquivamento

Findings/DTs sincronizados; nota de fecho no PLAN; `mv` do par + relink + lint; memória.

## Resumo de Etapas

0 probe-gate → 1 schema/mta → 2 ponto único → 3 geradores → 4 executor/janitor → 5 service → 6 provas → 7 docs → 8 runtime → 9 arquivamento.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

Todos **corrigidos dentro desta entrega** — nenhum virou dívida, exceto o F-9, que é endurecimento estrutural (ver abaixo).

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F-1 | 0 | 🟠 Média | O binding do Object Store **não** entrega a shape que o Sentinel consumia: as credenciais vêm como `access_key_id`/`secret_access_key`/`bucket`/`host: s3.amazonaws.com`/`region: us-east-1`, sem `uri` | Um leitor escrito pelo contrato herdado subiria sem client e só falharia no primeiro `put` — em produção, dentro de um job | Contrato **medido por probe antes de codar** (ADR-0020) e implementado em `srv/lib/tenant-storage.js`; criptografia exigida explicitamente (`ServerSideEncryption: AES256`) porque o bucket não a declara por binding |
| F-2 | 4/8 | 🔴 **Alta (runtime)** | `parsePayload` tratava `typeof payload === 'object'` como já-parseado e devolvia o **Buffer cru**: o HANA devolve `LargeString` como `Buffer`, o sqlite como `string` | **Todo job `EXPORT` falhava em produção** ("payload sem `extraction`") enquanto a suíte inteira passava em sqlite — classe de defeito que nenhum teste local pegaria | Branch `Buffer.isBuffer` → `toString('utf8')` em [exporter.js:133](../../../srv/lib/extract/exporter.js#L133); TC-E6 novo ([test-extraction-pipeline.js:1261](../../../test/integration/test-extraction-pipeline.js#L1261)) alimentando o payload como Buffer; mutação M-E5 provada; pitfall §3.1a registrado |
| F-3 | 5 | 🟠 Média | `getDownloadUrl` emitia URL assinada sem exigir que a extração estivesse `COMPLETED` | Auditor baixaria XLSX de execução ainda `RUNNING` — arquivo parcial servido como evidência | Guarda de estado em [service.js:1299](../../../srv/service.js#L1299) com `artifact_not_available`; caso discriminador na suíte |
| F-4 | 4 | 🟠 Média | O executor ignorava `ctx.signal` — seguia materializando depois de o worker perder a lease ou estourar o teto de runtime | Duas instâncias escrevendo a mesma extração; bytes órfãos pagos e não catalogados | `signal` propagado até o laço de materialização e checado entre partes ([exporter.js:470](../../../srv/lib/extract/exporter.js#L470), [:660](../../../srv/lib/extract/exporter.js#L660)) |
| F-5 | 6 | 🟠 Média | A suíte agregada não incluía as suítes novas — verde enganoso | O CI aprovaria a entrega sem nunca ter rodado os casos da F6 | Runner agregado corrigido; 20/20 suítes verdes medidas antes do deploy |
| F-6..F-8 | 2–6 | 🟢 Baixa | Três defeitos de menor alcance apontados pela revisão adversarial (higiene de estado no `catch` do exporter, uso de `deriveTenantIdentifiers` fora do ponto único, mensagens de erro não tipadas em dois ramos) | Ruído operacional e erosão do ponto único; sem impacto de isolamento | Corrigidos na mesma onda; ponto único reafirmado (`grep` do SDK S3 fora de `tenant-storage.js` → 0) |
| F-9 | 6 | 🟠 Média | `ObjectRegistry.accesses` é `Composition` → `DELETE` faz deep delete e apaga a trilha de acesso | Hoje **nenhum caminho de produção deleta** essas entidades; o furo está fechado por ausência de chamador, não por estrutura | **Não corrigido nesta entrega** (mudança de schema + upgrade de frota) → `DT-CTX-TRILHA-COMPOSITION-01` |

**Nota de método:** os findings F-3 a F-8 saíram da **revisão adversarial** rodada sobre a onda paralela (11 agentes, ETAPAs 2–7), com a suíte **já verde**. Dez apontamentos, nove reais. Confirma a lição recorrente: suíte verde não prova ausência de regressão em onda paralela.

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-TRILHA-COMPOSITION-01 | 6 | Trilha de download apagável em cascata (`Composition` → `Association`) | 🟠 Média | Exige alteração de `db/schema.cds` e upgrade de frota; o caminho de produção atual não deleta essas entidades, então o risco só materializa no próximo `DELETE` legítimo (expurgo de tenant, F6b) |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — isolamento de tenant no Object Store + máquina de estados do registry.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Prefixo | toda chave em `ObjectRegistry.objectKey` | começa com `t_<hash>/` do tenant | SQL + `listByTenantPrefix` |
| Registry-first | `ObjectRegistry.status` | nunca STORED sem objeto, nunca objeto sem registro (pós-sweep) | SQL × listagem do bucket |
| Trilha | `ObjectAccessLog` | 1 linha por URL emitida | SQL após cada download |
| Histórico | `Extractions` | 1 linha por execução; nada sobrescrito | SQL count × execuções |

### Sintomas esperados se quebrar

| Sintoma | Provável elo |
|---|---|
| Objeto órfão persistente no bucket | sweep ignorando `leaseUntil` ou upload fora da ordem registry-first |
| 404 do bucket em URL recém-emitida | janitor deletou objeto vivo (grace) ou TTL da URL > janela do janitor |
| Tenant enxerga artefato alheio | prefixo fora do ponto único — TC-CTX-16 regrediu (M-E1) |
| Job EXPORT em retry infinito | falha de registro tratada como transiente — ver `Extractions.error` |

### Comandos de smoke profundo

```sql
SELECT STATUS, COUNT(*) FROM <schema>.MAV_CONTEXT_EXTRACTIONS GROUP BY STATUS;
SELECT ARTIFACTTYPE, STATUS, PART, SIZEBYTES FROM <schema>.MAV_CONTEXT_OBJECTREGISTRY ORDER BY CREATEDAT DESC;
SELECT COUNT(*) FROM <schema>.MAV_CONTEXT_OBJECTACCESSLOG;
```

### Cobertura runtime conhecida

- **Suíte default:** TC-CTX-14/15/16/20, TC-E1..E4 (o 16 é proibitivo no CI).
- **Smoke manual obrigatório:** cadeia B (bucket real; presigned baixado de fato; janitor observado).
