# PLAN — Instrumento do operador para plano e concessões de crédito no provider

**TL;DR:** Dar ao operador da MAV um caminho governado para trocar o tier de uma assinatura e conceder crédito, no lugar do SQL cru do runbook. Um núcleo único de validação e trilha (`srv/lib/platform-operator.js`) é exposto em duas fases: na **Fase 1**, por um comando versionado (`scripts/operador-tenant.js`) que roda no droplet do `srv`; na **Fase 2**, por um serviço `OperatorService` com papel `Operator` e um app `ctx-operador` instalado só na subaccount do provider. Resultado observável: `node scripts/operador-tenant.js conceder --tenant <sub> --tipo PACKAGE --creditos 500 --confirmar` grava a concessão e a linha `credit-granted` no `ProvisioningLog`, e o extrato do tenant muda na leitura seguinte; na Fase 2, o mesmo pela tela, com o ato assinado pelo usuário do operador.
**Status:** Planejamento
**Dependências:** [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (crédito como moeda única, concessões append-only, teto e degradação do produto); [ADR-0014](../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) (container por tenant; o provider é outro container); pares executados [PLAN_CTX_GTM_STORE](done/PLAN_CTX_GTM_STORE.md) (`Tenants.plan`) e [PLAN_CTX_CREDITO_CONSUMO](done/PLAN_CTX_CREDITO_CONSUMO.md) (`CreditGrants`, extrato). A F8c do [PLAN master §8](PLAN_CTX_MASTER.md) (billing da Store) **não substitui** este instrumento: bônus, correção e suporte continuam sendo atos da MAV.
**Escopo:** Service (lib nova + script) · Docs (runbook, plano de testes) · **Fase 2:** Service (`OperatorService`) · XSUAA (escopo `Operator`) · App UI5 (repo shell, módulo próprio deployado no provider)
**Arquivos afetados:**
- `srv/lib/platform-operator.js` — **NOVO**: núcleo de validação, escrita e trilha sobre o container do provider (plano e concessões)
- `scripts/operador-tenant.js` — **NOVO** (Fase 1): comando `ver` / `plano` / `conceder`, dry-run por padrão
- `test/lib/test-platform-operator.js` — **NOVO**: TC-OPR-1..12 sobre dublê de banco
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — §5.6 e §5.7 passam a apontar para o comando; o SQL fica só como leitura de conferência
- `docs/tests/PLANO_DE_TESTES_CTX.md` — TM-CONS-09/11 passam a usar o comando
- `docs/runtime/ENVIRONMENT_PARAMS.md` — nenhuma env nova; declarado para o `check-env-params`
- **Fase 2:** `srv/operator-service.cds`, `srv/operator-service.js` — **NOVOS**; `xs-security.json` — escopo e role template `Operator`; `docs/api/08_Operador.md` + `docs/api/requests/operador.http` — **NOVOS**; repo shell: `apps/ctx-operador/` e módulo `mav-ctx-operador` (approuter do provider) — **NOVOS**

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Saldo nunca é gravado**; o que existe são concessões, e o saldo é derivado na leitura (ADR-0021; comentário de `CreditGrants` em `db-platform/schema.cds:49`) | Não existe comando "definir saldo". O instrumento cria concessões e mostra o saldo calculado pelo **mesmo** código do extrato (`srv/lib/credit.js#statement`), nunca por conta própria |
| P2 | **Concessão é append-only e positiva**: sem UPDATE, sem DELETE, `credits > 0`; correção é concessão nova do tipo `BONUS` (ADR-0021, comentário do schema) | O núcleo expõe só `grantCredits`; não há `revoke`, `update` nem `delete`. Crédito ≤ 0 é recusado antes de qualquer SQL |
| P3 | **Plano vive só em `Tenants.plan` do provider**, tiers do catálogo (`FREE`, `STANDARD`), desconhecido é **recusado**, nunca normalizado (`mtx/sidecar/lib/platform.js#setPlan`, linhas 100–116; `srv/lib/tenant-settings-registry.js:56` `TIER_DEFAULTS`) | O núcleo lê o catálogo do registry do `srv` e recusa fora dele. A mudança vale em até `TENANT_PLAN_TTL_SECONDS` (60 s) — o comando avisa |
| P4 | **Todo ato do operador deixa trilha** em `ProvisioningLog` e, quando há requisição, no Audit Log Service (P15 do PLAN master; padrão em `srv/service.js:1863` `setTenantParameter`) | Passos `plan-changed` e `credit-granted`, com `detail` JSON contendo `by`, `from`/`to` ou `kind`/`credits`/`expiresAt`, e `note`. `credit-granted` é fato datado: nunca deduplicado |
| P5 | **Acesso ao container do provider é por driver `hdb`, em ponto único** (`srv/lib/platform-reader.js#createPlatformDb`, linha 40; motivo: perfil multitenant resolve o pool pelo tenant do contexto — finding F14) | O núcleo recebe o `db` criado por `createPlatformDb`; não abre conexão própria nem usa `cds.db` para o provider |
| P6 | **A Store (F8c) é outro escritor, não substituto**: quando o billing existir, ele insere concessões `SUBSCRIPTION`/`PACKAGE`; a MAV continua precisando de `BONUS`, correção e troca de plano em suporte | O núcleo é o mesmo para os dois chamadores; o campo `by` distingue `operator:<usuário>` de `store:<id>` |
| P7 | **Decisão do operador em 2026-09-23:** a escolha entre Fase 1 só, Fase 1 + Fase 2, ou Fase 2 direta fica para a **aprovação deste PLAN**. O desenho nasce com as duas fases sobre um núcleo comum (§3.1) | Nada da Fase 2 entra ativo no código enquanto ela não for aprovada; se for adiada, §4.4–§4.6 e §9 saem deste PLAN para um sucessor no ato da aprovação (PLAN_GUIDE §7) |

---

## 1. Contexto

### 1.1 Estado atual

- **Plano.** A coluna `plan` de `Tenants` (`db-platform/schema.cds:18`) tem dois escritores: o sidecar, quando o callback do SaaS Registry traz o plano (`mtx/sidecar/lib/lifecycle.js:93-104` → `platform.setPlan`, `mtx/sidecar/lib/platform.js:100-116`, idempotente, com trilha `plan-changed`), e o operador por `UPDATE` direto ([runbook §5.6](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)). A landscape do DEV não oferece planos múltiplos de assinatura, então o callback nunca trouxe plano e o único caminho em uso é o SQL. O `srv` lê o plano com cache de 60 s (`srv/lib/tenant-plan.js:45`).
- **Concessões.** `CreditGrants` (`db-platform/schema.cds:49`) tem **leitor** no `srv` (`srv/lib/platform-reader.js:151` `readCreditGrants`, consumido por `srv/lib/credit.js:187` no `statement`) e **nenhum escritor em código**. Quem insere é o operador por `INSERT` ([runbook §5.7](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)), com `createdBy = 'operador'` literal e sem linha no `ProvisioningLog`.
- **Escrita governada que já existe.** `writeTenantSetting` (`srv/lib/platform-reader.js:229-252`) grava um knob do tenant no provider, fail-closed com `platform_unavailable`, chamado por `setTenantParameter` (`srv/service.js:1863`), que emite `ConfigurationModified` no Audit Log (`srv/service.js:1895-1899`). É o molde de "ato que escreve no provider com trilha".
- **Identidade.** `xs-security.json` conhece `mtcallback`, `Viewer`, `Admin`, `TenantAdmin` e `AI.Read`. Não existe escopo nem papel de operador da MAV. O `srv` roda em perfil multitenant (`package.json`, `cds.requires.[production].multitenancy: true`); o sidecar já recebe requisições fora de tenant assinante (`sap-provisioning`, `mtx/sidecar/lib/platform-conn.js`, cabeçalho).
- **Instrumentos do operador hoje.** Sondas versionadas em `scripts/probe-*.js` rodam dentro do droplet com `cf ssh` e obtêm as credenciais do provider por `cds.env.requires['platform-db'].credentials` (`scripts/probe-admin-upsert.js:37`). É o padrão que a Fase 1 reaproveita.

### 1.2 Problema

1. **Sem validação.** O SQL aceita crédito negativo, tier fora do catálogo, `EXPIRESAT` ausente ou no passado e `TENANT_TENANTID` de tenant purgado. As regras que a ADR-0021 fixa estão em **comentário** no runbook, não em recusa.
2. **Sem trilha.** `createdBy = 'operador'` não diz quem; não há passo `credit-granted` no `ProvisioningLog`; a história comercial do assinante fica só na tabela de concessões, sem motivo.
3. **Acesso.** Exige login no CF e credencial do container do provider. Uma pessoa de suporte sem esse acesso não consegue dar um bônus nem trocar o plano de um tenant de teste.
4. **Testes bloqueados.** TM-CONS-09 e TM-CONS-11 do [plano de testes](../tests/PLANO_DE_TESTES_CTX.md) dependem de "operador no provider"; hoje isso é SQL à mão a cada rodada.
5. **A Store não fecha a lacuna.** Mesmo com o billing (F8c), bônus, correção e suporte continuam sendo atos da MAV, e hoje não têm instrumento.

### 1.3 Objetivo (verificável)

- **Fase 1.** No droplet do `srv`: `node scripts/operador-tenant.js conceder --tenant customer-consumer-subaccount --tipo PACKAGE --creditos 500 --nota "pacote de teste" --por vinicius --confirmar` devolve exit 0 e imprime o saldo antes e depois; `SELECT KIND, CREDITS, EXPIRESAT, CREATEDBY FROM MAV_CONTEXT_PLATFORM_CREDITGRANTS WHERE TENANT_TENANTID = '<zid>' ORDER BY CREATEDAT DESC` mostra a linha nova com `CREATEDBY = 'operator:vinicius'` e `EXPIRESAT` 12 meses à frente; `SELECT STEP, DETAIL FROM MAV_CONTEXT_PLATFORM_PROVISIONINGLOG WHERE TENANT = '<zid>' ORDER BY "AT" DESC` mostra `credit-granted` com o JSON; `POST /main/getCreditStatement` do tenant devolve `balance` maior em 500. O mesmo comando com `--creditos -5` ou `--tipo BRINDE` devolve exit 2 e **nenhuma** linha nova.
- **Fase 1, plano.** `… plano --tenant <sub> --para STANDARD --confirmar` grava `PLAN = 'STANDARD'` e `plan-changed` com `{"from":"FREE","to":"STANDARD","by":"operator:<usuário>"}`; a tela de Administração do tenant deixa de dizer "Plano por cota" em até 60 s.
- **Fase 2.** Com um usuário da subaccount do provider que tenha a role collection `MAV Operator`, o app `ctx-operador` lista os tenants, abre um deles, mostra plano, concessões e extrato, e as ações *Mudar plano* e *Conceder crédito* produzem exatamente as linhas acima, com `by = operator:<e-mail do usuário>` e um `ConfigurationModified` no Audit Log Service. O mesmo usuário com token da subaccount de um **assinante** recebe 403 em toda a superfície, mesmo com o escopo.

---

## 2. Modelo de dados

**Sem schema change.** As quatro tabelas do provider já carregam tudo; o que falta é escritor governado.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Tenants` (`tenantId`, `subdomain`, `plan`, `status`) | **Existente** | `db-platform/schema.cds:18` |
| `TenantSettings` | **Existente** (não é tocada) | `db-platform/schema.cds:31` |
| `CreditGrants` (`kind`, `credits`, `grantedAt`, `expiresAt`, `note`) | **Existente** | `db-platform/schema.cds:49` |
| `ProvisioningLog` (`step`, `status`, `detail`, `at`) | **Existente** | `db-platform/schema.cds:61` |
| `ConsumptionCounters` (lido pelo extrato) | **Existente** | `db/schema.cds:958` |
| `createPlatformDb`, `readCreditGrants`, `readTenant`, `listActiveTenants` | **Existente** | `srv/lib/platform-reader.js:40`, `:151`, `:120`, `:177` (nomes estáveis; linhas por função) |
| `TIER_DEFAULTS` (catálogo de tiers do `srv`) | **Existente** | `srv/lib/tenant-settings-registry.js:56` |
| `statement`, `computeBalance` | **Existente** | `srv/lib/credit.js:166`, `:85` |
| `setPlan`, `log`, `PASSOS_COM_VALOR` (sidecar) | **Existente** (referência de contrato; não é alterado) | `mtx/sidecar/lib/platform.js:100`, `:196`, `:194` |
| `createPlatformOperator` | **NOVA (criada neste PLAN)** | `srv/lib/platform-operator.js` |
| `scripts/operador-tenant.js` | **NOVA (criada neste PLAN)** | `scripts/` |
| `OperatorService` (actions/functions) | **NOVA (Fase 2)** | `srv/operator-service.cds` |
| escopo `$XSAPPNAME.Operator`, role template `Operator` | **NOVA (Fase 2)** | `xs-security.json` |
| `apps/ctx-operador`, módulo `mav-ctx-operador` | **NOVA (Fase 2, repo shell)** | `mav-context-engine-shell/` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — um núcleo, duas superfícies; qual superfície entra é decisão de aprovação

O que muda tudo se estiver errado não é "tela ou script": é **onde vive a regra**. Se a validação e a trilha morarem no script, a tela reimplementa; se morarem no handler do serviço, o script reimplementa. A decisão fechada aqui é que ambas vivem em `srv/lib/platform-operator.js`, e as superfícies só traduzem entrada e saída.

| Critério | **A — comando versionado (Fase 1)** | **B — serviço + app no provider (Fase 2)** | C — esperar o billing da Store |
|---|---|---|---|
| Quem usa | Quem tem acesso ao CF | Qualquer pessoa da MAV com a role collection | Ninguém da MAV: só o fluxo de compra |
| Cobre bônus, correção, suporte, tenant de teste | Sim | Sim | **Não** |
| Trilha | `ProvisioningLog` com `by` do parâmetro `--por` | `ProvisioningLog` com o usuário do token **e** Audit Log Service | A do billing |
| Superfície de autenticação nova | Nenhuma | Escopo `Operator` + guarda de subaccount (§3.1.1) | Nenhuma |
| Risco técnico a medir | Nenhum: mesmo padrão das sondas | Requisição de token do provider no `srv` multitenant (§3.1.2) | Confirmação da SAP sobre reporte de uso, inexistente hoje |
| Esforço | ~150 linhas de código + 12 casos | ~400 linhas backend + app UI5 | — |
| Vira parte do outro? | O núcleo é o mesmo que B chama | Reusa 100 % de A | Reusa o núcleo como chamador `store:` |

**Opção C rejeitada como alternativa:** não cobre os atos da MAV e depende de premissa externa não confirmada; ela é um **terceiro chamador** do mesmo núcleo, quando existir.

**Recomendação:** A agora, B em seguida. A fecha a lacuna do runbook em dias e nada dela é descartado; B é a resposta ao problema 3 (acesso) e pede decisão de identidade.

**Decisão pendente do operador na aprovação (P7):** (i) só Fase 1 — as seções §4.4–§4.6 e §9 saem para `PLAN_CTX_OPERADOR_TELA`; (ii) Fase 1 + Fase 2 neste PLAN, em PROMPTs sequenciais; (iii) Fase 2 direta — o script continua existindo como superfície de contingência, porque é ele que o operador usa quando o approuter do provider estiver fora. O PLAN só passa a `Planejado` com essa escolha feita, para que o PROMPT não herde `(ou)`.

#### 3.1.1 Fase 2 — identidade do operador: escopo **e** subaccount

Num app SaaS, os role templates do `xs-security.json` ficam disponíveis para **todo assinante** montar role collection na própria subaccount. Um escopo `Operator` sozinho permitiria a um administrador de cliente conceder crédito a si mesmo. A guarda é dupla, e as duas são do backend:

1. `@requires: 'Operator'` no serviço (escopo novo, referenciado só pelo role template `Operator`, que **não** inclui `Viewer`: operador não é usuário do produto).
2. Handler `before('*')` que compara a zona do token (`req.user.tokenInfo` — o claim exato do JWT é **medido na ETAPA 0 do PROMPT**, a regra é fechada aqui) com a zona da própria aplicação, lida do binding do XSUAA (`identityzone`/`tenantid` das credenciais de `mav-ctx-auth`). Token de outra zona → 403 `operator_wrong_zone`, mesmo com o escopo.

A regra fica registrada em `docs/api/08_Operador.md` e protegida por TC-OPR-10/11. **Não vira ADR**: é aplicação da fronteira já decidida (provider ≠ tenant, ADR-0014) a uma superfície nova, não uma decisão estrutural nova.

#### 3.1.2 Fase 2 — onde o serviço mora: `srv`, sem tocar `cds.db`

| Critério | **`srv` (escolhido)** | sidecar `mtx` |
|---|---|---|
| Já tem escritor do provider e registry de tiers | `platform-reader.js`, `tenant-settings-registry.js` | só espelhos (`TIERS`) por ser auto-contido |
| Já tem o plugin de auditoria e a suíte com `cds.test` | sim | não |
| Consegue calcular o extrato do tenant | sim: `cds.tx({ tenant })` como o worker faz | não: não tem o modelo do tenant servido |
| Risco | requisição com token do provider num app multitenant | nenhum novo |

**Sidecar rejeitado:** fica puro de provisionamento, e não alcança o extrato. **`srv` escolhido com um invariante:** o `OperatorService` **nunca** usa `cds.db` no contexto da requisição (que traria o mtxs a procurar um container para a zona do provider). Provider é lido por `createPlatformDb`; extrato do tenant é lido abrindo `cds.tx({ tenant: <zid do tenant alvo> })` explicitamente, como `srv/lib/credit.js#watch` faz. A ETAPA 0 do PROMPT mede um `GET` autenticado com token do provider contra um service sem acesso a `cds.db`; se o middleware recusar antes do handler, o fallback fechado é montar a superfície como rota Express em `srv/server.js` sob `/operator`, com `xssec` validando o token e os mesmos handlers, e o app consumindo REST em vez de OData.

#### 3.1.3 Costura de extensão — `by` como campo, não como convenção

O núcleo recebe `actor` (`operator:<usuário>`, futuramente `store:<id>`) e o grava em `createdBy`/`modifiedBy` e no `detail` do log. Custo recorrente real: o billing da Store vai escrever aqui. Custo único pago agora: um parâmetro. Check executável: TC-OPR-8 recusa `actor` vazio ou sem prefixo conhecido.

### 3.2 Tabela de corrida — dois escritores de `Tenants.plan`

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `lifecycle.js` → `platform.setPlan` (existente) | por evento: callback de assinatura do SaaS Registry | tenant do callback, plano lido do payload | `plan = <do callback>`, `modifiedBy = 'mtx-sidecar'`, log `plan-changed` |
| `platform-operator.js#setPlan` (novo) | por evento: ato do operador | tenant informado, plano do catálogo | `plan = <pedido>`, `modifiedBy = 'operator:<usuário>'`, log `plan-changed` com `by` |

Nenhum dos dois é periódico; não há corrida no caso comum. Se um callback chegar depois de um ato do operador com plano diferente, **o último vence**, e o `ProvisioningLog` mostra os dois fatos em ordem, com `by` distinto. Divergência **aceita**: o callback representa o contrato de assinatura e deve prevalecer sobre um ajuste manual; o operador vê no log que foi sobrescrito. Mesmo estado terminal para a mesma causa: sem defeito a reconciliar.

### 3.3 Diagrama (ASCII)

```
 Fase 1                          núcleo (srv/lib)                        provider (HDI)
 ┌──────────────────────┐        ┌──────────────────────────┐            ┌───────────────────┐
 │ scripts/operador-    │ ─────▶ │ platform-operator.js     │ ── hdb ──▶ │ Tenants.plan      │
 │ tenant.js (cf ssh)   │        │  resolveTenant(sub|zid)  │            │ CreditGrants (+)  │
 │  ver / plano /       │        │  setPlan  → catálogo     │            │ ProvisioningLog   │
 │  conceder --confirmar│        │  grantCredits → >0, kind,│            │  plan-changed     │
 └──────────────────────┘        │      expiresAt, actor    │            │  credit-granted   │
 Fase 2                          │  log(step, detail{by})   │            └───────────────────┘
 ┌──────────────────────┐        └──────────────────────────┘                     │
 │ ctx-operador (UI5)   │ ─────▶ OperatorService (srv)  ── @requires Operator      │
 │ approuter do provider│        + guarda de zona + Audit Log                      ▼
 └──────────────────────┘        + extrato via cds.tx({tenant})  ◀── credit.js#statement ◀── ConsumptionCounters (tenant)
```

---

## 4. Implementação

### 4.1 `srv/lib/platform-operator.js` — NOVO (núcleo)

```js
'use strict';
/**
 * platform-operator.js — escrita GOVERNADA do plano e das concessões de
 * crédito no container do PROVIDER, em nome de um ator identificado.
 *
 * Único escritor de `CreditGrants` em código. Regras que aqui viram recusa
 * (ADR-0021; comentários de db-platform/schema.cds): concessão positiva e
 * append-only; tier só do catálogo; correção é concessão nova. Toda escrita
 * deixa `ProvisioningLog` com `detail` JSON que carrega `by`.
 *
 * Recebe o `db` de `createPlatformDb` (platform-reader.js) — nunca abre
 * conexão nem usa `cds.db` (finding F14: pool multitenant ignora o binding).
 */
const crypto = require('node:crypto');
const { TIER_DEFAULTS } = require('./tenant-settings-registry');

const T_TENANTS = 'MAV_CONTEXT_PLATFORM_TENANTS';
const T_GRANTS = 'MAV_CONTEXT_PLATFORM_CREDITGRANTS';
const T_LOG = 'MAV_CONTEXT_PLATFORM_PROVISIONINGLOG';
const TIERS = Object.freeze(Object.keys(TIER_DEFAULTS));
const KINDS = Object.freeze(['SUBSCRIPTION', 'PACKAGE', 'BONUS']);
const PACKAGE_MONTHS = 12;                       // ADR-0021 d.6
const ACTOR_RE = /^(operator|store):[^\s]{1,80}$/;

function recusa(code, message) { const e = new Error(message); e.code = code; e.status = 400; return e; }

function createPlatformOperator({ db, actor, now = () => new Date() }) {
  if (!db) throw new Error('platform-operator: db obrigatório');
  if (!ACTOR_RE.test(actor || '')) throw recusa('operator_actor_invalid', `actor '${actor}' deve ser operator:<id> ou store:<id>`);

  async function log(tenantId, step, detail) {
    // Sem dedupe: plan-changed e credit-granted são FATOS datados (mesma
    // decisão de PASSOS_COM_VALOR em mtx/sidecar/lib/platform.js).
    await db.run(
      `INSERT INTO ${T_LOG} (ID, TENANT, STEP, STATUS, DETAIL, "AT") VALUES (?, ?, ?, 'OK', ?, ?)`,
      [crypto.randomUUID(), tenantId, step, JSON.stringify({ by: actor, ...detail }).slice(0, 1000), now()]);
  }

  /** Aceita zid ou subdomain; recusa ambíguo/inexistente/purgado. */
  async function resolveTenant(ref) {
    if (!ref) throw recusa('operator_tenant_required', 'informe --tenant <subdomain|zid>');
    const rows = await db.run(
      `SELECT TENANTID AS "tenantId", SUBDOMAIN AS "subdomain", PLAN AS "plan", STATUS AS "status"
         FROM ${T_TENANTS} WHERE TENANTID = ? OR SUBDOMAIN = ?`, [ref, ref]);
    if (!rows?.length) throw recusa('operator_tenant_not_found', `tenant '${ref}' não existe no provider`);
    if (rows.length > 1) throw recusa('operator_tenant_ambiguous', `'${ref}' casa ${rows.length} tenants — use o zid`);
    if (rows[0].status === 'PURGED') throw recusa('operator_tenant_purged', `tenant '${ref}' está PURGED`);
    return rows[0];
  }

  async function view(ref) {
    const t = await resolveTenant(ref);
    const grants = await db.run(
      `SELECT ID AS "ID", KIND AS "kind", CREDITS AS "credits", GRANTEDAT AS "grantedAt",
              EXPIRESAT AS "expiresAt", NOTE AS "note", CREATEDBY AS "createdBy"
         FROM ${T_GRANTS} WHERE TENANT_TENANTID = ? ORDER BY EXPIRESAT`, [t.tenantId]);
    const trail = await db.run(
      `SELECT STEP AS "step", DETAIL AS "detail", "AT" AS "at" FROM ${T_LOG}
        WHERE TENANT = ? AND STEP IN ('plan-changed','credit-granted') ORDER BY "AT" DESC`, [t.tenantId]);
    return { tenant: t, grants: grants ?? [], trail: trail ?? [] };
  }

  async function setPlan(ref, plan, { note } = {}) {
    if (!TIERS.includes(plan)) throw recusa('operator_plan_unknown', `plano '${plan}' fora do catálogo (${TIERS.join(', ')})`);
    const t = await resolveTenant(ref);
    if (t.plan === plan) return { changed: false, from: t.plan, to: plan, tenantId: t.tenantId };
    const ts = now();
    await db.run(`UPDATE ${T_TENANTS} SET PLAN = ?, MODIFIEDAT = ?, MODIFIEDBY = ? WHERE TENANTID = ?`,
      [plan, ts, actor, t.tenantId]);
    await log(t.tenantId, 'plan-changed', { from: t.plan, to: plan, note: note ?? null });
    return { changed: true, from: t.plan, to: plan, tenantId: t.tenantId };
  }

  /** expiresAt: PACKAGE deriva +12 meses; SUBSCRIPTION e BONUS exigem explícito e futuro. */
  async function grantCredits(ref, { kind, credits, expiresAt, note }) {
    if (!KINDS.includes(kind)) throw recusa('operator_grant_kind_invalid', `tipo '${kind}' fora de ${KINDS.join(', ')}`);
    if (!Number.isInteger(credits) || credits <= 0) throw recusa('operator_grant_credits_invalid', 'créditos: inteiro > 0 (correção é concessão nova, nunca negativa)');
    const ts = now();
    let exp = expiresAt ? new Date(expiresAt) : null;
    if (kind === 'PACKAGE' && !exp) { exp = new Date(ts); exp.setUTCMonth(exp.getUTCMonth() + PACKAGE_MONTHS); }
    if (!exp || Number.isNaN(exp.getTime())) throw recusa('operator_grant_expires_required', `${kind} exige --expira <ISO>`);
    if (exp <= ts) throw recusa('operator_grant_expires_past', 'expiração tem de ser futura');
    if (note && note.length > 255) throw recusa('operator_grant_note_too_long', 'nota até 255 caracteres');
    const t = await resolveTenant(ref);
    const ID = crypto.randomUUID();
    await db.run(
      `INSERT INTO ${T_GRANTS} (ID, CREATEDAT, CREATEDBY, MODIFIEDAT, MODIFIEDBY,
          TENANT_TENANTID, KIND, CREDITS, GRANTEDAT, EXPIRESAT, NOTE)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ID, ts, actor, ts, actor, t.tenantId, kind, credits, ts, exp, note ?? null]);
    await log(t.tenantId, 'credit-granted', { grant: ID, kind, credits, expiresAt: exp.toISOString(), note: note ?? null });
    return { ID, tenantId: t.tenantId, kind, credits, expiresAt: exp };
  }

  return { resolveTenant, view, setPlan, grantCredits, TIERS, KINDS };
}

