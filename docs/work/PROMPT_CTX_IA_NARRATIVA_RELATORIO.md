# PROMPT — IA-F2b: relatório gerado por agente — `requestReport`, executor `REPORT`, workbook, CSV e download assinado (IA_NARRATIVA · RELATORIO)

**Ref:** [PLAN_CTX_IA_NARRATIVA.md](PLAN_CTX_IA_NARRATIVA.md) — §0 (P3, P4, P8, P10), §0.1 (as três premissas corrigidas em 2026-10-18), §2 (modelo de dados, retenção e integridade), §3.2 (tabela de corrida), §3.4-e (a narrativa embutida é a do snapshot vigente; o gating dela é decisão adiada), §3.6 (pedido, executor, workbook, entrega), §4.1, §4.2, §4.9, §4.10, §4.11, §5.1 (TC-IAR-1..14 e TC-IAN-13) e §8 (linha **IA-F2b**) são a fonte da verdade; este PROMPT executa, não re-decide. Moldes de código: `srv/service.js:3027-3110` (`requestExtraction` — janela, quota diária, INSERT do histórico e `enqueue` na mesma transação), `srv/service.js:3120-3233` (`getDownloadUrl` — a ordem das guardas que sai para `download.js`), `srv/lib/extract/exporter.js:192-287` (registry-first: `beginObject` → `openPart` → `markStored`) e `:578-671` (o executor: `signal`, fecho idempotente, `FAILED` só na tentativa terminal), `srv/connectors/archive.js:139-168` (o 2º produtor do ledger), `srv/lib/extract/janitor.js:90-129` e `:242-270` (liveness por job e a varredura (d)), `srv/lib/extract/excel.js:87-145` (o writer streaming sobre `WorkbookWriter`), `srv/lib/extract/ndjson.js:36-92` (backpressure), `test/lib/test-ia-narrativa.js:139-178` (o `fakeDb` e o `cdsCom`), `test/lib/test-archive.js:60-87` (o `memStorage`) e `test/integration/test-extraction-pipeline.js:111-300` (o bucket falso sob `cds.test`). Contrato: [docs/api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §12 e [00_Contrato_de_Erro.md](../api/00_Contrato_de_Erro.md) §6; decisões: [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md), [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md), [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md), [ADR-0040](../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md).
**Irmãos:** este é o **segundo** dos três PROMPTs do PLAN (§8). `…_GROUNDING` (IA-F2a) está executado e arquivado ([done/](done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md)); a tela (IA-F2c) é frente do `ctx-shell` e abre com o gatilho do §9 do PLAN — este PROMPT arquivado e os cinco contratos publicados. O PLAN fica em `docs/work/` até o terceiro irmão fechar.
**Pré-requisito:** IA-F2a integrada (`composeNarrative`, `aiFactsheet`, `srv/lib/ai/narrative.js`); o snapshot `S3` da narrativa no ar ([done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3](done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3.md)); F6 e F6b integradas (exporter, janitor, ledger com dois produtores). A ETAPA 0 confirma os três.
**Resultado:** `POST /ai/requestReport {scope, period, format}` grava `AiReports QUEUED` e enfileira um job `REPORT` na mesma transação, sob a quota diária `AI_REPORT_MAX_RUNS_PER_DAY`; o worker materializa o relatório registry-first sob `t_<hash>/reports/<id>/report.<xlsx|csv>` — o XLSX com as abas `Resumo`, `Achados`, `Séries`, `Fontes` e `Sobre esta geração`, o CSV com as tabelas, sem geração —, fecha `AiReports COMPLETED` com `rowCount`, `trace` (nulo no CSV) e declara `storageBytes`; `POST /ai/getReportDownloadUrl {report, artifactType}` devolve a URL assinada só ao dono (ou a `Admin`/`TenantAdmin`), só de relatório `COMPLETED`, só de objeto sob o prefixo do tenant, com uma linha em `ObjectAccessLog` por emissão; `GET /ai/AiReports` lista só os relatórios de quem pede. A narrativa embutida é a do snapshot vigente, e a aba `Sobre esta geração` diz o que o perímetro mediu dela. `getDownloadUrl` da extração continua byte a byte igual, agora servido por `srv/lib/extract/download.js`.

**As três portas (a atravessar):** *Checklist:* `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → OK. *Suíte:* `npm test` → 0 falhas com as duas suítes novas contadas (baseline: `95 suíte(s): 91 pass, 0 fail, 4 skip`, medido em 2026-10-16 — o aborto conhecido de `test-ai-conformidade.js` na saída do processo, `DT-CTX-TESTE-ABORTO-NA-SAIDA-WINDOWS-01`, se resolve repetindo a volta e se registra); as 5 mutações `M-IAR-1..5` discriminando; `npm run lint` e `npm run lint:docs` exit 0. *Runtime:* build e deploy do backend pelo executor, o relatório pedido, materializado e baixado no DEV, em ciclo; só o juízo do operador vira dívida.

**Categoria:** CRÍTICO — worker (kind novo na fila única), persistência transacional (histórico + job na mesma transação; registry-first no ledger), máquina de estados (`QUEUED → RUNNING → COMPLETED | FAILED`, com janitor) e isolamento de tenant (prefixo do objeto e posse antes de assinar). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

## Diretivas de Implementação

1. **Consistência de padrão** — `requestExtraction` (`srv/service.js:3027-3110`) é o molde do pedido: janela validada, quota diária contada no dia UTC, `ID` gerado antes do INSERT e `queue.enqueue(cds.tx(req), …)` na **mesma** transação do histórico. O executor `EXPORT` (`srv/lib/extract/exporter.js:578-671`) é o molde do `REPORT`: `signal` honrado, `RUNNING` antes do primeiro byte, fecho com `status != 'COMPLETED'` no predicado, `FAILED` só na tentativa terminal, `usage` declarado só quando este run fechou. `openPart` (`:240-287`) é a única porta do bucket.
2. **Zero breaking changes** — `getDownloadUrl` da extração muda de **lugar** (a ordem das guardas vai a `download.js`), não de comportamento: `test/integration/test-extraction-pipeline.js` (26 casos, 2026-10-18) segue verde sem mudança de expectativa; `beginObject`/`openPart` com `extractionId` gravam o que gravam hoje; `composeNarrative` sem o parâmetro `evidencia` monta a evidência como hoje — `test/lib/test-ia-narrativa.js` (17 casos) segue verde. Kill-switch: `AI_DISABLED_CAPABILITIES=NARRATIVA_DE_EVIDENCIA` recusa o pedido no handler e a geração no executor (`assertCapacidadeLigada`, já em `narrative.js:264`).
3. **Leitura antes de escrita** — As linhas citadas foram medidas em **2026-10-18**. Ler antes de editar, no mesmo turno.
4. **Validação de premissas externas** — Toda âncora e todo recurso são verificados na ETAPA 0; nenhum contrato de terceiro novo entra nesta entrega (o Object Store e o Orchestration já são medidos pelas frentes anteriores).
5. **Findings** — Divergências e dívidas entram na tabela ao final de cada etapa.
6. **Premissas de framework** — `SELECT … where({ extraction_ID: null, report_ID: reportId, … })` tem de produzir `IS NULL` para o nulo: é o que a chave do cache da narrativa já usa (`finding_ID: null`, `narrative.js:366-369`, acerto medido no DEV); o caso TC-IAR-3 prova a reciclagem da linha `PENDING` por essa chave antes de o fecho depender dela. Nome de aba no `exceljs` tem até 31 caracteres e não aceita `[]*?/\:` — os cinco nomes do §5.1 cabem.
7. **Contrato de retorno de lib externa** — (a) `db.run(UPDATE…)` no adaptador do CAP devolve `{ changes }` (SQLite) ou número/`{ rowCount }` conforme o dialeto; o repositório lê pelo helper `affectedRows` (`srv/lib/job-queue.js`), e **só por ele** (`exporter.js:229`, `:638`; `janitor.js:267`). (b) `ExcelJS.stream.xlsx.WorkbookWriter#commit()` só resolve depois de o stream de saída terminar, e a falha do destino não o rejeita sozinha — `excel.js:96-100` corre a promessa contra `outStream.once('error')` e `:136-139` espera o `commit()` do workbook, nunca o da sheet por fora; `workbook.js` copia as duas linhas. (c) `storage.putStream` (`srv/lib/tenant-storage.js:264`) devolve a promessa do upload; o `openPart` já a trata (`exporter.js:251-260`): a falha é aguardada no `close()`, e o `catch(() => {})` imediato existe para ela não virar `unhandledRejection`.
8. **Registry-first, posse antes de assinar, trilha por emissão** (ADR-0008 d.3, ADR-0009 d.1) — a linha `PENDING` do `ObjectRegistry` nasce antes do primeiro byte (`openPart`), a URL só sai para chave sob `tenantPrefix(req.tenant)`, e toda emissão grava `ObjectAccessLog`. `M-IAR-1` cai em TC-IAR-3; `M-IAR-2` cai em TC-IAR-7.
9. **A narrativa embutida é a do snapshot vigente** (PLAN §3.4-e) — esta entrega **não** toca nenhum componente do snapshot como [ai-capabilities.md](../standards/ai-capabilities.md) §8.1 o define — versões dos prompts, modelo com versão e parâmetros, contratos das operações, identidade do conhecimento recuperável — e não muda o contexto que vai ao modelo: `TC-IAR-12` prova que a evidência passada por fora produz o **mesmo** `contextHash` que a montada por dentro. O snapshot é o mesmo. Por isso não há ETAPA de avaliação e snapshot (PROMPT_GUIDE §5.6), e a ficha muda só o que o relatório acrescenta — canal, segundo plano, identidade, ameaças e orçamento (ETAPA 7). Nenhuma linha de `srv/ai/prompts/`, `model-policy.js` ou `narrative-form.js` muda. O gating da narrativa é decisão adiada, com sede na `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01`.
10. **O CSV não chama o modelo** (PLAN §3.6) — `format: CSV` não chama `composeNarrative`, não paga geração e grava `trace_ID` nulo. `M-IAR-4` cai em TC-IAR-14.
11. **Uma evidência, dois leitores** (PLAN §3.6) — o executor monta a evidência pela função que a narrativa exporta (`evidenciaDoRecorte`) e a **passa** a `composeNarrative`; as abas de agregado e o texto narrado leem o mesmo objeto. `M-IAR-5` cai em TC-IAR-12.
12. **Nenhuma transação atravessa a chamada ao modelo** — o executor não envolve `composeNarrative` em transação própria: ele escreve pelo `ctx.db` do worker e a narrativa abre as transações curtas dela (`narrative.js:270`, `:369`, `:420`, `:546`, `:557`) com o `cds` global e o `tenant` do `ctx`.
13. **Visibilidade por dono, sem exceção na leitura** (`srv/ai-service.js:801-822`) — `before READ AiReports` filtra por `requestedBy` para todo papel; `Admin`/`TenantAdmin` só ganham o **download** alheio (`podeAuditar`, `:732`), nunca a lista.
14. **Contagem de validação é crua, e nenhum comentário leva o padrão** — a guarda re-executa cada `grep -c` sobre o arquivo inteiro, comentários incluídos (`scripts/check-prompt-validacoes.js:237` não os retira); por isso os esperados deste PROMPT são contagens cruas, os padrões são ancorados onde a linha permite (`^  action`, `^async function`, `^const`), e o executor **não escreve comentário** que contenha um padrão de validação — é assim que a regra do PROMPT_GUIDE §6.7 (grep sobre código, não sobre comentário) se cumpre aqui. Nome solto em comentário de cabeçalho (`requestReport`, `evidenciaDoRecorte`) não infla contagem porque nenhum padrão é só o nome.
15. **Grep de validação: um símbolo por grep, número nu logo após a seta** — a guarda `check-prompt-validacoes` re-executa o **primeiro** `grep -c` de cada linha (`DT-CTX-GUARDA-PROMPT-PRIMEIRO-GREP-01`) e só lê o esperado que é um número puro até `;` ou `.`; o executor re-executa os demais à mão na ETAPA 8 e anota o resultado. Pré-estado de ausência é `grep -n … → sem saída`; medição datada vai como `→ N hoje`.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A narrativa de um recorte existe (`composeNarrative`, IA-F2a) e a extração entrega linhas pelo trilho de evidência (F6: registry-first, Object Store sob o prefixo do tenant, URL assinada, trilha de acesso, janitor). O que falta é o **documento anexável**: um relatório pedido pela action, materializado por um job da fila única e entregue pelo mesmo trilho — o XLSX com a narrativa completa, os agregados por criticidade e regra, a série diária, as fontes (âncoras e citações com o texto do acervo) e a proveniência da geração; o CSV só com as tabelas. O relatório é um **terceiro consumidor** do ledger (`ObjectRegistry.report`) e um **segundo consumidor** da narrativa (o executor chama o mesmo módulo que a action), e é por isso que a entrega toca o exporter, o janitor, a retenção, a integridade, a tarifa e a ficha da capacidade, além de nascer com schema, contrato, handlers e um executor próprios. O que esta entrega **não** faz: não muda a narrativa (prompt, modelo, parâmetros, contexto — a avaliação dela é decisão adiada, PLAN §3.4-e), não toca o shell (IA-F2c) e não cria porta de auditoria de relatórios alheios além do download pelo auditor.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN ajustado e PROMPT redigidos em 2026-10-18. Execução >7 dias depois: re-rodar **todos** os greps e abortar/atualizar em divergência.

### 0.1 Portões de processo e pré-requisitos integrados

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_IA_NARRATIVA.md` → contém `Planejado`. `Planejamento` → **ABORTAR**.
- [ ] `ls docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → existe; `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → **não** existe.
- [ ] `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md docs/work/done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3.md` → os dois existem (IA-F2a arquivada; `S3` no ar).
- [ ] Pré-requisitos integrados, não só presentes (PROMPT_GUIDE §5.3): para `srv/lib/ai/narrative.js`, `srv/lib/extract/exporter.js`, `srv/lib/extract/janitor.js` e `srv/service.js`: `git --no-optional-locks log --oneline -1 -- <arquivo>` → um commit; `git --no-optional-locks diff HEAD -- <arquivo> | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"` → sem saída; `git --no-optional-locks blame -L252,253 srv/lib/ai/narrative.js` → **não** mostra `00000000`. Divergência → registrar `DT-GIT-PREREQ-IA-F2B` (Alta) na tabela de findings e **prosseguir com warning** (o código está no working tree; o que falta é integração, ato do operador).
- [ ] `git --no-optional-locks status --short -- srv/ db/ test/ _i18n/` → anotar. **Qualquer `M` em `srv/lib/ai/*`, `srv/lib/extract/*`, `srv/service.js` ou `srv/ai-service.*` é parada** (§10.2, item 8): outra frente está tocando a camada.

### 0.2 Ancoragem no modelo, na retenção, na integridade e na tarifa

- [ ] `db/schema.cds` (1216 linhas hoje): `grep -n "^type JobKind" db/schema.cds` → :57; `grep -n "  ARCHIVE   = 'ARCHIVE';" db/schema.cds` → :70; `grep -n "^type ArtifactType" db/schema.cds` → :799; `grep -n "^  ARCHIVE_NDJSON = 'ARCHIVE_NDJSON';" db/schema.cds` → :806; `grep -n "^entity Extractions" db/schema.cds` → :849; `grep -n "^entity ObjectRegistry" db/schema.cds` → :890; `grep -n "  // DOIS produtores desde a F6b" db/schema.cds` → :891; `grep -n "  extraction   : Association to Extractions;" db/schema.cds` → :899; `grep -n "^entity ObjectAccessLog" db/schema.cds` → :926; `grep -n "^entity AiTraces" db/schema.cds` → :1021; `grep -n "^annotate AiTraces with @assert.unique.cache" db/schema.cds` → :1108.
- [ ] Ausências esperadas no modelo: `grep -n "AiReports" db/schema.cds` → sem saída; `grep -n "REPORT_XLSX" db/schema.cds` → sem saída; `grep -n "= 'REPORT'" db/schema.cds` → sem saída.
- [ ] `srv/lib/retention.js`: `grep -n "^const RETENTION_OWNED" srv/lib/retention.js` → :99; `grep -n "  'mav.context.AiMessages': {" srv/lib/retention.js` → :117; `grep -n "  'mav.context.AiTraces': {" srv/lib/retention.js` → :136; `grep -n "  'mav.context.AiConversations': {" srv/lib/retention.js` → :188; `grep -n "^const RETENTION_EXEMPT" srv/lib/retention.js` → :316; `grep -n "  'mav.context.ObjectRegistry':" srv/lib/retention.js` → :336; `grep -n "AiReports" srv/lib/retention.js` → sem saída. A janela por `env` só existe em meses (`grep -n "spec.unit === 'months'" srv/lib/retention.js` → duas linhas, `:481` e `:664`): o relatório usa o knob `RETENTION_FINDINGS_DAYS` (PLAN §0.1, §2).
- [ ] `srv/lib/referential-integrity.js`: `grep -n "^const CHILD_EDGES" srv/lib/referential-integrity.js` → :65; `grep -n "mode: ANULA" srv/lib/referential-integrity.js` → :81, :121, :160, :190 (4 hoje; 7 após a ETAPA 1); `grep -n "AiReports" srv/lib/referential-integrity.js` → sem saída; `grep -n "^const PAIS_GRAVAVEIS" -A6 test/lib/test-referential-map.js` → `Systems`, `Sources`, `Rules`, `RuleMatrices`, `AiConversations` (nem `AiTraces` nem `AiReports`: a aresta `AiReports.trace` e a `ObjectRegistry.report` **não** entram no mapa — `TC-GRD-13d` as acusaria como fantasmas).
- [ ] `srv/lib/credit-weights.js`: `grep -n "^const WEIGHTS_VERSION" srv/lib/credit-weights.js` → :40; `grep -n "^  jobRuns:" srv/lib/credit-weights.js` → :55; `grep -n "^  jobMillis:" srv/lib/credit-weights.js` → :58; `grep -n "REPORT" srv/lib/credit-weights.js` → sem saída. `grep -n "TC-CRD-10" test/lib/test-credit.js` → :199 (kinds registrados ≡ chaves de `byDimension` das duas tarifas).

### 0.3 Ancoragem no trilho de evidência e na narrativa

- [ ] `srv/lib/extract/exporter.js` (691 linhas hoje): `grep -n "^const XLSX_CONTENT_TYPE" srv/lib/extract/exporter.js` → :69; `grep -n "^const KEY_ROOT" srv/lib/extract/exporter.js` → :73; `grep -n "^const evidenceRetentionDays" srv/lib/extract/exporter.js` → :83; `grep -n "^function evidenceKey" srv/lib/extract/exporter.js` → :136; `grep -n "^function corpusKey" srv/lib/extract/exporter.js` → :141; `grep -n "^function extractionIdFromKey" srv/lib/extract/exporter.js` → :151; `grep -n "^function createMeter" srv/lib/extract/exporter.js` → :163; `grep -n "^async function beginObject" srv/lib/extract/exporter.js` → :192; `grep -n "^async function markStored" srv/lib/extract/exporter.js` → :223; `grep -n "^async function openPart" srv/lib/extract/exporter.js` → :240; `grep -n "^async function executor" srv/lib/extract/exporter.js` → :578; `grep -n "^module.exports" srv/lib/extract/exporter.js` → :682. Ausências: `grep -n "reportId" srv/lib/extract/exporter.js` → sem saída; `grep -n "report_ID" srv/lib/extract/exporter.js` → sem saída.
- [ ] `srv/lib/extract/excel.js`: `grep -n "^const HEADER_FONT" srv/lib/extract/excel.js` → :53; `grep -n "^function cellValue" srv/lib/extract/excel.js` → :63; `grep -n "^function createXlsxWriter" srv/lib/extract/excel.js` → :87; `grep -n "^module.exports" srv/lib/extract/excel.js` → :147; `grep -n "  cellValue," srv/lib/extract/excel.js` → sem saída (não exportada hoje). `grep -n "^function createNdjsonWriter" srv/lib/extract/ndjson.js` → :36.
- [ ] `srv/lib/extract/janitor.js` (333 linhas hoje): `grep -n "const { extractionIdFromKey } = require('./exporter');" srv/lib/extract/janitor.js` → :59; `grep -n "^async function liveExtractions" srv/lib/extract/janitor.js` → :90; `grep -n "^async function liveArchiveWindows" srv/lib/extract/janitor.js` → :114; `grep -n "^async function retire" srv/lib/extract/janitor.js` → :139; `grep -n "^async function sweep" srv/lib/extract/janitor.js` → :167; `grep -n "  const live = async () => (liveCache ??= await liveExtractions(db, cds, now));" srv/lib/extract/janitor.js` → :189; `grep -n "const extractionId = extractionIdFromKey(object.key);" srv/lib/extract/janitor.js` → :297; `grep -n "REPORT" srv/lib/extract/janitor.js` → sem saída; `grep -n "AiReports" srv/lib/extract/janitor.js` → sem saída.
- [ ] `srv/connectors/index.js`: `grep -n "const exporter = require('../lib/extract/exporter');" srv/connectors/index.js` → :23; `grep -n "executors.register('EXPORT'" srv/connectors/index.js` → :55; `grep -c "executors.register(" srv/connectors/index.js` → 6 hoje (7 após a ETAPA 5); `grep -n "REPORT" srv/connectors/index.js` → sem saída. `grep -n "^function register(kind, executor)" srv/worker/executors.js` → :38; `grep -n "metering.emit({ tenant: tenantId, metric: 'jobRuns', dimension: job.kind, units: 1 });" srv/worker/loop.js` → :185.
- [ ] `srv/lib/job-queue.js`: `grep -n "^async function enqueue" srv/lib/job-queue.js` → :169; `grep -n "^const TERMINAL" srv/lib/job-queue.js` → :38; `grep -n "  enqueue, claim, renewLease, complete, fail, releaseOnShutdown, reap, getById," srv/lib/job-queue.js` → :340. `srv/lib/tenant-storage.js`: `grep -n "^function tenantPrefix" srv/lib/tenant-storage.js` → :186; `grep -n "^function keyFor" srv/lib/tenant-storage.js` → :219; `grep -n "^async function putStream" srv/lib/tenant-storage.js` → :264; `grep -n "^async function presignGet" srv/lib/tenant-storage.js` → :358.
- [ ] `srv/service.js` (3510 linhas hoje): `grep -n "^const maxRunsPerDay" srv/service.js` → :350; `grep -n "^const presignedTtlSeconds" srv/service.js` → :352; `grep -n "  this.on('requestExtraction', async (req) => {" srv/service.js` → :3027; `grep -n "    if (runsToday.length >= cap) return req.reject(quotaExceeded('exportRuns', cap));" srv/service.js` → :3081; `grep -n "    await queue.enqueue(cds.tx(req), {" srv/service.js` → :3101; `grep -n "  this.on('getDownloadUrl', async (req) => {" srv/service.js` → :3120; `grep -n "    if (object.status === 'PENDING') {" srv/service.js` → :3151; `grep -n "    if (req.tenant && !String(object.objectKey).startsWith" srv/service.js` → :3198; `grep -n "    await INSERT.into(ObjectAccessLog).entries({" srv/service.js` → :3218; `grep -n "signArtifact" srv/service.js` → sem saída. `ls srv/lib/extract/download.js srv/lib/extract/csv.js srv/lib/report/executor.js srv/lib/report/workbook.js` → **nenhum existe**.
- [ ] `srv/lib/ai/narrative.js` (578 linhas hoje): `grep -n "^const PROMPT_VERSION = 'v3'" srv/lib/ai/narrative.js` → :79; `grep -n "^const AGRUPAMENTO" srv/lib/ai/narrative.js` → :92; `grep -n "^function resultadoDe" srv/lib/ai/narrative.js` → :185; `grep -n "^async function composeNarrative({" srv/lib/ai/narrative.js` → :252; `grep -n "  assertCapacidadeLigada(policyOf(operation).capability);" srv/lib/ai/narrative.js` → :264; `grep -n "  const preparo = await cdsDoTenant.tx({ tenant }, async (db) => {" srv/lib/ai/narrative.js` → :270; `grep -n "  const contexto = preparo.contexto;" srv/lib/ai/narrative.js` → :308; `grep -n "^module.exports = {" srv/lib/ai/narrative.js` → :569; `grep -n "evidenciaDoRecorte" srv/lib/ai/narrative.js` → sem saída.
- [ ] `srv/lib/ai/context-builder-scoped.js`: `grep -n "        b.byRule = todas.slice(0, MAX_BUCKETS);" srv/lib/ai/context-builder-scoped.js` → :1325 (os itens de `byRule` trazem `ruleId`, `name` e `count` — `:1323`); `grep -n "      byDimension, topRules, byDay: serieDia, metrics: metricasCalculadas," srv/lib/ai/context-builder-scoped.js` → :1425 (`byDay` só existe com `groupBy` `day`: a série diária é um segundo recorte do executor); `grep -n "^module.exports" srv/lib/ai/context-builder-scoped.js` → :1504.

### 0.4 Ancoragem no contrato, nos handlers, nos erros e nos docs

- [ ] `srv/ai-service.cds` (374 linhas hoje): `grep -n "^  type PeriodInput {" srv/ai-service.cds` → :201; `grep -n "^  action composeNarrative(" srv/ai-service.cds` → :229; `grep -n "^  function aiFactsheet() returns LargeString;" srv/ai-service.cds` → :267; `grep -n "^  entity AiConversations as projection" srv/ai-service.cds` → :341; `grep -c "AI.Read" srv/ai-service.cds` → 11 hoje (13 após a ETAPA 4); `grep -n "requestReport" srv/ai-service.cds` → sem saída; `grep -n "AiReports" srv/ai-service.cds` → sem saída; `grep -c "AI.Read" xs-security.json` → 4 — **não muda nesta entrega** (P10).
- [ ] `srv/ai-service.js` (1828 linhas hoje): `grep -n "^const { affectedRows } = require('./lib/job-queue');" srv/ai-service.js` → :103; `grep -n "^const PAPEIS_DE_AUDITORIA" srv/ai-service.js` → :206; `grep -n "^function escopoNormalizado" srv/ai-service.js` → :310; `grep -n "  const podeAuditar = (req) => PAPEIS_DE_AUDITORIA.some(" srv/ai-service.js` → :732; `grep -n "  this.before('READ', 'AiTraces', (req) => {" srv/ai-service.js` → :820; `grep -n "  this.on('composeNarrative', async (req) => {" srv/ai-service.js` → :1554; `grep -n "  this.on('aiFactsheet', () => JSON.stringify(factsheet()));" srv/ai-service.js` → :1590; `grep -n "requestReport" srv/ai-service.js` → sem saída.
- [ ] `srv/lib/errors.js`: `grep -n "  ai_narrative_period_invalid:" srv/lib/errors.js` → :177; `grep -n "^function quotaExceeded" srv/lib/errors.js` → :577; `grep -n "^function artifactNotAvailable" srv/lib/errors.js` → :582; `grep -n "^function artifactExpired" srv/lib/errors.js` → :593; `grep -n "^function aiNarrativePeriodInvalid" srv/lib/errors.js` → :841; `grep -n "^  aiNarrativePeriodInvalid," srv/lib/errors.js` → :1123; `grep -n "ai_report_" srv/lib/errors.js` → sem saída. `grep -n "^ai_narrative_period_invalid=" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → :161 nos três; `grep -n "^ai_report_" _i18n/messages.properties` → sem saída.
- [ ] Docs: `grep -n "^| \`ai_narrative_period_invalid\`" docs/api/00_Contrato_de_Erro.md` → :257; `grep -c "^## " docs/api/07_IA_Copiloto.md` → 14 hoje (15 após a ETAPA 7); `grep -n "^## 13. \`aiFactsheet\`" docs/api/07_IA_Copiloto.md` → :435; `grep -n "^## Dívida técnica e planos" docs/api/07_IA_Copiloto.md` → :447; `grep -n "^### Planos futuros" docs/api/07_IA_Copiloto.md` → :462; `grep -c "^### " docs/api/requests/ia.http` → 24 hoje (28 após a ETAPA 7); `grep -c '"/composeNarrative"' docs/api/openapi/ai-assist.v1.json` → 1; `grep -c '"/requestReport"' docs/api/openapi/ai-assist.v1.json` → 0 hoje (1 após a ETAPA 7); `grep -n "^| \`AI_NARRATIVE_MAX_SECTIONS\`" docs/runtime/ENVIRONMENT_PARAMS.md` → :35; `grep -n "^| \`EXPORT_MAX_RUNS_PER_DAY\`" docs/runtime/ENVIRONMENT_PARAMS.md` → :65; `grep -n "AI_REPORT_MAX_RUNS_PER_DAY" docs/runtime/ENVIRONMENT_PARAMS.md` → sem saída; `grep -n "^| 5 | \`getDownloadUrl(...)\` | \`srv/service.js\`" docs/api/04_Extracao_e_Evidencia.md` → :42; `grep -n "^### 4.1 As três superfícies de hoje" docs/architecture/camada-de-ia.md` → :132.
- [ ] Ficha: `grep -n "^\*\*Segundo plano:\*\* não" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → :10; `grep -n "^\*\*Canais:\*\*" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → :11; `grep -c "^..T[0-9]" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 12 (as linhas `| T1 |` a `| T12 |` — o padrão evita a barra vertical, que a guarda das validações lê como alternativa); `grep -n "^\*\*Orçamento:\*\*" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → :119; `grep -n "Segundo plano" scripts/check-ai-capacidades.js` → 6 ocorrências (:95, :293, :296, :298, :317, :611); a regra do campo `sim` está em :293-298 — exige, na mesma linha, a quota, o prazo de validade e como desliga.
- [ ] Suítes de referência: `ls test/lib/test-ia-narrativa.js test/lib/test-archive.js test/lib/test-retention-coverage.js test/lib/test-referential-map.js test/lib/test-credit.js test/lib/test-messages.js test/integration/test-extraction-pipeline.js test/integration/test-ai-narrative-surface.js` → os oito existem; `grep -rn "TC-IAR" test/` → sem saída; `grep -n "^function fakeDb" test/lib/test-ia-narrativa.js` → :139; `grep -n "^const cdsCom" test/lib/test-ia-narrativa.js` → :178; `grep -n "^function memStorage" test/lib/test-archive.js` → :60; `grep -n "^function fakeObjectStore" test/integration/test-extraction-pipeline.js` → :113.

### 0.5 Baseline

- [ ] `npm test > /tmp/baseline-test.log 2>&1; echo $?` → 0; `tail -2 /tmp/baseline-test.log` → `95 suíte(s): 91 pass, 0 fail, 4 skip` (medido em 2026-10-16). Os logs ficam fora do repositório: a árvore não tem `.gitignore` para `*.log`, e a ETAPA 8 exige `git status` só com os arquivos da entrega. Exit ≠ 0 com `test-ai-conformidade.js` em `exit 3221226505` depois de `OK — 17 caso(s)` é o aborto da `DT-CTX-TESTE-ABORTO-NA-SAIDA-WINDOWS-01`: repetir a volta e anotar; qualquer outra falha é parada (§10.2).
- [ ] Baselines das suítes que esta entrega estende (2026-10-18): `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s)`; `node test/lib/test-retention-coverage.js` → `OK — 10 caso(s)`; `node test/lib/test-referential-map.js` → `OK — 6 caso(s)`; `node test/lib/test-credit.js` → `OK — 14 caso(s)`; `node test/lib/test-messages.js` → `OK — 9 caso(s)`; `node test/integration/test-extraction-pipeline.js` → `OK — 26 caso(s)`.
- [ ] `npm run lint > /tmp/baseline-lint.log 2>&1; echo $?` → 0 (os avisos são a linha de base: anotar a contagem); `npm run lint:docs > /tmp/baseline-lintdocs.log 2>&1; echo $?` → 0.
- [ ] `cf target` → org/space do DEV; `cf app mav-ctx-srv` → `running`. Sem login → parada (bloqueio de plataforma), não pendência.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Modelo, retenção, integridade e tarifa (Complexidade: Média)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`, `srv/lib/referential-integrity.js`, `srv/lib/credit-weights.js`

