# PLAN — Consolidação do front-end do shell: fonte única, paginação, sessão e guards de build/i18n

**TL;DR:** Fechar os 5 gaps de consolidação do shell (`mav-context-engine-shell`) apontados pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/` — fora do repositório, docs 02/04/06/07): **D1** BaseController com fonte única via `tools/sync-shared.js` (hoje 7 cópias, 7 md5, 206–453 linhas); **D2** helper compartilhado de paginação `@odata.nextLink` com contrato `{rows, truncated}`; **D3** guarda de sessão portada do `sentinel-shell` (interceptores fetch/XHR, diálogo 401 "sessão expirada", discriminador 403-de-sessão × 403-de-negócio, timer de inatividade, banners online/offline) preservando o `api-error` por-request; **D4** guard executável contra `dist/` defasado; **D5** paridade de chaves i18n pt×en como lint. Resultado observável: 1 md5 por módulo compartilhado nos 7 apps, diálogo de recarga em 401 real (e NÃO em 403 de negócio), `node tools/check-*.js` verdes no lint/build.
**Status:** Executado *(aprovado pelo operador em 2026-08-18, após re-medição integral das premissas — as âncoras de código conferem uma a uma, inclusive as contagens de linha dos 7 BaseControllers; pendências de envelhecimento resolvidas na mesma data, itens ⑥–⑧ do §0.1; nenhuma decisão de produto ficou aberta)*
**Dependências:** **SATISFEITA em 2026-08-18** — [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) executou e arquivou: a cadeia do `lint` do shell já termina em `check:apps` (medido: `package.json:9` = `eslint . && npm run check:deps && npm run check:apps`), e esta frente **concatena** `check:front` sem apagá-la (cadeia final: `… && npm run check:apps && npm run check:front`). Fora isso, nenhuma (mudança 100% no shell; independe do backend e de schema). Relação descritiva atualizada: o par `PLAN/PROMPT_CTX_UI_WORKZONE` foi **arquivado** em 2026-08-14 (a `DT-VALIDATION-RUNTIME-PENDING-02` fechou por decisão do operador); o resíduo federado vive na `DT-CTX-WZ-SERVING-01` **represada** (serving do Work Zone responde 404/500 — dossiê do incidente) — esta consolidação não é bloqueada por isso, mas o **elo 9** da cadeia §5.2 fica condicionado ao reteste daquela DT (nota no §5.2).
**Escopo:** App UI5 (7 apps existentes do shell — mudança transversal, nenhum app novo) | Tools do shell (`tools/`) | Docs (norma [ui5-frontend.md](../../standards/ui5-frontend.md) + `docs/qualidade-ui.md` do shell)
> ## ✅ EXECUTADO E VALIDADO EM NAVEGADOR — 2026-08-19 (nota de fecho)
>
> **Entregue e provado.** Os 5 gaps fecharam: **D1** — os 7 `BaseController.js` saíram de 206–453 para **16–43 linhas**, sobre `apps/shared/base-controller-core.js` (22 métodos), com `check-shared.js` provando md5 único e nenhuma redeclaração silenciosa (6 overrides declarados). **D2** — `odata-paging.js` com `{rows, truncated}` e `$top` recusado na entrada, adotado por matrices/rules/onboarding; o teto fixo do wizard virou `growSizeLimit()` no ponto de carga. **D3** — `session-guard.js` carregado nas duas superfícies (7 `index.html` + 7 `Component.js`), com o desvio da sessão em `api-error` e no core. **D4/D5** — `check-dist.js` e `check-i18n.js`, com `check:front` concatenado à cadeia do `lint` (preservando o `check:apps` do par anterior) e `check-dist` como pós-condição do `build`. `npm run lint` do shell exit 0 com a cadeia inteira; `ui5 build` verde nos 7; **cadeia §5.2 percorrida em Chromium headless com sessão real** (elos 2/3/6/7/8). Detalhe, medições e outputs na [RESOLVIDA §14](DIVIDA_TECNICA_RESOLVIDA.md).
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **A §4.1 mandava unificar pela cópia doadora, e isso teria revertido defesa em 4 apps.** O diff dos 7 mostrou variantes que eram endurecimento progressivo, não estilo — `setupUserModel` com **5 variantes em 6 apps** (o `setModel` na View é load-bearing em Fiori Elements, onde a moldura é irmã da view e a propagação não alcança). O corpo canônico passou a ser a **união das defesas**. **Regra que fica:** ao consolidar N cópias, o que se unifica é o comportamento mais defensivo de cada método, nunca o arquivo de um doador; a diferença entre as cópias é a informação mais valiosa do diff, não ruído.
> 2. **A tabela de corrida da §3.2 estava certa sobre a ordem e errada sobre os status.** Ela previu com precisão o problema do XHR (listener em `open`, não em `send` — confirmado por mutação). Mas as duas premissas de status vieram do harvest e **não valem nesta plataforma**: o approuter não devolve 401 (devolve `200` com HTML de login), e o `403 + x-csrf-token: Required` é rotina do `ODataModel` V4 e do nosso próprio `Api.send`, não sessão morta. **Regra que fica:** premissa sobre o que a PLATAFORMA devolve não se herda de outro produto — mede-se.
> 3. **Três defeitos Altos passaram por 30+ casos de teste, `eslint`, `check-deps` e `ui5 build`.** Todos verificavam a tabela-verdade *assumida*; o que estava errado era a premissa. Só a varredura de navegador os expôs — e ela custou uma tarde, contra um app quebrado em produção. **Regra que fica:** entrega de front-end fecha com varredura de navegador, não com suíte verde.
> 4. **Dois "defeitos" eram ambiente, e conferi-los primeiro teria poupado tempo:** o `500 - Pool resource could not be acquired` era o HANA free-tier parado, e o `mbt build` quebrado era o acento do caminho (`subst` numa unidade virtual resolve). Conferir banco e build **antes** de atribuir o sintoma ao código é barato.

**Arquivos afetados:**
- `../mav-context-engine-shell/apps/shared/base-controller-core.js` — **NOVO**: corpo comum dos 7 BaseControllers, namespace derivado do manifest (D1)
- `../mav-context-engine-shell/apps/shared/odata-paging.js` — **NOVO**: `readAll()` seguindo `@odata.nextLink`, contrato `{rows, truncated}`, `$top` proibido (D2)
- `../mav-context-engine-shell/apps/shared/session-guard.js` — **NOVO** (harvest adaptado de `sentinel-shell/apps/shared/session-guard.js`, 373 l) (D3)
- `../mav-context-engine-shell/apps/shared/api-error.js` — 401 passa a deferir ao session-guard; 403 continua "Sem permissão" (D3)
- `../mav-context-engine-shell/apps/ctx-*/webapp/controller/BaseController.js` — 7 cópias viram extensões finas (~25 l) do core (D1)
- `../mav-context-engine-shell/apps/ctx-matrices/webapp/service/Backend.js`, `.../ctx-rules/webapp/model/backend.js`, `.../ctx-onboarding/webapp/service/Api.js` — delegam paginação ao helper (D2)
- `../mav-context-engine-shell/apps/ctx-onboarding/webapp/model/models.js` — `setSizeLimit` dinâmico no lugar do teto fixo 1000 (D2)
- `../mav-context-engine-shell/apps/ctx-*/webapp/index.html` — 7× `<script src="shared/session-guard.js">` (D3, superfície standalone)
- `../mav-context-engine-shell/apps/ctx-*/webapp/Component.js` — 7× `sap.ui.require` do guard no `init()` (D3, superfície Work Zone federada — lá o `index.html` não é usado)
- `../mav-context-engine-shell/tools/check-shared.js`, `tools/check-dist.js`, `tools/check-i18n.js`, `tools/test-session-guard.js`, `tools/test-odata-paging.js`, `tools/test-api-error.js` — **NOVOS** guards executáveis (D1/D3/D4/D5)
- `../mav-context-engine-shell/package.json` — wiring dos checks: `check:front` **concatenado** à cadeia `lint` já existente (que pós-OCP_SHELL termina em `check:apps`) e `check-dist` no `build`
- `../mav-context-engine-shell/docs/qualidade-ui.md` — itens manuais viram comandos; pendência de sessão documentada (D3/D5)
- `docs/standards/ui5-frontend.md` — esquema i18n real do shell (base pt-BR + `_en`) e exceção JavaScript registrados (D5)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER.md](../PLAN_CTX_MASTER.md) §1.5/P1) | `session-guard.js` e o contrato `{rows, truncated}` entram por cópia adaptada; `grep -rn "sentinel/"` no shell continua → 0 |
| P2 | **Nada sem consumidor entra ativo** (AGENTS.md invariante 11) | Helper de paginação só ganha call site onde há leitura de coleção real (§0.1-③); nenhum stub "para o futuro" |
| P3 | **O tratamento por-request do `api-error` é superior ao do Sentinel e é preservado** (health-check doc 07 §1, veredito) | Camadas complementares: session-guard intercepta sessão/rede; `api-error` segue dono do erro de negócio (403/409/410/genérico). 401 é a única transferência de responsabilidade (§3.2) |
| P4 | **Fonte única = `apps/shared/` distribuída por `tools/sync-shared.js`**; cópias em `webapp/shared/` são artefato gitignorado (`.gitignore` do shell) e o approuter NÃO tem rota `/shared/` (catch-all exige xsuaa — `approuter/xs-app.json:201-205`) | Todo módulo novo compartilhado nasce em `apps/shared/` e viaja DENTRO do zip de cada app — a **distribuição** vale nas duas superfícies; o **carregamento** exige call site próprio por superfície (§3.5) |
| P5 | **Apps servidos sempre de `dist/`** (norma de pipeline; módulos html5 com `build-result: dist`, `mta.yaml:123-190`) | O guard D4 protege o invariante; rebuild faz parte de qualquer entrega de UI |
| P6 | **Os 7 apps são JavaScript por decisão consciente** do PROMPT_CTX_UI_WORKZONE (norma [ui5-frontend.md](../../standards/ui5-frontend.md):59 prescreve TS) | Nenhuma migração de linguagem aqui; D5 registra a exceção na norma em vez de "corrigir" os apps |
| P7 | **Timer de inatividade espelha o servidor**: `SESSION_TIMEOUT: 30` (`mta.yaml:92` — re-medido em 2026-08-18; deslocou com o `stage-cdm` no `before-all`) | Constante do guard = 30 min com comentário apontando o `mta.yaml`; mudar um exige mudar o outro (risco R5) |

### 0.1 Correção de premissa herdada (health-check de 2026-08-10 × working tree de 2026-08-11)

1. **`dist/` defasado: "4 apps" → hoje são os 7.** `find webapp -newer dist` acusa STALE em `ctx-launchpad`, `ctx-matrices`, `ctx-onboarding`, `ctx-rules`, `ctx-runs`, `ctx-settings` e `ctx-sources` (o working tree evoluiu desde a medição). O resíduo órfão `ctx-runs/dist/i18n/i18n_pt.properties` (sem fonte em `webapp/i18n/`) persiste e vira fixture do TC-CF-10.
2. **Paridade i18n: "contagens divergem em 5 de 7" → hoje 0 divergência de CHAVE nos 7** (`comm` sobre os conjuntos de chaves pt×en → vazio em todos). A divergência foi corrigida à mão depois da medição — o que confirma o gap real: sem guard executável, a paridade regride livremente. D5 entrega o guard, não a correção.
3. **D2 "3 apps sem tratamento" superestima:** `ctx-settings` não tem leitura fetch de coleção — usa `ODataModel` V4 com teto explícito (`requestContexts(0, 2)` e `(0, 10)`, `Settings.controller.js:178-179`, coleções de escala singleton); `ctx-launchpad` não lê coleção OData nenhuma (único fetch é `/user-api/currentUser`, `Component.js:87`). Adoção real: **`ctx-onboarding`** (gap novo) + **`ctx-matrices`/`ctx-rules`** (migram as 2 implementações locais para a fonte única). Nos outros 2 o helper chega via sync-shared sem call site — e P2 proíbe inventá-lo.
4. **"Obstáculo: namespace AMD hardcoded" já está 6/7 resolvido:** `_appNamespace()` (equivalente do `_getAppNamespace()` de `sentinel-shell/apps/admin_rules/webapp/controller/BaseController.ts:20-23`) existe em 6 das 7 cópias (ex.: `ctx-rules/webapp/controller/BaseController.js:247-251`, usado em `:299`). Os hardcodes remanescentes: dep AMD `"<app>/shared/api-error"` (`ctx-matrices/.../BaseController.js:7`, `ctx-rules/.../BaseController.js:7`) e os fragments de `ctx-matrices` (`:316`, `:351`). A solução §3.1 elimina os dois (dep relativa `./api-error` + namespace derivado).
5. **Referência de paginação do Sentinel vive no internal-shell:** `sentinel-internal-shell/apps/internal_ops_classification/webapp/controller/ClassificationJobs.controller.ts:317-352` (`_fetchPaged` em `:330`), não no `sentinel-shell`.

**Fatos novos da re-medição de 2026-08-18** (a árvore evoluiu com as entregas da janela; as âncoras de CÓDIGO dos apps conferem uma a uma — inclusive as 7 contagens de linha do item D1, `:78`/`:316`/`:351`/`:430` exatos):

6. **`dist/` defasado: "7 apps" (item ①) → hoje 1/7.** Alguém rebuildou na janela da federação: só `ctx-onboarding` tem arquivos de `webapp/` mais novos (11). E o **resíduo órfão `ctx-runs/dist/i18n/i18n_pt.properties` já foi eliminado** — o fixture natural do TC-CF-8 sumiu. O gap que o D4 fecha continua o mesmo (nada IMPEDE a regressão; o estado limpo de hoje é disciplina, não mecanismo); o TC-CF-8 passa a validar o pós-build limpo sem o bônus do órfão, e o TC-CF-10 (mutação) segue provando a classe.
7. **A cadeia do `lint` já contém `check:apps`** ([PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) executado em 2026-08-18): `package.json:9-11`. O wiring do §4.5 **concatena** `check:front` exatamente como a cadeia final prevista já descrevia. `tools/` ganhou também `check-apps.js` e `stage-cdm.js` — nenhum dos dois é tocado por esta frente.
8. **Âncoras deslocadas no `mta.yaml`** (o `stage-cdm` entrou no `before-all:47`): `SESSION_TIMEOUT: 30` em `:92` (era `:90`); módulos `type: html5` em `:123-190` (era `:107-172`). `check-deps.js` está com **165 linhas** (bloco de saída `:159-165`). Tudo nominal — nenhum conteúdo mudou, só posição.

---

## 1. Contexto

### 1.1 Estado atual

- **BaseController: 7 cópias, 7 md5 distintos, 206–453 linhas** (medido: launchpad 206, settings 278, runs 299, onboarding 304, sources 314, rules 341, matrices 453). Corpo comum replicado nos 7: idioma (`getLanguage`/`withLanguage`/`_readStoredLanguage`/`_storeLanguage`), menu de usuário (`onUserPress`/`onChangeLangSelect`/`onHome`/`onLogout`), `getOwnerModel`; em 6/7: `setupUserModel`, `_appNamespace`. Só em `ctx-matrices`: `fail()` (`:245-287`), `applyContainsFilter` (`:372-402`), `confirm` (`:410-423`); em matrices+rules: `onHelp`/`loadFragment`. O anti-padrão em tamanho real é o Sentinel: 26 cópias, 26 hashes, correções que nunca migraram (health-check doc 02 §3).
- **Paginação: 2 implementações locais + 1 gap.** `ctx-matrices/webapp/service/Backend.js:169-184` (`list()` segue `@odata.nextLink` até o fim; `:21-23` documenta a armadilha do corte em 1000) e `ctx-rules/webapp/model/backend.js:108-127` (`readAll()`); `ctx-onboarding/webapp/service/Api.js:209-213` (`list`) e `:224-228` (`callFunction`) leem `value` e **param** — e `models.js:131-135` mitiga com `setSizeLimit(1000)` fixo no JSONModel do wizard. FEs (`ctx-sources`/`ctx-runs`) delegam ao `sap.fe`.
- **Guarda de sessão: inexistente** (doc 07 §1, matriz completa). 401 e 403 caem juntos em "Sem permissão" (`apps/shared/api-error.js:88-93`; `ctx-matrices/.../BaseController.js:255-261`); sem interceptor fetch/XHR, sem timer client-side (só o servidor: `mta.yaml:92`), sem banner offline — queda de rede vira "Failed to fetch" genérico. Zero menção à pendência em `README.md`/`docs/qualidade-ui.md`.
- **`dist/` sem nenhum tripwire** (defasado nos 7 na concepção, §0.1-①; hoje 1/7 e órfão eliminado, §0.1-⑥ — o estado limpo é disciplina, não mecanismo); o `mbt build` rebuilda cada `dist/` (builder custom `npm ci && npm run build`, `mta.yaml:123-190`), mas nada verifica o resultado nem protege fluxos fora do `mbt`.
- **Paridade i18n é checklist manual** (`docs/qualidade-ui.md:17-20` exige "exatamente as mesmas chaves") — foi violada, corrigida à mão (§0.1-②) e pode regredir amanhã. A norma do backend ([ui5-frontend.md](../../standards/ui5-frontend.md):36-39) ainda prescreve 3 arquivos (`i18n`+`_pt`+`_en`) enquanto o shell usa 2 (base pt-BR sem sufixo + `_en`, `supportedLocales ["", "en"]`), e `:59` exige TypeScript contra os 7 apps JS (P6).
- Infra de qualidade existente no shell (re-medida em 2026-08-18): `npm run lint` = `eslint . && npm run check:deps && npm run check:apps` (`package.json:9-11` — o `check:apps` entrou com [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md)); `tools/sync-shared.js` copia `apps/shared/*.js` → `apps/<app>/webapp/shared/` (`:22-34`), amarrado no `before-all` do `mta.yaml:47-60` (que hoje também roda o `stage-cdm.js`) e no `prebuild` de cada app. Não há runner de teste — os gates são node scripts + eslint + build.

### 1.2 Problema

Cada correção no corpo comum do BaseController precisa ser repetida 7 vezes (o Sentinel provou onde isso termina: bug corrigido num app e vivo nos outros 25); o wizard trunca coleção em 1000 sem aviso na primeira instalação com catálogo grande; sessão expirada mente para o usuário ("Sem permissão" em vez de "recarregue"); um deploy a partir de fluxo fora do `mbt` publicaria código antigo sem nenhum alarme; e a paridade i18n depende de disciplina. São 5 defeitos da mesma classe — invariante mantido por disciplina, não por mecanismo — na janela certa: antes de multiplicar apps.

### 1.3 Objetivo (verificável)

- `md5sum ../mav-context-engine-shell/apps/*/webapp/shared/base-controller-core.js | awk '{print $1}' | sort -u | wc -l` → **1** (pós-sync); nenhum `BaseController.js` por app redeclara método do core (`node tools/check-shared.js` → exit 0).
- Em DEV: sessão expirada + qualquer chamada → **diálogo "sessão expirada — recarregue"**; 403 de negócio (Viewer em mutação) → MessageBox "Sem permissão" **sem** diálogo de sessão.
- `node tools/check-dist.js` → exit 0 após `npm run build`; exit 1 nomeando app+arquivo ao plantar arquivo novo em `webapp/`.
- `node tools/check-i18n.js` → exit 0 hoje; exit 1 nomeando app+chave+lado ao plantar chave só no pt.
- `eslint`, `check-deps` e `ui5 build` verdes nos 7 apps; `grep -rn "sentinel/" ../mav-context-engine-shell/apps/ ../mav-context-engine-shell/tools/` → 0.

---

## 2. Modelo de dados

**Sem schema change.** Nenhuma entidade CDS é citada ou tocada — `db/schema.cds` intacto; a mudança é 100% front-end + tooling do shell + docs.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `tools/sync-shared.js` (mecanismo de distribuição) | **Existente** | `../mav-context-engine-shell/tools/sync-shared.js:22-34` |
| `tools/check-deps.js` (molde dos checks novos — bloco de saída `exit 1` nomeando o culpado) | **Existente** | `../mav-context-engine-shell/tools/check-deps.js` — 165 linhas, bloco de saída `:159-165` |
| `apps/shared/api-error.js` | **Existente — editado (D3)** | `../mav-context-engine-shell/apps/shared/api-error.js:88-93` |
| 7× `BaseController.js` | **Existentes — viram extensões finas (D1)** | `../mav-context-engine-shell/apps/ctx-*/webapp/controller/BaseController.js` |
| `apps/shared/base-controller-core.js` | **NOVO (criado neste PLAN)** | `../mav-context-engine-shell/apps/shared/` |
| `apps/shared/odata-paging.js` | **NOVO (criado neste PLAN)** | idem |
| `apps/shared/session-guard.js` | **NOVO (harvest adaptado neste PLAN)** | idem; origem `sentinel-shell/apps/shared/session-guard.js` (373 l) |
| 7× `index.html`, `Backend.js` / `backend.js` / `Api.js` / `models.js` | **Existentes — editados (D2/D3)** | `../mav-context-engine-shell/apps/ctx-*/webapp/index.html`; `.../ctx-matrices/webapp/service/Backend.js:169-184`, `.../ctx-rules/webapp/model/backend.js:108-127`, `.../ctx-onboarding/webapp/service/Api.js:209-228`, `.../ctx-onboarding/webapp/model/models.js:131-135` |
| `package.json` (cadeia `lint`/`build`) e `docs/qualidade-ui.md` do shell | **Existentes — editados (D1/D4/D5)** | `../mav-context-engine-shell/package.json:8-11`; `../mav-context-engine-shell/docs/qualidade-ui.md:17-20` |
| `tools/check-shared.js` / `check-dist.js` / `check-i18n.js` / `test-session-guard.js` / `test-odata-paging.js` / `test-api-error.js` | **NOVOS (criados neste PLAN)** | `../mav-context-engine-shell/tools/` |

---

## 3. Arquitetura — decisões

**Sem ADR novo** — nenhuma decisão estrutural nova: o posicionamento em shell separado é o [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) e a fonte única distribuída por `sync-shared` já é o mecanismo vigente do repo (P4). O item que mais se aproximaria de estrutural — o interceptor global de `fetch`/XHR nos 7 apps (D3) — é **passthrough por desenho** (só observa status/headers e repassa a resposta, §3.2/R2): não muda contrato, camada de dados nem fronteira de módulo, e é reversível apagando 1 `<script>`/`require` por app. Decisões de mecanismo ficam registradas aqui e na norma [ui5-frontend.md](../../standards/ui5-frontend.md) (§3.7).

### 3.1 Decisão central (D1): base comum sincronizada + extensão fina por app

| Critério | **A — core em `apps/shared/` + extensão fina (escolhida)** | B — template com placeholder (gerador estampa o namespace) | C — status quo (7 cópias) |
|---|---|---|---|
| Fonte única | Sim — 1 arquivo, sync-shared distribui; correção migra sozinha | Não — após gerar, cada cópia volta a divergir (Sentinel: 26 hashes é o fim desse caminho) | Não |
| Namespace AMD | Resolvido por mecanismo: dep **relativa** `./api-error` no core (o `sap.ui.define` resolve contra o id do próprio módulo, que já é `<app>/shared/...`) + `_appNamespace()` para fragments (já existe em 6/7 — §0.1-④) | Resolvido por substituição textual — frágil, re-gera a cada mudança | Hardcoded (`ctx-matrices/.../BaseController.js:7,316,351`) |
| Divergência legítima por app | Override **declarado** na extensão fina (~25 l por app), marcado com `// OVERRIDE-INTENCIONAL: <motivo>` na linha anterior — visível, revisável e aceito pelo `check-shared.js` (§4.5b); redeclaração **silenciosa** continua FAIL | Invisível: divergência = editar o gerado | Invisível: 7 corpos inteiros para diffar |
| Guard contra re-drift | `tools/check-shared.js`: md5 das cópias × fonte E nenhum método do core redeclarado por app | Nenhum | Nenhum |

