# Ingestão e Fontes (F4)

Contrato da ingestão pull: como uma fonte vira eventos consultáveis — destination BTP com `MAV.*` na subaccount do próprio tenant (ADR-0023), janela por watermark, orçamento por página e o **vocabulário canônico de `eventType`** que os content packs casam.

## Status

| Campo | Valor |
|---|---|
| Cadastro de fonte | Entidade `Sources` do `MainService` (`/main`) — ponteiro para a destination + cadência |
| Conexão | **Exclusivamente** BTP Destination **na subaccount do assinante** ([ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)) — o produto não tem tela/CRUD de conexão nem custodia credencial |
| Executor | `SCAN` (worker da fila única — [job-queue.md](../runtime/job-queue.md)) |
| Fontes CDS/JS | [`db/schema.cds`](../../db/schema.cds) (`Sources`, `Events`, `Jobs.windowFrom/To`) · [`srv/lib/destinations.js`](../../srv/lib/destinations.js) · [`srv/connectors/`](../../srv/connectors/) |
| Requests | [`requests/ingestao.http`](requests/ingestao.http) |

## 1. Contrato da destination (`MAV.*`)

A conexão de uma fonte vive numa **BTP Destination na subaccount DO TENANT** — a subaccount que assinou o produto, administrada pelo **cliente no cockpit dele**, nunca no produto e nunca na subaccount do provider. O produto resolve por nome em runtime (ponto único: `srv/lib/destinations.js`) e valida:

| Additional Property | Obrigatória | Valores (v1) | Efeito |
|---|---|---|---|
| `MAV.connectorType` | **Sim** | `AUDITLOG` | Seleciona o conector/mapper; divergência com a fonte → erro tipado, nunca leitura às cegas |

Destination para o Audit Log do BTP (runbook §5.2): URL do serviço `auditlog-management` **da subaccount do cliente** + `OAuth2ClientCredentials` da service key dele + `MAV.connectorType=AUDITLOG`.

**Resolução tenant-aware (ADR-0023).** O lookup carrega sempre o contexto do assinante (`iss = https://<subdomain>.<uaadomain>`) e **estratégia `alwaysSubscriber`** — a busca na subaccount do provider não existe para fontes. Duas consequências de contrato:

- Sem contexto de tenant no caminho de execução, o resolvedor falha **antes** de qualquer lookup, com `destination_tenant_context_required` (500) — nunca cai no provider, que devolveria dado de outro tenant.
- Destination homônima em dois tenants resolve para objetos distintos: o cache é chaveado por `(tenant, nome)`.

*Nota de implementação (contrato medido):* o SDK entrega as Additional Properties em `originalProperties.destinationConfiguration` — não na raiz do objeto de destination (pitfall §4.9).

Erros de resolução (todos no [contrato de erro](00_Contrato_de_Erro.md)): `destination_not_found` (404), `destination_missing_contract` (422), `destination_wrong_connector` (422), `destination_tenant_context_required` (500).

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
| Job SCAN em retry com `destination_not_found` | Nome da destination ≠ `Sources.destinationName`, ou a destination não existe **na subaccount do cliente** (ela NÃO é procurada no provider — ADR-0023) | Conferir no cockpit **DO CLIENTE** (a subaccount assinante) + `cf env` do binding `-destination` |
| `destination_tenant_context_required` (500) | Caminho de execução sem contexto de tenant (`subdomain` não propagado até o resolvedor) — defeito de topologia, não do cliente | Abrir issue com o job/tenant do log; o resolvedor imprime o `iss` que tentaria usar |
| `Failed to build headers` (erro do SDK, sem código nosso) | Credencial da destination não emite token — tipicamente **Token Service URL sem `/oauth/token`** | Runbook §5.2 (pegadinha medida): testar `POST <tokenServiceUrl>/oauth/token` com `grant_type=client_credentials` |
| `destination_missing_contract` / `destination_wrong_connector` | Additional Property `MAV.connectorType` ausente/errada | Corrigir a destination |
| `source_budget_exhausted` recorrente | Janela grande demais para a capacidade | Aguardar refill; ajustar `SOURCE_BUDGET_PAGES_PER_HOUR` ou reduzir lookback |
| Scan `COMPLETED` com `records=0` | Janela sem eventos (ou formato de tempo com ms/Z na requisição — defeito) | Conferir log `scan source=… window=…` |
| `deduped` = total em toda execução | Overlap ≥ intervalo ou payloadHash instável (defeito) | Conferir cadência; abrir issue |
| `entity_has_children` (409) no `DELETE` de uma **fonte** | A fonte tem histórico: eventos ingeridos, extrações de evidência ou escopo de matriz. O produto preserva isso — a mensagem diz o quê e quanto | Parar de coletar é `enabled=false`, não excluir. Para excluir de fato: remover o escopo nas matrizes e aguardar a retenção limpar eventos/extrações |
| `entity_has_children` (409) no `DELETE` de um **sistema** | O sistema ainda tem fontes anexadas | Desanexar (`PATCH` da fonte com `system` nulo) ou excluir as fontes primeiro |
| `entity_duplicate_key` (409) ao criar fonte | Corrida: duas criações simultâneas para a **mesma destination**. A constraint do banco ([ADR-0030](../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md)) arbitra e a segunda perde | Recarregar a lista de fontes — a outra criação venceu. No caminho não-concorrente o erro é `source_destination_taken`, com mensagem específica |
| `payload_property_unknown` (400) ao criar/editar fonte | Campo fora do modelo no payload (typo da UI ou do script) | Conferir a grafia; nada foi gravado |

**`destinationName` é normalizado na gravação:** espaços nas pontas são removidos **antes** de persistir (` minha-dest ` vira `minha-dest`). Duas fontes só diferem se as destinations diferem de fato — a comparação é exata, sem normalizar caixa (ver o comentário in-loco em `srv/lib/errors.js`, `sourceDestinationTaken`).