O bloco IA-F2 do PLAN §2, a entidade nova decidida nos dois mapas e o kind na tarifa (PLAN §2, §4.1, §4.9).

### 1.1 `db/schema.cds` — bloco IA-F2

Depois de `entity ObjectAccessLog … }` (`:926-931`), o bloco novo, com o CDS do PLAN §2 (tipos `ReportStatus` e `ReportFormat`; `entity AiReports : cuid, managed` com `system`, `source`, `matrix`, `windowFrom`, `windowTo`, `format`, `locale`, `status` default `'QUEUED'`, `requestedBy`, `spec`, `trace : Association to AiTraces`, `rowCount`, `parts`, `error`, `objects : Association to many ObjectRegistry on objects.report = $self`), com o comentário de cabeçalho do PLAN e esta nota no `objects`: `// ASSOCIATION, não Composition (DT-CTX-TRILHA-COMPOSITION-01): o mesmo motivo de Extractions.objects`. Sem `@assert.unique` (histórico, nunca sobrescreve).

Em `ObjectRegistry` (`:899`), logo depois de `extraction`: `report       : Association to AiReports;          // IA-F2b — anulável; o 3º produtor do ledger`. O comentário dos produtores (`:891-898`) ganha a linha do terceiro e a regra de exclusividade:

