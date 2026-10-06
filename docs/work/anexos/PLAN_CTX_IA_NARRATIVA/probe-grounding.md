# Medição do contrato de grounding — AI Core / Orchestration

**Quando:** 2026-09-25 (primeira medição, que parou) e 2026-09-26 (resolução e medição completa). **Onde:** de dentro do droplet `mav-ctx-srv` (org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`), com o node do buildpack (`/home/vcap/deps/0/node/bin/node`), a destination `mav-ctx-aicore` resolvida por `srv/lib/destinations.js` e o transporte `@sap-cloud-sdk/http-client` com `{ fetchCsrfToken: false }` — o mesmo de `srv/lib/ai/orchestration.js`. Cabeçalho `AI-Resource-Group: default` em toda chamada.

**AI API host:** `api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` (landscape `us10`). Nenhum segredo aparece aqui: as credenciais da destination ficaram na memória do processo, os tokens nunca foram impressos, e as sondas viveram no scratchpad da sessão.

> **Leia a §6 primeiro.** O 500 de 2026-09-25 **não era ausência de capacidade**: era a janela de onboarding de grounding do resource group, que leva horas e responde 500 opaco enquanto dura. Em 2026-09-26 o contrato foi medido de ponta a ponta e a ETAPA 1 fechou. As §1–§5 ficam como história do diagnóstico; a §2 traz os valores finais.

## 1. Os passos de 2026-09-25, com request e response reais

### 1.1 Modelos implantados e deployment do Orchestration

`GET /v2/lm/deployments?scenarioId=foundation-models` → **200**, `resources` com **0 itens**. Não há deployment de modelo de base próprio — coerente com o desenho: o produto só fala com o Orchestration (ADR-0011), que resolve o modelo por nome.

`GET /v2/lm/deployments?scenarioId=orchestration` → **200**, **1** `RUNNING`. É o mesmo lookup de `orchestration.js` (`resolveDeploymentPath`).

### 1.2 Vector API antes de qualquer mudança

```
GET /v2/lm/document-grounding/vector/collections          → 400
GET /v2/lm/document-grounding/retrieval/dataRepositories  → 400
{"error":{"code":"400","message":"resource group is not provisioned for grounding",
  "requestId":"bbb32e77aff1fd5a5940a89f4c524d54",
  "details":[{"code":"400","message":"resource group is not provisioned for grounding"}]}}
```

A API **existe** na região e recusa por configuração do resource group, não por rota ausente.

### 1.3 Estado dos resource groups

`GET /v2/admin/resourceGroups` → **200**, `count: 4`. Todos `PROVISIONED`, `statusMessage: "All onboarding steps are completed."`, **`labels: []`** em todos — `default`, `ctx-t-e2e`, `ctx-90ea880a-45db-4c36-a2c9-59634e2e9715`, `ctx-t-probe-filter`.

Isto é o que `ensureResourceGroup` (`srv/lib/ai/resource-groups.js`) cria hoje: `POST /v2/admin/resourceGroups { resourceGroupId }`, **sem rótulo**. Nenhum RG do tenant estava habilitado para grounding.

### 1.4 Provisionar o RG para grounding

```
PATCH /v2/admin/resourceGroups/default
{ "labels": [ { "key": "ext.ai.sap.com/document-grounding", "value": "true" } ] }
→ 202  (corpo vazio — a ação é ASSÍNCRONA)
```

Depois do PATCH, `GET /v2/admin/resourceGroups/default` devolve `status: PROVISIONED`, `labels` com o rótulo e `statusMessage: "All onboarding steps are completed."` — **a mensagem de onboarding não fala do passo de grounding**, e é o que faz o 202 parecer concluído quando não está.

E o erro da Vector API **mudou de classe**, o que prova que o rótulo tem efeito:

```
GET /v2/lm/document-grounding/vector/collections → 500   (antes: 400)
{"error":{"code":"500","message":"Internal Server Error",
  "requestId":"9258293bed920596a28967fdbfe7aadd",
  "details":[{"code":"500","message":"Internal server error when calling document grounding api."}]}}
```

O mesmo 500 em `GET .../retrieval/dataRepositories`, `GET .../pipelines` e `POST .../vector/collections`. Polado a cada 15 s por **4 minutos** e reconferido **≈20 e ≈45 minutos** depois: idêntico.

### 1.5 RG novo, criado já com o rótulo

```
POST /v2/admin/resourceGroups
{ "resourceGroupId": "ctx-probe-grounding",
  "labels": [ { "key": "ext.ai.sap.com/document-grounding", "value": "true" } ] }
→ 202 {"resourceGroupId":"ctx-probe-grounding","tenantId":"bb8e6a70-…"}
```

O RG ficou em `PROVISIONING` por todo o tempo observado em 2026-09-25 (14 leituras em 195 s, `statusMessage` vazio) e a Vector API nele dava o mesmo 500. **Em 2026-09-26 amanheceu `PROVISIONED`** — é este RG que provou a causa (§6.1).

### 1.6 A completion COM `grounding_module_config`

Request (RG `default`, `POST <deployment>/completion`):

```json
{ "orchestration_config": { "module_configurations": {
    "llm_module_config": { "model_name": "gpt-4o-mini", "model_params": { "max_tokens": 200 } },
    "templating_module_config": { "template": [
      { "role": "user", "content": "Contexto:\n{{?groundingOutput}}\n\nPergunta: {{?groundingQuery}}" } ] },
    "grounding_module_config": {
      "type": "document_grounding_service",
      "config": {
        "filters": [ { "id": "reglib",
          "data_repositories": ["00000000-0000-0000-0000-000000000000"],
          "data_repository_type": "vector",
          "search_config": { "max_chunk_count": 3 } } ],
        "input_params": ["groundingQuery"],
        "output_param": "groundingOutput" } } } },
  "input_params": { "groundingQuery": "O que a LGPD exige sobre registro das operações de tratamento?" } }
```

Response em 2026-09-25 (serviço em onboarding) → **503**:

```json
{"request_id":"1be1cf98-fb46-9434-b4bb-4ca8b1912da8","code":503,
 "message":"One of the services that were configured for this request is currently unavailable. Document Grounding Service returned an error response. Originally encountered status code: 500.",
 "location":"Grounding Module",
 "module_results":{"templating":[{"content":"Contexto:\n{{?groundingOutput}}\n\nPergunta: {{?groundingQuery}}","role":"user"}]}}
```

O shape é **validado no servidor** — removendo `output_param` e acrescentando um campo inexistente:

```
→ 400 {"request_id":"488e5a92-…","code":400,
  "message":"400 - Request Body: 'output_param' is a required property - 'orchestration_config.module_configurations.grounding_module_config.config'.",
  "location":"Request Body"}
```

### 1.7 Onde vivem os resultados do módulo

Completion **nua** (sem grounding), 200. Chaves de topo: `request_id, module_results, orchestration_result`. `orchestration_result`: `id, object, created, model, system_fingerprint, choices, usage`. `module_results`: `templating, llm`. **`module_results` é chave de topo**, irmã de `orchestration_result` — e com grounding ativo é onde `grounding` entra (§6.3).

## 2. Decisão → valor medido (valores finais, 2026-09-26)

| Decisão que o código precisa tomar | Valor medido |
|---|---|
| Endpoint da coleção | `/v2/lm/document-grounding/vector/collections` — `GET` lista `{count, resources[]}`; `POST` cria com **202 e corpo vazio, sem `Location`**; a coleção aparece na lista em ≤ 3 s; `GET …/collections/<id>` devolve o registro; `GET …/collections/<id>/status` **não existe** (404) |
| Shape da coleção | `{ id, title, embeddingConfig: { modelName }, metadata: [ { key, value: [string] } ] }` |
| Campo do modelo de embedding | `embeddingConfig.modelName` — aceito **e ignorado**: `text-embedding-ada-002`, `text-embedding-3-small` e até `modelo-que-nao-existe` viraram coleções com `modelName: "text-embedding-3-large"` (202 nos três; nenhuma rejeição, síncrona ou assíncrona) |
| Modelo de embedding efetivo | **`text-embedding-3-large`**, decidido pela plataforma neste landscape. O produto envia um valor e **lê de volta** o que ficou — é o gravado que vai à ficha técnica |
| Pré-condição do resource group | rótulo `ext.ai.sap.com/document-grounding: true`; sem ele, **400** `resource group is not provisioned for grounding` |
| Forma de habilitar | `PATCH /v2/admin/resourceGroups/<id> { labels: [...] }` ou `POST` com `labels` na criação → **202 assíncrono**. A onboarding de grounding leva **horas** (medido: mais de 45 min e menos de ~18 h); `statusMessage` do RG **não** reporta esse passo; durante a janela **toda superfície** de grounding devolve 500 (§6.1) |
| Endpoint dos documentos | `POST …/collections/<id>/documents` → **201 em 579 ms**, corpo `{ documents: [ { id, metadata } ] }`; `GET …/collections/<id>/documents` lista `{count, resources[{id, metadata}]}` — visível 779 ms após o POST; `GET …/documents/<docId>` devolve os `chunks[{ id, content, metadata }]` |
| Shape do documento/chunk | `{ documents: [ { metadata: [{key, value[]}], chunks: [ { content, metadata: [{key, value[]}] } ] } ] }`. A plataforma **acrescenta** `matchMode: "ANY"` aos metadados do documento e `sap.document-grounding/language: ["pt"]` a cada chunk (detecção de idioma automática). `matchMode` **não** precisa ser enviado |
| Limite de tamanho por chunk | não medido por sobrecarga; chunks de ~190 caracteres aceitos. O teto editorial de 1.200 da biblioteca fica **abaixo** de qualquer limite documentado pela SAP |
| Chaves aceitas em `grounding_module_config` | `type: 'document_grounding_service'`; `config.filters[].{id, data_repositories, data_repository_type: 'vector', search_config.max_chunk_count}`; `config.input_params: [..]`; `config.output_param` — validadas server-side; `output_param` **obrigatório** |
| Onde aparecem os chunks devolvidos | `module_results.grounding` = `{ message: "Grounding module executed successfully on grounding input.", data: { grounding_query: "grounding call", grounding_result: "<chunk>```<chunk>…" } }` — **uma string**, chunks concatenados por três crases, **ordenados por relevância** (a mesma coleção devolveu `#1` primeiro para a pergunta do `#1` e `#2` primeiro para a do `#2`); `grounding_query` é um rótulo fixo, não a consulta |
| Como o modelo cita | O prefixo literal `[reg:<doc>#<n>]` dentro do chunk chega inteiro ao modelo, que o reproduz na resposta (`content: "… legítimo interesse [reg:probe-doc#1]."`) — o perímetro confere o id contra os prefixos presentes em `grounding_result` |
| `data_repositories: ["*"]` | **Inclui o repositório embutido `SAP Help Portal - help.sap.com`** (`retrieval/dataRepositories` lista-o mesmo sem coleção nenhuma). O produto **nunca** usa `*`: aponta o id da coleção da biblioteca |
| Como falha apontando para coleção inexistente | **400** com `location: "Grounding Module"` e `message: "400 - Grounding Module: Document Grounding retrieval API returned: One or more collections could not be found: ['Collection <id> not found']"` |
| Como falha quando o serviço está fora / em onboarding | **503** com `location: "Grounding Module"`, `message` citando `Originally encountered status code: 500`, e `module_results` presente no corpo do erro |
| Sem grounding | completion nua continua com `module_results: { templating, llm }` — nada muda para o chat e o `explainFinding` |
| Tempos | criação da coleção: 202 + visível em ≤ 3 s; ingestão de 1 documento / 2 chunks: 201 em 579 ms, consultável em 779 ms; completion fundamentada: **1.463 ms** (118 + 34 tokens); chamadas administrativas: 100–150 ms |
| Apagar | `DELETE …/collections/<id>` → **202** assíncrono; lista vazia 6 s depois. `DELETE /v2/admin/resourceGroups/<id>` → 202 `Resource Group deletion scheduled` quando não há ação pendente |
| A IA existente (IA-F1) sobreviveu a tudo | **Sim**: `POST <deployment>/completion` → 200, `content: "Ok."`, conferido depois de cada mudança nos dois dias |

## 3. Veredito (revisado em 2026-09-26)

**O contrato serve e o serviço está de pé.** Coleção, ingestão, recuperação por relevância, citação por id e limpeza foram medidos com request e response reais. A única condição operacional que o produto precisa absorver é a **janela de onboarding**: um resource group recém-rotulado passa horas respondendo 500 em toda superfície de grounding, com `statusMessage` que não conta isso. O código da IA-F2 trata esse 500/503 como `grounded: false` com cooldown (o desenho de `ensureRegulatoryLibrary` já previa a degradação) — e o rótulo entra no `ensureResourceGroup`, para que o RG de qualquer tenant nasça pronto.

O veredito de 2026-09-25 ("ausência de capacidade") **estava errado na causa e certo na regra**: com 500 persistente por mais de 45 minutos em quatro superfícies e dois RGs, a parada do §10.2 item 3 era o que o PROMPT mandava. O que faltou foi um dado que só o tempo trouxe.

## 4. Resíduo de paisagem — estado em 2026-09-26

| O que ficou | Estado | O que fazer |
|---|---|---|
| RG `default` com `labels: [ext.ai.sap.com/document-grounding=true]` | `PROVISIONED`, grounding **funcional**, IA-F1 intacta | **Manter** — é a configuração que a feature exige; a reversão pedida em 2026-09-25 deixou de fazer sentido |
| RG `ctx-probe-grounding` | `PROVISIONED`; `DELETE` → **202** `Resource Group deletion scheduled` em 2026-09-26; ainda listado minutos depois (exclusão assíncrona) | Confirmar a ausência em `GET /v2/admin/resourceGroups`; repetir o `DELETE` se ainda constar |
| Coleções de sonda (`ctx-reglib-probe`, `ctx-probe-modelo-invalido`, `ctx-probe-3-small`) | **Apagadas** (202 cada; lista vazia; `dataRepositories` só com o `help.sap.com` embutido) | Nada |

## 5. Caminhos de 2026-09-25 — superados

Os três caminhos escritos na primeira versão desta seção (esperar a SAP, trocar de região, rebaixar o grounding a opcional) ficaram **sem objeto**: o serviço responde. Ficam registrados dois fatos que ainda valem: o plano DEV/Build **não permite abrir incidente** na SAP — portanto a única saída real, se o serviço voltasse a falhar, seria diagnóstico próprio como o da §6; e `us10` **está** na lista de regiões com Document Grounding (§7, fonte 6), então trocar de região nunca foi necessário.

## 6. Resolução — 2026-09-26

### 6.1 A causa: onboarding assíncrono de horas, com 500 opaco

Mesmo transporte, mesmo RG, mesma requisição de 2026-09-25 — sem nenhum header a mais:

```
V1  GET /v2/lm/document-grounding/vector/collections   (só AI-Resource-Group)   → 200 {"count":0,"resources":[]}
```

E o RG de sonda, que ficara preso:

```
ctx-probe-grounding  status=PROVISIONED  labels=[document-grounding=true]  msg=All onboarding steps are completed.
GET collections nele → 200 {"count":0,"resources":[]}
```

Linha do tempo: `PATCH` no `default` ≈ 17:52 UTC de 2026-09-25; 500 confirmado até ≈ 18:40 UTC; 200 na primeira leitura de 2026-09-26. A onboarding levou **mais de 45 minutos e menos de ~18 horas**. Nada mudou no produto, na destination, nos headers ou na região.

### 6.2 A hipótese do `Content-Type` — testada e refutada para este caso

Matriz no `GET`, RG `default`, headers efetivamente enviados lidos do `ClientRequest` do axios:

| Variante | Headers enviados (além de `AI-Resource-Group`) | Resultado |
|---|---|---|
| V1 sem header extra | `accept: application/json, text/plain, */*` | **200** |
| V2 | `content-type: application/json` | **200** |
| V3 | `accept: application/json` | **200** |
| V4 | `content-type` + `accept` | **200** |
| V5 | `content-type` + `accept` + corpo vazio (`content-length: 2`) | **200** |

Os cinco devolvem o mesmo. E os `POST`s de 2026-09-25 **já** levavam `Content-Type: application/json` (o axios o põe quando `data` é objeto; conferido no `ClientRequest`) e mesmo assim davam 500. O header não era a variável — o tempo era. O relato da Community continua plausível para *outro* cliente HTTP que mande `POST` sem `Content-Type`; para o transporte do produto, não se aplica.

### 6.3 A ETAPA 1 §1.2, passo a passo, com o serviço de pé

**Passo 1 — coleção.** `POST …/vector/collections { title: "ctx-reglib-probe", embeddingConfig: { modelName: "text-embedding-ada-002" }, metadata: [ { key: "purpose", value: ["probe"] }, { key: "hash", value: ["probe"] } ] }` → **202**, corpo vazio. `GET …/vector/collections` logo depois:

```json
{"count":1,"resources":[{"title":"ctx-reglib-probe","embeddingConfig":{"modelName":"text-embedding-3-large"},
  "metadata":[{"key":"purpose","value":["probe"]},{"key":"hash","value":["probe"]}],"id":"05bee7a3-9ea0-486d-89bc-34b32684f0c7"}]}
```

O `modelName` pedido foi **substituído** por `text-embedding-3-large`. Repetido com `text-embedding-3-small` e com `modelo-que-nao-existe`: 202 nos dois, e as duas coleções nasceram com `text-embedding-3-large`. `GET …/collections/<id>/status` → 404 (não há sub-recurso de status).

**Passo 2 — documento com dois chunks.** `POST …/collections/05bee7a3-…/documents`:

```json
{ "documents": [ { "metadata": [ { "key": "docId", "value": ["probe-doc"] } ],
    "chunks": [
      { "content": "[reg:probe-doc#1] O controlador e o operador devem manter registro das operações de tratamento de dados pessoais que realizarem, especialmente quando baseado no legítimo interesse.",
        "metadata": [ { "key": "id", "value": ["reg:probe-doc#1"] } ] },
      { "content": "[reg:probe-doc#2] Os agentes de tratamento devem adotar medidas de segurança, técnicas e administrativas aptas a proteger os dados pessoais de acessos não autorizados.",
        "metadata": [ { "key": "id", "value": ["reg:probe-doc#2"] } ] } ] } ] }
```

→ **201 em 579 ms**: `{"documents":[{"metadata":[{"key":"docId","value":["probe-doc"],"matchMode":"ANY"}],"id":"0a75f273-4e03-454c-99ea-f663410693ef"}]}`. `GET …/documents` → `count: 1` em 779 ms. `GET …/documents/0a75f273-…` devolve os dois chunks com `content`, o metadado `id` enviado e um metadado acrescentado pela plataforma: `{"key":"sap.document-grounding/language","value":["pt"]}`.

**Passo 3 — completion fundamentada** (mesmo request da §1.6, `data_repositories: ["05bee7a3-…"]`, `groundingQuery: "Quem deve manter registro das operações de tratamento?"`) → **200 em 1.463 ms**:

```json
{"module_results":{"grounding":{"message":"Grounding module executed successfully on grounding input.",
   "data":{"grounding_query":"grounding call",
           "grounding_result":"[reg:probe-doc#1] O controlador e o operador devem manter registro … legítimo interesse.```[reg:probe-doc#2] Os agentes de tratamento devem adotar medidas de segurança … acessos não autorizados."}},
   "templating":[…],"llm":{…}},
 "orchestration_result":{"choices":[{"message":{"role":"assistant",
   "content":"O controlador e o operador devem manter registro das operações de tratamento de dados pessoais que realizarem, especialmente quando baseado no legítimo interesse [reg:probe-doc#1]."}}],
   "usage":{"prompt_tokens":118,"completion_tokens":34,"total_tokens":152}}}
