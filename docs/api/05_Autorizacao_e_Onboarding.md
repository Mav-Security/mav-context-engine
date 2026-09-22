# 05 — Autorização e onboarding

Contrato de **papel→operação** do `MainService` e os endpoints que o assistente de onboarding consome. Complementa o [contrato de erro](00_Contrato_de_Erro.md) e as demais páginas de API desta pasta.

**Base:** `/main` · **Autenticação:** XSUAA (token do assinante) · **Frente:** F7.

> **Atenção ao caminho.** O serviço declara `@path: '/main'` **com barra inicial**, que no CAP é caminho ABSOLUTO: ele responde em `/main`, não em `/odata/v4/main`. Chamada direta ao backend usa `/main` (como as coleções 01–04). Pelo **shell**, a URL é a convencional `/odata/v4/main` e o approuter reescreve — medido: no backend, `/odata/v4/main/$metadata` dá 404 e `/main/$metadata` dá 403 (existe, autorização ativa).

---

## 1. Papéis

Três papéis, **cumulativos** (os role templates do `xs-security.json` já se referenciam nessa ordem):

| Papel | Para quem | O que acrescenta |
|---|---|---|
| `Viewer` | Quem acompanha | Leitura de tudo: fontes, sistemas, regras, matrizes, achados, execuções, extrações, catálogos |
| `Admin` | Quem opera | Criar/editar conteúdo (sistemas, fontes, regras, matrizes, vínculos, destinatários), publicar, ativar, pedir extração e baixar evidência |
| `TenantAdmin` | Quem responde pela assinatura | Configuração do tenant: template de e-mail e interruptor geral de notificação; parâmetros do tenant (teto de crédito — ADMIN_CONSUMO); modo de arquivamento, sonda e replay (custódia de evidência — era `Admin` até 2026-09-02, assimetria sem racional corrigida no PLAN §3.5) |

**A separação `Admin` × `TenantAdmin` é deliberada:** operar o produto (o dia a dia) é diferente de configurar a assinatura (o que vale para o tenant inteiro). Um analista pode publicar matriz sem poder desligar todos os e-mails da empresa.

### 1.1 Papel por operação

| Operação | Papel |
|---|---|
| `GET` em qualquer entidade | `Viewer` |
| `POST`/`PATCH`/`DELETE` em `Systems`, `Sources`, `Rules`, `RuleMatrices`, `MatrixRules`, `MatrixSources`, `MatrixNotificationTargets` | `Admin` |
| `UpsertSimpleRule`, `publishRule`, `revertRule`, `dryRunRule`, `copyRule` | `Admin` |
| `publishMatrix`, `discardDraft`, `rollbackMatrix`, `setMatrixActive`, `copyMatrix` | `Admin` |
| `installContentPack` | `Admin` |
| `requestExtraction`, `getDownloadUrl` | `Admin` |
| `listContentPacks`, `listSystemTypes` | `Viewer` |
| `listSourceCandidates`, `checkSourceDestination` | `Admin` |
| `PATCH` em `NotificationSettings` / `NotificationTemplates` | `TenantAdmin` |
| `uploadNotificationTemplate`, `setTemplateMode` | `TenantAdmin` |
| `listTenantParameters`, `setTenantParameter` | `TenantAdmin` |
| `checkArchiveDestination`, `setArchiveMode`, `replayArchive` | `TenantAdmin` *(era `Admin`; §3.5 do PLAN ADMIN_CONSUMO)* |
| `getCreditStatement` | `Viewer` |

Entidades `@readonly` (`Events`, `Findings`, `Notifications`, `Extractions`, `ObjectRegistry`, `ObjectAccessLog`, `ConsumptionCounters`, `RuleVersions`, `MatrixVersions`, `ContentPacks`, `JobRuns`) aceitam **só** leitura, para qualquer papel: escrever nelas é do pipeline, não do cliente.

### 1.2 Duas notas que evitam diagnóstico errado

- **A autorização não aparece no `$metadata`.** `@requires`/`@restrict` são avaliados em runtime e não viram anotação no EDMX (medido). Um cliente que tente derivar permissões do metadata não vai encontrá-las — os apps do shell leem os escopos do usuário em `/user-api/currentUser`, e isso serve para **esconder botão**, nunca como controle.
- **`@readonly` responde 405, não 403.** A checagem da anotação roda antes da de papel; numa entidade somente-leitura o cliente recebe "método não permitido" mesmo tendo papel de sobra.

---

