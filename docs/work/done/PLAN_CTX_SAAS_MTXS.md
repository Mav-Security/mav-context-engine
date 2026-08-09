# PLAN — F1: SaaS multitenant via cds-mtxs (subscribe, unsubscribe e primeiro deploy)

**TL;DR:** Tornar o produto um SaaS multitenant real pelo caminho padrão do CAP: ativar o **sidecar `cds-mtxs`** + **XSUAA** + **SaaS Registry** como recursos managed do `mta.yaml`, modelar o **container do provider** (`Tenants`/`TenantSettings`/`ProvisioningLog` + `deriveTenantIdentifiers`), implementar os **hooks de ciclo de vida** (subscribe → linha de produto/tier/trilha; unsubscribe → `INACTIVE` + pacote de encerramento + **deleção do container só pós-grace**), fazer o **primeiro deploy** em `us10-001` e provar em runtime: assinatura da subaccount consumer → container HDI criado pelo sidecar → tenant `ACTIVE` **sem toque humano** (TC-CTX-1), isolamento por credencial de container (TC-CTX-4) e upgrade de frota (TC-CTX-9).
**Status:** **Executado** *(aprovado em 2026-08-07 — "pode prosseguir"; executado e validado em runtime real no mesmo dia — ver nota de fecho)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME REAL — 2026-08-07 (nota de fecho)
>
> **Entregue e provado em us10-001:** SaaS multitenant real pelo caminho padrão do CAP. Ciclo completo com assinaturas de VERDADE: subscribe no cockpit da consumer → container HDI próprio criado pelo sidecar → `ACTIVE` **zero-toque em ≈16 s** (TC-CTX-1; fluxos síncrono E assíncrono provados); trilha idempotente sob 3 repetições do callback (TC-CTX-2); **isolamento por credencial** — `insufficient privilege` do próprio HANA nos dois sentidos A×B (TC-CTX-4); unsubscribe interceptado → `INACTIVE` + pacote de encerramento + **container retido pela grace** → sweep pós-grace deleta via mtxs → `PURGED` com container fisicamente removido do Service Manager (TC-CTX-8p); upgrade de frota **≈2,8 s/tenant** só sobre os vivos (TC-CTX-9). Suíte 6/6 incluindo integração que sobe o SIDECAR REAL (sqlite) e mutações M1/M2 executadas e revertidas. Runbook DEV com medições ([RUNBOOK_DEV_HANA_FREE](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)); R6: ALS premium confirmado p/ CF-US10 e AI Core `extended` com US East entre as melhores regiões (fontes no runbook; conferência final no cockpit = operador).
>
> **O que a execução ensinou sobre ESTE PLAN (17 findings — os 4 estruturais):** (F14) no perfil mtx-sidecar o `@cap-js/hana` é multitenant e ignora binding estático → conexão da plataforma via `hdb` puro (`platform-conn.js`); (F16) a task hana do build alimenta o deployer estático **e** os resources de tenant do sidecar — a 1ª correção do F3 fez o sidecar deployar a PLATAFORMA no container do TENANT, e a validação por conteúdo era inerte (a discriminadora é por NOMES de arquivo no tgz); (F17) o callback ao saas-manager só pode sair DEPOIS da resposta do DELETE (corrida → 500); (F5) hooks/sweep vivem no SIDECAR, não em `srv/provisioning.js` como este PLAN previa. Pitfalls §2.7/§4.7/§4.8 registrados. Todos os 3 defeitos graves foram encontrados e corrigidos **antes de existir dado de cliente** — exatamente o propósito desta frente.
>
> **Sucessor:** F2 — modelo+motor (ROTEIRO §4.3). **Pendências entregues ao operador:** (1) **ativar o CI antes da F2** — gatilho da DT-CTX-OPS-CI-01 disparado nesta entrega (PENDENTES §2); (2) conferência R6 no cockpit (runbook §6); tenant B (`bb8e6a70…`) terminou `PURGED` — reassinável quando precisar de 2º tenant.