module.exports = { createPlatformOperator, TIERS, KINDS, PACKAGE_MONTHS };
```

Decisões embutidas: (a) `TIERS` deriva de `TIER_DEFAULTS` do registry — nenhuma lista literal nova; a paridade com o espelho do sidecar já é conferida por `test/lib/test-sidecar-lifecycle.js`; (b) a idempotência de `setPlan` espelha a do sidecar (mesmo valor → sem escrita, sem log); (c) a expiração de `PACKAGE` é derivada e a dos outros dois tipos é exigida — o SQL do runbook deixava `BONUS` "a critério", e critério sem registro vira concessão eterna.

### 4.2 `scripts/operador-tenant.js` — NOVO (Fase 1)

Padrão das sondas (`scripts/probe-admin-upsert.js:30-37`): `require('../srv/lib/platform-reader')`, credenciais por `cds.env.requires['platform-db'].credentials`, roda com `cf ssh mav-ctx-srv -c "cd app && node scripts/operador-tenant.js …"`.

```
operador-tenant.js ver      --tenant <subdomain|zid>
operador-tenant.js plano    --tenant <…> --para FREE|STANDARD [--nota "…"] --por <id> [--confirmar]
operador-tenant.js conceder --tenant <…> --tipo SUBSCRIPTION|PACKAGE|BONUS --creditos <n>
                            [--expira <ISO>] [--nota "…"] --por <id> [--confirmar]