**Opção B rejeitada:** gerador resolve o dia 1 e abandona o dia 2 — é exatamente a história das 26 cópias do Sentinel. **Opção C rejeitada:** é o problema. **Opção A escolhida:** o corpo comum (harvest interno da cópia mais completa, `ctx-matrices`, 453 l) vira mixin em `apps/shared/base-controller-core.js`; cada app mantém `controller/BaseController.js` de ~25 linhas com `Controller.extend` + `Object.assign({}, Core, {overrides})`. Único hardcode remanescente por app: o id do próprio app no `define` e no nome do extend — por natureza per-app. Invariante que protege: TC-CF-2 (check-shared falha se um app redeclarar método do core).

### 3.2 Tabela de corrida — session-guard (novo) × api-error/`fail()` (existentes) sobre as MESMAS respostas HTTP

Os dois caminhos observam a mesma `Response`; a corrida é event-driven, com ordem determinística (o interceptor **embrulha** `window.fetch`/XHR — vê a resposta antes de devolvê-la à cadeia `.then` do app):

| Caminho | Momento de execução | Predicado de seleção | Efeito terminal |
|---|---|---|---|
| interceptor do `session-guard` (novo) | no retorno de CADA fetch/XHR, antes do handler do app — no `fetch` por construção; no XHR **só com a correção de ordem do §4.3** | `status === 401`; OU `status === 403` **com** header `x-csrf-token: Required` | diálogo modal "sessão expirada — recarregue" + `isExpired() = true` |
| `api-error.handle`/`fail()` do core (existentes, `api-error.js:88-93`) | no `catch` do caller, DEPOIS do interceptor | hoje `401 || 403`; passa a: `401` → **deferir ao guard** (`g.trigger()`, idempotente — nunca uma segunda caixa); `403` sem challenge → "Sem permissão" | MessageBox de negócio (403/409/410/genérico) |

