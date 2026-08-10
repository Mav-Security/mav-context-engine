# PLAN — Conector `SCC_MONITOR`: disponibilidade do Cloud Connector como fonte

**TL;DR:** Segundo conector pull do produto — `SCC_MONITOR`, que lê a **Monitoring API do SAP Cloud Connector** pelo próprio túnel e sintetiza eventos de conectividade (túnel caiu/voltou, backend inalcançável, escopo adicionado/removido) pelo modelo de estado do [ADR-0028](../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md). Entrega, junto, a **extensibilidade real do registry de ingestão** — hoje o executor `SCAN` tem `'AUDITLOG'` escrito no código — e um content pack de 4 regras. Resultado observável: derrubar o túnel no Cloud Connector produz `Events`/`Findings` de `tunnel.disconnected` e um digest com o aviso; religar produz `tunnel.connected`.
**Status:** Planejamento
**Dependências:** F4 (`PLAN_CTX_INGESTAO`, executada) · F5 (`PLAN_CTX_CLASSIFY_NOTIFY`, executada — classificação e digest) · [ADR-0028](../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) (a aceitar antes da execução) · [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) · [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) · [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)
**Escopo:** Schema · Connectors · Worker (executor `SCAN`) · Content pack · Docs de API. **Sem app UI5** (a §9 do template foi removida — o efeito visível desta frente é o digest, e as telas chegam na F7).
**Arquivos afetados:**
- `db/schema.cds` — `Sources` ganha `connectorState : LargeString` (envelope de estado do ADR-0028)
- `srv/connectors/readers.js` — **NOVO**: registry FECHADO `connectorType → leitor`, ponto único do despacho
- `srv/connectors/scc-monitor.js` — **NOVO**: cliente da Monitoring API + síntese transição/heartbeat
- `srv/connectors/scan.js` — despacho por registry (remove o `'AUDITLOG'` literal), passa estado anterior e persiste o novo
- `srv/connectors/normalize.js` — mapper `SCC_MONITOR` + vocabulário canônico de conectividade
- `srv/packs/scc-connectivity-baseline.v1.json` — **NOVO**: pack `BASIS` com 4 regras
- `test/lib/test-scc-monitor.js` — **NOVO**: síntese, identidade determinística, quantização
- `test/lib/test-normalize.js`, `test/integration/test-scan-pipeline.js` — extensões
- `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/ingestao.http` — conector novo e receita da destination
- `docs/ROTEIRO_IMPLEMENTACAO.md` — frente F4c e o roadmap dos agregadores

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Expor o próprio Cloud Connector como recurso do túnel é decisão do CLIENTE** (operador, 2026-08-10) — a ferramenta oferece a opção, nunca a exige | O produto não instrui nem automatiza nada dentro do SCC: a receita de destination é documentação; cliente que não expuser simplesmente não tem esta fonte, e nenhuma outra frente depende dela |
| P2 | **Nada de agente instalado no cliente** — `ljs_trace.log` e o audit CSV do SCC ficam **fora** do produto | Nenhuma leitura de arquivo do host on-premise entra neste PLAN nem no roadmap; a fonte é a API REST, e só ela |
| P3 | **Integração direta Cloud Connector → Alert Notification Service está descartada** (operador, 2026-08-10) | Não há caminho push nesta frente; o único caminho é pull pelo `SCAN`, na cadência da fonte |
| P4 | Somente leitura no nível da conexão (PLAN master P12) | Só `GET`, só a família `/api/monitoring/*`; a Configuration REST API do SCC (certificados, patch level, mappings) fica **fora do MVP** — família diferente, com verbos de escrita, e a role do usuário do SCC vira decisão à parte (§3.4) |
| P5 | Cadência mínima de fonte = 15 min (PLAN master P3, guard vigente em `srv/service.js`) | Detecção de queda tem defasagem declarada de até 15 min + cadência do digest (§3.2); baixar o piso para conector de estado é decisão do operador, **fora** desta frente |
| P6 | Modelo de estado do [ADR-0028](../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) | Transição + heartbeat quantizado; identidade por ciclo; síntese no conector, nunca no executor nem na regra |
| P7 | O DEV consegue simular o cenário (operador, 2026-08-10) | A porta 3 do DoD (runtime observado) é **exigível nesta frente** — não nasce como `DT-VALIDATION-RUNTIME-PENDING` |

### 0.1 Correção de premissa herdada

O [OVERVIEW §5](../architecture/OVERVIEW.md) descreve a fonte `S4_PRIVATE` como "Connectivity/Cloud Connector" e a [§4.5b do roteiro](../ROTEIRO_IMPLEMENTACAO.md) trata Cloud Connector como **pré-requisito de ambiente da F4b**. Isso pode induzir a leitura de que "Cloud Connector" já está coberto pela F4b — **não está**: a F4b lê o **S/4HANA** *através* do túnel; esta frente lê o **próprio Cloud Connector** como sistema observado. São conectores distintos, sobre destinations distintas, e nenhum depende do outro — `grep -rn "SCC_MONITOR" srv/ db/` → **0 hits** hoje.