```

- **Dry-run por padrão:** sem `--confirmar`, imprime o que faria (tenant resolvido, valor atual, valor proposto, expiração derivada) e sai 0 sem escrever.
- `--por` é obrigatório nas escritas e vira `actor = operator:<id>`; ausente → exit 2 antes de conectar.
- Recusa do núcleo → mensagem com o `code` e exit 2; sucesso → exit 0 com resumo e a lembrança dos 60 s do cache no caso do plano; binding indisponível → exit 3.
- `ver` imprime plano, status, concessões (FIFO por expiração, com total vigente) e a trilha. **Não calcula saldo**: o saldo derivado é do extrato (`getCreditStatement`) e o script manda conferir lá — duplicar a conta aqui violaria a sede única do cálculo (`srv/lib/credit.js`).
- Sem emissão ao Audit Log Service: fora de requisição não há contexto de auditoria; a trilha da Fase 1 é o `ProvisioningLog` com `by`. A Fase 2 emite os dois.

### 4.3 Runbook e plano de testes

`RUNBOOK_DEV_HANA_FREE.md` §5.6 "Upgrade / downgrade" e §5.7 "Conceder crédito": o comando substitui o `UPDATE` e o `INSERT`; os `SELECT` de conferência ficam. `PLANO_DE_TESTES_CTX.md` TM-CONS-09 passo 1–2 e TM-CONS-11 passo 1 e 6 passam a citar o comando.

### 4.4 Fase 2 — `srv/operator-service.cds` e `srv/operator-service.js` — NOVOS

```cds
@requires: ['Operator']
@path: '/operator'
service OperatorService {
  type TenantRow    { tenantId: String(36); subdomain: String(256); plan: String(20); status: String(12); subscribedAt: Timestamp; }
  type GrantRow     { ID: UUID; kind: String(12); credits: Integer; grantedAt: Timestamp; expiresAt: Timestamp; note: String(255); createdBy: String(255); }
  type TrailRow     { step: String(64); detail: String(1000); at: Timestamp; }
  type TenantView   { tenant: TenantRow; grants: array of GrantRow; trail: array of TrailRow; statement: CreditStatement; }
  function listTenants()                                   returns array of TenantRow;
  function getTenant(ref: String(256))                      returns TenantView;
  action   setTenantPlan(ref: String(256), plan: String(20), note: String(255))   returns TenantRow;
  action   grantCredits(ref: String(256), kind: String(12), credits: Integer,
                        expiresAt: Timestamp, note: String(255))                  returns GrantRow;
}
```

`CreditStatement` é o tipo já exposto por `MainService` (`srv/service.cds`, `CreditStatement`/`CreditLine`) — reutilizado por `using`, não copiado. Handlers: `before('*')` com a guarda de zona (§3.1.1); `actor = 'operator:' + req.user.id`; `getTenant` monta `statement` com `credit.statement(deps, { tenant: <zid alvo> })` dentro de `cds.tx({ tenant })`; `setTenantPlan`/`grantCredits` chamam o núcleo e emitem `audit.log('ConfigurationModified', …)` com `dataObject.type` `mav.context.platform.Tenants` / `mav.context.platform.CreditGrants`, no mesmo molde de `srv/service.js:1895-1899`. **Nenhum handler toca `cds.db` no contexto da requisição** (§3.1.2).

### 4.5 Fase 2 — `xs-security.json`

```json
{ "name": "$XSAPPNAME.Operator",
  "description": "MAV — operação do provider (plano e crédito de assinantes). Atribuir SOMENTE na subaccount do provider; fora dela o serviço recusa pela zona do token." }