**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §8-F1/§4.1 · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.2 · F0 executada ([`PLAN_CTX_FUNDACAO.md`](PLAN_CTX_FUNDACAO.md)) · ADRs [0014](../../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) (HANA+mtxs), [0007](../../architecture/adr/ADR-0007-operacao-provider-sem-servico-interno.md) (sem `/internal`), [0015](../../architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) (modelo limpo) · Ambiente provisionado pelo operador (P1). *(Links relativos ao caminho arquivado em `docs/work/done/`.)*
**Escopo:** Schema (container do provider) | Service (hooks de ciclo de vida) | Sidecar mtxs | MTA/Deploy (us10-001) | Testes | Docs/runbook. **Sem** UI (F7) e **sem** modelo de negócio do tenant (F2 — o esqueleto `Items` do template basta para provar o ciclo).
**Arquivos afetados:**
- `package.json` — `multitenancy` ligado no perfil de produção; config `cds.xt` (§4.1)
- `mta.yaml` — módulo **sidecar mtx** NOVO + resources managed NOVOS: `xsuaa`, `saas-registry`, `service-manager` (§4.2)
- `xs-security.json` — **NOVO**: scopes/roles (`Viewer`/`Admin`/`TenantAdmin` + callbacks SaaS) (§4.4)
- `db/platform/schema.cds` — **NOVO**: modelo da plataforma (Tenants/TenantSettings/ProvisioningLog) (§2)
- `srv/provisioning.js` (+`.cds`) — **NOVO**: hooks de subscribe/unsubscribe sobre o `SaasProvisioningService` do mtxs (§4.3)
- `srv/lib/tenant-identifiers.js` — **NOVO**: `deriveTenantIdentifiers(zid)` (função única — lição L8 aplicada a localizadores)
- `srv/lib/tenant-settings-registry.js` — **NOVO**: registry fechado dos knobs por tenant (tiers, `PURGE_GRACE_DAYS`)
- `srv/lib/purge-sweep.js` — **NOVO**: varredura de expurgo pós-grace (intervalo simples; migra para a fila única na F3 — DT residual)
- `test/lib/test-tenant-identifiers.js`, `test/lib/test-settings-registry.js`, `test/integration/test-provisioning-hooks.js` — **NOVOS**
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — **NOVO**: religar instância, medições, limites do free tier

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Ambiente fixado pelo operador (2026-08-07):** API CF `https://api.cf.us10-001.hana.ondemand.com` · org `MAV-context-engine-cf-dev` · space `mav-context-engine-dev` · instância HANA **`mav-context-engine-hana-free`** (plano `hana-free`, 16 GB, criada **dentro do próprio space CF** — dispensa Instance Mapping) · HANA Cloud Central assinada (plano `tools`) · trust IAS configurado · consumer de teste **`new-customer-consumer-subaccount`** (tenant/subaccount ID `85ff9c61-55c3-4ce7-9ba3-adc5fa77aff7`) | Deploy e assinatura acontecem **nesses** alvos; `cf login` é ato do operador (a execução usa a sessão logada); todo teste de subscribe parte da consumer citada |
| P2 | **Multitenancy 100% pelo caminho padrão**: `cds add multitenancy --for production` gera o **sidecar** (`mtx/sidecar`) como módulo próprio do MTA; provisionamento/deleção de container por tenant é do sidecar via Service Manager (ADR-0014) | Nenhum código próprio de tenancy; o produto só escreve **hooks** sobre os eventos do `cds.xt.SaasProvisioningService` |
| P3 | **Unsubscribe com grace (master §4.1)**: o cancelamento **não** deleta o container na hora — marca `INACTIVE`, gera o **pacote de encerramento** e a deleção efetiva ocorre após `PURGE_GRACE_DAYS` (default 30; em DEV, valor curto de teste via `TenantSettings`) | O handler default de deleção do mtxs é **interceptado** (§3.2); nasce a varredura de expurgo (§4.3); a parte de Object Store do encerramento chega na F6 — o pacote da F1 exporta o que existe (linha de produto + configuração do tenant) |
| P4 | **XSUAA managed com `xs-security.json` versionado**: `tenant-mode: shared`; role-templates `Viewer`/`Admin`/`TenantAdmin`; scopes de callback SaaS conforme o padrão mtxs. Os escopos de IA (`AI.Read`/`AI.Author`/`AI.Activate`) **não** entram agora — são entrega de IA-F4 (master §11.2) | Atribuição de role collections a usuários IAS é ato do operador pós-deploy; o teste 401→403→200 da F1 usa XSUAA (a cadeia IAS formaliza-se em IA-F1b) |
| P5 | **URL de assinatura provisória**: o subscribe devolve a URL do `srv` (não há approuter/entry até a F7 — ADR-0013). O link no cockpit da consumer não abre uma UI ainda | Aceito e documentado (risco R5); o critério da F1 é o provisionamento, não a navegação |
| P6 | **DoD de runtime = deploy e assinatura reais** no ambiente P1; pré-condição de cada rodada: instância `hana-free` **religada** (ela para toda noite) | Runbook DEV nasce nesta frente; nenhuma validação por mock substitui o subscribe real |
| P7 | **Persistência da plataforma no container do provider** (resource `mav-context-engine-hdi` da F0), em **modelo CDS separado** do modelo de tenant — o sidecar deploya o modelo de tenant nos containers por tenant; o `db-deployer` da F0 deploya o modelo da plataforma | Dois modelos: `db/schema.cds` (tenant) e `db/platform/schema.cds` (plataforma, NOVO); nenhuma entidade de plataforma vaza para o container de tenant (ADR-0015: zero discriminador) |

