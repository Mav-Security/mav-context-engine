# Camada de IA

Como a inteligência do produto funciona de ponta a ponta: o que o SAP AI Core é e o que o produto usa dele, a arquitetura escolhida e por quê, o caminho de uma chamada do clique ao modelo, o que foi medido contra a plataforma, as limitações — por decisão, da plataforma e do produto — e como investigar mais a fundo.

Este documento é **educativo**: descreve o estado e explica o desenho, sem decidir nada. As decisões estão nas ADRs — [0010](adr/ADR-0010-fronteira-de-acao-da-ia.md) (fronteira de ação), [0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) (consumo via Orchestration), [0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) (grounding), [0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (motor × canal), [0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md) (conversa) — e na sede da arquitetura, o [PLAN master §11](../work/PLAN_CTX_MASTER.md). O contrato servido está em [07_IA_Copiloto.md](../api/07_IA_Copiloto.md); o ambiente, no [GUIDE de ativação](../operations/GUIDE_ATIVACAO_AI_CORE.md); as medições de grounding, no [anexo da IA-F2](../work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md).

**Como ler as marcas.** Cada afirmação sobre a plataforma carrega a sua proveniência, porque a disciplina da casa é *medido antes de presumido* ([ADR-0020](adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md), norma 3): **[medido AAAA-MM-DD]** = observado contra o AI Core real, com request/response no anexo ou no cabeçalho do módulo; **[decidido]** = escolha registrada em ADR ou PLAN; **[doc SAP]** = como a SAP descreve, ainda **não** conferido por medição neste produto — vale menos que as duas anteriores, e é onde a próxima surpresa pode estar.

## 1. O AI Core visto de onde o produto está

### 1.1 As peças

```
subaccount BTP do PROVIDER (conta MAV)
└─ instância `mav-ctx-aicore` — serviço `aicore`, plano `extended`        [decidido — GUIDE §3]
   └─ destination `mav-ctx-aicore` (OAuth2 client-credentials)            [decidido — IA-F0 §3.1]
      └─ AI API  https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com   [medido 2026-09-25]
         ├─ /v2/admin/resourceGroups          resource groups: a unidade de isolamento
         ├─ /v2/lm/deployments?scenarioId=…   o que está implantado (orchestration / foundation-models)
         ├─ /v2/inference/deployments/<id>/completion   ← o Orchestration, gerido pela SAP
         │     módulos: templating · llm · filtering · masking · grounding
         │     modelos por NOME (generative AI hub) — 62 no catálogo medido em 2026-09-02
         └─ /v2/lm/document-grounding/…       Document Grounding: vector API, pipelines, retrieval
```

O produto fala **só** com a AI API, sempre pela destination, sempre com o cabeçalho `AI-Resource-Group`. Nenhuma chamada vai a endpoint de modelo — regra 1 da [ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md), guardada por teste (`model_name` fora de `srv/lib/ai/model-policy.js` é defeito).

### 1.2 Vocabulário mínimo

| Termo | O que é | Como o produto o usa | Onde |
|---|---|---|---|
| **Service instance + service key** | A assinatura do serviço no space CF; a chave traz `AI_API_URL`, token URL e credencial | A chave vira a **destination** e some (nunca em repo nem em env de produto) | GUIDE §2, §3.2 |
| **Destination** | Registro do BTP que guarda endpoint + OAuth e resolve o token | Ponto único de credencial: `resolveChannelDestination('mav-ctx-aicore')` | `srv/lib/destinations.js` |
| **AI API** | A REST do AI Core (`/v2/...`): administração, ciclo de vida, inferência | Admin de RGs, lookup do deployment, completion e a Vector API | `srv/lib/ai/orchestration.js`, `resource-groups.js`, `grounding.js` |
| **Resource group (RG)** | Partição administrativa do AI Core — isolamento de artefatos, quota e consumo. Toda chamada declara o seu via `AI-Resource-Group` | Chamadas rodam no `default` **[decidido — IA-F0 §3.3-2]**; um `ctx-<tenant>` é criado por tenant para artefatos e BYO | `resource-groups.js`, `mtx/sidecar/lib/ai-rg.js` |
| **Scenario / deployment** | Um *scenario* nomeia uma capacidade (`orchestration`, `foundation-models`); um *deployment* é a instância em execução, com `deploymentUrl` | O produto procura o deployment `RUNNING` de `orchestration` a cada 60 s (cache) e reaproveita **só o pathname** da URL | `resolveDeploymentPath` |
| **Orchestration** | Serviço gerenciado que executa um *pipeline* de módulos numa chamada `POST …/completion` | A **única** porta de inferência | `orchestrate()` |
| **Módulos do Orchestration** | `templating` (mensagens com placeholders), `llm` (modelo + params), `filtering` (Azure Content Safety, entrada e saída), `masking` (pseudonimização gerenciada), `grounding` (recuperação de chunks) | Usa quatro; não usa um — §1.3 | `orchestration.js`, `model-policy.js` |
| **generative AI hub** | O catálogo de modelos acessível pelo Orchestration, endereçado por **nome** (`gpt-4o-mini`) sem deployment próprio por modelo | `deployments?scenarioId=foundation-models` devolve **0** — o produto não implanta modelo nenhum **[medido 2026-09-25]** | `model-policy.js` |
| **Document Grounding** | O RAG gerenciado: **coleções** no vector store (HANA Vector Engine), documentos em **chunks**, ingestão direta pela Vector API ou por *pipelines* (SharePoint, S3, SFTP **[doc SAP]**), e o módulo `grounding` que consulta na completion | A narrativa fundamenta as citações numa coleção do **produto** — a biblioteca regulatória —, ingerida pela Vector API no RG `default` | `grounding.js`; [ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) |
| **`module_results`** | Bloco da resposta com o resultado de cada módulo que rodou | Lido em dois lugares: o `usage` de erro e, na narrativa, o resultado de `grounding`, onde a conferência das citações acontece | `usageDeErro`, `grounding.js`; §5 |

### 1.3 O que o produto usa e o que não usa

| Módulo / capacidade | Estado | Por quê |
|---|---|---|
| `templating_module_config` | **Usa** | As mensagens `system` / histórico / `user` nascem no produto (`mensagens()`); o Orchestration só as transporta |
| `llm_module_config` | **Usa** | Modelo e `model_params` vêm do registry fechado — call site nunca nomeia modelo |
| `filtering_module_config` | **Usa** (opt-in por operação) | Azure Content Safety, perfil estrito nas quatro categorias; **sem o módulo não existe filtro** **[medido 2026-09-03]** |
| `grounding_module_config` | **Usa** (narrativa) | A narrativa consulta a coleção do acervo regulatório pelo id e confere cada citação contra os trechos devolvidos. Condição operacional: a onboarding de grounding do RG leva horas e responde 500 enquanto dura — §5 |
| `masking_module_config` | **Não usa** | A pseudonimização é do produto (`redactor.js`, chave por tenant). A prosa das sedes diz "em adição ao masking do Orchestration", mas o módulo gerenciado **não está ligado** — `grep masking_module_config srv/` → 0. Ligá-lo ou não é decisão em aberto: `DT-CTX-IA-MASKING-GERENCIADO-01` |
| Deployment de modelo próprio | **Não usa** | O plano `extended` já entrega um Orchestration `RUNNING` no RG `default`, gerido pela SAP; criar deployment por tenant custaria minutos de onboarding e cota sem consumidor **[decidido — IA-F0 §3.3-2]** |
| Streaming | **Não usa** | A completion é um `POST` que devolve o corpo inteiro; a tela espera o texto pronto |
| Vector API | **Usa** (ingestão do acervo) | Só conteúdo do produto entra; evento, achado e evidência **nunca** são vetorizados ([ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) d.3) |
| *Pipelines* de ingestão (SharePoint, S3, SFTP) | **Não usa** | O acervo vive no repositório e é ingerido direto pela Vector API |

## 2. A arquitetura escolhida — sete decisões e o que cada uma produz no código

1. **Uma porta só para o modelo, política por operação** ([ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.1). `orchestrate({tenant, operation, input, system, history, cds})` é o único cliente de LLM; `model-policy.js` é um registry **fechado** — operação desconhecida falha alto, sem HTTP. Sete operações hoje, todas `gpt-4o-mini` na versão **pinada** `2024-07-18`, que viaja no corpo da chamada; a identidade `modelo@versão` é o que o registro de geração, o consumo, o log e a chave do cache gravam. Cada operação tem um teto de saída **único** de propósito (40 · 200 · 300 · 350 · 500 · 700 · 1200): os dublês da suíte identificam a operação pelo teto, porque o modelo é o mesmo em todas.

2. **Quem hospeda e onde a chamada roda** ([ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.2–r.3; [IA-F0 §3.3](../work/done/PLAN_CTX_IA_FUNDACAO.md)). AI Core na conta da MAV é o padrão: o cliente não precisa de entitlement, instância nem decisão prévia. BYO AI Core é exceção contratada e troca **destination + RG, nunca código**. O RG por tenant (`ctx-<tenant>`) nasce best-effort no `onSubscribe` e é garantido na primeira chamada — mas a **completion roda no RG `default`** por decisão: ela é *stateless* (o dado nasce e morre no payload), e o RG do tenant existe para **artefatos** e para o BYO.

3. **Geração apartada de agência; a IA nunca toca o sistema observado** ([ADR-0010](adr/ADR-0010-fronteira-de-acao-da-ia.md); [master §11.1](../work/PLAN_CTX_MASTER.md)). `AiAssistService` (`/ai`, escopo `AI.Read`) só lê evidência e grava o registro da própria conversa; **não tem** entidade gravável de configuração — o apartamento é verificável no `.cds`. A agência (criar/ativar regra, operar jobs) é desenho da IA-F4+ no `RuleOpsService`, atrás de um Change Gate. Plano B — os sistemas conectados — é somente leitura **no nível da conexão, para toda a aplicação**, não só para a IA.

4. **Motor embarcado é o produto; canal é distribuição** ([ADR-0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)). A inteligência roda no produto, contínua, para qualquer assinante — sem exigir Joule ou AI units do cliente. Joule, catálogo de agentes, A2A e MCP são adaptadores sobre os mesmos serviços (IA-F7/IA-F8), e o OpenAPI de skill (`docs/api/openapi/ai-assist.v1.json`) já é publicado desde a IA-F1 para que o canal nasça como adaptador, nunca como sede.

5. **Grounding gerenciado, só com conhecimento estável** ([ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md)). O vector store é o do Orchestration — nunca um índice próprio no banco. Entra biblioteca regulatória, catálogo de regras com racional, runbooks; **nunca** evento bruto, achado ou evidência. Consequência aceita: pergunta "semântica" sobre eventos não tem caminho de RAG — vira regra ou consulta estruturada.

6. **Conversa persistida no servidor; turno determinístico** ([ADR-0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md)). O diálogo é registro do produto com escopo imutável; cada turno remonta o contexto por código; o texto do usuário é **dado**, nunca instrução privilegiada; o modelo **propõe** a análise e o perímetro **decide e executa**. Rejeitados de saída: histórico no cliente, threads no provedor, NL→SQL.

7. **Medido antes de codado** ([ADR-0020](adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md), norma 3). Todo contrato de terceiro que controla fluxo é observado contra a plataforma real antes de virar código, e o request/response fica como artefato — §5.

## 3. Anatomia de uma chamada

```
orchestrate({ tenant, operation, input, system, history, cds })
 │
 ├─ 1  policyOf(operation) ─────────────── registry fechado; desconhecida → ai_call_failed, sem HTTP
 ├─ 1b capacidade desligada? ────────────── AI_DISABLED_CAPABILITIES; desligada → ai_capability_disabled (503)
 │                                          ANTES do teto e de qualquer HTTP, sem deixar linha
 ├─ 2  gate de teto ─────────── tx CURTA ── AI_MONTHLY_TOKEN_CAP × soma do mês em AiConsumptionCounters
 │                                          estourou → ai_budget_exhausted (429) ANTES de qualquer chamada
 ├─ 3  destination `mav-ctx-aicore` ─────── credencial resolvida pelo Destination Service
 ├─ 3b ensureResourceGroup ──────────────── best-effort, 1× por processo, cooldown 60 s; a chamada NÃO depende
 ├─ 4  deployment RUNNING de `orchestration` no RG default ── cache de 60 s; nunca id fixo
 ├─ 5  POST <deployment>/completion ────── NENHUMA transação aberta aqui (2–8 s de geração)
 │        orchestration_config.module_configurations = { llm, templating, filtering?, grounding? }
 │        falhou → ai_call_failed (502) levando o `usage` e o `request_id` do corpo de erro
 ├─ 6  extração ────────────────────────── choices[0].message.content · usage{3 contadores} · finish_reason · request_id
 │                                          shape ausente ou usage parcial → falha alta (nunca 0 silencioso)
 └─ 7  metering.record ──── tx CURTA ───── linha rica (period, operation, modelo@versão) + espelho `aiTokens`
                                            falha loga e NÃO derruba a resposta
```

**As transações são curtas e desanexadas** (`cds.tx({tenant})`, nunca a do request): segurar a transação do request durante a geração prenderia uma conexão do pool **por conversa em voo**, e o produto inteiro pararia por causa da IA. Gate e metering abrem e fecham as suas; entre elas o pool fica livre.

**Quem chama decide o registro, e a porta decide o desfecho.** `desfechoDaChamada(erro)` classifica o que `orchestrate` lançou: `FILTERED` quando o filtro recusou, `FAILED` quando a chamada foi tentada e não devolveu resposta utilizável, e nada quando o erro é **portão** — teto ou capacidade desligada, que não chamam o modelo e não deixam linha. Na falha, a superfície grava a linha `FAILED` em transação curta própria, com `cacheKey` igual ao `ID` — fora do cache, então o pedido seguinte gera de novo — e o erro sobe igual. A primeira linha de cada handler que gera confere a capacidade **antes** do cache e do replay de turno: desligada, ela não serve nem o que já gerou. A narrativa confere também no próprio módulo, porque tem um segundo consumidor previsto que não passa pelo handler. Cada chamada deixa uma linha de log com o `request_id` do provedor e a latência do POST — a que falha também.

**O request**, como sai do produto:

```jsonc
{ "orchestration_config": { "module_configurations": {
    "llm_module_config":        { "model_name": "gpt-4o-mini", "model_version": "2024-07-18",
                                  "model_params": { "max_tokens": 700, "response_format": { "type": "json_object" } } },
    "templating_module_config": { "template": [ { "role": "system", "content": "…prompt do registry…" },
                                                { "role": "user", "content": "…turno anterior, pseudonimizado…" },
                                                { "role": "assistant", "content": "…" },
                                                { "role": "user", "content": "…pergunta + evidência, pseudonimizadas…" } ] },
    "filtering_module_config":  { "input":  { "filters": [ { "type": "azure_content_safety", "config": { "Hate": 0, "Violence": 0, "SelfHarm": 0, "Sexual": 0 } } ] },
                                  "output": { "filters": [ /* idem */ ] } } } } }
```

A ordem das mensagens é o desenho: `system` só do Prompt Registry; histórico **entre** o system e a pergunta; a pergunta por último. Uma linha `role: 'system'` vinda do histórico seria instrução nova no meio do diálogo — a guarda em `mensagens()` a descarta.

**A resposta**, como chega **[medido 2026-09-25]**: três chaves de topo — `request_id`, `module_results` e `orchestration_result`. Em `orchestration_result` vêm `choices[0].message.content`, `usage.{prompt_tokens, completion_tokens, total_tokens}` e `finish_reason` (`length` = cortou no teto → `truncated`, que a tela mostra). Em `module_results`, o resultado de cada módulo que rodou: `templating` e `llm` numa completion nua, e `grounding` na narrativa. Um erro do filtro de **saída** ainda traz `usage` no corpo — o modelo já gerou e cobrou — e o produto o mede mesmo assim (`usageDeErro`): sem isso o teto do tenant ficaria cego para exatamente o caminho que mais se repete quando algo está errado.

## 4. O que fica entre o usuário e o modelo

Nada aqui usa IA. É tudo código determinístico, e é isso que torna o cache possível e a auditoria legível.

| Componente | O que faz | O invariante que protege |
|---|---|---|
| **Context Builder** (`context-builder.js`, `context-builder-scoped.js`) | Achado ou recorte → objeto tipado, serializado com chaves ordenadas → `contextHash` (SHA-256) | **Allowlist estrutural**: do evento entram só as chaves do catálogo de vocabulário — campo que a ingestão traga e o catálogo não declare *nunca* chega ao modelo. Teto de atributos com corte **alfabético** (corte por ordem de chegada mudaria o hash) e marca `truncated` |
| **Redactor** (`redactor.js`, perfil `catalog-v1`) | Pseudonimiza **depois** do hash e **antes** da inferência: `<chave>_<hmac10>`, HMAC-SHA256 com chave derivada do tenant; varredura por padrão em texto livre (nome de regra, descrição, literais) | Determinístico dentro do tenant — o mesmo ator vira o mesmo pseudônimo na pergunta e na evidência, e a resposta correlaciona sem expor; inútil fora do tenant. O dicionário do turno reverte só os valores de filtro do plano, dentro do turno |
| **Prompt Registry** (`prompt-registry.js`, `srv/ai/prompts/<id>.<versão>.md`) | Templates versionados; `system` e `user` separados | Par (id, versão) **imutável**: prompt novo é `v2`; `promptVersion` está na chave do cache e do trace — editar o `v1` faria o trace mentir sobre como o texto nasceu |
| **Planner → `validateSpec` → executor** (`analysis-planner.js`, `context-builder-scoped.js`) | A pergunta vira um `AnalysisSpec` declarativo; a **única** porta que o transforma em consulta valida contra allowlist fechada, intersecta com o escopo (teto) e clampa período/linhas; o executor roda CQN agregado e enumera `CITABLE_IDS` | O modelo nunca gera SQL/CQN. **O planner só aceita o que o executor executa**; recorte não executável é descartado com nota tipada, e a nota chega ao modelo antes do número. O `plan` gravado é o que **rodou** (`executedPlan`), nunca o pedido |
| **Âncoras conferidas** | A resposta vem em JSON `{answer, anchorIds, followUps}`; o backend descarta em silêncio toda âncora fora de `CITABLE_IDS` | Não existe "citação plausível para um id que nunca existiu". Envelope imparseável degrada para texto bruto com listas vazias — a resposta nunca se perde pelo envelope |
| **Trace Store = cache** (`AiTraces`) | Uma linha por superfície que gera — explicação, turno, narrativa, preparo de bifurcação —, inclusive na falha: prompt/versão, modelo `modelo@versão`, `contextHash`, `cacheKey`, `maskingProfile`, `locale`, `outcome` (`OK`, `FILTERED`, `FAILED`), `output`, `anchors`, `plan`, tokens, `durationMs` e `generations` — uma entrada por chamada ao modelo que a linha pagou, com o par de prompt, o desfecho, os tokens e o `request_id` do provedor | UNIQUE `[finding, promptId, promptVersion, contextHash, cacheKey, locale]`. **Invalidação é estrutural**: evidência mudou ⇒ hash mudou ⇒ miss natural — sem TTL, sem job. `cacheKey` decide o regime: a explicação e a narrativa gravam o hash da evidência **com o modelo** (cacheiam; troca de modelo é miss; dois pedidos simultâneos colidem e o perdedor relê o vencedor); o turno, o preparo e toda linha `FAILED` gravam o id da própria linha (nunca disputam — diálogo não cacheia, e falha não ocupa o cache). No HANA o **nulo participa** da chave composta **[medido 2026-09-03]**; o SQLite da suíte não — [pitfalls §3.1d](../standards/pitfalls.md) |
| **Metering e crédito** (`metering.js`, `credit-weights.js`) | No fecho: linha rica por (período, operação, `modelo@versão`) + espelho mensal `aiTokens` | `aiTokens` pesa **1 crédito a cada 1.000 tokens** (grupo `AI`); o débito é derivado, e o extrato mostra a linha. Teto `AI_MONTHLY_TOKEN_CAP` (0 = sem teto) recusa **antes** da chamada; detecção e notificação seguem intactas |
| **Content filter** | Módulo do Orchestration, por operação no registry | Bloqueio vira **200 com `outcome: 'FILTERED'`** e `code`/`message`, e fica no trace — erro HTTP desfaria a transação e levaria o registro junto. Fallback de modelo **não** cobre filtro ([ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.5) |

### 4.1 As três superfícies de hoje

| | `explainFinding` | `chat` | `composeNarrative` |
|---|---|---|---|
| Unidade | 1 achado → 1 explicação | 1 turno de uma conversa persistida (escopo: sistema / conector / matriz, imutável) | 1 recorte declarado (escopo + janela) → 1 narrativa, `SUMMARY` ou `FULL` |
| Gerações por chamada | 1 (`finding.explain`, teto 500) | 2 (`copilot.plan` 300 + `copilot.chat` 700); +1 no 1º turno (`copilot.title` 40) | 1 (`narrative.summary` 350 ou `narrative.full` 1200) |
| Cache | **Sim** — trace = cache, com o modelo na chave | **Não** — a janela de histórico (`AI_CHAT_HISTORY_MAX_TURNS`, 8) muda a cada turno | **Sim** — trace = cache, com a janela ancorada no dia UTC, o idioma, o modelo, a versão e o hash do acervo e o "houve fundamentação" na chave |
| Desligamento | `EXPLICAR_ACHADO` | `CONVERSA_DE_RECORTE` — turno, replay e preparo de bifurcação | `NARRATIVA_DE_EVIDENCIA` |
| Idempotência | pela UNIQUE do cache | `clientTurnId` obrigatório: retry devolve `replayed: true`, custo zero | pela UNIQUE do cache |
| Âncoras | protocolo v1 (linha `ANCHORS`, sem conferência) — assimetria declarada | `anchorIds ⊆ CITABLE_IDS`, conferidas | `anchorIds ⊆ CITABLE_IDS` e `citationIds` ⊆ trechos devolvidos pela recuperação nesta chamada, os dois conferidos |
| Medido no DEV | 696+208 tokens / 4,8 s (pt) e 696+156 / 2,6 s (en); **~0,9 crédito** por explicação; repetição 0 ms, 0 token **[medido 2026-09-03]** | 2,5–4,8 s por turno; pior caso 8,1 s com bifurcação; 3 turnos = 5.595 tokens de plano + 6.752 de resposta **[medido 2026-09-03/07]** | completion fundamentada em 1.463 ms na medição do contrato **[medido 2026-09-26]** — §5 |

### 4.2 O catálogo de operações — três naturezas, quatro peças

**Operação** é tudo o que o modelo pode **pedir** ou **produzir** e que o perímetro aceita sob um contrato fechado; o **catálogo** é o conjunto delas. O modelo nunca executa nada: ele propõe, e o perímetro decide e executa ([ADR-0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md)). O que faz das três naturezas um conceito só é que cada uma tem as mesmas quatro peças — um registry fechado (o que existe), uma única função de validação (o que é aceito), um executor tipado (quem faz) e um teste de paridade que reprova quando registry e executor divergem.

| Natureza | O modelo… | O perímetro… | Registry | Validação | Executor | Paridade | Estado |
|---|---|---|---|---|---|---|---|
| **Geração** | produz texto | escolhe modelo, teto, filtro e envelope por operação; mede e grava o trace | `srv/lib/ai/model-policy.js` | `policyOf(operation)` — desconhecida falha sem HTTP | `orchestrate()` em `orchestration.js` | dublês identificam a operação pelo teto; `model_name` ou `model_version` fora do registry é defeito | **Existe** — 7 operações |
| **Consulta** | propõe um plano de leitura (`AnalysisSpec`: vista, período, filtros, agrupamento) | valida contra a allowlist de vistas e campos, intersecta com o escopo da conversa, clampa período e linhas, executa CQN agregado e enumera os ids citáveis | vistas e campos em `analysis-planner.js` | `validateSpec` — o não executável é descartado com nota tipada | `context-builder-scoped.js` | `T-PARIDADE` em `test/lib/test-ia-conversa.js` itera as duas allowlists | **Existe** — 3 vistas |
| **Ação** | propõe uma mudança de configuração do produto (rascunho de regra, simulação, ativar, desativar, suprimir, operar job) | classifica a ação (aditiva, modificadora, redutora — [master §11.4](../work/PLAN_CTX_MASTER.md)), exige o escopo (`AI.Author`, `AI.Activate`), a simulação e a aprovação que a classe pede, executa por action tipada e grava no change log append-only | registry de ações | Change Gate no handler, igual para toda origem ([ADR-0010](adr/ADR-0010-fronteira-de-acao-da-ia.md) r.5) | `RuleOpsService` | teste que itera registry × actions do serviço | **Não existe** — desenho do master §11.1 e §11.4 |

Três frases do usuário, uma por natureza:

1. *"Explique este achado."* — **Geração.** O contexto é montado por código, pseudonimizado e resumido num hash; a operação `finding.explain` pede até 500 tokens com o filtro ligado; a resposta vira trace, e o trace é o cache.
2. *"Quantos achados críticos por sistema na última semana?"* — **Consulta, depois geração.** O modelo propõe `{ view: "findings", period: 7 dias, groupBy: ["system"], filters: [criticality = CRITICAL] }`; `validateSpec` confere vista, campos e período e intersecta com o recorte da conversa; o executor roda o agregado e lista os ids citáveis; só então `copilot.chat` redige, e toda âncora fora da lista é descartada. O modelo nunca escreveu SQL.
3. *"Desative a regra X."* — **Ação.** Hoje não existe operação dessa natureza: o copiloto responde que não pode e aponta a tela de matrizes. Com a agência, o modelo propõe `{ action: "rule.deactivate", ruleId }`; o registry diz que é **redutora** (exige `AI.Activate`, simulação contra a janela histórica, prazo de validade e entrada destacada no change log); o Change Gate recusa sem o escopo ou sem a aprovação do usuário no turno; a action tipada executa; o change log grava quem, o quê, antes e depois. Informar um parâmetro do sistema é consulta (uma vista nova); alterá-lo é ação modificadora.

A natureza *ação* nasce na IA-F4 com as mesmas quatro peças das outras duas; a ordem do trilho está no [ROTEIRO §5](../ROTEIRO_IMPLEMENTACAO.md).

Os knobs que governam custo e alcance — histórico, linhas de exemplo, atributos por linha, tamanho da pergunta, teto de dias e de linhas do plano, título e resumo gerados — estão em [ENVIRONMENT_PARAMS.md](../runtime/ENVIRONMENT_PARAMS.md), cada um com o porquê do default.

## 5. O que foi medido contra a plataforma — e o que ela faz diferente do que a doc sugere

| Data | Fato medido | O que mudou no desenho |
|---|---|---|
| 2026-09-02 | O plano `extended` entrega um Orchestration `RUNNING` no RG `default`, gerido pela SAP; `deploymentUrl` é absoluto e do mesmo host da destination | Lookup dinâmico com cache, id nunca fixo; só o pathname é reaproveitado (a URL inteira quebraria a autenticação do SDK) |
| 2026-09-02 | `@sap-cloud-sdk/http-client` faz roundtrip de CSRF por padrão; o AI API é bearer puro | `fetchCsrfToken: false` em toda chamada (sem isso, 2 WARNs e um roundtrip extra por POST) |
| 2026-09-02 | `usage` parcial do provedor virava `totalTokens = 0` com `\|\| 0` | Cada contador é validado; shape ausente é falha alta **por campo** |
| 2026-09-03 | **O content filter é opt-in.** Sem `filtering_module_config`, 200 com recusa educada do modelo — indistinguível de resposta boa. Com o módulo, violação = **400** com `location: "Filtering Module - Input Filter"` | Módulo declarado por operação no registry; bloqueio classificado como `FILTERED` no resultado |
| 2026-09-03 | `response_format: {type: 'json_object'}` é aceito (`finish_reason: 'stop'`, JSON parseável) | Planner e chat pedem JSON; a degradação por JSON quebrado continua no handler |
| 2026-10-15 | `response_format: {type: 'json_schema', json_schema: {name, strict: true, schema}}` é aceito em `llm_module_config.model_params` e em `templating_module_config.response_format` para `gpt-4o-mini@2024-07-18`, com `maxItems`; o corte pelo provedor acima do teto não foi observado | A narrativa impõe a forma do envelope por esquema por profundidade (`S3`): o `SUMMARY` não tem campo `sections`; o descarte do perímetro fica como rede |
| 2026-09-03 | O filtro de **saída** reprova depois de gerar, e o corpo do erro traz `usage` | `usageDeErro`: chamada reprovada entra no teto e no extrato |
| 2026-09-03 | O SDK não constrói OAuth2 de destination artesanal ("Failed to build headers") | O E2E resolve o token e entrega `authTokens` prontos; o produto resolve pelo Destination Service |
| 2026-09-03 | No HANA, `NULL` **participa** da chave única composta (`code 301` com o `;` inicial ocupando `finding`) | `cacheKey` como discriminador de regime; o índice novo é refinamento do antigo para subir em qualquer container no upgrade |
| 2026-09-25 | `deployments?scenarioId=foundation-models` → **0** itens | O modelo é endereçado por nome; não há lista de modelos de **embedding** para escolher por medição |
| 2026-09-25 | Sem rótulo no RG, a Vector API responde **400** `resource group is not provisioned for grounding`; o rótulo `ext.ai.sap.com/document-grounding: true` via `PATCH /v2/admin/resourceGroups/<id>` é aceito com **202 assíncrono** e muda a classe do erro | Pré-condição de ambiente que não existia em lugar nenhum: `ensureResourceGroup` cria RG **sem** rótulo e o GUIDE não menciona o passo (finding F5 do PROMPT) |
| 2026-09-25 | O `statusMessage` do RG diz "All onboarding steps are completed" **sem** falar do passo de grounding; um RG criado já com o rótulo fica preso em `PROVISIONING`; `PATCH`/`DELETE` durante a ação pendente → **409** `Conflicting ongoing action` | Resíduo no DEV que o AI Core recusa desfazer (`DT-CTX-AICORE-RESIDUO-GROUNDING-01`) |
| 2026-09-25 | O Orchestration **valida** `grounding_module_config` no servidor: sem `output_param` → 400 citando o caminho completo da propriedade | Os nomes de campo do PLAN §4.3 estão certos; o shape pode ser codado sem presunção |
| 2026-09-25 | `module_results` é **chave de topo** da resposta (irmã de `orchestration_result`), com `templating` e `llm` na completion nua e presente **até no corpo de erro** | Morada real do `citationsVerified` da IA-F2 |
| 2026-09-25 | **Document Grounding responde 500** `Internal server error when calling document grounding api.` em todas as superfícies, em dois RGs, por mais de 45 min; a completion com o módulo devolve **503** `location: "Grounding Module"` | Lido no dia como ausência de capacidade — a IA-F2a parou. A IA-F1 continuou íntegra (completion 200 conferida depois de cada mudança) |
| 2026-09-26 | A **mesma** requisição, sem mudança nenhuma, devolve **200**; o RG criado com o rótulo amanheceu `PROVISIONED`. A onboarding de grounding é assíncrona e leva **horas** (> 45 min, < ~18 h) — e o 500 é o que o gateway responde durante a janela. Matriz de 5 variantes de headers (sem `Content-Type`, com, com `Accept`, ambos, corpo vazio): 200 em todas — a hipótese do header, da Community, não se aplica a este transporte | O rótulo passa a entrar no `ensureResourceGroup`; `ensureRegulatoryLibrary` trata 500/503 como janela (`grounded: false` + cooldown). A parada de 25/09 foi a regra certa com um dado a menos |
| 2026-09-26 | `POST …/vector/collections` → 202 sem corpo; `embeddingConfig.modelName` é aceito e **ignorado** — qualquer valor, inclusive inválido, vira `text-embedding-3-large` | O produto lê de volta o `modelName` gravado; é ele que vai à ficha técnica, nunca o enviado |
| 2026-09-26 | `POST …/documents` → **201 em 579 ms**; a plataforma acrescenta `matchMode: "ANY"` ao documento e `sap.document-grounding/language: ["pt"]` a cada chunk; consultável em 779 ms | Ingestão da biblioteca inteira (76 chunks) é questão de segundos; `matchMode` não precisa ser enviado |
| 2026-09-26 | Completion fundamentada → **200 em 1.463 ms**; `module_results.grounding.data.grounding_result` é **uma string** com os chunks separados por três crases, em ordem de relevância; o prefixo `[reg:<doc>#<n>]` chega inteiro e o modelo o cita | `citationsVerified` tem morada real: dividir por três crases e conferir os prefixos |
| 2026-09-26 | `data_repositories: ["*"]` alcança o repositório embutido `SAP Help Portal - help.sap.com`, presente em todo RG rotulado; coleção inexistente → **400** `location: "Grounding Module"` com o id na mensagem | O produto aponta sempre o id da coleção; o 400 e o 503 são os dois caminhos `grounded: false` |
| 2026-10-08 | O `gpt-4o-mini` tem **uma** versão publicada no Orchestration do DEV, `2024-07-18`, marcada como a mais recente, **descontinuada** e com retirada em **2027-04-14**; a chamada sem versão, com `latest` e com `2024-07-18` respondem com o mesmo modelo, e versão inexistente → **400** `Model gpt-4o-mini in version … not found` | Versão pinada no registry e enviada no corpo — o 400 prova que o pino vale; a troca de modelo é snapshot novo e tem de acontecer antes da retirada (fichas, seção 4) |

Os shapes de 2026-09-02/03 estão nos cabeçalhos de `orchestration.js` e `model-policy.js`; os de 2026-09-25, no [anexo](../work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md), com request e response literais.

## 6. Limitações

### 6.1 Por decisão — aceitas, com o motivo registrado

- **Diálogo não cacheia.** A janela de histórico muda a cada turno; o mecanismo nasceria morto. A economia vem de grounding enxuto e da janela, não de cache ([ADR-0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md)).
- **Um turno analítico paga duas gerações** (plano + resposta) em latência e tokens — o preço de o modelo nunca gerar consulta.
- **Sem RAG sobre eventos.** Pergunta que nenhuma regra captura não tem caminho semântico; vira sugestão de regra ou consulta estruturada ([ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md)).
- **Pseudônimos afloram no texto** quando a pergunta cita o dado cru: o usuário vê um rótulo estável, não o valor.
- **Agregado é a conta; linha é exemplo.** A evidência leva até 10 linhas (`AI_CHAT_CONTEXT_MAX_FINDINGS`) declarando o universo (`10 de 1.284`); subir o número não torna contagem nenhuma mais correta, só engorda o prompt.
- **A IA nunca remedia na origem.** Quem quiser "fechar o loop" no sistema conectado precisa de outra ferramenta ([ADR-0010](adr/ADR-0010-fronteira-de-acao-da-ia.md)).
- **Resposta inteira, sem streaming.** A tela mostra a régua (latência, tokens, créditos, cache) em vez de texto parcial — é o instrumento da decisão de morada, que fechou em *app dedicado* com os números medidos ([IA-F2 §3.7](../work/PLAN_CTX_IA_NARRATIVA.md)).
- **Sem escopos de autoria e ativação.** `AI.Author` e `AI.Activate` nascem com o Change Gate ([master §11.2](../work/PLAN_CTX_MASTER.md), IA-F4); até lá o `xs-security.json` só tem `AI.Read`, e a IA só lê e gera.

### 6.2 Da plataforma — medidas ou documentadas

- **Rotular um RG para grounding abre uma janela de horas** em que toda superfície de grounding responde 500 e o status do RG não avisa **[medido 2026-09-25/26]**. `us10` está na lista de regiões com Document Grounding **[doc SAP]** — a região nunca foi o problema.
- **O modelo de embedding não é escolha do produto**: a plataforma grava `text-embedding-3-large` seja qual for o valor enviado **[medido 2026-09-26]**.
- **Todo RG rotulado carrega o repositório embutido `help.sap.com`**: `data_repositories: ["*"]` o alcança — por isso o produto só consulta pelo id da coleção **[medido 2026-09-26]**.
- **Sem model routing gerenciado; fallback é sequencial e não cobre filtro** ([master §11.3](../work/PLAN_CTX_MASTER.md)).
- **Resource groups têm teto** (50) — marco de cota no tenant nº 35 ([ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.3). RG preso em `PROVISIONING` consome cota.
- **O deployment do Orchestration é gerido pela SAP e pode ser recriado** — por isso o id nunca é fixo.
- **Ações administrativas são assíncronas e o estado mente por omissão**: `202` não é conclusão, e `PROVISIONED` não diz nada sobre o passo de grounding.
- **Tamanho máximo de chunk e limites por coleção**: não medidos por sobrecarga; chunks de ~190 caracteres aceitos, e o teto editorial de 1.200 da biblioteca fica abaixo do que a SAP documenta.
- **Grounding tem métrica de custo própria, fora dos tokens** **[doc SAP — service guide de 2026-09-04, "Metering and Pricing for Generative AI"]**: *storage* em GB-dia (exemplo do guia: 1 GB × 30 dias ≈ 6,2 CU/mês) e *retrieval* em blocos de texto (25.000 blocos ≈ 30 CU). A biblioteca inteira tem ~60 KB, então o custo do grounding é quase todo de **recuperação por narrativa** — `max_chunk_count` é o knob que o governa, e é por isso que ele fica no registry de política, não no request.

## 7. Como investigar e operar

O procedimento — a sonda de dentro do droplet, as consultas ao trace e ao consumo no container do tenant, a suíte sem plataforma, o AI Launchpad e a tabela de sintomas conhecidos com a ação de cada um — está no [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md). O que a plataforma faz e foi medido continua aqui, no §5 e no §6.2.

## 8. Referências

- Decisões: [ADR-0010](adr/ADR-0010-fronteira-de-acao-da-ia.md) · [ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) · [ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) · [ADR-0020](adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) · [ADR-0021](adr/ADR-0021-unidade-comercial-credito-unico.md) · [ADR-0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) · [ADR-0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md) · [ADR-0040](adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md)
- Sede da arquitetura e do trilho: [PLAN master §11](../work/PLAN_CTX_MASTER.md) · [ROTEIRO §5](../ROTEIRO_IMPLEMENTACAO.md)
- Entregas: [IA-F0](../work/done/PLAN_CTX_IA_FUNDACAO.md) · [IA-F1](../work/done/PLAN_CTX_IA_COPILOTO.md) · [IA-F1c](../work/done/PLAN_CTX_IA_CONVERSA.md) · [IA-F2](../work/PLAN_CTX_IA_NARRATIVA.md)
- Comportamento, contrato e operação: [07_Motor_de_IA_Embarcado.md](../features/07_Motor_de_IA_Embarcado.md) · [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) · [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) · [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) · [GUIDE de ativação](../operations/GUIDE_ATIVACAO_AI_CORE.md) · [ENVIRONMENT_PARAMS.md](../runtime/ENVIRONMENT_PARAMS.md)
- Governança de cada capacidade — classe de risco, avaliação, snapshot e desligamento: as [fichas](../ai/README.md), sob a norma [ai-capabilities.md](../standards/ai-capabilities.md)
- Medições: [probe-grounding.md](../work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md) · cabeçalhos de `srv/lib/ai/orchestration.js` e `srv/lib/ai/model-policy.js`
- Fontes da SAP, lidas como **[doc SAP]**: [SAP AI Core — SAP Help](https://help.sap.com/docs/sap-ai-core) (Orchestration, Document Grounding, resource groups) e a [AI Core API no Business Accelerator Hub](https://api.sap.com/api/AI_CORE_API). O que elas disserem diferente do medido, é o medido que vale
- Código: `srv/lib/ai/` (`orchestration`, `model-policy`, `metering`, `resource-groups`, `context-builder`, `context-builder-scoped`, `analysis-planner`, `redactor`, `evidence-redaction`, `prompt-registry`, `json-response`, `grounding`, `narrative`, `factsheet`) · `srv/ai-service.cds` / `.js` · `srv/ai/prompts/` · `db/schema.cds` (`AiConsumptionCounters`, `AiTraces`, `AiConversations`, `AiMessages`) · `mtx/sidecar/lib/ai-rg.js` · `content/regulatory-library/` + `scripts/gen-reglib-manifest.js` + `scripts/gen-ai-factsheet.js`