## 2. `listSystemTypes` — catálogo de tipos de sistema

`GET /main/listSystemTypes()` · papel `Viewer` · [ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)

Conteúdo **do produto** (não do tenant): que fontes cada tipo de sistema oferece, o que cada uma captura, o guia oficial da SAP e a receita da destination.

```json
{ "value": [
  { "type": "BTP_SUBACCOUNT", "name": "SAP BTP — Subaccount",
    "description": "Subaccount da SAP BTP: quem entrou, o que foi configurado…",
    "sources": [
      { "connectorType": "AUDITLOG", "availability": "available",
        "name": "Audit Log API",
        "captures": "Autenticação, emissão de token, mudanças de role collection…",
        "guide": "https://help.sap.com/docs/btp/…",
        "destinationRecipe": "{\"Type\":\"HTTP\",\"Authentication\":\"OAuth2ClientCredentials\",…}" },
      { "connectorType": "CF_EVENTS", "availability": "available", "name": "CF Events",
        "captures": "Ciclo de vida de apps e serviços: deploy, restart, bind/unbind, escala…",
        "guide": "https://v3-apidocs.cloudfoundry.org/…",
        "destinationRecipe": "{\"Type\":\"HTTP\",\"Authentication\":\"OAuth2Password\",\"clientId\":\"cf\",…}" }
    ] } ] }
```

**`availability` é contrato, não enfeite:**

| Valor | Significado | O cliente pode criar a fonte? |
|---|---|---|
| `available` | **Derivado**: existe adaptador para aquele `connectorType` no produto, e é do descritor dele que vêm o nome, o que a origem captura, o guia e a receita. O arquivo do catálogo não escreve esse valor | **Sim** |
| `planned` | **Escrito** no arquivo, e o único valor que ele escreve. O conector ainda não existe | **Não** — a criação é recusada com `422 connector_not_available`. Desde 2026-08-10 a entrada **não aparece** na superfície do produto (o campo continua no dado; quem esconde é a UI — adendo do [ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)) |

Desde o catálogo v3.0.0 o arquivo diz **quem oferece o quê**, e a entrada de uma origem já implementada se reduz ao `connectorType`. Três coisas **quebram a suíte** (verificação estrutural), e cada uma corresponde a uma forma de o catálogo mentir: entrada de origem implementada que carregue texto ou `availability` (duas sedes para a mesma frase — é a divergência entre elas que aparece na tela do cliente); entrada sem adaptador que não se declare `planned` (promessa sem conector, que o wizard ofereceria como clicável); e `availability` escrita com qualquer valor que não seja `planned`. Para a resposta da API nada disso muda: o shape e o conteúdo são os mesmos de antes.

`destinationRecipe` vem **serializado como string JSON** (o CDS não tem tipo aberto); parse no cliente.

### 2.1 O texto sai no idioma do request

`name`, `description`, `captures` e as **instruções** da receita (`URL`, `_hint`) são resolvidos pelo `Accept-Language` da requisição, com a mesma regra do [contrato de erro §4](00_Contrato_de_Erro.md): allowlist `{pt, en}` e fallback **explícito** para `pt`. Locale não suportado (`ja-JP`) responde em português.

A regra vale igual para os dois lados da sede: o texto de uma origem implementada vem do descritor do adaptador e é resolvido aqui, do mesmo jeito; o da entrada `planned` vem do arquivo. Quem cobra a paridade dos idiomas muda de lugar junto com o texto — para a origem implementada é a composição dos adaptadores, que recusa antes de o serviço subir.

Isto **não é opcional para o cliente**: o catálogo é conteúdo do servidor, e a UI só traduz o que está nos bundles dela — um app que não carimbe o header exibe o catálogo em português no meio de uma tela em inglês (defeito medido em 2026-08-10 no assistente de onboarding, que usa `fetch` em vez de `ODataModel` e por isso mandava o `Accept-Language` do navegador, não o idioma escolhido pelo usuário).

Os **valores literais** da receita (`Type`, `Authentication`, `MAV.connectorType`) **nunca** são traduzidos: são o que o cliente copia para a destination, e traduzi-los quebraria o cadastro.

Contrato medido do `req.locale` (cds 10, 2026-08-10): `pt-BR` → `pt`; `ja-JP` → `ja` (cai no fallback); **header ausente** → `en` (default do framework, não `pt` — divergência conhecida da tabela do §4 do contrato de erro, registrada em `DT-CTX-I18N-BACKEND-01`).

---

## 3. `listSourceCandidates` — destinations do assinante