Correção adicional, medida: a [§4.5 do roteiro](../ROTEIRO_IMPLEMENTACAO.md) declara como entregue "o registry de conectores" da F4. O registry de **normalizadores** existe (`srv/connectors/normalize.js`, `MAPPERS` na linha 205); o registry de **leitores** não — o executor chama `auditlogClient.readWindow` diretamente e exige o tipo `'AUDITLOG'` literalmente (`srv/connectors/scan.js:150`). A extensibilidade está pela metade, e é esta frente que a fecha.

---

## 1. Contexto

### 1.1 Estado atual

- `Sources` é ponteiro para uma BTP Destination da subaccount do assinante (`db/schema.cds:124`); o tipo de conector vive nas Additional Properties `MAV.connectorType` (ADR-0023) e é validado no ponto único `srv/lib/destinations.js → resolveSourceDestination`.
- O executor `SCAN` (`srv/connectors/scan.js → executor`) resolve a destination **exigindo o literal `'AUDITLOG'`** (linha 150), chama `auditlogClient.readWindow` diretamente (via `defaultDeps.readWindow`) e normaliza com `normalize(connectorType, raw)`.
- `normalize.js` tem o registry FECHADO `MAPPERS = { AUDITLOG: mapAuditlog }` (linha 205) e o vocabulário canônico exportado em `CANONICAL_TABLE`.
- `Events` (`db/schema.cds:350`) exige `nativeEventId`, `payloadHash`, `occurredAt`, com UNIQUE `(source, nativeEventId, payloadHash)` como dedupe estrutural.
- Content packs são arquivos versionados em `srv/packs/*.json`, carregados por `srv/lib/content-packs.js → catalog()`; hoje há **um** (`btp-audit-baseline.v1.json`, área `SECURITY`).

### 1.2 Problema

Duas lacunas, e uma é pré-requisito da outra.

**(a) O produto não observa a própria conectividade do cliente.** Quando o túnel do Cloud Connector cai, todo `S4_PRIVATE` que passe por ele para de ingerir. Hoje isso se manifesta como *ausência* de eventos — que é exatamente o sinal que nenhum mecanismo do produto detecta: `Findings` vazio é indistinguível de "nada aconteceu". A falha mais consequente da cadeia de ingestão é a única que não gera achado.

**(b) O registry de ingestão não é extensível de fato.** Um segundo conector pull hoje exige editar o executor: `srv/connectors/scan.js:150` tem o tipo escrito no código, e `defaultDeps.readWindow` aponta para um cliente específico. A F4 prometeu "fonte nova não toca o pipeline" e essa promessa não sobrevive ao segundo conector — a F4b (`S4_PRIVATE`) esbarraria na mesma parede.

E o Cloud Connector é fonte de **estado**, não de log (`GET /api/monitoring/subaccounts` devolve a fotografia corrente, sem identificador de registro, sem instante do fato e sem janela): sem o modelo do ADR-0028 ele não entra em `Events` de forma avaliável.

### 1.3 Objetivo (verificável)

1. `SELECT connectorType FROM ...` não existe — o despacho é por destination: com **duas** fontes ativas no mesmo tenant, uma `AUDITLOG` e uma `SCC_MONITOR`, `grep -n "'AUDITLOG'" srv/connectors/scan.js` → **0 hits** e as duas ingerem no mesmo ciclo de worker.
2. Derrubar o túnel no cockpit do Cloud Connector e, no ciclo seguinte, observar em SQL bruto **exatamente 1** linha de `Events` com `normalized` contendo `"eventType":"tunnel.disconnected"` para o escopo afetado — e **nenhuma** nos ciclos seguintes enquanto ele seguir caído.
3. Religar o túnel produz **1** `tunnel.connected` no ciclo seguinte.
4. O pack `scc-connectivity-baseline` instalado gera `Findings` para (2) e (3), e o digest entrega o resumo com `messageId` real (contrato anti-falso-SENT — lição L1).
5. Reexecutar o mesmo job (retry forçado antes do fecho) **não** cria linha nova em `Events` — a UNIQUE absorve (prova da identidade por ciclo do ADR-0028).

---

## 2. Modelo de dados

Schema change **mínimo e aditivo**: uma coluna em `Sources`. Nenhuma entidade nova — a decisão do ADR-0028 (regra 1) é que o estado anterior é atributo da fonte, não tabela própria.

```cds
// db/schema.cds — dentro de `entity Sources` (linha 124), após o bloco de orçamento
entity Sources : cuid, managed {
  // … campos existentes …

  /**
   * Estado da ÚLTIMA leitura, para conectores de ESTADO (ADR-0028).
   * Envelope: { connectorType, cycle, scopes: { "<escopo>": {…} } }
   *
   * Serve a DOIS propósitos, ambos com consumidor nesta entrega:
   *   1. linha de base da comparação — sem ela não há transição, só fotografia;
   *   2. GUARDA de troca de tipo: se a destination mudar de `MAV.connectorType`
   *      debaixo de uma fonte já em uso, a comparação passaria a ser feita entre
   *      vocabulários diferentes. O executor recusa TIPADO em vez de misturar.
   * Conector de LOG (AUDITLOG) grava o envelope com `scopes` vazio — a guarda
   * vale para todos; a comparação, só para quem tem escopos.
   */
  connectorState : LargeString;
}
```

| Campo | Tipo | Default | Descrição |
|---|---|---|---|
| `connectorState` | `LargeString` | `null` | JSON `{connectorType, cycle, scopes}`; `null` = fonte nunca varrida (primeiro ciclo — ADR-0028 regra 4) |

