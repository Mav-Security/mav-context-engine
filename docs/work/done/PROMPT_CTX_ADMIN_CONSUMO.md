# PROMPT — Administração do tenant: extrato/consumo na tela, parametrização governada e o split do `ctx-settings`

**Status (2026-09-03):** COMPLETO — as 3 portas atravessadas. O último elo (Work Zone) foi validado pelo operador em 2026-09-03: content channel atualizado, **site novo** (`siteId=32e1644c-83a9-4fde-8242-a95f4e382a68`), role collection reaplicada, app abrindo por navegação de intenção. `DT-VALIDATION-RUNTIME-PENDING-01` fechada na [RESOLVIDA §31](DIVIDA_TECNICA_RESOLVIDA.md); par arquivado.

**Ref:** [PLAN_CTX_ADMIN_CONSUMO.md](PLAN_CTX_ADMIN_CONSUMO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referência estrutural backend: `srv/lib/platform-reader.js` (readers + driver `hdb`) e `srv/service.js:1286-1293` (handler de `getCreditStatement`); referência estrutural shell: `mav-context-engine-shell/apps/ctx-settings/` (painéis + gating por escopo) e `mav-context-engine-shell/docs/new-app-guide.md` (5 superfícies); docs de API: [05_Autorizacao_e_Onboarding.md](../../api/05_Autorizacao_e_Onboarding.md), [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md).
**Pré-requisito:** F8b (`done/PLAN_CTX_CREDITO_CONSUMO.md` — `credit.js`, pesos, `CreditStatement`) e F7 (`done/PLAN_CTX_UI_WORKZONE.md` — shell com 5 superfícies) integrados; verificação na ETAPA 0.1.
**Resultado:** No DEV, TenantAdmin altera `CREDIT_MONTHLY_CAP` pela tela do `ctx-admin` e a linha aparece no container do provider (`SELECT PARAMVALUE … = '<novo>'`); `getCreditStatement` devolve `status`/`degradeFactor` pela MESMA função pura do worker e a tela mostra o banner de degradação; o histórico mensal de consumo renderiza com rótulos bilíngues; `ctx-notify` serve o conteúdo do antigo `ctx-settings`, que deixa de existir nas 5 superfícies; `npm test` (backend) e `npm run lint` (shell) verdes sem regressão.

Entrega **CRÍTICA** (escrita em persistência do provider + fronteira de tenant + contrato entre serviços): a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final é mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/platform-reader.js:140-155` (reader com aliases quotados) para a escrita, `srv/service.js:1286-1293` para handlers de action e `apps/ctx-settings/webapp/` para os apps novos do shell.
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados; exceções DECIDIDAS no PLAN (§3.5): `checkArchiveDestination`/`setArchiveMode`/`replayArchive` mudam de `Admin` para `TenantAdmin`, e o app `ctx-settings` é removido (substituído por `ctx-notify`). Nenhuma outra superfície muda de contrato; os campos novos de `CreditStatement` são aditivos.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-02; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — driver `hdb` (o único cujo retorno controla fluxo aqui): `exec` de SELECT devolve **array de objetos com o casing do banco** — sem alias quotado o HANA dobra para MAIÚSCULAS e `row.paramValue` é `undefined` sem erro (contrato **medido** e anotado em `srv/lib/platform-reader.js:115-116` e `:146-147`; replicar aliases quotados em toda query nova). O statement `UPSERT … WITH PRIMARY KEY` **não tem contrato medido no repo**: a ETAPA 1.3 executa a probe ANTES de o call site entrar em produção; se o dialeto recusar, o fallback decidido é UPDATE-então-INSERT no mesmo ponto único (PLAN §4.1).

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

O backend de consumo/crédito está pronto desde a F8a/F8b (extrato, contadores, teto, degradação) e **nenhuma superfície de UI o consome**; `CREDIT_MONTHLY_CAP` é "escolha do cliente" (ADR-0021 d.5) sem caminho de escrita; a degradação é invisível ao cliente; e o `ctx-settings` tem ID ruim para um escopo que é só notificação. Esta entrega: (a) backend — flag `clientWritable` no registry, `writeTenantSetting` no ponto único de SQL do provider, action/function `setTenantParameter`/`listTenantParameters`, `deriveStatus` pura compartilhada worker×extrato, papéis do arquivo corrigidos; (b) shell — `ctx-notify` (migração do `ctx-settings`) e `ctx-admin` (Consumo & Crédito · Histórico · Parâmetros · Arquivamento), com o `ctx-settings` removido das 5 superfícies. Decisões e racional: PLAN §3; UX: PLAN §9.4–9.6.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-02. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados na main

```bash
# F8b — crédito (base direta desta entrega)
grep -n "function statement" srv/lib/credit.js               # existe
git log --oneline -1 -- srv/lib/credit.js
git diff HEAD -- srv/lib/credit.js srv/service.cds srv/lib/platform-reader.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
git blame -L1,20 srv/lib/credit.js | grep -c "Not Committed Yet"   # esperado: 0
```

- Se o grep (1) não casa: **ABORTAR** — a premissa do PLAN caiu.
- Se houver divergência/`Not Committed Yet` nos arquivos-base: **prosseguir com warning** e registrar `DT-GIT-PREREQ-ADMIN_CONSUMO` (Alta) na tabela de findings — o repositório está com entregas anteriores não commitadas (estado conhecido em 2026-09-02); a execução continua sobre a working tree, e a dívida cobra do operador o registro em git antes do arquivamento do par.

### 0.2 Ancoragem no alvo — cada recurso citado pelo PROMPT

Backend:

- [ ] `grep -n "CREDIT_MONTHLY_CAP" srv/lib/tenant-settings-registry.js` → linha ~38, spec com `zeroDisables: true`
- [ ] `grep -c "clientWritable" srv/lib/tenant-settings-registry.js` → **0** (símbolo novo)
- [ ] `grep -n "T_TENANT_SETTINGS" srv/lib/platform-reader.js` → constante na linha ~25 e uso em `listTenantSettings`
- [ ] `grep -c "writeTenantSetting" srv/lib/platform-reader.js srv/service.js` → **0** nos dois (símbolo novo)
- [ ] `grep -n "statusCache\|CREDIT_WARN_PCT\|CREDIT_DEGRADE_FACTOR" srv/lib/credit.js` → cache e envs presentes (linhas ~33-44)
- [ ] `grep -c "deriveStatus" srv/lib/credit.js` → **0** (símbolo novo)
- [ ] `grep -n "action getCreditStatement" srv/service.cds` → linha ~303 com `requires: ['Viewer']`
- [ ] `grep -n "type CreditStatement" srv/service.cds` → linha ~520; `grep -c "degradeFactor" srv/service.cds` → **0**
- [ ] `grep -n "setArchiveMode\|checkArchiveDestination\|replayArchive" srv/service.cds` → as 3 com `requires: ['Admin']` (linhas ~281-293)
- [ ] `grep -c "setTenantParameter\|listTenantParameters" srv/service.cds srv/service.js` → **0** (símbolos novos)
- [ ] `grep -n "audit-log" srv/service.js` → observador existente (~linha 2549) — o canal de auditoria que a escrita nova usa
- [ ] `grep -n "entity TenantSettings" db-platform/schema.cds` → linha ~31 (PK `tenant` + `paramName` — conferir no arquivo)
- [ ] `grep -n "auditRecords\|scanRuns" docs/api/06_Credito_e_Consumo.md` → tabela de métricas existente (a doc que a ETAPA 7 estende)

Shell (`mav-context-engine-shell/`):

- [ ] `ls mav-context-engine-shell/apps/ctx-settings/webapp/view/Settings.view.xml` → existe (fonte da migração)
- [ ] `grep -c "ctx-settings" mav-context-engine-shell/approuter/xs-app.json` → **4** rotas; `grep -n "ctx-settings" mav-context-engine-shell/mta.yaml mav-context-engine-shell/workzone/cdm.json mav-context-engine-shell/approuter/url-normalizer.js` → hits presentes (o que a ETAPA 5 remove)
- [ ] `grep -rn "ctx-settings" mav-context-engine-shell/apps/ctx-launchpad/webapp/` → tile presente
- [ ] `grep -rc "ctx-admin\|ctx-notify" mav-context-engine-shell/approuter/xs-app.json mav-context-engine-shell/mta.yaml` → **0** (apps novos)
- [ ] `ls mav-context-engine-shell/apps/shared/user-scopes.js mav-context-engine-shell/apps/shared/app-url.js` → existem (infra que os apps novos consomem)
- [ ] `grep -n "isTenantAdmin" mav-context-engine-shell/apps/ctx-settings/webapp/controller/Settings.controller.js` → padrão de gating a replicar

Premissa não verificável hoje: contrato do `UPSERT … WITH PRIMARY KEY` (Diretiva 7) — verificação vive na ETAPA 1.3 (probe), não aqui.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Registry `clientWritable` + escrita governada no `platform-reader` (Complexidade: Média)

**Arquivos:** `srv/lib/tenant-settings-registry.js`, `srv/lib/platform-reader.js`, `scripts/probe-admin-upsert.js` (novo, versionado como `scripts/probe-exa-runtime.js`)

### 1.1 Flag no registry

```js
// ANTES (srv/lib/tenant-settings-registry.js:38)
CREDIT_MONTHLY_CAP: { type: 'int', min: 0, max: 1000000, default: 0, zeroDisables: true },
// DEPOIS
CREDIT_MONTHLY_CAP: { type: 'int', min: 0, max: 1000000, default: 0, zeroDisables: true, clientWritable: true },
```

Adicionar e exportar `isClientWritable(name)` (`return !!REGISTRY[name]?.clientWritable;`) ao lado de `isKnownParam`; atualizar o comentário de cabeçalho do arquivo: a dimensão `clientWritable` marca as chaves que a action do MainService aceita — decisão de PRODUTO por chave, sede no PLAN §3.3.

### 1.2 `writeTenantSetting` no ponto único

Implementar em `srv/lib/platform-reader.js`, dentro do objeto retornado por `createPlatformReader`, ao lado dos readers (código integral no PLAN §4.1): fail-closed `platform_unavailable` sem binding; `UPSERT ${T_TENANT_SETTINGS} (TENANT_TENANTID, PARAMNAME, PARAMVALUE) VALUES (?, ?, ?) WITH PRIMARY KEY`. Atualizar o comentário de cabeçalho do arquivo ("leitura e **escrita governada** do container do provider — continua o 2º e último ponto de SQL cru") e registrar a divergência deliberada: readers são fail-open/safe, a escrita é **fail-closed** (PLAN §4.1). Conferir no arquivo se a coluna de PK é `TENANT_TENANTID` (mesmo padrão do DELETE do sidecar, `mtx/sidecar/lib/platform.js:58`).

### 1.3 Probe do contrato UPSERT

Criar `scripts/probe-admin-upsert.js` (Node puro, credenciais via env/binding — mesmo padrão do `scripts/probe-exa-runtime.js`): executa o UPSERT duas vezes com valores distintos para a MESMA chave `(tenant-de-teste, 'CREDIT_MONTHLY_CAP')`, lê de volta e imprime `PROBE OK — upsert idempotente, valor final=<v2>`; em erro de sintaxe HANA imprime `PROBE FAIL — <erro>` e sai 1. **Se FAIL:** aplicar o fallback decidido (UPDATE-então-INSERT) em `writeTenantSetting` e re-rodar a probe — sem consultar o operador (PLAN §4.1 já decidiu o fallback).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "clientWritable" srv/lib/tenant-settings-registry.js` → flag na spec + `isClientWritable` exportada
- [ ] `grep -n "writeTenantSetting" srv/lib/platform-reader.js` → definição presente; `grep -c "UPSERT" srv/lib/platform-reader.js` → 1
- [ ] `grep -rn "UPSERT" srv/ --include=*.js | grep -v platform-reader` → **0** (L5 preservado)
- [ ] `node --check srv/lib/tenant-settings-registry.js srv/lib/platform-reader.js scripts/probe-admin-upsert.js` sem erro

**Runtime:**

- [ ] Comando: `node scripts/probe-admin-upsert.js` executado no droplet do `srv` deployado (`cf ssh mav-ctx-srv -c "cd app && node scripts/probe-admin-upsert.js"`) — depende do deploy da ETAPA 8; **executar lá e reportar aqui**. Output esperado: `PROBE OK — upsert idempotente, valor final=<v2>`, exit 0. Sem HANA local, não há caminho antes do deploy — a etapa fica estaticamente verde e o runtime é cobrado na ETAPA 8.2 (bloqueador do arquivamento como toda porta 3).

**Após concluir:** documentar findings.

---

## ETAPA 2 — `deriveStatus` pura + extensão do `CreditStatement` (Complexidade: Média)

**Arquivos:** `srv/lib/credit.js`, `srv/service.cds`

### 2.1 Extrair a regra de status

Em `srv/lib/credit.js`: criar `deriveStatus({ balance, monthDebit, cap, warnPct })` → `{ status: 'OK'|'WARN'|'EXHAUSTED', factor: 1|<CREDIT_DEGRADE_FACTOR> }`, **pura e exportada**, extraída da lógica hoje inline no `watch()` (linhas ~262-285 — ler antes; a regra existente é a fonte, não reescrever de cabeça). `watch()` passa a chamá-la (cache/TTL e publicação do fator intactos); `statement()` passa a chamá-la e a devolver `status`/`degradeFactor` no retorno — `null`/`null` quando `mode:'QUOTA'` ou `balance === null` (plataforma indisponível).

### 2.2 Contrato OData

Em `srv/service.cds`, no `type CreditStatement` (linha ~520), acrescentar ao final:

```cds
status         : String(10);   // 'OK'|'WARN'|'EXHAUSTED' — MESMA regra do worker (deriveStatus); nulo em QUOTA/indisponível
degradeFactor  : Integer;      // fator aplicado à cadência quando EXHAUSTED; nulo fora disso
```

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "deriveStatus" srv/lib/credit.js` → definição exportada + **2 call sites** (`watch`, `statement`)
- [ ] `grep -n "degradeFactor" srv/service.cds` → campo no type
- [ ] `node --check srv/lib/credit.js` e `npx cds compile srv/ --to json > /dev/null` sem erro

**Runtime:**

- [ ] Comando: `node test/lib/test-credit.js` (após a ETAPA 4 acrescentar os casos; nesta etapa rodar a suíte EXISTENTE) → saída atual da suíte sem regressão (`0` = PASS), exit 0

**Após concluir:** documentar findings.

---

## ETAPA 3 — Superfícies OData, auditoria e papéis do arquivo (Complexidade: Média)

**Arquivos:** `srv/service.cds`, `srv/service.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`

### 3.1 CDS

Adicionar ao `MainService` (CDS integral no PLAN §4.3): `type TenantParameter`, `function listTenantParameters() @(requires:['TenantAdmin'])`, `action setTenantParameter(name, value) @(requires:['TenantAdmin'])`. Trocar `requires: ['Admin']` → `['TenantAdmin']` em `checkArchiveDestination`, `setArchiveMode`, `replayArchive` (PLAN §3.5), atualizando os comentários CDS dessas actions.

### 3.2 Handlers

Em `srv/service.js` (padrão do handler de `getCreditStatement:1286`):

- `setTenantParameter` — ordem fixa: `isKnownParam` → `400 unknown_setting`; `isClientWritable` → `403 setting_not_client_writable`; `validateSetting` → `400 setting_out_of_range` (faixa na mensagem); `writeTenantSetting(<tenant do contexto>, name, normalizado)` — o tenant vem SEMPRE de `req`/contexto, nunca de parâmetro; erro `platform_unavailable` → `503`. Escrita aceita → emitir evento de modificação de configuração no serviço `audit-log` (mesmo canal do observador em `srv/service.js:2549` — ler o padrão de emissão lá; smoke descartável se a API do plugin divergir do observado, Diretiva 6). Resposta: a linha re-lida via `listTenantSettings` + `clampSetting` (shape `TenantParameter`).
- `listTenantParameters` — compõe `REGISTRY` + `readTenant` (tier) + `listTenantSettings`; para cada chave: `value` (override cru ou null), `effective` (`clampSetting`), `source` (`OVERRIDE` se há linha; senão `TIER` se `TIER_DEFAULTS[plan]` cobre; senão `DEFAULT`), `min`/`max`/`clientWritable`.
- Erros novos nos 3 bundles `_i18n/` (inglês canônico + pt — ADR-0032), snake_case, mesmo padrão dos existentes.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "requires.*TenantAdmin" srv/service.cds` → inclui as 2 superfícies novas E as 3 actions de arquivo
- [ ] `grep -rn "requires.*'Admin'" srv/service.cds | grep -iE "archive"` → **0**
- [ ] `grep -n "isClientWritable" srv/service.js` → call site no handler (guarda E consumidor)
- [ ] `grep -c "setting_not_client_writable" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → 1 em cada
- [ ] `npx cds compile srv/ --to json > /dev/null` sem erro

**Runtime:**

- [ ] Comando: `npm test` (parcial: `node test/integration/test-systems.js` ou suíte de authz existente) → sem regressão dos guards atuais (`0` = PASS); a cobertura dos caminhos novos chega na ETAPA 4

**Após concluir:** documentar findings.

---

## ETAPA 4 — Bateria discriminadora TC-ADM (backend) (Complexidade: Alta)

**Arquivos:** `test/lib/test-settings-registry.js` (estender), `test/lib/test-credit.js` (estender), `test/integration/test-admin-surface.js` (novo)

Materializar TC-ADM-1..11 do PLAN §5.1 (IDs estáveis nos nomes dos casos). Unitários (`test/lib/`, Node puro, contrato 0/42/FAIL, **nunca mocha**): flag/allowlist do registry, `deriveStatus` (faixas OK/WARN/EXHAUSTED, nulos), paridade TC-ADM-8 **por referência de função** (`statement` e `watch` usam o MESMO export — asserção que quebra se um deles reimplementar). Integração (`cds.test` + sqlite, SKIP 42 sem `@sap/cds`): action/function com os 3 papéis (stub de `writeTenantSetting` injetado — sem HANA local), erros tipados, fronteira de tenant (TC-ADM-6: a action ignora qualquer tenant no payload), papéis do arquivo (TC-ADM-10).

Prova por mutação (reverter após cada, conferir restauração por hash — `git diff` não basta com a working tree suja):

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M1 | comentar o call site de `isClientWritable` no handler | TC-ADM-3 |
| M2 | trocar `validateSetting` por passthrough no handler | TC-ADM-4 |
| M3 | `statement()` deixa de chamar `deriveStatus` (cópia inline da regra) | TC-ADM-8 |
| M4 | handler passa a aceitar `tenant` vindo do payload | TC-ADM-6 |
| M5 | reverter `setArchiveMode` para `Admin` | TC-ADM-10 |

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "TC-ADM-" test/lib/test-settings-registry.js test/lib/test-credit.js test/integration/test-admin-surface.js` → soma ≥ 11

**Runtime:**

- [ ] Comando: `node test/lib/test-settings-registry.js && node test/lib/test-credit.js && node test/integration/test-admin-surface.js` → cada um `PASS` (exit 0; integração pode SKIP 42 **somente** sem `@sap/cds` instalado — com `npm ci` feito, tem de rodar)
- [ ] Cada mutação M1–M5 produz exit ≠ 0 apontando o caso esperado; arquivos restaurados byte a byte (hash conferido)

**Após concluir:** documentar findings.

---

## ETAPA 5 — `ctx-notify` nasce, `ctx-settings` morre (Complexidade: Média)

**Arquivos:** `mav-context-engine-shell/apps/ctx-notify/**` (novo), `mav-context-engine-shell/apps/ctx-settings/**` (remover), `approuter/xs-app.json`, `approuter/url-normalizer.js`, `mta.yaml`, `workzone/cdm.json`, `apps/ctx-launchpad/webapp/**`

Seguir a receita do `new-app-guide.md` (docs do repo do shell) nas 5 superfícies — para o app novo E para a remoção do antigo:

### 5.1 Migração

Copiar `apps/ctx-settings/` → `apps/ctx-notify/`; renomear os 2 identificadores do manifest, namespaces AMD, i18n de título ("Notification Settings"/"Configurações de Notificação") e `crossNavigation.inbounds` → `CtxNotify-manage`; `sap.cloud.service: mavctxengine` idêntico aos demais. Nenhum contrato de backend muda (PATCH em `NotificationSettings`, `uploadNotificationTemplate`, `setTemplateMode` — conferir com grep que os caminhos continuam os mesmos).

### 5.2 As 5 superfícies

approuter: +4 rotas `ctx-notify` (duas grafias × raiz/assets), −4 de `ctx-settings`; `url-normalizer.js`: lista `APPS` atualizada; `mta.yaml`: módulo html5 novo + artifact, módulo antigo removido; `workzone/cdm.json`: 3 inserções de `ctx-notify` no catálogo Configuração, entradas de `ctx-settings` removidas; `ctx-launchpad`: tile trocado. Apagar a pasta `apps/ctx-settings/` por último, depois de `grep -rn "ctx-settings"` acusar só a pasta.

### 5.3 Rota órfã (gatilho da DT disparado)

A [DT-CTX-SHELL-ROTA-ORFA-01](../../debt/DIVIDAS_PENDENTES.md) declara gatilho "qualquer trabalho de roteamento no shell": decidir aqui conforme a própria DT — **documentar a rota sem prefixo como intencionalmente removida e executar `cf unmap-route` na ETAPA 8 (pós-deploy)**, alinhando o descriptor; se o operador tiver registrado decisão contrária na DT até a execução, seguir a DT. Fechamento formal na ETAPA 9.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -rn "ctx-settings" mav-context-engine-shell/ --include=*.{json,yaml,js,xml,html}` → **0 hits**
- [ ] `grep -c "ctx-notify" mav-context-engine-shell/approuter/xs-app.json` → 4
- [ ] `cd mav-context-engine-shell && npm run lint` → verde (check-apps confere as 5 superfícies; check-deps/check-urls/check-i18n idem)

**Runtime:**

- [ ] Comando: `cd mav-context-engine-shell/apps/ctx-notify && npm run build` → `dist/` gerado, exit 0 (prebuild sincroniza `shared/`); a prova servida vem na ETAPA 8

**Após concluir:** documentar findings.

---

## ETAPA 6 — `ctx-admin` (Complexidade: Alta)

**Arquivos:** `mav-context-engine-shell/apps/ctx-admin/**` (novo) + as mesmas 5 superfícies da ETAPA 5

App freestyle, base estrutural `ctx-notify` (recém-migrado), `IconTabBar` com 4 abas (layout, estados especiais, fluxo e roles: PLAN §9.4–9.6):

1. **Consumo & Crédito** — `getCreditStatement` (POST sem payload via `AppUrl.odata()`): banner por `status` (WARN/EXHAUSTED com `degradeFactor` e a frase fixa "coleta e notificação não param"), saldo/projeção/débito, decomposição PLATFORM×IA, tabela métrica×unidades×peso×créditos com `weightsVersion` e ajuda `?`; `balance:null` → "extrato indisponível"; `mode:'QUOTA'` → cartão de cota.
2. **Histórico** — `ConsumptionCounters` via `odata-paging`, pivô mês(desc)×métricas, rótulos de negócio i18n (en canônico + pt), estado vazio explicado.
3. **Parâmetros** — `listTenantParameters`: tabela nome/efetivo/origem/faixa/`?`; botão de edição SÓ em `clientWritable` (diálogo com faixa; erro do servidor verbatim); demais linhas RO com explicação.
4. **Arquivamento** — `ArchiveSettings` + `checkArchiveDestination`/`setArchiveMode` (agora `TenantAdmin`), padrão de sonda com resultado por camada.

Gating por `shared/user-scopes` (Viewer: tudo RO, controles desabilitados com explicação — a UI esconde, o backend barra); inbound `CtxAdmin-manage`; tile no bloco Configuração; lazy-load das abas 3-4.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "ctx-admin" mav-context-engine-shell/approuter/xs-app.json` → 4; `grep -n "CtxAdmin-manage" mav-context-engine-shell/apps/ctx-admin/webapp/manifest.json` → inbound presente
- [ ] `grep -rn "odata/v4/main" mav-context-engine-shell/apps/ctx-admin/webapp/ | grep -v shared` → **0** literais (tudo via `AppUrl`)
- [ ] `cd mav-context-engine-shell && npm run lint` → verde (inclui `check-i18n` com paridade pt/en dos rótulos novos e `test-verbos-runtime` cobrindo salvar-teto e alternar-modo-arquivo — acrescentar os verbos ao teste)

**Runtime:**

- [ ] Comando: `cd mav-context-engine-shell/apps/ctx-admin && npm run build` → `dist/` gerado, exit 0; prova servida + cliques reais na ETAPA 8

**Após concluir:** documentar findings.

---

## ETAPA 7 — Docs de API, features e estado de portfólio (Complexidade: Baixa)

**Arquivos:** `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/06_Credito_e_Consumo.md`, `docs/api/requests/credito.http` (ou coleção equivalente existente), `docs/api/requests/onboarding.http`, `docs/features/` (doc de notificação: referência de app `ctx-settings`→`ctx-notify`), `docs/ROTEIRO_IMPLEMENTACAO.md` + `docs/work/PLAN_CTX_MASTER.md` (linha de estado), `docs/INDEX.md` (gerado)

Documentar na mesma janela (nunca dívida diferida): `setTenantParameter`/`listTenantParameters` (payloads, erros tipados, papéis — 05), campos `status`/`degradeFactor` do extrato e a tabela de chaves `clientWritable` (06), blocos `.http` executáveis para as duas superfícies novas + um caso 403; atualizar os papéis das actions de arquivo onde documentados; varrer `grep -rn "ctx-settings" docs/` e trocar as referências pelo app novo. Sem env var nova — nenhum registro de parâmetros a tocar (`CREDIT_WARN_PCT`/`CREDIT_DEGRADE_FACTOR` já registrados). Registrar a entrega na linha de estado do ROTEIRO/master (padrão das frentes anteriores). `npm run gen:index` ao final.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "setTenantParameter" docs/api/05_Autorizacao_e_Onboarding.md docs/api/requests/*.http` → doc + request presentes
- [ ] `grep -n "degradeFactor" docs/api/06_Credito_e_Consumo.md` → documentado
- [ ] `grep -rn "ctx-settings" docs/ --include=*.md | grep -v work/done | grep -v PLAN_CTX_ADMIN_CONSUMO | grep -v PROMPT_CTX_ADMIN_CONSUMO` → **0**
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 8 — Validação consolidada + cadeia de observação no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

### 8.1 Suítes e builds

- [ ] Backend: `npm test` → todas as suítes PASS/SKIP conforme baseline + as novas PASS, 0 FAIL; `npm run lint` e `npm run lint:docs` → exit 0
- [ ] Shell: `cd mav-context-engine-shell && npm run lint` → exit 0
- [ ] Builds: backend `npm run build` (guarda do `resources.tgz` verde); shell `npm run build` — no Windows usar a junção ASCII (`C:\mavctxbuild`) e `mbt.exe` direto (pitfall do acento no caminho, [pitfalls](../../standards/pitfalls.md))

### 8.2 Deploy DEV + cadeia (PLAN §5.2 — 6 elos, ≥1 SQL bruto)

- [ ] `cf deploy` dos dois MTAs (protocolo item 7 — deploy não é parada); depois `cf ssh mav-ctx-srv -c "cd app && node scripts/probe-admin-upsert.js"` → `PROBE OK …` (fecha o Runtime da ETAPA 1)
- [ ] Elo 1-2: salvar teto `10` pela tela do `ctx-admin` (TenantAdmin) → action 200 `source:'OVERRIDE'`; `SELECT PARAMVALUE FROM MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID='<t>' AND PARAMNAME='CREDIT_MONTHLY_CAP'` → `'10'` (caminho SQL: [runbook §4](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md))
- [ ] Elo 3-4: `getCreditStatement` → `status:'EXHAUSTED'`, `degradeFactor:4` (débito do mês > 10); banner visível na aba Consumo; Viewer na mesma tela: controles desabilitados e `403` na action (TC-ADM-2 em runtime)
- [ ] Elo 5: `cf logs mav-ctx-worker --recent` → `[credit] … status=EXHAUSTED` no tick seguinte (mesma regra)
- [ ] Elo 6: evento de configuração no canal de auditoria e `auditRecords` do mês > 0 (`SELECT value FROM …ConsumptionCounters WHERE metric='auditRecords' AND period='<AAAA-MM>'`)
- [ ] `ctx-notify` servido no fallback standalone com kill-switch e template funcionando; `ctx-settings` → 404/ausente; `cf unmap-route` da rota órfã executado e anotado (decisão da ETAPA 5.3)
- [ ] Restaurar o teto ao valor anterior ao fim da cadeia (limpeza do dado de teste)
- [ ] **Work Zone** (re-export/import do CDM + verificação dos tiles novos no site): ato de cockpit do **operador** — se indisponível nesta execução, registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando/passos exatos + output esperado: tiles `ctx-admin`/`ctx-notify` no bloco Configuração, tile antigo ausente + navegação por intenção OK; bloqueador: sessão de cockpit do operador) — o par NÃO é arquivado com ela aberta

**Runtime (obrigatória):** os checks 8.1-8.2 acima SÃO o bloco runtime desta etapa; anotar contagens e outputs verbatim na tabela de findings.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

### 9.1 Dívidas resolvidas por este PROMPT

- [ ] `DT-CTX-SHELL-ROTA-ORFA-01` (se a ETAPA 5.3/8.2 a fechou): seção dedicada na `RESOLVIDA` (status, data, origem com link, resolução em 2-3 linhas + marco com contagens) → **REMOVER** da CONSOLIDADA (§17) e da PENDENTES (não tachar)
- [ ] Conferir se a execução fechou, no todo ou em parte, a `DT-CTX-WZ-403-SEM-PAPEL-01` (o teste de Viewer da ETAPA 8.2 pode tê-la coberto se um 2º usuário existiu): fechar OU reescrever ao resíduo real (⚠️ PARCIAL), conforme o [DT_GUIDE](../../process/DT_GUIDE.md)

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] `DT-GIT-PREREQ-ADMIN_CONSUMO` (se a ETAPA 0.1 a abriu) e qualquer `DT-VALIDATION-RUNTIME-PENDING-<NN>` da ETAPA 8: entrada na CONSOLIDADA (seção dedicada: origem, arquivo, gatilho, prioridade) + linha na PENDENTES na faixa de severidade — nos dois registries no mesmo ato

### 9.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_ADMIN_CONSUMO.md docs/work/done/
  mv docs/work/PLAN_CTX_ADMIN_CONSUMO.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_ADMIN_CONSUMO\|work/PLAN_CTX_ADMIN_CONSUMO" docs/ srv/ test/ | grep -v "/done/"` — trocar cada hit pelo caminho em `done/`; `npm run gen:index` na sequência
- [ ] DoD parcial (Work Zone pendente do operador, DT crítica aberta)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 9

- [ ] Para cada DT fechada: `grep -r "DT-<ID>" docs/debt/` → **0**; `grep -c "DT-<ID>" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] Para cada DT nova: presente na PENDENTES (1×) e na CONSOLIDADA (≥1×)
- [ ] `ls docs/work/PROMPT_CTX_ADMIN_CONSUMO.md` → não existe; os dois arquivos presentes em `done/`; `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Registry `clientWritable` + `writeTenantSetting` + probe UPSERT | Média | `tenant-settings-registry.js`, `platform-reader.js`, `scripts/` |
| 2 | `deriveStatus` pura + extensão do `CreditStatement` | Média | `credit.js`, `service.cds` |
| 3 | Action/function novas + auditoria + papéis do arquivo + i18n | Média | `service.cds`, `service.js`, `_i18n/` |
| 4 | Bateria TC-ADM-1..11 + mutações M1–M5 | Alta | `test/lib/`, `test/integration/` |
| 5 | `ctx-notify` (migração) + remoção do `ctx-settings` (5 superfícies) + rota órfã | Média | shell |
| 6 | `ctx-admin` (4 abas) + 5 superfícies + verbos no runtime-test | Alta | shell |
| 7 | Docs de API/requests/features + estado de portfólio | Baixa | `docs/` |
| 8 | Validação consolidada + deploy DEV + cadeia de 6 elos | Alta | somente execução |
| 9 | Sync de registries de dívida + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. (1↔2 são independentes entre si; 5 e 6 dependem de 3; 4 pode correr em paralelo a 5-6 por tocar só o backend.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.1 | Alta | Working tree com 55 arquivos modificados/não commitados (entregas anteriores — estado conhecido de 2026-09-02); `service.cds` diverge de HEAD pelo `myScopes` do token exchange | Execução sobre working tree | Prosseguido com warning como o PROMPT manda; `DT-GIT-PREREQ-ADMIN_CONSUMO` (Alta) registrada na ETAPA 9 |
| F2 | 0.2 | Info | "4 rotas" por app = 4 BLOCOS nas DUAS grafias (8 linhas); o grep proposto contava só a grafia com hífen (2) | Contagem, não estrutura | Validações usam `grafia1\|grafia2`; `check-apps` confirma por conta própria |
| F3 | 1 | Info | "grep UPSERT → 0" insatisfazível: `cds.ql` exporta UPSERT (CQL legítimo em classifier.js:517/870) + comentários | Guarda inexecutável como escrita | Invariante real verificado: UPSERT em SQL CRU só no platform-reader |
| F4 | 4 | Média | CAP recusa campo desconhecido no payload da action (`payload_property_unknown`, guardrail da frente CUD) — o PLAN dizia "ignora"; **M4 é inalcançável pela superfície OData** | Mutação da tabela sem alvo | TC-ADM-6 cobre as DUAS vias (recusa do campo estranho + escrita no req.tenant no caminho limpo); fronteira garantida uma camada antes do handler |
| F5 | 5/6 | Info | `CreditLine` real não tem `weight`/`per` (type em service.cds: metric/group/units/credits) | Tela desenhada sobre shape errado | Painel mostra unidades×créditos + `weightsVersion` + ajuda `?` |
| F6 | 5/6 | Média | Pitfall NOVO medido: mbt 1.2.47 via junção falha (`os.Executable()` resolve o caminho real com acento); e mklink via Git Bash cria junção RELATIVA (`C:\x` vira `C:x`) | Build quebrado de formas silenciosas | Receita: copiar `mbt.exe` para caminho ASCII + junção criada SÓ via PowerShell + guard pelo `ID:` do mta.yaml (o nome `mav-ctx-srv` aparece nos DOIS repos) |
| F7 | 5/6 | Média | OneDrive EBUSY no `npm ci` (handle preso >10 min) | Build agregado travado | `OneDrive.exe /shutdown` + remoção + rebuild + relançado com `/background` |
| F8 | rev | Média | 500 pós-commit: erro na re-leitura da resposta chegava ao cliente com o override JÁ ativo (UPSERT roda no client hdb, fora da tx CAP) e derrubava a auditoria outboxed | Cliente vê erro de escrita que aconteceu | Pós-escrita virou best-effort: falha ⇒ resposta com o valor gravado + WARN |
| F9 | rev | Média | Fail-open (leitura) e fail-closed (escrita) cobriam só binding AUSENTE — conexão viva que falha (HANA pausada) virava 500 cru | Contrato de erro furado no pior momento | Leitura: catch ⇒ defaults do tier + WARN; escrita: catch ⇒ `platform_unavailable` 503 com o detalhe |
| F10 | rev | Média | Paridade `deriveStatus` é por PROCESSO: `CREDIT_WARN_PCT`/`CREDIT_DEGRADE_FACTOR` são env de cada app CF (srv × worker) | Banner poderia divergir da cadência | Nota normativa no runbook (setar nos DOIS módulos ou em nenhum); hoje nenhuma está no mta (defaults compilados idênticos) |
| F11 | rev | Média | Allowlist `clientWritable` cresceu para os DOIS tetos do cliente (`AI_MONTHLY_TOKEN_CAP` da IA-F0 entrou por coerência com o 429 que aponta a chave) | Evolução da decisão §3.3 pela própria sede (o registry) | TC-ADM-3a/TC-ADM-9 e docs 00/05 atualizados em conjunto |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-GIT-PREREQ-ADMIN_CONSUMO | 0.1 | Entregas anteriores não commitadas na main; gatilho: operador registrar em git antes do arquivamento do par | Alta | git é ato exclusivo do operador |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO — escrita em persistência do provider (fronteira de tenant) + contrato entre serviços (extrato ↔ worker).

### Resumo de mudanças (factual)

- Registry de `TenantSettings` ganhou a dimensão `clientWritable` (v1: só `CREDIT_MONTHLY_CAP`) e o `platform-reader.js` ganhou `writeTenantSetting` (UPSERT, fail-closed).
- `MainService` ganhou `setTenantParameter`/`listTenantParameters` (`TenantAdmin`) com auditoria; `CreditStatement` ganhou `status`/`degradeFactor` derivados por `deriveStatus` (compartilhada com o `credit-watch`).
- `checkArchiveDestination`/`setArchiveMode`/`replayArchive`: `Admin` → `TenantAdmin`.
- Shell: `ctx-settings` removido; nascem `ctx-notify` (notificação) e `ctx-admin` (consumo/parâmetros/arquivo).

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha DB (provider) | `TENANTSETTINGS(TENANT_TENANTID, 'CREDIT_MONTHLY_CAP')` | valor gravado pela tela, clampado | `SELECT PARAMVALUE FROM MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID='<t>' AND PARAMNAME='CREDIT_MONTHLY_CAP'` |
| Action | `setTenantParameter` (`srv/service.js`, handler novo) | 403 p/ Viewer/Admin; 403 chave não-writable; 400 faixa; 503 sem binding | blocos `.http` da ETAPA 7 |
| Função | `deriveStatus` (`srv/lib/credit.js`) | mesmo `{status,factor}` no extrato e no log do worker | `getCreditStatement` × `cf logs mav-ctx-worker --recent` filtrado por `[credit]` |
| View OData | `ConsumptionCounters` no `ctx-admin` | histórico mensal com rótulos, sem truncar em 1000 | tela + `$count` via curl autenticado |
| Rotas | approuter sem `ctx-settings`, com `ctx-notify`/`ctx-admin` (4 cada) | 404 no antigo, 200 nos novos | `grep -c` no `xs-app.json` + GET nas duas superfícies |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `hdb` | `exec(SELECT com aliases quotados)` | array de objetos no casing do alias (sem alias: MAIÚSCULAS) | medido em `srv/lib/platform-reader.js:115-116,146-147` |
| `hdb` | `exec(UPSERT … WITH PRIMARY KEY)` | **a medir pela probe** (`scripts/probe-admin-upsert.js`); fallback UPDATE→INSERT | probe da ETAPA 1.3, executada na 8.2 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Teto salvo "com sucesso" mas extrato ignora | alias/casing na leitura de volta (`listTenantSettings`) ou UPSERT em tabela/coluna errada |
| Banner divergente do comportamento do worker | `statement()` ou `watch()` deixou de usar `deriveStatus` (M3) |
| 403 em TenantAdmin legítimo nas actions de arquivo | role collection do usuário sem o papel novo — conferir `myScopes` antes de culpar o código |
| Tile antigo ainda no Work Zone | CDM não re-importado (ato do operador pendente — DT correspondente) |
| Tela do `ctx-admin` vazia com `$metadata` 200 | HANA free parada OU UIArea altura 0 ([pitfalls](../../standards/pitfalls.md)) |

### Comandos de smoke profundo

```bash
# 1) Probe do contrato UPSERT no droplet deployado
cf ssh mav-ctx-srv -c "cd app && node scripts/probe-admin-upsert.js"
# 2) Paridade extrato × worker
curl -s -X POST "$SRV/odata/v4/main/getCreditStatement" -H "Authorization: Bearer $TOK" | jq '{status,degradeFactor,monthlyCap,monthDebit}'
cf logs mav-ctx-worker --recent | grep "\[credit\]"
# 3) Fronteira de tenant (2 assinantes): repetir o SELECT do objeto-chave com o tenant B — linha do A intacta, nenhuma linha nova em B
```

### Cobertura runtime conhecida

- **Suíte default:** TC-ADM-1..11 (`test/lib/test-settings-registry.js`, `test/lib/test-credit.js`, `test/integration/test-admin-surface.js`) — allowlist, faixas, papéis, paridade, fronteira.
- **Opt-in / E2E:** nenhum — a escrita real no provider só é exercitada pela probe + cadeia da ETAPA 8 (gap conhecido: sem HANA local).
- **Smoke manual obrigatório:** cadeia de 6 elos da ETAPA 8.2 (inclui SQL bruto no provider e cliques reais nas duas telas) + re-import do CDM no Work Zone (operador).