---

## 1. Contexto

### 1.1 Estado atual

- **F0 executada** (par em [`done/`](PLAN_CTX_FUNDACAO.md) — mesmo diretório após o arquivamento): repo em `@sap/cds` 10.0.5 com `@sap/cds-mtxs` ^4 e `@cap-js/hana` ^3 **instalados e não ativados** (`package.json` — perfil `[production]` com `kind: hana`, **sem** `multitenancy`; fronteira F0×F1 registrada no ADR-0014 §3); `mta.yaml` com módulos `srv` + `db-deployer` e resource `mav-context-engine-hdi` (`hana`/`hdi-shared`), XSUAA/destination **comentados** (`mta.yaml:52-54`, `:82-97`); sem `xs-security.json`; sem sidecar; baseline verde (2 PASS, lint 421 links, compile 0).
- **Modelo atual**: só o esqueleto do template — `entity Items` (`db/schema.cds:34`), namespace `mav.context` (`db/schema.cds:6`). Nenhuma entidade de plataforma existe.
- **Ambiente**: provisionado conforme P1 (verificação viva na ETAPA 0 do PROMPT).
- **Norma**: master §4.1 (fluxo subscribe/unsubscribe/encerramento/expurgo), §2.1 (entidades da plataforma), ADR-0014 (quem provisiona: sidecar/Service Manager), ADR-0007 (sem serviço interno — operação por hooks + trilha + scripts).

### 1.2 Problema

1. **O produto ainda não assina.** Toda a proposta (SaaS self-service, POSICIONAMENTO §"Por que escolher") depende do ciclo subscribe → container → `ACTIVE` sem toque humano — que hoje não existe.
2. **O isolamento prometido ainda não é provado.** TC-CTX-4 é o teste proibitivo central do produto e não pode existir antes de haver dois tenants reais — e é o **gatilho registrado da DT-CTX-OPS-CI-01** (ativação do CI).
3. **Sem o primeiro deploy**, nenhuma frente posterior tem onde validar runtime (F2+ dependem do ambiente de DEV operante).

### 1.3 Objetivo (verificável)

Ao final da execução, no ambiente P1:

1. **Deploy completo:** `cf deploy` conclui com 3 módulos (`srv`, `mtx sidecar`, `db-deployer`) e os serviços managed criados — `cf services` lista `mav-context-engine-hdi`, `-xsuaa`, `-saas-registry`, `-service-manager` (nomes exatos do §4.2).
2. **Assinatura sem toque humano (TC-CTX-1):** na consumer `new-customer-consumer-subaccount`, assinar o app → o sidecar cria o container do tenant (visível em `cf services` como instância `service-manager` gerenciada) → `SELECT` na tabela `Tenants` do container do provider retorna `('85ff9c61-…', 'new-customer-consumer-subaccount', 'ACTIVE', 'FREE')` e `ProvisioningLog` tem todos os passos do hook.
3. **Isolamento provado (TC-CTX-4):** com **2 tenants** assinados (consumer + provider-como-consumidor de teste), as credenciais do container de A **não** autenticam no container de B (`hdbsql`/service key: tentativa cross → erro de autenticação/autorização — a prova é credencial, não filtro).
4. **Unsubscribe com grace (TC-CTX-8 parcial):** desassinar → `Tenants.status='INACTIVE'` **imediato** e pacote de encerramento gerado; container **ainda existe**; com `PURGE_GRACE_DAYS` de teste vencido, a varredura deleta o container e grava `PURGED` — na ordem, com trilha.
5. **Upgrade de frota (TC-CTX-9):** mudança trivial no modelo de tenant + `cds upgrade` (via sidecar) sobre os 2 tenants → ambos atualizados, janela medida e registrada no runbook.
6. **Suítes/lints locais** verdes (contrato 0/42), INDEX em dia, medições coladas na nota de fecho (tempo de provisionamento por tenant, tempo de upgrade, custo=R$ 0 no `hana-free`).