Quem chega primeiro, com precisão: no **`fetch`** a ordem é estrutural — o `.then` do guard é encadeado antes de a Promise voltar ao chamador (`session-guard.js:214-227`). No **XHR não é automática**: na origem o listener do guard é registrado dentro do wrapper de `send()` (`:239-249`, `addEventListener("load", …)` em `:243`), e listeners de `load` disparam **na ordem de registro** — o app registra o dele entre `open()` e `send()`, logo rodaria primeiro (é exatamente o caminho do `ODataModel` V4 do `ctx-settings`, R2). Por isso o PLAN faz **duas** coisas, não uma: (a) move o registro do listener para o wrapper de `open()` (adaptação do §4.3), o que torna a ordem verdadeira também no XHR; (b) torna o desvio do `api-error` **independente de ordem** — chama `g.trigger()` em vez de consultar `isExpired()` —, de modo que a garantia não dependa apenas de (a). Efeitos terminais diferentes para causas diferentes — diálogo bloqueante = sessão; MessageBox = negócio — é a partição por classe de causa, não divergência. A regra 403-só-com-challenge é a regressão que o Sentinel mediu: tratar todo 403 como sessão sobrescrevia mensagens de negócio em todos os apps (comentário em `session-guard.js:195-210`). Fallback declarado: se o guard não carregar (script ausente), `api-error` volta a exibir o aviso atual para 401 — degradação para o comportamento de hoje, nunca silêncio.