**Sem migration DDL manual** — o container é HDI e a coluna é aditiva e anulável (`cds deploy`/`cds upgrade` da frota resolvem, como em toda entrega desde a F2).

**Teto declarado de escopos** (custo aceito do ADR-0028): `SCC_MAX_SCOPES` (env, default **200**). Ultrapassado, o conector **trunca por ordem estável de chave, loga o corte e emite o heartbeat com `scopesTruncated: true`** — nunca corta em silêncio (§6 R4).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Sources` | **Existente** | `db/schema.cds:124` — `grep -n "entity Sources" db/schema.cds` → 1 hit |
| `Events` | **Existente** | `db/schema.cds:350` |
| `Sources.connectorState` | **NOVA (criada neste PLAN)** | `db/schema.cds`, §2 acima |
| `Sources.scanWatermarkTo`, `apiBudgetTokens` | **Existentes** | `db/schema.cds:133-138` |
| `MAPPERS` (registry de normalizadores) | **Existente** | `srv/connectors/normalize.js:205` |
| `READERS` (registry de leitores) | **NOVA (criada neste PLAN)** | `srv/connectors/readers.js` |
| `readWindow` do `SCC_MONITOR` | **NOVA** | `srv/connectors/scc-monitor.js` |
| `ingestUnknownConnector`, `destinationWrongConnector` | **Existentes** | `srv/lib/errors.js:352` e `:342` — reusados, sem chave i18n nova |
| `catalog()` de content packs | **Existente** | `srv/lib/content-packs.js` |
| `PackArea.BASIS` | **Existente** | `db/schema.cds:107` (enum `String(10)`) |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — como o executor descobre o leitor (registry FECHADO, tipo continua na destination)

É a decisão que muda tudo se estiver errada: ela define se conector novo é um arquivo a mais ou uma cirurgia no executor.

| Critério | **A — registry fechado + tipo na destination (escolhida)** | B — coluna `connectorType` em `Sources` | C — `expectedType` solto, sem registry |
|---|---|---|---|
| ADR-0023 (tipo mora na destination) | intacto | **violado** — duplica o tipo no produto | intacto |
| Guarda contra destination de tipo errado | registry fechado + guarda de troca (§2) | igualdade contra a coluna | **nenhuma** — lê às cegas |
| Conector novo toca o executor? | não — 1 linha no registry | não | não |
| Erro tipado já existente | `ingest_unknown_connector` | exigiria erro e i18n novos | — |

**Opção B rejeitada:** duplicaria no produto um dado cuja fonte única é a destination do assinante (ADR-0023) — e as duas cópias divergiriam no dia em que o cliente trocasse a Additional Property.
**Opção C rejeitada:** trocar um guard por nenhum guard; destination apontada por engano passaria a ser lida com o mapper errado, em silêncio.

**Opção A escolhida.** `resolveSourceDestination(name, null, ctx)` continua exigindo `MAV.connectorType` presente (`destination_missing_contract` intacto) e **deixa de exigir um valor específico**; quem passa a decidir é o registry fechado `READERS`, com `ingest_unknown_connector` para tipo sem leitor. O invariante que protege: **registry fechado nos dois lados** — tipo com leitor e sem mapper (ou o inverso) é defeito, e a suíte o proíbe estruturalmente (TC-SCC-3, no espírito do teste PACK×TABELA da F5).

### 3.2 Tabela de corrida

A fonte `SCC_MONITOR` entra no **mesmo** conjunto de linhas que os caminhos da F4 já selecionam (`Sources.enabled = true`, `Jobs.kind = 'SCAN'`): nenhum caminho novo é criado, mas o alcance dos existentes cresce.

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `scheduleNext` (existente, `scan.js`) | ~0 s após o fecho do job | fonte da execução, sem OUTRO job `QUEUED\|RUNNING` do kind | `Jobs.QUEUED` em `now + scanEveryMinutes` (≥ 15 min — P5) |
| `recovery` (existente, `scan.js`) | 600 s (tick do worker) | `enabled = true` sem job `QUEUED\|RUNNING` | `Jobs.QUEUED` em `now` |
| **`SCAN` de fonte `SCC_MONITOR` (novo alcance)** | herda `scanEveryMinutes` da fonte (piso 15 min) | idêntico aos dois acima — **mesmo predicado, mesma fila** | idem |

**Quem chega primeiro no caso comum:** `scheduleNext`, a ~0 s do fecho — igual à F4; o `recovery` de 600 s só alcança cadeia quebrada (crash entre watermark e enfileiramento, `FAILED` terminal, fonte recém-habilitada). Nada muda nessa aritmética, porque **o conector novo não introduz caminho concorrente**: ele é mais uma linha de `Sources` sob a política que já existe. Estado terminal idêntico para a mesma classe de causa — não há divergência a reconciliar.

**O número que esta frente precisa declarar é outro — a defasagem de detecção.** Com o piso de P5, uma queda de túnel é percebida em **até 15 min** (cadência da fonte) e comunicada em até **15 min + a cadência do digest da matriz** (ADR-0026). Não é monitoração em tempo real e o PLAN não afirma que seja; o conector oferece detecção **na cadência da varredura**, e quem precisar de segundos precisa de porta push (fora desta frente por P3).

### 3.3 Contrato ASSUMIDO da Monitoring API — a probe é bloqueadora

Só o `AUDITLOG` tem contrato **medido** neste repo (probe 0.4 da F4, registrada no cabeçalho de `auditlog.js`). O do SCC ainda não: as duas rotas estão documentadas pela SAP, mas o **shape do corpo não foi observado neste ambiente**. O desenho abaixo é o contrato **assumido**, e a ETAPA 0 do PROMPT derivado é a probe que o confirma ou o corrige **antes** de escrever o mapper — mesma disciplina que a F4 aplicou.

| Rota (GET) | Para quê | Campos de que o desenho depende |
|---|---|---|
| `/api/monitoring/subaccounts` | estado do túnel por subaccount | identificador da subaccount, `regionHost`, estado da conexão, "conectado desde" |
| `/api/monitoring/connections/backends` | alcance dos backends mapeados | host/porta virtual, estado/indicação de falha, contagem de conexões |

Se a probe desmentir um campo, a correção é **do mapper e da tabela de escopos**, nunca do modelo do ADR-0028 — a probe não reabre a decisão, só instancia os nomes. Campo assumido que não existir vira `undefined` e **some do `normalized`** (mesma regra do `mapAuditlog`: campo ausente nunca casa regra).

### 3.4 Fora do MVP, com o porquê

- **Configuration REST API do SCC** (certificados e sua validade, patch level, system mappings, estado HA). É a informação de maior valor preventivo — certificado vencendo é a falha mais previsível do Cloud Connector — mas é **família de API diferente**, com verbos de escrita, e exige decidir a role do usuário técnico do SCC. Entra como frente própria depois que esta provar a mecânica de estado em runtime (P4).
- **Arquivos do SCC** (`ljs_trace.log`, audit CSV) — descartados por P2.
- **Content pack novo com área própria.** O pack desta frente usa `PackArea.BASIS`: operação do Cloud Connector é responsabilidade de Basis, e o enum é `String(10)` — `CONNECTIVITY` (12 caracteres) não caberia sem alterar o tipo. Área nova é decisão de taxonomia, não desta entrega (§3.5 do roteiro F4c).

### 3.5 Diagrama (ASCII)

```
  Cloud Connector (on-prem, subaccount DO CLIENTE)
  ┌───────────────────────────────┐
  │ /api/monitoring/subaccounts   │ ← exposto como recurso do túnel
  │ /api/monitoring/…/backends    │   por decisão do cliente (P1)
  └───────────────┬───────────────┘
                  │ GET (Basic, role read-only), 2 páginas/ciclo
                  ▼
  Destination `MAV.connectorType=SCC_MONITOR` (subaccount do assinante — ADR-0023)
                  │
   SCAN executor ─┤ resolve (expectedType=null) → READERS[tipo]  ← §3.1
   (agnóstico)    │ passa Sources.connectorState  ─────────────┐
                  ▼                                            │
        scc-monitor.readWindow ── fotografia ──▶ SÍNTESE ◀──────┘ (estado anterior)
                                                   │
                        ┌──────────────────────────┴───────────────────────┐
                        ▼                                                  ▼
              TRANSIÇÃO (só o que mudou)                      HEARTBEAT (1/ciclo, quantizado)
              tunnel.disconnected / .connected                connectivity.snapshot
              backend.unreachable / .reachable
              {tunnel,backend}.added / .removed
                        └──────────────┬───────────────────────────────────┘
                                       ▼
        normalize(SCC_MONITOR) → INSERT Events (UNIQUE absorve retry)
                                       ▼
        classify → Findings → Notifications → digest (messageId real — L1)
                                       ▼
        fecho: watermark + connectorState{cycle+1, scopes} (uma escrita, no fim)