---

## 2. Modelo de dados

**NOVO — modelo da plataforma** em `db/platform/schema.cds` (namespace `mav.context.platform`; deployado ao container do **provider** pelo `db-deployer` — P7). Conforme master §2.1:

| Entidade | Campos-chave | Notas |
|---|---|---|
| `Tenants` **NOVA (criada neste PLAN)** | `tenantId` (zid, UNIQUE), `subdomain`, `plan` (`FREE\|STANDARD`, default do tier de entrada), `storagePrefix` (UNIQUE — derivado por `deriveTenantIdentifiers`, consumido de fato na F6), `status` (`ONBOARDING\|ACTIVE\|INACTIVE\|PURGED`), `subscribedAt`, `unsubscribedAt` | Metadados de **produto**; o ciclo de vida do container é do mtxs — esta tabela nunca o duplica, ela o **anota** |
| `TenantSettings` **NOVA (criada neste PLAN)** | PK `(tenant, paramName)`; validada por registry fechado (`tenant-settings-registry.js`) | Knobs iniciais: `PURGE_GRACE_DAYS` (default 30) e os limites do tier `FREE` (nº de fontes, cadência mínima) — consumidos pelas frentes seguintes |
| `ProvisioningLog` **NOVA (criada neste PLAN)** | `(tenant, step, status, detail, at)` | Trilha idempotente dos **hooks do produto** (o provisionamento do container em si é logado pelo sidecar); re-execução retoma do passo falho |

**Modelo de tenant nesta frente: sem schema change** — permanece o esqueleto `Items` (**EXISTENTE**, `db/schema.cds:34`), suficiente para o sidecar ter o que deployar por tenant e para o TC-CTX-9 (o upgrade de frota adiciona um campo trivial a `Items` como mudança de teste). O modelo real do tenant é a F2.

**Grep validador:** `grep -n "entity Items" db/schema.cds` → 34 (EXISTENTE). `Tenants`/`TenantSettings`/`ProvisioningLog` → 0 hits hoje (NOVAS, nascem em `db/platform/schema.cds`).

---

## 3. Arquitetura — decisões

### 3.1 Provisionamento SaaS: sidecar mtxs + recursos managed (decisão central da frente)

| Critério | **A — sidecar `cds-mtxs` + saas-registry/xsuaa managed no MTA (escolhida)** | B — rotas SaaS custom (padrão da referência Sentinel) | C — mtxs embutido no `srv` (sem sidecar) |
|---|---|---|---|
| Suporte | Caminho oficial do CAP (ADR-0014); callbacks e deploy por tenant resolvidos pelo framework | Código próprio para tudo que o mtxs já faz | Suportado, mas não-recomendado para produção |
| Config versionada | Callbacks do saas-registry declarados **no `mta.yaml`** — o deploy os atualiza | Na referência, callbacks configurados à mão via `cf update-service` — drift documentado | idem A |
| Operação | Provisionamento isolado em módulo próprio (memória/ciclo separados do runtime de negócio) | — | Deploy por tenant compete com requests de negócio no mesmo processo |

**B rejeitada** em 1 frase: reimplementa o suportado — foi exatamente o custo/risco que o ADR-0014 pagou o HANA para eliminar. **C rejeitada:** o deploy de um tenant novo dentro do processo de negócio disputa CPU/memória com requests em produção; o sidecar é o desenho recomendado e o custo (1 módulo a mais, 256 MB) é aceitável. **A escolhida** — gerada por `cds add multitenancy --for production` e ajustada ao nosso `mta.yaml` (§4.2).

