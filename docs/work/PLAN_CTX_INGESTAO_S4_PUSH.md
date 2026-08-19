# PLAN — Porta push Event Mesh (F4b): a única integração S/4HANA do produto

**TL;DR:** Materializa a porta **push** do [ADR-0017](../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) — S/4HANA (privado ou cloud) emite eventos de negócio **outbound** para o Event Mesh na subaccount do assinante, e o Event Mesh entrega por **webhook CloudEvents** num endpoint do CTX que valida origem/assinatura, enfileira **`INGEST`** (fila única, executor novo) e converge no MESMO pipeline do pull (Normalize → Classify → digest), com dedupe pela UNIQUE de `Events`. É a **única porta S/4 do produto** ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) — sem Cloud Connector, sem credencial de ERP custodiada pelo provider, cliente escolhe o que emite) e a **prova prática** da promessa de extensibilidade do master §3.3: fonte push nova = registro + mapper, zero edição em scan/digest. Resultado observável: CloudEvent válido → `Events` + `Findings`; origem inválida → recusa tipada; replay → dedupe silencioso (TC-CTX-18) e nenhuma escrita a sistema conectado em nenhum fluxo (TC-CTX-23).
**Status:** Planejado *(aprovado pelo operador em 2026-08-19 — aprovação antecipada deliberada: o PROMPT foi derivado em 2026-08-19 a pedido do operador e a EXECUÇÃO permanece travada no gatilho do cabeçalho — a ETAPA 0.0 dele aborta sem instância real de Event Mesh)*
**Dependências:** F4 executada ([PLAN_CTX_INGESTAO](done/PLAN_CTX_INGESTAO.md)) · [ADR-0017](../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) (decisão-mãe: duas portas, convergência total, push aditivo) · [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (Event Mesh como única porta S/4) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única; `INGEST` já declarado em `JobKind`) · [ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) (catálogo ganha `S4HANA`) · [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (custódia na conta do cliente — aqui estendida ao segredo do webhook) · [PLAN_CTX_OCP_MOTOR](done/PLAN_CTX_OCP_MOTOR.md) (allowlist de kinds: `INGEST` previsto com frente dona — `test/lib/test-registry-coverage.js:55`)
**Gatilho de EXECUÇÃO (ROTEIRO §4.5b — conferível):** S/4 do cliente com event enablement (emissão outbound) + entitlements `enterprise-messaging` (instância) e `enterprise-messaging-hub` (cockpit) atribuídos na subaccount do assinante. **Este PLAN pode ser aprovado antes do gatilho; o PROMPT só executa com o gatilho disparado** — sem instância real de Event Mesh a porta 3 do DoD não fecha, e frente não entra em execução sabendo que não fecha ([ROTEIRO §4.5d](../ROTEIRO_IMPLEMENTACAO.md), mesmo princípio). Enquanto isso a frente fica registrada aqui e no portfólio (master §8) — **Event Mesh + S/4HANA não saem do roadmap**.
**Escopo:** Schema (`Sources` — regime push) · Service (endpoint webhook + guards de escrita) · Worker/Connectors (executor `INGEST`, registry push, mapper) · Catálogo (`S4HANA`/`S4_EVENTS`) · Testes · Docs de API + requests. **Sem app UI5** (§9 do template removida — onboarding de fonte push usa o wizard existente da F7 com o mesmo contrato de `Sources`; ajuste de UI, se necessário, é frente própria). **Fora de escopo (declarado):** consumo AMQP (rejeitado §3.1); leitor pull de S/4 (**anti-catálogo** — ADR-0029); tópicos de saída/emissão de eventos PELO produto (P12 — o CTX só consome); SuccessFactors/Ariba (sem base de catálogo — master §3.3); watchdog de silêncio ([PLAN_CTX_WATCHDOG_SILENCIO](done/PLAN_CTX_WATCHDOG_SILENCIO.md) — sinergia declarada: ele é a detecção de silêncio TAMBÉM para fontes push, sem nada a fazer aqui).
**Arquivos afetados:**
- `db/schema.cds` — `Sources`: `destinationName` vira nullable, colunas novas `connectorType` (declarado no regime push) e `pushCredentialHash` (§2)
- `srv/server.js` — **NOVO**: bootstrap CAP com a rota webhook `/ingest/em/...` (handshake + POST CloudEvents, fora do OData)
- `srv/connectors/push.js` — **NOVO**: registry `PUSH_TYPES`, validação de CloudEvent, verificação de segredo, enfileiramento `INGEST`
- `srv/connectors/ingest.js` — **NOVO**: executor `INGEST` (normalize → INSERT dedupado → `classifyPending`)
- `srv/connectors/index.js` — call sites: `executors.register('INGEST', …)` + exposição do registry push
- `srv/connectors/normalize.js` — mapper `S4_EVENTS` (CloudEvent → modelo comum) + regra determinística de derivação de `eventType`
- `srv/connectors/check.js` — probe `S4_EVENTS` (completude de configuração; **zero chamada externa**)
- `srv/service.js` — guards de escrita do regime push em `Sources` (XOR pull/push, credencial gerada em action, `'***'` no read)
- `srv/catalog/system-types.v1.json` — tipo `S4HANA` novo com fonte `S4_EVENTS` + pré-requisito de event enablement por variante (privado × cloud)
- `test/lib/test-push-port.js` — **NOVO**: bateria TC-S4P; `test/lib/test-registry-coverage.js` — allowlist `INGEST` **removida** (vence junto com o executor)
- `docs/api/02_Ingestao_e_Fontes.md` + `docs/api/requests/ingestao.http` — endpoint, tópicos, exemplos de CloudEvent, receita de configuração do webhook
- `docs/ROTEIRO_IMPLEMENTACAO.md` — §4.5b marcada entregue no fecho

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **[ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (operador, 2026-08-10): Event Mesh é a ÚNICA porta S/4** — `S4_PRIVATE` está no anti-catálogo; túnel proibido sem exceção | Nenhum código, doc ou catálogo menciona leitura pull de S/4; a publicação é conexão outbound DO cliente; o provider não custodia credencial do ERP |
| P2 | **[ADR-0017](../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md): convergência total** — push valida e **enfileira `INGEST`**; dali em diante o caminho é o mesmo do pull | O handler HTTP não processa inline: grava job e responde; Normalize/Classify/digest não ganham NENHUM ramo novo |
| P3 | **P12 do master (plano B)**: consumo de eventos é leitura; assinatura/configuração de tópicos é runtime do produto (isenção explícita) | O CTX nunca chama API do S/4 nem do broker para ESCREVER em objeto observado; TC-CTX-23 integral é critério de saída |
| P4 | **`INGEST` já declarado** em `JobKind` (`db/schema.cds:61`) com allowlist estrutural apontando a frente dona (`test/lib/test-registry-coverage.js:55`) | "Declarar é ligar" foi deliberadamente adiado pela allowlist; esta entrega registra o executor E **remove a entrada da allowlist** — deixá-la é falha da suíte (`allowlist vencida`) |
| P5 | **Instância do Event Mesh vive na subaccount do ASSINANTE** (entitlements do gatilho; espírito do ADR-0023) | O S/4 do cliente autentica no broker DO cliente; o CTX só recebe o webhook — nenhum binding de Event Mesh no MTA do provider |
| P6 | **Extensibilidade é a prova, não só a promessa** (master §3.3, Revisão 7) | Critério estrutural: `git diff` da entrega não toca `scan.js`/`digest.js`/`loop.js`; fonte push nova = entrada em `PUSH_TYPES` + mapper + probe |
| P7 | Inglês canônico ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)); catálogo `pt`+`en` (TC-F7-15) | Entradas novas do catálogo nascem bilíngues |

