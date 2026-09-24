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

**Contrato do produto**: regras e content packs casam ESTE vocabulário, nunca o formato cru da fonte. Fonte de verdade em código: as fatias `categories` de cada adaptador em `srv/connectors/adapters/*/normalize.js`, compostas em `CANONICAL_TABLE` por [`srv/connectors/normalize.js`](../../srv/connectors/normalize.js) (o teste `test-normalize.js` valida pack×tabela). Derivação **medida** contra o Audit Log real (probe de 2026-08-08, 387 registros, us10-001):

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

| Campo | Origem | Tipo | Sempre? |
|---|---|---|---|
| `eventType` | vocabulário canônico | `identifier` | sim |
| `category` | categoria crua da fonte | `identifier` | sim |
| `isSystemUser` | derivado de `user` | `boolean` | sim |
| `actorId` | `user` do registro | `identifier` | quando presente |
| `tenant`, `orgId`, `spaceId`, `appOrServiceId` | registro cru | `identifier` | quando presentes |
| `success` | `message.success` (string `"true"/"false"`) | `boolean` | quando presente |
| `objectType`, `objectTypeNorm`, `crudType`, `operationType`, `objectEntity`, `objectIdType`, `objectStatus` | derivados de `audit.configuration` | `identifier` | condicional, só nessa categoria |
| `loggedBy`, `onBehalfOf`, `targetUserId` | derivados de `audit.configuration` | `identifier` | condicional, só nessa categoria |
| `attributes` | derivado de `audit.configuration` | `json` | condicional, só nessa categoria |
| `eventName`, `secLevel`, `secOrigin`, `ip` | derivados de `audit.security-events` | `identifier` | condicional, só nessa categoria |
| `principalRef` | derivado de `audit.security-events` | `text` | condicional, só nessa categoria |
| `secData` | derivado de `audit.security-events` | `json` | condicional, só nessa categoria |

A tabela acima é a da porta AUDITLOG. A sede **executável e completa** — as três origens, 46 campos, com a natureza do valor, o alcance de cada chave e as categorias em que ela aparece — é `listRuleAttributes` (`type`, `producers[].presence`, `producers[].categories`); a lista de cada origem vive no diretório do adaptador dela, e o contrato que a sustenta está em [adaptadores-de-eventos.md](../architecture/adaptadores-de-eventos.md). "Condicional" aqui significa que o normalizador pode omitir a chave, não que ela falte nos dados de hoje: `spaceGuid` do CF sai em todos os eventos medidos e continua condicional, porque o Cloud Foundry emite evento de organização sem espaço. O CF também deriva `isSystemUser`, em três passos (heurística do produto sobre o nome do ator; ator que não é `user`; a conta de plataforma emitida como `user`) — `always`, última chave do JSON.

**Instante obrigatório.** `occurredAt` vem do registro (`time` no Audit Log, `time` do CloudEvent, `created_at` no CF). Registro sem instante — ou com instante ilegível — é recusado com `ingest_event_time_missing` (422): na porta push a recusa é síncrona (§8.1) e nenhum job nasce; no pull o job `SCAN` falha carregando a **mensagem** do erro no `lastError` (a fila grava `error.message`, não o código). Nenhuma linha entra em `Events`. Nunca a época, nunca o relógio de agora (o mesmo evento reentregue mudaria de `payloadHash` e a dedupe pela UNIQUE morreria).