### 3.2 Unsubscribe com grace: interceptar a deleção default (P3)

O comportamento default do mtxs ao receber unsubscribe é **deletar o container do tenant imediatamente** — incompatível com o master §4.1 (grace + pacote de encerramento). Opções: **(a)** aceitar a deleção imediata e gerar o pacote sincronamente no callback — rejeitada em 1 frase: perde a janela de arrependimento/recuperação que `PURGE_GRACE_DAYS` existe para dar; **(b) ← escolhida**: o handler de unsubscribe do produto **substitui** o default — marca `INACTIVE`, gera o pacote, **não** deleta; a deleção efetiva é da varredura de expurgo pós-grace, que chama a API de deleção do próprio mtxs (o framework continua sendo o único que toca container). Guarda E call site: o override em `srv/provisioning.js` **e** o call site da deleção em `srv/lib/purge-sweep.js` entram no checklist (§7).

**Tabela de corrida** (caminhos sobre as mesmas linhas de `Tenants`):

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| hook de subscribe (evento do saas-registry) | por assinatura, ~0 s | tenant do callback | `ONBOARDING` → `ACTIVE` |
| hook de unsubscribe (evento) | por cancelamento, ~0 s | tenant do callback | `INACTIVE` (nunca deleta) |
| `purge-sweep` (intervalo simples no `srv`) | **6 h** (+ execução no boot) | `status='INACTIVE' AND unsubscribedAt + graceDays < now` | `PURGED` (após deleção do container via mtxs) |

Leitura mecânica: os hooks são por evento e gravam estados **distintos e anteriores** ao do sweep; o sweep é o único que grava `PURGED` e só alcança linhas que os hooks já deixaram em `INACTIVE` — interseção de predicados vazia por estado, sem corrida real. Atraso máximo do expurgo após o grace: 6 h — irrelevante contra grace de dias. *(O sweep usa `setInterval` documentado nesta frente e **migra para a fila única quando a F3 a entregar** — DT residual DT-CTX-PURGE-QUEUE-01, §5/§7.)*

### 3.3 Identificadores: função única desde já

`deriveTenantIdentifiers(zid)` (`srv/lib/tenant-identifiers.js`, NOVA) devolve `{ storagePrefix: 't_' + sha256(zid)[0:16] }` — consumida agora só para preencher `Tenants.storagePrefix` (o consumidor real é a F6/Object Store). Nomes de container são do mtxs e **não** passam por aqui. Regra L8: derivação duplicada é proibida; a função é o ponto único.

### 3.4 Diagrama

```
Consumer (new-customer-…)                Provider (us10-001, space mav-context-engine-dev)
┌──────────────┐  assinar   ┌──────────────────────────────────────────────┐
│ BTP cockpit  │ ─────────▶ │ saas-registry (managed) ─▶ mtx SIDECAR       │
└──────────────┘            │      │                      └─▶ Service Mgr  │
                            │      ▼                           └─▶ HDI do  │
                            │ hooks do produto (srv):              TENANT  │
                            │  subscribe → Tenants/tier/log                │
                            │  unsubscribe → INACTIVE + pacote (sem del.)  │
                            │ purge-sweep 6h → mtxs delete → PURGED        │
                            │ plataforma: HDI do provider (db-deployer)    │
                            └──────────────────────────────────────────────┘
```

---

## 4. Implementação — decisões que travam o desenho

### 4.1 `package.json` — ligar a multitenancy

```jsonc
// DEPOIS (perfil de produção; dev/test continuam sqlite single-tenant p/ suíte 0/42)
"cds": { "requires": {
  "[production]": {
    "db": { "kind": "hana", "impl": "@cap-js/hana" },
    "auth": { "kind": "xsuaa" },
    "multitenancy": true
  }, ...
} }
```

A configuração fina do sidecar (rota `/-/cds/saas-provisioning`, dependências) segue o que o `cds add multitenancy --for production` gerar — **não** se redigita à mão; ajustes só onde o gerado divergir do nosso mta (nomes de recursos).

### 4.2 `mta.yaml` — módulo sidecar + 3 resources managed NOVOS

