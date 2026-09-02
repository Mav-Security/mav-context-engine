# PLAN — Contrato de URL das duas superfícies: o mesmo artefato funciona no approuter standalone E no Work Zone

**TL;DR:** Desde 2026-08-28 o tile do Work Zone abre o app — e o app **não carrega dados**: `user-api/currentUser` e `odata/v4/main/…` vão para a **raiz do launchpad** e dão 404, porque o artefato usa caminhos **raiz-absolutos** (`/odata/…`, `/user-api/…`). Absoluto serve o approuter standalone e quebra o Work Zone; relativo serve o Work Zone e quebra o standalone. Nenhuma superfície pode ser escolhida: o que falta é o **contrato de URL** entre elas, que o ADR-0013 ("duas superfícies, um artefato") exige e ninguém definiu. Esta frente o define e o executa — URLs relativas ao **componente** nos 7 apps (manifests + helper único no `shared/` + arquivos próprios), rotas genéricas no `xs-app.json` central do standalone, norma atualizada e **check executável** que proíbe a regressão. Resultado: o **mesmo `.mtar`** carrega dados nas duas superfícies.
**Status:** Executado *(aprovado em 2026-08-28; executado e validado nas DUAS superfícies em 2026-09-01)*

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-09-01).** O mesmo `.mtar` carrega dados no approuter standalone **e** entrega o app sob o prefixo federado no Work Zone. Provado com **sessão real** (usuário de teste autorizado pelo operador; fluxo OAuth approuter → XSUAA → IAS simulado por HTTP, sem navegador disponível): standalone com `$metadata` 200 EDMX 97.961 B, `listSystemTypes()` e `Rules?$top=1` 200 JSON, user-api 200, rotas raiz intactas, **`/foo/odata/…` 404** e token CSRF pela base relativa; Work Zone com `manifest.json` 200 (`uri` relativa), `user-api` 200 e `Component-preload.js` 200 sob `/<appHostId>.mavctxengine.<app>/~token~/`, **zero** requests à raiz do launchpad. O que a execução ensinou: (1) o R7 pega a **prosa do i18n** inlinada no preload — o §4.1 #55 a classificou como fora do escopo e estava errado; (2) trocar uma constante por chamada de helper **quebrou outra guarda** (`check-http-lang`), que dispensava o user-api seguindo o literal, e cujo self-test escolhia o arquivo a mutar por um predicado **diferente** do da regra — a guarda estava se provando contra o vazio; (3) o `curl` anônimo é não-discriminante no standalone (tudo vira login), então o TC-URL-26 só se prova autenticado; (4) o elo 7 se confirmou por **contraste medido**: o mesmo usuário tem 4 escopos no standalone e 3 sem nenhum do produto no Work Zone. **Resíduo:** `DT-CTX-WZ-TOKEN-ELO7-01` (401 do CAP + escopos fail-closed), previsto como R1 antes de medir. 18 findings no PROMPT.
**Dependências:** [ADR-0013](../../architecture/adr/ADR-0013-ui-hibrida-work-zone.md) (duas superfícies, um artefato) · [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (shell em repo próprio) · [PLAN_CTX_WORKZONE_SERVING](PLAN_CTX_WORKZONE_SERVING.md) (Executado — abriu o portão `HTML5Runtime_enabled`; esta frente começa onde ele parou) · `DT-CTX-WZ-URLS-ABSOLUTAS-01` (esta frente a fecha) · [runbook §8.3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) · [norma ui5-frontend.md](../../standards/ui5-frontend.md) (será alterada)
**Escopo:** App UI5 (os 7 existentes — manifests, fonte única `apps/shared/`, arquivos próprios) | Approuter standalone (`xs-app.json` central) | Tooling (check novo) | Docs (norma + runbook). **Sem backend CAP, sem schema, sem app novo.** Todo o código tocado vive no repositório **`mav-context-engine-shell`**; docs no engine.
**Arquivos afetados:**
- `apps/shared/<helper de URL>.js` (shell) — **NOVO**: ponto único que deriva a base do componente e monta as URLs de dados
- `apps/shared/base-controller-core.js`, `user-scopes.js`, `session-guard.js`, `odata-paging.js` (shell) — trocam o raiz-absoluto pelo helper
- `apps/*/webapp/manifest.json` (6 apps com `dataSources`) — `mainService.uri` relativo
- `apps/*/webapp/{Component.js, model/backend.js, service/Api.js, service/Backend.js, ext/lib/write.js, annotations/annotations.xml}` (shell) — call sites próprios de cada app
- `approuter/xs-app.json` (shell) — rotas genéricas `^/[^/]+/odata/v4/main/(.*)$` e `^/[^/]+/user-api/(.*)$` antes das rotas por app
- `tools/check-urls.js` + `package.json` (shell) — check executável com self-test, encadeado no `npm run lint`
- `docs/standards/ui5-frontend.md` (engine) — §5.2/§6.4/§7.1: a regra do contrato de URL
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3 (engine) — tabela de erros conhecidos
- `docs/debt/*` + `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — fecho da `DT-CTX-WZ-URLS-ABSOLUTAS-01`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O approuter standalone é o caminho PADRÃO; o Work Zone é conveniência** (operador, 2026-08-23) | Nada aqui pode degradar o standalone. Toda mudança no `xs-app.json` central leva **tabela de corrida** (quem casa antes/depois) e a retrocompatibilidade é **bloqueante** |
| P2 | **Duas superfícies, UM artefato** (ADR-0013) | Proibido build por superfície, flag de ambiente, ou `if (workzone)`. O mesmo `dist/` e o mesmo `.mtar` servem os dois lados — o contrato tem de ser satisfeito pela **forma** da URL, não por detecção |
| P3 | **"Relativo" é relativo ao COMPONENTE, nunca ao documento.** No Work Zone o documento é `/cp.portal/html5-ui5appruntime.html` do Portal; um `fetch("user-api/…")` relativo ao documento cai em `/cp.portal/user-api/…` | O helper deriva a base do componente/manifest (`sap.ui.require.toUrl(<namespace>)` ou equivalente provado na §3), e o manifest usa URI relativa, que o UI5 resolve contra a própria localização |
| P4 | **`apps/shared/` é a fonte única; `apps/*/webapp/shared/` são artefatos** (`tools/check-shared.js` prova por md5) | Edições só na fonte + `sync-shared`; a entrega inclui o rebuild dos 7 `dist/` (norma de pipeline do `ui5-frontend.md`) |
| P5 | **Guarda nova exige check executável com self-test** (convenção `tools/check-*.js` do shell: o check prova que pega um caso plantado) | A norma escrita não previne regressão; o `tools/check-urls.js` entra no `npm run lint` e falha em raiz-absoluto novo |
| P6 | **`curl` sem sessão não prova entrega de conteúdo** — toda rota que resolve termina em gate `xsuaa` (PROMPT_CTX_WORKZONE_SERVING F6/F11) | A prova final é **navegador autenticado nas duas superfícies**; o curl vale para roteamento (302/200/404) e para o check estático |
| P7 | **Build e deploy do shell pela junção ASCII + `mbt` global** (pitfalls §4.15; runbook §8.1) | `npm run build`/`npx mbt` mentem (exit 0 com `.mtar` velho); exit capturado antes do pipe, `mtad.yaml` conferido |

### 0.1 Correção de premissa herdada

A norma [`ui5-frontend.md`](../../standards/ui5-frontend.md) §6.4 ("User API: `/user-api/currentUser`") e §7.1 (`setupUserModel()` "carrega `/user-api/currentUser`") **prescrevem o caminho raiz-absoluto**, e o corpo comum a segue à risca. Escrita para o shell standalone, a norma é a **origem** do defeito, não uma regra a preservar — medido em 2026-08-28: `grep -rn '"/user-api/currentUser"' apps/shared/` → `base-controller-core.js:63`, `user-scopes.js:38`; e no Work Zone essas URLs respondem 404 na raiz do launchpad. Esta frente **altera a norma** (§4.5), o que é a razão de ela ter PLAN próprio.

---

## 1. Contexto

### 1.1 Estado atual

**O artefato fala com o backend por caminhos raiz-absolutos** (medido em 2026-08-28 no repo do shell, fora de `dist/` e fora das cópias `webapp/shared/`):

| Onde | O quê |
|---|---|
| 6 manifests (`ctx-matrices`, `ctx-onboarding`, `ctx-rules`, `ctx-runs`, `ctx-settings`, `ctx-sources`) | `sap.app.dataSources.mainService.uri = "/odata/v4/main/"`; `ctx-runs` e `ctx-sources` também têm `localAnnotations: "annotations/annotations.xml"` (**já relativo**) |
| `apps/shared/base-controller-core.js:63` | `var USER_API = "/user-api/currentUser";` — consumido por `setupUserModel()` |
| `apps/shared/user-scopes.js:38` | `fetch("/user-api/currentUser", { credentials: "same-origin" })` |
| `apps/shared/session-guard.js:263` | `var ROTAS_DE_DADOS = ["/odata/", "/user-api/"];` — predicado que decide o que é chamada de dados |
| `apps/shared/odata-paging.js:58` | recebe a base como parâmetro (doc cita `"/odata/v4/main/"`) |
| 1–2 arquivos por app | `Component.js`, `model/backend.js`, `service/Api.js`, `service/Backend.js`, `ext/lib/write.js`, `annotations/annotations.xml` — inventário exato na §4 |

**O standalone roteia o absoluto no `xs-app.json` central** (`approuter/xs-app.json`, 33 rotas): `2 ^/user-api/(.*)$ → sap-approuter-userapi /$1` · `3 ^/odata/v4/main/(.*)$ → mav-ctx-srv /main/$1` · por app, `8 ^/ctx-runs/(|\?.*)$ → index.html` e `10 ^/ctx-runs/(.*)$ → html5-apps-repo-rt /ctxruns/$1` (idem para os outros, índices 6–31) · `32 ^/(.*)$ → static` (catch-all). A chave de app do *dynamic routing* exige `^[a-zA-Z0-9_ ]+$` (`dynamic-routing-utils.js:315`); o launchpad navega com os caminhos **com hífen** (`view/Launchpad.view.xml:47-127`: `/ctx-onboarding/`, `/ctx-sources/`, `/ctx-runs/`…) → chave nula em **todos os 7** → o request cai no central; o `xs-app.json` **do app** só seria aplicado se alguém digitasse a variante sem hífen (`/ctxonboarding/`), que o central também aceita (índices ímpares 7–31). `welcomeFile: "/ctx-launchpad/"` é o 302 da raiz.

**O Work Zone aplica o `xs-app.json` do app, sob o prefixo do app.** O componente é carregado de `/<appHostId>.mavctxengine.<app>/~<deployId>~/`; o approuter gerenciado remove prefixo e token (`dynamic-routing-utils.js:412-441`) e aplica `apps/<app>/webapp/xs-app.json`, que **já tem** `^/odata/v4/main/(.*)$ → mav-ctx-srv /main/$1 (xsuaa, csrf)` e `^/user-api/(.*)$ → sap-approuter-userapi /$1`. Só caminhos **sob o prefixo** chegam lá.

### 1.2 Problema

Medido pelo operador em 2026-08-28, com o app renderizado no site do assinante: `GET https://customer-consumer-subaccount.launchpad…/user-api/currentUser` → **404**; `GET …launchpad…/odata/v4/main/listSystemTypes()` → **404** — nos dois sites (provider e assinante). O caminho raiz-absoluto ignora o prefixo do app e bate na raiz do launchpad, onde nenhuma rota nossa existe.

A troca ingênua para relativo **quebra o outro lado**: no standalone, `/ctx-runs/odata/v4/main/…` casa a rota 10 (`^/ctx-runs/(.*)$ → repositório`) e vira "arquivo inexistente" → 404. E há uma segunda armadilha: no Work Zone o **documento** é `/cp.portal/html5-ui5appruntime.html`, então "relativo" só funciona se for relativo ao **componente** (P3). É por isso que o problema não se resolve com um *replace* — precisa de contrato.

**Por que agora:** o serving do componente foi resolvido em 2026-08-28 (`PLAN_CTX_WORKZONE_SERVING`); este é o único elo que separa "o app abre no Work Zone" de "o app funciona no Work Zone".

### 1.3 Objetivo (verificável)

- **Work Zone (navegador autenticado, site do assinante):** abrir o tile do `ctx-runs` → o app renderiza **e** o Network mostra `…/<appHostId>.mavctxengine.ctxruns/~token~/user-api/currentUser` → **200** e um `$batch`/GET de `…/odata/v4/main/…` → **200** com dados na tela.
- **Standalone (navegador autenticado, `https://<tenant>-mav-ctx-shell…`):** os 7 apps abrem e carregam dados com o **mesmo `.mtar`**; `/ctx-launchpad/` continua 200, `/` continua 302.
- **Estático:** `grep -rnE '"/odata/|"/user-api/' apps/shared apps/*/webapp --include=*.js --include=*.json --include=*.xml | grep -v '/dist/' | grep -v 'webapp/shared/'` → **0** fora da allowlist declarada na §4.
- **Guarda:** `node tools/check-urls.js` → exit 0, e o self-test prova que um caso plantado faz exit 1; `npm run lint` o inclui.
- **Norma:** `ui5-frontend.md` sem `"/user-api/currentUser"` absoluto como prescrição; a regra do contrato escrita em §5.2/§6.4.
- **Registro:** `DT-CTX-WZ-URLS-ABSOLUTAS-01` fechada com prova em runtime nas duas superfícies.

---

## 2. Modelo de dados

**Sem schema change.** A frente não toca `db/`, `srv/` nem o backend.

**Grep validador dos recursos citados** (repo do shell, salvo indicação):

| Recurso | Estado | Localização verificável |
|---|---|---|
| `apps/shared/base-controller-core.js` (`USER_API`) | **Existente** | `grep -n 'USER_API' apps/shared/base-controller-core.js` → `:63` |
| `apps/shared/user-scopes.js` (`fetch("/user-api/…")`) | **Existente** | `grep -n 'user-api' apps/shared/user-scopes.js` → `:38` |
| `apps/shared/session-guard.js` (`ROTAS_DE_DADOS`) | **Existente** | `grep -n 'ROTAS_DE_DADOS' apps/shared/session-guard.js` → `:263` |
| `dataSources.mainService.uri` absoluto | **Existente** (6 apps) | `grep -l '"/odata/v4/main/"' apps/*/webapp/manifest.json \| wc -l` → 6 |
| `approuter/xs-app.json` rotas 2–3 (absolutas) e 6–31 (por app) | **Existente** | `grep -c '"source"' approuter/xs-app.json` → 33 |
| `apps/<app>/webapp/xs-app.json` com rotas `odata` + `user-api` | **Existente** (7 apps) | `grep -l 'sap-approuter-userapi' apps/*/webapp/xs-app.json \| wc -l` → 7 |
| `tools/check-shared.js` (prova da fonte única) | **Existente** | `ls tools/check-shared.js` |
| Helper de URL em `apps/shared/` | **NOVO (criado neste PLAN)** | nome fixado na §4 |
| Rotas genéricas `^/[^/]+/odata/v4/main/(.*)$` e `^/[^/]+/user-api/(.*)$` | **NOVAS (criadas neste PLAN)** | `approuter/xs-app.json`, antes do índice 6 |
| `tools/check-urls.js` | **NOVO (criado neste PLAN)** | `tools/check-urls.js` + `package.json` scripts |
| Regra do contrato em `docs/standards/ui5-frontend.md` | **Existente, alterada** | engine: `grep -n 'user-api/currentUser' docs/standards/ui5-frontend.md` |

---

## 3. Arquitetura — decisões

Convenções: **PROVADO** = lido na fonte (`@sap/approuter` 20.10.0; UI5 **1.136.21** — os 7 `-dbg.js` citados foram baixados de `ui5.sap.com/1.136.21`, byte-idênticos aos 1.136.19; código do shell) ou medido por script (artefatos em [`anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/`](../anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/README.txt)); **HIPÓTESE** = coerente com a fonte, não executado em runtime — vira TC na §5.

### 3.1 A decisão central: a base de toda URL de dados é a do COMPONENTE, calculada num helper único

| Critério | **A — base do componente via `sap.ui.require.toUrl(<namespace>)`, num helper único (escolhida)** | B — literal raiz-absoluto (estado atual) | C — relativo ao documento (`fetch("odata/…")`) | D — detectar a superfície em runtime e prefixar |
|---|---|---|---|---|
| Standalone (`/ctx-runs/`) | `/ctx-runs/odata/v4/main/` ✓ | ✓ (rotas 2–3 do central) | ✓ por acidente | ✓ |
| Work Zone (`/<hostId>.mavctxengine.ctxruns/~tok~/`, documento `/cp.portal/…`) | `/<hostId>…/~tok~/odata/v4/main/` ✓ | **404** na raiz do launchpad (o defeito) | **404** em `/cp.portal/odata/…` | ✓ |
| Um artefato, sem fork (ADR-0013, P2) | ✓ — a forma da URL satisfaz as duas | ✗ | ✗ | ✗ — fork implícito; o manifest é estático; dobra a matriz de teste |
| Falha visível quando errado | lança (3 guardas) | 404 numa superfície só | 404 numa superfície só | silencioso |

**B, C e D rejeitadas** pelas linhas acima. **A escolhida:** é a mesma conta que o próprio `sap/ui/core/Manifest` faz para resolver `dataSources.uri` relativa (§3.2 item 1) — o helper só a expõe ao código que monta URL por `fetch`. Invariante que a protege: o helper devolve **caminho raiz-absoluto calculado** (começa e termina por `/`), nunca `./`, e **lança** em vez de adivinhar.

### 3.2 O mecanismo (PROVADO)

1. **Quem resolve `dataSources.uri` é o Component, contra a base do COMPONENTE.** `Component-dbg.js:1869-1871, 1983-1984` → `Manifest#resolveUri` (`Manifest-dbg.js:688-692`) → `_UrlResolver._resolveUriRelativeTo` (`_UrlResolver-dbg.js:129-136`): URI que começa por `/` ou tem esquema **volta intacta** (por isso o literal atual nunca é corrigido); URI relativa é ancorada em `_oBaseUri = toUrl(<sap.app.id com "."→"/">) + "/"` absolutizada contra `document.baseURI` (`Manifest-dbg.js:201-205`) e devolvida **relativa à página** (`:135`) — `"odata/v4/main/"` no standalone, `"../<hostId>.mavctxengine.ctxruns/~tok~/odata/v4/main/"` no Work Zone. O `ODataModel` V4 só concatena (`ODataModel-dbg.js:299-316`; `_Requestor-dbg.js:2090,2110`). Vale para Fiori Elements (`Component-dbg.js:1110-1163`; com `preload:true` os models nascem em `:3495-3504`, depois do registro do path). Precedente **já deployado**: `localAnnotations.uri = "annotations/annotations.xml"` em `ctx-runs`/`ctx-sources` é dataSource relativa resolvida por este caminho.
2. **Base do componente por superfície.** Work Zone: `AppRuntime` → `Ui5ComponentLoader.createComponent({url})` (`AppRuntime-dbg.js:649-660`; `Ui5ComponentLoader.js:632-638`, query removida `:637`, `~token~` mantido) → `Component.create({name, url})` → `registerModulePath(ns, url)` em **`Component-dbg.js:3066-3067`**, ANTES do `Manifest.load` (`:3143`) → `toUrl("ctx-runs")` = `/<appHostId>.mavctxengine.ctxruns/~<deployId>~` (`ui5loader-dbg.js:647-680, 690-712`). Standalone: `data-sap-ui-resourceroots='{"ctx-runs":"./"}'` no `index.html` → `toUrl("ctx-runs")` = `.`, relativo ao documento `/ctx-runs/` (barra final garantida por `approuter/url-normalizer.js:13-22,64-79`, GET/HEAD `:95`).
3. **A armadilha simétrica, confirmada:** `fetch("user-api/currentUser")` resolve contra `document.baseURI` = `/cp.portal/html5-ui5appruntime.html` → `/cp.portal/user-api/currentUser`. Só `toUrl(<namespace>)` chega à pasta do componente nas DUAS superfícies. `getManifestEntry("sap.app")` devolve a uri **crua** (`ComponentMetadata.js:441`) — quem lê a uri do manifest para um `fetch` tem de passá-la pelo helper (`AppUrl.resolve(uri)`).
4. **O approuter gerenciado aplica o `xs-app.json` DO APP** depois de remover prefixo e `~token~` (`dynamic-routing-utils.js:300-310, 321-348, 367, 412-428`; `attach-router-config.js:9-12`). No standalone `ctx-runs` (hífen) reprova no regex `^[a-zA-Z0-9_ ]+$` (`:315,367`) → central; `ctxruns` (compacto) passa → `xs-app.json` do app, **desde que** `getConfigurations` (`:219-276`) ache `<rt>/ctxruns/xs-app.json` (H8 → TC-URL-24).
5. **Reescrita do central** = `path = url.replace(route.source, route.target)` sobre a URL de `getCoreUrl(req)`, com query (`lib/middleware/path-rewriter.js:81`, destination `:103`, laço primeira-rota-vence `:29-33`; regex compilada sem flag `i` por `configuration-utils.js:9` — *caminho corrigido na ETAPA 0 do PROMPT, F2*); plugins **prependem** rotas (`mergePluginsIntoRoutes:12-13`; zero plugins hoje). Nas duas rotas novas `(.*)` é o **único** grupo. O middleware de user-api exige `route.service === 'sap-approuter-userapi'` **e** `req.url.includes('currentUser')` (`user-api-middleware.js:19-29`) — `/ctx-runs/user-api/currentUser` casa. CSRF é por sessão (`xsrf-token-handler.js:72-97`; `path-util.js:18-20` lê `csrfProtection` da rota casada).
6. **Dois idiomas do código dependem da barra inicial** — `Api.js:142`, `write.js:116` (`sPath.charAt(0) === "/" ? sPath : base + sPath`) e `odata-paging.js:63` distinguem "já resolvido" de "relativo ao serviço" pela barra; `Backend.js:174` entrega a `Paging.readAll` uma URL que já contém `BASE`. **Consequência decisiva:** se a base do helper fosse `./odata/v4/main/` (o `toUrl` cru do standalone), `Api.list`, `Api.callFunction` e `Backend.list` prefixariam **duas vezes** — quebrando o standalone. Logo a base tem de ser o **caminho raiz-absoluto calculado** (`pathname` do mesmo `_oBaseUri` do Manifest).
7. **`<edmx:Reference Uri>` de annotation local é inerte** hoje e depois (`_MetadataConverter:603-608`; `ODataMetaModel:3718-3721, 884, 874→624-639, 833, 820-821`). `Uri="$metadata"` é higiene, não correção.
8. **`session-guard` roda nas DUAS superfícies** (achado da síntese): além do `<script>` do `index.html`, os 7 `Component.js` fazem `sap.ui.require(["<ns>/shared/session-guard"])`. Ele guarda a URL **crua** do request (`:303, 320-322`) e casa `ROTAS_DE_DADOS` por `indexOf` (`:263, 285-286`) — a forma `"odata/v4/main/$batch"` (item 1, standalone) **não casa**: sessão morta sem diálogo, exatamente no caminho padrão. **Medido:** fixture `_shouldTrigger(200, html, "odata/v4/main/$batch") === true` **falha** no guard atual.
9. **Bundling da dependência `"module"`**: `@ui5/builder JSModuleAnalyzer.js:224` ignora `require/exports/module` (`:739-740`); o loader os trata por módulo requisitante (`ui5loader-dbg.js:955, 1934`). `tools/check-deps.js` hoje não os conhece → ajuste #59.

As três formas, separando quem produz o quê:

| Forma | Standalone (documento `/ctx-runs/`) | Work Zone (documento `/cp.portal/…`) |
|---|---|---|
| literal `"/odata/v4/main/"` | funciona (rota 3 do central) | **404** na raiz do launchpad |
| `fetch("odata/…")` relativo ao documento | funciona por acidente | **404** em `/cp.portal/odata/…` |
| **Manifest** `uri: "odata/v4/main/"` → `ODataModel.sServiceUrl` | `"odata/v4/main/"` → XHR `/ctx-runs/odata/v4/main/$batch` — **exige rota nova no central** | `"../<hostId>…/~tok~/odata/v4/main/"` → casa o `xs-app.json` do app |
| **Helper** `AppUrl.odata()` | `/ctx-runs/odata/v4/main/` | `/<hostId>.mavctxengine.ctxruns/~tok~/odata/v4/main/` |

### 3.3 Decisões (com opções rejeitadas)

- **D1 — Fonte da base: o componente, via `toUrl(<namespace>)`, no helper `apps/shared/app-url.js`.** Rejeitadas: literal (é o defeito); relativo ao documento (404 em `/cp.portal/…`); `surface.isEmbedded()` → prefixar (fork implícito); namespace por parâmetro/hardcode (as 7 cópias são o **mesmo** arquivo por md5 — `check-shared.js`). O namespace sai do id do próprio módulo (`["module"]`): `id.slice(0, -"/shared/app-url".length)`, **lança** se o sufixo não bate; id pontuado (`br.com.mav.x`) vira `br/com/mav/x` inteiro.
- **D2 — O helper devolve caminho raiz-absoluto CALCULADO** (`new URL(toUrl(ns) + "/", document.baseURI).pathname`), nunca `./` nem `../`; invariante executável: começa e termina por `/`. **Três guardas lançam:** id fora do padrão; namespace sem resource root (`toUrl(ns) === toUrl("") + "/" + ns` — o loader cai em `/resources/<ns>` **sem erro**, `ui5loader-dbg.js:690-712`); raiz em outra origem (`pathname` a descartaria em silêncio). `resolve()` com barra inicial ou esquema **lança**. Memória do projeto: guarda no motor, sem default silencioso.
- **D3 — Manifest declara `"uri": "odata/v4/main/"`** nos 6 apps; o Component resolve. `check-urls` R2 proíbe `/` e esquema; **R2b** exige igualdade com `AppUrl.DATA_SERVICE`. `ctx-onboarding` continua lendo a uri do manifest, mas por `AppUrl.resolve(uri)` **fora** do `try` que engole.
- **D4 — Standalone: 2 rotas genéricas no `approuter/xs-app.json`, índice 4** (após `^/odata/v4/main/(.*)$`, antes da 1ª `html5-apps-repo-rt`), regex **`^/ctx[a-z-]*/…`** — cobre as duas grafias e `ctx-launchpad`; NÃO casa `resources`/`user-api`/`odata`/`login`/`do`. `[^/]+` rejeitada: `/foo/odata/…` iria ao backend (mutação R6). 14 rotas por app rejeitadas. **Rotas raiz 2–3 FICAM** (kill-switch, links e runbooks antigos); remoção só em PLAN posterior com as duas superfícies verdes — o standalone **mascara** a regressão para absoluto; a proteção é o check, não a ausência da rota.
- **D5 — `ctx-runs/annotations.xml:24` → `Uri="$metadata"`** (higiene). Remover o `Reference` rejeitado: mantém o `Include` explícito.
- **D6 — `session-guard.js` MUDA** (casador por regex de segmento `/(^|\/)(odata|user-api)\//`); `odata-paging.js` não muda de código, só ganha caso prefixado. `_resolve` **não** ganha re-base especulativo: "CAP emite `@odata.nextLink` relativo ao entity set" é HIPÓTESE (memória) → TC-URL-29/49.
- **D7 — Navegação e moldura continuam raiz-absolutas** (`HOME_PATH`, `LOGOUT_PATH`, tiles `url="/ctx-*/"`, `nav.toApp`, `/resources/` do `index.html`): só existem no standalone; `check-apps.js` R5 as pina. O check de URL é **estreito**: prefixos `/odata/` e `/user-api/`.
- **D8 — Guarda executável = `tools/check-urls.js` (R0–R7, self-test por mutação) + `tools/test-app-url.js`**, no `check:front` logo após `check-shared.js`; `check-deps.js` aceita as 3 deps especiais do AMD; `test-session-guard.js` com as 3 formas.
- **D9 — Onde a regra mora:** `ui5-frontend.md` **§5.6 nova** (sede) + `pitfalls.md §5.6` + `## Observações` no ADR-0013. **Não é ADR novo**: é derivação executável da Decisão 3 do ADR-0013 ("um artefato, sem fork"); princípio genérico vai em `standards/` (memória do projeto), e o que previne regressão é o check.
- **D10 — Fora do escopo, observados na cadeia (§5.4, §6):** token encaminhado ao CAP no gerenciado (401 provável — elo 7); escopos do `currentUser` no Work Zone; destination `mav-ctx-srv` no gerenciado. Cada um vira DT se medido vermelho; nenhum bloqueia esta frente.

### 3.4 Tabela de corrida — `xs-app.json` central, standalone (quem casa ANTES → DEPOIS)

Índices reais (33 rotas): 0–1 `ui5`, 2 user-api, 3 odata, 4–7 ctx-sources, 8–11 ctx-runs, 12–15 matrices, 16–19 rules, 20–23 onboarding, 24–27 settings, 28–31 launchpad, 32 catch-all. Inserção de 2 rotas no índice 4 → tudo ≥4 desloca +2 (35 rotas). **Medido com simulador e congelado em `check-urls` R6** (21 linhas).

| URL | ANTES | DEPOIS | Δ |
|---|---|---|---|
| `/` | welcomeFile 302 → `/ctx-launchpad/` | idem | = |
| `/ctx-runs`, `/ctx-runs/index.html`, `/ctx-launchpad` | 302 do `url-normalizer` (slot `first`) | idem | = |
| `/ctx-launchpad/`, `?sap-ui-language=en` | #28 → `/ctxlaunchpad/index.html$1` | #30 idem | = |
| `/ctx-runs/`, `/ctx-runs/?sap-ui-language=en` | #8 → `/ctxruns/index.html$1` | #10 idem | = |
| `/ctx-runs/Component-preload.js`, `manifest.json`, `annotations/…`, `shared/session-guard.js` | #10 → `/ctxruns/$1` | #12 idem | = |
| `/ctxruns/…` (compacto) | dynamic routing → xs-app do app (H8); fallback #9/#11 | fallback #11/#13 | = |
| `/resources/…`, `/test-resources/…` | #0/#1 | #0/#1 | = |
| `/user-api/currentUser` | #2 → `/currentUser` | #2 | = |
| `/odata/v4/main/$metadata`, `$batch`, `JobRuns?$top=10` | #3 → `/main/…` | #3 | = |
| `/do/logout` | logoutMiddleware antes do static | idem | = |
| `/login/callback?…`, `/favicon.ico`, `/qualquer` | #32 static | #34 static | = |
| **`/ctx-runs/odata/v4/main/`** (HEAD csrf) | #10 repo → **404** | **#4 mav-ctx-srv → `/main/`** | MUDOU (objetivo) |
| **`/ctx-runs/odata/v4/main/$metadata`, `$batch`, `JobRuns?$top=10&$skip=0`** | #10 → 404 | **#4 → `/main/…`** (query preservada) | MUDOU |
| **`/ctx-onboarding/odata/v4/main/listSystemTypes()`** | #22 → 404 | **#4 → `/main/listSystemTypes()`** | MUDOU |
| **`/ctx-runs/user-api/currentUser`**, `/ctx-launchpad/…`, `/ctx-settings/…` | #10/#30/#26 → 404 | **#5 userapi → `/currentUser`** | MUDOU |
| `/ctxruns/odata/v4/main/$metadata`, `/ctxruns/user-api/currentUser` | dynamic routing (mesmo alvo); fallback #11 → 404 | idem; **fallback #4/#5** | = normal; fallback corrigido |
| `/ctx-runs/odata/v4/main` (sem barra final) | #10 → 404 | #12 → 404 | = (o V4 sempre termina em `/`) |
| `/ctx-runs/odata/v4/other/x` | #10 repo | #12 repo | = |
| `/user-api/odata/v4/main/x`, `/resources/odata/…`, `/odata/v4/main/odata/…` | #2 / #0 / #3 | idem | = |
| `/foo/odata/v4/main/x` | #32 static 404 | #34 static 404 (com `[^/]+` iria ao backend) | = |

**Nenhum caminho que funciona hoje muda de alvo nem de path reescrito.** Work Zone: `xs-app.json` de cada app inalterado em rotas (só `ctx-runs` ganha `authenticationType` na rota user-api, paridade).

### 3.5 PROVADO × HIPÓTESE

**PROVADO:** itens 1–9 da §3.2; corrida da §3.4; `check-urls` (self-test 32 casos; **79** problemas no tree atual — R1×10, R2×6, R2b×1, R3×13, R4×1, R6×7, **R7×41** —, **0** no tree consertado); `test-app-url` 13/13; `check-deps` OK com `"module"` e FALHA com dep inventada; `test-session-guard` (fixtures novos FALHAM no guard atual, passam no regex); `test-write`, `test-odata-paging` (12), `test-nav`, `check-apps` (15 mutações), `check-shared` OK no tree consertado; nenhum `ui5.yaml` com `server:`; escopos do `currentUser` no Work Zone vêm do login do launchpad (`user-api-middleware.js:38-49` lê `.scopes`, `service-token-handler.js:72-76` grava `.scope`); inércia do `edmx:Reference`.

**HIPÓTESE → vira teste:** H1 `toUrl(ns)` no iframe = prefixo com `~token~`, mesma origem (TC-URL-41); H2 gerenciado honra `sap-approuter-userapi` do app (TC-42); H3 `mav-ctx-srv` resolve no gerenciado (TC-43); H4 token aceito pelo CAP (TC-45 — **provavelmente FALSA** → 401, elo 7); H6 nextLink relativo (TC-29/49); H7 302 do normalizer (TC-20); H8 rotas genéricas em runtime + dynamic routing do compacto (TC-22/23/24); H13 sessão expirada abre diálogo no FE (TC-31).

### 3.6 Diagrama

```
  STANDALONE  https://<tenant>-mav-ctx-shell…/ctx-runs/      WORK ZONE  https://<launchpad>/cp.portal/html5-ui5appruntime.html
  documento = index.html do app                                documento = runtime do Portal (NÃO a pasta do app)
  toUrl("ctx-runs") = "."                                      toUrl("ctx-runs") = "/<hostId>.mavctxengine.ctxruns/~tok~"
        │                                                             │
        ▼  AppUrl.base() = /ctx-runs/                                 ▼  AppUrl.base() = /<hostId>…/~tok~/
  /ctx-runs/odata/v4/main/$batch                               /<hostId>…/~tok~/odata/v4/main/$batch
        │  central: rota NOVA #4 ^/ctx[a-z-]*/odata/v4/main/(.*)$     │  gerenciado: remove prefixo+token → xs-app.json DO APP
        ▼                                                             ▼  ^/odata/v4/main/(.*)$  (já existe)
  destination mav-ctx-srv → /main/$batch                        destination mav-ctx-srv → /main/$batch
```

---

## 4. Implementação

### 4.1 Inventário completo — antes → depois

Classes: **(a)** dados → helper · **(a-guard)** casador de request · **(a-cfg)** rota de roteador, fica absoluta · **(b)** navegação, fica · **(c)** doc · **(t)** teste/guarda · **(x)** não é URL. Linhas medidas em 2026-08-28.

| # | Arquivo (shell) | Linha(s) | Antes | Depois | Classe |
|---|---|---|---|---|---|
| 1 | `apps/shared/app-url.js` | novo | — | helper §4.2 (**verbatim do anexo**) | (a) |
| 2 | `apps/shared/base-controller-core.js` | 30-36 | deps `[…,"./api-error"]` / `(…, ApiError)` | `[…,"./api-error","./app-url"]` / `(…, ApiError, AppUrl)` | (a) |
| 3 | idem | 63 | `var USER_API = "/user-api/currentUser";` | remover (com o comentário `/** Quem está na tela… */`) | (a) |
| 4 | idem | 194 | `fetch(USER_API, {credentials:"same-origin"})` | `fetch(AppUrl.userApi(), {credentials:"same-origin"})` | (a) |
| 5 | idem | 53, 60, 229, 268, 278 | `HOME_PATH`, `LOGOUT_PATH`, `withLanguage`, `onHome`, `onLogout` | inalterado (moldura standalone) | (b) |
| 6 | idem | 66 | `` Traduz o payload do `/user-api/currentUser` `` | `` Traduz o payload do `AppUrl.userApi()` (user-api/currentUser, relativo ao componente) `` | (c) obrigatório |
| 7 | `apps/shared/user-scopes.js` | 1 | `sap.ui.define([], function () {` | `sap.ui.define(["./app-url"], function (AppUrl) {` | (a) |
| 8 | idem | 38 | `fetch("/user-api/currentUser", …)` | `fetch(AppUrl.userApi(), …)` | (a) |
| 9 | idem | 13 | `` A resposta vem do `/user-api/currentUser` `` | `` A resposta vem do `AppUrl.userApi()` (user-api/currentUser da superfície corrente) `` | (c) obrigatório |
| 10 | `apps/shared/session-guard.js` | 262-263 | `var ROTAS_DE_DADOS = ["/odata/", "/user-api/"];` | `var RE_ROTA_DE_DADOS = /(^\|\/)(odata\|user-api)\//;` + comentário §4.3 | (a-guard) |
| 11 | idem | 284-288 | laço `for … indexOf(ROTAS_DE_DADOS[i])` | `if (!RE_ROTA_DE_DADOS.test(sUrl)) { return false; }` | (a-guard) |
| 12 | idem | 202-209 | `_isAuthenticatedUrl` por `indexOf` | inalterado (substring tolera prefixo — fixture) | (a-guard) |
| 13 | `apps/shared/odata-paging.js` | 61-64, 83 | `_resolve`, `fetch(sHref)` | **inalterado** (base injetada já é raiz-absoluta calculada) | (a) |
| 14 | idem | 58 | `(ex.: "/odata/v4/main/")` | `` (ex.: `AppUrl.odata()`, "/ctx-rules/odata/v4/main/" no standalone) `` | (c) obrigatório |
| 15 | `apps/shared/surface.js`, `api-error.js` | — | sem URL | — | (x) |
| 16–21 | `apps/{ctx-onboarding:21, ctx-matrices:21, ctx-rules:53, ctx-runs:42, ctx-settings:36, ctx-sources:36}/webapp/manifest.json` | | `"uri": "/odata/v4/main/"` | `"uri": "odata/v4/main/"` | (a) |
| 22 | `apps/ctx-onboarding/webapp/service/Api.js` | 1-4 | deps `["sap/base/i18n/Localization","ctxonboarding/shared/odata-paging"]` | `+ "ctxonboarding/shared/app-url"` / `(Localization, Paging, AppUrl)` | (a) |
| 23 | idem | 47-48 | `var DEFAULT_BASE = "/odata/v4/main/"; var _sBase = DEFAULT_BASE;` | `var _sBase = AppUrl.odata();` | (a) |
| 24 | idem | 183-202 | `initFromComponent` copia a uri CRUA; `catch → DEFAULT_BASE` | §4.3 (`AppUrl.resolve(sUri)` fora do try) | (a) |
| 25 | idem | 218, 244 | `base: DEFAULT_BASE` | `base: _sBase` | (a) |
| 26 | idem | 126, 142, 156 | `fetch(_sBase…)`, idioma de barra | inalterado | (a) |
| 27 | idem | 8 | `` fala com `/odata/v4/main`. `` | `` fala com o serviço `odata/v4/main/` (base via shared/app-url). `` | (c) obrigatório |
| 28 | `apps/ctx-onboarding/webapp/controller/Wizard.controller.js` | 67 (+20 call sites) | `Api.initFromComponent(this.getOwnerComponent())` | inalterado | (a) consumidor |
| 29 | `apps/ctx-onboarding/webapp/controller/BaseController.js` | 36 | `sap.ui.require.toUrl(ns + "/image/logo.png")` | inalterado (precedente) | (x) |
| 30 | `apps/ctx-matrices/webapp/service/Backend.js` | 1 | `["ctx-matrices/shared/odata-paging"], function (Paging)` | `+ "ctx-matrices/shared/app-url"`, `(Paging, AppUrl)` | (a) |
| 31 | idem | 29 | `var BASE = "/odata/v4/main/";` | `var BASE = AppUrl.odata();` | (a) |
| 32 | idem | 5 | `` fala com `/odata/v4/main`. `` | `` fala com o serviço `odata/v4/main/` (base via shared/app-url). `` | (c) obrigatório |
| 33 | idem | 96…213 | usam `BASE` | inalterado | (a) |
| 34 | `apps/ctx-rules/webapp/model/backend.js` | 1 | `["ctx-rules/shared/odata-paging"], function (Paging)` | `+ "ctx-rules/shared/app-url"`, `(Paging, AppUrl)` | (a) |
| 35 | idem | 30 | `var BASE = "/odata/v4/main/";` | `var BASE = AppUrl.odata();` | (a) |
| 36 | idem | 10 | `` A rota `/odata/v4/main` do approuter `` | `` A rota de `odata/v4/main/` do approuter `` | (c) obrigatório |
| 37 | `apps/ctx-sources/webapp/ext/lib/write.js` | 1-4 | `["sap/base/i18n/Localization","ctx-sources/shared/api-error"], function (Localization, ApiError)` | `+ "ctx-sources/shared/app-url"`, `(Localization, ApiError, AppUrl)` | (a) |
| 38 | idem | 41 | `var DEFAULT_BASE = "/odata/v4/main/";` | `var DEFAULT_BASE = AppUrl.odata();` | (a) |
| 39 | idem | 8 | `` escreve em `/odata/v4/main`. `` | `` escreve no serviço `odata/v4/main/` (base via shared/app-url). `` | (c) obrigatório |
| 40 | `apps/ctx-sources/webapp/ext/controller/SourcesListExt.js`, `SystemsListExt.js` | — | via `write.js` | **inalterado — NÃO adicionar dep `app-url`** (`test-verbos-runtime.js:207-210` lança "dependência sem dublê") | (a) consumidor |
| 41 | `ext/lib/nav.js:125-146`, `SourcesListExt.js:245` | — | `nav.toApp(…, "/ctx-onboarding/")` | inalterado (navegação) | (b) |
| 42 | `apps/ctx-launchpad/webapp/Component.js` | 1-5 | deps `[…,"ctx-launchpad/shared/api-error"]` | `+ "ctx-launchpad/shared/app-url"`, `(UIComponent, JSONModel, ApiError, AppUrl)` | (a) |
| 43 | idem | 103 | `fetch("/user-api/currentUser", …)` | `fetch(AppUrl.userApi(), …)` | (a) |
| 44 | idem | 121 | `` Traduz o payload do `/user-api/currentUser` `` | `` Traduz o payload do `AppUrl.userApi()` `` | (c) obrigatório |
| 45 | `view/Launchpad.view.xml:47…127`, `controller/Launchpad.controller.js:56` | — | `url="/ctx-*/"` | inalterado (pinado por `check-apps` R5) | (b) |
| 46 | `apps/ctx-runs/webapp/annotations/annotations.xml` | 24 | `<edmx:Reference Uri="/odata/v4/main/$metadata">` | `<edmx:Reference Uri="$metadata">` | (a) |
| 47 | idem | 6 | `` o serviço `/odata/v4/main` é contrato `` | `` o serviço `odata/v4/main/` é contrato `` | (c) obrigatório |
| 48 | `apps/ctx-runs/webapp/Component.js` | 23 | `` `/user-api/currentUser` do approuter. `` | `` `AppUrl.userApi()` do approuter. `` | (c) obrigatório |
| 49 | `apps/ctx-sources/webapp/Component.js:26`; `annotations/annotations.xml:11` | — | `` só sobe quando o `/user-api/currentUser` ``; `` no `$metadata` de `/odata/v4/main/`. `` | `` só sobe quando o `AppUrl.userApi()` ``; `` no `$metadata` do serviço `odata/v4/main/` (relativo ao componente). `` | (c) obrigatório |
| 50 | `apps/ctx-sources/webapp/annotations/annotations.xml:18-26` | — | só vocabulários `https://` | inalterado | (x) |
| 51 | `apps/ctx-runs/webapp/xs-app.json` | 23-27 | rota user-api sem `authenticationType` | `+ "authenticationType": "xsuaa"` | (a-cfg) |
| 52 | `apps/{launchpad,onboarding,matrices,rules,settings,sources}/webapp/xs-app.json` | — | `^/odata/v4/main/(.*)$`, `^/user-api/(.*)$` | inalterado (R4 prova) | (a-cfg) |
| 53 | `apps/ctx-runs/webapp/ext/*`, `ctx-settings/controller/Settings.controller.js:40-41,174-175` | — | caminhos de MODELO/hashes/URL assinada | — | (x) |
| 54 | `apps/*/webapp/index.html` (×7) | — | `/resources/sap-ui-core.js`; resourceroots `"./"` | inalterado (só standalone) | (b) |
| 55 | `ctx-launchpad/i18n/*.properties:58,61`; `ctx-onboarding/ui5.yaml:13`, `ctx-settings/ui5.yaml:14` | — | prosa citando as formas absolutas | opcional (fora do check: não são .js/.json/.xml) | (c) |
| 56 | `approuter/xs-app.json` | inserir no índice 4 | — | 2 rotas §4.5 | (a-cfg) |
| 57 | `tools/check-urls.js` | novo | — | §4.6 (**verbatim do anexo**) | (t) |
| 58 | `tools/test-app-url.js` | novo | — | §4.7 (**verbatim do anexo**) | (t) |
| 59 | `tools/check-deps.js` | 18-19 | `const EXTERNOS = [/^sap\//, /^jquery/];` | `+ /^(require\|exports\|module)$/` com comentário §4.3 | (t) |
| 60 | `tools/test-write.js` | 62-75, 107 | `factory(Localization, ApiError)`; `assert p.url === "/odata/v4/main/Sources(abc)"` | stub `AppUrl` prefixado; `BASE_STUB + "Sources(abc)"`; TW-9 dep `shared/app-url` — **mesma etapa que #37-38** (senão `test-write` estoura em `reading 'odata'`, medido) | (t) |
| 61 | `tools/test-nav.js` | 116, 130 | `.factory({}, function () {}, {}, {}, {})` | `+ , {}` (6º stub = AppUrl; higiene) | (t) |
| 62 | `tools/test-session-guard.js` | 157-188 | fixtures só raiz-absolutas | + 3 formas e exclusão prefixada (§4.7) | (t) |
| 63 | `tools/test-odata-paging.js` | 41, 100 | `BASE` só | + `BASE_WZ` e caso prefixado (§4.7) | (t) |
| 64 | `package.json` | 12 | `check:front` | `+ node tools/check-urls.js && node tools/test-app-url.js` após `check-shared.js` | (t) |
| 65 | engine `docs/standards/ui5-frontend.md` | §5.2 `:192`, §5.4 `:223-226`, §6.1 `:233-241`, §6.4 `:258-264`, §7.1 `:268-281`, §9 `:372`, §10 `:384`, §11 `:401`, §12 `:415` + **§5.6 nova** após §5.5 (`:227-232`) | codifica `/user-api/currentUser` absoluto | §4.9 | (c) normativo |
| 66 | engine `docs/standards/pitfalls.md` | após §5.5 (`:272`) | — | §5.6 nova (§4.9) | (c) |
| 67 | engine `docs/architecture/adr/ADR-0013-ui-hibrida-work-zone.md` | fim | — | `## Observações` (1 item, §4.9) | (c) |
| 68 | shell `README.md:5,34`, `docs/qualidade-ui.md:35-36,115`, `docs/new-app-guide.md:88,94` | — | `/odata/v4/main`, `/user-api/currentUser` | "relativo ao componente via `shared/app-url.js`"; guia ganha passo "uri relativa + check-urls verde" | (c) |

### 4.2 Helper — `apps/shared/app-url.js` (completo; `test-app-url` 13/13 medido; anexo `app-url.js`)

```js
/**
 * app-url.js — a ÚNICA fonte da base de URL de DADOS dos 7 apps.
 *
 * O mesmo zip do HTML5 Repo é servido por DUAS superfícies (ADR-0013;
 * norma ui5-frontend §5.6):
 *   standalone  https://<tenant>-mav-ctx-shell…/ctx-runs/          (documento = index.html do app)
 *   Work Zone   https://<launchpad>/<appHostId>.mavctxengine.ctxruns/~<deployId>~/
 *               (documento = /cp.portal/html5-ui5appruntime.html, NÃO a pasta do app)
 *
 * Um literal raiz-absoluto (odata/v4/main/ com barra inicial) resolve na raiz do
 * HOST — 404 no Work Zone. Um caminho relativo ao DOCUMENTO resolve em /cp.portal/… — 404 também.
 * Só a base do COMPONENTE chega ao lugar certo nas duas: é o que o UI5 registra
 * em `sap.ui.require.toUrl(<namespace>)` ("." no standalone via resourceroots;
 * "/<appHostId>.mavctxengine.<app>/~<deployId>~" no Work Zone via Component.create).
 *
 * Esta é a MESMA conta de sap/ui/core/Manifest (_oBaseUri): toUrl(namespace) + "/"
 * absolutizado contra document.baseURI. Devolvemos o `pathname` — sempre um caminho
 * raiz-absoluto CALCULADO — porque os gateways (Api.js, write.js, odata-paging)
 * distinguem "URL já resolvida" de "caminho relativo ao serviço" pela barra inicial;
 * uma base "./…" seria prefixada duas vezes no standalone.
 *
 * O namespace vem do id DESTE módulo (`<namespace>/shared/app-url`): as 7 cópias são
 * o mesmo arquivo por md5 (tools/check-shared.js) e nenhuma sabe o nome do app.
 * Fonte única em apps/shared/; cópias em apps/<app>/webapp/shared/ são artefato.
 *
 * Três guardas que LANÇAM (nunca default silencioso — o defeito que este módulo
 * impede é justamente o que "funciona numa superfície e dá 404 na outra"):
 *   1. id de módulo fora do padrão `<namespace>/shared/app-url`;
 *   2. namespace SEM resource root registrado — o loader não falha, cai no prefixo
 *      padrão ("/resources/<ns>", ui5loader getResourcePath) e toda URL de dados
 *      iria para o servidor de UI5;
 *   3. raiz do app em OUTRA origem — `pathname` a descartaria em silêncio.
 */
sap.ui.define(["module"], function (oModule) {
  "use strict";

  /** IGUAL ao `sap.app.dataSources.mainService.uri` de todo manifest (tools/check-urls.js R2b cobra). */
  var DATA_SERVICE = "odata/v4/main/";

  /** Rota do approuter da superfície corrente: central no standalone, do app no Work Zone. */
  var USER_API = "user-api/currentUser";

  var SUFIXO = "/shared/app-url";

  var sId = String(oModule && oModule.id);
  if (sId.length <= SUFIXO.length || sId.slice(-SUFIXO.length) !== SUFIXO) {
    throw new Error("app-url: id de módulo inesperado \"" + sId + "\" — esperado <namespace>" + SUFIXO);
  }

  /** `ctx-runs/shared/app-url` → `ctx-runs`; `br/com/mav/x/shared/app-url` → `br/com/mav/x` (id pontuado vira barras). */
  var sNamespace = sId.slice(0, -SUFIXO.length);

  function semBarraFinal(s) { return String(s).replace(/\/+$/, ""); }

  /** @returns {string} raiz do app como caminho raiz-absoluto, sempre com barra final */
  function base() {
    var sRegistrada = sap.ui.require.toUrl(sNamespace);
    var sPadrao = semBarraFinal(sap.ui.require.toUrl("")) + "/" + sNamespace;
    if (semBarraFinal(sRegistrada) === sPadrao) {
      throw new Error("app-url: namespace \"" + sNamespace + "\" sem resource root registrado — toUrl caiu no prefixo padrão \"" + sRegistrada + "\"");
    }
    var oRaiz = new URL(semBarraFinal(sRegistrada) + "/", document.baseURI);
    var oDocumento = new URL(document.baseURI);
    if (oRaiz.origin !== oDocumento.origin) {
      throw new Error("app-url: raiz do app em outra origem (" + oRaiz.origin + " ≠ " + oDocumento.origin + ") — um caminho raiz-absoluto não a alcançaria");
    }
    return oRaiz.pathname;
  }

  /**
   * @param {string} sRel caminho RELATIVO à raiz do app (ex.: "odata/v4/main/", "user-api/currentUser")
   * @throws {Error} barra inicial ou esquema — é exatamente o defeito que este módulo existe para impedir;
   *   estourar nas DUAS superfícies é melhor do que funcionar numa e dar 404 na outra
   */
  function resolve(sRel) {
    if (typeof sRel !== "string" || sRel.charAt(0) === "/" || /^[a-z][a-z0-9+.-]*:/i.test(sRel)) {
      throw new Error("app-url: caminho deve ser RELATIVO à raiz do app, sem barra inicial nem esquema: " + sRel);
    }
    return base() + sRel;
  }

  return {
    namespace: sNamespace,
    base: base,
    resolve: resolve,
    /** raiz do serviço OData, ex.: "/ctx-runs/odata/v4/main/" */
    odata: function () { return resolve(DATA_SERVICE); },
    /** ex.: "/ctx-runs/user-api/currentUser" */
    userApi: function () { return resolve(USER_API); },
    DATA_SERVICE: DATA_SERVICE,
    USER_API: USER_API
  };
});
```

Avaliação preguiçosa: nada chama `toUrl` no carregamento (caso 2 do `test-app-url`). Os gateways chamam `AppUrl.odata()` na fábrica — seguro porque o path é registrado em `Component-dbg.js:3066-3067`/`:3120`/`:3464` antes de qualquer fábrica do app; se a ordem mudar, a guarda 2 estoura em vez de desviar.

### 4.3 Consumidores — trechos que mudam

`apps/shared/session-guard.js` (`:262-263` e `:284-288`):

```js
  /**
   * Rotas que SEMPRE devolvem dados (JSON) — casadas por SEGMENTO, em qualquer posição,
   * porque a URL crua do request tem três formas conforme o chamador e a superfície:
   *   "odata/v4/main/$batch"                            ODataModel V4 no standalone (uri RELATIVA do manifest, sem barra inicial)
   *   "/ctx-runs/odata/v4/main/…"                       gateways por fetch (base raiz-absoluta calculada por shared/app-url)
   *   "../<hostId>.mavctxengine.ctxruns/~t~/odata/…"    ODataModel V4 no Work Zone (relativa ao documento /cp.portal/)
   * O `indexOf` do prefixo COM barra inicial perdia a 1ª forma: sessão morta deixaria de abrir o diálogo
   * nos apps com ODataModel — exatamente no standalone. HTML aqui só pode ser login.
   */
  var RE_ROTA_DE_DADOS = /(^|\/)(odata|user-api)\//;
  // …
  function _ehPaginaDeLogin(iStatus, fnGetHeader, sUrl) {
    if (iStatus !== 200 || typeof fnGetHeader !== "function" || typeof sUrl !== "string") { return false; }
    if (!RE_ROTA_DE_DADOS.test(sUrl)) { return false; }
    // … (content-type text/html como hoje)
```

`apps/shared/base-controller-core.js`:

```js
sap.ui.define([
  "sap/ui/core/Fragment", "sap/ui/model/json/JSONModel", "sap/m/MessageToast", "sap/m/MessageBox",
  "./api-error", "./app-url"
], function (Fragment, JSONModel, MessageToast, MessageBox, ApiError, AppUrl) {
  // … (remover `var USER_API = "/user-api/currentUser";` e seu comentário)
      fetch(AppUrl.userApi(), { credentials: "same-origin" })
```

`apps/shared/user-scopes.js`: `sap.ui.define(["./app-url"], function (AppUrl) {` … `_cache = fetch(AppUrl.userApi(), { credentials: "same-origin" })`.

`apps/ctx-onboarding/webapp/service/Api.js` (`:47-48`, `:183-202`, `:218`, `:244`):

```js
  var _sBase = AppUrl.odata();
  // …
    initFromComponent: function (oComponent) {
      var sUri = null;
      try {
        var oApp = oComponent.getMetadata().getManifestEntry("sap.app");
        sUri = oApp && oApp.dataSources && oApp.dataSources.mainService && oApp.dataSources.mainService.uri;
      } catch (e) {
        sUri = null;
      }
      // FORA do try: a uri do manifest é RELATIVA ao componente (check-urls R2) e só o
      // helper sabe a base da superfície corrente. Uma uri raiz-absoluta aqui é defeito
      // de build, não acidente de runtime — tem de estourar nas duas superfícies.
      if (sUri && sUri.charAt(sUri.length - 1) !== "/") { sUri += "/"; }
      _sBase = sUri ? AppUrl.resolve(sUri) : AppUrl.odata();
      // … (bundle i18n como hoje)
      return _sBase;
    },
    // list/callFunction: `base: DEFAULT_BASE` → `base: _sBase`
```

`Backend.js:1,29`, `backend.js:1,30`, `write.js:1-4,41`: dep `"<ns>/shared/app-url"` (último parâmetro `AppUrl`) e `var BASE = AppUrl.odata();` / `var DEFAULT_BASE = AppUrl.odata();`. `ctx-launchpad/webapp/Component.js:4-5,103`: dep `"ctx-launchpad/shared/app-url"` e `fetch(AppUrl.userApi(), …)`.

`tools/check-deps.js:18-19`:

```js
/**
 * Prefixos de módulo servidos pelo runtime do UI5, não pelo app — e as três dependências
 * ESPECIAIS do AMD (`require`, `exports`, `module`; ui5loader), que não são arquivos.
 */
const EXTERNOS = [/^sap\//, /^jquery/, /^(require|exports|module)$/];
```

### 4.4 Manifests, annotations, xs-app dos apps

- 6 manifests: `"uri": "/odata/v4/main/"` → `"uri": "odata/v4/main/"` (#16–21). Nada mais muda.
- `apps/ctx-runs/webapp/annotations/annotations.xml:24`: `<edmx:Reference Uri="$metadata">`.
- `apps/ctx-runs/webapp/xs-app.json:23-27`: `"authenticationType": "xsuaa"` na rota `^/user-api/(.*)$`.

### 4.5 Rotas JSON exatas — `approuter/xs-app.json`, inserir no índice 4 (entre `^/odata/v4/main/(.*)$` e `^/ctx-sources/(|\?.*)$`)

```json
    {
      "source": "^/ctx[a-z-]*/odata/v4/main/(.*)$",
      "target": "/main/$1",
      "destination": "mav-ctx-srv",
      "authenticationType": "xsuaa",
      "csrfProtection": true
    },
    {
      "source": "^/ctx[a-z-]*/user-api/(.*)$",
      "target": "/$1",
      "service": "sap-approuter-userapi",
      "authenticationType": "xsuaa"
    },
```

### 4.6 `tools/check-urls.js` — regras R0–R7, self-test por mutação (anexo `check-urls.js`, 582 linhas, copiar verbatim)

Molde: `tools/check-apps.js` (`coletar()` faz I/O, `verificar()` é pura, self-test por DELTA contra a linha de base) + `tools/check-bootstrap.js` (parse como o consumidor). `node tools/check-urls.js [raiz]`.

| Regra | O que prova | Mutação que a morde (self-test) |
|---|---|---|
| R0 | anti-vacuidade: arquivos varridos > 0, central com rotas | zero arquivos; central sem rotas |
| R1 | nenhum literal `"/odata/…"`/`"/user-api/…"` em `.js/.json/.xml` de `apps/shared` e `apps/<app>/webapp` (**comentários não contam**; `webapp/shared`, `dist`, `xs-app.json` fora) | `fetch("/user-api/currentUser")`; `'/odata/v4/main/' + x`; a lista `ROTAS_DE_DADOS` antiga; valor em JSON; `Uri="/odata/…"` em XML |
| R2 | `sap.app.dataSources.*.uri` do manifest nunca começa por `/` nem tem esquema | `uri = "/api/plantada/"`; `uri = "https://outro.host/odata/"` |
| R2b | `apps/shared/app-url.js` expõe `DATA_SERVICE === "odata/v4/main/"` e todo `mainService.uri` relativo é ESSA string | helper com `"odata/v4/other/"`; manifest com `"odata/v4/other/"` |
| R3 | o central roteia `/<app>/odata/v4/main/…` e `/<app>/user-api/…` para backend/user-api ANTES das rotas do repositório | catch-all no índice 0; rota do repositório antes da de dados; central sem `sap-approuter-userapi` |
| R4 | o `xs-app.json` DE CADA APP roteia `/odata/v4/main/…` e `/user-api/…` com `authenticationType: "xsuaa"` (paridade entre os 7) | app sem rota user-api / sem rota backend / sem `xs-app.json` / user-api sem `authenticationType` |
| R5 | allowlist órfã é FAIL (`EXCECOES` vazia hoje — o guard casa por regex, não há literal a isentar) | allowlist para arquivo/literal inexistente |
| R6 | **corrida CONGELADA do central** (21 linhas da §3.4): o que funciona hoje continua no mesmo alvo com o mesmo path reescrito | `target` da rota raiz reescrito; rota genérica `[^/]+`; `localDir` engolindo `/resources` |
| R7 | o **ARTEFATO BUILDADO** (`apps/<app>/dist/Component-preload.js`, quando existe) não carrega literal raiz-absoluto | preload com `"/odata/v4/main/"` |
| N1–N7 | negativos (falso positivo = falha do self-test): comentário JS/XML, `_comment` JSON, regex de segmento do guard, `AppUrl.base() + "odata/…"`, literal coberto por exceção, preload só com comentário | — |

**Medido:** self-test 32 casos; tree atual **79** problemas (R1×10, R2×6, R2b×1, R3×13, R4×1, R6×7, **R7×41**); tree consertado **0**.

### 4.7 `tools/test-app-url.js` (13 casos; anexo `test-app-url.js`, copiar verbatim) e edições nos testes existentes

Carrega `app-url.js` por `new Function("sap","document","URL", src)` com `sap.ui.define`/`sap.ui.require.toUrl` e `document.baseURI` injetados (molde `test-nav.js`). Casos: deps = `["module"]`; avaliação preguiçosa; standalone `toUrl = "."` → `/ctx-runs/`, `/ctx-runs/odata/v4/main/`, `/ctx-runs/user-api/currentUser`; Work Zone `toUrl = /1234abcd.mavctxengine.ctxruns/~20260828~` → prefixo + `/odata/v4/main/`, sem `cp.portal`; `toUrl` com barra final ou URL absoluta de mesma origem; `ctxonboarding` (sem hífen); id pontuado `br/com/mav/x`; GUARDA 1/2/3 lançam; invariante `^/.*/$`; `resolve` lança com barra inicial/esquema/`undefined`; `DATA_SERVICE`/`USER_API`.

Edições (todas medidas verdes no tree consertado):

- **`tools/test-session-guard.js`** — após `:158`: `_shouldTrigger(401, fnDesafio, "/h.mavctxengine.ctxruns/~t~/resources/sap-ui-core.js") === false`. Após `:165`: `_shouldTrigger(401, null, "odata/v4/main/$batch") === true` ("URL relativa do ODataModel (standalone) ficou fora do escopo"), `"/h…/~t~/odata/v4/main/Rules"`, `"/h…/~t~/user-api/currentUser"`, `"../h…/~t~/odata/v4/main/$batch"` — todos `true`. Após `:181`: `_shouldTrigger(200, html, "odata/v4/main/$batch") === true` ("sessão morta no ODataModel do standalone passou despercebida"), `"odata/v4/main/"` (HEAD do CSRF) `true`, `"../h…/~t~/odata/v4/main/$batch"` `true`, `"/h…/~t~/user-api/currentUser"` `true`, **`"/foodata/x"` `false`** (segmento, não substring). **Medido:** contra o guard ATUAL esses fixtures FALHAM.
- **`tools/test-write.js`** — `const PREFIXO_STUB = "/h.mavctxengine.ctxsources/~t~"; const BASE_STUB = PREFIXO_STUB + "/odata/v4/main/";` e stub `AppUrl = { odata: () => BASE_STUB, base: () => PREFIXO_STUB + "/", userApi: () => PREFIXO_STUB + "/user-api/currentUser", resolve: (s) => PREFIXO_STUB + "/" + s }`; `capturado.factory(Localization, ApiError, AppUrl)`; `:107` → `BASE_STUB + "Sources(abc)"`; TW-9: `deps.some((d) => /shared\/app-url$/.test(d))`.
- **`tools/test-odata-paging.js`** — `const BASE_WZ = "/h.mavctxengine.ctxrules/~t~/odata/v4/main/";` + caso "base prefixada": `_resolve("Rules?$skiptoken=1000", BASE_WZ) === BASE_WZ + "Rules?$skiptoken=1000"`; `readAll` com nextLink relativo → `pedidas = [BASE_WZ + "Rules", BASE_WZ + "Rules?$skiptoken=1"]`.
- **`tools/test-nav.js:116,130`** — 6º argumento `{}` (higiene).

### 4.8 `package.json`

```
"check:front": "node tools/check-bootstrap.js && node tools/check-verbos.js && node tools/check-shared.js && node tools/check-urls.js && node tools/test-app-url.js && node tools/check-i18n.js && node tools/check-dist.js && node tools/test-session-guard.js && node tools/test-odata-paging.js && node tools/test-api-error.js && node tools/test-models-onboarding.js && node tools/test-nav.js && node tools/test-write.js && node tools/test-verbos-runtime.js"
```

(`check:deps` roda antes, em `lint`; por isso #59 é pré-requisito de qualquer verde.)

### 4.9 Norma e docs — onde a decisão fica registrada

**Sede: `docs/standards/ui5-frontend.md` — §5.6 nova** (após §5.5, `:232`). Texto integral no anexo `desenho-verificado.txt` (linhas 1142–1171); resumo normativo:

- **Regra 1 — URL de DADOS deriva da base do COMPONENTE.** "Dados" = tudo que o app pede por `fetch`, XHR ou `ODataModel`. Tabela das três formas (§3.2). O UI5 não corrige a forma errada: `Manifest#resolveUri` devolve intacta a URI que começa por `/`.
- **Regra 2 — o manifest declara a URI relativa** (`"odata/v4/main/"`, igual a `AppUrl.DATA_SERVICE`); `<edmx:Reference Uri>` para o `$metadata` do próprio serviço é `Uri="$metadata"`.
- **Regra 3 — um helper, `shared/app-url.js`, é o ÚNICO lugar que sabe a base**; lança em quatro situações; consumidores obrigatórios (`setupUserModel`, `user-scopes`, todo módulo de acesso ao serviço — nunca a `uri` crua num `fetch`); quem CASA URL de request (`session-guard`) casa por segmento.
- **Regra 4 — cada superfície roteia o prefixo que ela própria impõe**: central com as duas rotas genéricas antes da primeira rota de app; `xs-app.json` do app com `^/odata/v4/main/(.*)$` e `^/user-api/(.*)$`. O 302 que normaliza `/<app>` → `/<app>/` é pré-condição da base.
- **Exceções legítimas** (raiz-absolutas de propósito, só standalone): home `/ctx-launchpad/`, logout `/do/logout`, links e tiles entre apps, `/resources/` do `index.html`.
- **Limite conhecido:** `sap.fe.navigation.NavigationHandler.constructContextUrl` monta `origin + sServiceUrl + "/$metadata"` — só afeta navegação cross-app com SelectionVariant via FLP; `nav.js` não passa por ali.
- **Desenvolvimento local** (`ui5 serve`, sem proxy — nenhum `ui5.yaml` declara `server:`): inalterado.
- **Como se verifica:** `check-urls` R1–R7 + `test-app-url` + `test-session-guard`.

**Edições cirúrgicas** no mesmo arquivo: §5.2 (após o JSON, `:192`) — "estas rotas são as que o approuter **gerenciado** aplica ao app; única família em que `/odata/…` continua absoluto"; §5.4 (`:225`) — "Endpoint: `AppUrl.userApi()`"; §6.1 (`:237-240`) — "vale para NAVEGAÇÃO da moldura; URL de dados segue §5.6"; §6.4 (`:260-262`) — Home/Logout raiz-absolutas só standalone, User API `AppUrl.userApi()`; §7.1 (`:275`) — `setupUserModel()` carrega `AppUrl.userApi()` + linha `AppUrl`; §9 item 8, §10 linha nova, §11 item novo, §12 referência ao ADR-0013.

**`docs/standards/pitfalls.md` — §5.6 nova** (após §5.5, `:272`): "URL raiz-absoluta funciona numa superfície e dá 404 na outra" — sintoma (inclusive a variante silenciosa do guard), causa (prefixos por superfície; `Manifest#resolveUri` não toca `/`; relativo ao documento cai em `/cp.portal/`; base `./` prefixada duas vezes), regra prática (texto no anexo, linhas 1177–1182).

**ADR-0013 — `## Observações`** (corpo intacto; `lint-adr-principle` isenta a seção): `- **2026-08-28** — Esclarecimento de leitura (README §4, item 3): "a mesma aplicação, sem fork" (Decisão 3) implica que o artefato não conhece a raiz de nenhuma superfície — toda URL de dados que ele monta deriva da base do componente, e cada superfície roteia o prefixo que ela própria impõe. Uma URL raiz-absoluta é um fork implícito: funciona numa superfície e quebra na outra. A sede da regra e da verificação executável é [ui5-frontend.md §5.6](../../standards/ui5-frontend.md).`

**Shell:** `README.md:5,34`, `docs/qualidade-ui.md:35-36,115` → "`AppUrl.odata()`/`AppUrl.userApi()` (relativo ao componente; norma §5.6)"; `docs/new-app-guide.md` → passo novo "manifest `uri: "odata/v4/main/"`; gateways por `shared/app-url`; `sap.app.id` pontuado suportado; `node tools/check-urls.js` verde".

**Runbook §8.3 (engine):** a linha da tabela de erros conhecidos "App renderiza e `…/user-api/…` dá 404" passa a apontar para a norma §5.6 como causa/solução, e a DT sai do texto.

---

## 5. Testes

IDs estáveis `TC-URL-nn`. Tipo: **G** guarda (offline, `node`), **H** happy, **F** fallback, **R** retrocompat, **O** observação (elo seguinte, não bloqueia). Superfície: SA = standalone, WZ = Work Zone. Runtime não medido = DT completa (metodologia 1.1.0), nunca "smoke pendente".

### 5.1 Guardas e unidade (offline — todos em `npm run lint`)

| ID | Tipo | Setup / ação | Esperado | Hip. |
|---|---|---|---|---|
| TC-URL-01 | G | `node tools/check-urls.js` no tree corrigido e buildado | `self-test OK — 32 casos`; `7 preload(s) em dist/`; `OK — nenhuma URL…`; exit 0 | — |
| TC-URL-02 | G | idem no tree ANTES da correção | `FALHA — 79 problema(s)`: R1×10, R2×6, R2b×1, R3×13, R4×1, R6×7, R7×41; self-test OK | — |
| TC-URL-03 | G | mutação manual: remover a rota genérica de odata do central | R3 acusa 6 apps + R6 acusa `/ctx-runs/odata/v4/main/…` → repo; exit 1. Restaurar | — |
| TC-URL-04 | G | mutação manual: mover as 2 genéricas para depois de `^/ctx-sources/(.*)$` | R3 acusa `ctx-sources`; os outros passam. Restaurar | — |
| TC-URL-05 | G | mutação manual: `"uri": "/odata/v4/main/"` em 1 manifest; `var USER_API = "/user-api/x"` no core | R2 + R1 acusam arquivo:linha; exit 1. Restaurar | — |
| TC-URL-06 | G | `node tools/test-app-url.js` | `OK — 13 casos` | — |
| TC-URL-07 | G | `node tools/test-write.js` | TW-1..8 + TW-9; URL da escrita = `BASE_STUB + "Sources(abc)"` | — |
| TC-URL-08 | G | `node tools/test-session-guard.js` | as 3 formas disparam com 401 e com 200+html; `/foodata/x` e `…/~t~/resources/…` não | — |
| TC-URL-09 | G | `node tools/test-odata-paging.js` | 12 casos; nextLink relativo sob `BASE_WZ` continua sob o prefixo | — |
| TC-URL-10 | G | `node tools/test-nav.js` | inalterado verde | — |
| TC-URL-11 | G | `node tools/sync-shared.js && node tools/check-shared.js` | 7 cópias de `app-url.js` e `session-guard.js` por md5 | — |
| TC-URL-12 | G | `node tools/check-deps.js` | verde com `"module"` nas 7 cópias | — |
| TC-URL-13 | G | `node tools/check-apps.js` com as rotas genéricas | `self-test OK — 15 mutações`; nenhum app fantasma `ctx[a-z-]*` | — |
| TC-URL-14 | G | `npm run build` nos 7 apps; `node tools/check-dist.js`; `node tools/check-urls.js` | check-dist OK; **R7 = 0** nos 7 preloads; `grep -c '"module"' apps/ctx-runs/dist/Component-preload.js` ≥ 1 | H10 |
| TC-URL-15 | G | engine: `npm run lint:docs` após §5.6/pitfalls/ADR Observações | verde (corpo do ADR intacto) | — |
| TC-URL-16 | G | `grep -rnE "[\"'\`]/(odata\|user-api)/" apps/shared apps/*/webapp --include=*.js --include=*.json --include=*.xml \| grep -v /webapp/shared/ \| grep -v /dist/` | **0 linhas** | — |
| TC-URL-17 | G | mutação manual: `apps/ctx-runs/webapp/__mut__.js` com `sap.ui.define(["foo/bar","module"], …)`; `node tools/check-deps.js` | FALHA só por `"foo/bar"`; remover o arquivo | — |
| TC-URL-18 | G | **prova de mordida** (uma vez): `test-session-guard.js` NOVO contra o `session-guard.js` ANTIGO | `FAIL … sessão morta no ODataModel do standalone passou despercebida` | — |
| TC-URL-19 | G | mutação manual: restaurar `ROTAS_DE_DADOS` + `indexOf` no guard; rodar `check-urls` e `test-session-guard` | R1 acusa `session-guard.js` ×2 E o teste falha nas formas sem barra. Restaurar | — |

### 5.2 Mutações do check (M-URL-01…25 + N1–N7, todas no self-test de `check-urls`)

Ver a tabela da §4.6 — cada regra tem pelo menos uma mutação que a morde e o self-test roda a cada execução do check (o executor não precisa mutar à mão além dos TC-03/04/05/17/19).

### 5.3 Standalone — caminho padrão (runtime, após deploy dos 7 apps + approuter)

| ID | Tipo | Setup / ação | Esperado | Hip. |
|---|---|---|---|---|
| TC-URL-20 | F/R | `GET /ctx-runs` e `GET /ctx-runs/index.html` sem barra | 302 → `/ctx-runs/` | H7 |
| TC-URL-21 | H | abrir cada um dos 7 apps pelo tile do launchpad; DevTools → Network | app renderiza; ≥1 chamada de dados por app com URL `/ctx-<app>/odata/v4/main/…` ou `/ctx-<app>/user-api/currentUser` → 200; zero 404 sob `/ctx-<app>/…`; nos FE o `$batch` aparece como `/ctx-<app>/odata/v4/main/$batch` na rede | H8, H10 |
| TC-URL-22 | H | `HEAD /ctx-runs/odata/v4/main/` com `x-csrf-token: fetch`; `POST /ctx-runs/odata/v4/main/$batch` com o token | HEAD 200 com token; `$batch` 200 | H8 |
| TC-URL-23 | H | `GET /ctx-runs/user-api/currentUser` e `GET /ctx-launchpad/user-api/currentUser` | 200 JSON, mesmo payload de `GET /user-api/currentUser`; avatar/nome na barra | H8 |
| TC-URL-24 | F | `curl -I <shell>/ctxruns/xs-app.json`; abrir `/ctxruns/` e `/ctxonboarding/`; Network | xs-app 200; dados vão a `/ctxruns/odata/v4/main/…` → 200 (dynamic routing). Se 404: o fallback #4/#5 cobre (medir) | H8 |
| TC-URL-25 | R | `GET /odata/v4/main/$metadata`, `GET /user-api/currentUser`, `GET /resources/sap-ui-core.js` | 200 / 200 / 200 (kill-switch #2-#3 intacto) | — |
| TC-URL-26 | R | `GET /foo/odata/v4/main/x` | 404 do `static` (não bate no backend) | — |
| TC-URL-27 | R | home (logo), logout, 6 tiles, `nav.toApp` do ctx-sources | navegam por `/ctx-launchpad/`, `/do/logout`, `/ctx-*/` com `sap-ui-language` | — |
| TC-URL-28 | R | trocar idioma no menu do avatar e recarregar | dados continuam sob `/ctx-<app>/odata/…` (a query do documento não vaza para a base) | — |
| TC-URL-29 | H | lista > 1000 itens (ou `$top` pequeno via DevTools) | `@odata.nextLink` relativo ao entity set; 2ª página sob `/ctx-<app>/odata/v4/main/…` → 200 | H6 |
| TC-URL-30 | H | ctx-runs e ctx-sources: Console + Network ao abrir a lista | nenhum "A schema cannot span more than one document"; UM `GET …/$metadata`; `annotations.xml` 200 | — |
| TC-URL-31 | H | ctx-runs (FE) aberto; apagar cookies de sessão; "Atualizar" na lista | `$batch` volta 200+`text/html` e o diálogo "Sessão expirada" ABRE; repetir em ctx-rules | H13 |

### 5.4 Work Zone — cadeia de observação (elo 6; ordem obrigatória para não concluir errado)

Pré-condições: deploy novo; o `configCache` do `xs-app.json` tem TTL 300 s (`?skipXSAppJsonCache=true` limpa só esse); `html5AppsCache` (metadata do app-host) TTL 300 s, sem atalho — **mudou app-host, espere 5 min**; TC-40 usa a URL que o FLP de fato resolveu (Network), nunca digitada.

| ID | Tipo | Setup / ação | Esperado / classificação | Hip. |
|---|---|---|---|---|
| TC-URL-40 | H | `GET …/~<deployId>~/manifest.json` na sessão do WZ | `"uri": "odata/v4/main/"` — se ainda `"/odata/…"`, é deploy/token velho, NÃO roteamento; parar aqui | — |
| TC-URL-41 | H | no iframe (Console): `sap.ui.require.toUrl("ctx-runs")`, `sap.ui.require("ctx-runs/shared/app-url").base()`, `location.origin` vs origem da base | `/<appHostId>.mavctxengine.ctxruns/~<deployId>~` (registrar a forma exata do token) e o mesmo com `/` final; sem `cp.portal`; origens iguais | H1 |
| TC-URL-42 | H | `GET …/~<deployId>~/user-api/currentUser?skipXSAppJsonCache=true` | 200 JSON. 404 → xs-app do app não aplicado (DT roteamento) | H2 |
| TC-URL-43 | H | `GET …/~<deployId>~/odata/v4/main/$metadata?skipXSAppJsonCache=true` | 200 EDMX **ou** 401/403 do CAP = destination resolveu (elo 6 fechado; próximo é o elo 7). 500 "Cannot get destination configuration for destination mav-ctx-srv" = DT destination | H3 |
| TC-URL-44 | H | abrir ctx-runs pelo tile; Network | `HEAD …/~tok~/odata/v4/main/` e `POST …/~tok~/odata/v4/main/$batch` sob o prefixo; `GET …/~tok~/user-api/currentUser`; **zero** requests a `launchpad…/odata/…` na raiz ou `/cp.portal/odata/…` | H1, H2 |
| TC-URL-45 | O | status do `$batch`/`listSystemTypes()` de TC-44/47 | 200 = dados na tela. **401 é o resultado ESPERADO pelo código** (fluxo ENV: `html5Destinations` sem troca de token; `backend-request/headers.js:40-46` encaminha o token de login do launchpad) → **elo 7**, DT própria com 2 saídas candidatas (§6 R1) — não é regressão desta frente | H4 |
| TC-URL-46 | O | payload de TC-42: `scopes` | PROVADO por leitura que NÃO traz escopos do `mav-ctx-auth` → `user-scopes` fail-closed, botões Admin somem; registrar e abrir DT "escopos no WZ" | — |
| TC-URL-47 | H | ctx-onboarding pelo tile (`Api.js`, `listSystemTypes()`) | request sob o prefixo (`AppUrl.resolve(uri do manifest)`), sem `/cp.portal/` | H1 |
| TC-URL-48 | H | ctx-sources: salvar um Source (`write.js`) | `GET …/~tok~/odata/v4/main/` com `X-CSRF-Token: Fetch` → token; `POST` sob o prefixo; sem laço 403 | H1 |
| TC-URL-49 | O | lista > 1000 no WZ | 2ª página sob o prefixo | H6 |
| TC-URL-50 | O | sessão do launchpad expirada com o app aberto | o guard casa `../<host>/~tok~/odata/…`; registrar o que o gerenciado devolve — comportamento a documentar, não critério | — |

**Leitura da cadeia:** 40 falha → deploy; 41 falha → loader/namespace (a mensagem nomeia a causa); 42 falha → xs-app do app; 43 = 500 → destination; 44 ok + 45 ≠ 200 → elo 7. **Elo 6 fecha com TC-40/41/42/44 verdes e TC-43 ∈ {200, 401, 403}.** O elo 7 (dados na tela) é o TC-45 = 200 — provável só depois da DT do token.

### 5.5 Complementares

| ID | Tipo | Setup / ação | Esperado |
|---|---|---|---|
| TC-URL-51 | R | `grep -l "^\s*server:" apps/*/ui5.yaml` | vazio (não há proxy local; nada a migrar) |
| TC-URL-52 | R | `apps/ctx-runs/webapp/xs-app.json` diff vs os outros 6 | única diferença: ordem; `authenticationType: "xsuaa"` presente na rota user-api |

**DoD das três portas:** (código) §4.1 completo, `npm run lint` verde no shell e `npm run lint:docs` verde no engine; (testes) TC-URL-01..19 verdes, TC-20..31 medidos no standalone, TC-40..44 medidos no WZ; (docs) §5.6 + pitfalls + ADR Observações + README/qualidade-ui/new-app-guide + runbook. TC-45/46/49/50 são observações: resultado no RELATÓRIO FINAL e, se vermelho, DT própria (elo 7 / escopos / nextLink / sessão no WZ), sem bloquear o fechamento desta frente.

---

## 6. Riscos

| # | Risco | Probabilidade / evidência | Mitigação |
|---|---|---|---|
| R1 | **Elo 7: o CAP responde 401 no Work Zone** — o gerenciado encaminha o token de login do launchpad (fluxo ENV via `html5Destinations`, sem `OAuth2UserTokenExchange`; `destination-token-handler.js:69-79`, `headers.js:40-46,155-156`) | Alta (PROVADO por leitura; runtime pendente) | Não é regressão deste PLAN. TC-URL-45 classifica; DT "elo 7" com 2 saídas candidatas, nenhuma toca o contrato de URL: (a) `granted-apps` no `xs-security.json` do `mav-ctx-auth` para o xsapp do launchpad; (b) tirar `mav-ctx-srv` do `configuration.destinations` do app-host para cair no destination service do assinante com troca de token |
| R2 | **`currentUser.scopes` no WZ não traz os escopos do app** → `user-scopes` fail-closed, UI somente-leitura | Certa (PROVADO por leitura) | Comportamento previsto (fail-closed). TC-URL-46 registra; DT própria; ligada a R1(a) |
| R3 | **Caches do gerenciado enganam a medição** (300 s) | Alta durante o teste | Pré-condições da §5.4; esperar 5 min após mudar app-host; TC-40 pela URL real do Network |
| R4 | **`sap.fe.navigation.NavigationHandler.constructContextUrl`** malforma com uri relativa | Baixa (só cross-app com SelectionVariant via FLP) | Registrado na norma §5.6 e em pitfalls |
| R5 | **`dist/` velho embarca o defeito com fonte verde** (hoje os 7 preloads carregam 41 literais) | Alta sem guarda | `check-urls` R7 + `check-dist` (frescor), ambos no `check:front`; `prebuild` re-sincroniza |
| R6 | **`test-verbos-runtime.js:207-210` lança "dependência sem dublê"** se alguém rotear `SourcesListExt/SystemsListExt` por `AppUrl` | Média (tentação natural) | Inventário #40 proíbe: só `write.js` depende do helper |
| R7 | **Plugins do approuter PREPENDEM rotas** e desfazem a aritmética de índices | Baixa (zero plugins hoje) | R6 (corrida congelada) acusa qualquer mudança de alvo/path |
| R8 | **Grafia compacta `/ctxruns/` depende do dynamic routing achar `xs-app.json`** (H8) | Média | TC-URL-24; fallback #4/#5 do central cobre |
| R9 | **Guarda "sem resource root" acusa falso positivo** se algum deployment servir o app sob `/resources/<ns>` | Muito baixa | Mensagem nomeia a causa; ajustar a guarda seria decisão explícita |
| R10 | **CAP emitir `@odata.nextLink` ABSOLUTO com origem** | Baixa (memória: relativo ao entity set) | `_resolve` preserva URL absoluta; TC-URL-29/49 medem; se vermelho, DT com re-base explícito |
| R11 | **Rotas raiz 2–3 mascaram regressão para absoluto no standalone** | Certa por desenho (kill-switch) | A proteção é o check (R1/R2/R7); remoção só em PLAN posterior com as duas superfícies verdes |
| R12 | **Regex de segmento do guard casar infraestrutura** (`/x/odata/…` de terceiros) | Muito baixa | `_isAuthenticatedUrl` já exclui `/sap/bc/`, `/resources/`…; fixtures `/foodata/x` e `…/~t~/resources/…` provam os limites |
| R13 | **Standalone aberto por `/ctx-runs/index.html` ou sem barra** produz base errada | Baixa | `url-normalizer` redireciona (TC-URL-20) |
| R14 | **UI5 mudar `Manifest#resolveUri`/`toUrl`** em versão futura | Baixa (1.136.19 ≡ 1.136.21 nos 7 arquivos) | `test-app-url` e `test-session-guard` fixam o contrato; ao subir a versão, repetir TC-21/41/44 |
| R15 | **Forma exata do `~token~`/`appHostId` no assinante** | — | TC-URL-41 registra; o helper não depende da forma |
| R16 | **Build mentirosa** (`npm run build`/`npx mbt` pela junção saem 0 com `.mtar` velho — pitfalls §4.15) | Certa se ignorada | `mbt` global na junção, exit antes do pipe, `check-dist` + R7 sobre o `dist/`, `mtad.yaml` conferido (P7) |

---

## 7. Checklist

- [ ] `ls apps/shared/app-url.js tools/check-urls.js tools/test-app-url.js` (shell) → existem; `diff` contra os anexos → vazio
- [ ] `grep -c '"module"' apps/shared/app-url.js` → 1; `grep -c "shared/app-url" apps/*/webapp/shared/app-url.js` → 7 (sincronizado)
- [ ] `grep -rnE "[\"'\`]/(odata|user-api)/" apps/shared apps/*/webapp --include=*.js --include=*.json --include=*.xml | grep -v /webapp/shared/ | grep -v /dist/ | wc -l` → **0** (TC-URL-16)
- [ ] `grep -l '"/odata/v4/main/"' apps/*/webapp/manifest.json | wc -l` → **0**; `grep -l '"odata/v4/main/"' apps/*/webapp/manifest.json | wc -l` → **6**
- [ ] `grep -n 'ctx\[a-z-\]\*' approuter/xs-app.json` → 2 rotas, ambas **antes** de `^/ctx-sources/`; `grep -c '"source"' approuter/xs-app.json` → **35**
- [ ] `grep -n "RE_ROTA_DE_DADOS" apps/shared/session-guard.js` → definida e usada; `grep -c "ROTAS_DE_DADOS" apps/shared/session-guard.js` → 0
- [ ] `grep -n "require|exports|module" tools/check-deps.js` → 1
- [ ] `grep -c "check-urls.js" package.json` → 1 (e `test-app-url.js` → 1)
- [ ] `node tools/check-urls.js` → exit 0 com `self-test OK — 32 casos`; `node tools/test-app-url.js` → `OK — 13 casos`
- [ ] `npm run lint` (shell, na junção) → exit **0**, capturado antes de qualquer pipe
- [ ] `npm run build` nos 7 apps + `node tools/check-dist.js` → OK; `node tools/check-urls.js` → **R7 = 0**
- [ ] engine: `grep -n "5.6" docs/standards/ui5-frontend.md` → seção presente; `grep -c '"/user-api/currentUser"' docs/standards/ui5-frontend.md` → 0 como prescrição; `npm run lint:docs` → 0
- [ ] TC-URL-20…31 registrados no PROMPT com output observado (navegador no standalone — os 7 apps carregam dados)
- [ ] TC-URL-40/41/42/44 verdes e TC-43 ∈ {200, 401, 403} no Work Zone; TC-45/46 **registrados** (podem ser vermelhos → DTs próprias)
- [ ] Retrocompat: `/` 302, `/ctx-launchpad/` 200, `/odata/v4/main/$metadata` 200, `/user-api/currentUser` 200, `cf html5-list -d` 7
- [ ] `DT-CTX-WZ-URLS-ABSOLUTAS-01` fechada com prova nas duas superfícies; DTs de elo 7/escopos abertas se medidas vermelhas

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | `check-deps.js` aceita `require/exports/module` (#59) — pré-requisito de todo verde | `tools/check-deps.js` |
| 2 | Helper `apps/shared/app-url.js` (verbatim do anexo) + `node tools/sync-shared.js` (7 cópias) | `apps/shared/`, `apps/*/webapp/shared/` |
| 3 | Fonte única (#2–14, inclusive `session-guard`), gateways (#22–39) **junto com** `test-write.js` (#60), launchpad (#42–44), manifests (#16–21), annotations (#46–47), prosa obrigatória (#6, 9, 14, 27, 32, 36, 39, 44, 47, 48, 49), `ctx-runs/xs-app.json` (#51) | apps |
| 4 | Rotas genéricas no central (#56) | `approuter/xs-app.json` |
| 5 | `tools/test-app-url.js` + `tools/check-urls.js` (verbatim dos anexos), edições em `test-session-guard`/`test-odata-paging`/`test-nav` (#61–63), `package.json` (#64); prova de mordida TC-URL-18 **antes** de trocar o guard | `tools/`, `package.json` |
| 6 | `npm run lint` verde no shell (`eslint`, `check-deps`, `check-apps`, `check:front`); TC-URL-01…19 | — |
| 7 | Norma e docs (#65–68) + runbook §8.3 + `npm run lint:docs` no engine | engine `docs/`, shell `README.md`/`docs/` |
| 8 | Build: `npm run build` nos 7 apps (`prebuild` re-sincroniza; `check-dist` prova `dist/` fresco; **R7 prova o preload sem literal**), `mbt build` pela junção com `mbt` global, `cf deploy` do MTA do shell (P7) | `C:\mavctxbuild` |
| 9 | TC-URL-20…31 no standalone (retrocompat bloqueante) → TC-URL-40…50 no Work Zone (cadeia ordenada) | navegador + curl |
| 10 | Fecho da `DT-CTX-WZ-URLS-ABSOLUTAS-01`, DTs residuais (elo 7, escopos) se medidas, arquivamento do par | `docs/debt/*`, `docs/work/done/` |

**Ordem:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10; a 3 e a 4 são independentes entre si, mas a 6 exige as duas. Nada de git em etapa nenhuma.

---

## 9. Frontend — apps UI5 existentes (não há app novo)

A frente **altera** os 7 apps existentes sem criar tela, rota de navegação, role ou UX nova — por isso 9.1–9.6 do template não se aplicam (nenhum posicionamento, integração ou permissão muda). O que vale:

### 9.7 Arquivos e integração no shell

- **Modificados:** os listados na §4.1 (fonte única `apps/shared/` + 1–2 arquivos próprios por app + 6 manifests + `ctx-runs/annotations.xml` + `ctx-runs/xs-app.json`); `approuter/xs-app.json`; `tools/*`; `package.json`.
- **Criados:** `apps/shared/app-url.js`, `tools/check-urls.js`, `tools/test-app-url.js`.
- **Artefato:** os apps são servidos do `dist/` (norma de pipeline) — a entrega inclui o rebuild dos 7 e o `check-urls` R7 sobre o `Component-preload.js` gerado; sem isso o defeito embarca com as guardas de fonte verdes (R5).

### 9.8 Verificação do frontend

- [ ] técnico: 6 manifests com `uri` relativa igual a `AppUrl.DATA_SERVICE`; 7 cópias do helper por md5; `check-urls` e `test-app-url` verdes
- [ ] integração: `approuter/xs-app.json` com as 2 rotas no índice 4 (R6 congela a corrida); `xs-app.json` de cada app com `odata` + `user-api` + `xsuaa` (R4); `dist/` fresco e sem literal (R7)
- [ ] funcional: os 7 apps carregam dados no standalone (TC-URL-21) e o `ctx-runs` pede dados sob o prefixo no Work Zone (TC-URL-44), com o **mesmo `.mtar`**