`GET /main/listSourceCandidates()` · papel `Admin` · [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)

Lista as BTP Destinations **da subaccount do próprio assinante** que carregam o contrato `MAV.connectorType`. É o picker do assistente de onboarding.

```json
{ "value": [
  { "name": "Central_Audit_Log_Service", "connectorType": "AUDITLOG", "available": true },
  { "name": "IAS_Corporativo",           "connectorType": "IAS_CHANGELOG", "available": false }
] }
```

Devolve **três campos e nada além**. A listagem do SDK traz `clientSecret` e `tokenServiceUrl` em claro; a projeção explícita existe justamente para que credencial do cliente não saia pela API do produto.

### 3.1 Isolamento — o que essa function garante e por quê

O método de listagem do SDK **não aceita** estratégia de seleção e faz *fallback silencioso para o provedor* quando o token do assinante não resolve. Medido: um subdomínio inexistente devolvia as destinations da MAV, sem erro. Duas consequências no contrato:

1. **Só funciona no caminho de request.** A function exige o token da requisição — que a autenticação do CAP já validou e o cliente não forja.
2. **Divergência de tenant é recusa, não fallback.** O produto compara o tenant declarado no token emitido com o do assinante e responde `403 destination_listing_tenant_unresolved` se diferirem. Recusar é a única resposta correta: devolver a lista do provedor seria mostrar ao cliente conexões que não são dele.

| Situação | Resposta |
|---|---|
| Token do assinante, destinations presentes | `200` com as candidatas |
| Token do assinante, nenhuma destination com `MAV.*` | `200` com `value: []` — o assistente orienta o cadastro no cockpit **do cliente** |
| Contexto de assinante ausente | `403 destination_tenant_context_required` |
| Token emitido para outro tenant | `403 destination_listing_tenant_unresolved` |
| Papel insuficiente | `403` |

**Lista vazia não é erro.** O produto não cria destination (nem custodia credencial): quem cadastra é o administrador do cliente, no cockpit da subaccount dele, com a receita que o `listSystemTypes` fornece.

---

## 4. `checkSourceDestination` — a conexão FUNCIONA?

`POST /main/checkSourceDestination` · papel `Admin` · [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)

`listSourceCandidates` prova que a destination **existe** e cumpre o contrato `MAV.*`. Isso não é a mesma coisa que ela **funcionar**: segredo errado, URL trocada ou cliente OAuth sem permissão no sistema de origem passam por toda a validação de cadastro e só falham na primeira varredura — quando o cliente já saiu da tela e o único vestígio é `JobRuns.lastError`. Esta action antecipa o desfecho para o instante em que ele ainda é barato de corrigir.

```json
{ "destinationName": "Central_Audit_Log_Service" }
```

```json
{ "destinationName": "Central_Audit_Log_Service", "ok": true, "stage": "CREDENTIAL",
  "connectorType": "AUDITLOG", "code": "",
  "message": "Conexão verificada: a destination 'Central_Audit_Log_Service' respondeu e o produto sabe ler o tipo 'AUDITLOG'.",
  "checkedAt": "2026-08-10T14:03:11.204Z" }
```

### 4.1 As três camadas — e por que `stage` é contrato

A verificação roda em ordem e para na primeira que falhar. `stage` diz em qual parou, e é isso que transforma "não funcionou" em "o QUE não funcionou" — cada camada manda o cliente para um lugar diferente:

| Ordem | `stage` | O que prova | Falha ⇒ `code` | O que o cliente faz |
|---|---|---|---|---|
| 1 | `DESTINATION` | Existe na subaccount **do assinante** e traz `MAV.connectorType` | `destination_missing_contract` | Acrescenta a Additional Property no cockpit dele |
| 2 | `CONNECTOR` | O produto tem leitor para aquele `connectorType` | `connector_not_available` | Nada — é roadmap; a fonte não vai ler |
| 3 | `CREDENTIAL` | **Leitura real** contra o sistema de origem | `source_check_read_failed` · `source_check_timeout` | Corrige credencial/URL/permissão, ou tenta de novo |

`ok: true` sempre vem com `stage: "CREDENTIAL"` — é a camada que a verificação alcançou, e alcançá-la é ter passado pelas três.

