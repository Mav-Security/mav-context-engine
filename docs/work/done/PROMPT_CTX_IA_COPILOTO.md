# PROMPT — IA-F1: copiloto embutido — `AiAssistService`, builder/redactor/traces e o app `ctx-copilot`

**Ref:** [PLAN_CTX_IA_COPILOTO.md](PLAN_CTX_IA_COPILOTO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referências estruturais: `srv/lib/ai/orchestration.js` (o cliente que esta frente CONSOME — contrato na Diretiva 7), `srv/lib/ai/model-policy.js` (registry que ganha a operação nova), `srv/service.cds` `@path: '/main'` (o precedente de path absoluto que `/ai` segue), shell `apps/ctx-admin/` (molde de app: `Api.js`, `user-scopes`, fragments) e `mav-context-engine-shell/docs/new-app-guide.md` (receita das 5 superfícies).
**Pré-requisito:** IA-F0 integrada (`srv/lib/ai/` completo, destination `mav-ctx-aicore` viva, knob/teto/metering) e shell com 8 apps — verificados na ETAPA 0.
**Resultado:** No DEV, usuário com `AI.Read` abre o app novo `ctx-copilot`, escolhe um achado e recebe a explicação gerada com aviso de IA e a **régua de performance** (durationMs · tokens · créditos · cached); o trace completo está em `AiTraces` (SQL bruto); o 2º clique devolve `cached: true` SEM chamada nova (log e `aiTokens` inalterados); os 6 campos `personalData` do catálogo não aparecem no prompt (corpus); `docs/api/openapi/ai-assist.v1.json` em sync com o CDS; suítes sem regressão vs baseline `61 (60 pass/1 skip)`.

**Criticidade:** CRÍTICO — serviço novo com autorização própria, escrita interna de trace (cache transacional por UNIQUE), mudança de `xs-security` e contrato com o AI API. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: `srv/lib/ai/orchestration.js` (guardas altas, `_setHttp`), `srv/lib/ai/metering.js` (upsert/catch UNIQUE), `srv/ai-service.*` segue o estilo de `srv/service.cds`/`.js`; shell: `apps/ctx-admin/`.
2. **Zero breaking changes** — Nada existente muda de contrato; toda edição em arquivo existente é inserção pura (operação no policy, erro nos 5 lugares, entrada de retenção, scope no xs-security, rotas `/ai` no approuter/normalizador). **A entrega no shell é ADITIVA** (P12): o diff contém somente `apps/ctx-copilot/` + as 5 superfícies de integração.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. Linhas citadas medidas em 2026-09-03; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Duas premissas SEM contrato medido no repo, ambas medidas na ETAPA 0 ANTES de codar: (a) o shape do erro de **content-filter** do Orchestration; (b) a geração de **OpenAPI** a partir do CDS (`cds compile --to openapi`). Divergência do plano = PARAR (§10.2) só se não houver o fallback já decidido no PLAN.
7. **Contrato de retorno de lib externa** — O fluxo desta entrega é controlado pelo contrato do cliente da IA-F0 (interno, mas é a fronteira):

   ```js
   // srv/lib/ai/orchestration.js — orchestrate({tenant, operation, input, db, cds, logger})
   //   resolve: { content: string, usage: {promptTokens, completionTokens, totalTokens}, model: string }
   //   rejeita: e.code === 'ai_budget_exhausted' (429, gate ANTES do HTTP)
   //            e.code === 'ai_call_failed'      (502, com detail truncado ~300 chars)
   ```

   O **content-filter chega DENTRO de `ai_call_failed`** (o cliente não o distingue — por decisão da IA-F0, r.5 é desta fase): o handler desta entrega CLASSIFICA pelo corpo, e o MARCADOR vem da medição da ETAPA 0.3, nunca de suposição. `crypto.createHmac`/`createHash` (node builtin) completam o fluxo — shape estável, sem medição.
8. **Credencial nunca em disco nem em código** (herdada da IA-F0) — probes com creds só via env.
9. **P5 estrutural** (herdada) — nenhum arquivo de `srv/connectors/`, `srv/worker/` ou `srv/lib/classifier.js` ganha `require` de `srv/lib/ai/*`; `TC-IAF-10` (suíte existente) segue vigiando e TEM de continuar verde.
10. **Escrita de `AiTraces` só no handler** (P1) — `INSERT.into('mav.context.AiTraces')` existe em UM arquivo: `srv/ai-service.js`. Qualquer outro ponto é defeito.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A IA-F0 entregou o canal (cliente Orchestration com gate/metering/RG, teto editável pela tela) e NENHUMA feature o consome — o registry de política tem só `ai.ping`. Esta entrega cria a primeira: **explicar achado**, com os componentes transversais que TODAS as fases de IA seguintes usam (Context Builder determinístico, Redactor catálogo-driven, Prompt Registry versionado, Trace-como-cache) e a superfície de validação dedicada `ctx-copilot`, instrumentada para a decisão de morada do PLAN §3.5. Decisões e contratos: PLAN §3–§4; UX: PLAN §9.

---

## ETAPA 0 — Re-validação de premissas + 2 medições (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (+ probes descartáveis no scratchpad).

PLAN e PROMPT redigidos em 2026-09-03. Execução >7 dias depois ⇒ re-validar TODOS os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

```bash
grep -n "async function orchestrate" srv/lib/ai/orchestration.js     # cliente da IA-F0
grep -n "'ai.ping'" srv/lib/ai/model-policy.js                        # registry com 1 operação
grep -n "AI_MONTHLY_TOKEN_CAP" srv/lib/tenant-settings-registry.js    # teto (clientWritable: true)
git log --oneline -1 -- srv/lib/ai/orchestration.js
git diff HEAD --stat -- srv/lib/ai/ | tail -1   # working tree suja é estado CONHECIDO (DT-GIT-PREREQ-ADMIN_CONSUMO) — warning, não parada
```

### 0.2 Ancoragem no alvo

- [ ] `grep -rc "AiTraces\|AiAssistService\|explainFinding\|AI.Read\|ai_content_filtered\|explain-finding" db/ srv/ xs-security.json` → **0 em todos** (símbolos novos)
- [ ] `grep -n "entity Findings" db/schema.cds` → `:539`; `grep -n "PENDENTE-CONSUMIDOR(IA-F\*)" db/schema.cds` → o comentário que a ETAPA 1 resolve
- [ ] `grep -c "personalData: true" srv/connectors/normalize.js` → **≥6**; `grep -n "rawEntries\|entradas CRUAS" srv/lib/rule-attributes.js` → o acesso do Redactor ao catálogo (anotar o nome REAL do export)
- [ ] `grep -n "RETENTION_FINDINGS_DAYS" srv/lib/tenant-settings-registry.js srv/lib/retention.js` → knob e mapa existentes
- [ ] `grep -n "@path: '/main'" srv/service.cds` → precedente do path absoluto; `grep -n "isUniqueViolation" srv/lib/errors.js` → arma do cache
- [ ] `grep -n "AiTraces" docs/work/PLAN_CTX_MASTER.md` → §4.1 (pacote de encerramento a lista) — **conferir se o pacote de encerramento do sidecar tem implementação de EXPORT** (`grep -rn "pacote\|encerramento\|export" mtx/sidecar/lib/lifecycle.js`): se for anotação-apenas, registrar FINDING (a inclusão de `AiTraces` no export é da frente que materializar o pacote — não desta) e seguir
- [ ] Shell: `ls ../mav-context-engine-shell/apps/ctx-admin/webapp/service/Api.js` → molde; `grep -c "ctxadmin\|ctx-admin" ../mav-context-engine-shell/approuter/xs-app.json` → 4 blocos (o padrão que `ctx-copilot` replica); `grep -rc "ctx-copilot\|ctxcopilot" ../mav-context-engine-shell/approuter/xs-app.json ../mav-context-engine-shell/mta.yaml` → **0**
- [ ] `grep -n "CONTEXT_MAX_ATTRIBUTES" srv/ docs/runtime/ENVIRONMENT_PARAMS.md -r` → **0** (env nova — a ETAPA 9 a registra; `test-env-registry` vigia)
- [ ] Baseline: `npm test` → anotar (referência 2026-09-03: **61 suítes: 60 pass, 0 fail, 1 skip**); shell `npm run lint` → exit 0

### 0.3 MEDIÇÃO A — shape do content-filter (Diretiva 6a)

Probe descartável no scratchpad (creds via env, molde do E2E da IA-F0): `orchestrate({operation:'ai.ping', input:'<prompt que dispara o filtro — ex.: pedido explícito de conteúdo vetado>'})` contra o DEV. Capturar o **erro completo** (`e.code`, `e.message` com o detail truncado) e ANOTAR NA TABELA DE FINDINGS o marcador textual estável (ex.: `content_filter`, `ResponsibleAIPolicyViolation` — o que o Orchestration REALMENTE devolver). Esse marcador vira a constante `CONTENT_FILTER_MARKERS` da ETAPA 4. Se o filtro NÃO disparar com 3 tentativas de gatilho, registrar finding e implementar a classificação com os marcadores documentados da SAP + fallback `ai_call_failed` genérico (fail-safe do PLAN R6).

### 0.4 MEDIÇÃO B — geração de OpenAPI (Diretiva 6b)

```bash
npx cds compile srv/ai-service.cds --to openapi 2>&1 | head -5   # roda com um CDS mínimo de teste no scratchpad
```

Anotar: funciona no cds 10 local? (fallback decidido no PLAN §3.3-7: geração programática `cds.compile.to.openapi` num script `scripts/gen-openapi.js` — que é o caminho preferido de qualquer forma, porque o lint de sync precisa dele).

**Runtime:** as medições 0.3/0.4 SÃO o runtime desta etapa — outputs verbatim na tabela de findings.

---

## ETAPA 1 — `AiTraces` + retenção + resolução do PENDENTE-CONSUMIDOR (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`

### 1.1 Entity (CDS integral no PLAN §2 — copiar de lá, com `durationMs`)

Inserir ao lado das entidades de IA (`AiConsumptionCounters`); UNIQUE `@assert.unique.cache: [finding, promptId, promptVersion, contextHash, locale]`.

### 1.2 Retenção

`RETENTION_OWNED` += `'mav.context.AiTraces': { key: 'createdAt', knob: 'RETENTION_FINDINGS_DAYS' }` (mesma janela dos Findings — molde da entrada de `Jobs:111-115`; conferir no arquivo se a forma é `knob:` ou `env:` e seguir a REAL).

### 1.3 Resolver o comentário `PENDENTE-CONSUMIDOR(IA-F*)` de `db/schema.cds:552-557`

Substituir o bloco de comentário por 2 linhas: a decisão (builder reconstitui de `Events.normalized` + `RuleVersions.definition`, imutáveis — PLAN_CTX_IA_COPILOTO §2) — o campo `evaluatedAttributes` NÃO nasce.

### Validação da Etapa 1

**Estática:** `npx cds compile db/ --to sql 2>&1 | grep -ci "AiTraces"` → ≥1; `grep -n "AiTraces" srv/lib/retention.js` → 1 entrada; `grep -c "PENDENTE-CONSUMIDOR(IA-F\*)" db/schema.cds` → **0**
**Runtime:** `node test/lib/test-retention-coverage.js` → verde (a entidade nova coberta), exit 0

**Após concluir:** documentar findings.

---

## ETAPA 2 — Prompt Registry + template v1 + operação no policy (Complexidade: Baixa)

**Arquivos:** `srv/lib/ai/prompt-registry.js` (NOVO), `srv/ai/prompts/explain-finding.v1.md` (NOVO), `srv/lib/ai/model-policy.js`

1. Template `explain-finding.v1.md`: seções `system`/`user` com placeholders nomeados (`{locale}`, `{context}`), EN canônico, instrução de responder em `{locale}`, exigência de citar SÓ o que está no contexto e de terminar com as âncoras usadas (formato JSON numa linha final `ANCHORS: [...]` — o handler a separa do corpo).
2. `prompt-registry.js`: `load(id, version)` — resolve `srv/ai/prompts/<id>.<version>.md` (fs lazy, cache em módulo), **recusa id/versão desconhecidos com falha alta**; exporta `render(tpl, valores)` simples (placeholders `{nome}`, sem eval).
3. `model-policy.js` += `'finding.explain': { model_name: 'gpt-4o-mini', model_params: { max_tokens: 500 }, group: 'GENERATION' }` (inserção pura).

### Validação da Etapa 2

**Estática:** `node --check` nos 2 novos; `grep -n "finding.explain" srv/lib/ai/model-policy.js` → 1; `node -e "const r=require('./srv/lib/ai/prompt-registry');const t=r.load('explain-finding','v1');console.log(t.length>200)"` → `true`; id desconhecido lança (one-liner)
**Runtime:** coberto por TC-IAC-12 (ETAPA 7) — n/a aqui (lib pura recém-criada, a bateria chega em 2 etapas).

**Após concluir:** documentar findings.

---

## ETAPA 3 — Context Builder + Redactor (Complexidade: Média)

**Arquivos:** `srv/lib/ai/context-builder.js` (NOVO), `srv/lib/ai/redactor.js` (NOVO)

### 3.1 `context-builder.js` (contrato no PLAN §3.3-2)

`buildContext(db, cds, { findingId })` → lê `Findings` (+rule/matrix por associação), `Events.normalized` do evento, `RuleVersions` da versão; monta o objeto canônico `{finding, rule, matrix, event, history}` com: **allowlist** = só chaves presentes no catálogo do conector (`normalize.js` — usar o export real anotado na ETAPA 0.2), ordem alfabética, teto `CONTEXT_MAX_ATTRIBUTES` (env, default 40, corte determinístico + `truncated: true`), `history` = contagem de findings da mesma regra nos últimos 30 dias (CQL COUNT). `canonical(obj)` (chaves ordenadas recursivamente) + `contextHash = sha256(canonical)`. Achado inexistente ⇒ `null` (o handler converte em 404 tipado).

### 3.2 `redactor.js` (contrato no PLAN §3.3-3)

`redact(context, { tenant })` → percorre `context.event`; para cada chave cujo catálogo diga `personalData: true`: valor → `<chave>_<hmac10>` com `createHmac('sha256', 'ai-redactor::'+tenant)`. Puro, sem I/O; devolve `{ context, maskingProfile: 'catalog-v1' }`. **O hash de cache é calculado ANTES da redação** (mesma evidência ⇒ mesmo cache, independente do salt) — deixar isso em comentário no call site.

### Validação da Etapa 3

**Estática:** `node --check` nos 2; `grep -n "personalData" srv/lib/ai/redactor.js` → catálogo-driven (nenhuma lista própria de campos)
**Runtime:** coberto por TC-IAC-1..4 (ETAPA 7); n/a aqui pela mesma razão da ETAPA 2.

**Após concluir:** documentar findings.

---

## ETAPA 4 — `AiAssistService` + erros (Complexidade: Alta)

**Arquivos:** `srv/ai-service.cds` (NOVO), `srv/ai-service.js` (NOVO), `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

1. CDS: copiar do PLAN §4.1 (com `durationMs`/tokens no `ExplainResult`); `@path: '/ai'`, `@(requires: ['AI.Read'])` no serviço.
2. Handler (ordem FIXA do PLAN §4.2): 404 tipado → `buildContext` → `contextHash` → SELECT cache `(finding, promptId, promptVersion, contextHash, locale)` — hit ⇒ retorno com números persistidos e `cached: true` → `redact` → `render` do template → cronômetro → `orchestrate({operation:'finding.explain', input, db: cds.tx(req), cds, tenant: req.tenant, logger: LOG})` → `durationMs` → **classificar content-filter** (marcadores da ETAPA 0.3 sobre `e.message` de `ai_call_failed`) ⇒ `ai_content_filtered` + trace `outcome:'FILTERED'` sem output → separar `ANCHORS:` do corpo → INSERT trace (catch `isUniqueViolation` ⇒ reler e devolver o do vencedor, `cached: true`) → retorno. `createdBy = req.user.id`; `locale` = o resolvido do request (mesmo helper do produto — ETAPA 0 anota qual é: `grep -n "resolveLocale" srv/lib/i18n-content.js`).
3. Erro novo `ai_content_filtered` (422) nos **5 lugares no mesmo ato**: factory + MESSAGES + 3 bundles + tabela do contrato (família da fundação de IA). `ai_budget_exhausted` passa INTACTO (nenhum tratamento novo — TC-IAC-9).

### Validação da Etapa 4

**Estática:** `npx cds compile srv/ --to json > /dev/null` → exit 0; `grep -c "INSERT.into.*AiTraces" srv/ -r` → **1** (Diretiva 10); `grep -c "ai_content_filtered" srv/lib/errors.js` → ≥2; 1 em cada bundle + contrato
**Runtime:** `node test/lib/test-error-contract-sync.js && node test/lib/test-messages.js` → ambos exit 0

**Após concluir:** documentar findings.

---

## ETAPA 5 — xs-security: `AI.Read` (Complexidade: Baixa)

**Arquivos:** `xs-security.json`

Scope `$XSAPPNAME.AI.Read` (description "AI generation — read-only copilot (IA-F1)") + `scope-references` nos **3 role templates existentes** (PLAN §3.3-1). NADA de role template novo.

### Validação da Etapa 5

**Estática:** `node -e "const x=require('./xs-security.json');const s=x.scopes.some(s=>s.name.includes('AI.Read'));const t=x['role-templates'].filter(r=>(r['scope-references']||[]).some(x=>x.includes('AI.Read'))).length;console.log(s, t)"` → `true 3`
**Runtime:** a herança da role collection do consumer é verificada na ETAPA 10 (pós-deploy — PLAN R5); n/a aqui.

**Após concluir:** documentar findings.

---

## ETAPA 6 — OpenAPI de skills + lint de sync (Complexidade: Baixa)

**Arquivos:** `scripts/gen-openapi.js` (NOVO), `docs/api/openapi/ai-assist.v1.json` (NOVO), `package.json` (script), lint

1. `gen-openapi.js`: gera o OpenAPI do `AiAssistService` pelo caminho MEDIDO na ETAPA 0.4; grava em `docs/api/openapi/ai-assist.v1.json` (determinístico — chaves ordenadas se preciso).
2. `package.json`: `"gen:openapi": "node scripts/gen-openapi.js"`; acoplar a verificação de sync ao lint existente (regenera em tmp e compara byte a byte — molde do `gen:index`/lint:docs; seguir a mecânica REAL do repo, anotada por leitura).

### Validação da Etapa 6

**Estática:** `ls docs/api/openapi/ai-assist.v1.json`; `grep -c "explainFinding" docs/api/openapi/ai-assist.v1.json` → ≥1
**Runtime:** `npm run gen:openapi && git diff --stat -- docs/api/openapi/ 2>/dev/null | tail -1` → sem alteração após regenerar (sync); rodar o lint que passou a cobrir o sync → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 7 — Bateria TC-IAC (backend) + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-copiloto.js` (NOVO), `test/integration/test-ai-surface.js` (NOVO)

Materializar TC-IAC-1..14 do PLAN §5.1 (IDs nos nomes). Unitários em Node puro (runner ASYNC com anti-vacuidade — a cicatriz documentada em `test-licoes.js`); dublês por injeção (`orchestration._setHttp` para o transporte; db falso no molde de `test-ai-fundacao.js`; catálogo REAL para o corpus do redactor). Integração (`cds.test` + sqlite, molde `test-admin-surface.js` com stub por require.cache quando precisar): TC-IAC-11 (403 sem `AI.Read`/200 com; action AUSENTE do `/main`).

Prova por mutação (reverter após cada; restauração conferida por **hash** — working tree suja):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-IAC-1 | comentar a chamada do `redact` no handler | TC-IAC-4 |
| M-IAC-2 | `canonical` sem ordenar chaves | TC-IAC-1 |
| M-IAC-3 | remover o catch de UNIQUE do INSERT do trace | TC-IAC-7 |
| M-IAC-4 | tirar `locale` da chave do SELECT de cache | TC-IAC-13 |
| M-IAC-5 | duplicar a action no `MainService` | TC-IAC-11 |

### Validação da Etapa 7

**Estática:** `grep -c "TC-IAC-" test/lib/test-ia-copiloto.js test/integration/test-ai-surface.js` → soma ≥ 14
**Runtime:** as duas suítes → verde com contagens; cada M-IAC-x → exit ≠ 0 apontando o caso; hashes idênticos após revert

**Após concluir:** documentar findings.

---

## ETAPA 8 — App `ctx-copilot` no shell (Complexidade: Alta)

**Arquivos:** `mav-context-engine-shell/apps/ctx-copilot/**` (NOVO) + `approuter/xs-app.json`, `approuter/url-normalizer.js`, `mta.yaml`, `workzone/cdm.json`, `apps/ctx-launchpad/**`, `tools/test-verbos-runtime.js`

Receita das 5 superfícies do `new-app-guide.md`; molde estrutural `ctx-admin`. Conteúdo (PLAN §9.2/9.3): SplitApp — lista de achados recentes (`/main/Findings` + expand, filtro por criticidade, `odata-paging`), painel de explicação (`POST /ai/explainFinding`), **régua de performance** (durationMs · promptTokens+completionTokens · créditos `total/1000` · badge cached · modelo), visão "Histórico" (`/ai/AiTraces` readonly), aviso fixo de IA, estados (gerando/filtered/erro verbatim/sem escopo/vazio). Rotas `/ai` no approuter+normalizador nas DUAS grafias (mesma mecânica de `/main`). Inbound `CtxCopilot-explain`; tile no bloco Operações. i18n pt/en; +2 verbos no `test-verbos-runtime` (explicar; re-explicar cached) com dublê estrito e **prova por mutação de 1 guarda de UI**. Builds `dist/`.

### Validação da Etapa 8

**Estática:** `grep -c "ctx-copilot\|ctxcopilot" approuter/xs-app.json` → 4 blocos (8 linhas); `check-apps` 9×5; **TC-IAC-16**: `git status --porcelain ../mav-context-engine-shell | grep " apps/"` lista SOMENTE `apps/ctx-copilot/` (+ launchpad/shared se a receita os exigir — anotar cada arquivo fora do app novo com a razão de superfície)
**Runtime:** `npm run lint` do shell → exit 0 (todas as ferramentas); build do app → `dist/` ok

**Após concluir:** documentar findings.

---

## ETAPA 9 — Docs + registro de parâmetros (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md` (NOVO), `docs/api/requests/ia.http` (NOVO), `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md` + `docs/work/PLAN_CTX_MASTER.md` (estado)

1. `07_IA_Copiloto.md`: o serviço `/ai`, a action (payload/retorno com a régua), erros (`ai_content_filtered` + herdados), o cache (semântica do `cached`), o trace, o escopo `AI.Read`, link do OpenAPI.
2. `ia.http`: explicar (200) · repetir (cached) · sem escopo (403) · achado inexistente (404).
3. `ENVIRONMENT_PARAMS.md`: `CONTEXT_MAX_ATTRIBUTES` (default 40, consumidor `context-builder.js`) — `test-env-registry` verde.
4. Estado nas linhas IA-F1 do ROTEIRO §5 e master §11.6 (padrão das frentes).

### Validação da Etapa 9

**Estática:** greps dos 4 itens; `npm run gen:index && npm run lint:docs` → exit 0; `node test/lib/test-env-registry.js` → exit 0
**Runtime:** n/a (only static) — documentação/registro.

**Após concluir:** documentar findings.

---

## ETAPA 10 — Validação consolidada + deploy + cadeia (Complexidade: Alta)

**Arquivos:** somente execução.

1. Backend: `npm test` sem regressão vs baseline da ETAPA 0 (+2 suítes novas); `npm run lint`/`lint:docs` → 0. Shell: `npm run lint` → 0.
2. **Builds/deploys** (armadilhas TODAS conhecidas): junção SÓ via PowerShell (`New-Item -ItemType Junction`; Git Bash cria junção relativa); `mbt.exe` copiado para caminho ASCII (a junção não basta — `os.Executable` resolve o real); guard pelo `ID:` do mta.yaml ANTES de cada build (`mav-context-engine` ×  `mav-ctx-shell` — ambos citam `mav-ctx-srv`); conferir `resources.tgz` (guarda + extração em 2 camadas se preciso); `cf deploy` dos 2 MTAs (upgrade de frota é hook).
3. **Runtime da role collection** (PLAN R5): após o deploy, token do usuário de teste → decodificar scopes (`node` sobre o JWT) → contém `AI.Read`? Se NÃO: re-save da role collection no cockpit é ato do operador ⇒ registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o passo exato e NÃO arquivar.
4. **Cadeia §5.2 do PLAN** (outputs verbatim na tabela de findings): clique real no `ctx-copilot` (standalone; Work Zone exige tile novo no content channel — se o re-import for indisponível na sessão, DT pendente com os passos, como em 2026-09-03) → log `[ai] operation=finding.explain` → SQL de `AiTraces` (com `DURATIONMS`) → 2º clique `cached: true` sem log novo e `aiTokens` inalterado → extrato refletindo SÓ a 1ª chamada → probe do content-filter no caminho DE PRODUTO (o gatilho da ETAPA 0.3 via action) ⇒ `ai_content_filtered` + trace FILTERED.
5. Restaurar/limpar qualquer dado de teste criado (traces de gatilho podem FICAR — são material real da régua de performance da decisão §3.5).

**Runtime (obrigatória):** os itens acima SÃO o bloco; contagens e outputs verbatim na tabela de findings.

---

## ETAPA 11 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano.

1. DTs novas da execução (se houver) → nascem nos DOIS registries no mesmo ato; DT pré-existente resolvida → `/close-dt`.
2. Com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa: nota `✅ EXECUTADO E VALIDADO EM RUNTIME` no PLAN + `Status: Executado`; estado no master §11.6/ROTEIRO §5 (IA-F1 EXECUTADA, prova resumida); `mv` do par para `done/`; links cruzados (`grep -rln "work/PROMPT_CTX_IA_COPILOTO\|work/PLAN_CTX_IA_COPILOTO" docs/ srv/ test/ | grep -v done`) corrigidos; `npm run gen:index` + `lint:docs` → 0.
3. DoD parcial ⇒ nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.` e o par FICA.

### Validação da Etapa 11

- [ ] Par em `done/` (ou nota parcial com gatilho); 0 links quebrados; registries sem tachadura; `lint:docs` exit 0

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + medições (content-filter; OpenAPI) — bloqueador | Baixa | leitura + probes |
| 1 | `AiTraces` + retenção + PENDENTE-CONSUMIDOR resolvido | Baixa | `db/`, `srv/lib/retention.js` |
| 2 | Prompt Registry + template v1 + operação no policy | Baixa | `srv/lib/ai/`, `srv/ai/prompts/` |
| 3 | Context Builder + Redactor | Média | `srv/lib/ai/` |
| 4 | `AiAssistService` + `ai_content_filtered` (5 lugares) | Alta | `srv/ai-service.*`, `errors.js`, `_i18n/`, contrato |
| 5 | xs-security `AI.Read` (3 templates) | Baixa | `xs-security.json` |
| 6 | OpenAPI + gen + lint de sync | Baixa | `scripts/`, `docs/api/openapi/` |
| 7 | Bateria TC-IAC-1..14 + mutações M-IAC-1..5 | Alta | `test/` |
| 8 | App `ctx-copilot` (5 superfícies, régua, verbos) | Alta | shell |
| 9 | Docs 07 + `ia.http` + `CONTEXT_MAX_ATTRIBUTES` + estado | Baixa | `docs/` |
| 10 | Consolidada + deploy 2 MTAs + cadeia + scope check | Alta | execução |
| 11 | Sync de registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. (2↔3 independentes entre si; 8 depende de 4-5 e pode correr em paralelo a 6-7 — zonas de arquivo disjuntas, backend × shell; mutações NUNCA em paralelo com outra edição.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.1 | Info | Working tree LIMPA — o operador commitou as ondas anteriores (`4e0b418`) | `DT-GIT-PREREQ-ADMIN_CONSUMO` resolvida; `git` volta a ser fonte de verdade | Registrada na ETAPA 11 |
| F2 | 0.2 | Média | O catálogo tem **10** campos `personalData` (o PLAN dizia 6) e o export real é `catalogFields()` | Corpus do redactor maior que o previsto | Bateria usa o catálogo real, sem número fixo |
| F3 | 0.3 | **Alta** | **O content filter é OPT-IN**: sem `filtering_module_config` NÃO existe filtro — o provedor responde 200 e o modelo apenas recusa educadamente, indistinguível de resposta boa | ADR-0011 r.5 seria letra morta | Filtro declarado por operação no `model-policy`; marcadores do bloqueio (`Filtering Module`, `blocked content`) medidos com o corpo real |
| F4 | 0.4 | Info | `cds.compile.to.openapi` não existe no runtime; `@sap/cds` local não publica bin `cds`; `.bin/cds` é shell script; `npx.cmd` falha no Windows | Geração do contrato quebrada de 3 formas | `gen-openapi.js` resolve o entry JS do cds-dk dinamicamente |
| F5 | 4/6 | **Alta** | A projeção ingênua de `AiTraces` **expunha `/Findings`** pelo serviço de IA (medido no OpenAPI gerado) | Segunda porta de leitura de achados, sob outro escopo | Associação trocada por `findingId` cru + `excluding` |
| F6 | 3/7 | Média | O teto `CONTEXT_MAX_ATTRIBUTES` (40) é do MESMO tamanho do catálogo: nunca cortava | Guarda inerte, teste vácuo | `maxAttributes` injetável; TC-IAC-3 prova o mecanismo |
| F7 | 4/7 | **Alta** | `req.reject` desfaz a transação e levava junto o trace do bloqueio — erro e registro eram mutuamente exclusivos (ADR-0011 r.5 exige os dois) | Bloqueio sem rastro | FILTERED virou desfecho no RESULTADO (`outcome`+`code`+`message`), precedente das sondas do produto |
| F8 | 7 | Média | Dublê de HTTP roteava por substring: a URL do completion CONTÉM "deployments" | Falso defeito ("resposta sem o shape esperado") | Caminho mais específico primeiro; comentado no dublê |
| F9 | rev | **CRÍTICA** | `myScopes()` não devolvia `AI.Read` — **o copiloto nasceria inerte em produção** (backend liberando, UI escondendo) | Feature invisível ao cliente | `AI.Read` em `PAPEIS_DO_PRODUTO` + nota normativa |
| F10 | rev | **CRÍTICA** | Cache só aceitava hit `OK`: com a linha FILTERED ocupando a chave única, cada clique PAGAVA uma geração, colidia na UNIQUE e devolvia a recusa velha como `cached: true` — descartando o texto novo e mentindo na régua | Custo repetido + achado inexplicável + medição falsa | Cache serve QUALQUER desfecho persistido (TC-IAC-17) |
| F11 | rev | **CRÍTICA** | `contextHash` embutia `history.sameRuleFindings` calculado com o relógio: achado novo da regra E a passagem do tempo invalidavam o cache de todos os achados dela | Cache nunca acertaria em tenant ativo | Frequência virou FAIXA + janela ancorada no DIA + `COUNT` no banco (TC-IAC-18) |
| F12 | rev | **CRÍTICA** | Redactor cobria só `event.attributes`: `rule.name/description/definition` e `matrix.name` iam CRUS — e o `value` da definição pode ter e-mail, anulando a pseudonimização por correlação | Dado pessoal ao provedor de LLM | Redação profunda por padrão (e-mail/IP/UUID) nos ramos de texto livre (TC-IAC-19) |
| F13 | rev | **Alta** | Tokens de chamada REPROVADA (filtro de saída) nunca chegavam ao metering | Teto e extrato cegos ao caminho que mais se repete quando algo falha | `usageDeErro()` + `metering.record` no catch (TC-IAC-21) |
| F14 | rev | **Alta** | `finish_reason` nunca lido: resposta cortada no teto virava cache eterno indistinguível de completa | Texto truncado servido como bom | Classificado e devolvido (`truncated`), com WARN (TC-IAC-20) |
| F15 | rev | Média | `separarAncoras` deixava a linha de protocolo no texto quando o JSON não casava | Lixo na tela | Linha sai sempre; menção no meio não corta (TC-IAC-22) |
| F16 | rev | **Alta** | `actorGuid`/`targetGuid`/`targetName` não eram `personalData` — o GUID estável da pessoa ia cru enquanto o `actorId` ia pseudonimizado | Correlação anulava a pseudonimização | 3 campos marcados no catálogo (13 no total) |
| F17 | rev | Média | App lia `finding_ID` do histórico; a projeção publica `findingId` (e o dublê reproduzia o nome errado) | Coluna vazia na tela, teste verde | Repassado ao executor do shell |
| F18 | rev | Info | **Falso positivo do filtro REFUTADO por medição**: severidade 0 passa com texto típico de auditoria ("brute force attack", "credential stuffing", "blocked") | — | Perfil estrito mantido, agora com evidência |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-AI-TX-ABERTA-01 | rev | A transação do banco fica aberta durante a geração inteira (2-8 s): N cliques simultâneos ocupam N conexões do pool do tenant. Gatilho: primeiro tenant com uso concorrente real do copiloto, ou a IA-F2 (que gera em lote) | Média | Correção certa é gerar FORA da tx e abrir uma curta só para o trace — mexe no fluxo inteiro do handler e merece medição de pool antes |
| DT-CTX-AI-LEITURA-SEM-TETO-01 | rev | A aba Histórico do `ctx-copilot` pagina até 20×1000 traces trazendo o `output` (LargeString) inteiro. Gatilho: primeiro tenant com centenas de gerações | Média | `$select` sem `output` + teto de páginas; a tela agregada da decisão §3.5 não precisa do texto |
| DT-CTX-AI-OPENAPI-META-01 | rev | O contrato publicado tem título/descrição de fábrica do compilador e `version` vazia — é o artefato que a IA-F7 vai consumir | Baixa | Anotações `@title`/`@Core.Description` no CDS + versão; cosmético hoje, contratual quando houver canal |
| DT-CTX-AI-OUTCOME-FAILED-01 | rev | `outcome: 'FAILED'` está no contrato mas nenhum caminho o grava: falha de geração não deixa trace, e a régua perde as chamadas que falharam | Baixa | Ou passa a gravar, ou sai do contrato — decidir com dado de uso |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — serviço novo com autorização, cache transacional por UNIQUE, xs-security, contrato com AI API.

### Resumo de mudanças

- `AiTraces` (trace = cache, UNIQUE finding+prompt+hash+locale, `durationMs`) + retenção na janela dos Findings.
- `AiAssistService` (`/ai`, `AI.Read`): `explainFinding` — builder determinístico (allowlist do catálogo, teto `CONTEXT_MAX_ATTRIBUTES`) → redactor (HMAC por tenant nos `personalData`) → template `explain-finding.v1` → `orchestrate('finding.explain')` → classificação de content-filter → trace.
- `AI.Read` nos 3 role templates; app novo `ctx-copilot` (lista de achados + explicação + régua de performance + histórico); OpenAPI `ai-assist.v1.json` com lint de sync.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_AITRACES` | 1 linha por geração; `OUTCOME` OK/FILTERED; `DURATIONMS` > 0 | SQL do elo 3 da cadeia |
| Cache | UNIQUE (finding, promptId, promptVersion, contextHash, locale) | 2º clique: `cached: true`, SEM log `[ai]` novo, `aiTokens` inalterado | elos 4-5 da cadeia |
| Redação | prompt enviado ao Orchestration | 0 valores de campos `personalData` | TC-IAC-4 (corpus) + trace `maskingProfile` |
| Scope | `AI.Read` no token do usuário | action 200 com / 403 sem; ausente do `/main` | decodificar JWT + TC-IAC-11 |
| OpenAPI | `ai-assist.v1.json` | regeneração idêntica byte a byte | `npm run gen:openapi` + diff |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `srv/lib/ai/orchestration.js` (IA-F0) | `orchestrate({...})` | `{content, usage{3 ints}, model}`; rejeita `ai_budget_exhausted`/`ai_call_failed` | arquivo + bateria TC-IAF |
| Orchestration (content-filter) | erro dentro de `ai_call_failed` | **marcador medido na ETAPA 0.3** (registrado na tabela de findings) | probe 0.3; TC-IAC-8 |
| geração OpenAPI | `cds compile --to openapi` OU programática | **medida na ETAPA 0.4** | probe 0.4; ETAPA 6 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Toda 2ª chamada gera de novo (custo dobrado) | `canonical` não-determinístico (M-IAC-2) ou `locale` fora da chave (M-IAC-4) |
| Valor de usuário/host aparecendo na explicação | redactor não chamado (M-IAC-1) ou campo `personalData` novo no catálogo sem flag |
| 403 para usuário legítimo pós-deploy | role collection do consumer não herdou `AI.Read` — re-save no cockpit (PLAN R5), nunca unsubscribe |
| Content-filter virando erro genérico | marcador da ETAPA 0.3 mudou — re-medir e atualizar `CONTENT_FILTER_MARKERS` |
| Dois traces para o mesmo clique duplo | catch de UNIQUE removido (M-IAC-3) |

### Comandos de smoke profundo

```bash
# 1) cadeia completa: PLAN §5.2 elos 1-6 (scripts do droplet, molde probe-onda.js da sessão 2026-09-02)
# 2) cache sob repetição: 3 cliques seguidos → 1 linha em AiTraces, 1 log [ai], aiTokens +1×N
# 3) corpus de redação ao vivo: achado com userName real → trace.output sem o valor cru
```

### Cobertura runtime conhecida

- **Suíte default:** TC-IAC-1..14 (builder, redactor, cache, corrida, filtro, escopo, registry, OpenAPI).
- **Opt-in / E2E:** cadeia da ETAPA 10 no DEV (inclui o gatilho de content-filter no caminho de produto).
- **Smoke manual obrigatório:** clique real nas DUAS superfícies + régua de performance visível (o insumo da decisão §3.5 do PLAN).