### 0.1 Correção de premissa herdada

O catálogo servido hoje (`srv/catalog/system-types.v1.json`) **não tem** o tipo `S4HANA` — os tipos são `BTP_SUBACCOUNT`, `BTP_GLOBAL_ACCOUNT`, `IAS`, `CPI`, `OTHER` (medição 2026-08-19). O box do [ROTEIRO §4.5d](../ROTEIRO_IMPLEMENTACAO.md) (`S4HANA → S4_EVENTS via Event Mesh`) descreve o **alvo**, não o estado: a entrada nasce NESTA entrega, `available` junto com o conector (contrato TC-F7-12: `available` sem conector no registry quebra a suíte — o flip é na mesma etapa).

---

## 1. Contexto

### 1.1 Estado atual (com âncora)

- **Pipeline pull completo** (F4/F5): `SCAN` → `READERS` (`srv/connectors/readers.js:23`) → `MAPPERS` (`srv/connectors/normalize.js:205`) → `INSERT Events` com UNIQUE `[source, nativeEventId, payloadHash]` (`db/schema.cds:415`) → `classifyPending` (`srv/lib/classifier.js:248`) → digest (L1).
- **Fila única pronta para push**: `JobKind.INGEST` declarado (`db/schema.cds:61`); `Jobs.payload : LargeString` existente (`db/schema.cds:433` — "parâmetros do executor, opaco para a fila"); executor **não** registrado (allowlist estrutural em `test/lib/test-registry-coverage.js:55` com a mensagem `'F4b — porta push Event Mesh; o executor chega com a frente'`).
- **`Sources` é pull-only por construção**: `destinationName : String(200) not null` + UNIQUE (`db/schema.cds:169/156`); o `connectorType` NÃO é coluna — é resolvido da property `MAV.connectorType` da destination (ADR-0023). Fonte push não tem destination → o eixo de identidade do tipo precisa de regime próprio (§3.3).
- **Sem bootstrap custom**: `srv/server.js` não existe — todo endpoint atual é OData do CAP. Webhook do Event Mesh exige handshake HTTP (`OPTIONS` com `WebHook-Allowed-Origin`) e `POST` fora da semântica OData.
- **Probes estruturais**: `PROBES` (`srv/connectors/check.js:107`) com paridade exigida por `test/lib/test-source-check.js`; catálogo com contrato `available ⇒ conector existe` (TC-F7-12).

