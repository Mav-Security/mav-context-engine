# PROMPT — Contrato de URL das duas superfícies: URLs relativas ao componente, rotas genéricas no standalone, check executável

**Ref:** [PLAN_CTX_WORKZONE_URLS_RELATIVAS.md](PLAN_CTX_WORKZONE_URLS_RELATIVAS.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); artefatos **verificados** em [`anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/`](../anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/README.txt) (`app-url.js`, `check-urls.js`, `test-app-url.js` — copiar verbatim; `desenho-verificado.txt` — o desenho completo, com os textos integrais da norma); [PROMPT_CTX_WORKZONE_SERVING](PROMPT_CTX_WORKZONE_SERVING.md) (a frente anterior — abriu o portão `HTML5Runtime_enabled`; esta começa no elo 6); [norma ui5-frontend.md](../../standards/ui5-frontend.md) (será alterada); [runbook §8.3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
**Pré-requisito:** `PLAN_CTX_WORKZONE_SERVING` executado — `HTML5Runtime_enabled: true` no `config` do `mav-ctx-app-content` (`mta.yaml` do shell) e o componente servido pelo Work Zone. O repo do shell **não tem commits**: a integração se prova pelo estado vivo (ETAPA 0).
**Resultado:** o **mesmo `.mtar`** carrega dados nas duas superfícies: no approuter standalone os 7 apps abrem e fazem chamadas `/ctx-<app>/odata/v4/main/…` e `/ctx-<app>/user-api/currentUser` → 200; no Work Zone o `ctx-runs` pede `…/<appHostId>.mavctxengine.ctxruns/~token~/user-api/currentUser` → 200 e `…/odata/v4/main/$metadata` → 200 ou 401/403 (destination resolveu), com **zero** requests à raiz do launchpad. `node tools/check-urls.js` (R0–R7, self-test 32 casos) e `node tools/test-app-url.js` (13) verdes e encadeados no `npm run lint`; norma `ui5-frontend.md §5.6` escrita; `DT-CTX-WZ-URLS-ABSOLUTAS-01` fechada com prova nas duas superfícies.

**Categoria de criticidade:** **CRÍTICA — contrato entre serviços** (o artefato UI ↔ os dois roteadores) **e** roteamento do caminho padrão do produto (`approuter/xs-app.json` central). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar os padrões existentes do shell: `tools/check-apps.js` (`coletar()` faz I/O, `verificar()` é pura, self-test por mutação por delta) e `tools/test-nav.js` (carregar AMD com `sap`/`document` injetados) são as referências estruturais dos dois artefatos novos; `apps/shared/` é a fonte única e `tools/sync-shared.js` propaga.
2. **Zero breaking changes** — O caminho padrão (standalone) não muda de alvo em nenhuma URL que funciona hoje: a tabela de corrida do PLAN §3.4 está **congelada em código** (`check-urls` R6, 21 linhas). As rotas raiz `^/user-api/(.*)$` e `^/odata/v4/main/(.*)$` **ficam** (kill-switch). A ETAPA 9 (retrocompat no navegador) é **bloqueante**.
3. **Leitura antes de escrita** — Ler o arquivo antes de alterar. Linhas do inventário (PLAN §4.1) medidas em 2026-08-28; o arquivo evolui.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0, incluindo os **anexos** (existem, têm o tamanho esperado) e o `check-urls` do anexo rodando contra o tree **intocado** (esperado: 79 problemas — é a prova de que o check morde antes de qualquer edição).
5. **Findings** — Divergências e dívidas entram na tabela `FINDINGS E DÍVIDA TÉCNICA` durante a execução. As observações TC-URL-45/46/49/50 (elo 7, escopos, nextLink, sessão no WZ) são findings de primeira classe mesmo quando vermelhas — cada uma vira DT própria, **não** bloqueia esta frente (PLAN §5.5).
6. **Premissas de framework** — A mecânica (`Manifest#resolveUri` ancorando URI relativa na base do componente; `toUrl(<ns>)` registrado por `Component.create({url})` no Work Zone e por `resourceroots` no standalone) foi **provada na fonte do UI5 1.136.21** pela investigação (PLAN §3.2). Nada fora disso é introduzido.
7. **Contrato de retorno de lib externa** — dois contratos controlam o fluxo desta entrega (verificados pela investigação em `scratchpad`/anexos; **re-ler na ETAPA 0**):

   - **UI5 `sap/ui/core/Manifest` + `_UrlResolver`** (`Manifest-dbg.js:688-692` → `_UrlResolver-dbg.js:129-136`): URI de `dataSources` que **começa por `/` ou tem esquema volta intacta**; URI relativa é ancorada em `_oBaseUri = sap.ui.require.toUrl(<sap.app.id com "."→"/">) + "/"` absolutizada contra `document.baseURI` e devolvida **relativa à página**. É por isso que o literal atual nunca é corrigido pelo UI5, e por isso que `"odata/v4/main/"` funciona nas duas superfícies.
   - **`@sap/approuter` `lib/middleware/path-rewriter.js:81`** *(caminho corrigido na ETAPA 0 — F2)*: `path = url.replace(route.source, route.target)` sobre a URL de `getCoreUrl(req)` (com query); o laço `:29-33` faz a **primeira rota que casa vencer**; `route.source` chega compilada por `configuration-utils.js:9` (`new RegExp(source.path || source, regexFlag)`, sem flag `i`); `$1` referencia o único grupo. É o que faz `^/ctx[a-z-]*/odata/v4/main/(.*)$ → /main/$1` preservar a query e exigir posição **antes** das rotas do repositório.

8. **"Relativo" é relativo ao COMPONENTE, nunca ao documento** (PLAN P3). No Work Zone o documento é `/cp.portal/html5-ui5appruntime.html`; toda URL de dados sai de `AppUrl.*` (helper) ou de `dataSources.uri` relativa no manifest (resolvida pelo Component). Um `fetch("odata/…")` sem helper é **defeito**, mesmo que funcione no standalone.
9. **Artefatos do anexo entram VERBATIM** — `apps/shared/app-url.js`, `tools/check-urls.js`, `tools/test-app-url.js`: `diff` contra o anexo tem de ser vazio. Foram medidos (13/13, 32 casos de self-test, 79→0). Ajuste neles só com finding que explique por que o medido não vale mais.
10. **Não adicionar dependência `app-url` em `SourcesListExt.js`/`SystemsListExt.js`** (PLAN §4.1 #40, R6): `tools/test-verbos-runtime.js:207-210` lança "dependência sem dublê". Só `ext/lib/write.js` depende do helper.
11. **Build e deploy pela junção ASCII com o `mbt` global** (pitfalls §4.15; runbook §8.1): `cd /c/mavctxbuild && mbt build -p=cf`; exit capturado **antes** de qualquer pipe; `node tools/check-dist.js` e `node tools/check-urls.js` (R7 = 0) sobre o `dist/` gerado; `unzip -p <mtar> META-INF/mtad.yaml` conferido. `npm run build`/`npx mbt` **mentem** (exit 0 com `.mtar` velho).
12. **Medição no Work Zone tem ordem e caches** (PLAN §5.4): TC-URL-40 pela URL real do Network (token novo); `?skipXSAppJsonCache=true` limpa só o cache do `xs-app.json`; metadata do app-host tem TTL 300 s — **mudou app-host, espere 5 min**. `curl` sem sessão não prova entrega (toda rota que resolve termina em gate xsuaa): a prova é navegador autenticado, nas **duas** superfícies.
13. **Etapa com ato de navegador é pausa de desenho, não parada do §10.2** — o agente executa o que alcança (edições, `node`, build, deploy, curls) e, quando a validação exige sessão autenticada, entrega ao operador a instrução exata + o que capturar, e registra o retorno verbatim. Nunca credencial; nunca git.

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

O serving do componente pelo Work Zone foi resolvido em 2026-08-28 (`PLAN_CTX_WORKZONE_SERVING`): o tile abre e o app renderiza. O que falta é o **elo 6**: as chamadas de dados usam caminhos raiz-absolutos (`/odata/v4/main/`, `/user-api/currentUser`) e batem na raiz do launchpad (404), enquanto no standalone casam as rotas 2–3 do `xs-app.json` central. Nenhuma superfície pode ser escolhida — o PLAN define o contrato: base do **componente** (`sap.ui.require.toUrl(<ns>)`) num helper único, manifests com `uri` relativa, duas rotas genéricas no central, casador do `session-guard` por segmento, norma §5.6 e `check-urls` R0–R7 com self-test. A investigação que sustenta o PLAN produziu os três artefatos novos já **medidos** (anexos) e um inventário linha a linha (PLAN §4.1) — este PROMPT os aplica, na ordem do PLAN §8, e prova nas duas superfícies.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (repos `mav-context-engine-shell` e `mav-context-engine`, anexos) + ambiente DEV.

PLAN e PROMPT redigidos em 2026-08-28. Execução >7 dias depois → re-validar todos os itens e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado (estado vivo — o shell não tem commits)

- [ ] `grep -n "HTML5Runtime_enabled: true" mta.yaml` (shell) → 1 hit no módulo `mav-ctx-app-content`
- [ ] `curl -s -o /dev/null -w '%{http_code}' https://mav-context-engine-dev.launchpad.cfapps.us10.hana.ondemand.com/280457e6-869d-4192-9d1c-3b0fb3b26aeb.mavctxengine.ctxonboarding/manifest.json` → **200** (a forma federada resolve; 404 = o portão fechou de novo — PARADA)
- [ ] `cf html5-list -d` → 7 apps

### 0.2 Anexos e ferramental

- [ ] `wc -l docs/work/anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/{app-url.js,check-urls.js,test-app-url.js}` (engine) → **93 / 582 / 137**
- [ ] `node docs/work/anexos/PLAN_CTX_WORKZONE_URLS_RELATIVAS/check-urls.js "<raiz do shell>"` contra o tree **intocado** → `FALHA — 79 problema(s)` com `self-test OK — 32 casos` (é o TC-URL-02; número diferente = o tree mudou desde o desenho → registrar finding e reconciliar antes de editar)
- [ ] `ls /c/mavctxbuild/mta.yaml` → a junção existe; `mbt --version` → `1.2.47` (global); `unzip -v` disponível
- [ ] `node -e "console.log(require('./package.json').scripts['check:front'])"` (shell) → contém `check-shared.js`; `ls tools/sync-shared.js tools/check-deps.js tools/test-write.js tools/test-session-guard.js tools/test-odata-paging.js tools/test-nav.js` → existem

### 0.3 Ancoragem no alvo (shell, salvo indicação)

- [ ] `grep -n 'USER_API = "/user-api/currentUser"' apps/shared/base-controller-core.js` → `:63`; `grep -n '"/user-api/currentUser"' apps/shared/user-scopes.js` → `:38`; `grep -n 'ROTAS_DE_DADOS = ' apps/shared/session-guard.js` → `:263`
- [ ] `grep -l '"/odata/v4/main/"' apps/*/webapp/manifest.json | wc -l` → **6**; `grep -l 'sap-approuter-userapi' apps/*/webapp/xs-app.json | wc -l` → **7**
- [ ] `grep -c '"source"' approuter/xs-app.json` → **33**; `node -e "console.log(require('./approuter/xs-app.json').routes[4].source)"` → `^/ctx-sources/(|\?.*)$` (o índice 4 é onde as rotas novas entram); `routes[3].source` → `^/odata/v4/main/(.*)$`
- [ ] `grep -n "const EXTERNOS" tools/check-deps.js` → `:18` ou `:19`, valor `[/^sap\//, /^jquery/]`
- [ ] `ls apps/shared/app-url.js tools/check-urls.js tools/test-app-url.js` → **não existem** (são novos)
- [ ] `grep -n "DEFAULT_BASE = \"/odata/v4/main/\"" apps/ctx-onboarding/webapp/service/Api.js apps/ctx-sources/webapp/ext/lib/write.js` → `:47` e `:41`; `grep -n 'BASE = "/odata/v4/main/"' apps/ctx-matrices/webapp/service/Backend.js apps/ctx-rules/webapp/model/backend.js` → `:29` e `:30`
- [ ] `grep -n 'fetch("/user-api/currentUser"' apps/ctx-launchpad/webapp/Component.js` → `:103`; `grep -n 'Uri="/odata/v4/main/$metadata"' apps/ctx-runs/webapp/annotations/annotations.xml` → `:24`
- [ ] `grep -n "url.replace(route.source, route.target)" approuter/node_modules/@sap/approuter/lib/middleware/path-rewriter.js` → `:81` (Diretiva 7; caminho corrigido — F2); `ls approuter/url-normalizer.js` → existe
- [ ] `grep -rn "1.136" mta.yaml apps/ctx-runs/ui5.yaml 2>/dev/null | head -2` → versão do UI5 = **1.136.21** (divergiu → re-medir TC-URL-41/44 com atenção; a mecânica foi provada nessa versão)
- [ ] engine: `grep -n "^### 5.5" docs/standards/ui5-frontend.md docs/standards/pitfalls.md` → âncoras das seções novas; `grep -c "## Observações" docs/architecture/adr/ADR-0013-ui-hibrida-work-zone.md` → 0 (a seção será criada)
- [ ] `grep -n "Status:" docs/work/PLAN_CTX_WORKZONE_URLS_RELATIVAS.md` → `Planejado`

**Runtime:** o único item de runtime desta etapa é o curl do 0.1 (rota federada resolve) — nenhum caminho novo é exercitado.

---

## ETAPA 1 — `check-deps.js` aceita as dependências especiais do AMD (Complexidade: Trivial)

**Arquivos:** `tools/check-deps.js`

Pré-requisito de todo verde: sem isto o `["module"]` do helper reprova o `npm run lint`.

```js
// ANTES (tools/check-deps.js:18-19)
const EXTERNOS = [/^sap\//, /^jquery/];
// DEPOIS
/**
 * Prefixos de módulo servidos pelo runtime do UI5, não pelo app — e as três dependências
 * ESPECIAIS do AMD (`require`, `exports`, `module`; ui5loader), que não são arquivos.
 */
const EXTERNOS = [/^sap\//, /^jquery/, /^(require|exports|module)$/];
```

### Validação da Etapa 1

**Estática:** `grep -n "require|exports|module" tools/check-deps.js` → 1 linha.

**Runtime:** `node tools/check-deps.js` → exit 0. TC-URL-17: criar `apps/ctx-runs/webapp/__mut__.js` com `sap.ui.define(["foo/bar","module"], function(){});` → `node tools/check-deps.js` **FALHA só por `"foo/bar"`** (exit 1, mensagem cita `foo/bar` e não `module`); remover o arquivo → exit 0.

---

## ETAPA 2 — Helper `apps/shared/app-url.js` + sincronização + `test-app-url` (Complexidade: Baixa)

**Arquivos:** `apps/shared/app-url.js` (novo, verbatim do anexo), `apps/*/webapp/shared/app-url.js` (7 cópias via `sync-shared`), `tools/test-app-url.js` (novo, verbatim do anexo).

1. Copiar `anexos/…/app-url.js` → `apps/shared/app-url.js`; `diff` vazio.
2. `node tools/sync-shared.js` → 7 cópias.
3. Copiar `anexos/…/test-app-url.js` → `tools/test-app-url.js`; `diff` vazio.

### Validação da Etapa 2

**Estática:** `diff docs/…/anexos/…/app-url.js apps/shared/app-url.js` → vazio; `ls apps/*/webapp/shared/app-url.js | wc -l` → 7; `node tools/check-shared.js` → OK (TC-URL-11); `node tools/check-deps.js` → OK com `"module"` (TC-URL-12).

**Runtime:** `node tools/test-app-url.js` → `[test-app-url] OK — 13 casos`, exit 0 (TC-URL-06). Mutação de sanidade: em `apps/shared/app-url.js` trocar `return oRaiz.pathname;` por `return "./";` → `test-app-url` **falha** (invariante `^/.*/$` e casos standalone/WZ); restaurar (diff vazio de novo).

---

## ETAPA 3 — Fonte única, gateways, manifests, annotations, prosa (Complexidade: Alta)

**Arquivos:** os do PLAN §4.1 #2–14, #16–27, #30–39, #42–44, #46–49, #51, **junto com** `tools/test-write.js` (#60).

Ordem interna obrigatória (cada passo com `Read` antes do `Edit`):

1. **Prova de mordida ANTES de tocar o guard (TC-URL-18):** aplicar em `tools/test-session-guard.js` os fixtures novos do PLAN §4.7 (após `:158`, `:165`, `:181`) e rodar `node tools/test-session-guard.js` contra o `session-guard.js` **antigo** → tem de **FALHAR** com `sessão morta no ODataModel do standalone passou despercebida`. Registrar o output na tabela de findings. Só então:
2. `apps/shared/session-guard.js` (#10–11): `RE_ROTA_DE_DADOS = /(^|\/)(odata|user-api)\//` com o comentário do PLAN §4.3; `_ehPaginaDeLogin` usa `RE_ROTA_DE_DADOS.test(sUrl)`; `_isAuthenticatedUrl` inalterado (#12).
3. `apps/shared/base-controller-core.js` (#2–4, #6): dep `"./app-url"` (último parâmetro `AppUrl`), remover `USER_API` e seu comentário, `fetch(AppUrl.userApi(), …)`, prosa `:66`.
4. `apps/shared/user-scopes.js` (#7–9); `apps/shared/odata-paging.js` só a prosa `:58` (#14) — **código inalterado** (#13).
5. `node tools/sync-shared.js`.
6. Gateways **com** `test-write.js` no mesmo passo: `apps/ctx-onboarding/webapp/service/Api.js` (#22–27, `initFromComponent` do PLAN §4.3 com `AppUrl.resolve(sUri)` **fora** do `try`); `apps/ctx-matrices/webapp/service/Backend.js` (#30–32); `apps/ctx-rules/webapp/model/backend.js` (#34–36); `apps/ctx-sources/webapp/ext/lib/write.js` (#37–39); `tools/test-write.js` (#60: stub `AppUrl`, `BASE_STUB`, TW-9). **Não tocar** `SourcesListExt.js`/`SystemsListExt.js` (#40, Diretiva 10).
7. `apps/ctx-launchpad/webapp/Component.js` (#42–44).
8. 6 manifests (#16–21): `"uri": "odata/v4/main/"`.
9. `apps/ctx-runs/webapp/annotations/annotations.xml:24` → `Uri="$metadata"` (#46) + prosa `:6` (#47); `apps/ctx-runs/webapp/Component.js:23` (#48); `apps/ctx-sources/webapp/Component.js:26` e `annotations/annotations.xml:11` (#49).
10. `apps/ctx-runs/webapp/xs-app.json:23-27`: `"authenticationType": "xsuaa"` na rota user-api (#51).
11. `tools/test-odata-paging.js` (#63: `BASE_WZ` + caso prefixado) e `tools/test-nav.js:116,130` (#61: 6º stub).

### Validação da Etapa 3

**Estática:**

- [ ] TC-URL-16: `grep -rnE "[\"'\`]/(odata|user-api)/" apps/shared apps/*/webapp --include=*.js --include=*.json --include=*.xml | grep -v /webapp/shared/ | grep -v /dist/ | wc -l` → **0**
- [ ] `grep -l '"odata/v4/main/"' apps/*/webapp/manifest.json | wc -l` → 6; `grep -c "ROTAS_DE_DADOS" apps/shared/session-guard.js` → 0; `grep -c "RE_ROTA_DE_DADOS" apps/shared/session-guard.js` → ≥2
- [ ] `grep -n "shared/app-url" apps/ctx-sources/webapp/ext/controller/*.js | wc -l` → **0** (Diretiva 10)
- [ ] `node tools/check-shared.js` → OK; `node --check` em cada `.js` tocado

**Runtime:** `node tools/test-session-guard.js` → OK com as 3 formas (TC-URL-08); `node tools/test-write.js` → TW-1..9 OK, URL da escrita = `BASE_STUB + "Sources(abc)"` (TC-URL-07); `node tools/test-odata-paging.js` → 12 casos OK (TC-URL-09); `node tools/test-nav.js` → OK (TC-URL-10); `node tools/test-verbos-runtime.js` → OK (prova que #40 foi respeitado).

---

## ETAPA 4 — Rotas genéricas no `xs-app.json` central (Complexidade: Baixa)

**Arquivos:** `approuter/xs-app.json`

Inserir as duas rotas do PLAN §4.5 **no índice 4** (após `^/odata/v4/main/(.*)$`, antes de `^/ctx-sources/(|\?.*)$`), na ordem: odata primeiro, user-api depois. Nenhuma outra rota muda. Comentário não é possível em JSON: a justificativa vive no PLAN §3.4 e no `check-urls` R6.

### Validação da Etapa 4

**Estática:** `grep -c '"source"' approuter/xs-app.json` → **35**; `node -e "const r=require('./approuter/xs-app.json').routes;console.log(r[4].source, r[5].source, r[6].source)"` → `^/ctx[a-z-]*/odata/v4/main/(.*)$ ^/ctx[a-z-]*/user-api/(.*)$ ^/ctx-sources/(|\?.*)$`; `node tools/check-apps.js` → `self-test OK — 15 mutações`, OK (TC-URL-13 — nenhum app fantasma `ctx[a-z-]*`).

**Runtime:** deferido para a ETAPA 9 (exige deploy); a corrida é provada estaticamente pelo `check-urls` R6 na ETAPA 5.

---

## ETAPA 5 — `tools/check-urls.js` + `package.json` (Complexidade: Média)

**Arquivos:** `tools/check-urls.js` (novo, verbatim do anexo), `package.json` (#64).

1. Copiar `anexos/…/check-urls.js` → `tools/check-urls.js`; `diff` vazio.
2. `package.json` `check:front`: inserir `node tools/check-urls.js && node tools/test-app-url.js` logo após `node tools/check-shared.js`.

### Validação da Etapa 5

**Estática:** `grep -c "check-urls.js" package.json` → 1; `grep -c "test-app-url.js" package.json` → 1.

**Runtime:**

- [ ] `node tools/check-urls.js` → `self-test OK — 32 casos`; R1–R6 = **0**; **R7 acusa os 7 preloads do `dist/` velho** (esperado até a ETAPA 8 — é a prova de que R7 morde; registrar a contagem) → exit 1 por R7 apenas. Se R1–R6 ≠ 0: a ETAPA 3/4 ficou incompleta — corrigir e re-rodar.
- [ ] TC-URL-03: remover temporariamente a rota genérica de odata → `check-urls` acusa R3 (6 apps) + R6 (`/ctx-runs/odata/v4/main/…` → repo); restaurar.
- [ ] TC-URL-04: mover as 2 genéricas para depois de `^/ctx-sources/(.*)$` → R3 acusa `ctx-sources`; restaurar.
- [ ] TC-URL-05: `"uri": "/odata/v4/main/"` em 1 manifest + `var USER_API = "/user-api/x"` no core → R2 + R1 acusam `arquivo:linha`; restaurar (TC-URL-16 volta a 0).
- [ ] TC-URL-19: restaurar `ROTAS_DE_DADOS` + `indexOf` no guard → R1 acusa `session-guard.js` ×2 **e** `test-session-guard` falha nas formas sem barra; restaurar.

---

## ETAPA 6 — `npm run lint` do shell verde (Complexidade: Baixa)

**Arquivos:** somente execução (na junção `C:\mavctxbuild`).

### Validação da Etapa 6

**Runtime (obrigatória):** `cd /c/mavctxbuild && npm run lint > lint.log 2>&1; echo $?` → **0** (eslint + `check-deps` + `check-apps` + `check:front` inteiro — com `check-urls` ainda vermelho em R7 se o `dist/` for velho: nesse caso rodar `npm run build` de cada app antes, ou aceitar o R7 aqui e provar na ETAPA 8; registrar qual foi). TC-URL-01…19 verdes; contagens na tabela de findings.

---

## ETAPA 7 — Norma, pitfalls, ADR Observações, docs do shell, runbook (Complexidade: Média)

**Arquivos:** engine `docs/standards/ui5-frontend.md` (§5.6 nova + edições cirúrgicas §5.2/§5.4/§6.1/§6.4/§7.1/§9/§10/§11/§12 — PLAN §4.9, textos integrais em `anexos/…/desenho-verificado.txt` linhas 1137–1191), `docs/standards/pitfalls.md` (§5.6 nova após §5.5), `docs/architecture/adr/ADR-0013-ui-hibrida-work-zone.md` (`## Observações`, corpo intacto), `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3 (linha da tabela de erros → aponta para a norma); shell `README.md:5,34`, `docs/qualidade-ui.md:35-36,115`, `docs/new-app-guide.md:88,94` (#68).

Registro de parâmetros: a entrega não introduz env var; introduz **dois scripts de guarda** (`check-urls`, `test-app-url`) — documentados na norma §5.6 ("Como se verifica") e no `docs/qualidade-ui.md` do shell.

### Validação da Etapa 7

**Estática:** `grep -n "^### 5.6" docs/standards/ui5-frontend.md docs/standards/pitfalls.md` → 2 hits; `grep -c '"/user-api/currentUser"' docs/standards/ui5-frontend.md` → 0 como prescrição (só pode restar dentro da tabela das três formas, como exemplo do erro); `grep -c "## Observações" docs/architecture/adr/ADR-0013-ui-hibrida-work-zone.md` → 1; `npm run gen:index && npm run lint:docs` (engine) → exit 0 (TC-URL-15 — inclusive `lint-adr-principle` com o corpo do ADR intacto).

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 8 — Build dos 7 apps + `.mtar` + deploy (Complexidade: Média)

**Arquivos:** `apps/*/dist/` (gerados), `mta_archives/mav-ctx-shell_1.0.0.mtar`.

1. `cd /c/mavctxbuild && mbt build -p=cf > build.log 2>&1; MBT=$?` (o `mbt` roda `npm ci && npm run build` de cada app — o `prebuild` re-sincroniza o `shared/`).
2. `node tools/check-dist.js; CHK=$?` → 7/7 `dist/` frescos.
3. `node tools/check-urls.js; CU=$?` → **R7 = 0** nos 7 preloads (TC-URL-14); `grep -c '"module"' apps/ctx-runs/dist/Component-preload.js` → ≥1.
4. `unzip -p mta_archives/mav-ctx-shell_1.0.0.mtar META-INF/mtad.yaml | grep -c "HTML5Runtime_enabled:"` → 1 (o portão da frente anterior continua no artefato).
5. Baseline de retrocompat **antes** do deploy: `H=https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com`; `curl -s -o /dev/null -w '%{http_code}' $H/` → 302; `$H/ctx-launchpad/` → 200; `$H/ctx-runs/` → 200; `cf html5-list -d | grep -c 280457e6` → 7.
6. `[ $MBT = 0 ] && [ $CHK = 0 ] && [ $CU = 0 ] && cf deploy C:/mavctxbuild/mta_archives/mav-ctx-shell_1.0.0.mtar -f > deploy.log 2>&1; echo $?` → 0 e `Process finished.` no log.

### Validação da Etapa 8

**Estática:** `ls -la --time-style=+%H:%M mta_archives/*.mtar` → timestamp de agora; os três exit codes = 0 registrados na tabela de findings.

**Runtime:** deploy `Process finished.`; após 2 min, baseline repetido → **302 / 200 / 200 / 7** idênticos; `curl -s -o /dev/null -w '%{http_code}' $H/foo/odata/v4/main/x` → 404 (TC-URL-26 — o `static`, não o backend); `curl -s -o /dev/null -w '%{http_code}' $H/ctx-runs/odata/v4/main/` → 302/200 (rota resolve — não mais 404 seco; conteúdo exige sessão).

---

## ETAPA 9 — Standalone: retrocompatibilidade BLOQUEANTE + happy path (Complexidade: Média — ato do operador)

**Arquivos:** somente execução.

`curl` (agente): TC-URL-20 (`/ctx-runs` → 302 `/ctx-runs/`), TC-URL-25 (`/odata/v4/main/$metadata`, `/user-api/currentUser`, `/resources/sap-ui-core.js` → resolvem, kill-switch intacto), TC-URL-26. Navegador autenticado (operador, Diretiva 13): TC-URL-21 (os 7 apps abrem pelo launchpad; Network mostra `/ctx-<app>/odata/v4/main/…` e `/ctx-<app>/user-api/currentUser` → 200; zero 404 sob `/ctx-<app>/`), TC-URL-22/23 (HEAD csrf + `$batch`; user-api sob prefixo = mesmo payload da raiz), TC-URL-24 (`/ctxruns/` e `/ctxonboarding/` compactos — `curl -I <shell>/ctxruns/xs-app.json` antes), TC-URL-27 (home/logout/tiles/`nav.toApp`), TC-URL-28 (troca de idioma não vaza query para a base), TC-URL-29 (nextLink relativo, 2ª página sob o prefixo), TC-URL-30 (FE sem "schema cannot span", UM `$metadata`), TC-URL-31 (sessão expirada abre o diálogo — o guard novo casando `odata/v4/main/$batch`).

### Validação da Etapa 9

**Runtime (bloqueante — falha aqui reverte o deploy ao `.mtar` anterior e volta à ETAPA 3):** os 7 apps carregam dados; tabela de findings com as URLs observadas no Network de pelo menos 3 apps (um FE, um freestyle por fetch, o launchpad) e o resultado de cada TC-URL-20…31 (verde, ou finding com output verbatim).

---

## ETAPA 10 — Work Zone: cadeia de observação do elo 6 (Complexidade: Média — ato do operador)

**Arquivos:** somente execução. Ordem **obrigatória** (PLAN §5.4); esperar 5 min após o deploy (cache da metadata do app-host).

1. TC-URL-40 (operador, Network): `manifest.json` do token novo traz `"uri": "odata/v4/main/"` — senão é deploy/token velho, parar e esperar.
2. TC-URL-41 (operador, Console no iframe): `sap.ui.require.toUrl("ctx-runs")` e `sap.ui.require("ctx-runs/shared/app-url").base()` → prefixo com `~token~`, sem `cp.portal`, mesma origem. Registrar a forma exata do token.
3. TC-URL-42 (operador ou curl com a sessão): `…/~token~/user-api/currentUser?skipXSAppJsonCache=true` → 200 JSON.
4. TC-URL-43: `…/~token~/odata/v4/main/$metadata?skipXSAppJsonCache=true` → 200 **ou** 401/403 (destination resolveu); 500 "Cannot get destination configuration" = DT destination.
5. TC-URL-44 (operador, Network ao abrir o ctx-runs pelo tile): HEAD csrf + `$batch` + `user-api` **sob o prefixo**; **zero** requests a `launchpad…/odata/…` na raiz ou `/cp.portal/odata/…`.
6. Observações registradas, não bloqueantes: TC-URL-45 (status do `$batch` — **401 é o esperado pelo código**, elo 7 → DT), TC-URL-46 (`scopes` do `currentUser` — fail-closed → DT), TC-URL-47 (ctx-onboarding), TC-URL-48 (ctx-sources salvar), TC-URL-49 (nextLink), TC-URL-50 (sessão expirada).

### Validação da Etapa 10

**Runtime:** **Elo 6 fecha com TC-URL-40/41/42/44 verdes e TC-URL-43 ∈ {200, 401, 403}.** Cada observação vermelha (45/46/49/50) vira linha na tabela de DTs com o output verbatim — nunca "pendente" vago.

---

## ETAPA 11 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Operações git NUNCA são etapa — são exclusivas do operador humano.

- [ ] `DT-CTX-WZ-URLS-ABSOLUTAS-01` fechada pelo protocolo do `/close-dt`: RESOLVIDA **primeiro** (guarda = `check-urls` R1/R2/R7 + `test-app-url`; call site = `AppUrl.*` nos gateways e `uri` relativa nos manifests; discriminador = TC-URL-02 (79) → TC-URL-01 (0) e TC-URL-18; runtime = TC-URL-21 e TC-URL-44 com URLs observadas), depois **remoção** da CONSOLIDADA (§17) e da PENDENTES.
- [ ] DTs novas das observações vermelhas (elo 7 / escopos no WZ / nextLink / sessão no WZ) nascem nos dois registries no mesmo ato, com as 2 saídas candidatas do PLAN §6 R1 quando for o elo 7.
- [ ] Nota de fecho no PLAN (`Status: Executado` + blockquote com o que a execução ensinou) e mover o par para `docs/work/done/` **somente** com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa; ajustar os links relativos dos arquivos movidos (`../x` → `../../x`; `anexos/` → `../anexos/`); `npm run gen:index && npm run lint:docs` → 0.

### Validação da Etapa 11

- [ ] `grep -rn "DT-CTX-WZ-URLS-ABSOLUTAS-01" docs/debt/` → 0; `grep -c` na RESOLVIDA → ≥1
- [ ] `ls docs/work/done/PROMPT_CTX_WORKZONE_URLS_RELATIVAS.md docs/work/done/PLAN_CTX_WORKZONE_URLS_RELATIVAS.md` → presentes; ausentes de `docs/work/`

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) — inclui o `check-urls` do anexo contra o tree intocado (79) | Baixa | somente leitura |
| 1 | `check-deps.js` aceita `require/exports/module` | Trivial | `tools/check-deps.js` |
| 2 | Helper `app-url.js` (verbatim) + sync + `test-app-url` (13) | Baixa | `apps/shared/`, `tools/` |
| 3 | Prova de mordida do guard → fonte única, gateways + `test-write`, launchpad, manifests, annotations, prosa, `ctx-runs/xs-app.json` | Alta | apps, `tools/test-*` |
| 4 | 2 rotas genéricas no índice 4 do central | Baixa | `approuter/xs-app.json` |
| 5 | `check-urls.js` (verbatim) + `package.json`; mutações TC-03/04/05/19 | Média | `tools/`, `package.json` |
| 6 | `npm run lint` do shell verde | Baixa | execução |
| 7 | Norma §5.6, pitfalls §5.6, ADR Observações, docs do shell, runbook | Média | engine `docs/`, shell docs |
| 8 | Build dos 7 apps + R7 = 0 + `.mtar` + deploy + baseline | Média | `dist/`, `mta_archives/` |
| 9 | Standalone: retrocompat BLOQUEANTE + happy (TC-20…31) | Média | navegador + curl |
| 10 | Work Zone: cadeia do elo 6 (TC-40…50) | Média | navegador + curl |
| 11 | Registries + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. A 3 e a 4 são independentes entre si (a 5 exige ambas); a 7 pode correr em paralelo com a 8.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Baixa | **Linhas do inventário §4.1 deslocadas** nos 4 gateways: `Api.js` `DEFAULT_BASE` em **:51** (inventário: 47-48), `write.js` em **:43** (41), `Backend.js` em **:38** (29), `backend.js` em **:46** (30). Os tokens são únicos e presentes; só o número derivou (provável contagem sobre o tree sintético da investigação) | Nenhum no desenho — as âncoras de edição são por conteúdo, e o Protocolo 3 (Read antes de Edit) cobre; demais linhas do inventário podem ter o mesmo desvio | Registrado; executor ancora por token, nunca por número de linha |
| F2 | 0 | Média | **`path-rewriter.js` não está em `lib/utils/`** (citação da investigação): o arquivo real é **`lib/middleware/path-rewriter.js`**, mecanismo **re-verificado à fonte** — `:81 path = url.replace(route.source, route.target)`, laço primeira-rota-vence `:29-33`, destination `:103`, regex compilada sem flag `i` (`lib/utils/configuration-utils.js:9`) | O contrato da Diretiva 7 está **intacto**; era erro de citação, não de mecanismo | Diretiva 7, item 0.3 e ATALHO corrigidos neste PROMPT; PLAN §3.2-5 corrigido com nota |
| F3 | 0 | Info | **TC-URL-02 confirmado contra o tree intocado:** `node <anexo>/check-urls.js <shell>` → `self-test OK — 32 casos` + `FALHA — 79 problema(s)` — exatamente o medido pela investigação | O check morde antes de qualquer edição; a linha de base do desenho vale | Registrado verbatim |
| F4 | 3 | Info | **TC-URL-18 provado:** com os fixtures novos e o guard **antigo**, `test-session-guard` falhou com a mensagem exata prevista — `sessão morta no ODataModel do standalone passou despercebida`. Os casos de 401 passaram (escopo é outro caminho); quem quebra é o eixo do HTML-com-200, que usava `indexOf("/odata/")` | A guarda nova morde de verdade — não é teste tautológico | Registrado antes de trocar o guard, como o PLAN exige |
| F5 | 5 | Média | **TC-URL-19: a primeira tentativa não provou nada — bug do instrumento.** O `node -e` com regex escapada não substituiu a linha do `RE_ROTA_DE_DADOS`, só o corpo do `if`; o arquivo ficou com `ReferenceError` (2 FAILs no teste) e **nenhum literal novo**, então o R1 corretamente não acusou. Refeita a mutação, o check acusa **`session-guard.js:273 ×2`** e o teste falha — os dois eixos, como o PLAN previa | Quase virou "gap do check" no relatório. É o padrão recorrente do projeto: mutação cega que não aplica | Mutação refeita e medida; nenhuma mudança no `check-urls` |
| F6 | 5 | **Alta — corrige o PLAN §4.1 #55** | O PLAN classificou a prosa do i18n (`ctx-launchpad/i18n/*.properties`) como **opcional**, "fora do escopo do check: não são .js/.json/.xml". **Errado:** o build **inlina os `.properties` dentro do `Component-preload.js`**, então a prosa vira literal em `.js` e o **R7 acusa** (2 dos 41 problemas restaram só por isso, depois de fonte e dist limpos) | Sem corrigir, o `npm run lint` ficaria vermelho para sempre com a fonte inteira correta. E a prosa estava **factualmente errada**: dizia que o launchpad lê `/user-api/currentUser`, quando o código passou a usar `AppUrl.userApi()` | Prosa corrigida em `i18n.properties:61` e `i18n_en.properties:58`, `ctx-launchpad` rebuildado → R7 = 0; `check-i18n` verde |
| F7 | 6 | **Alta — interação não prevista com outra guarda** | `tools/check-http-lang.js` quebrou de duas formas. (1) A dispensa do user-api é por **literal** (`FORA_DO_BACKEND = "/user-api/"`, seguindo constante via `urlLiteral`, profundidade 3): trocar a constante por `AppUrl.userApi()` mata a trilha e os 3 sítios de user-api (`ctx-launchpad/Component.js`, `base-controller-core`, `user-scopes`) passariam a contar como clientes do CAP. (2) O self-test escolhe o arquivo a mutar com `primeiroCliente`, que usava `literal()` enquanto a regra usa `urlLiteral()` — **os dois lados divergiam**, e a mutação passou a alterar um arquivo dispensado (1 → 4 mutações inertes ao corrigir só o primeiro lado) | O self-test **aborta antes** da verificação real, então a guarda estava se provando contra o vazio sem ninguém notar. Nenhuma outra guarda do shell foi afetada | Predicado único `ehUserApiDoHelper()` usado pelos **dois** lados (regra + escolha da mutação), com o porquê no comentário. `check-http-lang`: self-test 23 mutações + 4 formas legítimas, 4 clientes, 3 sítios `fora … rota do approuter` — verde |
| F8 | 3 | Info | O caso `TW-9` que o PLAN mandava criar **já existia** no `test-write.js` (é o do carimbo de idioma). O caso novo entrou como **TW-10** ("a base do serviço vem do helper, não de literal") | Numeração do PLAN §4.7 desatualizada; nenhum efeito no desenho | Registrado |
| F9 | 6 | Baixa | O `check-urls.js` do anexo **não passa no eslint do shell**: `catch (e)` com `e` não usado é `no-unused-vars` (`:250`). O artefato foi medido contra um tree sintético, nunca contra o `npm run lint` real | Divergência do "verbatim" da Diretiva 9, com justificativa | Corrigido para binding opcional (`catch { continue; }`) — 1 caractere de semântica idêntica; o anexo fica como está, com esta nota |
| F10 | 6 | Info | `check-dist` acusou o `.mtar` **empacotado antes** do `dist/` do `ctx-launchpad` (rebuild pós-empacotamento, F6) — exatamente a guarda de frescor do pitfalls §4.14 | Nenhum: pegou antes do deploy. `.mtar` regerado | Registrado como prova de que a guarda morde |
| F11 | 8 | **Média — invalida parte do TC-URL-26** | No approuter standalone, `curl` **sem sessão** é totalmente não-discriminante: `/ctx-runs/odata/v4/main/`, `/ctx-runs/user-api/currentUser` e **`/foo/odata/v4/main/x`** devolvem a MESMA página de login (`200`, `text/html`, ~750 B) — o catch-all `^/(.*)$ → static` também exige `xsuaa`. Medido antes do deploy | O TC-URL-26 ("`/foo/odata/…` → 404 do static, não o backend") **não é verificável por curl anônimo**; e o "404" que ele espera nunca aparece sem sessão. A prova de que a rota genérica não vazou para `/foo/…` é a **simulação de roteamento** (`check-urls` R6, 21 linhas congeladas, medida offline) mais a observação autenticada da ETAPA 9 | TC-URL-26 reclassificado: verificação estática por R6 + confirmação no navegador do operador. Nenhuma mudança de desenho |
| F12 | 8 | Info — **deploy provado no artefato** | `DEPLOY_EXIT=0`, `Process finished` às 16:28:30. Metadata do repositório após o upload: `ctxruns changedOn Tue, 01 Sep 2026 19:26:55 GMT`, `deployId 8ed2338c-81ff-4a30-b198-9dc9639aee33`, `HTML5Runtime_enabled: true`. Baixando o app **do repositório** e abrindo o ZIP: `manifest.json` → `dataSources.mainService.uri = "odata/v4/main/"` (**relativa**) e `Component-preload.js` → **0** literais raiz-absolutos | O que está publicado é o artefato novo — não é inferência de build local. Retrocompat de roteamento no standalone idêntica ao baseline (302 / 200 / 200 / 302 / 7) e forma federada resolvendo (200) nos dois launchpads | Prova lida do próprio repositório HTML5, não do `dist/` local |
| F13 | 9 | **Info — ETAPA 9 VERDE (operador)** | O operador confirmou em 2026-09-01: *"o mesmo teste no approuter custom, funcionou"* — os apps abrem e carregam dados no standalone com o **mesmo `.mtar`** que serve o Work Zone | Retrocompatibilidade do caminho PADRÃO provada em runtime observado, não por curl (que é não-discriminante — F11). TC-URL-21 verde | Observação do operador em navegador autenticado |
| F14 | 10 | **Alta — ELO 6 FECHADO (o objetivo da frente)** | URL observada pelo operador no Work Zone do assinante: `https://customer-consumer-subaccount.launchpad…/280457e6-…mavctxengine.ctxonboarding/~8ed2338c-81ff-4a30-b198-9dc9639aee33~/odata/v4/main/listSystemTypes()`. Host do assinante, prefixo federado de 3 segmentos, `deployId` **novo**, e `odata/v4/main/` **sob o prefixo** — nunca na raiz do launchpad | É exatamente a forma que o contrato de URL tinha de produzir. Antes desta frente a mesma chamada ia para `…launchpad…/odata/v4/main/listSystemTypes()` (raiz) e dava 404. TC-URL-44 verde no eixo que importa: **zero** requests à raiz | A URL crua é a prova; nenhuma inferência |
| F15 | 10 | **Alta — ELO 7 confirmado, com o mecanismo MEDIDO** | A chamada acima responde **401**. Causa medida na metadata do repositório: `configuration.destinations` traz `{"forwardAuthToken": true, "name": "mav-ctx-srv", …}` — destination de **instância**, fluxo **ENV, sem troca de token**: o approuter gerenciado repassa o token de login do *launchpad*, cuja audiência o `xssec` do CAP recusa. No standalone o mesmo `forwardAuthToken` funciona porque ali a sessão já é do `mav-ctx-auth`. `xs-security.json` do `mav-ctx-auth` **não tem** `granted-apps` (só `scopes`, `attributes`, `role-templates`) | Era o **resultado esperado pelo código** (PLAN §6 R1, probabilidade Alta, PROVADO por leitura) e **não é regressão desta frente**: o contrato de URL entregou a chamada no lugar certo; quem recusa é a autenticação. Fora do escopo declarado (PLAN D10) | DT nova `DT-CTX-WZ-TOKEN-ELO7-01`, com as duas saídas candidatas agora afiadas pela medição |
| F16 | 10 | Média | Com o 401 do elo 7, o `session-guard` abre o diálogo **"Sessão expirada — sua sessão não está mais ativa"**. A sessão do launchpad está **viva**; o que falha é a audiência do token no CAP. O guard não tem como distinguir 401-de-sessão de 401-de-audiência | Mensagem enganosa exatamente no cenário que o produto passará a ter enquanto o elo 7 não fechar: o usuário é instruído a atualizar a aplicação, o que não resolve nada | Registrado na `DT-CTX-WZ-TOKEN-ELO7-01`; a redação da mensagem é decisão de produto, não desta frente |
| F17 | 9-10 | **CRÍTICA — as duas superfícies PROVADAS com sessão real** | O operador autorizou o uso do usuário de teste (`admin@test.com`, ambiente DEV, rotação prevista). Sem navegador disponível, o fluxo OAuth foi **simulado por HTTP** com cookie jar (`scratchpad/navegador.js` + `login.js`): approuter → XSUAA (`customer-consumer-subaccount.authentication…`) → IAS (`al9oatp8n.accounts.ondemand.com`, `logOnForm` com `j_username`/`j_password`, `authenticity_token` e `xsrfProtection`) → `/login/callback`. **STANDALONE:** `/ctx-runs/odata/v4/main/$metadata` → **200 EDMX 97.961 b com `EntityContainer`**; `/ctx-onboarding/…/listSystemTypes()` e `/ctx-rules/…/Rules?$top=1` → **200 JSON**; `/ctx-runs/user-api/currentUser` e `/ctx-launchpad/…` → **200 JSON**; rotas raiz (kill-switch) → **200**; **`/foo/odata/v4/main/x` → 404 (9 b)**; forma compacta `/ctxruns/…` → **200**; `HEAD /ctx-runs/odata/v4/main/` com `x-csrf-token: Fetch` → **token recebido**. **WORK ZONE:** sob `/<appHostId>.mavctxengine.<app>/~8ed2338c-…~/` → `manifest.json` **200** (com `uri = "odata/v4/main/"` **relativa**), `user-api/currentUser` **200 JSON**, `Component-preload.js` **200 (116.826 b)** | **O contrato de URL está entregue e provado nas duas superfícies com o mesmo `.mtar`.** O TC-URL-26, que o F11 dizia não ser verificável por curl anônimo, **passou a ser**: autenticado, `/foo/odata/…` devolve 404 de 9 bytes — a rota genérica `^/ctx[a-z-]*/…` não vazou. TC-URL-20…26, 28, 40, 42, 44 verdes | Scripts em `scratchpad/`; credenciais **só** por variável de ambiente, nunca em disco |
| F18 | 10 | **Alta — elo 7 provado por CONTRASTE, não só por leitura** | `GET …/~8ed2338c-…~/odata/v4/main/$metadata` e `…/listSystemTypes()` → **401**, corpo `Unauthorized` (text/plain, 12 b), **sem** `www-authenticate`, **com** `x-vcap-request-id`. E o discriminador: o **mesmo usuário**, no `user-api/currentUser`, traz **escopos diferentes** por superfície — standalone **4** (`mav-context-engine-dev!t692087.Viewer`, `.Admin`, `.TenantAdmin`, `openid`); Work Zone **3**, **nenhum do produto** | Prova que no Work Zone o token é emitido para o xsapp do **launchpad**, não para o `mav-ctx-auth` — exatamente o fluxo ENV sem troca de token (F15). Uma causa, dois sintomas: o CAP recusa (401) **e** o `user-scopes` cai em fail-closed, escondendo os botões de Admin. O `user-api` funciona porque é servido **pelo próprio approuter**, sem passar pelo CAP | Evidência incorporada à `DT-CTX-WZ-TOKEN-ELO7-01`, que passa a cobrir também o resíduo dos escopos |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução — elo 7, escopos no WZ, nextLink, sessão no WZ, se medidos vermelhos)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — contrato entre serviços (artefato UI ↔ approuter standalone ↔ approuter gerenciado) e roteamento do caminho padrão.

### Resumo de mudanças

- Helper único `apps/shared/app-url.js` deriva a base do componente (`toUrl(<ns>)` absolutizado) e a expõe como caminho raiz-absoluto calculado; lança em 4 situações.
- 6 manifests com `dataSources.mainService.uri` relativa; gateways e `user-api` via `AppUrl.*`; `session-guard` casa por segmento.
- 2 rotas genéricas `^/ctx[a-z-]*/…` no índice 4 do `xs-app.json` central; rotas raiz mantidas.
- `tools/check-urls.js` (R0–R7, corrida congelada, preload do `dist/`) + `tools/test-app-url.js` no `npm run lint`.
- Norma `ui5-frontend.md §5.6`, pitfalls §5.6, ADR-0013 Observações.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Módulo AMD | `apps/shared/app-url.js` (`base()`) | standalone `/ctx-<app>/`; WZ `/<appHostId>.mavctxengine.<app>/~token~/` | Console do app: `sap.ui.require("<ns>/shared/app-url").base()` |
| Manifest | `sap.app.dataSources.mainService.uri` | `"odata/v4/main/"` | `curl <base>/manifest.json \| grep uri` |
| Rota central | `approuter/xs-app.json` índice 4/5 | `/ctx-runs/odata/v4/main/$metadata` → backend; `/foo/odata/…` → 404 static | `curl -s -o /dev/null -w '%{http_code}'` nas duas |
| Rota do app | `apps/<app>/webapp/xs-app.json` (WZ) | `…/~token~/user-api/currentUser` → 200 | sessão do WZ + `?skipXSAppJsonCache=true` |
| Guarda | `tools/check-urls.js` | `self-test OK — 32 casos`, 0 problemas, R7 = 0 | `node tools/check-urls.js` |
| Preload | `apps/<app>/dist/Component-preload.js` | sem `"/odata/v4/main/"` literal | `grep -c '"/odata/v4/main/"' apps/*/dist/Component-preload.js` → 0 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape/comportamento **verificado** | Source de verdade |
|---|---|---|---|
| UI5 1.136.21 `sap/ui/core/Manifest` | `resolveUri(uri)` para `dataSources` | URI com `/` ou esquema → intacta; relativa → ancorada em `toUrl(<ns>)+"/"` e devolvida relativa à página | `Manifest-dbg.js:201-205, 688-692`; `_UrlResolver-dbg.js:129-136` |
| UI5 `sap/ui/core/Component` | `Component.create({name,url})` (WZ) | `registerModulePath(ns, url)` antes do `Manifest.load` → `toUrl(ns)` = prefixo com `~token~` | `Component-dbg.js:3066-3067, 3143` |
| UI5 `ui5loader` | `sap.ui.require.toUrl(ns)` | sem resource root → `/resources/<ns>` **sem erro** (guarda 2 do helper) | `ui5loader-dbg.js:690-712` |
| `@sap/approuter` 20.10.0 | `path-rewriter` | `path = url.replace(route.source, route.target)`, primeira rota vence (`:29-33`), query preservada; destination reescrita em `:103` | `lib/middleware/path-rewriter.js:81,103`; `lib/utils/configuration-utils.js:9` |
| `@sap/approuter` | `dynamic-routing-utils` | chave de app `^[a-zA-Z0-9_ ]+$` (hífen → central); prefixo+`~token~` removidos no gerenciado | `dynamic-routing-utils.js:300-310, 315, 412-428` |
| `@sap/approuter` | `user-api-middleware` | exige `route.service === 'sap-approuter-userapi'` **e** `req.url.includes('currentUser')` | `user-api-middleware.js:19-29` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| App abre no standalone e `/ctx-<app>/odata/…` → 404 | rota genérica ausente/depois das rotas do app (`xs-app.json` índice 4) ou `dist/` velho (R7) |
| `$batch` sob `/ctx-<app>/` → 403 em laço | `csrfProtection` fora da rota genérica de odata |
| WZ: requests a `/cp.portal/odata/…` | `fetch` relativo ao documento em vez de `AppUrl.*` (Diretiva 8) |
| WZ: requests à raiz do launchpad `/odata/…` | manifest ou gateway ainda com literal — `check-urls` R1/R2/R7 deveriam ter acusado; conferir se o `dist/` deployado é o buildado |
| Erro "app-url: namespace … sem resource root" | app carregado sem `resourceroots` (standalone) ou sem `url` (WZ) — é a guarda 2, não o roteamento |
| Sessão expirada sem diálogo no FE standalone | `session-guard` voltou ao `indexOf` (TC-URL-19) |
| WZ: `$batch` → 401 | **elo 7** (token de login do launchpad encaminhado ao CAP) — DT própria, não regressão desta frente |

### Comandos de smoke profundo

```bash
# 1) guardas offline
node tools/check-urls.js && node tools/test-app-url.js && node tools/test-session-guard.js
# 2) standalone (sem sessão: resolução de rota)
H=https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com
for U in / /ctx-launchpad/ /ctx-runs/ /ctx-runs/odata/v4/main/ /ctx-runs/user-api/currentUser /foo/odata/v4/main/x /odata/v4/main/\$metadata; do printf "%s  %s\n" "$(curl -s -o /dev/null -w '%{http_code}' $H$U)" "$U"; done
# 3) preload deployado sem literal
grep -c '"/odata/v4/main/"' apps/*/dist/Component-preload.js
# 4) Work Zone (com a sessão do navegador): ver PLAN §5.4, TC-URL-40…44, nesta ordem
```

### Cobertura runtime conhecida

- **Suíte default (`npm run lint` do shell):** `check-urls` R0–R7 (self-test 32), `test-app-url` (13), `test-session-guard` (3 formas), `test-write` (TW-9), `test-odata-paging` (base prefixada), `check-apps` (rotas genéricas não viram app), `check-shared`, `check-deps` (`module`).
- **Opt-in / E2E:** nenhum — a prova de conteúdo é navegador autenticado (P6 do PLAN).
- **Smoke manual obrigatório:** TC-URL-21 (7 apps no standalone) e TC-URL-44 (ctx-runs no WZ) com Network aberto; TC-URL-31 (sessão expirada) — os três só se observam com sessão real.