```cds
  // TRÊS produtores desde a IA-F2b (adendo no ADR-0009 — o ledger continua ÚNICO
  // de propósito: …):
  //   • EXTRAÇÃO (F6): `extraction` preenchida, campos de janela nulos;
  //   • ARQUIVO  (F6b): `extraction` NULA, `source`+`windowFrom/To`+`recordCount` …;
  //   • RELATÓRIO (IA-F2b): `report` preenchida, `extraction` e campos de janela
  //     nulos; chave `t_<hash>/reports/<report>/report.<xlsx|csv>`, part 1.
  //   Exatamente UMA das três formas vale por linha — provado por teste
  //   (TC-IAR-3), não por constraint. O registro SOBREVIVE ao relatório
  //   expurgado (RETENTION_EXEMPT pelo conteúdo): `report_ID` pode apontar para
  //   um histórico que já saiu, como sobrevive aos bytes que o janitor apagou.
```

`ArtifactType` (`:806`) ganha, depois de `ARCHIVE_NDJSON`: `REPORT_XLSX = 'REPORT_XLSX';   // IA-F2b — abas: Resumo, Achados, Séries, Fontes, Sobre esta geração` e `REPORT_CSV  = 'REPORT_CSV';    // IA-F2b — só tabelas (Achados + Séries), UTF-8 com BOM`. `JobKind` (`:70`) ganha, depois de `ARCHIVE`: `REPORT    = 'REPORT';   // IA-F2b — materializa um AiReports (6 caracteres: cabe no String(10))`.

### 1.2 `srv/lib/retention.js` — `AiReports` antes de `AiTraces`, e o cadeado no trace

Entre `'mav.context.AiMessages'` (`:117-120`) e `'mav.context.AiTraces'` (`:136`):

```js
  // IA-F2b — o relatório aponta para o trace da narrativa que embute e MORRE
  // ANTES dele: mesma janela do trace, declarado antes dele na ordem de expurgo.
  // O `cascade` em `AiTraces` (abaixo) é o segundo cadeado: trace que sai leva o
  // relatório junto, diga a ordem o que disser. `createdAt`: o histórico nasce
  // no pedido e não muda de idade.
  'mav.context.AiReports': {
    key: 'createdAt',
    knob: 'RETENTION_FINDINGS_DAYS',
  },
```

Em `'mav.context.AiTraces'` (`:136-141`), acrescentar `cascade: [{ entity: 'mav.context.AiReports', fk: 'trace_ID' }],` depois de `paiVivo`.

### 1.3 `srv/lib/referential-integrity.js` — as três associações de escopo, `ANULA`

Depois de cada aresta `AiConversations` dos pais `Systems` (`:81`), `Sources` (`:121`) e `RuleMatrices` (`:160`), a irmã do relatório, com o comentário de uma linha: `// IA-F2b — relatório é registro da camada de IA, não evidência de classificação: ANULA, como a conversa; o spec gravado preserva os nomes do recorte.`

```js
      { entity: 'mav.context.AiReports', fk: 'system_ID', mode: ANULA, label: 'AiReports' },
```

(e `fk: 'source_ID'`, `fk: 'matrix_ID'` nos outros dois pais.)

### 1.4 `srv/lib/credit-weights.js` — o kind na tarifa

`jobRuns.byDimension` (`:55`) ganha `REPORT: 5` (o peso do `EXPORT`, PLAN §4.9) e `jobMillis.byDimension` (`:58`) ganha `REPORT: 1`. `WEIGHTS_VERSION` não muda — nenhum peso existente muda; se um caso de `test-credit.js` exigir o bump, registrar finding e seguir a suíte.

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile db --to sql | grep -c "CREATE TABLE mav_context_AiReports"` → 1
- [ ] `grep -c "^entity AiReports" db/schema.cds` → 1; `grep -c "  report       : Association to AiReports;" db/schema.cds` → 1; `grep -c "REPORT_XLSX = 'REPORT_XLSX';" db/schema.cds` → 1; `grep -c "REPORT_CSV  = 'REPORT_CSV';" db/schema.cds` → 1; `grep -c "REPORT    = 'REPORT';" db/schema.cds` → 1
- [ ] `grep -c "  'mav.context.AiReports': {" srv/lib/retention.js` → 1; `grep -c "cascade: \[{ entity: 'mav.context.AiReports', fk: 'trace_ID' }\]," srv/lib/retention.js` → 1
- [ ] `grep -c "{ entity: 'mav.context.AiReports', fk: 'system_ID', mode: ANULA, label: 'AiReports' }," srv/lib/referential-integrity.js` → 1; idem para `fk: 'source_ID'` → 1 e `fk: 'matrix_ID'` → 1; `grep -c "mode: ANULA" srv/lib/referential-integrity.js` → 7
- [ ] `grep -c "REPORT: 5" srv/lib/credit-weights.js` → 1; `grep -c "REPORT: 1" srv/lib/credit-weights.js` → 1
- [ ] `node --check srv/lib/retention.js srv/lib/referential-integrity.js srv/lib/credit-weights.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-retention-coverage.js` → `OK — 10 caso(s)` (TC-RET-1a: `AiReports` em exatamente um mapa; TC-RET-1d: `createdAt` existe e o knob dimensiona)
- [ ] `node test/lib/test-referential-map.js` → `OK — 6 caso(s)` (TC-GRD-13: as três arestas de escopo classificadas; TC-GRD-13d: nenhuma aresta fantasma)
- [ ] `node test/lib/test-credit.js` → `OK — 14 caso(s)` (TC-CRD-10 só fecha depois de a ETAPA 5 registrar o kind — antes dela, a paridade acusa `REPORT` na tarifa sem executor: **esperado** até a ETAPA 5; anotar nos findings e re-rodar lá)

**Após concluir:** documentar findings.

---

## ETAPA 2 — Costuras nos módulos existentes: evidência partilhada, 3º produtor do ledger, exports do writer (Complexidade: Média)

**Arquivos:** `srv/lib/ai/narrative.js`, `srv/lib/extract/exporter.js`, `srv/lib/extract/excel.js`

### 2.1 `srv/lib/ai/narrative.js` — `evidenciaDoRecorte` exportada; `composeNarrative` aceita a evidência pronta

O bloco `preparo` (`:265-308`: `dias`, `asOf`, `recorte` e a transação curta que resolve nomes, valida o spec e monta o contexto) vira a função exportada abaixo, e `composeNarrative` a chama quando não recebe `evidencia`. **Nada mais muda na ordem do desenho** (o cabeçalho `:26-38` continua verdadeiro: a capacidade desligada é conferida antes, no passo 0).

```js
// DEPOIS — função nova, antes de `composeNarrative`
/**
 * A evidência de um recorte, como a narrativa a monta (passos 1 e 2 do desenho):
 * nomes do escopo, spec pela porta única (com a janela anterior e a criticidade
 * por regra) e o contexto do executor, numa transação CURTA que fecha antes de
 * qualquer geração. Exportada porque tem DOIS leitores — a narrativa e o executor
 * de relatório da IA-F2b, que passa o resultado a `composeNarrative` e monta as
 * abas de agregado dele: um objeto, dois leitores, nenhuma divergência possível
 * entre o texto narrado e a tabela ao lado.
 * @returns {Promise<{ausente?: string, contexto?: object, nomes?: object, dias: number, asOf: string}>}
 */
async function evidenciaDoRecorte({ tenant, scope, period, cds: cdsDoTenant, nowMs = Date.now() }) {
  const dias = diasDaJanela(period);
  const asOf = new Date(nowMs).toISOString();
  const recorte = scope || {};
  const preparo = await cdsDoTenant.tx({ tenant }, async (db) => {
    // (o corpo de hoje, `:270-304`, movido sem alteração; `resolveScopeNames` devolve
    // `names` além de `missing` — devolvê-los em `nomes` para a aba Sobre do relatório)
    const { names, missing } = await resolveScopeNames(db, cdsDoTenant, recorte);
    if (missing.length) return { ausente: missing[0] };
    // … validateSpec → notes → buildScopedContext, como hoje …
    return { contexto: montado.context, nomes: names };
  });
  return { ...preparo, dias, asOf };
}
```

Em `composeNarrative`, a assinatura ganha `evidencia` e os passos 1–2 passam a:

```js
// ANTES (narrative.js:265-308)
  const dias = diasDaJanela(period);
  const asOf = new Date(nowMs).toISOString();
  const recorte = scope || {};
  const preparo = await cdsDoTenant.tx({ tenant }, async (db) => { … });
  if (preparo.ausente) { throw asError(aiScopeNotFound(preparo.ausente, String(recorte[preparo.ausente]))); }
  const contexto = preparo.contexto;