```

Com a pergunta do chunk 2 (*"Que medidas os agentes de tratamento devem adotar?"*), `grounding_result` veio com `[reg:probe-doc#2]` **primeiro** — a ordem é por relevância.

**Passo 4 — sem a coleção** (`data_repositories: ["00000000-0000-0000-0000-000000000000"]`) → **400**:

```json
{"request_id":"690e619d-9bfa-9408-bfb0-4027920bc468","code":400,
 "message":"400 - Grounding Module: Document Grounding retrieval API returned: One or more collections could not be found: ['Collection 00000000-0000-0000-0000-000000000000 not found']",
 "location":"Grounding Module"}
```

**Passo 5 — limpeza.** `DELETE …/collections/<id>` → 202 para as três coleções de sonda; `GET …/collections` 6 s depois → `count: 0`; `retrieval/dataRepositories` → só `SAP Help Portal - help.sap.com`. `DELETE /v2/admin/resourceGroups/ctx-probe-grounding` → 202 `Resource Group deletion scheduled`.

### 6.4 O que isto muda no desenho da IA-F2a

1. **`ensureResourceGroup` passa a criar o RG com o rótulo** — e o RG `default` do provider já o tem. Sem isso o RG por tenant continua nascendo inútil para o fim que o próprio cabeçalho dele declara.
2. **`ensureRegulatoryLibrary` trata 500/503 do grounding como janela, não como defeito**: `grounded: false` + cooldown, exatamente o molde previsto na tabela de corrida do PLAN §3.2. A primeira narrativa depois de rotular um RG pode ficar horas sem grounding — declarado no resultado, nunca escondido.
3. **O id da coleção é sempre explícito.** `data_repositories: ["*"]` alcançaria o `SAP Help Portal` embutido, e uma "citação normativa" poderia vir da doc da SAP. O `hash` do manifesto nos metadados da coleção continua sendo a chave de reconciliação.
4. **`citationsVerified` tem morada real**: `module_results.grounding.data.grounding_result` dividido por três crases; cada pedaço começa pelo prefixo `[reg:<doc>#<n>]`. Citação do modelo que não esteja entre esses prefixos é descartada e contada.
5. **O modelo de embedding não é escolha do produto**: a coleção nasce com o que a plataforma decide (`text-embedding-3-large` hoje). O produto lê o `modelName` gravado e o publica na ficha técnica — nunca o valor que enviou.

## 7. Hipóteses — sugeridas na doc e na Community × testadas aqui × validadas

| # | Hipótese / recomendação | Fonte | Testada? | Resultado |
|---|---|---|---|---|
| 1 | O RG precisa do rótulo `ext.ai.sap.com/document-grounding: true`; RG sem rótulo não funciona para grounding | SAP Help (Grounding), tutorial SAP, Community "AI Launchpad: Grounding is not enabled" (fontes 1, 3, 4) | **Sim** (2026-09-25) | **Confirmada** — sem rótulo, 400 `not provisioned for grounding`; com rótulo, o erro muda de classe |
| 2 | Rótulo só na **criação** do RG (PATCH em RG existente não bastaria) | Community (fonte 4), tutorial | **Sim** — RG novo criado com o rótulo (§1.5) | **Refutada como distinção**: os dois caminhos convergiram para `PROVISIONED` e grounding funcional; o `PATCH` no `default` também funcionou |
| 3 | Falta de `Content-Type: application/json` causa o 500 (resolução aceita num relato de criação de coleção) | Community, relato citado pelo operador (fonte 2 — a página recusa o fetcher, 403; não lida diretamente) | **Sim** — matriz de 5 variantes no `GET` + `POST` com header (§6.2) | **Refutada para este transporte**: o `GET` sem `Content-Type` devolve 200; os `POST`s já levavam o header e davam 500 no dia 25 |
| 4 | RG preso em `PROVISIONING` / onboarding que não conclui → abrir incidente no componente `CA-ML-RAGE` | Community (fonte 4) | Não aplicável — o plano DEV/Build não permite incidente | O RG concluiu sozinho em horas; o incidente seria o caminho se não concluísse |
| 5 | HTTP 500 na Vector API → incidente no componente `CA-ML-AIC` | Community (fonte 2) | Não aplicável (idem) | Superada pela resolução por tempo |
| 6 | `us10`/`us-east-1` não teria Document Grounding | Nenhuma fonte diz isso — ao contrário, a lista de regiões suportadas inclui **us10** (AWS: ap10, ap11, eu10, eu11, jp10, us10; GCP: ap30, eu30, us30; Azure: ap20, eu20, us21 — fonte 6) | **Sim**, por consequência | **Refutada** — o serviço responde nesta região |
| 7 | Java SDK: sem `.matchMode()` no `VectorDocumentKeyValueListPair` o serviço devolve 500 | Community (fonte 2) e SDK Java (fonte 5) | **Sim** — REST sem `matchMode` (§6.3, passo 2) | **Não se aplica ao REST**: 201, e a plataforma acrescenta `matchMode: "ANY"` sozinha; a exigência é do modelo tipado do SDK Java |
| 8 | Credencial OAuth da destination vinda de **outra** instância do AI Core que não a do pipeline → 500 | Community (fonte 2) | Sim, por construção — a destination nasce da service key da própria instância `mav-ctx-aicore` | **Não era o caso** (a mesma destination faz completion 200) |
| 9 | 500 ao ativar pipeline com usuário funcional com 2FA → desligar 2FA | Community, guia Joule (fonte 7) | Não — o produto usa a Vector API, não pipelines com usuário | Fora do escopo |
| 10 | Provisionamento de RG novo "tipicamente < 5 min; > 10 min sem mudança indica falha" | Community, blog de erros do AI Core (fonte 8) | **Sim**, por observação | **Não vale para o passo de grounding**: o RG base ficou `PROVISIONED` em segundos; o de grounding levou horas — e sem indicação de falha |
| 11 | `modelName` do embedding é escolha do cliente (`text-embedding-ada-002`, `-002-v2`, `-3-small`, conforme a fonte) | Tutorial, SDK JS (fontes 3, 5) | **Sim** — três valores, um inválido | **Refutada neste landscape**: a plataforma grava `text-embedding-3-large` seja qual for o valor |
| 12 | Orchestration "V2" com `grounding: { placeholders: { input, output }, filters }` | Tutorial V2 (fonte 3) | Não — o deployment em uso aceita e valida o shape `grounding_module_config` (§1.6) | Os dois formatos coexistem; o produto usa o medido |

**Fontes** (lidas em 2026-09-26; as marcadas com 403 recusaram o fetcher e entram pelo resumo do buscador e pelo relato do operador):

1. [SAP Help — Grounding (SAP AI Core service guide)](https://help.sap.com/docs/sap-ai-core/sap-ai-core-service-guide/grounding-854f2b3c967f43779e3ad795ec5b4132)
2. [SAP Community — "AI Core: Internal server error when calling document grounding api"](https://community.sap.com/t5/technology-q-a/ai-core-internal-server-error-when-calling-document-grounding-api/qaq-p/14105968) (403)
3. [SAP Tutorials — Orchestration with Grounding Capabilities in SAP AI Core](https://developers.sap.com/tutorials/ai-core-orchestration-grounding/) e a [variante V2](https://developers.sap.com/tutorials/ai-core-orchestration-grounding-v2..html)
4. [SAP Community — "AI Launchpad: Grounding is not enabled"](https://community.sap.com/t5/technology-q-a/ai-launchpad-grounding-is-not-enabled/qaq-p/14104770) (403)
5. [SAP Cloud SDK for AI — Document Grounding (JS)](https://sap.github.io/ai-sdk/docs/js/ai-core/document-grounding) e [(Java)](https://sap.github.io/ai-sdk/docs/java/ai-core/document-grounding)
6. [SAP Community — Grounding Joule Agent on Your Own Documents Without Object Store](https://community.sap.com/t5/artificial-intelligence-blogs-posts/grounding-joule-agent-on-your-own-documents-without-object-store/ba-p/14483005) (403; lista de regiões pelo resumo do buscador)
7. [SAP Community — Joule: Getting Started with Document Grounding (setup guide)](https://community.sap.com/t5/technology-blog-posts-by-sap/joule-getting-started-with-document-grounding-setup-guide/bc-p/14084653)
8. [SAP Community — SAP AI Core: Deployment and Configuration Errors and How to Fix Them (Part 2)](https://community.sap.com/t5/artificial-intelligence-blogs-posts/sap-ai-core-deployment-and-configuration-errors-and-how-to-fix-them-part-2/ba-p/14359909)
9. [SAP Community — Out-of-the-Box Document Grounding: RAG with SAP Help Portal](https://community.sap.com/t5/technology-blog-posts-by-sap/out-of-the-box-document-grounding-in-sap-ai-core-rag-with-sap-help-portal/ba-p/14076473) — explica o repositório `help.sap.com` embutido que o `*` alcança