### 1.2 Problema

O produto não tem NENHUMA visão de S/4HANA — e o caminho pull planejado originalmente (`S4_PRIVATE`) foi **removido do portfólio** por compliance (ADR-0029): túnel do Cloud Connector terminaria em território do provider. A única postura compatível com o modelo partner-managed é o cliente **emitir** (outbound, credencial do broker custodiada por ele, escolhendo o que sai) e o produto **receber**. O ADR-0017 desenhou essa porta desde o início; falta materializá-la — e ela é também a prova de que "fonte nova não toca o pipeline" vale para o eixo push.

### 1.3 Objetivo (verificável)

- `POST /ingest/em/<subdomain>/<sourceId>` com CloudEvent válido e segredo correto → `202`, job `INGEST` `QUEUED`; após o tick: linha em `Events` (`nativeEventId = ce.id`), `Finding` se regra ativa casar (TC-CTX-18).
- O MESMO CloudEvent reenviado (replay do broker) → `202` e **zero** linha nova (UNIQUE absorve — dedupe pull×push incluído).
- Segredo errado / fonte inexistente / fonte `disabled` → recusa tipada (401/404/409 da família, sem stack); CloudEvent malformado → `422` tipada.
- `OPTIONS` de handshake → `200` com `WebHook-Allowed-Origin` ecoado.
- `git diff --stat` da entrega: `scan.js`, `digest.js`, `loop.js` **intocados** (P6).
- TC-CTX-23: nenhuma requisição outbound a sistema conectado em nenhum fluxo novo (o handler e o executor não abrem conexão alguma para fora).

---

## 2. Modelo de dados

`Sources` ganha o **regime push** (3 mudanças, mesma entidade — sem entidade nova):

```cds
// db/schema.cds — Sources (ANTES → DEPOIS)
destinationName    : String(200) not null;   // ANTES
destinationName    : String(200);            // DEPOIS — null ⇔ fonte push (XOR guard no service, §3.3)
// NOVAS:
connectorType      : String(30);             // SÓ regime push (pull continua derivando da destination — ADR-0023);
                                             // valores pela allowlist PUSH_TYPES (hoje: 'S4_EVENTS')
pushCredentialHash : String(128);            // hash+salt do segredo do webhook; o segredo NUNCA é persistido em claro
                                             // e aparece UMA vez na resposta da action que o gera (§3.4)
```