```

---

## 4. Implementação

### 4.1 `srv/connectors/readers.js` — **NOVO**, registry fechado

```js
'use strict';

/**
 * readers.js — registry FECHADO `connectorType → leitor de janela`, irmão do
 * registry de mappers de `normalize.js`. Existe para que o executor SCAN não
 * conheça conector nenhum (ADR-0016 §4): conector novo é UMA linha aqui + um
 * mapper lá, nunca uma edição no executor.
 *
 * Entrada nova aqui SEM mapper correspondente (ou o inverso) é defeito — a
 * suíte proíbe estruturalmente (TC-SCC-3).
 */

const auditlog = require('./auditlog');
const sccMonitor = require('./scc-monitor');

const READERS = {
  AUDITLOG: (opts) => auditlog.readWindow(opts),
  SCC_MONITOR: (opts) => sccMonitor.readWindow(opts),
};

/** @returns {Function|undefined} leitor do tipo, ou undefined para tipo sem leitor. */
function readerFor(connectorType) {
  return READERS[connectorType];
}

module.exports = { READERS, readerFor };
```

### 4.2 `srv/connectors/scan.js` — despacho, estado e fecho

```js
// ANTES (srv/connectors/scan.js:150)
const { connectorType, destination } = await deps.resolve(source.destinationName, 'AUDITLOG', ctx);

// DEPOIS
// O tipo continua morando na destination (ADR-0023) — o executor não o exige,
// DESCOBRE. Quem valida é o registry fechado (readers.js) e a guarda de troca.
const { connectorType, destination } = await deps.resolve(source.destinationName, null, ctx);

