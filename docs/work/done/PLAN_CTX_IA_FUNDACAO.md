# PLAN — IA-F0: a fundação de IA — AI Core Extended, resource group por tenant, destination e a cadeia via Orchestration

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-09-02).** Entregue no mesmo dia da aprovação, em onda paralela com o ADMIN_CONSUMO: entity `AiConsumptionCounters` no container do tenant (upgrade de frota provado por SQL), `srv/lib/ai/` completo (política fechada, cliente Orchestration com gate ANTES do HTTP, metering nas duas pontas, RG por tenant nos dois lados), destination `mav-ctx-aicore`, knob `AI_MONTHLY_TOKEN_CAP` (clientWritable, editável pela tela do ctx-admin) e erros tipados nos 5 lugares. **Cadeia viva no DEV**: `orchestrate('ai.ping')` real pelo código deployado → `tokens=18` → linha rica + espelho `aiTokens` por SQL bruto → extrato OData com `{metric: aiTokens, group: AI, units: 18, credits: 0.02}` — o peso que a F8b armou ganhou o emissor sem uma linha mudada em `credit.js`; RG real `ctx-90ea880a-…` criado no AI Core. Bateria TC-IAF 12 casos + E2E opt-in (exit 42 no skip); 5 mutações discriminando com restauração por hash. **O que a execução ensinou** (12 findings no PROMPT): a revisão adversarial da onda derrubou 2 ALTA que a suíte verde não via (`usage` parcial virando zero silencioso; o beco A×B do teto de IA sem `clientWritable`) — e o árbitro de corrida da linha rica virou `calls` (monotônico), não `totalTokens`.

