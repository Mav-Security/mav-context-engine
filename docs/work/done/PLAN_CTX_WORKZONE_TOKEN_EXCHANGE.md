# PLAN — Troca de token no Work Zone: o CAP passa a receber o token do TENANT do usuário, com as role collections do CONSUMER

**TL;DR:** O contrato de URL entregou a chamada no lugar certo e o CAP a recusa com **401**: o approuter gerenciado repassa o token de login do *launchpad* cru (fluxo ENV — `configuration.destinations` com `forwardAuthToken`), a audiência não é o `mav-ctx-auth`, e o `session-guard` traduz o 401 em um **"Sessão expirada"** enganoso a cada abertura de app. Esta frente troca o fluxo por **troca de token real** (`OAuth2UserTokenExchange`, destination de instância propagada pela assinatura): o CAP passa a receber um token emitido pela UAA **do tenant do usuário**, carregando os escopos das role collections atribuídas **no consumer** — nunca no provider. No mesmo pacote, a UI deixa de ler escopos do `user-api` (que no Work Zone só tem os do launchpad) e passa a perguntar ao **backend** (`myScopes()`), pelo mesmo caminho nas duas superfícies. Resultado observável: o app abre no Work Zone **com dados e sem diálogo de sessão**, os botões de Admin aparecem para quem tem Admin no consumer, e o standalone continua funcionando **sem depender de nada disso**.
**Status:** Executado *(aprovado pelo operador em 2026-09-01 — "aprovado, gere o prompt"; executado e validado em runtime na mesma data)*
**Dependências:** `DT-CTX-WZ-TOKEN-ELO7-01` (esta frente a fecha — evidência medida na [CONSOLIDADA §17](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md)) · [PLAN_CTX_WORKZONE_URLS_RELATIVAS](PLAN_CTX_WORKZONE_URLS_RELATIVAS.md) (Executado — o contrato de URL é pré-requisito) · [ADR-0013](../../architecture/adr/ADR-0013-ui-hibrida-work-zone.md) (duas superfícies, um artefato) · [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (backend em MTA separado; URL do srv é fixa) · [runbook §8.3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)
**Escopo:** Shell (`mta.yaml`: módulos `mav-ctx-app-content` e `mav-ctx-destination-content`; `apps/shared/user-scopes.js`; `tools/test-user-scopes.js` novo) | Backend CAP (`srv/service.cds` + `srv/service.js`: function `myScopes()`; `test/lib/`) | Docs (runbook, registries). **Sem schema change; sem app novo; sem mudança no approuter standalone.**
**Arquivos afetados:**
- `mav-context-engine-shell/mta.yaml` — `mav-ctx-app-content.config.destinations` **perde** `mav-ctx-srv` (o `ui5` e o `HTML5Runtime_enabled` ficam); `mav-ctx-destination-content.content` **ganha** `instance.destinations` com a destination de troca
- `mav-context-engine/srv/service.cds` — **NOVA** `function myScopes() returns many String` (`@requires: ['Viewer']`, molde do `listSystemTypes`, `:385`)
- `mav-context-engine/srv/service.js` — handler do `myScopes` ao lado do `listSystemTypes` (`:2363`)
- `mav-context-engine-shell/apps/shared/user-scopes.js` — escopos passam a vir de `AppUrl.odata() + "myScopes()"`; `user-api` fica só para identidade (nome/e-mail)
- `mav-context-engine-shell/tools/test-user-scopes.js` — **NOVO**, no `check:front`
- `mav-context-engine/test/lib/` — casos do `myScopes` (molde `test-authz.js`)
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3 · `docs/debt/*` · `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`
- [`anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/`](../anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/README.txt) — `navegador.js` + `login.js` (cliente OAuth por HTTP usado na prova da frente anterior; o executor reusa para a prova autenticada)

> ### ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-01
>
> **O que ficou provado.** No Work Zone, sob `/<appHostId>.mavctxengine.<app>/~c11c3d06-…~/`: `$metadata` **200 EDMX**, `listSystemTypes()` **200 JSON**, `myScopes()` **200 `{"value":["Viewer","Admin","TenantAdmin"]}`** — os três eram **401** antes. A exigência inviolável (**P1**) foi medida **no destino**, não declarada: `cf logs mav-ctx-srv` durante a chamada mostra `"tenant_subdomain":"customer-consumer-subaccount"` e `"tenant_id":"90ea880a-45db-4c36-a2c9-59634e2e9715"` — diferente de `bb8e6a70-…`, o subaccountId do provider. O standalone repetiu o baseline inteiro (10 casos + `HEAD` com `x-csrf-token: Fetch` + `myScopes()`), inclusive o negativo `/foo/odata/…` → **404**. Elo final observado pelo operador: *"ambos apps funcionaram tanto no workzone quanto no approuter custom"*, sem o diálogo "Sessão expirada". Fechada `DT-CTX-WZ-TOKEN-ELO7-01` ([RESOLVIDA §28](DIVIDA_TECNICA_RESOLVIDA.md)).
>
> **O que a execução ensinou — e o PLAN não previa.** Tirar `mav-ctx-srv` do `configuration.destinations` era **necessário e insuficiente**: o lookup do nível 4 (`path-rewriter.js:106-109`) é assinado por `getDestinationServiceCredentials()` (`destination-token-handler.js:175-192`), a instância de destination **da própria SAP**, a menos que a metadata do app carregue `com.sap.service-credentials.destination`. Medido: a metadata trazia só `["html5-apps-repo"]`. Só depois de levar as service keys do `mav-ctx-destination` e do `mav-ctx-auth` para `mav-ctx-app-content.requires` — metadata virando `["html5-apps-repo","destination","xsuaa"]` — o 401 virou 200. **Um desenho certo no papel teria ficado inerte indefinidamente.**
>
> **A segunda lição foi de schema.** O deployer de conteúdo do MTA é mais estreito que a API do destination service: três deploys de ~6 min cada morreram um campo por vez (`Property [ProxyType] is not editable` → `[Type]` → `[tokenServiceURLType]`), enquanto a **mesma** destination criada via API aceitou os três (`POST → 201`). Consequência de desenho: `tokenServiceURLType: Common`, que este PLAN tratava como obrigatório para P1, **não é declarável** — a garantia deixou de ser declarativa e passou a ser **medida** (o `replaceUserToken` usa o `ext_attr.zdn` do token de login, `token-utils.js:201-207`). O 1º deploy falho ainda **desbindou o `mav-ctx-destination` do `mav-ctx-shell`** antes de parar; o estado foi medido na hora e restaurado.
>
> **Resíduo:** `DT-CTX-WZ-403-SEM-PAPEL-01` (Baixa) — o caso do usuário **sem** role collection não foi observado na tela por não haver 2º usuário de teste; coberto por leitura (`@requires: ['Viewer']`) e por teste (`TC-TOK-c`, `TUS-3`).

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Role collections SEMPRE do consumer, nunca do provider** (operador, 2026-09-01) | A troca de token acontece na UAA do **tenant do token do usuário** (`tokenServiceURLType: Common`). Proibido fixar a UAA do provider na destination; um token de tenant do provider chegando ao CAP em request de assinante é defeito, não fallback |
| P2 | **Os dois caminhos funcionam independentes um do outro** (operador, 2026-09-01) | Standalone usa as destinations do **env do shell** (`mta.yaml:114-116`) e não é tocado; Work Zone usa a destination de **instância** propagada pela dependência `destinations: true` da assinatura (preset do sidecar, propagação provada em 2026-08-28). Acoplamento só de deploy (mesmo MTA), nunca de runtime |
| P3 | **O standalone é o caminho padrão e não pode degradar** | Retrocompatibilidade **bloqueante** com a bateria autenticada da frente anterior (302/200/200, `$metadata` 200 EDMX, dados 200, `/foo/odata/…` 404) |
| P4 | **Um artefato, sem fork** (ADR-0013) | A fonte dos escopos da UI é a MESMA nas duas superfícies: o backend (`myScopes()` via `AppUrl.odata()`). Proibido `if (workzone)` ou fonte por superfície |
| P5 | **O serviço inteiro já exige `Viewer`** (`srv/service.cds:29` — `@requires: ['Viewer']` no service) | Usuário sem role collection no consumer toma **403** em qualquer endpoint, inclusive `myScopes` — que o `user-scopes` já trata como fail-closed (UI somente leitura). Nenhuma anotação nova é necessária para esse caso; a semântica sai de graça |
| P6 | **`curl` sem sessão não discrimina** (F11 da frente anterior); usuário de teste autorizado pelo operador, com rotação prevista | A prova é o fluxo OAuth autenticado (`anexos/…/login.js`); credenciais **só** por variável de ambiente; o diálogo "Sessão expirada" só se prova no navegador do operador |
| P7 | **`configuration.destinations` é estampado no UPLOAD; caches do gerenciado têm TTL 300 s** (medido na frente anterior) | Remover `mav-ctx-srv` do config **exige redeploy do app-content** e espera de ≥5 min antes de qualquer veredito; a metadata do repositório é a fonte de verdade do que está valendo |
| P8 | **Build/deploy pela junção ASCII com `mbt` global** (pitfalls §4.15); git é do operador; guarda nova exige teste que falha sem ela | Convenções `tools/check-*.js` (shell) e `test/lib` + `scripts/run-all-tests.js` (engine) |

*(Sem §0.1 — nenhuma premissa herdada a corrigir: o mecanismo do defeito foi medido nesta sessão, não herdado.)*

---

## 1. Contexto

### 1.1 Estado atual

**O fluxo do 401, medido em 2026-09-01** (sessão real do usuário de teste, fluxo OAuth por HTTP):

- O app renderiza no Work Zone e pede `…/<appHostId>.mavctxengine.<app>/~<deployId>~/odata/v4/main/…` — a forma certa (contrato de URL entregue).
- O approuter gerenciado resolve `mav-ctx-srv` pela destination **embutida na metadata do app** (`configuration.destinations`, estampada pelo `mav-ctx-app-content` a partir de `mta.yaml:240-242`): `{"forwardAuthToken": true, "name": "mav-ctx-srv", "url": "…mav-ctx-srv.cfapps.us10-001…"}` — fluxo **ENV, sem troca**.
- O token repassado é o de login do *launchpad*; o `xssec` do CAP (bindado ao `mav-ctx-auth`) recusa a audiência → **401** `Unauthorized` (text/plain, 12 B, sem `www-authenticate`, com `x-vcap-request-id`).
- **Contraste que fecha o diagnóstico:** o MESMO usuário no `user-api/currentUser` tem **4 escopos no standalone** (`mav-context-engine-dev!t692087.Viewer`, `.Admin`, `.TenantAdmin`, `openid`) e **3 no Work Zone, nenhum do produto** — o token do WZ é do xsapp do launchpad.
- O `session-guard` vê 401 numa rota de dados e abre **"Sessão expirada"** — mensagem enganosa: a sessão do launchpad está viva (`apps/shared/session-guard.js`, gatilho de 401 correto por desenho; quem mente é a causa).
- **No standalone tudo funciona** porque a sessão já é do `mav-ctx-auth`: o `forwardAuthToken` do env do shell (`mta.yaml:114-116`) repassa um token que o CAP aceita — com os escopos das role collections do **consumer** (medido).

**A UI:** `apps/shared/user-scopes.js` lê os escopos do `user-api/currentUser` (`:38`, via `AppUrl.userApi()`) e recorta o prefixo do xsappname; consumidores em 4 apps (`ctx-matrices/Component.js:68`, `ctx-onboarding/Wizard.controller.js:87`, `ctx-rules/Component.js:54` e `RuleObjectPage.controller.js`). No Work Zone isso cai em fail-closed mesmo com a troca de token do backend, porque o `user-api` é servido pelo approuter com o token da sessão do launchpad.

**O backend:** `MainService` (`srv/service.cds`) com `@requires: ['Viewer']` no serviço (`:29`) e funções como `function listSystemTypes() returns many SystemTypeEntry` com `@(requires: ['Viewer'])` (`:385`); handler em `srv/service.js:2363`. Papéis do produto: `Viewer`, `Admin`, `TenantAdmin` (`xs-security.json`, sem `granted-apps`). A service key `mav-ctx-auth-key` **já é criada** pelo `mav-ctx-destination-content` (`mta.yaml:319-321`), hoje usada só para a destination de subaccount.

### 1.2 Problema

Dois sintomas, uma causa. (1) **Todo dado do produto falha no Work Zone com 401**, e cada abertura de app mostra "Sessão expirada" — o produto parece quebrado exatamente na superfície de conveniência que acabou de passar a funcionar. (2) **Os botões de Admin nunca aparecem no Work Zone**, mesmo para quem tem Admin no consumer, porque a UI pergunta os escopos ao token errado. A causa única: nenhum ponto do caminho Work Zone→CAP **troca** o token do launchpad por um token do `mav-ctx-auth` no tenant do usuário. Corrigir com `granted-apps` amarraria o `xs-security.json` ao xsappname do launchpad (gerenciado pela SAP); corrigir com o token do provider violaria a P1.

### 1.3 Objetivo (verificável)

- **Work Zone (sessão real do usuário de teste):** `GET …/~<deployId>~/odata/v4/main/$metadata` → **200 EDMX**; `listSystemTypes()` → **200 JSON**; `myScopes()` → **200** com `value` contendo `Viewer`/`Admin`/`TenantAdmin` (os papéis atribuídos **no consumer**); tela do `ctx-runs` com dados e **sem** "Sessão expirada" (observação do operador).
- **Tenant certo:** o token que chega ao `mav-ctx-srv` tem `zid` do **consumer** (conferível em `cf logs mav-ctx-srv --recent` durante a chamada).
- **Standalone intacto:** a bateria autenticada da frente anterior repete idêntica (inclusive `myScopes()` → 200 com os mesmos papéis).
- **Estático:** metadata do repositório **sem** `mav-ctx-srv` em `configuration.destinations` (só `ui5`) e **com** `HTML5Runtime_enabled: true`; `npm run lint` (shell) e `npm test` (engine) verdes sem regressão; `check-urls` R0–R7 verdes (o `user-scopes` novo continua sem literal raiz-absoluto).
- **Registro:** `DT-CTX-WZ-TOKEN-ELO7-01` fechada com prova; runbook §8.3 atualizado.

---

## 2. Modelo de dados

**Sem schema change.** A função nova é de serviço (não persiste nada).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `config.destinations` com `mav-ctx-srv` embutida | **Existente (será removida)** | shell: `grep -n "forwardAuthToken: true" mta.yaml` → linha no bloco do `mav-ctx-app-content` (`:242`) |
| `content.instance.destinations` no destination-content | **NOVA (criada neste PLAN)** | shell: `grep -c "instance:" mta.yaml` → hoje 0 no módulo |
| Service key `mav-ctx-auth-key` | **Existente** | shell: `grep -n "mav-ctx-auth-key" mta.yaml` → `:321` |
| Destinations do env do standalone | **Existente (intocada)** | shell: `grep -n '"mav-ctx-srv"' mta.yaml` → `:116` (env), distinta do bloco do app-content |
| `function listSystemTypes` (molde) | **Existente** | engine: `grep -n "function listSystemTypes" srv/service.cds` → `:385`; handler `srv/service.js:2363` |
| `function myScopes` | **NOVA (criada neste PLAN)** | engine: `grep -c "myScopes" srv/service.cds` → hoje 0 |
| `@requires: ['Viewer']` no serviço | **Existente** | engine: `grep -n "@requires: \['Viewer'\]" srv/service.cds` → `:29` |
| `user-scopes.js` lendo escopos do user-api | **Existente (será mudado)** | shell: `grep -n "scopesFrom" apps/shared/user-scopes.js` → 2 hits hoje |
| `tools/test-user-scopes.js` | **NOVO (criado neste PLAN)** | shell: `ls tools/test-user-scopes.js` → hoje falha |
| `test/lib/test-authz.js` (molde de teste) | **Existente** | engine: `ls test/lib/test-authz.js` |
| `anexos/…/{navegador.js,login.js}` | **NOVOS (copiados neste PLAN)** | engine: `wc -l docs/work/anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/*.js` |

---

## 3. Arquitetura — decisões

### 3.1 A decisão central: de onde vem o token que o CAP recebe no Work Zone

| Critério | **A — troca de token real (`OAuth2UserTokenExchange`, escolhida)** | B — `granted-apps` para o xsapp do launchpad | C — manter `forwardAuthToken` (estado atual) | D — token técnico (client_credentials) |
|---|---|---|---|---|
| Role collections do CONSUMER (P1) | ✓ — a UAA do tenant do usuário emite o token com os escopos atribuídos lá | ✓, mas o token continua sendo do client do launchpad | ✗ — 401 antes de qualquer escopo | ✗✗ — perde o usuário e o tenant; quebraria isolamento |
| Depende de identidade de terceiro | Não | **Sim** — o xsappname do runtime do Work Zone é gerenciado pela SAP, pode variar/rotacionar | Não | Não |
| Mexe no `xs-security.json` (superfície de segurança) | Não | Sim | Não | Não |
| Padrão SAP documentado para launchpad→backend cross-app | **Sim** (destination com user token exchange) | Parcial (era o padrão do Portal Neo/CF antigo) | Só para mesmo-xsuaa | Não para chamadas de usuário |
| Efeito no standalone | Nenhum (P2) | Nenhum | — | — |

**B rejeitada** como via principal (amarra a segurança a um identificador da SAP); fica registrada como fallback se a troca esbarrar em limitação de plataforma. **C é o defeito. D viola isolamento.** **A escolhida** — invariantes que a protegem: `tokenServiceURLType: Common` (a troca segue o tenant do token, P1) e a destination vive na **instância** `mav-ctx-destination`, propagada pela dependência da assinatura (P2 — nenhum passo manual por consumer).

### 3.2 A fonte dos escopos da UI

| Critério | **A — backend `myScopes()` via `AppUrl.odata()` (escolhida)** | B — `user-api/currentUser` (estado atual) | C — `granted-apps` enriquecendo o token do launchpad |
|---|---|---|---|
| Correta nas DUAS superfícies (P4) | ✓ — mesmo código, e reflete o token que o **backend** vê (a autorização que vale) | ✗ no WZ (token do launchpad, medido: 0 escopos do produto) | ✓ no WZ, mas com o custo do 3.1-B |
| Usuário sem role collection | 403 → fail-closed já existente (P5) | fail-closed por acidente | idem B |
| Fragilidade | some o recorte de prefixo do xsappname no cliente | recorte de prefixo manual | — |

**A escolhida.** `user-api` continua sendo a fonte da **identidade** (nome/e-mail/avatar — correto nas duas superfícies); só os **escopos** mudam de fonte.

### 3.3 Tabela de corrida — resolução da destination `mav-ctx-srv` por superfície

| Superfície | ANTES | DEPOIS | Δ |
|---|---|---|---|
| **Standalone** (env do shell, `mta.yaml:114-116`) | env `destinations` do próprio approuter → `forwardAuthToken` do token **do `mav-ctx-auth`** (sessão própria) | idem — **nenhuma linha muda** | = |
| **Work Zone** (approuter gerenciado) | 1º lugar onde o nome resolve: `configuration.destinations` da metadata (ENV, sem troca) → **401** | a embutida some da metadata (redeploy do app-content); o nome resolve nas destinations do **destination service** — instância da assinatura antes de subaccount (`business-service-utils.js:530-551`: `instanceDestinations.concat(subaccountDestinations)`, primeira vence) → **troca de token** | MUDOU (objetivo) |
| Work Zone, consumer com destination de **subaccount** homônima | mascarada pela embutida | a de **instância** vence pela ordem do concat — HIPÓTESE de precedência → TC-TOK-11 | a medir |

**Quem chega primeiro no caso comum:** no standalone nada corre — o env é consultado antes de qualquer destination service e não muda. No Work Zone, a janela perigosa é o **cache** (P7): metadata velha ainda com a embutida → continua 401 por até 5 min + até o redeploy; por isso a validação lê a metadata antes de medir o 401.

### 3.4 PROVADO × HIPÓTESE

**PROVADO (2026-09-01):** o mecanismo do 401 (fluxo ENV; destination embutida com `forwardAuthToken` lida da metadata); o contraste de escopos consumer/launchpad; a independência das duas declarações de destination; a propagação da dependência `destinations` da assinatura; `mav-ctx-auth-key` existente; `@requires: ['Viewer']` no serviço; fail-closed do `user-scopes`.

**HIPÓTESE → vira teste:** H1 a troca `OAuth2UserTokenExchange` com `tokenServiceURLType: Common` emite token no tenant do **usuário** (TC-TOK-08: `zid` no log do srv); H2 a precedência instância>subaccount após remover a embutida (TC-TOK-11); H3 o client do `mav-ctx-auth` aceita o grant JWT-bearer sem configuração extra (TC-TOK-07; se falhar com `invalid_grant`, ver §6 R3); H4 função `myScopes` V4 devolve `{"value": […]}` no GET (TC-TOK-04, molde `listSystemTypes` já provado no WZ com 200 pós-troca); H5 o CSRF do approuter gerenciado convive com a destination de troca (TC-TOK-09: POST/`$batch`).

---

## 4. Implementação

### 4.1 Shell `mta.yaml` — módulo `mav-ctx-app-content` (a embutida sai)

```yaml
# ANTES (:236-245)
        HTML5Runtime_enabled: true
        destinations:
          - name: mav-ctx-srv
            url: https://mav-context-engine-cf-dev-mav-context-engine-dev-mav-ctx-srv.cfapps.us10-001.hana.ondemand.com
            forwardAuthToken: true
          - name: ui5
            url: https://ui5.sap.com/1.136.21
# DEPOIS — o `ui5` fica; o `mav-ctx-srv` embutido SAI, com o porquê no comentário:
        HTML5Runtime_enabled: true
        # `ui5` continua embutida (recurso estático, sem token). O `mav-ctx-srv`
        # SAIU daqui de propósito (2026-09-01): embutido, ele força o fluxo ENV —
        # o approuter gerenciado repassa o token de login do LAUNCHPAD cru e o
        # CAP recusa a audiência (401). Sem a entrada, o nome resolve no
        # destination service do assinante, onde a destination de INSTÂNCIA da
        # assinatura (módulo mav-ctx-destination-content) faz a TROCA de token
        # no tenant do usuário. O standalone não passa por aqui: usa o env
        # `destinations` do módulo mav-ctx-shell.
        destinations:
          - name: ui5
            url: https://ui5.sap.com/1.136.21
```

### 4.2 Shell `mta.yaml` — módulo `mav-ctx-destination-content` (a troca entra, propagada pela assinatura)

Acrescentar ao `parameters.content` (hoje só `subaccount:`), usando a service key **já criada** `mav-ctx-auth-key`:

```yaml
      content:
        instance:
          existing_destinations_policy: update
          destinations:
            # Backend CAP para o approuter GERENCIADO (Work Zone). Destination de
            # INSTÂNCIA: viaja com a dependência `destinations` da assinatura e
            # chega a TODO assinante sem passo manual (P2). A troca de token
            # (JWT-bearer) acontece na UAA do TENANT DO TOKEN do usuário —
            # `tokenServiceURLType: Common` — e o token novo sai para o client do
            # mav-ctx-auth com os escopos das role collections do CONSUMER (P1).
            # Nunca trocar para Dedicated: fixaria a UAA do provider.
            - Name: mav-ctx-srv
              Type: HTTP
              ProxyType: Internet
              URL: https://mav-context-engine-cf-dev-mav-context-engine-dev-mav-ctx-srv.cfapps.us10-001.hana.ondemand.com
              Authentication: OAuth2UserTokenExchange
              tokenServiceURLType: Common
              ServiceInstanceName: mav-ctx-auth
              ServiceKeyName: mav-ctx-auth-key
        subaccount:
          # … (bloco existente inalterado)
```

### 4.3 Engine — `srv/service.cds` (ao lado do `listSystemTypes`, `:385`)

```cds
  /**
   * Papéis do produto que o usuário corrente carrega NO TOKEN QUE ESTE SERVIÇO
   * recebeu — a fonte dos escopos da UI nas duas superfícies (norma
   * ui5-frontend §5.6; ADR-0013 "um artefato"). No standalone o token vem da
   * sessão do próprio shell; no Work Zone, da troca de token da destination.
   * A UI usa isto para ESCONDER botão; quem barra continua sendo o `@requires`
   * de cada endpoint. Usuário sem role collection nem chega aqui: o serviço
   * inteiro exige Viewer e o 403 cai no fail-closed do user-scopes.
   */
  @(requires: ['Viewer'])
  function myScopes() returns many String;
```

### 4.4 Engine — `srv/service.js` (ao lado do handler do `listSystemTypes`, `:2363`)

```js
  /** Papéis que a UI pode perguntar — o espelho exato dos role-templates do xs-security.json. */
  const PAPEIS_DO_PRODUTO = ['Viewer', 'Admin', 'TenantAdmin'];
  this.on('myScopes', (req) => PAPEIS_DO_PRODUTO.filter((papel) => req.user.is(papel)));
```

### 4.5 Shell — `apps/shared/user-scopes.js` (escopos do backend, identidade do user-api)

```js
// ANTES: um fetch só (AppUrl.userApi()), escopos recortados do payload por scopesFrom()
// DEPOIS (esqueleto; `scopesFrom` é REMOVIDA — vira código morto):
sap.ui.define(["./app-url"], function (AppUrl) {
  "use strict";
  var _cache = null;
  return {
    load: function () {
      if (_cache) { return _cache; }
      // Identidade (nome/e-mail): o user-api responde nas DUAS superfícies.
      var pIdentidade = fetch(AppUrl.userApi(), { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.json() : {}; })
        .catch(function () { return {}; });
      // Escopos: SEMPRE do backend — é o token que o serviço vê que decide.
      // 403 (sem role collection) e 401 caem no fail-closed do catch.
      var pPapeis = fetch(AppUrl.odata() + "myScopes()", {
        credentials: "same-origin", headers: { Accept: "application/json" }
      }).then(function (r) {
        if (!r.ok) { throw new Error("myScopes respondeu " + r.status); }
        return r.json();
      }).then(function (j) { return (j && j.value) || []; });
      _cache = Promise.all([pIdentidade, pPapeis]).then(function (a) {
        var user = a[0], scopes = a[1];
        return { id: user.name || user.email || "", email: user.email || "",
                 scopes: scopes, is: function (p) { return scopes.indexOf(p) !== -1; } };
      }).catch(function (err) {
        // Fail-closed: sem saber os papéis, trata como somente leitura.
        // eslint-disable-next-line no-console
        console.warn("[user-scopes] sem papéis do backend (" + err.message + ") — assumindo somente leitura");
        return { id: "", email: "", scopes: [], is: function () { return false; } };
      });
      return _cache;
    },
    _reset: function () { _cache = null; }   // só para teste
  };
});
```

Contrato público (`load()` → `{id, email, scopes, is}`) **inalterado** — os 4 consumidores não mudam. `node tools/sync-shared.js` propaga as 7 cópias.

### 4.6 Shell — `tools/test-user-scopes.js` (NOVO, molde `instanciar()` do `test-write.js`)

Casos mínimos (com stub de `AppUrl` `{userApi, odata}` e `fetch` espião): (1) escopos vêm de `AppUrl.odata()+"myScopes()"` e `is('Admin')` responde pelo `value` do backend — **prova de mordida: este caso FALHA contra o `user-scopes.js` antigo**; (2) `myScopes` 403 → fail-closed (`scopes=[]`, `is()` false) mesmo com user-api 200; (3) user-api falhando não derruba os escopos; (4) cache: segundo `load()` não refaz fetch; (5) nenhuma URL montada fora do helper (as chamadas do espião começam pelos valores do stub). Entra no `check:front` após `test-app-url.js`.

### 4.7 Engine — casos no `test/lib/` (molde `test-authz.js`)

(1) usuário com `Viewer` → `myScopes()` = `['Viewer']`; (2) com os três papéis → os três, na ordem de `PAPEIS_DO_PRODUTO`; (3) sem `Viewer` → **rejeitado** pelo `@requires` do serviço (403); (4) **mutação M-TOK-3**: comentar o handler → suíte acusa; **M-TOK-5**: handler devolvendo papel fixo → caso (1) acusa.

### 4.8 Runbook §8.3 e registries

Runbook: a linha de erro conhecida do 401/“Sessão expirada” ganha a causa e a referência à destination de troca; anotar o teste de `zid` por `cf logs`. Registries: fechar `DT-CTX-WZ-TOKEN-ELO7-01` pelo `/close-dt` (RESOLVIDA primeiro); DTs novas só se a execução as criar.

---

## 5. Testes

IDs `TC-TOK-nn`. **G** guarda offline · **H** happy · **F** fallback · **R** retrocompat. Sessão real via `anexos/…/login.js` (credenciais por env). Pré-condição de TODA medição no WZ: metadata do repositório **sem** `mav-ctx-srv` (P7) e ≥5 min pós-deploy.

| ID | Tipo | Setup / ação | Esperado |
|---|---|---|---|
| TC-TOK-01 | G | engine: `npm test` | suíte verde sem regressão; casos novos do `myScopes` presentes (contagem anotada) |
| TC-TOK-02 | G | shell: `node tools/test-user-scopes.js` **contra o user-scopes ANTIGO** (prova de mordida), depois contra o novo | FALHA no antigo (caso 1); verde no novo |
| TC-TOK-03 | G | shell: `npm run lint` na junção | exit 0 (inclui `check-urls` R0–R7 — o user-scopes novo não introduz literal; `check-shared` md5 das 7 cópias; `check-http-lang` — o fetch novo de dados carimba? **conferir**: se o check exigir idioma no `myScopes()`, usar `HttpLang.comIdioma` e registrar) |
| TC-TOK-04 | H | standalone autenticado: `GET /ctx-rules/odata/v4/main/myScopes()` | 200 `{"value":["Viewer","Admin","TenantAdmin"]}` para o usuário de teste |
| TC-TOK-05 | R | standalone: bateria da frente anterior (302/200/200; `$metadata` 200 EDMX; dados 200; `/foo/odata/…` 404; user-api 200) | idêntica — **bloqueante** |
| TC-TOK-06 | H | WZ autenticado: `GET …/~<deployId>~/odata/v4/main/$metadata` e `listSystemTypes()` | **200 EDMX** e **200 JSON** (hoje: 401) |
| TC-TOK-07 | H | WZ: `GET …/odata/v4/main/myScopes()` | 200 com os papéis do CONSUMER (iguais aos do TC-TOK-04). `invalid_grant`/500 → §6 R3 |
| TC-TOK-08 | H | durante o TC-TOK-06, `cf logs mav-ctx-srv --recent` | o request logado com tenant/`zid` do **consumer** (nunca o do provider) — P1 provada no destino |
| TC-TOK-09 | H | WZ: fluxo de escrita do `ctx-sources` (HEAD csrf + POST) | token CSRF emitido e POST aceito (H5) |
| TC-TOK-10 | H | **operador, navegador:** abrir `ctx-runs` e `ctx-onboarding` pelo tile | dados na tela; **sem** "Sessão expirada"; botões de Admin visíveis |
| TC-TOK-11 | F | criar temporariamente no consumer uma destination de **subaccount** `mav-ctx-srv` apontando para um host inválido; repetir TC-TOK-06; remover | o resultado NÃO muda (a instância vence — H2). Se mudar: registrar a precedência real e proteger no runbook |
| TC-TOK-12 | F | usuário **sem** role collection do produto (2º usuário de teste, ato do operador; se indisponível, registrar como coberto por leitura: `@requires` do serviço + fail-closed já provado) | dados → **403** (não 401), **sem** diálogo de sessão; UI somente leitura |
| TC-TOK-13 | R | WZ: metadata do repositório após o deploy | `configuration.destinations` = só `ui5`; `HTML5Runtime_enabled: true` preservada |

**Mutações:** M-TOK-1 restaurar a embutida no `config.destinations` → TC-TOK-13 acusa e (runtime) o 401 volta; M-TOK-2 `tokenServiceURLType: Dedicated` → TC-TOK-08 acusa `zid` do provider — **reverter imediatamente** (viola P1); M-TOK-3/M-TOK-5 no engine (§4.7); M-TOK-4 `user-scopes` de volta ao user-api → TC-TOK-02 acusa.

### 5.2 Cadeia de observação — abrir um app no Work Zone e ver dados (sem SQL: nada persiste)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | app renderiza sob o prefixo federado | Network: `manifest.json`/preload 200 (frente anterior) | regressão — portão/URL |
| 2 | metadata sem a destination embutida | `GET /applications/metadata/…` → `destinations` = só `ui5` | redeploy do app-content + 5 min (P7) |
| 3 | destination de instância visível ao assinante | `TC-TOK-06` muda de 401 para 200 | dependência da assinatura (runbook §8.3 Passo 1: PATCH `{}`) |
| 4 | troca no tenant certo | `cf logs mav-ctx-srv` com `zid` do consumer (TC-TOK-08) | `tokenServiceURLType`/`invalid_grant` → §6 R3 |
| 5 | escopos certos na UI | `myScopes()` 200 com papéis do consumer (TC-TOK-07) e botões visíveis (TC-TOK-10) | `user-scopes`/consumidores |
| 6 | diálogo não abre | observação do operador (TC-TOK-10) | se abrir com 403: defeito NOVO no guard — registrar, não mascarar |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **Cache/metadata velha** mantém a embutida por minutos após o deploy | 401 persiste e induz conclusão errada (repetiria o erro do pitfalls §7.0) | P7: elo 2 da cadeia ANTES de medir o 401; nenhuma conclusão em leitura única |
| R2 | **Precedência instância×subaccount** diferente da lida no fonte | consumer com destination homônima poderia sequestrar a rota | TC-TOK-11 mede; resultado vai ao runbook |
| R3 | **A troca falha** (`invalid_grant`/`unauthorized`) — client do `mav-ctx-auth` sem o grant JWT-bearer habilitado ou restrição de plataforma | Work Zone continua 401 | registrar o corpo do erro; plano B documentado: `granted-apps` (§3.1-B) — decisão nova do operador, nunca improviso |
| R4 | **`check-http-lang`** pode exigir carimbo de idioma no fetch novo do `user-scopes` | `npm run lint` vermelho | TC-TOK-03 decide: ou `HttpLang.comIdioma` no fetch (payload sem texto humano — inofensivo), ou dispensa explícita com o porquê; **nunca** afrouxar o check |
| R5 | **Dois fetches no boot** de 4 apps (identidade + papéis) | +1 request por app aberto | aceito: são paralelos, cacheados por módulo; alternativa (embutir papéis no user-api) não existe no approuter |
| R6 | **`Component-preload.js` velho** embarca o user-scopes antigo | WZ segue sem botões com fonte verde | `check-dist` + rebuild dos 7 no pipeline (pitfalls §4.14/§4.15) |
| R7 | **Token do provider por engano** (Dedicated, ou destination criada no lugar errado) | viola P1 — autorização do tenant errado | M-TOK-2 proibida de permanecer; TC-TOK-08 é obrigatório antes de fechar |

---

## 7. Checklist

- [ ] shell: `grep -A3 "destinations:" mta.yaml | grep -c "mav-ctx-srv"` no bloco do app-content → **0**; no env do shell (`:114-116`) → **1** (intocado)
- [ ] shell: `grep -n "OAuth2UserTokenExchange" mta.yaml` → 1 hit, com `tokenServiceURLType: Common` e `ServiceKeyName: mav-ctx-auth-key` no mesmo bloco
- [ ] engine: `grep -n "function myScopes" srv/service.cds` → 1; `grep -n "myScopes" srv/service.js` → handler presente; `npm test` → verde com os casos novos
- [ ] shell: `grep -c "scopesFrom" apps/shared/user-scopes.js` → **0**; `grep -c "myScopes()" apps/shared/user-scopes.js` → 1; `ls apps/*/webapp/shared/user-scopes.js | wc -l` → 7 sincronizadas
- [ ] shell: `node tools/test-user-scopes.js` → verde; prova de mordida TC-TOK-02 registrada no PROMPT com o output do FAIL
- [ ] `npm run lint` (shell, junção) → exit 0; `npm run lint:docs` (engine) → exit 0
- [ ] metadata do repositório: `destinations` = só `ui5` (TC-TOK-13, comando do runbook)
- [ ] TC-TOK-04…09 com outputs verbatim no PROMPT; TC-TOK-08 (`zid` consumer) obrigatório
- [ ] TC-TOK-10 observado pelo operador (dados + sem diálogo + botões Admin)
- [ ] `DT-CTX-WZ-TOKEN-ELO7-01`: `grep -rn` em `docs/debt/` → 0; contrapartida na RESOLVIDA → ≥1

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Anexos (`navegador.js`/`login.js`) conferidos; baseline autenticado do standalone e do WZ (401 atual registrado) | `anexos/…` |
| 2 | Engine: `myScopes` (cds + handler) + casos no `test/lib` (§4.3/4.4/4.7); `npm test` | `srv/`, `test/lib/` |
| 3 | Deploy do engine (junção do engine, `mbt` global) e TC-TOK-04 no standalone via rota existente | — |
| 4 | Shell: prova de mordida do `test-user-scopes` (contra o antigo) → `user-scopes.js` novo + sync (§4.5/4.6) | `apps/shared/`, `tools/` |
| 5 | Shell `mta.yaml`: §4.1 + §4.2 | `mta.yaml` |
| 6 | Build (junção + `mbt` global + `check-dist` + `check-urls` R7) e deploy do shell; esperar 5 min; TC-TOK-13 (metadata) | `C:\mavctxbuild` |
| 7 | Bateria autenticada: TC-TOK-05 (retrocompat bloqueante) → TC-TOK-06/07/08/09 → TC-TOK-11 | scripts dos anexos |
| 8 | TC-TOK-10/12 com o operador (navegador) | — |
| 9 | Runbook §8.3 + fecho da DT (`/close-dt`) + arquivamento do par | `docs/` |

**Ordem:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9; a 4 pode correr em paralelo com a 2-3 (repos distintos), mas a 6 exige 4 e 5. Nada de git em etapa nenhuma.

---

## 9. Frontend — apps UI5 existentes (não há app novo)

Só muda a fonte única `apps/shared/user-scopes.js` (contrato público intacto — os 4 consumidores não são tocados) e o rebuild dos 7 `dist/` que a entrega já inclui (R6). Posicionamento, UX, rotas e roles não mudam — 9.1–9.6 do template não se aplicam.

**Verificação do frontend:** `check-shared` md5 7/7 · `test-user-scopes` verde · `check-urls` R7 = 0 nos preloads novos · TC-TOK-10 (botões de Admin visíveis no WZ para o usuário de teste; tela sem diálogo).