### 3.3 Diagrama (ASCII)

```
 apps/shared/  (fonte única, git)          apps/ctx-<app>/webapp/  (por app)
 ├ api-error.js         ──sync-shared──▶   shared/api-error.js        (cópia md5-idêntica)
 ├ base-controller-core.js  NOVO  ────▶    shared/base-controller-core.js
 ├ odata-paging.js          NOVO  ────▶    shared/odata-paging.js
 ├ session-guard.js         NOVO  ────▶    shared/session-guard.js ◀─ <script> no index.html
 │                                            (standalone) E sap.ui.require no Component.js (Work Zone)
 ├ surface.js / user-scopes.js ───────▶    shared/…                   (viaja no zip → html5-repo:
 │                                                                     vale standalone E federado)
 │                                         controller/BaseController.js (~25 l)
 │                                           = Controller.extend(Core + overrides do app)
 tools/: sync-shared  check-deps  │ NOVOS: check-shared  check-dist  check-i18n
         (lint: eslint + deps + shared + i18n) (build: mbt build && check-dist)
```

### 3.4 D2 — helper de paginação: fetch + `{rows, truncated}`, `$top` proibido

**Opção B — migrar os freestyle para `ODataModel` V4** (paginação nativa): rejeitada — os 3 consumidores são fetch-based por harvest; trocar a camada de dados reescreve os apps. **Opção C — manter as 2 implementações locais**: rejeitada — é o drift que o Sentinel mediu (3 implementações paralelas do mesmo problema, correções não propagadas). **Escolhida:** `apps/shared/odata-paging.js` em UMD (roda em `sap.ui.define` E em node puro para o teste), assinatura `readAll(sUrl, {maxPages=20, base, fetch}) → Promise<{rows, truncated}>`, seguindo `@odata.nextLink` nas **três** formas que o CAP emite (URL absoluta; caminho absoluto `/…`; relativo ao entity set — as três já conhecidas pelo código existente, `backend.js:110-115`, com a resolução contra a raiz do serviço em `Backend.js:174-179`). `base` (raiz do serviço, ex.: `/odata/v4/main/`) é parâmetro de `opts`: cada consumidor já tem a sua constante `BASE`. **Guard de contrato: URL com `$top=` é rejeitada com erro** — o CAP só emite `nextLink` quando o limite aplicado difere do `$top` pedido; com `$top=1000` o link nunca vem e o paginador vira código morto (comentário definitivo em `sentinel-internal-shell/.../ClassificationJobs.controller.ts:317-330`). `truncated=true` (teto de páginas com link pendente) → a tela não afirma totais.

### 3.5 D3 — distribuição do session-guard: sync-shared, não rota do approuter

O Sentinel serve o guard por rota `^/shared/` do approuter (`localDir: static`). Rejeitado aqui em 1 frase por mecanismo: o approuter do MCE não tem essa rota (o catch-all exige xsuaa, `approuter/xs-app.json:201-205`) **e** um path absoluto `/shared/...` quebraria na superfície federada do Work Zone (o app carrega do runtime do assinante, não do nosso approuter) — o anti-exemplo é o próprio Sentinel internal-shell: script referenciado sem rota que o sirva = 404 silencioso em 5 apps. **Escolhida:** distribuição por sync-shared (`apps/shared/` → `webapp/shared/`; mecanismo existente, zero mudança em `tools/sync-shared.js` — ele copia todo `*.js` da fonte), com o arquivo viajando dentro do zip de cada app para o HTML5 repo. **Carregamento por superfície — as duas precisam de call site próprio:** (a) *standalone*: `<script src="shared/session-guard.js">` **relativo** no `index.html` dos 7, depois do IIFE de idioma (o guard lê `ctxUserLang`) e antes do bootstrap UI5; (b) *Work Zone federado*: o `index.html` **não é usado** (`apps/ctx-matrices/webapp/index.html:60-63` — "lá o launchpad carrega o Component diretamente"), então o guard é carregado no `init()` do `Component.js` dos 7 via `sap.ui.require([this.getMetadata().getComponentName() + "/shared/session-guard"])`. O módulo é idempotente (`if (window["ctx-session-guard"]) { return; }` no topo do IIFE), de modo que carregar pelas duas vias no standalone não duplica interceptores (TC-CF-13). Provar que o arquivo *chega* não prova que o mecanismo *dispara* — é o gap que o call site (b) fecha.

### 3.6 D4 — guard de `dist/`: pós-build + sob demanda, NÃO no `before-all` nem no lint

`before-all` rejeitado por mecânica: ele roda ANTES do rebuild — qualquer edição legítima de `webapp/` dispararia o guard que o próprio build a seguir resolveria (alarme sempre-falso). Lint rejeitado pelo mesmo motivo: `webapp/` mais novo que `dist/` é o estado NORMAL durante o desenvolvimento. **Escolhida:** `tools/check-dist.js` verifica, por app com `dist/`, que o arquivo mais novo de `webapp/` não é mais novo que o mais novo de `dist/` E que `dist/i18n/` não tem arquivo órfão sem fonte em `webapp/i18n/`; amarrado como pós-condição do build raiz (`"build": "mbt build && node tools/check-dist.js"`) e executável avulso antes de qualquer deploy. Ganho colateral: app presente em `apps/` mas esquecido no `mta.yaml` fica com `dist/` defasado após o build → o guard o nomeia. Isso **não duplica** o `check-apps.js` das 5 listas paralelas, que é entrega de [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) e executa antes desta frente (R6): lá o guard compara as listas de wiring; aqui é só o efeito colateral de staleness.

### 3.7 D5 — paridade i18n chave-a-chave como lint

Contagem de linhas rejeitada em 1 frase: contagem igual não prova chave igual (hoje as contagens batem — §0.1-② — e isso não provaria nada). **Escolhida:** `tools/check-i18n.js` compara o CONJUNTO de chaves de `i18n.properties` (base pt-BR) × `i18n_en.properties` por app e falha nomeando app, chave e lado faltante; entra no `npm run lint` (o gate que o CI e o operador já rodam). Na mesma janela, a norma [ui5-frontend.md](../../standards/ui5-frontend.md) é atualizada: `:36-39` passa a registrar o esquema real do shell (base pt-BR sem sufixo + `_en`, `supportedLocales ["", "en"]` nos dois lugares do manifest) e `:59` ganha a exceção registrada (apps do shell CTX são JS por decisão do PROMPT_CTX_UI_WORKZONE; TS permanece o default para app novo que nasça TS). `docs/qualidade-ui.md:17-20` troca o item manual pelos comandos.

---

## 4. Implementação

### 4.1 `apps/shared/base-controller-core.js` — NOVO (D1)