- Módulo **`mav-context-engine-mtx`** (`nodejs`, `path: gen/mtx`, 256 MB) — requires: `-hdi`, `-xsuaa`, `-service-manager`, `-saas-registry`; provides a URL que o saas-registry chama.
- Resources: **`mav-context-engine-xsuaa`** (`xsuaa`/`application`, `path: ./xs-security.json`, descomentado e apontando o arquivo novo), **`mav-context-engine-saas-registry`** (`saas-registry`/`application`, com `appName`, `xsappname: ~{xsuaa/xsappname}` e `appUrls` — `getDependencies`/`onSubscription` apontando o **sidecar**), **`mav-context-engine-service-manager`** (`service-manager`/`container`). O `srv` passa a requerer xsuaa + a URL do sidecar.

### 4.3 Hooks de ciclo de vida (`srv/provisioning.js`) — esqueleto decidido

```js
const cds = require('@sap/cds')
cds.on('served', () => {
  const { 'cds.xt.SaasProvisioningService': provisioning } = cds.services
  // SUBSCRIBE — after: o container já existe (mtxs); o produto anota
  provisioning.after('UPDATE', 'tenant', async (_, req) => {
    /* upsert Tenants {tenantId, subdomain, plan:'FREE', status:'ACTIVE', subscribedAt}
       + defaults de TenantSettings + ProvisioningLog por passo (idempotente) */
  })
  // UNSUBSCRIBE — override: NÃO deletar (P3/§3.2)
  provisioning.on('DELETE', 'tenant', async (req /*, next — deliberadamente NÃO chamado */) => {
    /* Tenants.status='INACTIVE' + unsubscribedAt + pacote de encerramento (config dump)
       — a deleção real é do purge-sweep, via API do mtxs, pós-grace */
  })
})
```

O pacote de encerramento da F1 = export JSON da linha `Tenants` + `TenantSettings` do tenant (estrutura que as frentes seguintes ampliam — P3). A varredura (`purge-sweep.js`): boot + 6 h; para cada `INACTIVE` vencida → chama a deleção do mtxs (`cds.xt.DeploymentService`/API de tenant) → confirma → `PURGED` + log. Assinaturas exatas dos eventos do mtxs são **verificadas na ETAPA 0 do PROMPT** contra a versão instalada (Diretiva 6) — o esqueleto acima é a decisão de *forma*, não a cópia literal.

### 4.4 `xs-security.json` — conteúdo decidido

`xsappname: mav-context-engine` (+sufixo de space se necessário), `tenant-mode: shared`; scopes `Callback`/`mtcallback` com `grant-as-authority-to-apps` para o SaaS provisioning (padrão mtxs); scopes+role-templates `Viewer`, `Admin`, `TenantAdmin` (descrições em EN/PT); role-collections nomeadas para atribuição via IAS. Escopos `AI.*` **fora** (P4).

### 4.5 Runbook DEV (`RUNBOOK_DEV_HANA_FREE.md`)

Religar a instância (HANA Cloud Central) na manhã de trabalho; **nunca** deixá-la 30 dias parada (deleção do free tier); medições da frente (tempo de provisionamento/upgrade por tenant); limitações do free tier registradas; o que fazer se o deploy falhar com a instância parada.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/ação | Esperado |
|---|---|---|---|---|
| TC-CTX-1 | Subscribe happy path (**runtime real**) | Deploy ok; consumer P1 | Assinar no cockpit da consumer | Container do tenant criado pelo sidecar; `Tenants` = `(85ff9c61-…, 'new-customer-consumer-subaccount', ACTIVE, FREE)`; `ProvisioningLog` completo; **zero ação do provider** |
| TC-CTX-2 | Hook idempotente | Forçar refalha do hook (passo simulado) | Repetir a assinatura/callback | Retoma do passo falho; sem linha duplicada em `Tenants`/`Settings` |
| TC-CTX-4 | **Isolamento (proibitivo)** | 2 tenants assinados | Credencial (service key) do container A contra o container B | Falha de autenticação/autorização — a prova é **credencial de container**, não filtro de aplicação |
| TC-CTX-8p | Unsubscribe + grace (parcial — bucket na F6) | Tenant ativo; `PURGE_GRACE_DAYS` de teste (ex.: 0–1) | Desassinar; rodar/esperar o sweep | `INACTIVE` imediato + pacote gerado + container **ainda existe**; pós-grace: container deletado (via mtxs) e `PURGED`; ordem provada pela trilha |
| TC-CTX-9 | Upgrade de frota | 2 tenants; campo trivial novo em `Items` | `cds upgrade` (sidecar) | Ambos os containers atualizados; janela medida; dados preservados |
| TC-F1-5 | Guard do registry de settings | — | Knob fora do registry via API interna | Recusa tipada; `PURGE_GRACE_DAYS` inválido (<0) recusado |
| TC-F1-6 | Unit `deriveTenantIdentifiers` | — | zids conhecidos | Prefixo estável `t_<16hex>`; UNIQUE respeitado; mesma entrada ⇒ mesma saída |
| TC-F1-7 | Suíte local sem HANA (fallback) | Sem `cf`/HANA | `npm test` | Units PASS; integração de hooks roda com `cds.test`+sqlite (mock do provisioning) ou SKIP 42 com motivo claro — contrato preservado |

