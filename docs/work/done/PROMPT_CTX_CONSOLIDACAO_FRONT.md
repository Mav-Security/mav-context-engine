# PROMPT — Consolidação do front-end do shell: fonte única, paginação, sessão e guards

**Ref:** [`PLAN_CTX_CONSOLIDACAO_FRONT.md`](PLAN_CTX_CONSOLIDACAO_FRONT.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide; snippets normativos nas §4.1–§4.6, tabela de corrida na §3.2, distribuição por superfície na §3.5); [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (trabalho no repo irmão, par vive aqui); moldes locais: `../mav-context-engine-shell/tools/check-deps.js` (165 l — contrato de saída `[check-x] FALHA — N problema(s)` + exit 1 no fecho) e `tools/check-apps.js` (do par [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) — molde de `coletar()`/`verificar()` puro + self-test); harvest externo (ler, NUNCA importar): `../sentinel-shell/apps/shared/session-guard.js` (373 l) e `_fetchPaged` em `../sentinel-internal-shell/apps/internal_ops_classification/webapp/controller/ClassificationJobs.controller.ts:330`.
**Pré-requisito:** [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) **executado e arquivado** (2026-08-18) — a cadeia do `lint` do shell termina em `check:apps` (`package.json:9`), e esta entrega **concatena** `check:front` sem apagá-la. O shell **não tem histórico git**: toda prova de premissa lá é por working tree (grep/ls/md5), e reverts de mutação são conferidos por `git hash-object` (que não depende de histórico).
**Resultado:** `md5sum apps/*/webapp/shared/base-controller-core.js` → **1 hash único** nos 7 e nenhum `BaseController.js` acima de 60 linhas (hoje 206–453); `node tools/check-shared.js` exit 0 e exit 1 nomeando app+método ao redeclarar método do core sem marcador; `node tools/test-odata-paging.js`, `test-session-guard.js` e `test-api-error.js` exit 0 (nextLink nas 3 formas, `$top` rejeitado, `_shouldTrigger` 401/403-com-challenge, ordem no XHR, idempotência do duplo call site, ramo 401 do api-error nos dois estados); `node tools/check-dist.js` exit 0 pós-build e exit 1 nomeando app+arquivo ao plantar arquivo em `webapp/`; `node tools/check-i18n.js` exit 0 e exit 1 nomeando app+chave+lado; `npm run lint` e `npm run build` do shell exit 0 com a cadeia `eslint . && check:deps && check:apps && check:front`.

**Status (2026-08-19):** CONCLUÍDO — ETAPAs 0–8 executadas, incluindo a cadeia §5.2 percorrida em navegador (Chromium headless, sessão real), que achou e fechou 3 defeitos Altos. Resíduo único: o **elo 5** (discriminador do 403 de negócio) exige um usuário só-`Viewer` que não existe no tenant de teste — segue em `DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL`, com o lado do código já provado por teste discriminador. Par arquivado por decisão do operador.

**Criticidade:** MEIO-TERMO → tratado como **NÃO-CRÍTICO** com justificativa: não há persistência, worker, máquina de estados nem isolamento de tenant nesta entrega (§9.3 do PLAN: zero mudança de contrato com o backend). O item que mais se aproximaria — o interceptor global de `fetch`/XHR — é **passthrough por desenho** (só observa status/headers e repassa) e reversível apagando 1 call site por app. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` removida conforme nota do template; o rigor equivalente está na cadeia §5.2 (elos 3/5/6) e nas mutações da ETAPA 7.

## Diretivas de Implementação

1. **Consistência de padrão** — Tools novos no molde de `tools/check-deps.js` (node puro, `fs`+`path`, mensagens em pt, `[check-x] FALHA — N problema(s)` + exit 1); os que verificam invariante replicam o molde `coletar()` (I/O) + `verificar()` (**pura**) de `tools/check-apps.js`. Módulos de `apps/shared/` seguem o estilo dos existentes (`api-error.js`, `surface.js`): `sap.ui.define` com `"use strict"`, aspas duplas, comentário-cabeçalho explicando POR QUE o arquivo existe.
2. **Zero breaking changes** — Assinaturas públicas preservadas (`list()`, `readAll()`, `callFunction()` — TC-CF-9); nenhuma view, rota, manifest, `mta.yaml`, `xs-app.json` ou `cdm.json` muda; a cadeia do `lint` **concatena** `check:front` mantendo `check:apps`; `eslint.config.js` intocado. Sem o `session-guard` carregado, o `api-error` **degrada para o aviso de hoje** — nunca silêncio.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. Âncoras medidas em **2026-08-18**; são **nominais** (grep por conteúdo), e a ETAPA 0 fixa as linhas correntes.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 (`grep`/`ls`/`md5sum`/`node -e`) antes da primeira linha de código; valores esperados pinados abaixo — divergência é parada do §10.2.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API nova: `sap.ui.define`, `Fragment.load`, `JSONModel`, `sap.ui.require` já são o padrão dos 7 apps. O guard é IIFE zero-dep que roda **antes** do bootstrap UI5 (por isso UI em HTML nativo e textos embutidos, não bundle).
7. **Contrato de retorno de lib externa** — Nenhuma lib externa controla fluxo. Os contratos que controlam fluxo são **medidos e internos**: (a) **ordem de listeners de `load` no XHR** — disparam na ordem de registro, e o app registra o seu entre `open()` e `send()`; na origem do harvest o guard registra dentro do wrapper de `send` (`sentinel-shell/apps/shared/session-guard.js:243`), o que o faria rodar **depois** do app — daí a adaptação obrigatória de mover para o wrapper de `open` (§4.3 do PLAN, discriminador TC-CF-6b); (b) **`@odata.nextLink` do CAP** só é emitido quando o limite aplicado difere do `$top` pedido — com `$top` explícito o link nunca vem e o paginador vira código morto (daí o guard que rejeita `$top`); (c) `Promise` do `fetch` embrulhado: o `.then` do interceptor é encadeado antes de a Promise voltar ao chamador (`:222`), o que torna a ordem estrutural **no fetch**, não no XHR.
8. **União das defesas, nunca "a variante do doador"** — o diff dos 7 (ETAPA 1) mostra **variantes que são endurecimento progressivo**, não estilo: `setupUserModel` tem 5 variantes em 6 apps, `getOwnerModel`/`t`/`_appNamespace` têm 3 cada. O corpo canônico de cada método é a **variante mais defensiva** (comporta-se igual quando o objeto existe e estritamente melhor quando não existe). Onde a união não é possível sem mudar comportamento, o app conserva a sua versão como **override declarado** com `// OVERRIDE-INTENCIONAL: <motivo>` na linha anterior.
9. **Allowlist/marcador explícito, nunca silêncio** — `check-shared.js` aceita redeclaração de método do core **somente** com o marcador `// OVERRIDE-INTENCIONAL:` na linha imediatamente anterior; redeclaração sem marcador é FAIL.
10. **Idempotência do duplo call site** — o `session-guard` é carregado por 2 vias (`index.html` no standalone, `Component.js` no Work Zone) e não pode instalar interceptores duas vezes: guarda `if (window["ctx-session-guard"]) { return; }` no topo do IIFE (TC-CF-13).
11. **O desvio 401 não consulta estado** — `api-error`/`fail` chamam `g.trigger(status, getHeader)`, **nunca** `isExpired()`: consultar dependeria de o interceptor ter rodado primeiro, e no XHR isso não é garantido só pela adaptação (a). `trigger` aplica `_shouldTrigger` e é idempotente.
12. **Harvest sem import (P1)** — `grep -rn "sentinel" apps/ tools/` no shell → **0** ao final (o harvest é cópia adaptada; a origem é citada só no PLAN e nos comentários de decisão deste PROMPT).
13. **`apps/shared/` é a fonte; `webapp/shared/` é artefato** — nunca editar a cópia; toda mudança nasce em `apps/shared/` e é distribuída por `node tools/sync-shared.js` (o `.gitignore:12` já ignora as cópias).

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

Cinco invariantes do shell são mantidos por disciplina, não por mecanismo: 7 cópias divergentes do BaseController (206–453 linhas, 7 md5), 2 implementações paralelas de paginação `@odata.nextLink` + 1 gap no wizard (que trunca em 1000 sem avisar), nenhuma guarda de sessão (401 e 403 caem juntos em "Sem permissão" e queda de rede vira "Failed to fetch"), nenhum tripwire de `dist/` defasado, e paridade i18n por checklist. Esta entrega troca os cinco por mecanismo, na janela certa: antes de multiplicar apps.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT de **2026-08-18**. Execução >7 dias depois → re-rodar tudo e abortar/atualizar em divergência. Rodar de `../mav-context-engine-shell/`, salvo onde marcado **[MCE]**.

### 0.1 Pré-requisito integrado (sem histórico git no shell → prova por working tree)

- [ ] `grep -n '"lint"\|"check:' package.json` → `:9` termina em `&& npm run check:apps`; `:10` `check:deps`; `:11` `check:apps`
- [ ] `ls tools/check-apps.js docs/new-app-guide.md` → existem (entrega do par arquivado)
- [ ] `node tools/check-apps.js` → exit 0 (a base de que esta entrega parte está sã)
- [ ] **[MCE]** `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_CONSOLIDACAO_FRONT.md` → `Planejado`

### 0.2 Ancoragem — valores pinados na medição de 2026-08-18

- [ ] 7 BaseControllers com **7 md5 distintos** e as linhas: launchpad **206**, settings **278**, runs **299**, onboarding **304**, sources **314**, rules **341**, matrices **453**
- [ ] Matriz do diff (grep `^    <met>: function`): em 7/7 → `getOwnerModel getLanguage withLanguage onUserPress onChangeLangSelect onHome onLogout _readStoredLanguage _storeLanguage`; em 6/7 → `setupUserModel` (falta launchpad), `_appNamespace` (falta **matrices**), `t` (falta **rules**, que tem `i18n`); só matrices → `fail applyContainsFilter confirm setBusy toast onCloseHelp`; matrices+rules → `getRouter getBundle loadFragment onHelp`; só onboarding → `_setupShellModel`; só rules → `i18n showError showOk`
- [ ] `setupUserModel()` é chamado **1× por app** no `App.controller.js` (`onInit`) e **ninguém usa o retorno** (`grep -rn "= this.setupUserModel" apps/` → 0) — é o que torna a idempotência do core segura
- [ ] Hardcodes que a entrega extingue: `grep -n "ctx-matrices/shared/api-error" apps/ctx-matrices/webapp/controller/BaseController.js` → `:7`; `grep -n "view.fragments" apps/ctx-matrices/webapp/controller/BaseController.js` → `:316` e `:351`
- [ ] `api-error.js`: `grep -n "403 || e.status === 401" apps/shared/api-error.js` → `:88`
- [ ] Paginação: `grep -n "@odata.nextLink" apps/ctx-matrices/webapp/service/Backend.js` → `:174` (dentro de `list:` em `:169`); `apps/ctx-rules/webapp/model/backend.js` `readAll:` em `:108`; `apps/ctx-onboarding/webapp/service/Api.js` `list:` `:209` e `callFunction:` `:224`; `grep -n "setSizeLimit(1000)" apps/ctx-onboarding/webapp/model/models.js` → `:134`; padrão do `+ 1` em `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:430` e `:784`
- [ ] Harvest: `ls ../sentinel-shell/apps/shared/session-guard.js` → existe, **373** linhas; `grep -n "mafUserLang" …` → `:34`; `_shouldTrigger` em `:200`, challenge em `:205`; interceptor fetch em `:222`; `addEventListener("load"` em **`:243`** (dentro do wrapper de `send` — é o que a adaptação move); `location.reload` em `:147`
- [ ] Estado atual dos alvos dos guards: `SESSION_TIMEOUT: 30` em `mta.yaml:92`; catch-all `^/(.*)$` em `approuter/xs-app.json:202`; `.gitignore:12` ignora `apps/*/webapp/shared/`; **1/7** app com `dist/` defasado (`ctx-onboarding`, 11 arquivos) e **0** órfãos em `ctx-runs/dist/i18n/`; paridade i18n **0 divergências** nos 7
- [ ] Símbolos NOVOS ausentes: `ls apps/shared/base-controller-core.js apps/shared/odata-paging.js apps/shared/session-guard.js tools/check-shared.js tools/check-dist.js tools/check-i18n.js tools/test-session-guard.js tools/test-odata-paging.js tools/test-api-error.js` → **nenhum existe**; `grep -c "check:front" package.json` → 0

**Runtime:** n/a (only static) — leitura/medição; nenhum caminho de produção é exercitado (o `check-apps.js` roda só para confirmar que a base está sã).

---

## ETAPA 1 — D1: core do BaseController + 7 extensões finas + `check-shared` (Complexidade: Alta)

**Arquivos:** `apps/shared/base-controller-core.js` (NOVO), `apps/ctx-*/webapp/controller/BaseController.js` (7), `tools/check-shared.js` (NOVO)

### 1.1 Diff antes de apagar (R1 — obrigatório, e o resultado GOVERNA o core)

Extrair, para cada método comum, as variantes de corpo entre os 7 (normalizando whitespace, comentários, o nome do app e os aliases `USER_API`/`USER_API_PATH`, `normalizeUser`/`_normalizeUser`). **Resultado esperado da medição de 2026-08-18** (confirmar; divergir é parada): 1 variante em `getLanguage withLanguage onChangeLangSelect onHome onLogout _readStoredLanguage`; 2 em `onUserPress` (inline `Fragment.load` com `_appNamespace()` nos 5 × `loadFragment("UserMenu")` em matrices/rules) e `_storeLanguage` (só o prefixo do `console.warn` difere); 3 em `getOwnerModel`, `_appNamespace` e `t`; **5 em `setupUserModel`**.

### 1.2 Corpo canônico = união das defesas (Diretiva 8)

| Método | Canônico no core | Por quê |
|---|---|---|
| `getOwnerModel` | ternário null-guarded (variante runs/sources) | igual quando há Component, `undefined` em vez de TypeError quando não há |
| `getRouter`, `getBundle`, `setBusy`, `toast` | versão de matrices, com null-guard no Component | aditivo para os 5 que não tinham |
| `t` | variante totalmente defensiva de runs/sources (devolve a **chave** se o bundle falhar) | superset das 3; nunca `undefined` na tela |
| `_appNamespace` | leitura defensiva do `sap.app.id`, fallback `""` | 4 de 6 já são assim; runs/sources **conservam** o fallback com o nome do app como override declarado |
| `setupUserModel` | união: guard de idempotência (devolve o modelo existente) + null-guard + `setModel` no Component **e** na View quando houver + `console.warn` prefixado por `_appNamespace()` + devolve o modelo | idempotência é segura (§0.2: 1 chamada por app, retorno não usado); a View é load-bearing em runs/sources (FE) e inofensiva nos outros — mesma instância |
| `onUserPress` | via `loadFragment("UserMenu")` | idêntico em efeito ao inline dos 5 (ambos cacheiam a promise) e elimina a duplicação |
| `loadFragment`, `onHelp`, `onCloseHelp` | versão matrices/rules com `this._appNamespace() + ".view.fragments." + sName` | extingue os hardcodes `:316`/`:351` |
| `fail`, `applyContainsFilter`, `confirm` | versão matrices, com o desvio 401 → `g.trigger()` da §4.3 | aditivo; o desvio entra aqui e no `api-error` |
| `normalizeUser` | helper de módulo no core (fora do objeto exportado) | idêntico nos 7 a menos do nome |

**Overrides declarados** (com `// OVERRIDE-INTENCIONAL: <motivo>` na linha anterior): `ctx-rules` → `i18n` (alias histórico para `t`), `showError`, `showOk`; `ctx-onboarding` → `setupUserModel` (chama `Core.setupUserModel` e depois `this._setupShellModel()`) e `_setupShellModel`; `ctx-runs`/`ctx-sources` → `_appNamespace` (fallback com o nome do app).

### 1.3 As 7 extensões finas

Padrão do PLAN §4.2: `sap.ui.define(["sap/ui/core/mvc/Controller", "<app>/shared/base-controller-core"], …)` → `Controller.extend("<app>.controller.BaseController", Object.assign({}, Core, { <overrides declarados> }))`. Alvo: **≤60 linhas** por arquivo.

### 1.4 `tools/check-shared.js`

(a) todo `apps/*/webapp/shared/*.js` md5-idêntico à fonte em `apps/shared/` (rodar `sync-shared` antes); (b) nenhum `BaseController.js` redeclara método do core **sem** o marcador na linha anterior — lista de métodos extraída do próprio core; (c) anti-vacuidade: a lista de métodos do core e a de apps não podem vir vazias.

### Validação da Etapa 1

**Estática:**

- [ ] `node --check` em `apps/shared/base-controller-core.js`, nos 7 `BaseController.js` e em `tools/check-shared.js` → limpo
- [ ] `node tools/sync-shared.js && md5sum apps/*/webapp/shared/base-controller-core.js | awk '{print $1}' | sort -u | wc -l` → **1**
- [ ] `grep -l "shared/base-controller-core" apps/*/webapp/controller/BaseController.js | wc -l` → **7**; nenhum `BaseController.js` > **60** linhas
- [ ] `grep -c "setupUserModel: function" apps/*/webapp/controller/BaseController.js` → 0 em todos **menos** onboarding (override declarado); `grep -n "view.fragments" apps/ctx-matrices/webapp/controller/BaseController.js` → **0**; `grep -c "OVERRIDE-INTENCIONAL" apps/*/webapp/controller/BaseController.js` → só rules(3), onboarding(2), runs(1), sources(1)

**Runtime:**

- [ ] Comando: `node tools/check-shared.js` → exit **0**
- [ ] Comando: `npx eslint apps/ tools/` → 0 erros; `npm run check:deps` → `[check-deps] OK` (as deps AMD e os fragments resolvem com o namespace derivado)
- [ ] Mutação **TC-CF-2**, os 2 ramos: redeclarar `getLanguage` num `BaseController.js` (a) **sem** marcador → `check-shared` exit 1 nomeando app+método; (b) **com** `// OVERRIDE-INTENCIONAL: teste` → exit 0. Reverter por edição, hash conferido

**Após concluir:** documentar findings.

---

## ETAPA 2 — D2: helper de paginação + 3 adoções (Complexidade: Média)

**Arquivos:** `apps/shared/odata-paging.js` (NOVO), `apps/ctx-matrices/webapp/service/Backend.js`, `apps/ctx-rules/webapp/model/backend.js`, `apps/ctx-onboarding/webapp/service/Api.js`, `apps/ctx-onboarding/webapp/model/models.js`, `tools/test-odata-paging.js` (NOVO)

Implementar o snippet do PLAN §4.4 **verbatim no contrato**: UMD (`sap.ui.define` no browser, `module.exports` em node), `readAll(sUrl, {maxPages=20, base, fetch}) → {rows, truncated}`, `_resolve` nas 3 formas de `nextLink`, **rejeição de URL com `$top=`**. Adoções preservando assinatura pública: `Backend.list()` e `backend.readAll()` removem o loop local e delegam passando `fetch` custom (headers/CSRF/`check` próprios) e `base`; `Api.list`/`callFunction` delegam; `models.js:134` troca `setSizeLimit(1000)` por `setSizeLimit(Math.max(<n>, 100) + 1)` (o `+ 1` não é opcional). `truncated=true` → `console.warn` e a tela não afirma total.

### Validação da Etapa 2

**Estática:**

- [ ] `node --check` nos 5 arquivos + no teste → limpo; `grep -n "\$top=" apps/shared/odata-paging.js` → guard presente
- [ ] `grep -ln "odata-paging" apps/ctx-matrices/webapp/service/Backend.js apps/ctx-rules/webapp/model/backend.js apps/ctx-onboarding/webapp/service/Api.js | wc -l` → **3**
- [ ] `grep -rn "@odata.nextLink" apps/*/webapp --include="*.js" | grep -v "/shared/"` → **0** (só o helper e suas cópias sync)
- [ ] `grep -n "setSizeLimit" apps/ctx-onboarding/webapp/model/models.js` → contém `+ 1`; `grep -c "setSizeLimit(1000)" …` → 0
- [ ] `grep -n "list: function\|readAll: function\|callFunction: function" …` → assinaturas públicas idênticas (TC-CF-9)

**Runtime:**

- [ ] Comando: `node tools/test-odata-paging.js` → exit **0**, cobrindo TC-CF-3 (3 formas de `nextLink` → `{rows: soma, truncated: false}`) e TC-CF-4 (`$top=` rejeitado com mensagem; 25 páginas com `maxPages=20` → `truncated: true`)
- [ ] `npm run check:deps` e `npx eslint apps/` → verdes

**Após concluir:** documentar findings.

---

## ETAPA 3 — D3: session-guard + desvio 401 + os DOIS call sites (Complexidade: Alta)

**Arquivos:** `apps/shared/session-guard.js` (NOVO, harvest), `apps/shared/api-error.js`, `apps/shared/base-controller-core.js`, `apps/ctx-*/webapp/index.html` (7), `apps/ctx-*/webapp/Component.js` (7), `tools/test-session-guard.js` (NOVO), `tools/test-api-error.js` (NOVO)

Cópia **adaptada** da origem (ler, não importar). Preservar: `_shouldTrigger` (401 sempre; 403 **só** com `x-csrf-token: Required`), interceptor de `fetch`, timer de inatividade com aviso 2 min antes, banners online/offline, diálogo com `location.reload()`, textos pt/en embutidos. Adaptações **obrigatórias**:

1. `mafUserLang` → **`ctxUserLang`**; `SESSION_TIMEOUT = 30` com comentário cruzado apontando `mta.yaml:92` (P7/R5).
2. **Ordem no XHR:** registrar o listener de `load` no wrapper de **`open`**, não no de `send` (Diretiva 7a) — sem isso o handler do app roda primeiro.
3. **Idempotência:** `if (window["ctx-session-guard"]) { return; }` no topo do IIFE (Diretiva 10).
4. **Export:** `window["ctx-session-guard"] = { isExpired, trigger, _shouldTrigger }`; `trigger(status, getHeader)` aplica `_shouldTrigger` e abre o diálogo **uma vez**.

Desvio 401 em **dois lugares** (`api-error.js:88` e o `fail` do core), sempre via `g.trigger(...)` e nunca `isExpired()` (Diretiva 11), com degradação para o aviso atual quando o guard não existe. Call sites: (a) 7× `index.html` — `<script src="shared/session-guard.js"></script>` **relativo**, depois do IIFE de idioma e antes do bootstrap; (b) 7× `Component.js` — `sap.ui.require([this.getMetadata().getComponentName() + "/shared/session-guard"])` no `init()` (único caminho vivo no Work Zone).

### Validação da Etapa 3

**Estática:**

- [ ] `node --check` nos arquivos novos/editados → limpo
- [ ] `grep -ln "shared/session-guard" apps/*/webapp/index.html | wc -l` → **7**; idem `apps/*/webapp/Component.js` → **7**
- [ ] `grep -n "ctx-session-guard" apps/shared/api-error.js` → ≥1 **e** `apps/shared/base-controller-core.js` → ≥1; `grep -n "isExpired" apps/shared/api-error.js` → **0** (o desvio não consulta estado)
- [ ] O `addEventListener("load"` está **dentro do wrapper de `open`** (inspeção + TC-CF-6b como discriminador)
- [ ] `grep -n "ctxUserLang" apps/shared/session-guard.js` → ≥1; `grep -c "mafUserLang" apps/shared/session-guard.js` → 0; `grep -n "SESSION_TIMEOUT" apps/shared/session-guard.js mta.yaml` → 30 nos dois, com comentário cruzado
- [ ] `grep -rn "sentinel" apps/ tools/` → **0** (Diretiva 12)

**Runtime:**

- [ ] Comando: `node tools/test-session-guard.js` → exit **0** cobrindo TC-CF-5 (`_shouldTrigger(401,*)` → true), TC-CF-6 (`(403, sem header)` → false; `(403, "Required")` → true; `(500,*)` → false), **TC-CF-6b** (com XHR fake e o app registrando `onload` entre `open()` e `send()`, o hook do guard é invocado **antes** — falha se o listener voltar ao wrapper de `send`) e TC-CF-13 (carregar 2× instala interceptor **1** vez)
- [ ] Comando: `node tools/test-api-error.js` → exit **0** cobrindo TC-CF-7: (a) sem `window["ctx-session-guard"]` + `handle({status:401})` → **1** `MessageBox.warning`; (b) com o guard → **0** warnings e **1** `g.trigger`
- [ ] `npm run check:deps` e `npx eslint apps/ tools/` → verdes

**Após concluir:** documentar findings.

---

## ETAPA 4 — D4+D5: guards de `dist/` e de i18n + wiring (Complexidade: Média)

**Arquivos:** `tools/check-dist.js` (NOVO), `tools/check-i18n.js` (NOVO), `package.json`

`check-dist.js` (§3.6): por app com `dist/`, o arquivo mais novo de `webapp/` não pode ser mais novo que o mais novo de `dist/`, **e** `dist/i18n/` não pode ter arquivo sem fonte em `webapp/i18n/`; mensagem nomeia app+arquivo; anti-vacuidade (nenhum app com `dist/` = FAIL estrutural). `check-i18n.js` (§3.7): compara o **conjunto de chaves** de `i18n.properties` × `i18n_en.properties` por app, falha nomeando app+chave+lado; anti-vacuidade (bundle sem chave nenhuma = FAIL). Wiring: `"check:front": "node tools/check-shared.js && node tools/check-i18n.js && node tools/test-session-guard.js && node tools/test-odata-paging.js && node tools/test-api-error.js"`, `"lint"` **concatena** `&& npm run check:front` preservando `check:apps`, e `"build": "mbt build && node tools/check-dist.js"`.

### Validação da Etapa 4

**Estática:**

- [ ] `node --check` nos 2 tools → limpo
- [ ] `grep -n "check:front\|check:apps\|check-dist" package.json` → cadeia `lint` = `eslint . && npm run check:deps && npm run check:apps && npm run check:front`; `check-dist` no `build`

**Runtime:**

- [ ] Comando: `node tools/check-i18n.js` → exit **0** (paridade 0/7 hoje); mutação **TC-CF-11**: plantar chave só no `i18n.properties` de 1 app → exit **1** nomeando app+chave+lado; reverter (hash conferido)
- [ ] Comando: `node tools/check-dist.js` → registrar o resultado real. **Esperado exit 1** nomeando `ctx-onboarding` (§0.2: 1/7 defasado) — é o guard funcionando no primeiro uso. Rebuildar o app (`npm run build --prefix apps/ctx-onboarding` ou `mbt build`) e re-rodar → exit **0** (TC-CF-8)
- [ ] Mutação **TC-CF-10**: plantar arquivo novo em `webapp/` de 1 app pós-build → exit 1 nomeando app+arquivo; remover e re-rodar → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 5 — Docs na mesma janela (Complexidade: Baixa)

**Arquivos:** `../mav-context-engine-shell/docs/qualidade-ui.md`, **[MCE]** `docs/standards/ui5-frontend.md`

`qualidade-ui.md`: o item manual de paridade i18n (`:17-20`) passa a apontar `node tools/check-i18n.js`; item de `dist/` aponta `check-dist.js`; seção nova curta **"Guarda de sessão"** (o que o guard cobre, o discriminador do 403, como testar). **[MCE]** `ui5-frontend.md`: o esquema de i18n passa a registrar o real do shell (base pt-BR sem sufixo + `_en`, `supportedLocales ["", "en"]`) e a linha de linguagem ganha a exceção registrada (os 7 apps do shell são JS por decisão do `PROMPT_CTX_UI_WORKZONE`; TS segue default para app novo). As duas mudam na MESMA etapa (R7).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "check-i18n\|check-dist" docs/qualidade-ui.md` → ≥2; `grep -c "Guarda de sessão" docs/qualidade-ui.md` → 1
- [ ] **[MCE]** `grep -n "i18n_en" docs/standards/ui5-frontend.md` → esquema do shell registrado; `grep -ni "javascript" docs/standards/ui5-frontend.md` → exceção registrada

**Runtime:** n/a (only static) — documentação; os comandos que ela cita são provados nas ETAPAs 1–4.

---

## ETAPA 6 — Bateria consolidada nos dois repos (Complexidade: Baixa)

**Arquivos:** somente execução.

**Runtime (obrigatória):**

- [ ] No shell: `npm run lint` → exit **0**, com a cadeia inteira visível (`eslint` → `check:deps` → `check:apps` → `check:front` com os 5 checks)
- [ ] No shell: `npm run build` → exit **0** (inclui `check-dist` como pós-condição) e `ui5 build` verde nos 7 apps (TC-CF-12)
- [ ] No shell: 1 zip inspecionado contém `shared/session-guard.js` (§9.8 do PLAN)
- [ ] **[MCE]** `npm test` → baseline **41 pass, 0 fail** (nada deste repo mudou além de 1 doc) e `npm run gen:index && npm run lint:docs` → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 7 — Cadeia de observação em DEV (Complexidade: Média)

**Arquivos:** somente execução (deploy + browser).

Executar a cadeia §5.2 do PLAN. **DoD do D3 = elos 3, 5 e 6** (standalone): 401 real → diálogo "sessão expirada"; 403 de negócio (Viewer em mutação) → MessageBox "Sem permissão" **sem** diálogo; e **nenhuma caixa dupla** em 401. Elos 2 (guard carregou), 4 (recarregar restaura), 7 (banners) e 8 (idioma) na mesma passada. **Elo 9 (Work Zone federado) está CONDICIONADO** ao reteste da `DT-CTX-WZ-SERVING-01` (represada — serving 404/500): a prova substituta de entrega é o call site nos 7 `Component.js` + o guard dentro do zip, ambos já verificados nas ETAPAs 3 e 6.

Ambiente indisponível (sem login CF, sem HANA, sem sessão de navegador) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com **(1)** comando/passos exatos, **(2)** output esperado concreto por elo e **(3)** o bloqueador — e o par **não** vai para `done/`.

### Validação da Etapa 7

**Runtime:**

- [ ] Elos 2/3/4/5/6/7/8 com evidência real colada (o que foi feito, o que apareceu na tela/DevTools)
- [ ] Elo 9: prova substituta registrada + a condição da DT represada nomeada

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md`, este PROMPT + PLAN.

Última etapa, sempre. **Operações git NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 8.1 Dívidas

**Nenhuma DT pré-existente é fechada** (verificado em 2026-08-18: nenhum registro em `docs/debt/` cita esta frente; os gaps D1–D5 vieram do health-check direto para o PLAN). DTs novas descobertas na execução nascem nos DOIS registries no mesmo ato. Resíduos já com dono declarado — elo 9 (`DT-CTX-WZ-SERVING-01`), timer de inatividade (§5.2 do PLAN), OPA/QUnit (R6) — **não** viram DT nova.

### 8.2 Marco na RESOLVIDA

Seção `## §14 — <título> (PROMPT_CTX_CONSOLIDACAO_FRONT)` no formato das seções-marco: o que entrou, contagens reais (linhas antes/depois dos 7, md5 único, exit codes), os outputs-chave das mutações e o que a execução ensinou; atualizar a tabela `## Índice`.

### 8.3 Arquivamento do par (só com as 3 portas e sem `DT-VALIDATION-RUNTIME-PENDING` ativa)

Nota de fecho no PLAN (`✅ EXECUTADO E VALIDADO` + `Status` → `Executado`); mover PROMPT e PLAN para `docs/work/done/` **ajustando os links relativos** (descem um nível: `](../x/` → `](../../x/`; irmãos que ficam em `work/` ganham `../`; o que estava em `done/` vira irmão direto — atenção a linhas que contenham exemplos em code span, que não devem ser reescritas); corrigir links cruzados de fora (`grep -rln "work/PROMPT_CTX_CONSOLIDACAO_FRONT\|work/PLAN_CTX_CONSOLIDACAO_FRONT" docs/ | grep -v done` → 0); `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 8

- [ ] `grep -c "PROMPT_CTX_CONSOLIDACAO_FRONT" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] `ls docs/work/PROMPT_CTX_CONSOLIDACAO_FRONT.md` → não existe; par presente em `done/`; links antigos → 0
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador; diff dos 7 pinado) | Baixa | somente leitura |
| 1 | D1: core + 7 extensões finas + `check-shared` | Alta | `apps/shared/base-controller-core.js`, 7 `BaseController.js`, `tools/check-shared.js` |
| 2 | D2: `odata-paging` + 3 adoções + `setSizeLimit` dinâmico | Média | `apps/shared/odata-paging.js`, `Backend.js`, `backend.js`, `Api.js`, `models.js`, `tools/test-odata-paging.js` |
| 3 | D3: session-guard + desvio 401 + 7 `index.html` + 7 `Component.js` | Alta | `apps/shared/session-guard.js`, `api-error.js`, core, 14 arquivos de app, 2 tools de teste |
| 4 | D4+D5: `check-dist`, `check-i18n` + wiring da cadeia | Média | `tools/check-dist.js`, `tools/check-i18n.js`, `package.json` |
| 5 | Docs nos dois repos (mesma janela, R7) | Baixa | `docs/qualidade-ui.md` (shell), `docs/standards/ui5-frontend.md` (MCE) |
| 6 | Bateria consolidada (lint + build + suíte do MCE) | Baixa | somente execução |
| 7 | Cadeia §5.2 em DEV (elos 3/5/6 = DoD do D3; elo 9 condicionado) | Média | somente execução |
| 8 | Marco na RESOLVIDA + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. D2 (etapa 2), D4/D5 (etapa 4) e os docs (etapa 5) são independentes de D1/D3 — mas a ordem acima segue a §8 do PLAN e mantém `npm run lint` verde a cada fecho. A etapa 3 depende da 1 (o desvio 401 entra no core criado lá).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | **Alta** | O diff dos 7 (Diretiva 8) confirmou o R1 e foi **mais fundo que o PLAN previa**: as variantes são endurecimento progressivo, não estilo. `setupUserModel` tinha **5 variantes em 6 apps** (idempotência só em matrices/settings/rules; `setModel` na View só em runs/sources — load-bearing em Fiori Elements, onde a moldura é irmã da view e a propagação não alcança; onboarding chamava `_setupShellModel` no fim), `getOwnerModel`/`t`/`_appNamespace` 3 cada | Unificar pela cópia doadora (`ctx-matrices`, como o §4.1 do PLAN sugeria) teria **revertido defesa** em 4 apps: runs/sources perderiam o modelo na View (avatar vazio em FE) e o fallback de namespace; rules perderia o null-guard do Component; e `t` voltaria a poder devolver `undefined` | Corpo canônico = **união das defesas** (comporta-se igual quando o objeto existe, melhor quando não). O que a união mudaria ficou como override declarado: `_appNamespace` em runs/sources, `setupUserModel`+`_setupShellModel` em onboarding, `i18n`/`showError`/`showOk` em rules. Idempotência provada segura: `setupUserModel()` é chamado 1× por app e ninguém usa o retorno |
| F2 | 1 | Média | A regra do PLAN §3.1 — marcador `// OVERRIDE-INTENCIONAL:` **"na linha anterior"** — é literal demais: um motivo que vale escrever ocupa 2–3 linhas de comentário, e aí a linha imediatamente anterior é a última do comentário, sem o marcador. Os 3 overrides legítimos foram acusados como silenciosos no primeiro `check-shared` | Se eu tivesse "corrigido" os comentários em vez do mecanismo, a regra empurraria todo autor a resumir a justificativa até ela não explicar mais nada — o oposto do que o marcador existe para conseguir | `check-shared.js` passou a varrer o **bloco de comentário contíguo** acima da redeclaração (para em linha em branco ou em linha de código). A adjacência continua cobrada; a largura do motivo, não |
| F11 | 7 | **Alta — premissa do PLAN falsa nesta plataforma** | **Achado na varredura de navegador (2026-08-19):** com os cookies de sessão apagados, o approuter **não devolve 401** — devolve **`200` com `content-type: text/html`** (a página de login), e nem com `redirect: "manual"` aparece um 3xx. O PLAN herdou do harvest a premissa "sessão morta ⇒ 401" (§3.2, tabela de corrida), e ela **não vale aqui** | **O eixo principal do D3 era código morto.** Sessão expirada não abriria diálogo nenhum; o `api-error` receberia HTML, o `readBody` de cada consumidor degradaria para `{_raw: "<html>…"}` com status 200, e o usuário veria lista vazia ou erro de parsing — exatamente a mentira que o guard existe para não contar. Nenhum teste em node pegaria: a tabela-verdade estava correta para um 401 que nunca chega | Regra nova `_ehPaginaDeLogin`: HTML numa **rota de dados** (`/odata/`, `/user-api/`) é a tela de login. Estreita de propósito — página de app (`/ctx-x/`) é HTML legítimo e não dispara. Fica no interceptor, que roda **antes** do `.then` do app, então o usuário vê o diálogo em vez da lista vazia; nenhum consumidor precisou mudar. Caso de regressão novo, provado discriminador. **Observado em DEV depois da correção: cookies apagados → overlay "Sessão expirada" / "Atualizar aplicação", 0 MessageBox por trás** |
| F10 | 7 | **Alta** | **Achado na varredura (2026-08-19):** o `ctx-settings` abria morto — overlay de sessão com a sessão viva. O `ODataModel` V4 abre com `POST /odata/v4/main/$batch`, que **normalmente** toma `403` com `x-csrf-token: Required` e repete depois de buscar o token. A regra do desafio de CSRF (PLAN §3.5, herdada) tratava isso como sessão morta | App inutilizável no boot. E o agravante: **a nossa própria camada HTTP já trata esse caso** — `Api.send` renova o token e repete uma vez, com o comentário "sessão renovada ou token rotacionado". O guard não era redundante, era **rival**: o interceptor roda antes do `.then` e matava o retry que ia funcionar | **403 deixou de ser sinal de sessão em qualquer forma.** Errar para menos custa, no pior caso, o sinal do request seguinte; errar para mais custa o app inteiro. Medido depois: `200 $metadata` → `403 $batch` → `200 HEAD` (token) → `200 $batch` com dados, tela com conteúdo real |
| F9 | 7 | **Alta** | **Achado na varredura (2026-08-19):** o `ctx-rules` abria com diálogo "File not found" e 3 requests 404 — `/ctx-rules/Rules?$orderby=…` em vez de `/odata/v4/main/Rules?…`. O `readAll` original resolvia a **primeira** URL contra a raiz do serviço (`resolveLink(sPath)`); o meu helper só resolvia as páginas **seguintes**, e o browser resolvia a primeira contra a URL da página | App quebrado: a lista de regras não carregava. `check-deps`, `eslint` e `ui5 build` passam — nenhum deles executa a chamada | `readAll` passou a aplicar o mesmo `_resolve` à primeira página. Quem já passava caminho absoluto (`buildUrl` do `ctx-matrices`) ou tem `fetch` que prefixa a base (`Api.send` do onboarding) não é afetado — `_resolve` devolve absoluto intacto e o `send` respeita a barra inicial. Caso de regressão com as 3 formas, provado discriminador |
| F7 | 7 | **Alta** | **Achado em DEV pelo operador:** o `ctx-sources` abria com o diálogo "sessão expirada" e a sessão **viva**. Causa: o UI5 chama sozinho serviços de infraestrutura do launchpad no boot, e no shell standalone eles não existem — `/sap/bc/lrep/...` dá 404, mas `POST /sap/bc/ui2/flp;sap-metrics-only` responde **403 com `x-csrf-token: Required`**, a assinatura exata do desafio de CSRF. A regra "403 + challenge ⇒ sessão" não tinha **escopo**: qualquer endpoint podia declarar a nossa sessão morta | App inutilizável no boot — o pior desfecho possível para um guard cuja razão de existir é não mentir para o usuário. Nenhum teste em node pegaria: a tabela-verdade estava correta, o que faltava era a noção de "de quem é este request" | `_shouldTrigger` ganhou parâmetro de URL e passa pelo mesmo `_isAuthenticatedUrl` do rastreio de atividade, agora com `/sap/bc/`, `/sap/opu/` e `/sap/public/`; os dois interceptores repassam a URL, e `trigger()` sem URL segue valendo (é o caminho do `api-error`, cuja origem já é sabidamente nossa). Caso de regressão novo, provado discriminador: remover o filtro → FAIL com "o 403 de telemetria do FLP voltou a derrubar o app" |
| F8 | 7 | **Alta** | **Achado em DEV pelo operador:** o `ctx-onboarding` abria com `e.getSizeLimit is not a function`. Eu inventei o getter — **`sap.ui.model.Model` tem `setSizeLimit` e não tem `getSizeLimit`**. O padrão preexistente que o PLAN mandava replicar (`MatrixObjectPage.controller.js:430,784`) só escreve, e é exatamente por isso | Wizard inutilizável. Invisível para lint, build e `check-deps`: o método simplesmente não existe no objeto, e nada aqui lê a API do UI5 | A marca d'água do teto passou a viver na instância (`_ctxSizeLimit`), inicializada em `createWizardModel` — sem ela, cada carga reescreveria o teto com o tamanho da coleção da vez e uma coleção menor ENCOLHERIA o limite, truncando a lista maior já na tela. Suíte nova `tools/test-models-onboarding.js` (7 casos) cujo modelo fake espelha a API real **sem** `getSizeLimit`; reintroduzir a leitura derruba 3 casos |
| F4 | 3 | **Alta** | Montei o call site do Work Zone como `sap.ui.require([this.getMetadata().getComponentName() + "/shared/session-guard"])` — o nome do módulo por **concatenação**. O `check-deps.js` resolve referência AMD **estaticamente**: ele extraiu o literal `"/shared/session-guard"`, não reconheceu o prefixo e falhou nos 7 apps | A esperteza não comprava nada (o `Component.js` é per-app por natureza) e custava caro: se eu tivesse "consertado" relaxando o `check-deps`, este elo — o único caminho vivo do guard na superfície federada — ficaria **fora de qualquer verificação estática**, exatamente onde não há como observar em runtime (o serving federado está 404/500, `DT-CTX-WZ-SERVING-01`) | Nome do módulo passou a **literal**, com o `sap.app.id` de cada app (`ctxonboarding/...` no onboarding). `check-deps` voltou a ver o elo: 110 referências, exit 0 |
| F5 | 2 | Baixa | Ao acrescentar a dep do helper de paginação no `Api.js` do onboarding, adicionei a entrada no array do `sap.ui.define` mas **não o parâmetro** na factory — `Paging` ficava `undefined` e as duas leituras paginadas quebrariam no primeiro uso | Pego pelo `eslint` (`no-undef`) antes de qualquer execução. Sem o eslint na cadeia, o defeito apareceria só ao abrir o wizard | Parâmetro adicionado; `npx eslint apps/ tools/` exit 0 |
| F6 | 2 | Info | O UMD do `odata-paging.js` referencia `module.exports` para ser carregável em node (é o que torna `test-odata-paging.js` possível num repo sem runner), e a config do eslint trata `apps/` como código de navegador — corretamente, é onde o arquivo roda em produção | Nenhum: o `typeof module !== "undefined"` já protege o runtime. O conflito é só com a regra estática | `eslint-disable-next-line no-undef` **local e comentado**, em vez de declarar `node` como ambiente do diretório inteiro (afrouxaria a regra para os 7 apps) ou mexer no `eslint.config.js` (fora do escopo — Diretiva 2) |
| F3 | 1 | Média | O gerador das extensões finas usou o **nome da pasta** como prefixo AMD nos 7 — e `ctx-onboarding` tem `sap.app.id = ctxonboarding` (sem hífen, decisão registrada no par [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) §3.2a). A dep `ctx-onboarding/shared/base-controller-core` não resolveria | 404 do módulo → BaseController não carrega → **app inteiro em branco**, e nem build nem eslint veriam. Foi o `check-deps.js` que pegou, na primeira execução após a edição | Prefixo e nome de classe passaram a `ctxonboarding` (a convenção que os outros módulos do app já usavam — `Wizard.controller.js:4-7`); conferido nos 7 que `dep` e `extend` derivam do `sap.app.id`, não da pasta. Segunda vez que essa identidade morde: virou item de checklist |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL | 7 | **Reduzida ao resíduo real:** a cadeia §5.2 foi observada em navegador (elos 2/3/6/7/8 provados em 2026-08-19). Falta **só o elo 5** — o discriminador do 403 de negócio: com usuário só-`Viewer`, disparar uma mutação e ver MessageBox "Sem permissão" **sem** diálogo de sessão. Gatilho: existir um usuário `Viewer` no tenant de teste | Média | O caso exige um recurso que não existe hoje (usuário sem permissão de escrita); com `admin@test.com` toda mutação é autorizada e o 403 de negócio não acontece. O lado do código está provado por teste (`test-session-guard`: 403 nunca dispara; `test-api-error`: 403 mostra "Sem permissão" com e sem guard) — falta a confirmação em tela |
| DT-CTX-UI5-TEMPLATE-SHAREABLE-01 | 7 | `ctx-onboarding` emite `[FUTURE FATAL] During a clone operation, a template was found that neither was marked with 'templateShareable'…` no boot. É binding de agregação numa view sem a marcação que o UI5 passará a exigir | Baixa | **Pré-existente, fora do escopo desta entrega** (nenhuma view foi tocada). Não quebra hoje, mas o próprio UI5 marca como `FUTURE FATAL`: vai derrubar o app numa versão futura. Descoberto pela varredura de navegador |