…
{ "name": "Operator", "description": "MAV Context Engine — operador do provider",
  "scope-references": ["$XSAPPNAME.Operator"] }
```

Sem `Viewer` no template: o operador não navega no produto do cliente. A role collection `MAV Operator` é criada **só** na subaccount do provider (ato do operador, runbook).

### 4.6 Fase 2 — doc de API e coleção

`docs/api/08_Operador.md` (contrato, guarda de zona, códigos `operator_*`) e `docs/api/requests/operador.http` entram **na mesma janela** do PROMPT (PLAN_GUIDE §5.2); `docs/api/guide.md` ganha a linha do documento novo.

---

## 5. Testes

### 5.1 Cenários

Suíte nova `test/lib/test-platform-operator.js` (node puro, dublê de `db.run` que grava SQL e parâmetros — molde de `test/lib/test-platform-reader.js`). Fase 2 em `test/integration/test-operator-service.js` (`cds.test`, auth mockada com usuários de duas zonas).

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-OPR-1 | Conceder PACKAGE deriva 12 meses | tenant ACTIVE | `grantCredits(sub, {kind:'PACKAGE', credits:500})` | INSERT com `EXPIRESAT = now + 12 meses`, `CREATEDBY = actor`; log `credit-granted` com `by`, `kind`, `credits`, `expiresAt` |
| TC-OPR-2 | Crédito ≤ 0 recusado | idem | `credits: 0` e `credits: -5` | `operator_grant_credits_invalid`; **zero** `INSERT` no dublê |
| TC-OPR-3 | Tipo fora do enum | idem | `kind: 'BRINDE'` | `operator_grant_kind_invalid`; zero SQL de escrita |
| TC-OPR-4 | BONUS/SUBSCRIPTION sem expiração | idem | `kind:'BONUS'` sem `expiresAt` | `operator_grant_expires_required` |
| TC-OPR-5 | Expiração no passado | idem | `expiresAt: ontem` | `operator_grant_expires_past` |
| TC-OPR-6 | Plano do catálogo, mudança real | tenant FREE | `setPlan(sub, 'STANDARD')` | `UPDATE … PLAN='STANDARD', MODIFIEDBY=actor`; log `plan-changed {from:'FREE', to:'STANDARD', by}` |
| TC-OPR-7 | Plano igual é no-op; plano desconhecido recusado | tenant STANDARD | `setPlan(sub,'STANDARD')`; `setPlan(sub,'GOLD')` | `{changed:false}` sem SQL de escrita; `operator_plan_unknown` |
| TC-OPR-8 | Ator inválido | — | `createPlatformOperator({db, actor:''})`, `actor:'vinicius'` | `operator_actor_invalid` na construção; nenhuma conexão usada |
| TC-OPR-9 | Tenant por subdomain, por zid, ambíguo, purgado, inexistente | 2 tenants + 1 PURGED | `resolveTenant(…)` | zid e subdomain resolvem a mesma linha; ambíguo → `operator_tenant_ambiguous`; PURGED → `operator_tenant_purged`; inexistente → `operator_tenant_not_found` |
| TC-OPR-10 | Catálogo deriva do registry (proibitivo) | — | leitura de `TIERS` | `deepStrictEqual(TIERS, Object.keys(TIER_DEFAULTS))`; **mutação**: lista literal em `platform-operator.js` derruba o caso |
| TC-OPR-11 | Script: dry-run não escreve | dublê | `plano … --para STANDARD` sem `--confirmar` | exit 0; zero SQL de escrita; saída contém "faria" |
| TC-OPR-12 | Script: `--por` obrigatório na escrita | — | `conceder …` sem `--por` | exit 2 antes de `createPlatformDb` (dublê não instanciado) |
| TC-OPR-13 *(Fase 2)* | Escopo sem zona não basta | usuário com `Operator`, zona ≠ provider | `POST /operator/grantCredits` | 403 `operator_wrong_zone`; zero escrita |
| TC-OPR-14 *(Fase 2)* | Zona certa sem escopo | usuário do provider sem `Operator` | idem | 403 (CAP `@requires`) |
| TC-OPR-15 *(Fase 2)* | Ato emite auditoria | usuário válido | `setTenantPlan` | `ConfigurationModified` no dublê do `audit-log` com `dataObject.type = mav.context.platform.Tenants`; `actor = operator:<id do usuário>` |
| TC-OPR-16 *(Fase 2, proibitivo)* | Handler não toca `cds.db` | — | grep estrutural do arquivo | `grep -c "cds.db\|cds.tx(req)" srv/operator-service.js` → 0 (tx explícita só com `{ tenant }`) |

### 5.2 Cadeia de observação — a concessão chega ao saldo do tenant

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Operador roda o comando com `--confirmar` (Fase 1) ou clica *Conceder* (Fase 2) | stdout: `concedido: PACKAGE 500 cr até <ISO> (grant <ID>)`, exit 0 / resposta 200 da action com `ID` | exit 2 → mensagem com `operator_*`: entrada inválida; exit 3 → binding do provider indisponível |
| 2 | **SQL bruto** — concessão gravada | `SELECT KIND, CREDITS, EXPIRESAT, CREATEDBY FROM MAV_CONTEXT_PLATFORM_CREDITGRANTS WHERE ID = '<ID>'` → `('PACKAGE', 500, now+12m, 'operator:<id>')` | vazio → INSERT não comitou (log do comando) |
| 3 | **SQL bruto** — trilha | `SELECT STEP, DETAIL FROM MAV_CONTEXT_PLATFORM_PROVISIONINGLOG WHERE TENANT = '<zid>' ORDER BY "AT" DESC` → primeira linha `credit-granted` com o JSON | ausente → `log()` falhou depois do INSERT: defeito no núcleo |
| 4 | Extrato do tenant recalcula | `POST /main/getCreditStatement` (usuário do tenant) → `balance` = anterior + 500 (se vigente e antes do FIFO consumir) | igual → `readCreditGrants` não viu a linha: conferir `TENANT_TENANTID` |
| 5 | Tela | Administração → Consumo e crédito: "Saldo" sobe 500; se estava `Esgotado`, no tick seguinte do `credit-watch` (≤ 10 min) a faixa some e o fator volta a 1 | saldo certo e faixa persiste > 20 min → `credit-watch` não rodou (log do worker) |
| 6 | Plano (variante) | `SELECT PLAN FROM MAV_CONTEXT_PLATFORM_TENANTS WHERE TENANTID='<zid>'` → novo valor; em ≤ 60 s a tela troca "Plano por cota" por saldo | tela não muda após 60 s → cache `tenant-plan` (TTL) ou `srv` com instância defasada |
| 7 | *(Fase 2)* Auditoria | Audit Log Viewer do provider: `ConfigurationModified` com `mav.context.platform.CreditGrants` e o usuário | ausente → outbox do `audit-log` não flushou: requisição falhou depois da escrita? conferir 2 e 3 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Requisição com token do provider recusada pelo middleware multitenant do `srv` antes do handler (Fase 2) | `OperatorService` inalcançável | Medição na ETAPA 0 do PROMPT; fallback fechado em §3.1.2 (rota Express + `xssec`) |
| R2 | Role template `Operator` visível aos assinantes | admin de cliente se autoconcede o papel | Guarda de zona (§3.1.1) + TC-OPR-13 proibitivo; descrição do escopo avisa |
| R3 | Dois escritores de `plan` (callback e operador) | ajuste manual sobrescrito por callback | Aceito e documentado (§3.2); `by` no log torna visível |
| R4 | Núcleo no `srv` e espelho `TIERS` no sidecar divergem | plano aceito num lado e recusado no outro | Núcleo deriva do registry; paridade sidecar × registry já coberta por `test-sidecar-lifecycle.js`; TC-OPR-10 proíbe lista literal nova |
| R5 | Script rodado fora do droplet com credenciais coladas | vazamento de credencial em histórico de shell | Script só lê `cds.env.requires['platform-db']`; sem flag de credencial; runbook prescreve `cf ssh` |
| R6 | `ver` recalcular saldo por conta própria e divergir do extrato | operador toma decisão sobre número errado | `ver` não calcula saldo (§4.2); Fase 2 usa `credit.statement`, a mesma função da tela |
| R7 | Concessão criada para tenant que acabou de ser purgado | crédito órfão | `resolveTenant` recusa `PURGED` (TC-OPR-9); `INACTIVE` é aceito de propósito (recarga durante a carência de unsubscribe é legítima) |
| R8 | Texto do runbook §5.6/§5.7 ficar em desacordo com o comando | operador volta ao SQL cru | Etapa própria de docs (§8) e checklist grepável |

---

## 7. Checklist

- [ ] `grep -n "function createPlatformOperator" srv/lib/platform-operator.js` → 1 hit
- [ ] `grep -c "Object.keys(TIER_DEFAULTS)" srv/lib/platform-operator.js` → 1; `grep -cE "\['FREE'|\"FREE\"" srv/lib/platform-operator.js` → 0 (nenhuma lista literal de tiers)
- [ ] `grep -c "credit-granted" srv/lib/platform-operator.js` → ≥ 1; `grep -c "UPDATE MAV_CONTEXT_PLATFORM_CREDITGRANTS\|DELETE FROM MAV_CONTEXT_PLATFORM_CREDITGRANTS" srv/lib/platform-operator.js` → 0
- [ ] `grep -n "createPlatformOperator" scripts/operador-tenant.js` → ≥ 1 (call site do núcleo); `grep -c "\-\-confirmar" scripts/operador-tenant.js` → ≥ 2 (parse + dry-run)
- [ ] `grep -c "cds.db" scripts/operador-tenant.js srv/lib/platform-operator.js` → 0
- [ ] `node --check srv/lib/platform-operator.js && node --check scripts/operador-tenant.js` sem erro
- [ ] `node test/lib/test-platform-operator.js` → 0 fail; mutação de TC-OPR-10 (lista literal) derruba o caso
- [ ] `grep -n "operador-tenant.js" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → hits em §5.6 e §5.7; `grep -c "INSERT INTO MAV_CONTEXT_PLATFORM_CREDITGRANTS" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → 0
- [ ] `grep -n "operador-tenant.js" docs/tests/PLANO_DE_TESTES_CTX.md` → hits em TM-CONS-09 e TM-CONS-11
- [ ] `npm run lint` (inclui `check-exports-sem-consumidor`: `TIERS`/`KINDS`/`PACKAGE_MONTHS` com leitor) e `npm run lint:docs` → exit 0
- [ ] Runtime Fase 1 (DEV): elos 1–6 da §5.2 observados com output real, colados no anexo `docs/work/anexos/PLAN_CTX_OPERADOR_PLANO_E_CREDITO/`
- [ ] *(Fase 2)* `grep -n '"\$XSAPPNAME.Operator"' xs-security.json` → escopo + 1 referência no template `Operator`; `grep -c "Viewer" ` na entrada do template `Operator` → 0
- [ ] *(Fase 2)* `grep -c "cds.db\|cds.tx(req)" srv/operator-service.js` → 0; `grep -n "operator_wrong_zone" srv/operator-service.js docs/api/08_Operador.md` → ambos
- [ ] *(Fase 2)* `ls docs/api/08_Operador.md docs/api/requests/operador.http` → presentes; elos 1–7 da §5.2 observados pela tela

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar premissas: greps da §2; linha de base de `npm test` e `npm run lint`; **Fase 2:** medir `GET` com token do provider contra o `srv` (R1) | — |
| 1 | Núcleo (§4.1) | `srv/lib/platform-operator.js` |
| 2 | Suíte TC-OPR-1..10 (§5.1) + mutação de TC-OPR-10 | `test/lib/test-platform-operator.js` |
| 3 | Comando (§4.2) + TC-OPR-11/12 | `scripts/operador-tenant.js`, suíte |
| 4 | Runbook §5.6/§5.7 e plano de testes (§4.3); `ENVIRONMENT_PARAMS` inalterado, declarado | `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/tests/PLANO_DE_TESTES_CTX.md` |
| 5 | Runtime Fase 1 no DEV: `ver` → `plano` dry-run → `plano --confirmar` → `conceder --confirmar` → elos 2–6; anexo | `docs/work/anexos/PLAN_CTX_OPERADOR_PLANO_E_CREDITO/` |
| 6 *(Fase 2)* | Escopo e template (§4.5); serviço e handlers (§4.4); TC-OPR-13..16 | `xs-security.json`, `srv/operator-service.cds`, `srv/operator-service.js`, `test/integration/test-operator-service.js` |
| 7 *(Fase 2)* | Doc de API e coleção na mesma janela (§4.6) | `docs/api/08_Operador.md`, `docs/api/requests/operador.http`, `docs/api/guide.md` |
| 8 *(Fase 2)* | App e módulo do provider (§9); build; role collection no provider (runbook) | repo shell |
| 9 | Rodar suítes e lints dos dois repos; comparar com a linha de base; sincronizar registries de DT | — |

---

## 9. Frontend — app UI5 (Fase 2)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | Repo `mav-context-engine-shell`, mas **fora** do approuter `mav-ctx-shell` (que é servido por assinatura, um por subdomínio de cliente). Módulo novo `mav-ctx-operador`: approuter próprio + app `ctx-operador`, deployado **só na subaccount do provider**, bound ao mesmo `mav-ctx-auth` |
| **Justificativa** | Público: pessoas da MAV. Dados: **cross-tenant** (lista de assinantes, plano e crédito de cada um). Nenhum app do shell do cliente pode mostrar isso, e o shell do cliente não existe na subaccount do provider |
| **Serviços consumidos** | `OperatorService` (`/operator`): `listTenants`, `getTenant`, `setTenantPlan`, `grantCredits` |
| **Roles** | `Operator` (escopo próprio) — sem `Viewer`; a UI lê `/user-api/currentUser` para esconder botões, o backend barra |
| **App de referência** | `apps/ctx-admin` (freestyle, mesma família de tela: cabeçalho com números + tabela + ações com diálogo; usa `_applyStatement` e `_lineLabel` que este app reaproveita para o extrato do tenant) |

### 9.2 Escopo do app

Lista de tenants → página do tenant com plano, concessões, trilha e extrato → dois diálogos: *Mudar plano* e *Conceder crédito*.

**Fora de escopo:**

- Editar ou apagar concessão — não existe (P2); a UI não oferece
- Parâmetros do tenant (`CREDIT_MONTHLY_CAP` etc.) — vivem em `ctx-admin`, são do cliente (TenantAdmin)
- Contadores e histórico de consumo detalhados — vivem em `ctx-admin`; aqui só o extrato resumido que `getTenant` devolve
- Provisionar, desassinar ou purgar tenant — é do sidecar e do SaaS Registry
- Reporte à Store — F8c

### 9.3 Integração com backend

| Nome | Tipo | Uso |
|---|---|---|
| `listTenants()` | Function | tabela inicial: `subdomain`, `plan`, `status`, `subscribedAt` |
| `getTenant(ref)` | Function | página do tenant: `tenant`, `grants[]`, `trail[]`, `statement` (mesmo contrato de `getCreditStatement` — [06 §3](../api/06_Credito_e_Consumo.md)) |
| `setTenantPlan(ref, plan, note)` | Action | diálogo *Mudar plano*; 400 `operator_plan_unknown`; 200 com `TenantRow` |
| `grantCredits(ref, kind, credits, expiresAt, note)` | Action | diálogo *Conceder crédito*; 400 `operator_grant_*`; 200 com `GrantRow` |

Erros seguem o [contrato de erro](../api/00_Contrato_de_Erro.md): `code` estável, mensagem no locale do request. 403 `operator_wrong_zone` → tela "Este acesso só vale na subaccount da MAV", sem retry.

### 9.4 UX

```
┌ Operação do provider ─────────────────────────────────────────────────────┐
│ Tenants (N)                                    [filtro: subdomain/plano]  │
│ ┌──────────────────────────┬────────┬─────────┬───────────────┐          │
│ │ subdomain                │ plano  │ status  │ assinado em   │          │
│ ├──────────────────────────┼────────┼─────────┼───────────────┤          │
│ │ customer-consumer-…      │ STANDARD│ ACTIVE │ 2026-08-07    │  >       │
│ └──────────────────────────┴────────┴─────────┴───────────────┘          │
└───────────────────────────────────────────────────────────────────────────┘
┌ customer-consumer-subaccount ─────────────────────────────────────────────┐
│ Plano STANDARD  [Mudar plano]      Saldo 0 cr · Em débito 436 · Esgotado  │
│ Concessões                          [Conceder crédito]                     │
│ ┌ tipo ─── créditos ─── concedida ─── expira ─── por ─── nota ──────┐      │
│ │ PACKAGE   500        2026-09-24    2027-09-24  operator:vini  …   │      │
│ └───────────────────────────────────────────────────────────────────┘      │
│ Trilha (plan-changed / credit-granted, mais recente primeiro)              │
│ Extrato (mesma tabela do ctx-admin: métrica · regra · unidades · créditos) │
└───────────────────────────────────────────────────────────────────────────┘
 Diálogo Conceder crédito: tipo (PACKAGE default) · créditos (>0) · expira
 (preenchido +12 m para PACKAGE, obrigatório nos outros) · nota · [Conceder]
 → toast "Concedido: 500 cr até 2027-09-24" e recarga da página.