```js
// Fonte única do corpo comum dos BaseControllers (7 apps). Distribuído por
// tools/sync-shared.js como webapp/shared/base-controller-core.js — as cópias
// são artefato (gitignore) e tools/check-shared.js prova md5 único pós-sync.
sap.ui.define([
  "sap/ui/core/Fragment", "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast", "sap/m/MessageBox",
  "./api-error"  // dep RELATIVA: resolve para <app>/shared/api-error em cada cópia
], function (Fragment, JSONModel, MessageToast, MessageBox, ApiError) {
  "use strict";
  var LANG_STORAGE_KEY = "ctxUserLang";
  return {
    // 7/7 hoje: getOwnerModel, getLanguage, withLanguage, onUserPress,
    //          onChangeLangSelect, onHome, onLogout, _readStoredLanguage, _storeLanguage
    // 6/7 hoje: t() — ctx-rules chama i18n() (BaseController.js:78); ver a
    //          reconciliação abaixo (core expõe t(); ctx-rules mantém o alias)
    // 6/7 hoje (vira 7/7): setupUserModel, _appNamespace (manifest sap.app.id —
    //          o _getAppNamespace() do Sentinel; ctx-matrices deixa de hardcodar)
    // hoje só em matrices (vira comum): fail (server-message-aware, com o
    //          desvio 401→session-guard do §4.3), applyContainsFilter, confirm
    // hoje em matrices+rules (vira comum): onHelp, onCloseHelp,
    //          loadFragment  → name: this._appNamespace() + ".view.fragments." + sName
    //          (substitui os hardcodes ctx-matrices/.../BaseController.js:316,351)
  };
});
```

Corpo = harvest interno da cópia doadora `ctx-matrices` (453 l) reconciliado com as variantes (`_appNamespace` de `ctx-rules:247-251`; `t()` dos **6** apps que o têm; `showError/showOk` de `ctx-rules` viram wrappers finos de `fail`/toast na extensão do app). **Decisão fechada sobre o 7º app:** o core expõe `t()`; `ctx-rules` mantém na extensão fina o alias `i18n: function () { return this.t.apply(this, arguments); }`, porque views e controllers dele chamam `this.i18n(...)` — nem se renomeiam as chamadas em massa, nem se quebra o app (é override declarado, marcado `// OVERRIDE-INTENCIONAL: alias histórico i18n() → t()`, §3.1/§4.5b). Diff dos 7 corpos ANTES de apagar qualquer um é etapa do PROMPT (R1).

### 4.2 7× `controller/BaseController.js` — de cópia integral a extensão fina (D1)

```js
// ANTES: apps/ctx-matrices/webapp/controller/BaseController.js — 453 l, md5 próprio
// DEPOIS (~25 l; padrão idêntico nos 7, mudando só o id do app e os overrides):
sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "ctx-matrices/shared/base-controller-core"
], function (Controller, Core) {
  "use strict";
  return Controller.extend("ctx-matrices.controller.BaseController",
    Object.assign({}, Core, {
      // overrides LEGÍTIMOS deste app (ex.: getRouter/getBundle/setBusy/toast aqui;
      // _setupShellModel no ctx-onboarding; launchpad não usa setupUserModel — Component.js:87)
    }));
});
```

### 4.3 `apps/shared/session-guard.js` (NOVO, harvest) + `api-error.js` + 7× `index.html` + 7× `Component.js` (D3)

Cópia adaptada de `sentinel-shell/apps/shared/session-guard.js` (373 l, IIFE zero-dep, UI em HTML nativo — carrega antes do UI5). Preservado verbatim: `_shouldTrigger` (401 sempre; 403 **só** com `x-csrf-token: Required` — `:200-210`), interceptor fetch (`:214-227`), timer de inatividade com aviso 2 min antes (`:299-308`), banners online/offline (`:365-371`), diálogo com `location.reload()` (`:147`), i18n pt/en embutido. Adaptações:

- **Chave de idioma** `mafUserLang` → `ctxUserLang` (`:34`); `SESSION_TIMEOUT` comentado contra `mta.yaml:92` (P7).
- **Correção de ordem no caminho XHR:** mover o `xhr.addEventListener('load', …)` do wrapper de `send` (origem `:239-249`, registro em `:243`) para o wrapper de `open` (`:231-237`) — em `open` o listener do guard é registrado **antes** dos handlers que o app anexa entre `open()` e `send()`, que é o que torna verdadeira a afirmação de ordem do §3.2 (discriminador: TC-CF-6b).
- **Idempotência:** `if (window["ctx-session-guard"]) { return; }` no topo do IIFE — o guard é carregado por duas vias (index.html no standalone, `Component.js` no Work Zone, §3.5) e não pode reinstalar interceptores (TC-CF-13).
- **Export para integração e teste:** `window["ctx-session-guard"] = { isExpired, trigger, _shouldTrigger }` (o Sentinel não expõe — é o que torna TC-CF-5/6 executáveis em node e o desvio do api-error possível). `trigger(status, getHeader)` aplica `_shouldTrigger` e abre o diálogo **uma vez só**; chamá-lo com o diálogo já aberto é no-op.

```js
// api-error.js — ANTES (:88-93): 401 e 403 juntos em "Sem permissão"
if (e.status === 403 || e.status === 401) { MessageBox.warning(...); return e; }
// DEPOIS: 401 é do session-guard. O desvio NÃO consulta isExpired() — consultar
// dependeria de o interceptor ter rodado primeiro (§3.2, caminho XHR). Delega:
// o guard decide e é idempotente. Sem guard carregado, degrada para o aviso
// atual — nunca silêncio.
if (e.status === 401) {
  var g = window["ctx-session-guard"];
  if (g) { g.trigger(e.status, getHeader); return e; }   // getHeader: leitor de header da resposta (undefined ⇒ 401 puro)
  MessageBox.warning(...aviso atual...); return e;
}
if (e.status === 403) { /* "Sem permissão" — inalterado */ }
```

Mesmo desvio no `fail()` do core §4.1 (hoje `ctx-matrices/.../BaseController.js:255-261` — pós-D1 o fix é em 1 lugar só). **Dois call sites de carregamento (§3.5):** (a) 7× `index.html`: `<script src="shared/session-guard.js"></script>` entre o IIFE de idioma (ex.: `ctx-matrices/webapp/index.html:30-50`) e o bootstrap (`:65`); (b) 7× `Component.js`: `sap.ui.require([this.getMetadata().getComponentName() + "/shared/session-guard"])` no `init()`, que é o único caminho vivo na superfície Work Zone.

### 4.4 `apps/shared/odata-paging.js` (NOVO) + 3 adoções (D2)

```js
// UMD: sap.ui.define no browser; module.exports para tools/test-odata-paging.js.
(function (factory) {
  if (typeof sap !== "undefined" && sap.ui && sap.ui.define) { sap.ui.define([], factory); }
  else { module.exports = factory(); }
}(function () {
  "use strict";
  // Resolve as TRÊS formas de @odata.nextLink que o CAP emite contra a raiz do
  // serviço (sBase, ex.: "/odata/v4/main/"). Reconcilia os dois resolvedores
  // existentes: Backend.js:176-179 (resolve contra a raiz) e backend.js:111-115.
  function _resolve(sNext, sBase) {
    if (/^https?:/i.test(sNext)) { return sNext; }          // absoluto (URL)
    if (sNext.charAt(0) === "/") { return sNext; }          // absoluto (caminho)
    return sBase + sNext;                                   // relativo ao entity set
  }

  function readAll(sUrl, opts) {
    var o = opts || {}, iMax = o.maxPages || 20;
    // fetchFn(sHref) → Promise<JSON já parseado>: cada consumidor injeta o seu
    // (headers/CSRF/`check` próprios); o default embrulha window.fetch + .json().
    var fetchFn = o.fetch || function (s) { return window.fetch(s).then(function (r) { return r.json(); }); };
    var sBase = o.base || "";                               // raiz do serviço; cada consumidor passa a sua BASE
    if (/[?&]\$top=/.test(sUrl)) {
      // O CAP só emite @odata.nextLink quando o limite difere do $top pedido:
      // com $top=1000 (== cap) o link nunca vem e a paginação vira código morto.
      return Promise.reject(new Error("odata-paging: use paginação OU $top, nunca os dois"));
    }
    var aRows = [], iPages = 0;
    function step(sHref) {
      return fetchFn(sHref).then(function (oJson) {
        aRows = aRows.concat(oJson.value || []);
        var sNext = oJson["@odata.nextLink"];
        iPages += 1;
        if (!sNext) { return { rows: aRows, truncated: false }; }
        if (iPages >= iMax) { return { rows: aRows, truncated: true }; }  // teto com link pendente
        return step(_resolve(sNext, sBase));
      });
    }
    return step(sUrl);
  }
  return { readAll: readAll, _resolve: _resolve };
}));
```