Retrocompatibilidade: **não se aplica** (primeiro deploy — não há consumidor anterior). *(Sem prova por mutação nesta frente: a única guarda crítica — não-deleção no unsubscribe — é provada por TC-CTX-8p diretamente: se o override for removido, o container morre na hora e o teste falha.)*

### 5.2 Cadeia de observação — "assinei na consumer e virei tenant"

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Assinatura disparada | Cockpit da consumer: subscription **Subscribed**; log do saas-registry aceita o callback | Erro no cockpit → `cf logs mav-context-engine-mtx --recent` (callback/auth) |
| 2 | Sidecar provisiona o container | `cf services` no space: instância nova do `service-manager` para o tenant; log do sidecar com o deploy do modelo | Sem instância → Service Manager/entitlement ou instância HANA parada (runbook) |
| 3 | Hook do produto anota | **SQL bruto** (via credencial do container do provider): `SELECT TENANTID, STATUS, PLAN FROM MAV_CONTEXT_PLATFORM_TENANTS WHERE TENANTID='85ff9c61-…'` → `ACTIVE, FREE` | Linha ausente → hook não disparou (`srv` logs); `ONBOARDING` preso → passo falho no `ProvisioningLog` |
| 4 | Trilha íntegra | `SELECT STEP, STATUS FROM MAV_CONTEXT_PLATFORM_PROVISIONINGLOG WHERE TENANT=… ORDER BY AT` → todos os passos `OK` | Passo `FAILED` → detalhe na própria linha |
| 5 | Tenant utilizável | Request OData ao `srv` com JWT do tenant (usuário da consumer, role atribuída) → 200 no esqueleto `Items` do **container do tenant** | 401/403 → role collection não atribuída (ato do operador, P4); 500 → resolução de tenant do CAP |

*(Elo final de UI não existe até a F7 — corte declarado, como na F0; a cadeia completa até o launchpad fecha no gate final.)*

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Maturidade da major: `cds 10.0.5` + `mtxs ^4` + `hana ^3` recém-lançados juntos | Comportamento divergente do documentado | ETAPA 0 verifica assinaturas de evento reais da versão instalada; smoke local antes do deploy; divergência vira finding antes de workaround (Diretiva 6); pin de minor se necessário |
| R2 | Override do unsubscribe acoplado a API interna do mtxs | Quebra silenciosa em upgrade de minor | TC-CTX-8p é o teste discriminador (remove o override → container morre na hora → falha); versão do mtxs travada com `^` e mudança auditada no `npm update` |
| R3 | `hana-free` parada no meio de deploy/teste (para toda noite) | Falhas confusas de conexão | Runbook §4.5: religar é o passo 0 de toda rodada; checagem explícita na ETAPA 0 |
| R4 | Free tier: 1 instância por global account, 16 GB, sem SLA | Limite de containers/memória com muitos tenants de teste | DEV usa 2–3 tenants; grace curto em DEV expurga rápido; PRD migra a `hana-td` (ROTEIRO §3) |
| R5 | URL de assinatura provisória (P5) — link do cockpit sem UI até F7 | Confusão de quem testa | Documentado no runbook e na subscription description; critério da F1 é provisionamento |
| R6 | Região `us10-001` ainda não conferida para **ALS premium** e **AI Core Extended** (críticos de F2/IA-F0) | Retrabalho de região — caro | Item de verificação **antecipado**: conferir no Discovery Center durante esta frente e registrar no runbook; divergência → decisão do operador antes da F2 |
| R7 | Sweep com `setInterval` (pré-F3) morre com a instância do `srv` | Expurgo atrasado | Execução também no boot; DT residual DT-CTX-PURGE-QUEUE-01 migra para a fila única na F3 (gatilho: F3 entregue) |