// DEPOIS
  const recorte = scope || {};
  // A evidência pode vir PRONTA do executor de relatório (IA-F2b): a mesma que ele
  // põe nas abas. Sem ela, a narrativa monta a sua, como sempre.
  const preparo = evidencia || await evidenciaDoRecorte({ tenant, scope: recorte, period, cds: cdsDoTenant, nowMs });
  if (preparo.ausente) { throw asError(aiScopeNotFound(preparo.ausente, String(recorte[preparo.ausente]))); }
  const { contexto, dias, asOf } = preparo;
```

`module.exports` (`:569-578`) ganha `evidenciaDoRecorte`. Os comentários de `:270-277` (por que `cdsDoTenant` e não o `cds` do módulo) acompanham o corpo movido.

### 2.2 `srv/lib/extract/exporter.js` — o terceiro produtor e as chaves do relatório

- Constante `const REPORT_ROOT = 'reports';` ao lado de `KEY_ROOT` (`:73`), e as funções, ao lado de `corpusKey` (`:141`) e `extractionIdFromKey` (`:151`):

```js
/** `t_<hash>/reports/<report>/report.<xlsx|csv>` — IA-F2b. */
function reportKey(prefix, reportId, ext) {
  return storage.keyFor(prefix, REPORT_ROOT, reportId, `report.${ext}`);
}

/** Relatório dono de uma chave, ou `null` — o par de `extractionIdFromKey` para o janitor. */
function reportIdFromKey(key) {
  const parts = String(key || '').split('/');
  return (parts.length === 4 && parts[1] === REPORT_ROOT && parts[2]) ? parts[2] : null;
}
```

- `beginObject` (`:192-220`) e `openPart` (`:240-248`) aceitam `reportId` **ou** `extractionId`: a chave de reciclagem passa a ser `{ extraction_ID: extractionId ?? null, report_ID: reportId ?? null, artifactType, part }`, e o INSERT grava as duas colunas (`extraction_ID: extractionId ?? null, report_ID: reportId ?? null`). Com `extractionId` o comportamento é o de hoje (a coluna nova vai nula).
- `evidenceRetentionDays` (`:83`) passa a ser exportada (o relatório vence pela mesma janela dos artefatos de evidência — `expiresAt` do objeto, PLAN §4.9).
- `module.exports` (`:682-691`) ganha `reportKey`, `reportIdFromKey`, `REPORT_ROOT`, `evidenceRetentionDays`, `beginObject`, `openPart`.

### 2.3 `srv/lib/extract/excel.js` — exports para o workbook do relatório

`module.exports` (`:147-152`) ganha `cellValue`, `HEADER_FONT`, `HEADER_FILL`, `DEFAULT_WIDTH`. Nenhuma linha de comportamento muda.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "^async function evidenciaDoRecorte" srv/lib/ai/narrative.js` → 1; `grep -c "const preparo = evidencia || await evidenciaDoRecorte(" srv/lib/ai/narrative.js` → 1; `grep -c "  evidenciaDoRecorte," srv/lib/ai/narrative.js` → 1
- [ ] `grep -c "^const REPORT_ROOT" srv/lib/extract/exporter.js` → 1; `grep -c "^function reportKey" srv/lib/extract/exporter.js` → 1; `grep -c "^function reportIdFromKey" srv/lib/extract/exporter.js` → 1; `grep -c "report_ID: reportId ?? null" srv/lib/extract/exporter.js` → 2 (a chave de reciclagem e o INSERT)
- [ ] `grep -c "  cellValue," srv/lib/extract/excel.js` → 1
- [ ] `node --check srv/lib/ai/narrative.js srv/lib/extract/exporter.js srv/lib/extract/excel.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s)` (a narrativa sem `evidencia` é a de antes)
- [ ] `node test/integration/test-extraction-pipeline.js` → `OK — 26 caso(s)` (`beginObject`/`openPart` com `extractionId` gravam o que gravavam)

**Após concluir:** documentar findings.

---

## ETAPA 3 — Erros tipados, bundles e contrato de erro (Complexidade: Baixa)

**Arquivos:** `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

### 3.1 `srv/lib/errors.js`

Em `MESSAGES`, depois de `ai_narrative_period_invalid` (`:177`), com um comentário de bloco no estilo das vizinhas (o relatório é a classe aditiva do §11.4 do master: pedido e download recusados **antes** de qualquer efeito; o aviso da aba Sobre vive aqui como as frases de desfecho da narrativa):

```js
  ai_report_format_invalid: "Report format '{format}' does not exist. Use 'XLSX' for the workbook with the narrative, the aggregates, the daily series and the sources, or 'CSV' for the tables only. Nothing was queued.",
  ai_report_not_found: "Report '{report}' does not exist in this tenant. It may have been removed by the retention housekeeper — request a new report for the same slice.",
  ai_report_forbidden: "Report '{report}' belongs to another user. Only the requester downloads it; an auditor (Admin or TenantAdmin) may download it as well.",
  ai_report_not_ready: "Artifact {artifactType} of report {report} is not available ({status}). Wait for the report to complete and ask again.",
  ai_report_expired: "Artifact {artifactType} of report {report} expired on {expiresAt} and was removed under the retention policy. Request a new report.",
  ai_report_notice_about: "Generated by AI from this tenant's evidence. Figures, anchors and citations were checked by the product, and the regulatory text shown is the official text of the library, never the model's wording. Read it as a draft to be reviewed by the person who answers for compliance.",
```

Depois de `aiNarrativePeriodInvalid` (`:841-843`), os construtores — `aiReportFormatInvalid(format)` → 400; `aiReportNotFound(report)` → 404; `aiReportForbidden(report)` → 403; `aiReportNotReady(report, artifactType, status)` → 404; `aiReportExpired(report, artifactType, expiresAt)` → 410 — cada um com o JSDoc de uma frase dizendo **antes de quê** a recusa acontece (o molde: `:820-843`). Os cinco entram em `module.exports` depois de `aiNarrativePeriodInvalid,` (`:1123`).

### 3.2 Bundles

Nos três arquivos de `_i18n/`, depois da linha `ai_narrative_period_invalid=…` (`:161`), as seis chaves — `messages.properties` e `messages_en.properties` com o texto inglês acima; `messages_pt.properties` em português (ex.: `ai_report_format_invalid=O formato de relatório '{format}' não existe. Use 'XLSX' para a planilha com a narrativa, os agregados, a série diária e as fontes, ou 'CSV' só para as tabelas. Nada foi enfileirado.`; `ai_report_notice_about=Gerado por IA a partir da evidência deste tenant. Números, âncoras e citações foram conferidos pelo produto, e o texto normativo exibido é o texto oficial do acervo, nunca a redação do modelo. Leia como rascunho a ser revisado por quem responde pela conformidade.`). Paridade tripla é contrato (TC-I18N-3a).

### 3.3 `docs/api/00_Contrato_de_Erro.md` §6

Depois da linha de `ai_narrative_period_invalid` (`:257`), cinco linhas na mesma tabela — chave, uso (antes de quê a recusa acontece; para `ai_report_forbidden`, que a **lista** segue do dono e só o download abre ao auditor; para `ai_report_expired`, por que 410 e não 404, como `artifact_expired`), status e placeholders. `ai_report_notice_about` não é erro e não entra na tabela.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "^  ai_report_" srv/lib/errors.js` → 6; `grep -c "^function aiReport" srv/lib/errors.js` → 5; `grep -c "^  aiReport" srv/lib/errors.js` → 5
- [ ] `grep -c "^ai_report_" _i18n/messages.properties` → 6; `grep -c "^ai_report_" _i18n/messages_en.properties` → 6; `grep -c "^ai_report_" _i18n/messages_pt.properties` → 6
- [ ] `grep -c "^...ai_report_" docs/api/00_Contrato_de_Erro.md` → 5 (as cinco linhas da tabela abrem com `| ` e a crase)
- [ ] `node --check srv/lib/errors.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-messages.js` → `OK — 9 caso(s)` (TC-I18N-3a: os três bundles com o mesmo conjunto de chaves)

**Após concluir:** documentar findings.

---

## ETAPA 4 — Contrato do `/ai`, handlers e a emissão de URL compartilhada (Complexidade: Alta)

**Arquivos:** `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/extract/download.js` (NOVO), `srv/service.js`

### 4.1 `srv/ai-service.cds` — `requestReport`, `getReportDownloadUrl`, `ReportDownloadUrl`, `AiReports`

Depois de `aiFactsheet` (`:267`), o bloco `// ══ Relatório gerado por agente (IA-F2b) ══`, com os JSDoc no estilo da casa (o relatório é a classe aditiva do §11.4: grava o histórico **próprio** e enfileira — nenhuma configuração de produto muda; o download nunca passa pelo CAP e a chave nunca vem do cliente; a lista é do dono para todo papel, o download abre ao auditor):

```cds
  @(requires: ['AI.Read'])
  action requestReport(scope : ScopeInput, period : PeriodInput, format : String(4)) returns AiReports;

  @(requires: ['AI.Read'])
  action getReportDownloadUrl(report : UUID, artifactType : String(20)) returns ReportDownloadUrl;
  type ReportDownloadUrl { url : String(2000); expiresIn : Integer; artifactType : String(20); sizeBytes : Integer64; }

  @readonly
  entity AiReports as projection on db.AiReports {
    *,
    system.ID as systemId : UUID, system.name as systemName : String(120),
    source.ID as sourceId : UUID, source.destinationName as sourceName : String(200),
    matrix.ID as matrixId : UUID, matrix.name as matrixName : String(200),
    trace.ID as traceId : UUID
  } excluding { system, source, matrix, trace, objects };
```

`format` e `depth` são `String` pelo motivo publicado em `07_IA_Copiloto.md:357` (enum em parâmetro de action não sobrevive ao gerador de OpenAPI); a validação mora no handler.

### 4.2 `srv/lib/extract/download.js` — NOVO: a emissão de URL assinada, uma sede, dois call sites

O corpo de `getDownloadUrl` de `srv/service.js:3151-3232` — da guarda `PENDING` ao `return` — sai para esta função, **na mesma ordem**, com os dois erros tipados injetados por quem chama (a extração fala de `extraction`, o relatório de `report`):

```js
'use strict';
/**
 * download.js — a emissão de URL assinada de UM artefato do ledger, uma sede para
 * dois call sites: `getDownloadUrl` (/main, extração — F6) e `getReportDownloadUrl`
 * (/ai, relatório — IA-F2b). A ORDEM das guardas é o invariante (ADR-0008 d.3):
 * PENDING → EXPIRED com vencimento futuro (404, reconciliação) → vencido (410,
 * marcado depois da transação) → POSSE pelo prefixo do tenant → presign → trilha.
 * Mover sem reordenar: o comportamento da extração é provado byte a byte pela
 * suíte da F6 (test/integration/test-extraction-pipeline.js).
 */
const storage = require('../tenant-storage');
const { readPositiveIntEnv } = require('../destinations');   // o export é `readPositiveIntEnv` (destinations.js:502); service.js:343 o importa como `positiveIntEnv`
const cds = require('@sap/cds');
const LOG = cds.log('download');

const REGISTRY = 'mav.context.ObjectRegistry';
const ACCESS_LOG = 'mav.context.ObjectAccessLog';

/** TTL da URL assinada — o knob sai de `srv/service.js` para a sede única. */
const presignedTtlSeconds = () => readPositiveIntEnv('PRESIGNED_TTL_SECONDS', 300);

/**
 * @param req            a requisição (tenant, user, `on('done')`, `reject`)
 * @param object         a linha do `ObjectRegistry` já resolvida pelo chamador
 * @param ttlSeconds     TTL da URL
 * @param naoDisponivel  (status) → erro tipado 404 do chamador
 * @param expirado       (expiresAt) → erro tipado 410 do chamador
 */
async function signArtifact(req, { object, ttlSeconds, naoDisponivel, expirado }, deps = defaultDeps) {
  // … as linhas 3151-3232 de service.js, com `ObjectRegistry`/`ObjectAccessLog`
  // trocados por REGISTRY/ACCESS_LOG via `deps.cds.ql`, o UPDATE em `done` por
  // `deps.cds.tx({ tenant: req.tenant, user: req.user }, (tx) => tx.run(UPDATE(REGISTRY)…))`,
  // o INSERT da trilha por `deps.cds.tx(req).run(INSERT.into(ACCESS_LOG).entries({…}))`,
  // `artifactNotAvailable(...)` por `req.reject(naoDisponivel(status))` e
  // `artifactExpired(...)` por `req.reject(expirado(object.expiresAt))`.
}

const defaultDeps = { storage, cds, logger: LOG };
module.exports = { signArtifact, presignedTtlSeconds };
```

O leitor é o estrito, `readPositiveIntEnv` (`srv/lib/destinations.js:502`; `srv/service.js:343` o importa sob o apelido `positiveIntEnv`) — o registro de parâmetros exige leitor estrito (`scripts/check-env-params.js:38`).

### 4.3 `srv/service.js` — `getDownloadUrl` passa a chamar a sede

```js
// ANTES (srv/service.js:3151-3232) — da guarda PENDING ao return
    if (object.status === 'PENDING') { … }
    …
    return { url, expiresIn: ttlSeconds, artifactType: object.artifactType, part: object.part, sizeBytes: object.sizeBytes ?? null };
// DEPOIS
    return signArtifact(req, {
      object,
      ttlSeconds: presignedTtlSeconds(),
      naoDisponivel: (status) => artifactNotAvailable(extraction, artifactType, status),
      expirado: (expiresAt) => artifactExpired(extraction, artifactType, expiresAt),
    });
```

A constante local `presignedTtlSeconds` (`:352`) sai; o import `const { signArtifact, presignedTtlSeconds } = require('./lib/extract/download');` entra ao lado de `const storage = require('./lib/tenant-storage');` (`:202`). As guardas até `if (!object) return req.reject(artifactNotAvailable(extraction, artifactType, head.status));` (`:3121-3150`) ficam onde estão: elas falam de `head` e de `extraction`.

### 4.4 `srv/ai-service.js` — visibilidade, pedido e download