Adoções (assinaturas públicas preservadas — retrocompat): `ctx-matrices/Backend.js` `list()` (`:169-184`) e `ctx-rules/backend.js` `readAll()` (`:108-127`) removem o loop local e delegam (mantêm headers/CSRF/`check` próprios passando `fetch` custom e a sua `base` via `opts`); `ctx-onboarding/Api.js` `list`/`callFunction` (`:209-213`, `:224-228`) delegam; `truncated=true` → `console.warn` + a tela não afirma total. `models.js:131-135`: o teto fixo `setSizeLimit(1000)` vira ajuste no ponto de carga — `oModel.setSizeLimit(Math.max(aRows.length, 100) + 1)` (padrão já usado em `MatrixObjectPage.controller.js:430` e `:784`; o `+ 1` é do padrão e não é opcional — sem ele a lista de tamanho exato perde 1 item).

### 4.5 Tools novos + wiring (D1/D3/D4/D5)

Todos no molde de `tools/check-deps.js` (node puro, exit 1 nomeando o culpado):

- `check-shared.js` — (a) cada `apps/*/webapp/shared/*.js` é md5-idêntico à fonte em `apps/shared/`; (b) nenhum `BaseController.js` redeclara método do core **sem o marcador `// OVERRIDE-INTENCIONAL: <motivo>` na linha anterior** — redeclaração silenciosa é FAIL; com o marcador é divergência declarada e revisável (§3.1). Lista de métodos do core extraída do próprio `base-controller-core.js` por regex `^\s{4}(\w+): function`.
- `check-dist.js` — §3.6 (staleness por par de mtimes mais novos + órfão em `dist/i18n/`).
- `check-i18n.js` — §3.7 (conjunto de chaves pt×en por app).
- `test-session-guard.js` — carrega `apps/shared/session-guard.js` com stubs mínimos (`window`/`document`/`localStorage`) e prova a tabela-verdade de `_shouldTrigger`: `(401,*)→true`, `(403,sem header)→false`, `(403,"x-csrf-token: Required")→true`, `(500,*)→false`.
- `test-odata-paging.js` — fetch fake com 2 páginas + fim → `{rows:N, truncated:false}`; teto de páginas → `truncated:true`; URL com `$top=` → rejeição; `_resolve` nas 3 formas de `nextLink`.
- `test-api-error.js` — carrega `apps/shared/api-error.js` com stub de `sap.ui.define`/`MessageBox` e prova o ramo 401 nos dois estados: (a) `window["ctx-session-guard"]` **ausente** + `handle({status:401})` → **1** chamada a `MessageBox.warning` (degradação declarada); (b) guard presente → **0** chamadas a `MessageBox.warning` e **1** a `g.trigger` (TC-CF-7 — teste, não inspeção).

`package.json` raiz — `check:front` é **concatenado** à cadeia `lint` já existente, sem apagar o `check:apps` que [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) instala antes desta frente: `"lint": "eslint . && npm run check:deps && npm run check:apps && npm run check:front"`, `"check:front": "node tools/check-shared.js && node tools/check-i18n.js && node tools/test-session-guard.js && node tools/test-odata-paging.js && node tools/test-api-error.js"`, `"build": "mbt build && node tools/check-dist.js"`.

### 4.6 Docs (D3/D5)

`docs/qualidade-ui.md` (shell): itens de paridade i18n (`:17-20`) apontam `node tools/check-i18n.js`; seção nova curta "Guarda de sessão" (o que o guard cobre, o discriminador 403, como testar); item de `dist/` aponta `check-dist.js`. [ui5-frontend.md](../../standards/ui5-frontend.md) (este repo): §3.7. Endpoint/action novos: **nenhum** — sem mudança em `docs/api/`.

---

## 5. Testes

Não há runner de teste no shell (§1.1): os gates são os scripts de `tools/` (executáveis em node puro — TC com comando), eslint/build, e a cadeia §5.2 em DEV para o que só existe com browser+sessão real.

### 5.1 Cenários

| # | Cenário | Setup | Comando/Request | Esperado |
|---|---|---|---|---|
| TC-CF-1 | happy D1 — fonte única **adotada** (não só distribuída) | `node tools/sync-shared.js` | `md5sum apps/*/webapp/shared/base-controller-core.js`; `grep -l "shared/base-controller-core" apps/*/webapp/controller/BaseController.js`; `wc -l apps/*/webapp/controller/BaseController.js` | 1 hash único nos 7 **E** 7 arquivos citando o core **E** nenhum `BaseController.js` > 60 linhas (hoje 206–453) — o md5 sozinho é consequência mecânica da cópia e passaria com as 7 cópias intactas |
| TC-CF-2 | guard D1 — anti-re-drift (mutação, 2 ramos) | (a) redeclarar `setupUserModel` num `BaseController.js` **sem** marcador; (b) o mesmo **com** `// OVERRIDE-INTENCIONAL: <motivo>` na linha anterior | `node tools/check-shared.js` | (a) exit 1 nomeando app + método; (b) exit 0 — divergência declarada é legítima (§3.1) |
| TC-CF-3 | happy D2 — segue nextLink nas **3** formas | fetch fake com `nextLink` (a) URL absoluta, (b) caminho `/…`, (c) relativo ao entity set | `node tools/test-odata-paging.js` | `{rows: soma, truncated: false}` nas 3; `_resolve` devolve o mesmo alvo |
| TC-CF-4 | guard D2 — `$top` proibido + teto | URL com `$top=1000`; e 25 páginas com `maxPages=20` | idem | rejeição com mensagem; `truncated: true` |
| TC-CF-5 | happy D3 — 401 dispara | stub node | `node tools/test-session-guard.js` | `_shouldTrigger(401,*) === true` |
| TC-CF-6 | discriminador D3 — 403 de negócio NÃO dispara | stub node | idem | `(403, sem header) === false`; `(403, "Required") === true` |
| TC-CF-6b | **discriminador de ORDEM no XHR** (§3.2) | stub node com `XMLHttpRequest` fake; o app registra `onload` **entre** `open()` e `send()` | `node tools/test-session-guard.js` | em 401, o hook do guard é invocado **antes** do handler do app (falha se o listener voltar ao wrapper de `send`) |
| TC-CF-7 | fallback D3 — guard ausente degrada | stub de `sap.ui.define`/`MessageBox`; (a) sem `window["ctx-session-guard"]`, (b) com o guard | `node tools/test-api-error.js` | (a) `handle({status:401})` → **1** `MessageBox.warning`; (b) → **0** warnings e **1** `g.trigger` — nunca silêncio, nunca caixa dupla |
| TC-CF-8 | happy D4 — pós-build limpo | `npm run build` | `node tools/check-dist.js` | exit 0 (o órfão histórico de `ctx-runs/dist/i18n/` já foi eliminado antes desta entrega — §0.1-⑥; o check cobre a classe, e órfão plantado volta a ser FAIL) |
| TC-CF-9 | retrocompat D2 — assinaturas preservadas | — | `grep -n "list: function\|readAll: function" (Backend.js, backend.js, Api.js)` | mesmas assinaturas públicas; loops locais de nextLink → 0 fora do helper |
| TC-CF-10 | guard D4 (mutação) | plantar arquivo novo em `webapp/` de 1 app pós-build | `node tools/check-dist.js` | exit 1 nomeando app + arquivo |
| TC-CF-11 | guard D5 (mutação) | plantar chave só no `i18n.properties` de 1 app | `node tools/check-i18n.js` | exit 1 nomeando app + chave + lado |
| TC-CF-12 | retrocompat geral | migração D1 completa | `eslint .` + `node tools/check-deps.js` + `ui5 build` nos 7 apps | tudo verde (fragments e deps AMD resolvem) |
| TC-CF-13 | guard D3 — idempotência do duplo call site (§3.5) | stub node; carregar `session-guard.js` **2×** (via `index.html` + via `Component.js`) | `node tools/test-session-guard.js` | interceptores instalados **1** vez só (`window.fetch` embrulhado uma vez; nenhum listener `load` duplicado) |

Isolamento de tenant: n/a — nenhuma mudança de dados/backend; o isolamento continua sendo do backend/mtxs.

### 5.2 Cadeia de observação — sessão expirada × 403 de negócio (DEV — elos 1-8 no standalone, elo 9 no Work Zone federado)