Compatibilidade: linhas existentes (pull) têm `destinationName` preenchida e as colunas novas NULL — **sem migração de dados**; o relaxamento `not null → null` é widening de constraint. A UNIQUE de `destinationName` permanece (NULLs não colidem entre si no HANA — verificação explícita na execução, §7). Unicidade do regime push: **1 fonte por `(system, connectorType)`** via guarda de service (dupla camada do ADR-0030 fica de fora por ora: corrida de CREATE duplicado de fonte push não corrompe ingestão — a UNIQUE de `Events` protege o dado; constraint adicional entra se a prática pedir).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `entity Sources` / `destinationName` | **Existente (alterado)** | `db/schema.cds:157/169` |
| `Sources.connectorType`, `Sources.pushCredentialHash` | **NOVA (criada neste PLAN)** | `db/schema.cds` (entidade `Sources`) |
| `JobKind.INGEST` | **Existente** | `db/schema.cds:61` |
| `Jobs.payload` | **Existente** | `db/schema.cds:433` |
| UNIQUE de `Events` | **Existente** | `db/schema.cds:415` |
| `srv/server.js` | **NOVO (criado neste PLAN)** | bootstrap + rota webhook |
| `srv/connectors/push.js` / `ingest.js` | **NOVO (criado neste PLAN)** | registry + executor |
| mapper `S4_EVENTS` | **NOVO (criado neste PLAN)** | `srv/connectors/normalize.js` (`MAPPERS`) |
| probe `S4_EVENTS` | **NOVO (criada neste PLAN)** | `srv/connectors/check.js` (`PROBES`) |
| tipo `S4HANA` no catálogo | **NOVO (criado neste PLAN)** | `srv/catalog/system-types.v1.json` (§0.1) |

---

## 3. Arquitetura — decisões

### 3.1 Recepção: webhook HTTP, não AMQP

| Critério | **A — webhook (subscription do EM entrega HTTP POST) — escolhida** | B — consumer AMQP 1.0 | C — `cds` messaging built-in (`kind: enterprise-messaging`) |
|---|---|---|---|
| Aderência ao runtime SaaS | Stateless, escala com o app, sem conexão viva por tenant | Conexão persistente POR TENANT no worker — estado novo, reconexão, HA própria | CAP gerencia instância/filas do PROVIDER — colide com P5 (instância é do assinante) |
| Multitenancy | URL carrega tenant+fonte (§3.2) — natural | Mapa broker→tenant a manter | Desenhado para instância própria do app |
| Backpressure | Fila única (`INGEST`) já dá claim/lease/backoff | Duplicaria controle de fluxo | Handlers inline — perderia a fila (contra P2) |
| Handshake/entrega | Padrão do serviço (retry do broker em ≥500) | — | — |

**B rejeitada** (estado persistente por tenant contra o modelo stateless do produto); **C rejeitada** (pressupõe instância do provider e processamento inline — viola P5 e P2). **A escolhida** — e como CAP não expõe `OPTIONS` arbitrário em serviço OData, a rota vive em `srv/server.js` novo via `cds.on('bootstrap', app => …)` (padrão CAP documentado), com corpo cru limitado (`express.json({ limit })`) e SEM autenticação de usuário (a autenticação é da §3.2 — máquina-a-máquina).

### 3.2 Autenticação da origem: segredo por fonte, custodiado pelo assinante

| Critério | **A — credencial técnica POR FONTE (escolhida)** | B — OAuth2ClientCredentials no XSUAA do produto | C — mTLS/allowlist de IP |
|---|---|---|---|
| O que o EM suporta no webhook | BasicAuth/header — nativo | Nativo, MAS exige emitir client credentials POR TENANT | Não configurável pelo assinante no plano padrão |
| De onde vem a credencial | Action do CTX gera; o admin do cliente cola na config do webhook **na subaccount dele** (custódia ADR-0023) | Exigiria **service broker** próprio do produto (plano apiaccess por assinante) — peça estrutural inteira que não existe | — |
| Revogação | Re-rodar a action rotaciona (hash novo; anterior morre) | Gestão de clients no XSUAA por tenant | — |
| Escopo do vazamento | 1 fonte de 1 tenant; hash+salt em repouso; comparação timing-safe | Client do tenant inteiro | — |