Imports (`:95-110`): `enqueue` de `./lib/job-queue` (ao lado de `affectedRows`), `signArtifact` e `presignedTtlSeconds` de `./lib/extract/download`, `fieldInvalidValue` e `quotaExceeded` de `./lib/errors`, os cinco `aiReport*`, e `resolveScopeNames` já está importado (`:79`). Constantes, ao lado de `ENT_TRACES` (`:145`):

```js
const ENT_REPORTS = 'mav.context.AiReports';
const ENT_REGISTRY = 'mav.context.ObjectRegistry';
/** Formato pedido → tipo de artefato do ledger (os dois valores fechados do contrato). */
const REPORT_ARTIFACTS = Object.freeze({ XLSX: 'REPORT_XLSX', CSV: 'REPORT_CSV' });
/** Quota diária de relatórios (dia UTC) — PLAN §4.11. */
const maxReportRunsPerDay = () => readPositiveIntEnv('AI_REPORT_MAX_RUNS_PER_DAY', 10);
```

Ao lado dos três `before READ` (`:816-836`): `this.before('READ', 'AiReports', (req) => { req.query.where({ requestedBy: idDe(req) }); });` — com o comentário de que a lista é do dono para **todo** papel, e que o auditor só ganha o download (abaixo).

Depois do handler de `composeNarrative` (`:1554-1581`):

```js
  // ══ requestReport (IA-F2b) ════════════════════════════════════════════════
  //
  // Molde: `requestExtraction` (srv/service.js:3027-3110). As recusas vêm ANTES
  // de qualquer efeito e na ordem do custo: formato, janela, escopo, quota. O
  // histórico e o job nascem na MESMA transação — job sem relatório seria
  // trabalho que ninguém explica; relatório sem job ficaria QUEUED para sempre.
  // O kill-switch da capacidade barra também o CSV, que não chama o modelo: o
  // relatório é CANAL da capacidade (ficha, "Segundo plano"), e desligada ela
  // não serve nada que leve o nome dela.
  this.on('requestReport', async (req) => {
    if (capacidadeDesligada('NARRATIVA_DE_EVIDENCIA')) return req.reject(asError(aiCapabilityDisabled('NARRATIVA_DE_EVIDENCIA')));
    const bruto = req.data.format;
    const formato = String(bruto ?? '').trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(REPORT_ARTIFACTS, formato)) {
      return req.reject(asError(aiReportFormatInvalid(String(bruto ?? ''))));
    }
    const period = req.data.period || {};
    const dias = diasDaJanela(period);
    if (dias == null || dias > SPEC_MAX_DAYS) {
      return req.reject(asError(aiNarrativePeriodInvalid(period.windowFrom ?? null, period.windowTo ?? null, SPEC_MAX_DAYS)));
    }
    const escopo = escopoNormalizado(req.data.scope);
    const { missing } = await resolveScopeNames(cds.tx(req), cds, escopo);
    if (missing.length) return req.reject(asError(aiScopeNotFound(missing[0], String(escopo[missing[0]]))));

    // 429: teto DIÁRIO, contado no dia UTC sobre os relatórios que custaram ou vão
    // custar — FAILED não conta (R7 do PLAN: job morto não come a quota de ninguém).
    const cap = maxReportRunsPerDay();
    const inicioDoDia = new Date();
    inicioDoDia.setUTCHours(0, 0, 0, 0);
    const doDia = await SELECT.from(ENT_REPORTS).columns('ID')
      .where({ createdAt: { '>=': inicioDoDia.toISOString() }, status: { in: ['QUEUED', 'RUNNING', 'COMPLETED'] } })
      .limit(cap);
    if (doDia.length >= cap) return req.reject(asError(quotaExceeded('reportRuns', cap)));

    // ID gerado AQUI: o payload do job precisa dele (molde de requestExtraction).
    const ID = cds.utils.uuid();
    await INSERT.into(ENT_REPORTS).entries({
      ID,
      system_ID: escopo.system ?? null, source_ID: escopo.source ?? null, matrix_ID: escopo.matrix ?? null,
      windowFrom: new Date(period.windowFrom).toISOString(), windowTo: new Date(period.windowTo).toISOString(),
      format: formato, locale: resolveLocale(req.locale), status: 'QUEUED', requestedBy: idDe(req),
      rowCount: 0, parts: 0,
    });
    await enqueue(cds.tx(req), {
      kind: 'REPORT', source: escopo.source ?? null, matrix: escopo.matrix ?? null,
      payload: JSON.stringify({ report: ID }),
    });
    LOG.info('relatório', ID, formato, 'enfileirado por', idDe(req));
    return await SELECT.one.from(AiReportsProj).where({ ID });
  });

  // ══ getReportDownloadUrl (IA-F2b) ═════════════════════════════════════════
  //
  // Dono ou auditor (Admin/TenantAdmin); só relatório COMPLETED; o objeto é
  // resolvido NO LEDGER por (report, tipo, part 1) — a chave nunca vem do cliente
  // (ADR-0008 d.3). A ordem das guardas de emissão é a de `download.js`.
  this.on('getReportDownloadUrl', async (req) => {
    const { report, artifactType } = req.data;
    if (!report) return req.reject(fieldRequired('report'));
    if (!artifactType) return req.reject(fieldRequired('artifactType'));
    const row = await SELECT.one.from(ENT_REPORTS).columns('ID', 'status', 'format', 'requestedBy').where({ ID: report });
    if (!row) return req.reject(asError(aiReportNotFound(String(report))));
    if (row.requestedBy !== idDe(req) && !podeAuditar(req)) return req.reject(asError(aiReportForbidden(String(report))));
    const esperado = REPORT_ARTIFACTS[row.format];
    if (artifactType !== esperado) return req.reject(fieldInvalidValue('artifactType', artifactType, [esperado]));
    if (row.status !== 'COMPLETED') return req.reject(asError(aiReportNotReady(String(report), artifactType, row.status)));
    const object = await SELECT.one.from(ENT_REGISTRY).where({ report_ID: report, artifactType, part: 1 });
    if (!object) return req.reject(asError(aiReportNotReady(String(report), artifactType, row.status)));
    return signArtifact(req, {
      object,
      ttlSeconds: presignedTtlSeconds(),
      naoDisponivel: (status) => asError(aiReportNotReady(String(report), artifactType, status)),
      expirado: (expiresAt) => asError(aiReportExpired(String(report), artifactType, expiresAt)),
    });
  });
```

`AiReportsProj` é a entidade do serviço: `const { AiReports: AiReportsProj } = this.entities;` no topo da função de implementação (ler como `srv/service.js:414` faz com `this.entities`). `fieldRequired` e `asError` já estão importados (`:106`).

### Validação da Etapa 4

**Estática:**

- [ ] `npx cds compile srv/ai-service.cds` sem erro; `grep -c "^  @(requires: \['AI.Read'\])" srv/ai-service.cds` → 10; hoje são 8 (`:68, :123, :138, :228, :266, :277, :308, :310`) e as duas novas são as de `requestReport` e `getReportDownloadUrl` — o padrão ancorado deixa de fora os dois JSDoc (`:17`, `:322`) e a anotação do serviço (`:28`); `grep -c "^  action requestReport(" srv/ai-service.cds` → 1; `grep -c "^  action getReportDownloadUrl(" srv/ai-service.cds` → 1; `grep -c "^  entity AiReports as projection on db.AiReports {" srv/ai-service.cds` → 1
- [ ] `grep -c "^async function signArtifact" srv/lib/extract/download.js` → 1; `grep -c "signArtifact(req, {" srv/service.js` → 1; `grep -c "signArtifact(req, {" srv/ai-service.js` → 1; `grep -n "^const presignedTtlSeconds" srv/service.js` → sem saída; `grep -c "^const presignedTtlSeconds" srv/lib/extract/download.js` → 1
- [ ] `grep -c "  this.on('requestReport', async (req) => {" srv/ai-service.js` → 1; `grep -c "  this.on('getReportDownloadUrl', async (req) => {" srv/ai-service.js` → 1; `grep -c "  this.before('READ', 'AiReports', (req) => {" srv/ai-service.js` → 1; `grep -c "quotaExceeded('reportRuns', cap)" srv/ai-service.js` → 1; `grep -c "kind: 'REPORT'" srv/ai-service.js` → 1
- [ ] `node --check srv/ai-service.js srv/service.js srv/lib/extract/download.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/integration/test-extraction-pipeline.js` → `OK — 26 caso(s)` (os quatro casos de `getDownloadUrl` — URL do registro + trilha, 404 sem trilha, 410 + janitor — passam pela sede nova sem mudar expectativa: é a prova de que a ordem das guardas não mudou)
- [ ] `node test/integration/test-ai-narrative-surface.js` → o mesmo resultado da baseline (a narrativa pela action segue igual)

**Após concluir:** documentar findings.

---

## ETAPA 5 — O relatório: workbook, CSV, executor `REPORT`, registro e janitor (Complexidade: Alta)

**Arquivos:** `srv/lib/report/workbook.js` (NOVO), `srv/lib/extract/csv.js` (NOVO), `srv/lib/report/executor.js` (NOVO), `srv/connectors/index.js`, `srv/lib/extract/janitor.js`

### 5.1 `srv/lib/report/workbook.js` — cinco abas sobre um `WorkbookWriter`

Mesmo `ExcelJS.stream.xlsx.WorkbookWriter` de `excel.js:102-106` (`useStyles: true, useSharedStrings: false`), a mesma captura de falha do destino (`:96-100`) e o mesmo `commit()` (`:134-139`); `cellValue`, `HEADER_FONT`, `HEADER_FILL` e `DEFAULT_WIDTH` importados de `excel.js`. Contrato:

```js
/** Nomes e ORDEM das abas — contrato do artefato (PLAN §3.6). */
const SHEETS = Object.freeze(['Resumo', 'Achados', 'Séries', 'Fontes', 'Sobre esta geração']);
/**
 * @returns {{ sheet(name, headers, widths?) : { addRow(values: any[]): void }, commit(): Promise<void>, _stats(): { sheets: string[], rows: number } }}
 * `sheet` só aceita nome de SHEETS e cada nome UMA vez, na ordem — abrir fora da
 * ordem lança: a ordem das abas é o que o auditor reconhece.
 */
function createReportWorkbook(outStream) { … }
module.exports = { SHEETS, createReportWorkbook };
```

Cada `addRow` faz `row.commit()`; os `views` e `columns` são definidos antes da primeira linha (restrição 3 de `excel.js:22-24`).

### 5.2 `srv/lib/extract/csv.js` — RFC 4180 com BOM e backpressure

```js
/**
 * createCsvWriter(outStream, { headers }) → { addRow(values): Promise<void>, commit(): Promise<void>, _stats(): { rows, drains } }
 * BOM UTF-8 uma vez, antes do header; `\r\n`; campo com `"`, `,`, `\r` ou `\n`
 * entre aspas, aspas dobradas; `null`/`undefined` → vazio (nunca "null"). Backpressure
 * como ndjson.js:70-78: `write` devolvendo false espera `drain` em corrida com
 * `error`. `commit` encerra o stream e espera `finish`.
 */
```

### 5.3 `srv/lib/report/executor.js` — NOVO

```js
'use strict';
/**
 * executor.js — o kind REPORT (IA-F2b, PLAN §3.6 e §4.9): materializa UM AiReports.
 *
 * Ordem, que é o desenho (molde: exporter.js:578-671):
 *   0. payload → relatório; COMPLETED → nada a fazer (nada sobrescreve nada)
 *   1. RUNNING antes do primeiro byte
 *   2. a EVIDÊNCIA, uma vez (narrative.evidenciaDoRecorte) — a mesma que vai à
 *      narrativa e às abas; escopo inexistente → erro tipado, sem geração
 *   3. XLSX: composeNarrative(FULL) com a evidência pronta e a identidade de quem
 *      pediu — o trace é dele; CSV: nenhuma geração
 *   4. a série diária: segundo recorte do executor determinístico, no mesmo instante
 *   5. registry-first (openPart) → abas/linhas → close (markStored)
 *   6. COMPLETED com `status != 'COMPLETED'` no predicado; `usage` só deste run
 *   7. falha: RUNNING+error com tentativa restante, FAILED na terminal; o objeto em
 *      voo é abortado e a linha PENDING fica para o janitor
 */
const storage = require('../tenant-storage');
const exporter = require('../extract/exporter');
const narrative = require('../ai/narrative');
const { validateSpec, DEFAULT_SPEC, SPEC_MAX_DAYS } = require('../ai/analysis-planner');
const { buildScopedContext, executedPlan } = require('../ai/context-builder-scoped');
const { createReportWorkbook, SHEETS } = require('./workbook');
const { createCsvWriter } = require('../extract/csv');
const { affectedRows } = require('../job-queue');
const { asError, entityNotFoundById, aiScopeNotFound, msg } = require('../errors');

const cds = require('@sap/cds');
const LOG = cds.log('report');
const REPORTS = 'mav.context.AiReports';
const TRACES = 'mav.context.AiTraces';
const DIA_MS = 86_400_000;
const FORMATOS = Object.freeze({
  XLSX: Object.freeze({ artifactType: 'REPORT_XLSX', ext: 'xlsx', contentType: exporter.XLSX_CONTENT_TYPE }),
  CSV:  Object.freeze({ artifactType: 'REPORT_CSV',  ext: 'csv',  contentType: 'text/csv; charset=utf-8' }),
});
const iso = (v) => (v instanceof Date ? v : new Date(v)).toISOString();

/** `{system, source, matrix}` só com as chaves preenchidas — como `escopoNormalizado` do serviço. */
function escopoDe(row) {
  const out = {};
  if (row.system_ID) out.system = String(row.system_ID);
  if (row.source_ID) out.source = String(row.source_ID);
  if (row.matrix_ID) out.matrix = String(row.matrix_ID);
  return out;
}

/**
 * A série diária: o mesmo recorte, agrupado por dia, no MESMO instante da evidência.
 * O executor devolve só os ÚLTIMOS `MAX_DAY_BUCKETS` dias (14 — context-builder-scoped.js:115):
 * numa janela de 30 ou 90 dias a aba `Séries` cobre o fim dela, e a aba `Sobre` declara isso.
 */
