# PROMPT — F1: SaaS multitenant via cds-mtxs (subscribe, unsubscribe e primeiro deploy)

**Ref:** [`PLAN_CTX_SAAS_MTXS.md`](PLAN_CTX_SAAS_MTXS.md) (fonte da verdade — este PROMPT executa, não re-decide); [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §4.1/§2.1; ADR-0014; F0 executada ([`PLAN_CTX_FUNDACAO.md`](PLAN_CTX_FUNDACAO.md)).
**Pré-requisito:** F0 arquivada em `done/` (verificar na ETAPA 0 por presença + baseline; repo com git desde 2026-08-06 — commits são do operador).
**Resultado:** produto deployado em `us10-001` (3 módulos + 4 serviços managed); assinatura da consumer `new-customer-consumer-subaccount` cria o container do tenant e grava `Tenants ACTIVE` sem toque humano; credencial do container A não autentica no B; unsubscribe marca `INACTIVE` sem deletar, e o expurgo pós-grace deleta via mtxs e grava `PURGED`; upgrade de frota executado e medido.

**Categoria §PROMPT_GUIDE 5.5: CRÍTICO** (isolamento de tenant + máquina de estados de ciclo de vida) — seção ATALHO DE VALIDAÇÃO PROFUNDA mantida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Artefatos gerados pelo próprio toolchain (`cds add multitenancy --for production`) prevalecem sobre escrita manual; hooks seguem o estilo de handler CAP do repo (`srv/service.js`).
2. **Zero breaking changes** — Perfis `[development]`/`[test]` continuam sqlite single-tenant (a suíte 0/42 da F0 não pode regredir); os 4 docs fundadores intocáveis.
3. **Leitura antes de escrita** — Ler todo arquivo gerado pelo `cds add` antes de ajustar. Linhas citadas medidas em 2026-08-07.
4. **Validação de premissas externas** — Ambiente P1 (cf target, instância HANA ativa, consumer), `mbt`, e as **assinaturas reais dos eventos do mtxs instalado** verificadas na ETAPA 0 antes de qualquer escrita.
5. **Findings** — Registrar divergências ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Handlers de `cds.xt.SaasProvisioningService` e a API de deleção de tenant são usados **conforme o source instalado** (ETAPA 0.3); divergência do PLAN §4.3 vira finding antes de workaround.
7. **Contrato de retorno de lib externa** — O fluxo do unsubscribe depende do contrato dos handlers do `@sap/cds-mtxs` (o override que **não** chama a deleção default). O trecho real do source instalado (`node_modules/@sap/cds-mtxs/…`) é **colado na execução da ETAPA 0.3** — bloqueador: sem o trecho conferido, as ETAPAs 3+ não iniciam.
8. **(Específica)** Nenhum código de tenancy manual: container por tenant é sempre do sidecar/Service Manager (ADR-0014); o produto só anota (`Tenants`) e agenda (`purge-sweep`).
9. **(Específica)** O modelo de tenant **não pode conter** entidade de plataforma: validação por CSN em toda etapa que tocar modelo (`npx cds compile db --to json | grep -c '"Tenants"'` → 0).

## Contexto

F0 deixou o repo em cds 10.0.5 com mtxs/hana instalados e não ativados; o ambiente P1 está provisionado e logado. Esta execução liga a multitenancy pelo caminho padrão, modela a plataforma, implementa o ciclo de vida com grace e prova tudo em runtime real. Justificativas: PLAN §1–§3.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

### 0.1 Pré-requisito integrado

- [ ] `ls docs/work/done/PLAN_CTX_FUNDACAO.md docs/work/done/PROMPT_CTX_FUNDACAO.md` — F0 arquivada.
- [ ] `git log --oneline -1` — repo versionado (commit do operador existe); `git status --short` sem surpresas destrutivas.

### 0.2 Ambiente P1

- [ ] `cf target` → API `us10-001`, org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev` (sessão do operador).
- [ ] `cf services` → instância `mav-context-engine-hana-free` presente e **última operação `succeeded`** (religada).
- [ ] `mbt --version` disponível (ausente → instalar toolchain é permitido e registrado como finding).
- [ ] Consumer P1 existe (confirmada pelo operador; tenant `85ff9c61-55c3-4ce7-9ba3-adc5fa77aff7`).

### 0.3 Contrato do mtxs instalado (Diretivas 6/7 — bloqueador)

- [ ] `ls node_modules/@sap/cds-mtxs/` e localizar o `SaasProvisioningService` (`grep -rn "SaasProvisioningService" node_modules/@sap/cds-mtxs/srv/ | head`); **colar aqui** o trecho (≤10 linhas) dos handlers de subscribe/unsubscribe e da API de deleção de tenant, com caminho:linhas.
- [ ] Confirmar que o padrão do PLAN §4.3 (`after UPDATE tenant` / `on DELETE tenant` sem `next()`) corresponde ao source; divergência → ajustar o desenho do hook AQUI (registrando finding) antes de codar.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — Modelo da plataforma + libs (Complexidade: Média)

**Arquivos:** `db-platform/schema.cds` (NOVO — fora de `db/` para não entrar no modelo de tenant; se o caminho divergir do PLAN §2, registrar finding de ajuste), `srv/lib/tenant-identifiers.js`, `srv/lib/tenant-settings-registry.js`, `test/lib/test-tenant-identifiers.js`, `test/lib/test-settings-registry.js`.

1.1 Modelar `Tenants`/`TenantSettings`/`ProvisioningLog` (campos do PLAN §2, namespace `mav.context.platform`).
1.2 `deriveTenantIdentifiers(zid)` → `{ storagePrefix: 't_'+sha256(zid).slice(0,16) }` — função única, sem dependências.
1.3 Registry fechado de settings (`PURGE_GRACE_DAYS` default 30, validação de tipo/faixa; limites do tier FREE).
1.4 Units correspondentes (contrato 0/42, rodam com node puro).

### Validação da Etapa 1

**Estática:**
- [x] `grep -c "entity Tenants\|entity TenantSettings\|entity ProvisioningLog" db-platform/schema.cds` → 3 ✓
- [x] `npx cds compile db-platform` → exit 0 · `npx cds compile db --to json | grep -c '"Tenants"'` → **0** ✓ (Diretiva 9; re-conferido após a ETAPA 2)
- [x] `node --check` nos 2 libs novos → exit 0

**Runtime:**
- [x] `npm test` → `test-tenant-identifiers` e `test-settings-registry` PASS; suíte da F0 sem regressão (sumário final da ETAPA 3: 6 pass / 0 fail / 0 skip)

---

## ETAPA 2 — Ativar multitenancy + XSUAA + SaaS Registry (Complexidade: Média)

**Arquivos:** `package.json`, `mta.yaml`, `xs-security.json` (NOVO), `mtx/sidecar/*` (gerado).

2.1 `cds add multitenancy --for production` — revisar TODO artefato gerado antes de aceitar (Diretiva 3); manter dev/test sqlite (Diretiva 2).
2.2 `xs-security.json` conforme PLAN §4.4 (3 role-templates + callbacks SaaS; `grep -c "AI\."` → 0).
2.3 `mta.yaml` conforme PLAN §4.2: módulo `mav-context-engine-mtx` + resources managed `-xsuaa`/`-saas-registry`/`-service-manager`; `srv` requer xsuaa + URL do sidecar; `appUrls` do saas-registry apontando o sidecar.
2.4 Registro de parâmetros: knobs/env novos documentados (registro de parâmetros do repo — criar seção se não existir).

### Validação da Etapa 2

**Estática:**
- [x] `grep -n "multitenancy" package.json` → 1 hit em `[production]` ✓ · JSON válido ✓
- [x] `grep -c "mav-context-engine-mtx\|saas-registry\|service-manager" mta.yaml` → módulo + resources presentes ✓ (nomes managed do gerador mantidos — finding F2)
- [x] `npx cds compile srv` → exit 0 (implícito no `cds build --production` verde)

**Runtime:**
- [x] `cds build --production` → gera `gen/srv`, `gen/mtx/sidecar`, **`gen/db-platform`** (3 tabelas `mav_context_platform_*`) e `gen/db` (fonte de tenant do sidecar, **sem módulo no mta** — findings F1/F3/F16); pacote do sidecar validado por NOMES de arquivo (F16 — a versão anterior desta validação, por conteúdo, era inerte): `tar -tzf resources.tgz | grep -c 'platform'` → **0** e contém `mav.context.Items.hdbtable` + `MainService.Items.hdbview`

---

## ETAPA 3 — Hooks de ciclo de vida + purge-sweep (Complexidade: Alta)

**Arquivos:** `srv/provisioning.js`, `srv/lib/purge-sweep.js`, `test/integration/test-provisioning-hooks.js`.

3.1 Hook de subscribe (padrão conferido na 0.3): upsert `Tenants` (`ONBOARDING`→`ACTIVE`), defaults de `TenantSettings`, `ProvisioningLog` idempotente por passo.
3.2 **Override do unsubscribe (guarda crítica)**: `INACTIVE` + `unsubscribedAt` + pacote de encerramento (JSON: linha `Tenants` + settings) — **sem** chamar a deleção default.
3.3 `purge-sweep`: boot + 6 h; `INACTIVE` com grace vencida → deleção do tenant **via API do mtxs** → confirmar → `PURGED` + log. (`setInterval` documentado; migração para a fila única = DT residual.)
3.4 Teste local dos hooks com `cds.test` (provisioning mockado onde o sidecar não roda local) — SKIP 42 com motivo claro se pré-condição faltar.

**Prova por mutação (guarda crítica §6.7):**

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M1 | Comentar o override do DELETE (deixar o default do mtxs) | TC-CTX-8p — container deletado imediatamente no unsubscribe |
| M2 | Comentar o call site da deleção no `purge-sweep` | TC-CTX-8p — `INACTIVE` vencida nunca vira `PURGED` |

### Validação da Etapa 3

> **Finding F5 — realocação:** os serviços mtxs são in-process no SIDECAR; os hooks e o
> sweep vivem em `mtx/sidecar/` (server.js + lib/), não em `srv/provisioning.js`.

**Estática:**
- [x] Guarda E call site (colados):
  - guarda `mtx/sidecar/lib/lifecycle.js:104` → `provisioning.prepend((srv) => srv.on('DELETE', 'tenant', graceHold));`
  - call site `mtx/sidecar/lib/lifecycle.js:119` → `await deployment.tx({ user }, (tx) => tx.unsubscribe(r.tenantId));`
- [x] `node --check` em platform.js/lifecycle.js/server.js → exit 0; Diretiva 9 re-verificada (leak plataforma→tenant = 0)
- [x] Build empacota os hooks: `gen/mtx/sidecar/server.js` + `gen/mtx/sidecar/lib/{platform,lifecycle}.js` presentes após `cds build --production`

**Prova por mutação (executada e revertida):**
- [x] M1 (prepend comentado) → FAIL `M1: override registrado à frente do default e SEM deleção de container` ✓
- [x] M2 (call site comentado) → FAIL `M2: sweep purga vencida via DeploymentService e poupa dentro da grace` ✓
- [x] Pós-reversão: suíte verde de novo

**Runtime:**
- [x] `npm test` → **6 pass / 0 fail / 0 skip**, incluindo `test/integration/test-provisioning-hooks.js` que sobe o SIDECAR REAL (sqlite): override é o 1º handler da cadeia real; unsubscribe via serviço real mantém o container (grace); sweep deleta container real só com grace vencida (`getTenants()` antes/depois)

---

## ETAPA 4 — Build + primeiro deploy (Complexidade: Média)

**Arquivos:** somente execução (`mbt build` → `cf deploy` no ambiente P1; login é do operador — Diretiva do papel).

### Validação da Etapa 4

**Runtime (obrigatória):**
- [x] `mbt build` → `mta_archives/mav-context-engine_1.0.0.mtar` gerado (após F10: lock do sidecar)
- [x] `cf deploy` → exit 0 em **duas fases** (finding F11: 1ª tentativa parou em entitlements `hana`/hdi-shared e `saas-registry`/application ausentes; operador adicionou; `cf deploy -i 5188ef38… -a retry` completou). Sumário do retry: `-hdi` e `-registry` criados; apps `db-platform-deployer` (task `deploy` executada), `mtx` (hook `upgrade-all` executado) e `srv` staged/started
- [x] `cf services` → `-auth`, `-db`, `-hdi`, `-registry` **todos `create succeeded`** (+ `mav-context-engine-hana-free` intocada, sem bind — como projetado)
- [x] `cf apps` → `srv` e `mtx` `running` (deployer `stopped` = app-task, correto); provas de vida: `GET /main/` no srv → **401** (XSUAA ativa), `GET /-/cds/saas-provisioning/tenant` no mtx → **401**
- [x] Logs do mtx no boot REAL: `"hooks de ciclo de vida registrados (grace de unsubscribe ativa)"` + `"purge-sweep agendado: boot+90000ms, depois a cada 21600000ms"` — server.js custom rodou e `platform-db` conectou no container do provider
- [x] Logs do deployer: `6 files to deploy … Deployment to container 3F5DDDEE825D4C5A83E1B0021087D95F done` — tabelas da plataforma no ar

---

## ETAPA 5 — Assinatura real + TC-CTX-1/2 (Complexidade: Média)

**Arquivos:** somente execução + cockpit (ato do operador: assinar na consumer).

5.1 Operador assina o app na consumer P1 (Instances and Subscriptions → o app → Create).
5.2 Verificar cadeia §5.2 do PLAN elo a elo, **colando os outputs** (cockpit Subscribed; instância de container nova em `cf services`; `SELECT` bruto em `Tenants`/`ProvisioningLog` via credencial do container do provider; request OData com JWT pós-role-collection).
5.3 TC-CTX-2: repetir/forçar callback → idempotência provada.

### Validação da Etapa 5

**Runtime (obrigatória):** os SELECTs do objetivo 1.3-2 do PLAN com outputs reais; **zero ação do provider** entre o clique e o `ACTIVE`.

**Executada em 2026-08-07 — cadeia completa colada:**
- [x] Cockpit consumer: assinatura **Subscribed** (ato do operador); logs do mtxs: `creating HDI container for tenant 90ea880a…` → `successfully deployed` → `subscribed tenant`
- [x] `Tenants` (SELECT bruto via `cf ssh`+hdb): `{tenantId: 90ea880a-45db-4c36-a2c9-59634e2e9715, subdomain: customer-consumer-subaccount, plan: FREE, storagePrefix: t_77ca324bd394ef32, status: ACTIVE}` — prefixo com paridade local provada
- [x] `ProvisioningLog`: `container-deployed` + `subscription-received`, **1 linha cada após 3 disparos do callback** (TC-CTX-2: idempotência provada com repetição real via PUT `internal-user`)
- [x] TC-CTX-1 fim-a-fim: `GET /main/Items` com JWT `client_credentials` da **zona da consumer** → **HTTP 200** `{"@odata.context":"$metadata#Items","value":[]}` — XSUAA multi-tenant → service-manager → container DO TENANT
- [x] Ressalva F14: o `ACTIVE` do primeiro clique exigiu re-disparo (a anotação original falhou no pool multitenant); do fix em diante o fluxo é zero-toque — **re-provar com o 2º tenant na ETAPA 6**
- Observação: JWT de USUÁRIO via role collection fica para quando um serviço exigir role (`@requires` nasce na F2; login IAS via browser chega com a UI na F7) — o smoke de tenancy não depende disso.

---

## ETAPA 6 — Segundo tenant + TC-CTX-4 (Complexidade: Média)

6.1 Assinar um 2º tenant de teste (subaccount adicional do global account, ato do operador — ou o próprio provider como consumer, registrando qual).
6.2 Service keys dos 2 containers de tenant → `hdbsql` com credencial de A contra o schema/endereço de B → **falha de autenticação/autorização** (colar o erro); A contra A → sucesso.

### Validação da Etapa 6

**Runtime (obrigatória):** o par sucesso/falha colado — a prova é credencial, não filtro. TC-CTX-4 nasce aqui → **registrar no relatório o disparo do gatilho da DT-CTX-OPS-CI-01** (ativação do CI = ato do operador antes da F2).

**Executada em 2026-08-07:**
- [x] 6.1 — 2º tenant: **o próprio subaccount provider como consumer** (registrado): tenant B `bb8e6a70-14b6-41ce-acb9-e3808073b6a0`, subdomain `mav-context-engine-dev`. **Zero-toque provado** (re-prova pós-F14): linha `ACTIVE` com `storagePrefix t_7e7c8d0e13d74f4f` sem intervenção, fluxo assíncrono natural (`subscription-received` 18:28:26 → `container-deployed` 18:28:42)
- [x] 6.2 — credenciais dos 2 containers via API do Service Manager (bindings do runtime reutilizados), cruzamento executado no droplet (par colado):
  - `A→A ok: [{"n":0}]` · `B→B ok: [{"n":0}]`
  - `A→B recusado: insufficient privilege (guid FAC87B64…)` · `B→A recusado: insufficient privilege (guid 084157E7…)`
  - Schemas: A=`06EB07CC…` B=`FA24A0A6…` — recusa do próprio HANA, em nível de credencial
- [x] **TC-CTX-4 nasceu → gatilho da DT-CTX-OPS-CI-01 DISPARADO** — operador deve ativar o CI antes da F2 (será repetido no relatório final)

---

## ETAPA 7 — Unsubscribe + grace + upgrade (TC-CTX-8p/9) (Complexidade: Média)

7.1 `PURGE_GRACE_DAYS` de teste (0) no tenant de teste → desassinar → `INACTIVE` + pacote gerado + container **presente**.
7.2 Disparar o sweep → deleção via mtxs → `PURGED`; ordem provada pela trilha (colar).
7.3 Mutações M1/M2 (ambiente de teste local/controlado) com reversão byte a byte conferida por `git status`/hash.
7.4 Campo trivial em `Items` → `cds upgrade` via sidecar sobre os tenants restantes → medido (colar tempos).

### Validação da Etapa 7

**Runtime (obrigatória):** outputs de 7.1–7.4 colados; janela de upgrade registrada para o runbook.

**Executada em 2026-08-07 (tenant de teste: B = provider-como-consumer `bb8e6a70…`):**
- [x] 7.1 — override `PURGE_GRACE_DAYS=0` gravado em `TenantSettings` (INSERT + SELECT de conferência colados na execução) → unsubscribe no cockpit → `INACTIVE` + `unsubscribedAt 19:16:26` + pacote de encerramento na trilha (`unsubscribe-grace-hold OK`) + **container PRESENTE** (SM instances ainda listava B). O primeiro clique expôs o F17 (corrida do callback) — a grace em si segurou o container como projetado
- [x] 7.2 — sweep do boot (restart do sidecar no deploy do F17) com grace 0 → deleção via `DeploymentService.unsubscribe` → **`PURGED` + `container-purged OK` 19:30:49**; SM instances pós-sweep: só `t0` + tenant A (container de B fisicamente removido). Ordem provada pela trilha: `subscription-received → container-deployed → unsubscribe-grace-hold → container-purged`. Retry do unsubscribe no cockpit APÓS o purge: caminho idempotente (guard `status<>'PURGED'` manteve `unsubscribedAt`; log sem duplicata; callback limpo → cockpit "sucesso") — TC-CTX-8p completo
- [x] 7.3 — mutações M1/M2: executadas e revertidas na ETAPA 3 (validação da ETAPA 3; reversão conferida por suíte verde pós-restore)
- [x] 7.4 — campo trivial `note : String(255)` em `Items` → deploy com hook `upgrade-all` → upgrade SÓ da frota restante (`upgrading { tenants: ['90ea880a…'] }`, purgado ausente) → **janela: 16:53:44.02 → 16:53:46.79 ≈ 2,8 s/tenant** (`skipResources: true`); prova no tenant: `$metadata` com `Name="note"` + `GET Items?$select=ID,note` → 200 — TC-CTX-9

---

## ETAPA 8 — Runbook, parâmetros, DTs (Complexidade: Baixa)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` (NOVO), registro de parâmetros, `docs/debt/*`.

8.1 Runbook com as medições reais + religamento + limites do free tier + verificação R6 (**ALS premium e AI Core Extended disponíveis na `us10-001`** — conferir no Discovery Center e registrar o resultado).
8.2 DT-CTX-PURGE-QUEUE-01 (migrar sweep para a fila única; gatilho: F3 entregue) — nasce em CONSOLIDADA **e** PENDENTES.
8.3 Pitfalls: qualquer comportamento de framework descoberto (mtxs/hana-free) vira entrada.

**Runtime:** n/a (only static) — documentação/registro.

---

## ETAPA 9 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

Conforme o padrão do repo: DTs novas nos dois registries; sem DT fechada nesta frente (a DT do CI **dispara** mas fecha por ato do operador — permanece aberta até lá); com as 3 portas do DoD atravessadas, mover o par para `docs/work/done/` (links ajustados), `npm run gen:index` + `npm run lint:docs` → exit 0. **Operações git nunca são etapa.**

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação (ambiente P1 + contrato mtxs instalado) | Baixa | leitura |
| 1 | Plataforma + libs + units | Média | db-platform/, srv/lib/, test/ |
| 2 | multitenancy + XSUAA + saas-registry (mta/xs-security) | Média | package/mta/xs-security |
| 3 | Hooks + purge-sweep + mutações | Alta | srv/provisioning.js, purge-sweep |
| 4 | Build + primeiro deploy | Média | execução |
| 5 | Assinatura real (TC-CTX-1/2) | Média | execução + cockpit |
| 6 | Isolamento (TC-CTX-4) → dispara DT do CI | Média | execução |
| 7 | Unsubscribe/grace/upgrade (TC-CTX-8p/9) | Média | execução |
| 8 | Runbook + parâmetros + DTs + R6 | Baixa | docs |
| 9 | Sync registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (5–7 exigem atos do operador no cockpit, sinalizados no relatório em tempo real).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 2 | Média | `cds add multitenancy` reescreveu o `mta.yaml` removendo o resource HDI do provider e o deployer estático, e não ligou `-auth` ao srv | Sem correção: deploy sem container do provider e srv sem XSUAA | Re-adicionados resource `mav-context-engine-hdi`, módulo `db-platform-deployer` (path `gen/db-platform`) e requires do srv (`-auth`, `-hdi`) e do mtx (`-hdi`) |
| F2 | 2 | Baixa | Nomes managed do gerador (`-auth`/`-db`/`-registry`) divergem dos do PLAN (`-xsuaa`/`-service-manager`/`-saas-registry`) | Só nomenclatura | Mantidos os nomes do gerador (Diretiva 1); PLAN não emendado — mapeamento registrado aqui |
| F3 | 2 | **Alta** | Build tasks explícitas SUBSTITUEM as 3 defaults, e a default `db→hana` gerava deployer do modelo de **TENANT** (`gen/db`) que iria parar no container do provider | Modelo de tenant no provider = quebra de isolamento no primeiro deploy | Tasks explícitas em `package.json`: `db-platform→hana (dest db-platform)` + réplicas literais das defaults de sidecar/srv; `gen/db` não existe mais |
| F4 | 2 | Baixa | A task hana anexa `@sap/cds/srv/outbox` ao modelo → tabela `cds.outbox.Messages` inerte no container do provider | Poluição inócua (infra padrão CAP, sem consumidor) | Aceito e documentado |
| F5 | 3 | **Alta** | Hooks e sweep realocados de `srv/provisioning.js` para `mtx/sidecar/{server.js,lib/}` — `SaasProvisioningService`/`DeploymentService` são in-process no SIDECAR | PROMPT apontava arquivos no srv; lá os hooks jamais disparariam | Guarda `mtx/sidecar/lib/lifecycle.js:104` E call site `:119`; SQL da plataforma concentrado em `lib/platform.js` (exceção L5 documentada no cabeçalho do arquivo) |
| F6 | 3 | **Alta** | No fluxo assíncrono (`onUnSubscriptionAsync: true`) é o `_delete` default que envia o callback ao saas-registry; o override que o suprime herda essa dívida | Sem callback, o unsubscribe pende 300 s e falha no cockpit | Override envia `SUCCEEDED`/`FAILED` via `provisioning._sendCallback` (contrato: `abstract-provisioning-service.js:165-219`, no-op no fluxo síncrono) |
| F7 | 3 | Média | O pacote do sidecar é auto-contido — não enxerga `srv/lib` em runtime | Espelhos de `derivePrefix` e grace default duplicados | Espelhos mínimos em `lib/platform.js` guardados por testes de **paridade** discriminadores (`test-sidecar-lifecycle.js`) |
| F8 | 3 | Média | `TenantSettings` guarda **só overrides**; defaults de tier ficam no registry em código (o hook de subscribe não semeia settings) | Ajuste fino vs. PLAN §2 (que semeava defaults) | `defaultsForTier` será aplicado em leitura pelo srv (consumo real na F6); menos escrita, mesma semântica |
| F9 | 3 | Baixa | `cds.test` engole `console.log/error` (pitfall já catalogado no Sentinel) | Suíte de integração "muda" com exit 1 | Teste escreve via `fs.writeSync(2, …)`; nota no próprio arquivo |
| F10 | 4 | Baixa | Builder `npm-ci` do módulo mtx exige `package-lock.json`, que o gerador do sidecar não cria | `mbt build` quebra no módulo mtx | `npm install --package-lock-only` em `mtx/sidecar/` (lock versionado; o build copia para `gen/`) |
| F11 | 4 | **Bloqueadora** | Primeiro `cf deploy` (op `5188ef38-927a-11f1-8330-eeee0a8f3f4b`): `xsuaa`/`service-manager` criados, mas **`hana`/`hdi-shared` e `saas-registry`/`application` não existem no marketplace** — entitlements ausentes no subaccount | Sem container do provider e sem registro SaaS | **Ato do operador** (cockpit → Entitlements): adicionar `SAP HANA Schemas & HDI Containers` (hana/hdi-shared) e `SaaS Provisioning Service` (saas-registry/application); depois `cf deploy -i 5188ef38-927a-11f1-8330-eeee0a8f3f4b -a retry` — **resolvido pelo operador em 2026-08-07**; deploy completou no retry |
| F12 | 5 | Média | Nome técnico da subscription (`appName` = `xsappname` `${org}-${space}`) ficou gigante/redundante — operador pediu rename para `mav-context-engine-dev` | Rename de `xsappname` com bindings vivos deixaria credencial com nome velho (JWT quebrando em silêncio) | Nomes fixados no mta.yaml (xsuaa e saas-registry **idênticos** — exigência do grant `mtcallback`); como nada estava assinado, `cf undeploy --delete-services --delete-service-keys` + redeploy do zero; PRD sobrescreverá via mtaext |
| F13 | 5 | Baixa | SELECT externo no container do provider falha no TLS (allowlist do hana-free = só IPs BTP) e `cf ssh` vem desabilitado por app no deploy MTA | Diagnóstico de fora não funciona | Caminho canônico de diag: `cf enable-ssh <srv>` + restart + script `hdb` via stdin do `cf ssh` (usa o binding do VCAP; tabelas qualificadas pelo `credentials.schema` — o schema default do usuário RT não é o do container) |
| F14 | 5 | **Alta** | Primeiro subscribe REAL: mtxs deployou o container do tenant `90ea880a…` com sucesso, mas a anotação falhou — `Pool failed connecting to 'sap-provisioning'`/`'undefined'`: no perfil mtx-sidecar o `@cap-js/hana` é **multitenant** (pool resolvido pelo tenant do CONTEXTO, nunca pelas credenciais estáticas do binding) | `Tenants`/`ProvisioningLog` vazios apesar de assinatura OK — plataforma cega | `mtx/sidecar/lib/platform-conn.js`: conexão dedicada via driver `hdb` puro (SET SCHEMA no container, prepared statements, 1 retry); `server.js` usa hdb quando `kind==='hana'`, cds/sqlite em test-dev; anotação do tenant já assinado recuperada re-disparando o callback (= TC-CTX-2) |
| F15 | 5 | Baixa | Tenant ID real da consumer é `90ea880a-45db-4c36-a2c9-59634e2e9715` (subdomain `customer-consumer-subaccount`) — difere do ID `85ff9c61…` anotado do cockpit na P1 | Payloads/queries de teste apontariam tenant inexistente | Corrigido nos registros; o payload verdadeiro veio do log do subscribe real |
| F16 | 5 | **Crítica** | A task hana do build alimenta DUAS saídas: o deployer estático **e** o `resources.tgz` de TENANT do sidecar. O fix F3 (trocar `db→hana` por `db-platform→hana`) fez o sidecar deployar a **PLATAFORMA no container do tenant** (sem `Items`/view → 500 no OData; estrutura de plataforma vazada — quebra do ADR-0015). Agravante: a validação da ETAPA 2 era **inerte** — grep no *conteúdo* do tgz (nomes underscored) quando o vazamento estava nos *nomes de arquivo* | Tenant sem modelo próprio; validação dava falso-verde | Duas tasks hana no `package.json`: `db` (PRIMEIRA — fonte do sidecar) + `db-platform` (dest próprio, deployer do provider); `gen/db` volta a existir **sem módulo no mta** (comentário-guarda no header). Validação DISCRIMINADORA nova: `tar -tzf resources.tgz \| grep -c 'platform'` → **0** E `grep -c 'mav.context.Items'` → **≥1**. Containers de tenant corrigidos pelo `upgrade-all` do redeploy (undeploy.json remove o que saiu do modelo) |
| F17 | 7 | **Alta** | Unsubscribe real falhou no cockpit: o override enviava o callback ao saas-manager **dentro** do processamento do DELETE (antes do 204) — o registry ainda não tinha registrado a operação assíncrona e rejeitou com 500 (3 retries); o fluxo default do mtxs só envia o callback quando o job termina, bem depois da resposta. A grace em si FUNCIONOU (INACTIVE + container retido) | Cockpit mostra "Couldn't unsubscribe"; operação pendente no registry | Callback adiado para pós-resposta (`setTimeout` 5 s herda o AsyncLocalStorage → `cds.context.http` visível); callback FAILED removido — falha agora propaga e o não-2xx do DELETE é o sinal; unit atualizado com discriminador anti-corrida (callback ANTES da resposta = FAIL) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-PURGE-QUEUE-01 | 3/8 | Sweep de expurgo em `setInterval`; migrar para a fila única quando F3 a entregar (gatilho: F3 em `done/`) | Média | A lib de fila é entrega da F3; duplicá-la agora violaria ADR-0016 |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO (isolamento de tenant; máquina de estados `ONBOARDING→ACTIVE→INACTIVE→PURGED`). NÃO executar durante a entrega — consumir só se o smoke pós-deploy revelar comportamento não explicado.

### Resumo de mudanças

- Multitenancy mtxs ligada (sidecar + saas-registry/xsuaa/service-manager managed).
- Modelo de plataforma no container do provider; hooks anotam ciclo de vida.
- Unsubscribe interceptado (grace); expurgo pós-grace via API mtxs.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_PLATFORM_TENANTS` | 1 linha por assinatura, status coerente com o cockpit | SELECT bruto via credencial do provider-hdi |
| Estados | `ONBOARDING→ACTIVE→INACTIVE→PURGED` | transições só pelos caminhos da tabela de corrida (PLAN §3.2) | trilha `PROVISIONINGLOG` + logs |
| Container por tenant | instâncias `service-manager` | 1 por tenant ativo; some após `PURGED` | `cf services` |
| Guarda do grace | override DELETE + call site do sweep | unsubscribe nunca deleta na hora | M1/M2 + TC-CTX-8p |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape verificado | Source de verdade |
|---|---|---|---|
| `@sap/cds-mtxs` | handlers `SaasProvisioningService` + deleção de tenant | **colado na ETAPA 0.3** | `node_modules/@sap/cds-mtxs/<arquivo>:<linhas>` |

### Sintomas esperados se quebrar

| Sintoma | Provável elo |
|---|---|
| Assinatura "Subscribed" no cockpit mas sem linha em `Tenants` | hook de subscribe não registrado / evento com outro nome (0.3) |
| Container some no unsubscribe | override do DELETE ausente/bypassado (M1) |
| `INACTIVE` eterno | sweep sem call site (M2) ou grace mal lida |
| 401 pós-assinatura com role atribuída | xsappname/trust — xs-security × IAS |

### Comandos de smoke profundo

```bash
cf services | grep -i "succeeded\|failed"
cf logs mav-context-engine-mtx --recent | grep -i "tenant\|error"
# SELECT bruto em Tenants/ProvisioningLog via service key do provider-hdi (hdbsql)
```

### Cobertura runtime conhecida

- **Suíte default:** units (identifiers/registry) + hooks locais; **não** cobre o ciclo real BTP.
- **E2E real:** ETAPAs 5–7 (subscribe/isolamento/grace/upgrade) — smoke manual obrigatório neste PROMPT, com outputs colados.