**B rejeitada agora** (service broker é decisão estrutural própria — se um dia houver demanda por API pública autenticada do produto, nasce por ADR; não se contrabandeia aqui); **C rejeitada** (fora do alcance de configuração do assinante). **A escolhida**: o `POST` traz o segredo em header (`Authorization: Bearer <segredo>` na config do webhook); o handler resolve `(subdomain, sourceId)` da URL → tenant → linha da fonte → compara `sha256(salt+segredo)` **timing-safe** → valida CloudEvent. Defesa em profundidade: além do segredo, o `ce.source` precisa casar o padrão declarado na fonte (§3.4). *Leitura honesta do limite: isso autentica o CONFIGURADOR do webhook (o admin do assinante), que é exatamente a parte confiável do modelo — o mesmo nível de confiança da destination do pull.*

### 3.3 Identidade de tipo no regime push (o eixo que o pull resolvia pela destination)

Pull: `connectorType` vive na property da destination (ADR-0023) — sem destination, o push **declara o tipo na linha** (`Sources.connectorType`), validado contra a allowlist `PUSH_TYPES` (registry FECHADO em `push.js`, mesmo padrão de `READERS`/`MAPPERS`). Guard de escrita (XOR, dupla direção): regime pull = `destinationName` obrigatória + `connectorType` na linha **proibido** (`payload_property_unknown`-família); regime push = `connectorType ∈ PUSH_TYPES` obrigatório + `destinationName` proibida. `IMPLEMENTED_CONNECTOR_TYPES` (hoje derivado de `READERS` — entrega do [PLAN_CTX_OCP_MOTOR](done/PLAN_CTX_OCP_MOTOR.md)) passa a ser a **união** `READERS ∪ PUSH_TYPES` — as suítes estruturais (paridade `PROBES`, TC-F7-12 do catálogo, cobertura de registries) enxergam a união, e a guarda de troca de tipo continua adiada (R4 do OCP_MOTOR: com 1 tipo por eixo ela segue inerte).

### 3.4 Contrato do CloudEvent e derivação canônica

- **Formato**: CloudEvents 1.0 structured JSON (o que o S/4 emite via event enablement); campos usados: `id` → `nativeEventId`, `time` → `occurredAt`, `source` → validação contra o padrão declarado da fonte, `type` → derivação, `data` → payload normalizado; `payloadHash = sha256(stableStringify(ce))`.
- **Derivação de `eventType`** (determinística, mesmo contrato do vocabulário FECHADO de `normalize.js`): do `ce.type` padrão S/4 (`sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1`) extrai-se `<entidade-minúscula>.<operação-canônica>` (`Created→created`, `Changed→updated`, `Deleted→deleted`); qualquer forma fora do padrão cai no fallback **determinístico e distinguível** `s4.event` — nunca ingestão "meio certa" (regra da F4). Entradas específicas novas no vocabulário entram com decisão de produto, como sempre.
- **Validação**: `specversion`, `id`, `source`, `type` obrigatórios (422 tipada na falta); lote (`batch` mode) aceito com teto de itens; corpo acima do limite → `413` tipada.
- **Enfileiramento**: 1 request = 1 job `INGEST` com `payload = { events: [...] }` e `source` da linha; responder `202` após o INSERT do job (o retry do broker em falha de gravação é o mecanismo de entrega-ao-menos-uma-vez; o dedupe da UNIQUE absorve a duplicata do retry).

### 3.5 Executor `INGEST` (a convergência do ADR-0017 em código)

`ingest.js`: carrega o payload do job → mapper `S4_EVENTS` de `MAPPERS` → `INSERT Events` linha a linha com duplicata-da-UNIQUE contada como `deduped` (não erro) → `classifyPending(db, { sourceId })` — **as mesmas funções do pull**, sem watermark e sem `scheduleNext` (o broker é quem entrega; ADR-0017 §3). Orçamento: teto de eventos por job (o token-bucket por páginas do pull não se aplica — o custo aqui é por item; teto simples via env, registrado em `ENVIRONMENT_PARAMS.md`).

### 3.6 Tabela de corrida — push alcança linhas do pull

