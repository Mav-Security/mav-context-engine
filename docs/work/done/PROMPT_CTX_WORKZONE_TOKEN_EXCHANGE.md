# PROMPT — Troca de token no Work Zone: o CAP recebe o token do TENANT do usuário, com as role collections do CONSUMER

**Ref:** [PLAN_CTX_WORKZONE_TOKEN_EXCHANGE.md](PLAN_CTX_WORKZONE_TOKEN_EXCHANGE.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [PLAN_CTX_WORKZONE_URLS_RELATIVAS](PLAN_CTX_WORKZONE_URLS_RELATIVAS.md) (Executado — o contrato de URL é pré-requisito, e a prova do 401 mora nas suas §5.4/findings); mecanismo do grant: `@sap/approuter` 20.10.0 `lib/middleware/service-token-handler.js:53,112` + `lib/passport/single-use-token.js:58` (repo do shell); [runbook §8.3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md); anexos [`../anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/`](../anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/README.txt) (`navegador.js`/`login.js` — o cliente OAuth por HTTP já provado nas duas superfícies).
**Pré-requisito:** `PLAN_CTX_WORKZONE_URLS_RELATIVAS` executado (contrato de URL entregue; o app abre no Work Zone e a chamada de dados chega sob o prefixo federado, hoje com 401). O repo do shell **não tem commits**: a integração se prova pelo estado vivo (ETAPA 0).
**Resultado:** no Work Zone do assinante, com sessão real, `GET …/~<deployId>~/odata/v4/main/$metadata` → **200 EDMX**, `listSystemTypes()` → **200 JSON** e `myScopes()` → **200** com os papéis atribuídos ao usuário **no consumer** (`Viewer`/`Admin`/`TenantAdmin`), o token que chega ao `mav-ctx-srv` tem `zid` do **consumer**, o app abre com dados e **sem** "Sessão expirada", e os botões de Admin aparecem para quem tem Admin. O **standalone** repete a bateria autenticada da frente anterior **idêntica** (inclusive `myScopes()` 200). `DT-CTX-WZ-TOKEN-ELO7-01` fechada com prova.

**Categoria de criticidade:** **CRÍTICA — contrato entre serviços** (approuter gerenciado ↔ destination service ↔ CAP) **e isolamento de tenant** (o token não pode carregar autorização do provider). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que já existe: a `function myScopes()` segue o molde do `listSystemTypes` (`srv/service.cds:385`, handler `srv/service.js:2363`); a destination de troca segue a de subaccount já declarada no mesmo `mav-ctx-destination-content` (`mta.yaml` do shell); o teste novo segue `instanciar()` de `tools/test-write.js` (shell) e `test/lib/test-authz.js` (engine).
2. **Zero breaking changes** — O approuter **standalone** não é tocado: suas destinations vivem no env do módulo `mav-ctx-shell` (`mta.yaml:114-116`), declaração distinta da que muda. O contrato público de `apps/shared/user-scopes.js` (`load()` → `{id, email, scopes, is}`) é preservado — os 4 consumidores não mudam. A retrocompatibilidade autenticada do standalone (ETAPA 8) é **bloqueante**.
3. **Leitura antes de escrita** — Ler o arquivo antes de alterar. Linhas datadas de 2026-09-01; o `mta.yaml` do shell cresceu com comentários desta sessão (a `mav-ctx-auth-key` está em `:321`, não onde um PLAN antigo diria).
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 antes de qualquer mudança, incluindo o **ramo real** do approuter que resolve a destination num request de **dados** (não o de `/applications`) e a API `req.user.is()` do CAP.
5. **Findings** — Divergências e dívidas entram na tabela `FINDINGS E DÍVIDA TÉCNICA` durante a execução. O `zid` do token e o corpo de qualquer erro de grant são findings de primeira classe.
6. **Premissas de framework** — A troca `OAuth2UserTokenExchange` é o grant `user_token`/jwt-bearer do approuter (Diretiva 7). O `myScopes` V4 devolvendo `{"value":[…]}` no GET segue o mesmo padrão do `listSystemTypes`, já provado com 200 no Work Zone após o serving. Nada fora disso é introduzido sem smoke.
7. **Contrato de retorno de lib externa** — o grant que decide o token que chega ao CAP, em `@sap/approuter` 20.10.0:

   ```js
   // lib/middleware/service-token-handler.js:53
   return !!(req.internalUrl.route.service && req.internalUrl.route.credentials
     && businessServiceUtils.getGrantType(req.internalUrl.route.credentials) === 'user_token');
   // :112
   const isUserTokenRequired = businessServiceUtils.getGrantType(externalServiceCredentials) === 'user_token';
   // lib/passport/single-use-token.js:58 (o fluxo escolhido)
   //   "…XSUAA jwt-bearer response, falling back to deprecated user_token grant flow"
   ```

   `OAuth2UserTokenExchange` na destination faz `getGrantType` devolver `user_token`, e o approuter executa a **troca jwt-bearer** contra a UAA — do tenant do token do usuário quando `tokenServiceURLType: Common`. Sem isso (o `forwardAuthToken` de hoje) o token do launchpad passa cru e o CAP recusa (401). **Confirmar na ETAPA 0 que este é o build/versão que a SAP opera**, ou que o comportamento observado (401→200 após a troca) o corrobora.

8. **P1 é inviolável: token SEMPRE do tenant do usuário, role collection do CONSUMER.** `tokenServiceURLType: Common` obrigatório; `Dedicated` é proibido de permanecer (fixaria a UAA do provider). O **TC-TOK-08 (`zid` do consumer em `cf logs mav-ctx-srv`) é porta de fechamento** — sem ele, o par não arquiva.
9. **Nada de conclusão em leitura única no Work Zone** (P7): `configuration.destinations` é estampado no **upload**, e as caches do gerenciado têm TTL 300 s. Remover a embutida exige **redeploy do app-content** + ≥5 min; toda medição do 401→200 lê antes a metadata do repositório (elo 2 da cadeia). Foi o descompasso que produziu a conclusão invertida de 2026-08-23 (pitfalls §7.0).
10. **Etapa com ato de navegador é pausa de desenho, não parada do §10.2** — o agente executa o que alcança (edições, `node`, build, deploy, curls, o fluxo OAuth por HTTP dos anexos com credenciais **só** por env) e, quando a validação exige o olho na tela (o diálogo "Sessão expirada", botões de Admin), entrega ao operador a instrução exata e registra o retorno verbatim. Nunca custodiar credencial; nunca git.
11. **Build/deploy pela junção ASCII com `mbt` global** (pitfalls §4.15; runbook §8.1): exit capturado antes de qualquer pipe; `check-dist` + `check-urls` R7 sobre o `dist/`; `mtad`/metadata conferidos. `npm run build`/`npx mbt` mentem.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A frente anterior entregou o contrato de URL: no Work Zone o app abre e a chamada de dados chega em `…/<appHostId>.mavctxengine.<app>/~token~/odata/v4/main/…` — a forma certa. O CAP a recusa com **401** porque o approuter gerenciado resolve `mav-ctx-srv` pela destination **embutida na metadata do app** (`configuration.destinations` com `forwardAuthToken`), repassando o token de login do *launchpad* cru; o `session-guard` traduz o 401 em "Sessão expirada". Medido por contraste: o mesmo usuário tem 4 escopos no standalone e 3 (nenhum do produto) no Work Zone. Esta frente remove a embutida e provê `mav-ctx-srv` como destination de **instância** com `OAuth2UserTokenExchange`, propagada pela dependência da assinatura — o CAP passa a receber um token trocado na UAA do tenant do usuário, com as role collections do consumer. No mesmo pacote, a UI passa a ler escopos do backend (`myScopes()`), pelo mesmo caminho nas duas superfícies. Este PROMPT executa, na ordem do PLAN §8, e prova com sessão real.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (shell, engine, anexos) + ambiente DEV.

PLAN e PROMPT redigidos em 2026-09-01. Execução >7 dias depois → re-validar todos os itens e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado (estado vivo)

- [ ] Work Zone hoje: `GET …/280457e6-….mavctxengine.ctxonboarding/~<deployId atual>~/odata/v4/main/$metadata` (com a sessão do `anexos/login.js`) → **401**. Se já for 200, a premissa caiu (alguém trocou o fluxo) → **PARADA**: medir e atualizar o PLAN.
- [ ] `cf html5-list -d` → 7 apps; `curl` da forma federada resolve (200) nos dois launchpads.

### 0.2 Ancoragem no alvo

- [ ] shell: `grep -n "forwardAuthToken: true" mta.yaml` → hit no bloco `mav-ctx-app-content` (`:242`); `grep -n '"mav-ctx-srv"' mta.yaml` → `:116` (env do shell, **outra** declaração); `grep -n "mav-ctx-auth-key" mta.yaml` → `:321`; `grep -c "instance:" mta.yaml` → **0** (no módulo destination-content; será criado)
- [ ] engine: `grep -c "myScopes" srv/service.cds` → **0**; `grep -n "function listSystemTypes" srv/service.cds` → `:385`; `grep -n "this.on('listSystemTypes'" srv/service.js` → `:2363`; `grep -n "@requires: \['Viewer'\]" srv/service.cds` → `:29`
- [ ] shell: `grep -c "scopesFrom" apps/shared/user-scopes.js` → **2**; `ls tools/test-user-scopes.js` → **não existe**
- [ ] **API do CAP (Diretiva 4):** confirmar que `req.user.is('<role>')` é a API válida na versão do `@sap/cds` do engine — `grep -rn "req.user.is\|user.is(" node_modules/@sap/cds/lib` **ou** um smoke `cds repl` com `new cds.User({roles:{Admin:1}}).is('Admin')` → `true`. Se a API for outra (`req.user.roles`, `req.user._roles`), usar a real e registrar finding.
- [ ] **Ramo real da resolução de destination (Diretiva 4 — refina a §3.3 do PLAN):** ler `approuter/node_modules/@sap/approuter/lib/utils/business-service-utils.js` no ramo `else` de `getDestinations` (o de `/odata/...`, **não** o de `/applications`/`/callback` que o PLAN citou) e registrar **como** a destination de instância é resolvida ali e qual a precedência real vs subaccount. Isso decide o teste TC-TOK-11; se o ramo não concatenar instância antes de subaccount, ajustar a expectativa e registrar finding (não é bloqueio do desenho — a embutida saindo já força o destination service).
- [ ] anexos: `wc -l docs/work/anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/{navegador.js,login.js}` → 127/102; `login.js` lê `CTX_USER`/`CTX_PASS` do env (nunca literal)
- [ ] grant: `grep -n "user_token" approuter/node_modules/@sap/approuter/lib/middleware/service-token-handler.js` → `:53` e `:112` (Diretiva 7)
- [ ] `grep -n "Status:" docs/work/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE.md` → `Planejado`

**Runtime:** o 401 atual do 0.1 (com sessão) é a única medição; nenhum caminho novo é exercitado.

---

## ETAPA 1 — Backend: `function myScopes()` + testes (Complexidade: Baixa)

**Arquivos:** `srv/service.cds`, `srv/service.js`, `test/lib/` (engine).

### 1.1 `srv/service.cds` (ao lado do `listSystemTypes`, `:385`) — PLAN §4.3

```cds
  @(requires: ['Viewer'])
  function myScopes() returns many String;
```

### 1.2 `srv/service.js` (ao lado do handler `:2363`) — PLAN §4.4

```js
  const PAPEIS_DO_PRODUTO = ['Viewer', 'Admin', 'TenantAdmin'];
  this.on('myScopes', (req) => PAPEIS_DO_PRODUTO.filter((papel) => req.user.is(papel)));
```

(Se a ETAPA 0.2 achou que a API não é `req.user.is`, usar a real — o comentário do PLAN §4.4 explica o papel.)

### 1.3 Casos no `test/lib/` — PLAN §4.7 (molde `test-authz.js`)

`Viewer` → `['Viewer']`; três papéis → os três na ordem de `PAPEIS_DO_PRODUTO`; sem `Viewer` → 403 pelo `@requires` do serviço. **M-TOK-3** (comentar o handler) e **M-TOK-5** (papel fixo) provam os casos.

### Validação da Etapa 1

**Estática:** `grep -n "function myScopes" srv/service.cds` → 1; `grep -n "myScopes" srv/service.js` → handler; `cds compile srv/` sem erro.

**Runtime:** `npm test` → verde, com os casos novos (contagem anotada); M-TOK-3 e M-TOK-5 produzem exit 1 apontando o caso (restaurar após cada).

---

## ETAPA 2 — Deploy do engine e `myScopes` no standalone (Complexidade: Baixa)

**Arquivos:** somente execução (build/deploy do engine).

Build e deploy do engine (junção ASCII do **engine**, `mbt` global — mesma disciplina do shell, Diretiva 11; `resources.tgz` conferido, memória do repo). O `myScopes` já vale pela rota existente do standalone.

### Validação da Etapa 2

**Runtime:** com a sessão do `anexos/login.js`, `GET <shell-do-tenant>/ctx-rules/odata/v4/main/myScopes()` → **200** `{"value":["Viewer","Admin","TenantAdmin"]}` para o usuário de teste (TC-TOK-04). 404 → deploy não propagou; 401/403 → sessão/role — registrar antes de seguir.

---

## ETAPA 3 — Shell: `user-scopes.js` lê escopos do backend (Complexidade: Média)

**Arquivos:** `tools/test-user-scopes.js` (novo), `apps/shared/user-scopes.js`, `apps/*/webapp/shared/user-scopes.js` (sync).

Ordem obrigatória (prova de mordida antes da mudança):

1. **`tools/test-user-scopes.js` primeiro** (PLAN §4.6, molde `instanciar()` do `test-write.js`): casos (1) escopos vêm de `AppUrl.odata()+"myScopes()"` e `is('Admin')` responde pelo `value`; (2) `myScopes` 403 → fail-closed; (3) user-api caindo não derruba escopos; (4) cache; (5) nenhuma URL fora do helper. Rodar contra o `user-scopes.js` **antigo** → **tem de FALHAR** no caso (1). Registrar o output.
2. **`apps/shared/user-scopes.js`** (PLAN §4.5): identidade do `AppUrl.userApi()`, escopos do `AppUrl.odata()+"myScopes()"`, `scopesFrom` removida, contrato público intacto, `_reset` para teste. **Conferir `check-http-lang`:** se ele exigir carimbo de idioma no fetch novo, usar `HttpLang.comIdioma` (payload sem texto humano — inofensivo) e registrar; nunca afrouxar o check.
3. `node tools/sync-shared.js` → 7 cópias.

### Validação da Etapa 3

**Estática:** `grep -c "scopesFrom" apps/shared/user-scopes.js` → **0**; `grep -c "myScopes()" apps/shared/user-scopes.js` → 1; `ls apps/*/webapp/shared/user-scopes.js | wc -l` → 7; `node tools/check-shared.js` → OK.

**Runtime:** `node tools/test-user-scopes.js` → verde (TC-TOK-02); a prova de mordida (contra o antigo) registrada com o FAIL verbatim.

---

## ETAPA 4 — Shell `mta.yaml`: a embutida sai, a troca entra (Complexidade: Média)

**Arquivos:** `mta.yaml` (shell) — módulos `mav-ctx-app-content` (§4.1) e `mav-ctx-destination-content` (§4.2).

1. `mav-ctx-app-content.parameters.config.destinations`: remover o item `mav-ctx-srv` (o `ui5` e `HTML5Runtime_enabled` **ficam**), com o comentário do PLAN §4.1.
2. `mav-ctx-destination-content.parameters.content`: acrescentar o bloco `instance.destinations` com a destination `mav-ctx-srv` `OAuth2UserTokenExchange` + `tokenServiceURLType: Common` + `ServiceInstanceName: mav-ctx-auth` + `ServiceKeyName: mav-ctx-auth-key` (PLAN §4.2), preservando o `subaccount:` existente.

### Validação da Etapa 4

**Estática:**

- [ ] no bloco do app-content: `mav-ctx-srv` **ausente**, `ui5` e `HTML5Runtime_enabled: true` **presentes**
- [ ] `grep -n "OAuth2UserTokenExchange" mta.yaml` → 1, com `tokenServiceURLType: Common` e `ServiceKeyName: mav-ctx-auth-key` no mesmo bloco; **nenhum** `Dedicated` (Diretiva 8)
- [ ] o env do `mav-ctx-shell` (`:114-116`) **inalterado** (o `mav-ctx-srv` do standalone continua lá)
- [ ] `mbt build -p=cf` (na junção) → exit 0

**Runtime:** deferido para a ETAPA 5 (exige deploy + espera de cache).

---

## ETAPA 5 — Build, deploy do shell e metadata (Complexidade: Média)

**Arquivos:** `apps/*/dist/`, `mta_archives/*.mtar`.

Build dos 7 apps (o `user-scopes` novo entra no preload) + deploy do shell (Diretiva 11). Depois, **≥5 min** (P7/Diretiva 9) antes de qualquer veredito.

### Validação da Etapa 5

**Estática:** `check-dist` 7/7 fresco; `node tools/check-urls.js` → R7 = 0 (o `user-scopes` novo não introduz literal); `unzip -p <mtar> META-INF/mtad.yaml | grep -c HTML5Runtime_enabled` → 1.

**Runtime (elo 2 da cadeia, ANTES do 401→200):** metadata do repositório — `GET /applications/metadata/?sapCloudService=mavctxengine&applicationName=ctxonboarding` com o token do app-runtime → `configuration.destinations` = **só `ui5`** (TC-TOK-13); `HTML5Runtime_enabled: true` preservada. Se `mav-ctx-srv` ainda aparecer: cache/deploy — esperar e reler, não concluir.

---

## ETAPA 6 — `npm run lint` do shell verde (Complexidade: Baixa)

**Arquivos:** somente execução (junção).

### Validação da Etapa 6

**Runtime:** `cd /c/mavctxbuild && npm run lint` → exit **0** (inclui `check-urls`, `check-shared` md5 7/7, `test-user-scopes`, e `check-http-lang` — se este exigiu idioma no fetch novo, a ETAPA 3 já resolveu). Contagens na tabela de findings.

---

## ETAPA 7 — Work Zone: 401 → 200, no tenant certo (Complexidade: Média)

**Arquivos:** somente execução (sessão real via anexos).

Com a metadata já sem a embutida (ETAPA 5) e ≥5 min de propagação:

- TC-TOK-06: `GET …/~<deployId>~/odata/v4/main/$metadata` → **200 EDMX**; `listSystemTypes()` → **200 JSON**.
- TC-TOK-07: `…/myScopes()` → **200** com os papéis do consumer (iguais ao TC-TOK-04). `invalid_grant`/500 → finding + §6 R3 (plano B `granted-apps` é decisão do operador, não improviso — PARAR e reportar).
- **TC-TOK-08 (porta de fechamento, Diretiva 8):** `cf logs mav-ctx-srv --recent` durante a chamada → o request com `zid`/tenant do **consumer**, nunca do provider.
- TC-TOK-09: escrita do `ctx-sources` (HEAD csrf + POST) aceita.
- TC-TOK-11: destination de **subaccount** homônima temporária no consumer (host inválido) → o resultado do TC-TOK-06 **não muda** (a instância vence); remover depois. Ajustar a expectativa se a ETAPA 0.2 mediu precedência diferente.

### Validação da Etapa 7

**Runtime:** TC-TOK-06/07/09 verdes e **TC-TOK-08 com o `zid` do consumer colado na tabela de findings**. Qualquer 401 remanescente após a metadata limpa + 5 min é finding crítico → investigar (grant, precedência, cache) antes de seguir.

---

## ETAPA 8 — Retrocompatibilidade BLOQUEANTE do standalone + navegador (Complexidade: Média)

**Arquivos:** somente execução.

### Validação da Etapa 8

**Runtime (bloqueante — falha reverte as ETAPAs 4-5):**

- [ ] TC-TOK-05: bateria autenticada da frente anterior no standalone — 302/200/200, `$metadata` **200 EDMX**, `listSystemTypes()`/`Rules?$top=1` **200**, `user-api` **200**, `/foo/odata/v4/main/x` **404**, CSRF pela base relativa — **idêntica**; e `myScopes()` **200** com os mesmos papéis.
- [ ] TC-TOK-10 (operador, Diretiva 10): abrir `ctx-runs` e `ctx-onboarding` pelo tile no Work Zone → dados na tela, **sem** "Sessão expirada", botões de Admin visíveis para o usuário de teste.
- [ ] TC-TOK-12: usuário sem role collection do produto (2º usuário, ato do operador; se indisponível, registrar como coberto por leitura — `@requires` do serviço + fail-closed já provados) → dados **403** (não 401), sem diálogo, UI somente leitura.

---

## ETAPA 9 — Runbook, registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3, `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Operações git NUNCA são etapa — são exclusivas do operador humano.

- [ ] Runbook §8.3: a linha de erro do 401/"Sessão expirada" ganha a causa (fluxo ENV) e a correção (destination de troca, `Common`), + o teste de `zid` por `cf logs`.
- [ ] `DT-CTX-WZ-TOKEN-ELO7-01` fechada pelo `/close-dt`: RESOLVIDA **primeiro** (guarda = destination `OAuth2UserTokenExchange` no `mta.yaml` + `myScopes` no CAP; call site = `user-scopes.js` lendo do backend e o approuter resolvendo pela instância; discriminador = TC-TOK-02 (mordida) + M-TOK-1 (embutida de volta → 401) + M-TOK-2 (`Dedicated` → `zid` provider); runtime = TC-TOK-06/07/08 com outputs), depois **remoção** da CONSOLIDADA e da PENDENTES.
- [ ] DTs novas (se a execução as criar — ex.: precedência instância×subaccount medida diferente) nascem nos dois registries no mesmo ato.
- [ ] Nota de fecho no PLAN (`Status: Executado` + blockquote com o `zid` do consumer e a bateria das duas superfícies) e mover o par para `docs/work/done/` **somente** com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa; religar links (`../x` → `../../x`; `../anexos/` → `../../anexos/`); `npm run gen:index` + `npm run lint:docs` → 0.

### Validação da Etapa 9

- [ ] `grep -rn "DT-CTX-WZ-TOKEN-ELO7-01" docs/debt/` → **0**; `grep -c` na RESOLVIDA → ≥1
- [ ] `ls docs/work/done/PROMPT_CTX_WORKZONE_TOKEN_EXCHANGE.md docs/work/done/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE.md` → presentes; ausentes de `docs/work/`

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) — inclui o ramo real da resolução de destination e a API `req.user.is` | Baixa | somente leitura |
| 1 | Backend `myScopes()` + testes | Baixa | `srv/`, `test/lib/` |
| 2 | Deploy do engine + `myScopes` no standalone (TC-TOK-04) | Baixa | execução |
| 3 | `user-scopes` lê do backend (prova de mordida → mudança → sync) | Média | `apps/shared/`, `tools/` |
| 4 | `mta.yaml`: embutida sai, troca entra | Média | `mta.yaml` (shell) |
| 5 | Build + deploy do shell + metadata sem a embutida (TC-TOK-13) | Média | `dist/`, `mta_archives/` |
| 6 | `npm run lint` do shell verde | Baixa | execução |
| 7 | WZ 401→200, `myScopes`, **`zid` do consumer** | Média | sessão real (anexos) |
| 8 | Retrocompat BLOQUEANTE do standalone + navegador (diálogo, botões) | Média | navegador + curl |
| 9 | Runbook + fecho da DT + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. A 3 pode correr em paralelo com 1-2 (repos distintos); a 5 exige 3 e 4. Nada de git em etapa nenhuma.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | **Baseline do defeito confirmado com sessão real** antes de tocar em nada (`deployId 8ed2338c-…`): no Work Zone `$metadata` e `listSystemTypes()` → **401** `Unauthorized` (`text/plain`), `user-api/currentUser` → **200 JSON**. Premissa da ETAPA 0.1 de pé | O `user-api` responder 200 isola o defeito na ponte para o `mav-ctx-srv` — não é sessão nem roteamento | Nenhuma; é o baseline contra o qual a ETAPA 7 se mede |
| F2 | 1 | **Média — falha PRÉ-EXISTENTE, não regressão** | `npm test` do engine: **54 pass / 1 fail** — `test/integration/test-cud-guardrails.js`, caso `TC-CRD-12: getCreditStatement REAL — débito do mês deveria ser 25 (10+5+10) — veio 0`. **Provado pré-existente:** removi temporariamente as duas edições desta entrega (`myScopes` do `.cds` e do `.js`, contagem 0/0 confirmada) e a suíte falha **idêntica**; restaurado byte-a-byte depois. A suíte não menciona `myScopes` (grep = 0) | Não bloqueia esta entrega. O baseline do HEAD é **54/1**, e é contra ele que a ETAPA 1 se compara — não contra "55 verdes" | Registrado como DT nova (`DT-CTX-CREDIT-STATEMENT-01`); fora do escopo desta frente (crédito/faturamento, outro eixo) |
| F3 | 1 | Info — **mutações discriminam** | M-TOK-3 (comentar o handler) → `TC-TOK-a/b` falham com `Service "MainService" has no handler for "myScopes"`; M-TOK-5 (handler com papel fixo `['Viewer','Admin']`) → `TC-TOK-a` falha com `Viewer recebeu ["Viewer","Admin"] — a lista tem de espelhar o token, não a constante`. `service.js` restaurado byte-idêntico (`cmp`) após cada uma | Os 3 casos novos não são tautológicos: provam que a resposta vem do **token**, não de constante | — |
| F4 | 3 | **Alta — prova de mordida (TC-TOK-02), e pior que o previsto** | `tools/test-user-scopes.js` rodado contra o `user-scopes.js` **antigo**: `TUS-1` falha com `nunca chamou myScopes() — os papéis ainda saem da sessão da superfície`, e **`TUS-3` falha revelando algo que o PLAN não previa**: com o backend recusando (403), o módulo antigo **deixava o `Admin` da sessão do launchpad vazar para a UI** (`actual ['Admin'] / expected []`) | O defeito não era só "some botão de Admin no Work Zone": um escopo homônimo vindo da sessão de OUTRO xsapp podia **acender** botão que o backend recusa. A troca da fonte fecha os dois lados | Registrado; o `TUS-3` fica como guarda permanente disso |
| F5 | 3 | **Média — risco R4 do PLAN se realizou** | `check-http-lang` reprovou o `user-scopes.js` novo: `cliente HTTP sem a dependência 'shared/http-lang'`. Causa: `check-http-lang.js:668` exigia `d.endsWith("shared/http-lang")`, e dentro de `apps/shared/` a forma válida é `./http-lang` — as 7 cópias são o mesmo arquivo por md5, um id com namespace ali seria hardcode de app. O `user-scopes` é o **primeiro cliente do BACKEND morando na fonte compartilhada** (antes o único egresso dele era o user-api, dispensado) | O check exigia uma forma que **não pode ser escrita** naquele arquivo. Sem o ajuste, `npm run lint` ficaria vermelho para sempre com o código correto | Duas coisas, na ordem que o PLAN mandou (carimbar, nunca afrouxar): (1) o fetch do backend passou a usar `HttpLang.comIdioma` e o módulo declara `"./http-lang"`; (2) `check-http-lang.js:668` aceita **também** a forma de irmão `./<modulo>`, com o porquê no comentário. Self-test segue mordendo (**23 mutações**), e o caso novo `TUS-8` prova o carimbo |
| F6 | 2 | Info | Build do engine: junção ASCII `C:\mavengbuild` **não existia** (só a do shell) — criada. `mbt build -p=cf` → `MBT_EXIT=0`; `check-build-resources` OK com `resources.tgz` de 6855 B (a armadilha do build Windows que já custou caro) | — | mtar `mav-context-engine_1.0.0.mtar` de 17:49:00 pronto para a ETAPA 2 |
| F7 | 0 | **Alta — corrige a §3.3 do PLAN** | O ramo real da resolução num request de **dados** foi lido: a precedência é de **4 níveis** em `lib/middleware/path-rewriter.js:106-109` (env do approuter **vence** o destination service — README `:331`), e `getDestinationsFromDestinationService` **`:549-557`** (o `else`, que é o caminho de `/odata/…`) consulta **SÓ `subaccountDestinations`** do tenant assinante (`getDestinationsByTenant` → `GET /destination-configuration/v1/subaccountDestinations` com token client-credentials **do assinante**) — **zero instance destinations, zero merge**. O `concat(instanceDestinations, subaccountDestinations)` que o PLAN citou está no ramo `/applications`, não neste | **A §3.3 do PLAN previa "a instância vence a subaccount" no caminho de dados — isso não se sustenta nesse ramo.** O que decide é se a propagação por `destinations: true` da assinatura **materializa** a destination no subaccount do assinante (aí o nível 4 a encontra) ou se ela fica só como instance destination da nossa instância no provider (aí **não** é encontrada). Não é decidível por leitura | Vira teste de runtime com **discriminador de 3 estados** (abaixo). Se o resultado for "não visível", a correção é declarar a destination em `content.subaccount` em vez de `content.instance` — mudança de 1 palavra, sem tocar o desenho |
| F8 | 0 | **Alta — armadilha evitada** | `lib/configuration/validators.js:212-215`: `forwardAuthToken === true` junto com `authentication !== 'NoAuthentication'` faz o approuter **lançar** e derrubar o request. A destination nova usa `OAuth2UserTokenExchange` — se levasse `HTML5.ForwardAuthToken: true` (como a antiga levava), o Work Zone quebraria de forma nova | Conferido: o bloco `instance` tem **0** ocorrências de `ForwardAuthToken` e a `URL` é a raiz exata do srv (sem sufixo `/odata/v4` — `path-rewriter.js:111` concatena, e um sufixo daria 404 **depois** de autenticar, sintoma enganoso) | Guarda registrada; o checklist da ETAPA 4 passou a cobrir os dois |
| F9 | 0 | **Média — o discriminador do TC-TOK-06** | Os três estados possíveis da medição no Work Zone, com o significado de cada um (`destination-token-handler.js:29-31`): **401 idêntico ao de hoje** = metadata velha em cache (esperar); **404 / "Cannot get destination configuration"** = destination **não visível** ao tenant (→ F7: mover para `content.subaccount`); **5xx com mensagem** = destination achada e a **troca falhou** (→ §6 R3, `invalid_grant`) | Sem isso, qualquer resultado ≠ 200 seria lido como "não funcionou" e levaria à conclusão errada — o mesmo erro de 2026-08-23 | Incorporado à ETAPA 7 |
| F10 | 0 | Info — **P1 só é mensurável pelo `myScopes`** | O approuter **não interpreta** `tokenServiceURLType`: ele só o copia (`business-service-utils.js:664`); quem executa a troca é o **destination service**. E o `/user-api` continuará devolvendo os escopos da sessão do launchpad mesmo depois da correção | O `myScopes()` da ETAPA 1 não é conveniência de UI: é o **único ponto de medição confiável** de que os papéis vieram do tenant do consumer. Reforça a decisão do PLAN §3.2 | — |
| F11 | 0 | Info — **P2/P3 provados por leitura** | O standalone usa `routerConfig.destinations` do env do módulo `mav-ctx-shell` (`mta.yaml:114-116`), que é o **nível 1** da precedência (`path-rewriter.js:106`) — independente dos níveis 3 (metadata do app) e 4 (destination service). Remover a entrada do `mav-ctx-app-content` **não toca** nesse env | A independência dos dois caminhos (P2) e a não-degradação do standalone (P3) têm base no código, não só no desenho. Ainda assim a ETAPA 8 mede, porque as duas superfícies compartilham o `xs-app.json` dos apps | — |
| F12 | 5 | **Alta — deploy falhou e deixou estado parcial** | 1º `cf deploy` do shell: `DEPLOY_SHELL_EXIT=1` com `[mav-ctx-destination-content] [ERROR] Property [ProxyType] is not editable`. O schema de destination de **instância** é mais estreito que o de **subaccount** (as duas do bloco `subaccount` declaram `ProxyType` sem problema). **Efeito colateral:** o deploy já havia executado `Unbinding service instance "mav-ctx-destination" from application "mav-ctx-shell"` e parou antes de rebindar — `cf service mav-ctx-destination` passou a listar só `mav-ctx-srv`, `mav-ctx-mtx`, `mav-ctx-worker` | Estado parcial num deploy que toca o caminho padrão. **Medido imediatamente:** o `mav-ctx-shell` seguiu `started 1/1` com as rotas intactas e o standalone respondendo (`/` 302, `/ctx-launchpad/` 200, `/ctx-runs/` 200) — o unbind não derruba o processo em execução, mas o binding tinha de voltar | `ProxyType` removido do bloco `instance` (instância é sempre Internet), com o porquê no comentário; rebuild + redeploy para restaurar o binding. **Lição para o runbook:** `cf deploy` que falha em módulo de conteúdo pode deixar binding desfeito — conferir `cf service <instância>` antes de concluir que "só o deploy falhou" |
| F13 | 5 | **Alta — o schema do DEPLOYER é mais estreito que o do SERVIÇO** | 2º deploy: `Property [Type] is not editable` (depois do `ProxyType` do F12) — o deployer recusa **um campo por vez**, a ~6 min por ciclo. Em vez de adivinhar, criei a destination pela **API do destination service** com o payload completo: **`POST /destination-configuration/v1/instanceDestinations` → 201**, com `Type`, `ProxyType`, `Authentication: OAuth2UserTokenExchange`, `tokenServiceURLType: Common` e as credenciais do `mav-ctx-auth` aceitos. `instanceDestinations` estava **vazio** antes (logo era criação, não update — "not editable" significa "você não pode declarar", não "já existe") | Quem é estreito é o **deployer do MTA**, não o destination service: dado `ServiceInstanceName`/`ServiceKeyName`, ele **deriva** `Type`/`ProxyType` e injeta `clientId`/`clientSecret`/`tokenServiceURL`. É exatamente a forma das duas destinations de subaccount que já funcionam neste mesmo módulo — que também não declaram esses campos | `mta.yaml` corrigido para a forma derivada (sem `Type`/`ProxyType`), com os três porquês no comentário. A credencial do `mav-ctx-auth` usada na sonda foi **apagada do disco** imediatamente |
| F14 | 5 | Info | Apesar da falha do módulo de destination, o **`mav-ctx-app-content` do 1º deploy subiu**: metadata em `changedOn Tue, 01 Sep 2026 21:01:39 GMT`, `deployId f538615a-a1cb-4898-b839-fa90ca01a51c`, `configuration.destinations = ["ui5"]` (a embutida **saiu**) e `HTML5Runtime_enabled: true` preservada | As duas metades da correção passaram a estar no ar mesmo com o deploy vermelho — o que permitiu medir a ETAPA 7 sem esperar o ciclo de deploy | Medição da ETAPA 7 iniciada; `mta.yaml` ainda precisa deployar limpo para o estado ser reproduzível (P6) |
| F15 | 7 | **CRÍTICA — corrige a §3.1 do PLAN: por que remover a embutida é NECESSÁRIO mas não SUFICIENTE** | A precedência real é de 4 níveis (`path-rewriter.js:106-109`): env do approuter → endpoints de app-host → **`req.html5Destinations` (as `configuration.destinations` da metadata)** → placeholder. **Só o nível 4 dispara o `SVC_DESTINATION_FLOW`**; os níveis 1–3 caem em `ENV_DESTINATION_FLOW`, que retorna **sem tocar no destination service e sem trocar token** (`destination-token-middleware.js:32-35`) — é a prova de que a embutida tinha de sair. Mas o lookup do nível 4 é **assinado** por `options.destinationCredentials \|\| getDestinationServiceCredentials()` (`destination-token-handler.js:175-192`), e o primeiro só existe se a metadata trouxer `com.sap.service-credentials.destination` | **Medido:** a metadata tem só `["html5-apps-repo"]` — sem `.destination`, sem `.xsuaa`. Logo o lookup usava a instância de destination **da própria SAP**, que enxerga as instance destinations *dela* + as subaccount do assinante, e **nunca** a nossa instance destination no provider. O 401 persistente em t+1…t+7 min é consistente com isso (e com metadata velha em cache) | Correção **dentro do desenho aprovado** (não é re-decisão): `mav-ctx-app-content.requires` ganhou as service keys do `mav-ctx-destination` (para o lookup usar a NOSSA instância) e do `mav-ctx-auth` (o client do produto, que assina a troca) — é o que o sample `managed-html5-runtime-basic` da SAP faz. Rebuild + redeploy |
| F16 | 7 | **Alta — alternativa mais barata, FORA do desenho aprovado (decisão do operador)** | A refutação levantou uma opção **E** que não estava na tabela A/B/C/D do PLAN: se a metadata do app carregar a service key do `mav-ctx-auth`, o approuter gerenciado troca o token **no login** (`login-provider.js:42-52,125,224-229` → `token-utils.js:203-207`, usando `ext_attr.zdn`/`app_tid` do token de login = tenant do assinante) e o manda ao backend via `headers.js:40-46` — **inclusive no fluxo ENV**. Fecharia o 401 **e** os escopos do `/user-api` numa tacada, sem `OAuth2UserTokenExchange` e sem depender de instance destination | **E e A são mutuamente exclusivas** para o mesmo nome: com a entrada na metadata, o nível 3 vence o 4 e o fluxo SVC nunca acontece. P1 continua satisfeita em E (a troca é jwt-bearer na zona do assinante) | **Não adotada nesta execução** — o PROMPT executa, não re-decide (§10.2). Registrada para o operador: se a correção do F15 não fechar, E é a próxima candidata, e o `mav-ctx-auth-key` que o F15 já acrescentou é justamente a pré-condição dela |
| F17 | 5 | **Média — o deployer recusou um 3º campo, e ele era o da P1** | Depois de `ProxyType` e `Type`, o deployer recusou **`tokenServiceURLType`** — justamente o campo que a Diretiva 8 declarava obrigatório para a P1. **Prossegui sem ele** porque a investigação provou que a P1 **não depende dele**: no fluxo SVC quem troca é `destination-token-handler.js:14 replaceUserToken` → `token-utils.js:201-207`, usando `ext_attr.zdn`/`app_tid` **do token de login** (o do assinante). O campo era cinto-e-suspensório | Troca uma garantia **declarativa** por uma **medida** — e por isso o TC-TOK-08 deixou de ser conferência e virou a única prova da exigência inviolável | Removido do `mta.yaml` com o porquê no comentário; a garantia foi medida (F19). A destination criada por API foi **apagada** antes do deploy final, para o estado ser o que o deploy produz (P6) |
| F18 | 7 | **CRÍTICA — ELO 7 FECHADO** | Com a correção do F15 (service keys na metadata) o Work Zone virou: `$metadata` → **200 EDMX**, `listSystemTypes()` → **200 JSON**, e **`myScopes()` → `{"value":["Viewer","Admin","TenantAdmin"]}`** — os três papéis do consumer, sob o prefixo federado com `deployId c11c3d06-…`. Antes desta frente: 401 em todos. Metadata pós-deploy: `com.sap.service-credentials` = `["html5-apps-repo","destination","xsuaa"]` e `destinations` = só `ui5` | O defeito que abriu esta frente está resolvido: o CAP passou a aceitar o token, e a UI passou a enxergar os papéis certos no Work Zone | — |
| F19 | 7 | **CRÍTICA — P1 PROVADA NO DESTINO (porta de fechamento)** | `cf logs mav-ctx-srv` durante a chamada do Work Zone: `"tenant_subdomain":"customer-consumer-subaccount"`, `"tenant_id":"90ea880a-45db-4c36-a2c9-59634e2e9715"` (≠ `bb8e6a70-…`, o subaccountId do **provider**), com `GET /main/$metadata 200`, `GET /main/myScopes() 200`, `GET /main/listSystemTypes() 200` | **A exigência inviolável do operador está medida no destino, não inferida**: o token que chega ao CAP carrega o tenant do CONSUMER, e os papéis vêm das role collections atribuídas lá. Vale mesmo sem o `tokenServiceURLType` (F17) | — |
| F20 | 8 | **Alta — retrocompat BLOQUEANTE verde** | Bateria autenticada no standalone, idêntica ao baseline: `$metadata` **200 EDMX 98.191 B**, `listSystemTypes()`/`Rules?$top=1` **200 JSON**, `user-api` **200** (duas formas), rotas raiz **200**, **`/foo/odata/…` 404**, forma compacta **200**, `manifest.json` **200**, `HEAD` com `x-csrf-token: Fetch` → **token recebido**. E `myScopes()` **200 `["Viewer","Admin","TenantAdmin"]`** nas duas formas de URL | **P2/P3 provadas em runtime:** o mesmo `.mtar` serve as duas superfícies e o caminho padrão não degradou em nada | — |
| F21 | 7 | Info — **falso alarme meu, registrado** | Uma leitura das subaccount destinations **durante** o deploy mostrou 3 de 5 (faltando `mav-ctx-cdm` e `mav-ctx-auditlog-mgmt`) e quase virou alarme de regressão. Re-lido após o deploy: as **5** estão lá — o deployer recria as destinations e a janela pega estado intermediário | Terceira vez nesta sessão que uma leitura única quase produziu conclusão errada. A regra "não concluir de uma leitura só" vale também para inventário, não só para status HTTP | Nada a corrigir no produto |
| F22 | 8 | **CRÍTICA — TC-TOK-10 verde (elo final, navegador)** | O operador confirmou em 2026-09-01: *"ambos apps funcionaram tanto no workzone quanto no approuter custom"* — os apps abrem e operam nas **duas** superfícies com o mesmo `.mtar`, sem o diálogo "Sessão expirada" que aparecia a cada abertura no Work Zone | Fecha a cadeia de observação inteira: elo 1 (tile) → 2 (metadata sem a embutida) → 3 (destination visível) → 4 (troca no tenant certo, F19) → 5 (escopos certos, F18) → 6 (sem diálogo). O sintoma que abriu a frente desapareceu | — |
| F23 | 8 | Média — **TC-TOK-12 não executado** | O caso do usuário **sem** role collection do produto (esperado: `403`, não 401; UI somente-leitura) exigia um 2º usuário de teste que não existe no ambiente | Coberto **por leitura**, não por medição: o serviço inteiro tem `@requires: ['Viewer']` (`srv/service.cds:29`) e o caso `TC-TOK-c` do `test-authz` prova o 403 com usuário sem papel; o fail-closed do `user-scopes` está provado pelo `TUS-3`. O que falta é só a confirmação visual de que o guard **não** exibe "Sessão expirada" num 403 | DT residual `DT-CTX-WZ-403-SEM-PAPEL-01` (Baixa) — reteste barato quando houver um 2º usuário |
| F24 | 9 | Baixa — **causa do F2 medida, e ela é bit-rot de data** | Ao registrar a DT do F2 fui atrás da causa em vez de repetir "outro eixo": `TC-CRD-12` semeia `ConsumptionCounters` com `period: '2026-08'` fixo (`test/integration/test-cud-guardrails.js:804-806`), mas `getCreditStatement` monta o extrato do período **de hoje** — `periodOf(Date.now())` em `srv/lib/credit.js:134` é `toISOString().slice(0, 7)`. O caso passou o agosto inteiro e apodreceu em **2026-09-01**, o dia desta execução. Nada a ver com crédito/faturamento estar quebrado | Reclassifica o F2: não é defeito de produção nem "eixo desconhecido", é teste dependente da data do relógio — vai falhar **todo mês** até ser corrigido. Não altera o baseline **54/1** contra o qual a ETAPA 1 se comparou | Fora do escopo desta frente (a F2 já havia decidido isso, e mudar o teste no meio da entrega moveria o baseline). Registrada como `DT-CTX-CREDIT-STATEMENT-01` **com a causa e a correção de 3 linhas**, o que a torna acionável em minutos |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| F23 | 8 | `DT-CTX-WZ-403-SEM-PAPEL-01` — falta observar na tela o usuário **sem** role collection: esperado 403 (não 401), UI somente-leitura e sem o diálogo "Sessão expirada" | 🟢 Baixa | Mecanismo coberto por leitura e teste (`@requires: ['Viewer']`, `TC-TOK-c`, `TUS-3`); falta um 2º usuário de teste no DEV, e criar atribuição de role collection no assinante é ato do operador |
| F2/F24 | 1, 9 | `DT-CTX-CREDIT-STATEMENT-01` — `TC-CRD-12` semeia o período fixo `'2026-08'` enquanto o extrato é do período do relógio; falha desde 2026-09-01 e falhará todo mês | 🟡 Média | Falha **pré-existente e provada** (removidas as edições desta entrega, falha idêntica). Corrigir aqui moveria o baseline 54/1 no meio da entrega; a DT carrega a causa medida e a correção exata |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter só em entrega CRÍTICA. NÃO executar durante a entrega — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — contrato entre serviços (approuter gerenciado ↔ destination service ↔ CAP) e isolamento de tenant.