## 6. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `CONNECTOR_HTTP_TIMEOUT_MS` | 120000 | Timeout **por página** do conector (axios rejeita `ECONNABORTED`) |
| `CONNECTOR_DESTINATION_TIMEOUT_MS` | `min(30000, HTTP)` | Teto do lookup de destination (`CONNECTOR_DESTINATION_TIMEOUT`) |
| `SOURCE_BUDGET_PAGES_PER_HOUR` | 120 | Capacidade do refill do orçamento por fonte |
| `WORKER_POLICY_INTERVAL_MS` | 600000 | Tick das políticas do worker (`scan-recovery`, `silence-watchdog`) |
| `WATCHDOG_SILENCE_CYCLES` | 3 | Ciclos de cadência cobertos pela janela de silêncio (§8) |
| `WATCHDOG_MIN_WINDOW_MINUTES` | 30 | Piso da janela de silêncio, em minutos (§8) |
| `TENANT_PLAN_TTL_SECONDS` | 60 | Validade do cache do tier por tenant — a janela em que um upgrade ainda não vale (§10.2) |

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
| `tier_limit_exceeded` (409) ao criar fonte | A cota de fontes do plano está cheia (§10). **Não** é teto de período: esperar não libera vaga | Remover uma fonte, ou mudar o plano da assinatura — vale em até `TENANT_PLAN_TTL_SECONDS`, sem reprovisionar |
| Limites do plano não parecem valer | Plano DESCONHECIDO: container do provider indisponível, ou assinatura sem linha em `Tenants`. É fail-open deliberado (§10.2) | Procurar o WARN `[tenant-plan]` no log do `srv`; o consumo continua medido em `ConsumptionCounters` |
| `payload_property_unknown` (400) ao criar/editar fonte | Campo fora do modelo no payload (typo da UI ou do script) | Conferir a grafia; nada foi gravado |
| Fonte parou de trazer eventos e ninguém avisou | A regra `source-silent` do pack `connectivity-baseline` não está ativa numa matriz que alcance a fonte (§8) | Instalar o pack e ativar a regra na matriz — o EVENTO sintético nasce de qualquer forma e fica visível em `Events` |
| `source.silent` toda janela numa fonte de sandbox | Silêncio esperado no ambiente | Desativar a regra na matriz (o registro factual continua) ou desabilitar a fonte |

## 7.1 Manutenção de sistemas e fontes (pela tela)

A manutenção do dia a dia é **CRUD direto guardado** — não há action de ciclo de vida para `Systems`/`Sources`, e não é esquecimento: a regra que decide se uma escrita é aceitável vive no `before` da entidade, onde vale igual para a tela, para o assistente e para qualquer integração ([cap-backend.md §1 item 8](../standards/cap-backend.md)). Um `PATCH` vindo da tela atravessa exatamente os mesmos interceptadores que o assistente atravessa.

Papel exigido: **Admin** (`grant: '*'`). Viewer lê e não vê os botões — o esconder é ornamento; quem recusa é o serviço.

| Ato | Requisição | Campos enviados |
|---|---|---|
| Criar sistema | `POST Systems` | `name`, `type` (do catálogo `listSystemTypes()`), `description` |
| Renomear sistema | `PATCH Systems(<id>)` | `name`, `description` — **`type` não se edita** depois de criado |
| Excluir sistema | `DELETE Systems(<id>)` | — |
| Vincular fonte a sistema | `PATCH Sources(<id>)` | `system_ID` |
| Desvincular fonte | `PATCH Sources(<id>)` | `system_ID: null` — fonte sem sistema é estado legítimo e permanente ([ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)) |
| Ligar/desligar fonte | `PATCH Sources(<id>)` | `enabled` — desligar impede a **próxima** janela; a varredura em curso termina |
| Alterar cadência | `PATCH Sources(<id>)` | `scanEveryMinutes`, `scanOverlapMinutes`, `scanLookbackMinutes` |

Cada `PATCH` envia **só** os campos daquele ato. Campo que a tela não editou fica de fora de propósito: os guards leem `req.data.<campo>` direto, e mandar valor que ninguém mudou faria a guarda avaliar o que não é a intenção. Pelo mesmo motivo, **uma linha por requisição** — não há escrita em lote.

Fora deste conjunto, e por decisão: **criar e excluir FONTE** não existem aqui. A fonte nasce no assistente, que é onde a destination é escolhida e a conexão sondada (`listSourceCandidates` + `checkSourceDestination`); e parar de coletar é `enabled = false`, não exclusão — o histórico da fonte é preservado. **Conexão** (endereço, credencial) não tem tela em lugar nenhum do produto: vive na destination da subaccount do assinante ([ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)).

Recusas que a tela mostra como vieram do servidor: `system_name_taken` (409, vale em criar **e** em renomear), `cadence_below_floor` (400, com o piso que o servidor calculou para o plano do tenant — §10) e `entity_has_children` (409, com os bloqueadores). Os três estão na tabela do §7.