| Caminho | Periodicidade | Predicado | Estado terminal |
|---|---|---|---|
| `SCAN` (pull, existente) | cadência da fonte | janela watermark | `Events` + `classifiedAt` + watermark |
| `INGEST` (push, NOVO) | à chegada do webhook | job `QUEUED` da fila | `Events` + `classifiedAt` (sem watermark) |

Mesmo evento alcançável pelos dois caminhos? **Por construção não** (fontes pull e push são linhas distintas com `source` distinto na UNIQUE) — o "dedupe pull×push" do TC-CTX-18 protege o REPLAY dentro da mesma fonte push e a sobreposição de lotes do broker; entre fontes não há colisão de identidade. `classifyPending` concorrente entre SCAN de outra fonte e INGEST: idempotente por `classifiedAt IS NULL` + UNIQUE de `Findings` (provado na F5). Sem corrida nova.

### 3.7 Diagrama

```
S/4 do cliente ──outbound──▶ Event Mesh (subaccount do ASSINANTE)
                                  │ webhook (segredo por fonte, §3.2)
                                  ▼
              POST /ingest/em/<subdomain>/<sourceId>   (srv/server.js)
                 valida segredo + CloudEvent + ce.source → 202
                                  │ INSERT Jobs { kind: INGEST, payload }
                                  ▼
              executor INGEST (ingest.js)                (worker, fila única)
                 MAPPERS.S4_EVENTS → INSERT Events (UNIQUE dedupa)
                 └─ classifyPending → Findings → digest (L1)
```

---

## 4. Implementação

### 4.1 `srv/server.js` (NOVO — bootstrap)

```js
'use strict';
const cds = require('@sap/cds');
const { mountEmWebhook } = require('./connectors/push');
// Rota FORA do OData: handshake OPTIONS + POST CloudEvents (PLAN §3.1).
cds.on('bootstrap', (app) => mountEmWebhook(app));
module.exports = cds.server;
```

### 4.2 `srv/connectors/push.js` (NOVO — contrato)

- `PUSH_TYPES = Object.freeze({ S4_EVENTS: Object.freeze({ … }) })` — registry FECHADO; entrada carrega o validador de `ce.source` e o teto de lote.
- `mountEmWebhook(app)` — `OPTIONS` ecoa `WebHook-Allowed-Origin`; `POST` executa a cadeia da §3.2/§3.4 e enfileira; TODA recusa por envelope do contrato de erro (`docs/api/00_Contrato_de_Erro.md` — família nova/reutilizada catalogada na MESMA janela, regra §6.3 do PROMPT_GUIDE).
- `generatePushCredential(sourceId)` — usada pela action de `Sources` (§4.4): gera segredo forte, grava `pushCredentialHash`, devolve o claro UMA vez.

### 4.3 `srv/connectors/ingest.js` (NOVO) + call site

Executor da §3.5; registro em `srv/connectors/index.js` junto dos irmãos (`executors.register('INGEST', (job, ctx) => ingest.executor(job, ctx))`) — e a entrada `INGEST` da allowlist de `test/lib/test-registry-coverage.js:55` **sai no mesmo ato** (P4: deixá-la faz a suíte acusar `allowlist vencida`).

### 4.4 `srv/service.js` — regime push na escrita de `Sources`

Guards XOR da §3.3 nos `before CREATE/UPDATE`; action `regeneratePushCredential` (admin) → claro na resposta, `'***'` em todo read subsequente (padrão de masking existente do produto); `pushCredentialHash` NUNCA projetado no OData.

### 4.5 Catálogo + docs