**A camada 3 é uma chamada de rede ao sistema DO CLIENTE**, e por isso tem coleira: **uma** página, janela de **5 minutos**, orçamento de **1** requisição e teto de **15 s** (`SOURCE_CHECK_TIMEOUT_MS`) — bem menor que o teto do worker (`CONNECTOR_HTTP_TIMEOUT_MS`, 120 s), porque aqui há um humano parado numa tela ocupada. **Zero registro na janela é sucesso:** o que prova a credencial é a origem ter respondido, não ter havido evento nos últimos cinco minutos.

### 4.2 Falha de verificação não é erro HTTP

Reprovar é desfecho **normal** deste fluxo: a resposta é `200` com `ok: false` e o diagnóstico em `message`. O assistente mostra isso inline, ao lado de "testar de novo" — lançar erro abriria caixa de erro para um resultado esperado, e o cliente precisa da tela para corrigir.

Continuam **erro**, com o envelope do [contrato](00_Contrato_de_Erro.md), as condições que não são desfecho da verificação:

| Situação | Resposta |
|---|---|
| Conexão verificada | `200` com `ok: true` |
| Qualquer das três camadas reprovou | `200` com `ok: false` + `stage` + `code` + `message` |
| `destinationName` ausente ou vazio | `400 field_required` |
| Contexto de assinante ausente | `500 destination_tenant_context_required` |
| Destination não existe na subaccount | `404 destination_not_found` |
| Papel insuficiente | `403` |

Os códigos `source_check_read_failed` e `source_check_timeout` **só existem dentro do resultado** — nunca num envelope de erro. Um cliente que roteie por `code` os encontra em `SourceCheckResult.code`, e não em `error.code`.

### 4.3 O que o diagnóstico nunca carrega

`message` é derivada de status HTTP e código de rede — **nunca do corpo da resposta** do sistema de origem, que pode ecoar o token recém-obtido. A resposta também não traz nada da destination além do nome e do `connectorType`: credencial do cliente não sai pela API do produto, aqui pela mesma razão que não sai no picker.

O `checkedAt` existe para a tela poder dizer *quando* verificou, e o eco de `destinationName` para ela **descartar** resposta de uma conexão que o usuário já trocou — sem esse eco, uma resposta atrasada estamparia o veredito da destination errada.

---

## 5. `JobRuns` — execuções da fila

`GET /main/JobRuns` · papel `Viewer` · somente leitura

Projeção de `Jobs` para visibilidade operacional: `kind`, `status`, `source`, `matrix`, `scheduledAt`, `attempts`, `maxAttempts`, **`lastError`**, `windowFrom`, `windowTo`.

`lastError` é o campo que transforma silêncio em diagnóstico: sem ele, uma credencial de destination expirada aparece como "zero achados" e o cliente não tem como distinguir de "nada aconteceu".

**Não expõe** `payload`, `leaseUntil`, `lockedBy` nem `runtimeCapSeconds` — são a mecânica de claim e fencing da fila, não informação de produto. **Não aceita mutação**: reprocessamento é do próprio orquestrador (backoff e recuperação automática), nunca da API.

### 5.1 `JobStatusSummary` — o agregado da fila

`GET /main/JobStatusSummary` · papel `Viewer` · somente leitura

Contagem por `kind` + `status`, para responder "há falha na fila?" sem varrer `JobRuns` linha a linha:

| Campo | Tipo | Significado |
|---|---|---|
| `kind` | String | `SCAN`, `DIGEST`, `EXPORT`, `RETENTION` (chave) |
| `status` | String | `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED` (chave) |
| `total` | Integer | quantas linhas nesse par |
| `lastChangeAt` | Timestamp | `max(modifiedAt)` do grupo — distingue um `FAILED` de agora de um de meses atrás |

```http
GET /main/JobStatusSummary?$filter=status eq 'FAILED'
```

É a fonte do contador/badge de falhas e do monitoramento externo. Como toda a agregação acontece **dentro do container do tenant** (ADR-0014), não há predicado de tenant a aplicar. Escrita é recusada (`@readonly`): quem move status é a mecânica da fila (ADR-0016). Para o rastro operacional correspondente no log do worker — marcadores `job_terminal_failure` e `unclassified_backlog` —, ver [job-queue.md §3.2](../runtime/job-queue.md).

---

## 6. Fluxo do assistente de onboarding

Ordem que o app segue, e o motivo de cada passo existir:

| # | Passo | Chamada | Por quê |
|---|---|---|---|
| 0 | Sistema | `listSystemTypes()` → `POST Systems` | O cliente pensa "vou conectar meu IAS", não "vou criar uma fonte AUDITLOG" ([ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)) |
| 1 | Fonte | `listSourceCandidates()` → `checkSourceDestination(name)` → `POST Sources` (com `system`) | Criar a fonte habilitada **dispara a primeira varredura na hora** — e uma conexão que não funciona só se revelaria ali, com o cliente já fora da tela (§4) |
| 2 | Conteúdo | `listContentPacks()` → `installContentPack` | Instala a matriz gerenciada, que **nasce inativa** ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)); pack descontinuado não aparece na lista, e o install dele responde 409 `content_pack_deprecated` |
| 3 | Destinatários | `POST MatrixNotificationTargets` | Quem recebe o resumo **desta** matriz |
| 4 | Cadências | `PATCH Sources.scanEveryMinutes` · `PATCH RuleMatrices.digestEveryMinutes` | Varredura e resumo têm ritmos independentes ([ADR-0026](../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md)) |
| 5 | Ativação | `setMatrixActive(matrix, true)` | **Publicar não ativa**: ligar a detecção é ato próprio |

O passo 1 **não trava** quando a verificação reprova: uma indisponibilidade momentânea do sistema de origem não pode prender o cliente na tela. O que o assistente exige, aí, é confirmação explícita — e a pergunta diz a consequência (a fonte nasce e não lê nada até o cadastro ser corrigido), em vez de um "tem certeza?" que não informa.

### 6.1 Primeira varredura imediata

Criar uma fonte **habilitada** enfileira um job `SCAN` para o instante da criação, e não no próximo ciclo de recuperação (que é de ~10 minutos). O assistente acompanha por `JobRuns` e pelas contagens de `Events`/`Findings`.

O predicado anti-duplicação é o mesmo dos outros dois caminhos que criam job de varredura, então nenhuma combinação de ordem gera dois jobs vivos para a mesma fonte.

> **Ressalva honesta sobre o resumo de amostra:** se a varredura fechar **antes** do passo 5, os eventos são classificados com a matriz ainda inativa e não voltam a ser avaliados — o resumo pode mostrar achados zerados mesmo com tudo configurado corretamente. Não é falha de configuração, e os ciclos seguintes já rodam com a matriz ligada. O comportamento está registrado como dívida (`DT-CTX-ATIVACAO-CLASSIFICACAO-01`).

---

## 7. Parametrização do tenant — `listTenantParameters` / `setTenantParameter`

O primeiro caminho de **escrita governada** de `TenantSettings` (ADMIN_CONSUMO; consumidor de UI: `ctx-admin`, painel Parâmetros). O validador é o **registry fechado** (`srv/lib/tenant-settings-registry.js`) — chave, faixa e a allowlist `clientWritable` vivem lá; abrir uma chave nova ao cliente é decisão de produto no registry, nunca mudança de mecânica.

**`listTenantParameters()`** (function, `TenantAdmin`) → `many TenantParameter`:

```json
{ "name": "CREDIT_MONTHLY_CAP", "value": "500", "effective": 500,
  "source": "OVERRIDE", "min": 0, "max": 1000000, "clientWritable": true }
```

`source`: `OVERRIDE` (linha do tenant no provider) > `TIER` (default do plano) > `DEFAULT` (registry). `value` é o override cru (nulo sem linha); `effective` é o clampado que o produto realmente usa.

**`setTenantParameter(name, value)`** (action, `TenantAdmin`) — o tenant vem **sempre do contexto** da requisição (ADR-0007): não existe parâmetro de tenant. Ordem de guarda e erros ([00_Contrato_de_Erro.md](00_Contrato_de_Erro.md)):

| Guarda | Erro | Status |
|---|---|---|
| chave fora do registry | `unknown_setting` | 400 |
| chave sem `clientWritable` (allowlist: os dois tetos do cliente — `CREDIT_MONTHLY_CAP` e `AI_MONTHLY_TOKEN_CAP`) | `setting_not_client_writable` | 403 |
| valor fora da faixa | `setting_out_of_range` (a faixa vem na mensagem) | 400 |
| binding da plataforma indisponível | `platform_unavailable` — **fail-closed**: nada foi escrito | 503 |

Escrita aceita: UPSERT no container do provider (`platform-reader.js`, ponto único de SQL cru), **evento `ConfigurationModified` no canal de auditoria** (P15 — e o `auditRecords` do mês conta o repasse) e resposta = a linha **re-lida** (nunca eco do payload). Exemplos executáveis: [`requests/credito.http`](requests/credito.http).

## 8. Coleção de requests

Exemplos executáveis: [`requests/onboarding.http`](requests/onboarding.http).