## 8. Porta PUSH — S/4HANA via SAP Event Mesh (F4b)

**A postura, primeiro** ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)): esta é a **única** integração S/4 do produto, e nela o CTX **não conecta em lugar nenhum**. O S/4 do cliente publica eventos de negócio no Event Mesh **da subaccount do cliente**, e o Event Mesh os entrega ao CTX por webhook. Consequências que valem como promessa comercial: sem túnel de rede, sem componente instalado na rede do cliente, **nenhuma credencial do ERP custodiada pelo provedor**, e é o cliente quem escolhe quais eventos saem.

### 8.1 O endpoint

```
OPTIONS /ingest/em/<subdomain>/<sourceId>     handshake (o broker ativa a subscription)
POST    /ingest/em/<subdomain>/<sourceId>     entrega de CloudEvents
```

`<subdomain>` é o subdomínio do assinante e `<sourceId>` o `ID` da fonte push — juntos eles endereçam o container e a linha; a credencial prova quem entrega.

| Aspecto | Contrato |
|---|---|
| Autenticação | Segredo **por fonte**, no header `Authorization` (`Bearer <segredo>` ou `Basic <qualquer>:<segredo>`). Gerado/rotacionado pela action `regeneratePushCredential`, que devolve o claro **uma vez** — o servidor guarda `salt$hash` e nenhum READ o expõe |
| Corpo | CloudEvents 1.0 **structured** (`application/cloudevents+json`): um objeto, ou um array no modo lote (teto por tipo) |
| Campos exigidos | `specversion` (1.x), `id`, `source`, `type` e `time` (instante que `Date` consiga interpretar — a verificação é `new Date(ce.time)`, mais tolerante que RFC 3339 estrita) — ausência é `422`; para `time` o código é o de §5, e a recusa acontece **antes** de enfileirar. **Lote é tudo-ou-nada**: um evento inválido recusa o lote inteiro e nenhum job nasce |
| Identidade do evento | `ce.id` vira `nativeEventId`; é ele que faz o **replay do broker** cair na UNIQUE de `Events` em vez de duplicar |
| Resposta | `202` com `{accepted, job}` — o processamento é do executor `INGEST`, sob a fila (claim/lease/backoff). O webhook **não** processa evento |
| Falha nossa | `500`, de propósito: é o status que faz o broker **reentregar**. Perder evento é pior que reentregar, e o dedupe absorve |

### 8.2 Derivação do `eventType`

`ce.type` no padrão `sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1` → `<entidade>.<operação>` (`Created→created`, `Changed/Updated→updated`, `Deleted→deleted`). Ex.: `sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1` → **`businesspartner.created`**. Fora do padrão, o tipo é o fallback fixo **`s4.event`** — nunca um tipo fabricado a partir do texto cru, que casaria regra por acidente.

`Events.normalized` do push: `eventType`, `category: 'push.cloudevent'`, `ceType`, `ceSource`, `ceSubject`, e `actorId`/`objectKey` quando o `data` os traz.

### 8.3 Como o cliente liga (ordem que funciona)

1. **No S/4**: habilitar o event enablement (S/4 privado exige o add-on e o canal de saída; o S/4 Cloud emite nativamente) e escolher os eventos a publicar.
2. **Na subaccount do cliente**: entitlements `enterprise-messaging` + `enterprise-messaging-hub` e uma instância de Event Mesh.
3. **No CTX**: criar a fonte push (`connectorType: 'S4_EVENTS'`, **sem** `destinationName`) e rodar `regeneratePushCredential` — anotar o segredo, que não volta a aparecer.
4. **No Event Mesh**: uma subscription do tipo **webhook** para a URL do §8.1, com o segredo no header de autenticação. O broker faz o handshake e ativa.
5. **Conferir**: publicar um evento de teste e ver o job `INGEST` completar (`Jobs`) e a linha em `Events`.

**Rotacionar o segredo invalida o anterior na hora** — a subscription precisa ser reconfigurada no mesmo ato, senão o broker passa a receber `401`.

### 8.4 O que o produto NÃO faz aqui

