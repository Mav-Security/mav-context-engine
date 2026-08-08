# PROMPT — F4: Ingestão pull (AUDITLOG fim-a-fim) + Normalize + política de SCAN

**Status (2026-08-08):** **CONCLUÍDO** — DoD de 3 portas atravessado: checklist verde, suíte 13/13 (M1–M5 provadas com reversão por hash) e **runtime real em us10-001** com a cadeia 1.3 colada na ETAPA 10. Três defeitos de produção corrigidos durante a validação (F10/F11/F12) e 1 dívida aberta (`DT-CTX-PACK-UPGRADE-01`, aguardando decisão de produto — não bloqueia o arquivamento).

**Ref:** [`PLAN_CTX_INGESTAO.md`](PLAN_CTX_INGESTAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência da mecânica: `srv/lib/job-queue.js:169` (`enqueue`) e `srv/worker/loop.js:57-69` (executor lookup); harvest P9: `sentinel/srv/lib/connectors/{auditlog-connector.js, connector-http-config.js, connector-registry.js}` (leitura obrigatória antes das ETAPAs 2/4); [`docs/api/00_Contrato_de_Erro.md`](../../api/00_Contrato_de_Erro.md); ADRs 0016/0017/0019/0020.
**Pré-requisito:** F3 integrada (`PROMPT_CTX_JOB_ORCHESTRATION` em `done/`; verificada na ETAPA 0 como integrada, não só presente).
**Resultado:** numa assinatura real em us10-001, uma `Source` apontando para a destination `MAV.connectorType=AUDITLOG` é varrida pelo worker: `SELECT` bruto em `MAV_CONTEXT_EVENTS` devolve registros reais de auditoria do BTP com `eventType` canônico; o fecho grava `Sources.scanWatermarkTo = windowTo` e insere o próximo job `QUEUED` com `scheduledAt ≈ now + scanEveryMinutes`; fonte com cadeia quebrada ganha job novo em ≤ 10 min (`recovery`); orçamento esgotado no meio da janela → job `FAILED→retry` **sem** watermark; `dryRunRule` de regra do pack casa evento real (`matched ≥ 1` ou fallback R3 do PLAN).

**Criticidade:** CRÍTICO (worker + máquina de estados da fila + persistência transacional de watermark/orçamento) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: `srv/lib/job-queue.js` (ponto único de SQL com aliases quotados, `affectedRows`), `srv/worker/executors.js` (registry), `srv/lib/errors.js` (builder snake_case), `srv/lib/rule-evaluator.js` (registry fechado de mappers).
2. **Zero breaking changes** — Fila, worker e motor F2 preservados; kill-switch existente `WORKER_ENABLED=false` continua valendo para TODO o worker (inclui políticas novas).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Linhas citadas medidas em 2026-08-08. **Sub-passo obrigatório (harvest P9):** antes das ETAPAs 2 e 4, ler os fontes do Sentinel citados em **Ref** — inclusive os comentários de post-mortem (`G1/EXP-1/DET-2/DET-3/F-5`) — e adaptar, nunca importar.
4. **Validação de premissas externas** — Toda entidade, módulo, env var e recurso citado verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API prescrita fora do padrão provado no repo exige smoke descartável antes do caminho de produção (a probe da ETAPA 0.4 é esse smoke para o Retrieval API e para o SDK).
7. **Contrato de retorno de lib externa** — Três contratos controlam fluxo nesta entrega (medidos no Sentinel em produção; re-confirmar na ETAPA 0.5 contra o SDK instalado):
   - `@sap-cloud-sdk/connectivity` `getDestination(opts)` → **`null` quando a destination não existe** (não lança) — origem do branch `destination_not_found`;
   - `@sap-cloud-sdk/http-client` `executeHttpRequest` **não tem timeout por default** e, ao estourar `timeout`, rejeita com **`code: 'ECONNABORTED'`** (não `ETIMEDOUT`);
   - Audit Log Retrieval API pagina por **handle no header `paging`** (`handle=...`) e devolve itens em `resp.data` (array) ou `resp.data.value`; `time_from/time_to` no formato `YYYY-MM-DDTHH:MM:SS` **sem milissegundos e sem Z**.
8. **GET-only estrutural (P6/P12)** — Nenhum `method:` de escrita HTTP em `srv/connectors/` nem `srv/lib/destinations.js`; o POST do token OAuth vive dentro do SDK. TC-CTX-23a varre e falha se aparecer.
9. **Harvest sem import (P9/§1.5 do master)** — Código do Sentinel entra copiado e adaptado (Destination `MAV.*`, erros via `errors.js`, CQN para persistência); `grep -rn "sentinel/" srv/ db/ test/` → 0 é item de checklist.

## Contexto

A F3 deixou a fila viva com registry de executores **vazio** — todo job morre `FAILED (no_executor_for_kind)`. A F2 deixou o motor e o pack `btp-audit-baseline` casando um vocabulário que ninguém emite. Esta entrega registra o primeiro executor (`SCAN`), lê o Audit Log do BTP via destination (primeiro exercício real do ADR-0019), normaliza para o vocabulário canônico e fecha o ciclo fonte real → `Events` → regra casa. `scheduleNext`/`recovery` chegam como POLÍTICA no service que enfileira (ADR-0016 §4), com a mecânica genérica de políticas periódicas no worker. S4_PRIVATE + push Event Mesh são F4b (PLAN §0.1).

---

## ETAPA 0 — Re-validação de premissas + PROBE do Retrieval API (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (+ scripts descartáveis no scratchpad).

PLAN e PROMPT redigidos em 2026-08-08. Execução >7 dias depois → re-validar tudo.

### 0.1 Pré-requisito F3 integrado

- [ ] `grep -n "enqueue" srv/lib/job-queue.js` → função existe (linha ~169); `grep -n "registeredKinds" srv/worker/executors.js` → registry da F3 presente.
- [ ] `git log --oneline -1 -- srv/lib/job-queue.js` → commit existe; `git diff HEAD -- srv/lib/job-queue.js srv/worker/ | grep -q . && echo DIVERGE` → sem output (working tree = HEAD).

### 0.2 Ancoragem no alvo

- [ ] `grep -n "PENDENTE-CONSUMIDOR(F4)" db/schema.cds` → 3 blocos (linhas ~99-104 em `Sources`, ~216-219 em `Jobs`); `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 4 (3×F4 + 1×F6).
- [ ] `ls srv/connectors/ 2>&1` → **não existe** (diretório novo desta entrega); `ls srv/lib/destinations.js srv/worker/policies.js 2>&1` → não existem.
- [ ] `grep -n "destination" mta.yaml` → resource comentado (L210-214) + require comentado no srv (L56) — descomentar é a ETAPA 7.
- [ ] `grep -rn "sentinel/" srv/ db/ test/` → 0.
- [ ] `grep -n "scanOverlapMinutes\|scanEveryMinutes" db/schema.cds srv/service.js` → campos ativos e guards de cadência da F2 presentes.

### 0.3 Versões do SDK (deps novas)

- [ ] `npm view @sap-cloud-sdk/connectivity version` e `npm view @sap-cloud-sdk/http-client version` → anotar; major esperada **4** (padrão Sentinel é v4; major diferente → registrar finding e conferir breaking changes antes de fixar).

### 0.4 PROBE bloqueadora — shape real do Audit Log Retrieval API (us10-001)

Pré-condição de plataforma: `cf marketplace -e auditlog-management` → plano `default` listado. **Ausente → ABORTAR** (R2 do PLAN: sem fallback honesto; decisão do operador).

Com o plano disponível: criar instância+key de diagnóstico (`cf create-service auditlog-management default mav-ctx-alm-probe` + `cf create-service-key mav-ctx-alm-probe probe-key`), obter token OAuth (client_credentials da key) e chamar `GET {url}/auditlog/v2/auditlogrecords?time_from=<now-24h>&time_to=<now>` (formato sem ms/Z). **Colar aqui o resultado REAL**: status, nome exato do header de paginação, forma do handle, 1 registro de exemplo (campos `message_uuid`/`time`/`category`/`user` esperados pelo contrato do Sentinel — confirmar nomes reais) e as categorias observadas. Credenciais só no scratchpad; apagar o arquivo após a probe. **A ETAPA 4 não começa sem este bloco preenchido com medição real** (lição F10 da F2: registro "medido" sem medição foi o furo pego pela revisão adversarial).

**Resultado da probe (MEDIDO em 2026-08-08, us10-001, instância `mav-ctx-auditlog-mgmt`/key `probe-key`):**

- Token OAuth client_credentials → **200**; `GET /auditlog/v2/auditlogrecords?time_from=2026-08-07T03:57:29&time_to=2026-08-08T03:57:29` (sem ms/Z na requisição) → **200**.
- **Corpo = array JSON direto** (não `{value:[...]}`), **387 registros reais** na janela de 24 h.
- Campos do registro: `message_uuid, time, tenant, org_id, space_id, app_or_service_id, als_service_id, user, category, format_version, message`. `time` na RESPOSTA vem ISO **com** ms e Z (`2026-08-07T14:00:48.123Z`); `message` é **string JSON aninhada** (uuid/user/time/id/…).
- Categorias observadas: `audit.configuration`, `audit.security-events` (as demais — `audit.data-access`, `audit.data-modification` — existem no contrato da API; não havia ocorrência na janela).
- **Limitação declarada:** o header `paging` NÃO foi observável — mesmo com janela de 90 dias o subaccount DEV devolve 387 registros (< 1 página). O que a probe CONFIRMA: ausência de `paging` = última página (condição de saída do laço). O caminho com handle (`paging: handle=…`, página seguinte via `?handle=`) permanece ancorado no contrato do Sentinel EM PRODUÇÃO (`auditlog-connector.js:24-29`) e é coberto por stub na ETAPA 6 — registrado como finding F2.

### 0.5 Contrato do SDK instalado (pós `npm install` da ETAPA 2)

- [ ] `grep -n "return null" node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/destination/destination-accessor.js` (ou equivalente da major instalada) → confirmar retorno `null` para destination inexistente; anotar `arquivo:linha` na tabela do ATALHO.

**Runtime:** a probe 0.4 É runtime real (API do BTP); demais itens estáticos.

---

## ETAPA 1 — Schema: descomentar os blocos F4 (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`

Descomentar EXATAMENTE os 3 blocos `PENDENTE-CONSUMIDOR(F4)` — `Sources.scanWatermarkTo/scanLookbackMinutes`, `Sources.apiBudgetTokens/apiBudgetRefillAt`, `Jobs.windowFrom/windowTo` — removendo o marcador e mantendo os comentários de serventia. Defaults do PLAN §2: `scanLookbackMinutes` → `default 1440`; `apiBudgetTokens` → `default 120`. `JobStatus.CANCELLED` (F6) permanece comentado.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **1** (só F6)
- [ ] `grep -n "scanWatermarkTo\|apiBudgetTokens\|windowFrom" db/schema.cds` → 3 campos ativos
- [ ] `npx cds compile db --to sql | grep -ci "scanWatermarkTo"` → ≥1

**Runtime:** n/a (only static) — coluna nova sem leitor ainda; o runtime chega com o executor (ETAPA 5/6).

---

## ETAPA 2 — Deps SDK + `destinations.js` + errors novos (Complexidade: Média)

**Arquivos:** `package.json`, `srv/lib/destinations.js` (NOVO), `srv/lib/errors.js`, `test/lib/test-destinations.js` (NOVO)

1. `npm install @sap-cloud-sdk/connectivity@^4 @sap-cloud-sdk/http-client@^4` (dependencies).
2. **Harvest** (ler fonte + post-mortems antes): adaptar de `connector-http-config.js` do Sentinel a leitura estrita de env (`readPositiveIntEnv`) e o `getDestinationWithTimeout` (teto no lookup; `err.code='CONNECTOR_DESTINATION_TIMEOUT'`; guardar o MÓDULO `connectivity`, não a função destruturada — os testes substituem a export). Envs: `CONNECTOR_HTTP_TIMEOUT_MS` (default 120000), `CONNECTOR_DESTINATION_TIMEOUT_MS` (default `min(30000, HTTP)`).
3. `resolve(name, expectedType)`: `getDestinationWithTimeout({destinationName: name})` → `null` → `destination_not_found` (404); `originalProperties['MAV.connectorType']` ausente → `destination_missing_contract` (422); ≠ `expectedType` → `destination_wrong_connector` (422). Devolve `{ destination, connectorType, properties }`. Cache 60 s por nome (`_clearCache()` para teste). Ponto único de resolução.
4. `errors.js`: adicionar builders + MESSAGES para `destination_not_found`, `destination_missing_contract`, `destination_wrong_connector`, `source_budget_exhausted`, `ingest_unknown_connector` (families novas → nota no `00_Contrato_de_Erro.md` na ETAPA 8).
5. `test-destinations.js` (TC-F4-2): stub do módulo connectivity; casos ok / null / sem `MAV.*` / tipo errado / timeout do lookup.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "sap-cloud-sdk" package.json` → 2 deps; `grep -c "destination_" srv/lib/errors.js` → ≥3
- [ ] `node --check srv/lib/destinations.js` → ok

**Runtime:**

- [ ] Comando: `node test/lib/test-destinations.js` → `N passed, 0 failed`, exit 0

---

## ETAPA 3 — `normalize.js`: vocabulário canônico (Complexidade: Média)

**Arquivos:** `srv/connectors/normalize.js` (NOVO), `test/lib/test-normalize.js` (NOVO)

Registry FECHADO `MAPPERS = { AUDITLOG }` (padrão `rule-evaluator`). Mapper AUDITLOG sobre o shape da probe 0.4: `eventType` canônico derivado de `category` real + operação identificada no corpo (tabela PLAN §4.3 — 1º nível pela categoria: `security.*`, `configuration.*`, `data-access.*`, `data-modification.*`; fallback documentado `audit.<category-sem-prefixo>`); `actorId` ← `user`; `occurredAt` ← `time`; `nativeEventId` ← `message_uuid`; `payloadHash` ← sha256 do registro cru (JSON.stringify estável); `normalized` ← JSON plano (eventType + campos achatados, inclusive os `attributes[]` do `message` quando parseável). `normalize(connectorType, raw)` → objeto pronto para `Events`; tipo sem mapper → `ingest_unknown_connector`. Exportar `CANONICAL_TABLE` (a tabela categoria/operação→eventType) para o teste e a doc consumirem a MESMA fonte.

Conferência do pack (PLAN §4.3): comparar os `eventType` das 6 regras de `srv/packs/btp-audit-baseline.v1.json` com `CANONICAL_TABLE` — divergência = corrigir o PACK (versionar `v1` no lugar, pack ainda sem instalação em produção) e registrar finding.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "MAPPERS" srv/connectors/normalize.js` → ≥1; `grep -n "CANONICAL_TABLE" srv/connectors/normalize.js` → exportada

**Runtime:**

- [ ] Comando: `node test/lib/test-normalize.js` (TC-F4-1: fixture com registros da probe; eventType canônico; hash estável; unknown → throw; pack×tabela) → `N passed, 0 failed`, exit 0

---

## ETAPA 4 — `auditlog.js`: cliente paginado GET-only (Complexidade: Média)

**Arquivos:** `srv/connectors/auditlog.js` (NOVO)

**Harvest** (ler `auditlog-connector.js` + post-mortems `DET-3/F-5` antes): adaptar `toAuditLogTime` (sem ms/Z), `extractNextHandle` (header `paging`), `normalizeItems`, laço de paginação com guarda de truncamento (`maxPages` + `lastNextHandle` → erro `CONNECTOR_MAX_PAGES` com `truncated:true` SÓ quando há handle pendente) e validação `maxPages ≥ 1` (falha alta). Diferenças obrigatórias: requisições via `executeHttpRequest(destination, { method:'GET', url, params, timeout: CONNECTOR_HTTP_TIMEOUT_MS })` — método fixo `'GET'` literal (Diretiva 8); orçamento por página: `budget.consume(1)` ANTES de cada requisição — esgotado → `throw` com code `source_budget_exhausted`; sem log de credencial. Assinatura: `readWindow({ destination, windowFrom, windowTo, budget, maxPages = 500, onPage, logger })` → `{ records, pages }` (acumula via onPage interno).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "method: 'GET'" srv/connectors/auditlog.js` → única forma de método; `grep -rnE "method:\s*['\"](POST|PUT|PATCH|DELETE)" srv/connectors/ srv/lib/destinations.js` → **0**
- [ ] `node --check srv/connectors/auditlog.js` → ok

**Runtime:** coberto pela ETAPA 6 (stub) e ETAPA 10 (API real) — o cliente não tem caminho executável isolado sem destination.

---

## ETAPA 5 — `scan.js` (executor + política) + registry de políticas do worker (Complexidade: Alta)

**Arquivos:** `srv/connectors/scan.js` (NOVO), `srv/connectors/index.js` (NOVO), `srv/worker/policies.js` (NOVO), `srv/worker/index.js`, `srv/worker/loop.js`

1. `policies.js`: registry `register(name, fn)/all()/_reset()` — espelho de `executors.js`.
2. `loop.js`: `policyTick()` — percorre tenants (mesmo padrão de `reapTick`, `loop.js:153-169`) executando cada política com `(db, { tenant, logger, now })`.
3. `index.js` do worker: `require('../connectors').registerAll()` no boot (antes do log de configuração — `executoresRegistrados` passa a listar `SCAN`); timer `WORKER_POLICY_INTERVAL_MS` (default 600000) chamando `loop.policyTick()`; log da config efetiva ganha a env nova.
4. `scan.js` — executor `SCAN`:
   - carrega `Source` do job (CQN; `SELECT.one.from('mav.context.Sources')`); `enabled=false` → completa sem ler (no-op logado);
   - resolve destination via `resolve(name, 'AUDITLOG')`;
   - janela (P3): `windowFrom = watermark ? watermark − overlap : now − lookback`; `windowTo = now`; grava `UPDATE Jobs SET windowFrom/windowTo` na linha do job (CQN);
   - orçamento (P4): lê `apiBudgetTokens/apiBudgetRefillAt`; `now ≥ refillAt` → refill integral (120 default) com `apiBudgetRefillAt = now+1h` via **UPDATE otimista com guard** (`where apiBudgetRefillAt = <valor lido>` — estilo claim F3); objeto `budget.consume(n)` decrementa em memória e persiste no fecho de cada página (UPDATE com guard `apiBudgetTokens = <anterior>`);
   - lê `readWindow(...)`, normaliza cada registro, INSERT `Events` linha a linha via CQN com `try/catch isUniqueViolation` → `deduped++` (qualquer outro erro propaga);
   - fecho: `UPDATE Sources SET scanWatermarkTo = windowTo WHERE ID = ? AND (scanWatermarkTo IS NULL OR scanWatermarkTo < ?)` (**guard anti-retrocesso — M1**) → `scheduleNext`;
   - log estruturado: `scan source=<id> window=[from,to] pages=N records=M deduped=K budget=B`.
5. `scheduleNext(db, source, now)`: predicado "sem `Jobs` `QUEUED|RUNNING` de SCAN da fonte" (**anti-duplicação — M3**) → `queue.enqueue(db, { kind:'SCAN', source, scheduledAt: now + scanEveryMinutes*60000 })`.
6. `recovery(db, ctx)` (política registrada `scan-recovery`): para cada `Sources.enabled=true` sem job `QUEUED|RUNNING` de SCAN → `enqueue` com `scheduledAt = now`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "register('SCAN'" srv/connectors/index.js` → 1; `grep -n "policies.register" srv/connectors/index.js` → 1
- [ ] `grep -n "policyTick" srv/worker/loop.js srv/worker/index.js` → definida + chamada
- [ ] `grep -rn "rule-evaluator" srv/connectors/` → **0** (§3.1 do PLAN)
- [ ] SQL em STRING só nos 2 pontos únicos: `grep -rnE "db\.run\((\`|')" srv/ | grep -vE "lib/job-queue.js|lib/platform-reader.js"` → **0** (`db.run(<CQN>)` dos conectores é CQL, não conta — grep refinado na execução)

**Runtime:** coberto integralmente pela ETAPA 6.

---

## ETAPA 6 — Integração: pipeline com stub + mutações (Complexidade: Alta)

**Arquivos:** `test/integration/test-scan-pipeline.js` (NOVO)

Suíte `cds.test` (sqlite in-memory, padrão `test-worker-lifecycle.js`) com leitor stubado (injeção: `scan.js` recebe o leitor via parâmetro/override de módulo — nunca `require` hardcoded impossível de stubar). Casos: **TC-CTX-5** (30 registros, 2 execuções com overlap → `Events`=30, `deduped>0`, watermark = windowTo da 2ª); **TC-CTX-10** (fonte enabled + fila vazia → `policyTick` insere; com `QUEUED` existente → não duplica); **TC-CTX-17** (budget=2, stub 5 páginas → `FAILED→retry` sem watermark; refill → completa e watermark avança); **TC-F4-3** (janela: 1ª exec lookback, seguintes watermark−overlap, nunca futuro); **TC-F4-4** (`scheduleNext` agenda ≈ now+cadência; fecho repetido não insere 2º); **TC-F4-5** (watermark nunca retrocede); **TC-CTX-23a** (varredura estrutural de `srv/connectors/` + `destinations.js` por método de escrita).

| # | Mutação (reverter após cada; conferir restauração por hash `sha1sum`) | Caso que TEM de falhar |
|---|---|---|
| M1 | remover o guard `scanWatermarkTo < ?` do fecho | TC-F4-5 |
| M2 | comentar o `budget.consume(1)` por página | TC-CTX-17 |
| M3 | remover o predicado "sem QUEUED/RUNNING" do recovery | TC-CTX-10 (não-duplicação) |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-CTX-5\|TC-CTX-10\|TC-CTX-17\|TC-F4-" test/integration/test-scan-pipeline.js` → ≥6

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js` → `N passed, 0 failed`, exit 0
- [ ] Cada mutação Mx → exit 1 no caso esperado; arquivo restaurado (hash idêntico)

---

## ETAPA 7 — MTA: resource destination (Complexidade: Baixa)

**Arquivos:** `mta.yaml`

Descomentar o resource `mav-context-engine-destination` (L210-214) e o require no `srv` (L56); **adicionar** o require no módulo `worker` (quem resolve destination em runtime é o executor). `mbt build` ao final da onda de código (junto com ETAPA 9) para validar o descriptor.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "mav-context-engine-destination" mta.yaml` → resource + 2 requires (srv, worker); `grep -c "# F4/F5: - name" mta.yaml` → 0

**Runtime:** validado no deploy (ETAPA 10) — binding `destination` presente no `cf env`.

---

## ETAPA 8 — Docs de API + parâmetros + coleção (Complexidade: Baixa)

**Arquivos:** `docs/api/02_Ingestao_e_Fontes.md` (NOVO), `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/ingestao.http` (NOVO), `docs/runtime/job-queue.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

1. `02_Ingestao_e_Fontes.md`: contrato da destination (`MAV.connectorType`), **tabela do vocabulário canônico** (gerada de `CANONICAL_TABLE` — mesma fonte do teste), janela/watermark/overlap, orçamento por fonte, estados de erro tipados.
2. `00_Contrato_de_Erro.md`: famílias novas `destination_*` / `source_budget_exhausted` / `ingest_unknown_connector`.
3. `requests/ingestao.http`: criar Source apontando para a destination + consultar `Events` + `dryRunRule` sobre evento real.
4. `docs/runtime/job-queue.md`: envs novas (`WORKER_POLICY_INTERVAL_MS`, `CONNECTOR_HTTP_TIMEOUT_MS`, `CONNECTOR_DESTINATION_TIMEOUT_MS`), política `scan-recovery`, semântica de `windowFrom/To`.
5. Runbook §5.1: diagnóstico do SCAN (SQL de `Events`/watermark) + criação dos ativos do operador (instância `auditlog-management`, key, destination `MAV.connectorType=AUDITLOG`).

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n "WORKER_POLICY_INTERVAL_MS" docs/runtime/job-queue.md` → presente; `grep -n "MAV.connectorType" docs/api/02_Ingestao_e_Fontes.md` → presente
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — Validação consolidada local (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar baseline pré-entrega (F0–F3: 10 suítes) antes de atribuir falhas.

**Runtime (obrigatória):**

- [ ] `npm test` → todas as suítes `passed, 0 failed`, exit 0 (contagens anotadas na tabela de findings)
- [ ] `npx cds compile db` e `node --check` em cada arquivo novo → exit 0
- [ ] `mbt build` → mtar gerado sem erro

---

## ETAPA 10 — Deploy + cadeia real em us10-001 (Complexidade: Média)

**Arquivos:** somente execução (+ runbook).

1. `cf deploy` do mtar (worker sobe pós-mtx; upgrade de frota re-medido no runbook).
2. **Ativos do operador** (runbook §5.1; guiados): instância `auditlog-management/default` + service key + destination `btp-audit-<subaccount>` com `MAV.connectorType=AUDITLOG` no cockpit do provider.
3. Criar `Source` via OData apontando para a destination; observar a cadeia 1.3 do PLAN: SCAN executado → SQL bruto em `MAV_CONTEXT_EVENTS` com registros reais → watermark gravado → próximo job `QUEUED` → TC-CTX-10 (matar a cadeia e cronometrar o recovery) → `dryRunRule` com `matched ≥ 1` (ou fallback R3).

### ✅ Cadeia real observada em us10-001 (2026-08-08, tenant `90ea880a-…9715`)

```
[auditlog] janela [2026-08-07T15:49:59 → 2026-08-08T15:49:59]: 454 registro(s) em 1 página(s)
[scan] source=e9dbdfe8-… window=[2026-08-07T15:49:59.794Z → 2026-08-08T15:49:59.794Z]
       pages=1 records=454 inserted=452 deduped=2 budget=119
[scan] próximo SCAN da fonte e9dbdfe8-… agendado para 2026-08-08T16:49:59.794Z
```

| Elo | Evidência real |
|---|---|
| 1. Destination resolvida | `tokenServiceUrl` com `/oauth/token` → `executeHttpRequest` **200**, 454–500 registros, header `paging` **presente** (o caminho multi-página passou a ser observável — encerra a limitação do F2) |
| 2. Leitura sob orçamento | `pages=1`, `budget=119` → após 2 execuções `apiBudgetTokens: 118` com `apiBudgetRefillAt: 2026-08-08T16:35:41.503Z` |
| 3. `Events` persistidos | `total: 456`; amostra real: `{"eventType":"token.issued","category":"audit.security-events","actorId":"sb-012181e5-…\|auditlog-management!b1187"}` |
| 4. Watermark + próximo job | `Sources.scanWatermarkTo = 2026-08-08T15:51:24.802Z`; job `COMPLETED` com `windowFrom=2026-08-08T15:44:59.794Z` / `windowTo=15:51:24.802Z` — **`windowFrom` = watermark anterior (15:49:59.794) − 5 min de overlap, exato**: a P3 provada em runtime |
| 5. Motor casa dado real | `dryRunRule` do pack: `trust.created` **1/456** (evento real `signing-key-rotation`), `rolecollection.created` **10/456** (real `client/sb-cis-local_b4`) |
| 6. Vocabulário canônico | **16 tipos distintos** sobre 456 eventos: 182× `authentication.succeeded`, 173× `token.issued`, 21× `configuration.changed`, 20× `service-binding.changed`, 20× `service-instance.changed`, 14× `application.updated`, 8× `rolecollection.created`, 4× `security.event`, 4× `data-access.read`, 2× `authentication.failed`, 1× `user.created`, 1× `trust.created` |
| — Dedupe (TC-CTX-5) | 2ª execução com janela sobreposta: `deduped=2` e total coerente — **zero duplicata** apesar do overlap |
| — Erros tipados | Fonte órfã da F2 falha limpo e recorrente: `Destination 'smoke-src-…' não existe na subaccount` |

**Runtime (obrigatória — outputs colados na tabela de findings):**

- [ ] `SELECT ACTORID, OCCURREDAT, SUBSTRING(NORMALIZED,1,120) FROM ..._MAV_CONTEXT_EVENTS ORDER BY OCCURREDAT DESC LIMIT 5` via túnel (runbook §4) → ≥1 registro real do BTP com `eventType` canônico dentro de `NORMALIZED` *(SQL corrigido na execução: `Events` não tem coluna eventType — minimalismo F2)*
- [ ] `SELECT SCANWATERMARKTO FROM ..._MAV_CONTEXT_SOURCES` → = windowTo do último job; `Jobs` com próximo `QUEUED` e `scheduledAt ≈ now+cadência
- [ ] Log do worker: linha `scan source=… pages=… records=… deduped=…`
- [ ] Impossível agora (ativos do operador ausentes)? → `DT-VALIDATION-RUNTIME-PENDING-01` com comando+output esperado+bloqueador; par NÃO arquiva.

---

## ETAPA 11 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

1. Reavaliar DT-CTX-TIER-FLOOR-01 (gatilho: `grep -n "listTenantSettings\|MIN_SCAN_MINUTES" srv/lib/platform-reader.js` — esta frente NÃO o implementa; registrar reavaliação com resultado).
2. DTs novas residuais → CONSOLIDADA + PENDENTES no mesmo ato.
3. Com as 3 portas atravessadas e sem `DT-VALIDATION-RUNTIME-PENDING`: nota de fecho no PLAN (`✅ EXECUTADO E VALIDADO EM RUNTIME` + Status Executado) e `mv` do par para `done/`; corrigir links cruzados (`grep -rln "work/PROMPT_CTX_INGESTAO\|work/PLAN_CTX_INGESTAO" docs/ srv/ test/ | grep -v done`).

### Validação da Etapa 11

- [ ] `grep -rn "~~" docs/debt/` → 0; contagens dos headings corretas
- [ ] `ls docs/work/done/PROMPT_CTX_INGESTAO.md docs/work/done/PLAN_CTX_INGESTAO.md` → presentes (ou nota `parcial` no cabeçalho com gatilho)
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + PROBE do Retrieval API (bloqueador) | Média | leitura + scratchpad |
| 1 | Schema: descomentar blocos F4 | Baixa | db/schema.cds |
| 2 | Deps SDK + destinations.js + errors | Média | package.json, srv/lib/*, test/lib |
| 3 | normalize.js + vocabulário canônico | Média | srv/connectors, test/lib |
| 4 | auditlog.js (cliente GET-only) | Média | srv/connectors |
| 5 | scan.js + policies do worker | Alta | srv/connectors, srv/worker |
| 6 | Integração + mutações M1–M3 | Alta | test/integration |
| 7 | MTA destination | Baixa | mta.yaml |
| 8 | Docs API + parâmetros + coleção | Baixa | docs/api, docs/runtime, runbook |
| 9 | Validação consolidada local | Baixa | execução |
| 10 | Deploy + cadeia real us10-001 | Média | execução + runbook |
| 11 | Sync registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 (2/3 independentes entre si; 4 depende da probe 0.4; 5 depende de 2-4).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Instância criada com nome definitivo `mav-ctx-auditlog-mgmt` (não `-probe`): a mesma instância/key alimenta a probe E a destination do cockpit (ETAPA 10) — evita instância descartável e segunda criação | Nenhum | Runbook §5.1 documenta o nome; key `probe-key` re-extraível via `cf service-key` |
| F2 | 0 | Média | Header `paging` do Retrieval API **não observável** no DEV (387 registros ≤ 1 página mesmo com janela de 90 d) — o caminho de handle não tem prova de runtime própria neste ambiente | Paginação multi-página só coberta por stub + contrato do Sentinel em produção | Guarda dupla no cliente: ausência de header = última página (OBSERVADO); handle coberto por TC de stub (ETAPA 6); re-observar quando o volume do DEV crescer (SQL do smoke §comandos) |
| F3 | 5/6 | **Alta** | **`scheduleNext` nunca agendaria em produção**: o predicado anti-duplicação enxergava o PRÓPRIO job (ainda `RUNNING` — o fecho roda antes do `complete()` da fila) e desistia sempre. Pego por TC-F4-4 na primeira rodada (0 jobs agendados) | Cadência automática morta — toda fonte dependeria do recovery (atraso de até 10 min a cada ciclo) | `hasLiveScanJob` ganhou `excludeJobId` (o job corrente sai da conta); recovery continua SEM exclusão (job RUNNING deve bloqueá-lo). Caso de teste protege |
| F4 | 5/6 | Média | Executor inseria `Events` só após ler a janela INTEIRA — página paga não entrava se o orçamento estourasse no meio (contradiz P4 "a UNIQUE absorve o que já entrou") e janela grande acumularia tudo em heap | Perda do trabalho pago + risco de memória | Redesenho para **streaming por página** (normalize+INSERT+persist do orçamento no `onPage`; cliente não acumula quando há onPage). TC-CTX-17 agora prova: 2 páginas pagas = 2 eventos persistidos antes do estouro |
| F5 | 3 | **Alta (produto)** | Regra 6 do pack `btp-audit-baseline` casava `CONTAINS 'servicekey'` — **nenhuma fonte emite isso**: a medição (probe) mostrou que o BTP registra service keys como `service_bindings`. A regra estava morta desde a F2 sem ninguém saber | Baseline "protegida" com regra inerte — falso conforto | Pack corrigido (regra 6 → `CONTAINS 'service-binding'`, descrição explica o porquê); teste novo `PACK×TABELA` confere TODAS as regras do pack contra os tipos que os mappers emitem — regra morta agora quebra a suíte |
| F6 | 3 | Info | Vocabulário final é **object-first** (`user.created`, `destination.updated` — como os exemplos originais do PLAN), não category-first como a revisão do §4.3 sugeria: a medição achou operação de 1ª classe (`object.id.crudType` + nome do evento XSUAA em `data.message`), tornando a derivação fina possível E compatível com o pack | Nenhum (melhor que o planejado) | `CANONICAL_TABLE` exportada como fonte única (código+teste+doc); ancoragem nas categorias REAIS mantida (§4.3 atendido no espírito) |
| F7 | 5 | Info | Capacidade do refill de orçamento é GLOBAL por env (`SOURCE_BUDGET_PAGES_PER_HOUR`, default 120) — a coluna `apiBudgetTokens` é o contador VIVO; "ajustável por fonte" (PLAN §2) exigiria coluna de capacidade separada, sem consumidor hoje | Fonte não pode ter capacidade própria na v1 | Invariante 11: coluna de capacidade nasce com o consumidor (tiers/F8); env global documentada em runtime/job-queue.md §2 |
| F8 | 5/8 | Info | Dois greps do PLAN/PROMPT redigidos de forma imprecisa: `db.run(` casava também CQN (o alvo é SQL em STRING) e os SQLs de validação citavam coluna `EVENTTYPE` que não existe em `Events` (eventType vive em `NORMALIZED` — minimalismo F2) | Checklist daria falso-vermelho | Ambos refinados nos documentos com nota `(corrigido na execução)` |
| F10 | 10 | **CRÍTICA (produto)** | **Worker sem `cds.model` degradava TODO CQN a SQL genérico.** `cds.connect.to('db')` não carrega o CSN; num processo próprio (sem bootstrap do `cds-serve`) o CAP emite `SELECT *` sem aspas → HANA devolve chaves em **MAIÚSCULAS** e Boolean como **1/0** → `source.enabled` = `undefined` → **toda fonte tratada como desabilitada**. Observado em runtime: 2 jobs SCAN `COMPLETED` com `windowFrom/To` NULL e 0 eventos, sem erro nenhum. A F3 escapou por acidente (só SQL cru com aliases quotados); a F4 é a primeira a usar CQN no worker. Suíte local 13/13 verde o tempo todo — sqlite ecoa a caixa pedida mesmo sem modelo | Ingestão **inerte em produção** com aparência de sucesso — exatamente a classe de defeito que a porta 3 existe para pegar | `srv/worker/index.js`: `if (!cds.model) cds.model = await cds.load('*')` **antes** do connect + `entidadesNoModelo` na config efetiva do boot (modelo vazio vira sintoma visível). Guarda: **TC-F4-7** estrutural de ORDEM (`cds.load` antes de `cds.connect`), com mutação **M4** provada. Pitfall **§3.0a** novo. Correção validada em runtime ANTES de escrever (CQN com modelo devolveu `enabled: true` e caixa correta; 54 entidades) |
| F11 | 10 | **Alta (produto)** | **Additional Properties lidas do nível errado do objeto do SDK.** `getDestination` mapeia só campos conhecidos na raiz; `MAV.*` vive no payload cru em **`originalProperties.destinationConfiguration`** (medido: a raiz e o 1º nível de `originalProperties` — owner/destinationConfiguration/authTokens — não têm `MAV.*`). Resultado em runtime: destination correta do operador recusada com `destination_missing_contract` | Nenhuma fonte AUDITLOG seria ingerida — erro tipado apontando para o cockpit quando o defeito era do produto | Helper `additionalProperties()` com o nível medido primeiro (alternativas mantidas por defesa); **fixture do teste refeita no shape REAL** — a fixture "plana" anterior é que deixava o defeito passar; caso F11 novo + mutação **M5** provada |
| F13 | 10 | Média | O dry-run em runtime expôs que a **correção do pack (F5) não retroage** ao tenant que já o instalou: a regra continua `CONTAINS 'servicekey'` (matched=0) enquanto os dados reais trazem 20× `service-binding.changed`. O JSON corrigido só vale para instalações novas | Baseline "protegida" com regra inerte em tenant existente | Registrado como **DT-CTX-PACK-UPGRADE-01** (tabela abaixo) — mecanismo de upgrade de pack é decisão de produto, fora do escopo da ingestão |
| F12 | 10 | Média (config) | **Token Service URL da destination sem `/oauth/token`**: o SDK posta na raiz do domínio de autenticação, que devolve **200 com página de erro de CSRF** — nunca um token. Sintoma opaco no worker: `Failed to build headers` + causa aninhada "tried to provide authorization tokens but failed in all cases", sem indicar o campo | Nenhuma leitura da fonte; erro sem pista acionável | Hipótese **provada em runtime antes de pedir a mudança** (`POST` na raiz → sem `access_token`; com `/oauth/token` → com). Ajuste é do operador (ADR-0019: o produto não edita destination). Runbook §5.2 ganhou o valor correto + a pegadinha; `02_Ingestao_e_Fontes.md` §7 ganhou a linha de troubleshooting |
| F9 | 10 | Média | `cf deploy` do mtar F4 interrompido: tasks `upgrade` (mtx) e `deploy` (db-platform-deployer) falharam com **"HANA Database instance is stopped"** — parada NOTURNA do hana-free (runbook §2), deploy rodou ~01:20 local. Falha de AMBIENTE, não de código (os módulos `srv` e `-destination` subiram; `worker` segue no droplet F3 até o retry) | Porta 3 bloqueada até religar o HANA | Retomada documentada no Status do cabeçalho (`cf deploy -i 774ed2d7… -a retry` após religar); lição operacional: deploys DEV fora do horário de parada do free tier |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-PACK-UPGRADE-01 | 10 | **Correção de content pack não alcança tenant que já instalou.** A regra 6 do `btp-audit-baseline` foi corrigida no JSON (F5), mas o tenant de teste segue com a versão antiga gravada em `Rules` (`CONTAINS 'servicekey'`, matched=0) — enquanto os dados reais mostram **20× `service-binding.changed`** que a regra corrigida casaria. Falta mecanismo de **upgrade de pack instalado** (v1→v1.1: diff, republicação de `RuleVersions`, respeito ao que o cliente editou). **Gatilho:** publicação de qualquer pack `vN+1` OU 2º tenant com pack instalado divergindo do catálogo — `grep -n "version" srv/packs/*.json` mostrando versão > da instalada | Média | Exige decisão de produto (o que fazer com regra de pack editada pelo cliente; baseline protegida × customização) — pertence à frente de conteúdo/tiers, não à ingestão |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO (worker + máquina de estados + persistência transacional de watermark/orçamento).

### Resumo de mudanças

- Registry de executores ganha `SCAN`; registry de políticas nasce com `scan-recovery`.
- 3 blocos de schema descomentados (watermark/orçamento/janela) — colunas novas aditivas.
- Resolução de destination via `@sap-cloud-sdk/connectivity` (deps novas) com contrato `MAV.*`.
- Cliente Audit Log paginado por handle, GET-only, sob orçamento por fonte.
- Fecho do SCAN grava watermark (guard anti-retrocesso) e agenda o próximo job.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna | `Sources.scanWatermarkTo` | = `windowTo` do último SCAN COMPLETED | `SELECT SCANWATERMARKTO FROM ..._MAV_CONTEXT_SOURCES` |
| Coluna | `Sources.apiBudgetTokens` | decresce por página; refill integral após `apiBudgetRefillAt` | SELECT antes/depois de um scan |
| Linha | `Jobs` kind=SCAN | próximo QUEUED com `scheduledAt ≈ fecho + cadência`; `windowFrom/To` preenchidos | `SELECT KIND, STATUS, SCHEDULEDAT, WINDOWFROM, WINDOWTO FROM ..._MAV_CONTEXT_JOBS` |
| Registry | `executors.registeredKinds()` | `['SCAN']` no log de boot do worker | `cf logs mav-context-engine-worker --recent \| grep executoresRegistrados` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| @sap-cloud-sdk/connectivity | `getDestination({destinationName})` | destination object OU **null** (não lança) | anotar `node_modules/...:linha` na ETAPA 0.5 |
| @sap-cloud-sdk/http-client | `executeHttpRequest(dest, {timeout})` | timeout → reject `code:'ECONNABORTED'` | Sentinel `connector-http-config.js:38-42` (produção) |
| Audit Log Retrieval | `GET /auditlog/v2/auditlogrecords` | header `paging: handle=…`; corpo array direto | probe ETAPA 0.4 (colada) |

### Sintomas esperados se quebrar

| Sintoma observável | Provável elo quebrado |
|---|---|
| Job SCAN eterno em retry com `destination_not_found` | destination sem o nome exato da Source / binding -destination ausente |
| `Events` vazio com scan `COMPLETED` e `records=0` | janela no futuro (fuso) ou formato de tempo com ms/Z na requisição |
| Watermark nunca avança com scans COMPLETED | guard anti-retrocesso invertido (M1) ou UPDATE sem linha (ID errado) |
| `deduped` = total em toda execução | payloadHash instável (stringify não-determinístico) |
| Fila enche de SCANs da mesma fonte | predicado anti-duplicação do scheduleNext/recovery (M3) |

### Comandos de smoke profundo

```bash
# 1) Estado da fila e janelas por fonte (túnel runbook §4)
SELECT KIND, STATUS, ATTEMPTS, SCHEDULEDAT, WINDOWFROM, WINDOWTO, LASTERROR FROM <schema>.MAV_CONTEXT_JOBS ORDER BY MODIFIEDAT DESC LIMIT 10;
# 2) Eventos reais mais recentes (eventType dentro de NORMALIZED — não há coluna)
SELECT ACTORID, OCCURREDAT, SUBSTRING(NORMALIZED,1,120) FROM <schema>.MAV_CONTEXT_EVENTS ORDER BY OCCURREDAT DESC LIMIT 10;
# 3) Orçamento/watermark da fonte
SELECT DESTINATIONNAME, ENABLED, SCANWATERMARKTO, APIBUDGETTOKENS, APIBUDGETREFILLAT FROM <schema>.MAV_CONTEXT_SOURCES;
```

### Cobertura runtime conhecida

- **Suíte default:** test-scan-pipeline.js cobre TC-CTX-5/10/17 + TC-F4-3/4/5 com leitor stub (sqlite).
- **Smoke manual obrigatório:** cadeia 1.3 completa contra o Audit Log real (ETAPA 10) — paginação por handle e OAuth só existem lá.