### Resumo de mudanças

- `mav-ctx-srv` sai do `configuration.destinations` do `mav-ctx-app-content` (fim do fluxo ENV) e entra como destination de **instância** `OAuth2UserTokenExchange` + `tokenServiceURLType: Common`, propagada pela dependência da assinatura.
- `function myScopes()` no CAP (`@requires: ['Viewer']`), espelho dos papéis do `xs-security.json`.
- `apps/shared/user-scopes.js` lê escopos do backend (`AppUrl.odata()+"myScopes()"`); identidade continua do `user-api`; contrato público intacto.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Destination (metadata do app) | `configuration.destinations` de `ctxonboarding` | só `ui5` (sem `mav-ctx-srv`) | `GET /applications/metadata/?sapCloudService=mavctxengine&applicationName=ctxonboarding` |
| Destination de instância | `mav-ctx-srv` na subaccount do assinante | `Authentication=OAuth2UserTokenExchange`, `tokenServiceURLType=Common` | Destination API com a service key `diag2` (se ainda existir) ou cockpit |
| Function CAP | `MainService.myScopes()` | `{"value":[papéis do consumer]}` | `GET …/odata/v4/main/myScopes()` autenticado, nas duas superfícies |
| Token no CAP | request logado no `mav-ctx-srv` | `zid`/tenant do **consumer** | `cf logs mav-ctx-srv --recent` durante a chamada do WZ |
| UI | `user-scopes.load().scopes` | papéis do backend, iguais nas duas superfícies | Console: `sap.ui.require("<ns>/shared/user-scopes").load().then(u=>u.scopes)` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Comportamento **verificado** | Source de verdade |
|---|---|---|---|
| `@sap/approuter` 20.10.0 | destination `OAuth2UserTokenExchange` | `getGrantType` = `user_token` → troca jwt-bearer contra a UAA (do tenant do token com `Common`) | `lib/middleware/service-token-handler.js:53,112`; `lib/passport/single-use-token.js:58` |
| `@sap/approuter` | resolução de destination em request de dados | ramo `else` de `getDestinations` — precedência instância×subaccount a confirmar na ETAPA 0.2 | `lib/utils/business-service-utils.js` (ramo `/odata`) |
| `@sap/cds` | `req.user.is(role)` no handler | `true`/`false` por role do token | ETAPA 0.2 (grep/repl) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| WZ segue 401 após metadata limpa + 5 min | grant não executou — destination sem `OAuth2UserTokenExchange`, ou `invalid_grant` (client sem jwt-bearer) → §6 R3 |
| WZ 200 mas `zid` do provider no log | `tokenServiceURLType: Dedicated` ou destination no lugar errado — **viola P1**, reverter |
| `myScopes()` 403 no WZ para admin | troca ok mas role collection não atribuída no consumer, OU o token trocado não carrega os escopos (medir o `aud`/scopes do token no log) |
| botões de Admin somem no WZ com dados 200 | `user-scopes` ainda lendo do user-api (preload velho — `check-dist`/R7) |
| standalone perde dados | env do shell tocado por engano (não devia) — `mta.yaml:114-116` |

### Comandos de smoke profundo

```bash
# 1) metadata sem a embutida (token do app-runtime; credencial só no pipe)
cf service-key mav-ctx-html5-runtime mav-ctx-html5-runtime-key | node <probe metadata>  # destinations = só ui5
# 2) as duas superfícies (fluxo OAuth dos anexos; CTX_USER/CTX_PASS no env)
CTX_USER=… CTX_PASS=… node docs/work/anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/… # $metadata/myScopes 200 nas duas
# 3) tenant certo
cf logs mav-ctx-srv --recent   # durante a chamada do WZ: zid do consumer
```

### Cobertura runtime conhecida

- **Suíte default:** engine `npm test` (casos do `myScopes`); shell `npm run lint` (`test-user-scopes`, `check-shared`, `check-urls`).
- **Opt-in / E2E:** nenhum — a prova das duas superfícies é o fluxo OAuth autenticado dos anexos.
- **Smoke manual obrigatório:** TC-TOK-08 (`zid` no `cf logs`), TC-TOK-10 (navegador: diálogo + botões), TC-TOK-12 (usuário sem role).