Sem efeito persistido — nenhuma escrita em banco nesta entrega; a cadeia não tem elo SQL e vai até a renderização.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Deploy DEV + login do assinante | `https://<subdomain>-mav-ctx-shell.cfapps…` → IAS → launchpad | rota do subscriber / `cf logs mav-ctx-shell` |
| 2 | Guard carregou | DevTools: `window["ctx-session-guard"]` definido; Network: `shared/session-guard.js` 200 dentro do path do app | sync-shared/rebuild (P5); `<script>` do index.html |
| 3 | 401 real dispara o diálogo | DevTools: apagar cookies de sessão do approuter → qualquer ação que chame `/odata/v4/main` → **diálogo "sessão expirada"** (HTML nativo, sobrepõe a tela) | interceptor (§4.3); elo 2 |
| 4 | Recarregar restaura | botão do diálogo → `location.reload()` → IAS → app volta com dados | fluxo de login do approuter |
| 5 | **Discriminador**: 403 de negócio NÃO abre diálogo | usuário só-Viewer dispara mutação → MessageBox "Sem permissão" (api-error), **sem** diálogo de sessão | `_shouldTrigger` (TC-CF-6); desvio §4.3 |
| 6 | Sem dupla caixa em 401 | no cenário do elo 3, NENHUM MessageBox "Sem permissão" por trás do diálogo | ramo `g.trigger()` do api-error/`fail` (§4.3); se falhar só no `ctx-settings`, é a ordem do XHR — TC-CF-6b |
| 7 | Banners de rede | DevTools offline → banner; online → some | listeners (§4.3) |
| 8 | Idioma viaja | com `ctxUserLang=en`, textos do diálogo/banners em inglês | adaptação da chave (`:34`) |
| 9 | Guard vivo no **Work Zone** (federado) — **CONDICIONADO** (2026-08-18): o serving federado responde 404/500 (`DT-CTX-WZ-SERVING-01` represada), então este elo **não é observável hoje**. Prova de entrega substituta: call site estático (`grep -ln "shared/session-guard" apps/*/webapp/Component.js` → 7) + o guard dentro do zip publicado (inspeção de 1 zip, §9.8). A observação no Work Zone roda no **gatilho do reteste** daquela DT | no launchpad da Work Zone, abrir 1 tile → DevTools: `window["ctx-session-guard"]` definido **sem** o `index.html` no caminho | `sap.ui.require` do `Component.js` (§3.5-b); elo 2 cobre só o standalone |

**Timer de inatividade (§9.5): cobertura declarada.** Nenhum elo acima e nenhum TC do §5.1 exercita a passagem de 28/30 min — esperar meia hora não é elo de cadeia. O timer fica coberto por: (a) o grep de constante cruzado guard ↔ `mta.yaml:92` do §7 (R5), e (b) verificação manual opcional com `SESSION_TIMEOUT` reduzido por override local (aviso deve aparecer em N−2 min). É resíduo consciente, não omissão.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | O core "unificado" esconde diferenças sutis entre as 7 cópias (ex.: `withLanguage` de sources tem 4 hits vs 2 nos demais; `ctx-rules` chama `i18n()` onde os outros 6 chamam `t()`) | Regressão silenciosa de comportamento por app | Etapa do PROMPT: diff dos 7 corpos ANTES de apagar; migração app a app com `eslint`+`ui5 build` por app; overrides **marcados** `// OVERRIDE-INTENCIONAL` para divergência legítima (§3.1/§4.5b), com o alias `i18n()`→`t()` de `ctx-rules` já decidido no §4.1 |
| R2 | Interceptar `window.fetch`/XHR globalmente afeta chamadas internas do UI5 (V4 model do ctx-settings usa XHR) | Quebra de carga de dados | O guard só OBSERVA a resposta e repassa (passthrough — desenho do Sentinel, provado em produção com 15 apps UI5); cadeia §5.2 cobre o ctx-settings |
| R3 | Dupla UI de erro em 401 (diálogo do guard + MessageBox do api-error) | UX confusa | Desvio **independente de ordem** — `g.trigger()`, não `isExpired()` (§3.2/§4.3) — mais a correção de ordem do listener XHR; elo 6 da cadeia e TC-CF-6b; fallback declarado quando o guard não carrega (TC-CF-7) |
| R4 | `check-dist.js` com falso positivo por mtime (OneDrive/relógio/copy) | Build vermelho espúrio | Comparação newest×newest por app (não par-a-par), mensagem nomeando o arquivo culpado; escape documentado = rebuildar o app |
| R5 | Timer do guard defasa do `SESSION_TIMEOUT` do approuter se um dos lados mudar | Aviso mente para o usuário | Comentário cruzado nos DOIS arquivos (guard ↔ `mta.yaml:92`); item de checklist grepável |
| R6 | Escopo residual desta frente | — | Fora por decisão, **com dono nomeado**: `check-apps.js` das 5 listas paralelas (H5) e `new-app-guide` do shell (H6) são entrega de [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md), que executa **antes** desta frente (Dependências); i18n de textos do servidor é [PLAN_CTX_I18N_BACKEND](PLAN_CTX_I18N_BACKEND.md) (DT já registrada). Sem dono: OPA/QUnit (não há runner no shell — o gate segue lint+build+cadeia) |
| R7 | Norma atualizada ([ui5-frontend.md](../../standards/ui5-frontend.md)) diverge de `docs/qualidade-ui.md` do shell | Duas verdades | As duas mudam na MESMA etapa (§8-5), uma referenciando a outra |

---

## 7. Checklist

**Raiz de execução:** todos os comandos rodam a partir da raiz de `mav-context-engine-shell/`, **exceto** os marcados **[MCE]**, que rodam da raiz de `mav-context-engine/`. Nenhum item mistura as duas raízes na mesma linha.

- [ ] TC-CF-1: `node tools/sync-shared.js && md5sum apps/*/webapp/shared/base-controller-core.js | awk '{print $1}' | sort -u | wc -l` → 1; `grep -l "shared/base-controller-core" apps/*/webapp/controller/BaseController.js` → 7; nenhum `BaseController.js` > 60 linhas
- [ ] D1 sem resíduo: `grep -c "setupUserModel: function" apps/*/webapp/controller/BaseController.js` → 0 em cada app; `grep -n "view.fragments" apps/ctx-matrices/webapp/controller/BaseController.js` → 0 (hardcodes `:316`/`:351` extintos com a cópia)
- [ ] Session-guard — guarda E **os dois** call sites (§3.5): guarda = `apps/shared/session-guard.js` (função `_shouldTrigger`, linha real anotada na execução); call site standalone = `grep -ln "shared/session-guard" apps/*/webapp/index.html` → **7**; call site Work Zone = `grep -ln "shared/session-guard" apps/*/webapp/Component.js` → **7**
- [ ] Desvio 401 — guarda E call site: `grep -n "ctx-session-guard" apps/shared/api-error.js` → ≥1 **e** `grep -n "ctx-session-guard" apps/shared/base-controller-core.js` → ≥1 (nos dois o desvio chama `trigger`, não `isExpired` — §3.2)
- [ ] Ordem no XHR: `grep -n "addEventListener(\"load\"" apps/shared/session-guard.js` está **dentro** do wrapper de `open`, não do de `send` (TC-CF-6b é o discriminador)
- [ ] Paginação — guarda E call sites: `grep -n "\\$top=" apps/shared/odata-paging.js` → guard presente; `grep -ln "odata-paging" apps/ctx-matrices/webapp/service/Backend.js apps/ctx-rules/webapp/model/backend.js apps/ctx-onboarding/webapp/service/Api.js` → 3 arquivos; `grep -rn "@odata.nextLink" apps/*/webapp --include="*.js"` → só o helper (cópias sync)
- [ ] `grep -n "setSizeLimit(1000)" apps/ctx-onboarding/webapp/model/models.js` → 0; `grep -n "setSizeLimit" apps/ctx-onboarding/webapp/model/models.js` → contém `+ 1`
- [ ] TC-CF-2/-10/-11 executados como mutação (plantar → FAIL nomeando o culpado → desplantar → verde); TC-CF-2 nos **dois** ramos (com e sem `// OVERRIDE-INTENCIONAL`)
- [ ] `node tools/test-session-guard.js && node tools/test-odata-paging.js && node tools/test-api-error.js` → exit 0 (TC-CF-3..7, -13)
- [ ] `package.json` do shell: `grep -n "check:front\|check:apps\|check-dist" package.json` → cadeia `lint` = `eslint . && npm run check:deps && npm run check:apps && npm run check:front` (o `check:apps` de [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md) **preservado**) e `check-dist` no `build`
- [ ] `npm run lint` e `npm run build` → exit 0; `ui5 build` verde nos 7 apps (TC-CF-12)
- [ ] `grep -rn "sentinel/" apps/ tools/` → 0 (P1)
- [ ] Timer×servidor: `grep -n "SESSION_TIMEOUT" mta.yaml apps/shared/session-guard.js` → 30 nos dois, com comentário cruzado (R5)
- [ ] `docs/qualidade-ui.md` (shell) aponta os 3 checks (`check-shared`, `check-dist`, `check-i18n`) e tem a seção "Guarda de sessão"
- [ ] **[MCE]** Norma: `grep -n "i18n_en" docs/standards/ui5-frontend.md` → esquema do shell registrado; `grep -ni "javascript" docs/standards/ui5-frontend.md` → exceção registrada
- [ ] Cadeia §5.2 executada em DEV com evidência colada — **elos 3, 5 e 6 são o DoD do D3** (standalone); o elo 9 (federado) fica **condicionado** ao reteste da `DT-CTX-WZ-SERVING-01` (represada — serving 404/500), com a prova substituta de entrega: `grep -ln "shared/session-guard" apps/*/webapp/Component.js` → 7 **e** o guard presente no zip publicado. A observação federada NÃO bloqueia o arquivamento do par; ela herda o gatilho da DT represada, que já tem dono e reteste registrados

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Diff dos 7 BaseControllers (R1) → core + 7 extensões finas + `check-shared.js` (§4.1/4.2/4.5) | `apps/shared/base-controller-core.js`, `apps/ctx-*/webapp/controller/BaseController.js`, `tools/check-shared.js` |
| 2 | Helper de paginação + 3 adoções + teste (§4.4) | `apps/shared/odata-paging.js`, `Backend.js`, `backend.js`, `Api.js`, `models.js`, `tools/test-odata-paging.js` |
| 3 | Session-guard harvest (com correção de ordem no XHR e idempotência) + desvio 401 no api-error/core + **os dois** call sites (7 `index.html` + 7 `Component.js`) + testes (§4.3) | `apps/shared/session-guard.js`, `apps/shared/api-error.js`, `apps/ctx-*/webapp/index.html`, `apps/ctx-*/webapp/Component.js`, `tools/test-session-guard.js`, `tools/test-api-error.js` |
| 4 | Guards de build/i18n + wiring (§4.5) | `tools/check-dist.js`, `tools/check-i18n.js`, `package.json` |
| 5 | Docs na mesma janela (§4.6, R7) | `docs/qualidade-ui.md` (shell), `docs/standards/ui5-frontend.md` (este repo) |
| 6 | Lints/builds completos + mutações TC-CF-2/10/11 + cadeia §5.2 em DEV (§7) | — |