async function serieDiaria(deps, { tenant, scope, dias, nowMs }) {
  return deps.cds.tx({ tenant }, async (db) => {
    const { applied } = await validateSpec(
      { ...DEFAULT_SPEC, period: { days: dias }, groupBy: ['day'], comparisonPeriod: true },
      { scope, maxDays: SPEC_MAX_DAYS },
    );
    const montado = await buildScopedContext(db, deps.cds, { scope, spec: applied, nowMs });
    return (montado.context.aggregates.byDay && montado.context.aggregates.byDay.buckets) || [];
  });
}

/** Achados: por balde de criticidade (ordem do contexto), uma linha por regra do byRule e a linha do total do balde. */
function linhasDeAchados(contexto) {
  const dim = ((contexto.aggregates || {}).byDimension || []).find((d) => d && d.dimension === 'criticality');
  const linhas = [];
  for (const b of (dim && dim.buckets) || []) {
    for (const r of b.byRule || []) linhas.push([b.label || b.key, r.name || r.ruleId, r.count]);
    linhas.push([b.label || b.key, '(total do nível)', b.count]);
  }
  return linhas;
}

async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, tenant, logger = LOG, signal } = ctx;
  const { SELECT, UPDATE } = deps.cds.ql;
  let payload;
  try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }
  const reportId = payload.report;
  if (!reportId) throw new Error('[report] payload sem `report` — o job não sabe o que materializar');

  const row = await db.run(SELECT.one.from(REPORTS).where({ ID: reportId }));
  if (!row) throw asError(entityNotFoundById('AiReport', reportId));
  if (row.status === 'COMPLETED') { logger.info?.(`[report] ${reportId} já COMPLETED — nada a fazer`); return; }
  if (!tenant) throw new Error('[report] ctx.tenant ausente — prefixo de tenant é obrigatório (ADR-0008)');
  const formato = FORMATOS[row.format];
  if (!formato) throw new Error(`[report] formato desconhecido: ${row.format}`);
  const prefix = deps.storage.tenantPrefix(tenant);
  const nowMs = Date.now();

  await db.run(UPDATE(REPORTS).set({ status: 'RUNNING', error: null, modifiedAt: iso(nowMs) }).where({ ID: reportId }));

  let part = null;
  try {
    const scope = escopoDe(row);
    const period = { windowFrom: iso(row.windowFrom), windowTo: iso(row.windowTo) };
    const evidencia = await deps.evidenciaDoRecorte({ tenant, scope, period, cds: deps.cds, nowMs });
    if (evidencia.ausente) throw asError(aiScopeNotFound(evidencia.ausente, String(scope[evidencia.ausente])));
    const contexto = evidencia.contexto;

    let narrativa = null;
    let traceRow = null;
    if (row.format === 'XLSX') {
      narrativa = await deps.composeNarrative({
        tenant, scope, period, depth: 'FULL', locale: row.locale, userId: row.requestedBy,
        cds: deps.cds, nowMs, evidencia, logger,
      });
      traceRow = await db.run(SELECT.one.from(TRACES).columns('promptId', 'promptVersion', 'model', 'contextHash').where({ ID: narrativa.traceId }));
    }
    if (signal && signal.aborted) throw new Error('[report] abortado pelo worker antes do upload');
    const serie = await serieDiaria(deps, { tenant, scope, dias: evidencia.dias, nowMs });

    const expiresAt = iso(nowMs + deps.evidenceRetentionDays() * DIA_MS);
    const objectKey = exporter.reportKey(prefix, reportId, formato.ext);
    let rowCount = 0;
    part = await deps.openPart(db, deps.cds, { storage: deps.storage }, {
      reportId, artifactType: formato.artifactType, part: 1, objectKey, expiresAt, contentType: formato.contentType,
      makeWriter: (stream) => (row.format === 'XLSX' ? deps.createReportWorkbook(stream) : deps.createCsvWriter(stream, { headers: ['tabela', 'criticidade', 'regra', 'achados', 'dia'] })),
      logger,
    });

    const achados = linhasDeAchados(contexto);
    if (row.format === 'XLSX') {
      const wb = part.writer;
      const resumo = wb.sheet(SHEETS[0], ['Seção', 'Texto'], [28, 120]);
      if (narrativa.outcome === 'OK') {
        resumo.addRow(['Resumo executivo', narrativa.summary]);
        for (const s of JSON.parse(narrativa.sections || '[]')) resumo.addRow([s.title, s.text]);
      } else {
        resumo.addRow(['Narrativa', narrativa.message]);   // FILTERED/UNREADABLE: a frase do desfecho, sem resumo (PLAN §3.4-f)
      }
      const abaAchados = wb.sheet(SHEETS[1], ['Criticidade', 'Regra', 'Achados']);
      for (const l of achados) { abaAchados.addRow(l); rowCount += 1; }
      const abaSerie = wb.sheet(SHEETS[2], ['Dia', 'Achados']);
      for (const b of serie) { abaSerie.addRow([b.day, b.count]); rowCount += 1; }
      const fontes = wb.sheet(SHEETS[3], ['Tipo', 'Id', 'Referência', 'Trecho', 'Fonte'], [12, 44, 32, 100, 60]);
      const marcas = JSON.parse(narrativa.anchors || '{}');
      for (const a of marcas.anchorIds || []) fontes.addRow(['evidência', a, '', '', '']);
      for (const c of JSON.parse(narrativa.citations || '[]')) fontes.addRow(['norma', c.id, c.ref, c.excerpt, c.sourceUrl]);
      const sobre = wb.sheet(SHEETS[4], ['Campo', 'Valor'], [28, 100]);
      for (const [k, v] of [
        ['Relatório', reportId], ['Recorte', JSON.stringify(evidencia.nomes || scope)],
        ['Janela pedida', `${period.windowFrom} → ${period.windowTo}`], ['Evidência em (asOf)', evidencia.asOf], ['Idioma', row.locale],
        ['Narrativa — desfecho', narrativa.outcome], ['Narrativa — trace', narrativa.traceId],
        ['Narrativa — prompt', traceRow ? `${traceRow.promptId}@${traceRow.promptVersion}` : null], ['Narrativa — modelo', narrativa.model],
        ['Narrativa — hash do contexto', traceRow ? traceRow.contextHash : null], ['Acervo regulatório', narrativa.libraryVersion],
        ['Série diária', `últimos ${serie.length} dia(s) da janela (teto do executor: 14)`],
        ['Acervo disponível (grounded)', narrativa.grounded], ['Citações conferidas', narrativa.citationsVerified],
        ['Números conferidos (figuresVerified)', narrativa.figuresVerified], ['Veio do cache', narrativa.cached],
        ['Aviso', msg('ai_report_notice_about', {}, row.locale)],
      ]) sobre.addRow([k, v]);
    } else {
      for (const [crit, regra, n] of achados) { await part.writer.addRow(['achados', crit, regra, n, '']); rowCount += 1; }
      for (const b of serie) { await part.writer.addRow(['series', '', '', b.count, b.day]); rowCount += 1; }
    }
    if (signal && signal.aborted) throw new Error('[report] abortado pelo worker antes do fecho');
    const { sizeBytes, sha256 } = await part.close();

    // `spec` é o trio que reproduz o relatório (PLAN §2): o plano APLICADO + asOf +
    // contextHash — no XLSX, o mesmo `plan` do trace da narrativa; no CSV, o plano
    // executado da evidência com o instante dela.
    const spec = narrativa ? narrativa.plan : JSON.stringify({ ...(executedPlan(contexto) || {}), asOf: evidencia.asOf });
    const res = await db.run(UPDATE(REPORTS).set({
      status: 'COMPLETED', rowCount, parts: 1, trace_ID: narrativa ? narrativa.traceId : null, spec, error: null, modifiedAt: iso(Date.now()),
    }).where({ ID: reportId, status: { '!=': 'COMPLETED' } }));
    if (affectedRows(res, logger) !== 1) {
      logger.warn?.(`[report] ${reportId} já estava COMPLETED no fecho — execução concorrente/abandonada; consumo NÃO recontado`);
      return;
    }
    logger.info?.(`[report] ${reportId} COMPLETED format=${row.format} rows=${rowCount} bytes=${sizeBytes} sha256=${sha256.slice(0, 12)}`);
    return { usage: { storageBytes: sizeBytes } };
  } catch (e) {
    if (part) { try { await part.destroy(); } catch (de) { logger.warn?.(`[report] aborto de ${part.objectKey}: ${de.message}`); } }
    const terminal = Number(job.attempts) >= Number(job.maxAttempts);
    await db.run(UPDATE(REPORTS).set({
      status: terminal ? 'FAILED' : 'RUNNING', error: String(e.message || e).slice(0, 1000), modifiedAt: iso(Date.now()),
    }).where({ ID: reportId, status: { in: ['QUEUED', 'RUNNING'] } }));
    throw e;
  }
}

const defaultDeps = {
  cds, storage,
  openPart: exporter.openPart, evidenceRetentionDays: exporter.evidenceRetentionDays,
  evidenciaDoRecorte: narrative.evidenciaDoRecorte, composeNarrative: narrative.composeNarrative,
  createReportWorkbook, createCsvWriter,
};
module.exports = { executor, defaultDeps, FORMATOS, linhasDeAchados, escopoDe };
```

Erro tipado da narrativa (teto mensal, capacidade desligada, falha de transporte) **sobe** como qualquer erro: o worker decide retry × terminal, e a linha `FAILED` da narrativa fica no trace dela, fora do cache. `FILTERED`/`UNREADABLE` não são erro: o relatório fecha com a frase do desfecho na aba `Resumo` e o `trace_ID` preenchido.

### 5.4 `srv/connectors/index.js` — o registro

`const report = require('../lib/report/executor');` ao lado de `exporter` (`:23`), e depois da linha do `EXPORT` (`:55`): `// IA-F2b — materializa o relatório de um AiReports; o payload carrega o ID, a fila continua genérica.` + `executors.register('REPORT', (job, ctx) => report.executor(job, ctx));`.

### 5.5 `srv/lib/extract/janitor.js` — o terceiro produtor nas varreduras (b), (c) e (d)

- Import: `const { extractionIdFromKey, reportIdFromKey } = require('./exporter');` (`:59`); `const REPORTS = 'mav.context.AiReports';` ao lado de `EXTRACTIONS` (`:66`).
- `liveReports(db, cds, nowMs)` ao lado de `liveExtractions` (`:90-105`): o mesmo laço sobre `Jobs` com `kind: 'REPORT'`, coletando `payload.report`. No `sweep`, um cache ao lado de `live` (`:189`): `const liveRep = async () => (liveRepCache ??= await liveReports(db, cds, now));`.
- (b) (`:214-240`): o SELECT de `pending` ganha a coluna `report_ID`; a liveness vira `row.extraction_ID ? alive.has(row.extraction_ID) : row.report_ID ? (await liveRep()).has(row.report_ID) : archiveAlive.has(…)` — ler o laço antes: o `await` dentro do `for` pede o `Set` resolvido antes do laço (`const repAlive = pending.some((r) => r.report_ID) ? await liveRep() : new Set();`).
- (d) (`:247-270`): depois do bloco das extrações, o mesmo bloco para `REPORTS` — `status in QUEUED|RUNNING`, não vivo em `liveRep()`, mais velho que o grace → `FAILED` com `error: 'job REPORT terminou sem fechar o relatório (reaper/crash) — reconciliado pelo storage-janitor'`, predicado repetindo o status. Sem isto o relatório preso conta na quota diária para sempre (R7).
- (c) (`:297-309`): depois de `extractionIdFromKey`, `const reportId = extractionId ? null : reportIdFromKey(object.key);` — com `reportId`, a dona é `AiReports` (`SELECT.one … columns('ID','createdAt','modifiedAt')`), a vida vem de `liveRep()` e o grace conta do último toque dela; chave fora dos **dois** layouts continua só avisada.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "^function createReportWorkbook" srv/lib/report/workbook.js` → 1; `grep -c "^const SHEETS" srv/lib/report/workbook.js` → 1; `grep -c "^function createCsvWriter" srv/lib/extract/csv.js` → 1; `grep -c "^async function executor" srv/lib/report/executor.js` → 1; `grep -c "deps.evidenciaDoRecorte(" srv/lib/report/executor.js` → 1; `grep -c "deps.composeNarrative(" srv/lib/report/executor.js` → 1; `grep -c "status: { '!=': 'COMPLETED' }" srv/lib/report/executor.js` → 1; `grep -c "const spec = narrativa ? narrativa.plan" srv/lib/report/executor.js` → 1 (a coluna `spec` tem escritor — cap-backend §4 r.6)
- [ ] `grep -c "executors.register('REPORT'" srv/connectors/index.js` → 1; `grep -c "executors.register(" srv/connectors/index.js` → 7
- [ ] `grep -c "^async function liveReports" srv/lib/extract/janitor.js` → 1; `grep -c "kind: 'REPORT'" srv/lib/extract/janitor.js` → 1; `grep -c "reportIdFromKey(object.key)" srv/lib/extract/janitor.js` → 1; `grep -c "job REPORT terminou sem fechar o relatório" srv/lib/extract/janitor.js` → 1
- [ ] `node --check srv/lib/report/workbook.js srv/lib/extract/csv.js srv/lib/report/executor.js srv/connectors/index.js srv/lib/extract/janitor.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-credit.js` → `OK — 14 caso(s)` (TC-CRD-10: kinds registrados ≡ tarifa, agora com `REPORT`)
- [ ] `node test/integration/test-extraction-pipeline.js` → `OK — 26 caso(s)` (o janitor da extração não mudou de comportamento: TC-CTX-15 (a)-(d) verdes)

**Após concluir:** documentar findings.

---

## ETAPA 6 — Baterias TC-IAR e prova por mutação (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-relatorio.js` (NOVO), `test/integration/test-ai-report-surface.js` (NOVO)

### 6.1 `test/lib/test-ia-relatorio.js` — Node puro, sem CAP