```

Tabelas client-side (dezenas de tenants); ordenação default por `subdomain`. Sem dados: "Nenhum assinante ativo". Erro de carga: faixa com o `code`.

### 9.5 Fluxo inicial do usuário

1. Approuter do provider autentica no XSUAA da MAV; `/user-api/currentUser` devolve escopos.
2. Sem escopo `Operator` → tela só com "Sem permissão" (o backend responderia 403 de qualquer forma).
3. `listTenants()` carrega a tabela; seleção abre a página com `getTenant(ref)`.
4. Ações abrem diálogo; sucesso recarrega `getTenant`.

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| sem `Operator` | nada | nada | tela de "Sem permissão"; 403 no backend |
| `Operator` na zona do provider | tudo | `setTenantPlan`, `grantCredits` | nunca editar/apagar concessão; tenant `PURGED` não aparece nas ações |
| `Operator` fora da zona do provider | nada | nada | 403 `operator_wrong_zone` em tudo |

Plano igual ao atual → o diálogo desabilita *Confirmar*. Mensagem por `code` no bundle i18n (pt/en), paridade conferida por `check-i18n`.

### 9.7 Arquivos e integração no shell

Criar: `apps/ctx-operador/webapp/{manifest.json, Component.js, controller/Operador.controller.js, view/Operador.view.xml, i18n/i18n.properties, i18n/i18n_en.properties}`; `approuter-operador/{xs-app.json, package.json}`; módulos `mav-ctx-operador` (approuter) e `ctx-operador` (html5) no `mta.yaml` do shell, **sem** entrada no `mav-ctx-app-content` do Work Zone nem tile no `ctx-launchpad` (não é app do cliente). Rota do approuter: `^/operator/(.*)$` → destination `mav-ctx-srv` com `forwardAuthToken`. Build `dist/` + `.mtar`, como os demais (`check-dist`). Deploy: **subaccount do provider**, ato do operador (runbook).

### 9.8 Verificação do frontend

- [ ] técnico: `grep -n '"/operator/' apps/ctx-operador/webapp/manifest.json` → datasource; `check-i18n` paridade pt/en; `check-dist` verde
- [ ] integração: `grep -n "mav-ctx-operador\|ctx-operador" mta.yaml` → módulos presentes; `grep -c "ctx-operador" apps/ctx-launchpad/webapp/manifest.json` → 0 (não é tile do cliente)
- [ ] funcional: com `MAV Operator` no provider, listar → abrir tenant → conceder 1 cr BONUS com expiração → linha nova na tabela e no `SELECT` do elo 2; com usuário de assinante e o mesmo escopo, 403 em tudo