`system-types.v1.json`: tipo `S4HANA` (pt/en) com fonte `S4_EVENTS` **`available`** (flip junto com o conector — TC-F7-12) e, por variante, o pré-requisito de event enablement (S/4 privado: add-on/configuração de emissão outbound; S/4 Cloud: comunicação de eventos nativa) — **o custo aceito do ADR-0029 documentado onde o cliente lê** (charter §4.5b item 2). `docs/api/02_Ingestao_e_Fontes.md`: endpoint, contrato do CloudEvent, receita do webhook (criar queue/subscription no EM do assinante apontando a URL + segredo). `docs/api/requests/ingestao.http`: handshake, evento válido, replay, malformado, segredo errado.

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-push-port.js`)

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-S4P-1 | Happy path (TC-CTX-18) | fonte push criada, segredo emitido | `POST` CloudEvent válido → tick do worker | `202`; `Events` 1 linha (`nativeEventId = ce.id`); `Finding` com regra ativa |
| TC-S4P-2 | Replay do broker | TC-S4P-1 | mesmo `POST` de novo | `202`; **0** linha nova (UNIQUE); executor conta `deduped` |
| TC-S4P-3 | Origem inválida | — | segredo errado / fonte inexistente / `disabled` | recusa tipada 401/404/409; **nenhum job** criado |
| TC-S4P-4 | CloudEvent malformado | segredo ok | sem `id`/`type`; lote acima do teto; corpo gigante | `422`/`413` tipadas; nenhum job |
| TC-S4P-5 | Handshake | — | `OPTIONS` com `WebHook-Request-Origin` | `200` + `WebHook-Allowed-Origin` ecoado |
| TC-S4P-6 | Derivação canônica | — | `ce.type` padrão S/4 e fora do padrão | `<entidade>.<operação>` / fallback `s4.event` — determinístico (mutação: trocar a regra quebra) |
| TC-S4P-7 | XOR de regime | — | CREATE pull com `connectorType` na linha; push com `destinationName`; push com tipo fora de `PUSH_TYPES` | recusas tipadas das três formas |
| TC-S4P-8 | Masking | fonte push | READ `Sources` | segredo ausente/`'***'`; hash nunca projetado |
| TC-S4P-9 | Pipeline intocado (P6) | — | estrutural | `scan.js`/`digest.js`/`loop.js` sem diff na entrega; `IMPLEMENTED = READERS ∪ PUSH_TYPES`; paridade `PROBES` inclui `S4_EVENTS` |
| TC-S4P-10 | TC-CTX-23 integral | — | estrutural + runtime | handler e executor não abrem conexão outbound (sem `destinations`/HTTP client em `push.js`/`ingest.js` — grep estrutural); credencial de fonte com escopo de escrita segue recusada no onboarding pull (inalterado) |

### 5.2 Cadeia de observação — CloudEvent até o e-mail (DEV, gatilho disparado)

Elos 1-5 são exercitáveis **sem S/4 real** (curl com CloudEvent de exemplo contra o DEV); o elo 0 é o próprio gatilho da frente.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 0 | S/4 (ou emissor de teste) publica no EM do assinante | evento visível no cockpit do EM (`enterprise-messaging-hub`) | event enablement/binding do S/4 |
| 1 | Webhook entrega | log do approuter/srv: `POST /ingest/em/... 202` | config da subscription (URL/segredo) |
| 2 | Job na fila (SQL bruto) | `SELECT KIND, STATUS FROM …_JOBS WHERE KIND='INGEST'` → `QUEUED→COMPLETED` | `lastError` da linha |
| 3 | Evento ingerido (SQL bruto) | `SELECT NATIVEEVENTID FROM …_EVENTS WHERE SOURCE_ID=<push>` → `ce.id` | log do executor |
| 4 | Finding + digest | `Notifications` `SENT` com `messageId` real (L1) | pipeline F5 |
| 5 | Replay não duplica | reenviar o mesmo evento; contagem de `Events` estável | UNIQUE/`deduped` |

≥1 elo SQL bruto ✓ (2-3). Material declarado (lição OCP_MOTOR): matriz com regra ativa casando o `eventType` derivado — semeada no tenant de teste via API, receita no PROMPT.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Gatilho nunca dispara | Frente parada | Aceito por desenho: PLAN registrado no portfólio; **zero código morto criado antes do gatilho** (nada é implementado na aprovação) |
| R2 | Config do webhook no EM real divergir do assumido (auth header, handshake, batch) | Retrabalho no handler | **ETAPA 0 do PROMPT**: probe com a instância REAL do assinante ANTES de codar o handler — premissa de plataforma se mede, não se herda (lição da CONSOLIDACAO_FRONT) |
| R3 | Burst do broker (rajada de eventos) | Pressão na fila/HANA | 1 request = 1 job (barato); teto de lote + `413`; fila já tem claim/lease/backoff; teto de eventos por job (env registrado) |
| R4 | Vazamento do segredo do webhook | Ingestão espúria NA fonte (não além dela) | Hash+salt em repouso, timing-safe compare, rotação por action, `ce.source` como segundo fator; evento espúrio ainda passa por regra/matriz para virar finding |
| R5 | Explosão de vocabulário (`ce.type` novos) | Regras não casam | Derivação determinística + fallback distinguível `s4.event`; entradas específicas por decisão de produto (contrato existente do vocabulário) |
| R6 | `Jobs.payload` com evento grande | Linha pesada | Teto de corpo no endpoint (`413`); retenção de `Jobs` já é OWNED do housekeeper |
| R7 | UNIQUE de `destinationName` × NULLs múltiplos no HANA | Segunda fonte push rejeitada por engano | Verificação explícita no deploy DEV (§7); se o HANA tratar NULL como colisão, a alternativa registrada é UNIQUE filtrada/particial na próxima migration |

---

## 7. Checklist

- [ ] Guarda E call site: `grep -n "PUSH_TYPES" srv/connectors/push.js` (registry) **e** `grep -n "mountEmWebhook" srv/server.js` (montagem) **e** `grep -n "register('INGEST'" srv/connectors/index.js` (executor)
- [ ] Allowlist vencida removida: `grep -n "INGEST" test/lib/test-registry-coverage.js` → só na lista `registered`, sem entrada de allowlist
- [ ] XOR de regime: `grep -n "connectorType" srv/service.js` → guards nas duas direções (pull proíbe, push exige)
- [ ] `grep -n "S4_EVENTS" srv/connectors/normalize.js srv/connectors/check.js srv/catalog/system-types.v1.json` → mapper + probe + catálogo (TC-F7-12/paridade verdes)
- [ ] Masking: `grep -n "pushCredentialHash" srv/service.cds srv/service.js` → coluna fora da projeção; action com claro único
- [ ] Dois pisos de doc: `grep -n "ingest/em" docs/api/02_Ingestao_e_Fontes.md docs/api/requests/ingestao.http` → endpoint documentado + requests na mesma janela; env novos em `ENVIRONMENT_PARAMS.md`
- [ ] `git diff --stat` da entrega: `scan.js`, `digest.js`, `loop.js` intocados (P6)
- [ ] `npm test` → 0 fail (baseline 41 + TC-S4P); TC-S4P-2/6 provados discriminadores
- [ ] Runtime: cadeia §5.2 elos 1-5 no DEV com output real
- [ ] `npm run lint:docs` → exit 0

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **(gatilho)** Probe da instância real do EM do assinante — handshake, auth do webhook, shape do CloudEvent (R2) | anotado no PROMPT |
| 1 | Schema: regime push em `Sources` (§2) | `db/schema.cds` |
| 2 | Guards XOR + action de credencial (§4.4) | `srv/service.js`, `srv/service.cds` |
| 3 | `push.js` (registry + webhook) + `server.js` (§4.1-4.2) | `srv/connectors/push.js`, `srv/server.js` |
| 4 | Mapper `S4_EVENTS` + probe (§3.4) | `srv/connectors/normalize.js`, `srv/connectors/check.js` |
| 5 | Executor `INGEST` + call site + allowlist vencida (§4.3) | `srv/connectors/ingest.js`, `srv/connectors/index.js`, `test/lib/test-registry-coverage.js` |
| 6 | Catálogo `S4HANA` (§4.5) | `srv/catalog/system-types.v1.json` |
| 7 | Bateria TC-S4P-1..10 | `test/lib/test-push-port.js` |
| 8 | Docs de API + requests + `ENVIRONMENT_PARAMS.md` + ROTEIRO §4.5b | `docs/api/*`, `docs/runtime/*`, `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 9 | Suítes/lints vs baseline; cadeia §5.2 no DEV (porta 3) | — |

*(Sem etapa de commit/PR — operações git são exclusivas do operador humano.)*

**Estimativa:** ~300 l de produto (server+push+ingest+mapper+guards) + ~250 de teste + docs — coerente com o "~300" da tabela de esforço do ROTEIRO; frente única, sem portfólio.

*(§9 Frontend removida: sem app UI5 — o onboarding push usa o wizard/telas existentes sobre o mesmo contrato de `Sources`; se a UX exigir campo dedicado, é ajuste pequeno da F7, não desta frente.)*