Dublês: o `fakeDb`/`cdsCom` de `test/lib/test-ia-narrativa.js:139-178` (estendido para guardar `AiReports` e `ObjectRegistry` e responder aos `UPDATE`/`SELECT.one` por `ID`), o `memStorage` de `test/lib/test-archive.js:60-87` (com `putStream` que **registra a ordem**: a linha `PENDING` do registro tem de existir no `fakeDb` quando o upload começa — é isso que discrimina `M-IAR-1`), o transporte do modelo por `orchestration._setHttp` (contador de chamadas) e `exceljs` para reler o buffer. Casos, com os IDs do PLAN §5.1:

| Caso | O que prova |
|---|---|
| TC-IAR-3 | registry-first e fecho: `PENDING` antes do 1º byte; `STORED` com `sizeBytes` = bytes recebidos e `sha256` = hash deles; `AiReports COMPLETED` com `rowCount` e `parts: 1`; `usage.storageBytes`; reexecução do job COMPLETED não toca nada |
| TC-IAR-4 | workbook: as cinco abas na ordem de `SHEETS`; `Fontes` com id/ref/excerpt do acervo; `Sobre esta geração` com `traceId`, `prompt@versão`, modelo, versão do acervo e os quatro vereditos; narrativa `FILTERED` → aba `Resumo` com a frase do desfecho |
| TC-IAR-5 | CSV: começa com BOM; `\r\n`; campo com vírgula e aspas escapado (RFC 4180); `Achados` e `Séries` no mesmo arquivo; `AiReports.trace_ID` nulo |
| TC-IAR-6 | `putStream` rejeita: com tentativa restante `RUNNING` + `error`; na terminal `FAILED`; o objeto fica `PENDING`; fecho concorrente (linha já `COMPLETED`) não re-fecha nem declara `usage` |
| TC-IAR-12 | evidência partilhada: `composeNarrative` recebe o **mesmo objeto** que `evidenciaDoRecorte` devolveu (igualdade de referência no dublê), e o `contextHash` do trace é o mesmo com e sem a evidência passada |
| TC-IAR-13 | janitor (c): chave `t_<hash>/reports/<id>/report.xlsx` sem registro — relatório jovem preservada; velho removida; sem dona removida; chave fora dos dois layouts avisada e preservada |
| TC-IAR-14 | CSV sem geração: zero chamadas ao transporte; `trace_ID` nulo; `COMPLETED` |

### 6.2 `test/integration/test-ai-report-surface.js` — contra o serviço real (`cds.test`, SQLite)

Bucket dublado por `storage._setClient` como em `test-extraction-pipeline.js:277`; transporte do modelo por `_setHttp` como em `test-ai-narrative-surface.js`. Dois usuários `AI.Read` e um `Admin`.

| Caso | O que prova |
|---|---|
| TC-IAR-1 | `requestReport` → `AiReports QUEUED` e `Jobs` `kind REPORT` com `payload.report`, na **mesma** transação: um `after('requestReport')` registrado pelo teste que lança faz os dois sumirem (é o que discrimina `M-IAR-3`); formato inválido → 400 `ai_report_format_invalid`; janela de 120 dias → 400 `ai_narrative_period_invalid`; escopo inexistente → 404 `ai_scope_not_found`, nada gravado |
| TC-IAR-2 | `AI_REPORT_MAX_RUNS_PER_DAY=1`: 2º pedido → 429 `quota_exceeded` com `reportRuns`, nada gravado; relatório `FAILED` do dia não conta |
| TC-IAR-7 | download: `RUNNING` → 404 `ai_report_not_ready`; `COMPLETED` + `STORED` → URL + 1 `ObjectAccessLog`; objeto com prefixo alheio (linha corrompida no teste) → 404 `ai_report_not_ready`, sem trilha; vencido → 410 `ai_report_expired`; `artifactType` que não é o do formato → 400 `field_invalid_value`; outro usuário → 403 `ai_report_forbidden`; `Admin` → 200 |
| TC-IAR-8 | `GET /ai/AiReports`: cada dono vê os seus; `Admin` vê só os seus |
| TC-IAR-9 | janitor (d): `AiReports RUNNING` sem job vivo e além do grace → `FAILED` com motivo; o `PENDING` dele reconciliado |
| TC-IAR-10 | `getDownloadUrl` da extração: a suíte `test-extraction-pipeline.js` verde, sem mudança — referência, não caso novo |
| TC-IAR-11 | retenção e integridade: `test-retention-coverage.js` e `test-referential-map.js` verdes — referência |
| TC-IAN-13 | isolamento: o `objectKey` do relatório começa por `tenantPrefix(tenant)`; o download por outro tenant não acha o relatório |

O executor roda no teste como em `test-extraction-pipeline.js:377`: `report.executor(job, { db, tenant, logger }, overrides)` sobre o job que `requestReport` enfileirou.

### 6.3 Mutações (reverter após cada; conferir o hash do arquivo — a entrega ainda não está commitada, `git diff` não serve)

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-IAR-1 | `executor.js`: chamar `putStream` antes de `beginObject` (trocar `openPart` por upload direto seguido do registro) | `TC-IAR-3` |
| M-IAR-2 | `download.js`: remover a guarda de posse pelo prefixo | `TC-IAR-7` |
| M-IAR-3 | `ai-service.js`: `enqueue` em `cds.tx({ tenant: req.tenant })` separada da do pedido | `TC-IAR-1` |
| M-IAR-4 | `executor.js`: chamar `composeNarrative` também no CSV | `TC-IAR-14` |
| M-IAR-5 | `executor.js`: não passar `evidencia` a `composeNarrative` (a narrativa remonta a sua) | `TC-IAR-12` |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-IAR-" test/lib/test-ia-relatorio.js` → 7; são as linhas de abertura dos casos 3, 4, 5, 6, 12, 13, 14, e nenhum comentário do arquivo leva o prefixo (`grep -c` conta linhas, não casos); `grep -c "TC-IAR-" test/integration/test-ai-report-surface.js` → 5; os casos 1, 2, 7, 8, 9 — `TC-IAR-10` e `TC-IAR-11` são referência na tabela 6.2 e **não entram** no arquivo, nem em comentário; `grep -c "TC-IAN-13" test/integration/test-ai-report-surface.js` → 1
- [ ] `node --check test/lib/test-ia-relatorio.js test/integration/test-ai-report-surface.js` sem erro

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-ia-relatorio.js` → `OK — 7 caso(s)`, exit 0
- [ ] `node test/integration/test-ai-report-surface.js` → `OK — 6 caso(s)` (TC-IAR-1, 2, 7, 8, 9 e TC-IAN-13), exit 0
- [ ] Cada mutação `M-IAR-1..5` produz `FAIL` do caso nomeado e exit 1; arquivo restaurado com o mesmo sha256 de antes (anotar os 5 pares mutação → caso na tabela de findings)

**Após concluir:** documentar findings.

---

## ETAPA 7 — Contrato, requests, OpenAPI, parâmetros, arquitetura, runbook e ficha (Complexidade: Média)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (gerado), `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/04_Extracao_e_Evidencia.md`, `docs/architecture/camada-de-ia.md`, `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, `docs/ai/INVENTARIO.md` (gerado), `docs/product/FICHA_TECNICA_IA.md` (gerado, se mudar)

> Doc de API e coleção de requests de endpoint **introduzido por este PROMPT** são etapa da mesma entrega (PROMPT_GUIDE §6.3), e o registro de parâmetros também (§6.2).

### 7.1 `docs/api/07_IA_Copiloto.md`

Antes de `## Dívida técnica e planos` (`:447`), a seção `## 14. Relatório gerado por agente — \`requestReport\`, \`getReportDownloadUrl\` e \`AiReports\``: o pedido (parâmetros, recusas em ordem, a quota), o ciclo de vida (`QUEUED → RUNNING → COMPLETED | FAILED`, janitor (d)), o artefato (as cinco abas — a `Séries` cobre os últimos 14 dias da janela, o teto do executor; o CSV só com tabelas; a chave; a retenção pelos artefatos de evidência), a entrega (dono ou auditor; só `COMPLETED`; posse; trilha; os códigos), a lista (do dono, para todo papel), e o que o relatório **declara** na aba `Sobre esta geração` sobre a narrativa que embute — com a frase de que a narrativa é a do snapshot vigente da capacidade e a sede da avaliação dela (PLAN §3.4-e). A subseção `### Planos futuros` (`:462-464`) sai: o seu único item é esta entrega.

### 7.2 `docs/api/requests/ia.http`

Depois do bloco `### 22.` (`:277-282`): `### 23. PEDIR um relatório XLSX do recorte`, `### 24. PEDIR o mesmo recorte em CSV`, `### 25. URL assinada do relatório (dono ou Admin/TenantAdmin)`, `### 26. Listar MEUS relatórios (AiReports, do dono)` — com os comentários no estilo dos blocos vizinhos (o que conferir na resposta).

### 7.3 OpenAPI, parâmetros, extração e arquitetura

- `npm run gen:openapi` → `docs/api/openapi/ai-assist.v1.json` com `/requestReport`, `/getReportDownloadUrl` e `/AiReports`.
- `docs/runtime/ENVIRONMENT_PARAMS.md`: a linha `AI_REPORT_MAX_RUNS_PER_DAY` | `10` | relatórios/dia | `srv/ai-service.js:<NN>` (a linha de `maxReportRunsPerDay`, medida ao gravar — `scripts/check-env-params.js:69` lê a âncora `arquivo.js:NN` e confere o leitor estrito) — quota diária por tenant, dia UTC, contada em `QUEUED/RUNNING/COMPLETED`; estourar devolve `quota_exceeded` (429) com `reportRuns` | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §14, depois de `AI_NARRATIVE_MAX_SECTIONS` (`:35`); e a âncora de `PRESIGNED_TTL_SECONDS` passa de `srv/service.js:352` para `srv/lib/extract/download.js:<NN>` (a linha de `presignedTtlSeconds`, medida ao gravar).
- `docs/api/04_Extracao_e_Evidencia.md:42`: a sede de `getDownloadUrl` passa a `srv/service.js` → `srv/lib/extract/download.js` (`signArtifact`, compartilhada com o relatório do `/ai`).
- `docs/architecture/camada-de-ia.md` §4.1 (`:132-142`): um parágrafo depois da tabela — o relatório da IA-F2b não é quarta superfície: é **consumidor** de `composeNarrative`, pelo executor `REPORT`, com a identidade de quem pediu e a evidência partilhada; e a linha `Gerações por chamada` (`:137`) passa a dizer os tetos do registry de hoje (`narrative.summary` 600, `narrative.full` 2400 — `srv/lib/ai/model-policy.js`), que a ficha já publica.
- `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, tabela de sintomas (`:13-14`): a linha `Relatório fica QUEUED/RUNNING | o job REPORT não rodou ou morreu por fora: `Jobs` com `kind = 'REPORT'` e o payload do relatório; o janitor (d) marca `FAILED` depois do grace | §… do runbook de evidência`.

### 7.4 `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` — o canal novo (sem snapshot novo)

Só o que o relatório acrescenta (Diretiva 9); as seções 4, 5 e 10 **não** mudam:

- `:10` → `**Segundo plano:** sim — o executor `REPORT` da fila única, com a identidade de quem pediu (`AiReports.requestedBy`); quota diária `AI_REPORT_MAX_RUNS_PER_DAY` (10); prazo de validade = o teto de runtime e as tentativas do job (`runtimeCapSeconds`, `maxAttempts`) e a retenção dos artefatos de evidência; desligamento por `AI_DISABLED_CAPABILITIES=NARRATIVA_DE_EVIDENCIA`, conferido pelo módulo antes de qualquer leitura (também para o executor)`.
- `:11` → `**Canais:** API `/ai` (`composeNarrative`, `requestReport`, `getReportDownloadUrl`, `AiReports`); o job `REPORT` da fila (o relatório que embute a narrativa); a tela é a IA-F2c`.
- §1, «O que não faz» (`:25`): o relatório grava o histórico `AiReports` e o artefato no Object Store do produto pelo trilho de evidência; nada no sistema conectado.
- §2, coluna «Identidade e escopo» de `narrative.full` (`:35`): «…; pelo executor `REPORT`, a identidade gravada em `AiReports.requestedBy`, no container do tenant».
- §7: T3 (`:102`) — o executor roda com a identidade de quem pediu, nunca com identidade técnica (TC-IAR-7, TC-IAR-8); T8 (`:107`) — quota diária de relatórios, teto de runtime e tentativas do job; T10 (`:109`) — `AI_DISABLED_CAPABILITIES` também para o executor (`assertCapacidadeLigada` no módulo).
- §8, `**Orçamento:**` (`:119`) — relatórios: `AI_REPORT_MAX_RUNS_PER_DAY` (10/dia) e `jobRuns/REPORT` com peso 5.
- `npm run gen:ai` (inventário) e, se a ficha técnica mudar, `npm run gen:factsheet`.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "^## 14\. Relatório gerado por agente" docs/api/07_IA_Copiloto.md` → 1; `grep -c "^## " docs/api/07_IA_Copiloto.md` → 15; `grep -n "^### Planos futuros" docs/api/07_IA_Copiloto.md` → sem saída
- [ ] `grep -c "^### " docs/api/requests/ia.http` → 28; `grep -c '"/requestReport"' docs/api/openapi/ai-assist.v1.json` → 1; `grep -c '"/getReportDownloadUrl"' docs/api/openapi/ai-assist.v1.json` → 1
- [ ] `grep -c "AI_REPORT_MAX_RUNS_PER_DAY" docs/runtime/ENVIRONMENT_PARAMS.md` → 1 (a linha do knob nomeia-o uma vez); `grep -c "srv/lib/extract/download.js" docs/runtime/ENVIRONMENT_PARAMS.md` → 1; `grep -c "srv/lib/extract/download.js" docs/api/04_Extracao_e_Evidencia.md` → 1
- [ ] `grep -c "^\*\*Segundo plano:\*\* sim" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 1; `grep -c "requestReport" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 1; `grep -c "AI_REPORT_MAX_RUNS_PER_DAY" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 2
- [ ] `npm run lint:ai` → exit 0; `node scripts/gen-openapi.js --check` → exit 0; `node scripts/check-env-params.js` → exit 0; `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação, contrato gerado e registros; nenhum caminho de código.