const previous = parseConnectorState(source.connectorState);   // {connectorType, cycle, scopes} | null
if (previous && previous.connectorType !== connectorType) {
  // Comparar estado gravado sob OUTRO vocabulário produziria transições falsas.
  throw asError(destinationWrongConnector(source.destinationName, connectorType, previous.connectorType));
}

const read = deps.readerFor(connectorType);
if (!read) throw asError(ingestUnknownConnector(connectorType));
```

```js
// ANTES (srv/connectors/scan.js:168) — leitor fixo
const { pages, total } = await deps.readWindow({ destination, windowFrom, windowTo, budget: {…}, onPage, logger });

// DEPOIS — leitor do registry; estado ENTRA e SAI pelo contrato, e o executor
// não olha dentro dele (ADR-0028 regra 2).
const { pages, total, nextScopes } = await read({
  destination, windowFrom, windowTo,
  previousScopes: previous?.scopes ?? null,   // null = primeiro ciclo → sem transição
  cycle: (previous?.cycle ?? 0) + 1,
  budget: { consume: (n) => budget.consume(n) },
  onPage: async ({ items }) => { /* corpo INALTERADO: normalize + INSERT + dedupe */ },
  logger,
});
```

```js
// DEPOIS — no fecho, junto do watermark (scan.js:208). UPDATE simples: a
// unicidade de job vivo por fonte (M3) garante um único escritor por fonte.
await db.run(
  UPDATE(SOURCES).set({
    connectorState: JSON.stringify({
      connectorType,
      cycle: (previous?.cycle ?? 0) + 1,
      scopes: nextScopes ?? {},          // conector de LOG devolve undefined → {}
    }),
  }).where({ ID: source.ID })
);
```

`parseConnectorState` é tolerante (JSON inválido → `null` + `logger.warn`, e a fonte recomeça como primeiro ciclo) — envelope corrompido não pode derrubar a ingestão para sempre.

### 4.3 `srv/connectors/scc-monitor.js` — **NOVO**, cliente + síntese

Contrato **idêntico** ao de `auditlog.readWindow` (destination resolvida, `budget.consume` antes de cada requisição, `onPage` para streaming, `CONNECTOR_HTTP_TIMEOUT_MS` por requisição), com dois campos a mais: recebe `previousScopes`/`cycle` e devolve `nextScopes`.

```js
/**
 * scc-monitor.js — conector de ESTADO do SAP Cloud Connector (ADR-0028).
 *
 * Lê a Monitoring API pelo túnel e sintetiza: transição por escopo que mudou +
 * um heartbeat quantizado por ciclo. Não lê arquivo, não escreve nada e não
 * toca a Configuration API (P2/P4): somente GET em /api/monitoring/*.
 *
 * A JANELA é ignorada de propósito: a fonte não é log e não tem parâmetro de
 * tempo. `windowFrom/windowTo` continuam sendo gravados na linha do job como
 * telemetria (e o watermark continua avançando, para que scheduleNext e
 * recovery funcionem sem exceção de kind) — ver PLAN §3.2.
 */
const SUBACCOUNTS_PATH = '/api/monitoring/subaccounts';
const BACKENDS_PATH = '/api/monitoring/connections/backends';
```

Quatro funções, todas puras exceto a primeira:

1. **`fetchSnapshot({destination, budget, logger})`** — `budget.consume(1)` antes de **cada** uma das duas rotas (página lida = página paga, lição L7), `GET` com timeout por requisição; devolve os dois corpos crus.
2. **`toScopes(snapshot)`** — fotografia → mapa `{ "<escopo>": {st, …quantizados} }`, com chaves estáveis: `tunnel:<subaccountId>` e `backend:<virtualHost>:<virtualPort>`. Ordenação estável por chave e teto `SCC_MAX_SCOPES` (§2).
3. **`diff(previousScopes, nextScopes, cycle)`** — o coração. Devolve os registros sintéticos:
   - escopo presente nos dois com `st` diferente → `{kind:'transition', scope, from, to}`;
   - escopo só no novo → `added`; só no anterior → `removed`;
   - `previousScopes === null` (primeiro ciclo) → **nenhuma** transição (ADR-0028 regra 4);
   - sempre, ao fim, **um** `{kind:'heartbeat', scopes}`.
   Cada registro carrega `cycle` — é ele que entra na identidade.
4. **`readWindow(opts)`** — orquestra 1→2→3, entrega tudo em **uma** chamada de `onPage` (a fotografia é atômica; não há paginação real) e devolve `{records: [], pages: 2, total, truncated: false, nextScopes}`.

**Quantização (ADR-0028 regra 6) — o que entra no heartbeat:** estado por escopo (`st`), contagem de escopos por estado, e grandezas de granularidade grossa (faixa/balde de tempo de resposta como a própria API os devolve). **Não entram**: contadores de requisições, número de conexões abertas no instante, uptime em segundos. Estes vão para a linha de log do job e, quando mudarem de faixa, aparecem como transição — nunca no `payloadHash` do heartbeat.

### 4.4 `srv/connectors/normalize.js` — mapper e vocabulário

```js
// Vocabulário canônico de conectividade — acrescentado a CANONICAL_TABLE.
'scc.monitoring': {
  derive: 'transição de estado por escopo (ADR-0028); heartbeat quantizado por ciclo',
  types: [
    'tunnel.connected', 'tunnel.disconnected', 'tunnel.added', 'tunnel.removed',
    'backend.reachable', 'backend.unreachable', 'backend.added', 'backend.removed',
    'connectivity.snapshot',
  ],
  fallback: 'tunnel.changed | backend.changed',   // estado fora do mapa, por escopo
},
```

```js
/**
 * Mapper SCC_MONITOR: registro SINTÉTICO do conector → linha de `Events`.
 * O registro já chega com escopo, estados e ciclo — aqui só se derivam o
 * eventType canônico e a IDENTIDADE.
 */
