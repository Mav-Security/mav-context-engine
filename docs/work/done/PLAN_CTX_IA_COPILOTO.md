# PLAN — IA-F1: o copiloto embutido — `AiAssistService`, Context Builder, Redactor, Trace Store e a explicação de achado na tela

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-09-03).** No DEV, `explainFinding` explicou um achado real de falha de autenticação em **pt e en** (696+208 tokens / 4.798 ms; 696+156 / 2.583 ms), a repetição veio do cache com **0 ms e 0 token**, o Trace Store gravou as duas gerações com o MESMO `contextHash` e chaves de idioma distintas, e a conta fechou ponta a ponta: 1.756 tokens das explicações + 18 do ping da IA-F0 = **1.774 unidades = 1,77 créditos** — o mesmo número na linha rica, no espelho e no extrato. `AI.Read` medido: a role collection existente do consumer **herda** o escopo novo no deploy (o risco R5 não se materializou). Superfície: app dedicado `ctx-copilot` com a régua de latência/tokens/créditos/cache, instrumento da decisão adiada do §3.5.
>
> **O que a execução ensinou sobre ESTE PLAN** (18 findings no PROMPT): três premissas do desenho estavam erradas e só a medição mostrou. (1) O **content filter é opt-in** — sem `filtering_module_config` não existe filtro nenhum, e o modelo apenas recusa educadamente com 200, indistinguível de resposta boa; o r.5 do ADR-0011 seria letra morta. (2) O bloqueio **não pode ser erro HTTP**: `req.reject` desfaz a transação e leva junto o registro no Trace Store que o mesmo r.5 exige — erro e registro eram mutuamente exclusivos, e a saída foi o precedente das sondas do produto (desfecho no resultado). (3) A projeção ingênua de `AiTraces` **expunha `/Findings`** pelo serviço de IA — uma segunda porta de leitura de achados sob outro escopo, criada sem ninguém pedir.
>
> A revisão adversarial (70 agentes) achou **4 críticos reais**, todos corrigidos aqui com caso próprio, e todos da mesma família: *mecanismo que parece funcionar porque nada o exercita*. `myScopes` sem `AI.Read` (a feature nasceria invisível, com backend liberando e UI escondendo); o trace `FILTERED` envenenando o cache (cada clique pagava uma geração, colidia na UNIQUE e devolvia a recusa velha marcada como `cached`); o `contextHash` embutindo uma contagem dependente do relógio (o cache morria a cada achado novo da regra); e o Redactor cobrindo só `event.attributes` (nome, descrição e definição da regra iam crus ao provedor, permitindo correlacionar o `actorId` pseudonimizado). O padrão que fica: **a suíte verde prova o caminho que ela desenhou, não o que o produto vai viver** — e por isso a revisão vale o custo.

