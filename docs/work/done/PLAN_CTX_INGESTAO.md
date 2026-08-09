# PLAN — F4: Ingestão pull (AUDITLOG fim-a-fim) + Normalize + política de SCAN

**TL;DR:** Dar ao produto a primeira ingestão REAL: o executor `SCAN` (registry do worker deixa de ser vazio) lê a **destination BTP** da fonte (ADR-0019 vira runtime — Destination Service entra no mta), pagina o **Audit Log do BTP** por janela com watermark+overlap (P3) e **orçamento por fonte** (L7), normaliza para o **vocabulário canônico de eventos** (o contrato que os packs da F2 já usam) e grava `Events` com dedupe estrutural; o fecho grava o watermark e **agenda o próximo SCAN** (`scheduleNext`), com **`recovery`** reinserindo cadeia quebrada em ≤ 10 min (TC-CTX-10, recebido da F3). Os campos `PENDENTE-CONSUMIDOR(F4)` saem do comentário — chegou o call site. **Base de harvest do Sentinel** (master §1.5-①, P9): conector AUDITLOG, http-config e contrato de normalização entram copiados e adaptados — código já testado em produção, com a probe de contrato ainda bloqueadora. **S4_PRIVATE e a porta push Event Mesh vão para a F4b** (§0.1): dependem de sistemas do operador que não existem hoje, e o DoD deste repo não arquiva par com runtime pendente.
**Status:** **Executado** *(aprovado em 2026-08-08 — "concordo, prossiga, com o prompt e execução da F4"; executado e validado em runtime no mesmo dia)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME (2026-08-08)
>
> **Entregue:** pipeline pull fim-a-fim em us10-001. Numa assinatura real, a fonte apontando para a destination `MAV.connectorType=AUDITLOG` foi varrida pelo worker: **454 registros reais do Audit Log lidos em 1 página, 452 `Events` inseridos, 2 deduplicados**, watermark gravado (`2026-08-08T15:51:24.802Z`), próximo SCAN agendado (`+60 min`) e orçamento consumido (`120 → 118`, refill às 16:35). A 2ª execução usou `windowFrom = watermark − overlap` **exato** (15:49:59.794 − 5 min = 15:44:59.794) — a P3 deixou de ser desenho e virou medição. O motor da F2 casou dado real: `trust.created` 1/456 e `rolecollection.created` 10/456. O vocabulário canônico produziu **16 tipos distintos** sobre 456 eventos. Suíte 13/13; mutações M1–M5 provadas com reversão conferida por hash.
>
> **O que a execução ensinou (o valor da porta 3):** a suíte local ficou **verde o tempo todo** enquanto três defeitos reais viviam no caminho de produção — todos só visíveis contra HANA/BTP:
> 1. **`cds.model` não é carregado por `cds.connect.to('db')`** (F10, crítico): num processo próprio o CQN degrada a SQL genérico, o HANA devolve colunas MAIÚSCULAS e Boolean 1/0, e **toda fonte era tratada como desabilitada** — job `COMPLETED` sem ler nada, sem erro. A F3 escapou por acidente (só usava SQL cru com alias quotado); a F4 foi a primeira a usar CQN no worker. → pitfall §3.0a, `TC-F4-7` (teste de **ordem**), mutação M4. O próprio script de diagnóstico caiu nisso depois — confirmação cruzada de que a regra vale para todo processo próprio.
> 2. **Additional Properties vivem em `originalProperties.destinationConfiguration`** (F11): a destination correta do operador era recusada com `destination_missing_contract`. A **fixture do teste era o problema** — plana demais, deixava o defeito passar. → pitfall §4.9, fixture refeita no shape real, mutação M5.
> 3. **Token Service URL sem `/oauth/token`** (F12, config): o SDK posta na raiz do domínio e recebe **200 com página de erro de CSRF**; o sintoma (`Failed to build headers`) não aponta o campo. Hipótese **provada em runtime antes** de pedir a mudança ao operador. → runbook §5.2 com o diagnóstico de 1 min.
>
> **Achado de produto que só a medição revelaria:** a regra "Service key emitida" do pack baseline estava **morta desde a F2** — casava `servicekey`, mas o BTP registra service keys como *service bindings* (os dados reais trazem **20× `service-binding.changed`**). O pack foi corrigido e ganhou teste `PACK×TABELA` que quebra a suíte se qualquer regra casar tipo que nenhum mapper emite. A correção, porém, **não retroage** ao tenant que já instalou → `DT-CTX-PACK-UPGRADE-01` (aguardando decisão de produto).
>
> **Divergências do plano, todas para melhor:** o vocabulário ficou **object-first** (`user.created`, `trust.updated`) em vez de category-first, porque a medição achou operação de 1ª classe (`object.id.crudType`; nome do evento XSUAA em `data.message`) — e isso manteve o pack da F2 válido por construção. A leitura virou **streaming por página** (normalize+INSERT no `onPage`): orçamento estourado no meio deixa o que já entrou, como a P4 prometia. E `scheduleNext` precisou excluir o **próprio** job do predicado anti-duplicação — sem isso ele nunca agendaria em produção (o fecho roda antes do `complete()`), defeito que o TC-F4-4 pegou antes do deploy.
**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §3.3/§4.2/§8-F4 · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.5 (com a emenda da §0.1) · F3 executada ([`done/PLAN_CTX_JOB_ORCHESTRATION.md`](PLAN_CTX_JOB_ORCHESTRATION.md)) · ADRs [0017](../../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) (duas portas; push é aditivo — §3), [0019](../../architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md) (destination como cadastro; `MAV.*`), [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (política no service que enfileira), [0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (probe de contrato no HANA/API real) · Lições **L3** (janela), **L7** (orçamento) do [pitfalls](../../standards/pitfalls.md).
**Escopo:** Conector `AUDITLOG` | Leitor de destinations (runtime do ADR-0019) | Normalize + vocabulário canônico | Executor SCAN + `scheduleNext`/`recovery` | Orçamento por fonte | Schema (descomentar blocos F4) | MTA (`-destination`) | Testes | Docs/API. **Sem** S4_PRIVATE e **sem** porta push Event Mesh (→ F4b, §0.1), **sem** classificação/notificação (F5 — o SCAN desta frente termina em `Events`), **sem** UI.
**Arquivos afetados:**
- `db/schema.cds` — **descomentar** `Sources.scanWatermarkTo/scanLookbackMinutes/apiBudgetTokens/apiBudgetRefillAt` e `Jobs.windowFrom/windowTo` (call site chegou); nenhuma entidade nova
- `srv/lib/destinations.js` — **NOVA**: leitura de destination via Destination Service + validação do contrato `MAV.*` (ponto único; ADR-0019)
- `srv/connectors/auditlog.js` — **NOVA**: cliente do Audit Log Retrieval API (paginação por handle, janela, orçamento, GET-only)
- `srv/connectors/normalize.js` — **NOVA**: registry FECHADO de mappers `connectorType → normalizador`; vocabulário canônico de `eventType`
- `srv/connectors/scan.js` — **NOVA**: executor `SCAN` (orquestra destination→leitura→normalize→Events→watermark) + política `scheduleNext`/`recovery`
- `srv/connectors/index.js` — **NOVA**: `registerAll()` — registra executor e política no boot do worker
- `srv/worker/policies.js` + `srv/worker/index.js`/`loop.js` — registry de políticas por tenant + timer periódico (mecânica genérica; a política em si vive em `connectors/scan.js`)
- `srv/lib/errors.js` — códigos novos (`destination_*`, `source_budget_exhausted`)
- `mta.yaml` — resource `mav-context-engine-destination` (`destination`/`lite`) + require em `srv` e `worker`
- `package.json` — deps novas `@sap-cloud-sdk/connectivity` ^4 e `@sap-cloud-sdk/http-client` ^4 (§4.1)
- `test/lib/test-normalize.js`, `test/lib/test-destinations.js`, `test/integration/test-scan-pipeline.js` — **NOVOS**
- `docs/api/02_Ingestao_e_Fontes.md` (+ vocabulário canônico) + coleção; `docs/runtime/job-queue.md` e runbook atualizados *(master §8/§1.5/§3.3 e ROTEIRO §4.5/§4.5b já emendados na revisão de 2026-08-08 — §0.1)*

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A conexão vive na destination** (ADR-0019, Aceita): o conector resolve `destinationName` em runtime via Destination Service e valida `MAV.connectorType` na leitura — primeira frente em que o contrato `MAV.*` é exercido de verdade | Resource `destination`/`lite` no mta; leitura num **ponto único** (`srv/lib/destinations.js`) com cache curto; destination sem `MAV.connectorType` ou com tipo ≠ da fonte → falha tipada do scan (nunca leitura às cegas) |
| P2 | **Política no service que enfileira** (ADR-0016 §4): `scheduleNext` e `recovery` vivem em `connectors/scan.js`; o worker ganha apenas a MECÂNICA genérica de "políticas periódicas por tenant" (registry + timer, análogo aos executors) | Fila e worker continuam sem saber o que é SCAN; a F5/F6 registram suas políticas no mesmo mecanismo se precisarem |
| P3 | **Janela por watermark com overlap** (master P3): primeira execução lê `[now − scanLookbackMinutes, now]`; seguintes leem `[watermark − scanOverlapMinutes, now]`; o fecho grava `scanWatermarkTo = windowTo` **antes** de agendar o próximo | Gap impossível por construção (overlap); duplicata absorvida pela UNIQUE de `Events` (dedupe é ESTRUTURAL, não lógica) |
| P4 | **Orçamento por fonte** (L7): token bucket por `Sources` — `apiBudgetTokens` decrementa por página lida; refill integral quando `now ≥ apiBudgetRefillAt` (+1 h). **Orçamento esgotado no meio da janela → o job FALHA com retry e NÃO grava watermark** — a janela inteira re-executa depois; a UNIQUE absorve o que já entrou | Sem watermark parcial (que exigiria rastrear posição intra-janela numa API sem ordenação garantida); o custo é reler páginas já pagas — aceito e limitado pelo próprio bucket |
| P5 | **Vocabulário canônico de `eventType` é contrato do produto**: os mappers traduzem o formato da fonte para o vocabulário (documentado na doc de API); os content packs casam o vocabulário, nunca o formato cru | O pack `btp-audit-baseline` (F2) permanece válido **por construção**; fonte nova = mapper novo no registry FECHADO de `normalize.js`, nunca regra reescrita |
| P6 | **Somente leitura no nível da conexão** (P12/Plano B — parcial nesta frente): o cliente HTTP dos conectores expõe **apenas GET** (guarda estrutural + teste que varre `srv/connectors/`); o POST do token OAuth é interno ao SDK (§4.1), fora do nosso código — a guarda fica sem exceção | A recusa de credencial por ESCOPO no onboarding exige inspeção de token/config por conector — entra na F4b junto do segundo conector, quando haverá dois casos reais para generalizar (registrado no §0.1) |
| P7 | **Minimalismo (invariante 11, regra fechada)**: descomentam-se APENAS os blocos `PENDENTE-CONSUMIDOR(F4)`; `JobStatus.CANCELLED` (F6) e os demais permanecem comentados | `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` cai de 4 para 1 |
| P8 | **Paridade de contrato (ADR-0020 norma 3)**: o shape REAL do Audit Log Retrieval API (paginação por handle, formato de registro, janela) é medido por **probe na ETAPA 0 do PROMPT** e colado antes do código do cliente | O Sentinel é referência funcional desse leitor (ROTEIRO §4.5), mas contrato se mede no ambiente alvo, nunca se herda de memória |
| P9 | **Harvest do Sentinel como base** (master §1.5-①, diretriz do operador 2026-08-08): `auditlog-connector.js`, `connector-http-config.js` e o contrato flat de normalização (`{message_uuid, time, user, category}` + helpers de `audit-rules.js`) entram **copiados e adaptados** — Destination `MAV.*` no lugar de credencial embutida, erros via `errors.js`, persistência via CQN. A **leitura dos arquivos-fonte** (`sentinel/srv/lib/connectors/`, comentários de post-mortem incluídos) é sub-passo obrigatório da Diretiva 3 nas ETAPAs do PROMPT que os adaptam | Código testado em produção reduz a superfície nova; a probe do P8 **permanece bloqueadora** (harvest documenta, não dispensa medição — regra 3 da §1.5); import cross-repo proibido (`grep "sentinel/"` → 0) |

### 0.1 Correção de premissa herdada — S4_PRIVATE e push Event Mesh saem desta frente (→ F4b)

O [ROTEIRO §4.5](../../ROTEIRO_IMPLEMENTACAO.md) fixa na F4 os conectores `AUDITLOG` **e** `S4_PRIVATE` (item 2) e a porta push Event Mesh (item 4), com pré-condição "Event Mesh e Cloud Connector disponíveis". **A pré-condição não se verifica**: não há sistema S/4 nem Cloud Connector configurados (nenhum registro no runbook/ROTEIRO §3 além do pré-requisito em aberto), e o entitlement de Event Mesh não está ativo (`cf marketplace` da F1 listou 5 ofertas; auditlog foi adicionado depois — nada de `enterprise-messaging`). O DoD deste repo **não arquiva par com runtime pendente** (`DT-VALIDATION-RUNTIME-PENDING` bloqueia), e nenhuma porta 3 é possível para S4/push sem esses sistemas.

O próprio ADR-0017 §3 fixa: **"push é aditivo — o produto funciona por completo sem Event Mesh"**. E o TC-CTX-18/23-integral pressupõem as duas portas vivas.

**Decisão:** esta frente entrega o pipeline pull **fim-a-fim com o conector AUDITLOG** (fonte real: o Audit Log do próprio subaccount provider — dados reais, API real, porta 3 real). `S4_PRIVATE`, porta push Event Mesh, TC-CTX-18 e a parte de escopo-de-credencial do TC-CTX-23 vão para a **F4b (`PLAN_CTX_INGESTAO_S4_PUSH`)**, com gatilho verificável: Cloud Connector conectado + sistema S/4 acessível + entitlements `enterprise-messaging`/`enterprise-messaging-hub` ativos (ROTEIRO §3). **Emendas já executadas na revisão deste PLAN (2026-08-08)**: master §8 tem a linha F4b, o ROTEIRO ganhou a §4.5b (com o gatilho) e o master §3.3 registra a extensibilidade de fonte como requisito de arquitetura — Event Mesh + S/4HANA seguem garantidos no portfólio. F5 depende de **F4** (o pipeline e `Events` reais existem), não de F4b.

---

## 1. Contexto

### 1.1 Estado atual

- Fila viva (F3): worker em produção com registry de executores **vazio** (`srv/worker/executors.js` — comentário aponta F4 para `SCAN`/`INGEST`); todo job termina `FAILED` com `no_executor_for_kind`.
- `db/schema.cds:99-104` — watermark/lookback/orçamento de `Sources` comentados (`PENDENTE-CONSUMIDOR(F4)`); `:216-219` — `Jobs.windowFrom/To` idem.
- `Events` (F2) com UNIQUE de idempotência `(source, nativeEventId, payloadHash)` — `db/schema.cds:190`; populada até hoje só por fixture.
- `Sources` guarda `destinationName` + cadência, sem nenhum leitor de destination — o contrato `MAV.*` do ADR-0019 nunca foi exercido em runtime (risco R8 daquele ADR).
- Motor da F2 pronto para consumir: `dryRunRule` avalia `Events`; o pack `btp-audit-baseline` (6 regras protegidas) casa `eventType` de um vocabulário que ainda não é produzido por ninguém.
- `platform-reader`/`job-queue` fixam o padrão de ponto único de SQL/driver; `errors.js` o de códigos snake_case.

### 1.2 Problema

O produto tem fila, motor e regras — e **zero eventos reais**. Nenhuma fonte é lida; o vocabulário que as regras casam não é emitido; o ADR-0019 promete resolução de destination em runtime que nunca aconteceu; `scheduleNext`/`recovery` (recebidos da F3 por emenda) ainda não existem, então nem cadência automática há. A F5 (classify/notify) é inviável sem esta frente.

### 1.3 Objetivo (verificável)

1. **Cadeia pull real em us10-001**: fonte apontando para destination `MAV.connectorType=AUDITLOG` (Audit Log do próprio subaccount) → SCAN executado pelo worker → `SELECT` bruto em `MAV_CONTEXT_EVENTS` mostra **registros reais de auditoria do BTP** com `eventType` canônico, `actorId` e `normalized` preenchidos; `Sources.scanWatermarkTo` gravado = `windowTo` do job.
2. **Cadência automática**: fecho do SCAN insere o próximo job `QUEUED` com `scheduledAt ≈ now + scanEveryMinutes` (colado por SQL); **TC-CTX-10**: fonte `enabled` com cadeia quebrada (fila vazia) ganha job novo em ≤ 10 min pelo `recovery`.
3. **Dedupe estrutural provado com dados reais** (TC-CTX-5): duas execuções com janelas sobrepostas → zero duplicatas em `Events` (contagem antes/depois + tentativas de INSERT recusadas contadas no log).
4. **Orçamento (TC-CTX-17)**: fonte com `apiBudgetTokens` baixo esgota no meio da janela → job `FAILED→retry` **sem** watermark gravado; após refill, a janela completa e o watermark avança.
5. **GET-only (TC-CTX-23a estrutural)**: teste varre `srv/connectors/` e falha se qualquer método de escrita HTTP aparecer fora do token endpoint.
6. O motor da F2 casa dados reais: `dryRunRule` de uma regra do pack sobre os `Events` ingeridos retorna `matched ≥ 1` (fecha o ciclo produto: fonte real → regra real).

---

## 2. Modelo de dados

**Sem entidade nova.** A mudança de schema é **descomentar** os blocos `PENDENTE-CONSUMIDOR(F4)` — os campos já foram desenhados na F2/F3 e agora têm call site:

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Sources.scanWatermarkTo`, `scanLookbackMinutes` | **Existentes (comentados) — DESCOMENTADOS neste PLAN** | `db/schema.cds:99-101` |
| `Sources.apiBudgetTokens`, `apiBudgetRefillAt` | **Existentes (comentados) — DESCOMENTADOS neste PLAN** | `db/schema.cds:102-104` |
| `Jobs.windowFrom`, `windowTo` | **Existentes (comentados) — DESCOMENTADOS neste PLAN** | `db/schema.cds:216-219` |
| `Sources`, `Events`, `Jobs`, `Rules`/`RuleVersions` | **Existentes** | `db/schema.cds` (F2/F3) |
| `destinations.js`, `connectors/*` | **NOVAS (criadas neste PLAN)** | `srv/lib/`, `srv/connectors/` |

Defaults na descompactação: `scanLookbackMinutes` default `1440` (primeira janela = últimas 24 h); `apiBudgetTokens` default `120` páginas/h (Sentinel operou o mesmo leitor nessa ordem de grandeza; ajustável por fonte). Upgrade de frota é aditivo (colunas novas em tabela existente).

---

## 3. Arquitetura — decisões

### 3.1 Onde o pipeline corta: SCAN termina em `Events` (decisão central)

| Critério | **A — SCAN = ler→normalizar→persistir; Classify é da F5 (escolhida)** | B — SCAN já avalia regras no fecho (pipeline completo agora) |
|---|---|---|
| Fronteira de frente | F4 prova ingestão com porta 3 própria; F5 prova classificação sobre dados que JÁ existem | F4 vira F4+F5 (~1.100 linhas), sem revisão intermediária |
| Contrato entre frentes | `Events` + vocabulário canônico — contrato estável e testável | Interno, sem costura visível |
| Validação do produto | O ciclo "fonte real → regra casa" já é provado AQUI via `dryRunRule` (objetivo 1.3-6), sem persistir `Findings` | idem, mas com o dobro de superfície nova de uma vez |

**B rejeitada:** porte (o master fixou F4≈600 e F5≈500 como frentes separadas — §8) e princípio de revisão por frente. **A escolhida** — invariante: o executor SCAN **não importa** `rule-evaluator` (grep no checklist); quem liga `Events` a `RuleVersions` é a F5.

### 3.2 Tabela de corrida — os caminhos novos sobre `Jobs`/`Sources` (por tenant)

Os caminhos da F3 (claim/renew/fecho/reaper — [F3 §3.2](PLAN_CTX_JOB_ORCHESTRATION.md)) permanecem intactos. Novos, todos no service de política (P2):

| Caminho | Periodicidade | Predicado de seleção | Estado que grava |
|---|---|---|---|
| `scheduleNext` (fecho do SCAN, dentro do executor) | evento, ~0 s pós-sucesso | fonte do job, `enabled=true` E **sem** `Jobs QUEUED/RUNNING` de SCAN para a fonte | INSERT `Jobs QUEUED` (`scheduledAt = now + scanEveryMinutes`) — linha nova, nunca regrava terminal |
| `recovery` (política registrada; timer do worker) | a cada 10 min × tenant | `Sources.enabled=true` **sem** `Jobs QUEUED/RUNNING` de SCAN | INSERT `Jobs QUEUED` (`scheduledAt = now`) — linha nova |
| gravação de watermark (fecho, antes do scheduleNext) | evento | `UPDATE Sources SET scanWatermarkTo=? WHERE ID=?` | watermark avança; nunca retrocede (guard `windowTo > watermark` atual) |

**Leitura mecânica.** O caminho comum é `scheduleNext` (~0 s após o fecho); `recovery` só alcança cadeia quebrada — crash entre o watermark e o INSERT, job FAILED terminal, ou fonte recém-habilitada — com atraso máximo de 10 min < piso de cadência de 15 min. **Corrida `scheduleNext` × `recovery`** (check-then-insert dos dois lados): janela de coincidência é o intervalo entre o check e o INSERT (~ms) dentro de um tick de 10 min; no pior caso nascem **2 jobs QUEUED da mesma fonte**, executados em sequência (o claim é 1 por vez por tenant) sobre janelas quase idênticas — o segundo lê e o dedupe estrutural descarta tudo (custo: 1 leitura extra de orçamento). **Divergência aceita**: frequência estimada < 1/semana em DEV, dano limitado pelo bucket; unicidade estrutural exigiria UNIQUE parcial por status, que não existe de forma portável.

### 3.3 Diagrama (ASCII)

```
BTP cockpit: destination "btp-audit-<sub>" (MAV.connectorType=AUDITLOG,
             OAuth2ClientCredentials do serviço auditlog-management)     [operador]
        │ resolvida em runtime (ADR-0019)
        ▼
srv/lib/destinations.js ── Destination Service (binding -destination)
        │ {url, token, MAV.*}   · valida contrato; cache 60 s; ponto único
        ▼
worker: executor SCAN (connectors/scan.js — registrado por connectors/index.js)
  1. carrega Source + destination; janela = [watermark−overlap | now−lookback, now]
  2. connectors/auditlog.js: GET paginado (handle) sob orçamento (P4) — GET-only (P6)
  3. connectors/normalize.js: registro cru → {eventType CANÔNICO, actorId, occurredAt,
     nativeEventId, payloadHash, normalized} — mapper por connectorType (registry fechado)
  4. INSERT Events linha a linha; UNIQUE violada = duplicata esperada (dedupe++, segue)
  5. fecho: UPDATE Sources.scanWatermarkTo = windowTo → scheduleNext (INSERT próximo job)
política recovery (worker/policies.js, tick 10 min): fonte enabled sem job → INSERT
```

---

## 4. Implementação

### 4.1 `srv/lib/destinations.js` — runtime do ADR-0019 (NOVA)

**Decisão (Revisão 2026-08-08, harvest P9):** a resolução usa **`@sap-cloud-sdk/connectivity`** (`getDestination({ destinationName })`) em vez de chamada manual ao Destination Service — é o padrão que o Sentinel opera em produção (destination-client + `connector-http-config.js`): o SDK cuida de binding, token OAuth do serviço, cache de token e refresh; o wrapper de **timeout** vem harvested do `connector-http-config.js`. Dependências novas registradas: `@sap-cloud-sdk/connectivity` ^4 e `@sap-cloud-sdk/http-client` ^4 (client HTTP dos conectores, injeção de auth da destination).

`resolve(name, expectedType)` → `getDestination` + validação **nossa** do contrato: destination inexistente → `destination_not_found`; `originalProperties['MAV.connectorType']` ausente → `destination_missing_contract`; diferente do esperado → `destination_wrong_connector`. Devolve `{ destination, connectorType, properties }`. Cache de 60 s por nome (o scan roda a cada ≥15 min; o cache existe para retries dentro do mesmo job — o cache de token é do SDK). Ponto único: nenhum outro arquivo resolve destination.

### 4.2 `srv/connectors/auditlog.js` — cliente do Audit Log Retrieval (NOVA)

`readWindow({ destination, windowFrom, windowTo, budget, logger })` → laço de `GET {url}/auditlog/v2/auditlogrecords?time_from&time_to` com paginação por **handle** (contrato exato — header/campo — medido pela probe da ETAPA 0 do PROMPT e colado lá antes desta implementação); cada página consome 1 token do `budget` (objeto injetado; esgotou → `throw source_budget_exhausted`); devolve `{ records, pages }`. **Base de harvest (P9):** laço de paginação e tratamento de janela adaptados do `auditlog-connector.js` do Sentinel (mesma API, contrato `fetchRecordsPaged` como referência de desenho). HTTP das chamadas **só GET** via `@sap-cloud-sdk/http-client` (P6) — o POST do token OAuth vive dentro do SDK, não no nosso código, o que deixa a guarda estrutural sem exceção.

### 4.3 `srv/connectors/normalize.js` — vocabulário canônico (NOVA)

Registry FECHADO `MAPPERS = { AUDITLOG: fn }` (padrão do `rule-evaluator`). O mapper AUDITLOG produz: `eventType` **canônico**, `actorId` (usuário do registro), `occurredAt` (time do registro), `nativeEventId` (uuid do registro), `payloadHash` (sha256 do registro cru), `normalized` (JSON plano: eventType + campos achatados que o avaliador lê). `normalize(connectorType, rawRecord)` → objeto pronto para `Events`; tipo sem mapper → throw tipado (nunca ingestão "meio certa").

**Ancoragem do vocabulário (Revisão 2026-08-08, mitiga o risco do pack v1):** a tabela `categoria/operação → eventType` parte das **categorias que o Audit Log emite de verdade** — o contrato flat do Sentinel (`{message_uuid, time, user, category}`, harvest P9) prova em produção que a API entrega `category` (`audit.security-events`, `audit.configuration`, `audit.data-access`, `audit.data-modification`) e que a operação fina vem do corpo da mensagem. O vocabulário canônico deriva daí: primeiro nível pela categoria real, segundo nível pela operação identificada (ex.: `security.login-failed`, `configuration.destination-updated`, `data-access.read`), com fallback documentado `audit.<category>` para o não mapeado. A tabela final é validada contra a **fixture da probe** (registros reais do subaccount, ETAPA 0) — e as regras do pack `btp-audit-baseline` (F2) são conferidas contra ela: `eventType` que nenhuma fonte emite é defeito do pack, corrigido nesta frente.

### 4.4 `srv/connectors/scan.js` — executor + política (NOVA)

- `executor(job, ctx)`: carrega `Source`; resolve destination (4.1) exigindo `AUDITLOG`; calcula janela (P3) e grava `windowFrom/To` na linha do job (colunas descomentadas); consome orçamento da fonte (lê/refill/decrementa em `Sources` — UPDATE com guard otimista); lê (4.2), normaliza (4.3), insere `Events` linha a linha com `isUniqueViolation` → `deduped++`; fecho: `UPDATE Sources SET scanWatermarkTo = windowTo WHERE ID=? AND (scanWatermarkTo IS NULL OR scanWatermarkTo < ?)` → `scheduleNext`.
- `scheduleNext(db, source, now)` e `recovery(db, now)` — INSERTs com o predicado da §3.2 (via CQN; contagens para log).
- `registerAll()` em `connectors/index.js`: `executors.register('SCAN', …)` + `policies.register('scan-recovery', recovery)`.

### 4.5 Worker: registry de políticas (mecânica genérica)

`srv/worker/policies.js` — `register(name, fn)`/`all()`, análogo a `executors.js` (nasce com 1 registro, feito pelo `connectors/index.js`). `worker/index.js`: `require('../connectors').registerAll()` no boot + timer `WORKER_POLICY_INTERVAL_MS` (default 600000) que percorre tenants ativos e executa cada política com `cds.tx({tenant})` — mesmo padrão do reaper (`loop.js` ganha `policyTick()`).

### 4.6 Ativos de plataforma (ato do operador, guiado na etapa de runtime)

Entitlement + instância `auditlog-management` (plano `default`) + service key; destination `btp-audit-<subaccount>` no cockpit (URL do retrieval, OAuth2ClientCredentials da key, `MAV.connectorType=AUDITLOG`); resource `mav-context-engine-destination` (`destination`/`lite`) criado pelo mta com require em `srv` e `worker`.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-F4-1 (unit) | Normalize: mapper AUDITLOG produz o vocabulário canônico | registros crus representativos (fixture da probe) | `normalize('AUDITLOG', raw)` | `eventType` canônico da tabela; hash estável; tipo sem mapper → throw `rule…/ingest_unknown_connector` |
| TC-F4-2 (unit) | Destination: contrato `MAV.*` validado | payloads de destination (ok, sem MAV, tipo errado) | `assertContract` | erros tipados `destination_missing_contract`/`destination_wrong_connector` |
| TC-F4-3 (unit) | Janela por watermark | fonte com/sem watermark | cálculo | 1ª: `[now−lookback, now]`; seguintes: `[wm−overlap, now]`; nunca futuro |
| TC-CTX-5 (integr.) | Dedupe estrutural com janelas sobrepostas | leitor stub com 30 registros; 2 execuções com overlap | executor 2× | `Events` = 30 (zero duplicatas); 2ª execução loga `deduped > 0`; watermark = windowTo da 2ª |
| TC-CTX-10 (integr.) | Recovery insere cadeia quebrada | fonte `enabled`, fila vazia | `policyTick()` | job `SCAN QUEUED` novo; com job já `QUEUED`, **não** duplica |
| TC-CTX-17 (integr.) | Orçamento esgota → sem watermark; refill → completa | budget=2, leitor stub de 5 páginas | executor; avança relógio; executor | 1ª: `FAILED→retry`, watermark **inalterado**; pós-refill: completa e watermark avança |
| TC-F4-4 (integr.) | `scheduleNext` agenda e não duplica | fecho de SCAN ok | executor | próximo job `QUEUED` com `scheduledAt ≈ now+cadência`; fecho repetido não insere 2º |
| TC-CTX-23a (estrutural) | GET-only nos conectores | — | varre `srv/connectors/` + `srv/lib/destinations.js` | nenhum `method: 'POST'\|PUT\|PATCH\|DELETE` — **0 exceções** (o token OAuth é interno ao SDK, §4.1) |
| TC-F4-5 (integr.) | Watermark nunca retrocede | watermark adiantado | executor com janela antiga | `scanWatermarkTo` inalterado (guard `<`) |

Mutações (PROMPT §6.7): M1 — remover o guard anti-retrocesso do watermark → TC-F4-5; M2 — remover o decremento de orçamento → TC-CTX-17; M3 — remover o predicado "sem QUEUED/RUNNING" do recovery → TC-CTX-10 (caso de não-duplicação).

### 5.2 Cadeia de observação — auditoria do BTP vira evento consultável

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Destination resolvida | log do worker: `destination btp-audit-… ok (AUDITLOG)` | `destinations.js` / cockpit |
| 2 | Leitura paginada real | log: `scan source=… window=[…] pages=N records=M deduped=K budget=…` | probe da ETAPA 0 (handle) |
| 3 | Eventos persistidos | **SQL bruto** (runbook §4): `SELECT EVENTTYPE, ACTORID, OCCURREDAT FROM …MAV_CONTEXT_EVENTS ORDER BY OCCURREDAT DESC` → registros REAIS do subaccount | normalize/mapper |
| 4 | Watermark + próxima execução | SQL: `Sources.scanWatermarkTo` = windowTo; `Jobs` com próximo `QUEUED` | fecho do executor |
| 5 | Motor casa dado real | `dryRunRule` (F2) de regra do pack → `matched ≥ 1` | vocabulário (P5) |
| 6 | Renderização final | **F7** — cadeia desta frente termina no OData/SQL, por desenho | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Contrato do Retrieval API divergir do presumido (paginação por handle, formato de time, campos do registro) | Cliente nasce errado | **Probe bloqueadora na ETAPA 0 do PROMPT** contra a API real (mesmo padrão F2/0.4), shape colado antes de codar (ADR-0020 n3); Sentinel é referência funcional, nunca contrato |
| R2 | `auditlog-management` sem plano bindável na região (cicatriz BR10 do Sentinel) | Sem credencial de leitura | `cf marketplace -e auditlog-management` na ETAPA 0; indisponível → ABORTAR para decisão do operador (não há fallback honesto) |
| R3 | Volume de auditoria do subaccount DEV ser minúsculo (matched=0 no objetivo 1.3-6) | Cadeia 5 sem prova | O próprio smoke GERA eventos auditáveis (criar service key de teste, login etc.); lookback de 24 h; se ainda assim vazio, objetivo 1.3-6 aceita `evaluated>0` com `matched=0` documentado + regra ad-hoc `IS_SET` casando |
| R4 | Corrida `scheduleNext`×`recovery` duplicando job | 1 leitura extra | §3.2: divergência aceita, dano limitado pelo bucket; predicado anti-duplicação nos dois INSERTs |
| R5 | Orçamento re-lendo janelas grandes no retry (P4) | Consumo repetido | Backoff da fila espaça retries; bucket limita o teto/h; janela máx = lookback (24 h) na 1ª execução |
| R6 | Refill/decremento de orçamento com corrida entre jobs da mesma fonte | Bucket furado | UPDATE otimista com guard (`WHERE apiBudgetTokens = ?` estilo claim da F3); 1 SCAN por fonte por vez na prática (§3.2) |
| R7 | Destination editada no cockpit no meio do scan (credencial trocada) | Falha transitória | Cache de 60 s + retry da fila; falha tipada aparece em `lastError` |

---

## 7. Checklist

- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **1** (só `CANCELLED`/F6) · `npx cds compile db` exit 0 · 3 fronteiras da Diretiva 9 (F1) verdes
- [ ] Registry de executores deixou de ser vazio **por call site real**: `grep -n "register('SCAN'" srv/connectors/index.js` → 1 (e `grep -cE "register\('(DIGEST\|EXPORT\|INGEST)'" srv/` → 0)
- [ ] Guarda E call site (mutações provadas): anti-retrocesso do watermark `connectors/scan.js:<linha>` E fecho `:<linha>`; orçamento `auditlog.js:<linha>` E `scan.js:<linha>`; anti-duplicação do recovery `scan.js:<linha>` E TC-CTX-10
- [ ] GET-only: `grep -rnE "method:\s*['\"](POST|PUT|PATCH|DELETE)" srv/connectors/ srv/lib/destinations.js` → **0 hits** (token OAuth interno ao SDK — §4.1; TC-CTX-23a cobre por teste)
- [ ] SCAN não importa o avaliador (§3.1): `grep -rn "rule-evaluator" srv/connectors/` → 0
- [ ] SQL cru continua nos 2 pontos únicos da F3: `grep -rnE "db\.run\((\`|')" srv/ | grep -vE "lib/job-queue.js|lib/platform-reader.js"` → 0 — o alvo é SQL em STRING; `db.run(<CQN>)` dos conectores é CQL e não conta *(grep refinado na execução: o original casava também chamadas CQN)*
- [ ] Probe do Retrieval API colada no PROMPT (ETAPA 0) **antes** do código de `auditlog.js` — item grepável: "shape medido em `<data>`"
- [ ] Vocabulário canônico documentado em `docs/api/02_Ingestao_e_Fontes.md` e igual ao emitido: teste TC-F4-1 compara com a tabela exportada do mapper
- [ ] `npm test` → 0 FAIL (suítes F0–F3 sem regressão) · `npm run lint:docs` exit 0 · emendas de 2026-08-08 presentes: `grep -c "F4b" docs/work/PLAN_CTX_MASTER.md docs/ROTEIRO_IMPLEMENTACAO.md` → ≥1 cada e `grep -c "1.5" docs/work/PLAN_CTX_MASTER.md` → ≥1 (catálogo de harvest)
- [ ] Harvest sem import (P9): `grep -rn "sentinel/" srv/ db/ test/` → 0; sub-passo de leitura dos fontes do Sentinel registrado nas ETAPAs do PROMPT que adaptam código harvested (Diretiva 3)
- [ ] Runtime us10-001: objetivos 1.3-1..6 com outputs colados; upgrade de frota re-medido (runbook)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Emendas master/ROTEIRO — **já aplicadas na revisão de 2026-08-08** (§0.1); a ETAPA 0 do PROMPT apenas confere por grep (F4b no §8, §1.5, §4.5b) | *(feito)* |
| 1 | Schema: descomentar blocos F4 + compile + fronteiras | `db/schema.cds` |
| 2 | Deps SDK (§4.1) + `destinations.js` + errors novos + unit TC-F4-2 | `package.json`, `srv/lib/destinations.js`, `srv/lib/errors.js`, `test/lib/test-destinations.js` |
| 3 | `normalize.js` (vocabulário canônico) + unit TC-F4-1 | `srv/connectors/normalize.js`, `test/lib/test-normalize.js` |
| 4 | `auditlog.js` (cliente paginado GET-only, pós-probe) | `srv/connectors/auditlog.js` |
| 5 | `scan.js` (executor + scheduleNext/recovery) + `policies.js` + wiring no worker | `srv/connectors/scan.js`, `srv/connectors/index.js`, `srv/worker/policies.js`, `srv/worker/{index,loop}.js` |
| 6 | Integração (TC-CTX-5/10/17, TC-F4-4/5, TC-CTX-23a) + mutações M1–M3 | `test/integration/test-scan-pipeline.js` |
| 7 | MTA (`-destination`) + build | `mta.yaml` |
| 8 | Doc de API (vocabulário + fontes) + coleção + runtime doc/runbook | `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/*`, `docs/runtime/job-queue.md`, runbook |
| 9 | Deploy + ativos do operador (auditlog-management + destination) + cadeia real 1.3 | execução |
| 10 | Reavaliar DT-CTX-TIER-FLOOR-01 (leitor de settings?) + registries + arquivamento | registries + par |

---

**§9 Frontend — não se aplica:** a F4 é pipeline de ingestão, sem app UI5 (a UI de fontes/eventos nasce na F7; a superfície desta frente termina em `Events` + logs + SQL).
