# PROMPT — IA-F0: fundação de IA (cliente Orchestration, RG por tenant, destination, contador e teto)

**Ref:** [PLAN_CTX_IA_FUNDACAO.md](PLAN_CTX_IA_FUNDACAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência estrutural: `srv/connectors/cf-events.js` (guardas que falham alto, `_setHttp`, timeout explícito) e `srv/lib/extract/exporter.js:418` (`bumpCounter` — o molde do upsert com retry otimista); medições da fundação em [RUNBOOK_DEV_HANA_FREE](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §6 (virada da IA-F0, 2026-09-02).
**Pré-requisito:** F8a/F8b integradas (`bumpCounter` + peso `aiTokens` armado em `srv/lib/credit-weights.js:39`) e F1 (hooks de lifecycle em `mtx/sidecar/lib/lifecycle.js`) — verificados na ETAPA 0.
**Resultado:** um tenant que consome IA tem (1) linha rica em `AiConsumptionCounters` batendo com o `usage` real da chamada, (2) linha `aiTokens` no `getCreditStatement` com débito `units/1000` **sem nenhuma edição na F8b**, (3) resource group `ctx-<tenantId>` no AI Core, e (4) recusa tipada `ai_budget_exhausted` (429) quando `AI_MONTHLY_TOKEN_CAP` estoura — com `grep -rn "lib/ai" srv/connectors/ srv/worker/` → **0** (P5: caminho crítico não conhece IA).

**Criticidade:** CRÍTICO — persistência transacional (contador com retry otimista), hooks de lifecycle de assinatura e contrato entre serviços (AI API). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final fica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; as referências estruturais são `srv/connectors/cf-events.js` (cliente HTTP com guardas e `_setHttp`) e `srv/lib/extract/exporter.js:418` (`bumpCounter`).
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados; toda edição em arquivo existente é **inserção pura** (knob no registry, factories em `errors.js`, entrada no mapa de retenção, hook novo no lifecycle). O hook de RG roda dentro do `annotate` existente — falha NUNCA derruba assinatura (`mtx/sidecar/lib/lifecycle.js:68-74`).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-02; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — O contrato do AI Core/Orchestration NÃO é suposto: foi medido em 2026-09-02 (probe real, PLAN §0 P7) e a ETAPA 0 re-mede. Qualquer divergência de shape = **PARAR** (§10.2).
7. **Contrato de retorno de lib externa** — `@sap-cloud-sdk/http-client` delega ao axios sem mudar o default de erro nem de timeout:

   ```js
   // node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:323
   return axios_1.default.request(mergeRequestWithAxiosDefaults(request));
   // node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:343
   timeout: 0, // zero means no timeout
   ```

   Consequências que controlam fluxo nesta entrega: sucesso resolve com `{ status, data }`; **status ≥ 400 REJEITA** (validateStatus default do axios) com `err.response.{status,data}` — o corpo do erro do Orchestration vive em `err.response.data`, não no retorno; e **sem `timeout` explícito não há timeout nenhum** — todo request desta entrega passa `timeout: timeoutMs` (mesma regra de `cf-events.js:128-132`).
8. **Credencial nunca em disco nem em código** — clientid/clientsecret vivem SÓ na destination (`mav-ctx-aicore`) e, em probes, SÓ em env var da sessão. `grep -rn "clientsecret" srv/` deve permanecer 0 fora de `srv/lib/destinations.js`.
9. **P5 estrutural** — nenhum arquivo sob `srv/connectors/`, `srv/worker/` ou `srv/lib/classifier.js` pode ganhar `require` de `srv/lib/ai/*` (TC-IAF-10 vigia; violar quebra a premissa "nenhuma chamada LLM no caminho crítico").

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

O produto espera esta frente pelo nome: `srv/lib/credit-weights.js:20,39` armou o peso `aiTokens` com *"emissor só na IA-F0"*. A fundação externa está de pé e **medida** (2026-09-02): instância `mav-ctx-aicore` (plano `extended`) + key `mav-ctx-aicore-key`; `AI_API_URL = https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`; RG `default` `PROVISIONED`; **um deployment de `orchestration` já RUNNING no RG default** (nasce com o plano); `POST {deploymentUrl}/completion` com `gpt-4o-mini` → 200, `usage {prompt_tokens:16, completion_tokens:2, total_tokens:18}` espelhado em `module_results.llm.usage`; catálogo com 62 modelos.

Dois fatos de empacotamento que moldam a ETAPA 5 (medidos): o sidecar deploya de `gen/mtx/sidecar` (raiz de build própria — **não** enxerga `srv/lib/`) e **não tem nenhum código de destination hoje** (`grep -rn "destinations" mtx/sidecar/lib/*.js` → 0), mas TEM o binding `mav-ctx-destination` (`mta.yaml:124`). O padrão da casa para isso já existe: o sidecar mantém sua própria mini-lib para o seu lado do contrato (`mtx/sidecar/lib/platform.js`). O hook de RG segue esse padrão — mini-cliente autocontido no sidecar, best-effort; a **garantia** é o `ensureResourceGroup` na primeira chamada, no srv.

Adaptação de shape registrada (Contexto vale como decisão, executor não re-decide): a entity nova usa **chave composta** espelhando `ConsumptionCounters` (`db/schema.cds:885` — filosofia "métrica é linha") em vez do esboço `cuid + @assert.unique` do PLAN §2 — mesma unicidade, mesmo molde de upsert, zero coluna morta.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-02. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados na main

```bash
grep -n "aiTokens" srv/lib/credit-weights.js            # → :39 com weight 1, per: 1000, group: 'AI'
grep -n "function bumpCounter" srv/lib/extract/exporter.js   # → :418
grep -n "bumpCounter" srv/lib/extract/exporter.js | grep -c exports  # exportado (→ ≥0; conferir no module.exports :718+)
git log --oneline -1 -- srv/lib/credit-weights.js
git diff HEAD -- srv/lib/credit-weights.js srv/lib/extract/exporter.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Se o peso `aiTokens` não existir: **ABORTAR** — a premissa P4 do PLAN caiu.
- Working tree divergindo de HEAD nesses arquivos: prosseguir com warning + registrar `DT-GIT-PREREQ-IA-FUNDACAO` (Alta) na tabela de findings.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `grep -n "entity ConsumptionCounters" db/schema.cds` → `:885` (chave composta period+metric — o espelho da entity nova).
- [ ] `grep -c "AiConsumptionCounters" db/schema.cds srv/ -r` → **0** (símbolo novo).
- [ ] `ls srv/lib/ai/ 2>&1` → diretório **não existe** (nasce nesta entrega).
- [ ] `grep -n "async function resolveChannelDestination" srv/lib/destinations.js` → `:288`; `grep -n "_setLookup" srv/lib/destinations.js` → hook de teste existente (molde).
- [ ] `grep -n "Falha de anotação NUNCA derruba" mtx/sidecar/lib/lifecycle.js` → `:68`; `grep -n "upsertOnSubscribe" mtx/sidecar/lib/lifecycle.js` → `:89`; `grep -n "purgeSweep" mtx/sidecar/lib/lifecycle.js` → função existente (o pacote de encerramento).
- [ ] `grep -rn "destinations" mtx/sidecar/lib/*.js | wc -l` → **0** (confirma a decisão do mini-cliente autocontido); `grep -n "mav-ctx-destination" mta.yaml` → inclui a linha do sidecar (`:124` na medição).
- [ ] `grep -n "CREDIT_MONTHLY_CAP" srv/lib/tenant-settings-registry.js` → molde do knob; `grep -c "AI_MONTHLY_TOKEN_CAP" srv/ -r` → **0**.
- [ ] `grep -n "mav.context.ConsumptionCounters" srv/lib/retention.js` → `:122` (entrada `{ key: 'period', unit: 'months', env: 'RETENTION_COUNTERS_MONTHS', bulk: true }` — o molde); `grep -n "DEFAULT_COUNTERS_MONTHS" srv/lib/retention.js` → 24 (a janela que a entity nova herda, decisão do PLAN §2).
- [ ] `grep -n "destination_missing_property" srv/lib/errors.js docs/api/00_Contrato_de_Erro.md _i18n/messages.properties` → presente nos 3 (o caminho dos 5 lugares); `grep -rc "ai_budget_exhausted\|ai_call_failed" srv/ _i18n/ docs/api/` → **0**.
- [ ] `ls _i18n/` → `messages.properties`, `messages_en.properties`, `messages_pt.properties`.
- [ ] `grep -rn "AI_HTTP_TIMEOUT_MS\|AI_E2E" srv/ test/ docs/runtime/` → **0** (novos); `grep -n "CONNECTOR_HTTP_TIMEOUT_MS" docs/runtime/ENVIRONMENT_PARAMS.md` → molde do registro.
- [ ] Baseline da suíte: `npm test` → anotar contagens (baseline medido em 2026-09-02: **58 pass, 0 fail, 0 skip**). Regressão futura conta a partir DESTE número.

### 0.3 Fundação externa — re-medir o probe (runtime da ETAPA 0)

```bash
cf target   # org MAV-context-engine-cf-dev / space mav-context-engine-dev
cf service mav-ctx-aicore | grep status      # → create succeeded
cf service-key mav-ctx-aicore mav-ctx-aicore-key   # → existe; extrair credentials p/ env AICORE_KEY (nunca p/ arquivo)
```

Re-rodar o probe da virada (roteiro no runbook §6; script-base `probe-aicore.js` da sessão de 2026-09-02 — recriar se o scratchpad tiver morrido). Output esperado **concreto**:

- `GET /v2/admin/resourceGroups` → 200, `default:PROVISIONED` presente;
- `GET /v2/lm/scenarios` (header `AI-Resource-Group: default`) → ids incluem `orchestration`;
- `GET /v2/lm/deployments?scenarioId=orchestration` → ≥1 com `status: RUNNING` e `deploymentUrl` preenchido;
- `POST {deploymentUrl}/completion` com `orchestration_config.module_configurations = { llm_module_config: { model_name: 'gpt-4o-mini', model_params: {} }, templating_module_config: { template: [{role:'user',content:'Responda com uma única palavra: OK'}] } }` → **200** com `orchestration_result.choices[0].message.content` string e `orchestration_result.usage.{prompt_tokens,completion_tokens,total_tokens}` inteiros ≥ 0.

Qualquer um divergindo = **PARAR** (contrato externo mudou; atualizar PLAN P7 antes de codar).

**Após concluir:** documentar findings.

---

## ETAPA 1 — Entity `AiConsumptionCounters` + retenção (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`

### 1.1 Entity nova (inserir ao lado de `ConsumptionCounters`, `db/schema.cds:885`)

```cds
/**
 * Consumo de IA por tenant — a linha RICA (ADR-0011 r.4: contador próprio,
 * separado do consumo de plataforma). O espelho mensal para o CRÉDITO é a
 * linha `aiTokens` em ConsumptionCounters (peso já armado na F8b) — o
 * extrato não muda. Chave composta = unicidade de agregação (molde acima).
 */
entity AiConsumptionCounters {
  key period          : String(7);    // 'YYYY-MM' (UTC, como na F8a)
  key operation       : String(40);   // chave do registry de política (ex.: 'ai.ping')
  key model           : String(60);   // model_name EFETIVO da chamada
      operationGroup  : String(12) not null;  // GENERATION | INTERACTIVE (ADR-0011 r.4)
      calls           : Integer64 not null default 0;
      promptTokens    : Integer64 not null default 0;
      completionTokens: Integer64 not null default 0;
      totalTokens     : Integer64 not null default 0;
}
```

### 1.2 Retenção (decisão do PLAN §2: mesma classe e MESMA janela da `ConsumptionCounters`)

Em `srv/lib/retention.js`, inserir em `RETENTION_OWNED` ao lado da entrada `:122`:

```js
  // IA-F0 — mesma classe da ConsumptionCounters: histórico de consumo (insumo
  // de billing), não evidência. Compartilha deliberadamente a MESMA janela
  // (RETENTION_COUNTERS_MONTHS): os dois contadores envelhecem juntos.
  'mav.context.AiConsumptionCounters': {
    key: 'period',
    unit: 'months',
    env: 'RETENTION_COUNTERS_MONTHS',
    bulk: true,
  },
```

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile db/ --to sql | grep -c "MAV_CONTEXT_AICONSUMPTIONCOUNTERS"` → ≥1
- [ ] `grep -n "AiConsumptionCounters" srv/lib/retention.js` → 1 entrada em `RETENTION_OWNED`

**Runtime:**

- [ ] Comando: `node test/lib/test-retention-coverage.js`
  Output esperado: TC-RET-1a verde ("toda entidade do CSN está em exatamente UM dos mapas") — a entity nova coberta; exit 0.

**Após concluir:** documentar findings.

---

## ETAPA 2 — Destination `mav-ctx-aicore` (Complexidade: Baixa — runtime real)

**Arquivos:** nenhum código; ato de ambiente + registro na ETAPA 7.

Criar a destination **na subaccount do provider** (mesma da `mav-ctx-destination`), com os valores da service key (`cf service-key mav-ctx-aicore mav-ctx-aicore-key`):

| Property | Valor |
|---|---|
| Name | `mav-ctx-aicore` |
| Type / ProxyType | `HTTP` / `Internet` |
| URL | `serviceurls.AI_API_URL` da key |
| Authentication | `OAuth2ClientCredentials` |
| Client ID / Secret | `clientid` / `clientsecret` da key |
| Token Service URL | `url` da key + `/oauth/token` |
| Token Service URL Type | `Dedicated` |

Caminho preferido: API do Destination Service com as credenciais da instância `mav-ctx-destination` (POST `/destination-configuration/v1/subaccountDestinations`) — padrão já provado no repo; cockpit é o fallback. **Armadilha conhecida a evitar** (pitfalls §4.16, medida na F4d): URL e Token Service URL de **landscapes diferentes** produzem 200 com resposta vazia — aqui ambos saem da MESMA key, conferir por leitura antes de gravar.

### Validação da Etapa 2

**Estática:** n/a — não há arquivo de código nesta etapa.

**Runtime:**

- [ ] Comando (no droplet do `mav-ctx-srv`, padrão do runbook — o srv tem o binding):
  `node -e "require('/home/vcap/app/srv/lib/destinations').resolveChannelDestination('mav-ctx-aicore').then(d=>console.log(d.url, !!d.authTokens))"`
  Output esperado: a URL do AI API impressa + `true` (token OAuth resolvido pelo SDK).

**Após concluir:** documentar findings.

---

## ETAPA 3 — `model-policy.js` + `orchestration.js` (Complexidade: Média)

**Arquivos:** `srv/lib/ai/model-policy.js` (NOVO), `srv/lib/ai/orchestration.js` (NOVO)

### 3.1 Registry de política (fechado — trocar modelo é editar AQUI, nunca call site)

```js
'use strict';
/**
 * Política de modelo POR OPERAÇÃO (ADR-0011 r.1) — a orchestration_config é
 * montada EXCLUSIVAMENTE daqui; call site nunca nomeia modelo (TC-IAF-3).
 * `group` decide o regime de recusa do teto (ADR-0011 r.4).
 */
const POLICY = Object.freeze({
  'ai.ping': Object.freeze({
    model_name: 'gpt-4o-mini',            // o mais barato do catálogo medido (62 modelos, 2026-09-02)
    model_params: Object.freeze({ max_tokens: 16 }),
    group: 'INTERACTIVE',
  }),
});
function policyOf(operation) { return POLICY[operation] || null; }
module.exports = { POLICY, policyOf };
```

### 3.2 Cliente (molde estrutural: `cf-events.js` — guardas altas, `_setHttp`, timeout explícito)

Contrato (PLAN §4.1): `orchestrate({ tenant, operation, input, logger }) → { content, usage: {promptTokens, completionTokens, totalTokens}, model }`. Passos obrigatórios, nesta ordem:

1. `policyOf(operation)` — desconhecida → `throw asError(aiCallFailed(operation, 'operação fora do registry de política'))` **sem chamada HTTP**.
2. Gate de teto (função da ETAPA 4; injetável para teste): estourado → `throw asError(aiBudgetExhausted(group, cap, used))` **sem chamada HTTP**.
3. `resolveChannelDestination('mav-ctx-aicore')` — ponto único (ADR-0023).
4. Deployment: `GET /v2/lm/deployments?scenarioId=orchestration&$top=1` com header `AI-Resource-Group: default` (decisão do PLAN §3.3-2: RG default por decisão explícita, sem ramo de fallback) → primeiro com `status==='RUNNING'`; nenhum → `aiCallFailed`. Cachear `{deploymentUrl, expiraEm}` em módulo com TTL 60 s (molde do cache de destination).
5. `POST {deploymentUrl}/completion` com o shape medido (ETAPA 0.3), `timeout: timeoutMs` SEMPRE (Diretiva 7; default `AI_HTTP_TIMEOUT_MS` env, 60000).
6. Extrair `content` de `orchestration_result.choices[0].message.content` e `usage` de `orchestration_result.usage`; shape ausente → `aiCallFailed` com o corpo truncado (nunca `undefined` silencioso).
7. `metering.record(...)` (ETAPA 4) no FECHO, em `try/catch` que só loga (`logger.warn`) — falha de contador não derruba a chamada.
8. `ensureResourceGroup(tenant)` best-effort ANTES do passo 5 na primeira chamada do processo por tenant (cache de tenants vistos em módulo) — ETAPA 5 define a função.

Erro HTTP (axios rejeita em ≥400 — Diretiva 7): capturar, extrair `err.response.status` + `err.response.data` truncado em 300 chars → `aiCallFailed(operation, detalhe)`. `_setHttp(fn)` idêntico ao de `cf-events.js:90-95`.

### Validação da Etapa 3

**Estática:**

- [ ] `node --check srv/lib/ai/model-policy.js srv/lib/ai/orchestration.js` → sem erro
- [ ] `grep -rn "model_name" srv/ --include=*.js | grep -v "lib/ai/model-policy" | wc -l` → **0** (r.1 executável)
- [ ] `grep -n "timeout:" srv/lib/ai/orchestration.js` → presente em TODO request

**Runtime:** coberto pela bateria da ETAPA 6 (TC-IAF-1/2/3) e pelo E2E da ETAPA 8 — n/a nesta etapa (o cliente ainda não tem contador/gate reais para exercitar).

**Após concluir:** documentar findings.

---

## ETAPA 4 — `metering.js` + teto + knob + erros (Complexidade: Média)

**Arquivos:** `srv/lib/ai/metering.js` (NOVO), `srv/lib/tenant-settings-registry.js`, `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

### 4.1 `metering.js`

- `record(db, cds, { period, operation, group, model, usage, logger })` — upsert na chave composta `(period, operation, model)` pelo molde EXATO de `bumpCounter` (`exporter.js:418-440`): SELECT.one → INSERT com catch de `isUniqueViolation` → UPDATE condicional `where({ ..., totalTokens: atual })` com `affectedRows(res)===1`, `attempts=5`; soma `calls+1` e os 3 contadores de token; grava `operationGroup` no INSERT.
- No mesmo `record`, o espelho mensal: `bumpCounter(db, cds, { period, metric: 'aiTokens', delta: usage.totalTokens, logger })` — importado de `srv/lib/extract/exporter.js` (já exportado, `:718+`).
- `usedThisMonth(db, cds, { period })` — `SELECT` com `sum(totalTokens)` via CQL (nunca SQL cru — lição L5) sobre `AiConsumptionCounters` `where({ period })`; retorno `Number` com default 0.

### 4.2 Knob (inserir ao lado de `CREDIT_MONTHLY_CAP` no `REGISTRY`)

```js
  // ── IA-F0: teto mensal de tokens de IA por tenant (ADR-0011 r.4) ─────────
  // 0 = sem teto (default deliberado: o teto de custo real do free tier é o
  // CRÉDITO — aiTokens tem peso — e o knob é a alçada ADICIONAL do cliente).
  AI_MONTHLY_TOKEN_CAP:         { type: 'int', min: 0, max: 100000000, default: 0, zeroDisables: true },
```

Gate (em `metering.js`, consumido pelo passo 2 da ETAPA 3): `cap = clampSetting('AI_MONTHLY_TOKEN_CAP', valorDoTenant)`; `cap > 0 && used >= cap` → estourado.

### 4.3 Erros — os 5 lugares no MESMO ato (lição F9/F15 da F4d; `test-error-contract-sync` vigia)

1. `srv/lib/errors.js`: factories no molde de `destinationMissingProperty` (`:524`):
   - `aiBudgetExhausted(group, cap, used)` → `buildError('ai_budget_exhausted', 429, { group, cap, used })`
   - `aiCallFailed(operation, detail)` → `buildError('ai_call_failed', 502, { operation, detail })`
2. `MESSAGES` (`errors.js:47`): as 2 chaves com texto em inglês (idioma canônico, ADR-0032).
3. `_i18n/messages.properties` + `_en` + `_pt`: as 2 chaves em cada bundle.
4. `module.exports` de `errors.js`: as 2 factories.
5. `docs/api/00_Contrato_de_Erro.md`: 2 linhas na tabela (código, HTTP, params, quando acontece).

### Validação da Etapa 4

**Estática:**

- [ ] `node --check srv/lib/ai/metering.js` → ok; `grep -n "sum(" srv/lib/ai/metering.js` → via CQL
- [ ] `grep -c "ai_budget_exhausted\|ai_call_failed" srv/lib/errors.js` → ≥4 (2 factories + 2 MESSAGES)
- [ ] `grep -c "ai_budget_exhausted" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties docs/api/00_Contrato_de_Erro.md` → 1 em cada
- [ ] `grep -n "AI_MONTHLY_TOKEN_CAP" srv/lib/tenant-settings-registry.js` → knob com min/max (a TC-CTX-11/L6 cobra clamp)

**Runtime:**

- [ ] Comando: `node test/lib/test-error-contract-sync.js && node test/lib/test-messages.js`
  Output esperado: ambos exit 0 com as chaves novas contadas (sem par faltando em nenhum dos 5 lugares).

**Após concluir:** documentar findings.

---

## ETAPA 5 — Resource group por tenant: ensure + hooks (Complexidade: Média)

**Arquivos:** `srv/lib/ai/resource-groups.js` (NOVO), `mtx/sidecar/lib/ai-rg.js` (NOVO), `mtx/sidecar/lib/lifecycle.js`

### 5.1 `srv/lib/ai/resource-groups.js` — a garantia (lado srv)

`ensureResourceGroup({ tenant, logger })`: id `ctx-<tenantId>`; `POST {AI_API}/v2/admin/resourceGroups` `{ resourceGroupId }` via a MESMA destination; **409/"já existe" = sucesso** (idempotente); qualquer outra falha loga warn e retorna `false` — nunca lança (best-effort: a chamada de IA do RG default não depende dele). Cache de tenants confirmados em módulo (Set) para não repetir o POST por processo. `_setHttp` próprio para a suíte.

### 5.2 `mtx/sidecar/lib/ai-rg.js` — o best-effort do subscribe (lado sidecar, autocontido)

Mini-cliente SEM SDK (padrão `platform.js`: o sidecar carrega sua própria mini-lib; raiz de build não enxerga `srv/`). ~40 linhas com `fetch` nativo:

1. Credenciais do binding `mav-ctx-destination` (`VCAP_SERVICES`) → token client-credentials do Destination Service;
2. `GET /destination-configuration/v1/destinations/mav-ctx-aicore` → `{ destinationConfiguration, authTokens[0].value }` (o serviço já resolve o OAuth da destination);
3. `POST {URL}/v2/admin/resourceGroups` com `{ resourceGroupId: 'ctx-'+tenant }`; 409 = sucesso; **timeout explícito** (`AbortSignal.timeout(15000)`);
4. Comentário de cabeçalho citando a fronteira de empacotamento (por que não reusa `srv/lib/ai/`) — a duplicação é decisão, não descuido.

### 5.3 Call sites no `lifecycle.js` (inserções puras)

- No hook de subscribe (`provisioning.after('UPDATE', 'tenant', ...)`, dentro do `annotate` existente ou de um `annotate` próprio logo após `:95`): `await annotate(() => aiRg.ensure(tenant, logger), 'ai-resource-group')` — falha loga e segue (Diretiva 2).
- No `purgeSweep`, dentro do `try` após `markPurged`: DELETE best-effort `DELETE /v2/admin/resourceGroups/ctx-<tid>` (função `remove` do mesmo `ai-rg.js`), com catch próprio que só loga — RG órfão não bloqueia purge (retry na varredura seguinte não se aplica: registrar warn e seguir; o marco de cota do ADR-0011 r.3 vive no runbook).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "ensureResourceGroup" srv/lib/ai/*.js` → definição + call site na `orchestration.js` (passo 8 da ETAPA 3)
- [ ] `grep -n "ai-rg" mtx/sidecar/lib/lifecycle.js` → 2 call sites (subscribe + purgeSweep) — guarda E call site (lição L8)
- [ ] `node --check mtx/sidecar/lib/ai-rg.js srv/lib/ai/resource-groups.js` → ok

**Runtime:** coberto por TC-IAF-8/9 (ETAPA 6) e pela cadeia da ETAPA 8 (RG real listado). n/a aqui — o caminho exige AI API real ou dublê, que a bateria traz.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bateria TC-IAF + mutações (Complexidade: Média)

**Arquivos:** `test/lib/test-ai-fundacao.js` (NOVO), `test/integration/test-ai-e2e.js` (NOVO)

### 6.1 `test/lib/test-ai-fundacao.js` — Node puro, autodescoberto pelo runner

Runner com **`async function it` + `await`** (a cicatriz do runner síncrono está documentada em `test/lib/test-licoes.js` — caso async em runner sync passa sem assertar) + anti-vacuidade (contagem esperada de casos). Casos TC-IAF-1..11 EXATAMENTE como a tabela do PLAN §5.1, com transporte dublado via `_setHttp` devolvendo o shape MEDIDO da ETAPA 0.3 e db dublado para o metering (molde dos stubs de `test-cf-events.js`). Pontos que o dublê TEM de emular: `orchestration_result.usage` com os 3 campos; erro axios com `err.response = { status, data }`.

### 6.2 `test/integration/test-ai-e2e.js` — TC-IAF-12, opt-in

Sem `AI_E2E=1` → imprimir `SKIP: E2E de IA exige AI_E2E=1 + destination real` e sair 0 (convenção de `test-cf-second-reader.js:60`). Com env: `orchestrate({ tenant: 't-e2e', operation: 'ai.ping' })` real → asserta `content` string não vazia, `usage.totalTokens` entre 1 e 100, e linha em `AiConsumptionCounters` (db real ou in-memory deployado — o que o harness de integração da casa oferecer).

### 6.3 Prova por mutação (reverter após cada; restauração conferida por hash)

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-IAF-1 | comentar o gate de teto (passo 2 da ETAPA 3) | TC-IAF-6 |
| M-IAF-2 | mover o gate para DEPOIS do `POST /completion` | TC-IAF-6 (contagem de chamadas HTTP ≠ 0) |
| M-IAF-3 | literal `model_name: 'gpt-4o'` plantado num call site fora do registry | TC-IAF-3 |
| M-IAF-4 | remover o try/catch do `metering.record` no fecho | TC-IAF-7 |
| M-IAF-5 | plantar `require('../lib/ai/orchestration')` em `srv/connectors/scan.js` | TC-IAF-10 |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-IAF-" test/lib/test-ai-fundacao.js` → ≥11; `grep -n "AI_E2E" test/integration/test-ai-e2e.js` → gate presente

**Runtime:**

- [ ] Comando: `node test/lib/test-ai-fundacao.js` → `11 passed, 0 failed`, exit 0
- [ ] Cada mutação M-IAF-x → exit 1 apontando o caso esperado; hash do arquivo idêntico após cada revert (`certutil -hashfile` / `sha1sum` antes/depois)
- [ ] `node test/integration/test-ai-e2e.js` (sem env) → linha SKIP, exit 0

**Após concluir:** documentar findings.

---

## ETAPA 7 — Registro de parâmetros e docs (Complexidade: Baixa)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/06_Credito_e_Consumo.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

1. `ENVIRONMENT_PARAMS.md`: registrar `AI_HTTP_TIMEOUT_MS` (default 60000, quem lê: `srv/lib/ai/orchestration.js`) e `AI_E2E` (gate de suíte opt-in) — molde das linhas do `CONNECTOR_HTTP_TIMEOUT_MS`.
2. `06_Credito_e_Consumo.md`: na tabela onde vive `CREDIT_MONTHLY_CAP`, linha do `AI_MONTHLY_TOKEN_CAP` (knob de tenant, grupo AI, 0=sem teto, recusa `ai_budget_exhausted` 429) + 1 parágrafo: o espelho `aiTokens` (linha em `ConsumptionCounters`, peso `1/1000` já armado) e a linha rica em `AiConsumptionCounters`.
3. Runbook §6 (seção da virada): apêndice curto de operação — destination `mav-ctx-aicore`, RG `ctx-<tenant>`, marco de cota (pedido de aumento no tenant nº 35, teto 50 — ADR-0011 r.3), diagnóstico (`ai_call_failed` ecoa corpo do Orchestration).
4. **Nenhum endpoint/action OData novo nasce nesta entrega** → doc de API + collection: n/a por declaração (PROMPT_GUIDE §6.3 não é acionado).

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "AI_HTTP_TIMEOUT_MS\|AI_E2E" docs/runtime/ENVIRONMENT_PARAMS.md` → 2 linhas
- [ ] `grep -n "AI_MONTHLY_TOKEN_CAP" docs/api/06_Credito_e_Consumo.md` → ≥1
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação/registro; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 8 — Validação consolidada + deploy + cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução.

### 8.1 Suítes e lints contra o baseline da ETAPA 0

- [ ] `npm test` → **sem regressão** vs baseline (58/0/0 + as suítes novas ⇒ esperado ≥59 pass, 0 fail); anotar contagens na tabela de findings
- [ ] `npm run lint` e `npm run lint:docs` → exit 0

### 8.2 Deploy (schema mudou — upgrade obrigatório; Protocolo bullet 7: não é parada)

Armadilhas conhecidas, TODAS já normativas: build por junção ASCII (`mbt` quebra com acento no caminho — pitfalls; usar `C:\mavctxbuild` + `mbt.exe` direto), **conferir `resources.tgz` no artefato** (guarda de pós-build — sem ele nenhuma coluna nova chega ao container), deploy rotaciona creds do PG? (não se aplica — HANA), upgrade dos tenants pelo caminho do runbook (t0 + assinantes; `cf logs mav-ctx-srv --recent` é o primeiro movimento em app deployado).

- [ ] `mbt build` + `cf deploy` → sucesso; upgrade dos tenants → sucesso
- [ ] `cf logs mav-ctx-srv --recent` → boot limpo, sem erro de modelo

### 8.3 Cadeia de observação (PLAN §5.2 — colar os 5 outputs REAIS na tabela de findings)

1. Disparar 1 chamada real `ai.ping` para um tenant de teste (script no droplet, molde do E2E) → log `[ai] operation=ai.ping model=gpt-4o-mini tokens=<n>`;
2. SQL bruto no container do tenant: `SELECT PERIOD, OPERATION, MODEL, TOTALTOKENS, CALLS FROM <schema>.MAV_CONTEXT_AICONSUMPTIONCOUNTERS` → 1 linha, `TOTALTOKENS ≥ 1`;
3. `SELECT VALUE FROM <schema>.MAV_CONTEXT_CONSUMPTIONCOUNTERS WHERE METRIC='aiTokens' AND PERIOD='<mês corrente>'` → mesmo total;
4. `getCreditStatement` OData → linha `{metric:'aiTokens', group:'AI', units:<total>}` com débito `units/1000`;
5. `GET {AI_API}/v2/admin/resourceGroups` → `ctx-<tenantId>` listado (criado pelo ensure na 1ª chamada; o hook de subscribe é validado por TC-IAF-9 + log do sidecar na próxima assinatura real — anotar qual dos dois call sites produziu o RG).

- [ ] Elo 4 falhou com 2-3 verdes = regressão na F8b → **PARAR** (finding crítico).

**Após concluir:** documentar findings.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.1 Dívidas resolvidas por este PROMPT

- [ ] Nenhuma DT pré-existente é fechada por esta entrega (conferir por grep `ai\|orchestration\|aicore` nos registries; achado divergente → tabela de findings + `/close-dt`).

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Se a execução criar DTs: nascer nos DOIS registries no mesmo ato (CONSOLIDADA em seção dedicada + linha na PENDENTES).

### 9.3 Estado nos docs vivos + arquivamento (somente com as 3 portas do DoD atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota `✅ EXECUTADO E VALIDADO EM RUNTIME` no PLAN + `Status: Executado`; atualizar a linha IA-F0 no master §11.6 e no ROTEIRO §5 (EXECUTADA + prova) e o parágrafo de estado do master.
- [ ] `mv docs/work/PROMPT_CTX_IA_FUNDACAO.md docs/work/done/` e `mv docs/work/PLAN_CTX_IA_FUNDACAO.md docs/work/done/`
- [ ] Links cruzados: `grep -rln "work/PROMPT_CTX_IA_FUNDACAO\|work/PLAN_CTX_IA_FUNDACAO" docs/ srv/ test/ | grep -v "/done/"` → trocar cada hit por `docs/work/done/...`
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0

### Validação da Etapa 9

- [ ] `ls docs/work/PROMPT_CTX_IA_FUNDACAO.md` → não existe; `ls docs/work/done/PROMPT_CTX_IA_FUNDACAO.md docs/work/done/PLAN_CTX_IA_FUNDACAO.md` → presentes
- [ ] Para cada DT nova: presente nos 2 registries; nenhuma tachadura
- [ ] `grep -rln "work/PROMPT_CTX_IA_FUNDACAO" docs/ | grep -v "/done/"` → 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + re-probe do AI Core (bloqueador) | Baixa | somente leitura |
| 1 | Entity `AiConsumptionCounters` + retenção | Baixa | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | Destination `mav-ctx-aicore` (ato de ambiente) | Baixa | — |
| 3 | `model-policy.js` + `orchestration.js` | Média | `srv/lib/ai/` |
| 4 | `metering.js` + teto + knob + erros (5 lugares) | Média | `srv/lib/ai/`, registry, `errors.js`, `_i18n/*`, contrato de erro |
| 5 | RG por tenant: ensure (srv) + mini-cliente (sidecar) + 2 call sites | Média | `srv/lib/ai/`, `mtx/sidecar/lib/` |
| 6 | Bateria TC-IAF-1..12 + 5 mutações | Média | `test/lib/`, `test/integration/` |
| 7 | Registro de parâmetros + docs | Baixa | `docs/runtime/`, `docs/api/`, runbook |
| 8 | Validação consolidada + deploy + cadeia de observação | Alta | somente execução |
| 9 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. A ETAPA 2 é independente de 1 e 3-5 (pode rodar em paralelo); 6 depende de 3-5; 8 depende de todas.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 3 | Info | O grep de validação "`model_name` fora de model-policy → 0" era insatisfazível como escrito: o cliente FORWARDA a chave por construção | Guarda inexecutável | TC-IAF-3 refinado para LITERAL (`model_name:\s*['"]`) fora do registry — M-IAF-3 prova que morde |
| F2 | 3 | Info | `orchestrate` ganhou `db`/`cds` obrigatórios (o PLAN §4.1 listava só tenant/operation/input/logger) — gate e metering precisam do container do tenant | Assinatura mais larga que o PLAN | Registrado; consumidor real (IA-F1) já recebe ambos no handler |
| F3 | 6 | Média | SDK não monta OAuth2ClientCredentials de destination artesanal ("Failed to build headers") — quem resolve token é o Destination Service | E2E falhava | E2E resolve o token e entrega `authTokens[]` no shape do serviço (medido) |
| F4 | 6 | Baixa | csrf-middleware do SDK: +1 roundtrip e 2 WARNs por POST (default `fetchCsrfToken: true`, `http-client.js:364`) | Latência/ruído por chamada | `{ fetchCsrfToken: false }` no ponto único `http()` |
| F5 | rev | **Alta** | `\|\| 0` na extração de usage: resposta com usage PARCIAL virava `totalTokens=0` silencioso — gate nunca sobe, espelho nunca soma, chamada paga faturada como zero | Billing e teto cegos | Guarda POR CAMPO (`Number.isFinite` nos 3) → `ai_call_failed`; achado da revisão adversarial |
| F6 | rev | Média | Árbitro do retry otimista era `totalTokens` — degenerava em lost update com delta 0 (o molde bumpCounter guarda o único campo somado; aqui são 4) | Contadores corrompidos sob corrida | Árbitro trocado para `calls` (monotônico em TODA escrita); TC-IAF-5 asserta o WHERE novo |
| F7 | rev | Média | `ensureResourceGroup` sem memo de falha e com o timeout da chamada inteira: admin plane pendurado custaria +60s em CADA chamada | Latência de usuário | Timeout próprio (5s) + cooldown de falha (60s) em `resource-groups.js` |
| F8 | rev | Média | TC-IAF-9 (perna sidecar) era VÁCUO: sem VCAP o fluxo retornava antes do fetch — o stub que lança nunca era invocado | Teste que não prova | VCAP falso no caso + contagem de invocações do fetch + perna sem-VCAP separada |
| F9 | rev | Média | `test-ai-e2e.js` saía 0 no SKIP — o runner contava PASS (contrato 0/42/FAIL violado) | SKIP disfarçado de PASS | `process.exit(42)`; suíte geral agora reporta `60 pass, 0 fail, 1 skip` |
| F10 | rev | Média | fakeDb do TC-IAF-6 ignorava o predicado `where({period})` — remover o filtro de período passaria verde | Mutação sem dente | Fake honra o predicado + TC-IAF-6b (mês anterior NÃO conta no teto) |
| F11 | 4/rev | Média | Coerência A×B: o 429 `ai_budget_exhausted` manda ajustar `AI_MONTHLY_TOKEN_CAP`, mas a única superfície de escrita (setTenantParameter, ADMIN_CONSUMO) recusaria a chave com 403 | Beco sem saída para o cliente | Knob ganhou `clientWritable: true` (alçada do cliente, mesma razão do CREDIT_MONTHLY_CAP); allowlist e docs sincronizadas nas 2 frentes |
| F12 | 6 | Info | O E2E real criou o RG `ctx-t-e2e` no AI Core (resíduo de teste legítimo — prova viva do caminho do ensure) | Resíduo no AI Core | Remoção pelo endpoint admin quando conveniente; anotado no runbook §6 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *nenhuma DT nova aberta pela execução até a ETAPA 7* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — persistência transacional (contadores), hooks de lifecycle, contrato entre serviços (AI API).

### Resumo de mudanças

- Entity nova `AiConsumptionCounters` (chave composta period+operation+model) no container do tenant + entrada de retenção.
- `srv/lib/ai/` novo: cliente Orchestration (destination `mav-ctx-aicore`, deployment RG default, `_setHttp`), registry de política (1 operação `ai.ping`), metering (linha rica + espelho `aiTokens` via `bumpCounter`), gate de teto (`AI_MONTHLY_TOKEN_CAP`).
- Hooks: `ensureResourceGroup` na 1ª chamada (srv) + best-effort no subscribe e DELETE no purge (sidecar, mini-cliente autocontido `ai-rg.js`).
- Erros novos `ai_budget_exhausted` (429) / `ai_call_failed` (502) nos 5 lugares.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_AICONSUMPTIONCOUNTERS` | 1 linha por (período, operação, modelo); `TOTALTOKENS` = soma dos `usage` reais | SQL bruto do elo 2 da ETAPA 8.3 |
| Linha de contador | `CONSUMPTIONCOUNTERS` metric=`aiTokens` | mesmo total da tabela rica | SQL do elo 3 |
| Extrato | `getCreditStatement` | linha `{metric:'aiTokens', group:'AI'}`, débito `units/1000` | OData do elo 4 |
| Resource group | `ctx-<tenantId>` | listado no AI API | `GET /v2/admin/resourceGroups` |
| Gate | `AI_MONTHLY_TOKEN_CAP` | 429 `ai_budget_exhausted` com `{group, cap, used}` e 0 chamadas HTTP | TC-IAF-6 + M-IAF-1/2 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap-cloud-sdk/http-client` | `executeHttpRequest(dest, cfg)` | resolve `{ status, data }`; **rejeita** em ≥400 com `err.response.{status,data}`; `timeout: 0` default = SEM timeout | `node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:323,343` |
| AI API (Orchestration) | `POST {deploymentUrl}/completion` | `orchestration_result.{choices[0].message.content, usage{prompt_tokens,completion_tokens,total_tokens}}` | medido 2026-09-02 (ETAPA 0.3 re-mede) |
| AI API (admin) | `POST /v2/admin/resourceGroups` | 2xx cria; **409 = já existe = sucesso** | ETAPA 0.3 / TC-IAF-8 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Chamada ok mas extrato sem linha AI | espelho `bumpCounter('aiTokens')` não chamado no fecho (`metering.js`) |
| Linha rica com contagem menor que o real sob carga | UPDATE condicional sem retry esgotado — conferir warn de concorrência (molde `exporter.js:438`) |
| Toda chamada `ai_call_failed` com deployment ausente | deployment do RG default parado (gerido pela SAP) — `GET /v2/lm/deployments` e runbook §6 |
| Assinatura nova sem RG e sem warn no sidecar | call site do hook não inserido (lição L8: guarda sem chamador é inerte) — TC-IAF-9 |
| 200 vazio ao resolver destination | landscape mismatch URL × tokenServiceURL (pitfalls §4.16) |

### Comandos de smoke profundo

```bash
# 1) chamada real + os 4 SELECTs/GETs da cadeia (ETAPA 8.3 — reusar os scripts do droplet)
# 2) teto: UPDATE TenantSettings AI_MONTHLY_TOKEN_CAP=1 no tenant de teste → ai.ping → esperar 429 ai_budget_exhausted
# 3) RG idempotente: repetir o POST do resourceGroup → 409 tratado como sucesso (log, sem erro)
```

### Cobertura runtime conhecida

- **Suíte default:** TC-IAF-1..11 (cliente, política, metering, teto, RG, P5 estrutural, extrato F8b intocado).
- **Opt-in / E2E:** `AI_E2E=1 node test/integration/test-ai-e2e.js` (cadeia real com destination).
- **Smoke manual obrigatório:** cadeia da ETAPA 8.3 no DEV (5 elos com output colado).