---

## 7. Checklist

- [ ] `grep -n "multitenancy" package.json` → 1 hit no perfil `[production]` (P2)
- [ ] `ls xs-security.json` existe; `grep -c "role-templates\|Viewer\|Admin\|TenantAdmin" xs-security.json` cobre os 3 templates; `grep -c "AI\." xs-security.json` → 0 (P4)
- [ ] `grep -n "mav-context-engine-mtx\|saas-registry\|service-manager" mta.yaml` → módulo sidecar + 3 resources managed presentes (§4.2)
- [ ] Guarda E call site do grace (§3.2): override do DELETE em `srv/provisioning.js` (arquivo:linha) **E** deleção via mtxs em `srv/lib/purge-sweep.js` (arquivo:linha)
- [ ] `grep -n "deriveTenantIdentifiers" srv/` → definição única em `tenant-identifiers.js` + call site no hook de subscribe (L8)
- [ ] `grep -n "entity Tenants\|entity TenantSettings\|entity ProvisioningLog" db/platform/schema.cds` → 3 hits; `grep -rn "Tenants" db/schema.cds` → 0 (P7 — nada de plataforma no modelo de tenant)
- [ ] TC-CTX-1/2/4/8p/9 executados **no ambiente real** com outputs colados no PROMPT; TC-F1-5/6/7 verdes localmente (contrato 0/42)
- [ ] DT-CTX-PURGE-QUEUE-01 registrada (CONSOLIDADA + PENDENTES) com gatilho "F3 entregue"
- [ ] **DT-CTX-OPS-CI-01 disparada**: TC-CTX-4 existe ⇒ conferir o gatilho na REPRESADAS e sinalizar ao operador a ativação do CI (a ativação em si é ato dele)
- [ ] `RUNBOOK_DEV_HANA_FREE.md` criado com medições reais; `npm run lint:docs` → exit 0; INDEX regenerado

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo/comando |
|---|---|---|
| 0 | Re-validação: `cf target` no org/space P1 (sessão do operador), instância HANA **religada**, assinaturas de evento do mtxs instalado conferidas (R1), consumer acessível | ETAPA 0 do PROMPT |
| 1 | Modelo da plataforma + libs (`tenant-identifiers`, `settings-registry`) + units | `db/platform/schema.cds`, `srv/lib/*`, `test/lib/*` |
| 2 | Multitenancy/XSUAA/SaaS Registry: `cds add multitenancy --for production` + ajustes no mta + `xs-security.json` (§4.1–4.4) | `package.json`, `mta.yaml`, `xs-security.json` |
| 3 | Hooks de ciclo de vida + purge-sweep (§4.3) + teste local de hooks | `srv/provisioning.js`, `srv/lib/purge-sweep.js`, `test/integration/*` |
| 4 | Build + **deploy** no ambiente P1 (`mbt build` + `cf deploy`; login = operador) + objetivo 1.3-1 | terminal |
| 5 | Assinatura real da consumer + TC-CTX-1/2 + cadeia §5.2 com outputs | cockpit consumer + SQL/logs |
| 6 | 2º tenant + TC-CTX-4 (isolamento por credencial) | service keys + hdbsql |
| 7 | Unsubscribe + grace curto + TC-CTX-8p; upgrade + TC-CTX-9 + medições | cockpit + sidecar |
| 8 | Runbook + registro de parâmetros/knobs + DTs (PURGE-QUEUE nova; sinalizar CI) + pitfalls se houver | `docs/operations/runbooks/*`, `docs/debt/*` |
| 9 | Validação consolidada: suítes+lints+INDEX vs baseline da F0; checklist §7 completo | `npm test` · `npm run lint:docs` |

*(Sem seção de Frontend: a F1 não inclui app UI5 — declaração de omissão conforme o guia.)*