function mapSccMonitor(rec) {
  const eventType = rec.kind === 'heartbeat'
    ? 'connectivity.snapshot'
    : deriveConnectivityType(rec);            // tabela por (família do escopo, estado novo)

  // IDENTIDADE DETERMINÍSTICA (ADR-0028): mesma observação no retry → mesmo id
  // (o ciclo só avança no fecho); transição genuína seguinte → ciclo novo.
  const nativeEventId = sha256([rec.scope, rec.kind, rec.from ?? '', rec.to ?? '', rec.cycle].join('|'));

  const normalized = { eventType, scope: rec.scope, scopeKind: rec.scope.split(':', 1)[0],
                       fromState: rec.from, toState: rec.to, cycle: rec.cycle, …rec.attrs };
  for (const k of Object.keys(normalized)) normalized[k] === undefined && delete normalized[k];

  return {
    eventType,
    actorId: null,                            // fonte de plataforma: não há ator
    occurredAt: rec.occurredAt ?? rec.observedAt,   // fato quando existe; observação senão (regra 5)
    nativeEventId,
    payloadHash: sha256(stableStringify(normalized)),   // só campo quantizado (regra 6)
    normalized: JSON.stringify(normalized),
  };
}

const MAPPERS = { AUDITLOG: mapAuditlog, SCC_MONITOR: mapSccMonitor };
```

> **`payloadHash` sobre o `normalized`, não sobre o cru** — diferença deliberada em relação a `mapAuditlog` (que faz hash do registro cru, correto lá porque o cru **é** o fato imutável). Aqui o cru é uma fotografia com campos voláteis; fazer hash dele quebraria a absorção do retry pela UNIQUE, que é a propriedade que o ADR-0028 compra.

### 4.5 `srv/packs/scc-connectivity-baseline.v1.json` — **NOVO**

`packId: "scc-connectivity-baseline"`, `area: "BASIS"`, `version: "1.0.0"`, `baselineProtected: false` (é operação, não baseline de segurança — o cliente pode ajustar), 4 regras sobre `field: "eventType"`:

| `ruleKey` | operador / valor | Criticidade | Cooldown | Por quê |
|---|---|---|---|---|
| `tunnel-down` | `EQ` `tunnel.disconnected` | `CRITICAL` | 30 | Túnel caído derruba toda fonte on-premise que passe por ele |
| `backend-unreachable` | `EQ` `backend.unreachable` | `HIGH` | 30 | Backend fora do ar com túnel de pé — falha do lado do sistema |
| `connectivity-scope-removed` | `IN_LIST` `["tunnel.removed","backend.removed"]` | `MEDIUM` | 60 | Mapeamento sumiu: mudança de configuração no SCC, não incidente de rede |
| `tunnel-restored` | `EQ` `tunnel.connected` | `LOW` | 30 | Fecha o ciclo do incidente — sem isso o operador não sabe que voltou |

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-SCC-1 | **Happy — transição** | `previousScopes = {"tunnel:a": {st:"Connected"}}`; fotografia devolve `Disconnected` | `diff(...)` | 1 registro `transition` + 1 `heartbeat`; `mapSccMonitor` → `eventType = 'tunnel.disconnected'` |
| TC-SCC-2 | **Guard — primeiro ciclo não emite transição** | `previousScopes = null`, fotografia com 3 escopos | `diff(...)` | 0 transições, 1 heartbeat (ADR-0028 regra 4) |
| TC-SCC-3 | **Proibitivo — registries em paridade** | — | `Object.keys(READERS)` × `Object.keys(MAPPERS)` | conjuntos **iguais**; entrada só num lado reprova (estrutural, no espírito do teste PACK×TABELA) |
| TC-SCC-4 | **Guard — tipo sem leitor** | destination com `MAV.connectorType='FOO'` | `executor(job, ctx)` | rejeita com `ingest_unknown_connector`; nenhuma linha em `Events`; watermark **inalterado** |
| TC-SCC-5 | **Guard — troca de tipo sob fonte em uso** | `connectorState.connectorType = 'AUDITLOG'`; destination agora diz `SCC_MONITOR` | `executor(job, ctx)` | rejeita com `destination_wrong_connector`; `connectorState` intacto |
| TC-SCC-6 | **Idempotência — retry antes do fecho** | executor roda 2× com o **mesmo** `connectorState` (ciclo não avançou) | 2× `executor` | 2ª execução: `inserted = 0`, `deduped = N` — a UNIQUE absorve (objetivo §1.3.5) |
| TC-SCC-7 | **Quantização do heartbeat** | duas fotografias com contadores voláteis diferentes e estado igual | `mapSccMonitor` nas duas | `payloadHash` **idêntico** — campo volátil não entrou no `normalized` |
| TC-SCC-8 | **Fallback — estado desconhecido** | escopo transita para `st` fora do mapa | `mapSccMonitor` | `tunnel.changed` (determinístico), nunca tipo inventado |
| TC-SCC-9 | **Retrocompat — `AUDITLOG` intacto** | fonte `AUDITLOG` existente, sem `connectorState` | pipeline completo da F4 | mesmo resultado da F4 (baseline de `test-scan-pipeline.js`) + `connectorState` gravado com `scopes: {}` |
| TC-SCC-10 | **Orçamento** | `apiBudgetTokens = 1` | `readWindow` do SCC | `source_budget_exhausted` na 2ª rota; watermark **não** avança |
| TC-SCC-11 | **Teto de escopos** | fotografia com `SCC_MAX_SCOPES + 5` escopos | `toScopes` | 200 escopos, ordem estável, `scopesTruncated: true` no heartbeat e `logger.warn` emitido |
| TC-SCC-12 | **Isolamento de tenant** | duas fontes homônimas em tenants distintos | `resolveSourceDestination` | cache por `(subdomain, nome)` — nenhuma leitura cruzada (regressão do TC da F4) |

### 5.2 Cadeia de observação — "o túnel caiu e o operador foi avisado"

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Destination existe e declara o tipo | `cf` / cockpit: Additional Property `MAV.connectorType = SCC_MONITOR` na subaccount do assinante | ausente → `destination_missing_contract` no log do worker |
| 2 | Monitoring API responde pelo túnel | `GET <virtualhost>/api/monitoring/subaccounts` → `200` com corpo JSON (probe da ETAPA 0) | `403`/timeout → recurso não exposto no SCC (P1) ou role sem permissão |
| 3 | Job rodou | log `[scan] source=<id> …` + `SELECT status, windowTo FROM MAV_CONTEXT_JOBS WHERE kind='SCAN' AND source_ID='<id>' ORDER BY modifiedAt DESC` → `COMPLETED` | ausente → `recovery` não enfileirou; conferir `enabled` |
| 4 | **SQL bruto — evento sintético** | `SELECT nativeEventId, occurredAt, normalized FROM MAV_CONTEXT_EVENTS WHERE source_ID='<id>' AND normalized LIKE '%tunnel.disconnected%'` → **exatamente 1** linha | 0 linhas → `diff` não viu transição (conferir `connectorState.scopes` antes/depois); >1 → identidade não determinística |
| 5 | **SQL bruto — estado avançou** | `SELECT connectorState FROM MAV_CONTEXT_SOURCES WHERE ID='<id>'` → `cycle` incrementado e `scopes["tunnel:<id>"].st` = estado novo | `cycle` parado → fecho não rodou; job caiu antes do `UPDATE` |
| 6 | **SQL bruto — achado** | `SELECT ID, criticality FROM MAV_CONTEXT_FINDINGS WHERE event_ID='<id do elo 4>'` → 1 linha `CRITICAL` | vazio → matriz do pack não publicada/ativa (ADR-0024) ou fonte não vinculada em `MatrixSources` |
| 7 | Digest entregue com prova real | `SELECT status, ansEventId FROM MAV_CONTEXT_NOTIFICATIONS WHERE …` → `SENT` com **identificador real** do canal (L1) | `SENT` com UUID puro = falso positivo do canal — conferir `smtp`/`mail-channel` |
| 8 | Túnel religado fecha o ciclo | repetir o elo 4 com `tunnel.connected` → 1 linha no ciclo seguinte | ausente → mapa de estados não cobre o retorno |

**Corte declarado** (mesmo critério da F5): a cadeia é observada **até o e-mail**. O elo de renderização final — a execução visível no app de runs do Work Zone — só existe a partir da F7 e é fechado no gate final ([roteiro §7.3](../ROTEIRO_IMPLEMENTACAO.md)).

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **A probe desmente o shape assumido** (§3.3) — nomes de campo e valores de estado do SCC | Mapper contra alvo inexistente; `tunnel.changed` para tudo | ETAPA 0 **bloqueadora** no PROMPT: sem corpo real observado, não se escreve mapper. Contrato medido vira comentário de cabeçalho em `scc-monitor.js`, como em `auditlog.js` |
| R2 | **Cliente não expõe o SCC como recurso** — veto do time de segurança dele | A fonte não existe para aquele cliente | Aceito por P1: a fonte é **opcional** e nenhuma outra frente depende dela; a receita de destination documenta o que pedir e o porquê |
| R3 | **Detecção defasada lida como tempo real** | Expectativa frustrada em incidente | Declarado em §3.2 com número (≤ 15 min + digest), repetido na doc de API e na descrição do pack — nunca "monitoramento em tempo real" no texto do produto |
| R4 | **Explosão de escopos** num SCC com centenas de mappings | `connectorState` inflado, `Events` ruidoso | Teto `SCC_MAX_SCOPES` (200) com corte **por ordem estável + log + flag no heartbeat** (§2) e TC-SCC-11 — truncamento silencioso é proibido |
| R5 | **`expectedType = null` afrouxa a validação da F4** | Destination trocada passa a ser lida com outro mapper | Duas guardas com call site provado: registry fechado (TC-SCC-4) e guarda de troca em `connectorState` (TC-SCC-5). `destination_missing_contract` permanece intacto |
| R6 | **Campo volátil escapa da quantização** | Heartbeat duplicado no retry; ruído crescente | TC-SCC-7 compara `payloadHash` entre duas fotografias que só diferem em contador; lista explícita do que **não** entra no heartbeat (§4.3) |
| R7 | **Credencial do SCC com role de escrita** (o cliente configura Basic com um usuário Administrator) | Fere o espírito do P12, ainda que o produto só faça `GET` | Somente `GET` no código (grep no checklist); a receita de destination exige role de monitoramento e a doc de API declara o requisito |
| R8 | **Doc do roteiro fica falsa** ao afirmar registry de conectores completo na F4 | Próximo autor confia num mecanismo pela metade | §0.1 corrige e a ETAPA de docs atualiza `ROTEIRO_IMPLEMENTACAO.md` §4.5 e §4.5c na mesma janela |

---

## 7. Checklist

- [ ] `grep -n "'AUDITLOG'" srv/connectors/scan.js` → **0 hits** (literal removido do executor)
- [ ] `grep -n "READERS" srv/connectors/readers.js` → ≥ 1 hit **e** `grep -n "readerFor\|deps.readerFor" srv/connectors/scan.js` → ≥ 1 hit (guarda **e** call site)
- [ ] `grep -n "SCC_MONITOR" srv/connectors/readers.js srv/connectors/normalize.js` → 1 hit em cada (registries em paridade — TC-SCC-3)
- [ ] `grep -n "connectorState" db/schema.cds srv/connectors/scan.js` → ≥ 1 hit em cada (coluna **e** escritor)
- [ ] `grep -nE "method:\s*'(POST|PUT|PATCH|DELETE)'" srv/connectors/scc-monitor.js` → **0 hits** (P12/R7)
- [ ] `grep -n "api/monitoring" srv/connectors/scc-monitor.js` → 2 hits; `grep -n "api/v1/configuration" srv/connectors/` → **0 hits** (P4)
- [ ] `grep -n "CONNECTOR_HTTP_TIMEOUT_MS" srv/connectors/scc-monitor.js` → ≥ 1 hit (timeout por requisição — cicatriz da F4)
- [ ] `grep -n "budget.consume\|budget:" srv/connectors/scc-monitor.js` → consumo **antes** de cada uma das 2 rotas (L7)
- [ ] `node -e "JSON.parse(require('fs').readFileSync('srv/packs/scc-connectivity-baseline.v1.json'))"` sem erro e `grep -c '"ruleKey"' srv/packs/scc-connectivity-baseline.v1.json` → 4
- [ ] `node --check srv/connectors/scc-monitor.js && node --check srv/connectors/readers.js && node --check srv/connectors/scan.js && node --check srv/connectors/normalize.js`
- [ ] Cabeçalho de `scc-monitor.js` contém o bloco **CONTRATO MEDIDO** com data e ambiente da probe (padrão de `auditlog.js`)
- [ ] `npm test` verde **sem regressão vs. o baseline** registrado antes da frente
- [ ] `npm run lint:docs` exit 0 (INDEX gerado por `npm run gen:index`, nunca editado à mão)
- [ ] Cadeia da §5.2 observada **até o elo 8**, com output real colado no PROMPT (porta 3 do DoD — exigível por P7)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Probe bloqueadora** da Monitoring API (2 rotas, corpo real, estados observados) — resultado vira o bloco CONTRATO MEDIDO (§3.3) | — (registro no PROMPT) |
| 1 | Coluna `connectorState` (§2) | `db/schema.cds` |
| 2 | Registry de leitores (§4.1) | `srv/connectors/readers.js` |
| 3 | Cliente + síntese do SCC, já contra o contrato medido na ETAPA 0 (§4.3) | `srv/connectors/scc-monitor.js` |
| 4 | Mapper e vocabulário canônico (§4.4) | `srv/connectors/normalize.js` |
| 5 | Despacho, guarda de troca e fecho de estado (§4.2) | `srv/connectors/scan.js` |
| 6 | Content pack de 4 regras (§4.5) | `srv/packs/scc-connectivity-baseline.v1.json` |
| 7 | Suíte: TC-SCC-1..12 (§5.1) | `test/lib/test-scc-monitor.js`, `test/lib/test-normalize.js`, `test/integration/test-scan-pipeline.js` |
| 8 | Doc de API do conector + receita de destination + coleção de requests (mesma janela — PLAN_GUIDE §5.2) | `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/ingestao.http` |
| 9 | Correção do §4.5 (registry de conectores pela metade — §0.1) e atualização da §4.5c com o resultado real; a frente F4c e o roadmap dos agregadores (§4.5d) já estão registrados | `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 10 | Pitfalls do que a probe ensinou (contrato real do SCC, armadilhas de `executeHttpRequest` sobre `ProxyType=OnPremise`) | `docs/standards/pitfalls.md` |
| 11 | Cadeia de observação §5.2 no DEV, elos 1–8, output colado | — |
| 12 | `npm run gen:index`, `npm run lint:docs`, `npm test` — comparar com o baseline (§7) | — |