Não assina tópico pelo cliente, não configura o broker, não chama o S/4 e não escreve em nada do lado de lá (P12/TC-CTX-23): o único fluxo é de entrada. Fonte push **não** tem destination, watermark nem cadência de varredura — os campos `scanEveryMinutes`/`scanWatermarkTo` existem na linha por serem da mesma entidade, e ficam inertes.

## 9. Watchdog de silêncio de fonte

**O problema que ele resolve:** `Findings` vazio é indistinguível de "nada aconteceu". Para uma ferramenta de vigilância, auditoria silenciada **é** o incidente. Duas causas, ambas invisíveis para o resto do produto:

1. **Origem muda** — auditoria desligada/escopo revogado no emissor: os scans continuam `COMPLETED` com `records=0` e o watermark **avança** normalmente;
2. **Cadeia de varredura quebrada** — credencial expirada, destination apagada: o job falha e o `recovery` re-enfileira, mas se a causa persistir a fonte fica indefinidamente sem ingestão.

**Como funciona.** A política `silence-watchdog` roda a cada tick do worker, por tenant, e para cada fonte `enabled`:

**Duas janelas, de propósito** — e, desde a degradação por crédito, de **tamanhos diferentes**. Confundi-las foi o defeito que a revisão adversarial pegou, primeiro no uso e depois no tamanho:

| | Como é calculada | Para que serve |
|---|---|---|
| **Slot** (identidade) | Grade fixa ancorada na época, só da cadência **configurada**: `grade = max(WATCHDOG_SILENCE_CYCLES × scanEveryMinutes, WATCHDOG_MIN_WINDOW_MINUTES)`, `slotStart = floor(now / grade) × grade` | Dá o `nativeEventId` determinístico — é o que faz a UNIQUE absorver o 2º tick e limitar a **1 alarme por fonte × slot** |
| **Janela de silêncio** (medição) | **Deslizante**, terminando agora, com a cadência **efetiva**: `win = max(ciclos × scanEveryMinutes × fator, mínimo)`, `[now − win, now]` | Decide se a fonte está muda. Medir pelo slot daria um look-back de `now − slotStart` (de ~0 a `grade`) e alarmaria fonte **saudável** logo depois de cada virada da grade |

O `fator` é a **cadência efetiva** da degradação por crédito ([06_Credito_e_Consumo.md](06_Credito_e_Consumo.md) §4): a varredura que o produto espaçou de propósito não é silêncio. Ele entra **só na medição** — na grade, não: identidade não pode depender de um insumo que muda sozinho, ou o `credit-watch` publicando 1→4 entre dois ticks moveria o slot, mudaria o `nativeEventId` e o mesmo silêncio contínuo alarmaria duas vezes. Sem degradação em vigor o fator é 1 e as duas janelas voltam a ter o mesmo tamanho.

O fator vale **só para fonte de PULL** (a que tem `destinationName`). Fonte push não varre — quem entrega é o broker —, então a degradação não espaça nada nela e alargar a janela só atrasaria a detecção de um webhook quebrado.

| Passo | Regra |
|---|---|
| Grace | Fonte criada **dentro** da janela não é avaliada. Fonte antiga que nunca ingeriu **é** avaliada — destination quebrada desde o dia 1 é exatamente o caso a mostrar |
| Silêncio | Nenhum evento **não-sintético** com `occurredAt ≥ now − winMs` |
| Síntese | 1 linha em `Events` com `nativeEventId = ctx.silence:<sourceID>:<inícioDoSlotISO>` e `occurredAt` = **instante da detecção** (nunca o fim do slot, que está no futuro) |
| Idempotência | **Estrutural**: a UNIQUE `(source, nativeEventId, payloadHash)` absorve o 2º tick do mesmo slot e a corrida entre instâncias. O `payloadHash` é função **exata** do que o `nativeEventId` codifica (`eventType`, fonte, início do slot) — qualquer campo volátil nele faria a 2ª inserção passar por não colidir |
| Classificação | O watchdog chama a classificação **ele mesmo** — na causa (2) nenhum SCAN roda, e sem isso o sintético ficaria pendente para sempre |
| Alarme | É do cliente: a regra `source-silent` do pack `connectivity-baseline` (área `CONNECTIVITY`), ativada numa matriz. Sem a regra ativa o **evento** existe e o **aviso** não — separação deliberada entre registrar o fato e alarmar |