---

## ETAPA 8 — Validação consolidada e porta de runtime no DEV (Complexidade: Média)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

*Prova de máquina — o agente executa, em ciclo, e cola o output:*
- [ ] `node test/lib/test-ia-relatorio.js` → `OK — 7 caso(s)`; `node test/integration/test-ai-report-surface.js` → `OK — 6 caso(s)`
- [ ] `npm test` → `97 suíte(s): 93 pass, 0 fail, 4 skip` (as duas novas contadas; o aborto conhecido de `test-ai-conformidade.js` na saída se resolve repetindo a volta — anotar); `npm run test:evals` → sem regressão vs baseline; `npm run lint` → exit 0, a mesma contagem de avisos da ETAPA 0; `npm run lint:docs` → exit 0
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → OK — a guarda re-executa o **primeiro** `grep -c` de cada linha e só o esperado numérico puro (`DT-CTX-GUARDA-PROMPT-PRIMEIRO-GREP-01`); o executor re-executa os demais `grep -c` deste PROMPT à mão, contra a árvore transformada, e anota na tabela de findings quantos foram e se algum divergiu
- [ ] `git --no-optional-locks status --short` → só os arquivos desta entrega; `mbt build -p=cf` → `mbt exit=0` lido do arquivo pela hora (não da notificação); `cf deploy mta_archives/<arquivo>.mtar -f` → `Process finished.`; `cf app mav-ctx-srv` → `running`
- [ ] Cadeia §5.2 do PLAN, elos 4–8, pela sessão autenticada ([`/sessao-dev`](../../.claude/skills/sessao-dev/SKILL.md), com a credencial temporária de DEV na conversa) ou pela sonda no contêiner (`cf ssh`, `CDS_ENV=production NODE_ENV=production`): `POST /ai/requestReport {scope: {system}, period: 30 d, format: XLSX}` → `{status: 'QUEUED'}`; `SELECT kind, payload FROM mav_context_Jobs WHERE payload LIKE '%<reportId>%'` → `REPORT`; em ≤ 60 s o log `[report] <id> COMPLETED format=XLSX rows=N bytes=B`; `SELECT status, rowCount, trace_ID FROM mav_context_AiReports WHERE ID='<id>'` → `COMPLETED`, `N`, um trace; `SELECT status, sha256, sizeBytes, objectKey FROM mav_context_ObjectRegistry WHERE report_ID='<id>'` → `STORED`, chave sob `t_<hash>/reports/<id>/report.xlsx`; `POST /ai/getReportDownloadUrl {report, artifactType: 'REPORT_XLSX'}` → URL; `curl -o relatorio.xlsx "<url>"` → o arquivo com o `sha256` do registro; `node -e` com `exceljs` lendo o arquivo → as cinco abas na ordem, aba `Sobre esta geração` com `prompt narrative-compose@v3` e os vereditos; `SELECT COUNT(*) FROM mav_context_ObjectAccessLog WHERE registry_ID='<obj>'` → 1; o mesmo pedido em `CSV` → `COMPLETED` com `trace_ID` nulo; `GET /main/getCreditStatement` → linha `jobRuns` com dimensão `REPORT`; `SELECT calls, totalTokens FROM mav_context_AiConsumptionCounters WHERE operation='narrative.full'` → a geração do XLSX (ou zero chamadas novas, se a narrativa veio do cache — anotar qual)
- [ ] Credencial de DEV ausente na conversa → a cadeia roda pela sonda no contêiner; o que só a sessão autenticada prova (401/403 reais no `/ai`) entra na `DT-VALIDATION-RUNTIME-PENDING-IA-F2B-01` com comando e output esperado

*Juízo do operador — só o que é gosto; cada item diz onde olhar, o que tem de aparecer e o que era antes:*
- [ ] Abrir `relatorio.xlsx`: as cinco abas são legíveis e os cabeçalhos cabem; a aba `Resumo` traz a narrativa do snapshot vigente, com os defeitos que a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01` descreve (antes: não havia relatório); a aba `Sobre esta geração` basta para quem recebe o arquivo entender o que é
- [ ] Abrir `relatorio.csv` numa planilha: as colunas alinham e os acentos aparecem (BOM)

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT, o PLAN associado (que **fica** em `docs/work/`).

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ mta.yaml` → cada hit listado aqui com a frente dona (este repositório não tem `apps/` nem `tools/`).
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: consumido ou removido — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída (os exports novos de `exporter.js`, `excel.js` e `narrative.js` têm consumidor no executor, no workbook e nas suítes; `linhasDeAchados`/`escopoDe` são lidos pela bateria — se a guarda os acusar, comentar o export ou citar o leitor).

### 9.1 Dívidas resolvidas/descartadas por este PROMPT

Nenhuma DT pré-existente é fechada por esta entrega. Se a execução fechar alguma, segue o `/close-dt`: RESOLVIDA primeiro, remoção depois.

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Toda DT nascida na tabela `FINDINGS E DÍVIDA TÉCNICA` entra em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` (seção dedicada `§44 — Relatório gerado por agente (PROMPT_CTX_IA_NARRATIVA_RELATORIO)`, com origem, arquivo, gatilho e prioridade; índice e totais atualizados) **e** em `docs/debt/DIVIDAS_PENDENTES.md`, na faixa de severidade, no mesmo ato.

### 9.3 Arquivamento do PROMPT (somente com as 3 portas do DoD atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

- [ ] `mv docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md docs/work/done/`. **O PLAN fica**: `PLAN_CTX_IA_NARRATIVA.md` é pai de três irmãos e o terceiro (IA-F2c, frente do `ctx-shell`) ainda não fechou.
- [ ] No PLAN §8, a linha **IA-F2b** passa a `[…](done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md) — **EXECUTADA e ARQUIVADA em <data>**`, como a da IA-F2a; nada mais no PLAN muda (a nota de fecho é do fim do terceiro irmão).
- [ ] Links cruzados: `grep -rln "work/PROMPT_CTX_IA_NARRATIVA_RELATORIO" docs/ srv/ test/ | grep -v "/done/"` → para cada hit, trocar por `docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md`.
- [ ] Marco de execução em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` (sumário de 1-2 linhas + DTs criadas + contagens de teste).
- [ ] DoD parcial (item de juízo pendente, `aguarda degrau 4`)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 9

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(IA-F2b)" db/ srv/ mtx/` → **0**
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1; as três contagens do bloco `Total` da CONSOLIDADA fecham
- [ ] `ls docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → não existe; `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md docs/work/PLAN_CTX_IA_NARRATIVA.md` → presentes
- [ ] `grep -rln "work/PROMPT_CTX_IA_NARRATIVA_RELATORIO" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Modelo, retenção, integridade e tarifa | Média | `db/schema.cds`, `retention.js`, `referential-integrity.js`, `credit-weights.js` |
| 2 | Costuras: `evidenciaDoRecorte`, 3º produtor do ledger, exports do writer | Média | `narrative.js`, `exporter.js`, `excel.js` |
| 3 | Erros tipados, bundles, contrato de erro | Baixa | `errors.js`, `_i18n/*`, `00_Contrato_de_Erro.md` |
| 4 | Contrato do `/ai`, handlers, `download.js` | Alta | `ai-service.cds`, `ai-service.js`, `download.js`, `service.js` |
| 5 | Workbook, CSV, executor `REPORT`, registro, janitor | Alta | `report/*`, `csv.js`, `connectors/index.js`, `janitor.js` |
| 6 | Baterias TC-IAR + 5 mutações | Alta | `test/lib/test-ia-relatorio.js`, `test/integration/test-ai-report-surface.js` |
| 7 | Contrato, requests, OpenAPI, parâmetros, arquitetura, runbook, ficha | Média | `docs/api/*`, `docs/runtime/*`, `docs/architecture/*`, `docs/operations/*`, `docs/ai/*` |
| 8 | Validação consolidada + porta de runtime no DEV | Média | somente execução |
| 9 | Sync de registries de dívida + arquivamento do PROMPT (o PLAN fica) | Trivial | registries + este PROMPT + PLAN §8 |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. A ETAPA 3 é independente da 2; a 4 depende da 1 (contrato) e da 3 (erros); a 5 depende da 2 e da 4; a 6 depende da 5.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | <n> | <Info/Baixa/Média/Alta> | <divergência encontrada na execução> | <consequência> | <o que foi feito / dívida aberta> |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-<ID> | <n> | <descrição + gatilho para reabrir> | <Alta/Média/Baixa> | <por que ficou para depois> |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — worker, persistência transacional, máquina de estados e isolamento de tenant.

### Resumo de mudanças (factual)

- Entidade `AiReports` e o terceiro produtor do ledger (`ObjectRegistry.report`); kind `REPORT` na fila e na tarifa; dois valores de `ArtifactType`.
- Actions `requestReport` e `getReportDownloadUrl` e a projeção `AiReports` no `/ai`, visíveis só ao dono (download aberto ao auditor).
- Executor `REPORT`: evidência partilhada com a narrativa, XLSX de cinco abas ou CSV de tabelas, registry-first, fecho idempotente.
- `signArtifact` em `download.js` servindo `getDownloadUrl` (extração) e `getReportDownloadUrl` (relatório).
- Janitor com liveness e reconciliação do relatório; retenção `AiReports` antes de `AiTraces`, com `cascade` do trace; integridade `ANULA` nas três associações de escopo.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha | `AiReports.status` | `QUEUED` no pedido; `COMPLETED` em ≤ 60 s com `rowCount > 0`, `parts = 1` | `SELECT status, rowCount, parts, trace_ID, error FROM mav_context_AiReports WHERE ID='<id>'` |
| Linha | `Jobs` do relatório | `kind = 'REPORT'`, `payload` com `{"report":"<id>"}`, terminal `COMPLETED` | `SELECT kind, status, attempts, payload FROM mav_context_Jobs WHERE payload LIKE '%<id>%'` |
| Linha | `ObjectRegistry.report_ID` | `STORED`, `extraction_ID` nulo, chave `t_<hash>/reports/<id>/report.xlsx`, `sha256` do arquivo baixado | `SELECT status, objectKey, sizeBytes, sha256, extraction_ID FROM mav_context_ObjectRegistry WHERE report_ID='<id>'` |
| Linha | `ObjectAccessLog` | uma por emissão de URL | `SELECT COUNT(*) FROM mav_context_ObjectAccessLog WHERE registry_ID='<obj>'` |
| Trace | `AiTraces` da narrativa embutida | `operation = 'narrative.full'`, `createdBy` = quem pediu, `cacheKey = contextHash` | `SELECT operation, createdBy, cacheKey = contextHash AS cacheavel FROM mav_context_AiTraces WHERE ID='<trace>'` |
| Métrica | `jobRuns` dimensão `REPORT` | 1 por relatório concluído, peso 5 | `GET /main/getCreditStatement` → linha `jobRuns/REPORT` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@cap-js/sqlite` / `@cap-js/hana` | `db.run(UPDATE…)` | `{ changes }` (SQLite) ou número; lido só por `affectedRows` | `srv/lib/job-queue.js` (`affectedRows`), `exporter.js:229`, `:638` |
| `exceljs` | `WorkbookWriter#commit()` | promessa que resolve após o `finish` do stream; falha do destino não a rejeita sozinha | `srv/lib/extract/excel.js:96-100`, `:134-139` |
| `@aws-sdk/lib-storage` via `tenant-storage.putStream` | `putStream({ key, body, contentType })` | promessa do upload; abort pelo `destroy()` do stream | `srv/lib/tenant-storage.js:264`, `exporter.js:251-260` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `AiReports` `QUEUED` para sempre e nenhum `Jobs` `REPORT` | `enqueue` fora da transação ou kind não registrado (`no_executor_for_kind` no log) |
| `COMPLETED` com `rowCount = 0` | `linhasDeAchados` lendo a dimensão errada, ou evidência vazia pelo escopo |
| Aba `Resumo` com a frase do desfecho em todo relatório | narrativa `FILTERED`/`UNREADABLE` — ver `AiTraces.outcome` do `trace_ID` |
| 404 `ai_report_not_ready` com `COMPLETED` | registro sem `report_ID` (o `beginObject` gravou `extraction_ID`) ou `part ≠ 1` |
| Órfão `reports/…` avisado a cada tick do janitor | `reportIdFromKey` não reconhece a chave — layout divergente de `reportKey` |
| `TC-CRD-10` vermelho | kind registrado sem linha em `jobRuns`/`jobMillis.byDimension` |

### Comandos de smoke profundo

```bash
# 1) o relatório pela action, no contêiner do DEV (sonda do molde do S3)
cf ssh mav-ctx-srv -c 'cd app && CDS_ENV=production NODE_ENV=production /home/vcap/deps/0/node/bin/node sonda-relatorio.js'
# 2) o job e o ledger
cf ssh mav-ctx-srv -c '…hdbsql… "SELECT kind, status FROM mav_context_Jobs WHERE payload LIKE ''%<id>%''"'
# 3) o arquivo
curl -sS -o relatorio.xlsx "<url assinada>" && sha256sum relatorio.xlsx
node -e "const E=require('exceljs');(async()=>{const wb=new E.Workbook();await wb.xlsx.readFile('relatorio.xlsx');console.log(wb.worksheets.map(w=>w.name))})()"
```

### Cobertura runtime conhecida

- **Suíte default:** `test/lib/test-ia-relatorio.js` (executor, workbook, CSV, janitor (c), evidência partilhada); `test/integration/test-ai-report-surface.js` (pedido, quota, download, visibilidade, janitor (d), isolamento); `test-extraction-pipeline.js` (a extração intacta); `test-retention-coverage.js`, `test-referential-map.js`, `test-credit.js`, `test-messages.js`.
- **Opt-in / E2E:** nenhum caso de modelo real novo — a narrativa não muda (Diretiva 9).
- **Smoke manual obrigatório:** a cadeia §5.2 elos 4–8 no DEV e a abertura dos dois arquivos (ETAPA 8).
