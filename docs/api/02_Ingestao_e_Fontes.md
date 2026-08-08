# Ingestão e Fontes (F4)

Contrato da ingestão pull: como uma fonte vira eventos consultáveis — destination BTP com `MAV.*` (ADR-0019), janela por watermark, orçamento por página e o **vocabulário canônico de `eventType`** que os content packs casam.

## Status

| Campo | Valor |
|---|---|
| Cadastro de fonte | Entidade `Sources` do `MainService` (`/main`) — ponteiro para a destination + cadência |
| Conexão | **Exclusivamente** BTP Destination (ADR-0019) — o produto não tem tela/CRUD de conexão nem custodia credencial |
| Executor | `SCAN` (worker da fila única — [job-queue.md](../runtime/job-queue.md)) |
| Fontes CDS/JS | [`db/schema.cds`](../../db/schema.cds) (`Sources`, `Events`, `Jobs.windowFrom/To`) · [`srv/lib/destinations.js`](../../srv/lib/destinations.js) · [`srv/connectors/`](../../srv/connectors/) |
| Requests | [`requests/ingestao.http`](requests/ingestao.http) |

## 1. Contrato da destination (`MAV.*`)

A conexão de uma fonte vive numa **BTP Destination na subaccount**, administrada no cockpit — nunca no produto. O produto resolve por nome em runtime (ponto único: `srv/lib/destinations.js`) e valida:

| Additional Property | Obrigatória | Valores (v1) | Efeito |
|---|---|---|---|
| `MAV.connectorType` | **Sim** | `AUDITLOG` | Seleciona o conector/mapper; divergência com a fonte → erro tipado, nunca leitura às cegas |

Destination para o Audit Log do BTP (runbook §5.2): URL do serviço `auditlog-management` + `OAuth2ClientCredentials` da service key + `MAV.connectorType=AUDITLOG`.

*Nota de implementação (contrato medido):* o SDK entrega as Additional Properties em `originalProperties.destinationConfiguration` — não na raiz do objeto de destination (pitfall §4.9).

Erros de resolução (todos no [contrato de erro](00_Contrato_de_Erro.md)): `destination_not_found` (404), `destination_missing_contract` (422), `destination_wrong_connector` (422).

## 2. Janela, watermark e cadência

| Regra | Valor |
|---|---|
| 1ª execução | `[now − scanLookbackMinutes, now]` (default 1440 = 24 h) |
| Seguintes | `[scanWatermarkTo − scanOverlapMinutes, now]` |
| Watermark | Gravado no fecho **com guard anti-retrocesso**; janela incompleta (orçamento estourado) **não** grava — re-executa inteira |
| Dedupe | **Estrutural**: UNIQUE `(source, nativeEventId, payloadHash)` no banco — duplicata de overlap é esperada e absorvida |
| Cadência | Fecho agenda o próximo SCAN em `now + scanEveryMinutes`; cadeia quebrada é reinserida pelo `recovery` em ≤ 10 min |

## 3. Orçamento por fonte (lição L7)

Token bucket na linha da fonte: `apiBudgetTokens` decrementa **por página lida** (página paga antes de lida); refill integral por hora (`apiBudgetRefillAt`, capacidade `SOURCE_BUDGET_PAGES_PER_HOUR`, default 120). Esgotou no meio da janela → job falha `source_budget_exhausted` (429) com retry; o que já entrou fica (UNIQUE absorve na re-execução).

## 4. Vocabulário canônico de `eventType`

**Contrato do produto**: regras e content packs casam ESTE vocabulário, nunca o formato cru da fonte. Fonte de verdade em código: `CANONICAL_TABLE` de [`srv/connectors/normalize.js`](../../srv/connectors/normalize.js) (o teste `test-normalize.js` valida pack×tabela). Derivação **medida** contra o Audit Log real (probe de 2026-08-08, 387 registros, us10-001):

| Categoria da fonte | Derivação | Tipos emitidos | Fallback |
|---|---|---|---|
| `audit.configuration` | `message.object.type` → objeto; `message.object.id.crudType` → operação | `rolecollection.*`, `user.*`, `destination.*`, `service-binding.*`, `service-instance.*`, `application.*`, `trust.*` (sufixos `.created/.updated/.deleted`) | `configuration.changed` |
| `audit.security-events` | prefixo do nome do evento em `message.data.message` (padrão XSUAA) | `authentication.failed/succeeded/password-changed`, `trust.*`, `client.*`, `token.issued/revoked` | `security.event` |
| `audit.data-access` | sem operação fina na v1 | — | `data-access.read` |
| `audit.data-modification` | sem operação fina na v1 | — | `data-modification.changed` |
| (desconhecida) | — | — | `audit.<categoria-sem-prefixo>` |

Notas de medição: service keys aparecem no Audit Log como **service_bindings** (por isso `service-binding.*`; a regra do pack baseline foi ajustada); `token keys` e `identityProvider` são domínio de **trust**.

## 5. Campos do evento normalizado

`Events.normalized` (JSON plano que o avaliador lê; campo ausente NUNCA casa):

| Campo | Origem | Sempre? |
|---|---|---|
| `eventType` | vocabulário canônico | sim |
| `category` | categoria crua da fonte | sim |
| `actorId` | `user` do registro | quando presente |
| `tenant`, `orgId`, `spaceId`, `appOrServiceId` | registro cru | quando presentes |
| `objectType`, `crudType` | `audit.configuration` | quando derivados |
| `eventName`, `ip` | `audit.security-events` | quando derivados |
| `success` | `message.success` (string `"true"/"false"`) | quando presente |

## 6. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `CONNECTOR_HTTP_TIMEOUT_MS` | 120000 | Timeout **por página** do conector (axios rejeita `ECONNABORTED`) |
| `CONNECTOR_DESTINATION_TIMEOUT_MS` | `min(30000, HTTP)` | Teto do lookup de destination (`CONNECTOR_DESTINATION_TIMEOUT`) |
| `SOURCE_BUDGET_PAGES_PER_HOUR` | 120 | Capacidade do refill do orçamento por fonte |
| `WORKER_POLICY_INTERVAL_MS` | 600000 | Tick das políticas do worker (`scan-recovery`) |

## 7. Erros e troubleshooting

| Sintoma | Causa provável | Ação |
|---|---|---|
| Job SCAN em retry com `destination_not_found` | Nome da destination ≠ `Sources.destinationName`, ou binding `-destination` ausente | Conferir cockpit + `cf env` |
| `Failed to build headers` (erro do SDK, sem código nosso) | Credencial da destination não emite token — tipicamente **Token Service URL sem `/oauth/token`** | Runbook §5.2 (pegadinha medida): testar `POST <tokenServiceUrl>/oauth/token` com `grant_type=client_credentials` |
| `destination_missing_contract` / `destination_wrong_connector` | Additional Property `MAV.connectorType` ausente/errada | Corrigir a destination |
| `source_budget_exhausted` recorrente | Janela grande demais para a capacidade | Aguardar refill; ajustar `SOURCE_BUDGET_PAGES_PER_HOUR` ou reduzir lookback |
| Scan `COMPLETED` com `records=0` | Janela sem eventos (ou formato de tempo com ms/Z na requisição — defeito) | Conferir log `scan source=… window=…` |
| `deduped` = total em toda execução | Overlap ≥ intervalo ou payloadHash instável (defeito) | Conferir cadência; abrir issue |