**Recorrência:** silêncio persistente gera 1 evento por slot subsequente ("continua mudo" é informação). O rate-limit é o próprio slot — por isso a regra do pack nasce com `cooldownMinutes: 0`.

**Payload de `Events.normalized` do sintético** (shape próprio — os campos da §5 são do mapper de fonte):

| Campo | Conteúdo |
|---|---|
| `eventType` / `objectType` | `source.silent` / `source` |
| `silenceSince` / `detectedAt` | Limites ISO do que foi **medido**: `now − winMs` e `now` |
| `slotStart` / `slotEnd` | O slot da grade que dá **identidade** ao alarme |
| `expectedEveryMinutes` / `cycles` | Cadência da fonte e ciclos configurados (diagnóstico — fora do hash) |
| `lastEventAt` | Última ingestão efetiva (não-sintética), ou `null` |
| `scanWatermarkTo` | Watermark no momento da detecção — **avançando** ⇒ origem muda; **parado** ⇒ cadeia quebrada |

**O que ele NÃO faz:** não abre conexão nenhuma, não lê sistema do cliente e não substitui o `scan-recovery` (aquele repara a cadeia; este avisa que ela não está produzindo).

**`destinationName` é normalizado na gravação:** espaços nas pontas são removidos **antes** de persistir (` minha-dest ` vira `minha-dest`). Duas fontes só diferem se as destinations diferem de fato — a comparação é exata, sem normalizar caixa (ver o comentário in-loco em `srv/lib/errors.js`, `sourceDestinationTaken`).
## 10. Limites por plano (F8a)

O tier da assinatura decide **duas** coisas no cadastro de fontes — e explicitamente **não** decide preço:

| O que o plano decide | Knob | `FREE` | `STANDARD` | Natureza |
|---|---|---|---|---|
| Quantas fontes o assinante pode cadastrar | `MAX_SOURCES` | 1 | 10 | **Cota do gratuito** (o funil) e, no pago, **trilho de segurança** ajustável por tenant — nunca item de preço ([ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md)) |
| Cadência mínima de varredura | `MIN_SCAN_MINUTES` | 60 | 15 | Proteção de capacidade — da plataforma **e** da fonte do cliente (orçamento de API) |

**O piso absoluto do produto (10 min) vence sempre.** O tier pode ser mais restritivo, nunca mais permissivo: o piso efetivo é `max(10, piso do tier)`. Um override de `MIN_SCAN_MINUTES` abaixo de 10 não afrouxa nada.

Estourar a cota responde **`409 tier_limit_exceeded`**, nomeando plano e limite. Não confundir com `quota_exceeded` (429), que é teto de consumo **por período** e se resolve esperando o ciclo seguinte: aqui esperar não resolve — o cliente remove uma fonte ou muda de plano. `CREATE` em lote conta pelo **tamanho do lote**: dois cadastros numa cota de um são recusados juntos, e nada é gravado.

**O que NÃO limita nada aqui é o consumo.** Créditos, pesos por operação, saldo, teto e degradação são a camada comercial da ADR-0021 e vivem na frente seguinte; esta entrega mede (§10.1) e aplica só o que está na tabela acima.

### 10.1 O que é medido

`ConsumptionCounters` acumula por período (`YYYY-MM`), métrica e **dimensão** (a classe do trabalho: kind do job, nome da política, canal, entidade) **quantidade física** — nunca valor. Quem apura é a **fronteira** por onde o trabalho passa ([ADR-0040](../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md)), não o módulo que o executa: um executor novo é apurado desde o dia em que nasce, sem escrever contador. Só trabalho **concluído** apura; a persistência é do módulo `srv/lib/metering/`, em transação própria, a cada `METER_FLUSH_MS`.