**TL;DR:** Materializa a fundação que TODO o trilho de IA consome ([ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md)): o cliente de Orchestration como sede única de chamada de LLM, credencial/endpoint numa **destination do provider** (BYO AI Core do cliente = trocar destination + resource group, nunca fork), **resource group por tenant** nascendo nos hooks de assinatura, o contador **`AiConsumptionCounters`** alimentando o `aiTokens` que a F8b deixou armado (`srv/lib/credit-weights.js:39` — *"emissor: IA-F0"*), teto por tenant com recusa tipada por grupo de operação, e a **chamada ponta a ponta via Orchestration** — já provada em 2026-09-02 contra o ambiente real (`gpt-4o-mini` → 200, `usage {prompt 16, completion 2, total 18}`). O pipeline de detecção continua determinístico: **nenhuma chamada LLM entra no caminho crítico** (P6 do master).
**Status:** Executado *(aprovado em 2026-09-02; executado e validado em runtime no DEV no mesmo dia)*
**Dependências:** [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (Aceita — as 6 regras são as premissas daqui) · [ADR-0010](../../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md) (Plano A/B) · [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (o peso `aiTokens` espera o emissor) · [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (esta frente é MOTOR, não canal) · F1 (hooks de lifecycle em `mtx/sidecar/lib/lifecycle.js`) · F8a/F8b (medição e crédito) · entitlement `aicore extended` atribuído pelo operador em 2026-09-02 e **fundação provisionada e medida no mesmo dia** (§0 P7)
**Escopo:** Schema (1 entidade NOVA no container do tenant) | Service/lib (`srv/lib/ai/` novo; bump de contador; knob de teto) | Sidecar (hook de RG no subscribe/unsubscribe) | Testes | Docs. **Sem app novo; sem endpoint público novo; nenhuma feature de IA visível — as features são IA-F1+.**
**Arquivos afetados:**
- `db/schema.cds` — **NOVA** entity `AiConsumptionCounters` (container do tenant) + UNIQUE de agregação
- `srv/lib/ai/orchestration.js` — **NOVO**: o cliente único de Orchestration (destination → deployment → `/completion`), com hook de teste `_setHttp` (padrão `destinations._setLookup`)
- `srv/lib/ai/model-policy.js` — **NOVO**: registry FECHADO operação → `{model_name, model_params, group}` — trocar modelo é editar registry, nunca call site
- `srv/lib/ai/metering.js` — **NOVO**: upsert da linha rica em `AiConsumptionCounters` + bump mensal `aiTokens` em `ConsumptionCounters` (o extrato da F8b funciona sem mudar uma linha)
- `srv/lib/tenant-settings-registry.js` — knob **NOVO** `AI_MONTHLY_TOKEN_CAP` (int, `zeroDisables`, clamp — a TC-CTX-11/L6 já cobra min/max de todo knob)
- `srv/lib/errors.js` — erros tipados novos (`ai_budget_exhausted`, `ai_call_failed`) + mensagens nos 4 lugares + linha no contrato de erro (lição do F9/F15 da F4d)
- `mtx/sidecar/lib/lifecycle.js` — RG por tenant: criação best-effort no onSubscribe, remoção no pacote de encerramento do onUnsubscribe
- `test/lib/test-ai-fundacao.js` — **NOVO**: bateria TC-IAF (client, policy, contador, teto) com transporte dublado
- `docs/` — registro do knob, runbook (já iniciado em 2026-09-02), ROTEIRO §5 e master §11.6

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Todo consumo de LLM passa pelo Orchestration** (ADR-0011 r.1); política de modelo **por operação**, fora do código de quem chama | Um único cliente (`srv/lib/ai/orchestration.js`); a `orchestration_config` é montada a partir do registry de política — call site nunca nomeia modelo |
| P2 | **AI Core na conta da MAV é o padrão; BYO é destination+RG, nunca fork** (r.2) | Credencial/endpoint SÓ via destination do provider (`resolveChannelDestination`, molde do canal de e-mail); zero credencial em env/código |
| P3 | **Resource group por tenant**, criado no onSubscribe e tratado no onUnsubscribe; marco: pedido de cota no tenant nº 35 (teto 50) (r.3) | Hook no sidecar; id determinístico por tenant; falha de RG **não derruba a assinatura** (regra da F1: a plataforma anota, não controla) |
| P4 | **Token medido por tenant desde a primeira entrega, em contador próprio** (r.4), com teto e recusa previsível | `AiConsumptionCounters` (rico) + espelho mensal `aiTokens` em `ConsumptionCounters` (o extrato lê sem mudança); teto por knob com recusa TIPADA por grupo |
| P5 | **Nenhuma chamada LLM no caminho crítico de detecção** (P6 do master; ADR-0011 §6) | Nada nesta frente toca scan/classify/notify; o cliente de IA não é importado por nenhum executor do worker |
| P6 | **Instância criada MANUALMENTE, fora do MTA** — a decisão managed×manual que o ROTEIRO §2 manda registrar no PLAN da frente | `mav-ctx-aicore` (plano `extended`) + key `mav-ctx-aicore-key`, criadas em 2026-09-02 pelo agente com autorização do operador; o MTA **não** as declara (mesma classe do Object Store da F6) |
| P7 | **As medições de 2026-09-02 são premissa** (probe real, não suposição): `AI_API_URL = https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`; RG `default` `PROVISIONED`; cenários `foundation-models, orchestration, genai-evaluations, genai-optimizations, agent-evaluation`; **um deployment de `orchestration` já nasce RUNNING** no RG default (não foi criado por nós); `POST {deploymentUrl}/completion` com `gpt-4o-mini` → 200, `usage {prompt_tokens:16, completion_tokens:2, total_tokens:18}` (espelhado em `module_results.llm.usage`); catálogo com **62 modelos** (Claude 4.x, GPT-5.x, Gemini 3.x) | A ETAPA 0 do PROMPT re-mede tudo; divergência = parar e atualizar |
| P8 | Fronteira de ação (ADR-0010): esta frente é infraestrutura de **Plano A** — nada aqui lê ou age em sistema conectado | Sem destination de fonte, sem leitura de tenant além do próprio container |

---

## 1. Contexto

### 1.1 Estado atual

- O produto **já espera esta frente pelo nome**: `srv/lib/credit-weights.js:20,39` — *"UMA exceção nominal: `aiTokens` (grupo AI) tem peso desde já e emissor só na IA-F0"* (`weight: 1, per: 1000, group: 'AI'`); o caso `TC-CRD-12` asserta a linha AI **zerada** no extrato "até a IA-F0".
- Os hooks de assinatura existem e têm o padrão a seguir: `mtx/sidecar/lib/lifecycle.js` (`upsertOnSubscribe` em `:89`; *"falha de anotação NUNCA derruba a assinatura"*).
- A resolução de destination de canal existe: `resolveChannelDestination` (`srv/lib/destinations.js:288`, `alwaysProvider`) — o mesmo caminho do canal de e-mail (ADR-0006).
- `AiConsumptionCounters` **não existe em lugar nenhum** (`grep -rn` em `db/ srv/` → 0): entidade genuinamente nova.
- A fundação externa está de pé e provada (P7). O trilho estava bloqueado desde 2026-08-19 por falta do entitlement; o operador o atribuiu em 2026-09-02 e a cadeia inteira foi exercitada no mesmo dia.

### 1.2 Problema

Onze fases do trilho de IA (IA-F1..IA-F8) dependem de fundação que não existe: sem o cliente único, cada frente inventaria sua chamada (violando o ADR-0011 r.1); sem RG por tenant no subscribe, o BYO do r.2 e os artefatos por tenant da IA-F2 nascem sem chão; sem o contador, a primeira feature de IA nasceria **sem medição** — exatamente o que o ADR-0021 proíbe ("não se precifica o que não se mede") e o que o peso armado na F8b existe para evitar.

### 1.3 Objetivo (verificável)

1. `getCreditStatement` de um tenant que consumiu IA mostra a linha `aiTokens` com `units > 0` — o espelho mensal chegando ao extrato **sem nenhuma mudança na F8b**.
2. `SELECT` bruto em `AiConsumptionCounters` mostra a linha rica: período, operação, grupo, modelo e os três contadores de token, batendo com o `usage` devolvido pela chamada.
3. Assinatura nova cria o RG do tenant no AI Core (visível em `GET /v2/admin/resourceGroups`); o unsubscribe o remove com o pacote de encerramento.
4. Com `AI_MONTHLY_TOKEN_CAP` estourado, a chamada de grupo `INTERACTIVE` é recusada com `ai_budget_exhausted` (429/402 — decidido em §3.3-4) **sem** derrubar nada além dela.
5. A chamada ponta a ponta roda pelo código do produto (não pelo probe): `orchestrate({tenant, operation})` → resposta + `usage` persistido.
6. `grep -rn "srv/lib/ai" srv/connectors/ srv/worker/` → **0** — o caminho crítico de detecção não conhece IA (P5).

---

## 2. Modelo de dados

**NOVA (criada neste PLAN)** — no container do TENANT (mesmo regime da `ConsumptionCounters`):

```cds
// Consumo de IA por tenant — a linha RICA (ADR-0011 r.4: contador próprio,
// separado do consumo de plataforma). O espelho mensal para o CRÉDITO é uma
// linha `aiTokens` em ConsumptionCounters (F8a) — o extrato não muda.
entity AiConsumptionCounters : cuid, managed {
  period          : String(7)  not null;   // 'YYYY-MM' (UTC, como na F8a)
  operation       : String(40) not null;   // chave do registry de política (ex.: 'ai.ping')
  operationGroup  : String(12) not null;   // GENERATION | INTERACTIVE (ADR-0011 r.4)
  model           : String(60) not null;   // model_name EFETIVO da chamada
  calls           : Integer    not null default 0;
  promptTokens    : Integer    not null default 0;
  completionTokens: Integer    not null default 0;
  totalTokens     : Integer    not null default 0;
}
annotate AiConsumptionCounters with @assert.unique.aggregation: [ period, operation, model ];
```

Agregação por upsert com retry otimista (molde do `bumpCounter` da F8a). **Retenção:** entidade nova exige decisão no mapa canônico (a `TC-RET-1a` quebra sem ela) — entra em `RETENTION_OWNED` com a MESMA janela da `ConsumptionCounters` (conferida na ETAPA 0 do PROMPT; é histórico de consumo, não evidência).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `aiTokens` armado no crédito | **Existente** | `srv/lib/credit-weights.js:39` |
| `ConsumptionCounters` + `bumpCounter` | **Existentes** | `db/schema.cds` · `srv/lib/extract/exporter.js` (F8a) |
| `resolveChannelDestination` | **Existente** | `srv/lib/destinations.js:288` |
| hooks de lifecycle | **Existentes** | `mtx/sidecar/lib/lifecycle.js:83-95` |
| `tenant-settings-registry` + `clampSetting` | **Existentes** | `srv/lib/tenant-settings-registry.js` |
| `AiConsumptionCounters` | **NOVA (criada neste PLAN)** | `db/schema.cds` |
| `srv/lib/ai/{orchestration,model-policy,metering}.js` | **NOVOS (criados neste PLAN)** | `srv/lib/ai/` |
| `AI_MONTHLY_TOKEN_CAP` | **NOVO (criado neste PLAN)** | `srv/lib/tenant-settings-registry.js` |
| `ai_budget_exhausted` / `ai_call_failed` | **NOVOS (criados neste PLAN)** | `srv/lib/errors.js` + `_i18n/*` + contrato de erro |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: credencial e endpoint vivem numa DESTINATION do provider

| Critério | **A — destination `mav-ctx-aicore` (escolhida)** | B — binding CF da instância | C — env vars |
|---|---|---|---|
| BYO do cliente (r.2) | trocar destination + RG — **zero fork** | exigiria bind por tenant: fork operacional | idem, pior |
| Rotação de credencial | no cockpit, sem redeploy | rebind + restage | redeploy |
| Padrão do produto | o MESMO do canal de e-mail (ADR-0006): `resolveChannelDestination`, `alwaysProvider` | novo padrão só para IA | proibido desde a F0 |
| Token OAuth | o SDK cuida (client credentials da key na destination) | manual | manual |

**B e C rejeitadas** pela linha de BYO: o r.2 do ADR-0011 fixa que a diferença entre MAV-hosted e BYO é *"destination e resource group, nunca fork"* — só a opção A realiza isso. **A escolhida:** destination `mav-ctx-aicore` na subaccount do provider (`Type: HTTP`, `OAuth2ClientCredentials` com `clientid/clientsecret/url` da key, `URL = AI_API_URL`), criada pelo operador ou pelo executor via API de destination (já provado na F4d). Invariante protetor: `grep -rn "AI_API_URL\|clientsecret" srv/` → 0 fora do caminho de destination.

### 3.2 Tabela de corrida

Sem caminho periódico novo: o bump de contador acontece no FECHO de cada chamada (síncrono, fora de job), e nenhum job/poller nasce nesta frente. A corrida do upsert de agregação (duas chamadas simultâneas do mesmo tenant) é a MESMA da F8a e usa a mesma arma — retry otimista sobre o valor lido (`bumpCounter`), com a UNIQUE de agregação como árbitro do INSERT concorrente.

### 3.3 Demais decisões

1. **RG por tenant: best-effort no subscribe + ensure na primeira chamada.** Id determinístico `ctx-<tenantId>`. No `onSubscribe`, o sidecar dispara a criação via AI API (`POST /v2/admin/resourceGroups`) em best-effort — falha loga e **não** derruba a assinatura (regra da F1). A **garantia** é o `ensureResourceGroup` na primeira chamada de IA do tenant (idempotente: 409/já-existe = sucesso). No `onUnsubscribe`, o RG entra no pacote de encerramento. Alternativa rejeitada (bloquear a assinatura na criação do RG): acopla onboarding à disponibilidade do AI Core — um serviço de feature não pode vetar provisioning.
2. **Deployment de Orchestration: o do RG `default` do provider, por decisão explícita — nunca fallback silencioso.** Medido (P7): o plano extended já entrega um deployment `RUNNING` no RG default. A chamada de completion é **stateless** — o isolamento do dado é o payload, que nasce e morre na requisição; o RG por tenant existe para **artefatos** (grounding/vector da IA-F2) e para o BYO. Criar um deployment por tenant hoje custaria minutos de onboarding + cota, sem consumidor (invariante 11). A decisão fica REGISTRADA com gatilho: deployment por RG entra quando a IA-F2 trouxer artefato por tenant, ou quando um BYO for contratado. O cliente NÃO tem ramo "tenta RG do tenant, cai no default" — ele chama o deployment configurado, e ponto.
3. **Contador: duas escritas no fecho, nenhuma no caminho da resposta.** `metering.record({tenant, operation, group, model, usage})` faz (a) upsert da linha rica em `AiConsumptionCounters` e (b) bump mensal `aiTokens` em `ConsumptionCounters` — e roda **depois** de a resposta estar pronta; falha de contador loga e não derruba a chamada (mesma regra da medição F8a). O espelho (b) é o que liga a fundação ao extrato **sem tocar a F8b**: peso, extrato e degradação por crédito já existem.
4. **Teto: knob de tenant + recusa tipada por grupo.** `AI_MONTHLY_TOKEN_CAP` no registry de settings (int, min 0, `zeroDisables` — 0 = sem teto; clamp obrigatório, cobrado pela TC-CTX-11/L6). O gate roda ANTES da chamada: estourado → `ai_budget_exhausted` (**429**, com `{group}` no payload). Na IA-F0 os dois grupos recusam igual (não há cache para degradar); a degradação diferenciada do r.4 (GENERATION → cache) é da IA-F1+, que é quem tem cache — registrado como consequência, não como dívida.
5. **Política de modelo: registry fechado, e o "no Orchestration, não em código" do r.1 significa isto** — a `orchestration_config` (modelo, params) é montada EXCLUSIVAMENTE a partir de `model-policy.js`; nenhum call site nomeia modelo. O registry nasce com **uma** operação, `ai.ping` (`{model_name: 'gpt-4o-mini', model_params: {max_tokens: 16}, group: 'INTERACTIVE'}` — o modelo mais barato do catálogo medido), que é a operação do smoke e da cadeia de observação. IA-F1 acrescenta as suas.
6. **Consumidor mínimo e o invariante 11 — declarado, não escondido.** O charter aprovado do master (§11.6) manda a cadeia ponta a ponta nascer AQUI, uma fase antes do primeiro consumidor de produto (IA-F1). O que já tem consumidor REAL nesta frente: o contador (o extrato da F8b lê `aiTokens` hoje) e o knob (clampSetting). O cliente `orchestrate()` nasce com o consumidor `ai.ping` exercitado pela suíte E2E opt-in (`AI_E2E=1`, molde INSIGHTS_E2E) e pelo smoke de runtime do DoD — e a IA-F1 traz o call site de produto. Sem action OData nova: expor `pingAi` na API pública seria símbolo sem consumidor de verdade.
7. **Timeout e erro: os padrões da casa.** Timeout por chamada (`AI_HTTP_TIMEOUT_MS`, default 60000 — chamadas de LLM são mais lentas que conectores; env registrada), `_setHttp` para a suíte, erro `ai_call_failed` com o corpo do Orchestration truncado (mesmo desenho do `cf-events.js`), e content-filter (r.5) fica explicitamente para a IA-F1 (é decisão de UX de feature).

### 3.4 Diagrama (ASCII)

```
 assinatura (sidecar)                      chamada de IA (IA-F1+ · smoke na IA-F0)
 ────────────────────                      ─────────────────────────────────────────
 onSubscribe ──▶ ensureResourceGroup       orchestrate({tenant, operation, input})
   best-effort   (AI API, id ctx-<tid>)      │ 1. gate de teto (AI_MONTHLY_TOKEN_CAP
 onUnsubscribe ─▶ remove RG (pacote de       │    × AiConsumptionCounters do mês)
                  encerramento)              │ 2. model-policy[operation] → orchestration_config
                                             │ 3. destination `mav-ctx-aicore` (alwaysProvider)
                                             ▼
                                   POST {deployment RG default}/completion
                                             │ resposta + usage{prompt,completion,total}
                                             ▼
                                   metering.record() — FORA do caminho da resposta:
                                     a) upsert AiConsumptionCounters (rico)
                                     b) bump mensal `aiTokens` em ConsumptionCounters
                                        └──▶ extrato F8b (peso já armado) — sem mudança
```

---

## 4. Implementação

### 4.1 `srv/lib/ai/orchestration.js` (NOVO, ~120 linhas)

Molde estrutural: `srv/connectors/cf-events.js` (guardas de entrada que falham alto, `_setHttp`, timeout explícito, erro com corpo truncado). Assinatura:

```js
async function orchestrate({ tenant, operation, input, logger }) → {
  content: string,            // orchestration_result.choices[0].message.content
  usage: { promptTokens, completionTokens, totalTokens },
  model: string,              // o efetivo, ecoado para o metering
}
```

Passos: (1) política — `model-policy.js` recusa operação desconhecida (`ai_call_failed` tipado, nunca default silencioso); (2) gate de teto (§3.3-4); (3) destination via `resolveChannelDestination('mav-ctx-aicore')`; (4) `POST {deploymentUrl}/completion` com `orchestration_config.module_configurations` = `llm_module_config` (do registry) + `templating_module_config` (template com o `input`); (5) `metering.record(...)` no fecho. O `deploymentUrl` vem de `GET /v2/lm/deployments?scenarioId=orchestration` no RG default, cacheado em memória com TTL (60 s, molde do cache de destination) — nunca hardcoded.

### 4.2 `srv/lib/ai/metering.js` (NOVO, ~80 linhas)

Upsert com retry otimista (molde `bumpCounter` de `srv/lib/extract/exporter.js`) na UNIQUE `[period, operation, model]`; espelho mensal via o PRÓPRIO `bumpCounter` (`metric: 'aiTokens'`, `value: totalTokens`). Leitura do consumo do mês (para o gate): `SUM(totalTokens) WHERE period = corrente` — via CQL, nunca SQL cru (L5).

### 4.3 Hook de RG — `mtx/sidecar/lib/lifecycle.js` (inserções no molde dos hooks existentes)

`ensureResourceGroup(tenantId)` vive em `srv/lib/ai/` e é chamado (a) do hook, best-effort, e (b) da primeira chamada — a mesma função, dois call sites (a guarda E o call site, L8). A credencial no sidecar: a MESMA destination, resolvida com as credenciais de destination do sidecar (conferir binding na ETAPA 0 do PROMPT; sem binding, o hook só loga e a garantia fica no ensure da primeira chamada — registrado como decisão, não como fallback silencioso: o log diz exatamente isso).

### 4.4 Knob + erros

`AI_MONTHLY_TOKEN_CAP: { type: 'int', min: 0, max: 100000000, default: 0, zeroDisables: true }`. Erros: `ai_budget_exhausted` (429, `{group, cap, used}`) e `ai_call_failed` (502, `{operation, detail}`) — mapa embutido + 3 bundles + tabela do §6 do contrato de erro no MESMO ato (a `test-error-contract-sync` cobra os 5 lugares; lição F9/F15 da F4d).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-IAF-1 (unit) | happy: chamada completa | `_setHttp` devolvendo shape MEDIDO (P7) | `orchestrate({operation:'ai.ping'})` | `content` extraído; `usage` com os 3 contadores; modelo ecoado do registry |
| TC-IAF-2 (guard) | operação fora do registry | — | `orchestrate({operation:'x'})` | `ai_call_failed` tipado SEM chamada HTTP (contagem de chamadas = 0) |
| TC-IAF-3 (guard) | call site nomeando modelo | varredura estrutural | grep em `srv/` | **0** ocorrências de `model_name` fora de `model-policy.js` (r.1 executável) |
| TC-IAF-4 (unit) | metering grava as DUAS pontas | db dublado | `record({usage})` | linha rica upsertada + `bumpCounter('aiTokens', total)` chamado |
| TC-IAF-5 (unit) | upsert agrega, não duplica | 2 `record` iguais | — | 1 linha, `calls=2`, tokens somados (retry otimista exercitado) |
| TC-IAF-6 (guard) | teto estourado recusa tipado | consumo do mês ≥ cap | `orchestrate(...)` | `ai_budget_exhausted` 429 com `{group}`; **0** chamadas HTTP |
| TC-IAF-7 (fallback) | falha do metering NÃO derruba | `record` lançando | `orchestrate(...)` | resposta entregue; warn logado |
| TC-IAF-8 (unit) | `ensureResourceGroup` idempotente | AI API dublada: 201 → 409 | 2 chamadas | ambas resolvem; id `ctx-<tenant>` |
| TC-IAF-9 (guard) | assinatura sobrevive à falha de RG | hook com AI API caindo | onSubscribe | assinatura completa; falha logada (molde do teste de lifecycle da F1) |
| TC-IAF-10 (estrutural) | P5: caminho crítico não conhece IA | varredura | grep | `srv/connectors/`, `srv/worker/`, `srv/lib/classifier.js` sem `require` de `srv/lib/ai` |
| TC-IAF-11 (retrocompat) | extrato F8b intocado | fixture com linha `aiTokens` semeada | `getCreditStatement` | linha AI com `units>0` e débito pelo peso `1/1000` — **sem nenhuma edição em `credit.js`** |
| TC-IAF-12 (E2E opt-in) | cadeia real | `AI_E2E=1` + destination real | `orchestrate({operation:'ai.ping'})` | 200 real; `usage.totalTokens` entre 1 e 100; linha em `AiConsumptionCounters` |

**Mutações que a bateria discrimina:** M-IAF-1 — remover o gate de teto → TC-IAF-6; M-IAF-2 — mover `budget`/gate para depois do HTTP → TC-IAF-6 (contagem de chamadas); M-IAF-3 — literal de modelo num call site → TC-IAF-3; M-IAF-4 — metering derrubando a chamada → TC-IAF-7; M-IAF-5 — `require('../ai/...')` plantado num executor → TC-IAF-10.

### 5.2 Cadeia de observação — o consumo de IA chegando ao extrato

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | chamada real (smoke `ai.ping`) | log `[ai] operation=ai.ping model=gpt-4o-mini tokens=18` | `cf logs mav-ctx-srv`; erro tipado diz a camada |
| 2 | **SQL bruto** — linha rica | `SELECT PERIOD, OPERATION, MODEL, TOTALTOKENS, CALLS FROM <schema>.MAV_CONTEXT_AICONSUMPTIONCOUNTERS` → 1 linha, `TOTALTOKENS ≥ 1` | upsert/UNIQUE; conferir tenant do tx |
| 3 | espelho mensal | `SELECT VALUE FROM …CONSUMPTIONCOUNTERS WHERE METRIC='aiTokens' AND PERIOD='<mês>'` → mesmo total | `bumpCounter` não chamado no fecho |
| 4 | extrato OData | `getCreditStatement` → linha `{metric:'aiTokens', group:'AI', units:<total>}` com débito `units/1000` | se 2-3 ok e aqui não: regressão na F8b, parar |
| 5 | RG do tenant | `GET /v2/admin/resourceGroups` → `ctx-<tenantId>` | hook + ensure; 409 é sucesso |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Custo por chamada descontrolado (runaway) | fatura da MAV | teto por tenant (gate ANTES da chamada) + `ai.ping` com `max_tokens: 16` + modelo mais barato do catálogo; smoke sempre via `ai.ping` |
| R2 | Cota de resource groups (teto 50) | onboarding trava no tenant 51 | marco do ADR-0011 r.3: pedido de aumento disparado no tenant 35 — vira alerta operacional no runbook |
| R3 | Deployment do RG default some/para (é gerido pela SAP) | toda chamada falha | erro tipado `ai_call_failed` com o corpo; lookup dinâmico do deployment (nunca id fixo); runbook com o diagnóstico |
| R4 | Catálogo de modelos muda (depreciação) | operação falha | modelo SÓ no registry — trocar é 1 linha; erro do Orchestration ecoado com o nome do modelo |
| R5 | Latência us-east-1 ↔ us10 | chamadas lentas | timeout próprio (60 s default); nenhuma chamada em caminho crítico (P5) — lentidão nunca trava detecção |
| R6 | Corrida no upsert do contador | contagem perdida | retry otimista + UNIQUE (mesma arma da F8a, já provada) |
| R7 | Sidecar sem credencial para o RG | hook inerte em silêncio | decisão explícita §4.3: sem binding, o hook LOGA que delega ao ensure — e TC-IAF-9 prova que a assinatura nunca é derrubada |

---

## 7. Checklist

- [ ] `grep -n "AiConsumptionCounters" db/schema.cds` → entity + UNIQUE `[period, operation, model]`
- [ ] `grep -rn "AiConsumptionCounters" srv/lib/retention.js` → 1 entrada (OWNED, janela conferida) — `test-retention-coverage` verde
- [ ] guarda E call site do RG: `grep -n "ensureResourceGroup" srv/lib/ai/*.js mtx/sidecar/lib/lifecycle.js` → definição + 2 call sites
- [ ] `grep -rn "model_name" srv/ --include=*.js | grep -v "lib/ai/model-policy"` → 0 (TC-IAF-3)
- [ ] `grep -rn "require.*lib/ai" srv/connectors/ srv/worker/ srv/lib/classifier.js` → 0 (P5)
- [ ] `grep -n "AI_MONTHLY_TOKEN_CAP" srv/lib/tenant-settings-registry.js` → knob com min/max (TC-CTX-11/L6 verde)
- [ ] `ai_budget_exhausted`/`ai_call_failed` nos 5 lugares (mapa + 3 bundles + contrato §6) — `test-error-contract-sync` e `test-messages` verdes
- [ ] destination `mav-ctx-aicore` criada e resolvendo por `resolveChannelDestination` (runtime)
- [ ] suíte: `npm test` sem regressão vs baseline **58/58**; mutações M-IAF-1..5 mordem; E2E opt-in com output real
- [ ] cadeia §5.2 elos 1–5 com outputs colados no PROMPT

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validação + probe (re-medir P7 com a key `mav-ctx-aicore-key`; conferir binding de destination no sidecar; janela de retenção da `ConsumptionCounters`) | leitura + probe |
| 1 | Entity + retenção (§2) | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | Destination `mav-ctx-aicore` (§3.1) + registro | cockpit/API + docs de parâmetros |
| 3 | `model-policy.js` + `orchestration.js` (§4.1) | `srv/lib/ai/` |
| 4 | `metering.js` + gate de teto + knob + erros (§4.2, §4.4) | `srv/lib/ai/`, `tenant-settings-registry.js`, `errors.js`, `_i18n/*`, contrato de erro |
| 5 | RG por tenant: ensure + hooks (§4.3) | `srv/lib/ai/`, `mtx/sidecar/lib/lifecycle.js` |
| 6 | Bateria TC-IAF-1..12 + mutações | `test/lib/test-ai-fundacao.js` |
| 7 | Docs: registro do knob/env, runbook (seção IA), ROTEIRO §5 e master §11.6 (estado) | `docs/` |
| 8 | Suítes + lints vs baseline; E2E opt-in; cadeia §5.2 no DEV | — |

---

**§9 Frontend — não se aplica.** Nenhuma tela nasce aqui; a primeira superfície de IA é o copiloto da IA-F1 (e o painel correspondente nasce lá, pelo invariante 11 — decisão já registrada na F7).