---

## 9. Frontend — apps UI5 (mudança transversal em 7 apps existentes)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (existente — ADR [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md)); nenhum app novo, nenhuma superfície nova |
| **Justificativa** | Consolidação de infraestrutura comum dos 7 apps já posicionados; posicionamento decidido no [PLAN_CTX_UI_WORKZONE.md](PLAN_CTX_UI_WORKZONE.md) §9.1 e inalterado |
| **Serviços consumidos** | Inalterados (`/odata/v4/main`); zero endpoint/action novo no backend |
| **Roles** | Inalteradas (`Viewer`/`Admin`/`TenantAdmin`); o 403 de negócio continua sendo mensagem do api-error — o guard não toca autorização |
| **App de referência** | `ctx-matrices` (cópia doadora do core D1); harvest externo: `sentinel-shell/apps/shared/session-guard.js` e `_fetchPaged` do `sentinel-internal-shell` (§0.1-⑤) |

### 9.2 Escopo por app

| App | Recebe | Não muda |
|---|---|---|
| Os 7 | BaseController fino sobre o core; `session-guard` carregado nas 2 superfícies (`index.html` + `Component.js`); cópias sync de `odata-paging` | Views, roteamento, manifest, i18n (conteúdo), UX das telas |
| `ctx-matrices` / `ctx-rules` | Paginação migra do local para o helper (fonte única) | Assinaturas `list()`/`readAll()` (retrocompat TC-CF-9) |
| `ctx-onboarding` | `Api.list`/`callFunction` paginados; `setSizeLimit` dinâmico | Fluxo do wizard |
| `ctx-settings` / `ctx-launchpad` | Só o comum (guard + core) — sem call site de paginação (§0.1-③, P2) | Leituras V4 `requestContexts` (settings) |

**Fora de escopo:** `check-apps.js` das 5 listas paralelas e `new-app-guide` (H5/H6) → entrega de [PLAN_CTX_OCP_SHELL](PLAN_CTX_OCP_SHELL.md), que executa antes desta frente; OPA/QUnit → sem runner no shell (gate segue lint+build+cadeia); i18n de textos do servidor → [PLAN_CTX_I18N_BACKEND](PLAN_CTX_I18N_BACKEND.md) (DT já registrada no backend); migração TS → P6.

### 9.3 Integração com backend

Nenhuma mudança de contrato. O helper D2 respeita o comportamento documentado do CAP (corte em 1000 + `nextLink` — pitfall já registrado nos docs de API do repo); o guard D3 lê apenas status/headers de respostas que já trafegam.

### 9.4 UX (única UI nova: overlays do guard)

```
┌─ diálogo modal (HTML nativo, sobrepõe qualquer tela) ─────────┐
│  Sessão expirada                                              │
│  Sua sessão expirou por inatividade.                          │
│  Recarregue a página para entrar novamente.                   │
│                              [ Recarregar ]  ← location.reload│
└───────────────────────────────────────────────────────────────┘
 banner topo (amarelo): "Sua sessão expira em ~2 min…"   (aviso)
 banner topo (cinza):   "Sem conexão — verifique sua rede" (offline)
```

Textos pt/en embutidos no guard (carrega antes do UI5 — não há bundle disponível); idioma por `ctxUserLang` (elo 8).

### 9.5 Fluxo do usuário (delta)

1. App carrega → guard instala interceptores e timer (30 min, P7).
2. Inatividade 28 min → banner de aviso; 30 min → diálogo proativo.
3. Qualquer request com sessão morta → 401 → diálogo (elo 3); recarregar → IAS → volta.
4. Erros de negócio seguem o fluxo atual do api-error — inalterado.

### 9.6 Regras de negócio e permissões por role

Inalteradas — a tabela do [PLAN_CTX_UI_WORKZONE.md](PLAN_CTX_UI_WORKZONE.md) §9.6 permanece o contrato. Regra nova de UI (só apresentação): 401 = sessão (diálogo), 403 sem challenge CSRF = negócio ("Sem permissão"). Quem barra continua sendo o backend.

### 9.7 Arquivos e integração no shell

Criar: os 3 `apps/shared/*.js` novos + 6 `tools/*.js` (lista no cabeçalho). Modificar: 7 `BaseController.js`, 7 `index.html`, 7 `Component.js` (só o `sap.ui.require` do guard no `init()`), `api-error.js`, 3 camadas de serviço + `models.js`, `package.json`, 2 docs. Sem mudança em `mta.yaml`, `xs-app.json`, `cdm.json`, manifests ou launchpad — nenhuma lista de wiring de app é tocada. **Rebuild dos `dist/` integra a entrega (P5)** — e é o que zera o resíduo órfão de `ctx-runs` (TC-CF-8).

### 9.8 Verificação do frontend

- [ ] Técnico: `npm run lint` verde (eslint + deps + shared + i18n + testes node); `ui5 build` nos 7
- [ ] Integração: `npm run build` verde com `check-dist` pós-build; zips contêm `shared/session-guard.js` (inspeção de 1 zip)
- [ ] Funcional: cadeia §5.2 completa em DEV (diálogo em 401; discriminador 403; banners; idioma; guard vivo também no Work Zone — elo 9)

---

**Estimativa e decisão de portfólio (PLAN_GUIDE §6):** ~1.120 linhas brutas, das quais ~640 são harvest/movimentação (session-guard ~380 adaptadas; core ~260 movidas da cópia doadora) — **invenção nova ~510–560** (inclui `test-api-error.js` e o `sap.ui.require` do guard nos 7 `Component.js`), dentro do alvo. Executar como PLAN único com etapas estanques (D1..D5 são independentes; parada segura ao fim de qualquer etapa): os 5 itens tocam a mesma região (`apps/shared/` + `tools/` + wiring) e o mesmo eixo de risco (invariante por disciplina → por mecanismo), e fatiá-los duplicaria o overhead de bateria/cadeia por entrega (§6.1: ≥2 eixos satisfeitos). Decomposição rejeitada ("1 PLAN por D"): D4/D5 isolados entregariam <100 linhas cada (§6.2 — overhead supera o valor). Resíduos deliberados registrados em R6.