**TL;DR:** A primeira feature de IA visível ao cliente: **"explicar este achado"**, servida por um serviço APARTADO de geração (`AiAssistService`, **sem efeito de estado** — master §11.1), montada por um **Context Builder determinístico** (só campos tipados, teto explícito de evidência), com **Redactor dirigido pelo catálogo** (os campos `personalData: true` do vocabulário da M2 são pseudonimizados ANTES da inferência — allowlist estrutural, não blocklist), **Prompt Registry versionado** no repositório e **Trace Store** (`AiTraces`) que registra "como este texto foi produzido" **e É o cache** (ADR-0011 r.6: chave `finding + prompt-version + contextHash` — evidência mudou ⇒ hash muda ⇒ miss natural; segunda pergunta igual ⇒ resposta sem custo). A superfície de VALIDAÇÃO é um **app NOVO e dedicado, `ctx-copilot`** — foco único no copiloto, entrega ADITIVA no shell —, seguindo o padrão que a própria SAP pratica no Joule (assistente como superfície desacoplada; os apps de negócio contribuem SKILLS por contrato, nunca painéis próprios); o app instrumenta **latência/custo/cache por chamada**, porque a decisão de morada definitiva (fragment reutilizável × app dedicado × híbrido) fica **deliberadamente ADIADA** para depois de medir a performance da IA (§3.5, diretriz do operador 2026-09-03). Escopo `AI.Read` nasce nos **role templates existentes** (zero role collection nova); content-filter vira recusa própria no app (r.5); a fatura é governada pelo que a IA-F0 já entregou (teto + metering — `finding.explain` é só uma operação nova no registry de política). **OpenAPI com granularidade de skill** publicado desde já (a fundação dos canais IA-F7/Joule, sem depender deles).
**Status:** Executado *(aprovado em 2026-09-03; executado e validado em runtime no DEV no mesmo dia)*
**Dependências:** IA-F0 EXECUTADA ([done/PLAN_CTX_IA_FUNDACAO](PLAN_CTX_IA_FUNDACAO.md) — `orchestrate` provado no DEV, teto, metering) · F5 (achados: `Findings`+`Events.normalized`+`RuleVersions` imutáveis) · F7 (shell) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.1/5/6 · [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (isto é MOTOR; nenhuma feature exige Joule/AI units do cliente) · master §11.1–§11.3 (contratos dos componentes) · [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) (en canônico; resposta no idioma do request)
**Escopo:** Schema (1 entidade NOVA `AiTraces`) | Service NOVO apartado (`srv/ai-service.cds/.js`) | Libs novas (`srv/lib/ai/{context-builder,redactor,prompt-registry}.js`) | 1 operação nova no `model-policy` | xs-security (+`AI.Read` nos templates existentes) | **App UI5 NOVO `ctx-copilot`** no shell (5 superfícies; entrega ADITIVA — nenhum app existente é modificado, invariante grepável) | OpenAPI de skills | Testes | Docs. **Estimativa ~1.700–2.100 L** (acima do alvo §6 do guia): execução como **frente única em ETAPAs estanques** — precedente F7/ADMIN_CONSUMO; decisão de portfólio a registrar no master na aprovação.
**Arquivos afetados:**
- `db/schema.cds` — **NOVA** entity `AiTraces` (container do tenant) + UNIQUE do cache
- `srv/lib/retention.js` — entrada da `AiTraces` (janela dos Findings — trace de achado expurgado não serve a ninguém)
- `srv/ai-service.cds` + `srv/ai-service.js` — **NOVOS**: `AiAssistService` apartado (`@path /ai`), action `explainFinding`, projeção `@readonly` de `AiTraces`
- `srv/lib/ai/context-builder.js` — **NOVO**: achado → objeto TIPADO determinístico + `contextHash`
- `srv/lib/ai/redactor.js` — **NOVO**: pseudonimização catálogo-driven (HMAC curto por tenant)
- `srv/lib/ai/prompt-registry.js` + `srv/ai/prompts/explain-finding.v1.md` — **NOVOS**: templates versionados, id imutável
- `srv/lib/ai/model-policy.js` — +`'finding.explain'` (GENERATION)
- `srv/lib/errors.js` + `_i18n/*` + contrato de erro — +`ai_content_filtered` (+ o que a execução exigir), 5 lugares no mesmo ato
- `xs-security.json` — scope `$XSAPPNAME.AI.Read` + inclusão nos 3 role templates existentes
- `docs/api/07_IA_Copiloto.md` + `docs/api/requests/ia.http` + `docs/api/openapi/ai-assist.v1.json` — **NOVOS**
- `mav-context-engine-shell/apps/ctx-copilot/**` — **NOVO** (app dedicado de validação do copiloto: seletor de achado + explicação + instrumentação de performance) + as 5 superfícies (approuter ×2 grafias, url-normalizer, mta.yaml, cdm.json, tile) + verbos no runtime-test
- `test/lib/test-ia-copiloto.js` (+ integração) — bateria TC-IAC

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **`AiAssistService` é GERAÇÃO sem efeito de estado** (master §11.1): nenhuma entidade/projeção com escrita — o apartamento é verificável em revisão | Serviço novo separado do `MainService`; `AiTraces` exposta SÓ `@readonly`; a escrita do trace é interna do handler (CQL), nunca OData |
| P2 | **Context Builder é determinístico, sem IA** (§11.1): identificador de achado → objeto em CAMPOS TIPADOS, com limite explícito de evidências e seleção determinística; **só esse objeto vira prompt** | Concatenação livre proibida; `contextHash` = SHA-256 do objeto canônico; mesmo achado + mesma evidência ⇒ mesmo hash SEMPRE |
| P3 | **Redactor pseudonimiza ANTES da inferência** (§11.1), em ADIÇÃO ao masking do Orchestration | Motor = catálogo da M2: só campos do vocabulário entram no contexto (allowlist), e os `personalData: true` saem pseudonimizados — campo fora do catálogo NUNCA viaja |
| P4 | **Prompt Registry versionado, id imutável** (§11.1): artefatos no repositório | `explain-finding.v1` como arquivo; mudar o texto = `v2` (novo id), nunca editar o v1 — o cache e o trace dependem da imutabilidade |
| P5 | **Trace Store registra "como este texto foi produzido"** (§11.1): prompt_id/version, model, context_hash, masking_profile, output, âncoras, usuário, timestamp | `AiTraces` no container do tenant; entra no pacote de encerramento do unsubscribe (master §4.1 já o lista — conferir na ETAPA 0 do PROMPT) |
| P6 | **Cache de explicação chaveado por finding + versão do prompt, invalidado quando a evidência muda; geração sob demanda, nunca no pipeline** (ADR-0011 r.6; P6 do master) | O cache É a própria `AiTraces` (UNIQUE finding+promptId+promptVersion+contextHash); hit devolve `output` sem chamada; NENHUM job/gatilho automático chama LLM |
| P7 | **Content-filter hit é tratado no app** (r.5): mensagem própria + registro no Trace Store — nunca presumir fallback de modelo | Erro tipado `ai_content_filtered` + trace com `outcome: FILTERED` (sem output); a UI mostra a recusa como desfecho normal |
| P8 | **Escopos nunca colapsados; o agente herda o escopo do usuário do turno** (§11.2) | Nasce SÓ `AI.Read` (geração/leitura); `AI.Author`/`AI.Activate` nascem nas fases que os usam (IA-F4+) — declarado, não esquecido |
| P9 | **Independência de entitlement** (ADR-0037 r.5): o copiloto funciona para qualquer assinante sem Joule/AI units | Consumo pela conta MAV (IA-F0); custo governado por `AI_MONTHLY_TOKEN_CAP` (editável pela tela desde ADMIN_CONSUMO) + peso `aiTokens` no crédito |
| P10 | **Invariante 11 honrado às avessas**: a F7 NÃO criou superfície de copiloto para ela não nascer vazia — esta frente a cria COM conteúdo | O app `ctx-copilot` nasce junto com a action que o alimenta, na mesma entrega |
| P11 | **Coerência com a arquitetura dos produtos SAP** (estudo da Revisão 10 do master/ADR-0037): o Joule é uma superfície de assistente DESACOPLADA dos apps de negócio; os produtos contribuem **skills por contrato de serviço**, nunca painéis por app; a cadeia de geração passa pelos módulos do Orchestration (templating, masking/DPI, content filter, config de modelo) | O copiloto vive em superfície própria (`ctx-copilot`) sobre skills OpenAPI do `AiAssistService` — a MESMA topologia; o Redactor soma ao masking do Orchestration (defesa em profundidade); rótulo de conteúdo de IA fixo (diretriz Fiori de transparência) |
| P12 | **Diretriz do operador (2026-09-03): a morada definitiva do copiloto fica ADIADA** até medir a performance da IA — fragment reutilizável em vários apps × app dedicado × híbrido é decisão a tomar com números, não com palpite | O app de validação INSTRUMENTA cada chamada (latência, tokens, custo, cache-hit); a entrega no shell é ADITIVA (o diff contém somente o app novo + as superfícies de integração); a decisão tem sede e gatilho registrados no §3.5 |

---

## 1. Contexto

### 1.1 Estado atual

- **A fundação está viva no DEV** (IA-F0, 2026-09-02): `orchestrate({tenant, operation, input, db, cds})` provado ponta a ponta (`ai.ping` → 18 tokens → linha rica + espelho `aiTokens` → extrato a 0.02 créditos); gate de teto ANTES do HTTP; RG por tenant; política fechada em `srv/lib/ai/model-policy.js` (operação nova = entrada nova).
- **O modelo já espera esta frente**: `db/schema.cds:552-557` carrega o comentário `PENDENTE-CONSUMIDOR(IA-F*)` sobre snapshot de atributos — com a nota de que `Events.normalized` e `RuleVersions.definition` são **imutáveis e reconstituíveis**, que é exatamente o que torna o Context Builder possível SEM schema change em `Findings`.
- **O Redactor tem motor pronto**: o vocabulário da M2 (`srv/connectors/normalize.js`) declara `personalData: true` em 6 campos (`grep -n "personalData" → :342,445,491,522,533,564`), e `rule-attributes.js:41` expõe as entradas cruas com a flag.
- **Shell com 8 apps nas 5 superfícies**, validado no Work Zone (site novo de 2026-09-03); molde de app mais recente: `ctx-admin` (gating por `user-scopes`, `Api.js`, fragments). O copiloto lê os `Findings` existentes do `MainService`.
- **xs-security.json tem só Viewer/Admin/TenantAdmin** (`:4-36`) — nenhum escopo de IA existe.
- **Não existe** `AiTraces`, `AiAssistService`, builder, redactor nem prompt registry (`grep -rn "AiTraces\|AiAssistService" db/ srv/` → 0 fora do master).

### 1.2 Problema

O motor detecta, mas não **explica**: o cliente vê o achado e a regra, e a ponte entre os dois — "por que ISTO disparou AQUILO, e o que fazer" — é trabalho manual de quem conhece o produto. A IA-F0 entregou o canal de inferência e a governança de custo, mas **nenhuma feature o consome** (o registry de política tem só `ai.ping`). E os componentes transversais que TODAS as fases seguintes usam (builder, redactor, traces, prompts versionados, escopo) ainda não existem — a IA-F2..F6 nasceria em cima de nada.

### 1.3 Objetivo (verificável)

No DEV (fallback standalone e Work Zone):

1. Usuário com `AI.Read` abre o app **`ctx-copilot`**, escolhe um achado e clica **"Explicar"** → a explicação aparece com aviso de conteúdo de IA **e a régua de performance da chamada (latência ms, tokens, custo em créditos, cached)**; `SELECT` bruto em `AiTraces` mostra o trace completo (promptId `explain-finding.v1`, model, contextHash, maskingProfile, durationMs, output, usuário).
2. **Segundo clique no MESMO achado** → resposta idêntica com `cached: true` e **zero chamada ao Orchestration** (log do srv sem `[ai] operation=finding.explain` novo; `aiTokens` do mês não sobe).
3. **Evidência nova** (outro evento gera novo achado da mesma regra) → explicação NOVA (hash diferente ⇒ miss ⇒ chamada).
4. **Nenhum valor de campo `personalData` do catálogo aparece no prompt enviado** — provado por teste de corpus (os 6 campos com valores-sentinela; 0 ocorrências no payload capturado) e conferível no trace (`maskingProfile: 'catalog-v1'`).
5. Usuário SEM `AI.Read` → 403 na action; o app mostra estado explicado (a UI esconde, o backend barra — L10).
5b. **A entrega no shell é ADITIVA**: o diff contém somente `apps/ctx-copilot/` e as 5 superfícies de integração (P12), conferível por grep.
6. Content-filter do Orchestration → recusa própria `ai_content_filtered` na tela + trace `FILTERED`; teto estourado → o MESMO `ai_budget_exhausted` da IA-F0 (herdado, sem código novo).
7. `docs/api/openapi/ai-assist.v1.json` existe, nomeia a skill `explainFinding` e está em sync com o CDS (lint executável).

---

## 2. Modelo de dados

**NOVA (criada neste PLAN)** — container do TENANT:

```cds
/**
 * Trace de geração de IA (master §11.1 — "como este texto foi produzido") e,
 * pela UNIQUE abaixo, o CACHE de explicação do ADR-0011 r.6: mesma evidência
 * (contextHash) + mesmo prompt (id+versão) ⇒ reuso sem chamada. Evidência
 * mudou ⇒ hash muda ⇒ miss natural — nenhuma invalidação ativa é necessária.
 */
entity AiTraces : cuid {
  finding        : Association to Findings not null;
  operation      : String(40) not null;    // 'finding.explain' (chave do model-policy)
  promptId       : String(60) not null;    // 'explain-finding'
  promptVersion  : String(10) not null;    // 'v1' — id+versão IMUTÁVEIS (P4)
  model          : String(60) not null;    // model_name efetivo
  contextHash    : String(64) not null;    // SHA-256 do objeto canônico do builder
  maskingProfile : String(20) not null;    // 'catalog-v1' (Redactor)
  locale         : String(5)  not null;    // idioma da geração ('en'/'pt')
  outcome        : String(12) not null;    // OK | FILTERED | FAILED
  output         : LargeString;            // nulo quando FILTERED/FAILED
  anchors        : LargeString;            // JSON: âncoras citadas (regra, evento, campos)
  promptTokens   : Integer;
  completionTokens : Integer;
  durationMs     : Integer;                // latência da geração (P12 — o insumo da decisão de morada)
  createdBy      : String(255) not null;   // usuário do turno (P8 — herança de escopo)
  createdAt      : Timestamp not null;
}
annotate AiTraces with @assert.unique.cache: [ finding, promptId, promptVersion, contextHash, locale ];
```

**Retenção:** `RETENTION_OWNED` com a janela dos **Findings** (`RETENTION_FINDINGS_DAYS`, key `createdAt`): trace de achado expurgado não explica nada a ninguém — envelhecem juntos. **Sem schema change em `Findings`** (o `PENDENTE-CONSUMIDOR` de `schema.cds:552` é RESOLVIDO por decisão: o builder reconstitui de `Events.normalized`+`RuleVersions.definition`, imutáveis — o comentário sai citando este PLAN).

**Grep validador:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `orchestrate`/`model-policy`/metering/teto | **Existentes** (IA-F0) | `srv/lib/ai/*.js` |
| `Findings`/`Events.normalized`/`RuleVersions` | **Existentes** | `db/schema.cds:539+` |
| catálogo `personalData` | **Existente** | `srv/connectors/normalize.js:342+` |
| `ctx-admin` (molde estrutural do app novo) | **Existente** | shell `apps/ctx-admin/webapp/` |
| `ctx-copilot` | **NOVO (criado neste PLAN)** | shell `apps/ctx-copilot/` |
| `AiTraces` | **NOVA (criada neste PLAN)** | `db/schema.cds` |
| `AiAssistService`/`explainFinding` | **NOVOS (criados neste PLAN)** | `srv/ai-service.cds/.js` |
| `context-builder`/`redactor`/`prompt-registry` | **NOVOS (criados neste PLAN)** | `srv/lib/ai/` |
| `AI.Read` | **NOVO (criado neste PLAN)** | `xs-security.json` |
| `ai_content_filtered` | **NOVO (criado neste PLAN)** | `errors.js` + 5 lugares |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: serviço APARTADO, e o trace É o cache

| Critério | **A — `AiAssistService` novo + cache na `AiTraces` (escolhida)** | B — actions no `MainService` | C — cache em entidade/camada própria |
|---|---|---|---|
| Apartamento verificável (P1) | serviço SÓ de geração: revisão = olhar 1 arquivo CDS sem entidades graváveis | geração misturada a CRUD/agência futura — o limite vira convenção | — |
| Invalidação (r.6) | **estrutural**: evidência muda ⇒ `contextHash` muda ⇒ miss; zero código de invalidação | idem A | TTL/flags = segunda fonte de verdade para a pergunta que o hash já responde |
| Custo | 1 serviço novo (~30 L CDS) | menor, mas paga na IA-F4+ (o Change Gate exige a separação de qualquer jeito — §11.1) | entidade extra + sincronização trace×cache |
| Auditoria | trace e cache são o MESMO registro — impossível divergirem | — | dois registros para o mesmo fato |

**B rejeitada:** o master §11.1 define DOIS serviços por contrato (`AiAssistService` sem estado × `RuleOpsService` agêntico) — começar misturado é pagar a separação depois, com histórico. **C rejeitada:** estado duplicado (a mesma classe de defeito que a F8b matou no status de crédito). **A escolhida** — com a UNIQUE de cache arbitrando corrida de dois cliques (§3.2).

### 3.2 Tabela de corrida

| Caminho novo | Linha alcançada | Caminho existente | Arma |
|---|---|---|---|
| 2 cliques simultâneos no mesmo achado (2 requests `explainFinding`) | INSERT em `AiTraces` com a MESMA chave de cache | — (só este caminho escreve `AiTraces`) | UNIQUE `@assert.unique.cache` + catch de `isUniqueViolation` ⇒ o perdedor **relê e devolve o trace do vencedor** (`cached: true`); as DUAS respostas idênticas; no pior caso 2 chamadas LLM e 1 trace — custo aceito, nunca corrupção |
| `explainFinding` × expurgo de retenção do finding | leitura de `Findings`/`Events` durante sweep | executor RETENTION | achado expurgado ⇒ `entity_not_found_by_id` 404 (guarda de entrada); trace segue a MESMA janela — sem órfão duradouro |

Nenhum caminho periódico novo (P6: geração SOB DEMANDA — clique de usuário autenticado, nunca gatilho de pipeline).

### 3.3 Demais decisões

1. **`AI.Read` nos role templates EXISTENTES** (Viewer, Admin, TenantAdmin — todos ganham o scope). Alternativa rejeitada (role template novo `AiUser`): exigiria atribuição manual em cada consumer e reabre o risco já mordido de reset de role collection; a alçada de CUSTO não é papel — é o teto `AI_MONTHLY_TOKEN_CAP` do tenant (editável pela tela desde ADMIN_CONSUMO). Consequência: o deploy atualiza os templates in-place; a ETAPA de runtime CONFERE que a role collection existente do consumer herdou o scope sem reatribuição (risco R5 — se não herdar, é 1 re-save da collection pelo operador, registrado como passo, nunca unsubscribe).
2. **Context Builder**: `buildContext(db, cds, { findingId })` → objeto canônico `{ finding{criticality,status,detectedAt}, rule{name,description,versionNo, resumoDaDefinicao}, matrix{name}, event{ SÓ campos do catálogo do conector, ordem alfabética, teto CONTEXT_MAX_ATTRIBUTES (default 40) }, history{ findingsDaMesmaRegra30d } }`; serialização canônica (chaves ordenadas) → `contextHash`. Campo fora do catálogo NUNCA entra (allowlist estrutural — P3); teto estourado corta determinístico (alfabético) e registra `truncated: true` no contexto.
3. **Redactor**: `redact(context, { tenant })` — para cada campo `personalData: true` do catálogo presente no contexto: valor → `tipo_` + HMAC-SHA256 truncado (10 hex) com chave derivada do tenant (`ai-redactor::<tenant>`), determinístico DENTRO do tenant (correlação estável entre explicações: o mesmo usuário vira o MESMO pseudônimo) e inútil fora dele. `maskingProfile: 'catalog-v1'` no trace. Em ADIÇÃO ao data masking do Orchestration (defesa em profundidade — P3).
4. **Prompt Registry**: `srv/ai/prompts/explain-finding.v1.md` (system+user template, placeholders nomeados, EN canônico com instrução "answer in {locale}"); `prompt-registry.js` carrega por id+versão, recusa id desconhecido, e o conteúdo participa do... **não** do contextHash (r.6: a versão do prompt é chave PRÓPRIA do cache — mudar o prompt = v2 = cache novo por construção).
5. **Operação `finding.explain`** no model-policy: `{ model_name: 'gpt-4o-mini', model_params: { max_tokens: 500 }, group: 'GENERATION' }` — barato e suficiente para explicação; trocar modelo = 1 linha no registry (r.1).
6. **Content-filter (P7)**: o cliente da IA-F0 devolve `ai_call_failed` com o corpo; o handler da F1 CLASSIFICA (corpo com `content_filter`/código do Orchestration — contrato a MEDIR na ETAPA 0 do PROMPT com um prompt-gatilho) → `ai_content_filtered` (422) + trace `FILTERED`. Nunca retry com outro modelo (r.5).
7. **OpenAPI por skill**: `ai-assist.v1.json` gerado do CDS (`cds compile srv/ai-service.cds --to openapi`), committado + script `gen:openapi` + verificação de sync no lint (gerado ≠ committado ⇒ falha). Skill = action; `explainFinding` é a primeira — o Joule/A2A da IA-F7 consome ESTE contrato (P17: canal expõe o que o motor já faz).
8. **Superfície de validação: app dedicado `ctx-copilot`** (diretriz do operador, 2026-09-03 — e o padrão SAP/Joule, P11): foco único no copiloto, entrega aditiva no shell. O app instrumenta a decisão adiada do §3.5: cada resposta exibe latência (durationMs), tokens, custo em créditos (`totalTokens/1000 × peso`) e `cached`. Detalhe completo no §9.
9. **Locale**: `Accept-Language` do request (contrato do 00) decide o idioma da GERAÇÃO; `locale` é chave do cache (explicação pt e en coexistem por achado).

### 3.5 Decisão deliberadamente ADIADA — a morada definitiva do copiloto

**Diretriz do operador (2026-09-03):** *"vamos pensar com cuidado se o co-pilot existirá em diversas aplicações, se será um 'fragment' adicional, ou se ficará apartado dentro de um app dedicado, após testar a performance da IA."*

| Opção futura | O que seria | O que os NÚMEROS do app de validação informam |
|---|---|---|
| A — app dedicado permanece | `ctx-copilot` vira produto (e o lar natural da consulta NL da IA-F3 e do chat multi-turno) | latência tolerável fora do contexto do app de origem? navegação por intenção com achado pré-selecionado resolve o "vai-e-volta"? |
| B — fragment reutilizável | `apps/shared/` ganha o painel; cada app o monta (padrão dos `shared/` existentes) | latência boa o suficiente para UX inline? custo por explicação baixo o bastante para o clique casual? |
| C — híbrido (padrão Joule) | app dedicado PARA conversa + entrada por intenção a partir dos apps (link, não painel) | taxa de cache-hit alta o bastante para a 2ª visita ser instantânea? |

**Critérios de decisão (medidos, não achados):** p50/p95 de `durationMs` (a `AiTraces` os persiste — `SELECT AVG/percentis`), custo médio por explicação em créditos, taxa de cache-hit, e a percepção de qualidade do operador no uso real. **Gatilho:** fim do período de validação da F1 no DEV. **Sede da decisão:** o PLAN da **IA-F2** (que herda a superfície escolhida para narrativa/sumarização). Até lá, NENHUM outro app ganha painel/botão de IA — o invariante 5b do §1.3 vigia esta frente, e a regra vale para as seguintes.

### 3.4 Diagrama

```
ctx-copilot (app dedicado: lista de achados + "Explicar")
        │                          [AI.Read]
        └────────────────▶ AiAssistService.explainFinding(finding)
                                        │ 1. buildContext (determinístico, allowlist do catálogo, teto)
                                        │ 2. contextHash = sha256(canônico)
                                        │ 3. SELECT AiTraces (finding, prompt v, hash, locale)
                                        │      hit ⇒ {output, cached:true}  ← SEM chamada, SEM custo
                                        │ 4. redact(context) [catalog-v1, HMAC por tenant]
                                        │ 5. prompt-registry('explain-finding','v1') + contexto ⇒ input
                                        ▼
                                orchestrate('finding.explain')   ← IA-F0: teto, metering, RG, timeout
                                        │ content-filter ⇒ ai_content_filtered + trace FILTERED
                                        ▼
                                INSERT AiTraces {output, anchors, tokens, durationMs, user}  [UNIQUE arbitra 2 cliques]
                                        ▼
              ctx-copilot: texto + âncoras + aviso de IA + RÉGUA DE PERFORMANCE
              (latência · tokens · créditos · cached — o insumo da decisão §3.5)
```

---

## 4. Implementação

### 4.1 `srv/ai-service.cds` (NOVO, ~30 L)

```cds
using { mav.context as db } from '../db/schema';

/** GERAÇÃO sem efeito de estado (master §11.1). Escrita de AiTraces é interna. */
@path: '/ai'
@(requires: ['AI.Read'])
service AiAssistService {
  @readonly entity AiTraces as projection on db.AiTraces excluding { };  // auditoria da geração
  action explainFinding(finding : UUID) returns ExplainResult;
  type ExplainResult { content: LargeString; anchors: LargeString; cached: Boolean;
                       traceId: UUID; model: String(60); outcome: String(12);
                       durationMs: Integer; promptTokens: Integer; completionTokens: Integer; }
}
```

### 4.2 Handler (`srv/ai-service.js`, ~140 L)

Ordem fixa: achado existe (404 tipado) → `buildContext` → hash → SELECT cache (hit ⇒ retorno `cached:true` com os números persistidos) → `redact` → template do registry → **cronômetro** → `orchestrate({operation:'finding.explain', input, db: cds.tx(req), cds, tenant: req.tenant})` → `durationMs` medido → classificar content-filter → INSERT trace (catch UNIQUE ⇒ reler e devolver o do vencedor) → retorno com `durationMs`/tokens (a régua de performance do app — P12). `createdBy = req.user.id`.

### 4.3 Módulos novos de `srv/lib/ai/` (builder ~150 L, redactor ~90 L, registry ~50 L)

Contratos do §3.3; todos com dublês por injeção (padrão da casa) e zero I/O fora de `db.run` (builder) / nenhum (redactor puro, registry fs-load lazy).

### 4.4 xs-security + UI + OpenAPI

`xs-security.json`: scope `$XSAPPNAME.AI.Read` (description "AI generation — read-only copilot") + `scope-references` nos 3 role templates. Shell: **app novo `ctx-copilot`** pela receita das 5 superfícies do `new-app-guide.md` (molde estrutural: `ctx-admin`, o mais recente — gating por `user-scopes`, `Api.js` de service gateway, fragments); a rota de dados `/ai` entra no approuter/normalizador nas DUAS grafias, mesma mecânica das rotas `/main`, conferida em `check-urls`. OpenAPI conforme §3.3-7.

---

## 5. Testes

### 5.1 Cenários (bateria TC-IAC)

| # | Cenário | Tipo | Esperado |
|---|---|---|---|
| TC-IAC-1 | builder determinístico | unit | mesmo achado+evidência ⇒ MESMO objeto e MESMO hash em 2 execuções; chaves ordenadas |
| TC-IAC-2 | allowlist estrutural | unit | campo fora do catálogo no `normalized` NÃO aparece no contexto (allowlist, não blocklist) |
| TC-IAC-3 | teto de evidência | unit | >40 atributos ⇒ corte determinístico + `truncated: true` |
| TC-IAC-4 | redactor: corpus dos 6 campos | unit | valores-sentinela dos 6 campos `personalData` ⇒ **0 ocorrências** no contexto redigido; pseudônimo estável por (tenant, valor); tenants diferentes ⇒ pseudônimos diferentes |
| TC-IAC-5 | cache hit | unit (transporte dublado) | 2ª chamada: `cached: true`, **0 chamadas HTTP**, mesmo output |
| TC-IAC-6 | invalidação por evidência | unit | evento alterado ⇒ hash difere ⇒ 2ª chamada REAL |
| TC-IAC-7 | corrida de 2 cliques | unit | INSERT do perdedor cai na UNIQUE ⇒ relê ⇒ ambos os retornos idênticos, 1 trace |
| TC-IAC-8 | content-filter | unit | erro classificado ⇒ `ai_content_filtered` 422 + trace `FILTERED` sem output |
| TC-IAC-9 | teto herdado da IA-F0 | unit | `checkBudget` estourado ⇒ `ai_budget_exhausted` passa INTACTO (nenhum tratamento novo) |
| TC-IAC-10 | trace completo | unit | promptId/version/model/hash/maskingProfile/locale/tokens/usuário persistidos |
| TC-IAC-11 | escopo | integração | sem `AI.Read` ⇒ 403; com ⇒ 200; `MainService` NÃO expõe a action |
| TC-IAC-12 | prompt registry imutável | unit | id desconhecido ⇒ falha alta; conteúdo v1 com hash fixo asserido (editar v1 quebra o teste — a mudança legítima é v2) |
| TC-IAC-13 | locale como chave | unit | pt e en do mesmo achado ⇒ 2 traces, 2 chamadas, caches independentes |
| TC-IAC-14 | OpenAPI sync | estrutural | gerado == committado; skill `explainFinding` presente |
| TC-IAC-15 | UI verbos (shell, `ctx-copilot`) | runtime-test | clique invoca handler com dublê estrito; erro verbatim; badge cached; régua de performance renderiza durationMs/tokens/créditos |
| TC-IAC-16 | entrega ADITIVA no shell (P12) | estrutural (shell) | o diff da entrega contém SOMENTE `apps/ctx-copilot/` + as 5 superfícies de integração — nenhum app existente modificado |

**Mutações declaradas:** M-IAC-1 remover chamada do redactor ⇒ TC-IAC-4; M-IAC-2 hash não-canônico (sem ordenar chaves) ⇒ TC-IAC-1; M-IAC-3 remover catch da UNIQUE ⇒ TC-IAC-7; M-IAC-4 cache sem `locale` na chave ⇒ TC-IAC-13; M-IAC-5 action movida/duplicada no MainService ⇒ TC-IAC-11.

### 5.2 Cadeia de observação (DEV)

| # | Elo | Fonte de verdade |
|---|---|---|
| 1 | clique real no **`ctx-copilot`** (Work Zone do site novo `32e1644c…`) | explicação + aviso de IA + régua (latência/tokens/créditos) |
| 2 | log do srv | `[ai] operation=finding.explain model=… tokens=N` |
| 3 | **SQL bruto** | `SELECT PROMPTID, PROMPTVERSION, CONTEXTHASH, OUTCOME, LOCALE, DURATIONMS FROM <schema>.MAV_CONTEXT_AITRACES` → 1 linha OK |
| 4 | 2º clique | `cached: true` no payload; SEM log novo; `aiTokens` do mês inalterado (SQL do espelho) |
| 5 | extrato | linha `aiTokens` do mês subiu SÓ com a 1ª chamada (`getCreditStatement`) |
| 6 | 403 real | usuário sem `AI.Read` (se o 2º usuário de teste existir — senão nota na DT-CTX-WZ-403-SEM-PAPEL-01, mesma limitação) |

---

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Custo por explicação escala com uso | cache estrutural (r.6) + `max_tokens: 500` + teto do tenant + peso no crédito — e o extrato mostra o custo (ADMIN_CONSUMO) |
| R2 | Alucinação/qualidade | âncoras citando SÓ o que veio do contexto tipado; aviso fixo de conteúdo de IA; ficha técnica completa é IA-F2 (declarado) |
| R3 | Vazamento de dado pessoal no prompt | allowlist do catálogo (campo fora NUNCA entra) + pseudonimização dos `personalData` + masking do Orchestration — 3 camadas; TC-IAC-4 com corpus |
| R4 | Latência da geração (~2-8 s) | UX assíncrona (busy no painel, nunca bloqueio de tela); timeout da IA-F0 (60 s) herda |
| R5 | Role collection do consumer não herdar o scope novo | verificação explícita na ETAPA de runtime; correção = re-save da collection (ato de 1 min do operador), NUNCA unsubscribe |
| R6 | Contrato do content-filter não medido | ETAPA 0 do PROMPT mede com prompt-gatilho; até lá o handler trata como `ai_call_failed` genérico (fail-safe) |
| R7 | Prompt drift quebrar o cache | id+versão imutáveis (P4) + TC-IAC-12 (hash do v1 asserido) |

---

## 7. Checklist

- [ ] `grep -n "entity AiTraces" db/schema.cds` → entity + UNIQUE `[finding, promptId, promptVersion, contextHash, locale]`
- [ ] `grep -n "AiTraces" srv/lib/retention.js` → OWNED, janela `RETENTION_FINDINGS_DAYS`
- [ ] `grep -rn "INSERT.into.*AiTraces" srv/` → SÓ em `ai-service.js` (P1: escrita interna única)
- [ ] `grep -n "AI.Read" xs-security.json` → scope + 3 role templates
- [ ] `grep -n "finding.explain" srv/lib/ai/model-policy.js` → operação GENERATION
- [ ] guarda E call site: redactor definido + chamado no handler ANTES do orchestrate (arquivo:linha dos dois)
- [ ] `grep -rn "personalData" srv/lib/ai/redactor.js` → catálogo-driven (nunca lista própria)
- [ ] `ls docs/api/openapi/ai-assist.v1.json` + sync-lint verde
- [ ] shell: app `ctx-copilot` nas 5 superfícies (`check-apps` 9×5); rota `/ai` nas duas grafias; `check-urls`/`check-i18n`/`test-verbos-runtime` verdes
- [ ] entrega ADITIVA no shell: diff somente em `apps/ctx-copilot/` + 5 superfícies de integração (TC-IAC-16 / P12)
- [ ] suíte sem regressão vs baseline **61 (60 pass/1 skip)**; mutações M-IAC-1..5 mordem; cadeia §5.2 com outputs reais

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivos |
|---|---|---|
| 0 | Re-validação (greps + contrato do content-filter medido com prompt-gatilho + pacote de encerramento confere AiTraces) | leitura + probe |
| 1 | `AiTraces` + retenção + resolução do PENDENTE-CONSUMIDOR de Findings | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | `prompt-registry` + template v1 + operação no model-policy | `srv/lib/ai/`, `srv/ai/prompts/` |
| 3 | `context-builder` + `redactor` | `srv/lib/ai/` |
| 4 | `AiAssistService` (CDS+handler): cache, trace, content-filter, erros 5 lugares | `srv/ai-service.*`, `errors.js`, `_i18n/*`, contrato |
| 5 | xs-security `AI.Read` | `xs-security.json` |
| 6 | OpenAPI gerado+committado + sync-lint | `docs/api/openapi/`, `scripts/` |
| 7 | Bateria TC-IAC + mutações | `test/` |
| 8 | UI: app NOVO `ctx-copilot` (5 superfícies) + rota `/ai` + i18n + verbos | shell |
| 9 | Docs (07_IA_Copiloto + requests/ia.http + estado master/ROTEIRO) | `docs/` |
| 10 | Validação consolidada + deploy (2 MTAs) + cadeia §5.2 | execução |
| 11 | Sync de registries + arquivamento | registries + par |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell/app** | `mav-context-engine-shell` / **`ctx-copilot` (NOVO — foco único no copiloto de IA)** — diretriz do operador 2026-09-03 + padrão SAP/Joule (P11: assistente desacoplado; apps de negócio contribuem skills) |
| **Justificativa** | superfície de VALIDAÇÃO da IA (P12): mede latência/custo/cache no uso real antes da decisão de morada (§3.5); e é o lar natural das fases seguintes (narrativa IA-F2, consulta NL IA-F3) se a opção "app dedicado" vencer |
| **Serviços** | `GET /main/Findings` (+ `$expand` rule/matrix — leitura existente, papel Viewer) para o seletor; `POST /ai/explainFinding` (novo, `AI.Read`); projeção `@readonly` `AiTraces` para a visão de histórico |
| **Roles** | app visível a quem tem `AI.Read` (os 3 templates o carregam — §3.3-1); sem o scope: estado explicado, nunca "sessão expirada" |
| **App de referência** | `ctx-admin` (o mais recente: gating por `user-scopes`, `Api.js`, fragments, lazy) |

### 9.2 Escopo do app

Faz: lista de achados recentes (filtro por criticidade/regra; `odata-paging`), seleção → painel de explicação (action), **régua de performance por resposta** (latência ms · prompt/completion tokens · custo em créditos calculado `total/1000` · badge `cached` · modelo), aba/visão "Histórico de gerações" (`AiTraces` readonly — promptVersion, outcome, durationMs; o insumo agregado da decisão §3.5). **Fora de escopo:** chat multi-turno (IA-F2+), consulta NL (IA-F3), qualquer botão/painel de IA em outros apps (P12), navegação por intenção a partir de outros apps (entra na decisão §3.5, opção C).

### 9.3 UX (ASCII)

```
ctx-copilot ─ SplitApp
┌──────────────────────┬────────────────────────────────────────────────┐
│ Achados (recentes)   │  ⚠ AI-generated content — verify before acting │
│  ▸ [ALTA] regra X    │  Explicação do achado selecionado…             │
│    [MÉD.] regra Y    │  • âncoras: regra vX · evento · campos citados │
│    [ALTA] regra Z    │  ┌ régua ───────────────────────────────────┐  │
│  (filtro: critic.)   │  │ ⏱ 3.412 ms · 512 tok · 0.51 cr · cached │  │
│                      │  └──────────────────────────────────────────┘  │
│ [Histórico gerações] │  [Explicar]  [Explicar em EN/PT]               │
└──────────────────────┴────────────────────────────────────────────────┘
Estados: gerando (busy no painel) · content-filter (recusa explicada) ·
erro verbatim · sem AI.Read (estado explicado) · sem achados (vazio explicado)
```

### 9.4 Integração e verificação

Tudo por `AppUrl` (rota `/ai` nas duas grafias no approuter/normalizador — `check-urls`); i18n pt/en completos (`check-i18n`); `test-verbos-runtime` +2 verbos (explicar; re-explicar cached) com dublê estrito; 5 superfícies pela receita do `new-app-guide.md` (tile no bloco Operações, inbound `CtxCopilot-explain`); fluxo real nas DUAS superfícies (standalone + site novo `32e1644c…` — tile novo exige atualização do content channel + conferência da role collection, ato do operador já conhecido de 2026-09-03).