| Métrica | Dimensão | O que conta | Onde nasce |
|---|---|---|---|
| `jobRuns` | kind (`SCAN`, `INGEST`, `DIGEST`, `EXPORT`, `RETENTION`, `ARCHIVE`) | 1 por job **concluído** | fronteira de job do worker (`runJob`), depois do fecho comitado |
| `jobMillis` | kind | Tempo de parede do executor, em ms (inclui espera por fonte/relay/modelo) | fronteira de job |
| `policyRuns` / `policyMillis` | nome da política (`scan-recovery`, `credit-watch`, `usage-sampler`…) | 1 por tick concluído / duração | fronteira de política (`policyTick`) |
| `channelCalls` | `PUSH` / `API` | 1 por requisição **concluída** de canal: entrega do webhook aceita (2xx), operação OData com token client-credentials (`system-user`). Humano na tela **não** conta | fronteira de canal (middleware do webhook; `before('*')` do OData) |
| `ingestedEvents` | — | Eventos **novos** — duplicata deduplicada (overlap do pull, replay do broker) **não** conta | **declarado** pelo `SCAN` e pelo `INGEST` no retorno (`usage`); gravado pela fronteira só se o job concluir |
| `storageBytes` | — | Bytes gravados no Object Store (evidência, corpus e arquivo) | declarado por `EXPORT` e `ARCHIVE` |
| `notificationsSent` | — | Mensagens **entregues** pelo canal (`SENT`/`ACCEPTED_NO_ID`) | declarado pelo `DIGEST` |
| `auditRecords` | — | Registros emitidos ao Audit Log Service — repasse do custo do plano premium | observador do serviço `audit-log`, **uma** declaração por requisição |
| `aiTokens` | — | Espelho mensal dos tokens de IA (a linha rica vive em `AiConsumptionCounters`) | `srv/lib/ai/metering.js` |
| `recordDays` | entidade retida (`mav.context.Events`…) | Registros × dias: `COUNT(*)` de cada entidade de `RETENTION_OWNED`, **uma vez por dia UTC** (a UNIQUE de `UsageSamples.day` arbitra) | política `usage-sampler` |

Requisição que falha não conta `auditRecords` — e por construção, não por convenção: o serviço de auditoria é *outboxed*, a emissão só atravessa os handlers **depois** do commit, e operação revertida nunca chega a flushar. Pela mesma razão, a declaração é feita pelo próprio observador (agregada por requisição, em memória — quem persiste é o flush do módulo de apuração), nunca no fecho da requisição — que acontece **antes** do flush.

> **`auditRecords = 0` é o valor esperado hoje**, e não um defeito: a superfície atual não tem operação que emita auditoria — o único campo anotado do modelo (`Events.actorId`, `IsPotentiallyPersonal`) só geraria registro em **modificação**, e `Events` é somente leitura no `/main`; leitura só é logada para campos `IsPotentiallySensitive`, que não existem. O contador passa a se mover quando o produto ganhar entidade pessoal modificável ou campo sensível legível — o mecanismo está provado de ponta a ponta (emissão real ao ALS → `+1` exato, medido no DEV em 2026-08-19).

### 10.2 De onde vem o plano (e quando a mudança vale)

A fonte de verdade é uma só: a coluna `plan` da assinatura, no container do **provider**. O `srv` a lê por tenant e guarda por `TENANT_PLAN_TTL_SECONDS` (60 s).

Consequências que valem como contrato:

- **Upgrade não reprovisiona nada.** Mudar o plano é um `UPDATE` de uma coluna: nenhum deploy, nenhum re-subscribe, nada no container do assinante. A mudança passa a valer em **até um TTL**, e nesse intervalo duas instâncias de `srv` podem responder diferente — aceito, e nenhum dos dois desfechos é destrutivo.
- **Plano desconhecido não vira plano gratuito.** Se o container do provider estiver indisponível, ou a assinatura não tiver linha, **nenhum limite comercial é aplicado** e o log registra o motivo. Cair no tier mais restritivo pareceria conservador, mas bloquearia um cliente pagante por causa de uma indisponibilidade que ele não vê nem resolve. Só os invariantes absolutos do produto continuam valendo, e o consumo continua sendo medido — o excedente fica visível e cobrável.
- **Tier fora do catálogo avisa e não limita.** Um plano criado no cockpit que o produto ainda não conhece nunca é normalizado em silêncio para outro.
